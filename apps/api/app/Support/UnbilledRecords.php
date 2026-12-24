<?php

namespace App\Support;

use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\TimeEntry;

/**
 * Billable work not yet linked to an invoice line (P0 data-integrity
 * guard, docs/METRIC_DICTIONARY.md). A hand-written invoice does not
 * claim these records, so they stay billable afterwards and could be
 * invoiced a second time through Time-to-Billing. Surfaces that show
 * project money or a manual invoice therefore report the unlinked
 * remainder explicitly instead of letting it disappear behind a paid
 * invoice. Nothing here infers a link that the data does not prove.
 */
class UnbilledRecords
{
    /**
     * @return array{
     *     time_minutes: int,
     *     time_entries: int,
     *     time_value: string,
     *     time_value_missing_rate_minutes: int,
     *     expenses_total: string,
     *     expenses_count: int,
     *     has_unbilled: bool
     * }
     */
    public static function forProject(Project $project): array
    {
        $entries = TimeEntry::query()
            ->where('entry_type', TimeEntry::TYPE_PROJECT)
            ->where('project_id', $project->id)
            ->where('billable', true)
            ->whereNull('invoice_item_id')
            ->get();

        $rated = $entries->whereNotNull('billable_rate_snapshot');
        $unrated = $entries->whereNull('billable_rate_snapshot');
        $timeValue = round($rated->sum(
            fn (TimeEntry $e) => $e->duration_minutes / 60 * (float) $e->billable_rate_snapshot
        ), 2);

        $expenses = ProjectExpense::query()
            ->where('project_id', $project->id)
            ->where('kind', ProjectExpense::KIND_PASS_THROUGH)
            ->whereNull('invoice_item_id')
            ->get();
        $expensesTotal = round((float) $expenses->sum(
            fn (ProjectExpense $e) => (float) $e->converted_amount
                * (1 + (float) ($e->markup_percent ?? 0) / 100)
        ), 2);

        return [
            'time_minutes' => (int) $entries->sum('duration_minutes'),
            'time_entries' => $entries->count(),
            'time_value' => number_format($timeValue, 2, '.', ''),
            'time_value_missing_rate_minutes' => (int) $unrated->sum('duration_minutes'),
            'expenses_total' => number_format($expensesTotal, 2, '.', ''),
            'expenses_count' => $expenses->count(),
            'has_unbilled' => $entries->isNotEmpty() || $expenses->isNotEmpty(),
        ];
    }
}

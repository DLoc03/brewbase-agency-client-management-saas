<?php

namespace App\Support;

use App\Models\OperatingCost;
use App\Models\OperatingCostTemplate;
use App\Models\TimeEntry;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Lat 3 (BI-103, DEC-045) agency operating costs + operating
 * profit. One code path feeds the ledger screen, BI summary,
 * drill-down and CSV so they can never disagree.
 *
 * Rules: operating costs are never allocated to projects; they
 * only reduce the operating-profit layer
 * (project profit − internal-time cost − operating costs).
 * Missing data is never zero: a period with no active operating
 * record reports null totals and `complete: false`, partial month
 * coverage and missing cost snapshots flag the figure incomplete
 * beside the number, and salary-like records overlapping internal
 * time raise an explicit double-count warning.
 */
class OperatingCosts
{
    /** Hard cap per generation call (10 years of monthly records). */
    public const MAX_OCCURRENCES = 120;

    public static function present(OperatingCost $cost): array
    {
        return [
            'id' => $cost->id,
            'template_id' => $cost->template_id,
            'template_name' => $cost->relationLoaded('template')
                ? $cost->template?->name : null,
            'category' => $cost->category,
            'name' => $cost->name,
            'amount' => BiReport::fmt((float) $cost->amount),
            'currency' => $cost->currency,
            'converted_amount' => BiReport::fmt((float) $cost->converted_amount),
            'period_start' => $cost->period_start?->toDateString(),
            'period_end' => $cost->period_end?->toDateString(),
            'spent_on' => $cost->spent_on?->toDateString(),
            'status' => $cost->status,
            'includes_staff_cost' => (bool) $cost->includes_staff_cost,
            'notes' => $cost->notes,
            'recorded_by' => $cost->relationLoaded('membership') && $cost->membership?->user
                ? ['id' => $cost->membership->user->id, 'name' => $cost->membership->user->name]
                : null,
            'created_at' => $cost->created_at?->toIso8601String(),
            'updated_at' => $cost->updated_at?->toIso8601String(),
        ];
    }

    public static function presentTemplate(OperatingCostTemplate $template): array
    {
        return [
            'id' => $template->id,
            'category' => $template->category,
            'name' => $template->name,
            'amount' => BiReport::fmt((float) $template->amount),
            'currency' => $template->currency,
            'converted_amount' => BiReport::fmt((float) $template->converted_amount),
            'frequency' => $template->frequency,
            'starts_on' => $template->starts_on?->toDateString(),
            'ends_on' => $template->ends_on?->toDateString(),
            'includes_staff_cost' => (bool) $template->includes_staff_cost,
            'notes' => $template->notes,
            'is_active' => (bool) $template->is_active,
            'generated_count' => $template->costs_count ?? null,
            'last_generated_period_start' => isset($template->last_period_start)
                ? Carbon::parse($template->last_period_start)->toDateString() : null,
            'created_at' => $template->created_at?->toIso8601String(),
            'updated_at' => $template->updated_at?->toIso8601String(),
        ];
    }

    /**
     * Occurrence starts for a template up to $until (inclusive).
     * Computed from the anchor each time with no-overflow month
     * addition, so a Jan-31 anchor yields Feb-28 then Mar-31.
     *
     * @return array<int, array{period_start: Carbon, period_end: Carbon}>
     */
    public static function occurrences(OperatingCostTemplate $template, Carbon $until): array
    {
        $step = $template->frequency === OperatingCostTemplate::FREQUENCY_QUARTERLY ? 3 : 1;
        $anchor = $template->starts_on->copy()->startOfDay();
        $occurrences = [];

        for ($n = 0; $n < self::MAX_OCCURRENCES; $n++) {
            $start = $anchor->copy()->addMonthsNoOverflow($n * $step);
            if ($start->gt($until->copy()->startOfDay())) {
                break;
            }
            if ($template->ends_on && $start->gt($template->ends_on->copy()->startOfDay())) {
                break;
            }
            $next = $anchor->copy()->addMonthsNoOverflow(($n + 1) * $step);
            $occurrences[] = [
                'period_start' => $start,
                'period_end' => $next->copy()->subDay(),
            ];
        }

        return $occurrences;
    }

    /**
     * Generate real per-period records from a template. Idempotent:
     * an existing record for the occurrence (active, cancelled or
     * soft-deleted) is skipped, never overwritten or resurrected,
     * so edits/cancellations of one period survive regeneration
     * and template edits only shape future occurrences.
     *
     * @return array{created: int, skipped: int, records: Collection}
     */
    public static function generate(OperatingCostTemplate $template, Carbon $until, ?int $membershipId = null): array
    {
        $created = collect();
        $skipped = 0;

        foreach (self::occurrences($template, $until) as $occurrence) {
            // withTrashed: the unique slot stays occupied even for a
            // soft-deleted row, so look past the soft-delete scope.
            $exists = OperatingCost::withTrashed()
                ->where('template_id', $template->id)
                ->whereDate('period_start', $occurrence['period_start']->toDateString())
                ->exists();
            if ($exists) {
                $skipped++;

                continue;
            }
            $created->push(OperatingCost::create([
                'agency_id' => $template->agency_id,
                'template_id' => $template->id,
                'category' => $template->category,
                'name' => $template->name,
                'amount' => $template->amount,
                'currency' => $template->currency,
                'converted_amount' => $template->converted_amount,
                'period_start' => $occurrence['period_start']->toDateString(),
                'period_end' => $occurrence['period_end']->toDateString(),
                'spent_on' => $occurrence['period_start']->toDateString(),
                'status' => OperatingCost::STATUS_ACTIVE,
                'includes_staff_cost' => $template->includes_staff_cost,
                'notes' => $template->notes,
                'membership_id' => $membershipId ?? $template->membership_id,
            ]));
        }

        return ['created' => $created->count(), 'skipped' => $skipped, 'records' => $created];
    }

    /** Active operating records spent in the period. */
    public static function activeInPeriod(Carbon $from, Carbon $to, ?string $category = null): Collection
    {
        return OperatingCost::query()
            ->where('status', OperatingCost::STATUS_ACTIVE)
            ->whereBetween('spent_on', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->when($category, fn ($q) => $q->where('category', $category))
            ->orderBy('spent_on')->orderBy('id')
            ->get();
    }

    /**
     * Operating-profit summary for a period. $projectProfit and
     * $projectMissingMinutes come from the BI-1 totals so the
     * layers always reconcile with the project table above them.
     */
    public static function summary(Carbon $from, Carbon $to, float $projectProfit, int $projectMissingMinutes = 0): array
    {
        $costs = self::activeInPeriod($from, $to);
        $recorded = $costs->isNotEmpty();
        $operatingTotal = round((float) $costs->sum('converted_amount'), 2);

        $internal = TimeEntry::query()
            ->where('entry_type', TimeEntry::TYPE_INTERNAL)
            ->whereBetween('started_at', BiReport::utcBounds($from, $to))
            ->get();
        $internalMinutes = (int) $internal->sum('duration_minutes');
        $internalMissing = $internal->whereNull('cost_rate_snapshot');
        $internalMissingMinutes = (int) $internalMissing->sum('duration_minutes');
        $internalCost = round((float) $internal->whereNotNull('cost_rate_snapshot')
            ->sum(fn (TimeEntry $e) => $e->duration_minutes / 60 * (float) $e->cost_rate_snapshot), 2);

        $byCategory = collect(OperatingCost::CATEGORIES)->map(function (string $category) use ($costs) {
            $rows = $costs->where('category', $category);

            return [
                'category' => $category,
                'total' => BiReport::fmt((float) $rows->sum('converted_amount')),
                'count' => $rows->count(),
            ];
        })->values()->all();

        // Month coverage: a record covers every calendar month its
        // own period overlaps; a multi-month BI period with some
        // months uncovered is partial data, not a full ledger.
        $periodMonths = self::monthsBetween($from, $to);
        $coveredMonths = [];
        foreach ($costs as $cost) {
            $start = $cost->period_start->copy()->max($from->copy()->startOfDay());
            $end = $cost->period_end->copy()->min($to->copy()->endOfDay());
            if ($start->lte($end)) {
                foreach (self::monthsBetween($start, $end) as $month) {
                    $coveredMonths[$month] = true;
                }
            }
        }
        $partialCoverage = $recorded && count($coveredMonths) < count($periodMonths);

        $staffCosts = $costs->where('includes_staff_cost', true);
        $doubleCountRisk = $staffCosts->isNotEmpty() && $internalMinutes > 0;

        $reasons = [];
        if (! $recorded) {
            $reasons[] = 'operating_costs_not_recorded';
        } elseif ($partialCoverage) {
            $reasons[] = 'operating_costs_partial_coverage';
        }
        if ($internalMinutes === 0) {
            $reasons[] = 'internal_time_not_recorded';
        }
        if ($projectMissingMinutes + $internalMissingMinutes > 0) {
            $reasons[] = 'missing_cost_snapshot';
        }

        return [
            'project_profit' => BiReport::fmt($projectProfit),
            'internal_time_cost' => BiReport::fmt($internalCost),
            'internal_minutes' => $internalMinutes,
            'internal_missing_snapshot_minutes' => $internalMissingMinutes,
            'internal_missing_snapshot_entries' => $internalMissing->count(),
            'operating_costs_recorded' => $recorded,
            'operating_costs_count' => $costs->count(),
            // Null, never 0, while nothing is recorded: an empty
            // ledger is missing data, not a zero-cost agency.
            'operating_costs_total' => $recorded ? BiReport::fmt($operatingTotal) : null,
            'operating_profit' => $recorded
                ? BiReport::fmt($projectProfit - $internalCost - $operatingTotal)
                : null,
            'by_category' => $byCategory,
            'coverage' => [
                'months_in_period' => count($periodMonths),
                'months_covered' => count($coveredMonths),
                'partial' => $partialCoverage,
            ],
            'includes_staff_cost_total' => BiReport::fmt((float) $staffCosts->sum('converted_amount')),
            'includes_staff_cost_count' => $staffCosts->count(),
            'double_count_risk' => $doubleCountRisk,
            'has_manual_conversion' => $costs->contains(
                fn (OperatingCost $c) => $c->currency !== BiReport::currency()
            ),
            'complete' => $reasons === [],
            'incomplete_reasons' => $reasons,
        ];
    }

    /** @return string[] Y-m labels overlapped by [from, to] */
    private static function monthsBetween(Carbon $from, Carbon $to): array
    {
        $months = [];
        $cursor = $from->copy()->startOfMonth();
        $last = $to->copy()->startOfMonth();
        while ($cursor->lte($last)) {
            $months[] = $cursor->format('Y-m');
            $cursor->addMonth();
        }

        return $months;
    }
}

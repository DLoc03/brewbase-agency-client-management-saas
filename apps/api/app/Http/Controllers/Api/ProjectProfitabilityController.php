<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Support\PassThroughBilling;
use App\Support\ProjectEstimate;
use App\Support\UnbilledRecords;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Project profitability (BE-030, DEC-041 RC-3; docs/TIME_CONTRACT.md
 * section 8). The money block is gated by
 * `projects.profitability.view`, held by no non-Owner role this
 * round because it contains cost-rate-derived figures.
 *
 * Project-detail layout (DEC-047) splits this payload across two
 * zones: Hours & scope (hours/estimate) and Finance (money).
 * Owner receives both; PM, Accountant and a participating Team
 * Member receive hours only — the Member's by_member rows are cut
 * to their own row server-side — with no money keys at all.
 * Sales is refused (no hours zone). Internal time (Lat 2) has no
 * project, so it can never enter these figures, client-linked or
 * not.
 *
 * Time cost = sum(duration_minutes / 60 * cost_rate_snapshot) over
 * entries that carry a snapshot. Entries recorded before rates
 * existed keep null snapshots: their minutes are reported as
 * missing-rate instead of being silently counted as zero cost.
 * Pass-through expenses are recoverable money, shown separately
 * and kept out of the service profit figures.
 *
 * R4 (2026-12-22): "invoiced" here means issued (sent/paid, the
 * BI-1 basis) net of billed pass-through principal — a draft
 * pass-through invoice must not move profit-vs-invoiced, and once
 * issued only its markup counts, never the principal. Collected
 * is net of the principal share of each payment (proportional
 * allocation) so profit-vs-collected follows the same rule. The
 * The project payload's invoiced_total uses the same issued basis
 * since Lat 0 (DEC-045); drafts are reported apart as draft_total.
 *
 * Missing data is never zero (docs/METRIC_DICTIONARY.md): when time
 * entries lack a cost snapshot the profit figures are flagged
 * `profit_complete: false` with the missing minutes beside them, and
 * billable records not linked to any invoice line are reported under
 * `unbilled` so a hand-written paid invoice cannot hide them.
 */
class ProjectProfitabilityController extends Controller
{
    public function show(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $user = $request->user();
        $seesMoney = $user->hasPermission('projects.profitability.view');
        $seesAllMemberHours = $seesMoney || $user->hasAnyRole([
            Role::ADMIN, Role::PROJECT_MANAGER, Role::ACCOUNTANT,
        ]);
        if (! $seesAllMemberHours && ! $user->hasRole(Role::TEAM_MEMBER)) {
            throw new ApiException('FORBIDDEN', 403);
        }

        $entries = TimeEntry::query()
            ->where('entry_type', TimeEntry::TYPE_PROJECT)
            ->where('project_id', $project->id)
            ->with(['membership.user', 'task'])
            ->get();

        $payload = [
            'project' => ['id' => $project->id, 'name' => $project->name],
            'currency' => $project->agency->base_currency,
            'hours' => $this->hours($project, $entries, $seesAllMemberHours
                ? null
                : $user->currentMembership()->id),
        ];

        if ($seesMoney) {
            $payload['money'] = $this->money($project, $entries);
        }

        return response()->json(['data' => $payload]);
    }

    private function hours(Project $project, $entries, ?int $onlyMembershipId = null): array
    {
        // DEC-047: a Team Member sees the project scope bar and
        // totals, but the per-member table is cut to their own row.
        $byMember = $entries
            ->when($onlyMembershipId !== null,
                fn ($rows) => $rows->where('membership_id', $onlyMembershipId))
            ->groupBy('membership_id')->map(fn ($rows) => [
                'membership_id' => $rows->first()->membership_id,
                'name' => $rows->first()->membership?->user?->name,
                'minutes' => (int) $rows->sum('duration_minutes'),
                'billable_minutes' => (int) $rows->where('billable', true)->sum('duration_minutes'),
            ])->values()->all();

        $loggedByTask = $entries->whereNotNull('task_id')
            ->groupBy('task_id')
            ->map(fn ($rows) => (int) $rows->sum('duration_minutes'));

        $tasks = $project->tasks()->get();
        $byTask = $tasks->map(fn ($task) => [
            'task_id' => $task->id,
            'title' => $task->title,
            'estimated_minutes' => $task->estimated_minutes,
            'logged_minutes' => $loggedByTask[$task->id] ?? 0,
        ])->all();

        return [
            'total_minutes' => (int) $entries->sum('duration_minutes'),
            'billable_minutes' => (int) $entries->where('billable', true)->sum('duration_minutes'),
            'non_billable_minutes' => (int) $entries->where('billable', false)->sum('duration_minutes'),
            'estimated_minutes' => (int) $tasks->sum('estimated_minutes'),
            // Lat 1 (BI-101): project-level committed hours vs
            // logged, thresholds and pace forecast. Hours only, so
            // the PM payload carries it too; missing estimate stays
            // null with status not_set, never zero.
            'estimate' => ProjectEstimate::figures($project, $entries, $tasks),
            'by_member' => $byMember,
            'by_task' => $byTask,
        ];
    }

    private function money(Project $project, $entries): array
    {
        $rated = $entries->whereNotNull('cost_rate_snapshot');
        $unrated = $entries->whereNull('cost_rate_snapshot');

        $timeCost = round($rated->sum(
            fn (TimeEntry $e) => $e->duration_minutes / 60 * (float) $e->cost_rate_snapshot
        ), 2);

        $expenses = $project->expenses()->get();
        $internalTotal = round((float) $expenses
            ->where('kind', ProjectExpense::KIND_INTERNAL)->sum('converted_amount'), 2);
        $passThrough = $expenses->where('kind', ProjectExpense::KIND_PASS_THROUGH);
        $passBilled = round((float) $passThrough->whereNotNull('invoice_item_id')
            ->sum('converted_amount'), 2);
        $passSpent = round((float) $passThrough->sum('converted_amount'), 2);

        $budget = $project->budget !== null ? round((float) $project->budget, 2) : null;
        [$invoiced, $collected] = $this->issuedNetOfPassThrough($project);
        $totalCost = round($timeCost + $internalTotal, 2);

        return [
            'budget' => $budget !== null ? $this->fmt($budget) : null,
            'invoiced_total' => $this->fmt($invoiced),
            'collected_total' => $this->fmt($collected),
            'time_cost' => $this->fmt($timeCost),
            'time_cost_missing_rate_minutes' => (int) $unrated->sum('duration_minutes'),
            'time_cost_missing_rate_entries' => $unrated->count(),
            'internal_expenses_total' => $this->fmt($internalTotal),
            'total_cost' => $this->fmt($totalCost),
            'profit_vs_invoiced' => $this->fmt(round($invoiced - $totalCost, 2)),
            'profit_vs_collected' => $this->fmt(round($collected - $totalCost, 2)),
            'margin_percent_vs_invoiced' => $invoiced > 0
                ? round(($invoiced - $totalCost) / $invoiced * 100, 2)
                : null,
            'cost_vs_budget_percent' => $budget !== null && $budget > 0
                ? round($totalCost / $budget * 100, 2)
                : null,
            'profit_complete' => $unrated->isEmpty(),
            'unbilled' => UnbilledRecords::forProject($project),
            'pass_through' => [
                'spent_total' => $this->fmt($passSpent),
                'billed_total' => $this->fmt($passBilled),
                'unbilled_total' => $this->fmt(round($passSpent - $passBilled, 2)),
            ],
        ];
    }

    /**
     * Issued (sent/paid) and collected totals net of billed
     * pass-through principal (R4). Drafts and cancelled invoices
     * count in neither; hand-written lines with no linked expense
     * stay fully counted. A payment's principal share is allocated
     * proportionally to the invoice total.
     *
     * @return array{0: float, 1: float} [invoiced, collected]
     */
    private function issuedNetOfPassThrough(Project $project): array
    {
        $issued = $project->invoices()
            ->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID])
            ->withSum('payments', 'amount')
            ->get();
        $principal = PassThroughBilling::principalByInvoice($issued);

        $invoiced = 0.0;
        $collected = 0.0;
        foreach ($issued as $invoice) {
            $total = (float) $invoice->total;
            $principalGross = PassThroughBilling::grossShare(
                $invoice, $principal[$invoice->id] ?? 0.0);
            $invoiced += $total - $principalGross;

            $paid = (float) ($invoice->payments_sum_amount ?? 0);
            $collected += $total > 0.0
                ? $paid * ($total - $principalGross) / $total
                : $paid;
        }

        return [round($invoiced, 2), round($collected, 2)];
    }

    private function fmt(float $value): string
    {
        return number_format($value, 2, '.', '');
    }
}

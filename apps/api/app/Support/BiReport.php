<?php

namespace App\Support;

use App\Models\Agency;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\TimeEntry;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * BI-1 Profitability & Cash Flow (BE-040, DEC-044; docs/BI_CONTRACT.md).
 * One code path feeds JSON, CSV and drill-down totals so they can
 * never disagree. Computed at read time in tenant scope; no
 * pre-aggregation this round.
 *
 * PO rulings 2026-12-16: draft invoices are NOT issued revenue
 * (reported separately as backlog); pass-through markup counts as
 * project income while the pass-through principal stays out of
 * service profit; profit money stays Owner-only (route permission).
 *
 * R4 (2026-12-22): once a pass-through expense is billed, its line
 * (principal + markup) sits inside the issued invoice total, so
 * revenue excludes linked pass-through lines entirely and the
 * markup keeps counting through the separate markup term — the
 * principal is never revenue and the markup is never counted
 * twice. Unlinked hand-written lines stay ordinary revenue.
 */
class BiReport
{
    public static function agency(): ?Agency
    {
        return Agency::find(Tenant::id());
    }

    public static function timezone(): string
    {
        return self::agency()?->timezone ?: config('app.timezone');
    }

    public static function currency(): ?string
    {
        return self::agency()?->base_currency;
    }

    /**
     * Resolve [from, to] agency-local dates. Default: the last six
     * calendar months including the current one, ending today
     * (PO ruling 11.4).
     *
     * @return array{from: Carbon, to: Carbon, prev_from: Carbon, prev_to: Carbon}
     */
    public static function period(?string $from, ?string $to): array
    {
        $tz = self::timezone();
        $today = Carbon::now($tz)->startOfDay();
        $toDate = $to ? Carbon::parse($to, $tz)->startOfDay() : $today->copy();
        $fromDate = $from
            ? Carbon::parse($from, $tz)->startOfDay()
            : $toDate->copy()->startOfMonth()->subMonths(5);
        $days = $fromDate->diffInDays($toDate) + 1;

        return [
            'from' => $fromDate,
            'to' => $toDate,
            'prev_from' => $fromDate->copy()->subDays($days),
            'prev_to' => $fromDate->copy()->subDay(),
        ];
    }

    public static function fmt(float $value): string
    {
        return number_format(round($value, 2), 2, '.', '');
    }

    /** Delta percent; null when the previous value is zero. */
    public static function delta(float $current, float $previous): ?float
    {
        if (round($previous, 2) === 0.0) {
            return null;
        }

        return round(($current - $previous) / abs($previous) * 100, 2);
    }

    /**
     * Per-project profitability rows for a period plus lifetime.
     * Revenue = issued invoices (sent + paid) by issue_date; drafts
     * separate; cancelled excluded everywhere.
     */
    public static function projectRows(Carbon $from, Carbon $to, ?int $clientId = null, ?string $status = null): Collection
    {
        $projects = Project::query()
            ->with('client:id,name')
            ->when($clientId, fn ($q) => $q->where('client_id', $clientId))
            ->when($status, fn ($q) => $q->where('status', $status))
            ->orderBy('id')
            ->get();

        return $projects->map(fn (Project $project) => self::projectRow($project, $from, $to));
    }

    public static function projectRow(Project $project, Carbon $from, Carbon $to): array
    {
        $period = self::projectFigures($project->id, $from, $to);
        $lifetime = self::projectFigures($project->id, null, null);

        $entries = TimeEntry::query()->where('project_id', $project->id)->get();
        $tasks = $project->tasks()->get();

        return array_merge([
            'project_id' => $project->id,
            'project_name' => $project->name,
            'client_id' => $project->client_id,
            'client_name' => $project->client?->name,
            'status' => $project->status,
        ], self::presentFigures($period), [
            'lifetime' => self::presentFigures($lifetime),
            // Lat 1 (BI-101): committed hours vs lifetime logged,
            // same computation as the profitability screen.
            'estimate' => ProjectEstimate::figures($project, $entries, $tasks),
        ]);
    }

    /** Raw float figures; null bounds mean lifetime (all time). */
    public static function projectFigures(int $projectId, ?Carbon $from, ?Carbon $to): array
    {
        $invoices = Invoice::query()->where('project_id', $projectId)
            ->when($from, fn ($q) => $q->whereBetween('issue_date', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]))
            ->get();
        $issued = $invoices->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID]);
        // R4: linked pass-through lines (principal + markup) are not
        // service revenue; the markup counts via the markup term
        // below, so excluding the whole line avoids double counting.
        $passLines = PassThroughBilling::lineTotalByInvoice($issued);
        $revenue = (float) $issued->sum(
            fn (Invoice $i) => (float) $i->total
                - PassThroughBilling::grossShare($i, $passLines[$i->id] ?? 0.0)
        );
        $draft = (float) $invoices->where('status', Invoice::STATUS_DRAFT)->sum('total');

        $entries = TimeEntry::query()->where('project_id', $projectId)
            ->when($from, fn ($q) => $q->whereBetween('started_at', self::utcBounds($from, $to)))
            ->get();
        $rated = $entries->whereNotNull('cost_rate_snapshot');
        $unrated = $entries->whereNull('cost_rate_snapshot');
        $timeCost = (float) $rated->sum(fn (TimeEntry $e) => $e->duration_minutes / 60 * (float) $e->cost_rate_snapshot);

        $expenses = ProjectExpense::query()->where('project_id', $projectId)
            ->when($from, fn ($q) => $q->whereBetween('spent_on', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]))
            ->get();
        $internal = (float) $expenses->where('kind', ProjectExpense::KIND_INTERNAL)->sum('converted_amount');
        $passThrough = $expenses->where('kind', ProjectExpense::KIND_PASS_THROUGH);
        $passTotal = (float) $passThrough->sum('converted_amount');
        // Markup billed on a cancelled invoice will never be
        // collected, so it is not income; unbilled and draft-billed
        // markup keeps accruing as before. The cancelled lookup is
        // all-time: cancellation can land outside the period while
        // the expense was spent inside it.
        $cancelledItemIds = Invoice::query()->where('project_id', $projectId)
            ->where('status', Invoice::STATUS_CANCELLED)
            ->with('items:id,invoice_id')->get()
            ->flatMap(fn (Invoice $i) => $i->items->pluck('id'))
            ->flip();
        $markup = (float) $passThrough
            ->reject(fn (ProjectExpense $e) => $e->invoice_item_id !== null
                && $cancelledItemIds->has($e->invoice_item_id))
            ->sum(
                fn (ProjectExpense $e) => (float) $e->converted_amount * (float) $e->markup_percent / 100
            );

        $collected = (float) Payment::query()
            ->whereHas('invoice', fn ($q) => $q->where('project_id', $projectId)
                ->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID]))
            ->when($from, fn ($q) => $q->whereBetween('paid_on', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]))
            ->sum('amount');

        $profit = $revenue + $markup - $timeCost - $internal;

        return [
            'revenue' => round($revenue, 2),
            'draft_total' => round($draft, 2),
            'time_cost' => round($timeCost, 2),
            'missing_snapshot_minutes' => (int) $unrated->sum('duration_minutes'),
            'missing_snapshot_entries' => $unrated->count(),
            'internal_expenses' => round($internal, 2),
            'pass_through_total' => round($passTotal, 2),
            'pass_through_markup' => round($markup, 2),
            'profit' => round($profit, 2),
            'margin_percent' => round($revenue, 2) !== 0.0 ? round($profit / $revenue * 100, 2) : null,
            'collected' => round($collected, 2),
            'has_manual_conversion' => $expenses->contains(
                fn (ProjectExpense $e) => $e->currency !== self::currency()
            ),
        ];
    }

    private static function presentFigures(array $f): array
    {
        return [
            'revenue' => self::fmt($f['revenue']),
            'draft_total' => self::fmt($f['draft_total']),
            'time_cost' => self::fmt($f['time_cost']),
            'missing_snapshot_minutes' => $f['missing_snapshot_minutes'],
            'missing_snapshot_entries' => $f['missing_snapshot_entries'],
            'internal_expenses' => self::fmt($f['internal_expenses']),
            'pass_through_total' => self::fmt($f['pass_through_total']),
            'pass_through_markup' => self::fmt($f['pass_through_markup']),
            'profit' => self::fmt($f['profit']),
            'margin_percent' => $f['margin_percent'],
            'collected' => self::fmt($f['collected']),
            'has_manual_conversion' => $f['has_manual_conversion'],
        ];
    }

    /** Sum raw figures across project rows (period figures only). */
    public static function totals(Collection $rows): array
    {
        $sum = fn (string $key) => round($rows->sum(fn ($r) => (float) $r[$key]), 2);
        $revenue = $sum('revenue');
        $profit = $sum('profit');

        return [
            'revenue' => self::fmt($revenue),
            'draft_total' => self::fmt($sum('draft_total')),
            'time_cost' => self::fmt($sum('time_cost')),
            'missing_snapshot_minutes' => (int) $rows->sum('missing_snapshot_minutes'),
            'missing_snapshot_entries' => (int) $rows->sum('missing_snapshot_entries'),
            'internal_expenses' => self::fmt($sum('internal_expenses')),
            'pass_through_total' => self::fmt($sum('pass_through_total')),
            'pass_through_markup' => self::fmt($sum('pass_through_markup')),
            'profit' => self::fmt($profit),
            'margin_percent' => $revenue !== 0.0 ? round($profit / $revenue * 100, 2) : null,
            'collected' => self::fmt($sum('collected')),
        ];
    }

    /** Cash-flow months + totals; issued excludes drafts (separate). */
    public static function cashFlow(Carbon $from, Carbon $to): array
    {
        $issued = self::monthly(Invoice::query()
            ->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID])
            ->whereBetween('issue_date', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]), 'issue_date');
        $draft = self::monthly(Invoice::query()
            ->where('status', Invoice::STATUS_DRAFT)
            ->whereBetween('issue_date', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]), 'issue_date');
        $collected = self::monthly(Payment::query()
            ->whereBetween('paid_on', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]), 'paid_on', 'amount');

        $months = [];
        $cursor = $from->copy()->startOfMonth();
        $last = $to->copy()->startOfMonth();
        while ($cursor->lte($last)) {
            $label = $cursor->format('Y-m');
            $months[] = [
                'month' => $label,
                'issued' => self::fmt($issued[$label] ?? 0),
                'collected' => self::fmt($collected[$label] ?? 0),
                'draft' => self::fmt($draft[$label] ?? 0),
            ];
            $cursor->addMonth();
        }

        $issuedTotal = round(array_sum($issued), 2);
        $collectedTotal = round(array_sum($collected), 2);

        return [
            'months' => $months,
            'totals' => [
                'issued' => self::fmt($issuedTotal),
                'collected' => self::fmt($collectedTotal),
                'draft' => self::fmt(array_sum($draft)),
                'collection_rate_percent' => $issuedTotal !== 0.0
                    ? round($collectedTotal / $issuedTotal * 100, 2) : null,
            ],
        ];
    }

    private static function monthly($query, string $dateColumn, string $amountColumn = 'total'): array
    {
        $rows = $query->selectRaw("{$dateColumn} as bucket_date, SUM({$amountColumn}) as bucket_sum")
            ->groupBy($dateColumn)->pluck('bucket_sum', 'bucket_date');
        $byMonth = [];
        foreach ($rows as $date => $sum) {
            $month = substr((string) $date, 0, 7);
            $byMonth[$month] = ($byMonth[$month] ?? 0.0) + (float) $sum;
        }

        return $byMonth;
    }

    /**
     * Calendar days an invoice is overdue in the agency timezone;
     * <= 0 means not yet due (due today or later, or no due date).
     * Date columns cast to UTC midnight while "today" is agency-local,
     * so comparing instants undercounts by one day in positive-offset
     * timezones (PO acceptance 2026-12-16: an invoice due yesterday
     * read as 0 days overdue and fell out of the drill-down bucket).
     * Compare calendar dates instead, on both the aging card and the
     * drill-down, so their totals always agree.
     */
    public static function daysOverdue(?Carbon $dueDate): int
    {
        if (! $dueDate) {
            return 0;
        }
        $tz = self::timezone();
        $today = Carbon::parse(Carbon::now($tz)->toDateString(), 'UTC');
        $due = Carbon::parse($dueDate->toDateString(), 'UTC');

        return (int) $due->diffInDays($today, false);
    }

    /** Outstanding + aging buckets + draft backlog, at read time. */
    public static function receivables(): array
    {
        $buckets = ['1_30' => 0.0, '31_60' => 0.0, '61_90' => 0.0, 'over_90' => 0.0];
        $counts = ['1_30' => 0, '31_60' => 0, '61_90' => 0, 'over_90' => 0];
        $outstanding = 0.0;
        $notYetDue = 0.0;

        $sent = Invoice::query()->where('status', Invoice::STATUS_SENT)
            ->withSum('payments', 'amount')->get();
        foreach ($sent as $invoice) {
            $balance = $invoice->balanceDue();
            if ($balance <= 0) {
                continue;
            }
            $outstanding += $balance;
            $days = self::daysOverdue($invoice->due_date);
            if ($days <= 0) {
                $notYetDue += $balance;

                continue;
            }
            $key = $days <= 30 ? '1_30' : ($days <= 60 ? '31_60' : ($days <= 90 ? '61_90' : 'over_90'));
            $buckets[$key] += $balance;
            $counts[$key]++;
        }

        return [
            'outstanding_total' => self::fmt($outstanding),
            'not_yet_due_total' => self::fmt($notYetDue),
            'aging' => collect($buckets)->map(fn ($amount, $key) => [
                'bucket' => $key,
                'amount' => self::fmt($amount),
                'invoice_count' => $counts[$key],
            ])->values()->all(),
            'draft_backlog' => self::draftBacklog(),
        ];
    }

    /** Draft invoice backlog (PO 2026-12-16): count, total, oldest age. */
    public static function draftBacklog(): array
    {
        $drafts = Invoice::query()->where('status', Invoice::STATUS_DRAFT)->get();
        $oldest = $drafts->min('created_at');

        return [
            'count' => $drafts->count(),
            'total' => self::fmt((float) $drafts->sum('total')),
            'oldest_created_at' => $oldest?->toIso8601String(),
            'oldest_age_days' => $oldest
                ? (int) Carbon::parse($oldest)->startOfDay()->diffInDays(Carbon::now(self::timezone())->startOfDay())
                : null,
        ];
    }

    public static function dataQuality(Carbon $from, Carbon $to): array
    {
        $entries = TimeEntry::query()
            ->whereBetween('started_at', self::utcBounds($from, $to))->get();
        $totalMinutes = (int) $entries->sum('duration_minutes');
        $missing = $entries->whereNull('cost_rate_snapshot');
        $missingMinutes = (int) $missing->sum('duration_minutes');

        // Internal time (Lat 2) is never unbilled billable time.
        $unbilled = TimeEntry::query()
            ->where('entry_type', TimeEntry::TYPE_PROJECT)
            ->where('billable', true)->whereNull('invoice_item_id')->get();
        $internalMissing = $missing->where('entry_type', TimeEntry::TYPE_INTERNAL);
        $unbilledValue = (float) $unbilled->whereNotNull('billable_rate_snapshot')
            ->sum(fn (TimeEntry $e) => $e->duration_minutes / 60 * (float) $e->billable_rate_snapshot);

        // Lat 1 (BI-101): missing estimate means the project has no
        // committed hours set (null), not that its tasks sum to zero.
        $active = Project::query()->whereIn('status', [Project::STATUS_DRAFT, Project::STATUS_IN_PROGRESS, Project::STATUS_ON_HOLD])->get();
        $missingEstimate = $active->filter(fn (Project $p) => $p->estimated_minutes === null);

        $costNoInvoice = Project::query()->get()->filter(function (Project $p) {
            $hasCost = TimeEntry::query()->where('project_id', $p->id)->exists()
                || ProjectExpense::query()->where('project_id', $p->id)->exists();
            $hasInvoice = Invoice::query()->where('project_id', $p->id)
                ->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID])->exists();

            return $hasCost && ! $hasInvoice;
        });

        $manual = ProjectExpense::query()
            ->whereBetween('spent_on', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->where('currency', '!=', self::currency())->count();

        // Lat 3 (BI-103): operating-ledger completeness for the
        // same period — an empty ledger is missing data, and
        // salary-like records over internal time risk double
        // counting. Totals reconcile with OperatingCosts::summary.
        $operating = OperatingCosts::summary($from, $to, 0.0);

        return [
            'snapshot_coverage_percent' => $totalMinutes > 0
                ? round(($totalMinutes - $missingMinutes) / $totalMinutes * 100, 2) : null,
            'missing_snapshot_minutes' => $missingMinutes,
            'missing_snapshot_entries' => $missing->count(),
            'internal_minutes' => (int) $entries
                ->where('entry_type', TimeEntry::TYPE_INTERNAL)->sum('duration_minutes'),
            'internal_missing_snapshot_minutes' => (int) $internalMissing->sum('duration_minutes'),
            'internal_missing_snapshot_entries' => $internalMissing->count(),
            'unbilled_billable_minutes' => (int) $unbilled->sum('duration_minutes'),
            'unbilled_billable_entries' => $unbilled->count(),
            'unbilled_estimated_value' => self::fmt($unbilledValue),
            'unbilled_missing_rate_minutes' => (int) $unbilled->whereNull('billable_rate_snapshot')->sum('duration_minutes'),
            'active_projects_missing_estimate' => $missingEstimate->count(),
            'projects_with_cost_no_invoice' => $costNoInvoice->count(),
            'manual_conversion_expenses' => $manual,
            'operating_costs_recorded' => $operating['operating_costs_recorded'],
            'operating_costs_count' => $operating['operating_costs_count'],
            'operating_costs_total' => $operating['operating_costs_total'],
            'operating_coverage_months' => $operating['coverage']['months_covered'],
            'operating_period_months' => $operating['coverage']['months_in_period'],
            'operating_partial_coverage' => $operating['coverage']['partial'],
            'operating_double_count_risk' => $operating['double_count_risk'],
            'draft_backlog' => self::draftBacklog(),
        ];
    }

    /** Agency-local day bounds as UTC datetimes for started_at. */
    public static function utcBounds(Carbon $from, Carbon $to): array
    {
        return [
            $from->copy()->startOfDay()->utc(),
            $to->copy()->endOfDay()->utc(),
        ];
    }
}

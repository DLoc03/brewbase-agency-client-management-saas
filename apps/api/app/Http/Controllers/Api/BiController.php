<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\ProjectExpense;
use App\Models\OperatingCost;
use App\Models\TimeEntry;
use App\Support\BiReport;
use App\Support\OperatingCosts;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * BI-1 Profitability & Cash Flow (BE-040, DEC-044; docs/BI_CONTRACT.md).
 * Profitability + data-quality routes carry
 * `projects.profitability.view` (Owner-only this round); cash-flow,
 * aging and invoice/payment drill-down carry `invoices.view`.
 * CSV exports reuse the exact same queries and route permissions.
 */
class BiController extends Controller
{
    public function projects(Request $request): JsonResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = BiReport::projectRows($period['from'], $period['to'], $data['client_id'] ?? null, $data['status'] ?? null);
        $rows = $this->sortRows($rows, $data['sort'] ?? 'profit');
        $prevRows = BiReport::projectRows($period['prev_from'], $period['prev_to'], $data['client_id'] ?? null, $data['status'] ?? null);
        $totals = BiReport::totals($rows);
        $prevTotals = BiReport::totals($prevRows);

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'previous_from' => $period['prev_from']->toDateString(),
            'previous_to' => $period['prev_to']->toDateString(),
            'rows' => $rows->values()->all(),
            'totals' => $totals,
            'previous_totals' => $prevTotals,
            'delta_percent' => [
                'revenue' => BiReport::delta((float) $totals['revenue'], (float) $prevTotals['revenue']),
                'profit' => BiReport::delta((float) $totals['profit'], (float) $prevTotals['profit']),
                'collected' => BiReport::delta((float) $totals['collected'], (float) $prevTotals['collected']),
            ],
            'draft_backlog' => BiReport::draftBacklog(),
            // Lat 3 (BI-103): operating-profit layer over the same
            // period totals — project profit minus internal-time
            // cost minus agency operating costs. This route is
            // already Owner-only, matching operating_costs.view.
            'operating' => OperatingCosts::summary(
                $period['from'], $period['to'],
                (float) $totals['profit'],
                (int) $totals['missing_snapshot_minutes'],
            ),
            'previous_operating' => OperatingCosts::summary(
                $period['prev_from'], $period['prev_to'],
                (float) $prevTotals['profit'],
                (int) $prevTotals['missing_snapshot_minutes'],
            ),
        ]]);
    }

    /**
     * Lat 3 operating profit (Owner-only via operating_costs.view):
     * the three profit layers with completeness flags — missing
     * operating records report null, never zero.
     */
    public function operatingProfit(Request $request): JsonResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $totals = BiReport::totals(BiReport::projectRows($period['from'], $period['to']));
        $prevTotals = BiReport::totals(BiReport::projectRows($period['prev_from'], $period['prev_to']));
        $operating = OperatingCosts::summary(
            $period['from'], $period['to'],
            (float) $totals['profit'], (int) $totals['missing_snapshot_minutes'],
        );
        $previous = OperatingCosts::summary(
            $period['prev_from'], $period['prev_to'],
            (float) $prevTotals['profit'], (int) $prevTotals['missing_snapshot_minutes'],
        );

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'previous_from' => $period['prev_from']->toDateString(),
            'previous_to' => $period['prev_to']->toDateString(),
            'operating' => $operating,
            'previous_operating' => $previous,
            'delta_percent' => [
                'operating_profit' => $operating['operating_profit'] !== null
                    && $previous['operating_profit'] !== null
                    ? BiReport::delta(
                        (float) $operating['operating_profit'],
                        (float) $previous['operating_profit'],
                    ) : null,
            ],
        ]]);
    }

    /** Drill-down: operating records behind the operating layer. */
    public function drillOperatingCosts(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'category' => ['nullable', 'in:'.implode(',', OperatingCost::CATEGORIES)],
        ]);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = OperatingCosts::activeInPeriod(
            $period['from'], $period['to'], $data['category'] ?? null
        );

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'rows' => $rows->map(fn (OperatingCost $c) => OperatingCosts::present($c))->values()->all(),
            'total' => BiReport::fmt((float) $rows->sum('converted_amount')),
        ]]);
    }

    public function operatingProfitExport(Request $request): StreamedResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $totals = BiReport::totals(BiReport::projectRows($period['from'], $period['to']));
        $operating = OperatingCosts::summary(
            $period['from'], $period['to'],
            (float) $totals['profit'], (int) $totals['missing_snapshot_minutes'],
        );
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $labels = OperatingCostController::categoryLabels($vi);
        $rows = [
            [$vi ? 'Lợi nhuận dự án' : 'Project profit', $operating['project_profit']],
            [$vi ? 'Chi phí giờ nội bộ' : 'Internal time cost', $operating['internal_time_cost']],
            [$vi ? 'Chi phí vận hành agency' : 'Agency operating costs', $operating['operating_costs_total']],
            [$vi ? 'Lợi nhuận vận hành' : 'Operating profit', $operating['operating_profit']],
            [$vi ? 'Đầy đủ dữ liệu' : 'Data complete', $operating['complete'] ? ($vi ? 'Có' : 'Yes') : ($vi ? 'Chưa' : 'No')],
        ];
        foreach ($operating['by_category'] as $category) {
            $rows[] = [
                ($vi ? 'Vận hành · ' : 'Operating · ').($labels[$category['category']] ?? $category['category']),
                $category['total'],
            ];
        }

        return $this->csv(
            "bi-operating-profit_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $vi ? ['Chỉ số', 'Số tiền', 'Tiền tệ'] : ['Metric', 'Amount', 'Currency'],
            collect($rows)->map(fn ($r) => [$r[0], $r[1], BiReport::currency()])->all(),
        );
    }

    public function clients(Request $request): JsonResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = $this->clientRows($period['from'], $period['to']);
        $prevRows = $this->clientRows($period['prev_from'], $period['prev_to']);

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'rows' => $rows,
            'totals' => BiReport::totals(collect($rows)),
            'previous_totals' => BiReport::totals(collect($prevRows)),
        ]]);
    }

    public function cashFlow(Request $request): JsonResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $flow = BiReport::cashFlow($period['from'], $period['to']);
        $prev = BiReport::cashFlow($period['prev_from'], $period['prev_to']);

        return response()->json(['data' => array_merge([
            'currency' => BiReport::currency(),
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'previous_totals' => $prev['totals'],
            'delta_percent' => [
                'issued' => BiReport::delta((float) $flow['totals']['issued'], (float) $prev['totals']['issued']),
                'collected' => BiReport::delta((float) $flow['totals']['collected'], (float) $prev['totals']['collected']),
            ],
            'draft_backlog' => BiReport::draftBacklog(),
        ], $flow)]);
    }

    public function aging(): JsonResponse
    {
        return response()->json(['data' => array_merge(
            ['currency' => BiReport::currency()],
            BiReport::receivables(),
        )]);
    }

    public function dataQuality(Request $request): JsonResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);

        return response()->json(['data' => array_merge([
            'currency' => BiReport::currency(),
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
        ], BiReport::dataQuality($period['from'], $period['to']))]);
    }

    /** Drill-down: source invoices (draft backlog / overdue bucket / issued). */
    public function drillInvoices(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['required', 'in:draft,overdue,issued'],
            'bucket' => ['nullable', 'in:1_30,31_60,61_90,over_90'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'project_id' => ['nullable', 'integer'],
            'client_id' => ['nullable', 'integer'],
        ]);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $today = Carbon::now(BiReport::timezone())->startOfDay();

        $query = Invoice::query()->with(['client:id,name', 'project:id,name'])->withSum('payments', 'amount')
            ->when($data['project_id'] ?? null, fn ($q, $v) => $q->where('project_id', $v))
            ->when($data['client_id'] ?? null, fn ($q, $v) => $q->where('client_id', $v));
        if ($data['kind'] === 'draft') {
            $query->where('status', Invoice::STATUS_DRAFT);
        } elseif ($data['kind'] === 'issued') {
            $query->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID])
                ->whereBetween('issue_date', [$period['from']->copy()->startOfDay(), $period['to']->copy()->endOfDay()]);
        } else {
            $query->where('status', Invoice::STATUS_SENT)->where('due_date', '<', $today->toDateString());
        }

        $rows = $query->orderBy('due_date')->orderBy('id')->get()
            ->map(fn (Invoice $i) => [
                'id' => $i->id,
                'number' => $i->number,
                'status' => $i->derivedStatus(),
                'client_id' => $i->client_id,
                'client_name' => $i->client?->name,
                'project_id' => $i->project_id,
                'project_name' => $i->project?->name,
                'issue_date' => $i->issue_date?->toDateString(),
                'due_date' => $i->due_date?->toDateString(),
                'total' => BiReport::fmt((float) $i->total),
                'paid_total' => BiReport::fmt($i->paidTotal()),
                'balance_due' => BiReport::fmt($i->balanceDue()),
                'days_overdue' => max(0, BiReport::daysOverdue($i->due_date)),
            ])
            // Overdue drill-down must list exactly the invoices the
            // aging buckets count: balance still due included.
            ->when($data['kind'] === 'overdue', fn ($rows) => $rows->filter(
                fn ($r) => (float) $r['balance_due'] > 0
            ))
            ->when($data['kind'] === 'overdue' && ($data['bucket'] ?? null), fn ($rows) => $rows->filter(
                fn ($r) => $this->bucketOf($r['days_overdue']) === $data['bucket']
            ))
            ->values();

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'rows' => $rows->all(),
            'total' => BiReport::fmt($rows->sum(fn ($r) => (float) ($data['kind'] === 'overdue' ? $r['balance_due'] : $r['total']))),
        ]]);
    }

    public function drillPayments(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'], 'to' => ['nullable', 'date'],
            'project_id' => ['nullable', 'integer'], 'client_id' => ['nullable', 'integer'],
        ]);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = Payment::query()->with('invoice:id,number,client_id,project_id')
            ->whereBetween('paid_on', [$period['from']->copy()->startOfDay(), $period['to']->copy()->endOfDay()])
            ->when($data['project_id'] ?? null, fn ($q, $v) => $q->whereHas('invoice', fn ($i) => $i->where('project_id', $v)))
            ->when($data['client_id'] ?? null, fn ($q, $v) => $q->whereHas('invoice', fn ($i) => $i->where('client_id', $v)))
            ->orderBy('paid_on')->orderBy('id')->get()
            ->map(fn (Payment $p) => [
                'id' => $p->id,
                'invoice_id' => $p->invoice_id,
                'invoice_number' => $p->invoice?->number,
                'paid_on' => $p->paid_on?->toDateString(),
                'amount' => BiReport::fmt((float) $p->amount),
                'method' => $p->method,
            ]);

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'rows' => $rows->all(),
            'total' => BiReport::fmt($rows->sum(fn ($r) => (float) $r['amount'])),
        ]]);
    }

    /** Drill-down: time entries behind a project's time cost (Owner). */
    public function drillTimeEntries(Request $request): JsonResponse
    {
        $data = $request->validate([
            'project_id' => ['required', 'integer'],
            'from' => ['nullable', 'date'], 'to' => ['nullable', 'date'],
        ]);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = TimeEntry::query()->where('project_id', $data['project_id'])
            ->whereBetween('started_at', BiReport::utcBounds($period['from'], $period['to']))
            ->with('membership.user:id,name')
            ->orderBy('started_at')->orderBy('id')->get()
            ->map(fn (TimeEntry $e) => [
                'id' => $e->id,
                'member_name' => $e->membership?->user?->name,
                'started_at' => $e->started_at?->toIso8601String(),
                'duration_minutes' => $e->duration_minutes,
                'billable' => $e->billable,
                'cost_rate_snapshot' => $e->cost_rate_snapshot !== null ? BiReport::fmt((float) $e->cost_rate_snapshot) : null,
                'cost' => $e->cost_rate_snapshot !== null
                    ? BiReport::fmt($e->duration_minutes / 60 * (float) $e->cost_rate_snapshot) : null,
            ]);

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'rows' => $rows->all(),
            'total_cost' => BiReport::fmt($rows->sum(fn ($r) => (float) ($r['cost'] ?? 0))),
            'missing_snapshot_minutes' => (int) $rows->whereNull('cost')->sum('duration_minutes'),
        ]]);
    }

    /** Drill-down: expenses with original + converted amounts (Owner). */
    public function drillExpenses(Request $request): JsonResponse
    {
        $data = $request->validate([
            'project_id' => ['required', 'integer'],
            'from' => ['nullable', 'date'], 'to' => ['nullable', 'date'],
        ]);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = ProjectExpense::query()->where('project_id', $data['project_id'])
            ->whereBetween('spent_on', [$period['from']->copy()->startOfDay(), $period['to']->copy()->endOfDay()])
            ->orderBy('spent_on')->orderBy('id')->get()
            ->map(fn (ProjectExpense $e) => [
                'id' => $e->id,
                'kind' => $e->kind,
                'category' => $e->category,
                'description' => $e->description,
                'spent_on' => $e->spent_on?->toDateString(),
                'amount' => BiReport::fmt((float) $e->amount),
                'currency' => $e->currency,
                'converted_amount' => BiReport::fmt((float) $e->converted_amount),
                'markup_percent' => (float) $e->markup_percent,
                'markup_amount' => BiReport::fmt((float) $e->converted_amount * (float) $e->markup_percent / 100),
            ]);

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'rows' => $rows->all(),
        ]]);
    }

    public function projectsExport(Request $request): StreamedResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = $this->sortRows(
            BiReport::projectRows($period['from'], $period['to'], $data['client_id'] ?? null, $data['status'] ?? null),
            $data['sort'] ?? 'profit'
        );
        $vi = ($data['locale'] ?? 'vi') === 'vi';

        return $this->csv("bi-profitability-projects_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $vi ? ['Dự án', 'Khách hàng', 'Doanh thu', 'Chi phí giờ', 'Chi nội bộ', 'Chi hộ', 'Markup chi hộ', 'Lợi nhuận', 'Biên %', 'Đã thu', 'Nháp', 'Giờ dự kiến (phút)', 'Giờ đã ghi (phút)', 'Đã dùng %', 'Trạng thái giờ', 'Tiền tệ']
                : ['Project', 'Client', 'Revenue', 'Time cost', 'Internal expenses', 'Pass-through', 'Pass-through markup', 'Profit', 'Margin %', 'Collected', 'Draft', 'Estimated minutes', 'Logged minutes', 'Used %', 'Estimate status', 'Currency'],
            $rows->map(fn ($r) => [$r['project_name'], $r['client_name'], $r['revenue'], $r['time_cost'],
                $r['internal_expenses'], $r['pass_through_total'], $r['pass_through_markup'], $r['profit'],
                $r['margin_percent'], $r['collected'], $r['draft_total'], $r['estimate']['project_estimated_minutes'], $r['estimate']['logged_minutes'], $r['estimate']['used_percent'], $r['estimate']['status'], BiReport::currency()])->all());
    }

    public function clientsExport(Request $request): StreamedResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = collect($this->clientRows($period['from'], $period['to']));
        $vi = ($data['locale'] ?? 'vi') === 'vi';

        return $this->csv("bi-profitability-clients_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $vi ? ['Khách hàng', 'Số dự án', 'Doanh thu', 'Tỷ trọng doanh thu %', 'Chi phí giờ', 'Chi nội bộ', 'Markup chi hộ', 'Lợi nhuận', 'Biên %', 'Đã thu', 'Tiền tệ']
                : ['Client', 'Projects', 'Revenue', 'Revenue share %', 'Time cost', 'Internal expenses', 'Pass-through markup', 'Profit', 'Margin %', 'Collected', 'Currency'],
            $rows->map(fn ($r) => [$r['client_name'], $r['project_count'], $r['revenue'], $r['revenue_share_percent'],
                $r['time_cost'], $r['internal_expenses'], $r['pass_through_markup'], $r['profit'],
                $r['margin_percent'], $r['collected'], BiReport::currency()])->all());
    }

    public function cashFlowExport(Request $request): StreamedResponse
    {
        $data = $this->validatePeriod($request);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $flow = BiReport::cashFlow($period['from'], $period['to']);
        $vi = ($data['locale'] ?? 'vi') === 'vi';

        return $this->csv("bi-cash-flow_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $vi ? ['Tháng', 'Hoá đơn phát hành', 'Tiền đã thu', 'Hoá đơn nháp', 'Tiền tệ']
                : ['Month', 'Issued', 'Collected', 'Draft', 'Estimated minutes', 'Logged minutes', 'Used %', 'Estimate status', 'Currency'],
            collect($flow['months'])->map(fn ($m) => [$m['month'], $m['issued'], $m['collected'], $m['draft'], BiReport::currency()])->all());
    }

    public function agingExport(Request $request): StreamedResponse
    {
        $data = $request->validate(['locale' => ['nullable', 'in:vi,en']]);
        $receivables = BiReport::receivables();
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $labels = $vi
            ? ['1_30' => 'Quá hạn 1–30 ngày', '31_60' => 'Quá hạn 31–60 ngày', '61_90' => 'Quá hạn 61–90 ngày', 'over_90' => 'Quá hạn trên 90 ngày']
            : ['1_30' => 'Overdue 1-30 days', '31_60' => 'Overdue 31-60 days', '61_90' => 'Overdue 61-90 days', 'over_90' => 'Overdue over 90 days'];

        return $this->csv('bi-receivables-aging_'.Carbon::now(BiReport::timezone())->toDateString().'.csv',
            $vi ? ['Nhóm tuổi nợ', 'Số hoá đơn', 'Công nợ', 'Tiền tệ'] : ['Aging bucket', 'Invoices', 'Amount', 'Currency'],
            collect($receivables['aging'])->map(fn ($b) => [$labels[$b['bucket']], $b['invoice_count'], $b['amount'], BiReport::currency()])->all());
    }

    private function clientRows(Carbon $from, Carbon $to): array
    {
        $projectRows = BiReport::projectRows($from, $to);
        $agencyRevenue = $projectRows->sum(fn ($r) => (float) $r['revenue']);

        return $projectRows->groupBy('client_id')->map(function ($rows) use ($agencyRevenue) {
            $totals = BiReport::totals($rows);
            $revenue = (float) $totals['revenue'];

            return array_merge([
                'client_id' => $rows->first()['client_id'],
                'client_name' => $rows->first()['client_name'],
                'project_count' => $rows->count(),
                'revenue_share_percent' => $agencyRevenue !== 0.0
                    ? round($revenue / $agencyRevenue * 100, 2) : null,
            ], $totals);
        })->sortByDesc(fn ($r) => (float) $r['profit'])->values()->all();
    }

    private function sortRows($rows, string $sort)
    {
        $key = in_array($sort, ['profit', 'margin_percent', 'revenue'], true) ? $sort : 'profit';

        return $rows->sortByDesc(fn ($r) => $r[$key] === null ? -INF : (float) $r[$key])->values();
    }

    private function bucketOf(int $days): ?string
    {
        return $days <= 0 ? null : ($days <= 30 ? '1_30' : ($days <= 60 ? '31_60' : ($days <= 90 ? '61_90' : 'over_90')));
    }

    private function validatePeriod(Request $request): array
    {
        return $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'client_id' => ['nullable', 'integer'],
            'status' => ['nullable', 'string'],
            'sort' => ['nullable', 'in:profit,margin_percent,revenue'],
            'locale' => ['nullable', 'in:vi,en'],
        ]);
    }

    private function csv(string $filename, array $headers, array $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($headers, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // UTF-8 BOM for Excel (Vietnamese headers)
            fputcsv($out, $headers);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}

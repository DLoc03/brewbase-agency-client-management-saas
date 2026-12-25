<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OperatingCost;
use App\Models\OperatingCostTemplate;
use App\Support\BiReport;
use App\Support\OperatingCosts;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Lat 3 (BI-103, DEC-045) agency operating-cost ledger.
 * Money permission is Owner-only this round: every route carries
 * operating_costs.view / operating_costs.manage, held by no
 * non-Owner role (config/rbac.php), so API, drill-down and CSV
 * answer 403 for Admin/Accountant/PM/Sales/Member alike.
 * Records are cancelled, never hard-deleted through the API;
 * templates generate real per-period records and editing either
 * side never rewrites the other.
 */
class OperatingCostController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'category' => ['nullable', Rule::in(OperatingCost::CATEGORIES)],
            'status' => ['nullable', Rule::in([...OperatingCost::STATUSES, 'all'])],
        ]);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $status = $data['status'] ?? OperatingCost::STATUS_ACTIVE;

        $rows = OperatingCost::query()
            ->with(['template:id,name', 'membership.user:id,name'])
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($data['category'] ?? null, fn ($q, $v) => $q->where('category', $v))
            ->whereBetween('spent_on', [$period['from']->copy()->startOfDay(), $period['to']->copy()->endOfDay()])
            ->orderByDesc('spent_on')->orderByDesc('id')
            ->get();

        $active = $rows->where('status', OperatingCost::STATUS_ACTIVE);

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'categories' => OperatingCost::CATEGORIES,
            'rows' => $rows->map(fn (OperatingCost $c) => OperatingCosts::present($c))->values()->all(),
            'total' => BiReport::fmt((float) $active->sum('converted_amount')),
            'active_count' => $active->count(),
            'by_category' => collect(OperatingCost::CATEGORIES)->map(function (string $category) use ($active) {
                $categoryRows = $active->where('category', $category);

                return [
                    'category' => $category,
                    'total' => BiReport::fmt((float) $categoryRows->sum('converted_amount')),
                    'count' => $categoryRows->count(),
                ];
            })->values()->all(),
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validateCost($request, required: true);
        $cost = OperatingCost::create(array_merge($data, [
            'template_id' => null,
            'status' => OperatingCost::STATUS_ACTIVE,
            'membership_id' => $request->user()->currentMembership()->id,
        ]));

        return response()->json(['data' => OperatingCosts::present($cost)], 201);
    }

    public function update(Request $request, OperatingCost $operatingCost): JsonResponse
    {
        $data = $this->validateCost($request, required: false);
        // One period only: the template and sibling periods keep
        // their own values (spec section 7).
        $operatingCost->update($data);

        return response()->json(['data' => OperatingCosts::present(
            $operatingCost->load(['template:id,name', 'membership.user:id,name'])
        )]);
    }

    /** Cancel one period's record; the row stays for audit. */
    public function cancel(OperatingCost $operatingCost): JsonResponse
    {
        $operatingCost->update(['status' => OperatingCost::STATUS_CANCELLED]);

        return response()->json(['data' => OperatingCosts::present($operatingCost)]);
    }

    public function reactivate(OperatingCost $operatingCost): JsonResponse
    {
        $operatingCost->update(['status' => OperatingCost::STATUS_ACTIVE]);

        return response()->json(['data' => OperatingCosts::present($operatingCost)]);
    }

    public function templates(): JsonResponse
    {
        $templates = OperatingCostTemplate::query()
            ->withCount('costs')
            ->withMax('costs as last_period_start', 'period_start')
            ->orderByDesc('is_active')->orderBy('name')->orderBy('id')
            ->get();

        return response()->json(['data' => [
            'currency' => BiReport::currency(),
            'rows' => $templates->map(
                fn (OperatingCostTemplate $t) => OperatingCosts::presentTemplate($t)
            )->values()->all(),
        ]]);
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        $data = $this->validateTemplate($request, required: true);
        $generateUntil = $data['generate_until'] ?? null;
        unset($data['generate_until']);

        $template = OperatingCostTemplate::create(array_merge($data, [
            'is_active' => true,
            'membership_id' => $request->user()->currentMembership()->id,
        ]));

        // Default: generate through today so the current period's
        // record exists immediately; future periods are generated
        // explicitly and stay editable one by one.
        $until = $generateUntil
            ? Carbon::parse($generateUntil, BiReport::timezone())
            : Carbon::now(BiReport::timezone());
        $result = OperatingCosts::generate(
            $template, $until, $request->user()->currentMembership()->id
        );

        return response()->json(['data' => array_merge(
            OperatingCosts::presentTemplate($template->loadCount('costs')),
            ['generated_created' => $result['created'], 'generated_skipped' => $result['skipped']],
        )], 201);
    }

    public function updateTemplate(Request $request, OperatingCostTemplate $template): JsonResponse
    {
        $data = $this->validateTemplate($request, required: false);
        unset($data['generate_until']);
        // Future occurrences only: records already generated keep
        // the values they were created/edited with.
        $template->update($data);

        return response()->json(['data' => OperatingCosts::presentTemplate(
            $template->loadCount('costs')
        )]);
    }

    public function generate(Request $request, OperatingCostTemplate $template): JsonResponse
    {
        $data = $request->validate([
            'until' => ['required', 'date'],
        ]);
        if (! $template->is_active) {
            return response()->json(['error' => [
                'code' => 'OPERATING_COST_TEMPLATE_INACTIVE',
                'message' => 'This recurring template is inactive; reactivate it before generating.',
            ]], 422);
        }
        $result = OperatingCosts::generate(
            $template,
            Carbon::parse($data['until'], BiReport::timezone()),
            $request->user()->currentMembership()->id,
        );

        return response()->json(['data' => [
            'template_id' => $template->id,
            'created' => $result['created'],
            'skipped' => $result['skipped'],
            'records' => $result['records']
                ->map(fn (OperatingCost $c) => OperatingCosts::present($c))
                ->values()->all(),
        ]]);
    }

    public function export(Request $request): StreamedResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'category' => ['nullable', Rule::in(OperatingCost::CATEGORIES)],
            'status' => ['nullable', Rule::in([...OperatingCost::STATUSES, 'all'])],
            'locale' => ['nullable', 'in:vi,en'],
        ]);
        $period = BiReport::period($data['from'] ?? null, $data['to'] ?? null);
        $status = $data['status'] ?? OperatingCost::STATUS_ACTIVE;
        $rows = OperatingCost::query()
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($data['category'] ?? null, fn ($q, $v) => $q->where('category', $v))
            ->whereBetween('spent_on', [$period['from']->copy()->startOfDay(), $period['to']->copy()->endOfDay()])
            ->orderBy('spent_on')->orderBy('id')->get();
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $labels = self::categoryLabels($vi);

        return $this->csv(
            "operating-costs_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $vi
                ? ['Tên', 'Danh mục', 'Kỳ từ', 'Kỳ đến', 'Ngày chi', 'Số tiền', 'Tiền tệ gốc', 'Quy đổi', 'Tiền tệ', 'Trạng thái', 'Gồm chi phí nhân sự', 'Ghi chú']
                : ['Name', 'Category', 'Period from', 'Period to', 'Spent on', 'Amount', 'Original currency', 'Converted', 'Currency', 'Status', 'Includes staff cost', 'Notes'],
            $rows->map(fn (OperatingCost $c) => [
                $c->name, $labels[$c->category] ?? $c->category,
                $c->period_start?->toDateString(), $c->period_end?->toDateString(),
                $c->spent_on?->toDateString(), BiReport::fmt((float) $c->amount),
                $c->currency, BiReport::fmt((float) $c->converted_amount),
                BiReport::currency(), $c->status,
                $c->includes_staff_cost ? ($vi ? 'Có' : 'Yes') : ($vi ? 'Không' : 'No'),
                $c->notes,
            ])->all(),
        );
    }

    public static function categoryLabels(bool $vi): array
    {
        return $vi ? [
            'premises' => 'Mặt bằng', 'software' => 'Phần mềm',
            'marketing' => 'Marketing', 'equipment' => 'Thiết bị',
            'external_services' => 'Dịch vụ ngoài', 'other' => 'Khác',
        ] : [
            'premises' => 'Premises', 'software' => 'Software',
            'marketing' => 'Marketing', 'equipment' => 'Equipment',
            'external_services' => 'External services', 'other' => 'Other',
        ];
    }

    private function validateCost(Request $request, bool $required): array
    {
        $rule = $required ? 'required' : 'sometimes';
        $data = $request->validate([
            'category' => [$rule, Rule::in(OperatingCost::CATEGORIES)],
            'name' => [$rule, 'string', 'max:150'],
            'amount' => [$rule, 'numeric', 'min:0'],
            'currency' => [$rule, 'string', 'size:3', 'alpha'],
            'converted_amount' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'period_start' => [$rule, 'date'],
            'period_end' => [$rule, 'date', 'after_or_equal:period_start'],
            'spent_on' => ['sometimes', 'nullable', 'date'],
            'includes_staff_cost' => ['sometimes', 'boolean'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        return $this->normalizeMoney($data, $required);
    }

    private function validateTemplate(Request $request, bool $required): array
    {
        $rule = $required ? 'required' : 'sometimes';
        $data = $request->validate([
            'category' => [$rule, Rule::in(OperatingCost::CATEGORIES)],
            'name' => [$rule, 'string', 'max:150'],
            'amount' => [$rule, 'numeric', 'min:0'],
            'currency' => [$rule, 'string', 'size:3', 'alpha'],
            'converted_amount' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'frequency' => [$rule, Rule::in(OperatingCostTemplate::FREQUENCIES)],
            'starts_on' => [$rule, 'date'],
            'ends_on' => ['sometimes', 'nullable', 'date', 'after_or_equal:starts_on'],
            'includes_staff_cost' => ['sometimes', 'boolean'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
            'generate_until' => ['sometimes', 'nullable', 'date'],
        ]);

        return $this->normalizeMoney($data, $required);
    }

    private function normalizeMoney(array $data, bool $required): array
    {
        if (isset($data['currency'])) {
            $data['currency'] = strtoupper($data['currency']);
        }
        // Same-currency default, like project expenses: an omitted
        // conversion means the amount already is base currency.
        // Applies on update too — the form leaves the field blank
        // for base-currency rows, so without this an edited amount
        // (100 -> 150) kept the stale converted value (100).
        if (($data['converted_amount'] ?? null) === null && isset($data['amount'])
            && (! isset($data['currency'])
                || strtoupper($data['currency']) === strtoupper((string) BiReport::currency()))) {
            $data['converted_amount'] = $data['amount'];
        }
        if ($required && empty($data['spent_on']) && isset($data['period_start'])) {
            $data['spent_on'] = $data['period_start'];
        }
        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }

        return $data;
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

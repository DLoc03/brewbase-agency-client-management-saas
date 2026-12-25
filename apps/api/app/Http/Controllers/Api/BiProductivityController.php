<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Task;
use App\Models\TimeEntry;
use App\Support\BiProductivity;
use App\Support\BiReport;
use App\Support\CapacityCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * BI-2 Productivity & Capacity (BE-041, DEC-044; docs/BI_CONTRACT.md
 * section 6). Routes carry `workload.view` (Owner/Admin/PM/Team
 * Member; Sales/Accountant blocked). Scope inside: whole team for
 * Owner/Admin/PM, own row only otherwise. Unbilled money is
 * Owner-only and omitted from payloads/CSV for everyone else.
 * CSV reuses the exact same queries and scope as the screen.
 * Lat 2 (BI-102): hour figures split project billable / project
 * non-billable / internal; internal operating cost is Owner-only
 * money, cut server-side from JSON and CSV alike; drill-down
 * carries no money for anyone.
 */
class BiProductivityController extends Controller
{
    public function people(Request $request): JsonResponse
    {
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        [$rows, $memberships, $entries] = BiProductivity::peopleRows($request->user(), $period, $data);
        $prevPeriod = ['from' => $period['prev_from'], 'to' => $period['prev_to'],
            'days' => $period['days']];
        [$prevRows] = BiProductivity::peopleRows($request->user(), $prevPeriod, $data);
        $money = BiProductivity::seesMoney($request->user());
        $totals = BiProductivity::peopleTotals($rows, $money);
        $prevTotals = BiProductivity::peopleTotals($prevRows, $money);

        return response()->json(['data' => [
            'currency' => $money ? BiReport::currency() : null,
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'previous_from' => $period['prev_from']->toDateString(),
            'previous_to' => $period['prev_to']->toDateString(),
            'rows' => $rows,
            'totals' => $totals,
            'previous_totals' => $prevTotals,
            'delta_percent' => [
                'logged_minutes' => BiReport::delta($totals['logged_minutes'], $prevTotals['logged_minutes']),
                'billable_minutes' => BiReport::delta($totals['billable_minutes'], $prevTotals['billable_minutes']),
            ],
            'data_quality' => BiProductivity::dataQuality($memberships, $entries, $period),
        ]]);
    }

    public function teams(Request $request): JsonResponse
    {
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = BiProductivity::teamRows($request->user(), $period, $data);
        [$peopleRows] = BiProductivity::peopleRows(
            $request->user(), $period, array_diff_key($data, ['team_id' => true])
        );
        $money = BiProductivity::seesMoney($request->user());

        return response()->json(['data' => [
            'currency' => $money ? BiReport::currency() : null,
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'rows' => $rows,
            // Distinct-people agency total; team rows double-count
            // multi-team members and must never be summed (11.5).
            'agency_totals' => BiProductivity::peopleTotals($peopleRows, $money),
            'teams_overlap' => true,
        ]]);
    }

    public function trend(Request $request): JsonResponse
    {
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $granularity = $data['granularity'] ?? 'week';
        $buckets = BiProductivity::trend($request->user(), $period, $granularity, $data);
        $prevPeriod = ['from' => $period['prev_from'], 'to' => $period['prev_to'],
            'days' => $period['days']];
        [$prevRows] = BiProductivity::peopleRows($request->user(), $prevPeriod, $data);
        [$rows] = BiProductivity::peopleRows($request->user(), $period, $data);
        $money = BiProductivity::seesMoney($request->user());
        $totals = BiProductivity::peopleTotals($rows, $money);
        $prevTotals = BiProductivity::peopleTotals($prevRows, $money);

        return response()->json(['data' => [
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'granularity' => $granularity,
            'buckets' => $buckets,
            'totals' => $totals,
            'previous_totals' => $prevTotals,
            'delta_percent' => [
                'logged_minutes' => BiReport::delta($totals['logged_minutes'], $prevTotals['logged_minutes']),
                'billable_minutes' => BiReport::delta($totals['billable_minutes'], $prevTotals['billable_minutes']),
            ],
        ]]);
    }

    public function unbilled(Request $request): JsonResponse
    {
        $data = $this->validateFilters($request);
        $money = BiProductivity::seesMoney($request->user());

        return response()->json(['data' => array_merge(
            ['currency' => $money ? BiReport::currency() : null],
            BiProductivity::unbilledReport($request->user(), $data),
        )]);
    }

    /**
     * Drill-down: source time entries behind an hour figure.
     * Filters user_id / billable / unbilled keep period + scope;
     * unbilled without explicit dates is all-time backlog. No rate
     * or money fields ever leave here (PM-safe).
     */
    public function drillTimeEntries(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'user_id' => ['nullable', 'integer'],
            'team_id' => ['nullable', 'integer'],
            'project_id' => ['nullable', 'integer'],
            'client_id' => ['nullable', 'integer'],
            'billable' => ['nullable', 'boolean'],
            'unbilled' => ['nullable', 'boolean'],
            'entry_type' => ['nullable', 'in:project,internal'],
            'internal_activity_key' => ['nullable', 'string'],
            'internal_activity_category_id' => ['nullable', 'integer'],
            'lead_id' => ['nullable', 'integer'],
        ]);
        $memberships = BiProductivity::memberships($request->user(), $data);
        $allTime = ! empty($data['unbilled']) && empty($data['from']) && empty($data['to']);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);

        $rows = TimeEntry::query()
            ->whereIn('membership_id', $memberships->pluck('id'))
            ->when(! $allTime, fn ($q) => $q->whereBetween(
                'started_at', BiReport::utcBounds($period['from'], $period['to'])
            ))
            ->when(! empty($data['project_id']), fn ($q) => $q->where('project_id', $data['project_id']))
            ->when(! empty($data['client_id']), fn ($q) => $q->where(
                fn ($inner) => $inner
                    ->whereHas('project', fn ($p) => $p->where('client_id', $data['client_id']))
                    ->orWhere('client_id', $data['client_id'])
            ))
            ->when(! empty($data['entry_type']),
                fn ($q) => $q->where('entry_type', $data['entry_type']))
            ->when(! empty($data['internal_activity_key']),
                fn ($q) => $q->where('internal_activity_key', $data['internal_activity_key']))
            ->when(! empty($data['internal_activity_category_id']),
                fn ($q) => $q->where('internal_activity_category_id', $data['internal_activity_category_id']))
            ->when(! empty($data['lead_id']),
                fn ($q) => $q->where('lead_id', $data['lead_id']))
            ->when(array_key_exists('billable', $data) && $data['billable'] !== null,
                fn ($q) => $q->where('billable', (bool) $data['billable']))
            ->when(! empty($data['unbilled']),
                fn ($q) => $q->where('entry_type', TimeEntry::TYPE_PROJECT)
                    ->where('billable', true)->whereNull('invoice_item_id'))
            ->with(['membership.user:id,name', 'project:id,name', 'task:id,title',
                'internalActivityCategory:id,name', 'client:id,name', 'lead:id,name,company_name'])
            ->orderBy('started_at')->orderBy('id')->get()
            ->map(fn (TimeEntry $e) => [
                'id' => $e->id,
                'user_id' => $e->membership?->user_id,
                'member_name' => $e->membership?->user?->name,
                'project_id' => $e->project_id,
                'project_name' => $e->project?->name,
                'task_id' => $e->task_id,
                'task_title' => $e->task?->title,
                'entry_type' => $e->entry_type,
                'internal_activity_key' => $e->internal_activity_key,
                'internal_activity_category_id' => $e->internal_activity_category_id,
                'internal_activity_category_name' => $e->internalActivityCategory?->name,
                'client_id' => $e->client_id,
                'client_name' => $e->client?->name,
                'lead_id' => $e->lead_id,
                'lead_name' => $e->lead?->name,
                'started_at' => $e->started_at?->toIso8601String(),
                'duration_minutes' => $e->duration_minutes,
                'billable' => $e->billable,
                'unbilled' => $e->entry_type === TimeEntry::TYPE_PROJECT
                    && $e->billable && $e->invoice_item_id === null,
                'age_days' => BiProductivity::entryAgeDays($e),
                'missing_snapshot' => $e->cost_rate_snapshot === null,
            ]);

        return response()->json(['data' => [
            'rows' => $rows->values()->all(),
            'total_minutes' => (int) $rows->sum('duration_minutes'),
            'billable_minutes' => (int) $rows
                ->where('entry_type', TimeEntry::TYPE_PROJECT)
                ->where('billable', true)->sum('duration_minutes'),
            'project_non_billable_minutes' => (int) $rows
                ->where('entry_type', TimeEntry::TYPE_PROJECT)
                ->where('billable', false)->sum('duration_minutes'),
            'internal_minutes' => (int) $rows
                ->where('entry_type', TimeEntry::TYPE_INTERNAL)
                ->sum('duration_minutes'),
        ]]);
    }

    /** Drill-down: open assigned tasks behind remaining estimate. */
    public function drillCommittedTasks(Request $request): JsonResponse
    {
        $data = $request->validate(['user_id' => ['nullable', 'integer']]);
        $memberships = BiProductivity::memberships($request->user(), $data);
        $rows = $memberships->flatMap(function ($m) {
            return BiProductivity::openAssignedTasks($m->user_id)
                ->map(fn (Task $t) => [
                    'id' => $t->id,
                    'user_id' => $m->user_id,
                    'member_name' => $m->user->name,
                    'project_id' => $t->project_id,
                    'project_name' => $t->project?->name,
                    'title' => $t->title,
                    'status' => $t->status,
                    'due_date' => $t->due_date?->toDateString(),
                    'estimated_minutes' => $t->estimated_minutes,
                    'logged_minutes' => (int) $t->logged_minutes,
                    'remaining_estimate_minutes' => $t->estimated_minutes !== null
                        ? max($t->estimated_minutes - (int) $t->logged_minutes, 0) : 0,
                ]);
        })->values();

        return response()->json(['data' => [
            'rows' => $rows->all(),
            'total_remaining_estimate_minutes' => (int) $rows->sum('remaining_estimate_minutes'),
        ]]);
    }

    /**
     * Drill-down (Lat 4, BI-104): holiday / leave / make-up source
     * records behind a member's real capacity in the period, with
     * effective minutes after the priority caps. Totals reconcile
     * with the people row; pending leave is listed at effective 0.
     * Same scope as the people table; no money anywhere.
     */
    public function drillCapacity(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'user_id' => ['nullable', 'integer'],
            'team_id' => ['nullable', 'integer'],
        ]);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $memberships = BiProductivity::memberships($request->user(), $data);
        $figures = CapacityCalendar::figuresForMany(
            $memberships, $period['from'], $period['to']
        );

        $rows = [];
        foreach ($memberships as $membership) {
            foreach (CapacityCalendar::drillRows(
                $membership, $period['from'], $period['to']
            ) as $row) {
                $rows[] = array_merge($row, [
                    'membership_id' => $membership->id,
                    'user_id' => $membership->user_id,
                    'member_name' => $membership->user->name,
                ]);
            }
        }

        return response()->json(['data' => [
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'rows' => $rows,
            'members' => $memberships->map(fn ($m) => array_merge([
                'membership_id' => $m->id,
                'user_id' => $m->user_id,
                'member_name' => $m->user->name,
            ], $figures[$m->id]))->values()->all(),
            'total_effective_minutes' => (int) collect($rows)
                ->sum('effective_minutes'),
        ]]);
    }

    public function peopleExport(Request $request): StreamedResponse
    {
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        [$rows] = BiProductivity::peopleRows($request->user(), $period, $data);
        $money = BiProductivity::seesMoney($request->user());
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $headers = $vi
            ? ['Thành viên', 'Giờ đã ghi (phút)', 'Giờ dự án tính phí (phút)',
                'Giờ dự án không tính phí (phút)', 'Giờ nội bộ (phút)',
                'Tỉ lệ giờ tính phí %', 'Lịch kỳ (phút)', 'Ngày lễ (phút)',
                'Nghỉ đã xác nhận (phút)', 'Làm bù (phút)',
                'Sức chứa kỳ (phút)', 'Sức chứa đầy đủ', 'Mức dùng sức chứa %',
                'Giờ cam kết tuần (phút)', 'Giờ chưa xuất (phút)']
            : ['Member', 'Logged minutes', 'Project billable minutes',
                'Project non-billable minutes', 'Internal minutes',
                'Billable ratio %', 'Scheduled minutes', 'Holiday minutes',
                'Confirmed leave minutes', 'Make-up minutes',
                'Period capacity minutes', 'Capacity complete', 'Capacity utilization %',
                'Committed week minutes', 'Unbilled minutes'];
        if ($money) {
            $headers[] = $vi ? 'Giá trị giờ chưa xuất' : 'Unbilled estimated value';
            $headers[] = $vi ? 'Chi phí giờ nội bộ' : 'Internal time cost';
            $headers[] = $vi ? 'Giờ nội bộ thiếu snapshot (phút)' : 'Internal missing-snapshot minutes';
            $headers[] = $vi ? 'Tiền tệ' : 'Currency';
        }

        return $this->csv(
            "bi-productivity-people_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $headers,
            collect($rows)->map(function ($r) use ($money, $vi) {
                $row = [$r['name'], $r['logged_minutes'], $r['project_billable_minutes'],
                    $r['project_non_billable_minutes'], $r['internal_minutes'],
                    $r['billable_ratio_percent'],
                    $r['scheduled_minutes'], $r['holiday_minutes'],
                    $r['leave_minutes'], $r['makeup_minutes'],
                    $r['period_capacity_minutes'],
                    $r['capacity_complete'] ? ($vi ? 'Có' : 'Yes') : ($vi ? 'Không' : 'No'),
                    $r['capacity_utilization_percent'],
                    $r['committed_week']['committed_minutes'], $r['unbilled_minutes']];
                if ($money) {
                    $row[] = $r['unbilled_estimated_value'];
                    $row[] = $r['internal_cost'];
                    $row[] = $r['internal_missing_snapshot_minutes'];
                    $row[] = BiReport::currency();
                }

                return $row;
            })->all()
        );
    }

    public function teamsExport(Request $request): StreamedResponse
    {
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $rows = BiProductivity::teamRows($request->user(), $period, $data);
        $money = BiProductivity::seesMoney($request->user());
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $headers = $vi
            ? ['Nhóm', 'Thành viên', 'Giờ đã ghi (phút)', 'Giờ dự án tính phí (phút)',
                'Giờ dự án không tính phí (phút)', 'Giờ nội bộ (phút)',
                'Tỉ lệ giờ tính phí %', 'Lịch kỳ (phút)', 'Ngày lễ (phút)',
                'Nghỉ đã xác nhận (phút)', 'Làm bù (phút)',
                'Sức chứa kỳ (phút)', 'Sức chứa đầy đủ', 'Mức dùng sức chứa %',
                'Giờ chưa xuất (phút)']
            : ['Team', 'Members', 'Logged minutes', 'Project billable minutes',
                'Project non-billable minutes', 'Internal minutes',
                'Billable ratio %', 'Scheduled minutes', 'Holiday minutes',
                'Confirmed leave minutes', 'Make-up minutes',
                'Period capacity minutes', 'Capacity complete', 'Capacity utilization %',
                'Unbilled minutes'];
        if ($money) {
            $headers[] = $vi ? 'Giá trị giờ chưa xuất' : 'Unbilled estimated value';
            $headers[] = $vi ? 'Chi phí giờ nội bộ' : 'Internal time cost';
            $headers[] = $vi ? 'Giờ nội bộ thiếu snapshot (phút)' : 'Internal missing-snapshot minutes';
            $headers[] = $vi ? 'Tiền tệ' : 'Currency';
        }

        return $this->csv(
            "bi-productivity-teams_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $headers,
            collect($rows)->map(function ($r) use ($money, $vi) {
                $row = [$r['team_name'], $r['member_count'], $r['logged_minutes'],
                    $r['project_billable_minutes'], $r['project_non_billable_minutes'],
                    $r['internal_minutes'], $r['billable_ratio_percent'],
                    $r['scheduled_minutes'], $r['holiday_minutes'],
                    $r['leave_minutes'], $r['makeup_minutes'],
                    $r['period_capacity_minutes'],
                    $r['capacity_complete'] ? ($vi ? 'Có' : 'Yes') : ($vi ? 'Không' : 'No'),
                    $r['capacity_utilization_percent'],
                    $r['unbilled_minutes']];
                if ($money) {
                    $row[] = $r['unbilled_estimated_value'];
                    $row[] = $r['internal_cost'];
                    $row[] = $r['internal_missing_snapshot_minutes'];
                    $row[] = BiReport::currency();
                }

                return $row;
            })->all()
        );
    }

    public function trendExport(Request $request): StreamedResponse
    {
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $buckets = BiProductivity::trend(
            $request->user(), $period, $data['granularity'] ?? 'week', $data
        );
        $vi = ($data['locale'] ?? 'vi') === 'vi';

        return $this->csv(
            "bi-productivity-trend_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $vi ? ['Kỳ', 'Giờ đã ghi (phút)', 'Giờ dự án tính phí (phút)',
                'Giờ dự án không tính phí (phút)', 'Giờ nội bộ (phút)',
                'Tỉ lệ giờ tính phí %', 'Lịch (phút)', 'Ngày lễ (phút)',
                'Nghỉ đã xác nhận (phút)', 'Làm bù (phút)',
                'Sức chứa (phút)', 'Sức chứa đầy đủ', 'Mức dùng sức chứa %']
                : ['Period', 'Logged minutes', 'Project billable minutes',
                    'Project non-billable minutes', 'Internal minutes',
                    'Billable ratio %', 'Scheduled minutes', 'Holiday minutes',
                    'Confirmed leave minutes', 'Make-up minutes',
                    'Capacity minutes', 'Capacity complete', 'Capacity utilization %'],
            collect($buckets)->map(fn ($b) => [$b['label'], $b['logged_minutes'],
                $b['project_billable_minutes'], $b['project_non_billable_minutes'],
                $b['internal_minutes'], $b['billable_ratio_percent'],
                $b['scheduled_minutes'], $b['holiday_minutes'],
                $b['leave_minutes'], $b['makeup_minutes'],
                $b['capacity_minutes'],
                $b['capacity_complete'] ? ($vi ? 'Có' : 'Yes') : ($vi ? 'Không' : 'No'),
                $b['capacity_utilization_percent']])->all()
        );
    }

    public function unbilledExport(Request $request): StreamedResponse
    {
        $data = $this->validateFilters($request);
        $report = BiProductivity::unbilledReport($request->user(), $data);
        $money = BiProductivity::seesMoney($request->user());
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $headers = $vi
            ? ['Dự án', 'Giờ chưa xuất (phút)', 'Số bản ghi', 'Thiếu đơn giá (phút)']
            : ['Project', 'Unbilled minutes', 'Entries', 'Missing rate minutes'];
        if ($money) {
            $headers[] = $vi ? 'Giá trị ước tính' : 'Estimated value';
            $headers[] = $vi ? 'Tiền tệ' : 'Currency';
        }

        return $this->csv(
            'bi-productivity-unbilled_'.now(BiReport::timezone())->toDateString().'.csv',
            $headers,
            collect($report['by_project'])->map(function ($r) use ($money) {
                $row = [$r['project_name'], $r['minutes'], $r['entries'], $r['missing_rate_minutes']];
                if ($money) {
                    $row[] = $r['estimated_value'];
                    $row[] = BiReport::currency();
                }

                return $row;
            })->all()
        );
    }

    private function validateFilters(Request $request): array
    {
        return $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'user_id' => ['nullable', 'integer'],
            'team_id' => ['nullable', 'integer'],
            'project_id' => ['nullable', 'integer'],
            'client_id' => ['nullable', 'integer'],
            'granularity' => ['nullable', 'in:week,month'],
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

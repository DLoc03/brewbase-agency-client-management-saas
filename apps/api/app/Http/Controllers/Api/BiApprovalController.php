<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ApprovalRequest;
use App\Support\ApiError;
use App\Support\BiApprovals;
use App\Support\BiProductivity;
use App\Support\BiReport;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * BI-3 Approval Operations (BE-042, DEC-044; docs/BI_CONTRACT.md
 * section 7). No single route permission expresses the surface:
 * Owner/Admin/PM enter via portal.approvals.manage (whole agency),
 * a Team Member sees only visible projects, Sales/Accountant are
 * blocked even though they hold invoices.view. Financial data
 * behind the download lock follows invoices.view independently
 * and its keys are omitted entirely without it — API, drill-down
 * and CSV alike. Drill-down paginates server-side; totals always
 * cover the whole filtered set, never just the page.
 */
class BiApprovalController extends Controller
{
    public function summary(Request $request): JsonResponse|StreamedResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $cohort = BiApprovals::cohort($request->user(), $period, $data);
        $prevPeriod = ['from' => $period['prev_from'], 'to' => $period['prev_to'],
            'days' => $period['days']];
        $prevCohort = BiApprovals::cohort($request->user(), $prevPeriod, $data);
        $figures = BiApprovals::figures($cohort);
        $prevFigures = BiApprovals::figures($prevCohort);
        $pending = BiApprovals::pendingReport($request->user(), $data);
        $locked = BiApprovals::lockedFiles($request->user(), $data);

        return response()->json(['data' => [
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'previous_from' => $period['prev_from']->toDateString(),
            'previous_to' => $period['prev_to']->toDateString(),
            'figures' => $figures,
            'previous_figures' => $prevFigures,
            'delta_percent' => [
                'sent_count' => BiReport::delta($figures['sent_count'], $prevFigures['sent_count']),
                'median_response_hours' => $figures['median_response_hours'] !== null
                    && $prevFigures['median_response_hours'] !== null
                    ? BiReport::delta($figures['median_response_hours'], $prevFigures['median_response_hours'])
                    : null,
            ],
            'by_object_type' => collect(['file', 'milestone', 'text'])->map(fn ($type) => array_merge(
                ['object_type' => $type],
                BiApprovals::figures($cohort->filter(
                    fn (ApprovalRequest $r) => BiApprovals::objectType($r) === $type
                ))
            ))->all(),
            'repeat_requests' => BiApprovals::repeatFigures($request->user(), $period, $data),
            'batch_rounds' => BiApprovals::batchRoundFigures($request->user(), $period, $data),
            'pending' => $pending,
            'locked_files' => $locked['totals'],
            'manual_unlocks_count' => BiApprovals::manualUnlocks($request->user(), $period, $data),
            'data_quality' => BiApprovals::dataQuality($cohort, $pending),
        ]]);
    }

    public function clients(Request $request): JsonResponse|StreamedResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);

        return response()->json(['data' => [
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'rows' => $this->clientRows($request, $period, $data),
        ]]);
    }

    public function projects(Request $request): JsonResponse|StreamedResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);

        return response()->json(['data' => [
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'rows' => $this->projectRows($request, $period, $data),
        ]]);
    }

    public function trend(Request $request): JsonResponse|StreamedResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $granularity = $data['granularity'] ?? 'week';

        return response()->json(['data' => [
            'from' => $period['from']->toDateString(),
            'to' => $period['to']->toDateString(),
            'granularity' => $granularity,
            'buckets' => $this->trendBuckets($request, $period, $granularity, $data),
        ]]);
    }

    public function pending(Request $request): JsonResponse|StreamedResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);

        return response()->json(['data' => BiApprovals::pendingReport($request->user(), $data)]);
    }

    public function lockedFiles(Request $request): JsonResponse|StreamedResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $locked = BiApprovals::lockedFiles($request->user(), $data);

        return response()->json(['data' => array_merge($locked, [
            'manual_unlocks_count' => BiApprovals::manualUnlocks($request->user(), $period, $data),
        ])]);
    }

    /**
     * Drill-down: source approval requests, paginated server-side.
     * Filters: period cohort by default; status / group (pending
     * backlog groups, ignoring the period) / client / project /
     * object_type. Totals cover the whole filtered set.
     */
    public function drillApprovals(Request $request): JsonResponse|StreamedResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'client_id' => ['nullable', 'integer'],
            'project_id' => ['nullable', 'integer'],
            'status' => ['nullable', 'in:pending,approved,changes_requested'],
            'group' => ['nullable', 'in:pending,overdue,due_today,due_soon,long_wait,long_wait_no_due,no_due_date'],
            'object_type' => ['nullable', 'in:file,milestone,text'],
            // Khoi B: drill into one primary revision reason, or
            // the unclassified queue behind the BI-3 reason block.
            'reason' => ['nullable', 'in:client_change,agency_error,scope_addition,other,unclassified'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $query = BiApprovals::withExtensionCount(BiApprovals::query($request->user(), $data))
            ->with(['project:id,client_id,name', 'project.client:id,name',
                'file:id,version_group_id,version_number,original_name',
                'milestone:id,name', 'creator:id,name', 'responder:id,name',
                'deliveryBatch:id,title', 'revisionClassifications.classifier:id,name']);
        if (! empty($data['group'])) {
            $query->where('status', ApprovalRequest::STATUS_PENDING);
            $this->applyPendingGroup($query, $data['group']);
        } else {
            $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
            $query->whereBetween('created_at', BiReport::utcBounds($period['from'], $period['to']))
                ->when(! empty($data['status']), fn ($q) => $q->where('status', $data['status']));
        }
        $query->when(($data['object_type'] ?? null) === 'file', fn ($q) => $q->whereNotNull('file_id'))
            ->when(($data['object_type'] ?? null) === 'milestone', fn ($q) => $q->whereNotNull('milestone_id'))
            ->when(($data['object_type'] ?? null) === 'text',
                fn ($q) => $q->whereNull('file_id')->whereNull('milestone_id'));

        $all = (clone $query)->orderBy('created_at')->orderBy('id')->get();
        if (! empty($data['reason'])) {
            $all = $all->filter(function (ApprovalRequest $r) use ($data) {
                if ($r->status !== ApprovalRequest::STATUS_CHANGES_REQUESTED) {
                    return false;
                }
                $primary = BiApprovals::primaryReason($r);

                return $data['reason'] === 'unclassified'
                    ? $primary === null
                    : $primary === $data['reason'];
            })->values();
        }
        $perPage = (int) ($data['per_page'] ?? 15);
        $page = (int) ($data['page'] ?? 1);
        $rows = $all->slice(($page - 1) * $perPage, $perPage)
            ->map(fn (ApprovalRequest $r) => $this->presentRequest($r))->values();

        return response()->json(['data' => [
            'rows' => $rows->all(),
            'total' => $all->count(),
            'page' => $page,
            'per_page' => $perPage,
            'last_page' => max(1, (int) ceil($all->count() / $perPage)),
            'figures' => BiApprovals::figures($all),
        ]]);
    }

    public function clientsExport(Request $request): StreamedResponse|JsonResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $vi = ($data['locale'] ?? 'vi') === 'vi';

        return $this->csv(
            "bi-approvals-clients_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $this->figureHeaders($vi, $vi ? 'Khách hàng' : 'Client'),
            collect($this->clientRows($request, $period, $data))
                ->map(fn ($r) => $this->figureRow($r['client_name'], $r))->all()
        );
    }

    public function projectsExport(Request $request): StreamedResponse|JsonResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $vi = ($data['locale'] ?? 'vi') === 'vi';

        return $this->csv(
            "bi-approvals-projects_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $this->figureHeaders($vi, $vi ? 'Dự án' : 'Project'),
            collect($this->projectRows($request, $period, $data))
                ->map(fn ($r) => $this->figureRow($r['project_name'], $r))->all()
        );
    }

    public function trendExport(Request $request): StreamedResponse|JsonResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $period = BiProductivity::period($data['from'] ?? null, $data['to'] ?? null);
        $vi = ($data['locale'] ?? 'vi') === 'vi';

        return $this->csv(
            "bi-approvals-trend_{$period['from']->toDateString()}_{$period['to']->toDateString()}.csv",
            $this->figureHeaders($vi, $vi ? 'Kỳ' : 'Period'),
            collect($this->trendBuckets($request, $period, $data['granularity'] ?? 'week', $data))
                ->map(fn ($b) => $this->figureRow($b['label'], $b))->all()
        );
    }

    public function pendingExport(Request $request): StreamedResponse|JsonResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $rows = BiApprovals::query($request->user(), $data)
            ->where('status', ApprovalRequest::STATUS_PENDING)
            ->with(['project:id,client_id,name', 'project.client:id,name'])
            ->orderBy('created_at')->orderBy('id')->get()
            ->map(fn (ApprovalRequest $r) => $this->presentRequest($r));

        return $this->csv(
            'bi-approvals-pending_'.now(BiReport::timezone())->toDateString().'.csv',
            $vi ? ['Yêu cầu', 'Dự án', 'Khách hàng', 'Gửi lúc', 'Hạn duyệt', 'Tuổi chờ (ngày)', 'Quá hạn']
                : ['Request', 'Project', 'Client', 'Sent at', 'Due date', 'Waiting age (days)', 'Overdue'],
            $rows->map(fn ($r) => [$r['title'], $r['project_name'], $r['client_name'],
                $r['created_at'], $r['due_date'], $r['age_days'], $r['is_overdue'] ? 1 : 0])->all()
        );
    }

    public function lockedFilesExport(Request $request): StreamedResponse|JsonResponse
    {
        if ($deny = $this->deny($request)) {
            return $deny;
        }
        $data = $this->validateFilters($request);
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $money = BiApprovals::seesMoney($request->user());
        $locked = BiApprovals::lockedFiles($request->user(), $data);
        $headers = $vi
            ? ['File', 'Dự án', 'Khách hàng', 'Đang khoá thật', 'Lý do']
            : ['File', 'Project', 'Client', 'Effectively locked', 'Reason'];
        if ($money) {
            $headers[] = $vi ? 'Số dư hoá đơn còn nợ' : 'Outstanding balance';
            $headers[] = $vi ? 'Tiền tệ' : 'Currency';
        }

        return $this->csv(
            'bi-approvals-locked-files_'.now(BiReport::timezone())->toDateString().'.csv',
            $headers,
            collect($locked['rows'])->map(function ($r) use ($money) {
                $row = [$r['file_name'], $r['project_name'], $r['client_name'],
                    $r['effective_locked'] ? 1 : 0, $r['reason']];
                if ($money) {
                    $row[] = $r['outstanding_balance'];
                    $row[] = BiReport::currency();
                }

                return $row;
            })->all()
        );
    }

    private function clientRows(Request $request, array $period, array $data): array
    {
        $cohort = BiApprovals::cohort($request->user(), $period, $data);

        return $cohort->groupBy(fn (ApprovalRequest $r) => $r->project?->client_id)
            ->map(function (Collection $rows) {
                $first = $rows->first();

                return array_merge([
                    'client_id' => $first->project?->client_id,
                    'client_name' => $first->project?->client?->name,
                ], BiApprovals::figures($rows));
            })
            ->sortBy('client_name')->values()->all();
    }

    private function projectRows(Request $request, array $period, array $data): array
    {
        $projects = BiApprovals::scopedProjects($request->user(), $data);
        $cohort = BiApprovals::cohort($request->user(), $period, $data)
            ->groupBy('project_id');

        return $projects->map(fn ($project) => array_merge([
            'project_id' => $project->id,
            'project_name' => $project->name,
            'client_id' => $project->client_id,
            'client_name' => $project->client?->name,
            'status' => $project->status,
        ], BiApprovals::figures($cohort->get($project->id, collect()))))
            ->sortBy('project_name')->values()->all();
    }

    private function trendBuckets(Request $request, array $period, string $granularity, array $data): array
    {
        $cohort = BiApprovals::cohort($request->user(), $period, $data);
        $tz = BiReport::timezone();
        $buckets = [];
        $cursor = $granularity === 'week'
            ? $period['from']->copy()->startOfWeek(Carbon::MONDAY)
            : $period['from']->copy()->startOfMonth();
        while ($cursor->lte($period['to'])) {
            $bucketEnd = $granularity === 'week'
                ? $cursor->copy()->addDays(6)
                : $cursor->copy()->endOfMonth()->startOfDay();
            $clipFrom = $cursor->max($period['from']);
            $clipTo = $bucketEnd->min($period['to']);
            $rows = $cohort->filter(function (ApprovalRequest $r) use ($clipFrom, $clipTo, $tz) {
                $day = $r->created_at->copy()->setTimezone($tz)->startOfDay();

                return $day->between($clipFrom, $clipTo);
            });
            $buckets[] = array_merge([
                'period_start' => $cursor->toDateString(),
                'period_end' => $bucketEnd->toDateString(),
                'label' => $granularity === 'week' ? $cursor->toDateString() : $cursor->format('Y-m'),
            ], BiApprovals::figures($rows));
            $cursor = $granularity === 'week' ? $cursor->copy()->addWeek() : $cursor->copy()->addMonth();
        }

        return $buckets;
    }

    private function applyPendingGroup($query, string $group): void
    {
        $tz = BiReport::timezone();
        $today = Carbon::now($tz)->toDateString();
        $longBefore = Carbon::now('UTC')->subDays(BiApprovals::LONG_WAIT_DAYS);
        match ($group) {
            'overdue' => $query->whereNotNull('due_date')->whereDate('due_date', '<', $today),
            'due_today' => $query->whereDate('due_date', $today),
            'due_soon' => $query->whereDate('due_date', '>', $today)
                ->whereDate('due_date', '<=', Carbon::parse($today)->addDays(BiApprovals::DUE_SOON_DAYS)->toDateString()),
            'long_wait' => $query->where('created_at', '<', $longBefore),
            'long_wait_no_due' => $query->where('created_at', '<', $longBefore)->whereNull('due_date'),
            'no_due_date' => $query->whereNull('due_date'),
            default => $query,
        };
    }

    private function presentRequest(ApprovalRequest $r): array
    {
        $tz = BiReport::timezone();

        return [
            'id' => $r->id,
            'title' => $r->title,
            'status' => $r->status,
            'object_type' => BiApprovals::objectType($r),
            'file_id' => $r->file_id,
            'file_name' => $r->file?->original_name,
            'file_version_number' => $r->file?->version_number,
            'milestone_id' => $r->milestone_id,
            'milestone_name' => $r->milestone?->name,
            'project_id' => $r->project_id,
            'project_name' => $r->project?->name,
            'client_id' => $r->project?->client_id,
            'client_name' => $r->project?->client?->name,
            'created_by_name' => $r->creator?->name,
            'responded_by_name' => $r->responder?->name,
            'created_at' => $r->created_at->toIso8601String(),
            'responded_at' => $r->responded_at?->toIso8601String(),
            'response_hours' => $r->responded_at
                ? round($r->created_at->diffInSeconds($r->responded_at) / 3600, 2) : null,
            'due_date' => $r->due_date?->toDateString(),
            'original_due_date' => $r->original_due_date?->toDateString(),
            'history_tracked' => $r->historyTracked(),
            'extension_count' => $r->extensionCount(),
            'delivery_batch_id' => $r->delivery_batch_id,
            'delivery_batch_title' => $r->deliveryBatch?->title,
            // Khoi B: internal classification on the drill-down row
            // (staff surface only; null = unclassified).
            'classification' => $r->relationLoaded('revisionClassifications')
                ? \App\Support\RevisionClassification::present(
                    \App\Support\RevisionClassification::currentBatch($r->revisionClassifications)
                )
                : null,
            'is_overdue' => $r->isOverdue($tz),
            'age_days' => (int) floor($r->created_at->diffInSeconds(Carbon::now('UTC')) / 86400),
            'reminder_due_sent_at' => $r->reminder_due_sent_at?->toIso8601String(),
            'reminder_overdue_sent_at' => $r->reminder_overdue_sent_at?->toIso8601String(),
        ];
    }

    private function figureHeaders(bool $vi, string $first): array
    {
        return $vi
            ? [$first, 'Đã gửi', 'Đã phản hồi', 'Đang chờ trong cohort',
                'Tỷ lệ hoàn thiện cohort %', 'Đã duyệt', 'Yêu cầu sửa',
                'Tỉ lệ duyệt %', 'Trung vị phản hồi (giờ)', 'Trung bình phản hồi (giờ)',
                'Đúng hạn cuối %', 'Đúng hạn gốc %', 'Chưa đo được hạn gốc',
                'Tổng số lần gia hạn', 'Yêu cầu có gia hạn',
                'Vòng sửa đã phân loại', 'Vòng sửa chưa phân loại', 'Chưa phân loại %',
                'Lý do chính: khách thay đổi yêu cầu', 'Lý do chính: lỗi Agency',
                'Lý do chính: bổ sung nội dung', 'Lý do chính: lý do khác',
                'Lượt gắn: khách thay đổi yêu cầu', 'Lượt gắn: lỗi Agency',
                'Lượt gắn: bổ sung nội dung', 'Lượt gắn: lý do khác',
                'Đã sửa phân loại']
            : [$first, 'Sent', 'Responded', 'Pending in cohort',
                'Cohort completion %', 'Approved', 'Changes requested',
                'Approval rate %', 'Median response (hours)', 'Mean response (hours)',
                'On-time final %', 'On-time original %', 'Original not measurable',
                'Extensions total', 'Requests extended',
                'Revisions classified', 'Revisions unclassified', 'Unclassified %',
                'Primary: client change', 'Primary: agency error',
                'Primary: scope addition', 'Primary: other',
                'Attached: client change', 'Attached: agency error',
                'Attached: scope addition', 'Attached: other',
                'Reclassified'];
    }

    private function figureRow(?string $name, array $r): array
    {
        $primary = collect($r['revision_reasons'] ?? [])
            ->keyBy('reason_code');

        return [$name, $r['sent_count'], $r['responded_count'],
            $r['pending_in_cohort_count'], $r['cohort_completion_percent'],
            $r['approved_count'], $r['changes_requested_count'],
            $r['approval_rate_percent'], $r['median_response_hours'],
            $r['mean_response_hours'], $r['on_time_final_rate_percent'],
            $r['on_time_original_rate_percent'], $r['original_not_measurable_count'],
            $r['extensions_total'], $r['extended_requests_count'],
            $r['revision_classified_count'] ?? 0,
            $r['revision_unclassified_count'] ?? 0,
            $r['revision_unclassified_percent'] ?? null,
            $primary['client_change']['primary_count'] ?? 0,
            $primary['agency_error']['primary_count'] ?? 0,
            $primary['scope_addition']['primary_count'] ?? 0,
            $primary['other']['primary_count'] ?? 0,
            $primary['client_change']['attached_count'] ?? 0,
            $primary['agency_error']['attached_count'] ?? 0,
            $primary['scope_addition']['attached_count'] ?? 0,
            $primary['other']['attached_count'] ?? 0,
            $r['revision_reclassified_count'] ?? 0];
    }

    private function deny(Request $request): ?JsonResponse
    {
        return BiApprovals::canAccess($request->user())
            ? null
            : ApiError::respond('FORBIDDEN', 403);
    }

    private function validateFilters(Request $request): array
    {
        return $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'client_id' => ['nullable', 'integer'],
            'project_id' => ['nullable', 'integer'],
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

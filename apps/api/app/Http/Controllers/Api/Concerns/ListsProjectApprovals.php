<?php

namespace App\Http\Controllers\Api\Concerns;

use App\Http\Resources\ApprovalRequestResource;
use App\Models\ApprovalRequest;
use App\Models\DeliveryBatch;
use App\Models\Project;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Shared approval-list query for the Workspace and Portal sides
 * (FIX-096, Lat 5 feedback batch): filtering, search, sorting,
 * summary counts and batch-grouped pagination, so a project with
 * more than 100 requests is paged through explicitly instead of
 * being silently cut at the old per_page ceiling.
 *
 * Contract (both index endpoints):
 * - status: pending|approved|changes_requested|action_needed|
 *   unclassified (action_needed = changes_requested + overdue
 *   pending on the Workspace side, plain pending on the Portal
 *   side; unclassified = changes_requested with no revision-reason
 *   classification yet, Khoi B FIX-097 — the classification queue
 *   inside the same list).
 * - delivery_batch_id: a batch id of this project, or the literal
 *   "none" for requests without a batch (legacy rows). An id that
 *   is not a batch of this project is a 422, never a silent empty
 *   list and never another tenant's data.
 * - search: substring of the request title or the pinned file's
 *   original name.
 * - sort: priority (default; side-specific, see applyApprovalSort),
 *   due, newest, oldest.
 * - page/per_page: per_page 1..100 (default 15); out-of-range
 *   values are a 422 instead of a silent clamp.
 * - group_by=batch: pages over batch groups instead of requests —
 *   each group carries every matching request of that batch, so a
 *   batch is never split across pages; the unbatched group
 *   (delivery_batch: null) always comes last.
 *
 * Every response carries a top-level `summary` with
 * all/action_needed/pending/changes_requested/approved counts.
 * Counts respect search + delivery_batch_id but ignore the status
 * filter, so tab badges stay stable while switching tabs.
 */
trait ListsProjectApprovals
{
    private const SIDE_WORKSPACE = 'workspace';

    private const SIDE_PORTAL = 'portal';

    protected function approvalListResponse(Request $request, Project $project, string $side): JsonResponse
    {
        $data = $request->validate([
            'status' => ['nullable', Rule::in([...ApprovalRequest::STATUSES, 'action_needed', 'unclassified'])],
            'delivery_batch_id' => ['nullable', 'regex:/^(none|[1-9][0-9]*)$/'],
            'search' => ['nullable', 'string', 'max:255'],
            'sort' => ['nullable', Rule::in(['priority', 'due', 'newest', 'oldest'])],
            'group_by' => ['nullable', Rule::in(['batch'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        if (! empty($data['delivery_batch_id']) && $data['delivery_batch_id'] !== 'none'
            && ! $project->deliveryBatches()->whereKey((int) $data['delivery_batch_id'])->exists()) {
            throw ValidationException::withMessages([
                'delivery_batch_id' => ['The selected delivery batch id is invalid.'],
            ]);
        }

        $today = $this->agencyToday($project);
        $summary = $this->approvalSummary($project, $data, $side, $today);
        $page = (int) ($data['page'] ?? 1);
        $perPage = (int) ($data['per_page'] ?? 15);

        if (($data['group_by'] ?? null) === 'batch') {
            return $this->groupedApprovalResponse($request, $project, $data, $side, $today, $summary, $page, $perPage);
        }

        $query = $this->applyApprovalFilters($this->approvalQuery($project), $data, $side, $today);
        $this->applyApprovalSort($query, $data['sort'] ?? 'priority', $side, $today);

        $approvals = $query->with(ApprovalRequest::RESOURCE_RELATIONS)
            ->paginate($perPage, ['*'], 'page', $page);

        return ApprovalRequestResource::collection($approvals)
            ->additional(['summary' => $summary])
            ->response();
    }

    /**
     * Delivery batches of the project, newest first, for the batch
     * picker/filter. Paginated explicitly (default per_page 100,
     * the old silent ceiling, now with meta revealing the total)
     * and carrying the unbatched request count so the "no batch"
     * filter entry can show its size. A batch whose title is null
     * is an auto-created send: `is_auto` flags it and `created_at`
     * is what the label "auto batch, sent on <date>" is built
     * from — the batch id is never a label.
     */
    protected function deliveryBatchListResponse(Request $request, Project $project): JsonResponse
    {
        $data = $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $page = (int) ($data['page'] ?? 1);
        $perPage = (int) ($data['per_page'] ?? 100);

        $batches = $project->deliveryBatches()
            ->withCount($this->batchCountRelations())
            ->latest()->orderByDesc('id')
            ->paginate($perPage, ['*'], 'page', $page);

        return response()->json([
            'data' => collect($batches->items())
                ->map(fn (DeliveryBatch $batch) => $this->deliveryBatchPayload($batch))
                ->values()->all(),
            'links' => [
                'first' => $batches->url(1),
                'last' => $batches->url($batches->lastPage()),
                'prev' => $batches->previousPageUrl(),
                'next' => $batches->nextPageUrl(),
            ],
            'meta' => [
                'current_page' => $batches->currentPage(),
                'from' => $batches->firstItem(),
                'last_page' => $batches->lastPage(),
                'path' => $batches->path(),
                'per_page' => $batches->perPage(),
                'to' => $batches->lastItem(),
                'total' => $batches->total(),
            ],
            'unbatched_requests_count' => $project->approvalRequests()
                ->whereNull('delivery_batch_id')->count(),
        ]);
    }

    /** @return array<string, mixed> */
    protected function deliveryBatchPayload(DeliveryBatch $batch): array
    {
        if (array_key_exists('requests_count', $batch->getAttributes())) {
            $requests = (int) $batch->requests_count;
            $approved = (int) $batch->approved_count;
            $changes = (int) $batch->changes_requested_count;
            $pending = (int) $batch->pending_count;
        } elseif ($batch->relationLoaded('approvalRequests')) {
            $statuses = $batch->approvalRequests->pluck('status');
            $requests = $statuses->count();
            $approved = $statuses->filter(fn ($s) => $s === ApprovalRequest::STATUS_APPROVED)->count();
            $changes = $statuses->filter(fn ($s) => $s === ApprovalRequest::STATUS_CHANGES_REQUESTED)->count();
            $pending = $statuses->filter(fn ($s) => $s === ApprovalRequest::STATUS_PENDING)->count();
        } else {
            $requests = $batch->approvalRequests()->count();
            $approved = $batch->approvalRequests()
                ->where('status', ApprovalRequest::STATUS_APPROVED)->count();
            $changes = $batch->approvalRequests()
                ->where('status', ApprovalRequest::STATUS_CHANGES_REQUESTED)->count();
            $pending = $batch->approvalRequests()
                ->where('status', ApprovalRequest::STATUS_PENDING)->count();
        }

        return [
            'id' => $batch->id,
            'title' => $batch->title,
            'is_auto' => $batch->title === null,
            // Same derivation as DeliveryBatch::statusFrom(), from
            // counts so list endpoints need no hydrated requests.
            'status' => $requests > 0 && $approved === $requests
                ? DeliveryBatch::STATUS_COMPLETED
                : ($changes > 0
                    ? DeliveryBatch::STATUS_CHANGES_REQUESTED
                    : DeliveryBatch::STATUS_PENDING),
            'requests_count' => $requests,
            'approved_count' => $approved,
            'changes_requested_count' => $changes,
            'pending_count' => $pending,
            'created_at' => $batch->created_at?->toISOString(),
        ];
    }

    /** @return array<int|string, mixed> */
    private function batchCountRelations(): array
    {
        return [
            'approvalRequests as requests_count',
            'approvalRequests as approved_count' => fn (Builder $q) => $q
                ->where('status', ApprovalRequest::STATUS_APPROVED),
            'approvalRequests as changes_requested_count' => fn (Builder $q) => $q
                ->where('status', ApprovalRequest::STATUS_CHANGES_REQUESTED),
            'approvalRequests as pending_count' => fn (Builder $q) => $q
                ->where('status', ApprovalRequest::STATUS_PENDING),
        ];
    }

    /** Base query pinned to the project; tenant scope still applies. */
    private function approvalQuery(Project $project): Builder
    {
        return ApprovalRequest::query()
            ->where('approval_requests.project_id', $project->id);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function applyApprovalFilters(
        Builder $query,
        array $data,
        string $side,
        string $today,
        bool $withStatus = true,
    ): Builder {
        if ($withStatus && ! empty($data['status'])) {
            if ($data['status'] === 'action_needed') {
                $this->whereActionNeeded($query, $side, $today);
            } elseif ($data['status'] === 'unclassified') {
                // Classification queue: sent back, not yet classified.
                $query->where('approval_requests.status', ApprovalRequest::STATUS_CHANGES_REQUESTED)
                    ->whereDoesntHave('revisionClassifications');
            } else {
                $query->where('approval_requests.status', $data['status']);
            }
        }

        if (! empty($data['delivery_batch_id'])) {
            if ($data['delivery_batch_id'] === 'none') {
                $query->whereNull('approval_requests.delivery_batch_id');
            } else {
                $query->where('approval_requests.delivery_batch_id', (int) $data['delivery_batch_id']);
            }
        }

        $search = trim((string) ($data['search'] ?? ''));
        if ($search !== '') {
            // % is stripped rather than escaped: LIKE escaping
            // differs between MySQL and SQLite, and a literal % in
            // a title is not worth a broken pattern. _ stays and
            // simply also matches itself.
            $pattern = '%'.str_replace(['%', '\\'], '', $search).'%';
            $query->where(fn (Builder $q) => $q
                ->where('approval_requests.title', 'like', $pattern)
                ->orWhereHas('file', fn (Builder $f) => $f
                    ->where('original_name', 'like', $pattern)));
        }

        return $query;
    }

    /**
     * What still needs this side to act: the agency must resend
     * what the client sent back and chase overdue pending; the
     * client must answer everything pending.
     */
    private function whereActionNeeded(Builder $query, string $side, string $today): Builder
    {
        if ($side === self::SIDE_PORTAL) {
            return $query->where('approval_requests.status', ApprovalRequest::STATUS_PENDING);
        }

        return $query->where(fn (Builder $q) => $q
            ->where('approval_requests.status', ApprovalRequest::STATUS_CHANGES_REQUESTED)
            ->orWhere(fn (Builder $pending) => $pending
                ->where('approval_requests.status', ApprovalRequest::STATUS_PENDING)
                ->whereNotNull('approval_requests.due_date')
                ->where('approval_requests.due_date', '<', $today)));
    }

    private function applyApprovalSort(Builder $query, string $sort, string $side, string $today): Builder
    {
        switch ($sort) {
            case 'newest':
                return $query->orderByDesc('approval_requests.created_at')
                    ->orderByDesc('approval_requests.id');
            case 'oldest':
                return $query->orderBy('approval_requests.created_at')
                    ->orderBy('approval_requests.id');
            case 'due':
                return $query->orderByRaw('approval_requests.due_date IS NULL')
                    ->orderBy('approval_requests.due_date')
                    ->orderByDesc('approval_requests.created_at')
                    ->orderByDesc('approval_requests.id');
            default: // priority
                if ($side === self::SIDE_PORTAL) {
                    // Pending first, soonest deadline first (overdue
                    // naturally ahead, no deadline last), then the
                    // answered history: sent-back before approved.
                    $query->orderByRaw(
                        'CASE WHEN approval_requests.status = ? THEN 0 '
                        .'WHEN approval_requests.status = ? THEN 1 ELSE 2 END',
                        [ApprovalRequest::STATUS_PENDING, ApprovalRequest::STATUS_CHANGES_REQUESTED]
                    );
                } else {
                    // Sent back first (agency must resend) — inside
                    // that group the unclassified ones first, they
                    // are the classification queue (Khoi B) — then
                    // overdue pending (chase the client), then the
                    // rest of pending, approved history last.
                    $query->orderByRaw(
                        'CASE WHEN approval_requests.status = ? '
                        .'AND NOT EXISTS (SELECT 1 FROM approval_revision_classifications arc '
                        .'WHERE arc.approval_request_id = approval_requests.id) THEN 0 '
                        .'WHEN approval_requests.status = ? THEN 1 '
                        .'WHEN approval_requests.status = ? '
                        .'AND approval_requests.due_date IS NOT NULL '
                        .'AND approval_requests.due_date < ? THEN 2 '
                        .'WHEN approval_requests.status = ? THEN 3 ELSE 4 END',
                        [
                            ApprovalRequest::STATUS_CHANGES_REQUESTED,
                            ApprovalRequest::STATUS_CHANGES_REQUESTED,
                            ApprovalRequest::STATUS_PENDING,
                            $today,
                            ApprovalRequest::STATUS_PENDING,
                        ]
                    );
                }

                return $query->orderByRaw('approval_requests.due_date IS NULL')
                    ->orderBy('approval_requests.due_date')
                    ->orderByDesc('approval_requests.created_at')
                    ->orderByDesc('approval_requests.id');
        }
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{all: int, action_needed: int, pending: int, changes_requested: int, approved: int}
     */
    private function approvalSummary(Project $project, array $data, string $side, string $today): array
    {
        // Summary badges count the whole project (approved sample:
        // stable global counts, independent of tab/search/batch filters).
        $row = $this->approvalQuery($project)
            ->selectRaw('COUNT(*) as all_count')
            ->selectRaw('SUM(CASE WHEN approval_requests.status = ? THEN 1 ELSE 0 END) as pending_count',
                [ApprovalRequest::STATUS_PENDING])
            ->selectRaw('SUM(CASE WHEN approval_requests.status = ? THEN 1 ELSE 0 END) as changes_count',
                [ApprovalRequest::STATUS_CHANGES_REQUESTED])
            ->selectRaw('SUM(CASE WHEN approval_requests.status = ? THEN 1 ELSE 0 END) as approved_count',
                [ApprovalRequest::STATUS_APPROVED])
            ->selectRaw('SUM(CASE WHEN approval_requests.status = ? '
                .'AND approval_requests.due_date IS NOT NULL '
                .'AND approval_requests.due_date < ? THEN 1 ELSE 0 END) as overdue_pending_count',
                [ApprovalRequest::STATUS_PENDING, $today])
            ->first();

        $pending = (int) ($row->pending_count ?? 0);
        $changes = (int) ($row->changes_count ?? 0);

        $summary = [
            'all' => (int) ($row->all_count ?? 0),
            'action_needed' => $side === self::SIDE_PORTAL
                ? $pending
                : $changes + (int) ($row->overdue_pending_count ?? 0),
            'pending' => $pending,
            'changes_requested' => $changes,
            'approved' => (int) ($row->approved_count ?? 0),
        ];
        if ($side === self::SIDE_WORKSPACE) {
            // Classification queue size (Khoi B): internal only,
            // the Portal summary never carries it.
            $summary['unclassified'] = $this->approvalQuery($project)
                ->where('approval_requests.status', ApprovalRequest::STATUS_CHANGES_REQUESTED)
                ->whereDoesntHave('revisionClassifications')
                ->count();
        }

        return $summary;
    }

    /**
     * Batch-grouped page: pagination counts groups (batches plus
     * the trailing unbatched group), never requests, so loading
     * the next page can never split a batch in two. Each group
     * carries every request matching the filters; the batch
     * header counts stay unfiltered, like the batches endpoint.
     *
     * @param  array<string, mixed>  $data
     * @param  array<string, int>  $summary
     */
    private function groupedApprovalResponse(
        Request $request,
        Project $project,
        array $data,
        string $side,
        string $today,
        array $summary,
        int $page,
        int $perPage,
    ): JsonResponse {
        $batchQuery = $project->deliveryBatches()
            ->whereHas('approvalRequests', fn (Builder $q) => $this->applyApprovalFilters(
                $q, $data, $side, $today
            ))
            ->withCount($this->batchCountRelations())
            ->orderByDesc('created_at')->orderByDesc('id');

        $totalBatches = (clone $batchQuery)->count();

        // A specific batch filter can never produce the unbatched
        // group; "none" and no filter can.
        $unbatchedCount = 0;
        if (empty($data['delivery_batch_id']) || $data['delivery_batch_id'] === 'none') {
            $unbatchedCount = $this->applyApprovalFilters(
                $this->approvalQuery($project), $data, $side, $today
            )->whereNull('approval_requests.delivery_batch_id')->count();
        }
        $hasUnbatched = $unbatchedCount > 0;
        $totalGroups = $totalBatches + ($hasUnbatched ? 1 : 0);

        $offset = ($page - 1) * $perPage;
        $batches = $offset < $totalBatches
            ? (clone $batchQuery)->offset($offset)->limit($perPage)->get()
            : collect();
        $includeUnbatched = $hasUnbatched
            && $offset <= $totalBatches
            && $offset + $perPage > $totalBatches;

        $items = [];
        if ($batches->isNotEmpty()) {
            $query = $this->applyApprovalFilters($this->approvalQuery($project), $data, $side, $today)
                ->whereIn('approval_requests.delivery_batch_id', $batches->modelKeys())
                ->with(ApprovalRequest::RESOURCE_RELATIONS);
            $this->applyApprovalSort($query, $data['sort'] ?? 'priority', $side, $today);
            $byBatch = $query->get()->groupBy('delivery_batch_id');

            foreach ($batches as $batch) {
                $approvals = $byBatch->get($batch->id, collect());
                $items[] = [
                    'delivery_batch' => $this->deliveryBatchPayload($batch),
                    'approvals' => ApprovalRequestResource::collection($approvals)->resolve($request),
                    'approvals_count' => $approvals->count(),
                ];
            }
        }

        if ($includeUnbatched) {
            $query = $this->applyApprovalFilters($this->approvalQuery($project), $data, $side, $today)
                ->whereNull('approval_requests.delivery_batch_id')
                ->with(ApprovalRequest::RESOURCE_RELATIONS);
            $this->applyApprovalSort($query, $data['sort'] ?? 'priority', $side, $today);
            $approvals = $query->get();

            $items[] = [
                'delivery_batch' => null,
                'approvals' => ApprovalRequestResource::collection($approvals)->resolve($request),
                'approvals_count' => $approvals->count(),
            ];
        }

        $lastPage = max(1, (int) ceil($totalGroups / $perPage));
        $path = $request->url();
        $url = fn (int $p) => $path.'?page='.$p;

        return response()->json([
            'data' => $items,
            'links' => [
                'first' => $url(1),
                'last' => $url($lastPage),
                'prev' => $page > 1 ? $url($page - 1) : null,
                'next' => $page < $lastPage ? $url($page + 1) : null,
            ],
            'meta' => [
                'current_page' => $page,
                'from' => $items === [] ? null : $offset + 1,
                'last_page' => $lastPage,
                'links' => $this->paginationLinks($page, $lastPage, $url),
                'path' => $path,
                'per_page' => $perPage,
                'to' => $items === [] ? null : $offset + count($items),
                'total' => $totalGroups,
            ],
            'summary' => $summary,
        ]);
    }

    /**
     * Same window shape Laravel's paginator emits in meta.links.
     *
     * @param  callable(int): string  $url
     * @return array<int, array{url: ?string, label: string, active: bool}>
     */
    private function paginationLinks(int $page, int $lastPage, callable $url): array
    {
        $shown = $lastPage <= 13
            ? range(1, $lastPage)
            : array_values(array_filter(
                array_unique([1, 2, 3, $page - 1, $page, $page + 1, $lastPage - 2, $lastPage - 1, $lastPage]),
                fn (int $p) => $p >= 1 && $p <= $lastPage
            ));
        sort($shown);
        $pages = [];
        $previous = 0;
        foreach ($shown as $p) {
            if ($previous > 0 && $p > $previous + 1) {
                $pages[] = null;
            }
            $pages[] = $p;
            $previous = $p;
        }

        $links = [[
            'url' => $page > 1 ? $url($page - 1) : null,
            'label' => '&laquo; Previous',
            'active' => false,
        ]];
        foreach ($pages as $p) {
            $links[] = $p === null
                ? ['url' => null, 'label' => '...', 'active' => false]
                : ['url' => $url($p), 'label' => (string) $p, 'active' => $p === $page];
        }
        $links[] = [
            'url' => $page < $lastPage ? $url($page + 1) : null,
            'label' => 'Next &raquo;',
            'active' => false,
        ];

        return $links;
    }

    /**
     * Today in the agency timezone — the same boundary
     * ApprovalRequest::isOverdue() uses, so the overdue tier and
     * the action_needed count agree with each row's is_overdue.
     */
    private function agencyToday(Project $project): string
    {
        $timezone = $project->agency?->timezone ?: config('app.timezone');

        return now($timezone)->toDateString();
    }
}

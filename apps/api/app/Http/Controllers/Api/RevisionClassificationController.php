<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ApprovalRequest;
use App\Models\ApprovalRevisionClassification;
use App\Models\Project;
use App\Support\ApiError;
use App\Support\RevisionClassification;
use App\Support\WorkspaceAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Revision-reason classification (Khoi B, FIX-097, DEC-048). The
 * client sends a changes request normally and never picks a
 * label; the agency classifies it afterwards. Only
 * changes_requested requests are classifiable. One classification
 * event attaches one or more reasons with exactly one primary
 * (settled default 1); `other` requires a note. Rows are
 * append-only: the first classification needs
 * scope_changes.manage, revising it needs scope_changes.confirm
 * plus a mandatory change reason, and every event is audited.
 * Requests with no classification rows — legacy data included —
 * stay unclassified; nothing is inferred.
 */
class RevisionClassificationController extends Controller
{
    /**
     * Classification queue: changes_requested requests with no
     * classification yet, oldest response first (what needs
     * handling first), scoped to projects visible to the caller.
     * Holders of scope_changes.manage see the whole agency;
     * a Team Member sees only their projects and cannot classify.
     */
    public function unclassified(Request $request): JsonResponse
    {
        $data = $request->validate([
            'project_id' => ['nullable', 'integer'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();

        $query = ApprovalRequest::query()
            ->where('status', ApprovalRequest::STATUS_CHANGES_REQUESTED)
            ->whereDoesntHave('revisionClassifications')
            ->when(
                ! $user->hasPermission('scope_changes.manage'),
                fn ($q) => $q->whereIn(
                    'project_id',
                    Project::query()->visibleTo($user)->select('id')
                )
            )
            ->when(
                ! empty($data['project_id']),
                fn ($q) => $q->where('project_id', $data['project_id'])
            )
            ->with(['project:id,name,client_id', 'project.client:id,name',
                'creator:id,name', 'responder:id,name'])
            ->orderBy('responded_at')->orderBy('id');

        $page = $query->paginate(
            (int) ($data['per_page'] ?? 15),
            ['*'],
            'page',
            (int) ($data['page'] ?? 1)
        );

        return response()->json([
            'data' => collect($page->items())->map(fn (ApprovalRequest $r) => [
                'id' => $r->id,
                'project_id' => $r->project_id,
                'project_name' => $r->project?->name,
                'client_name' => $r->project?->client?->name,
                'title' => $r->title,
                'response_comment' => $r->response_comment,
                'responded_by' => $r->responder
                    ? ['id' => $r->responder->id, 'name' => $r->responder->name]
                    : null,
                'responded_at' => $r->responded_at?->toISOString(),
                'created_at' => $r->created_at?->toISOString(),
                'classification' => null,
            ])->values()->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'last_page' => $page->lastPage(),
            ],
        ]);
    }

    /** Current classification of one request (null = unclassified). */
    public function show(Request $request, Project $project, int $approvalId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $approval = $project->approvalRequests()->findOrFail($approvalId);

        $batch = RevisionClassification::currentBatch(
            $approval->revisionClassifications()->with('classifier:id,name')->get()
        );

        return response()->json(['data' => [
            'approval_request_id' => $approval->id,
            'status' => $approval->status,
            'classification' => RevisionClassification::present($batch),
        ]]);
    }

    /** Full append-only classification history, newest first. */
    public function history(Request $request, Project $project, int $approvalId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $approval = $project->approvalRequests()->findOrFail($approvalId);

        $rows = $approval->revisionClassifications()
            ->with('classifier:id,name')->get();

        return response()->json(['data' => [
            'approval_request_id' => $approval->id,
            'classification' => RevisionClassification::present(
                RevisionClassification::currentBatch($rows)
            ),
            'history' => RevisionClassification::presentHistory($rows),
        ]]);
    }

    /**
     * Classify (first time, scope_changes.manage) or revise the
     * classification (scope_changes.confirm + change_reason).
     * Body: reasons[{reason_code, is_primary, note?}],
     * change_reason? — exactly one primary, no duplicate codes,
     * `other` requires its note. Validation errors name the exact
     * field so the UI can place them under the right input.
     */
    public function store(Request $request, Project $project, int $approvalId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $approval = $project->approvalRequests()->findOrFail($approvalId);

        if ($approval->status !== ApprovalRequest::STATUS_CHANGES_REQUESTED) {
            throw new ApiException('REVISION_NOT_CLASSIFIABLE', 422);
        }

        $data = $request->validate([
            'reasons' => ['required', 'array', 'min:1', 'max:4'],
            'reasons.*.reason_code' => ['required', Rule::in(ApprovalRevisionClassification::REASONS)],
            'reasons.*.is_primary' => ['sometimes', 'boolean'],
            'reasons.*.note' => ['nullable', 'string', 'max:1000'],
            'change_reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $reasons = collect($data['reasons']);
        $errors = [];
        if ($reasons->pluck('reason_code')->duplicates()->isNotEmpty()) {
            $errors['reasons'] = ['Each reason may be attached only once.'];
        }
        if ($reasons->where('is_primary', true)->count() !== 1) {
            $errors['reasons'] = ['Exactly one primary reason is required.'];
        }
        foreach ($reasons as $i => $reason) {
            if ($reason['reason_code'] === ApprovalRevisionClassification::REASON_OTHER
                && trim((string) ($reason['note'] ?? '')) === '') {
                $errors["reasons.{$i}.note"] = ['A note is required for the other reason.'];
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        $user = $request->user();
        $current = RevisionClassification::currentBatch(
            $approval->revisionClassifications()->get()
        );
        $isRevision = $current->isNotEmpty();

        // First classification: manage. Revision: confirm plus a
        // mandatory reason, so BI-3 is never adjusted silently.
        if ($isRevision) {
            if (! $user->hasPermission('scope_changes.confirm')) {
                return ApiError::respond('FORBIDDEN', 403);
            }
            if (trim((string) ($data['change_reason'] ?? '')) === '') {
                throw ValidationException::withMessages([
                    'change_reason' => ['A reason is required when revising a classification.'],
                ]);
            }
        } elseif (! $user->hasPermission('scope_changes.manage')) {
            return ApiError::respond('FORBIDDEN', 403);
        }

        $batchId = (string) Str::uuid();
        $now = now();
        DB::transaction(function () use ($approval, $reasons, $data, $user, $batchId, $now, $current, $isRevision, $request) {
            foreach ($reasons as $reason) {
                ApprovalRevisionClassification::create([
                    'approval_request_id' => $approval->id,
                    'batch_id' => $batchId,
                    'reason_code' => $reason['reason_code'],
                    'is_primary' => (bool) ($reason['is_primary'] ?? false),
                    'note' => isset($reason['note']) && trim($reason['note']) !== ''
                        ? trim($reason['note'])
                        : null,
                    'classified_by' => $user->id,
                    'classified_at' => $now,
                    'supersedes_batch_id' => $isRevision ? $current->first()->batch_id : null,
                    'change_reason' => $isRevision ? trim($data['change_reason']) : null,
                ]);
            }

            WorkspaceAudit::record(
                $user,
                $isRevision
                    ? WorkspaceAudit::REVISION_RECLASSIFIED
                    : WorkspaceAudit::REVISION_CLASSIFIED,
                WorkspaceAudit::TARGET_APPROVAL_REQUEST,
                $approval->id,
                $approval->title,
                [
                    'project_id' => $approval->project_id,
                    'batch_id' => $batchId,
                    'primary_reason' => $reasons->firstWhere('is_primary', true)['reason_code'],
                    'reason_codes' => $reasons->pluck('reason_code')->values()->all(),
                    'change_reason' => $isRevision ? trim($data['change_reason']) : null,
                ],
                $request->ip(),
            );
        });

        $batch = RevisionClassification::currentBatch(
            $approval->revisionClassifications()->with('classifier:id,name')->get()
        );

        return response()->json(['data' => [
            'approval_request_id' => $approval->id,
            'classification' => RevisionClassification::present($batch),
        ]], 201);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Api\Concerns\ListsProjectApprovals;
use App\Http\Controllers\Controller;
use App\Http\Requests\Portal\StoreApprovalRequest;
use App\Http\Resources\ApprovalRequestResource;
use App\Models\ApprovalDueDateChange;
use App\Models\ApprovalRequest;
use App\Models\DeliveryBatch;
use App\Models\Project;
use App\Support\ApprovalRecordPdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Internal side of approval requests (docs/PORTAL_CONTRACT.md
 * section 3.2, DEC-028 Q10): creating and cancelling require the
 * `portal.approvals.manage` permission (route middleware); listing
 * only needs the project to be visible. A pending request may be
 * cancelled (soft delete); a responded one is immutable history.
 *
 * Lat 5 (BI-105): every send belongs to a delivery batch — pick an
 * existing one, name a new one, or omit both and one is
 * auto-created per send (settled default Q6). The original deadline
 * is pinned at creation and every later move writes a history row
 * (old, new, reason, who) so BI-3 can judge on-time against the
 * original and the final deadline separately.
 */
class ProjectApprovalController extends Controller
{
    use ListsProjectApprovals;

    /**
     * Filterable/searchable/sortable list with summary counts and
     * optional batch grouping — see ListsProjectApprovals for the
     * contract. Workspace priority puts what the agency must act
     * on first: sent back, then overdue pending.
     */
    public function index(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        return $this->approvalListResponse($request, $project, self::SIDE_WORKSPACE);
    }

    /** Delivery batches of the project, newest first, with status. */
    public function batches(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        return $this->deliveryBatchListResponse($request, $project);
    }

    /** Create a named delivery batch ahead of sending into it. */
    public function storeBatch(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
        ]);

        $batch = $project->deliveryBatches()->create([
            'title' => $data['title'] ?? null,
            'created_by' => $request->user()->id,
        ]);

        return response()->json(['data' => [
            'id' => $batch->id,
            'title' => $batch->title,
            'is_auto' => $batch->title === null,
            'status' => DeliveryBatch::STATUS_PENDING,
            'requests_count' => 0,
            'approved_count' => 0,
            'changes_requested_count' => 0,
            'pending_count' => 0,
            'created_at' => $batch->created_at?->toISOString(),
        ]], 201);
    }

    public function store(StoreApprovalRequest $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $data = $request->validated();

        // A request pointing at a file/milestone may omit the title;
        // default it from the target so the client always sees what
        // they are asked to approve.
        if (empty($data['title'])) {
            $data['title'] = ! empty($data['file_id'])
                ? $project->portalFiles()->find($data['file_id'])?->original_name
                : $project->milestones()->find($data['milestone_id'] ?? null)?->name;
        }

        $batchTitle = $data['batch_title'] ?? null;
        unset($data['batch_title']);

        $approval = DB::transaction(function () use ($data, $batchTitle, $project, $request) {
            // Batch resolution (Q6): an explicit batch wins; a
            // batch_title names a new one; neither auto-creates a
            // batch for this send so rounds stay measurable.
            if (empty($data['delivery_batch_id'])) {
                $batch = $project->deliveryBatches()->create([
                    'title' => $batchTitle,
                    'created_by' => $request->user()->id,
                ]);
                $data['delivery_batch_id'] = $batch->id;
            }

            return $project->approvalRequests()->create([
                ...$data,
                'created_by' => $request->user()->id,
                // Pin the original deadline + tracking start; later
                // moves append history rows instead of overwriting
                // what on-time-original is judged against.
                'original_due_date' => $data['due_date'] ?? null,
                'due_history_tracked_at' => now(),
            ]);
        });

        return ApprovalRequestResource::make($approval->refresh()->load(ApprovalRequest::RESOURCE_RELATIONS))
            ->response()->setStatusCode(201);
    }

    /**
     * Set, move or clear the approval deadline after creation
     * (DEC-042 AP-2). Only a pending request may change; moving the
     * date resets both reminder stamps so the new deadline gets its
     * own due-soon/overdue reminders (max two per due date). Lat 5:
     * every actual move also writes a history row with the optional
     * reason and who moved it, in the same transaction. A legacy
     * request (created before history shipped) records moves from
     * now on, but due_history_tracked_at stays null: its original
     * deadline is unknown and is never back-filled from the
     * current date, so BI-3 keeps it in the not-measurable count.
     */
    public function update(Request $request, Project $project, int $approvalId)
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $data = $request->validate([
            'due_date' => ['present', 'nullable', 'date'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $approval = $project->approvalRequests()->findOrFail($approvalId);

        if (! $approval->isPending()) {
            throw new ApiException('APPROVAL_ALREADY_RESPONDED', 422);
        }

        $newDue = $data['due_date'] ? Carbon::parse($data['due_date'])->toDateString() : null;
        $oldDue = $approval->due_date?->toDateString();
        if ($newDue !== $oldDue) {
            DB::transaction(function () use ($approval, $oldDue, $newDue, $data, $request) {
                ApprovalDueDateChange::create([
                    'approval_request_id' => $approval->id,
                    'old_due_date' => $oldDue,
                    'new_due_date' => $newDue,
                    'reason' => $data['reason'] ?? null,
                    'changed_by' => $request->user()->id,
                ]);
                $approval->forceFill([
                    'due_date' => $newDue,
                    'reminder_due_sent_at' => null,
                    'reminder_overdue_sent_at' => null,
                ])->save();
            });
        }

        return ApprovalRequestResource::make($approval->refresh()->load(ApprovalRequest::RESOURCE_RELATIONS));
    }

    public function destroy(Request $request, Project $project, int $approvalId): Response
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $approval = $project->approvalRequests()->findOrFail($approvalId);

        if (! $approval->isPending()) {
            throw new ApiException('APPROVAL_ALREADY_RESPONDED', 422);
        }

        $approval->delete();

        return response()->noContent();
    }

    /**
     * Acceptance-record PDF (DEC-042 AP-5): one responded request
     * is one record, generated on download in the downloader's
     * locale. A pending request has no outcome to record yet.
     */
    public function record(Request $request, Project $project, int $approvalId): Response
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $approval = $project->approvalRequests()->findOrFail($approvalId);

        if ($approval->isPending()) {
            throw new ApiException('APPROVAL_NOT_RESPONDED', 422);
        }

        return ApprovalRecordPdf::download($approval, app()->getLocale());
    }
}

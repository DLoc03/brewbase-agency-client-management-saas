<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Api\Concerns\ListsProjectApprovals;
use App\Http\Controllers\Api\Concerns\ResolvesPortalProject;
use App\Http\Controllers\Controller;
use App\Http\Requests\Portal\RespondApprovalRequest;
use App\Http\Resources\ApprovalRequestResource;
use App\Models\ApprovalRequest;
use App\Support\ApprovalRecordPdf;
use App\Support\Notifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Portal side of approval requests (docs/PORTAL_CONTRACT.md
 * sections 3.1/4, DEC-028 Q6/Q12): any portal account of the client
 * record may respond; the first response wins and is recorded with
 * its account (`responded_by`); a responded request is immutable.
 * Responding notifies the request's creator and the project manager
 * in-app (portal.approval_response).
 */
class PortalApprovalController extends Controller
{
    use ListsProjectApprovals, ResolvesPortalProject;

    /**
     * Filterable/searchable/sortable list with summary counts and
     * optional batch grouping — see ListsProjectApprovals for the
     * contract. Portal priority puts pending first, soonest
     * deadline first: what needs the client's decision.
     */
    public function index(Request $request, int $projectId): JsonResponse
    {
        $project = $this->portalProject($projectId);

        return $this->approvalListResponse($request, $project, self::SIDE_PORTAL);
    }

    /**
     * Delivery batches of the client's own project, newest first
     * — the Portal twin of the Workspace batch list, for the
     * batch filter. Scoped through portalProject(), so another
     * client's or another agency's project is a 404.
     */
    public function batches(Request $request, int $projectId): JsonResponse
    {
        $project = $this->portalProject($projectId);

        return $this->deliveryBatchListResponse($request, $project);
    }

    public function respond(RespondApprovalRequest $request, int $projectId, int $approvalId): ApprovalRequestResource
    {
        $project = $this->portalProject($projectId);
        $approval = $project->approvalRequests()->findOrFail($approvalId);

        // Claim the response atomically: the update only lands
        // while the request is still pending, so two responses
        // racing each other cannot both win — the loser affects
        // zero rows and answers APPROVAL_ALREADY_RESPONDED.
        $claimed = ApprovalRequest::query()
            ->whereKey($approval->id)
            ->where('status', ApprovalRequest::STATUS_PENDING)
            ->update([
                'status' => $request->validated('decision'),
                'response_comment' => $request->validated('comment'),
                'responded_by' => $request->user()->id,
                'responded_at' => now(),
            ]);

        if ($claimed === 0) {
            throw new ApiException('APPROVAL_ALREADY_RESPONDED', 422);
        }

        $approval->refresh();

        Notifier::notifyMany(
            [$approval->created_by, $project->project_manager_id],
            Notifier::TYPE_PORTAL_APPROVAL_RESPONSE,
            [
                'project_id' => $project->id,
                'project_name' => $project->name,
                'approval_id' => $approval->id,
                'approval_title' => $approval->title,
                'decision' => $approval->status,
                'actor_name' => $request->user()->name,
            ],
            actorId: $request->user()->id,
        );

        return ApprovalRequestResource::make(
            $approval->refresh()->load(ApprovalRequest::RESOURCE_RELATIONS)
        );
    }

    /**
     * Acceptance-record PDF (DEC-042 AP-5), Portal twin of the
     * staff download: pinned to the client's own project, one
     * responded request is one record in the downloader's locale.
     */
    public function record(int $projectId, int $approvalId): Response
    {
        $project = $this->portalProject($projectId);
        $approval = $project->approvalRequests()->findOrFail($approvalId);

        if ($approval->isPending()) {
            throw new ApiException('APPROVAL_NOT_RESPONDED', 422);
        }

        return ApprovalRecordPdf::download($approval, app()->getLocale());
    }
}

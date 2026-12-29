<?php

namespace App\Http\Resources;

use App\Models\ApprovalRequest;
use App\Models\Membership;
use App\Support\RevisionClassification;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A client approval request on a project (Group 7). */
class ApprovalRequestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'file_id' => $this->file_id,
            // The approval pins one concrete file version (DEC-042);
            // null when the request targets a milestone/title or the
            // file relation was not loaded.
            'file_version_number' => $this->whenLoaded('file', fn () => $this->file
                ? (int) ($this->file->version_number ?? 1)
                : null),
            'milestone_id' => $this->milestone_id,
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status,
            'due_date' => $this->due_date?->toDateString(),
            // Lat 5 (BI-105): original deadline + history. Legacy
            // rows (history_tracked false) keep original_due_date
            // null and an empty history — unknown, never invented.
            'original_due_date' => $this->original_due_date?->toDateString(),
            'history_tracked' => $this->historyTracked(),
            'extension_count' => $this->whenLoaded(
                'dueDateChanges', fn () => $this->extensionCount()
            ),
            'due_date_changes' => $this->whenLoaded('dueDateChanges', fn () => $this->dueDateChanges
                ->map(fn ($change) => [
                    'id' => $change->id,
                    'old_due_date' => $change->old_due_date?->toDateString(),
                    'new_due_date' => $change->new_due_date?->toDateString(),
                    'reason' => $change->reason,
                    'is_extension' => $change->isExtension(),
                    'changed_by' => $change->relationLoaded('changer') && $change->changer
                        ? ['id' => $change->changer->id, 'name' => $change->changer->name]
                        : null,
                    'created_at' => $change->created_at?->toISOString(),
                ])->values()->all()),
            // A null title is an auto-created send (FIX-096): the
            // label is built from is_auto + created_at ("auto
            // batch, sent on <date>"), never from the batch id.
            'delivery_batch' => $this->whenLoaded('deliveryBatch', fn () => $this->deliveryBatch ? [
                'id' => $this->deliveryBatch->id,
                'title' => $this->deliveryBatch->title,
                'is_auto' => $this->deliveryBatch->title === null,
                'status' => $this->deliveryBatch->status(),
                'requests_count' => $this->deliveryBatch->relationLoaded('approvalRequests')
                    ? $this->deliveryBatch->approvalRequests->count()
                    : null,
                'approved_count' => $this->deliveryBatch->relationLoaded('approvalRequests')
                    ? $this->deliveryBatch->approvalRequests
                        ->where('status', ApprovalRequest::STATUS_APPROVED)->count()
                    : null,
                'changes_requested_count' => $this->deliveryBatch->relationLoaded('approvalRequests')
                    ? $this->deliveryBatch->approvalRequests
                        ->where('status', ApprovalRequest::STATUS_CHANGES_REQUESTED)->count()
                    : null,
                'pending_count' => $this->deliveryBatch->relationLoaded('approvalRequests')
                    ? $this->deliveryBatch->approvalRequests
                        ->where('status', ApprovalRequest::STATUS_PENDING)->count()
                    : null,
                'created_at' => $this->deliveryBatch->created_at?->toISOString(),
            ] : null),
            // Khoi B (FIX-097): current revision-reason
            // classification, staff only. The key is absent for
            // Portal clients — internal labels never leave the
            // agency. Null means unclassified (legacy included).
            'classification' => $this->when(
                $request->user()?->currentMembership()?->kind === Membership::KIND_STAFF
                    && $this->relationLoaded('revisionClassifications'),
                fn () => RevisionClassification::present(
                    RevisionClassification::currentBatch($this->revisionClassifications)
                )
            ),
            // Derived at read time in the agency timezone (AP-2).
            'is_overdue' => $this->isOverdue(),
            'response_comment' => $this->response_comment,
            'created_by' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
            ] : null),
            'responded_by' => $this->whenLoaded('responder', fn () => $this->responder ? [
                'id' => $this->responder->id,
                'name' => $this->responder->name,
            ] : null),
            'responded_at' => $this->responded_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}

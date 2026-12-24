<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Manual time entry (BE-028, DEC-041 RC-1; Lat 2 BI-102 internal
 * time). Rate snapshots are deliberately absent: cost rates are
 * Owner-only, so this resource never carries money. Internal
 * entries carry their activity (standard key and/or custom
 * category) and optional client/lead link instead of a project.
 */
class TimeEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'membership_id' => $this->membership_id,
            'entry_type' => $this->entry_type,
            'member' => $this->whenLoaded('membership', fn () => $this->membership?->user ? [
                'id' => $this->membership->user->id,
                'name' => $this->membership->user->name,
                'email' => $this->membership->user->email,
            ] : null),
            'project' => $this->whenLoaded('project', fn () => $this->project ? [
                'id' => $this->project->id,
                'name' => $this->project->name,
            ] : null),
            'task' => $this->whenLoaded('task', fn () => $this->task ? [
                'id' => $this->task->id,
                'title' => $this->task->title,
            ] : null),
            'internal_activity_key' => $this->internal_activity_key,
            'internal_activity_category' => $this->whenLoaded(
                'internalActivityCategory',
                fn () => $this->internalActivityCategory ? [
                    'id' => $this->internalActivityCategory->id,
                    'name' => $this->internalActivityCategory->name,
                    'is_active' => (bool) $this->internalActivityCategory->is_active,
                ] : null
            ),
            'client' => $this->whenLoaded('client', fn () => $this->client ? [
                'id' => $this->client->id,
                'name' => $this->client->name,
            ] : null),
            'lead' => $this->whenLoaded('lead', fn () => $this->lead ? [
                'id' => $this->lead->id,
                'name' => $this->lead->name,
                'company_name' => $this->lead->company_name,
            ] : null),
            'started_at' => $this->started_at?->toISOString(),
            'ended_at' => $this->ended_at?->toISOString(),
            'duration_minutes' => $this->duration_minutes,
            'billable' => (bool) $this->billable,
            'note' => $this->note,
            'source' => $this->source,
            'billed' => $this->isBilled(),
            'edited_by' => $this->edited_by,
            'edited_at' => $this->edited_at?->toISOString(),
            'edit_reason' => $this->edit_reason,
            'original_started_at' => $this->original_started_at?->toISOString(),
            'original_ended_at' => $this->original_ended_at?->toISOString(),
            'original_duration_minutes' => $this->original_duration_minutes,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}

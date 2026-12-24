<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Finance reconciliation figures (docs/FINANCE_CONTRACT.md
        // section 6), computed at read like the progress percent.
        // DEC-047: cut server-side behind projects.finance.view
        // (Owner/Admin/Sales/Accountant); PM/Member payloads carry
        // nulls, so no client can render money it must not see.
        $seesFinance = $request->user()?->hasPermission('projects.finance.view') ?? false;
        $invoicedTotal = $seesFinance ? $this->invoicedTotal() : null;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'status' => $this->status,
            'client' => $this->whenLoaded('client', fn () => $this->client ? [
                'id' => $this->client->id,
                'name' => $this->client->name,
            ] : null),
            'project_manager' => $this->whenLoaded('projectManager', fn () => $this->projectManager ? [
                'id' => $this->projectManager->id,
                'name' => $this->projectManager->name,
                'email' => $this->projectManager->email,
            ] : null),
            'start_date' => $this->start_date?->toDateString(),
            'due_date' => $this->due_date?->toDateString(),
            'budget' => $seesFinance ? $this->budget : null,
            'estimated_minutes' => $this->estimated_minutes !== null ? (int) $this->estimated_minutes : null,
            'invoiced_total' => $seesFinance ? number_format($invoicedTotal, 2, '.', '') : null,
            'draft_total' => $seesFinance ? number_format($this->draftTotal(), 2, '.', '') : null,
            'collected_total' => $seesFinance ? number_format($this->collectedTotal(), 2, '.', '') : null,
            'remaining_budget' => $seesFinance && $this->budget !== null
                ? number_format(round((float) $this->budget - $invoicedTotal, 2), 2, '.', '')
                : null,
            'tasks_count' => $this->whenCounted('tasks'),
            'tasks_done_count' => $this->when(
                $this->tasks_done_count !== null || isset($this->tasks_done_count),
                fn () => $this->tasks_done_count !== null ? (int) $this->tasks_done_count : null
            ),
            'progress_percent' => $this->when(
                isset($this->tasks_count) || isset($this->tasks_done_count),
                fn () => $this->progressPercent()
            ),
            'milestones_count' => $this->whenCounted('milestones'),
            'members' => $this->whenLoaded('members', fn () => $this->members->map(fn ($member) => [
                'id' => $member->id,
                'name' => $member->name,
                'email' => $member->email,
                'via_team_id' => $member->pivot->via_team_id,
            ])->values()),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}

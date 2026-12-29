<?php

namespace Database\Factories;

use App\Models\Project;
use App\Models\ScopeChange;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<ScopeChange> */
class ScopeChangeFactory extends Factory
{
    protected $model = ScopeChange::class;

    public function definition(): array
    {
        return [
            // Bypass is safe: factory-only lookup of the parent
            // row's own agency_id by primary key.
            'agency_id' => fn (array $attrs) => Project::withoutGlobalScopes()
                ->find($attrs['project_id'])?->agency_id,
            'project_id' => Project::factory(),
            'approval_request_id' => null,
            'supersedes_id' => null,
            'title' => fake()->sentence(4),
            'description' => fake()->sentence(),
            'origin' => ScopeChange::ORIGIN_AGENCY,
            'reason' => null,
            'internal_note' => null,
            'estimated_minutes_delta' => null,
            'budget_delta' => null,
            'due_date_delta_days' => null,
            'new_due_date' => null,
            'status' => ScopeChange::STATUS_DRAFT,
            'agreement_kind' => null,
            'proposed_by' => User::factory(),
        ];
    }
}

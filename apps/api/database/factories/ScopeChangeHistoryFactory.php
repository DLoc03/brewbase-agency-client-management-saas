<?php

namespace Database\Factories;

use App\Models\ScopeChange;
use App\Models\ScopeChangeHistory;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<ScopeChangeHistory> */
class ScopeChangeHistoryFactory extends Factory
{
    protected $model = ScopeChangeHistory::class;

    public function definition(): array
    {
        return [
            // Bypass is safe: factory-only lookup of the parent
            // row's own agency_id by primary key.
            'agency_id' => fn (array $attrs) => ScopeChange::withoutGlobalScopes()
                ->find($attrs['scope_change_id'])?->agency_id,
            'scope_change_id' => ScopeChange::factory(),
            'action' => ScopeChangeHistory::ACTION_CREATED,
            'from_status' => null,
            'to_status' => ScopeChange::STATUS_DRAFT,
            'changes' => null,
            'note' => null,
            'actor_id' => User::factory(),
        ];
    }
}

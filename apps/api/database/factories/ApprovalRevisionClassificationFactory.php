<?php

namespace Database\Factories;

use App\Models\ApprovalRequest;
use App\Models\ApprovalRevisionClassification;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<ApprovalRevisionClassification> */
class ApprovalRevisionClassificationFactory extends Factory
{
    protected $model = ApprovalRevisionClassification::class;

    public function definition(): array
    {
        return [
            // Bypass is safe: factory-only lookup of the parent
            // row's own agency_id by primary key.
            'agency_id' => fn (array $attrs) => ApprovalRequest::withoutGlobalScopes()
                ->find($attrs['approval_request_id'])?->agency_id,
            'approval_request_id' => ApprovalRequest::factory(),
            'batch_id' => (string) Str::uuid(),
            'reason_code' => ApprovalRevisionClassification::REASON_CLIENT_CHANGE,
            'is_primary' => true,
            'note' => null,
            'classified_by' => User::factory(),
            'classified_at' => now(),
            'supersedes_batch_id' => null,
            'change_reason' => null,
        ];
    }
}

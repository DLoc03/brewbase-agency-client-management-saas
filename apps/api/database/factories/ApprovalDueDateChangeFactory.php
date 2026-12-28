<?php

namespace Database\Factories;

use App\Models\ApprovalDueDateChange;
use App\Models\ApprovalRequest;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<ApprovalDueDateChange> */
class ApprovalDueDateChangeFactory extends Factory
{
    protected $model = ApprovalDueDateChange::class;

    public function definition(): array
    {
        return [
            'agency_id' => fn (array $attrs) => ApprovalRequest::find(
                $attrs['approval_request_id']
            )?->agency_id,
            'approval_request_id' => ApprovalRequest::factory(),
            'old_due_date' => null,
            'new_due_date' => null,
            'reason' => null,
            'changed_by' => null,
        ];
    }
}

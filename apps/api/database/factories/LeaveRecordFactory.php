<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\LeaveRecord;
use App\Models\Membership;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<LeaveRecord> */
class LeaveRecordFactory extends Factory
{
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'membership_id' => Membership::factory(),
            'type' => LeaveRecord::TYPE_ANNUAL,
            'starts_on' => '2026-12-21',
            'ends_on' => '2026-12-21',
            'minutes_per_day' => null,
            'status' => LeaveRecord::STATUS_CONFIRMED,
            'notes' => null,
        ];
    }
}

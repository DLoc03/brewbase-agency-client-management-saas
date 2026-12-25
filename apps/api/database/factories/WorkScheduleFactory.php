<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\WorkSchedule;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<WorkSchedule> */
class WorkScheduleFactory extends Factory
{
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'membership_id' => null,
            'weekday_minutes' => WorkSchedule::DEFAULT_WEEK,
        ];
    }
}

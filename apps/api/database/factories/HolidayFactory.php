<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\Holiday;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Holiday> */
class HolidayFactory extends Factory
{
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'name' => fake()->words(2, true),
            'starts_on' => '2026-12-25',
            'ends_on' => '2026-12-25',
            'minutes_per_day' => null,
            'status' => Holiday::STATUS_ACTIVE,
            'notes' => null,
        ];
    }
}

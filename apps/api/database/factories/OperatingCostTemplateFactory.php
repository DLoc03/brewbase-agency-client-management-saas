<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\OperatingCostTemplate;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<OperatingCostTemplate> */
class OperatingCostTemplateFactory extends Factory
{
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'category' => 'software',
            'name' => fake()->words(2, true),
            'amount' => 100,
            'currency' => 'USD',
            'converted_amount' => 100,
            'frequency' => OperatingCostTemplate::FREQUENCY_MONTHLY,
            'starts_on' => '2026-12-01',
            'ends_on' => null,
            'includes_staff_cost' => false,
            'notes' => null,
            'is_active' => true,
        ];
    }
}

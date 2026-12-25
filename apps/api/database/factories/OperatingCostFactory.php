<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\OperatingCost;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<OperatingCost> */
class OperatingCostFactory extends Factory
{
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'template_id' => null,
            'category' => 'premises',
            'name' => fake()->words(2, true),
            'amount' => 100,
            'currency' => 'USD',
            'converted_amount' => 100,
            'period_start' => '2026-12-01',
            'period_end' => '2026-12-31',
            'spent_on' => '2026-12-01',
            'status' => OperatingCost::STATUS_ACTIVE,
            'includes_staff_cost' => false,
            'notes' => null,
        ];
    }
}

<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\InternalActivityCategory;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<InternalActivityCategory> */
class InternalActivityCategoryFactory extends Factory
{
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'name' => fake()->unique()->words(2, true),
            'is_active' => true,
        ];
    }
}

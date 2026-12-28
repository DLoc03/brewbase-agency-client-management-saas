<?php

namespace Database\Factories;

use App\Models\DeliveryBatch;
use App\Models\Project;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<DeliveryBatch> */
class DeliveryBatchFactory extends Factory
{
    protected $model = DeliveryBatch::class;

    public function definition(): array
    {
        return [
            'agency_id' => fn (array $attrs) => Project::find($attrs['project_id'])?->agency_id,
            'project_id' => Project::factory(),
            'title' => null,
            'created_by' => null,
        ];
    }
}

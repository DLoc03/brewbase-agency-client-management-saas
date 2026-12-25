<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\Membership;
use App\Models\Project;
use App\Models\TimeEntry;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<TimeEntry> */
class TimeEntryFactory extends Factory
{
    public function definition(): array
    {
        $started = now()->subHours(2)->startOfMinute();

        return [
            'agency_id' => Agency::factory(),
            'membership_id' => Membership::factory(),
            'project_id' => Project::factory(),
            'task_id' => null,
            'started_at' => $started,
            'ended_at' => $started->copy()->addHour(),
            'duration_minutes' => 60,
            'billable' => true,
            'note' => null,
            'source' => TimeEntry::SOURCE_MANUAL,
            'entry_type' => TimeEntry::TYPE_PROJECT,
        ];
    }

    /** Lat 2 internal time: no project/task, never billable. */
    public function internal(string $activityKey = 'administration'): static
    {
        return $this->state(fn () => [
            'entry_type' => TimeEntry::TYPE_INTERNAL,
            'project_id' => null,
            'task_id' => null,
            'internal_activity_key' => $activityKey,
            'billable' => false,
        ]);
    }
}

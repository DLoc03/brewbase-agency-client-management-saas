<?php

namespace Tests\Feature\Projects;

use App\Models\Client;
use App\Models\Project;
use App\Models\Role;
use App\Models\Task;
use App\Models\TimeEntry;
use App\Models\User;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * BI-101 Lat 1 (DEC-045): project-level estimated/committed hours
 * with append-only change history, 80%/100% thresholds, pace
 * forecast, and missing estimate reported as missing — never zero.
 * Worked example from the spec: estimate 100h, logged 85h at 60%
 * task progress forecasts about 141.7h, a scope-creep risk.
 */
class ProjectEstimatedHoursTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    private function projectFor(User $user, array $attrs = []): Project
    {
        return Tenant::run($user->agency_id, function () use ($user, $attrs) {
            $client = Client::factory()->create(['agency_id' => $user->agency_id]);

            return Project::factory()->create(array_merge([
                'agency_id' => $user->agency_id,
                'client_id' => $client->id,
                'status' => Project::STATUS_IN_PROGRESS,
            ], $attrs));
        });
    }

    private function logMinutes(User $user, Project $project, int $minutes, bool $billable = true): void
    {
        Tenant::run($user->agency_id, function () use ($user, $project, $minutes, $billable) {
            TimeEntry::factory()->create([
                'agency_id' => $user->agency_id,
                'membership_id' => $user->testMembership->id,
                'project_id' => $project->id,
                'duration_minutes' => $minutes,
                'billable' => $billable,
                'cost_rate_snapshot' => 15,
                'billable_rate_snapshot' => 40,
            ]);
        });
    }

    public function test_create_with_estimate_records_history_and_update_appends(): void
    {
        $owner = $this->makeMembershipUser();
        $client = Tenant::run($owner->agency_id, fn () => Client::factory()->create(['agency_id' => $owner->agency_id]));

        $id = $this->as($owner)->postJson('/api/v1/projects', [
            'client_id' => $client->id,
            'name' => 'Estimate project',
            'estimated_minutes' => 6000,
            'estimate_change_reason' => 'Initial commitment',
        ])->assertCreated()
            ->assertJsonPath('data.estimated_minutes', 6000)
            ->json('data.id');

        $this->as($owner)->patchJson("/api/v1/projects/{$id}", [
            'estimated_minutes' => 7200,
            'estimate_change_reason' => 'Scope added',
        ])->assertOk()->assertJsonPath('data.estimated_minutes', 7200);

        // Clearing the estimate is a recorded change back to missing.
        $this->as($owner)->patchJson("/api/v1/projects/{$id}", [
            'estimated_minutes' => null,
        ])->assertOk()->assertJsonPath('data.estimated_minutes', null);

        $history = $this->as($owner)->getJson("/api/v1/projects/{$id}/estimate-history")
            ->assertOk()->json('data');
        $this->assertCount(3, $history);
        $this->assertSame(7200, $history[0]['old_minutes']);
        $this->assertNull($history[0]['new_minutes']);
        $this->assertSame(6000, $history[1]['old_minutes']);
        $this->assertSame(7200, $history[1]['new_minutes']);
        $this->assertSame('Scope added', $history[1]['reason']);
        $this->assertNull($history[2]['old_minutes']);
        $this->assertSame(6000, $history[2]['new_minutes']);
        $this->assertSame($owner->name, $history[2]['changed_by_name']);
    }

    public function test_estimate_must_be_positive_and_optional(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);

        $this->as($owner)->patchJson("/api/v1/projects/{$project->id}", [
            'estimated_minutes' => 0,
        ])->assertUnprocessable();

        // No estimate: profitability reports not_set with nulls.
        $this->logMinutes($owner, $project, 600);
        $estimate = $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()->json('data.hours.estimate');
        $this->assertNull($estimate['project_estimated_minutes']);
        $this->assertNull($estimate['remaining_minutes']);
        $this->assertNull($estimate['used_percent']);
        $this->assertSame('not_set', $estimate['status']);
        $this->assertNull($estimate['forecast_total_minutes']);
        $this->assertFalse($estimate['scope_creep_risk']);
    }

    public function test_thresholds_forecast_and_task_estimate_comparison(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner, ['estimated_minutes' => 6000]); // 100h

        Tenant::run($owner->agency_id, function () use ($owner, $project) {
            // 5 tasks, 3 done = 60% progress; task estimates sum 90h,
            // one task missing its estimate.
            foreach ([1200, 1200, 1200, 1200, 600] as $i => $est) {
                Task::factory()->create([
                    'agency_id' => $owner->agency_id,
                    'project_id' => $project->id,
                    'status' => $i < 3 ? Task::STATUS_DONE : Task::STATUS_TODO,
                    'estimated_minutes' => $est,
                ]);
            }
            Task::factory()->create([
                'agency_id' => $owner->agency_id,
                'project_id' => $project->id,
                'status' => Task::STATUS_TODO,
                'estimated_minutes' => null,
            ]);
        });
        // 85h logged: 80h billable + 5h non-billable.
        $this->logMinutes($owner, $project, 4800, true);
        $this->logMinutes($owner, $project, 300, false);

        $estimate = $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()->json('data.hours.estimate');
        $this->assertSame(6000, $estimate['project_estimated_minutes']);
        $this->assertSame(5100, $estimate['logged_minutes']);
        $this->assertSame(4800, $estimate['billable_minutes']);
        $this->assertSame(300, $estimate['non_billable_minutes']);
        $this->assertSame(900, $estimate['remaining_minutes']);
        $this->assertEquals(85.0, $estimate['used_percent']);
        $this->assertSame('warning_80', $estimate['status']);
        $this->assertSame(5400, $estimate['task_estimated_minutes']);
        $this->assertSame(1, $estimate['tasks_missing_estimate']);
        // 5100 logged at 50% progress (3 of 6 tasks) forecasts 10200.
        $this->assertSame(50, $estimate['progress_percent']);
        $this->assertSame(10200, $estimate['forecast_total_minutes']);
        $this->assertSame(4200, $estimate['forecast_over_minutes']);
        $this->assertTrue($estimate['scope_creep_risk']);

        // Push past 100%.
        $this->logMinutes($owner, $project, 1200, true);
        $estimate = $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()->json('data.hours.estimate');
        $this->assertSame('over_100', $estimate['status']);
        $this->assertSame(-300, $estimate['remaining_minutes']);
    }

    public function test_pm_and_member_see_estimate_hours_without_money(): void
    {
        $owner = $this->makeMembershipUser();
        $pm = $this->makeMembershipUser([Role::PROJECT_MANAGER], $owner->agency_id);
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $project = $this->projectFor($owner, ['estimated_minutes' => 6000]);
        $this->logMinutes($owner, $project, 600);

        $data = $this->as($pm)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()->json('data');
        $this->assertArrayNotHasKey('money', $data);
        $this->assertSame(6000, $data['hours']['estimate']['project_estimated_minutes']);

        // DEC-047: a participating Team Member sees the scope bar
        // (hours/estimate, own by-member row) with no money keys.
        Tenant::run($owner->agency_id, fn () => $project->members()->attach($member->id));
        $memberData = $this->as($member)
            ->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()->json('data');
        $this->assertArrayNotHasKey('money', $memberData);
        $this->assertSame(6000, $memberData['hours']['estimate']['project_estimated_minutes']);
        $this->assertCount(0, $memberData['hours']['by_member']);
    }

    public function test_bi_row_and_data_quality_use_project_estimate(): void
    {
        $owner = $this->makeMembershipUser();
        $withEstimate = $this->projectFor($owner, ['estimated_minutes' => 6000]);
        $this->projectFor($owner); // active, no estimate
        $this->logMinutes($owner, $withEstimate, 5100);

        $rows = $this->as($owner)->getJson('/api/v1/bi/profitability/projects')
            ->assertOk()->json('data.rows');
        $row = collect($rows)->firstWhere('project_id', $withEstimate->id);
        $this->assertSame(6000, $row['estimate']['project_estimated_minutes']);
        $this->assertEquals(85.0, $row['estimate']['used_percent']);
        $this->assertSame('warning_80', $row['estimate']['status']);

        $dq = $this->as($owner)->getJson('/api/v1/bi/data-quality')
            ->assertOk()->json('data');
        $this->assertSame(1, $dq['active_projects_missing_estimate']);
    }

    public function test_estimate_history_is_tenant_scoped(): void
    {
        $owner = $this->makeMembershipUser();
        $outsider = $this->makeMembershipUser();
        $project = $this->projectFor($owner, ['estimated_minutes' => 6000]);

        $this->as($outsider)->getJson("/api/v1/projects/{$project->id}/estimate-history")
            ->assertNotFound();
    }
}

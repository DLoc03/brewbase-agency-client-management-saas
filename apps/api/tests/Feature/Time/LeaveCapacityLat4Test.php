<?php

namespace Tests\Feature\Time;

use App\Models\Holiday;
use App\Models\LeaveRecord;
use App\Models\Project;
use App\Models\Role;
use App\Models\Task;
use App\Models\Team;
use App\Models\TimeEntry;
use App\Models\User;
use App\Models\WorkSchedule;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Lat 4 (BI-104, DEC-045) real capacity. Hand-computed anchor
 * from the plan: a 40h week with 8h confirmed leave has 32h
 * capacity; 30h committed is 93.8%, not 75%. Week used below is
 * Mon 2026-12-21 .. Sun 2026-12-27, agency schedule Mon-Fri 8h.
 */
class LeaveCapacityLat4Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->travelTo(Carbon::parse('2026-12-23 12:00:00', 'UTC'));
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    /** Owner + Admin + PM + Member in one agency. */
    private function team(): array
    {
        $owner = $this->makeMembershipUser([Role::OWNER], null, ['name' => 'Owner']);
        $agencyId = $owner->agency_id;

        return [
            'owner' => $owner,
            'admin' => $this->makeMembershipUser([Role::ADMIN], $agencyId, ['name' => 'Admin']),
            'pm' => $this->makeMembershipUser([Role::PROJECT_MANAGER], $agencyId, ['name' => 'Pm']),
            'member' => $this->makeMembershipUser([Role::TEAM_MEMBER], $agencyId, ['name' => 'Member']),
            'agency_id' => $agencyId,
        ];
    }

    private function capacityRow(User $actor, User $member, string $week = '2026-12-23'): array
    {
        $response = $this->as($actor)->getJson("/api/v1/time/capacity?week={$week}")
            ->assertOk();
        $row = collect($response->json('data'))
            ->firstWhere('membership_id', $member->testMembership->id);
        $this->assertNotNull($row);

        return $row;
    }

    private function recordLeave(User $actor, array $payload): array
    {
        return $this->as($actor)->postJson('/api/v1/leave-records', $payload)
            ->assertCreated()->json('data');
    }

    public function test_anchor_40h_week_minus_8h_leave_committed_30h_is_93_8_percent(): void
    {
        $f = $this->team();
        $member = $f['member'];

        // Member records annual leave Tue 2026-12-22 (full day);
        // it starts pending and does not move capacity yet.
        $record = $this->recordLeave($member, [
            'type' => 'annual_leave',
            'starts_on' => '2026-12-22',
            'ends_on' => '2026-12-22',
        ]);
        $this->assertSame('pending', $record['status']);
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(2400, $row['scheduled_minutes']);
        $this->assertSame(0, $row['leave_minutes']);
        $this->assertSame(2400, $row['capacity_minutes']);
        $this->assertSame(480, $row['pending_leave_minutes']);
        $this->assertTrue($row['has_pending_leave']);

        // Admin confirms; capacity drops to 32h.
        $this->as($f['admin'])
            ->postJson("/api/v1/leave-records/{$record['id']}/confirm")
            ->assertOk()->assertJsonPath('data.status', 'confirmed');

        // Committed 30h = 20h logged this week + 10h estimate left.
        $project = Project::factory()->create(['agency_id' => $f['agency_id']]);
        TimeEntry::factory()->create([
            'agency_id' => $f['agency_id'],
            'membership_id' => $member->testMembership->id,
            'project_id' => $project->id,
            'started_at' => '2026-12-21 09:00:00',
            'ended_at' => '2026-12-21 10:00:00',
            'duration_minutes' => 1200,
        ]);
        Task::factory()->create([
            'agency_id' => $f['agency_id'],
            'project_id' => $project->id,
            'assignee_id' => $member->id,
            'status' => Task::STATUS_TODO,
            'estimated_minutes' => 600,
        ]);

        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(2400, $row['scheduled_minutes']);
        $this->assertSame(0, $row['holiday_minutes']);
        $this->assertSame(480, $row['leave_minutes']);
        $this->assertSame(480, $row['annual_leave_minutes']);
        $this->assertSame(0, $row['makeup_minutes']);
        $this->assertSame(1920, $row['capacity_minutes']);
        $this->assertSame(1920, $row['weekly_capacity_minutes']);
        $this->assertSame(1800, $row['committed_minutes']);
        $this->assertSame(93.8, $row['utilization_percent']);
        $this->assertSame('busy', $row['status']);
        $this->assertTrue($row['capacity_complete']);
        $this->assertSame('agency', $row['schedule_source']);

        // BI-2 people row for the same week agrees, committed week too.
        $people = $this->as($f['pm'])
            ->getJson('/api/v1/bi/productivity/people?from=2026-12-21&to=2026-12-27')
            ->assertOk();
        $person = collect($people->json('data.rows'))
            ->firstWhere('user_id', $member->id);
        $this->assertSame(1920, $person['period_capacity_minutes']);
        $this->assertSame(480, $person['leave_minutes']);
        $this->assertSame(1920, $person['committed_week']['weekly_capacity_minutes']);
        $this->assertSame(93.8, $person['committed_week']['utilization_percent']);
        $this->assertArrayNotHasKey('unbilled_estimated_value', $person);
        $dq = $people->json('data.data_quality');
        $this->assertSame(480, $dq['confirmed_leave_minutes']);
        $this->assertSame(0, $dq['missing_schedule_members']);
        $this->assertSame(0, $dq['pending_leave_records']);
    }

    public function test_holiday_leave_overlap_priority_and_makeup_adds_back(): void
    {
        $f = $this->team();
        $member = $f['member'];

        // Holiday Wed 2026-12-23 full day + confirmed leave the
        // same day: holiday wins, leave deducts nothing extra,
        // capacity = 40h - 8h, never negative or double-counted.
        $this->as($f['admin'])->postJson('/api/v1/holidays', [
            'name' => 'Company day',
            'starts_on' => '2026-12-23',
            'ends_on' => '2026-12-23',
        ])->assertCreated();
        $this->recordLeave($f['admin'], [
            'membership_id' => $member->testMembership->id,
            'type' => 'annual_leave',
            'starts_on' => '2026-12-23',
            'ends_on' => '2026-12-23',
        ]);
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(480, $row['holiday_minutes']);
        $this->assertSame(0, $row['leave_minutes']);
        $this->assertSame(1920, $row['capacity_minutes']);

        // Make-up work Sat 2026-12-26, 4h: adds on a non-working day.
        $makeup = $this->recordLeave($f['admin'], [
            'membership_id' => $member->testMembership->id,
            'type' => 'makeup_work',
            'starts_on' => '2026-12-26',
            'ends_on' => '2026-12-26',
            'minutes_per_day' => 240,
        ]);
        $this->assertSame('confirmed', $makeup['status']);
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(240, $row['makeup_minutes']);
        $this->assertSame(2160, $row['capacity_minutes']);

        // Partial holiday (4h) + full-day leave same day deducts
        // 4h + 4h = the scheduled day, no more.
        $other = $this->makeMembershipUser(
            [Role::TEAM_MEMBER], $f['agency_id'], ['name' => 'Other']
        );
        $this->as($f['admin'])->postJson('/api/v1/holidays', [
            'name' => 'Half day',
            'starts_on' => '2026-12-24',
            'ends_on' => '2026-12-24',
            'minutes_per_day' => 240,
        ])->assertCreated();
        $this->recordLeave($f['admin'], [
            'membership_id' => $other->testMembership->id,
            'type' => 'unpaid_leave',
            'starts_on' => '2026-12-24',
            'ends_on' => '2026-12-24',
        ]);
        // Overlapping second leave record the same day is capped.
        $this->recordLeave($f['admin'], [
            'membership_id' => $other->testMembership->id,
            'type' => 'annual_leave',
            'starts_on' => '2026-12-24',
            'ends_on' => '2026-12-24',
        ]);
        $row = $this->capacityRow($f['owner'], $other);
        // Wed holiday 480 + Thu holiday 240; Thu leave capped 240.
        $this->assertSame(720, $row['holiday_minutes']);
        $this->assertSame(240, $row['leave_minutes']);
        $this->assertSame(240, $row['unpaid_leave_minutes']);
        $this->assertSame(2400 - 720 - 240, $row['capacity_minutes']);
        $this->assertGreaterThanOrEqual(0, $row['capacity_minutes']);
    }

    public function test_pending_rejected_cancelled_never_deduct_and_edit_flow(): void
    {
        $f = $this->team();
        $member = $f['member'];

        $record = $this->recordLeave($member, [
            'type' => 'unpaid_leave',
            'starts_on' => '2026-12-22',
            'ends_on' => '2026-12-22',
            'minutes_per_day' => 240,
        ]);
        // Member edits own pending record.
        $this->as($member)->patchJson("/api/v1/leave-records/{$record['id']}", [
            'minutes_per_day' => 480,
        ])->assertOk()->assertJsonPath('data.minutes_per_day', 480);

        // Rejected: no deduction; editing sends it back to pending.
        $this->as($f['admin'])
            ->postJson("/api/v1/leave-records/{$record['id']}/reject")
            ->assertOk()->assertJsonPath('data.status', 'rejected');
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(2400, $row['capacity_minutes']);
        $this->as($member)->patchJson("/api/v1/leave-records/{$record['id']}", [
            'notes' => 'Updated',
        ])->assertOk()->assertJsonPath('data.status', 'pending');

        // Confirm: deducts. Member cannot edit a confirmed record,
        // but can cancel it; capacity returns.
        $this->as($f['owner'])
            ->postJson("/api/v1/leave-records/{$record['id']}/confirm")->assertOk();
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(1920, $row['capacity_minutes']);
        $this->as($member)->patchJson("/api/v1/leave-records/{$record['id']}", [
            'minutes_per_day' => 60,
        ])->assertForbidden();
        $this->as($member)
            ->postJson("/api/v1/leave-records/{$record['id']}/cancel")
            ->assertOk()->assertJsonPath('data.status', 'cancelled');
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(2400, $row['capacity_minutes']);
        $this->assertSame(0, $row['leave_minutes']);
    }

    public function test_member_override_agency_default_and_missing_schedule_is_incomplete(): void
    {
        $f = $this->team();
        $member = $f['member'];

        // Member override Mon-Thu 8h, Fri off: 32h week.
        $this->as($f['admin'])->putJson(
            "/api/v1/work-schedules/members/{$member->testMembership->id}",
            ['weekday_minutes' => [1 => 480, 2 => 480, 3 => 480, 4 => 480, 5 => 0, 6 => 0, 7 => 0]]
        )->assertOk()->assertJsonPath('data.weekly_minutes', 1920);
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame('member', $row['schedule_source']);
        $this->assertSame(1920, $row['scheduled_minutes']);
        $this->assertSame(1920, $member->testMembership->fresh()->weekly_capacity_minutes);

        // Agency default gains Saturday 4h: non-override members
        // move to 44h, the override member stays at 32h.
        $this->as($f['owner'])->putJson('/api/v1/work-schedules/agency', [
            'weekday_minutes' => [1 => 480, 2 => 480, 3 => 480, 4 => 480, 5 => 480, 6 => 240, 7 => 0],
        ])->assertOk()->assertJsonPath('data.weekly_minutes', 2640);
        $this->assertSame(2640, $this->capacityRow($f['owner'], $f['pm'])['scheduled_minutes']);
        $this->assertSame(1920, $this->capacityRow($f['owner'], $member)['scheduled_minutes']);

        // Removing the override falls back to the agency default.
        $this->as($f['admin'])->deleteJson(
            "/api/v1/work-schedules/members/{$member->testMembership->id}"
        )->assertOk()->assertJsonPath('data.source', 'agency');
        $this->assertSame(2640, $this->capacityRow($f['owner'], $member)['scheduled_minutes']);

        // Removing the agency default: capacity is null/incomplete
        // for members without an override, never zero.
        $this->as($f['owner'])->deleteJson('/api/v1/work-schedules/agency')->assertOk();
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertNull($row['capacity_minutes']);
        $this->assertNull($row['weekly_capacity_minutes']);
        $this->assertNull($row['scheduled_minutes']);
        $this->assertFalse($row['capacity_complete']);
        $this->assertSame(['missing_schedule'], $row['incomplete_reasons']);
        $this->assertSame('unknown', $row['status']);
        $this->assertNull($row['utilization_percent']);

        // BI totals and data quality say incomplete, not partial.
        $people = $this->as($f['owner'])
            ->getJson('/api/v1/bi/productivity/people?from=2026-12-21&to=2026-12-27')
            ->assertOk();
        $this->assertNull($people->json('data.totals.period_capacity_minutes'));
        $this->assertFalse($people->json('data.totals.capacity_complete'));
        $this->assertGreaterThan(0, $people->json('data.totals.incomplete_capacity_members'));
        $this->assertGreaterThan(0, $people->json('data.data_quality.missing_schedule_members'));
        $csv = $this->as($f['owner'])
            ->get('/api/v1/bi/productivity/people/export?from=2026-12-21&to=2026-12-27&locale=en')
            ->assertOk()->streamedContent();
        $this->assertStringContainsString('Capacity complete', $csv);
        $this->assertStringContainsString('No', $csv);
    }

    public function test_rbac_member_own_pm_sees_all_sales_own_only_admin_manages(): void
    {
        $f = $this->team();
        $member = $f['member'];
        $sales = $this->makeMembershipUser(
            [Role::SALES_MANAGER], $f['agency_id'], ['name' => 'Sales']
        );
        $accountant = $this->makeMembershipUser(
            [Role::ACCOUNTANT], $f['agency_id'], ['name' => 'Accountant']
        );

        $record = $this->recordLeave($member, [
            'type' => 'annual_leave',
            'starts_on' => '2026-12-22',
            'ends_on' => '2026-12-22',
        ]);

        // Member: own list only, cannot confirm, cannot record or
        // edit for someone else, cannot manage holidays/schedules.
        $list = $this->as($member)->getJson('/api/v1/leave-records')->assertOk();
        $this->assertCount(1, $list->json('data.rows'));
        $this->assertFalse($list->json('data.can_manage'));
        $this->as($member)->postJson("/api/v1/leave-records/{$record['id']}/confirm")
            ->assertForbidden();
        $this->as($member)->postJson('/api/v1/leave-records', [
            'membership_id' => $f['pm']->testMembership->id,
            'type' => 'annual_leave',
            'starts_on' => '2026-12-22',
            'ends_on' => '2026-12-22',
        ])->assertForbidden();
        $this->as($member)->postJson('/api/v1/holidays', [
            'name' => 'X', 'starts_on' => '2026-12-25', 'ends_on' => '2026-12-25',
        ])->assertForbidden();
        $this->as($member)->putJson('/api/v1/work-schedules/agency', [
            'weekday_minutes' => [1 => 480],
        ])->assertForbidden();
        // Own capacity row only.
        $own = $this->as($member)->getJson('/api/v1/time/capacity?week=2026-12-23')
            ->assertOk();
        $this->assertCount(1, $own->json('data'));

        // PM: sees all leave + capacity, no money, cannot confirm
        // or manage holidays/schedules.
        $pmList = $this->as($f['pm'])->getJson('/api/v1/leave-records')->assertOk();
        $this->assertCount(1, $pmList->json('data.rows'));
        $this->assertTrue($pmList->json('data.can_see_all'));
        $this->as($f['pm'])->postJson("/api/v1/leave-records/{$record['id']}/confirm")
            ->assertForbidden();
        $this->as($f['pm'])->patchJson("/api/v1/leave-records/{$record['id']}", [
            'notes' => 'PM edit',
        ])->assertForbidden();
        $pmCapacity = $this->as($f['pm'])->getJson('/api/v1/time/capacity?week=2026-12-23')
            ->assertOk()->assertDontSee('cost_rate');
        $this->assertGreaterThan(1, count($pmCapacity->json('data')));

        // Sales/Accountant: record own leave, see only own, but
        // capacity/BI surfaces stay blocked (no workload.view).
        foreach ([$sales, $accountant] as $actor) {
            $own = $this->recordLeave($actor, [
                'type' => 'annual_leave',
                'starts_on' => '2026-12-24',
                'ends_on' => '2026-12-24',
            ]);
            $this->assertSame('pending', $own['status']);
            $list = $this->as($actor)->getJson('/api/v1/leave-records')->assertOk();
            $this->assertCount(1, $list->json('data.rows'));
            $this->as($actor)->getJson('/api/v1/time/capacity')->assertForbidden();
            $this->as($actor)->getJson('/api/v1/bi/productivity/people')->assertForbidden();
            $this->as($actor)->getJson('/api/v1/bi/productivity/drill-down/capacity')
                ->assertForbidden();
        }

        // Admin confirms and edits another member's record.
        $this->as($f['admin'])->patchJson("/api/v1/leave-records/{$record['id']}", [
            'notes' => 'Confirmed by phone',
        ])->assertOk();
        $this->as($f['admin'])->postJson("/api/v1/leave-records/{$record['id']}/confirm")
            ->assertOk()->assertJsonPath('data.confirmed_by_name', 'Admin');
    }

    public function test_validation_cross_tenant_csv_and_drill_down(): void
    {
        $f = $this->team();
        $member = $f['member'];

        // Make-up work without explicit minutes is invalid.
        $this->as($member)->postJson('/api/v1/leave-records', [
            'type' => 'makeup_work',
            'starts_on' => '2026-12-26',
            'ends_on' => '2026-12-26',
        ])->assertStatus(422);
        // End before start, zero minutes, over-long range.
        $this->as($member)->postJson('/api/v1/leave-records', [
            'type' => 'annual_leave',
            'starts_on' => '2026-12-24',
            'ends_on' => '2026-12-22',
        ])->assertStatus(422);
        $this->as($member)->postJson('/api/v1/leave-records', [
            'type' => 'annual_leave',
            'starts_on' => '2026-12-22',
            'ends_on' => '2026-12-22',
            'minutes_per_day' => 0,
        ])->assertStatus(422);
        $this->as($member)->postJson('/api/v1/leave-records', [
            'type' => 'annual_leave',
            'starts_on' => '2026-01-01',
            'ends_on' => '2027-12-31',
        ])->assertStatus(422);

        $holiday = $this->as($f['admin'])->postJson('/api/v1/holidays', [
            'name' => 'Company day',
            'starts_on' => '2026-12-23',
            'ends_on' => '2026-12-23',
        ])->assertCreated()->json('data');
        $record = $this->recordLeave($f['admin'], [
            'membership_id' => $member->testMembership->id,
            'type' => 'annual_leave',
            'starts_on' => '2026-12-22',
            'ends_on' => '2026-12-22',
        ]);
        $this->recordLeave($f['admin'], [
            'membership_id' => $member->testMembership->id,
            'type' => 'makeup_work',
            'starts_on' => '2026-12-26',
            'ends_on' => '2026-12-26',
            'minutes_per_day' => 240,
        ]);

        // Drill-down reconciles: -480 holiday -480 leave +240 makeup.
        $drill = $this->as($f['pm'])->getJson(
            "/api/v1/bi/productivity/drill-down/capacity?from=2026-12-21&to=2026-12-27&user_id={$member->id}"
        )->assertOk();
        $this->assertSame(-720, $drill->json('data.total_effective_minutes'));
        $figure = collect($drill->json('data.members'))
            ->firstWhere('user_id', $member->id);
        $this->assertSame(2400 - 720, $figure['capacity_minutes']);
        // Member drilling into someone else gets nothing of theirs
        // (own-row pinning, same as the other BI drill-downs).
        $ownDrill = $this->as($member)->getJson(
            "/api/v1/bi/productivity/drill-down/capacity?from=2026-12-21&to=2026-12-27&user_id={$f['pm']->id}"
        )->assertOk();
        $this->assertCount(0, $ownDrill->json('data.members'));
        $this->assertCount(0, $ownDrill->json('data.rows'));

        // Leave CSV is scoped like the list.
        $csv = $this->as($member)->get('/api/v1/leave-records/export?locale=en')
            ->assertOk()->streamedContent();
        $this->assertStringContainsString('Annual leave', $csv);
        $this->assertStringContainsString('Make-up work', $csv);
        $peopleCsv = $this->as($f['owner'])
            ->get('/api/v1/bi/productivity/people/export?from=2026-12-21&to=2026-12-27&locale=en')
            ->assertOk()->streamedContent();
        $this->assertStringContainsString('Scheduled minutes', $peopleCsv);
        $this->assertStringContainsString('Confirmed leave minutes', $peopleCsv);

        // Cross-tenant records are invisible (404), never editable.
        $outsider = $this->makeMembershipUser([Role::OWNER]);
        $this->as($outsider)->patchJson("/api/v1/leave-records/{$record['id']}", [
            'notes' => 'x',
        ])->assertNotFound();
        $this->as($outsider)->postJson("/api/v1/leave-records/{$record['id']}/confirm")
            ->assertNotFound();
        $this->as($outsider)->patchJson("/api/v1/holidays/{$holiday['id']}", [
            'name' => 'x',
        ])->assertNotFound();
        $this->as($outsider)->putJson(
            "/api/v1/work-schedules/members/{$member->testMembership->id}",
            ['weekday_minutes' => [1 => 480]]
        )->assertNotFound();
        $list = $this->as($outsider)->getJson('/api/v1/leave-records')->assertOk();
        $this->assertCount(0, $list->json('data.rows'));
    }

    public function test_teams_trend_and_rates_weekly_sync(): void
    {
        $f = $this->team();
        $member = $f['member'];
        $team = Team::factory()->create([
            'agency_id' => $f['agency_id'], 'name' => 'Team One',
        ]);
        $team->members()->attach([$member->id, $f['pm']->id]);
        $this->recordLeave($f['admin'], [
            'membership_id' => $member->testMembership->id,
            'type' => 'annual_leave',
            'starts_on' => '2026-12-22',
            'ends_on' => '2026-12-22',
        ]);

        // Team capacity = member 1920 + PM 2400 = 4320.
        $teams = $this->as($f['owner'])
            ->getJson('/api/v1/bi/productivity/teams?from=2026-12-21&to=2026-12-27')
            ->assertOk();
        $row = collect($teams->json('data.rows'))->firstWhere('team_name', 'Team One');
        $this->assertSame(4320, $row['period_capacity_minutes']);
        $this->assertSame(480, $row['leave_minutes']);
        $this->assertTrue($row['capacity_complete']);

        // Trend week bucket capacity is real, not pro-rated.
        $trend = $this->as($f['owner'])->getJson(
            "/api/v1/bi/productivity/trend?from=2026-12-21&to=2026-12-27&granularity=week&user_id={$member->id}"
        )->assertOk();
        $bucket = collect($trend->json('data.buckets'))->first();
        $this->assertSame(1920, $bucket['capacity_minutes']);
        $this->assertSame(480, $bucket['leave_minutes']);

        // Editing weekly capacity on the rates screen rewrites the
        // override as a Mon-Fri spread (1200 = 5 x 240).
        $this->as($f['owner'])->patchJson(
            "/api/v1/time/rates/{$member->testMembership->id}",
            ['weekly_capacity_minutes' => 1200]
        )->assertOk()
            ->assertJsonPath('data.weekly_capacity_minutes', 1200)
            ->assertJsonPath('data.schedule_source', 'member');
        $schedule = WorkSchedule::query()->withoutGlobalScopes()
            ->where('membership_id', $member->testMembership->id)->firstOrFail();
        $this->assertSame(240, $schedule->weekMap()[1]);
        $row = $this->capacityRow($f['owner'], $member);
        $this->assertSame(1200, $row['scheduled_minutes']);
        // Tue full-day leave now deducts the scheduled 240.
        $this->assertSame(240, $row['leave_minutes']);
        $this->assertSame(960, $row['capacity_minutes']);

        // A Saturday-only override shows its real weekly total on
        // the rates screen instead of a stale mirror.
        $this->as($f['admin'])->putJson(
            "/api/v1/work-schedules/members/{$member->testMembership->id}",
            ['weekday_minutes' => [1 => 0, 2 => 0, 3 => 0, 4 => 0, 5 => 0, 6 => 480, 7 => 0]]
        )->assertOk();
        $rates = $this->as($f['owner'])->getJson('/api/v1/time/rates')->assertOk();
        $rateRow = collect($rates->json('data'))
            ->firstWhere('membership_id', $member->testMembership->id);
        $this->assertSame(480, $rateRow['weekly_capacity_minutes']);
        $this->assertSame('member', $rateRow['schedule_source']);
    }

    public function test_new_agency_gets_default_schedule_and_zero_schedule_is_real_zero(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $schedule = WorkSchedule::query()->withoutGlobalScopes()
            ->where('agency_id', $owner->agency_id)
            ->whereNull('membership_id')->first();
        $this->assertNotNull($schedule);
        $this->assertSame(2400, $schedule->weeklyMinutes());

        // An all-zero agency schedule is a complete real zero.
        $this->as($owner)->putJson('/api/v1/work-schedules/agency', [
            'weekday_minutes' => [1 => 0, 2 => 0, 3 => 0, 4 => 0, 5 => 0, 6 => 0, 7 => 0],
        ])->assertOk();
        $row = $this->capacityRow($owner, $owner);
        $this->assertSame(0, $row['capacity_minutes']);
        $this->assertTrue($row['capacity_complete']);
        $this->assertSame('available', $row['status']);
        $this->assertNull($row['utilization_percent']);
        $this->assertSame(0, LeaveRecord::query()->withoutGlobalScopes()->count());
        $this->assertSame(0, Holiday::query()->withoutGlobalScopes()->count());
    }

    // Lat 5 fix: the leave list is actionable-first — pending
    // confirmation on top, cancelled last — so a cancelled future
    // record never sits above a pending one. Newest start first
    // inside each status group.
    public function test_leave_list_pending_first_cancelled_last(): void
    {
        $ctx = $this->team();
        $member = $ctx['member'];
        $mk = fn (string $status, string $starts) => LeaveRecord::create([
            'agency_id' => $ctx['agency_id'],
            'membership_id' => $member->testMembership->id,
            'type' => LeaveRecord::TYPE_ANNUAL,
            'starts_on' => $starts, 'ends_on' => $starts,
            'status' => $status,
        ]);
        // Bypass reason: fixture rows are written directly with an
        // explicit agency_id; the read below goes through the API.
        $cancelledFuture = Tenant::run(
            $ctx['agency_id'], fn () => $mk(LeaveRecord::STATUS_CANCELLED, '2027-02-01')
        );
        $pending = Tenant::run(
            $ctx['agency_id'], fn () => $mk(LeaveRecord::STATUS_PENDING, '2026-12-28')
        );
        $confirmed = Tenant::run(
            $ctx['agency_id'], fn () => $mk(LeaveRecord::STATUS_CONFIRMED, '2027-01-15')
        );
        $pendingNewer = Tenant::run(
            $ctx['agency_id'], fn () => $mk(LeaveRecord::STATUS_PENDING, '2027-01-20')
        );

        $rows = $this->as($ctx['owner'])->getJson('/api/v1/leave-records')
            ->assertOk()->json('data.rows');
        $this->assertSame(
            [$pendingNewer->id, $pending->id, $confirmed->id, $cancelledFuture->id],
            collect($rows)->pluck('id')->all()
        );
    }
}

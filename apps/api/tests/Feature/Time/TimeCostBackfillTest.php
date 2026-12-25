<?php

namespace Tests\Feature\Time;

use App\Models\Agency;
use App\Models\MembershipRateHistory;
use App\Models\Project;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Models\User;
use App\Models\WorkspaceAuditLog;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * BE-032 RC-5a (PO-approved Backfill plan 2026-12-14): fill
 * missing cost snapshots in place — Current or Historical rate,
 * preview before execute, per-record results, Workspace audit in
 * the same transaction, Owner-only. Maps the 12 spec cases.
 */
class TimeCostBackfillTest extends TestCase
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

    private function projectFor(User $user): Project
    {
        return Tenant::run($user->agency_id, fn () => Project::factory()->create([
            'agency_id' => $user->agency_id,
        ]));
    }

    private function entry(User $user, Project $project, array $attrs = []): TimeEntry
    {
        return Tenant::run($user->agency_id, fn () => TimeEntry::create(array_merge([
            'agency_id' => $user->agency_id,
            'membership_id' => $user->testMembership->id,
            'project_id' => $project->id,
            'started_at' => '2026-12-01 09:00:00',
            'ended_at' => '2026-12-01 10:40:00',
            'duration_minutes' => 100,
            'billable' => true,
            'source' => 'manual',
            'cost_rate_snapshot' => null,
            'billable_rate_snapshot' => null,
        ], $attrs)));
    }

    private function history(User $user, array $attrs): MembershipRateHistory
    {
        return Tenant::run($user->agency_id, fn () => MembershipRateHistory::create(array_merge([
            'agency_id' => $user->agency_id,
            'membership_id' => $user->testMembership->id,
            'cost_rate' => 100000,
            'billable_rate' => 200000,
            'effective_from' => '2026-11-01',
            'effective_to' => null,
        ], $attrs)));
    }

    private function auditRows(User $user)
    {
        return Tenant::run($user->agency_id, fn () => WorkspaceAuditLog::query()->get());
    }

    // Spec 1: missing snapshot + Current Rate.
    public function test_current_rate_preview_and_execute_with_audit(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 120000, 'billable_rate' => 300000]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project);

        $preview = $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk();

        // 100 minutes at 120,000/h = 200,000 exactly.
        $preview->assertJsonPath('data.records.0.eligible', true)
            ->assertJsonPath('data.records.0.applied_cost_rate', 120000)
            ->assertJsonPath('data.records.0.estimated_cost', 200000)
            ->assertJsonPath('data.records.0.rate_source', 'current')
            ->assertJsonPath('data.totals.estimated_cost', 200000);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
            'reason' => 'Rate set after the work was logged',
        ])->assertOk()
            ->assertJsonPath('data.records.0.status', 'success')
            ->assertJsonPath('data.totals.succeeded', 1)
            ->assertJsonPath('data.totals.cost_added', 200000);

        $fresh = $entry->fresh();
        $this->assertSame('120000.00', (string) $fresh->cost_rate_snapshot);
        // Billable stays untouched by default (PO ruling).
        $this->assertNull($fresh->billable_rate_snapshot);
        $this->assertSame(100, $fresh->duration_minutes);

        $audit = $this->auditRows($owner);
        $this->assertCount(1, $audit);
        $this->assertSame('time_entry.cost_backfilled', $audit[0]->action);
        $this->assertSame($owner->id, $audit[0]->actor_id);
        $this->assertSame('current', $audit[0]->metadata['method']);
        $this->assertSame(120000.0, (float) $audit[0]->metadata['applied_cost_rate']);
        $this->assertNull($audit[0]->metadata['cost_before']);
        $this->assertSame(200000.0, (float) $audit[0]->metadata['cost_after']);
        $this->assertSame('Rate set after the work was logged', $audit[0]->metadata['reason']);
    }

    // Spec 2: missing snapshot + Historical Effective Rate.
    public function test_historical_rate_prices_by_work_date_period(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 150000]);
        $old = $this->history($member, [
            'cost_rate' => 90000,
            'effective_from' => '2026-11-01',
            'effective_to' => '2026-11-30',
        ]);
        $this->history($member, [
            'cost_rate' => 150000,
            'effective_from' => '2026-12-01',
            'effective_to' => null,
        ]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project, [
            'started_at' => '2026-11-15 09:00:00',
            'ended_at' => '2026-11-15 10:00:00',
            'duration_minutes' => 60,
        ]);

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk()
            ->assertJsonPath('data.records.0.applied_cost_rate', 90000)
            ->assertJsonPath('data.records.0.rate_history_id', $old->id)
            ->assertJsonPath('data.records.0.estimated_cost', 90000);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk()->assertJsonPath('data.records.0.status', 'success');

        $this->assertSame('90000.00', (string) $entry->fresh()->cost_rate_snapshot);
        $audit = $this->auditRows($owner);
        $this->assertSame($old->id, $audit[0]->metadata['rate_history_id']);
        $this->assertSame('historical', $audit[0]->metadata['method']);
    }

    // Spec 3: entry already carrying a snapshot is never overwritten.
    public function test_existing_snapshot_is_never_overwritten(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 999999]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project, ['cost_rate_snapshot' => 50000]);

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk()
            ->assertJsonPath('data.records.0.eligible', false)
            ->assertJsonPath('data.records.0.reason', 'already_has_snapshot');

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk()
            ->assertJsonPath('data.records.0.status', 'failed')
            ->assertJsonPath('data.totals.succeeded', 0);

        $this->assertSame('50000.00', (string) $entry->fresh()->cost_rate_snapshot);
        $this->assertCount(0, $this->auditRows($owner));
    }

    // Spec 4: no suitable rate under either method.
    public function test_no_rate_means_ineligible_under_both_methods(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project);

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk()->assertJsonPath('data.records.0.reason', 'no_cost_rate');

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk()->assertJsonPath('data.records.0.reason', 'no_rate_for_date');

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk()->assertJsonPath('data.records.0.status', 'failed');

        $this->assertNull($entry->fresh()->cost_rate_snapshot);
        $this->assertCount(0, $this->auditRows($owner));
    }

    // Spec 5: overlapping historical periods are never auto-picked.
    public function test_overlapping_historical_rates_are_refused(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $this->history($member, ['effective_from' => '2026-11-01', 'effective_to' => null]);
        $this->history($member, ['cost_rate' => 110000, 'effective_from' => '2026-11-15', 'effective_to' => null]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project);

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk()
            ->assertJsonPath('data.records.0.eligible', false)
            ->assertJsonPath('data.records.0.reason', 'overlapping_rates');

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk()->assertJsonPath('data.records.0.status', 'failed');

        $this->assertNull($entry->fresh()->cost_rate_snapshot);
    }

    // Spec 6: many entries at once, one batch, totals agree.
    public function test_batch_totals_agree_and_share_one_batch_id(): void
    {
        $owner = $this->makeMembershipUser();
        $memberA = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $memberB = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $memberA->testMembership->update(['cost_rate' => 60000]);
        $memberB->testMembership->update(['cost_rate' => 120000]);
        $project = $this->projectFor($owner);
        $a = $this->entry($memberA, $project, ['duration_minutes' => 60]);
        $b = $this->entry($memberB, $project, ['duration_minutes' => 30]);

        $preview = $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$a->id, $b->id],
            'method' => 'current',
        ])->assertOk();
        // 60k + 60k = 120k.
        $preview->assertJsonPath('data.totals.estimated_cost', 120000)
            ->assertJsonPath('data.totals.eligible', 2);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$a->id, $b->id],
            'method' => 'current',
        ])->assertOk()
            ->assertJsonPath('data.totals.succeeded', 2)
            ->assertJsonPath('data.totals.cost_added', 120000);

        $audit = $this->auditRows($owner);
        $this->assertCount(2, $audit);
        $this->assertSame($audit[0]->metadata['batch_id'], $audit[1]->metadata['batch_id']);
    }

    // Spec 7: partial failure keeps successes, retry is safe.
    public function test_partial_failure_keeps_successes_and_retries_safely(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 60000]);
        $unrated = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $project = $this->projectFor($owner);
        $ok = $this->entry($member, $project, ['duration_minutes' => 60]);
        $done = $this->entry($member, $project, ['cost_rate_snapshot' => 50000]);
        $noRate = $this->entry($unrated, $project);

        $response = $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$ok->id, $done->id, $noRate->id],
            'method' => 'current',
        ])->assertOk();

        $response->assertJsonPath('data.totals.succeeded', 1)
            ->assertJsonPath('data.totals.failed', 2);
        $byId = collect($response->json('data.records'))->keyBy('id');
        $this->assertSame('success', $byId[$ok->id]['status']);
        $this->assertSame('already_has_snapshot', $byId[$done->id]['reason']);
        $this->assertSame('no_cost_rate', $byId[$noRate->id]['reason']);
        $this->assertSame('60000.00', (string) $ok->fresh()->cost_rate_snapshot);

        // Retry the same batch: nothing double-applies.
        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$ok->id, $done->id, $noRate->id],
            'method' => 'current',
        ])->assertOk()->assertJsonPath('data.totals.succeeded', 0);
        $this->assertCount(1, $this->auditRows($owner));
    }

    // Spec 8: a second execute for the same entry cannot overwrite
    // or double-audit (the locked conditional update's contract).
    public function test_second_execute_cannot_overwrite_or_double_audit(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 60000]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk()->assertJsonPath('data.records.0.status', 'success');

        $member->testMembership->update(['cost_rate' => 999999]);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk()
            ->assertJsonPath('data.records.0.status', 'failed')
            ->assertJsonPath('data.records.0.reason', 'already_has_snapshot');

        $this->assertSame('60000.00', (string) $entry->fresh()->cost_rate_snapshot);
        $this->assertCount(1, $this->auditRows($owner));
    }

    // Spec 9: rate change after backfill leaves the snapshot alone
    // and writes history (close old period, open new).
    public function test_rate_change_after_backfill_writes_history_and_keeps_snapshot(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $project = $this->projectFor($owner);

        $this->as($owner)->patchJson("/api/v1/time/rates/{$member->testMembership->id}", [
            'cost_rate' => 60000,
            'billable_rate' => 120000,
            'effective_from' => '2026-11-01',
        ])->assertOk();

        $entry = $this->entry($member, $project, ['duration_minutes' => 60]);
        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk()->assertJsonPath('data.records.0.status', 'success');

        $this->as($owner)->patchJson("/api/v1/time/rates/{$member->testMembership->id}", [
            'cost_rate' => 90000,
            'effective_from' => '2026-12-01',
        ])->assertOk();

        $this->assertSame('60000.00', (string) $entry->fresh()->cost_rate_snapshot);

        $periods = Tenant::run($owner->agency_id, fn () => MembershipRateHistory::query()
            ->where('membership_id', $member->testMembership->id)
            ->orderBy('effective_from')->get());
        $this->assertCount(2, $periods);
        $this->assertSame('2026-11-30', $periods[0]->effective_to->toDateString());
        $this->assertSame('60000.00', (string) $periods[0]->cost_rate);
        $this->assertSame('2026-12-01', $periods[1]->effective_from->toDateString());
        $this->assertNull($periods[1]->effective_to);
        $this->assertSame('90000.00', (string) $periods[1]->cost_rate);
        // Untouched billable rate carries into the new period.
        $this->assertSame('120000.00', (string) $periods[1]->billable_rate);
    }

    // Spec 10: profitability reflects the backfilled cost and the
    // missing-snapshot warning drops.
    public function test_profitability_updates_after_backfill(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 60000]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project, ['duration_minutes' => 120]);

        $before = $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")->assertOk();
        $before->assertJsonPath('data.money.time_cost_missing_rate_entries', 1)
            ->assertJsonPath('data.money.time_cost_missing_rate_minutes', 120);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk();

        $after = $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")->assertOk();
        $after->assertJsonPath('data.money.time_cost_missing_rate_entries', 0);
        $this->assertSame(120000.0, (float) $after->json('data.money.time_cost'));
    }

    // Spec 11: audit carries actor/method/source/before-after and
    // never secrets.
    public function test_audit_metadata_is_complete_and_secret_free(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $period = $this->history($member, ['cost_rate' => 60000]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project, ['duration_minutes' => 60]);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk();

        $audit = $this->auditRows($owner);
        $this->assertCount(1, $audit);
        $row = $audit[0];
        $this->assertSame($owner->name, $row->actor_name);
        $this->assertSame($owner->email, $row->actor_email);
        $this->assertSame('time_entry', $row->target_type);
        $this->assertSame($entry->id, $row->target_id);
        $this->assertSame($period->id, $row->metadata['rate_history_id']);
        $this->assertSame($member->testMembership->id, $row->metadata['membership_id']);
        $this->assertSame(60, $row->metadata['duration_minutes']);
        $encoded = json_encode($row->metadata);
        $this->assertStringNotContainsString('password', $encoded);
        $this->assertStringNotContainsString('token', $encoded);
    }

    // Spec 12: only the Owner may backfill; cross-tenant refused.
    public function test_only_owner_may_backfill_and_cross_tenant_is_refused(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 60000]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project);

        foreach ([Role::ADMIN, Role::ACCOUNTANT, Role::PROJECT_MANAGER, Role::TEAM_MEMBER] as $role) {
            $actor = $this->makeMembershipUser([$role], $owner->agency_id);
            $this->as($actor)->getJson('/api/v1/time/backfill/missing')->assertForbidden();
            $this->as($actor)->postJson('/api/v1/time/backfill/preview', [
                'time_entry_ids' => [$entry->id], 'method' => 'current',
            ])->assertForbidden();
            $this->as($actor)->postJson('/api/v1/time/backfill', [
                'time_entry_ids' => [$entry->id], 'method' => 'current',
            ])->assertForbidden();
        }

        $outsider = $this->makeMembershipUser();
        $outsideProject = $this->projectFor($outsider);
        $outsideEntry = $this->entry($outsider, $outsideProject);

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$outsideEntry->id], 'method' => 'current',
        ])->assertStatus(422)->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id, $outsideEntry->id], 'method' => 'current',
        ])->assertStatus(422)->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');

        // The refused batch applied nothing.
        $this->assertNull($entry->fresh()->cost_rate_snapshot);
        $this->assertCount(0, $this->auditRows($owner));
    }

    public function test_missing_list_filters_and_reasons(): void
    {
        $owner = $this->makeMembershipUser();
        $rated = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $rated->testMembership->update(['cost_rate' => 60000]);
        $unrated = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $project = $this->projectFor($owner);
        $a = $this->entry($rated, $project);
        $b = $this->entry($unrated, $project);
        $this->entry($rated, $project, ['cost_rate_snapshot' => 60000]);

        $response = $this->as($owner)->getJson('/api/v1/time/backfill/missing')->assertOk();
        $response->assertJsonPath('totals.entries', 2);
        $byId = collect($response->json('data'))->keyBy('id');
        $this->assertSame('recorded_before_rate', $byId[$a->id]['missing_reason']);
        $this->assertSame('no_rate_ever', $byId[$b->id]['missing_reason']);

        $filtered = $this->as($owner)->getJson(
            "/api/v1/time/backfill/missing?membership_id={$rated->testMembership->id}"
        )->assertOk();
        $filtered->assertJsonPath('totals.entries', 1)
            ->assertJsonPath('data.0.id', $a->id);
    }

    public function test_include_billable_opt_in_fills_both_snapshots(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 60000, 'billable_rate' => 150000]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project, ['duration_minutes' => 60]);

        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
            'include_billable' => true,
        ])->assertOk()
            ->assertJsonPath('data.records.0.applied_billable_rate', 150000);

        $fresh = $entry->fresh();
        $this->assertSame('60000.00', (string) $fresh->cost_rate_snapshot);
        $this->assertSame('150000.00', (string) $fresh->billable_rate_snapshot);
    }

    public function test_rate_edit_overlap_is_refused_and_batch_is_capped(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);

        $this->as($owner)->patchJson("/api/v1/time/rates/{$member->testMembership->id}", [
            'cost_rate' => 60000,
            'effective_from' => '2026-11-01',
        ])->assertOk();

        // Backdating into/before the open period would overlap it.
        $this->as($owner)->patchJson("/api/v1/time/rates/{$member->testMembership->id}", [
            'cost_rate' => 70000,
            'effective_from' => '2026-10-01',
        ])->assertStatus(422)->assertJsonPath('error.code', 'BACKFILL_RATE_OVERLAP');

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => range(1, 501),
            'method' => 'current',
        ])->assertStatus(422);
    }

    public function test_current_preview_warns_when_historical_differs(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 150000]);
        $this->history($member, ['cost_rate' => 90000, 'effective_from' => '2026-11-01']);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project);

        $this->as($owner)->postJson('/api/v1/time/backfill/preview', [
            'time_entry_ids' => [$entry->id],
            'method' => 'current',
        ])->assertOk()
            ->assertJsonPath('data.records.0.warnings.0', 'current_differs_from_historical');
    }

    // RC-5 acceptance regression (2026-12-14): the generated index
    // name for (agency_id, membership_id, effective_from) exceeded
    // MySQL's 64-char identifier limit, so the migration died
    // mid-run on MySQL — history table present, audit table and
    // seed missing — and execute returned 500 writing the audit
    // row. The migration must use short index names and be safely
    // resumable on a partially migrated database.
    public function test_migration_resumes_after_partial_mysql_failure(): void
    {
        $owner = $this->makeMembershipUser();
        Agency::find($owner->agency_id)->update(['timezone' => 'UTC']);
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $member->testMembership->update(['cost_rate' => 22]);
        $existing = $this->history($member, [
            'cost_rate' => 22,
            'billable_rate' => null,
            'effective_from' => now()->subDay()->toDateString(),
        ]);
        $project = $this->projectFor($owner);
        $entry = $this->entry($member, $project, [
            'started_at' => now()->format('Y-m-d').' 09:00:00',
            'ended_at' => now()->format('Y-m-d').' 10:05:00',
            'duration_minutes' => 65,
        ]);

        // Simulate the partial state the failed MySQL run left:
        // no audit table, history rows already written by rate edits.
        Schema::drop('workspace_audit_logs');
        $this->assertFalse(Schema::hasTable('workspace_audit_logs'));

        $migration = require database_path(
            'migrations/2026_12_14_100003_create_rate_history_and_workspace_audit_tables.php'
        );
        $migration->up();

        $this->assertTrue(Schema::hasTable('workspace_audit_logs'));
        $this->assertContains(
            'mrh_agency_member_from_idx',
            Schema::getIndexListing('membership_rate_history')
        );
        // Seed did not duplicate the member's existing period.
        $this->assertSame(1, Tenant::run($owner->agency_id, fn () => MembershipRateHistory::query()
            ->where('membership_id', $member->testMembership->id)->count()));
        $this->assertSame($existing->id, Tenant::run($owner->agency_id, fn () => MembershipRateHistory::query()
            ->where('membership_id', $member->testMembership->id)->value('id')));

        // The exact acceptance flow now succeeds end to end.
        $this->as($owner)->postJson('/api/v1/time/backfill', [
            'time_entry_ids' => [$entry->id],
            'method' => 'historical',
        ])->assertOk()
            ->assertJsonPath('data.records.0.status', 'success')
            ->assertJsonPath('data.totals.cost_added', 23.83);
        $this->assertCount(1, $this->auditRows($owner));
    }

    // Lat 5 fix: internal entries (Lat 2) have no project. The
    // missing list must label them by activity (project null +
    // activity key/category) — the page crashed on open reading
    // project.name of an internal row on the first page.
    public function test_missing_list_labels_internal_entries_without_project(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $project = $this->projectFor($owner);
        $this->entry($owner, $project, ['project_id' => null,
            'entry_type' => TimeEntry::TYPE_INTERNAL,
            'internal_activity_key' => 'accounting', 'billable' => false]);

        $this->as($owner)->getJson('/api/v1/time/backfill/missing')
            ->assertOk()
            ->assertJsonPath('data.0.project', null)
            ->assertJsonPath('data.0.entry_type', 'internal')
            ->assertJsonPath('data.0.internal_activity_key', 'accounting')
            ->assertJsonPath('data.0.internal_activity_category', null);
    }
}

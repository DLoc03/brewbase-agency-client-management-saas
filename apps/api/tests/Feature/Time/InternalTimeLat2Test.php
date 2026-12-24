<?php

namespace Tests\Feature\Time;

use App\Models\Client;
use App\Models\InternalActivityCategory;
use App\Models\Lead;
use App\Models\Project;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Models\User;
use App\Models\WorkspaceAuditLog;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Lat 2 (BI-102, DEC-045) internal time + DEC-047 project-detail
 * finance/hours gates. Hand-computed anchor: Accountant logs
 * 20h accounting at cost snapshot 18/h = 360 operating cost; it
 * must not reduce any project's profit, even client-linked.
 */
class InternalTimeLat2Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->travelTo(Carbon::parse('2026-12-24 12:00:00', 'UTC'));
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    private function internalPayload(array $overrides = []): array
    {
        return array_merge([
            'entry_type' => 'internal',
            'internal_activity_key' => 'accounting',
            'started_at' => '2026-12-22T01:00:00Z',
            'ended_at' => '2026-12-22T21:00:00Z', // exactly 20h
            'note' => 'Month-end closing',
        ], $overrides);
    }

    public function test_accountant_internal_time_costs_360_and_never_touches_project_profit(): void
    {
        $owner = $this->makeMembershipUser();
        $accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $owner->agency_id);
        $accountant->testMembership->update(['cost_rate' => 18, 'billable_rate' => 50]);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $project = Project::factory()->create([
            'agency_id' => $owner->agency_id, 'client_id' => $client->id, 'budget' => 1000,
        ]);

        // Client-linked internal time: effort attribution only.
        $id = $this->as($accountant)->postJson('/api/v1/time-entries',
            $this->internalPayload(['client_id' => $client->id]))
            ->assertCreated()
            ->assertJsonPath('data.entry_type', 'internal')
            ->assertJsonPath('data.duration_minutes', 1200)
            ->assertJsonPath('data.billable', false)
            ->assertJsonPath('data.project', null)
            ->assertJsonPath('data.client.id', $client->id)
            ->json('data.id');

        // Cost snapshot copied, billable snapshot never copied.
        $entry = TimeEntry::withoutGlobalScopes()->find($id);
        $this->assertSame('18.00', (string) $entry->cost_rate_snapshot);
        $this->assertNull($entry->billable_rate_snapshot);
        $this->assertNull($entry->project_id);

        // BI-2: 20h internal, 360 operating cost for the Owner.
        $people = $this->as($owner)
            ->getJson('/api/v1/bi/productivity/people?from=2026-12-01&to=2026-12-24')
            ->assertOk();
        $row = collect($people->json('data.rows'))
            ->firstWhere('user_id', $accountant->id);
        $this->assertSame(1200, $row['logged_minutes']);
        $this->assertSame(0, $row['project_billable_minutes']);
        $this->assertSame(0, $row['project_non_billable_minutes']);
        $this->assertSame(1200, $row['internal_minutes']);
        $this->assertSame('360.00', $row['internal_cost']);
        $this->assertTrue($row['internal_cost_complete']);
        $this->assertSame('360.00', $people->json('data.totals.internal_cost'));
        $this->assertSame(1200, $people->json('data.data_quality.internal_minutes'));

        // Project profit sees none of it: no time cost, no hours.
        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()
            ->assertJsonPath('data.hours.total_minutes', 0)
            ->assertJsonPath('data.money.time_cost', '0.00')
            ->assertJsonPath('data.money.total_cost', '0.00');

        // Unbilled preview never offers internal time for billing.
        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/unbilled")
            ->assertOk()
            ->assertJsonPath('data.totals.time_amount', '0.00')
            ->assertJsonCount(0, 'data.time_groups');
    }

    public function test_internal_shape_validation_and_mixed_fields_are_422(): void
    {
        $owner = $this->makeMembershipUser();
        $sales = $this->makeMembershipUser([Role::SALES_MANAGER], $owner->agency_id);
        $project = Project::factory()->create(['agency_id' => $owner->agency_id]);
        $lead = Lead::factory()->create(['agency_id' => $owner->agency_id]);

        // Sales time linked to a lead is the intended shape.
        $this->as($sales)->postJson('/api/v1/time-entries', $this->internalPayload([
            'internal_activity_key' => 'sales', 'lead_id' => $lead->id,
            'ended_at' => '2026-12-22T03:00:00Z',
        ]))->assertCreated()->assertJsonPath('data.lead.id', $lead->id);

        // No activity, both activities, billable internal, and a
        // project on internal time are all refused.
        $this->as($sales)->postJson('/api/v1/time-entries',
            $this->internalPayload(['internal_activity_key' => null]))->assertStatus(422);
        $category = InternalActivityCategory::factory()->create([
            'agency_id' => $owner->agency_id, 'name' => 'Onboarding',
        ]);
        $this->as($sales)->postJson('/api/v1/time-entries', $this->internalPayload([
            'internal_activity_category_id' => $category->id,
        ]))->assertStatus(422);
        $this->as($sales)->postJson('/api/v1/time-entries',
            $this->internalPayload(['billable' => true]))->assertStatus(422);
        $this->as($sales)->postJson('/api/v1/time-entries',
            $this->internalPayload(['project_id' => $project->id]))->assertStatus(422);

        // Project time carrying internal-only fields is refused.
        $this->as($owner)->postJson('/api/v1/time-entries', [
            'project_id' => $project->id, 'client_id' => 1,
            'started_at' => '2026-12-22T01:00:00Z', 'ended_at' => '2026-12-22T02:00:00Z',
        ])->assertStatus(422);

        // Unknown standard key is refused.
        $this->as($sales)->postJson('/api/v1/time-entries',
            $this->internalPayload(['internal_activity_key' => 'nap']))->assertStatus(422);
    }

    public function test_custom_categories_manage_permission_inactive_and_tenant(): void
    {
        $owner = $this->makeMembershipUser();
        $admin = $this->makeMembershipUser([Role::ADMIN], $owner->agency_id);
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $foreign = $this->makeMembershipUser();

        // Catalogue read: standard keys + custom, for every staff role.
        $this->as($member)->getJson('/api/v1/time-entries/internal-activities')
            ->assertOk()
            ->assertJsonPath('data.standard.0', 'sales')
            ->assertJsonPath('data.can_manage', false);

        // Only Owner/Admin manage custom categories.
        $this->as($member)->postJson('/api/v1/time-entries/internal-activities',
            ['name' => 'Recruiting'])->assertForbidden();
        $categoryId = $this->as($admin)->postJson('/api/v1/time-entries/internal-activities',
            ['name' => 'Recruiting'])->assertCreated()->json('data.id');
        $this->as($admin)->postJson('/api/v1/time-entries/internal-activities',
            ['name' => 'Recruiting'])->assertStatus(422);

        // A custom category works as the activity.
        $this->as($member)->postJson('/api/v1/time-entries', $this->internalPayload([
            'internal_activity_key' => null,
            'internal_activity_category_id' => $categoryId,
            'ended_at' => '2026-12-22T02:00:00Z',
        ]))->assertCreated()
            ->assertJsonPath('data.internal_activity_category.name', 'Recruiting');

        // Deactivated categories cannot be picked again.
        $this->as($admin)->patchJson(
            "/api/v1/time-entries/internal-activities/{$categoryId}",
            ['is_active' => false]
        )->assertOk()->assertJsonPath('data.is_active', false);
        $this->as($member)->postJson('/api/v1/time-entries', $this->internalPayload([
            'internal_activity_key' => null,
            'internal_activity_category_id' => $categoryId,
            'ended_at' => '2026-12-22T02:00:00Z',
        ]))->assertStatus(422);

        // Another agency's category/client/lead are cross-tenant.
        $foreignCategory = InternalActivityCategory::factory()->create([
            'agency_id' => $foreign->agency_id, 'name' => 'Foreign',
        ]);
        $foreignClient = Client::factory()->create(['agency_id' => $foreign->agency_id]);
        $this->as($member)->postJson('/api/v1/time-entries', $this->internalPayload([
            'internal_activity_key' => null,
            'internal_activity_category_id' => $foreignCategory->id,
        ]))->assertStatus(422)->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');
        $this->as($member)->postJson('/api/v1/time-entries',
            $this->internalPayload(['client_id' => $foreignClient->id]))
            ->assertStatus(422)->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');
    }

    public function test_correcting_others_internal_time_needs_owner_admin_and_reason(): void
    {
        $owner = $this->makeMembershipUser();
        $admin = $this->makeMembershipUser([Role::ADMIN], $owner->agency_id);
        $pm = $this->makeMembershipUser([Role::PROJECT_MANAGER], $owner->agency_id);
        $accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $owner->agency_id);

        $id = $this->as($accountant)->postJson('/api/v1/time-entries', $this->internalPayload())
            ->assertCreated()->json('data.id');

        // Own correction needs no reason.
        $this->as($accountant)->patchJson("/api/v1/time-entries/{$id}",
            ['note' => 'Closing, corrected'])->assertOk();

        // PM sees the team but may not correct internal time.
        $this->as($pm)->patchJson("/api/v1/time-entries/{$id}",
            ['note' => 'x', 'edit_reason' => 'because'])->assertForbidden();

        // Admin without a reason is refused with a stable code.
        $this->as($admin)->patchJson("/api/v1/time-entries/{$id}", ['note' => 'x'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'TIME_ENTRY_EDIT_REASON_REQUIRED');

        // Admin with a reason succeeds; reason + audit are kept.
        $this->as($admin)->patchJson("/api/v1/time-entries/{$id}", [
            'ended_at' => '2026-12-22T11:00:00Z',
            'edit_reason' => 'Logged 20h instead of 10h',
        ])->assertOk()
            ->assertJsonPath('data.duration_minutes', 600)
            ->assertJsonPath('data.edit_reason', 'Logged 20h instead of 10h')
            ->assertJsonPath('data.original_duration_minutes', 1200);
        $this->assertDatabaseHas('workspace_audit_logs', [
            'action' => 'time_entry.internal_edited_by_other',
            'target_id' => $id,
        ]);

        // Deleting someone else's internal entry follows the same rule.
        $this->as($owner)->deleteJson("/api/v1/time-entries/{$id}")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'TIME_ENTRY_EDIT_REASON_REQUIRED');
        $this->as($owner)->deleteJson("/api/v1/time-entries/{$id}",
            ['edit_reason' => 'Duplicate entry'])->assertNoContent();
        $this->assertSame(1, WorkspaceAuditLog::withoutGlobalScopes()
            ->where('action', 'time_entry.internal_deleted_by_other')->count());
    }

    public function test_bi2_split_drill_csv_and_money_cut_for_pm(): void
    {
        $owner = $this->makeMembershipUser();
        $pm = $this->makeMembershipUser([Role::PROJECT_MANAGER], $owner->agency_id);
        $accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $owner->agency_id);
        $accountant->testMembership->update(['cost_rate' => 18]);
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        // Member has no cost rate: internal snapshot stays missing.
        $project = Project::factory()->create(['agency_id' => $owner->agency_id]);

        $this->as($accountant)->postJson('/api/v1/time-entries', $this->internalPayload())
            ->assertCreated();
        $this->as($member)->postJson('/api/v1/time-entries', $this->internalPayload([
            'internal_activity_key' => 'training',
            'ended_at' => '2026-12-22T03:00:00Z',
        ]))->assertCreated();
        $this->as($member)->postJson('/api/v1/time-entries', [
            'project_id' => $project->id, 'billable' => true,
            'started_at' => '2026-12-23T01:00:00Z', 'ended_at' => '2026-12-23T05:00:00Z',
        ])->assertCreated();
        $this->as($member)->postJson('/api/v1/time-entries', [
            'project_id' => $project->id, 'billable' => false,
            'started_at' => '2026-12-23T06:00:00Z', 'ended_at' => '2026-12-23T07:00:00Z',
        ])->assertCreated();

        // Totals on the time list split the three kinds.
        $this->as($owner)->getJson('/api/v1/time-entries')
            ->assertOk()
            ->assertJsonPath('totals.total_minutes', 1200 + 120 + 240 + 60)
            ->assertJsonPath('totals.project_billable_minutes', 240)
            ->assertJsonPath('totals.project_non_billable_minutes', 60)
            ->assertJsonPath('totals.internal_minutes', 1320);
        $this->as($owner)->getJson('/api/v1/time-entries?entry_type=internal')
            ->assertOk()->assertJsonCount(2, 'data');

        // Owner totals: internal cost 360, member's 2h missing.
        $people = $this->as($owner)
            ->getJson('/api/v1/bi/productivity/people?from=2026-12-01&to=2026-12-24')
            ->assertOk();
        $this->assertSame(1320, $people->json('data.totals.internal_minutes'));
        $this->assertSame('360.00', $people->json('data.totals.internal_cost'));
        $this->assertSame(120, $people->json('data.totals.internal_missing_snapshot_minutes'));
        $this->assertFalse($people->json('data.totals.internal_cost_complete'));
        $this->assertSame(120, $people->json('data.data_quality.internal_missing_snapshot_minutes'));

        // PM payload carries minutes only — no internal money keys.
        $pmPeople = $this->as($pm)
            ->getJson('/api/v1/bi/productivity/people?from=2026-12-01&to=2026-12-24')
            ->assertOk();
        $this->assertArrayNotHasKey('internal_cost', $pmPeople->json('data.totals'));
        foreach ($pmPeople->json('data.rows') as $row) {
            $this->assertArrayNotHasKey('internal_cost', $row);
            $this->assertArrayHasKey('internal_minutes', $row);
        }

        // Drill-down filters internal and carries no money.
        $drill = $this->as($owner)->getJson(
            '/api/v1/bi/productivity/drill-down/time-entries?from=2026-12-01&to=2026-12-24&entry_type=internal'
        )->assertOk();
        $this->assertSame(1320, $drill->json('data.internal_minutes'));
        $this->assertSame(0, $drill->json('data.billable_minutes'));
        $this->assertStringNotContainsString('360', $drill->getContent());

        // CSV: Owner sees internal cost, PM export has no money column.
        $ownerCsv = $this->as($owner)->get(
            '/api/v1/bi/productivity/people/export?from=2026-12-01&to=2026-12-24&locale=en'
        )->assertOk()->streamedContent();
        $this->assertStringContainsString('Internal minutes', $ownerCsv);
        $this->assertStringContainsString('Internal time cost', $ownerCsv);
        $this->assertStringContainsString('360.00', $ownerCsv);
        $pmCsv = $this->as($pm)->get(
            '/api/v1/bi/productivity/people/export?from=2026-12-01&to=2026-12-24&locale=en'
        )->assertOk()->streamedContent();
        $this->assertStringContainsString('Internal minutes', $pmCsv);
        $this->assertStringNotContainsString('Internal time cost', $pmCsv);
        $this->assertStringNotContainsString('360.00', $pmCsv);
    }

    public function test_project_detail_zone_gates_member_accountant_sales_pm(): void
    {
        $owner = $this->makeMembershipUser();
        $admin = $this->makeMembershipUser([Role::ADMIN], $owner->agency_id);
        $pm = $this->makeMembershipUser([Role::PROJECT_MANAGER], $owner->agency_id);
        $sales = $this->makeMembershipUser([Role::SALES_MANAGER], $owner->agency_id);
        $accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $owner->agency_id);
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $otherMember = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $project = Project::factory()->create([
            'agency_id' => $owner->agency_id, 'budget' => 5000,
            'estimated_minutes' => 6000,
        ]);
        Tenant::run($owner->agency_id, function () use ($project, $member, $otherMember) {
            $project->members()->attach([$member->id, $otherMember->id]);
        });
        foreach ([$member, $otherMember] as $person) {
            $this->as($person)->postJson('/api/v1/time-entries', [
                'project_id' => $project->id, 'billable' => true,
                'started_at' => '2026-12-23T01:00:00Z',
                'ended_at' => '2026-12-23T03:00:00Z',
            ])->assertCreated();
        }

        // Member: scope bar + totals, own by-member row, no money.
        $memberView = $this->as($member)
            ->getJson("/api/v1/projects/{$project->id}/profitability")->assertOk();
        $memberView->assertJsonPath('data.hours.total_minutes', 240)
            ->assertJsonPath('data.hours.estimate.project_estimated_minutes', 6000)
            ->assertJsonCount(1, 'data.hours.by_member');
        $this->assertArrayNotHasKey('money', $memberView->json('data'));

        // Accountant: hours zone, no profit money.
        $accountantView = $this->as($accountant)
            ->getJson("/api/v1/projects/{$project->id}/profitability")->assertOk();
        $accountantView->assertJsonCount(2, 'data.hours.by_member');
        $this->assertArrayNotHasKey('money', $accountantView->json('data'));

        // Sales: no hours zone at all.
        $this->as($sales)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertForbidden();

        // Budget reconciliation figures are cut server-side:
        // PM/Member payloads carry nulls, Admin/Sales/Accountant see them.
        foreach ([$pm, $member] as $person) {
            $this->as($person)->getJson("/api/v1/projects/{$project->id}")
                ->assertOk()
                ->assertJsonPath('data.budget', null)
                ->assertJsonPath('data.invoiced_total', null)
                ->assertJsonPath('data.collected_total', null)
                ->assertJsonPath('data.remaining_budget', null);
        }
        foreach ([$owner, $admin, $sales, $accountant] as $person) {
            $this->as($person)->getJson("/api/v1/projects/{$project->id}")
                ->assertOk()
                ->assertJsonPath('data.budget', '5000.00')
                ->assertJsonPath('data.invoiced_total', '0.00');
        }
    }

    public function test_converting_between_project_and_internal_clears_the_other_shape(): void
    {
        $owner = $this->makeMembershipUser();
        $owner->testMembership->update(['cost_rate' => 20, 'billable_rate' => 60]);
        $project = Project::factory()->create(['agency_id' => $owner->agency_id]);

        $id = $this->as($owner)->postJson('/api/v1/time-entries', [
            'project_id' => $project->id, 'billable' => true,
            'started_at' => '2026-12-23T01:00:00Z', 'ended_at' => '2026-12-23T03:00:00Z',
        ])->assertCreated()->json('data.id');
        $this->assertSame('60.00',
            (string) TimeEntry::withoutGlobalScopes()->find($id)->billable_rate_snapshot);

        // It was really an internal meeting: convert, snapshots follow.
        $this->as($owner)->patchJson("/api/v1/time-entries/{$id}", [
            'entry_type' => 'internal', 'project_id' => null, 'task_id' => null,
            'internal_activity_key' => 'internal_meeting', 'billable' => false,
        ])->assertOk()
            ->assertJsonPath('data.entry_type', 'internal')
            ->assertJsonPath('data.project', null);
        $entry = TimeEntry::withoutGlobalScopes()->find($id);
        $this->assertNull($entry->billable_rate_snapshot);
        $this->assertSame('20.00', (string) $entry->cost_rate_snapshot);
    }
}

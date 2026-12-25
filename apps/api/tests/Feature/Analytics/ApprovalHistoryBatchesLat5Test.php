<?php

namespace Tests\Feature\Analytics;

use App\Models\Agency;
use App\Models\ApprovalRequest;
use App\Models\Client;
use App\Models\DeliveryBatch;
use App\Models\Milestone;
use App\Models\Project;
use App\Models\ProjectFile;
use App\Models\Role;
use App\Models\User;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Lat 5 (BI-105, DEC-045): due-date history + delivery batches.
 * Hand-computed fixture, now 2026-12-16, period 2026-12-01..16:
 *
 * - R1 text, original due 12-10, extended twice (12-12, 12-15),
 *   approved 12-14: late vs original, on time vs final,
 *   extensions = 2.
 * - File object: batch 1 changes requested, batch 2 approved =
 *   2 revision rounds.
 * - Legacy milestone approval (no history, no batch): original
 *   not measurable, rounds not measurable — never invented.
 *
 * Cohort responded 4; on-time final 2/2 = 100% (R1 + legacy),
 * on-time original 0/1 = 0% (R1 only), not measurable 1,
 * extensions total 2 on 1 request.
 */
class ApprovalHistoryBatchesLat5Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->travelTo(Carbon::parse('2026-12-16 12:00:00', 'UTC'));
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    /** @return array<string, mixed> */
    private function seedScenario(): array
    {
        $owner = $this->makeMembershipUser([Role::OWNER], null, ['name' => 'Owner']);
        $agencyId = $owner->agency_id;
        Agency::whereKey($agencyId)->update(['timezone' => 'Asia/Ho_Chi_Minh']);
        $client = Client::factory()->create(['agency_id' => $agencyId, 'name' => 'Client A']);
        $project = Project::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id,
            'name' => 'Project A', 'status' => Project::STATUS_IN_PROGRESS,
        ]);
        $file = ProjectFile::factory()->create([
            'agency_id' => $agencyId, 'project_id' => $project->id,
            'original_name' => 'deliverable.pdf', 'version_number' => 1,
        ]);
        $file->forceFill(['version_group_id' => $file->id])->save();
        $milestone = Milestone::factory()->create([
            'agency_id' => $agencyId, 'project_id' => $project->id, 'name' => 'Launch',
        ]);

        // R1: auto-created batch, original due 12-10.
        $r1 = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/approvals", [
            'title' => 'Approve the homepage',
            'due_date' => '2026-12-10',
        ])->assertCreated()
            ->assertJsonPath('data.original_due_date', '2026-12-10')
            ->assertJsonPath('data.history_tracked', true)
            ->json('data');
        $this->assertNotNull($r1['delivery_batch']['id']);

        // Two extensions with reasons.
        $this->as($owner)->patchJson(
            "/api/v1/projects/{$project->id}/approvals/{$r1['id']}",
            ['due_date' => '2026-12-12', 'reason' => 'Client asked for more time']
        )->assertOk()->assertJsonPath('data.extension_count', 1);
        $moved = $this->as($owner)->patchJson(
            "/api/v1/projects/{$project->id}/approvals/{$r1['id']}",
            ['due_date' => '2026-12-15', 'reason' => 'Waiting on legal']
        )->assertOk()
            ->assertJsonPath('data.due_date', '2026-12-15')
            ->assertJsonPath('data.original_due_date', '2026-12-10')
            ->assertJsonPath('data.extension_count', 2)
            ->json('data');
        $this->assertCount(2, $moved['due_date_changes']);
        $this->assertSame('2026-12-10', $moved['due_date_changes'][0]['old_due_date']);
        $this->assertSame('2026-12-12', $moved['due_date_changes'][0]['new_due_date']);
        $this->assertSame('Client asked for more time', $moved['due_date_changes'][0]['reason']);
        $this->assertSame('Owner', $moved['due_date_changes'][0]['changed_by']['name']);
        $this->assertTrue($moved['due_date_changes'][1]['is_extension']);

        Tenant::run($agencyId, fn () => ApprovalRequest::whereKey($r1['id'])->update([
            'status' => ApprovalRequest::STATUS_APPROVED,
            'responded_at' => '2026-12-14 03:00:00', // 10:00 agency time
            'responded_by' => $owner->id,
        ]));

        // File object: batch 1 sent back, batch 2 approved.
        $batch1 = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/approvals", [
            'file_id' => $file->id, 'batch_title' => 'First hand-over',
        ])->assertCreated()->json('data');
        $batch2 = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/approvals", [
            'file_id' => $file->id,
        ])->assertCreated()->json('data');
        $this->assertNotSame(
            $batch1['delivery_batch']['id'], $batch2['delivery_batch']['id']
        );
        Tenant::run($agencyId, function () use ($batch1, $batch2, $owner) {
            ApprovalRequest::whereKey($batch1['id'])->update([
                'status' => ApprovalRequest::STATUS_CHANGES_REQUESTED,
                'responded_at' => '2026-12-16 04:00:00',
                'responded_by' => $owner->id,
            ]);
            ApprovalRequest::whereKey($batch2['id'])->update([
                'status' => ApprovalRequest::STATUS_APPROVED,
                'responded_at' => '2026-12-16 05:00:00',
                'responded_by' => $owner->id,
            ]);
        });

        // Legacy milestone approval: pre-Lat-5 row, no batch/history.
        $legacy = ApprovalRequest::factory()->create([
            'agency_id' => $agencyId, 'project_id' => $project->id,
            'milestone_id' => $milestone->id, 'created_by' => $owner->id,
            'status' => ApprovalRequest::STATUS_APPROVED,
            'responded_at' => '2026-12-06 03:00:00',
            'responded_by' => $owner->id, 'due_date' => '2026-12-07',
        ]);
        $legacy->forceFill([
            'created_at' => '2026-12-05 03:00:00',
            'updated_at' => '2026-12-05 03:00:00',
        ])->save();

        return compact('owner', 'agencyId', 'project', 'file', 'r1', 'batch1', 'batch2');
    }

    public function test_original_final_extensions_and_batch_rounds(): void
    {
        $ctx = $this->seedScenario();

        $data = $this->as($ctx['owner'])
            ->getJson('/api/v1/bi/approvals/summary?from=2026-12-01&to=2026-12-16')
            ->assertOk()->json('data');

        $fig = $data['figures'];
        $this->assertSame(4, $fig['responded_count']);
        // Final deadline: R1 (12-14 <= 12-15) + legacy (12-06 <= 12-07).
        $this->assertSame(2, $fig['on_time_final_count']);
        $this->assertEqualsWithDelta(100.0, $fig['on_time_final_rate_percent'], 0.001);
        $this->assertEqualsWithDelta(100.0, $fig['on_time_rate_percent'], 0.001);
        // Original deadline: only R1 is measurable, answered 12-14
        // against the original 12-10 — late.
        $this->assertSame(0, $fig['on_time_original_count']);
        $this->assertSame(1, $fig['responded_with_original_due_count']);
        $this->assertEqualsWithDelta(0.0, $fig['on_time_original_rate_percent'], 0.001);
        $this->assertSame(1, $fig['original_not_measurable_count']);
        $this->assertSame(2, $fig['extensions_total']);
        $this->assertSame(1, $fig['extended_requests_count']);
        $this->assertSame(2, $fig['extensions_max']);

        // Rounds by batch: file = 2, legacy milestone not
        // measurable, text R1 excluded.
        $rounds = $data['batch_rounds'];
        $this->assertSame(1, $rounds['approved_objects_count']);
        $this->assertEqualsWithDelta(2.0, $rounds['average_batches_per_approved_object'], 0.001);
        $this->assertSame(1, $rounds['distribution']['two']);
        $this->assertSame(1, $rounds['not_measurable_count']);
        $this->assertSame(1, $rounds['text_approvals_excluded_count']);

        $this->assertSame(1, $data['data_quality']['legacy_without_history_count']);
        $this->assertSame(1, $data['data_quality']['legacy_without_batch_count']);
    }

    public function test_batch_with_one_file_sent_back_is_not_completed(): void
    {
        $ctx = $this->seedScenario();
        $owner = $ctx['owner'];
        $project = $ctx['project'];

        // One batch, two files: one approved, one sent back.
        $batch = $this->as($owner)
            ->postJson("/api/v1/projects/{$project->id}/delivery-batches", [
                'title' => 'Full hand-over',
            ])->assertCreated()->json('data');
        $ids = [];
        foreach (['a.pdf', 'b.pdf'] as $name) {
            $file = ProjectFile::factory()->create([
                'agency_id' => $ctx['agencyId'], 'project_id' => $project->id,
                'original_name' => $name, 'version_number' => 1,
            ]);
            $file->forceFill(['version_group_id' => $file->id])->save();
            $ids[] = $this->as($owner)->postJson(
                "/api/v1/projects/{$project->id}/approvals",
                ['file_id' => $file->id, 'delivery_batch_id' => $batch['id']]
            )->assertCreated()
                ->assertJsonPath('data.delivery_batch.id', $batch['id'])
                ->json('data.id');
        }
        Tenant::run($ctx['agencyId'], function () use ($ids, $owner) {
            ApprovalRequest::whereKey($ids[0])->update([
                'status' => ApprovalRequest::STATUS_APPROVED,
                'responded_at' => now(), 'responded_by' => $owner->id,
            ]);
            ApprovalRequest::whereKey($ids[1])->update([
                'status' => ApprovalRequest::STATUS_CHANGES_REQUESTED,
                'responded_at' => now(), 'responded_by' => $owner->id,
            ]);
        });

        $rows = $this->as($owner)
            ->getJson("/api/v1/projects/{$project->id}/delivery-batches")
            ->assertOk()->json('data');
        $row = collect($rows)->firstWhere('id', $batch['id']);
        $this->assertSame(DeliveryBatch::STATUS_CHANGES_REQUESTED, $row['status']);
        $this->assertSame(2, $row['requests_count']);
        $this->assertSame(1, $row['approved_count']);
        $this->assertSame(1, $row['changes_requested_count']);
    }

    public function test_permissions_and_cross_tenant_batch(): void
    {
        $ctx = $this->seedScenario();
        $owner = $ctx['owner'];
        $project = $ctx['project'];
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $ctx['agencyId']);
        $sales = $this->makeMembershipUser([Role::SALES_MANAGER], $ctx['agencyId']);

        // Sending / batch creation need portal.approvals.manage.
        $this->as($member)->postJson("/api/v1/projects/{$project->id}/approvals", [
            'title' => 'Nope',
        ])->assertForbidden();
        $this->as($member)->postJson("/api/v1/projects/{$project->id}/delivery-batches", [
            'title' => 'Nope',
        ])->assertForbidden();
        $this->as($member)->patchJson(
            "/api/v1/projects/{$project->id}/approvals/{$ctx['batch2']['id']}",
            ['due_date' => '2026-12-20']
        )->assertForbidden();

        // BI-3 stays closed to Sales even with invoices.view.
        $this->as($sales)->getJson('/api/v1/bi/approvals/summary')->assertForbidden();

        // A batch from another agency is a cross-tenant reference;
        // the other agency's project itself is a 404.
        $otherOwner = $this->makeMembershipUser([Role::OWNER], null);
        $otherClient = Client::factory()->create(['agency_id' => $otherOwner->agency_id]);
        $otherProject = Project::factory()->create([
            'agency_id' => $otherOwner->agency_id, 'client_id' => $otherClient->id,
        ]);
        $foreignBatch = Tenant::run($otherOwner->agency_id, fn () => DeliveryBatch::create([
            'project_id' => $otherProject->id, 'title' => 'Foreign',
        ]));
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/approvals", [
            'title' => 'Wrong batch',
            'delivery_batch_id' => $foreignBatch->id,
        ])->assertStatus(422)->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');
        $this->as($owner)
            ->getJson("/api/v1/projects/{$otherProject->id}/delivery-batches")
            ->assertNotFound();
    }

    public function test_legacy_deadline_move_records_history_without_inventing_original(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER], null);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $project = Project::factory()->create([
            'agency_id' => $owner->agency_id, 'client_id' => $client->id,
        ]);
        $legacy = ApprovalRequest::factory()->create([
            'agency_id' => $owner->agency_id, 'project_id' => $project->id,
            'created_by' => $owner->id, 'due_date' => '2026-12-18',
        ]);

        $data = $this->as($owner)->patchJson(
            "/api/v1/projects/{$project->id}/approvals/{$legacy->id}",
            ['due_date' => '2026-12-20', 'reason' => 'More time']
        )->assertOk()
            ->assertJsonPath('data.history_tracked', false)
            ->assertJsonPath('data.original_due_date', null)
            ->assertJsonPath('data.extension_count', 1)
            ->json('data');
        $this->assertCount(1, $data['due_date_changes']);
        $this->assertSame('2026-12-18', $data['due_date_changes'][0]['old_due_date']);
    }
}

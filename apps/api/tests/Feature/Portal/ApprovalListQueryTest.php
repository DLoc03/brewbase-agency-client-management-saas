<?php

namespace Tests\Feature\Portal;

use App\Models\Agency;
use App\Models\ApprovalRequest;
use App\Models\Client;
use App\Models\DeliveryBatch;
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
 * FIX-096 (Lat 5 feedback batch): approval lists on both sides
 * filter/search/sort/count server-side and page explicitly —
 * flat by request, or grouped by delivery batch without ever
 * splitting a batch — instead of silently cutting at 100.
 *
 * Fixture, now 2026-12-16 (agency Asia/Ho_Chi_Minh), 9 requests:
 * - #1 changes_requested, named batch, due 12-12
 * - #2 pending overdue (due 12-15), auto batch
 * - #3 pending overdue (due 12-01), no batch (legacy)
 * - #4 pending due 12-20, auto batch
 * - #5 pending no due date, named batch
 * - #6 approved, old batch
 * - #7 changes_requested, no batch (legacy)
 * - #8 pending due today 12-16 (not overdue), named batch
 * - #9 pending due 12-25, auto batch, file contract-final.pdf
 * Counts: all 9, pending 6, changes 2, approved 1;
 * action_needed Workspace 4 (2 changes + 2 overdue), Portal 6.
 */
class ApprovalListQueryTest extends TestCase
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

    private function asPortal(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user, 'portal'));
    }

    /** @return array<string, mixed> */
    private function seedScenario(): array
    {
        $owner = $this->makeMembershipUser([Role::OWNER], null, ['name' => 'Owner']);
        $agencyId = $owner->agency_id;
        Agency::whereKey($agencyId)->update(['timezone' => 'Asia/Ho_Chi_Minh']);
        $client = Client::factory()->create(['agency_id' => $agencyId]);
        $project = Project::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id,
            'status' => Project::STATUS_IN_PROGRESS,
        ]);
        $portal = $this->makePortalIdentity($agencyId, $client->id);

        $batch = fn (?string $title, string $createdAt) => tap(
            DeliveryBatch::factory()->create([
                'agency_id' => $agencyId, 'project_id' => $project->id,
                'title' => $title, 'created_by' => $owner->id,
            ]),
            fn (DeliveryBatch $b) => $b->forceFill([
                'created_at' => $createdAt, 'updated_at' => $createdAt,
            ])->save()
        );
        $named = $batch('First hand-over', '2026-12-10 03:00:00');
        $auto = $batch(null, '2026-12-14 03:00:00');
        $old = $batch('Old hand-over', '2026-12-01 03:00:00');

        $file = ProjectFile::factory()->create([
            'agency_id' => $agencyId, 'project_id' => $project->id,
            'original_name' => 'contract-final.pdf', 'version_number' => 1,
        ]);
        $file->forceFill(['version_group_id' => $file->id])->save();

        $make = function (array $attrs, string $createdAt) use ($agencyId, $project, $owner) {
            $approval = ApprovalRequest::factory()->create(array_merge([
                'agency_id' => $agencyId, 'project_id' => $project->id,
                'created_by' => $owner->id,
            ], $attrs));
            $approval->forceFill([
                'created_at' => $createdAt, 'updated_at' => $createdAt,
            ])->save();

            return $approval;
        };

        $r = [];
        $r[1] = $make(['title' => 'Homepage v1', 'status' => 'changes_requested',
            'delivery_batch_id' => $named->id, 'due_date' => '2026-12-12',
            'responded_by' => $owner->id, 'responded_at' => '2026-12-13 03:00:00'], '2026-12-10 04:00:00');
        $r[2] = $make(['title' => 'Logo final', 'status' => 'pending',
            'delivery_batch_id' => $auto->id, 'due_date' => '2026-12-15'], '2026-12-14 04:00:00');
        $r[3] = $make(['title' => 'Legacy overdue', 'status' => 'pending',
            'delivery_batch_id' => null, 'due_date' => '2026-12-01'], '2026-12-01 04:00:00');
        $r[4] = $make(['title' => 'Brochure', 'status' => 'pending',
            'delivery_batch_id' => $auto->id, 'due_date' => '2026-12-20'], '2026-12-14 05:00:00');
        $r[5] = $make(['title' => 'No deadline item', 'status' => 'pending',
            'delivery_batch_id' => $named->id, 'due_date' => null], '2026-12-11 04:00:00');
        $r[6] = $make(['title' => 'Approved thing', 'status' => 'approved',
            'delivery_batch_id' => $old->id, 'due_date' => '2026-12-05',
            'responded_by' => $owner->id, 'responded_at' => '2026-12-04 03:00:00'], '2026-12-01 05:00:00');
        $r[7] = $make(['title' => 'Legacy sent back', 'status' => 'changes_requested',
            'delivery_batch_id' => null, 'due_date' => null,
            'responded_by' => $owner->id, 'responded_at' => '2026-12-03 03:00:00'], '2026-12-02 04:00:00');
        $r[8] = $make(['title' => 'Due today', 'status' => 'pending',
            'delivery_batch_id' => $named->id, 'due_date' => '2026-12-16'], '2026-12-15 04:00:00');
        $r[9] = $make(['title' => 'Please review', 'status' => 'pending',
            'delivery_batch_id' => $auto->id, 'due_date' => '2026-12-25',
            'file_id' => $file->id], '2026-12-14 06:00:00');

        return compact('owner', 'agencyId', 'client', 'project', 'portal', 'named', 'auto', 'old', 'r');
    }

    /** @param array<int, ApprovalRequest> $r */
    private function ids(array $r, array $keys): array
    {
        return array_map(fn (int $k) => $r[$k]->id, $keys);
    }

    public function test_workspace_priority_order_counts_and_shape(): void
    {
        $ctx = $this->seedScenario();
        $project = $ctx['project'];

        $response = $this->as($ctx['owner'])
            ->getJson("/api/v1/projects/{$project->id}/approvals?per_page=100")
            ->assertOk()
            ->assertJsonStructure([
                'data' => [['id', 'title', 'status', 'due_date', 'delivery_batch', 'created_at']],
                'links' => ['first', 'last', 'prev', 'next'],
                'meta' => ['current_page', 'from', 'last_page', 'links', 'path', 'per_page', 'to', 'total'],
                'summary' => ['all', 'action_needed', 'pending', 'changes_requested', 'approved'],
            ]);

        // Sent back first, overdue pending next, then pending by
        // due date (no deadline last), approved history last.
        $this->assertSame(
            $this->ids($ctx['r'], [1, 7, 3, 2, 8, 4, 9, 5, 6]),
            collect($response->json('data'))->pluck('id')->all()
        );
        $this->assertSame(
            ['all' => 9, 'action_needed' => 4, 'pending' => 6, 'changes_requested' => 2, 'approved' => 1, 'unclassified' => 2],
            $response->json('summary')
        );
        $this->assertSame(9, $response->json('meta.total'));

        // Auto batch: no title, is_auto flag, created_at for the
        // label — never the batch id as a label.
        $autoRow = collect($response->json('data'))->firstWhere('id', $ctx['r'][2]->id);
        $this->assertNull($autoRow['delivery_batch']['title']);
        $this->assertTrue($autoRow['delivery_batch']['is_auto']);
        $this->assertNotNull($autoRow['delivery_batch']['created_at']);
        $this->assertSame(3, $autoRow['delivery_batch']['requests_count']);
        $this->assertSame(3, $autoRow['delivery_batch']['pending_count']);
        $namedRow = collect($response->json('data'))->firstWhere('id', $ctx['r'][1]->id);
        $this->assertFalse($namedRow['delivery_batch']['is_auto']);
    }

    public function test_workspace_filters_search_and_sorts(): void
    {
        $ctx = $this->seedScenario();
        $base = "/api/v1/projects/{$ctx['project']->id}/approvals";
        $get = fn (string $qs) => $this->as($ctx['owner'])->getJson("{$base}?{$qs}")->assertOk();

        // Status filter; summary ignores it (tab badges stable).
        $pending = $get('status=pending&per_page=100');
        $this->assertSame($this->ids($ctx['r'], [3, 2, 8, 4, 9, 5]),
            collect($pending->json('data'))->pluck('id')->all());
        $this->assertSame(9, $pending->json('summary.all'));

        $action = $get('status=action_needed&per_page=100');
        $this->assertSame($this->ids($ctx['r'], [1, 7, 3, 2]),
            collect($action->json('data'))->pluck('id')->all());

        // Summary badges stay global under batch/search filters.
        $auto = $get("delivery_batch_id={$ctx['auto']->id}&per_page=100");
        $this->assertSame($this->ids($ctx['r'], [2, 4, 9]),
            collect($auto->json('data'))->pluck('id')->all());
        $this->assertSame(
            ['all' => 9, 'action_needed' => 4, 'pending' => 6, 'changes_requested' => 2, 'approved' => 1, 'unclassified' => 2],
            $auto->json('summary')
        );

        // "none" = legacy requests without a batch.
        $none = $get('delivery_batch_id=none&per_page=100');
        $this->assertSame($this->ids($ctx['r'], [7, 3]),
            collect($none->json('data'))->pluck('id')->all());

        // Search hits the title (case-insensitive) and the file name.
        $this->assertSame([$ctx['r'][1]->id],
            collect($get('search=homepage')->json('data'))->pluck('id')->all());
        $byFile = $get('search=contract-final');
        $this->assertSame([$ctx['r'][9]->id],
            collect($byFile->json('data'))->pluck('id')->all());
        $this->assertSame(9, $byFile->json('summary.all'));

        // Sorts.
        $this->assertSame($this->ids($ctx['r'], [3, 6, 1, 2, 8, 4, 9, 5, 7]),
            collect($get('sort=due&per_page=100')->json('data'))->pluck('id')->all());
        $this->assertSame($this->ids($ctx['r'], [8, 9, 4, 2, 5, 1, 7, 6, 3]),
            collect($get('sort=newest&per_page=100')->json('data'))->pluck('id')->all());
        $this->assertSame($this->ids($ctx['r'], [3, 6, 7, 1, 5, 2, 4, 9, 8]),
            collect($get('sort=oldest&per_page=100')->json('data'))->pluck('id')->all());

        // Plain pagination keeps working over the priority order.
        $page2 = $get('per_page=4&page=2');
        $this->assertSame($this->ids($ctx['r'], [8, 4, 9, 5]),
            collect($page2->json('data'))->pluck('id')->all());
        $this->assertSame(3, $page2->json('meta.last_page'));
        $this->assertSame(9, $page2->json('meta.total'));
    }

    public function test_workspace_validation_is_loud_not_clamped(): void
    {
        $ctx = $this->seedScenario();
        $base = "/api/v1/projects/{$ctx['project']->id}/approvals";

        foreach ([
            'status=bogus', 'sort=bogus', 'group_by=foo',
            'per_page=101', 'per_page=0', 'page=0',
            'delivery_batch_id=abc', 'delivery_batch_id=999999',
        ] as $qs) {
            $this->as($ctx['owner'])->getJson("{$base}?{$qs}")
                ->assertStatus(422)
                ->assertJsonPath('error.code', 'VALIDATION_FAILED');
        }
    }

    public function test_portal_priority_counts_and_batch_list(): void
    {
        $ctx = $this->seedScenario();
        $project = $ctx['project'];

        $response = $this->asPortal($ctx['portal'])
            ->getJson("/api/v1/portal/projects/{$project->id}/approvals?per_page=100")
            ->assertOk();

        // Pending by soonest deadline first, then sent-back, then
        // approved; action_needed is everything pending.
        $this->assertSame($this->ids($ctx['r'], [3, 2, 8, 4, 9, 5, 1, 7, 6]),
            collect($response->json('data'))->pluck('id')->all());
        $this->assertSame(
            ['all' => 9, 'action_needed' => 6, 'pending' => 6, 'changes_requested' => 2, 'approved' => 1],
            $response->json('summary')
        );

        $action = $this->asPortal($ctx['portal'])
            ->getJson("/api/v1/portal/projects/{$project->id}/approvals?status=action_needed&per_page=100")
            ->assertOk();
        $this->assertSame($this->ids($ctx['r'], [3, 2, 8, 4, 9, 5]),
            collect($action->json('data'))->pluck('id')->all());

        // Portal batch list mirrors the Workspace one.
        $batches = $this->asPortal($ctx['portal'])
            ->getJson("/api/v1/portal/projects/{$project->id}/delivery-batches")
            ->assertOk()
            ->assertJsonStructure([
                'data' => [['id', 'title', 'is_auto', 'status', 'requests_count',
                    'approved_count', 'changes_requested_count', 'pending_count', 'created_at']],
                'meta' => ['current_page', 'last_page', 'per_page', 'total'],
                'unbatched_requests_count',
            ]);
        $this->assertSame(
            [$ctx['auto']->id, $ctx['named']->id, $ctx['old']->id],
            collect($batches->json('data'))->pluck('id')->all()
        );
        $this->assertSame(3, $batches->json('meta.total'));
        $this->assertSame(2, $batches->json('unbatched_requests_count'));
        $autoBatch = $batches->json('data.0');
        $this->assertNull($autoBatch['title']);
        $this->assertTrue($autoBatch['is_auto']);
        $this->assertSame('pending', $autoBatch['status']);
        $namedBatch = $batches->json('data.1');
        $this->assertSame('changes_requested', $namedBatch['status']);
        $this->assertSame(1, $namedBatch['changes_requested_count']);
        $this->assertSame('completed', $batches->json('data.2.status'));
    }

    public function test_grouped_by_batch_never_splits_a_batch(): void
    {
        $ctx = $this->seedScenario();
        $base = "/api/v1/projects/{$ctx['project']->id}/approvals";

        // per_page counts groups: auto + named, then old + unbatched.
        $page1 = $this->as($ctx['owner'])
            ->getJson("{$base}?group_by=batch&per_page=2&page=1")->assertOk();
        $this->assertSame(4, $page1->json('meta.total'));
        $this->assertSame(2, $page1->json('meta.last_page'));
        $this->assertSame(9, $page1->json('summary.all'));
        $groups = $page1->json('data');
        $this->assertSame($ctx['auto']->id, $groups[0]['delivery_batch']['id']);
        $this->assertSame($this->ids($ctx['r'], [2, 4, 9]),
            collect($groups[0]['approvals'])->pluck('id')->all());
        $this->assertSame(3, $groups[0]['approvals_count']);
        $this->assertSame($ctx['named']->id, $groups[1]['delivery_batch']['id']);
        $this->assertSame($this->ids($ctx['r'], [1, 8, 5]),
            collect($groups[1]['approvals'])->pluck('id')->all());
        $this->assertSame(3, $groups[1]['delivery_batch']['requests_count']);

        $page2 = $this->as($ctx['owner'])
            ->getJson("{$base}?group_by=batch&per_page=2&page=2")->assertOk();
        $groups = $page2->json('data');
        $this->assertSame($ctx['old']->id, $groups[0]['delivery_batch']['id']);
        // The unbatched group is always last, delivery_batch null.
        $this->assertNull($groups[1]['delivery_batch']);
        $this->assertSame($this->ids($ctx['r'], [7, 3]),
            collect($groups[1]['approvals'])->pluck('id')->all());

        // Status filter drops batches with no matching request;
        // header counts stay unfiltered.
        $pending = $this->as($ctx['owner'])
            ->getJson("{$base}?group_by=batch&status=pending&per_page=100")->assertOk();
        $this->assertSame(3, $pending->json('meta.total'));
        $namedGroup = collect($pending->json('data'))
            ->firstWhere('delivery_batch.id', $ctx['named']->id);
        $this->assertSame($this->ids($ctx['r'], [8, 5]),
            collect($namedGroup['approvals'])->pluck('id')->all());
        $this->assertSame(2, $namedGroup['approvals_count']);
        $this->assertSame(3, $namedGroup['delivery_batch']['requests_count']);

        // Search narrows to the one matching batch.
        $searched = $this->as($ctx['owner'])
            ->getJson("{$base}?group_by=batch&search=contract")->assertOk();
        $this->assertSame(1, $searched->json('meta.total'));
        $this->assertSame([$ctx['r'][9]->id],
            collect($searched->json('data.0.approvals'))->pluck('id')->all());

        // delivery_batch_id=none groups to the unbatched group only.
        $none = $this->as($ctx['owner'])
            ->getJson("{$base}?group_by=batch&delivery_batch_id=none")->assertOk();
        $this->assertSame(1, $none->json('meta.total'));
        $this->assertNull($none->json('data.0.delivery_batch'));

        // Portal grouping follows the same contract.
        $portal = $this->asPortal($ctx['portal'])
            ->getJson("/api/v1/portal/projects/{$ctx['project']->id}/approvals?group_by=batch&per_page=100")
            ->assertOk();
        $this->assertSame(4, $portal->json('meta.total'));
        $this->assertSame(6, $portal->json('summary.action_needed'));
        $this->assertNull($portal->json('data.3.delivery_batch'));
    }

    public function test_more_than_100_requests_are_fully_reachable(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $project = Project::factory()->create([
            'agency_id' => $owner->agency_id, 'client_id' => $client->id,
            'status' => Project::STATUS_IN_PROGRESS,
        ]);
        $big = DeliveryBatch::factory()->create([
            'agency_id' => $owner->agency_id, 'project_id' => $project->id,
            'title' => 'Big hand-over', 'created_by' => $owner->id,
        ]);
        $small = DeliveryBatch::factory()->create([
            'agency_id' => $owner->agency_id, 'project_id' => $project->id,
            'title' => 'Small hand-over', 'created_by' => $owner->id,
        ]);
        $small->forceFill(['created_at' => now()->subDay()])->save();

        $seed = fn (?int $batchId, int $count) => ApprovalRequest::factory()
            ->count($count)->create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'created_by' => $owner->id, 'delivery_batch_id' => $batchId,
                'status' => ApprovalRequest::STATUS_PENDING,
            ]);
        $seed($big->id, 120);
        $seed($small->id, 5);
        $seed(null, 3);

        $base = "/api/v1/projects/{$project->id}/approvals";

        // Flat: 128 total across two explicit pages, none hidden.
        $page1 = $this->as($owner)->getJson("{$base}?per_page=100&page=1")->assertOk();
        $this->assertSame(128, $page1->json('meta.total'));
        $this->assertSame(128, $page1->json('summary.all'));
        $this->assertCount(100, $page1->json('data'));
        $page2 = $this->as($owner)->getJson("{$base}?per_page=100&page=2")->assertOk();
        $this->assertCount(28, $page2->json('data'));

        // Grouped: the 120-request batch arrives whole on one page.
        $group1 = $this->as($owner)
            ->getJson("{$base}?group_by=batch&per_page=1&page=1")->assertOk();
        $this->assertSame(3, $group1->json('meta.total'));
        $this->assertSame($big->id, $group1->json('data.0.delivery_batch.id'));
        $this->assertSame(120, $group1->json('data.0.approvals_count'));
        $this->assertCount(120, $group1->json('data.0.approvals'));
        $group3 = $this->as($owner)
            ->getJson("{$base}?group_by=batch&per_page=1&page=3")->assertOk();
        $this->assertNull($group3->json('data.0.delivery_batch'));
        $this->assertSame(3, $group3->json('data.0.approvals_count'));
    }

    public function test_batch_list_pages_beyond_100_explicitly(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $project = Project::factory()->create([
            'agency_id' => $owner->agency_id, 'client_id' => $client->id,
            'status' => Project::STATUS_IN_PROGRESS,
        ]);
        DeliveryBatch::factory()->count(105)->create([
            'agency_id' => $owner->agency_id, 'project_id' => $project->id,
            'created_by' => $owner->id,
        ]);

        $page1 = $this->as($owner)
            ->getJson("/api/v1/projects/{$project->id}/delivery-batches")->assertOk();
        $this->assertSame(105, $page1->json('meta.total'));
        $this->assertSame(2, $page1->json('meta.last_page'));
        $this->assertCount(100, $page1->json('data'));
        $page2 = $this->as($owner)
            ->getJson("/api/v1/projects/{$project->id}/delivery-batches?page=2")->assertOk();
        $this->assertCount(5, $page2->json('data'));
    }

    public function test_permissions_and_cross_tenant(): void
    {
        $ctx = $this->seedScenario();
        $project = $ctx['project'];

        // Staff outside the project cannot list its approvals.
        $outsider = $this->makeMembershipUser([Role::TEAM_MEMBER], $ctx['agencyId']);
        $this->as($outsider)->getJson("/api/v1/projects/{$project->id}/approvals")
            ->assertNotFound();
        $this->as($outsider)->getJson("/api/v1/projects/{$project->id}/delivery-batches")
            ->assertNotFound();

        // Another agency: project itself is a 404 on both lists.
        $otherOwner = $this->makeMembershipUser([Role::OWNER], null);
        $this->as($otherOwner)->getJson("/api/v1/projects/{$project->id}/approvals")
            ->assertNotFound();
        $this->as($otherOwner)->getJson("/api/v1/projects/{$project->id}/delivery-batches")
            ->assertNotFound();

        // A batch of another project (same agency) or another
        // agency is not a valid filter here: 422, no data leak.
        $otherProject = Project::factory()->create([
            'agency_id' => $ctx['agencyId'], 'client_id' => $ctx['client']->id,
        ]);
        $foreignBatch = DeliveryBatch::factory()->create([
            'agency_id' => $ctx['agencyId'], 'project_id' => $otherProject->id,
        ]);
        $this->as($ctx['owner'])->getJson(
            "/api/v1/projects/{$project->id}/approvals?delivery_batch_id={$foreignBatch->id}"
        )->assertStatus(422);
        $crossTenantBatch = Tenant::run($otherOwner->agency_id, fn () => DeliveryBatch::create([
            'project_id' => Project::factory()->create([
                'agency_id' => $otherOwner->agency_id,
                'client_id' => Client::factory()->create(['agency_id' => $otherOwner->agency_id])->id,
            ])->id,
            'title' => 'Foreign',
        ]));
        $this->as($ctx['owner'])->getJson(
            "/api/v1/projects/{$project->id}/approvals?delivery_batch_id={$crossTenantBatch->id}"
        )->assertStatus(422);

        // Portal: another client's account and another agency's
        // portal account both get 404 on list and batches.
        $otherClient = Client::factory()->create(['agency_id' => $ctx['agencyId']]);
        $stranger = $this->makePortalIdentity($ctx['agencyId'], $otherClient->id);
        $this->asPortal($stranger)
            ->getJson("/api/v1/portal/projects/{$project->id}/approvals")->assertNotFound();
        $this->asPortal($stranger)
            ->getJson("/api/v1/portal/projects/{$project->id}/delivery-batches")->assertNotFound();

        $foreignClient = Client::factory()->create(['agency_id' => $otherOwner->agency_id]);
        $foreignPortal = $this->makePortalIdentity($otherOwner->agency_id, $foreignClient->id);
        $this->asPortal($foreignPortal)
            ->getJson("/api/v1/portal/projects/{$project->id}/approvals")->assertNotFound();
        $this->asPortal($foreignPortal)
            ->getJson("/api/v1/portal/projects/{$project->id}/delivery-batches")->assertNotFound();

        // Draft projects stay hidden on the Portal batch list too.
        $draft = Project::factory()->create([
            'agency_id' => $ctx['agencyId'], 'client_id' => $ctx['client']->id,
            'status' => Project::STATUS_DRAFT,
        ]);
        $this->asPortal($ctx['portal'])
            ->getJson("/api/v1/portal/projects/{$draft->id}/delivery-batches")->assertNotFound();
    }
}

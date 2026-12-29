<?php

namespace Tests\Feature\Projects;

use App\Mail\ScopeChangeRequestMail;
use App\Models\Agency;
use App\Models\ApprovalRequest;
use App\Models\Client;
use App\Models\Notification as AppNotification;
use App\Models\Project;
use App\Models\ProjectEstimateHistory;
use App\Models\Role;
use App\Models\ScopeChange;
use App\Models\User;
use App\Models\WorkspaceAuditLog;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/**
 * Khoi B (FIX-097, DEC-048): revision-reason classification and
 * scope changes. Hand-computed fixture, now 2026-12-29:
 *
 * Project budget 10,000, original estimate 600 minutes (history),
 * current estimate 600. Scope changes: agreed +120 minutes /
 * +2,000 budget / +5 days, pending proposal +60 / +500, draft
 * -30 minutes / null budget. Official totals read original 600 +
 * agreed 120 = reconciled 720 (current field still 600, so
 * reconciles = false until staff update the estimate by hand);
 * proposals (+30 minutes net, +500 budget) stay apart.
 *
 * BI-3 cohort: 4 changes-requested rounds — client_change primary
 * with agency_error attached, agency_error primary, scope_addition
 * primary, one legacy unclassified. Classified 3, unclassified 1
 * (25% of rounds), each primary 1/3 = 33.33% of classified,
 * agency_error attached 2.
 */
class ScopeChangeRevisionReasonTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $admin;

    private User $pm;

    private User $sales;

    private User $member;

    private User $accountant;

    private User $clientUser;

    private int $agencyId;

    private Client $client;

    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->travelTo(Carbon::parse('2026-12-29 12:00:00', 'UTC'));

        $this->owner = $this->makeMembershipUser([Role::OWNER], null, ['name' => 'Owner']);
        $this->agencyId = $this->owner->agency_id;
        Agency::whereKey($this->agencyId)->update(['timezone' => 'Asia/Ho_Chi_Minh']);
        $this->admin = $this->makeMembershipUser([Role::ADMIN], $this->agencyId, ['name' => 'Admin']);
        $this->pm = $this->makeMembershipUser([Role::PROJECT_MANAGER], $this->agencyId, ['name' => 'PM']);
        $this->sales = $this->makeMembershipUser([Role::SALES_MANAGER], $this->agencyId, ['name' => 'Sales']);
        $this->member = $this->makeMembershipUser([Role::TEAM_MEMBER], $this->agencyId, ['name' => 'Member']);
        $this->accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $this->agencyId, ['name' => 'Accountant']);
        $this->client = Client::factory()->create(['agency_id' => $this->agencyId, 'name' => 'Client A']);
        $this->project = Project::factory()->create([
            'agency_id' => $this->agencyId,
            'client_id' => $this->client->id,
            'name' => 'Project A',
            'status' => Project::STATUS_IN_PROGRESS,
            'budget' => 10000,
            'estimated_minutes' => 600,
            'project_manager_id' => $this->pm->id,
            'due_date' => '2027-01-31',
        ]);
        Tenant::run($this->agencyId, function () {
            ProjectEstimateHistory::create([
                'project_id' => $this->project->id,
                'old_minutes' => null,
                'new_minutes' => 600,
                'reason' => 'Initial commitment',
                'changed_by_user_id' => $this->owner->id,
                'changed_by_name' => 'Owner',
            ]);
            $this->project->members()->attach($this->member->id);
        });
        $this->clientUser = $this->makePortalIdentity(
            $this->agencyId, $this->client->id, ['name' => 'Client User']
        );
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    private function asPortal(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user, 'portal'));
    }

    private function changesRequested(string $title): ApprovalRequest
    {
        return Tenant::run($this->agencyId, fn () => ApprovalRequest::factory()->create([
            'agency_id' => $this->agencyId,
            'project_id' => $this->project->id,
            'title' => $title,
            'created_by' => $this->pm->id,
            'status' => ApprovalRequest::STATUS_CHANGES_REQUESTED,
            'response_comment' => 'Please adjust this.',
            'responded_by' => $this->clientUser->id,
            'responded_at' => now(),
        ]));
    }

    private function classify(User $actor, ApprovalRequest $approval, array $reasons, ?string $changeReason = null)
    {
        return $this->as($actor)->postJson(
            "/api/v1/projects/{$this->project->id}/approvals/{$approval->id}/classification",
            array_filter([
                'reasons' => $reasons,
                'change_reason' => $changeReason,
            ], fn ($v) => $v !== null)
        );
    }

    public function test_multi_reason_classification_queue_and_portal_hides_labels(): void
    {
        $approval = $this->changesRequested('Homepage v1');
        $approved = Tenant::run($this->agencyId, fn () => ApprovalRequest::factory()->create([
            'agency_id' => $this->agencyId,
            'project_id' => $this->project->id,
            'title' => 'Logo final',
            'created_by' => $this->pm->id,
            'status' => ApprovalRequest::STATUS_APPROVED,
            'responded_at' => now(),
        ]));

        // Queue + summary count the unclassified round.
        $this->as($this->sales)->getJson('/api/v1/approvals/unclassified')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $approval->id);
        $this->as($this->pm)->getJson("/api/v1/projects/{$this->project->id}/approvals?status=unclassified")
            ->assertOk()
            ->assertJsonPath('summary.unclassified', 1)
            ->assertJsonPath('data.0.classification', null);

        // Exactly one primary, no duplicates, other needs a note.
        $this->classify($this->pm, $approval, [
            ['reason_code' => 'client_change', 'is_primary' => true],
            ['reason_code' => 'agency_error', 'is_primary' => true],
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['reasons']]]);
        $this->classify($this->pm, $approval, [
            ['reason_code' => 'other', 'is_primary' => true],
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['reasons.0.note']]]);
        $this->classify($this->pm, $approval, [
            ['reason_code' => 'client_change', 'is_primary' => true],
            ['reason_code' => 'client_change'],
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['reasons']]]);

        // Approved requests have no revision reason.
        $this->classify($this->pm, $approved, [
            ['reason_code' => 'agency_error', 'is_primary' => true],
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'REVISION_NOT_CLASSIFIABLE');

        // Sales classifies: client change primary, agency error attached.
        $this->classify($this->sales, $approval, [
            ['reason_code' => 'client_change', 'is_primary' => true, 'note' => 'New direction'],
            ['reason_code' => 'agency_error', 'note' => 'Also a typo'],
        ])->assertCreated()
            ->assertJsonPath('data.classification.primary_reason', 'client_change')
            ->assertJsonCount(2, 'data.classification.reasons');

        $this->as($this->pm)->getJson("/api/v1/projects/{$this->project->id}/approvals")
            ->assertOk()
            ->assertJsonPath('summary.unclassified', 0);

        // The Portal payload carries no classification key at all.
        $portal = $this->asPortal($this->clientUser)
            ->getJson("/api/v1/portal/projects/{$this->project->id}/approvals")
            ->assertOk()->json('data');
        foreach ($portal as $row) {
            $this->assertArrayNotHasKey('classification', $row);
        }
        $summary = $this->asPortal($this->clientUser)
            ->getJson("/api/v1/portal/projects/{$this->project->id}/approvals")
            ->json('summary');
        $this->assertArrayNotHasKey('unclassified', $summary);
    }

    public function test_reclassification_needs_confirm_permission_and_reason(): void
    {
        $approval = $this->changesRequested('Banner v1');
        $this->classify($this->pm, $approval, [
            ['reason_code' => 'agency_error', 'is_primary' => true],
        ])->assertCreated();

        // PM may classify first time but not revise.
        $this->classify($this->pm, $approval, [
            ['reason_code' => 'client_change', 'is_primary' => true],
        ], 'Client actually changed the brief')->assertForbidden();

        // Admin revises: reason mandatory, error on the exact field.
        $this->classify($this->admin, $approval, [
            ['reason_code' => 'client_change', 'is_primary' => true],
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['change_reason']]]);

        $this->classify($this->admin, $approval, [
            ['reason_code' => 'client_change', 'is_primary' => true],
            ['reason_code' => 'scope_addition'],
        ], 'Client actually changed the brief')
            ->assertCreated()
            ->assertJsonPath('data.classification.primary_reason', 'client_change')
            ->assertJsonPath('data.classification.is_revision', true);

        $history = $this->as($this->member)->getJson(
            "/api/v1/projects/{$this->project->id}/approvals/{$approval->id}/classification-history"
        )->assertOk()->json('data.history');
        $this->assertCount(2, $history);
        $this->assertSame('Client actually changed the brief', $history[0]['change_reason']);
        $this->assertSame('agency_error', $history[1]['primary_reason']);

        // Member views but cannot classify.
        $other = $this->changesRequested('Footer v1');
        $this->classify($this->member, $other, [
            ['reason_code' => 'agency_error', 'is_primary' => true],
        ])->assertForbidden();

        $audits = Tenant::run($this->agencyId, fn () => WorkspaceAuditLog::query()
            ->whereIn('action', ['approval.revision_classified', 'approval.revision_reclassified'])
            ->count());
        $this->assertSame(2, $audits);
    }

    public function test_scope_change_lifecycle_totals_money_cut_and_portal_confirm(): void
    {
        Mail::fake();

        // Independent creation (no approval link), null vs 0 vs negative.
        $agreed = $this->as($this->pm)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Add landing page',
            'description' => 'One extra landing page.',
            'origin' => 'client',
            'reason' => 'Campaign launch',
            'internal_note' => 'Margin is thin.',
            'estimated_minutes_delta' => 120,
            'budget_delta' => 2000,
            'due_date_delta_days' => 5,
        ])->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            // PM payload carries no money.
            ->assertJsonPath('data.budget_delta', null)
            ->json('data');

        // Sales sees the money; Accountant views but cannot operate.
        $this->as($this->sales)->getJson("/api/v1/projects/{$this->project->id}/scope-changes")
            ->assertOk()->assertJsonPath('data.scope_changes.0.budget_delta', '2000.00');
        $this->as($this->accountant)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Nope',
        ])->assertForbidden();
        $this->as($this->member)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Nope',
        ])->assertForbidden();
        // Member of the project sees hours, never money.
        $memberView = $this->as($this->member)
            ->getJson("/api/v1/projects/{$this->project->id}/scope-changes")
            ->assertOk()->json('data');
        $this->assertNull($memberView['scope_changes'][0]['budget_delta']);
        $this->assertNull($memberView['totals']['budget']['agreed_delta']);
        $this->assertSame(120, $memberView['scope_changes'][0]['estimated_minutes_delta']);

        // Draft is invisible on the Portal.
        $this->asPortal($this->clientUser)
            ->getJson("/api/v1/portal/projects/{$this->project->id}/scope-changes")
            ->assertOk()->assertJsonCount(0, 'data.scope_changes');

        // Send: email to the client, Portal shows it without internal note.
        $this->as($this->pm)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$agreed['id']}/send"
        )->assertOk()->assertJsonPath('data.status', 'pending_client');
        Mail::assertSent(ScopeChangeRequestMail::class);

        $portalRows = $this->asPortal($this->clientUser)
            ->getJson("/api/v1/portal/projects/{$this->project->id}/scope-changes")
            ->assertOk()->assertJsonPath('data.pending_count', 1)
            ->json('data.scope_changes');
        $this->assertArrayNotHasKey('internal_note', $portalRows[0]);
        $this->assertSame('2000.00', $portalRows[0]['budget_delta']);

        // Client confirms; proposer (PM) is notified, PM is also the
        // project manager so exactly one notification.
        $this->asPortal($this->clientUser)->postJson(
            "/api/v1/portal/projects/{$this->project->id}/scope-changes/{$agreed['id']}/respond",
            ['decision' => 'agreed']
        )->assertOk()
            ->assertJsonPath('data.status', 'agreed')
            ->assertJsonPath('data.agreement_kind', 'portal');

        // Second response loses the claim.
        $this->asPortal($this->clientUser)->postJson(
            "/api/v1/portal/projects/{$this->project->id}/scope-changes/{$agreed['id']}/respond",
            ['decision' => 'rejected', 'note' => 'Changed my mind']
        )->assertUnprocessable()
            ->assertJsonPath('error.code', 'SCOPE_CHANGE_ALREADY_RESPONDED');

        $notifications = Tenant::run($this->agencyId, fn () => AppNotification::query()
            ->where('type', 'portal.scope_change_response')->get());
        $this->assertCount(1, $notifications);
        $this->assertSame($this->pm->id, $notifications[0]->user_id);

        // Pending proposal + draft narrowing, then totals reconcile.
        $pending = $this->as($this->sales)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Extra revision round',
            'estimated_minutes_delta' => 60,
            'budget_delta' => 500,
        ])->assertCreated()->json('data');
        $this->as($this->sales)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$pending['id']}/send"
        )->assertOk();
        $this->as($this->pm)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Drop the blog section',
            'estimated_minutes_delta' => -30,
            'budget_delta' => null,
            'due_date_delta_days' => 0,
        ])->assertCreated();

        $totals = $this->as($this->owner)
            ->getJson("/api/v1/projects/{$this->project->id}/scope-changes")
            ->assertOk()->json('data.totals');
        $this->assertSame(600, $totals['hours']['original_minutes']);
        $this->assertSame(120, $totals['hours']['agreed_delta_minutes']);
        $this->assertSame(30, $totals['hours']['proposed_delta_minutes']); // 60 - 30
        $this->assertSame(720, $totals['hours']['reconciled_minutes']);
        $this->assertSame(600, $totals['hours']['current_minutes']);
        $this->assertFalse($totals['hours']['reconciles']);
        $this->assertSame('10000.00', $totals['budget']['current_budget']);
        $this->assertSame('2000.00', $totals['budget']['agreed_delta']);
        $this->assertSame('500.00', $totals['budget']['proposed_delta']);
        $this->assertSame(5, $totals['due_date']['agreed_delta_days']);
        $this->assertSame(1, $totals['counts']['agreed']);
        $this->assertSame(1, $totals['counts']['pending_client']);
        $this->assertSame(1, $totals['counts']['draft']);

        // The project fields themselves were never rewritten.
        $project = Tenant::run($this->agencyId, fn () => Project::find($this->project->id));
        $this->assertSame(600, (int) $project->estimated_minutes);
        $this->assertSame('10000.00', number_format((float) $project->budget, 2, '.', ''));
        $this->assertSame('2027-01-31', $project->due_date->toDateString());

        // History + audit cover create/send/agree.
        $detail = $this->as($this->owner)->getJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$agreed['id']}"
        )->assertOk()->json('data');
        $this->assertSame(
            ['created', 'sent', 'agreed'],
            collect($detail['history'])->pluck('action')->all()
        );
    }

    public function test_reject_internal_off_portal_and_cancel_agreed_rules(): void
    {
        Mail::fake();

        $proposal = $this->as($this->pm)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Add chat widget',
            'estimated_minutes_delta' => 90,
        ])->assertCreated()->json('data');
        $this->as($this->pm)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$proposal['id']}/send"
        )->assertOk();

        // Rejecting without a note errors on the note field.
        $this->asPortal($this->clientUser)->postJson(
            "/api/v1/portal/projects/{$this->project->id}/scope-changes/{$proposal['id']}/respond",
            ['decision' => 'rejected']
        )->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['note']]]);

        $this->asPortal($this->clientUser)->postJson(
            "/api/v1/portal/projects/{$this->project->id}/scope-changes/{$proposal['id']}/respond",
            ['decision' => 'rejected', 'note' => 'Too expensive this quarter.']
        )->assertOk()->assertJsonPath('data.status', 'rejected');

        // Rejected is terminal: no edit, no re-send; re-propose linked.
        $this->as($this->pm)->patchJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$proposal['id']}",
            ['title' => 'Add chat widget v2']
        )->assertUnprocessable()
            ->assertJsonPath('error.code', 'SCOPE_CHANGE_INVALID_TRANSITION');
        $reproposed = $this->as($this->pm)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Add chat widget (smaller)',
            'supersedes_id' => $proposal['id'],
            'estimated_minutes_delta' => 45,
        ])->assertCreated()->json('data');
        $this->assertSame($proposal['id'], $reproposed['supersedes_id']);

        // Internal agreement: confirm permission, never on the Portal.
        $this->as($this->pm)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$reproposed['id']}/agree-internal"
        )->assertForbidden();
        $this->as($this->admin)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$reproposed['id']}/agree-internal",
            ['note' => 'Absorbed by the team.']
        )->assertOk()
            ->assertJsonPath('data.status', 'agreed')
            ->assertJsonPath('data.agreement_kind', 'internal');
        $portalTitles = collect($this->asPortal($this->clientUser)
            ->getJson("/api/v1/portal/projects/{$this->project->id}/scope-changes")
            ->json('data.scope_changes'))->pluck('title');
        $this->assertNotContains('Add chat widget (smaller)', $portalTitles);

        // Off-Portal confirmation: source mandatory, confirm only.
        $offPortal = $this->as($this->sales)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Extra product photos',
            'budget_delta' => 300,
        ])->assertCreated()->json('data');
        $this->as($this->admin)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$offPortal['id']}/agree-off-portal",
            []
        )->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['confirmation_source']]]);
        $this->as($this->admin)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$offPortal['id']}/agree-off-portal",
            ['confirmation_source' => 'Email from client, 2026-12-29']
        )->assertOk()
            ->assertJsonPath('data.agreement_kind', 'off_portal')
            ->assertJsonPath('data.confirmation_source', 'Email from client, 2026-12-29');

        // Cancelling an agreed change: PM cannot, Admin needs a reason.
        $this->as($this->pm)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$offPortal['id']}/cancel",
            ['note' => 'Client backed out']
        )->assertForbidden();
        $this->as($this->admin)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$offPortal['id']}/cancel",
            []
        )->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['note']]]);
        $this->as($this->admin)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$offPortal['id']}/cancel",
            ['note' => 'Client backed out by email']
        )->assertOk()->assertJsonPath('data.status', 'cancelled');

        // Agreed totals now only count the internal +45 minutes.
        $totals = $this->as($this->owner)
            ->getJson("/api/v1/projects/{$this->project->id}/scope-changes")
            ->json('data.totals');
        $this->assertSame(45, $totals['hours']['agreed_delta_minutes']);
        $this->assertNull($totals['budget']['agreed_delta']);
    }

    public function test_bi3_revision_reasons_drill_down_and_csv(): void
    {
        $a = $this->changesRequested('Round A');
        $b = $this->changesRequested('Round B');
        $c = $this->changesRequested('Round C');
        $this->changesRequested('Round D legacy');

        $this->classify($this->pm, $a, [
            ['reason_code' => 'client_change', 'is_primary' => true],
            ['reason_code' => 'agency_error'],
        ])->assertCreated();
        $this->classify($this->pm, $b, [
            ['reason_code' => 'agency_error', 'is_primary' => true],
        ])->assertCreated();
        $this->classify($this->pm, $c, [
            ['reason_code' => 'scope_addition', 'is_primary' => true],
        ])->assertCreated();

        $summary = $this->as($this->owner)->getJson(
            '/api/v1/bi/approvals/summary?from=2026-12-01&to=2026-12-29'
        )->assertOk()->json('data');
        $figures = $summary['figures'];
        $this->assertSame(4, $figures['changes_requested_count']);
        $this->assertSame(3, $figures['revision_classified_count']);
        $this->assertSame(1, $figures['revision_unclassified_count']);
        $this->assertEquals(25.0, $figures['revision_unclassified_percent']);
        $reasons = collect($figures['revision_reasons'])->keyBy('reason_code');
        $this->assertSame(1, $reasons['client_change']['primary_count']);
        $this->assertEquals(33.33, $reasons['client_change']['primary_percent_of_classified']);
        $this->assertSame(1, $reasons['agency_error']['primary_count']);
        $this->assertSame(2, $reasons['agency_error']['attached_count']);
        $this->assertSame(1, $reasons['scope_addition']['primary_count']);
        $this->assertSame(0, $reasons['other']['primary_count']);
        $this->assertSame(1, $summary['data_quality']['unclassified_revisions_count']);

        // Drill-down by primary reason and by unclassified.
        $drill = $this->as($this->owner)->getJson(
            '/api/v1/bi/approvals/drill-down/approvals?from=2026-12-01&to=2026-12-29&reason=agency_error'
        )->assertOk()->json('data');
        $this->assertSame(1, $drill['total']);
        $this->assertSame('agency_error', $drill['rows'][0]['classification']['primary_reason']);
        $drill = $this->as($this->owner)->getJson(
            '/api/v1/bi/approvals/drill-down/approvals?from=2026-12-01&to=2026-12-29&reason=unclassified'
        )->assertOk()->json('data');
        $this->assertSame(1, $drill['total']);
        $this->assertNull($drill['rows'][0]['classification']);

        // CSV carries the same figures through the same code path.
        $csv = $this->as($this->owner)->get(
            '/api/v1/bi/approvals/projects/export?from=2026-12-01&to=2026-12-29&locale=en'
        )->assertOk()->streamedContent();
        $this->assertStringContainsString('Revisions unclassified', $csv);
        $this->assertStringContainsString('Primary: agency error', $csv);
        $this->assertStringContainsString('Project A', $csv);
    }

    public function test_closed_project_and_cross_tenant_guards(): void
    {
        Mail::fake();
        $pending = $this->as($this->pm)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Waiting proposal',
        ])->assertCreated()->json('data');
        $this->as($this->pm)->postJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$pending['id']}/send"
        )->assertOk();

        // Completing the project auto-cancels the open proposal.
        $this->as($this->owner)->patchJson("/api/v1/projects/{$this->project->id}", [
            'status' => Project::STATUS_COMPLETED,
        ])->assertOk();
        $change = Tenant::run($this->agencyId, fn () => ScopeChange::find($pending['id']));
        $this->assertSame(ScopeChange::STATUS_CANCELLED, $change->status);
        $detail = $this->as($this->owner)->getJson(
            "/api/v1/projects/{$this->project->id}/scope-changes/{$pending['id']}"
        )->assertOk()->json('data');
        $last = collect($detail['history'])->last();
        $this->assertSame('cancelled', $last['action']);
        $this->assertSame('project_closed', $last['note']);

        // No new scope changes on a closed project.
        $this->as($this->pm)->postJson("/api/v1/projects/{$this->project->id}/scope-changes", [
            'title' => 'Too late',
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'SCOPE_CHANGE_PROJECT_CLOSED');

        // Cross-tenant ids are 404, never another agency's data.
        $otherOwner = $this->makeMembershipUser([Role::OWNER], null, ['name' => 'Other']);
        $this->as($otherOwner)->getJson("/api/v1/projects/{$this->project->id}/scope-changes")
            ->assertNotFound();
        $this->asPortal($this->clientUser)
            ->getJson('/api/v1/portal/projects/999999/scope-changes')
            ->assertNotFound();
    }
}

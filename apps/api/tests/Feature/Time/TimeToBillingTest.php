<?php

namespace Tests\Feature\Time;

use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Models\User;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * BE-031 RC-4 (DEC-041): time-to-billing — preview unbilled
 * billable time + pass-through expenses, generate a draft invoice
 * with exact-minute quantities and markup, never bill twice, and
 * release records when the draft is deleted.
 */
class TimeToBillingTest extends TestCase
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
            'started_at' => '2026-12-12 09:00:00',
            'ended_at' => '2026-12-12 10:40:00',
            'duration_minutes' => 100,
            'billable' => true,
            'source' => 'manual',
            'billable_rate_snapshot' => 300000,
        ], $attrs)));
    }

    private function expense(User $user, Project $project, array $attrs = []): ProjectExpense
    {
        return Tenant::run($user->agency_id, fn () => ProjectExpense::create(array_merge([
            'agency_id' => $user->agency_id,
            'project_id' => $project->id,
            'membership_id' => $user->testMembership->id,
            'kind' => 'pass_through',
            'category' => 'domain',
            'description' => 'Domain renewal',
            'amount' => 20,
            'currency' => 'USD',
            'converted_amount' => 500000,
            'markup_percent' => 10,
            'spent_on' => '2026-12-12',
        ], $attrs)));
    }

    public function test_preview_groups_time_and_surfaces_missing_rate(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);
        // 100 + 50 minutes at 300k/h = 2.5h = 750,000 exactly.
        $this->entry($owner, $project);
        $this->entry($owner, $project, [
            'started_at' => '2026-12-12 13:00:00', 'ended_at' => '2026-12-12 13:50:00',
            'duration_minutes' => 50,
        ]);
        $missing = $this->entry($owner, $project, [
            'started_at' => '2026-12-12 15:00:00', 'ended_at' => '2026-12-12 16:00:00',
            'duration_minutes' => 60, 'billable_rate_snapshot' => null,
        ]);
        // Non-billable and internal never appear.
        $this->entry($owner, $project, ['billable' => false]);
        $this->expense($owner, $project);
        $this->expense($owner, $project, ['kind' => 'internal', 'description' => 'Internal']);

        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/unbilled")
            ->assertOk()
            ->assertJsonPath('data.time_groups.0.minutes', 150)
            ->assertJsonPath('data.time_groups.0.hours', '2.5000')
            ->assertJsonPath('data.time_groups.0.billable_rate', '300000.00')
            ->assertJsonPath('data.time_groups.0.amount', '750000.00')
            ->assertJsonPath('data.missing_rate_entries.0.id', $missing->id)
            ->assertJsonPath('data.missing_rate_entries.0.duration_minutes', 60)
            ->assertJsonPath('data.expenses.0.billable_amount', '550000.00')
            ->assertJsonPath('data.totals.time_amount', '750000.00')
            ->assertJsonPath('data.totals.expense_amount', '550000.00')
            ->assertJsonPath('data.totals.total', '1300000.00');
    }

    public function test_generate_draft_marks_records_and_never_bills_twice(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);
        $entry = $this->entry($owner, $project); // 100 min = 1.6667h
        $expense = $this->expense($owner, $project);

        $response = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [
            'time_entry_ids' => [$entry->id],
            'expense_ids' => [$expense->id],
        ])->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.project.id', $project->id)
            // 100/60 x 300,000 = 500,000; chi hộ 500,000 x 1.10 = 550,000.
            ->assertJsonPath('data.items.0.quantity', '1.6667')
            ->assertJsonPath('data.items.0.unit_price', '300000.00')
            ->assertJsonPath('data.items.0.amount', '500000.00')
            ->assertJsonPath('data.items.1.amount', '550000.00')
            ->assertJsonPath('data.subtotal', '1050000.00')
            ->assertJsonPath('data.total', '1050000.00');

        Tenant::run($owner->agency_id, function () use ($entry, $expense) {
            $this->assertNotNull($entry->fresh()->invoice_item_id);
            $this->assertNotNull($expense->fresh()->invoice_item_id);
        });

        // Same selection again: already billed, refused cleanly.
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [
            'time_entry_ids' => [$entry->id],
            'expense_ids' => [],
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'BILLING_RECORD_NOT_ELIGIBLE');

        // Nothing left unbilled: generate-all refuses too.
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BILLING_NOTHING_SELECTED');

        $invoiceId = $response->json('data.id');
        $this->assertSame(1, Tenant::run($owner->agency_id,
            fn () => Invoice::where('project_id', $project->id)->count()));
        $this->assertNotNull($invoiceId);
    }

    public function test_deleting_draft_and_cancelling_sent_release_records(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);
        $entry = $this->entry($owner, $project);
        $expense = $this->expense($owner, $project);

        $invoiceId = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertCreated()->json('data.id');

        $this->as($owner)->deleteJson("/api/v1/invoices/{$invoiceId}")->assertNoContent();

        Tenant::run($owner->agency_id, function () use ($entry, $expense) {
            $this->assertNull($entry->fresh()->invoice_item_id);
            $this->assertNull($expense->fresh()->invoice_item_id);
        });

        // Released records bill again; sending locks them, and
        // cancelling the sent invoice (no payments) releases them
        // again — a cancelled invoice bills nothing, so its records
        // must return to unbilled instead of staying locked forever
        // (Lát 0 acceptance, 2026-12-23).
        $invoiceId = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertCreated()->json('data.id');
        $this->as($owner)->postJson("/api/v1/invoices/{$invoiceId}/send")->assertOk();
        $this->as($owner)->postJson("/api/v1/invoices/{$invoiceId}/cancel")->assertOk();

        Tenant::run($owner->agency_id, function () use ($entry, $expense, $invoiceId) {
            $this->assertNull($entry->fresh()->invoice_item_id);
            $this->assertNull($expense->fresh()->invoice_item_id);
            // History stays: the cancelled invoice keeps its lines.
            $cancelled = Invoice::findOrFail($invoiceId);
            $this->assertSame(Invoice::STATUS_CANCELLED, $cancelled->status);
            $this->assertSame(2, $cancelled->items()->count());
        });

        // Everything is unbilled again and can be re-invoiced; the
        // anti-double-billing guard still applies to the new draft.
        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/unbilled")
            ->assertOk()
            ->assertJsonPath('data.totals.total', '1050000.00');
        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()
            ->assertJsonPath('data.money.invoiced_total', '0.00')
            ->assertJsonPath('data.money.pass_through.billed_total', '0.00')
            ->assertJsonPath('data.money.pass_through.unbilled_total', '500000.00')
            ->assertJsonPath('data.money.unbilled.has_unbilled', true);
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertCreated();
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BILLING_NOTHING_SELECTED');
    }

    public function test_migration_releases_records_stuck_on_cancelled_invoices(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);
        $entry = $this->entry($owner, $project);
        $expense = $this->expense($owner, $project);

        $invoiceId = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertCreated()->json('data.id');
        $this->as($owner)->postJson("/api/v1/invoices/{$invoiceId}/send")->assertOk();

        // Simulate pre-fix data: cancelled in the database while the
        // billed links were never released.
        Tenant::run($owner->agency_id, function () use ($invoiceId, $entry, $expense) {
            Invoice::findOrFail($invoiceId)
                ->forceFill(['status' => Invoice::STATUS_CANCELLED])->save();
            $this->assertNotNull($entry->fresh()->invoice_item_id);
            $this->assertNotNull($expense->fresh()->invoice_item_id);
        });

        $migration = require database_path(
            'migrations/2026_12_23_100001_release_billed_records_of_cancelled_invoices.php');
        $migration->up();

        Tenant::run($owner->agency_id, function () use ($entry, $expense, $invoiceId) {
            $this->assertNull($entry->fresh()->invoice_item_id);
            $this->assertNull($expense->fresh()->invoice_item_id);
            $this->assertSame(2, Invoice::findOrFail($invoiceId)->items()->count());
        });
        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/unbilled")
            ->assertOk()
            ->assertJsonPath('data.totals.total', '1050000.00');
    }

    public function test_missing_rate_and_ineligible_selection_refused(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);
        $missing = $this->entry($owner, $project, ['billable_rate_snapshot' => null]);
        $nonBillable = $this->entry($owner, $project, ['billable' => false]);
        $internal = $this->expense($owner, $project, ['kind' => 'internal']);

        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [
            'time_entry_ids' => [$missing->id], 'expense_ids' => [],
        ])->assertStatus(422)->assertJsonPath('error.code', 'BILLING_MISSING_RATE');

        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [
            'time_entry_ids' => [$nonBillable->id], 'expense_ids' => [],
        ])->assertStatus(422)->assertJsonPath('error.code', 'BILLING_RECORD_NOT_ELIGIBLE');

        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [
            'time_entry_ids' => [], 'expense_ids' => [$internal->id],
        ])->assertStatus(422)->assertJsonPath('error.code', 'BILLING_RECORD_NOT_ELIGIBLE');

        // Generate-all skips the missing-rate entry instead of
        // guessing a price; with nothing else eligible it refuses.
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertStatus(422)->assertJsonPath('error.code', 'BILLING_NOTHING_SELECTED');
    }

    public function test_permissions_and_cross_tenant(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $owner->agency_id);
        $project = $this->projectFor($owner);
        $entry = $this->entry($owner, $project);

        // invoices.create holders: Owner/Admin/Accountant (DEC-019).
        $this->as($member)->getJson("/api/v1/projects/{$project->id}/unbilled")->assertForbidden();
        $this->as($member)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [])
            ->assertForbidden();
        $this->as($accountant)->getJson("/api/v1/projects/{$project->id}/unbilled")->assertOk();

        // Another agency's project reads as 404; its entry id inside
        // this project is a cross-tenant reference.
        $outsider = $this->makeMembershipUser();
        $foreignProject = $this->projectFor($outsider);
        $foreignEntry = $this->entry($outsider, $foreignProject);
        $this->as($outsider)->getJson("/api/v1/projects/{$project->id}/unbilled")->assertNotFound();
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/unbilled/invoice", [
            'time_entry_ids' => [$foreignEntry->id], 'expense_ids' => [],
        ])->assertStatus(422)->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');

        Tenant::run($owner->agency_id, fn () => $this->assertNull($entry->fresh()->invoice_item_id));
    }
}

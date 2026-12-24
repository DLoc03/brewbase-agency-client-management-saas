<?php

namespace Tests\Feature\Time;

use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Payment;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\Role;
use App\Models\Task;
use App\Models\TimeEntry;
use App\Models\User;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * BE-030 RC-3 (DEC-041): project expenses in two kinds with private
 * receipts, plus project profitability — Owner sees money, PM sees
 * hours/estimate only, missing rate snapshots surface explicitly.
 */
class ProjectExpenseProfitabilityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        Storage::fake('local');
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    private function projectFor(User $user, array $attrs = []): Project
    {
        return Tenant::run($user->agency_id, fn () => Project::factory()->create(array_merge([
            'agency_id' => $user->agency_id,
        ], $attrs)));
    }

    private function expensePayload(array $overrides = []): array
    {
        return array_merge([
            'kind' => 'pass_through',
            'category' => 'domain',
            'description' => 'Domain renewal',
            'amount' => 20,
            'currency' => 'USD',
            'converted_amount' => 500000,
            'markup_percent' => 10,
            'spent_on' => '2026-12-12',
        ], $overrides);
    }

    public function test_owner_records_both_expense_kinds_with_receipt(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);

        $response = $this->as($owner)->post(
            "/api/v1/projects/{$project->id}/expenses",
            $this->expensePayload([
                'receipt' => UploadedFile::fake()->create('receipt.pdf', 12, 'application/pdf'),
            ]),
            ['Accept' => 'application/json'],
        )->assertCreated()
            ->assertJsonPath('data.kind', 'pass_through')
            ->assertJsonPath('data.converted_amount', '500000.00')
            ->assertJsonPath('data.markup_percent', '10.00')
            ->assertJsonPath('data.has_receipt', true)
            ->assertJsonPath('data.billed', false);
        $this->assertArrayNotHasKey('receipt_path', $response->json('data'));

        $expenseId = $response->json('data.id');
        $this->as($owner)->get("/api/v1/projects/{$project->id}/expenses/{$expenseId}/receipt")
            ->assertOk();

        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/expenses",
            $this->expensePayload([
                'kind' => 'internal', 'category' => 'outsourcing',
                'description' => 'Freelance QA', 'amount' => 2000000,
                'currency' => 'VND', 'converted_amount' => null, 'markup_percent' => null,
            ]))->assertCreated()
            ->assertJsonPath('data.converted_amount', '2000000.00')
            ->assertJsonPath('data.markup_percent', '0.00');

        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/expenses")
            ->assertOk()
            ->assertJsonPath('totals.pass_through_total', '500000.00')
            ->assertJsonPath('totals.internal_total', '2000000.00');
    }

    public function test_expense_permissions_and_validation(): void
    {
        $owner = $this->makeMembershipUser();
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $owner->agency_id);
        $project = $this->projectFor($owner);

        $this->as($member)->getJson("/api/v1/projects/{$project->id}/expenses")->assertForbidden();
        $this->as($member)->postJson("/api/v1/projects/{$project->id}/expenses",
            $this->expensePayload())->assertForbidden();

        $this->as($accountant)->postJson("/api/v1/projects/{$project->id}/expenses",
            $this->expensePayload())->assertCreated();

        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/expenses",
            $this->expensePayload(['kind' => 'operating']))->assertStatus(422);
        $this->as($owner)->postJson("/api/v1/projects/{$project->id}/expenses",
            $this->expensePayload(['amount' => -5]))->assertStatus(422);
    }

    public function test_billed_expense_is_locked_and_cross_tenant_is_404(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);

        $id = $this->as($owner)->postJson("/api/v1/projects/{$project->id}/expenses",
            $this->expensePayload())->assertCreated()->json('data.id');

        Tenant::run($owner->agency_id, function () use ($owner, $project, $id) {
            $invoice = Invoice::factory()->create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
            ]);
            $item = InvoiceItem::create([
                'agency_id' => $owner->agency_id, 'invoice_id' => $invoice->id,
                'description' => 'Chi hộ', 'quantity' => 1,
                'unit_price' => 550000, 'amount' => 550000,
            ]);
            ProjectExpense::find($id)->update(['invoice_item_id' => $item->id]);
        });

        $this->as($owner)->patchJson("/api/v1/projects/{$project->id}/expenses/{$id}",
            ['description' => 'Changed'])->assertStatus(422)
            ->assertJsonPath('error.code', 'EXPENSE_BILLED_LOCKED');
        $this->as($owner)->deleteJson("/api/v1/projects/{$project->id}/expenses/{$id}")
            ->assertStatus(422);

        $outsider = $this->makeMembershipUser();
        $this->as($outsider)->getJson("/api/v1/projects/{$project->id}/expenses")->assertNotFound();
        $this->as($outsider)->getJson("/api/v1/projects/{$project->id}/profitability")->assertNotFound();
    }

    public function test_profitability_math_and_missing_snapshot(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner, ['budget' => 10000000]);

        Tenant::run($owner->agency_id, function () use ($owner, $project) {
            $task = Task::factory()->create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'estimated_minutes' => 600,
            ]);
            // 2h at cost 100k/h = 200k; 1h without snapshot.
            TimeEntry::create([
                'agency_id' => $owner->agency_id,
                'membership_id' => $owner->testMembership->id,
                'project_id' => $project->id, 'task_id' => $task->id,
                'started_at' => '2026-12-12 09:00:00', 'ended_at' => '2026-12-12 11:00:00',
                'duration_minutes' => 120, 'billable' => true, 'source' => 'manual',
                'cost_rate_snapshot' => 100000,
            ]);
            TimeEntry::create([
                'agency_id' => $owner->agency_id,
                'membership_id' => $owner->testMembership->id,
                'project_id' => $project->id,
                'started_at' => '2026-12-12 13:00:00', 'ended_at' => '2026-12-12 14:00:00',
                'duration_minutes' => 60, 'billable' => false, 'source' => 'manual',
            ]);
            ProjectExpense::create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'membership_id' => $owner->testMembership->id,
                'kind' => 'internal', 'category' => 'other', 'description' => 'Internal',
                'amount' => 300000, 'currency' => 'VND', 'converted_amount' => 300000,
                'spent_on' => '2026-12-12',
            ]);
            ProjectExpense::create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'membership_id' => $owner->testMembership->id,
                'kind' => 'pass_through', 'category' => 'hosting', 'description' => 'Hosting',
                'amount' => 400000, 'currency' => 'VND', 'converted_amount' => 400000,
                'spent_on' => '2026-12-12',
            ]);
            $invoice = Invoice::factory()->sent()->create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'total' => 5000000,
            ]);
            Payment::create([
                'agency_id' => $owner->agency_id, 'invoice_id' => $invoice->id,
                'amount' => 2000000, 'paid_on' => '2026-12-12', 'method' => 'bank_transfer',
                'recorded_by' => $owner->id,
            ]);
        });

        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()
            ->assertJsonPath('data.hours.total_minutes', 180)
            ->assertJsonPath('data.hours.estimated_minutes', 600)
            ->assertJsonPath('data.money.budget', '10000000.00')
            ->assertJsonPath('data.money.invoiced_total', '5000000.00')
            ->assertJsonPath('data.money.collected_total', '2000000.00')
            ->assertJsonPath('data.money.time_cost', '200000.00')
            ->assertJsonPath('data.money.time_cost_missing_rate_minutes', 60)
            ->assertJsonPath('data.money.time_cost_missing_rate_entries', 1)
            ->assertJsonPath('data.money.internal_expenses_total', '300000.00')
            ->assertJsonPath('data.money.total_cost', '500000.00')
            ->assertJsonPath('data.money.profit_vs_invoiced', '4500000.00')
            ->assertJsonPath('data.money.profit_vs_collected', '1500000.00')
            ->assertJsonPath('data.money.margin_percent_vs_invoiced', 90)
            ->assertJsonPath('data.money.cost_vs_budget_percent', 5)
            ->assertJsonPath('data.money.pass_through.spent_total', '400000.00')
            ->assertJsonPath('data.money.pass_through.unbilled_total', '400000.00');
    }

    /**
     * R4 (2026-12-22 acceptance numbers): service invoice 360 sent,
     * time cost 170, internal 100, pass-through principal 200 with
     * 10% markup. Profit vs invoiced is 90 before the pass-through
     * is issued; a 220 draft must not move it (it read 310), and
     * once issued + collected only the 20 markup counts: 110.
     */
    public function test_profit_vs_invoiced_excludes_draft_and_pass_through_principal(): void
    {
        $owner = $this->makeMembershipUser();
        $project = $this->projectFor($owner);

        $passInvoice = Tenant::run($owner->agency_id, function () use ($owner, $project) {
            TimeEntry::create([
                'agency_id' => $owner->agency_id,
                'membership_id' => $owner->testMembership->id,
                'project_id' => $project->id,
                'started_at' => '2026-12-12 09:00:00', 'ended_at' => '2026-12-12 10:00:00',
                'duration_minutes' => 60, 'billable' => true, 'source' => 'manual',
                'cost_rate_snapshot' => 170,
            ]);
            $expense = fn (array $attrs) => ProjectExpense::create(array_merge([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'membership_id' => $owner->testMembership->id,
                'category' => 'other', 'currency' => 'EUR', 'spent_on' => '2026-12-12',
            ], $attrs));
            $expense([
                'kind' => 'internal', 'description' => 'Internal',
                'amount' => 100, 'converted_amount' => 100,
            ]);
            $pass = $expense([
                'kind' => 'pass_through', 'description' => 'Hosting',
                'amount' => 200, 'converted_amount' => 200, 'markup_percent' => 10,
            ]);

            $service = Invoice::factory()->sent()->create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'subtotal' => 360, 'total' => 360,
            ]);
            InvoiceItem::create([
                'invoice_id' => $service->id, 'description' => 'Service',
                'quantity' => 1, 'unit_price' => 360, 'amount' => 360,
            ]);

            // Draft pass-through invoice 220 = 200 principal + 20 markup.
            $draft = Invoice::factory()->create([
                'agency_id' => $owner->agency_id, 'project_id' => $project->id,
                'subtotal' => 220, 'total' => 220,
            ]);
            $item = InvoiceItem::create([
                'invoice_id' => $draft->id, 'description' => 'Pass-through — Hosting',
                'quantity' => 1, 'unit_price' => 220, 'amount' => 220,
            ]);
            $pass->update(['invoice_item_id' => $item->id]);

            return $draft;
        });

        // Draft is not issued: invoiced stays 360, profit stays 90.
        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()
            ->assertJsonPath('data.money.invoiced_total', '360.00')
            ->assertJsonPath('data.money.total_cost', '270.00')
            ->assertJsonPath('data.money.profit_vs_invoiced', '90.00')
            ->assertJsonPath('data.money.margin_percent_vs_invoiced', 25)
            ->assertJsonPath('data.money.pass_through.billed_total', '200.00');

        // Issue it and collect everything (360 + 220 gross): only
        // the 20 markup joins invoiced/collected, profit is 110.
        Tenant::run($owner->agency_id, function () use ($owner, $project, $passInvoice) {
            $passInvoice->update(['status' => Invoice::STATUS_PAID]);
            foreach (Invoice::where('project_id', $project->id)->get() as $invoice) {
                Payment::create([
                    'agency_id' => $owner->agency_id, 'invoice_id' => $invoice->id,
                    'amount' => $invoice->total, 'paid_on' => '2026-12-12',
                    'method' => 'bank_transfer', 'recorded_by' => $owner->id,
                ]);
            }
        });

        $this->as($owner)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()
            ->assertJsonPath('data.money.invoiced_total', '380.00')
            ->assertJsonPath('data.money.collected_total', '380.00')
            ->assertJsonPath('data.money.profit_vs_invoiced', '110.00')
            ->assertJsonPath('data.money.profit_vs_collected', '110.00');
    }

    public function test_pm_and_admin_see_hours_only_without_money(): void
    {
        $owner = $this->makeMembershipUser();
        $pm = $this->makeMembershipUser([Role::PROJECT_MANAGER], $owner->agency_id);
        $admin = $this->makeMembershipUser([Role::ADMIN], $owner->agency_id);
        $project = $this->projectFor($owner);

        $response = $this->as($pm)->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()
            ->assertJsonPath('data.hours.total_minutes', 0);
        $this->assertArrayNotHasKey('money', $response->json('data'));

        // DEC-047: Admin sees the Hours & scope zone (no profit
        // money); the Finance zone shows reconciliation/expenses.
        $adminResponse = $this->as($admin)
            ->getJson("/api/v1/projects/{$project->id}/profitability")->assertOk();
        $this->assertArrayNotHasKey('money', $adminResponse->json('data'));
    }
}

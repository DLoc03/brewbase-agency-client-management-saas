<?php

namespace Tests\Feature\Analytics;

use App\Models\Client;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Payment;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * BE-040 BI-1 backend (DEC-044, docs/BI_CONTRACT.md). Figures are
 * hand-computed from the fixture:
 * project revenue issued 12000 (draft 2000 separate, cancelled 999
 * excluded), time cost 180min@30 + 60min@20 = 110, missing snapshot
 * 45min, internal 600, pass-through 1000 markup 10% = 100,
 * profit = 12000 + 100 - 110 - 600 = 11390, margin 94.92%.
 */
class BiReportTest extends TestCase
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

    /** @return array{0: User, 1: Project, 2: Client} */
    private function seedFigures(): array
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $agencyId = $owner->agency_id;
        $client = Client::factory()->create(['agency_id' => $agencyId]);
        $project = Project::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id,
            'status' => Project::STATUS_IN_PROGRESS,
        ]);

        $invoice = fn (array $attrs) => Invoice::factory()->create(array_merge([
            'agency_id' => $agencyId, 'client_id' => $client->id, 'project_id' => $project->id,
        ], $attrs));
        $sent = $invoice(['status' => Invoice::STATUS_SENT, 'issue_date' => '2026-11-03', 'due_date' => '2026-11-20', 'total' => 12000]);
        Payment::factory()->create(['agency_id' => $agencyId, 'invoice_id' => $sent->id, 'amount' => 9000, 'paid_on' => '2026-11-10']);
        $invoice(['status' => Invoice::STATUS_DRAFT, 'issue_date' => '2026-11-15', 'total' => 2000]);
        $invoice(['status' => Invoice::STATUS_CANCELLED, 'issue_date' => '2026-11-01', 'total' => 999]);

        $entry = fn (array $attrs) => TimeEntry::factory()->create(array_merge([
            'agency_id' => $agencyId,
            'membership_id' => $owner->testMembership->id,
            'project_id' => $project->id,
            'started_at' => '2026-11-05 09:00:00',
            'ended_at' => '2026-11-05 12:00:00',
        ], $attrs));
        $entry(['duration_minutes' => 180, 'cost_rate_snapshot' => 30, 'billable_rate_snapshot' => 50]);
        $entry(['duration_minutes' => 60, 'cost_rate_snapshot' => 20, 'billable_rate_snapshot' => 50]);
        $entry(['duration_minutes' => 45, 'cost_rate_snapshot' => null, 'billable_rate_snapshot' => null]);

        $expense = fn (array $attrs) => ProjectExpense::create(array_merge([
            'agency_id' => $agencyId, 'project_id' => $project->id,
            'membership_id' => $owner->testMembership->id, 'spent_on' => '2026-11-06',
            'category' => 'other', 'description' => 'BI fixture',
        ], $attrs));
        $expense(['kind' => ProjectExpense::KIND_INTERNAL, 'amount' => 600, 'currency' => 'EUR', 'converted_amount' => 600, 'markup_percent' => 0]);
        $expense(['kind' => ProjectExpense::KIND_PASS_THROUGH, 'amount' => 1000, 'currency' => 'EUR', 'converted_amount' => 1000, 'markup_percent' => 10]);

        return [$owner, $project, $client];
    }

    public function test_project_profitability_matches_hand_computed_figures(): void
    {
        [$owner, $project] = $this->seedFigures();

        $response = $this->as($owner)
            ->getJson('/api/v1/bi/profitability/projects?from=2026-11-01&to=2026-11-30')
            ->assertOk();
        $row = collect($response->json('data.rows'))->firstWhere('project_id', $project->id);
        $this->assertSame('12000.00', $row['revenue']);
        $this->assertSame('2000.00', $row['draft_total']);
        $this->assertSame('110.00', $row['time_cost']);
        $this->assertSame(45, $row['missing_snapshot_minutes']);
        $this->assertSame('600.00', $row['internal_expenses']);
        $this->assertSame('1000.00', $row['pass_through_total']);
        $this->assertSame('100.00', $row['pass_through_markup']);
        $this->assertSame('11390.00', $row['profit']);
        $this->assertSame(94.92, $row['margin_percent']);
        $this->assertSame('9000.00', $row['collected']);
        $this->assertSame('11390.00', $row['lifetime']['profit']);
        // Previous period is empty: delta null, never invented.
        $this->assertNull($response->json('data.delta_percent.profit'));
        $this->assertSame(1, $response->json('data.draft_backlog.count'));
        $this->assertSame('2000.00', $response->json('data.draft_backlog.total'));
    }

    /**
     * R4 (2026-12-22 acceptance numbers): one combined issued
     * invoice 580 = service 360 + pass-through line 220 (principal
     * 200, markup 10% = 20), time cost 170, internal 100. Revenue
     * is the 360 service part, markup counts once, profit is 110 —
     * not 430 (principal as revenue + markup double-counted). A
     * hand-written 220 line with no linked expense on another
     * project stays ordinary revenue: nothing is inferred.
     */
    public function test_billed_pass_through_principal_is_not_revenue(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $agencyId = $owner->agency_id;
        $client = Client::factory()->create(['agency_id' => $agencyId]);
        $project = Project::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id,
            'status' => Project::STATUS_IN_PROGRESS,
        ]);

        TimeEntry::factory()->create([
            'agency_id' => $agencyId,
            'membership_id' => $owner->testMembership->id,
            'project_id' => $project->id,
            'started_at' => '2026-11-05 09:00:00', 'ended_at' => '2026-11-05 10:00:00',
            'duration_minutes' => 60, 'cost_rate_snapshot' => 170,
        ]);
        $expense = fn (array $attrs) => ProjectExpense::create(array_merge([
            'agency_id' => $agencyId, 'project_id' => $project->id,
            'membership_id' => $owner->testMembership->id, 'spent_on' => '2026-11-06',
            'category' => 'other', 'currency' => 'EUR',
        ], $attrs));
        $expense(['kind' => ProjectExpense::KIND_INTERNAL, 'description' => 'Internal',
            'amount' => 100, 'converted_amount' => 100, 'markup_percent' => 0]);
        $pass = $expense(['kind' => ProjectExpense::KIND_PASS_THROUGH, 'description' => 'Hosting',
            'amount' => 200, 'converted_amount' => 200, 'markup_percent' => 10]);

        $invoice = Invoice::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id, 'project_id' => $project->id,
            'status' => Invoice::STATUS_SENT, 'issue_date' => '2026-11-03',
            'subtotal' => 580, 'total' => 580,
        ]);
        InvoiceItem::create([
            'invoice_id' => $invoice->id, 'description' => 'Service',
            'quantity' => 1, 'unit_price' => 360, 'amount' => 360, 'sort_order' => 0,
        ]);
        $passItem = InvoiceItem::create([
            'invoice_id' => $invoice->id, 'description' => 'Pass-through — Hosting',
            'quantity' => 1, 'unit_price' => 220, 'amount' => 220, 'sort_order' => 1,
        ]);
        $pass->update(['invoice_item_id' => $passItem->id]);

        // Manual look-alike line, no linked expense: full revenue.
        $manualProject = Project::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id,
            'status' => Project::STATUS_IN_PROGRESS,
        ]);
        $manualInvoice = Invoice::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id, 'project_id' => $manualProject->id,
            'status' => Invoice::STATUS_SENT, 'issue_date' => '2026-11-03',
            'subtotal' => 220, 'total' => 220,
        ]);
        InvoiceItem::create([
            'invoice_id' => $manualInvoice->id, 'description' => 'Pass-through — Hosting',
            'quantity' => 1, 'unit_price' => 220, 'amount' => 220,
        ]);

        $response = $this->as($owner)
            ->getJson('/api/v1/bi/profitability/projects?from=2026-11-01&to=2026-11-30')
            ->assertOk();
        $row = collect($response->json('data.rows'))->firstWhere('project_id', $project->id);
        $this->assertSame('360.00', $row['revenue']);
        $this->assertSame('200.00', $row['pass_through_total']);
        $this->assertSame('20.00', $row['pass_through_markup']);
        $this->assertSame('110.00', $row['profit']);
        $this->assertSame(30.56, $row['margin_percent']);
        $this->assertSame('360.00', $row['lifetime']['revenue']);
        $this->assertSame('110.00', $row['lifetime']['profit']);

        $manualRow = collect($response->json('data.rows'))->firstWhere('project_id', $manualProject->id);
        $this->assertSame('220.00', $manualRow['revenue']);
        $this->assertSame('220.00', $manualRow['profit']);
    }

    public function test_client_profitability_and_share(): void
    {
        [$owner, , $client] = $this->seedFigures();
        $response = $this->as($owner)
            ->getJson('/api/v1/bi/profitability/clients?from=2026-11-01&to=2026-11-30')
            ->assertOk();
        $row = collect($response->json('data.rows'))->firstWhere('client_id', $client->id);
        $this->assertSame('11390.00', $row['profit']);
        $this->assertEquals(100, $row['revenue_share_percent']);
    }

    public function test_cash_flow_separates_issued_collected_and_draft(): void
    {
        [$owner] = $this->seedFigures();
        $response = $this->as($owner)
            ->getJson('/api/v1/bi/cash-flow?from=2026-11-01&to=2026-11-30')
            ->assertOk();
        $response->assertJsonPath('data.totals.issued', '12000.00');
        $response->assertJsonPath('data.totals.collected', '9000.00');
        $response->assertJsonPath('data.totals.draft', '2000.00');
        $response->assertJsonPath('data.totals.collection_rate_percent', 75);
    }

    public function test_aging_buckets_and_partial_payment(): void
    {
        [$owner] = $this->seedFigures();
        // Sent invoice due 2026-11-20, today 2026-12-16: 26 days overdue,
        // balance 12000 - 9000 = 3000 in the 1-30 bucket.
        $response = $this->as($owner)->getJson('/api/v1/bi/receivables/aging')->assertOk();
        $response->assertJsonPath('data.outstanding_total', '3000.00');
        $aging = collect($response->json('data.aging'))->keyBy('bucket');
        $this->assertSame('3000.00', $aging['1_30']['amount']);
        $this->assertSame(1, $aging['1_30']['invoice_count']);
        $this->assertSame('0.00', $aging['over_90']['amount']);
        $response->assertJsonPath('data.draft_backlog.count', 1);
    }

    public function test_aging_drill_down_matches_bucket_in_positive_offset_timezone(): void
    {
        // PO acceptance 2026-12-16: agency in Asia/Ho_Chi_Minh (UTC+7),
        // bucket card showed 700 / 2 invoices but the drill-down dialog
        // listed only the 550 invoice. The invoice due yesterday
        // (2026-12-15) must count as 1 day overdue on both sides.
        $owner = $this->makeMembershipUser([Role::OWNER]);
        \App\Models\Agency::whereKey($owner->agency_id)
            ->update(['timezone' => 'Asia/Ho_Chi_Minh']);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $project = Project::factory()->create([
            'agency_id' => $owner->agency_id, 'client_id' => $client->id,
        ]);
        $invoice = fn (array $attrs) => Invoice::factory()->create(array_merge([
            'agency_id' => $owner->agency_id, 'client_id' => $client->id,
            'project_id' => $project->id, 'status' => Invoice::STATUS_SENT,
        ], $attrs));
        $invoice(['issue_date' => '2026-11-12', 'due_date' => '2026-12-12', 'total' => 550]);
        $invoice(['issue_date' => '2026-12-01', 'due_date' => '2026-12-15', 'total' => 150]);
        // Due today: not yet overdue on either side.
        $invoice(['issue_date' => '2026-12-02', 'due_date' => '2026-12-16', 'total' => 80]);

        $aging = $this->as($owner)->getJson('/api/v1/bi/receivables/aging')->assertOk();
        $bucket = collect($aging->json('data.aging'))->firstWhere('bucket', '1_30');
        $this->assertSame('700.00', $bucket['amount']);
        $this->assertSame(2, $bucket['invoice_count']);
        $aging->assertJsonPath('data.not_yet_due_total', '80.00');

        $drill = $this->as($owner)
            ->getJson('/api/v1/bi/drill-down/invoices?kind=overdue&bucket=1_30')->assertOk();
        $drill->assertJsonPath('data.total', '700.00');
        $rows = collect($drill->json('data.rows'));
        $this->assertCount(2, $rows);
        $this->assertSame([4, 1], $rows->pluck('days_overdue')->all());
    }

    public function test_data_quality_reports_missing_snapshot_and_drafts(): void
    {
        [$owner] = $this->seedFigures();
        $response = $this->as($owner)
            ->getJson('/api/v1/bi/data-quality?from=2026-11-01&to=2026-11-30')
            ->assertOk();
        // 285 minutes total, 45 missing: coverage 240/285 = 84.21%.
        $response->assertJsonPath('data.snapshot_coverage_percent', 84.21);
        $response->assertJsonPath('data.missing_snapshot_minutes', 45);
        $response->assertJsonPath('data.draft_backlog.total', '2000.00');
    }

    public function test_drill_down_totals_match_summary(): void
    {
        [$owner, $project] = $this->seedFigures();
        $drafts = $this->as($owner)->getJson('/api/v1/bi/drill-down/invoices?kind=draft')->assertOk();
        $drafts->assertJsonPath('data.total', '2000.00');
        $overdue = $this->as($owner)->getJson('/api/v1/bi/drill-down/invoices?kind=overdue&bucket=1_30')->assertOk();
        $overdue->assertJsonPath('data.total', '3000.00');
        $payments = $this->as($owner)
            ->getJson('/api/v1/bi/drill-down/payments?from=2026-11-01&to=2026-11-30')->assertOk();
        $payments->assertJsonPath('data.total', '9000.00');
        $time = $this->as($owner)
            ->getJson("/api/v1/bi/drill-down/time-entries?project_id={$project->id}&from=2026-11-01&to=2026-11-30")
            ->assertOk();
        $time->assertJsonPath('data.total_cost', '110.00');
        $time->assertJsonPath('data.missing_snapshot_minutes', 45);
    }

    public function test_profit_money_is_owner_only_including_csv_and_drill_down(): void
    {
        [$owner, $project] = $this->seedFigures();
        foreach ([Role::ADMIN, Role::ACCOUNTANT, Role::PROJECT_MANAGER, Role::TEAM_MEMBER] as $role) {
            $user = $this->makeMembershipUser([$role], $owner->agency_id);
            $this->as($user)->getJson('/api/v1/bi/profitability/projects')->assertForbidden();
            $this->as($user)->getJson('/api/v1/bi/profitability/clients')->assertForbidden();
            $this->as($user)->getJson('/api/v1/bi/data-quality')->assertForbidden();
            $this->as($user)->get("/api/v1/bi/profitability/projects/export")->assertForbidden();
            $this->as($user)->getJson("/api/v1/bi/drill-down/time-entries?project_id={$project->id}")->assertForbidden();
        }
        // Accountant keeps cash-flow/aging via invoices.view.
        $accountant = $this->makeMembershipUser([Role::ACCOUNTANT], $owner->agency_id);
        $this->as($accountant)->getJson('/api/v1/bi/cash-flow')->assertOk();
        $this->as($accountant)->getJson('/api/v1/bi/receivables/aging')->assertOk();
        // Team member has no invoices.view either.
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $this->as($member)->getJson('/api/v1/bi/cash-flow')->assertForbidden();
    }

    public function test_csv_export_matches_screen_figures(): void
    {
        [$owner] = $this->seedFigures();
        $response = $this->as($owner)
            ->get('/api/v1/bi/profitability/projects/export?from=2026-11-01&to=2026-11-30&locale=en')
            ->assertOk();
        $csv = $response->streamedContent();
        $this->assertStringContainsString('Project,Client,Revenue', $csv);
        $this->assertStringContainsString('12000.00', $csv);
        $this->assertStringContainsString('11390.00', $csv);
    }

    public function test_tenant_isolation(): void
    {
        $this->seedFigures();
        $other = $this->makeMembershipUser([Role::OWNER]);
        $response = $this->as($other)
            ->getJson('/api/v1/bi/profitability/projects?from=2026-11-01&to=2026-11-30')
            ->assertOk();
        $response->assertJsonPath('data.totals.revenue', '0.00');
        $response->assertJsonPath('data.draft_backlog.count', 0);
    }
}

<?php

namespace Tests\Feature\Analytics;

use App\Models\Client;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Models\User;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Lat 0 (DEC-045, docs/METRIC_DICTIONARY.md): one issued-revenue
 * definition across Reports, BI, project and client figures; drafts
 * apart; missing data flagged, never zero; unlinked billable records
 * surfaced on manual invoices so they cannot be billed twice
 * unnoticed. Standard scenario: issued 360 collected in full, draft
 * pass-through 220, labour 170, internal 100, profit 110 once the
 * pass-through is issued and collected.
 */
class MetricDictionaryLat0Test extends TestCase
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

    /** @return array{0: Project, 1: Client} */
    private function scenario(User $owner): array
    {
        return Tenant::run($owner->agency_id, function () use ($owner) {
            $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
            $project = Project::factory()->create([
                'agency_id' => $owner->agency_id,
                'client_id' => $client->id,
                'budget' => 360,
            ]);
            $issued = Invoice::factory()->create([
                'agency_id' => $owner->agency_id,
                'client_id' => $client->id,
                'project_id' => $project->id,
                'status' => Invoice::STATUS_PAID,
                'issue_date' => '2026-12-10',
                'total' => 360,
            ]);
            Payment::factory()->create([
                'agency_id' => $owner->agency_id,
                'invoice_id' => $issued->id,
                'amount' => 360,
                'paid_on' => '2026-12-15',
            ]);
            Invoice::factory()->create([
                'agency_id' => $owner->agency_id,
                'client_id' => $client->id,
                'project_id' => $project->id,
                'status' => Invoice::STATUS_DRAFT,
                'issue_date' => '2026-12-20',
                'total' => 220,
            ]);

            return [$project, $client];
        });
    }

    public function test_issued_definition_agrees_across_reports_project_and_client(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        [$project] = $this->scenario($owner);

        // Revenue report: issued 360, draft 220 apart, collected 360.
        $revenue = $this->as($owner)->getJson('/api/v1/reports/revenue')->assertOk();
        $revenue->assertJsonPath('data.totals.invoiced', '360.00');
        $revenue->assertJsonPath('data.totals.draft', '220.00');
        $revenue->assertJsonPath('data.totals.collected', '360.00');

        // CSV carries the same split.
        $csv = $this->as($owner)->get('/api/v1/reports/revenue/export')->assertOk()->getContent();
        $this->assertStringContainsString('month,invoiced,draft,collected', $csv);
        $this->assertStringContainsString('total,360.00,220.00,360.00', $csv);

        // Project payload + project report: same issued figure.
        $show = $this->as($owner)->getJson("/api/v1/projects/{$project->id}")->assertOk();
        $show->assertJsonPath('data.invoiced_total', '360.00');
        $show->assertJsonPath('data.draft_total', '220.00');
        $show->assertJsonPath('data.remaining_budget', '0.00');

        // Client report: same issued figure.
        $clients = $this->as($owner)->getJson('/api/v1/reports/clients')->assertOk();
        $clients->assertJsonPath('data.0.invoiced_total', '360.00');
        $clients->assertJsonPath('data.0.draft_total', '220.00');
        $clients->assertJsonPath('data.0.collected_total', '360.00');
    }

    public function test_missing_snapshot_flags_profit_incomplete_and_unbilled_is_reported(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        [$project] = $this->scenario($owner);

        Tenant::run($owner->agency_id, function () use ($owner, $project) {
            // 2h billable, cost snapshot present, billable rate 40.
            TimeEntry::factory()->create([
                'agency_id' => $owner->agency_id,
                'membership_id' => $owner->testMembership->id,
                'project_id' => $project->id,
                'duration_minutes' => 120,
                'billable' => true,
                'cost_rate_snapshot' => 15,
                'billable_rate_snapshot' => 40,
            ]);
            // 1h with no snapshot at all: missing, never zero cost.
            TimeEntry::factory()->create([
                'agency_id' => $owner->agency_id,
                'membership_id' => $owner->testMembership->id,
                'project_id' => $project->id,
                'duration_minutes' => 60,
                'billable' => true,
                'cost_rate_snapshot' => null,
                'billable_rate_snapshot' => null,
            ]);
            ProjectExpense::create([
                'agency_id' => $owner->agency_id,
                'project_id' => $project->id,
                'membership_id' => $owner->testMembership->id,
                'kind' => ProjectExpense::KIND_PASS_THROUGH,
                'category' => 'other',
                'description' => 'Domain',
                'amount' => 200,
                'currency' => 'EUR',
                'converted_amount' => 200,
                'markup_percent' => 10,
                'spent_on' => '2026-12-12',
                'invoice_item_id' => null,
            ]);
        });

        $money = $this->as($owner)
            ->getJson("/api/v1/projects/{$project->id}/profitability")
            ->assertOk()
            ->json('data.money');

        $this->assertFalse($money['profit_complete']);
        $this->assertSame(60, $money['time_cost_missing_rate_minutes']);
        $this->assertSame(180, $money['unbilled']['time_minutes']);
        $this->assertSame('80.00', $money['unbilled']['time_value']);
        $this->assertSame(60, $money['unbilled']['time_value_missing_rate_minutes']);
        $this->assertSame('220.00', $money['unbilled']['expenses_total']);
        $this->assertTrue($money['unbilled']['has_unbilled']);
    }

    public function test_manual_invoice_warns_about_unlinked_billable_records(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        [$project, $client] = $this->scenario($owner);

        Tenant::run($owner->agency_id, fn () => TimeEntry::factory()->create([
            'agency_id' => $owner->agency_id,
            'membership_id' => $owner->testMembership->id,
            'project_id' => $project->id,
            'duration_minutes' => 120,
            'billable' => true,
            'cost_rate_snapshot' => 15,
            'billable_rate_snapshot' => 40,
        ]));

        $created = $this->as($owner)->postJson('/api/v1/invoices', [
            'client_id' => $client->id,
            'project_id' => $project->id,
            'items' => [['description' => 'Manual line', 'quantity' => 1, 'unit_price' => 80]],
        ])->assertCreated();

        $created->assertJsonPath('meta.unbilled_records.time_minutes', 120);
        $created->assertJsonPath('meta.unbilled_records.time_value', '80.00');

        $shown = $this->as($owner)
            ->getJson('/api/v1/invoices/'.$created->json('data.id'))
            ->assertOk();
        $shown->assertJsonPath('meta.unbilled_records.has_unbilled', true);
    }
}

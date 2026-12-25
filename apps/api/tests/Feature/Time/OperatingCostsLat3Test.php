<?php

namespace Tests\Feature\Time;

use App\Models\Client;
use App\Models\Invoice;
use App\Models\OperatingCost;
use App\Models\OperatingCostTemplate;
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
 * Lat 3 (BI-103, DEC-045) agency operating costs. Hand-computed
 * anchor from the plan (section 4): issued revenue 10,000 +
 * pass-through markup 100 − project time cost 4,000 − internal
 * project expenses 500 = project profit 5,600; minus internal
 * time 800 and operating costs 1,200 = operating profit 3,600.
 * Collected cash stays its own metric. Operating money is
 * Owner-only on API, drill-down and CSV.
 */
class OperatingCostsLat3Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->travelTo(Carbon::parse('2026-12-25 12:00:00', 'UTC'));
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    private function costPayload(array $overrides = []): array
    {
        return array_merge([
            'category' => 'premises',
            'name' => 'Office rent',
            'amount' => 700,
            'currency' => 'USD',
            'period_start' => '2026-12-01',
            'period_end' => '2026-12-31',
        ], $overrides);
    }

    /** Build the section-4 anchor inside December 2026. */
    private function anchor(User $owner): Project
    {
        $agencyId = $owner->agency_id;
        $client = Client::factory()->create(['agency_id' => $agencyId]);
        $project = Project::factory()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id,
        ]);
        Invoice::factory()->sent()->create([
            'agency_id' => $agencyId, 'client_id' => $client->id,
            'project_id' => $project->id, 'issue_date' => '2026-12-05',
            'subtotal' => 10000, 'total' => 10000,
        ]);
        // Project labour 4,000: 100h at snapshot 40.
        TimeEntry::factory()->create([
            'agency_id' => $agencyId,
            'membership_id' => $owner->testMembership->id,
            'project_id' => $project->id,
            'started_at' => '2026-12-02 01:00:00',
            'ended_at' => '2026-12-06 05:00:00',
            'duration_minutes' => 6000,
            'cost_rate_snapshot' => 40,
        ]);
        ProjectExpense::create([
            'agency_id' => $agencyId, 'project_id' => $project->id,
            'membership_id' => $owner->testMembership->id,
            'kind' => ProjectExpense::KIND_INTERNAL, 'category' => 'other', 'description' => 'Internal',
            'amount' => 500, 'currency' => 'USD', 'converted_amount' => 500,
            'markup_percent' => 0, 'spent_on' => '2026-12-03',
        ]);
        // Pass-through principal 1,000 with 10% markup = 100 income.
        ProjectExpense::create([
            'agency_id' => $agencyId, 'project_id' => $project->id,
            'membership_id' => $owner->testMembership->id,
            'kind' => ProjectExpense::KIND_PASS_THROUGH, 'category' => 'hosting', 'description' => 'Hosting',
            'amount' => 1000, 'currency' => 'USD', 'converted_amount' => 1000,
            'markup_percent' => 10, 'spent_on' => '2026-12-03',
        ]);
        // Internal time 800: 40h at snapshot 20, no project.
        TimeEntry::factory()->internal('sales')->create([
            'agency_id' => $agencyId,
            'membership_id' => $owner->testMembership->id,
            'started_at' => '2026-12-08 01:00:00',
            'ended_at' => '2026-12-09 17:00:00',
            'duration_minutes' => 2400,
            'cost_rate_snapshot' => 20,
        ]);

        return $project;
    }

    public function test_anchor_5600_minus_800_minus_1200_is_3600(): void
    {
        $owner = $this->makeMembershipUser();
        $this->anchor($owner);

        // Operating ledger 1,200 = rent 700 + software 300 + marketing 200.
        $this->as($owner)->postJson('/api/v1/operating-costs', $this->costPayload())
            ->assertCreated()->assertJsonPath('data.converted_amount', '700.00')
            ->assertJsonPath('data.spent_on', '2026-12-01');
        $this->as($owner)->postJson('/api/v1/operating-costs', $this->costPayload([
            'category' => 'software', 'name' => 'SaaS tools', 'amount' => 300,
        ]))->assertCreated();
        $this->as($owner)->postJson('/api/v1/operating-costs', $this->costPayload([
            'category' => 'marketing', 'name' => 'Ads', 'amount' => 200,
        ]))->assertCreated();

        $period = '?from=2026-12-01&to=2026-12-31';
        $this->as($owner)->getJson("/api/v1/bi/operating-profit{$period}")
            ->assertOk()
            ->assertJsonPath('data.operating.project_profit', '5600.00')
            ->assertJsonPath('data.operating.internal_time_cost', '800.00')
            ->assertJsonPath('data.operating.operating_costs_total', '1200.00')
            ->assertJsonPath('data.operating.operating_profit', '3600.00')
            ->assertJsonPath('data.operating.complete', true)
            ->assertJsonPath('data.operating.incomplete_reasons', [])
            ->assertJsonPath('data.operating.double_count_risk', false);

        // The same layer rides the profitability payload and the
        // project row itself is untouched by operating costs.
        $projects = $this->as($owner)
            ->getJson("/api/v1/bi/profitability/projects{$period}")->assertOk();
        $this->assertSame('5600.00', $projects->json('data.totals.profit'));
        $this->assertSame('3600.00', $projects->json('data.operating.operating_profit'));
        $byCategory = collect($projects->json('data.operating.by_category'))
            ->keyBy('category');
        $this->assertSame('700.00', $byCategory['premises']['total']);
        $this->assertSame('300.00', $byCategory['software']['total']);
        $this->assertSame('0.00', $byCategory['equipment']['total']);

        // Drill-down totals match the layer; CSV carries the layers.
        $drill = $this->as($owner)
            ->getJson("/api/v1/bi/drill-down/operating-costs{$period}")->assertOk();
        $this->assertSame('1200.00', $drill->json('data.total'));
        $this->assertCount(3, $drill->json('data.rows'));
        $csv = $this->as($owner)
            ->get("/api/v1/bi/operating-profit/export{$period}&locale=en")->assertOk();
        $this->assertStringContainsString('"Operating profit",3600.00', $csv->streamedContent());
        $ledgerCsv = $this->as($owner)
            ->get("/api/v1/operating-costs/export{$period}&locale=vi")->assertOk();
        $this->assertStringContainsString('Mặt bằng', $ledgerCsv->streamedContent());

        // Ledger list total agrees.
        $this->as($owner)->getJson("/api/v1/operating-costs{$period}")
            ->assertOk()->assertJsonPath('data.total', '1200.00')
            ->assertJsonPath('data.active_count', 3);
    }

    public function test_missing_operating_data_is_null_and_incomplete_never_zero(): void
    {
        $owner = $this->makeMembershipUser();
        $this->anchor($owner);

        // No operating records at all: null layer, explicit reason.
        $this->as($owner)->getJson('/api/v1/bi/operating-profit?from=2026-12-01&to=2026-12-31')
            ->assertOk()
            ->assertJsonPath('data.operating.project_profit', '5600.00')
            ->assertJsonPath('data.operating.operating_costs_recorded', false)
            ->assertJsonPath('data.operating.operating_costs_total', null)
            ->assertJsonPath('data.operating.operating_profit', null)
            ->assertJsonPath('data.operating.complete', false)
            ->assertJsonPath('data.operating.incomplete_reasons.0', 'operating_costs_not_recorded');

        // A two-month period with only December recorded is partial.
        $this->as($owner)->postJson('/api/v1/operating-costs', $this->costPayload())
            ->assertCreated();
        $partial = $this->as($owner)
            ->getJson('/api/v1/bi/operating-profit?from=2026-11-01&to=2026-12-31')
            ->assertOk();
        $this->assertContains('operating_costs_partial_coverage',
            $partial->json('data.operating.incomplete_reasons'));
        $this->assertSame(1, $partial->json('data.operating.coverage.months_covered'));
        $this->assertSame(2, $partial->json('data.operating.coverage.months_in_period'));
        $this->assertNotNull($partial->json('data.operating.operating_profit'));

        // Data quality reports the same completeness picture.
        $this->as($owner)->getJson('/api/v1/bi/data-quality?from=2026-11-01&to=2026-12-31')
            ->assertOk()
            ->assertJsonPath('data.operating_costs_recorded', true)
            ->assertJsonPath('data.operating_partial_coverage', true)
            ->assertJsonPath('data.operating_coverage_months', 1);
    }

    public function test_templates_generate_real_periods_edited_and_cancelled_individually(): void
    {
        $owner = $this->makeMembershipUser();

        // Monthly template from Oct 1, generated through Dec 31.
        $templateId = $this->as($owner)->postJson('/api/v1/operating-cost-templates', [
            'category' => 'software', 'name' => 'Design tools', 'amount' => 100,
            'currency' => 'USD', 'frequency' => 'monthly',
            'starts_on' => '2026-10-01', 'generate_until' => '2026-12-31',
        ])->assertCreated()
            ->assertJsonPath('data.generated_created', 3)
            ->json('data.id');

        $rows = OperatingCost::withoutGlobalScopes()
            ->where('template_id', $templateId)->orderBy('period_start')->get();
        $this->assertSame(['2026-10-01', '2026-11-01', '2026-12-01'],
            $rows->map(fn ($r) => $r->period_start->toDateString())->all());
        $this->assertSame('2026-10-31', $rows[0]->period_end->toDateString());

        // Editing December only leaves October/November and the
        // template untouched; cancelling November excludes it.
        $december = $rows[2];
        $this->as($owner)->patchJson("/api/v1/operating-costs/{$december->id}", [
            'amount' => 150, // converted omitted: form leaves it blank for base currency
        ])->assertOk()->assertJsonPath('data.converted_amount', '150.00');
        $this->as($owner)->postJson("/api/v1/operating-costs/{$rows[1]->id}/cancel")
            ->assertOk()->assertJsonPath('data.status', 'cancelled');

        // Regenerating the same window creates nothing and does not
        // resurrect the cancelled period or overwrite the edit.
        $this->as($owner)->postJson("/api/v1/operating-cost-templates/{$templateId}/generate", [
            'until' => '2026-12-31',
        ])->assertOk()->assertJsonPath('data.created', 0)
            ->assertJsonPath('data.skipped', 3);
        $this->assertSame('cancelled',
            OperatingCost::withoutGlobalScopes()->find($rows[1]->id)->status);
        $this->assertSame('150.00',
            (string) OperatingCost::withoutGlobalScopes()->find($december->id)->converted_amount);

        // Editing the template shapes future occurrences only.
        $this->as($owner)->patchJson("/api/v1/operating-cost-templates/{$templateId}", [
            'amount' => 200, // converted omitted, same as the form sends
        ])->assertOk();
        $this->as($owner)->postJson("/api/v1/operating-cost-templates/{$templateId}/generate", [
            'until' => '2027-01-31',
        ])->assertOk()->assertJsonPath('data.created', 1)
            ->assertJsonPath('data.records.0.converted_amount', '200.00')
            ->assertJsonPath('data.records.0.period_start', '2027-01-01');
        $this->assertSame('100.00',
            (string) OperatingCost::withoutGlobalScopes()->find($rows[0]->id)->converted_amount);

        // Ledger total Oct–Dec = 100 (Oct) + 0 (Nov cancelled) + 150.
        $this->as($owner)->getJson('/api/v1/operating-costs?from=2026-10-01&to=2026-12-31')
            ->assertOk()->assertJsonPath('data.total', '250.00');

        // Quarterly anchor on Jan 31 clamps without drifting.
        $quarterlyId = $this->as($owner)->postJson('/api/v1/operating-cost-templates', [
            'category' => 'equipment', 'name' => 'Laptop lease', 'amount' => 900,
            'currency' => 'USD', 'frequency' => 'quarterly',
            'starts_on' => '2026-01-31', 'generate_until' => '2026-12-31',
        ])->assertCreated()->json('data.id');
        $starts = OperatingCost::withoutGlobalScopes()
            ->where('template_id', $quarterlyId)->orderBy('period_start')
            ->get()->map(fn ($r) => $r->period_start->toDateString())->all();
        $this->assertSame(
            ['2026-01-31', '2026-04-30', '2026-07-31', '2026-10-31'], $starts);

        // Inactive templates refuse generation with a stable code.
        $this->as($owner)->patchJson("/api/v1/operating-cost-templates/{$templateId}", [
            'is_active' => false,
        ])->assertOk();
        $this->as($owner)->postJson("/api/v1/operating-cost-templates/{$templateId}/generate", [
            'until' => '2027-03-31',
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'OPERATING_COST_TEMPLATE_INACTIVE');
    }

    public function test_operating_money_is_owner_only_on_api_drilldown_and_csv(): void
    {
        $owner = $this->makeMembershipUser();
        $costId = $this->as($owner)->postJson('/api/v1/operating-costs', $this->costPayload())
            ->assertCreated()->json('data.id');
        $templateId = $this->as($owner)->postJson('/api/v1/operating-cost-templates', [
            'category' => 'software', 'name' => 'Tools', 'amount' => 50,
            'currency' => 'USD', 'frequency' => 'monthly', 'starts_on' => '2026-12-01',
        ])->assertCreated()->json('data.id');

        foreach ([Role::ADMIN, Role::ACCOUNTANT, Role::PROJECT_MANAGER,
            Role::SALES_MANAGER, Role::TEAM_MEMBER] as $role) {
            $user = $this->makeMembershipUser([$role], $owner->agency_id);
            $this->as($user)->getJson('/api/v1/operating-costs')->assertForbidden();
            $this->as($user)->postJson('/api/v1/operating-costs', $this->costPayload())
                ->assertForbidden();
            $this->as($user)->patchJson("/api/v1/operating-costs/{$costId}", ['amount' => 1])
                ->assertForbidden();
            $this->as($user)->postJson("/api/v1/operating-costs/{$costId}/cancel")
                ->assertForbidden();
            $this->as($user)->getJson('/api/v1/operating-cost-templates')->assertForbidden();
            $this->as($user)->postJson(
                "/api/v1/operating-cost-templates/{$templateId}/generate",
                ['until' => '2027-01-31'])->assertForbidden();
            $this->as($user)->getJson('/api/v1/bi/operating-profit')->assertForbidden();
            $this->as($user)->getJson('/api/v1/bi/drill-down/operating-costs')
                ->assertForbidden();
            $this->as($user)->get('/api/v1/operating-costs/export')->assertForbidden();
            $this->as($user)->get('/api/v1/bi/operating-profit/export')->assertForbidden();
        }
    }

    public function test_double_count_warning_and_missing_snapshot_flag_incomplete(): void
    {
        $owner = $this->makeMembershipUser();
        $this->anchor($owner);

        // Salary-like operating record over internal time: warning.
        $this->as($owner)->postJson('/api/v1/operating-costs', $this->costPayload([
            'category' => 'external_services', 'name' => 'Support payroll',
            'amount' => 1200, 'includes_staff_cost' => true,
        ]))->assertCreated();
        $summary = $this->as($owner)
            ->getJson('/api/v1/bi/operating-profit?from=2026-12-01&to=2026-12-31')
            ->assertOk();
        $this->assertTrue($summary->json('data.operating.double_count_risk'));
        $this->assertSame('1200.00',
            $summary->json('data.operating.includes_staff_cost_total'));
        $this->as($owner)->getJson('/api/v1/bi/data-quality?from=2026-12-01&to=2026-12-31')
            ->assertOk()->assertJsonPath('data.operating_double_count_risk', true);

        // Internal time without a snapshot: cost understated,
        // flagged incomplete beside the number, never zeroed.
        TimeEntry::factory()->internal('accounting')->create([
            'agency_id' => $owner->agency_id,
            'membership_id' => $owner->testMembership->id,
            'started_at' => '2026-12-10 01:00:00',
            'ended_at' => '2026-12-10 03:00:00',
            'duration_minutes' => 120,
            'cost_rate_snapshot' => null,
        ]);
        $summary = $this->as($owner)
            ->getJson('/api/v1/bi/operating-profit?from=2026-12-01&to=2026-12-31')
            ->assertOk();
        $this->assertFalse($summary->json('data.operating.complete'));
        $this->assertContains('missing_cost_snapshot',
            $summary->json('data.operating.incomplete_reasons'));
        $this->assertSame(120,
            $summary->json('data.operating.internal_missing_snapshot_minutes'));
        $this->assertSame('800.00', $summary->json('data.operating.internal_time_cost'));
    }

    public function test_validation_tenant_isolation_and_foreign_currency(): void
    {
        $owner = $this->makeMembershipUser();
        $foreign = $this->makeMembershipUser();
        $foreignCost = OperatingCost::factory()->create([
            'agency_id' => $foreign->agency_id,
        ]);
        $foreignTemplate = OperatingCostTemplate::factory()->create([
            'agency_id' => $foreign->agency_id,
        ]);

        // Another agency's records are invisible (404), like every
        // tenant-scoped module.
        $this->as($owner)->patchJson("/api/v1/operating-costs/{$foreignCost->id}", [
            'amount' => 1,
        ])->assertNotFound();
        $this->as($owner)->postJson("/api/v1/operating-costs/{$foreignCost->id}/cancel")
            ->assertNotFound();
        $this->as($owner)->postJson(
            "/api/v1/operating-cost-templates/{$foreignTemplate->id}/generate",
            ['until' => '2027-01-31'])->assertNotFound();
        $this->as($owner)->getJson('/api/v1/operating-costs?from=2026-12-01&to=2026-12-31')
            ->assertOk()->assertJsonPath('data.active_count', 0);

        // Bad category / inverted period / negative amount: 422.
        $this->as($owner)->postJson('/api/v1/operating-costs',
            $this->costPayload(['category' => 'payroll']))->assertStatus(422);
        $this->as($owner)->postJson('/api/v1/operating-costs',
            $this->costPayload(['period_end' => '2026-11-30']))->assertStatus(422);
        $this->as($owner)->postJson('/api/v1/operating-costs',
            $this->costPayload(['amount' => -5]))->assertStatus(422);
        $this->as($owner)->postJson('/api/v1/operating-cost-templates', [
            'category' => 'software', 'name' => 'Tools', 'amount' => 50,
            'currency' => 'USD', 'frequency' => 'weekly', 'starts_on' => '2026-12-01',
        ])->assertStatus(422);

        // Foreign currency keeps original + hand conversion; the
        // converted amount is what the operating layer subtracts.
        $this->anchor($owner);
        $this->as($owner)->postJson('/api/v1/operating-costs', $this->costPayload([
            'category' => 'software', 'name' => 'EUR tools', 'amount' => 100,
            'currency' => 'eur', 'converted_amount' => 1200,
        ]))->assertCreated()
            ->assertJsonPath('data.currency', 'EUR')
            ->assertJsonPath('data.converted_amount', '1200.00');
        $this->as($owner)->getJson('/api/v1/bi/operating-profit?from=2026-12-01&to=2026-12-31')
            ->assertOk()
            ->assertJsonPath('data.operating.operating_profit', '3600.00')
            ->assertJsonPath('data.operating.has_manual_conversion', true);
    }
}

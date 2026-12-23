<?php

namespace Tests\Feature\Platform;

use App\Models\Agency;
use App\Models\Client;
use App\Models\Invoice;
use App\Models\PlatformUser;
use App\Models\Project;
use App\Models\Role;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Platform Console deep agency detail + basic edit (BE-024, SA-2,
 * DEC-040 D6): owner/members/recent summaries, brand and payment
 * status, locked_by resolved to the platform account, and PATCH of
 * name/base_currency/timezone behind `platform.agencies.update`
 * with an immutable slug.
 */
class PlatformAgencyDetailTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    private function tokenForRole(string $role): string
    {
        $user = PlatformUser::create([
            'name' => 'Platform Person',
            'email' => $role.'@platform.test',
            'password' => 'password',
            'role' => $role,
        ]);

        return $user->createToken('platform', ['platform'])->plainTextToken;
    }

    public function test_detail_returns_deep_sections_and_resolved_locker(): void
    {
        $locker = PlatformUser::create([
            'name' => 'Lena Locker',
            'email' => 'lena@platform.test',
            'password' => 'password',
            'role' => PlatformUser::ROLE_PLATFORM_ADMIN,
        ]);

        $owner = $this->makeMembershipUser([Role::OWNER], null, [
            'name' => 'Olivia Owner',
            'email' => 'owner@acme.test',
            'last_login_at' => now()->subHour(),
        ]);
        $agency = Agency::findOrFail($owner->agency_id);
        $agency->forceFill([
            'brand_color' => '#0E7C66',
            'logo_path' => 'agency-'.$agency->id.'/logo/secret-logo.png',
            'bank_name' => 'Test Bank',
            'bank_account_number' => '0123456789',
            'bank_account_holder' => 'Acme Agency',
            'payment_qr_path' => 'agency-'.$agency->id.'/qr/secret-qr.png',
            'is_locked' => true,
            'locked_by' => $locker->id,
            'locked_at' => now()->subDay(),
        ])->save();

        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $agency->id, [
            'name' => 'Marty Member',
            'email' => 'member@acme.test',
        ]);
        $deactivated = $this->makeMembershipUser([Role::ACCOUNTANT], $agency->id);
        $deactivated->testMembership->forceFill(['is_active' => false])->save();

        $client = Client::factory()->create(['agency_id' => $agency->id, 'name' => 'Demo Client Co']);
        $this->makePortalIdentity($agency->id, $client->id, [
            'name' => 'Clara Client',
            'email' => 'clara@client.test',
        ]);

        // Six projects/invoices: the recent lists cap at five,
        // newest first, soft-deleted rows excluded.
        for ($i = 1; $i <= 6; $i++) {
            Project::factory()->create([
                'agency_id' => $agency->id,
                'client_id' => $client->id,
                'name' => 'Project '.$i,
                'created_at' => now()->subDays(6 - $i),
            ]);
            Invoice::factory()->create([
                'agency_id' => $agency->id,
                'client_id' => $client->id,
                'number' => 'INV-2026-000'.$i,
                'total' => $i * 100,
                'created_at' => now()->subDays(6 - $i),
            ]);
        }
        Project::factory()->create(['agency_id' => $agency->id, 'client_id' => $client->id])->delete();

        $response = $this->withFreshToken($this->tokenForRole(PlatformUser::ROLE_CUSTOMER_SERVICE))
            ->getJson("/api/v1/platform/agencies/{$agency->id}")
            ->assertOk()
            ->assertJsonPath('data.is_locked', true)
            ->assertJsonPath('data.locked_by.id', $locker->id)
            ->assertJsonPath('data.locked_by.name', 'Lena Locker')
            ->assertJsonPath('data.locked_by.email', 'lena@platform.test')
            ->assertJsonPath('data.owner.name', 'Olivia Owner')
            ->assertJsonPath('data.owner.email', 'owner@acme.test')
            ->assertJsonPath('data.owner.membership_id', $owner->testMembership->id)
            ->assertJsonPath('data.counters.staff_members', 2)
            ->assertJsonPath('data.brand.brand_color', '#0E7C66')
            ->assertJsonPath('data.brand.has_logo', true)
            ->assertJsonPath('data.payment.details_configured', true)
            ->assertJsonPath('data.payment.qr_configured', true);

        // Staff list: owner first, deactivated seat still visible
        // with its state; roles are machine keys.
        $staff = collect($response->json('data.staff_members'));
        $this->assertCount(3, $staff);
        $this->assertSame('owner@acme.test', $staff[0]['email']);
        $this->assertSame([Role::OWNER], $staff[0]['roles']);
        $this->assertNotNull($staff[0]['last_login_at']);
        $memberRow = $staff->firstWhere('email', 'member@acme.test');
        $this->assertSame([Role::TEAM_MEMBER], $memberRow['roles']);
        $this->assertTrue($memberRow['is_active']);
        $this->assertFalse($staff->firstWhere('user_id', $deactivated->id)['is_active']);
        $this->assertNotNull($member);

        // Client memberships name the client they belong to.
        $clientRows = collect($response->json('data.client_memberships'));
        $this->assertCount(1, $clientRows);
        $this->assertSame('clara@client.test', $clientRows[0]['email']);
        $this->assertSame('Demo Client Co', $clientRows[0]['client']['name']);

        // Recent summaries: five newest, safe fields only.
        $projects = collect($response->json('data.recent_projects'));
        $this->assertCount(5, $projects);
        $this->assertSame('Project 6', $projects[0]['name']);
        $this->assertSame('Demo Client Co', $projects[0]['client']['name']);
        $invoices = collect($response->json('data.recent_invoices'));
        $this->assertCount(5, $invoices);
        $this->assertSame('INV-2026-0006', $invoices[0]['number']);
        $this->assertSame($agency->base_currency, $invoices[0]['currency']);

        // Storage paths and the bank account number never cross
        // this surface — only configured-or-not status does.
        $this->assertStringNotContainsString('secret-logo.png', $response->getContent());
        $this->assertStringNotContainsString('secret-qr.png', $response->getContent());
        $this->assertStringNotContainsString('0123456789', $response->getContent());
    }

    public function test_detail_unlocked_agency_has_null_locker_and_unconfigured_statuses(): void
    {
        $agency = Agency::factory()->create();

        $this->withFreshToken($this->tokenForRole(PlatformUser::ROLE_SUPER_ADMIN))
            ->getJson("/api/v1/platform/agencies/{$agency->id}")
            ->assertOk()
            ->assertJsonPath('data.locked_by', null)
            ->assertJsonPath('data.owner', null)
            ->assertJsonPath('data.staff_members', [])
            ->assertJsonPath('data.client_memberships', [])
            ->assertJsonPath('data.recent_projects', [])
            ->assertJsonPath('data.recent_invoices', [])
            ->assertJsonPath('data.brand.brand_color', null)
            ->assertJsonPath('data.brand.has_logo', false)
            ->assertJsonPath('data.payment.details_configured', false)
            ->assertJsonPath('data.payment.qr_configured', false);
    }

    public function test_detail_locker_name_is_null_when_platform_account_is_gone(): void
    {
        $agency = Agency::factory()->create([
            'is_locked' => true,
            'locked_by' => 999999,
            'locked_at' => now(),
        ]);

        $this->withFreshToken($this->tokenForRole(PlatformUser::ROLE_SUPER_ADMIN))
            ->getJson("/api/v1/platform/agencies/{$agency->id}")
            ->assertOk()
            ->assertJsonPath('data.locked_by.id', 999999)
            ->assertJsonPath('data.locked_by.name', null)
            ->assertJsonPath('data.locked_by.email', null);
    }

    public function test_platform_admin_can_update_basic_fields(): void
    {
        $agency = Agency::factory()->create([
            'name' => 'Old Name',
            'slug' => 'old-name',
            'base_currency' => 'USD',
            'timezone' => 'UTC',
        ]);

        $this->withFreshToken($this->tokenForRole(PlatformUser::ROLE_PLATFORM_ADMIN))
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", [
                'name' => 'New Name',
                'base_currency' => 'VND',
                'timezone' => 'Asia/Ho_Chi_Minh',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'New Name')
            ->assertJsonPath('data.slug', 'old-name')
            ->assertJsonPath('data.base_currency', 'VND')
            ->assertJsonPath('data.timezone', 'Asia/Ho_Chi_Minh')
            // The update response carries the deep detail shape.
            ->assertJsonStructure(['data' => ['owner', 'staff_members', 'brand', 'payment']]);

        $this->assertDatabaseHas('agencies', [
            'id' => $agency->id,
            'name' => 'New Name',
            'base_currency' => 'VND',
            'timezone' => 'Asia/Ho_Chi_Minh',
        ]);

        // Partial PATCH: one field at a time is fine.
        $this->withFreshToken($this->tokenForRole(PlatformUser::ROLE_SUPER_ADMIN))
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", ['name' => 'Renamed Again'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Renamed Again')
            ->assertJsonPath('data.base_currency', 'VND');
    }

    // The Platform Console path carries the same base_currency
    // lock as Workspace Settings: with financial history the change
    // is a 422 BASE_CURRENCY_LOCKED and nothing is applied, while
    // resubmitting the current currency still edits other fields.
    // (An agency without financial history changes freely — see
    // test_platform_admin_can_update_basic_fields.)
    public function test_base_currency_change_is_locked_by_financial_history(): void
    {
        $agency = Agency::factory()->create([
            'name' => 'Locked Currency Co',
            'base_currency' => 'USD',
            'timezone' => 'UTC',
        ]);
        $client = Client::factory()->create(['agency_id' => $agency->id]);
        Invoice::factory()->create(['agency_id' => $agency->id, 'client_id' => $client->id]);
        $token = $this->tokenForRole(PlatformUser::ROLE_PLATFORM_ADMIN);

        $this->withFreshToken($token)
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", [
                'name' => 'Should Not Apply',
                'base_currency' => 'EUR',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BASE_CURRENCY_LOCKED')
            ->assertJsonPath('error.details.field', 'base_currency');

        $this->assertDatabaseHas('agencies', [
            'id' => $agency->id,
            'name' => 'Locked Currency Co',
            'base_currency' => 'USD',
        ]);
        $this->assertDatabaseCount('platform_audit_logs', 0);

        $this->withFreshToken($token)
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", [
                'name' => 'Renamed Co',
                'base_currency' => 'USD',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Renamed Co')
            ->assertJsonPath('data.base_currency', 'USD');
    }

    public function test_customer_service_cannot_update_but_can_view(): void
    {
        $agency = Agency::factory()->create(['name' => 'Read Only Co']);
        $token = $this->tokenForRole(PlatformUser::ROLE_CUSTOMER_SERVICE);

        $this->withFreshToken($token)
            ->getJson("/api/v1/platform/agencies/{$agency->id}")
            ->assertOk();

        $this->withFreshToken($token)
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", ['name' => 'Nope'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'FORBIDDEN');

        $this->assertDatabaseHas('agencies', ['id' => $agency->id, 'name' => 'Read Only Co']);
    }

    public function test_update_validates_currency_and_timezone_like_workspace_settings(): void
    {
        $agency = Agency::factory()->create();
        $token = $this->tokenForRole(PlatformUser::ROLE_PLATFORM_ADMIN);

        // Lowercase / malformed currency and a non-IANA timezone are
        // rejected with the standard validation shape.
        $this->withFreshToken($token)
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", [
                'base_currency' => 'vnd',
                'timezone' => 'Mars/Olympus',
            ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['error' => ['details' => ['base_currency', 'timezone']]]);

        $this->assertDatabaseHas('agencies', [
            'id' => $agency->id,
            'base_currency' => $agency->base_currency,
            'timezone' => $agency->timezone,
        ]);
    }

    public function test_slug_is_immutable(): void
    {
        $agency = Agency::factory()->create(['slug' => 'fixed-slug']);
        $token = $this->tokenForRole(PlatformUser::ROLE_SUPER_ADMIN);

        // A different slug is refused outright (422), even alongside
        // otherwise valid fields; nothing is applied.
        $this->withFreshToken($token)
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", [
                'name' => 'Should Not Apply',
                'slug' => 'new-slug',
            ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['error' => ['details' => ['slug']]]);

        $this->assertDatabaseHas('agencies', [
            'id' => $agency->id,
            'slug' => 'fixed-slug',
        ]);
        $this->assertDatabaseMissing('agencies', ['name' => 'Should Not Apply']);

        // Resubmitting the current slug (a form echoing what it
        // loaded) is accepted and changes nothing about the slug.
        $this->withFreshToken($token)
            ->patchJson("/api/v1/platform/agencies/{$agency->id}", [
                'name' => 'Echo Slug Co',
                'slug' => 'fixed-slug',
            ])
            ->assertOk()
            ->assertJsonPath('data.slug', 'fixed-slug')
            ->assertJsonPath('data.name', 'Echo Slug Co');
    }

    public function test_unknown_and_soft_deleted_agencies_are_404(): void
    {
        $token = $this->tokenForRole(PlatformUser::ROLE_SUPER_ADMIN);
        $deleted = Agency::factory()->create();
        $deleted->delete();

        foreach ([999999, $deleted->id] as $agencyId) {
            $this->withFreshToken($token)
                ->getJson("/api/v1/platform/agencies/{$agencyId}")
                ->assertNotFound()
                ->assertJsonPath('error.code', 'NOT_FOUND');

            $this->withFreshToken($token)
                ->patchJson("/api/v1/platform/agencies/{$agencyId}", ['name' => 'Ghost'])
                ->assertNotFound()
                ->assertJsonPath('error.code', 'NOT_FOUND');
        }
    }

    public function test_detail_and_update_require_a_platform_token(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $agencyId = $owner->agency_id;

        // Guest.
        $this->getJson("/api/v1/platform/agencies/{$agencyId}")->assertUnauthorized();
        $this->patchJson("/api/v1/platform/agencies/{$agencyId}", ['name' => 'Nope'])
            ->assertUnauthorized();

        // Staff token (cross-surface isolation, DEC-040).
        $staffToken = $this->boundTokenFor($owner, 'app');
        $this->withFreshToken($staffToken)
            ->getJson("/api/v1/platform/agencies/{$agencyId}")
            ->assertUnauthorized();
        $this->withFreshToken($staffToken)
            ->patchJson("/api/v1/platform/agencies/{$agencyId}", ['name' => 'Nope'])
            ->assertUnauthorized();

        // Portal token (cross-surface isolation, DEC-040).
        $client = Client::factory()->create(['agency_id' => $agencyId]);
        $portalIdentity = $this->makePortalIdentity($agencyId, $client->id);
        $portalToken = $this->boundTokenFor($portalIdentity, 'portal');
        $this->withFreshToken($portalToken)
            ->getJson("/api/v1/platform/agencies/{$agencyId}")
            ->assertUnauthorized();
        $this->withFreshToken($portalToken)
            ->patchJson("/api/v1/platform/agencies/{$agencyId}", ['name' => 'Nope'])
            ->assertUnauthorized();
    }
}

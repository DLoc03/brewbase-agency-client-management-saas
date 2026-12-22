<?php

namespace Tests\Feature\Settings;

use App\Models\Agency;
use App\Models\Client;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * BE-017 Workspace Settings (docs/WORKSPACE_SETTINGS_CONTRACT.md,
 * DEC-034): general settings of the caller's own agency, the
 * payment QR lifecycle on the private disk, tenant isolation, and
 * the QR embedded in the invoice PDF.
 */
class WorkspaceSettingsTest extends TestCase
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

    private function asPortal(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user, 'portal'));
    }

    /** A real PNG (magic bytes + padding) of roughly $kb kilobytes. */
    private function pngFile(string $name = 'qr.png', int $kb = 10): UploadedFile
    {
        $content = "\x89PNG\r\n\x1a\n".str_repeat('x', $kb * 1024);

        return UploadedFile::fake()->createWithContent($name, $content);
    }

    public function test_owner_reads_settings_with_payment_details_and_qr_flag(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        Agency::findOrFail($owner->agency_id)->update([
            'bank_name' => 'Vietcombank',
            'bank_account_number' => '123456',
        ]);

        $this->as($owner)->getJson('/api/v1/agencies/current/settings')
            ->assertOk()
            ->assertJsonPath('data.name', Agency::findOrFail($owner->agency_id)->name)
            ->assertJsonPath('data.payment_details.bank_name', 'Vietcombank')
            ->assertJsonPath('data.payment_details.bank_account_number', '123456')
            ->assertJsonPath('data.payment_qr.present', false)
            ->assertJsonMissingPath('data.payment_qr_path');
    }

    public function test_any_staff_role_may_read_settings(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $member = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);

        $this->as($member)->getJson('/api/v1/agencies/current/settings')->assertOk();
    }

    public function test_owner_and_admin_can_update_general_settings(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $admin = $this->makeMembershipUser([Role::ADMIN], $owner->agency_id);

        $payload = ['name' => 'Renamed Agency', 'base_currency' => 'EUR', 'timezone' => 'Europe/Berlin'];

        $this->as($owner)->patchJson('/api/v1/agencies/current/settings', $payload)
            ->assertOk()
            ->assertJsonPath('data.name', 'Renamed Agency')
            ->assertJsonPath('data.base_currency', 'EUR')
            ->assertJsonPath('data.timezone', 'Europe/Berlin');

        $this->as($admin)->patchJson('/api/v1/agencies/current/settings', [
            'name' => 'Admin Rename', 'base_currency' => 'USD', 'timezone' => 'UTC',
        ])->assertOk();

        $agency = Agency::findOrFail($owner->agency_id);
        $this->assertSame('Admin Rename', $agency->name);
        $this->assertSame('UTC', $agency->timezone);
    }

    // Changing base_currency with financial history would only
    // relabel existing amounts: 422 BASE_CURRENCY_LOCKED, nothing
    // in the payload applied. Each kind of history locks on its
    // own — invoice, expense, snapshotted time entry — while hours
    // without a rate snapshot carry no amount and do not lock.
    public function test_base_currency_change_is_locked_by_financial_history(): void
    {
        $payload = ['name' => 'Renamed Agency', 'base_currency' => 'EUR', 'timezone' => 'Europe/Berlin'];

        // Invoice history.
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $invoice = Invoice::factory()->create(['agency_id' => $owner->agency_id, 'client_id' => $client->id]);
        $nameBefore = Agency::findOrFail($owner->agency_id)->name;

        $this->as($owner)->patchJson('/api/v1/agencies/current/settings', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BASE_CURRENCY_LOCKED')
            ->assertJsonPath('error.details.field', 'base_currency');
        $agency = Agency::findOrFail($owner->agency_id);
        $this->assertSame('USD', $agency->base_currency);
        $this->assertSame($nameBefore, $agency->name);

        // Resubmitting the current currency still edits the rest.
        $this->as($owner)->patchJson('/api/v1/agencies/current/settings', [
            'name' => 'Renamed Agency', 'base_currency' => 'USD', 'timezone' => 'Europe/Berlin',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Renamed Agency')
            ->assertJsonPath('data.base_currency', 'USD');

        // Even a soft-deleted invoice is financial history.
        $invoice->delete();
        $this->as($owner)->patchJson('/api/v1/agencies/current/settings', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BASE_CURRENCY_LOCKED');

        // Expense history.
        $expenseOwner = $this->makeMembershipUser([Role::OWNER]);
        $project = Project::factory()->create(['agency_id' => $expenseOwner->agency_id]);
        ProjectExpense::create([
            'agency_id' => $expenseOwner->agency_id,
            'project_id' => $project->id,
            'membership_id' => $expenseOwner->testMembership->id,
            'kind' => ProjectExpense::KIND_INTERNAL,
            'category' => 'hosting',
            'description' => 'Server',
            'amount' => 20,
            'currency' => 'USD',
            'converted_amount' => 20,
            'spent_on' => '2026-12-12',
        ]);
        $this->as($expenseOwner)->patchJson('/api/v1/agencies/current/settings', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BASE_CURRENCY_LOCKED');
        $this->assertSame('USD', Agency::findOrFail($expenseOwner->agency_id)->base_currency);

        // Snapshotted time history.
        $timeOwner = $this->makeMembershipUser([Role::OWNER]);
        $timeProject = Project::factory()->create(['agency_id' => $timeOwner->agency_id]);
        TimeEntry::factory()->create([
            'agency_id' => $timeOwner->agency_id,
            'membership_id' => $timeOwner->testMembership->id,
            'project_id' => $timeProject->id,
            'billable_rate_snapshot' => 100,
        ]);
        $this->as($timeOwner)->patchJson('/api/v1/agencies/current/settings', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BASE_CURRENCY_LOCKED');
        $this->assertSame('USD', Agency::findOrFail($timeOwner->agency_id)->base_currency);

        // Hours without any snapshot do not lock the currency.
        $plainOwner = $this->makeMembershipUser([Role::OWNER]);
        $plainProject = Project::factory()->create(['agency_id' => $plainOwner->agency_id]);
        TimeEntry::factory()->create([
            'agency_id' => $plainOwner->agency_id,
            'membership_id' => $plainOwner->testMembership->id,
            'project_id' => $plainProject->id,
            'cost_rate_snapshot' => null,
            'billable_rate_snapshot' => null,
        ]);
        $this->as($plainOwner)->patchJson('/api/v1/agencies/current/settings', $payload)
            ->assertOk()
            ->assertJsonPath('data.base_currency', 'EUR');
    }

    public function test_other_roles_cannot_update_settings_or_manage_qr(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);

        foreach ([Role::SALES_MANAGER, Role::PROJECT_MANAGER, Role::TEAM_MEMBER, Role::ACCOUNTANT] as $role) {
            $user = $this->makeMembershipUser([$role], $owner->agency_id);
            $payload = ['name' => 'Nope', 'base_currency' => 'USD', 'timezone' => 'UTC'];

            $this->as($user)->patchJson('/api/v1/agencies/current/settings', $payload)->assertForbidden();
            $this->as($user)->postJson('/api/v1/agencies/current/payment-qr', ['file' => $this->pngFile()])->assertForbidden();
            $this->as($user)->deleteJson('/api/v1/agencies/current/payment-qr')->assertForbidden();
        }
    }

    public function test_update_validation_errors_are_422(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);

        $this->as($owner)->patchJson('/api/v1/agencies/current/settings', [
            'name' => '', 'base_currency' => 'usd', 'timezone' => 'Not/AZone',
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $this->as($owner)->patchJson('/api/v1/agencies/current/settings', [
            'name' => 'Ok', 'base_currency' => 'USDD', 'timezone' => 'UTC',
        ])->assertStatus(422);
    }

    public function test_settings_are_scoped_to_the_tokens_own_agency(): void
    {
        $ownerA = $this->makeMembershipUser([Role::OWNER]);
        $ownerB = $this->makeMembershipUser([Role::OWNER]);
        $nameB = Agency::findOrFail($ownerB->agency_id)->name;

        $this->as($ownerA)->patchJson('/api/v1/agencies/current/settings', [
            'name' => 'Agency A Renamed', 'base_currency' => 'VND', 'timezone' => 'Asia/Ho_Chi_Minh',
        ])->assertOk();

        $this->assertSame($nameB, Agency::findOrFail($ownerB->agency_id)->name);
        $this->as($ownerB)->getJson('/api/v1/agencies/current/settings')
            ->assertOk()
            ->assertJsonPath('data.name', $nameB);
    }

    public function test_qr_lifecycle_upload_stream_replace_delete(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $disk = Storage::disk('local');

        // Upload.
        $this->as($owner)->postJson('/api/v1/agencies/current/payment-qr', ['file' => $this->pngFile()])
            ->assertOk()
            ->assertJsonPath('data.payment_qr.present', true);

        $agency = Agency::findOrFail($owner->agency_id);
        $firstPath = $agency->payment_qr_path;
        $this->assertNotNull($firstPath);
        $disk->assertExists($firstPath);

        $this->as($owner)->getJson('/api/v1/agencies/current/settings')
            ->assertJsonPath('data.payment_qr.present', true)
            ->assertJsonMissingPath('data.payment_qr_path');

        // Stream returns the image bytes with an image content type.
        $response = $this->as($owner)->get('/api/v1/agencies/current/payment-qr');
        $response->assertOk();
        $this->assertStringContainsString('image/png', $response->headers->get('content-type'));
        $this->assertStringStartsWith("\x89PNG", $response->streamedContent());

        // Replace: the old file is removed, the new one is served. A real JPEG
        // is supplied as raw bytes (not UploadedFile::fake()->image('*.jpg'))
        // because the repo Docker image builds GD without JPEG support.
        $jpeg = base64_decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==');
        $this->as($owner)->postJson('/api/v1/agencies/current/payment-qr', [
            'file' => UploadedFile::fake()->createWithContent('new-qr.jpg', $jpeg),
        ])->assertOk();

        $agency->refresh();
        $this->assertNotSame($firstPath, $agency->payment_qr_path);
        $disk->assertMissing($firstPath);
        $disk->assertExists($agency->payment_qr_path);

        // Delete: file and flag both gone, stream 404s.
        $this->as($owner)->deleteJson('/api/v1/agencies/current/payment-qr')
            ->assertOk()
            ->assertJsonPath('data.payment_qr.present', false);

        $disk->assertMissing($agency->payment_qr_path ?? 'gone');
        $this->assertNull($agency->refresh()->payment_qr_path);
        $this->as($owner)->get('/api/v1/agencies/current/payment-qr')->assertNotFound();
    }

    public function test_qr_upload_rejects_non_images_and_oversized_files(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);

        $this->as($owner)->postJson('/api/v1/agencies/current/payment-qr', [
            'file' => UploadedFile::fake()->createWithContent('evil.txt', 'not an image'),
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $this->as($owner)->postJson('/api/v1/agencies/current/payment-qr', [
            'file' => $this->pngFile('big.png', 6000),
        ])->assertStatus(422);

        $this->assertNull(Agency::findOrFail($owner->agency_id)->payment_qr_path);
    }

    public function test_qr_stream_is_isolated_per_agency(): void
    {
        $ownerA = $this->makeMembershipUser([Role::OWNER]);
        $ownerB = $this->makeMembershipUser([Role::OWNER]);

        $this->as($ownerB)->postJson('/api/v1/agencies/current/payment-qr', ['file' => $this->pngFile()])->assertOk();

        // Agency A has no QR of its own: its staff get a 404, never B's image.
        $this->as($ownerA)->get('/api/v1/agencies/current/payment-qr')->assertNotFound();
        $this->as($ownerA)->getJson('/api/v1/agencies/current/settings')
            ->assertJsonPath('data.payment_qr.present', false);
    }

    public function test_portal_streams_only_its_own_agencys_qr(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $portalUser = $this->makePortalIdentity($owner->agency_id, $client->id);

        $this->asPortal($portalUser)->get('/api/v1/portal/payment-qr')->assertNotFound();

        $this->as($owner)->postJson('/api/v1/agencies/current/payment-qr', ['file' => $this->pngFile()])->assertOk();

        $response = $this->asPortal($portalUser)->get('/api/v1/portal/payment-qr');
        $response->assertOk();
        $this->assertStringContainsString('image/png', $response->headers->get('content-type'));

        // A client of another agency never receives this agency's QR.
        $ownerB = $this->makeMembershipUser([Role::OWNER]);
        $clientB = Client::factory()->create(['agency_id' => $ownerB->agency_id]);
        $portalUserB = $this->makePortalIdentity($ownerB->agency_id, $clientB->id);
        $this->asPortal($portalUserB)->get('/api/v1/portal/payment-qr')->assertNotFound();
    }

    public function test_invoice_pdf_renders_with_and_without_qr(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $client = Client::factory()->create(['agency_id' => $owner->agency_id]);
        $invoice = Invoice::factory()->create([
            'agency_id' => $owner->agency_id,
            'client_id' => $client->id,
        ]);
        $invoice->items()->create([
            'description' => 'Work', 'quantity' => 1, 'unit_price' => 100, 'amount' => 100, 'sort_order' => 0,
        ]);

        $without = $this->as($owner)->get("/api/v1/invoices/{$invoice->id}/pdf");
        $without->assertOk();
        $this->assertStringStartsWith('%PDF', $without->getContent());

        $this->as($owner)->postJson('/api/v1/agencies/current/payment-qr', [
            'file' => UploadedFile::fake()->image('qr.png'),
        ])->assertOk();

        $with = $this->as($owner)->get("/api/v1/invoices/{$invoice->id}/pdf");
        $with->assertOk();
        $this->assertStringContainsString('application/pdf', $with->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF', $with->getContent());
        // The embedded image makes the document larger than the QR-less one.
        $this->assertGreaterThan(strlen($without->getContent()), strlen($with->getContent()));
    }
}

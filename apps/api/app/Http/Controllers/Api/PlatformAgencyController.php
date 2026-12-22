<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Api\Concerns\ComputesPlatformAgencyCounters;
use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\StoreAgencyRequest;
use App\Http\Requests\Platform\UpdateAgencyRequest;
use App\Http\Resources\PlatformAgencyDetailResource;
use App\Http\Resources\PlatformAgencyResource;
use App\Models\Agency;
use App\Models\Invoice;
use App\Models\Membership;
use App\Models\PersonalAccessToken;
use App\Models\PlatformUser;
use App\Models\Project;
use App\Models\Role;
use App\Models\User;
use App\Support\BaseCurrencyGuard;
use App\Support\PlatformAudit;
use App\Support\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;

/**
 * Platform Console agency management (BE-022, DEC-040;
 * docs/PLATFORM_CONTRACT.md). Every action runs behind the `platform`
 * guard, is gated by its `platform.agencies.*` permission in the
 * routes, and runs inside Tenant::bypass(): a platform account operates
 * across all tenants by design, and each query below is either on the
 * tenant root (agencies) or carries an explicit agency_id filter.
 */
class PlatformAgencyController extends Controller
{
    use ComputesPlatformAgencyCounters;

    public function index(Request $request): AnonymousResourceCollection
    {
        // Bypass reason: the console lists every agency on the
        // platform; there is no tenant to scope to.
        // Soft-deleted agencies stay in the list, flagged
        // `is_deleted` and sorted last (FIX-091): support must see
        // the deleted state explicitly, not infer it from member
        // counters. Detail/mutations still 404 for them.
        $agencies = Tenant::bypass(fn () => Agency::query()
            ->withTrashed()
            ->orderByRaw('deleted_at is not null')
            ->latest()
            ->paginate(min($request->integer('per_page', 15), 100)));

        $counters = $this->countersFor($agencies->getCollection()->pluck('id')->all());
        $agencies->getCollection()->each(function (Agency $agency) use ($counters) {
            $agency->counters = $counters[$agency->id];
        });

        return PlatformAgencyResource::collection($agencies);
    }

    public function show(int $agencyId): PlatformAgencyDetailResource
    {
        $agency = $this->findAgency($agencyId);
        $this->attachDetail($agency);

        return new PlatformAgencyDetailResource($agency);
    }

    /**
     * Edit the agency's basic information (BE-024, SA-2, DEC-040
     * D6): name, base_currency and timezone only, validated like
     * Workspace Settings by UpdateAgencyRequest; the slug is
     * immutable and brand/logo stay the agency's own assets.
     */
    public function update(UpdateAgencyRequest $request, int $agencyId): PlatformAgencyDetailResource
    {
        $agency = $this->findAgency($agencyId);

        $validated = $request->validated();

        // Same lock as Workspace Settings: with financial history
        // (invoices/expenses/snapshotted hours) a base_currency
        // change is a 422 BASE_CURRENCY_LOCKED before anything —
        // including the audit row — is written.
        BaseCurrencyGuard::guard($agency, $validated['base_currency'] ?? null);
        $changes = [];
        foreach ($validated as $field => $value) {
            if ($agency->{$field} !== $value) {
                $changes[$field] = ['from' => $agency->{$field}, 'to' => $value];
            }
        }

        DB::transaction(function () use ($agency, $validated, $changes, $request) {
            $agency->fill($validated)->save();

            // Audit (BE-025, SA-5): the changed fields with their
            // old/new values, in the same transaction as the edit.
            // Only the three editable fields can appear here, so no
            // secret can reach the log; PlatformAudit scrubs anyway.
            PlatformAudit::record(
                $request->user(),
                PlatformAudit::AGENCY_UPDATED,
                PlatformAudit::TARGET_AGENCY,
                $agency->id,
                $agency->slug,
                ['changes' => $changes],
                $request->ip(),
            );
        });

        Log::info('Agency updated from the Platform Console.', [
            'agency_id' => $agency->id,
            'platform_user_id' => $request->user()->id,
            'fields' => array_keys($request->validated()),
        ]);

        $this->attachDetail($agency);

        return new PlatformAgencyDetailResource($agency);
    }

    public function store(StoreAgencyRequest $request): JsonResponse
    {
        $validated = $request->validated();

        // Bypass reason: creating a brand-new tenant — no tenant
        // context can exist yet; the whole creation runs as one
        // transaction so a failure leaves no partial agency (D6).
        $agency = Tenant::bypass(fn () => DB::transaction(function () use ($validated, $request) {
            $agency = Agency::create([
                'name' => $validated['name'],
                'slug' => $validated['slug'],
                'base_currency' => $validated['base_currency'],
                'timezone' => $validated['timezone'],
            ]);

            $owner = User::create([
                'name' => $validated['owner']['name'],
                'email' => $validated['owner']['email'],
                'password' => Hash::make($validated['owner']['password']),
                'locale' => 'en',
                'is_active' => true,
            ]);

            $membership = Membership::create([
                'user_id' => $owner->id,
                'agency_id' => $agency->id,
                'kind' => Membership::KIND_STAFF,
                'is_active' => true,
            ]);
            $membership->roles()->attach(Role::where('key', Role::OWNER)->firstOrFail()->id);

            $agency->ownerSummary = [
                'user_id' => $owner->id,
                'membership_id' => $membership->id,
                'name' => $owner->name,
                'email' => $owner->email,
            ];

            // Audit (BE-025, SA-5): inside the creation transaction
            // so the trace commits with the agency. The Owner's
            // email is recorded for lookup; the password never is.
            PlatformAudit::record(
                $request->user(),
                PlatformAudit::AGENCY_CREATED,
                PlatformAudit::TARGET_AGENCY,
                $agency->id,
                $agency->slug,
                [
                    'name' => $agency->name,
                    'base_currency' => $agency->base_currency,
                    'timezone' => $agency->timezone,
                    'owner_email' => $owner->email,
                ],
                $request->ip(),
            );

            return $agency;
        }));

        Log::info('Agency created from the Platform Console.', [
            'agency_id' => $agency->id,
            'platform_user_id' => $request->user()->id,
        ]);

        $agency->counters = $this->countersFor([$agency->id])[$agency->id];

        return (new PlatformAgencyResource($agency))
            ->response()
            ->setStatusCode(201);
    }

    public function lock(Request $request, int $agencyId): PlatformAgencyResource
    {
        $agency = $this->findAgency($agencyId);

        DB::transaction(function () use ($agency, $request) {
            $agency->forceFill([
                'is_locked' => true,
                'locked_by' => $request->user()->id,
                'locked_at' => now(),
            ])->save();

            // Immediate revocation (D3): every token bound to this agency
            // — staff and Portal alike — is deleted, so live sessions die
            // with the lock instead of expiring on their own schedule.
            // The query is on the token table with an explicit agency_id
            // filter; tokens are never tenant-scoped models.
            PersonalAccessToken::where('agency_id', $agency->id)->delete();

            // Audit (BE-025, SA-5) in the same transaction as the lock.
            PlatformAudit::record(
                $request->user(),
                PlatformAudit::AGENCY_LOCKED,
                PlatformAudit::TARGET_AGENCY,
                $agency->id,
                $agency->slug,
                [],
                $request->ip(),
            );
        });

        Log::info('Agency locked from the Platform Console.', [
            'agency_id' => $agency->id,
            'platform_user_id' => $request->user()->id,
        ]);

        $agency->counters = $this->countersFor([$agency->id])[$agency->id];

        return new PlatformAgencyResource($agency);
    }

    public function unlock(Request $request, int $agencyId): PlatformAgencyResource
    {
        $agency = $this->findAgency($agencyId);

        // Old tokens are NOT restored (D3): users sign in again.
        DB::transaction(function () use ($agency, $request) {
            $agency->forceFill([
                'is_locked' => false,
                'locked_by' => null,
                'locked_at' => null,
            ])->save();

            // Audit (BE-025, SA-5) in the same transaction as the unlock.
            PlatformAudit::record(
                $request->user(),
                PlatformAudit::AGENCY_UNLOCKED,
                PlatformAudit::TARGET_AGENCY,
                $agency->id,
                $agency->slug,
                [],
                $request->ip(),
            );
        });

        Log::info('Agency unlocked from the Platform Console.', [
            'agency_id' => $agency->id,
            'platform_user_id' => $request->user()->id,
        ]);

        $agency->counters = $this->countersFor([$agency->id])[$agency->id];

        return new PlatformAgencyResource($agency);
    }

    /**
     * Soft-delete an agency (BE-026, SA-3, DEC-040 D3): destructive,
     * so the route permission `platform.agencies.delete` belongs to
     * Super Admin only. Two preconditions guard the action — the
     * agency must already be locked (the lock has revoked every
     * agency token, so nobody is inside when it disappears) and the
     * request body must repeat the agency slug exactly (the console
     * asks the operator to type it). The delete is soft: child data
     * stays in the database, there is no restore through the UI in
     * this slice, and the slug stays taken (the unique index and the
     * creation validation both count soft-deleted rows).
     */
    public function destroy(Request $request, int $agencyId): JsonResponse
    {
        $agency = $this->findAgency($agencyId);

        if (! $agency->is_locked) {
            throw new ApiException('AGENCY_DELETE_REQUIRES_LOCK', 422);
        }

        if ($request->input('slug') !== $agency->slug) {
            throw new ApiException('AGENCY_DELETE_SLUG_MISMATCH', 422, ['field' => 'slug']);
        }

        DB::transaction(function () use ($agency, $request) {
            // Belt and braces: the lock already revoked every agency
            // token, but delete again so no token can outlive the
            // agency even if one was minted between lock and delete.
            // Explicit agency_id filter on the token table, as in lock().
            PersonalAccessToken::where('agency_id', $agency->id)->delete();

            $agency->delete();

            // Audit (BE-025, SA-5) in the same transaction: name/slug
            // snapshot only, no secret can appear here.
            PlatformAudit::record(
                $request->user(),
                PlatformAudit::AGENCY_DELETED,
                PlatformAudit::TARGET_AGENCY,
                $agency->id,
                $agency->slug,
                ['name' => $agency->name],
                $request->ip(),
            );
        });

        Log::info('Agency soft-deleted from the Platform Console.', [
            'agency_id' => $agency->id,
            'platform_user_id' => $request->user()->id,
        ]);

        return response()->json(['data' => ['deleted' => true, 'id' => $agency->id]]);
    }

    /**
     * Gather the deep-detail sections (BE-024, SA-2) onto the agency
     * model for PlatformAgencyDetailResource: counters, the current
     * Owner, staff and client memberships, the five most recent
     * projects and invoices (safe display fields only), and the
     * platform account that locked the agency, resolved to a name.
     */
    private function attachDetail(Agency $agency): void
    {
        $agency->counters = $this->countersFor([$agency->id])[$agency->id];

        // Bypass reason: the console inspects one agency across the
        // tenant boundary by design; every query below carries an
        // explicit agency_id filter for exactly this agency, and
        // only summary fields leave through the detail resource.
        Tenant::bypass(function () use ($agency) {
            $memberships = Membership::query()
                ->where('agency_id', $agency->id)
                ->with(['user:id,name,email,last_login_at', 'roles:id,key', 'client:id,name'])
                ->get();

            $staff = $memberships->where('kind', Membership::KIND_STAFF)
                ->sortBy([
                    // Owner first, then active seats, then by name.
                    fn (Membership $m) => $m->isOwner() ? 0 : 1,
                    fn (Membership $m) => $m->is_active ? 0 : 1,
                    fn (Membership $m) => $m->user?->name ?? '',
                ])
                ->values();

            $owner = $staff->first(fn (Membership $m) => $m->isOwner());

            $agency->detailOwner = $owner === null ? null : [
                'user_id' => $owner->user_id,
                'membership_id' => $owner->id,
                'name' => $owner->user?->name,
                'email' => $owner->user?->email,
                'is_active' => (bool) $owner->is_active,
            ];
            $agency->detailStaffMembers = $staff;
            $agency->detailClientMemberships = $memberships
                ->where('kind', Membership::KIND_CLIENT)
                ->sortBy([
                    fn (Membership $m) => $m->is_active ? 0 : 1,
                    fn (Membership $m) => $m->user?->name ?? '',
                ])
                ->values();
            $agency->detailRecentProjects = Project::query()
                ->where('agency_id', $agency->id)
                ->with('client:id,name')
                ->latest()
                ->limit(5)
                ->get();
            $agency->detailRecentInvoices = Invoice::query()
                ->where('agency_id', $agency->id)
                ->with('client:id,name')
                ->latest()
                ->limit(5)
                ->get();
        });

        $agency->detailLockedByUser = $agency->locked_by === null
            ? null
            : PlatformUser::find($agency->locked_by);
    }

    private function findAgency(int $agencyId): Agency
    {
        // Bypass reason: the console addresses agencies by id across
        // the whole platform; agencies are the tenant root and are
        // not themselves tenant-scoped.
        $agency = Tenant::bypass(fn () => Agency::find($agencyId));

        if (! $agency) {
            throw new ApiException('NOT_FOUND', 404);
        }

        return $agency;
    }
}

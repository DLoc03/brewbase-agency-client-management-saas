<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\Membership;
use App\Models\MembershipRateHistory;
use App\Support\CapacityCalendar;
use App\Support\Tenant;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Member hourly rates + weekly capacity settings (BE-029, DEC-041
 * RC-2). PO ruling: cost rate is Owner-only this round — both
 * endpoints sit behind time.rates.* permissions that no non-Owner
 * role holds, and rates are serialized nowhere else. Billable rate
 * travels with the same permission for simplicity and safety.
 * Rates are hourly, in the agency base currency.
 */
class MemberRateController extends Controller
{
    public function index(): JsonResponse
    {
        $agency = Agency::find(Tenant::id());

        $memberships = Membership::query()
            ->where('kind', Membership::KIND_STAFF)
            ->where('is_active', true)
            ->with(['user', 'roles'])
            ->get()
            ->sortBy(fn (Membership $m) => $m->user->name)
            ->values();
        $schedules = CapacityCalendar::schedulesFor($memberships);
        $rows = $memberships
            ->map(fn (Membership $m) => $this->present($m, $schedules))
            ->values();

        return response()->json([
            'data' => $rows,
            'currency' => $agency->base_currency,
        ]);
    }

    public function update(Request $request, Membership $membership): JsonResponse
    {
        // Route-model binding already tenant-scopes the membership;
        // client memberships have no rates.
        abort_unless($membership->kind === Membership::KIND_STAFF, 404);

        $data = $request->validate([
            'cost_rate' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'billable_rate' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'weekly_capacity_minutes' => ['sometimes', 'integer', 'min:0', 'max:10080'],
            // RC-5a (BE-032): when the new rates take effect in the
            // rate history; defaults to today in the agency timezone.
            'effective_from' => ['sometimes', 'date'],
        ]);

        $effectiveFrom = $data['effective_from'] ?? null;
        unset($data['effective_from']);

        DB::transaction(function () use ($request, $membership, $data, $effectiveFrom) {
            // Lock the membership row so two rate edits cannot race
            // the history overlap check below.
            $locked = Membership::query()->lockForUpdate()->findOrFail($membership->id);

            $ratesTouched = array_key_exists('cost_rate', $data)
                || array_key_exists('billable_rate', $data);
            $newCost = array_key_exists('cost_rate', $data) ? $data['cost_rate'] : $locked->cost_rate;
            $newBillable = array_key_exists('billable_rate', $data) ? $data['billable_rate'] : $locked->billable_rate;
            $ratesChanged = $ratesTouched
                && ($this->rateValue($newCost) !== $this->rateValue($locked->cost_rate)
                    || $this->rateValue($newBillable) !== $this->rateValue($locked->billable_rate));

            if ($ratesChanged) {
                $this->recordRateHistory($request, $locked, $newCost, $newBillable, $effectiveFrom);
            }

            $locked->fill($data)->save();
            $membership->setRawAttributes($locked->getAttributes());
        });

        return response()->json([
            'data' => $this->present($membership->load(['user', 'roles'])),
        ]);
    }

    /**
     * Write the effective-dated history for a rate change (BE-032):
     * close the open period the day before the new one starts and
     * open a new period, unless both rates were cleared (close
     * only). The new period runs to infinity, so it must not reach
     * back into any closed period, and it must start after the open
     * period began — otherwise the periods would overlap and
     * Historical backfill could not pick a rate unambiguously.
     */
    private function recordRateHistory(
        Request $request,
        Membership $membership,
        mixed $newCost,
        mixed $newBillable,
        ?string $effectiveFrom,
    ): void {
        $agency = Agency::find(Tenant::id());
        $from = $effectiveFrom !== null
            ? CarbonImmutable::parse($effectiveFrom)->startOfDay()
            : CarbonImmutable::now($agency->timezone ?? 'UTC')->startOfDay();

        $periods = MembershipRateHistory::query()
            ->where('membership_id', $membership->id)
            ->lockForUpdate()
            ->get();

        foreach ($periods as $period) {
            $periodEnd = $period->effective_to?->toDateString();
            // A closed period ending on/after the new start would
            // overlap the new open-ended period.
            if ($periodEnd !== null && $periodEnd >= $from->toDateString()) {
                throw new ApiException('BACKFILL_RATE_OVERLAP');
            }
            // The open period is closed at from-1; it must have
            // started before that or the close would invert it.
            // Starting exactly when the open period started is a
            // same-day correction, handled below by rewriting that
            // period in place instead of closing it.
            if ($periodEnd === null && $period->effective_from->toDateString() > $from->toDateString()) {
                throw new ApiException('BACKFILL_RATE_OVERLAP');
            }
        }

        $sameDay = $periods->first(fn (MembershipRateHistory $p) => $p->effective_to === null
            && $p->effective_from->toDateString() === $from->toDateString());

        if ($sameDay !== null) {
            if ($newCost === null && $newBillable === null) {
                $sameDay->delete();
            } else {
                $sameDay->fill([
                    'cost_rate' => $newCost,
                    'billable_rate' => $newBillable,
                    'created_by' => $request->user()->id,
                ])->save();
            }

            return;
        }

        foreach ($periods as $period) {
            if ($period->effective_to === null) {
                $period->effective_to = $from->subDay()->toDateString();
                $period->save();
            }
        }

        if ($newCost !== null || $newBillable !== null) {
            MembershipRateHistory::create([
                'membership_id' => $membership->id,
                'cost_rate' => $newCost,
                'billable_rate' => $newBillable,
                'effective_from' => $from->toDateString(),
                'effective_to' => null,
                'created_by' => $request->user()->id,
            ]);
        }
    }

    private function rateValue(mixed $rate): ?float
    {
        return $rate === null ? null : round((float) $rate, 2);
    }

    private function present(Membership $membership, ?array $schedules = null): array
    {
        // Lat 4: weekly capacity shown here is the effective work
        // schedule total (member override, else agency default);
        // editing it rewrites the override as a Mon-Fri spread.
        // Null when no schedule exists — incomplete, not zero.
        ['schedule' => $schedule, 'source' => $source] =
            CapacityCalendar::scheduleOf($membership, $schedules);

        return [
            'membership_id' => $membership->id,
            'user_id' => $membership->user_id,
            'name' => $membership->user->name,
            'email' => $membership->user->email,
            'roles' => $membership->roleKeys(),
            'cost_rate' => $membership->cost_rate !== null ? (float) $membership->cost_rate : null,
            'billable_rate' => $membership->billable_rate !== null ? (float) $membership->billable_rate : null,
            'weekly_capacity_minutes' => $schedule?->weeklyMinutes(),
            'schedule_source' => $source,
        ];
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Membership;
use App\Models\Role;
use App\Models\WorkSchedule;
use App\Support\CapacityCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Lat 4 (BI-104, DEC-045) work schedules: one agency default plus
 * optional per-member overrides. Owner/Admin manage schedules
 * (leave.manage); PM reads the whole team; everyone else reads
 * the agency default and their own effective schedule. Removing
 * the agency default leaves members without an override with
 * incomplete (null) capacity, reported as such everywhere.
 */
class WorkScheduleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $seesAll = $user->hasAnyRole([Role::OWNER, Role::ADMIN, Role::PROJECT_MANAGER]);
        $memberships = Membership::query()
            ->where('kind', Membership::KIND_STAFF)
            ->where('is_active', true)
            ->with(['user:id,name,email', 'roles'])
            ->when(! $seesAll,
                fn ($q) => $q->whereKey($user->currentMembership()->id))
            ->get()
            ->sortBy(fn (Membership $m) => $m->user->name)
            ->values();
        $schedules = CapacityCalendar::schedulesFor($memberships);

        return response()->json(['data' => [
            'agency_schedule' => $schedules['default']
                ? $this->present($schedules['default']) : null,
            'members' => $memberships->map(function (Membership $m) use ($schedules) {
                ['schedule' => $schedule, 'source' => $source] =
                    CapacityCalendar::scheduleOf($m, $schedules);

                return [
                    'membership_id' => $m->id,
                    'user_id' => $m->user_id,
                    'name' => $m->user->name,
                    'email' => $m->user->email,
                    'roles' => $m->roleKeys(),
                    'source' => $source,
                    'has_override' => $source === 'member',
                    'weekday_minutes' => $schedule?->weekMap(),
                    'weekly_minutes' => $schedule?->weeklyMinutes(),
                ];
            })->values()->all(),
            'can_manage' => $user->currentMembership()
                ?->hasPermission('leave.manage') ?? false,
            'own_membership_id' => $user->currentMembership()->id,
        ]]);
    }

    public function updateAgency(Request $request): JsonResponse
    {
        $week = $this->validateWeek($request);
        $schedule = CapacityCalendar::saveAgencySchedule(
            $week, $request->user()->currentMembership()->id
        );

        return response()->json(['data' => $this->present($schedule)]);
    }

    public function destroyAgency(): JsonResponse
    {
        WorkSchedule::query()->whereNull('membership_id')->delete();

        return response()->json(['data' => ['agency_schedule' => null]]);
    }

    public function updateMember(Request $request, Membership $membership): JsonResponse
    {
        if ($membership->kind !== Membership::KIND_STAFF) {
            abort(404);
        }
        $week = $this->validateWeek($request);
        $schedule = CapacityCalendar::saveMemberSchedule(
            $membership, $week, $request->user()->currentMembership()->id
        );

        return response()->json(['data' => array_merge($this->present($schedule), [
            'membership_id' => $membership->id,
            'source' => 'member',
        ])]);
    }

    public function destroyMember(Membership $membership): JsonResponse
    {
        if ($membership->kind !== Membership::KIND_STAFF) {
            abort(404);
        }
        CapacityCalendar::deleteMemberSchedule($membership);
        ['schedule' => $schedule, 'source' => $source] =
            CapacityCalendar::scheduleOf($membership);

        return response()->json(['data' => [
            'membership_id' => $membership->id,
            'source' => $source,
            'weekday_minutes' => $schedule?->weekMap(),
            'weekly_minutes' => $schedule?->weeklyMinutes(),
        ]]);
    }

    private function present(WorkSchedule $schedule): array
    {
        return [
            'id' => $schedule->id,
            'membership_id' => $schedule->membership_id,
            'weekday_minutes' => $schedule->weekMap(),
            'weekly_minutes' => $schedule->weeklyMinutes(),
        ];
    }

    private function validateWeek(Request $request): array
    {
        $data = $request->validate([
            'weekday_minutes' => ['required', 'array'],
            'weekday_minutes.*' => ['integer', 'min:0', 'max:1440'],
        ]);

        return CapacityCalendar::normalizeWeek($data['weekday_minutes']);
    }
}

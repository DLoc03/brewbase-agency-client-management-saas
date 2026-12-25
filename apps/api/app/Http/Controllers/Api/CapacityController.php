<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\Membership;
use App\Models\Role;
use App\Models\Task;
use App\Models\TimeEntry;
use App\Support\CapacityCalendar;
use App\Support\Tenant;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Weekly capacity (BE-029, DEC-041 RC-2; Lat 4 BI-104 real
 * capacity): per staff member, the week's scheduled minutes from
 * the work schedule (member override, else agency default) minus
 * holidays and confirmed leave plus confirmed make-up work,
 * against minutes already logged plus remaining estimate on open
 * assigned tasks. Example: 40h scheduled, 8h confirmed leave,
 * 30h committed = 30/32 = 93.8%. Missing schedule reads as null
 * capacity with capacity_complete=false and status "unknown" —
 * never as zero. The week runs Monday–Sunday in the agency
 * timezone; `?week=YYYY-MM-DD` picks any day inside the wanted
 * week. Scope matches workload: Owner/Admin/PM see the whole
 * team, everyone else only their own row. No rate or money field
 * is present here.
 */
class CapacityController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'week' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $agency = Agency::find(Tenant::id());
        $timezone = $agency->timezone ?? 'UTC';

        $anchor = $request->filled('week')
            ? CarbonImmutable::parse($request->string('week'), $timezone)
            : CarbonImmutable::now($timezone);
        $weekStart = $anchor->startOfWeek(CarbonImmutable::MONDAY)->startOfDay();
        $weekEnd = $weekStart->addDays(7);

        $memberships = Membership::query()
            ->where('kind', Membership::KIND_STAFF)
            ->where('is_active', true)
            ->with(['user', 'roles'])
            ->when(! $request->user()->hasAnyRole([Role::OWNER, Role::ADMIN, Role::PROJECT_MANAGER]),
                fn ($q) => $q->whereKey($request->user()->currentMembership()->id))
            ->get()
            ->sortBy(fn (Membership $m) => $m->user->name)
            ->values();

        // Logged minutes inside the agency-local week, compared in
        // UTC because started_at is stored in UTC.
        $logged = TimeEntry::query()
            ->whereIn('membership_id', $memberships->pluck('id'))
            ->where('started_at', '>=', $weekStart->utc())
            ->where('started_at', '<', $weekEnd->utc())
            ->groupBy('membership_id')
            ->selectRaw('membership_id, SUM(duration_minutes) as minutes')
            ->pluck('minutes', 'membership_id');

        $figures = CapacityCalendar::figuresForMany(
            $memberships,
            Carbon::parse($weekStart->toDateString(), $timezone),
            Carbon::parse($weekEnd->subDay()->toDateString(), $timezone),
        );

        $rows = $memberships->map(function (Membership $membership) use ($logged, $figures) {
            $figure = $figures[$membership->id];
            $capacity = $figure['capacity_minutes'];
            $loggedMinutes = (int) ($logged[$membership->id] ?? 0);
            $remaining = $this->remainingEstimateMinutes($membership->user_id);
            $committed = $loggedMinutes + $remaining;
            $ratio = $capacity === null ? null
                : ($capacity > 0 ? $committed / $capacity
                    : ($committed > 0 ? 2.0 : 0.0));

            return array_merge([
                'membership_id' => $membership->id,
                'user_id' => $membership->user_id,
                'name' => $membership->user->name,
                'email' => $membership->user->email,
                'roles' => $membership->roleKeys(),
                // Real capacity of this week; null when the
                // schedule is missing (incomplete, not zero).
                'weekly_capacity_minutes' => $capacity,
                'logged_minutes' => $loggedMinutes,
                'remaining_estimate_minutes' => $remaining,
                'committed_minutes' => $committed,
                'utilization_percent' => $capacity !== null && $capacity > 0
                    ? CapacityCalendar::percent($committed, $capacity)
                    : null,
                'status' => $ratio === null ? 'unknown'
                    : ($ratio > 1.0 ? 'overloaded'
                        : ($ratio >= 0.8 ? 'busy' : 'available')),
            ], $figure);
        })->values();

        return response()->json([
            'data' => $rows,
            'week' => [
                'start' => $weekStart->toDateString(),
                'end' => $weekEnd->subDay()->toDateString(),
                'timezone' => $timezone,
            ],
        ]);
    }

    /**
     * Estimate still ahead on open tasks assigned to the user:
     * per task max(estimate - logged on that task, 0); tasks with
     * no estimate contribute nothing.
     */
    private function remainingEstimateMinutes(int $userId): int
    {
        $tasks = Task::query()
            ->where('assignee_id', $userId)
            ->where('status', '!=', Task::STATUS_DONE)
            ->whereNotNull('estimated_minutes')
            ->withSum('timeEntries as logged_minutes', 'duration_minutes')
            ->get();

        return (int) $tasks->sum(
            fn (Task $task) => max($task->estimated_minutes - (int) $task->logged_minutes, 0)
        );
    }
}

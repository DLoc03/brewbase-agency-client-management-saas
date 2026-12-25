<?php

namespace App\Support;

use App\Models\Holiday;
use App\Models\LeaveRecord;
use App\Models\Membership;
use App\Models\WorkSchedule;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Lat 4 (BI-104, DEC-045) real-capacity engine. One code path
 * feeds the weekly capacity screen, BI-2 people/teams/trend,
 * drill-down and CSV so they can never disagree.
 *
 * Capacity of a period = scheduled minutes (member override, else
 * agency default schedule) - holiday minutes - confirmed leave
 * minutes + confirmed make-up minutes.
 *
 * Priority rules per day, so capacity never goes negative and
 * overlaps never double-deduct:
 * 1. Holiday first: overlapping holidays deduct once (the largest
 *    request that day), capped at the day's scheduled minutes.
 *    Leave on a holiday therefore deducts nothing extra.
 * 2. Confirmed annual/unpaid leave next, allocated in record
 *    order and capped at what remains of the scheduled day.
 * 3. Confirmed make-up work adds on top, including on holidays,
 *    leave days and non-working days.
 * Pending/rejected/cancelled leave never deducts; pending
 * minutes are reported apart. With no schedule at all (no member
 * override and no agency default) capacity is null with
 * capacity_complete=false — missing data is never read as zero.
 * A schedule of all zeros is a real zero and stays complete.
 */
class CapacityCalendar
{
    /** Guards the weekly_capacity_minutes mirror against loops. */
    public static bool $syncing = false;

    /** One-decimal percent; whole numbers stay integers (80, 93.8). */
    public static function percent(int $part, int $whole): int|float
    {
        $percent = round($part * 100 / $whole, 1);

        return floor($percent) === $percent ? (int) $percent : $percent;
    }

    /** Spread a weekly total over Mon-Fri (remainder on Monday). */
    public static function spreadWeek(int $total): array
    {
        $total = max(0, $total);
        $perDay = intdiv($total, 5);

        return [1 => $perDay + ($total - $perDay * 5), 2 => $perDay,
            3 => $perDay, 4 => $perDay, 5 => $perDay, 6 => 0, 7 => 0];
    }

    /** Normalize any weekday map to ISO 1..7 minutes, 0..1440. */
    public static function normalizeWeek(array $week): array
    {
        $map = [];
        foreach (range(1, 7) as $day) {
            $map[$day] = max(0, min(1440, (int) ($week[$day] ?? $week[(string) $day] ?? 0)));
        }

        return $map;
    }

    public static function agencySchedule(): ?WorkSchedule
    {
        return WorkSchedule::query()->whereNull('membership_id')->first();
    }

    /**
     * Schedules for a set of memberships, loaded once.
     *
     * @return array{default: ?WorkSchedule, overrides: Collection}
     */
    public static function schedulesFor(Collection $memberships): array
    {
        $rows = WorkSchedule::query()
            ->where(fn ($q) => $q->whereNull('membership_id')
                ->orWhereIn('membership_id', $memberships->pluck('id')))
            ->get();

        return [
            'default' => $rows->firstWhere('membership_id', null),
            'overrides' => $rows->whereNotNull('membership_id')->keyBy('membership_id'),
        ];
    }

    /** Effective schedule + source for one membership. */
    public static function scheduleOf(Membership $membership, ?array $schedules = null): array
    {
        $schedules ??= self::schedulesFor(collect([$membership]));
        $override = $schedules['overrides']->get($membership->id);
        if ($override) {
            return ['schedule' => $override, 'source' => 'member'];
        }
        if ($schedules['default']) {
            return ['schedule' => $schedules['default'], 'source' => 'agency'];
        }

        return ['schedule' => null, 'source' => 'missing'];
    }

    /**
     * Capacity figures for many memberships over [from, to]
     * agency-local dates, keyed by membership id. Holidays and
     * leave are loaded once for the whole set.
     */
    public static function figuresForMany(Collection $memberships, Carbon $from, Carbon $to): array
    {
        $schedules = self::schedulesFor($memberships);
        $holidays = Holiday::query()
            ->where('status', Holiday::STATUS_ACTIVE)
            ->where('starts_on', '<=', $to->toDateString())
            ->where('ends_on', '>=', $from->toDateString())
            ->orderBy('id')->get();
        $leave = LeaveRecord::query()
            ->whereIn('membership_id', $memberships->pluck('id'))
            ->whereIn('status', [LeaveRecord::STATUS_CONFIRMED, LeaveRecord::STATUS_PENDING])
            ->where('starts_on', '<=', $to->toDateString())
            ->where('ends_on', '>=', $from->toDateString())
            ->orderBy('id')->get()
            ->groupBy('membership_id');

        $figures = [];
        foreach ($memberships as $membership) {
            $figures[$membership->id] = self::compute(
                $membership, $from, $to, $schedules, $holidays,
                $leave->get($membership->id, collect()),
            );
        }

        return $figures;
    }

    public static function figures(Membership $membership, Carbon $from, Carbon $to): array
    {
        return self::figuresForMany(collect([$membership]), $from, $to)[$membership->id];
    }

    private static function compute(
        Membership $membership, Carbon $from, Carbon $to,
        array $schedules, Collection $holidays, Collection $leave,
    ): array {
        ['schedule' => $schedule, 'source' => $source] =
            self::scheduleOf($membership, $schedules);
        $confirmed = $leave->where('status', LeaveRecord::STATUS_CONFIRMED);
        $pending = $leave->where('status', LeaveRecord::STATUS_PENDING)
            ->where('type', '!=', LeaveRecord::TYPE_MAKEUP);

        if (! $schedule) {
            // Make-up minutes are still known; everything derived
            // from the schedule is unknown, not zero.
            return [
                'schedule_source' => 'missing',
                'weekly_scheduled_minutes' => null,
                'scheduled_minutes' => null,
                'holiday_minutes' => null,
                'leave_minutes' => null,
                'annual_leave_minutes' => null,
                'unpaid_leave_minutes' => null,
                'makeup_minutes' => self::makeupMinutes($confirmed, $from, $to),
                'capacity_minutes' => null,
                'capacity_complete' => false,
                'incomplete_reasons' => ['missing_schedule'],
                'pending_leave_minutes' => self::pendingMinutes($pending, $from, $to, null),
                'pending_leave_records' => $pending->count(),
                'has_pending_leave' => $pending->isNotEmpty(),
            ];
        }

        $week = $schedule->weekMap();
        $scheduled = $holidayMinutes = $leaveMinutes = 0;
        $annual = $unpaid = $makeup = 0;
        for ($day = $from->copy()->startOfDay(); $day->lte($to); $day->addDay()) {
            $base = $week[$day->isoWeekday()];
            $scheduled += $base;

            $holiday = self::holidayDeduction($holidays, $day, $base);
            $holidayMinutes += $holiday;
            $remaining = $base - $holiday;

            foreach ($confirmed->where('type', '!=', LeaveRecord::TYPE_MAKEUP) as $record) {
                if (! self::covers($record, $day) || $remaining <= 0) {
                    continue;
                }
                $allocated = min($record->minutes_per_day ?? $base, $remaining);
                $remaining -= $allocated;
                $leaveMinutes += $allocated;
                if ($record->type === LeaveRecord::TYPE_ANNUAL) {
                    $annual += $allocated;
                } else {
                    $unpaid += $allocated;
                }
            }

            $makeup += $confirmed->where('type', LeaveRecord::TYPE_MAKEUP)
                ->filter(fn (LeaveRecord $r) => self::covers($r, $day))
                ->sum('minutes_per_day');
        }

        return [
            'schedule_source' => $source,
            'weekly_scheduled_minutes' => $schedule->weeklyMinutes(),
            'scheduled_minutes' => $scheduled,
            'holiday_minutes' => $holidayMinutes,
            'leave_minutes' => $leaveMinutes,
            'annual_leave_minutes' => $annual,
            'unpaid_leave_minutes' => $unpaid,
            'makeup_minutes' => (int) $makeup,
            'capacity_minutes' => $scheduled - $holidayMinutes - $leaveMinutes + (int) $makeup,
            'capacity_complete' => true,
            'incomplete_reasons' => [],
            'pending_leave_minutes' => self::pendingMinutes($pending, $from, $to, $week),
            'pending_leave_records' => $pending->count(),
            'has_pending_leave' => $pending->isNotEmpty(),
        ];
    }

    /**
     * Source records behind one member's capacity in a period,
     * with the minutes each record effectively moved after the
     * priority caps. Confirmed totals reconcile with figures();
     * pending leave is listed with effective 0.
     */
    public static function drillRows(Membership $membership, Carbon $from, Carbon $to): array
    {
        ['schedule' => $schedule] = self::scheduleOf($membership);
        $week = $schedule?->weekMap();
        $holidays = Holiday::query()
            ->where('status', Holiday::STATUS_ACTIVE)
            ->where('starts_on', '<=', $to->toDateString())
            ->where('ends_on', '>=', $from->toDateString())
            ->orderBy('id')->get();
        $leave = LeaveRecord::query()
            ->where('membership_id', $membership->id)
            ->whereIn('status', [LeaveRecord::STATUS_CONFIRMED, LeaveRecord::STATUS_PENDING])
            ->where('starts_on', '<=', $to->toDateString())
            ->where('ends_on', '>=', $from->toDateString())
            ->orderBy('id')->get();

        $effective = [];
        if ($week !== null) {
            for ($day = $from->copy()->startOfDay(); $day->lte($to); $day->addDay()) {
                $base = $week[$day->isoWeekday()];
                $winner = null;
                $winnerMinutes = 0;
                foreach ($holidays as $holiday) {
                    if (! self::covers($holiday, $day)) {
                        continue;
                    }
                    $request = min($holiday->minutes_per_day ?? $base, $base);
                    if ($request > $winnerMinutes) {
                        $winner = $holiday;
                        $winnerMinutes = $request;
                    }
                }
                if ($winner) {
                    $key = 'holiday:'.$winner->id;
                    $effective[$key] = ($effective[$key] ?? 0) + $winnerMinutes;
                }
                $remaining = $base - $winnerMinutes;
                foreach ($leave->where('status', LeaveRecord::STATUS_CONFIRMED)
                    ->where('type', '!=', LeaveRecord::TYPE_MAKEUP) as $record) {
                    if (! self::covers($record, $day) || $remaining <= 0) {
                        continue;
                    }
                    $allocated = min($record->minutes_per_day ?? $base, $remaining);
                    $remaining -= $allocated;
                    $key = 'leave:'.$record->id;
                    $effective[$key] = ($effective[$key] ?? 0) + $allocated;
                }
            }
        }

        $rows = [];
        foreach ($holidays as $holiday) {
            $rows[] = [
                'kind' => 'holiday',
                'id' => $holiday->id,
                'type' => 'holiday',
                'name' => $holiday->name,
                'starts_on' => $holiday->starts_on->toDateString(),
                'ends_on' => $holiday->ends_on->toDateString(),
                'minutes_per_day' => $holiday->minutes_per_day,
                'status' => $holiday->status,
                'effective_minutes' => -($effective['holiday:'.$holiday->id] ?? 0),
            ];
        }
        foreach ($leave as $record) {
            $makeup = $record->isMakeup()
                && $record->status === LeaveRecord::STATUS_CONFIRMED
                ? self::overlapDays($record, $from, $to) * (int) $record->minutes_per_day
                : 0;
            $rows[] = [
                'kind' => 'leave',
                'id' => $record->id,
                'type' => $record->type,
                'name' => null,
                'starts_on' => $record->starts_on->toDateString(),
                'ends_on' => $record->ends_on->toDateString(),
                'minutes_per_day' => $record->minutes_per_day,
                'status' => $record->status,
                'effective_minutes' => $record->isMakeup()
                    ? $makeup
                    : -($effective['leave:'.$record->id] ?? 0),
            ];
        }
        usort($rows, fn ($a, $b) => [$a['starts_on'], $a['kind'], $a['id']]
            <=> [$b['starts_on'], $b['kind'], $b['id']]);

        return $rows;
    }

    /** Save/replace the agency default schedule. */
    public static function saveAgencySchedule(array $week, ?int $actorMembershipId): WorkSchedule
    {
        return WorkSchedule::updateOrCreate(
            ['membership_key' => 0],
            ['membership_id' => null,
                'weekday_minutes' => self::normalizeWeek($week),
                'created_by_membership_id' => $actorMembershipId],
        );
    }

    /**
     * Save/replace a member override and mirror its weekly total
     * into memberships.weekly_capacity_minutes (legacy field kept
     * in sync for the rates screen and older payloads).
     */
    public static function saveMemberSchedule(
        Membership $membership, array $week, ?int $actorMembershipId,
    ): WorkSchedule {
        $schedule = WorkSchedule::updateOrCreate(
            ['membership_key' => $membership->id],
            ['membership_id' => $membership->id,
                'weekday_minutes' => self::normalizeWeek($week),
                'created_by_membership_id' => $actorMembershipId],
        );
        self::mirrorWeekly($membership, $schedule->weeklyMinutes());

        return $schedule;
    }

    /** Remove a member override; the agency default applies again. */
    public static function deleteMemberSchedule(Membership $membership): void
    {
        WorkSchedule::query()->where('membership_id', $membership->id)->delete();
        $default = self::agencySchedule();
        if ($default) {
            self::mirrorWeekly($membership, $default->weeklyMinutes());
        }
    }

    /**
     * Legacy path: weekly_capacity_minutes edited directly (rates
     * screen, seeds) becomes a Mon-Fri override with that total,
     * so the schedule stays the single source of truth.
     */
    public static function syncOverrideFromWeekly(Membership $membership): void
    {
        Tenant::run($membership->agency_id, function () use ($membership) {
            WorkSchedule::updateOrCreate(
                ['membership_key' => $membership->id],
                ['membership_id' => $membership->id,
                    'weekday_minutes' => self::spreadWeek(
                        (int) $membership->weekly_capacity_minutes
                    )],
            );
        });
    }

    private static function mirrorWeekly(Membership $membership, int $weekly): void
    {
        if ((int) $membership->weekly_capacity_minutes === $weekly) {
            return;
        }
        self::$syncing = true;
        try {
            $membership->forceFill(['weekly_capacity_minutes' => $weekly])->save();
        } finally {
            self::$syncing = false;
        }
    }

    private static function covers(Holiday|LeaveRecord $record, Carbon $day): bool
    {
        $date = $day->toDateString();

        return $record->starts_on->toDateString() <= $date
            && $record->ends_on->toDateString() >= $date;
    }

    private static function holidayDeduction(Collection $holidays, Carbon $day, int $base): int
    {
        $deduction = 0;
        foreach ($holidays as $holiday) {
            if (self::covers($holiday, $day)) {
                $deduction = max($deduction, min($holiday->minutes_per_day ?? $base, $base));
            }
        }

        return $deduction;
    }

    private static function overlapDays(LeaveRecord $record, Carbon $from, Carbon $to): int
    {
        $start = max($record->starts_on->toDateString(), $from->toDateString());
        $end = min($record->ends_on->toDateString(), $to->toDateString());

        return $end < $start ? 0
            : (int) Carbon::parse($start)->diffInDays(Carbon::parse($end)) + 1;
    }

    private static function makeupMinutes(Collection $confirmed, Carbon $from, Carbon $to): int
    {
        return (int) $confirmed->where('type', LeaveRecord::TYPE_MAKEUP)
            ->sum(fn (LeaveRecord $r) => self::overlapDays($r, $from, $to)
                * (int) $r->minutes_per_day);
    }

    /**
     * Requested pending-leave minutes inside the period. Null when
     * a full-day request cannot be resolved without a schedule.
     */
    private static function pendingMinutes(
        Collection $pending, Carbon $from, Carbon $to, ?array $week,
    ): ?int {
        $total = 0;
        foreach ($pending as $record) {
            if ($record->minutes_per_day !== null) {
                $total += self::overlapDays($record, $from, $to) * $record->minutes_per_day;

                continue;
            }
            if ($week === null) {
                return null;
            }
            for ($day = $from->copy()->startOfDay(); $day->lte($to); $day->addDay()) {
                if (self::covers($record, $day)) {
                    $total += $week[$day->isoWeekday()];
                }
            }
        }

        return $total;
    }
}

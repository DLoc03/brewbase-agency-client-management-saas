<?php

namespace App\Support;

use App\Models\Membership;
use App\Models\Project;
use App\Models\Role;
use App\Models\Task;
use App\Models\Team;
use App\Models\TimeEntry;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * BI-2 Productivity & Capacity (BE-041, DEC-044; docs/BI_CONTRACT.md
 * section 6). One code path feeds JSON, CSV and drill-down totals.
 * Computed at read time in tenant scope; no pre-aggregation.
 *
 * PO rulings 2026-12-16 (all six per proposed defaults): default
 * period three calendar months + previous-period comparison;
 * period capacity from the real work schedule minus holidays and
 * confirmed leave plus make-up work (Lat 4, BI-104 — before that
 * it was pro-rated by day with no leave calendar);
 * unbilled money Owner-only (Admin/PM see minutes); Team Member
 * sees only their own row; team rows double-count multi-team
 * people and must never be summed into the agency total; unbilled
 * hours older than 30 days raise the backlog warning.
 *
 * Capacity utilization (logged / capacity) and billable ratio
 * (billable / logged) answer different questions and are never
 * merged into one score; rows default to name order, no ranking.
 *
 * Lat 2 (BI-102): logged time splits three ways — project
 * billable, project non-billable, internal. Internal minutes
 * count toward logged/capacity (real work) but never toward
 * billable or unbilled; their cost (duration x cost snapshot) is
 * agency operating cost, Owner-only, with missing snapshots
 * reported apart instead of counted as zero.
 */
class BiProductivity
{
    /** Default: last three calendar months incl. current, ending today. */
    public static function period(?string $from, ?string $to): array
    {
        $tz = BiReport::timezone();
        $today = Carbon::now($tz)->startOfDay();
        $toDate = $to ? Carbon::parse($to, $tz)->startOfDay() : $today->copy();
        $fromDate = $from
            ? Carbon::parse($from, $tz)->startOfDay()
            : $toDate->copy()->startOfMonth()->subMonths(2);
        $days = $fromDate->diffInDays($toDate) + 1;

        return [
            'from' => $fromDate,
            'to' => $toDate,
            'prev_from' => $fromDate->copy()->subDays($days),
            'prev_to' => $fromDate->copy()->subDay(),
            'days' => $days,
        ];
    }

    /** Owner/Admin/PM see the whole team; everyone else only self. */
    public static function seesWholeTeam(User $user): bool
    {
        return $user->hasAnyRole([Role::OWNER, Role::ADMIN, Role::PROJECT_MANAGER]);
    }

    /** Unbilled money derives from the billable rate: Owner-only. */
    public static function seesMoney(User $user): bool
    {
        return $user->currentMembership()?->hasPermission('projects.profitability.view') ?? false;
    }

    /**
     * Active staff memberships in scope, name order. Filters:
     * team_id (current members), user_id. Non-privileged callers are
     * pinned to their own membership whatever filters they send.
     */
    public static function memberships(User $user, array $filters = []): Collection
    {
        $query = Membership::query()
            ->where('kind', Membership::KIND_STAFF)
            ->where('is_active', true)
            ->with(['user', 'roles']);
        if (! self::seesWholeTeam($user)) {
            $query->whereKey($user->currentMembership()->id);
        }
        if (! empty($filters['user_id'])) {
            $query->where('user_id', $filters['user_id']);
        }
        if (! empty($filters['team_id'])) {
            $team = Team::query()->with('members:id')->find($filters['team_id']);
            $query->whereIn('user_id', $team ? $team->members->pluck('id') : []);
        }

        return $query->get()->sortBy(fn (Membership $m) => $m->user->name)->values();
    }

    /** Entries for memberships in a period, project/client filtered. */
    public static function entries(Collection $memberships, ?Carbon $from, ?Carbon $to, array $filters = []): Collection
    {
        return TimeEntry::query()
            ->whereIn('membership_id', $memberships->pluck('id'))
            ->when($from && $to, fn ($q) => $q->whereBetween('started_at', BiReport::utcBounds($from, $to)))
            ->when(! empty($filters['project_id']), fn ($q) => $q->where('project_id', $filters['project_id']))
            ->when(! empty($filters['client_id']), fn ($q) => $q->where(
                // Project time of the client's projects, plus
                // internal time explicitly linked to the client
                // (sales effort) — the link never makes it
                // project cost, it only attributes the effort.
                fn ($inner) => $inner
                    ->whereHas('project', fn ($p) => $p->where('client_id', $filters['client_id']))
                    ->orWhere('client_id', $filters['client_id'])
            ))
            ->get();
    }

    /**
     * Logged minutes split three ways (Lat 2) + billable ratio %.
     * Legacy keys keep their names: billable = project billable,
     * non_billable = project non-billable (internal is separate,
     * never folded into non-billable). The ratio denominator is
     * all logged time, internal included.
     */
    public static function hourFigures(Collection $entries): array
    {
        $logged = (int) $entries->sum('duration_minutes');
        $project = $entries->where('entry_type', TimeEntry::TYPE_PROJECT);
        $billable = (int) $project->where('billable', true)->sum('duration_minutes');
        $projectNonBillable = (int) $project->where('billable', false)->sum('duration_minutes');
        $internal = (int) $entries->where('entry_type', TimeEntry::TYPE_INTERNAL)
            ->sum('duration_minutes');

        return [
            'logged_minutes' => $logged,
            'billable_minutes' => $billable,
            'non_billable_minutes' => $projectNonBillable,
            'project_billable_minutes' => $billable,
            'project_non_billable_minutes' => $projectNonBillable,
            'internal_minutes' => $internal,
            'billable_ratio_percent' => $logged > 0 ? round($billable / $logged * 100, 2) : null,
        ];
    }

    /**
     * Internal operating cost from cost snapshots (Owner-only
     * money). Entries without a snapshot are reported as missing
     * minutes with cost_complete=false — never silently zero.
     *
     * @return array{internal_cost: string, internal_missing_snapshot_minutes: int, internal_cost_complete: bool}
     */
    public static function internalCostFigures(Collection $entries): array
    {
        $internal = $entries->where('entry_type', TimeEntry::TYPE_INTERNAL);
        $rated = $internal->whereNotNull('cost_rate_snapshot');
        $missing = $internal->whereNull('cost_rate_snapshot');

        return [
            'internal_cost' => BiReport::fmt((float) $rated->sum(
                fn (TimeEntry $e) => $e->duration_minutes / 60 * (float) $e->cost_rate_snapshot
            )),
            'internal_missing_snapshot_minutes' => (int) $missing->sum('duration_minutes'),
            'internal_cost_complete' => $missing->isEmpty(),
        ];
    }

    /**
     * Current-week commitment, same formula as CapacityController
     * (RC-2): logged this Mon-Sun agency week + remaining estimate
     * on open tasks where the user is the accountable assignee.
     * Collaborators never carry estimate (DEC-043); their logged
     * minutes still count in their own hour figures.
     */
    public static function committedWeek(User $user, Membership $membership): array
    {
        $tz = BiReport::timezone();
        $weekStart = Carbon::now($tz)->startOfWeek(Carbon::MONDAY)->startOfDay();
        $weekEnd = $weekStart->copy()->addDays(7);
        $logged = (int) TimeEntry::query()
            ->where('membership_id', $membership->id)
            ->where('started_at', '>=', $weekStart->copy()->utc())
            ->where('started_at', '<', $weekEnd->copy()->utc())
            ->sum('duration_minutes');
        $remaining = self::remainingEstimateMinutes($membership->user_id);
        // Lat 4: real capacity of this week (schedule - holiday -
        // confirmed leave + make-up); null when no schedule.
        $figure = CapacityCalendar::figures(
            $membership, $weekStart, $weekEnd->copy()->subDay()
        );
        $capacity = $figure['capacity_minutes'];
        $committed = $logged + $remaining;
        $ratio = $capacity === null ? null
            : ($capacity > 0 ? $committed / $capacity
                : ($committed > 0 ? 2.0 : 0.0));

        return array_merge([
            'week_start' => $weekStart->toDateString(),
            'week_end' => $weekEnd->copy()->subDay()->toDateString(),
            'weekly_capacity_minutes' => $capacity,
            'logged_minutes' => $logged,
            'remaining_estimate_minutes' => $remaining,
            'committed_minutes' => $committed,
            'utilization_percent' => $capacity !== null && $capacity > 0
                ? CapacityCalendar::percent($committed, $capacity) : null,
            'status' => $ratio === null ? 'unknown'
                : ($ratio > 1.0 ? 'overloaded' : ($ratio >= 0.8 ? 'busy' : 'available')),
        ], $figure);
    }

    public static function remainingEstimateMinutes(int $userId): int
    {
        return (int) self::openAssignedTasks($userId)
            ->whereNotNull('estimated_minutes')
            ->sum(fn (Task $t) => max($t->estimated_minutes - (int) $t->logged_minutes, 0));
    }

    public static function openAssignedTasks(int $userId): Collection
    {
        return Task::query()
            ->where('assignee_id', $userId)
            ->where('status', '!=', Task::STATUS_DONE)
            ->with('project:id,name')
            ->withSum('timeEntries as logged_minutes', 'duration_minutes')
            ->orderBy('due_date')->orderBy('id')
            ->get();
    }

    /**
     * Per-person rows for a period. Project/client filters hide
     * period capacity (a filtered slice is not the whole time
     * budget) by returning null capacity/utilization.
     */
    public static function peopleRows(User $user, array $period, array $filters = []): array
    {
        $memberships = self::memberships($user, $filters);
        $entries = self::entries($memberships, $period['from'], $period['to'], $filters);
        $unbilled = self::unbilledEntries($memberships, $filters);
        $money = self::seesMoney($user);
        $filtered = ! empty($filters['project_id']) || ! empty($filters['client_id']);
        // Lat 4: real period capacity per member (schedule -
        // holiday - confirmed leave + make-up), loaded once.
        $figures = CapacityCalendar::figuresForMany(
            $memberships, $period['from'], $period['to']
        );

        $rows = $memberships->map(function (Membership $m) use ($entries, $unbilled, $money, $filtered, $figures) {
            $mine = $entries->where('membership_id', $m->id);
            $hours = self::hourFigures($mine);
            $figure = $figures[$m->id];
            $capacity = $filtered ? null : $figure['capacity_minutes'];
            $myUnbilled = $unbilled->where('membership_id', $m->id);
            $open = self::openAssignedTasks($m->user_id);

            $row = array_merge([
                'membership_id' => $m->id,
                'user_id' => $m->user_id,
                'name' => $m->user->name,
                'email' => $m->user->email,
                'has_avatar' => $m->user->avatar_path !== null,
                'roles' => $m->roleKeys(),
                'weekly_capacity_minutes' => $figure['weekly_scheduled_minutes'],
                'period_capacity_minutes' => $capacity,
                // Capacity breakdown of the period; nulled with the
                // capacity itself under project/client filters.
                'scheduled_minutes' => $filtered ? null : $figure['scheduled_minutes'],
                'holiday_minutes' => $filtered ? null : $figure['holiday_minutes'],
                'leave_minutes' => $filtered ? null : $figure['leave_minutes'],
                'annual_leave_minutes' => $filtered ? null : $figure['annual_leave_minutes'],
                'unpaid_leave_minutes' => $filtered ? null : $figure['unpaid_leave_minutes'],
                'makeup_minutes' => $filtered ? null : $figure['makeup_minutes'],
                'schedule_source' => $figure['schedule_source'],
                'capacity_complete' => $figure['capacity_complete'],
                'incomplete_reasons' => $figure['incomplete_reasons'],
                'pending_leave_minutes' => $figure['pending_leave_minutes'],
                'pending_leave_records' => $figure['pending_leave_records'],
                'has_pending_leave' => $figure['has_pending_leave'],
                'capacity_utilization_percent' => $capacity !== null && $capacity > 0
                    ? round($hours['logged_minutes'] / $capacity * 100, 2) : null,
                'committed_week' => self::committedWeek($m->user, $m),
                'unbilled_minutes' => (int) $myUnbilled->sum('duration_minutes'),
                'unbilled_entries' => $myUnbilled->count(),
                'open_tasks' => $open->count(),
                'overdue_tasks' => $open->filter(
                    fn (Task $t) => $t->due_date && BiReport::daysOverdue($t->due_date) > 0
                )->count(),
            ], $hours);
            if ($money) {
                $row['unbilled_estimated_value'] = BiReport::fmt(self::unbilledValue($myUnbilled));
                $row['unbilled_missing_rate_minutes'] = (int) $myUnbilled
                    ->whereNull('billable_rate_snapshot')->sum('duration_minutes');
                $row = array_merge($row, self::internalCostFigures($mine));
            }

            return $row;
        })->values()->all();

        return [$rows, $memberships, $entries];
    }

    public static function peopleTotals(array $rows, bool $money): array
    {
        $logged = (int) collect($rows)->sum('logged_minutes');
        $billable = (int) collect($rows)->sum('billable_minutes');
        $projectNonBillable = (int) collect($rows)->sum('project_non_billable_minutes');
        $internal = (int) collect($rows)->sum('internal_minutes');
        $capacity = collect($rows)->sum(fn ($r) => $r['period_capacity_minutes'] ?? 0);
        $hasCapacity = collect($rows)->contains(fn ($r) => $r['period_capacity_minutes'] !== null);
        // Lat 4: a member without a schedule makes the agency
        // total unknown, not a partial sum read as the whole.
        $incomplete = collect($rows)->filter(
            fn ($r) => in_array('missing_schedule', $r['incomplete_reasons'] ?? [], true)
        )->count();
        $sumOrNull = fn (string $key) => $incomplete > 0 || ! $hasCapacity
            ? null : (int) collect($rows)->sum($key);

        $totals = [
            'logged_minutes' => $logged,
            'billable_minutes' => $billable,
            'non_billable_minutes' => $projectNonBillable,
            'project_billable_minutes' => $billable,
            'project_non_billable_minutes' => $projectNonBillable,
            'internal_minutes' => $internal,
            'billable_ratio_percent' => $logged > 0 ? round($billable / $logged * 100, 2) : null,
            'period_capacity_minutes' => $incomplete > 0 || ! $hasCapacity
                ? null : (int) $capacity,
            'scheduled_minutes' => $sumOrNull('scheduled_minutes'),
            'holiday_minutes' => $sumOrNull('holiday_minutes'),
            'leave_minutes' => $sumOrNull('leave_minutes'),
            'makeup_minutes' => $sumOrNull('makeup_minutes'),
            'capacity_complete' => $incomplete === 0,
            'incomplete_capacity_members' => $incomplete,
            'pending_leave_records' => (int) collect($rows)->sum('pending_leave_records'),
            'capacity_utilization_percent' => $incomplete === 0 && $hasCapacity && $capacity > 0
                ? round($logged / $capacity * 100, 2) : null,
            'unbilled_minutes' => (int) collect($rows)->sum('unbilled_minutes'),
        ];
        if ($money) {
            $totals['unbilled_estimated_value'] = BiReport::fmt(
                collect($rows)->sum(fn ($r) => (float) ($r['unbilled_estimated_value'] ?? 0))
            );
            $totals['internal_cost'] = BiReport::fmt(
                collect($rows)->sum(fn ($r) => (float) ($r['internal_cost'] ?? 0))
            );
            $totals['internal_missing_snapshot_minutes'] = (int) collect($rows)
                ->sum('internal_missing_snapshot_minutes');
            $totals['internal_cost_complete'] = collect($rows)
                ->every(fn ($r) => $r['internal_cost_complete'] ?? true);
        }

        return $totals;
    }

    /** Billable, not yet invoiced entries at read time (not period). */
    public static function unbilledEntries(Collection $memberships, array $filters = []): Collection
    {
        return TimeEntry::query()
            ->whereIn('membership_id', $memberships->pluck('id'))
            ->where('entry_type', TimeEntry::TYPE_PROJECT)
            ->where('billable', true)
            ->whereNull('invoice_item_id')
            ->when(! empty($filters['project_id']), fn ($q) => $q->where('project_id', $filters['project_id']))
            ->when(! empty($filters['client_id']), fn ($q) => $q->whereHas(
                'project', fn ($p) => $p->where('client_id', $filters['client_id'])
            ))
            ->with(['project:id,name,client_id', 'membership.user:id,name'])
            ->orderBy('started_at')->orderBy('id')
            ->get();
    }

    public static function unbilledValue(Collection $entries): float
    {
        return (float) $entries->whereNotNull('billable_rate_snapshot')
            ->sum(fn (TimeEntry $e) => $e->duration_minutes / 60 * (float) $e->billable_rate_snapshot);
    }

    /** Calendar-day age of an entry in the agency timezone. */
    public static function entryAgeDays(TimeEntry $entry): int
    {
        $tz = BiReport::timezone();
        $started = Carbon::parse($entry->started_at->copy()->setTimezone($tz)->toDateString(), 'UTC');
        $today = Carbon::parse(Carbon::now($tz)->toDateString(), 'UTC');

        return max(0, (int) $started->diffInDays($today, false));
    }

    /**
     * Unbilled backlog by project / person / age bucket (0-30,
     * 31-60, over 60 days), warning when anything is over 30 days
     * old (PO ruling 11.6). Money keys only for the Owner.
     */
    public static function unbilledReport(User $user, array $filters = []): array
    {
        $memberships = self::memberships($user, $filters);
        $entries = self::unbilledEntries($memberships, $filters);
        $money = self::seesMoney($user);

        $present = function (Collection $group) use ($money) {
            $row = [
                'minutes' => (int) $group->sum('duration_minutes'),
                'entries' => $group->count(),
                'missing_rate_minutes' => (int) $group->whereNull('billable_rate_snapshot')
                    ->sum('duration_minutes'),
            ];
            if ($money) {
                $row['estimated_value'] = BiReport::fmt(self::unbilledValue($group));
            }

            return $row;
        };

        $byProject = $entries->groupBy('project_id')->map(fn ($g) => array_merge([
            'project_id' => $g->first()->project_id,
            'project_name' => $g->first()->project?->name,
            'client_id' => $g->first()->project?->client_id,
        ], $present($g)))->sortByDesc('minutes')->values()->all();

        $byPerson = $entries->groupBy('membership_id')->map(fn ($g) => array_merge([
            'membership_id' => $g->first()->membership_id,
            'user_id' => $g->first()->membership?->user_id,
            'name' => $g->first()->membership?->user?->name,
        ], $present($g)))->sortBy('name')->values()->all();

        $buckets = ['0_30' => collect(), '31_60' => collect(), 'over_60' => collect()];
        foreach ($entries as $entry) {
            $age = self::entryAgeDays($entry);
            $buckets[$age <= 30 ? '0_30' : ($age <= 60 ? '31_60' : 'over_60')]->push($entry);
        }
        $aging = collect($buckets)->map(fn ($g, $key) => array_merge(
            ['bucket' => $key], $present($g)
        ))->values()->all();
        $over30 = $entries->filter(fn (TimeEntry $e) => self::entryAgeDays($e) > 30);

        return array_merge([
            'by_project' => $byProject,
            'by_person' => $byPerson,
            'aging' => $aging,
            'warning_over_30_days' => $over30->isNotEmpty(),
            'over_30_days_minutes' => (int) $over30->sum('duration_minutes'),
            'oldest_age_days' => $entries->isEmpty() ? null
                : $entries->max(fn (TimeEntry $e) => self::entryAgeDays($e)),
        ], $present($entries));
    }

    /**
     * Team rows: current members summed per team. A person in
     * several teams counts in each (PO ruling 11.5), so team rows
     * never sum to the agency total, which is returned separately
     * over distinct people. Non-privileged callers contribute only
     * their own figures inside their teams.
     */
    public static function teamRows(User $user, array $period, array $filters = []): array
    {
        $memberships = self::memberships($user, array_diff_key($filters, ['team_id' => true]));
        $entries = self::entries($memberships, $period['from'], $period['to'], $filters);
        $unbilled = self::unbilledEntries($memberships, $filters);
        $money = self::seesMoney($user);
        $byUser = $memberships->keyBy('user_id');
        $figures = CapacityCalendar::figuresForMany(
            $memberships, $period['from'], $period['to']
        );

        $teams = Team::query()->with('members:id')
            ->when(! empty($filters['team_id']), fn ($q) => $q->whereKey($filters['team_id']))
            ->orderBy('name')->get()
            ->filter(fn (Team $t) => $t->members->contains(
                fn ($member) => $byUser->has($member->id)
            ));

        $rows = $teams->map(function (Team $team) use ($byUser, $entries, $unbilled, $money, $figures) {
            $members = $team->members
                ->map(fn ($member) => $byUser->get($member->id))
                ->filter()->values();
            $ids = $members->pluck('id');
            $teamEntries = $entries->whereIn('membership_id', $ids);
            $hours = self::hourFigures($teamEntries);
            // Lat 4: real capacity summed over team members; one
            // member without a schedule makes the team total
            // unknown instead of a partial sum.
            $memberFigures = $ids->map(fn ($id) => $figures[$id]);
            $incomplete = $memberFigures->filter(
                fn ($f) => ! $f['capacity_complete']
            )->count();
            $sumFigure = fn (string $key) => $incomplete > 0
                ? null : (int) $memberFigures->sum($key);
            $capacity = $sumFigure('capacity_minutes');
            $teamUnbilled = $unbilled->whereIn('membership_id', $ids);

            $row = array_merge([
                'team_id' => $team->id,
                'team_name' => $team->name,
                'member_count' => $members->count(),
                'period_capacity_minutes' => $capacity,
                'scheduled_minutes' => $sumFigure('scheduled_minutes'),
                'holiday_minutes' => $sumFigure('holiday_minutes'),
                'leave_minutes' => $sumFigure('leave_minutes'),
                'makeup_minutes' => $sumFigure('makeup_minutes'),
                'capacity_complete' => $incomplete === 0,
                'incomplete_capacity_members' => $incomplete,
                'capacity_utilization_percent' => $capacity !== null && $capacity > 0
                    ? round($hours['logged_minutes'] / $capacity * 100, 2) : null,
                'unbilled_minutes' => (int) $teamUnbilled->sum('duration_minutes'),
            ], $hours);
            if ($money) {
                $row['unbilled_estimated_value'] = BiReport::fmt(self::unbilledValue($teamUnbilled));
                $row = array_merge($row, self::internalCostFigures($teamEntries));
            }

            return $row;
        })->values()->all();

        return $rows;
    }

    /**
     * Zero-filled week (Mon-Sun agency) or month trend. Bucket
     * capacity is the scoped people's real capacity over the
     * bucket days inside the period (Lat 4); project/client
     * filters null it out like the people table, and a member
     * without a schedule nulls it with capacity_complete=false.
     */
    public static function trend(User $user, array $period, string $granularity, array $filters = []): array
    {
        $memberships = self::memberships($user, $filters);
        $entries = self::entries($memberships, $period['from'], $period['to'], $filters);
        $tz = BiReport::timezone();
        $filtered = ! empty($filters['project_id']) || ! empty($filters['client_id']);

        $buckets = [];
        $cursor = $granularity === 'week'
            ? $period['from']->copy()->startOfWeek(Carbon::MONDAY)
            : $period['from']->copy()->startOfMonth();
        while ($cursor->lte($period['to'])) {
            $bucketEnd = $granularity === 'week'
                ? $cursor->copy()->addDays(6)
                : $cursor->copy()->endOfMonth()->startOfDay();
            $clipFrom = $cursor->max($period['from']);
            $clipTo = $bucketEnd->min($period['to']);
            $bucketEntries = $entries->filter(function (TimeEntry $e) use ($clipFrom, $clipTo, $tz) {
                $day = $e->started_at->copy()->setTimezone($tz)->startOfDay();

                return $day->between($clipFrom, $clipTo);
            });
            $hours = self::hourFigures($bucketEntries);
            $figures = collect(CapacityCalendar::figuresForMany(
                $memberships, $clipFrom, $clipTo
            ));
            $incomplete = $figures->filter(
                fn ($f) => ! $f['capacity_complete']
            )->count();
            $sumFigure = fn (string $key) => $filtered || $incomplete > 0
                ? null : (int) $figures->sum($key);
            $capacity = $sumFigure('capacity_minutes');

            $buckets[] = array_merge([
                'period_start' => $cursor->toDateString(),
                'period_end' => $bucketEnd->toDateString(),
                'label' => $granularity === 'week' ? $cursor->toDateString() : $cursor->format('Y-m'),
                'capacity_minutes' => $capacity,
                'scheduled_minutes' => $sumFigure('scheduled_minutes'),
                'holiday_minutes' => $sumFigure('holiday_minutes'),
                'leave_minutes' => $sumFigure('leave_minutes'),
                'makeup_minutes' => $sumFigure('makeup_minutes'),
                'capacity_complete' => $incomplete === 0,
                'capacity_utilization_percent' => $capacity !== null && $capacity > 0
                    ? round($hours['logged_minutes'] / $capacity * 100, 2) : null,
            ], $hours);

            $cursor = $granularity === 'week' ? $cursor->copy()->addWeek() : $cursor->copy()->addMonth();
        }

        return $buckets;
    }

    /**
     * Section 9 data-quality signals for the scoped people/period.
     * Lat 4 adds schedule/leave signals when the period is known:
     * members without any schedule, pending leave not yet counted
     * in capacity, and confirmed leave/holiday minutes deducted.
     */
    public static function dataQuality(
        Collection $memberships, Collection $entries, ?array $period = null,
    ): array {
        $figures = $period
            ? collect(CapacityCalendar::figuresForMany(
                $memberships, $period['from'], $period['to']))
            : collect();
        $missingSchedule = $figures->filter(
            fn ($f) => ! $f['capacity_complete']
        )->count();
        $pendingMinutes = $figures->contains(
            fn ($f) => $f['pending_leave_minutes'] === null
        ) ? null : (int) $figures->sum('pending_leave_minutes');

        $missing = $entries->whereNull('cost_rate_snapshot');
        $withEntries = $entries->pluck('membership_id')->unique();
        $openTasks = $memberships->flatMap(fn (Membership $m) => self::openAssignedTasks($m->user_id));
        $entries->loadMissing(['task:id,status', 'project:id,status']);
        $closedWork = $entries->filter(fn (TimeEntry $e) => $e->task?->status === Task::STATUS_DONE
            || in_array($e->project?->status, [Project::STATUS_COMPLETED, Project::STATUS_CANCELLED], true));

        $internalMissing = $missing->where('entry_type', TimeEntry::TYPE_INTERNAL);

        return [
            'missing_snapshot_minutes' => (int) $missing->sum('duration_minutes'),
            'missing_snapshot_entries' => $missing->count(),
            'internal_minutes' => (int) $entries
                ->where('entry_type', TimeEntry::TYPE_INTERNAL)->sum('duration_minutes'),
            'internal_missing_snapshot_minutes' => (int) $internalMissing->sum('duration_minutes'),
            'internal_missing_snapshot_entries' => $internalMissing->count(),
            'members_without_entries' => $memberships
                ->filter(fn (Membership $m) => ! $withEntries->contains($m->id))->count(),
            'zero_capacity_members' => $period
                ? $figures->filter(
                    fn ($f) => $f['weekly_scheduled_minutes'] === 0
                )->count()
                : $memberships->where('weekly_capacity_minutes', 0)->count(),
            'missing_schedule_members' => $missingSchedule,
            'pending_leave_records' => (int) $figures->sum('pending_leave_records'),
            'pending_leave_minutes' => $period ? $pendingMinutes : null,
            'confirmed_leave_minutes' => $missingSchedule > 0 || ! $period
                ? null : (int) $figures->sum('leave_minutes'),
            'holiday_minutes' => $missingSchedule > 0 || ! $period
                ? null : (int) $figures->sum('holiday_minutes'),
            'open_tasks_missing_estimate' => $openTasks
                ->whereNull('estimated_minutes')->count(),
            'entries_on_done_or_closed_minutes' => (int) $closedWork->sum('duration_minutes'),
            'entries_on_done_or_closed_entries' => $closedWork->count(),
        ];
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\MembershipRateHistory;
use App\Models\TimeEntry;
use App\Support\Tenant;
use App\Support\WorkspaceAudit;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Backfill Time Entry Costs (BE-032, RC-5a; PO-approved plan
 * 2026-12-14). Entries recorded before a member had a cost rate
 * carry a null cost_rate_snapshot and profitability surfaces them
 * instead of counting zero; this fills the missing snapshot in
 * place — never deleting/recreating the entry, never overwriting
 * an existing snapshot — priced either at the member's current
 * rate or at the historical rate in force on the work date.
 *
 * Owner-only via time.backfill (cost figures, DEC-041 principle).
 * Execute re-checks every record under row locks inside one
 * transaction, updates only columns still null, writes one
 * Workspace audit row per success in the same transaction, and
 * reports per-record success/failure so a partial batch keeps its
 * successes and retries safely. Profitability computes at read
 * time, so totals move on their own; Time-to-Billing is untouched
 * unless the caller opts into also filling a missing billable
 * snapshot (default off, PO ruling).
 */
class TimeCostBackfillController extends Controller
{
    public const METHOD_CURRENT = 'current';

    public const METHOD_HISTORICAL = 'historical';

    public const MAX_BATCH = 500;

    public function missing(Request $request): JsonResponse
    {
        $data = $request->validate([
            'membership_id' => ['sometimes', 'integer'],
            'project_id' => ['sometimes', 'integer'],
            'task_id' => ['sometimes', 'integer'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date'],
            'status' => ['sometimes', 'in:missing,has_snapshot,all'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $agency = Agency::find(Tenant::id());
        $status = $data['status'] ?? 'missing';

        $query = TimeEntry::query()
            ->with(['membership.user', 'project', 'task', 'internalActivityCategory:id,name'])
            ->when($status === 'missing', fn ($q) => $q->whereNull('cost_rate_snapshot'))
            ->when($status === 'has_snapshot', fn ($q) => $q->whereNotNull('cost_rate_snapshot'))
            ->when(isset($data['membership_id']), fn ($q) => $q->where('membership_id', $data['membership_id']))
            ->when(isset($data['project_id']), fn ($q) => $q->where('project_id', $data['project_id']))
            ->when(isset($data['task_id']), fn ($q) => $q->where('task_id', $data['task_id']))
            ->when(isset($data['from']), fn ($q) => $q->where('started_at', '>=', $data['from']))
            ->when(isset($data['to']), fn ($q) => $q->where('started_at', '<=', $data['to']));

        $totals = [
            'entries' => (clone $query)->count(),
            'minutes' => (int) (clone $query)->sum('duration_minutes'),
        ];

        $page = $query->orderByDesc('started_at')->orderByDesc('id')
            ->paginate($data['per_page'] ?? 15);

        // Reason a snapshot is missing, derived per membership:
        // a rate exists now or in history (entry predates it) vs
        // no cost rate was ever set for the member.
        $membershipIds = $page->getCollection()->pluck('membership_id')->unique();
        $ratedMemberships = MembershipRateHistory::query()
            ->whereIn('membership_id', $membershipIds)
            ->whereNotNull('cost_rate')
            ->pluck('membership_id')
            ->unique()
            ->flip();

        $rows = $page->getCollection()->map(function (TimeEntry $entry) use ($agency, $ratedMemberships) {
            $hasRate = $entry->membership->cost_rate !== null
                || $ratedMemberships->has($entry->membership_id);

            return $this->presentEntry($entry, $agency) + [
                'missing_reason' => $entry->cost_rate_snapshot === null
                    ? ($hasRate ? 'recorded_before_rate' : 'no_rate_ever')
                    : null,
            ];
        })->values();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'current_page' => $page->currentPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'last_page' => $page->lastPage(),
            ],
            'totals' => $totals,
            'currency' => $agency->base_currency,
        ]);
    }

    public function preview(Request $request): JsonResponse
    {
        [$ids, $method, $includeBillable] = $this->validatedSelection($request);
        $agency = Agency::find(Tenant::id());
        $entries = $this->loadEntries($ids);

        $records = $entries->map(fn (TimeEntry $entry) => $this->resolve(
            $entry, $agency, $method, $includeBillable
        ))->values();

        return response()->json([
            'data' => [
                'method' => $method,
                'include_billable' => $includeBillable,
                'currency' => $agency->base_currency,
                'records' => $records,
                'totals' => $this->totals($records),
            ],
        ]);
    }

    public function execute(Request $request): JsonResponse
    {
        [$ids, $method, $includeBillable] = $this->validatedSelection($request);
        $reason = $request->validate([
            'reason' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ])['reason'] ?? null;

        $agency = Agency::find(Tenant::id());
        $batchId = (string) Str::uuid();

        $records = DB::transaction(function () use ($request, $ids, $method, $includeBillable, $reason, $agency, $batchId) {
            // Lock in id order (deadlock-safe) and re-check every
            // condition at write time: a concurrent backfill that
            // already filled a snapshot turns this one into a
            // per-record already_has_snapshot, never an overwrite.
            $entries = TimeEntry::query()
                ->with(['membership.user', 'project', 'task', 'internalActivityCategory:id,name'])
                ->whereIn('id', $ids)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($entries->count() !== count($ids)) {
                throw new ApiException('CROSS_TENANT_REFERENCE');
            }

            return $entries->map(function (TimeEntry $entry) use ($request, $agency, $method, $includeBillable, $reason, $batchId) {
                $resolved = $this->resolve($entry, $agency, $method, $includeBillable);

                if (! $resolved['eligible']) {
                    return $resolved + ['status' => 'failed'];
                }

                $updates = [];
                if ($resolved['applied_cost_rate'] !== null) {
                    $updates['cost_rate_snapshot'] = $resolved['applied_cost_rate'];
                }
                if ($resolved['applied_billable_rate'] !== null) {
                    $updates['billable_rate_snapshot'] = $resolved['applied_billable_rate'];
                }

                // Conditional update: only columns still null move.
                $query = TimeEntry::query()->where('id', $entry->id);
                foreach (array_keys($updates) as $column) {
                    $query->whereNull($column);
                }
                $changed = $query->update($updates);

                if ($changed === 0) {
                    return array_merge($resolved, [
                        'eligible' => false,
                        'reason' => 'already_has_snapshot',
                        'status' => 'failed',
                    ]);
                }

                WorkspaceAudit::record(
                    $request->user(),
                    WorkspaceAudit::TIME_ENTRY_COST_BACKFILLED,
                    WorkspaceAudit::TARGET_TIME_ENTRY,
                    $entry->id,
                    $entry->membership->user->name,
                    [
                        'batch_id' => $batchId,
                        'time_entry_id' => $entry->id,
                        'membership_id' => $entry->membership_id,
                        'method' => $method,
                        'rate_history_id' => $resolved['rate_history_id'],
                        'applied_cost_rate' => $resolved['applied_cost_rate'],
                        'applied_billable_rate' => $resolved['applied_billable_rate'],
                        'duration_minutes' => $entry->duration_minutes,
                        'cost_before' => null,
                        'cost_after' => $resolved['estimated_cost'],
                        'reason' => $reason,
                    ],
                    $request->ip(),
                );

                return $resolved + ['status' => 'success'];
            })->values();
        });

        $succeeded = $records->where('status', 'success');

        return response()->json([
            'data' => [
                'batch_id' => $batchId,
                'method' => $method,
                'include_billable' => $includeBillable,
                'currency' => $agency->base_currency,
                'records' => $records,
                'totals' => [
                    'selected' => $records->count(),
                    'succeeded' => $succeeded->count(),
                    'failed' => $records->count() - $succeeded->count(),
                    'cost_added' => round($succeeded->sum('estimated_cost'), 2),
                ],
            ],
        ]);
    }

    /**
     * @return array{0: list<int>, 1: string, 2: bool}
     */
    private function validatedSelection(Request $request): array
    {
        $data = $request->validate([
            'time_entry_ids' => ['required', 'array', 'min:1', 'max:'.self::MAX_BATCH],
            'time_entry_ids.*' => ['integer'],
            'method' => ['required', 'in:'.self::METHOD_CURRENT.','.self::METHOD_HISTORICAL],
            'include_billable' => ['sometimes', 'boolean'],
        ]);

        return [
            array_values(array_unique(array_map('intval', $data['time_entry_ids']))),
            $data['method'],
            $data['include_billable'] ?? false,
        ];
    }

    /**
     * Tenant-scoped load; any id outside this agency refuses the
     * whole request (RC-4 cross-tenant pattern) rather than
     * leaking which ids exist elsewhere.
     */
    private function loadEntries(array $ids)
    {
        $entries = TimeEntry::query()
            ->with(['membership.user', 'project', 'task', 'internalActivityCategory:id,name'])
            ->whereIn('id', $ids)
            ->orderBy('id')
            ->get();

        if ($entries->count() !== count($ids)) {
            throw new ApiException('CROSS_TENANT_REFERENCE');
        }

        return $entries;
    }

    /**
     * Price one entry under the chosen method. Pure read: preview
     * and execute share it, execute re-runs it under lock.
     */
    private function resolve(TimeEntry $entry, Agency $agency, string $method, bool $includeBillable): array
    {
        $base = $this->presentEntry($entry, $agency);
        $costNeeded = $entry->cost_rate_snapshot === null;
        // Lat 2: internal time has no billable rate to fill, ever.
        $billableNeeded = $includeBillable && ! $entry->isInternal()
            && $entry->billable_rate_snapshot === null;

        $ineligible = fn (string $reason) => $base + [
            'eligible' => false,
            'reason' => $reason,
            'applied_cost_rate' => null,
            'applied_billable_rate' => null,
            'rate_history_id' => null,
            'rate_source' => null,
            'estimated_cost' => null,
            'warnings' => [],
        ];

        if (! $costNeeded && ! $billableNeeded) {
            return $ineligible('already_has_snapshot');
        }

        $workDate = $this->workDate($entry, $agency);
        $warnings = [];
        $historyId = null;

        if ($method === self::METHOD_HISTORICAL) {
            $periods = MembershipRateHistory::query()
                ->where('membership_id', $entry->membership_id)
                ->where('effective_from', '<=', $workDate)
                ->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $workDate))
                ->get();

            if ($periods->isEmpty()) {
                return $ineligible('no_rate_for_date');
            }
            if ($periods->count() > 1) {
                return $ineligible('overlapping_rates');
            }

            $period = $periods->first();
            $historyId = $period->id;
            $costRate = $period->cost_rate !== null ? (float) $period->cost_rate : null;
            $billableRate = $period->billable_rate !== null ? (float) $period->billable_rate : null;
            $source = 'history';
        } else {
            $costRate = $entry->membership->cost_rate !== null ? (float) $entry->membership->cost_rate : null;
            $billableRate = $entry->membership->billable_rate !== null ? (float) $entry->membership->billable_rate : null;
            $source = 'current';

            // Warn when a historical period covering the work date
            // priced the member differently from today's rate.
            $covering = MembershipRateHistory::query()
                ->where('membership_id', $entry->membership_id)
                ->where('effective_from', '<=', $workDate)
                ->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $workDate))
                ->first();
            if ($covering !== null
                && $covering->cost_rate !== null
                && $costRate !== null
                && round((float) $covering->cost_rate, 2) !== round($costRate, 2)) {
                $warnings[] = 'current_differs_from_historical';
            }
        }

        $appliedCost = $costNeeded ? $costRate : null;
        $appliedBillable = $billableNeeded ? $billableRate : null;

        if ($costNeeded && $appliedCost === null) {
            return $ineligible('no_cost_rate');
        }
        if (! $costNeeded && $billableNeeded && $appliedBillable === null) {
            return $ineligible('no_billable_rate');
        }
        if ($billableNeeded && $appliedBillable === null) {
            $warnings[] = 'billable_rate_missing';
        }

        return $base + [
            'eligible' => true,
            'reason' => null,
            'applied_cost_rate' => $appliedCost,
            'applied_billable_rate' => $appliedBillable,
            'rate_history_id' => $historyId,
            'rate_source' => $source,
            'estimated_cost' => $appliedCost !== null
                ? round($entry->duration_minutes / 60 * $appliedCost, 2)
                : 0.0,
            'warnings' => $warnings,
        ];
    }

    private function presentEntry(TimeEntry $entry, Agency $agency): array
    {
        return [
            'id' => $entry->id,
            'membership' => [
                'id' => $entry->membership_id,
                'user_id' => $entry->membership->user_id,
                'name' => $entry->membership->user->name,
            ],
            'entry_type' => $entry->entry_type,
            'internal_activity_key' => $entry->internal_activity_key,
            // Internal entries (Lat 2) have no project; the page
            // labels them by activity instead of project name.
            'internal_activity_category' => $entry->internalActivityCategory !== null ? [
                'id' => $entry->internalActivityCategory->id,
                'name' => $entry->internalActivityCategory->name,
            ] : null,
            'project' => $entry->project !== null ? [
                'id' => $entry->project_id,
                'name' => $entry->project->name,
            ] : null,
            'task' => $entry->task !== null ? [
                'id' => $entry->task_id,
                'title' => $entry->task->title,
            ] : null,
            'work_date' => $this->workDate($entry, $agency),
            'started_at' => $entry->started_at->toIso8601String(),
            'duration_minutes' => $entry->duration_minutes,
            'billable' => (bool) $entry->billable,
            'billed' => $entry->isBilled(),
            'cost_rate_snapshot' => $entry->cost_rate_snapshot !== null ? (float) $entry->cost_rate_snapshot : null,
            'billable_rate_snapshot' => $entry->billable_rate_snapshot !== null ? (float) $entry->billable_rate_snapshot : null,
        ];
    }

    private function workDate(TimeEntry $entry, Agency $agency): string
    {
        return CarbonImmutable::parse($entry->started_at)
            ->setTimezone($agency->timezone ?? 'UTC')
            ->toDateString();
    }

    private function totals($records): array
    {
        $eligible = $records->where('eligible', true);

        return [
            'selected' => $records->count(),
            'eligible' => $eligible->count(),
            'ineligible' => $records->count() - $eligible->count(),
            'minutes' => (int) $eligible->sum('duration_minutes'),
            'estimated_cost' => round($eligible->sum('estimated_cost'), 2),
        ];
    }
}

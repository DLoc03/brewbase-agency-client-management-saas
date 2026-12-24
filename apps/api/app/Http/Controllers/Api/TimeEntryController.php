<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Time\TimeEntryRequest;
use App\Http\Resources\TimeEntryResource;
use App\Models\Role;
use App\Models\TimeEntry;
use App\Support\WorkspaceAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * Manual time entries (BE-028, DEC-041 RC-1; docs/TIME_CONTRACT.md).
 * Staff record their own time; Owner/Admin/Project Manager see the
 * whole team's entries (same scope pattern as workload), everyone
 * else only their own. Every correction leaves an edit trace, and
 * a billed entry (invoice_item_id set, RC-4) is locked against
 * edits and deletion. No timer in this slice.
 *
 * Lat 2 (BI-102) adds internal time: no project/task, an activity,
 * optional client/lead link, never billable, cost snapshot like
 * project time. Correcting someone else's INTERNAL entry is
 * Owner/Admin only and needs a reason (stored on the entry and in
 * the workspace audit); project-entry correction keeps the RC-1
 * Owner/Admin/PM rule.
 */
class TimeEntryController extends Controller
{
    private const RELATIONS = [
        'membership.user', 'project', 'task',
        'internalActivityCategory', 'client', 'lead',
    ];

    public function index(Request $request): AnonymousResourceCollection
    {
        $query = TimeEntry::query()
            ->with(self::RELATIONS)
            ->when(! $this->seesWholeTeam($request),
                fn ($q) => $q->where('membership_id', $request->user()->currentMembership()->id))
            ->when($request->filled('entry_type'),
                fn ($q) => $q->where('entry_type', $request->input('entry_type')))
            ->when($request->filled('project_id'),
                fn ($q) => $q->where('project_id', $request->integer('project_id')))
            ->when($request->filled('task_id'),
                fn ($q) => $q->where('task_id', $request->integer('task_id')))
            ->when($request->filled('membership_id'),
                fn ($q) => $q->where('membership_id', $request->integer('membership_id')))
            ->when($request->filled('internal_activity_key'),
                fn ($q) => $q->where('internal_activity_key', $request->input('internal_activity_key')))
            ->when($request->filled('internal_activity_category_id'),
                fn ($q) => $q->where('internal_activity_category_id', $request->integer('internal_activity_category_id')))
            ->when($request->filled('client_id'),
                fn ($q) => $q->where('client_id', $request->integer('client_id')))
            ->when($request->filled('lead_id'),
                fn ($q) => $q->where('lead_id', $request->integer('lead_id')))
            ->when($request->filled('billable'),
                fn ($q) => $q->where('billable', $request->boolean('billable')))
            ->when($request->filled('from'),
                fn ($q) => $q->where('started_at', '>=', $request->date('from')))
            ->when($request->filled('to'),
                fn ($q) => $q->where('started_at', '<=', $request->date('to')));

        // Totals cover the whole filtered set, not just this page.
        // Lat 2 splits the three hour kinds; the legacy
        // non_billable_minutes now means project non-billable only,
        // internal minutes are reported apart, never folded in.
        $sum = fn ($scope) => (int) $scope(clone $query)->sum('duration_minutes');
        $totals = [
            'total_minutes' => $sum(fn ($q) => $q),
            'billable_minutes' => $sum(fn ($q) => $q->where('entry_type', TimeEntry::TYPE_PROJECT)->where('billable', true)),
            'non_billable_minutes' => $sum(fn ($q) => $q->where('entry_type', TimeEntry::TYPE_PROJECT)->where('billable', false)),
            'project_billable_minutes' => $sum(fn ($q) => $q->where('entry_type', TimeEntry::TYPE_PROJECT)->where('billable', true)),
            'project_non_billable_minutes' => $sum(fn ($q) => $q->where('entry_type', TimeEntry::TYPE_PROJECT)->where('billable', false)),
            'internal_minutes' => $sum(fn ($q) => $q->where('entry_type', TimeEntry::TYPE_INTERNAL)),
        ];

        $entries = $query->orderByDesc('started_at')->orderByDesc('id')
            ->paginate(min($request->integer('per_page', 15), 100));

        return TimeEntryResource::collection($entries)->additional(['totals' => $totals]);
    }

    public function store(TimeEntryRequest $request): JsonResponse
    {
        $data = $request->validated();
        $started = $request->date('started_at');
        $ended = $request->date('ended_at');
        $type = $request->effectiveType();
        $internal = $type === TimeEntry::TYPE_INTERNAL;

        $membership = $request->user()->currentMembership();

        $entry = TimeEntry::create([
            'membership_id' => $membership->id,
            'entry_type' => $type,
            // RC-2 snapshot: rates as they stand at record time.
            // Later rate changes never rewrite history; entries
            // recorded before rates were set keep null snapshots
            // (profitability/BI must surface that, not count 0).
            // Internal time snapshots cost only — it is never
            // billed, so no billable rate is copied.
            'cost_rate_snapshot' => $membership->cost_rate,
            'billable_rate_snapshot' => $internal ? null : $membership->billable_rate,
            'project_id' => $internal ? null : $data['project_id'],
            'task_id' => $internal ? null : ($data['task_id'] ?? null),
            'internal_activity_key' => $internal ? ($data['internal_activity_key'] ?? null) : null,
            'internal_activity_category_id' => $internal ? ($data['internal_activity_category_id'] ?? null) : null,
            'client_id' => $internal ? ($data['client_id'] ?? null) : null,
            'lead_id' => $internal ? ($data['lead_id'] ?? null) : null,
            'started_at' => $started,
            'ended_at' => $ended,
            'duration_minutes' => (int) $started->diffInMinutes($ended),
            'billable' => $internal ? false : ($data['billable'] ?? true),
            'note' => $data['note'] ?? null,
            'source' => TimeEntry::SOURCE_MANUAL,
        ]);

        return TimeEntryResource::make($entry->load(self::RELATIONS))
            ->response()->setStatusCode(201);
    }

    public function show(Request $request, TimeEntry $timeEntry): TimeEntryResource
    {
        $this->guardVisible($request, $timeEntry);

        return TimeEntryResource::make($timeEntry->load(self::RELATIONS));
    }

    public function update(TimeEntryRequest $request, TimeEntry $timeEntry): TimeEntryResource
    {
        $this->guardMutable($request, $timeEntry);
        $reason = $this->guardOtherInternalEdit($request, $timeEntry, $request->input('edit_reason'));

        $data = $request->validated();
        $started = $request->date('started_at');
        $ended = $request->date('ended_at');
        $type = $request->effectiveType();
        $internal = $type === TimeEntry::TYPE_INTERNAL;
        $effective = fn (string $field) => array_key_exists($field, $data)
            ? $data[$field]
            : $timeEntry->{$field};

        // First correction pins the original interval; later edits
        // keep pointing at what was first recorded.
        if ($timeEntry->original_started_at === null
            && (! $started->equalTo($timeEntry->started_at) || ! $ended->equalTo($timeEntry->ended_at))) {
            $timeEntry->original_started_at = $timeEntry->started_at;
            $timeEntry->original_ended_at = $timeEntry->ended_at;
            $timeEntry->original_duration_minutes = $timeEntry->duration_minutes;
        }

        $projectId = $internal ? null : $effective('project_id');

        DB::transaction(function () use ($request, $timeEntry, $data, $started, $ended, $type, $internal, $effective, $projectId, $reason) {
            $timeEntry->fill([
                'entry_type' => $type,
                'project_id' => $projectId,
                // Moving to another project without naming a task drops
                // the old task link instead of leaving a mismatch.
                'task_id' => $internal ? null : (array_key_exists('task_id', $data)
                    ? $data['task_id']
                    : ((isset($data['project_id']) && $data['project_id'] !== $timeEntry->project_id)
                        ? null
                        : $timeEntry->task_id)),
                'internal_activity_key' => $internal ? $effective('internal_activity_key') : null,
                'internal_activity_category_id' => $internal ? $effective('internal_activity_category_id') : null,
                'client_id' => $internal ? $effective('client_id') : null,
                'lead_id' => $internal ? $effective('lead_id') : null,
                'started_at' => $started,
                'ended_at' => $ended,
                'duration_minutes' => (int) $started->diffInMinutes($ended),
                'billable' => $internal ? false : ($data['billable'] ?? $timeEntry->billable),
                // Converting to internal drops any billable snapshot:
                // internal time must never be priced to a client.
                'billable_rate_snapshot' => $internal ? null : $timeEntry->billable_rate_snapshot,
                'note' => array_key_exists('note', $data) ? $data['note'] : $timeEntry->note,
                'edited_by' => $request->user()->id,
                'edited_at' => now(),
                'edit_reason' => $reason ?? $timeEntry->edit_reason,
            ])->save();

            if ($reason !== null) {
                WorkspaceAudit::record(
                    $request->user(),
                    WorkspaceAudit::TIME_ENTRY_INTERNAL_EDITED_BY_OTHER,
                    WorkspaceAudit::TARGET_TIME_ENTRY,
                    $timeEntry->id,
                    null,
                    ['reason' => $reason, 'membership_id' => $timeEntry->membership_id],
                    $request->ip(),
                );
            }
        });

        return TimeEntryResource::make($timeEntry->load(self::RELATIONS));
    }

    public function destroy(Request $request, TimeEntry $timeEntry): Response
    {
        $this->guardMutable($request, $timeEntry);
        $reason = $this->guardOtherInternalEdit($request, $timeEntry, $request->input('edit_reason'));

        DB::transaction(function () use ($request, $timeEntry, $reason) {
            if ($reason !== null) {
                WorkspaceAudit::record(
                    $request->user(),
                    WorkspaceAudit::TIME_ENTRY_INTERNAL_DELETED_BY_OTHER,
                    WorkspaceAudit::TARGET_TIME_ENTRY,
                    $timeEntry->id,
                    null,
                    ['reason' => $reason, 'membership_id' => $timeEntry->membership_id,
                        'duration_minutes' => $timeEntry->duration_minutes],
                    $request->ip(),
                );
            }
            $timeEntry->delete();
        });

        return response()->noContent();
    }

    private function seesWholeTeam(Request $request): bool
    {
        return $request->user()->hasAnyRole([Role::OWNER, Role::ADMIN, Role::PROJECT_MANAGER]);
    }

    private function guardVisible(Request $request, TimeEntry $entry): void
    {
        $own = $entry->membership_id === $request->user()->currentMembership()->id;
        abort_unless($own || $this->seesWholeTeam($request), 404);
    }

    private function guardMutable(Request $request, TimeEntry $entry): void
    {
        $own = $entry->membership_id === $request->user()->currentMembership()->id;
        if (! $own && ! $this->seesWholeTeam($request)) {
            throw new ApiException('FORBIDDEN', 403);
        }
        if ($entry->isBilled()) {
            throw new ApiException('TIME_ENTRY_BILLED_LOCKED', 422);
        }
    }

    /**
     * Lat 2 ruling: someone else's internal entry may be corrected
     * or deleted only by Owner/Admin, with a reason. Returns the
     * trimmed reason when the rule applies, null for own entries
     * and for project entries (RC-1 correction scope unchanged).
     */
    private function guardOtherInternalEdit(Request $request, TimeEntry $entry, mixed $reason): ?string
    {
        $own = $entry->membership_id === $request->user()->currentMembership()->id;
        if ($own || ! $entry->isInternal()) {
            return null;
        }
        if (! $request->user()->hasAnyRole([Role::OWNER, Role::ADMIN])) {
            throw new ApiException('FORBIDDEN', 403);
        }
        $reason = is_string($reason) ? trim($reason) : '';
        if ($reason === '') {
            throw new ApiException('TIME_ENTRY_EDIT_REASON_REQUIRED', 422, ['field' => 'edit_reason']);
        }

        return $reason;
    }
}

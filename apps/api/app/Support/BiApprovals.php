<?php

namespace App\Support;

use App\Models\ApprovalRequest;
use App\Models\ApprovalRevisionClassification;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectFile;
use App\Models\User;
use App\Models\WorkspaceAuditLog;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * BI-3 Approval Operations (BE-042, DEC-044; docs/BI_CONTRACT.md
 * section 7). One code path feeds JSON, CSV and drill-down totals.
 * Computed at read time in tenant scope; no pre-aggregation.
 *
 * Settled 2026-12-17 (all six spec questions per the proposed
 * defaults, plus the nine review supplements): cohort by sent date
 * with the completion rate always beside response metrics; median
 * is the headline, mean secondary; pending groups are never merged
 * into one overdue warning; operational and financial data are
 * permissioned independently — money keys are omitted from
 * payloads/CSV without `invoices.view`, and `invoices.view` alone
 * never opens BI-3.
 *
 * Khoi B (FIX-097) adds the revision-reason dimension to the
 * same figures() path: changes-requested rows count by primary
 * reason (the primary counts sum to the classified count),
 * secondary attachments are reported apart, and unclassified
 * rows — legacy data included — stay out of every per-reason
 * rate while their share of all revision rounds is shown as a
 * data-quality figure. Reasons are never inferred.
 *
 * Lat 5 (BI-105) adds due-date history and delivery batches:
 * on-time is judged against the original deadline and the final
 * deadline separately, with the extension count beside them, and
 * revision rounds count distinct delivery batches per approved
 * object (batch 1 sent back, batch 2 approved = 2 rounds). Rows
 * created before Lat 5 carry no original deadline and no batch;
 * they are counted as not measurable and excluded from those
 * rates — history is never invented. The older repeat-request
 * figure stays for continuity and is labelled as requests, not
 * rounds.
 */
class BiApprovals
{
    public const LONG_WAIT_DAYS = 14;

    public const DUE_SOON_DAYS = 3;

    /** Owner/Admin/PM via portal.approvals.manage; Team Member scoped. */
    public static function canAccess(User $user): bool
    {
        if ($user->hasPermission('portal.approvals.manage')) {
            return true;
        }

        // Team-Member-only visibility (DEC-016 basis): Sales and
        // Accountant hold projects.view/invoices.view with
        // unrestricted visibility but stay out of BI-3.
        return $user->hasPermission('projects.view')
            && ! Project::hasUnrestrictedVisibility($user);
    }

    /** Financial data follows invoices.view, checked independently. */
    public static function seesMoney(User $user): bool
    {
        return $user->hasPermission('invoices.view');
    }

    private static function wholeAgency(User $user): bool
    {
        return $user->hasPermission('portal.approvals.manage');
    }

    /**
     * Projects in scope: whole agency for approvals managers,
     * visible projects for a Team Member; client/project filters
     * intersect, never widen.
     *
     * @return Collection<int, Project>
     */
    public static function scopedProjects(User $user, array $filters = []): Collection
    {
        return Project::query()
            ->when(! self::wholeAgency($user), fn (Builder $q) => $q->visibleTo($user))
            ->when(! empty($filters['client_id']), fn (Builder $q) => $q->where('client_id', $filters['client_id']))
            ->when(! empty($filters['project_id']), fn (Builder $q) => $q->whereKey($filters['project_id']))
            ->with('client:id,name')
            ->orderBy('name')->orderBy('id')
            ->get(['id', 'client_id', 'name', 'status']);
    }

    /** Approval query pinned to scoped projects. */
    public static function query(User $user, array $filters = []): Builder
    {
        $projectIds = self::scopedProjects($user, $filters)->pluck('id');

        return ApprovalRequest::query()->whereIn('project_id', $projectIds);
    }

    /** Cohort: requests sent in the period (agency-local bounds). */
    public static function cohort(User $user, array $period, array $filters = []): Collection
    {
        return self::query($user, $filters)
            ->select(['id', 'agency_id', 'project_id', 'file_id', 'milestone_id',
                'status', 'created_at', 'responded_at', 'responded_by', 'due_date',
                'original_due_date', 'due_history_tracked_at', 'delivery_batch_id'])
            ->tap(fn (Builder $q) => self::withExtensionCount($q))
            ->whereBetween('created_at', BiReport::utcBounds($period['from'], $period['to']))
            ->with(['project:id,client_id,name', 'project.client:id,name',
                'file:id,version_group_id,version_number,original_name',
                'milestone:id,name', 'revisionClassifications'])
            ->orderBy('created_at')->orderBy('id')
            ->get();
    }

    /** Extension count per request in one subquery (no N+1). */
    public static function withExtensionCount(Builder $query): Builder
    {
        return $query->withCount(['dueDateChanges as extension_count' => fn (Builder $q) => $q
            ->whereNotNull('old_due_date')->whereNotNull('new_due_date')
            ->whereColumn('new_due_date', '>', 'old_due_date')]);
    }

    public static function objectType(ApprovalRequest $r): string
    {
        return $r->file_id ? 'file' : ($r->milestone_id ? 'milestone' : 'text');
    }

    /** Object key for repeat-request chaining; null for text. */
    public static function objectKey(ApprovalRequest $r): ?string
    {
        if ($r->file_id) {
            $group = $r->file?->version_group_id ?? $r->file_id;

            return "file:{$group}";
        }

        return $r->milestone_id ? "milestone:{$r->milestone_id}" : null;
    }

    /**
     * Response figures for one cohort slice. Durations only over
     * responded requests carrying responded_at; responded rows
     * missing it are counted, never treated as zero.
     */
    public static function figures(Collection $rows): array
    {
        $sent = $rows->count();
        $responded = $rows->whereIn('status', ApprovalRequest::DECISIONS);
        $approved = $responded->where('status', ApprovalRequest::STATUS_APPROVED)->count();
        $changes = $responded->where('status', ApprovalRequest::STATUS_CHANGES_REQUESTED)->count();
        $timed = $responded->whereNotNull('responded_at');
        $hours = $timed->map(fn (ApprovalRequest $r) => $r->created_at->diffInSeconds($r->responded_at) / 3600)
            ->sort()->values();
        $withDue = $timed->whereNotNull('due_date');
        $tz = BiReport::timezone();
        $respondedOn = fn (ApprovalRequest $r) => $r->responded_at->copy()
            ->setTimezone($tz)->toDateString();
        $onTime = $withDue->filter(fn (ApprovalRequest $r) => $respondedOn($r)
            <= $r->due_date->toDateString())->count();
        // Lat 5: original-deadline on-time only over tracked rows
        // that had an original deadline; legacy rows (no tracking)
        // are not measurable, tracked rows without an original
        // deadline simply have nothing to judge.
        $withOriginal = $timed->filter(fn (ApprovalRequest $r) => $r->historyTracked()
            && $r->original_due_date !== null);
        $onTimeOriginal = $withOriginal->filter(fn (ApprovalRequest $r) => $respondedOn($r)
            <= $r->original_due_date->toDateString())->count();
        $extensions = $responded->map(fn (ApprovalRequest $r) => $r->extensionCount());
        $revisionReasons = self::revisionReasonFigures(
            $responded->where('status', ApprovalRequest::STATUS_CHANGES_REQUESTED)
        );

        return array_merge([
            'sent_count' => $sent,
            'responded_count' => $responded->count(),
            'pending_in_cohort_count' => $sent - $responded->count(),
            'cohort_completion_percent' => $sent > 0
                ? round($responded->count() / $sent * 100, 2) : null,
            'approved_count' => $approved,
            'changes_requested_count' => $changes,
            'approval_rate_percent' => $responded->count() > 0
                ? round($approved / $responded->count() * 100, 2) : null,
            'changes_requested_rate_percent' => $responded->count() > 0
                ? round($changes / $responded->count() * 100, 2) : null,
            'median_response_hours' => self::median($hours),
            'mean_response_hours' => $hours->isNotEmpty() ? round($hours->avg(), 2) : null,
            'on_time_count' => $onTime,
            'responded_with_due_count' => $withDue->count(),
            'on_time_rate_percent' => $withDue->count() > 0
                ? round($onTime / $withDue->count() * 100, 2) : null,
            // Explicit final-deadline aliases (Lat 5): the plain
            // on_time_* keys above keep their settled meaning.
            'on_time_final_count' => $onTime,
            'on_time_final_rate_percent' => $withDue->count() > 0
                ? round($onTime / $withDue->count() * 100, 2) : null,
            'on_time_original_count' => $onTimeOriginal,
            'responded_with_original_due_count' => $withOriginal->count(),
            'on_time_original_rate_percent' => $withOriginal->count() > 0
                ? round($onTimeOriginal / $withOriginal->count() * 100, 2) : null,
            // Responded in cohort whose original deadline is
            // unknown (pre-Lat-5 rows): reported, never zeroed into
            // the original rate.
            'original_not_measurable_count' => $timed->filter(
                fn (ApprovalRequest $r) => ! $r->historyTracked()
            )->count(),
            'extensions_total' => (int) $extensions->sum(),
            'extended_requests_count' => $extensions->filter(fn ($c) => $c > 0)->count(),
            'extensions_max' => (int) ($extensions->max() ?? 0),
            'missing_responded_at_count' => $responded->count() - $timed->count(),
        ], $revisionReasons);
    }

    /**
     * Revision rounds by reason (Khoi B, FIX-097) over the
     * changes-requested rows of a cohort slice. Primary counts
     * sum to the classified count; per-reason percents use the
     * classified denominator only, so unclassified rows (legacy
     * included) never enter a reason rate. Attached counts include
     * secondary reasons and may exceed the revision count.
     * Unclassified share uses all revision rounds as denominator.
     * Reclassified count = classified rows whose current batch
     * superseded an earlier one (classification data quality).
     */
    public static function revisionReasonFigures(Collection $changes): array
    {
        $batches = self::currentBatches($changes);
        $classified = $batches->filter(fn (Collection $b) => $b->isNotEmpty());
        $classifiedCount = $classified->count();
        $unclassifiedCount = $changes->count() - $classifiedCount;

        $reasons = collect(ApprovalRevisionClassification::REASONS)
            ->map(function (string $code) use ($classified, $classifiedCount) {
                $primary = $classified->filter(fn (Collection $batch) => $batch
                    ->contains(fn ($row) => $row->is_primary && $row->reason_code === $code)
                )->count();
                $attached = $classified->filter(fn (Collection $batch) => $batch
                    ->contains(fn ($row) => $row->reason_code === $code)
                )->count();

                return [
                    'reason_code' => $code,
                    'primary_count' => $primary,
                    'primary_percent_of_classified' => $classifiedCount > 0
                        ? round($primary / $classifiedCount * 100, 2) : null,
                    'attached_count' => $attached,
                ];
            })->values()->all();

        return [
            'revision_classified_count' => $classifiedCount,
            'revision_unclassified_count' => $unclassifiedCount,
            'revision_unclassified_percent' => $changes->count() > 0
                ? round($unclassifiedCount / $changes->count() * 100, 2) : null,
            'revision_reclassified_count' => $classified->filter(
                fn (Collection $batch) => $batch->first()?->supersedes_batch_id !== null
            )->count(),
            'revision_reasons' => $reasons,
        ];
    }

    /**
     * Current classification batch per request id. Uses the
     * eager-loaded relation when present (cohort path), otherwise
     * one batched query — never one query per row.
     *
     * @return Collection<int, Collection>
     */
    public static function currentBatches(Collection $rows): Collection
    {
        if ($rows->isEmpty()) {
            return collect();
        }
        $loaded = $rows->every(
            fn (ApprovalRequest $r) => $r->relationLoaded('revisionClassifications')
        );
        if ($loaded) {
            return $rows->mapWithKeys(fn (ApprovalRequest $r) => [
                $r->id => RevisionClassification::currentBatch($r->revisionClassifications),
            ]);
        }
        $map = RevisionClassification::currentFor($rows->pluck('id')->all());

        return $rows->mapWithKeys(fn (ApprovalRequest $r) => [
            $r->id => $map[$r->id] ?? collect(),
        ]);
    }

    /** Primary reason code of one request, null when unclassified. */
    public static function primaryReason(ApprovalRequest $r): ?string
    {
        $batch = $r->relationLoaded('revisionClassifications')
            ? RevisionClassification::currentBatch($r->revisionClassifications)
            : (RevisionClassification::currentFor([$r->id])[$r->id] ?? collect());
        $primary = $batch->firstWhere('is_primary', true) ?? $batch->first();

        return $primary?->reason_code;
    }

    /** Median of a sorted numeric collection; null when empty. */
    public static function median(Collection $sorted): ?float
    {
        $n = $sorted->count();
        if ($n === 0) {
            return null;
        }
        $mid = intdiv($n, 2);

        return round($n % 2 === 1
            ? (float) $sorted[$mid]
            : ((float) $sorted[$mid - 1] + (float) $sorted[$mid]) / 2, 2);
    }

    /**
     * Repeat requests per object up to an approval in the period,
     * plus the internal-processing estimate (changes requested ->
     * next request sent on the same object, next sent in period).
     * Text approvals cannot chain and are reported as excluded.
     */
    public static function repeatFigures(User $user, array $period, array $filters = []): array
    {
        $bounds = BiReport::utcBounds($period['from'], $period['to']);
        $approvedInPeriod = self::query($user, $filters)
            ->where('status', ApprovalRequest::STATUS_APPROVED)
            ->whereBetween('responded_at', $bounds)
            ->with('file:id,version_group_id')
            ->orderBy('responded_at')->orderBy('id')->get();
        $textExcluded = $approvedInPeriod->filter(fn ($r) => self::objectKey($r) === null)->count();
        $chained = $approvedInPeriod->filter(fn ($r) => self::objectKey($r) !== null);

        // Every request on the chained objects, one batch query.
        $fileGroups = $chained->filter(fn ($r) => $r->file_id)
            ->map(fn ($r) => $r->file?->version_group_id ?? $r->file_id)->unique();
        $milestoneIds = $chained->pluck('milestone_id')->filter()->unique();
        $siblings = collect();
        if ($fileGroups->isNotEmpty() || $milestoneIds->isNotEmpty()) {
            $siblings = self::query($user, $filters)
                ->where(function (Builder $q) use ($fileGroups, $milestoneIds) {
                    $q->when($fileGroups->isNotEmpty(), fn (Builder $w) => $w->orWhereHas(
                        'file', fn (Builder $f) => $f->whereIn('version_group_id', $fileGroups)
                    ))->when($milestoneIds->isNotEmpty(), fn (Builder $w) => $w
                        ->orWhereIn('milestone_id', $milestoneIds));
                })
                ->with('file:id,version_group_id')
                ->orderBy('created_at')->orderBy('id')->get()
                ->groupBy(fn (ApprovalRequest $r) => self::objectKey($r));
        }

        $counts = $chained->map(function (ApprovalRequest $approval) use ($siblings) {
            $chain = $siblings->get(self::objectKey($approval), collect());

            return $chain->filter(fn (ApprovalRequest $r) => $r->created_at->lte($approval->created_at)
                && ($r->created_at->lt($approval->created_at) || $r->id <= $approval->id))->count();
        });

        return [
            'approved_objects_count' => $counts->count(),
            'average_requests_per_approved_object' => $counts->isNotEmpty()
                ? round($counts->avg(), 2) : null,
            'distribution' => [
                'one' => $counts->filter(fn ($c) => $c === 1)->count(),
                'two' => $counts->filter(fn ($c) => $c === 2)->count(),
                'three_plus' => $counts->filter(fn ($c) => $c >= 3)->count(),
            ],
            'text_approvals_excluded_count' => $textExcluded,
            'internal_processing' => self::internalProcessing($user, $period, $filters),
        ];
    }

    /**
     * Estimate only: changes-requested response -> next request on
     * the same object sent in the period. Preparation before the
     * first send and client view time are not stored anywhere.
     */
    private static function internalProcessing(User $user, array $period, array $filters): array
    {
        $bounds = BiReport::utcBounds($period['from'], $period['to']);
        $sentInPeriod = self::query($user, $filters)
            ->whereBetween('created_at', $bounds)
            ->where(fn (Builder $q) => $q->whereNotNull('file_id')->orWhereNotNull('milestone_id'))
            ->with('file:id,version_group_id')
            ->orderBy('created_at')->orderBy('id')->get();
        if ($sentInPeriod->isEmpty()) {
            return ['pairs_count' => 0, 'median_hours' => null, 'mean_hours' => null];
        }
        $keys = $sentInPeriod->map(fn ($r) => self::objectKey($r))->unique();
        $fileGroups = $sentInPeriod->filter(fn ($r) => $r->file_id)
            ->map(fn ($r) => $r->file?->version_group_id ?? $r->file_id)->unique();
        $milestoneIds = $sentInPeriod->pluck('milestone_id')->filter()->unique();
        $all = self::query($user, $filters)
            ->where(function (Builder $q) use ($fileGroups, $milestoneIds) {
                $q->when($fileGroups->isNotEmpty(), fn (Builder $w) => $w->orWhereHas(
                    'file', fn (Builder $f) => $f->whereIn('version_group_id', $fileGroups)
                ))->when($milestoneIds->isNotEmpty(), fn (Builder $w) => $w
                    ->orWhereIn('milestone_id', $milestoneIds));
            })
            ->with('file:id,version_group_id')
            ->orderBy('created_at')->orderBy('id')->get()
            ->groupBy(fn (ApprovalRequest $r) => self::objectKey($r));

        $gaps = collect();
        foreach ($keys as $key) {
            $chain = $all->get($key, collect())->values();
            foreach ($chain as $i => $row) {
                if ($i === 0 || ! $row->created_at->between($bounds[0], $bounds[1])) {
                    continue;
                }
                $prev = $chain[$i - 1];
                if ($prev->status === ApprovalRequest::STATUS_CHANGES_REQUESTED && $prev->responded_at) {
                    $gaps->push($prev->responded_at->diffInSeconds($row->created_at) / 3600);
                }
            }
        }
        $gaps = $gaps->sort()->values();

        return [
            'pairs_count' => $gaps->count(),
            'median_hours' => self::median($gaps),
            'mean_hours' => $gaps->isNotEmpty() ? round($gaps->avg(), 2) : null,
        ];
    }

    /**
     * Revision rounds by delivery batch (Lat 5, BI-105): for each
     * object approved in the period, count the distinct batches
     * that carried a request for it up to that approval — batch 1
     * sent back for changes and batch 2 approved reads as 2 rounds,
     * however many requests each batch held. An object whose chain
     * contains a pre-Lat-5 request without a batch is not
     * measurable and is counted apart, never averaged in. Text
     * approvals still cannot chain across batches and are reported
     * as excluded.
     */
    public static function batchRoundFigures(User $user, array $period, array $filters = []): array
    {
        $bounds = BiReport::utcBounds($period['from'], $period['to']);
        $approvedInPeriod = self::query($user, $filters)
            ->where('status', ApprovalRequest::STATUS_APPROVED)
            ->whereBetween('responded_at', $bounds)
            ->with('file:id,version_group_id')
            ->orderBy('responded_at')->orderBy('id')->get();
        $textExcluded = $approvedInPeriod->filter(fn ($r) => self::objectKey($r) === null)->count();
        $chained = $approvedInPeriod->filter(fn ($r) => self::objectKey($r) !== null);

        $fileGroups = $chained->filter(fn ($r) => $r->file_id)
            ->map(fn ($r) => $r->file?->version_group_id ?? $r->file_id)->unique();
        $milestoneIds = $chained->pluck('milestone_id')->filter()->unique();
        $siblings = collect();
        if ($fileGroups->isNotEmpty() || $milestoneIds->isNotEmpty()) {
            $siblings = self::query($user, $filters)
                ->where(function (Builder $q) use ($fileGroups, $milestoneIds) {
                    $q->when($fileGroups->isNotEmpty(), fn (Builder $w) => $w->orWhereHas(
                        'file', fn (Builder $f) => $f->whereIn('version_group_id', $fileGroups)
                    ))->when($milestoneIds->isNotEmpty(), fn (Builder $w) => $w
                        ->orWhereIn('milestone_id', $milestoneIds));
                })
                ->with('file:id,version_group_id')
                ->orderBy('created_at')->orderBy('id')->get()
                ->groupBy(fn (ApprovalRequest $r) => self::objectKey($r));
        }

        $rounds = collect();
        $notMeasurable = 0;
        foreach ($chained as $approval) {
            $chain = $siblings->get(self::objectKey($approval), collect())
                ->filter(fn (ApprovalRequest $r) => $r->created_at->lte($approval->created_at)
                    && ($r->created_at->lt($approval->created_at) || $r->id <= $approval->id));
            if ($chain->contains(fn (ApprovalRequest $r) => $r->delivery_batch_id === null)) {
                $notMeasurable++;

                continue;
            }
            $rounds->push($chain->pluck('delivery_batch_id')->unique()->count());
        }

        return [
            'approved_objects_count' => $rounds->count(),
            'average_batches_per_approved_object' => $rounds->isNotEmpty()
                ? round($rounds->avg(), 2) : null,
            'distribution' => [
                'one' => $rounds->filter(fn ($c) => $c === 1)->count(),
                'two' => $rounds->filter(fn ($c) => $c === 2)->count(),
                'three_plus' => $rounds->filter(fn ($c) => $c >= 3)->count(),
            ],
            'not_measurable_count' => $notMeasurable,
            'text_approvals_excluded_count' => $textExcluded,
        ];
    }

    /**
     * Pending backlog at read time. Groups overlap by design and
     * are never merged: overdue, due today, due soon (1-3 days),
     * long wait (over 14 days), long wait without a due date.
     */
    public static function pendingReport(User $user, array $filters = []): array
    {
        $rows = self::query($user, $filters)
            ->where('status', ApprovalRequest::STATUS_PENDING)
            ->with(['project:id,client_id,name', 'project.client:id,name'])
            ->orderBy('created_at')->orderBy('id')->get();
        $tz = BiReport::timezone();
        $today = Carbon::now($tz)->toDateString();
        $now = Carbon::now('UTC');

        $ageDays = fn (ApprovalRequest $r) => $r->created_at->diffInSeconds($now) / 86400;
        $dueInDays = function (ApprovalRequest $r) use ($today) {
            if (! $r->due_date) {
                return null;
            }

            return (int) Carbon::parse($today, 'UTC')
                ->diffInDays(Carbon::parse($r->due_date->toDateString(), 'UTC'), false);
        };

        $groups = [
            'pending_count' => $rows->count(),
            'overdue_count' => $rows->filter(fn ($r) => ($d = $dueInDays($r)) !== null && $d < 0)->count(),
            'due_today_count' => $rows->filter(fn ($r) => $dueInDays($r) === 0)->count(),
            'due_soon_count' => $rows->filter(fn ($r) => ($d = $dueInDays($r)) !== null
                && $d >= 1 && $d <= self::DUE_SOON_DAYS)->count(),
            'long_wait_count' => $rows->filter(fn ($r) => $ageDays($r) > self::LONG_WAIT_DAYS)->count(),
            'long_wait_no_due_count' => $rows->filter(fn ($r) => $ageDays($r) > self::LONG_WAIT_DAYS
                && ! $r->due_date)->count(),
            'no_due_date_count' => $rows->whereNull('due_date')->count(),
            'reminded_count' => $rows->filter(fn ($r) => $r->reminder_due_sent_at
                || $r->reminder_overdue_sent_at)->count(),
        ];
        $buckets = ['0_3' => 0, '4_7' => 0, '8_14' => 0, 'over_14' => 0];
        foreach ($rows as $r) {
            $age = $ageDays($r);
            $buckets[$age <= 3 ? '0_3' : ($age <= 7 ? '4_7' : ($age <= 14 ? '8_14' : 'over_14'))]++;
        }
        $oldest = $rows->first();

        return array_merge($groups, [
            'warning_long_wait' => $groups['long_wait_count'] > 0,
            'age_buckets' => collect($buckets)->map(fn ($count, $bucket) => [
                'bucket' => $bucket, 'count' => $count,
            ])->values()->all(),
            'oldest' => $oldest ? [
                'id' => $oldest->id,
                'title' => $oldest->title,
                'project_id' => $oldest->project_id,
                'project_name' => $oldest->project?->name,
                'client_name' => $oldest->project?->client?->name,
                'created_at' => $oldest->created_at->toIso8601String(),
                'age_days' => (int) floor($ageDays($oldest)),
                'due_date' => $oldest->due_date?->toDateString(),
            ] : null,
        ]);
    }

    /**
     * Armed download-lock logical files at read time, batched:
     * outstanding invoices load once per project set, never one
     * DownloadLock::state() call per file. The state rules mirror
     * DownloadLock exactly (staff files, issued balance > 0).
     * Money keys exist only with invoices.view.
     */
    public static function lockedFiles(User $user, array $filters = []): array
    {
        $projects = self::scopedProjects($user, $filters);
        $files = ProjectFile::query()
            ->whereIn('project_id', $projects->pluck('id'))
            ->where('uploader_kind', ProjectFile::UPLOADER_STAFF)
            ->where('download_locked', true)
            ->currentVersions()
            ->with(['project:id,client_id,name,status', 'project.client:id,name'])
            ->orderBy('project_id')->orderBy('original_name')->orderBy('id')
            ->get();

        $projectIds = $files->pluck('project_id')->unique();
        $outstanding = Invoice::query()
            ->whereIn('project_id', $projectIds)
            ->where('status', Invoice::STATUS_SENT)
            ->withSum('payments', 'amount')
            ->orderBy('due_date')->orderBy('id')->get()
            ->filter(fn (Invoice $i) => $i->balanceDue() > 0)
            ->groupBy('project_id');
        $everPaid = Invoice::query()
            ->whereIn('project_id', $projectIds)
            ->where('status', Invoice::STATUS_PAID)
            ->pluck('project_id')->unique();
        $money = self::seesMoney($user);

        $rows = $files->map(function (ProjectFile $file) use ($outstanding, $everPaid, $money) {
            $invoices = $outstanding->get($file->project_id, collect());
            $effective = $invoices->isNotEmpty();
            $row = [
                'file_id' => $file->id,
                'file_name' => $file->original_name,
                'version_number' => $file->version_number,
                'project_id' => $file->project_id,
                'project_name' => $file->project?->name,
                'project_status' => $file->project?->status,
                'client_id' => $file->project?->client_id,
                'client_name' => $file->project?->client?->name,
                'client_visible' => (bool) $file->client_visible,
                'effective_locked' => $effective,
                'reason' => $effective
                    ? DownloadLock::REASON_OUTSTANDING
                    : ($everPaid->contains($file->project_id)
                        ? DownloadLock::REASON_PAYMENT_COMPLETE
                        : DownloadLock::REASON_NO_OUTSTANDING),
            ];
            if ($money) {
                $row['outstanding_invoices'] = $invoices->map(fn (Invoice $i) => [
                    'id' => $i->id,
                    'number' => $i->number,
                    'balance_due' => BiReport::fmt($i->balanceDue()),
                    'due_date' => $i->due_date?->toDateString(),
                ])->values()->all();
                $row['outstanding_balance'] = BiReport::fmt(
                    (float) $invoices->sum(fn (Invoice $i) => $i->balanceDue())
                );
            }

            return $row;
        });

        $lockedProjectIds = $rows->where('effective_locked', true)->pluck('project_id')->unique();
        $totals = [
            'armed_count' => $rows->count(),
            'effective_locked_count' => $rows->where('effective_locked', true)->count(),
            'armed_but_downloadable_count' => $rows->where('effective_locked', false)->count(),
            'hidden_from_portal_count' => $rows->where('client_visible', false)->count(),
            'closed_project_count' => $rows->filter(fn ($r) => in_array(
                $r['project_status'], [Project::STATUS_COMPLETED, Project::STATUS_CANCELLED], true
            ))->count(),
        ];
        if ($money) {
            $behind = collect($outstanding->all())->only($lockedProjectIds->all())->flatten(1);
            $totals['outstanding_invoice_count'] = $behind->count();
            $totals['outstanding_balance_total'] = BiReport::fmt(
                (float) $behind->sum(fn (Invoice $i) => $i->balanceDue())
            );
            $totals['currency'] = BiReport::currency();
        }

        return ['rows' => $rows->values()->all(), 'totals' => $totals];
    }

    /** Manual unlocks (audit manual=true) inside the period, scoped. */
    public static function manualUnlocks(User $user, array $period, array $filters = []): int
    {
        $projectIds = self::scopedProjects($user, $filters)->pluck('id')->all();

        return WorkspaceAuditLog::query()
            ->where('action', WorkspaceAudit::FILE_DOWNLOAD_UNLOCKED)
            ->whereBetween('created_at', BiReport::utcBounds($period['from'], $period['to']))
            ->get(['metadata'])
            ->filter(fn ($log) => ($log->metadata['manual'] ?? false) === true
                && in_array($log->metadata['project_id'] ?? null, $projectIds, true))
            ->count();
    }

    /** Data-quality signals for the period cohort + backlog. */
    public static function dataQuality(Collection $cohort, array $pending): array
    {
        $responded = $cohort->whereIn('status', ApprovalRequest::DECISIONS);
        $figures = self::revisionReasonFigures(
            $responded->where('status', ApprovalRequest::STATUS_CHANGES_REQUESTED)
        );

        return [
            'pending_without_due_date_count' => $pending['no_due_date_count'],
            'long_wait_no_due_count' => $pending['long_wait_no_due_count'],
            'text_requests_count' => $cohort->filter(
                fn ($r) => self::objectType($r) === 'text'
            )->count(),
            'missing_responded_at_count' => $responded->whereNull('responded_at')->count(),
            'missing_responded_by_count' => $responded->whereNull('responded_by')->count(),
            // Lat 5: pre-history rows in the cohort — original
            // deadline and batch unknown, shown as not measurable.
            'legacy_without_history_count' => $cohort->filter(
                fn ($r) => ! $r->historyTracked()
            )->count(),
            'legacy_without_batch_count' => $cohort->whereNull('delivery_batch_id')->count(),
            // Khoi B: unclassified revision rounds in the cohort
            // and how many classifications were later revised.
            'unclassified_revisions_count' => $figures['revision_unclassified_count'],
            'unclassified_revisions_percent' => $figures['revision_unclassified_percent'],
            'reclassified_revisions_count' => $figures['revision_reclassified_count'],
        ];
    }
}

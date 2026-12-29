<?php

namespace App\Support;

use App\Models\Project;
use App\Models\ScopeChange;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Scope-change presentation and totals (Khoi B, FIX-097, DEC-048).
 * One code path for the staff list, the Portal list and the
 * project reconciliation figures, with the money cut and the
 * internal-note cut applied here so no surface can leak them:
 * - budget_delta is null unless the viewer holds
 *   projects.finance.view (Owner/Admin/Sales/Accountant); PM and
 *   Team Member payloads carry no money. Profit stays Owner-only
 *   elsewhere and is never part of a scope change.
 * - internal_note, confirmation_source and the confirmer are
 *   staff-only; Portal payloads omit them entirely.
 *
 * Totals: only agreed rows count into the official adjustment.
 * Draft + pending_client rows are proposals, summed apart.
 * Rejected/cancelled count nowhere. A delta left null on a row
 * contributes nothing to that aspect (unchanged), while an
 * explicit 0 is a confirmed no-change — both sum the same, but
 * the row payload keeps null vs 0 distinct. When no row in a
 * group carries an aspect at all, the group total for that aspect
 * is null (not recorded), never a fabricated zero.
 */
class ScopeChanges
{
    /** Budget figures follow the project finance gate. */
    public static function seesMoney(User $user): bool
    {
        return $user->hasPermission('projects.finance.view');
    }

    /**
     * One scope change for staff ($portal = false) or the client
     * Portal ($portal = true, internal fields omitted).
     */
    public static function present(ScopeChange $change, bool $seesMoney, bool $portal = false): array
    {
        $person = fn ($user) => $user
            ? ['id' => $user->id, 'name' => $user->name]
            : null;

        $payload = [
            'id' => $change->id,
            'project_id' => $change->project_id,
            'approval_request_id' => $change->approval_request_id,
            'approval_title' => $change->relationLoaded('approvalRequest')
                ? $change->approvalRequest?->title
                : null,
            'supersedes_id' => $change->supersedes_id,
            'title' => $change->title,
            'description' => $change->description,
            'origin' => $change->origin,
            'reason' => $change->reason,
            'estimated_minutes_delta' => $change->estimated_minutes_delta,
            'budget_delta' => $seesMoney && $change->budget_delta !== null
                ? number_format((float) $change->budget_delta, 2, '.', '')
                : null,
            'due_date_delta_days' => $change->due_date_delta_days,
            'new_due_date' => $change->new_due_date?->toDateString(),
            'status' => $change->status,
            'agreement_kind' => $change->agreement_kind,
            'proposed_by' => $person($change->relationLoaded('proposer') ? $change->proposer : null),
            'sent_at' => $change->sent_at?->toISOString(),
            'responded_by' => $person($change->relationLoaded('responder') ? $change->responder : null),
            'responded_at' => $change->responded_at?->toISOString(),
            'response_note' => $change->response_note,
            'created_at' => $change->created_at?->toISOString(),
            'updated_at' => $change->updated_at?->toISOString(),
        ];

        if (! $portal) {
            $payload['internal_note'] = $change->internal_note;
            $payload['confirmation_source'] = $change->confirmation_source;
            $payload['confirmed_by'] = $person(
                $change->relationLoaded('confirmer') ? $change->confirmer : null
            );
            $payload['sent_by'] = $person(
                $change->relationLoaded('sender') ? $change->sender : null
            );
        }

        return $payload;
    }

    /** Append-only history rows for one scope change (staff only). */
    public static function presentHistory(ScopeChange $change): array
    {
        return $change->history->map(fn ($entry) => [
            'id' => $entry->id,
            'action' => $entry->action,
            'from_status' => $entry->from_status,
            'to_status' => $entry->to_status,
            'changes' => $entry->changes,
            'note' => $entry->note,
            'actor' => $entry->relationLoaded('actor') && $entry->actor
                ? ['id' => $entry->actor->id, 'name' => $entry->actor->name]
                : null,
            'created_at' => $entry->created_at?->toISOString(),
        ])->values()->all();
    }

    /**
     * Reconciliation figures for a project: original + agreed =
     * current, proposals apart. Hours original comes from the
     * estimate history (the first recorded value; a project whose
     * estimate was first set later reports that first value, and
     * one with no estimate at all reports null — missing, never
     * zero). Budget has no history (settled default 3): the
     * current budget field is shown as-is with the agreed
     * adjustment beside it for reconciliation, never a derived
     * original. Money keys are null without the finance gate.
     */
    public static function totals(Project $project, bool $seesMoney): array
    {
        $changes = $project->scopeChanges()->get();
        $agreed = $changes->where('status', ScopeChange::STATUS_AGREED);
        $proposed = $changes->whereIn('status', [
            ScopeChange::STATUS_DRAFT, ScopeChange::STATUS_PENDING_CLIENT,
        ]);
        $pendingClient = $changes->where('status', ScopeChange::STATUS_PENDING_CLIENT);

        $originalMinutes = self::originalEstimatedMinutes($project);
        $agreedMinutes = self::sumAspect($agreed, 'estimated_minutes_delta');
        $currentMinutes = $project->estimated_minutes !== null
            ? (int) $project->estimated_minutes
            : null;

        return [
            'hours' => [
                'original_minutes' => $originalMinutes,
                'agreed_delta_minutes' => $agreedMinutes,
                'proposed_delta_minutes' => self::sumAspect($proposed, 'estimated_minutes_delta'),
                'current_minutes' => $currentMinutes,
                // Original + agreed, when both are known: the figure
                // the current estimate should reconcile against.
                'reconciled_minutes' => $originalMinutes !== null && $agreedMinutes !== null
                    ? $originalMinutes + $agreedMinutes
                    : null,
                'reconciles' => $originalMinutes !== null && $agreedMinutes !== null
                    && $currentMinutes !== null
                    ? $originalMinutes + $agreedMinutes === $currentMinutes
                    : null,
            ],
            'budget' => [
                'current_budget' => $seesMoney && $project->budget !== null
                    ? number_format((float) $project->budget, 2, '.', '')
                    : null,
                'agreed_delta' => $seesMoney
                    ? self::sumMoney($agreed)
                    : null,
                'proposed_delta' => $seesMoney
                    ? self::sumMoney($proposed)
                    : null,
            ],
            'due_date' => [
                'current_due_date' => $project->due_date?->toDateString(),
                'agreed_delta_days' => self::sumAspect($agreed, 'due_date_delta_days'),
                'proposed_delta_days' => self::sumAspect($proposed, 'due_date_delta_days'),
            ],
            'counts' => [
                'draft' => $changes->where('status', ScopeChange::STATUS_DRAFT)->count(),
                'pending_client' => $pendingClient->count(),
                'agreed' => $agreed->count(),
                'rejected' => $changes->where('status', ScopeChange::STATUS_REJECTED)->count(),
                'cancelled' => $changes->where('status', ScopeChange::STATUS_CANCELLED)->count(),
            ],
        ];
    }

    /**
     * The first estimated-minutes value ever recorded for the
     * project (old_minutes of the earliest history row when the
     * estimate existed before tracking, otherwise its new value).
     * Null when no estimate was ever set.
     */
    public static function originalEstimatedMinutes(Project $project): ?int
    {
        $first = $project->estimateHistory()->reorder('id')->first();
        if ($first) {
            $value = $first->old_minutes ?? $first->new_minutes;

            return $value !== null ? (int) $value : null;
        }

        return $project->estimated_minutes !== null
            ? (int) $project->estimated_minutes
            : null;
    }

    /**
     * Sum one nullable integer aspect over a group; null when no
     * row in the group records the aspect at all.
     *
     * @param  Collection<int, ScopeChange>  $rows
     */
    private static function sumAspect(Collection $rows, string $field): ?int
    {
        $recorded = $rows->whereNotNull($field);
        if ($recorded->isEmpty()) {
            return null;
        }

        return (int) $recorded->sum($field);
    }

    /**
     * Sum budget deltas as a fixed-point string; null when no row
     * records a budget aspect.
     *
     * @param  Collection<int, ScopeChange>  $rows
     */
    private static function sumMoney(Collection $rows): ?string
    {
        $recorded = $rows->whereNotNull('budget_delta');
        if ($recorded->isEmpty()) {
            return null;
        }

        return number_format(
            round((float) $recorded->sum(fn (ScopeChange $c) => (float) $c->budget_delta), 2),
            2, '.', ''
        );
    }
}

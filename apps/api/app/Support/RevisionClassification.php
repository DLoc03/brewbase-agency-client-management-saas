<?php

namespace App\Support;

use App\Models\ApprovalRevisionClassification;
use Illuminate\Support\Collection;

/**
 * Revision-reason classification reads (Khoi B, FIX-097, DEC-048).
 * Classification rows are append-only batches: the current
 * classification of a request is its newest batch (several reasons,
 * exactly one primary); earlier batches are history. A request
 * with no rows is unclassified — legacy data included — and is
 * never inferred into a reason. BI-3 counts revision rounds by
 * primary reason and reports secondary attachments apart, so the
 * primary counts always sum to the classified revision count.
 */
class RevisionClassification
{
    /**
     * Rows of the newest batch in a classification row set,
     * primary first. Empty when unclassified.
     *
     * @param  Collection<int, ApprovalRevisionClassification>  $rows
     * @return Collection<int, ApprovalRevisionClassification>
     */
    public static function currentBatch(Collection $rows): Collection
    {
        if ($rows->isEmpty()) {
            return collect();
        }
        $latest = $rows->sortBy([
            ['classified_at', 'asc'],
            ['id', 'asc'],
        ])->last();

        return $rows->where('batch_id', $latest->batch_id)
            ->sortByDesc('is_primary')->values();
    }

    /**
     * Current classification batches for many requests in one
     * query, keyed by approval request id. Requests without rows
     * are absent from the map (unclassified).
     *
     * @param  array<int, int>  $approvalIds
     * @return array<int, Collection<int, ApprovalRevisionClassification>>
     */
    public static function currentFor(array $approvalIds): array
    {
        if ($approvalIds === []) {
            return [];
        }
        $rows = ApprovalRevisionClassification::query()
            ->whereIn('approval_request_id', $approvalIds)
            ->with('classifier:id,name')
            ->orderBy('classified_at')->orderBy('id')
            ->get()
            ->groupBy('approval_request_id');

        $map = [];
        foreach ($rows as $approvalId => $group) {
            $map[(int) $approvalId] = self::currentBatch($group);
        }

        return $map;
    }

    /**
     * Staff payload for one current batch; null when unclassified.
     * Internal only — the Portal never receives classification data.
     *
     * @param  Collection<int, ApprovalRevisionClassification>  $batch
     */
    public static function present(Collection $batch): ?array
    {
        if ($batch->isEmpty()) {
            return null;
        }
        $primary = $batch->firstWhere('is_primary', true) ?? $batch->first();
        $first = $batch->first();

        return [
            'batch_id' => $first->batch_id,
            'primary_reason' => $primary->reason_code,
            'reasons' => $batch->map(fn (ApprovalRevisionClassification $row) => [
                'reason_code' => $row->reason_code,
                'is_primary' => (bool) $row->is_primary,
                'note' => $row->note,
            ])->values()->all(),
            'classified_by' => $first->relationLoaded('classifier') && $first->classifier
                ? ['id' => $first->classifier->id, 'name' => $first->classifier->name]
                : null,
            'classified_at' => $first->classified_at?->toISOString(),
            'is_revision' => $first->supersedes_batch_id !== null,
        ];
    }

    /**
     * Full append-only history, newest batch first, for the
     * classification history endpoint.
     *
     * @param  Collection<int, ApprovalRevisionClassification>  $rows
     */
    public static function presentHistory(Collection $rows): array
    {
        return $rows->groupBy('batch_id')
            ->sortByDesc(fn (Collection $batch) => $batch->max('id'))
            ->map(function (Collection $batch) {
                $presented = self::present(
                    $batch->sortByDesc('is_primary')->values()
                );
                $first = $batch->first();

                return array_merge($presented ?? [], [
                    'change_reason' => $first->change_reason,
                    'supersedes_batch_id' => $first->supersedes_batch_id,
                ]);
            })
            ->values()->all();
    }
}

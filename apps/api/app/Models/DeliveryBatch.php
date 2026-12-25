<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One hand-over send to the client (Lat 5, BI-105, DEC-045): the
 * files, versions and milestones sent together share a batch, and
 * each approval request belongs to one batch. Sending without
 * picking an existing batch auto-creates one (settled default Q6),
 * so revision rounds can be counted in batches instead of being
 * inferred from request counts.
 *
 * Status is derived at read time from the batch's requests, never
 * stored: completed only when every request is approved — one file
 * sent back for changes keeps the whole batch incomplete.
 */
class DeliveryBatch extends Model
{
    use BelongsToAgency, HasFactory;

    public const STATUS_PENDING = 'pending';

    public const STATUS_CHANGES_REQUESTED = 'changes_requested';

    public const STATUS_COMPLETED = 'completed';

    protected $fillable = [
        'agency_id', 'project_id', 'title', 'created_by',
    ];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approvalRequests(): HasMany
    {
        return $this->hasMany(ApprovalRequest::class, 'delivery_batch_id');
    }

    /**
     * Derived status from a set of request statuses (loaded
     * relation or plain values), so list endpoints can compute it
     * without hydrating every request.
     *
     * @param  iterable<string>  $statuses
     */
    public static function statusFrom(iterable $statuses): string
    {
        $all = collect($statuses);
        if ($all->isNotEmpty()
            && $all->every(fn ($s) => $s === ApprovalRequest::STATUS_APPROVED)) {
            return self::STATUS_COMPLETED;
        }
        if ($all->contains(ApprovalRequest::STATUS_CHANGES_REQUESTED)) {
            return self::STATUS_CHANGES_REQUESTED;
        }

        return self::STATUS_PENDING;
    }

    public function status(): string
    {
        $statuses = $this->relationLoaded('approvalRequests')
            ? $this->approvalRequests->pluck('status')
            : $this->approvalRequests()->pluck('status');

        return self::statusFrom($statuses);
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A simple client approval request on a project (docs/
 * PORTAL_CONTRACT.md section 2.4, DEC-028): the agency asks the
 * client to approve a file, a milestone or a written hand-over. A
 * request is answered exactly once — the first response wins and the
 * record is immutable afterwards; asking again means a new request.
 */
class ApprovalRequest extends Model
{
    use BelongsToAgency, HasFactory, SoftDeletes;

    public const STATUS_PENDING = 'pending';

    public const STATUS_APPROVED = 'approved';

    public const STATUS_CHANGES_REQUESTED = 'changes_requested';

    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_APPROVED,
        self::STATUS_CHANGES_REQUESTED,
    ];

    /** Relations every approval payload carries (staff + Portal). */
    public const RESOURCE_RELATIONS = [
        'creator', 'responder', 'file', 'agency',
        'deliveryBatch.approvalRequests:id,delivery_batch_id,status',
        'dueDateChanges.changer:id,name',
        // Khoi B (FIX-097): classification rows load on both
        // surfaces but the resource only emits them to staff —
        // the Portal never receives internal labels.
        'revisionClassifications.classifier:id,name',
    ];

    /** Decisions a client may send when responding. */
    public const DECISIONS = [
        self::STATUS_APPROVED,
        self::STATUS_CHANGES_REQUESTED,
    ];

    protected $fillable = [
        'agency_id', 'project_id', 'file_id', 'milestone_id', 'title',
        'description', 'created_by', 'status', 'response_comment',
        'responded_by', 'responded_at', 'due_date',
        'reminder_due_sent_at', 'reminder_overdue_sent_at',
        'delivery_batch_id', 'original_due_date',
        'due_history_tracked_at',
    ];

    protected function casts(): array
    {
        return [
            'responded_at' => 'datetime',
            'due_date' => 'date',
            'reminder_due_sent_at' => 'datetime',
            'reminder_overdue_sent_at' => 'datetime',
            'original_due_date' => 'date',
            'due_history_tracked_at' => 'datetime',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function file(): BelongsTo
    {
        return $this->belongsTo(ProjectFile::class, 'file_id');
    }

    public function milestone(): BelongsTo
    {
        return $this->belongsTo(Milestone::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function responder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responded_by');
    }

    public function deliveryBatch(): BelongsTo
    {
        return $this->belongsTo(DeliveryBatch::class, 'delivery_batch_id');
    }

    public function dueDateChanges(): HasMany
    {
        return $this->hasMany(ApprovalDueDateChange::class)
            ->orderBy('created_at')->orderBy('id');
    }

    /**
     * Revision-reason classification rows (Khoi B, FIX-097):
     * append-only batches, newest batch is the current
     * classification; no rows means unclassified.
     */
    public function revisionClassifications(): HasMany
    {
        return $this->hasMany(ApprovalRevisionClassification::class)
            ->orderBy('classified_at')->orderBy('id');
    }

    /** Scope changes linked to this request (optional link). */
    public function scopeChanges(): HasMany
    {
        return $this->hasMany(ScopeChange::class);
    }

    /**
     * Lat 5 (BI-105): requests created since due-date history
     * shipped carry due_history_tracked_at; older rows keep it null
     * and their original deadline / batch are unknown — reported as
     * not measurable, never reconstructed.
     */
    public function historyTracked(): bool
    {
        return $this->due_history_tracked_at !== null;
    }

    /** Extensions = deadline moves to a later date (old set). */
    public function extensionCount(): int
    {
        if (isset($this->attributes['extension_count'])) {
            return (int) $this->attributes['extension_count'];
        }
        $changes = $this->relationLoaded('dueDateChanges')
            ? $this->dueDateChanges
            : $this->dueDateChanges()->get();

        return $changes->filter(
            fn (ApprovalDueDateChange $c) => $c->isExtension()
        )->count();
    }

    public function isPending(): bool
    {
        return $this->status === self::STATUS_PENDING;
    }

    /**
     * Overdue is derived at read time (DEC-042 AP-2), never stored:
     * a pending request whose due date has passed in the agency's
     * own timezone. Due today is not overdue yet.
     */
    public function isOverdue(?string $timezone = null): bool
    {
        if (! $this->isPending() || ! $this->due_date) {
            return false;
        }

        $timezone ??= $this->agency?->timezone ?: config('app.timezone');

        return $this->due_date->toDateString() < now($timezone)->toDateString();
    }
}

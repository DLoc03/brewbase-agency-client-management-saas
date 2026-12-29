<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A scope change on a project (Khoi B, FIX-097, DEC-048): work,
 * hours, deadline or budget beyond what was agreed, recorded as
 * its own record — optionally linked to an approval request, but
 * creatable independently. A revision round is not necessarily a
 * scope change, and a scope change need not come from a revision.
 *
 * Deltas are nullable: null means the aspect does not change, 0
 * means confirmed no change, a negative value narrows the scope.
 * Only agreed rows count into official totals; draft and
 * pending_client rows are proposals shown apart. Agreeing never
 * rewrites the project's budget, estimated_minutes or due_date —
 * official figures are presented as original + agreed = current,
 * so a hand edit of the base fields can never double-count.
 * agreement_kind separates how an agreed row was agreed: the
 * client confirmed on the Portal, staff recorded an off-Portal
 * confirmation with its source, or the change was agreed
 * internally without involving the client.
 */
class ScopeChange extends Model
{
    use BelongsToAgency, HasFactory, SoftDeletes;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_PENDING_CLIENT = 'pending_client';

    public const STATUS_AGREED = 'agreed';

    public const STATUS_REJECTED = 'rejected';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_PENDING_CLIENT,
        self::STATUS_AGREED,
        self::STATUS_REJECTED,
        self::STATUS_CANCELLED,
    ];

    public const ORIGIN_CLIENT = 'client';

    public const ORIGIN_AGENCY = 'agency';

    public const ORIGINS = [self::ORIGIN_CLIENT, self::ORIGIN_AGENCY];

    public const AGREEMENT_PORTAL = 'portal';

    public const AGREEMENT_OFF_PORTAL = 'off_portal';

    public const AGREEMENT_INTERNAL = 'internal';

    public const AGREEMENT_KINDS = [
        self::AGREEMENT_PORTAL,
        self::AGREEMENT_OFF_PORTAL,
        self::AGREEMENT_INTERNAL,
    ];

    /** Decisions a client may send from the Portal. */
    public const DECISIONS = [self::STATUS_AGREED, self::STATUS_REJECTED];

    protected $fillable = [
        'agency_id', 'project_id', 'approval_request_id',
        'supersedes_id', 'title', 'description', 'origin', 'reason',
        'internal_note', 'estimated_minutes_delta', 'budget_delta',
        'due_date_delta_days', 'new_due_date', 'status',
        'agreement_kind', 'proposed_by', 'sent_by', 'sent_at',
        'responded_by', 'responded_at', 'response_note',
        'confirmation_source', 'confirmed_by',
    ];

    protected function casts(): array
    {
        return [
            'estimated_minutes_delta' => 'integer',
            'budget_delta' => 'decimal:2',
            'due_date_delta_days' => 'integer',
            'new_due_date' => 'date',
            'sent_at' => 'datetime',
            'responded_at' => 'datetime',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function approvalRequest(): BelongsTo
    {
        return $this->belongsTo(ApprovalRequest::class);
    }

    public function supersedes(): BelongsTo
    {
        return $this->belongsTo(self::class, 'supersedes_id');
    }

    public function proposer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'proposed_by');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sent_by');
    }

    public function responder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responded_by');
    }

    public function confirmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'confirmed_by');
    }

    public function history(): HasMany
    {
        return $this->hasMany(ScopeChangeHistory::class)
            ->orderBy('created_at')->orderBy('id');
    }

    public function isDraft(): bool
    {
        return $this->status === self::STATUS_DRAFT;
    }

    public function isPendingClient(): bool
    {
        return $this->status === self::STATUS_PENDING_CLIENT;
    }

    public function isAgreed(): bool
    {
        return $this->status === self::STATUS_AGREED;
    }

    /** Rejected and cancelled are terminal; re-propose as a new row. */
    public function isTerminal(): bool
    {
        return in_array($this->status, [
            self::STATUS_REJECTED, self::STATUS_CANCELLED,
        ], true);
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One reason row of a revision classification event (Khoi B,
 * FIX-097, DEC-048). A changes_requested approval request is
 * classified by the agency — never labelled by the client — with
 * one or more reasons and exactly one primary reason. Each event
 * is a batch of rows sharing batch_id; revising a classification
 * appends a new batch (supersedes_batch_id + mandatory
 * change_reason) instead of editing rows, so BI-3 can never be
 * adjusted silently. Requests with no rows are unclassified,
 * legacy data included — the reason is never inferred.
 */
class ApprovalRevisionClassification extends Model
{
    use BelongsToAgency, HasFactory;

    public const REASON_CLIENT_CHANGE = 'client_change';

    public const REASON_AGENCY_ERROR = 'agency_error';

    public const REASON_SCOPE_ADDITION = 'scope_addition';

    public const REASON_OTHER = 'other';

    /** Stable machine codes; display labels live in i18n. */
    public const REASONS = [
        self::REASON_CLIENT_CHANGE,
        self::REASON_AGENCY_ERROR,
        self::REASON_SCOPE_ADDITION,
        self::REASON_OTHER,
    ];

    protected $fillable = [
        'agency_id', 'approval_request_id', 'batch_id', 'reason_code',
        'is_primary', 'note', 'classified_by', 'classified_at',
        'supersedes_batch_id', 'change_reason',
    ];

    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
            'classified_at' => 'datetime',
        ];
    }

    public function approvalRequest(): BelongsTo
    {
        return $this->belongsTo(ApprovalRequest::class);
    }

    public function classifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'classified_by');
    }
}

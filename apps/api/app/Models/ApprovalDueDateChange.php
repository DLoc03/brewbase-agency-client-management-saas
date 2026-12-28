<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One approval deadline move (Lat 5, BI-105, DEC-045): old date,
 * new date, optional reason and who moved it. Written by the
 * deadline update endpoint in the same transaction as the move;
 * requests created before Lat 5 have no rows and their original
 * deadline stays unknown (never reconstructed).
 */
class ApprovalDueDateChange extends Model
{
    use BelongsToAgency, HasFactory;

    protected $fillable = [
        'agency_id', 'approval_request_id', 'old_due_date',
        'new_due_date', 'reason', 'changed_by',
    ];

    protected function casts(): array
    {
        return [
            'old_due_date' => 'date',
            'new_due_date' => 'date',
        ];
    }

    public function approvalRequest(): BelongsTo
    {
        return $this->belongsTo(ApprovalRequest::class);
    }

    public function changer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by');
    }

    /** An extension moves an existing deadline later. */
    public function isExtension(): bool
    {
        return $this->old_due_date !== null
            && $this->new_due_date !== null
            && $this->new_due_date->gt($this->old_due_date);
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One manually recorded block of work (BE-028, DEC-041 RC-1).
 * Tenant-scoped like every agency table; the recorder is a staff
 * membership. Project time hangs off a project and optionally a
 * task; non-billable project time still attaches to a real project
 * with billable=false so its cost lands in project profitability.
 * Internal time (Lat 2, BI-102) has entry_type=internal, no
 * project/task, an activity (standard key or custom category), an
 * optional client/lead link, is never billable, and its cost is
 * agency operating cost — never project cost.
 *
 * An entry whose invoice_item_id is set has been billed (RC-4) and
 * is locked against edits and deletion. Rate snapshot columns are
 * written by RC-2; until then they stay null and are never
 * serialized.
 */
class TimeEntry extends Model
{
    use BelongsToAgency, HasFactory;

    public const SOURCE_MANUAL = 'manual';

    public const TYPE_PROJECT = 'project';

    public const TYPE_INTERNAL = 'internal';

    protected $fillable = [
        'agency_id', 'membership_id', 'entry_type', 'project_id', 'task_id',
        'internal_activity_key', 'internal_activity_category_id',
        'client_id', 'lead_id',
        'started_at', 'ended_at', 'duration_minutes', 'billable',
        'note', 'source', 'cost_rate_snapshot', 'billable_rate_snapshot',
        'invoice_item_id', 'edited_by', 'edited_at', 'edit_reason',
        'original_started_at', 'original_ended_at', 'original_duration_minutes',
    ];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
            'duration_minutes' => 'integer',
            'billable' => 'boolean',
            'cost_rate_snapshot' => 'decimal:2',
            'billable_rate_snapshot' => 'decimal:2',
            'edited_at' => 'datetime',
            'original_started_at' => 'datetime',
            'original_ended_at' => 'datetime',
            'original_duration_minutes' => 'integer',
        ];
    }

    public function isBilled(): bool
    {
        return $this->invoice_item_id !== null;
    }

    public function isInternal(): bool
    {
        return $this->entry_type === self::TYPE_INTERNAL;
    }

    public function membership(): BelongsTo
    {
        return $this->belongsTo(Membership::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function internalActivityCategory(): BelongsTo
    {
        return $this->belongsTo(InternalActivityCategory::class);
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'edited_by');
    }

    public function invoiceItem(): BelongsTo
    {
        return $this->belongsTo(InvoiceItem::class);
    }
}

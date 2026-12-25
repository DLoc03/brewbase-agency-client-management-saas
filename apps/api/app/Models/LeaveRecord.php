<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Leave / make-up record (Lat 4, BI-104, DEC-045). Members record
 * their own leave; Owner/Admin confirm with a minimal step (no
 * multi-level workflow). Only confirmed records move capacity:
 * annual/unpaid leave deducts, make-up work adds. Pending,
 * rejected and cancelled records never deduct, and pending
 * minutes are reported apart so unconfirmed leave is visible
 * instead of silently counted or silently dropped.
 * minutes_per_day null on leave means the whole scheduled day;
 * make-up work always carries explicit minutes (API-enforced),
 * because a make-up day often sits on a non-working day.
 */
class LeaveRecord extends Model
{
    use BelongsToAgency, HasFactory;

    public const TYPE_ANNUAL = 'annual_leave';

    public const TYPE_UNPAID = 'unpaid_leave';

    public const TYPE_MAKEUP = 'makeup_work';

    public const TYPES = [self::TYPE_ANNUAL, self::TYPE_UNPAID, self::TYPE_MAKEUP];

    public const STATUS_PENDING = 'pending';

    public const STATUS_CONFIRMED = 'confirmed';

    public const STATUS_REJECTED = 'rejected';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [
        self::STATUS_PENDING, self::STATUS_CONFIRMED,
        self::STATUS_REJECTED, self::STATUS_CANCELLED,
    ];

    protected $attributes = ['status' => self::STATUS_PENDING];

    protected $fillable = [
        'agency_id', 'membership_id', 'type', 'starts_on', 'ends_on',
        'minutes_per_day', 'status', 'notes',
        'created_by_membership_id', 'confirmed_by_membership_id',
        'confirmed_at',
    ];

    protected function casts(): array
    {
        return [
            'starts_on' => 'date',
            'ends_on' => 'date',
            'minutes_per_day' => 'integer',
            'confirmed_at' => 'datetime',
        ];
    }

    public function membership(): BelongsTo
    {
        return $this->belongsTo(Membership::class);
    }

    public function confirmedBy(): BelongsTo
    {
        return $this->belongsTo(Membership::class, 'confirmed_by_membership_id');
    }

    public function isMakeup(): bool
    {
        return $this->type === self::TYPE_MAKEUP;
    }
}

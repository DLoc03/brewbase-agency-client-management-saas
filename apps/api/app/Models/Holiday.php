<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Agency holiday (Lat 4, BI-104, DEC-045): agency-wide time off
 * deducted from every member's scheduled minutes.
 * minutes_per_day null means the whole scheduled day; a partial
 * holiday deducts at most the scheduled minutes of that day.
 * Cancelled holidays stay for audit and never deduct.
 */
class Holiday extends Model
{
    use BelongsToAgency, HasFactory;

    public const STATUS_ACTIVE = 'active';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [self::STATUS_ACTIVE, self::STATUS_CANCELLED];

    protected $attributes = ['status' => self::STATUS_ACTIVE];

    protected $fillable = [
        'agency_id', 'name', 'starts_on', 'ends_on',
        'minutes_per_day', 'status', 'notes',
        'created_by_membership_id',
    ];

    protected function casts(): array
    {
        return [
            'starts_on' => 'date',
            'ends_on' => 'date',
            'minutes_per_day' => 'integer',
        ];
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(Membership::class, 'created_by_membership_id');
    }
}

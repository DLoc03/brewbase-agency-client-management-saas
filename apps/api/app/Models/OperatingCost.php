<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One agency operating-cost record for one period (Lat 3, BI-103,
 * DEC-045): premises, software, marketing, equipment, external
 * services, other. Generated from a template or entered one-off;
 * each record is edited/cancelled on its own and never rewrites
 * other periods. Cancelled records stay in the ledger (status)
 * and are excluded from every total. Operating costs are never
 * allocated to a project — they only reduce operating profit.
 * `includes_staff_cost` flags salary-like amounts that may double
 * count internal-time cost (Lat 2) in the same period.
 */
class OperatingCost extends Model
{
    use BelongsToAgency, HasFactory, SoftDeletes;

    public const STATUS_ACTIVE = 'active';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [self::STATUS_ACTIVE, self::STATUS_CANCELLED];

    public const CATEGORIES = [
        'premises', 'software', 'marketing', 'equipment',
        'external_services', 'other',
    ];

    protected $attributes = [
        'status' => self::STATUS_ACTIVE,
        'includes_staff_cost' => false,
    ];

    protected $fillable = [
        'agency_id', 'template_id', 'category', 'name', 'amount',
        'currency', 'converted_amount', 'period_start', 'period_end',
        'spent_on', 'status', 'includes_staff_cost', 'notes',
        'membership_id',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'converted_amount' => 'decimal:2',
            'period_start' => 'date',
            'period_end' => 'date',
            'spent_on' => 'date',
            'includes_staff_cost' => 'boolean',
        ];
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(OperatingCostTemplate::class, 'template_id');
    }

    public function membership(): BelongsTo
    {
        return $this->belongsTo(Membership::class);
    }
}

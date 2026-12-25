<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Recurring operating-cost template (Lat 3, BI-103, DEC-045).
 * A template only generates real per-period OperatingCost records;
 * it is never itself summed into profit. Editing a template does
 * not rewrite records already generated — it shapes future
 * occurrences only. Deactivating stops further generation without
 * touching existing records.
 */
class OperatingCostTemplate extends Model
{
    use BelongsToAgency, HasFactory;

    public const FREQUENCY_MONTHLY = 'monthly';

    public const FREQUENCY_QUARTERLY = 'quarterly';

    public const FREQUENCIES = [self::FREQUENCY_MONTHLY, self::FREQUENCY_QUARTERLY];

    protected $attributes = [
        'includes_staff_cost' => false,
        'is_active' => true,
    ];

    protected $fillable = [
        'agency_id', 'category', 'name', 'amount', 'currency',
        'converted_amount', 'frequency', 'starts_on', 'ends_on',
        'includes_staff_cost', 'notes', 'is_active', 'membership_id',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'converted_amount' => 'decimal:2',
            'starts_on' => 'date',
            'ends_on' => 'date',
            'includes_staff_cost' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function costs(): HasMany
    {
        return $this->hasMany(OperatingCost::class, 'template_id');
    }

    public function membership(): BelongsTo
    {
        return $this->belongsTo(Membership::class);
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Agency extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'name', 'slug', 'base_currency', 'timezone', 'is_locked',
        // Lock metadata (BE-016, DEC-033 D3): which platform account locked
        // the agency and when; both NULL while the agency is unlocked.
        'locked_by', 'locked_at',
        // Static payment details shown on invoices/PDFs (BE-008).
        'bank_name', 'bank_account_number', 'bank_account_holder', 'vietqr_payload',
        // Bank-transfer QR image path on the private disk (BE-017).
        // Fillable for the settings endpoints only; never serialized.
        'payment_qr_path',
        // Portal branding (BE-021, DEC-039): the logo image path on
        // the private disk (settings endpoints only, never
        // serialized) and the brand colour hex (#RRGGBB) the Portal
        // session payload exposes for the white-label theme.
        'logo_path', 'brand_color',
    ];

    protected function casts(): array
    {
        return ['is_locked' => 'boolean', 'locked_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        // Lat 4 (BI-104): a new agency starts with the Mon-Fri 8h
        // default work schedule (the old 40-hour week); Owner/Admin
        // can change or remove it, and members can override it.
        static::created(function (Agency $agency) {
            WorkSchedule::create([
                'agency_id' => $agency->id,
                'membership_id' => null,
                'weekday_minutes' => WorkSchedule::DEFAULT_WEEK,
            ]);
        });
    }

    /** DEC-018: people belong to agencies through memberships. */
    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }
}

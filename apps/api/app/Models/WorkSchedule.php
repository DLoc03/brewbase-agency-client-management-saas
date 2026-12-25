<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Work schedule (Lat 4, BI-104, DEC-045): the agency default
 * (membership_id null) plus optional per-member overrides that
 * replace the default entirely. weekday_minutes maps ISO weekday
 * 1 (Mon) .. 7 (Sun) to scheduled minutes; a missing key reads as
 * 0. When neither an override nor a default exists the member's
 * capacity is incomplete (null), never silently zero.
 */
class WorkSchedule extends Model
{
    use BelongsToAgency, HasFactory;

    /** Mon-Fri 8h: the old 40-hour week, seeded for new agencies. */
    public const DEFAULT_WEEK = [1 => 480, 2 => 480, 3 => 480, 4 => 480, 5 => 480, 6 => 0, 7 => 0];

    protected $fillable = [
        'agency_id', 'membership_id', 'membership_key',
        'weekday_minutes', 'created_by_membership_id',
    ];

    protected static function booted(): void
    {
        // membership_key mirrors membership_id (0 for the agency
        // default) so the unique index covers the default row too.
        static::saving(function (WorkSchedule $schedule) {
            $schedule->membership_key = $schedule->membership_id ?? 0;
        });
    }

    protected function casts(): array
    {
        return ['weekday_minutes' => 'array'];
    }

    public function membership(): BelongsTo
    {
        return $this->belongsTo(Membership::class);
    }

    /** Normalized ISO-weekday => minutes map, all seven keys. */
    public function weekMap(): array
    {
        $map = [];
        foreach (range(1, 7) as $day) {
            $map[$day] = max(0, (int) ($this->weekday_minutes[$day]
                ?? $this->weekday_minutes[(string) $day] ?? 0));
        }

        return $map;
    }

    public function weeklyMinutes(): int
    {
        return (int) array_sum($this->weekMap());
    }
}

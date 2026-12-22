<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** A named group of internal users (docs/TEAM_CONTRACT.md section 2). */
class Team extends Model
{
    use BelongsToAgency, HasFactory, SoftDeletes;

    protected $fillable = [
        'agency_id',
        'name',
        'description',
        'lead_id',
    ];

    public function lead(): BelongsTo
    {
        return $this->belongsTo(User::class, 'lead_id');
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'team_user')->withTimestamps();
    }

    /**
     * R3: the lead is always one of the members, so member lists,
     * counts and team visibility include them (the API flags them
     * `is_lead` for the badge). Called on team create/update; a
     * former lead stays a member until explicitly removed.
     */
    public function ensureLeadIsMember(): void
    {
        if ($this->lead_id !== null) {
            $this->members()->syncWithoutDetaching([$this->lead_id]);
        }
    }
}

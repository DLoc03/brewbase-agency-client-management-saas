<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Custom internal-activity category of one agency (Lat 2, BI-102).
 * The standard catalogue lives in App\Support\InternalActivities as
 * stable keys translated by the FE; agencies add their own rows
 * here. Deactivating hides a category from pickers without
 * rewriting the entries that already used it.
 */
class InternalActivityCategory extends Model
{
    use BelongsToAgency, HasFactory;

    protected $fillable = ['agency_id', 'name', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function timeEntries(): HasMany
    {
        return $this->hasMany(TimeEntry::class);
    }
}

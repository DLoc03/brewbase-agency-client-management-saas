<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One change of a project's estimated/committed hours (BI-101,
 * Lat 1). Append-only: rows are never edited, so the original
 * commitment and every later adjustment stay auditable. A null
 * old/new value means "not set" — missing is never stored as zero.
 */
class ProjectEstimateHistory extends Model
{
    use BelongsToAgency;

    protected $table = 'project_estimate_history';

    protected $fillable = [
        'agency_id', 'project_id', 'old_minutes', 'new_minutes',
        'reason', 'changed_by_user_id', 'changed_by_name',
    ];

    protected function casts(): array
    {
        return [
            'old_minutes' => 'integer',
            'new_minutes' => 'integer',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function changedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by_user_id');
    }
}

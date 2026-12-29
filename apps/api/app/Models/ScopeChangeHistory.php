<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One entry in a scope change's append-only history (Khoi B,
 * FIX-097, DEC-048): creation, draft edits (changed fields with
 * old/new values), sending, agreement (Portal / off-Portal /
 * internal), rejection and cancellation. Rows are never edited,
 * mirroring the approval due-date and estimate histories.
 */
class ScopeChangeHistory extends Model
{
    use BelongsToAgency, HasFactory;

    protected $table = 'scope_change_history';

    public const ACTION_CREATED = 'created';

    public const ACTION_UPDATED = 'updated';

    public const ACTION_SENT = 'sent';

    public const ACTION_AGREED = 'agreed';

    public const ACTION_AGREED_INTERNAL = 'agreed_internal';

    public const ACTION_AGREED_OFF_PORTAL = 'agreed_off_portal';

    public const ACTION_REJECTED = 'rejected';

    public const ACTION_CANCELLED = 'cancelled';

    protected $fillable = [
        'agency_id', 'scope_change_id', 'action', 'from_status',
        'to_status', 'changes', 'note', 'actor_id',
    ];

    protected function casts(): array
    {
        return [
            'changes' => 'array',
        ];
    }

    public function scopeChange(): BelongsTo
    {
        return $this->belongsTo(ScopeChange::class);
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}

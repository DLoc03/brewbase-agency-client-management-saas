<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A client project (docs/PROJECT_CONTRACT.md). Next link of the core
 * flow Lead → Client → Project → Task → Invoice. Progress is derived
 * from tasks at read time, never stored.
 */
class Project extends Model
{
    use BelongsToAgency, HasFactory, SoftDeletes;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_IN_PROGRESS = 'in_progress';

    public const STATUS_ON_HOLD = 'on_hold';

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_IN_PROGRESS,
        self::STATUS_ON_HOLD,
        self::STATUS_COMPLETED,
        self::STATUS_CANCELLED,
    ];

    protected $fillable = [
        'agency_id', 'client_id', 'name', 'description', 'status',
        'project_manager_id', 'start_date', 'due_date', 'budget', 'estimated_minutes',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'due_date' => 'date',
            'budget' => 'decimal:2',
            'estimated_minutes' => 'integer',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function projectManager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'project_manager_id');
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'project_members')->withPivot('via_team_id')->withTimestamps();
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(Milestone::class);
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    /** Files shared with the client (docs/PORTAL_CONTRACT.md, Group 7). */
    public function portalFiles(): HasMany
    {
        return $this->hasMany(ProjectFile::class);
    }

    /** The Portal discussion thread of this project (Group 7). */
    public function portalComments(): HasMany
    {
        return $this->hasMany(PortalComment::class);
    }

    /** Project expenses, pass-through + internal (DEC-041 RC-3). */
    public function expenses(): HasMany
    {
        return $this->hasMany(ProjectExpense::class);
    }

    /** Estimated-hours change history (BI-101, Lat 1). */
    public function estimateHistory(): HasMany
    {
        return $this->hasMany(ProjectEstimateHistory::class)->latest('id');
    }

    /** Client approval requests on this project (Group 7). */
    public function approvalRequests(): HasMany
    {
        return $this->hasMany(ApprovalRequest::class);
    }

    /** Delivery batches grouping approval sends (Lat 5, BI-105). */
    public function deliveryBatches(): HasMany
    {
        return $this->hasMany(DeliveryBatch::class);
    }

    /** Scope changes recorded on this project (Khoi B, FIX-097). */
    public function scopeChanges(): HasMany
    {
        return $this->hasMany(ScopeChange::class);
    }

    /** Completed/cancelled projects take no new scope changes. */
    public function acceptsScopeChanges(): bool
    {
        return ! in_array($this->status, [
            self::STATUS_COMPLETED, self::STATUS_CANCELLED,
        ], true);
    }

    /**
     * Budget reconciliation figures (docs/FINANCE_CONTRACT.md section
     * 6), computed at read time: the sum of this project's live
     * invoice totals, Cancelled invoices excluded.
     */
    /**
     * Issued revenue for the project (docs/METRIC_DICTIONARY.md):
     * sent + paid invoices only. Drafts are not issued revenue and
     * are reported separately via draftTotal(); cancelled invoices
     * count nowhere. Same basis as BI-1 and the revenue report.
     */
    public function invoicedTotal(): float
    {
        return round((float) $this->invoices()
            ->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID])
            ->sum('total'), 2);
    }

    /** Draft invoice total for the project, kept apart from issued. */
    public function draftTotal(): float
    {
        return round((float) $this->invoices()
            ->where('status', Invoice::STATUS_DRAFT)
            ->sum('total'), 2);
    }

    /** Sum of live payments recorded on those same invoices. */
    public function collectedTotal(): float
    {
        return round((float) Payment::query()
            ->whereHas('invoice', fn ($q) => $q
                ->where('project_id', $this->id)
                ->where('status', '!=', Invoice::STATUS_CANCELLED))
            ->sum('amount'), 2);
    }

    /** Done-task share of all tasks, as a whole percent (0 tasks → 0). */
    public function progressPercent(): int
    {
        $total = $this->tasks_count ?? $this->tasks()->count();
        $done = $this->tasks_done_count ?? $this->tasks()->where('status', Task::STATUS_DONE)->count();

        return $total > 0 ? (int) round($done / $total * 100) : 0;
    }

    /**
     * Whether the user sees every project of the agency: anyone who
     * is not a Team-Member-only user. This is the unrestricted branch
     * of scopeVisibleTo, named so other readers (e.g. the analytics
     * overview, DEC-029 supplement) share the exact same basis.
     */
    public static function hasUnrestrictedVisibility(User $user): bool
    {
        return ! $user->hasRole(Role::TEAM_MEMBER)
            || $user->hasAnyRole([Role::OWNER, Role::ADMIN, Role::SALES_MANAGER, Role::PROJECT_MANAGER, Role::ACCOUNTANT]);
    }

    /**
     * Team Member visibility (DEC-016 matrix): a user whose only view
     * access comes from the Team Member role sees just the projects
     * they participate in — as a member or via an assigned task.
     */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if (static::hasUnrestrictedVisibility($user)) {
            return $query;
        }

        return $query->where(function (Builder $q) use ($user) {
            $q->whereHas('members', fn (Builder $m) => $m->where('users.id', $user->id))
                ->orWhereHas('tasks', fn (Builder $t) => $t->where('assignee_id', $user->id))
                // DEC-043: a collaborator must reach the project to
                // comment and log time on the task they follow.
                ->orWhereHas('tasks.collaborators', fn (Builder $c) => $c->where('users.id', $user->id));
        });
    }

    /** Whether the given user participates in this project (see scopeVisibleTo). */
    public function isVisibleTo(User $user): bool
    {
        return static::query()->visibleTo($user)->whereKey($this->id)->exists();
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A unit of project work (docs/PROJECT_CONTRACT.md). `completed_at`
 * follows the status automatically: set when the task enters `done`,
 * cleared when it leaves.
 */
class Task extends Model
{
    use BelongsToAgency, HasFactory, SoftDeletes;

    public const STATUS_TODO = 'todo';

    public const STATUS_IN_PROGRESS = 'in_progress';

    public const STATUS_IN_REVIEW = 'in_review';

    public const STATUS_DONE = 'done';

    public const STATUSES = [
        self::STATUS_TODO,
        self::STATUS_IN_PROGRESS,
        self::STATUS_IN_REVIEW,
        self::STATUS_DONE,
    ];

    public const PRIORITY_LOW = 'low';

    public const PRIORITY_MEDIUM = 'medium';

    public const PRIORITY_HIGH = 'high';

    public const PRIORITY_URGENT = 'urgent';

    public const PRIORITIES = [
        self::PRIORITY_LOW,
        self::PRIORITY_MEDIUM,
        self::PRIORITY_HIGH,
        self::PRIORITY_URGENT,
    ];

    protected $fillable = [
        'agency_id', 'project_id', 'milestone_id', 'title', 'description',
        'status', 'priority', 'assignee_id', 'created_by', 'due_date', 'completed_at', 'position',
        'client_visible', 'estimated_minutes',
    ];

    protected function casts(): array
    {
        return [
            'due_date' => 'datetime',
            'completed_at' => 'datetime',
            'position' => 'integer',
            'client_visible' => 'boolean',
            'estimated_minutes' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Task $task) {
            if ($task->isDirty('status')) {
                $task->completed_at = $task->status === self::STATUS_DONE ? now() : null;
            }
        });
    }

    /**
     * Who may ACT on this task (DEC-027): the assignee, the project's
     * manager, or a user whose CURRENT membership (DEC-018: roles live
     * on the membership) is the Owner or holds the Admin / Project
     * Manager role. Viewing a task follows Project::isVisibleTo()
     * instead — this rule guards mutations only (update, delete,
     * checklist, collaborator management). Portal (client)
     * memberships hold none of these, so the answer is naturally
     * false for Portal readers.
     *
     * R2: being a collaborator of THIS task cancels the role-based
     * arm — a Project Manager (or Admin/Owner) who only follows the
     * task as a collaborator may comment and log time, but may not
     * change status, edit the checklist, manage collaborators or
     * delete the task. The assignee and the project's manager keep
     * their rights even if also listed as collaborators: those are
     * task relationships, not blanket roles. (The assignee cannot
     * normally be a collaborator at all — TASK_COLLABORATOR_IS_ASSIGNEE.)
     */
    public function canBeActedOnBy(User $user): bool
    {
        if ($this->assignee_id === $user->id) {
            return true;
        }

        $managerId = $this->relationLoaded('project')
            ? $this->project?->project_manager_id
            : Project::whereKey($this->project_id)->value('project_manager_id');

        if ($managerId !== null && (int) $managerId === $user->id) {
            return true;
        }

        if ($this->isCollaborator($user)) {
            return false;
        }

        $membership = $user->currentMembership();

        return $membership !== null
            && ($membership->isOwner()
                || $membership->hasRole(Role::ADMIN)
                || $membership->hasRole(Role::PROJECT_MANAGER));
    }

    /**
     * Collaborators (DEC-043): follow the task without being
     * accountable for it. They receive notifications and may comment
     * and log time; status changes, checklist edits, collaborator
     * management and deletion stay with canBeActedOnBy() above —
     * including when the collaborator holds a privileged role (R2) —
     * and capacity keeps counting the assignee's estimate alone.
     */
    public function collaborators(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'task_collaborators')
            ->withPivot(['agency_id', 'added_by'])
            ->withTimestamps()
            ->orderBy('users.name');
    }

    public function isCollaborator(User $user): bool
    {
        if ($this->relationLoaded('collaborators')) {
            return $this->collaborators->contains('id', $user->id);
        }

        return $this->collaborators()->where('users.id', $user->id)->exists();
    }

    /** Commenting is the one mutation collaborators share (DEC-043). */
    public function canBeCommentedOnBy(User $user): bool
    {
        return $this->canBeActedOnBy($user) || $this->isCollaborator($user);
    }

    /** @return list<int> Collaborator user ids, for notification fan-out. */
    public function collaboratorIds(): array
    {
        if ($this->relationLoaded('collaborators')) {
            return $this->collaborators->pluck('id')->all();
        }

        return $this->collaborators()->pluck('users.id')->all();
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function milestone(): BelongsTo
    {
        return $this->belongsTo(Milestone::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    /** Who created the task (BE-009 notification recipient rule). */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function timeEntries(): HasMany
    {
        return $this->hasMany(TimeEntry::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TaskComment::class);
    }

    public function checklistItems(): HasMany
    {
        return $this->hasMany(TaskChecklistItem::class);
    }
}

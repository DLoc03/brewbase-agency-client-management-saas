<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\StoreProjectRequest;
use App\Http\Requests\Projects\UpdateProjectRequest;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Models\ProjectEstimateHistory;
use App\Models\ScopeChange;
use App\Models\ScopeChangeHistory;
use App\Support\WorkspaceAudit;
use App\Support\Tenant;
use App\Models\Task;
use App\Models\TaskChecklistItem;
use App\Models\TaskComment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Project management (docs/PROJECT_CONTRACT.md). Permissions are
 * enforced by route middleware; tenancy by the BelongsToAgency scope
 * (cross-agency ids resolve to 404); Team Member visibility is scoped
 * by Project::scopeVisibleTo.
 */
class ProjectController extends Controller
{
    /** Load task aggregates used by the progress computation. */
    private function withProgress($query)
    {
        return $query->withCount([
            'tasks',
            'tasks as tasks_done_count' => fn ($q) => $q->where('status', Task::STATUS_DONE),
            'milestones',
        ]);
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $projects = $this->withProgress(
            Project::query()
                ->visibleTo($request->user())
                ->with(['client', 'projectManager'])
                ->when($request->filled('client_id'), fn ($q) => $q->where('client_id', $request->integer('client_id')))
                ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')))
                ->when($request->filled('project_manager_id'), fn ($q) => $q->where('project_manager_id', $request->integer('project_manager_id')))
                ->when($request->filled('q'), function ($q) use ($request) {
                    $term = '%'.$request->string('q').'%';
                    $q->where(fn ($w) => $w->where('name', 'like', $term)->orWhere('description', 'like', $term));
                })
                ->latest()
        )->paginate(min($request->integer('per_page', 15), 100));

        return ProjectResource::collection($projects);
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        $data = $request->validated();
        $reason = $data['estimate_change_reason'] ?? null;
        unset($data['estimate_change_reason']);

        $project = DB::transaction(function () use ($request, $data, $reason) {
            $project = Project::create($data);
            if ($project->estimated_minutes !== null) {
                $this->recordEstimateChange($request, $project, null, (int) $project->estimated_minutes, $reason);
            }

            return $project;
        });

        // FIX-005 pattern: reload so column defaults are reflected.
        $project = $this->withProgress($project->newQuery()->whereKey($project->id))
            ->firstOrFail()->load(['client', 'projectManager']);

        return ProjectResource::make($project)->response()->setStatusCode(201);
    }

    public function show(Request $request, Project $project): ProjectResource
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $project = $this->withProgress($project->newQuery()->whereKey($project->id))
            ->firstOrFail()->load(['client', 'projectManager', 'members']);

        return ProjectResource::make($project);
    }

    public function update(UpdateProjectRequest $request, Project $project): ProjectResource
    {
        $data = $request->validated();
        $reason = $data['estimate_change_reason'] ?? null;
        unset($data['estimate_change_reason']);
        $oldEstimate = $project->estimated_minutes !== null ? (int) $project->estimated_minutes : null;
        $oldStatus = $project->status;

        DB::transaction(function () use ($request, $project, $data, $reason, $oldEstimate, $oldStatus) {
            $project->update($data);
            // Khoi B (FIX-097): closing a project auto-cancels its
            // open scope-change proposals (draft / waiting on the
            // client) with history + audit; agreed records stay as
            // the official record. The history note is the machine
            // code project_closed, translated by the UI.
            if ($oldStatus !== $project->status && ! $project->acceptsScopeChanges()) {
                $open = $project->scopeChanges()
                    ->whereIn('status', [ScopeChange::STATUS_DRAFT, ScopeChange::STATUS_PENDING_CLIENT])
                    ->get();
                foreach ($open as $change) {
                    $from = $change->status;
                    $change->forceFill(['status' => ScopeChange::STATUS_CANCELLED])->save();
                    ScopeChangeHistory::create([
                        'scope_change_id' => $change->id,
                        'action' => ScopeChangeHistory::ACTION_CANCELLED,
                        'from_status' => $from,
                        'to_status' => ScopeChange::STATUS_CANCELLED,
                        'note' => 'project_closed',
                        'actor_id' => $request->user()->id,
                    ]);
                    WorkspaceAudit::record(
                        $request->user(),
                        WorkspaceAudit::SCOPE_CHANGE_CANCELLED,
                        WorkspaceAudit::TARGET_SCOPE_CHANGE,
                        $change->id,
                        $change->title,
                        [
                            'project_id' => $project->id,
                            'from_status' => $from,
                            'to_status' => ScopeChange::STATUS_CANCELLED,
                            'auto_closed' => true,
                            'project_status' => $project->status,
                        ],
                        $request->ip(),
                    );
                }
            }
            $newEstimate = $project->estimated_minutes !== null ? (int) $project->estimated_minutes : null;
            if (array_key_exists('estimated_minutes', $data) && $newEstimate !== $oldEstimate) {
                $this->recordEstimateChange($request, $project, $oldEstimate, $newEstimate, $reason);
            }
        });

        $project = $this->withProgress($project->newQuery()->whereKey($project->id))
            ->firstOrFail()->load(['client', 'projectManager']);

        return ProjectResource::make($project);
    }

    /**
     * Estimated-hours change history (BI-101, Lat 1), newest first.
     * Hours only — no money — so every project viewer may read it.
     */
    public function estimateHistory(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $rows = $project->estimateHistory()->get()->map(fn (ProjectEstimateHistory $row) => [
            'id' => $row->id,
            'old_minutes' => $row->old_minutes,
            'new_minutes' => $row->new_minutes,
            'reason' => $row->reason,
            'changed_by_name' => $row->changed_by_name,
            'created_at' => $row->created_at?->toISOString(),
        ]);

        return response()->json(['data' => $rows]);
    }

    private function recordEstimateChange(Request $request, Project $project, ?int $old, ?int $new, ?string $reason): void
    {
        ProjectEstimateHistory::create([
            'agency_id' => Tenant::id(),
            'project_id' => $project->id,
            'old_minutes' => $old,
            'new_minutes' => $new,
            'reason' => $reason,
            'changed_by_user_id' => $request->user()?->id,
            'changed_by_name' => $request->user()?->name,
        ]);
    }

    public function destroy(Request $request, Project $project): Response
    {
        // Typed-confirmation guard: the caller must send the exact
        // project name, so a stray click (or a bare API call) cannot
        // delete a project. The UI asks the user to type the name.
        $data = $request->validate([
            'confirmation_name' => ['required', 'string'],
        ]);
        if (trim($data['confirmation_name']) !== trim($project->name)) {
            throw ValidationException::withMessages([
                'confirmation_name' => __('api.project_delete_confirmation_mismatch'),
            ]);
        }

        // Soft delete with a soft cascade (DEC-016.4): the project's
        // milestones, tasks and their comments/checklist items are
        // soft-deleted with it; nothing is hard-deleted.
        DB::transaction(function () use ($project) {
            $taskIds = $project->tasks()->pluck('id');
            TaskComment::whereIn('task_id', $taskIds)->delete();
            TaskChecklistItem::whereIn('task_id', $taskIds)->delete();
            $project->tasks()->delete();
            $project->milestones()->delete();
            $project->delete();
        });

        return response()->noContent();
    }

    /** Milestones and tasks with deadlines, ordered by date (list form). */
    public function timeline(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $milestones = $project->milestones()
            ->whereNotNull('due_date')
            ->withCount(['tasks', 'tasks as tasks_done_count' => fn ($q) => $q->where('status', Task::STATUS_DONE)])
            ->get()
            ->map(fn ($milestone) => [
                'type' => 'milestone',
                'id' => $milestone->id,
                'name' => $milestone->name,
                'status' => $milestone->status,
                'due_date' => $milestone->due_date?->toDateString(),
                'progress_percent' => $milestone->progressPercent(),
            ]);

        $tasks = $project->tasks()
            ->whereNotNull('due_date')
            ->with('assignee')
            ->get()
            ->map(fn (Task $task) => [
                'type' => 'task',
                'id' => $task->id,
                'name' => $task->title,
                'status' => $task->status,
                'priority' => $task->priority,
                'due_date' => $task->due_date?->toDateString(),
                'assignee' => $task->assignee ? ['id' => $task->assignee->id, 'name' => $task->assignee->name] : null,
            ]);

        $items = $milestones->concat($tasks)
            ->sortBy([['due_date', 'asc'], ['type', 'asc']])
            ->values();

        return response()->json(['data' => $items]);
    }
}

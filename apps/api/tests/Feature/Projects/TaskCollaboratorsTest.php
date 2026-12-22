<?php

namespace Tests\Feature\Projects;

use App\Models\Client;
use App\Models\Notification as AppNotification;
use App\Models\Project;
use App\Models\Role;
use App\Models\Task;
use App\Models\User;
use App\Support\Notifier;
use App\Support\Tenant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Tests\TestCase;

/**
 * DEC-043 task collaborators (BE-038): one accountable assignee plus
 * collaborators who follow the task — notifications, comments and
 * time entries — without status/checklist/delete rights and without
 * touching capacity (the estimate stays the assignee's alone).
 */
class TaskCollaboratorsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    private function as(User $user): static
    {
        return $this->withFreshToken($this->boundTokenFor($user));
    }

    /** @return Collection<int, AppNotification> */
    private function notificationsFor(User $user, string $type): Collection
    {
        // Bypass reason: test-side inspection; the query pins the user.
        return Tenant::bypass(fn () => AppNotification::query()
            ->where('user_id', $user->id)
            ->where('type', $type)
            ->orderBy('id')
            ->get());
    }

    /** @return array{Project, Task} */
    private function fixture(User $owner, User $assignee, array $taskAttrs = []): array
    {
        $project = Project::factory()->create([
            'agency_id' => $owner->agency_id,
            'client_id' => Client::factory()->create(['agency_id' => $owner->agency_id])->id,
            'project_manager_id' => $owner->id,
        ]);

        $task = Task::factory()->create(array_merge([
            'agency_id' => $owner->agency_id,
            'project_id' => $project->id,
            'assignee_id' => $assignee->id,
            'created_by' => $owner->id,
        ], $taskAttrs));

        return [$project, $task];
    }

    public function test_adding_a_collaborator_notifies_and_payload_names_them(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $collaborator = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [, $task] = $this->fixture($owner, $assignee);

        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $collaborator->id])
            ->assertOk()
            ->assertJsonPath('data.collaborators.0.id', $collaborator->id)
            ->assertJsonPath('data.collaborators.0.has_avatar', false);

        $this->assertDatabaseHas('task_collaborators', [
            'agency_id' => $owner->agency_id,
            'task_id' => $task->id,
            'user_id' => $collaborator->id,
            'added_by' => $owner->id,
        ]);
        $this->assertCount(1, $this->notificationsFor($collaborator, Notifier::TYPE_TASK_COLLABORATOR_ADDED));

        // Adding the same person again is a no-op, not a duplicate row
        // or a second notification.
        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $collaborator->id])
            ->assertOk()
            ->assertJsonCount(1, 'data.collaborators');
        $this->assertCount(1, $this->notificationsFor($collaborator, Notifier::TYPE_TASK_COLLABORATOR_ADDED));

        // The assignee can never also be a collaborator.
        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $assignee->id])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'TASK_COLLABORATOR_IS_ASSIGNEE');

        // A person from another agency is a cross-tenant reference.
        $outsider = $this->makeMembershipUser([Role::TEAM_MEMBER]);
        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $outsider->id])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');

        // Removal returns the task without them.
        $this->as($owner)->deleteJson('/api/v1/tasks/'.$task->id.'/collaborators/'.$collaborator->id)
            ->assertOk()
            ->assertJsonCount(0, 'data.collaborators');
    }

    public function test_collaborator_comments_and_logs_time_but_cannot_act(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $collaborator = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [$project, $task] = $this->fixture($owner, $assignee);

        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $collaborator->id])
            ->assertOk();

        // A Team-Member collaborator reaches the project and the task
        // through the collaboration alone (not a project member).
        $this->as($collaborator)->getJson('/api/v1/tasks/'.$task->id)
            ->assertOk()
            ->assertJsonPath('data.can_act', false)
            ->assertJsonPath('data.can_comment', true)
            ->assertJsonPath('data.is_collaborator', true);

        $this->as($collaborator)->postJson('/api/v1/tasks/'.$task->id.'/comments', ['body' => 'On it with you'])
            ->assertCreated();
        $this->assertCount(1, $this->notificationsFor($assignee, Notifier::TYPE_TASK_COMMENTED));

        $this->as($collaborator)->postJson('/api/v1/time-entries', [
            'project_id' => $project->id,
            'task_id' => $task->id,
            'started_at' => '2026-12-15T09:00:00Z',
            'ended_at' => '2026-12-15T10:00:00Z',
        ])->assertCreated();

        // Status, checklist, collaborator management and deletion
        // stay with the DEC-027 actors.
        $this->as($collaborator)->patchJson('/api/v1/tasks/'.$task->id, ['status' => 'in_progress'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'TASK_ACTION_FORBIDDEN');
        $this->as($collaborator)->postJson('/api/v1/tasks/'.$task->id.'/checklist', ['title' => 'Step'])
            ->assertForbidden();
        $this->as($collaborator)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $assignee->id])
            ->assertForbidden();
        $this->as($collaborator)->deleteJson('/api/v1/tasks/'.$task->id)
            ->assertForbidden();
    }

    // R2: a Project Manager who is only a collaborator of the task
    // loses the role-based right to act on it — status, checklist,
    // collaborator management and deletion are 403 — while comment
    // and time logging stay open. A PM who is not a collaborator
    // keeps the DEC-027 rights.
    public function test_pm_collaborator_cannot_act_but_pm_non_collaborator_can(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $pmCollaborator = $this->makeMembershipUser([Role::PROJECT_MANAGER], $owner->agency_id);
        $pm = $this->makeMembershipUser([Role::PROJECT_MANAGER], $owner->agency_id);
        $extra = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [$project, $task] = $this->fixture($owner, $assignee);
        $item = $task->checklistItems()->create(['title' => 'Existing step']);

        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $pmCollaborator->id])
            ->assertOk();

        // The payload flag agrees with the guard.
        $this->as($pmCollaborator)->getJson('/api/v1/tasks/'.$task->id)
            ->assertOk()
            ->assertJsonPath('data.can_act', false)
            ->assertJsonPath('data.can_comment', true)
            ->assertJsonPath('data.is_collaborator', true);

        $this->as($pmCollaborator)->patchJson('/api/v1/tasks/'.$task->id, ['status' => 'in_progress'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'TASK_ACTION_FORBIDDEN');
        $this->as($pmCollaborator)->postJson('/api/v1/tasks/'.$task->id.'/checklist', ['title' => 'Step'])
            ->assertForbidden();
        $this->as($pmCollaborator)->patchJson('/api/v1/tasks/'.$task->id.'/checklist/'.$item->id, ['is_done' => true])
            ->assertForbidden();
        $this->as($pmCollaborator)->deleteJson('/api/v1/tasks/'.$task->id.'/checklist/'.$item->id)
            ->assertForbidden();
        $this->as($pmCollaborator)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $extra->id])
            ->assertForbidden();
        $this->as($pmCollaborator)->deleteJson('/api/v1/tasks/'.$task->id.'/collaborators/'.$pmCollaborator->id)
            ->assertForbidden();
        $this->as($pmCollaborator)->deleteJson('/api/v1/tasks/'.$task->id)
            ->assertForbidden();

        // Nothing was mutated.
        $this->assertSame(Task::STATUS_TODO, $task->refresh()->status);
        $this->assertFalse($item->refresh()->is_done);
        $this->assertDatabaseHas('task_collaborators', [
            'task_id' => $task->id,
            'user_id' => $pmCollaborator->id,
        ]);

        // Commenting and logging time still work for them.
        $this->as($pmCollaborator)->postJson('/api/v1/tasks/'.$task->id.'/comments', ['body' => 'Following along'])
            ->assertCreated();
        $this->as($pmCollaborator)->postJson('/api/v1/time-entries', [
            'project_id' => $project->id,
            'task_id' => $task->id,
            'started_at' => '2026-12-15T09:00:00Z',
            'ended_at' => '2026-12-15T10:00:00Z',
        ])->assertCreated();

        // A PM who is not a collaborator keeps the old rights.
        $this->as($pm)->patchJson('/api/v1/tasks/'.$task->id, ['status' => 'in_progress'])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.can_act', true);
        $this->as($pm)->postJson('/api/v1/tasks/'.$task->id.'/checklist', ['title' => 'PM step'])
            ->assertCreated();
        $this->as($pm)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $extra->id])
            ->assertOk();
        $this->as($pm)->deleteJson('/api/v1/tasks/'.$task->id.'/collaborators/'.$extra->id)
            ->assertOk();

        [, $secondTask] = $this->fixture($owner, $assignee);
        $this->as($pm)->deleteJson('/api/v1/tasks/'.$secondTask->id)->assertNoContent();
    }

    public function test_create_and_update_payload_syncs_collaborators_and_filter_works(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $collaborator = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [$project] = $this->fixture($owner, $assignee);

        $taskId = $this->as($owner)->postJson('/api/v1/projects/'.$project->id.'/tasks', [
            'title' => 'Shared work',
            'assignee_id' => $assignee->id,
            // The assignee inside the list is filtered out, not an error.
            'collaborator_ids' => [$collaborator->id, $assignee->id],
        ])->assertCreated()
            ->assertJsonCount(1, 'data.collaborators')
            ->assertJsonPath('data.collaborators.0.id', $collaborator->id)
            ->json('data.id');

        $this->as($owner)->getJson('/api/v1/projects/'.$project->id.'/tasks?collaborator_id='.$collaborator->id)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $taskId);

        // Status changes and comments fan out to collaborators.
        $this->as($assignee)->patchJson('/api/v1/tasks/'.$taskId, ['status' => 'in_progress'])->assertOk();
        $this->assertCount(1, $this->notificationsFor($collaborator, Notifier::TYPE_TASK_STATUS_CHANGED));

        // Syncing an empty list removes everyone.
        $this->as($owner)->patchJson('/api/v1/tasks/'.$taskId, ['collaborator_ids' => []])
            ->assertOk()
            ->assertJsonCount(0, 'data.collaborators');

        // Cross-agency ids in the payload are refused like assignees.
        $outsider = $this->makeMembershipUser([Role::TEAM_MEMBER]);
        $this->as($owner)->patchJson('/api/v1/tasks/'.$taskId, ['collaborator_ids' => [$outsider->id]])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CROSS_TENANT_REFERENCE');
    }

    public function test_reassigning_to_a_collaborator_drops_the_collaborator_row(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $collaborator = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [, $task] = $this->fixture($owner, $assignee);

        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $collaborator->id])
            ->assertOk();

        $this->as($owner)->patchJson('/api/v1/tasks/'.$task->id, ['assignee_id' => $collaborator->id])
            ->assertOk()
            ->assertJsonPath('data.assignee.id', $collaborator->id)
            ->assertJsonCount(0, 'data.collaborators');

        $this->assertDatabaseMissing('task_collaborators', [
            'task_id' => $task->id,
            'user_id' => $collaborator->id,
        ]);
    }

    public function test_due_reminders_reach_collaborators_once(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $collaborator = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [, $task] = $this->fixture($owner, $assignee, [
            'due_date' => now()->subDay(),
            'status' => Task::STATUS_IN_PROGRESS,
        ]);

        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $collaborator->id])
            ->assertOk();

        $this->artisan('reminders:run')->assertSuccessful();
        $this->artisan('reminders:run')->assertSuccessful();

        $this->assertCount(1, $this->notificationsFor($assignee, Notifier::TYPE_REMINDER_TASK_OVERDUE));
        $this->assertCount(1, $this->notificationsFor($collaborator, Notifier::TYPE_REMINDER_TASK_OVERDUE));
    }

    public function test_reassign_notifies_both_and_can_keep_previous_as_collaborator(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $next = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [, $task] = $this->fixture($owner, $assignee);

        $this->as($owner)->patchJson('/api/v1/tasks/'.$task->id, [
            'assignee_id' => $next->id,
            'keep_previous_assignee_as_collaborator' => true,
        ])->assertOk()
            ->assertJsonPath('data.assignee.id', $next->id)
            ->assertJsonCount(1, 'data.collaborators')
            ->assertJsonPath('data.collaborators.0.id', $assignee->id);

        $this->assertCount(1, $this->notificationsFor($next, Notifier::TYPE_TASK_ASSIGNED));
        $moved = $this->notificationsFor($assignee, Notifier::TYPE_TASK_REASSIGNED);
        $this->assertCount(1, $moved);
        $this->assertSame($next->name, $moved->first()->data['new_assignee_name']);
        $this->assertTrue($moved->first()->data['kept_as_collaborator']);
        // No second, redundant collaborator-added notice.
        $this->assertCount(0, $this->notificationsFor($assignee, Notifier::TYPE_TASK_COLLABORATOR_ADDED));
    }

    public function test_reassign_without_keep_and_unassign_notify_previous(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $next = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [, $task] = $this->fixture($owner, $assignee);

        $this->as($owner)->patchJson('/api/v1/tasks/'.$task->id, ['assignee_id' => $next->id])
            ->assertOk()->assertJsonCount(0, 'data.collaborators');

        $this->as($owner)->patchJson('/api/v1/tasks/'.$task->id, ['assignee_id' => null])
            ->assertOk()->assertJsonPath('data.assignee', null);

        $this->assertCount(1, $this->notificationsFor($assignee, Notifier::TYPE_TASK_REASSIGNED));
        $unassigned = $this->notificationsFor($next, Notifier::TYPE_TASK_REASSIGNED);
        $this->assertCount(1, $unassigned);
        $this->assertNull($unassigned->first()->data['new_assignee_name']);
    }

    public function test_team_member_assignee_can_hand_over_but_collaborator_cannot(): void
    {
        $owner = $this->makeMembershipUser([Role::OWNER]);
        $assignee = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $next = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        $collaborator = $this->makeMembershipUser([Role::TEAM_MEMBER], $owner->agency_id);
        [, $task] = $this->fixture($owner, $assignee);

        $this->as($owner)->postJson('/api/v1/tasks/'.$task->id.'/collaborators', ['user_id' => $collaborator->id])
            ->assertOk();
        $this->as($collaborator)->patchJson('/api/v1/tasks/'.$task->id, ['assignee_id' => $next->id])
            ->assertStatus(403);

        // The Team Member assignee hands their own task over, staying
        // on as collaborator; other fields stay stripped for them.
        $this->as($assignee)->patchJson('/api/v1/tasks/'.$task->id, [
            'assignee_id' => $next->id,
            'keep_previous_assignee_as_collaborator' => true,
            'title' => 'Sneaky rename',
        ])->assertOk()
            ->assertJsonPath('data.assignee.id', $next->id)
            ->assertJsonPath('data.title', $task->title);
        $this->assertDatabaseHas('task_collaborators', [
            'task_id' => $task->id,
            'user_id' => $assignee->id,
        ]);
    }
}

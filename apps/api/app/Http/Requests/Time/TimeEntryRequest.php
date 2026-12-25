<?php

namespace App\Http\Requests\Time;

use App\Exceptions\ApiException;
use App\Models\Client;
use App\Models\InternalActivityCategory;
use App\Models\Lead;
use App\Models\Project;
use App\Models\Task;
use App\Models\TimeEntry;
use App\Support\InternalActivities;
use App\Support\Tenant;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Manual time entry payload (BE-028, DEC-041 RC-1; Lat 2 BI-102
 * adds internal time). The recorder is always the caller's own
 * membership — there is no membership_id in the payload.
 *
 * Two shapes, never mixed:
 * - project: project_id required, task optional, billable flag,
 *   no activity/client/lead fields.
 * - internal: no project/task, never billable, exactly one
 *   activity (standard key XOR custom category), optional
 *   client_id/lead_id link that never becomes project cost.
 * An update may convert between the shapes when the full target
 * shape is sent; a billed entry is locked in the controller.
 *
 * Cross references follow the project module pattern: a reference
 * from another agency (or a task from another project) is a 422
 * CROSS_TENANT_REFERENCE.
 */
class TimeEntryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // permission middleware + controller scope guard
    }

    protected function prepareForValidation(): void
    {
        // Partial updates validate against the stored interval so
        // ended_at > started_at holds even when only one side is sent.
        $entry = $this->route('timeEntry');
        if ($entry && ! $this->isMethod('post')) {
            $this->merge([
                'started_at' => $this->input('started_at', $entry->started_at?->toISOString()),
                'ended_at' => $this->input('ended_at', $entry->ended_at?->toISOString()),
            ]);
        }
    }

    public function effectiveType(): string
    {
        return $this->input('entry_type')
            ?? $this->route('timeEntry')?->entry_type
            ?? TimeEntry::TYPE_PROJECT;
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post');
        $required = $creating ? ['required'] : ['sometimes'];

        return [
            'entry_type' => ['sometimes', Rule::in([TimeEntry::TYPE_PROJECT, TimeEntry::TYPE_INTERNAL])],
            'project_id' => ['nullable', 'integer'],
            'task_id' => ['nullable', 'integer'],
            'internal_activity_key' => ['nullable', Rule::in(InternalActivities::KEYS)],
            'internal_activity_category_id' => ['nullable', 'integer'],
            'client_id' => ['nullable', 'integer'],
            'lead_id' => ['nullable', 'integer'],
            'started_at' => [...$required, 'date'],
            'ended_at' => [...$required, 'date', 'after:started_at'],
            'billable' => ['sometimes', 'boolean'],
            'note' => ['nullable', 'string', 'max:1000'],
            'edit_reason' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            // One manual entry covers at most one day; longer spans
            // are data-entry mistakes, not work blocks.
            $started = $this->date('started_at');
            $ended = $this->date('ended_at');
            if ($started && $ended && $started->diffInMinutes($ended) > 1440) {
                $validator->errors()->add('ended_at', 'A time entry may cover at most 24 hours.');
            }

            $entry = $this->route('timeEntry');
            $type = $this->effectiveType();
            // Effective values: sent value wins, stored value is the
            // fallback on partial updates. Converting shape requires
            // sending the cleared fields as explicit nulls.
            $effective = fn (string $field) => $this->exists($field)
                ? $this->input($field)
                : $entry?->{$field};

            if ($type === TimeEntry::TYPE_INTERNAL) {
                if ($effective('project_id') !== null) {
                    $validator->errors()->add('project_id', 'Internal time has no project.');
                }
                if ($effective('task_id') !== null) {
                    $validator->errors()->add('task_id', 'Internal time has no task.');
                }
                if ($this->boolean('billable')) {
                    $validator->errors()->add('billable', 'Internal time is never billable.');
                }
                $hasKey = $effective('internal_activity_key') !== null;
                $hasCategory = $effective('internal_activity_category_id') !== null;
                if ($hasKey === $hasCategory) {
                    $validator->errors()->add(
                        'internal_activity_key',
                        'Internal time needs exactly one activity: a standard key or a custom category.'
                    );
                }
            } else {
                if ($effective('project_id') === null) {
                    $validator->errors()->add('project_id', 'Project time needs a project.');
                }
                foreach (['internal_activity_key', 'internal_activity_category_id', 'client_id', 'lead_id'] as $field) {
                    if ($effective($field) !== null) {
                        $validator->errors()->add($field, 'Only internal time carries this field.');
                    }
                }
            }

            // Cross-tenant guards. Unscoped lookups only to tell
            // "missing" apart from "belongs to another agency".
            $projectId = $effective('project_id');
            if ($this->filled('project_id')) {
                $project = Project::withoutGlobalScopes()->find($this->input('project_id'));
                if (! $project) {
                    $validator->errors()->add('project_id', 'Project not found.');
                } elseif ($project->agency_id !== Tenant::id()) {
                    throw new ApiException('CROSS_TENANT_REFERENCE', 422, ['field' => 'project_id']);
                }
            }

            if ($this->filled('task_id')) {
                $task = Task::withoutGlobalScopes()->find($this->input('task_id'));
                if (! $task) {
                    $validator->errors()->add('task_id', 'Task not found.');
                } elseif ($task->agency_id !== Tenant::id()
                    || ($projectId !== null && $task->project_id !== (int) $projectId)) {
                    throw new ApiException('CROSS_TENANT_REFERENCE', 422, ['field' => 'task_id']);
                }
            }

            if ($this->filled('internal_activity_category_id')) {
                $category = InternalActivityCategory::withoutGlobalScopes()
                    ->find($this->input('internal_activity_category_id'));
                if (! $category) {
                    $validator->errors()->add('internal_activity_category_id', 'Activity category not found.');
                } elseif ($category->agency_id !== Tenant::id()) {
                    throw new ApiException('CROSS_TENANT_REFERENCE', 422, ['field' => 'internal_activity_category_id']);
                } elseif (! $category->is_active
                    && (int) $category->id !== (int) ($entry?->internal_activity_category_id ?? 0)) {
                    // Inactive categories stay on old entries but
                    // cannot be picked for a new/changed entry.
                    $validator->errors()->add('internal_activity_category_id', 'Activity category is inactive.');
                }
            }

            foreach (['client_id' => Client::class, 'lead_id' => Lead::class] as $field => $model) {
                if ($this->filled($field)) {
                    $row = $model::withoutGlobalScopes()->find($this->input($field));
                    if (! $row) {
                        $validator->errors()->add($field, 'Reference not found.');
                    } elseif ($row->agency_id !== Tenant::id()) {
                        throw new ApiException('CROSS_TENANT_REFERENCE', 422, ['field' => $field]);
                    }
                }
            }
        });
    }
}

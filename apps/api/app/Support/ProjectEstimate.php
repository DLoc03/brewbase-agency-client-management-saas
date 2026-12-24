<?php

namespace App\Support;

use App\Models\Project;
use Illuminate\Support\Collection;

/**
 * Project estimated-hours figures (BI-101, Lat 1 of the BI
 * completion plan, DEC-045). One computation shared by the project
 * profitability screen and BI so the numbers can never disagree.
 *
 * Missing estimate is null everywhere — never zero, never a
 * warning. Thresholds: >= 80% used warns, > 100% is over. The
 * forecast projects total burn from task-completion progress
 * (logged / progress share); it is null when there is no estimate,
 * no logged time, or no completed task to base a pace on, instead
 * of inventing a number.
 */
class ProjectEstimate
{
    public const STATUS_NOT_SET = 'not_set';

    public const STATUS_ON_TRACK = 'on_track';

    public const STATUS_WARNING = 'warning_80';

    public const STATUS_OVER = 'over_100';

    /**
     * @param  Collection  $entries  time entries of the project
     * @param  Collection  $tasks  tasks of the project
     */
    public static function figures(Project $project, Collection $entries, Collection $tasks): array
    {
        $estimate = $project->estimated_minutes !== null
            ? (int) $project->estimated_minutes : null;
        $logged = (int) $entries->sum('duration_minutes');
        $billable = (int) $entries->where('billable', true)->sum('duration_minutes');
        $taskEstimate = (int) $tasks->whereNotNull('estimated_minutes')->sum('estimated_minutes');
        $tasksMissingEstimate = $tasks->whereNull('estimated_minutes')->count();

        $usedPercent = $estimate !== null && $estimate > 0
            ? round($logged / $estimate * 100, 2) : null;

        $status = self::STATUS_NOT_SET;
        if ($estimate !== null) {
            $status = $usedPercent > 100
                ? self::STATUS_OVER
                : ($usedPercent >= 80 ? self::STATUS_WARNING : self::STATUS_ON_TRACK);
        }

        $progressPercent = $project->progressPercent();
        $forecast = null;
        if ($estimate !== null && $logged > 0 && $progressPercent > 0 && $progressPercent < 100) {
            $forecast = (int) round($logged / ($progressPercent / 100));
        }

        return [
            'project_estimated_minutes' => $estimate,
            'logged_minutes' => $logged,
            'billable_minutes' => $billable,
            'non_billable_minutes' => $logged - $billable,
            'remaining_minutes' => $estimate !== null ? $estimate - $logged : null,
            'used_percent' => $usedPercent,
            'status' => $status,
            'task_estimated_minutes' => $taskEstimate,
            'tasks_missing_estimate' => $tasksMissingEstimate,
            'progress_percent' => $progressPercent,
            'forecast_total_minutes' => $forecast,
            'forecast_over_minutes' => $forecast !== null ? $forecast - $estimate : null,
            'scope_creep_risk' => $forecast !== null && $forecast > $estimate,
        ];
    }
}

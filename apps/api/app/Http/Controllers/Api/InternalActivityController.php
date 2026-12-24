<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\InternalActivityCategory;
use App\Support\InternalActivities;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Internal-activity catalogue (Lat 2, BI-102): the standard keys
 * every agency shares plus custom categories the agency adds.
 * Reading needs time.view (every staff role records internal
 * time); managing custom categories needs time.activities.manage
 * (Owner/Admin). Categories are deactivated, never deleted, so
 * entries that used them keep their label.
 */
class InternalActivityController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $custom = InternalActivityCategory::query()
            ->when(! $request->boolean('include_inactive'),
                fn ($q) => $q->where('is_active', true))
            ->orderBy('name')->get()
            ->map(fn (InternalActivityCategory $c) => $this->present($c));

        return response()->json(['data' => [
            'standard' => InternalActivities::KEYS,
            'custom' => $custom->values()->all(),
            'can_manage' => $request->user()->hasPermission('time.activities.manage'),
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100',
                Rule::unique('internal_activity_categories', 'name')
                    ->where('agency_id', $request->user()->currentMembership()->agency_id)],
        ]);

        $category = InternalActivityCategory::create([
            'name' => trim($data['name']),
            'is_active' => true,
        ]);

        return response()->json(['data' => $this->present($category)], 201);
    }

    public function update(Request $request, InternalActivityCategory $category): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:100',
                Rule::unique('internal_activity_categories', 'name')
                    ->where('agency_id', $request->user()->currentMembership()->agency_id)
                    ->ignore($category->id)],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $category->fill([
            'name' => isset($data['name']) ? trim($data['name']) : $category->name,
            'is_active' => $data['is_active'] ?? $category->is_active,
        ])->save();

        return response()->json(['data' => $this->present($category)]);
    }

    private function present(InternalActivityCategory $category): array
    {
        return [
            'id' => $category->id,
            'name' => $category->name,
            'is_active' => (bool) $category->is_active,
        ];
    }
}

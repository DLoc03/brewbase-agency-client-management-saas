<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Holiday;
use App\Models\LeaveRecord;
use App\Models\Membership;
use App\Models\Role;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Lat 4 (BI-104, DEC-045) leave, make-up work and holidays.
 *
 * Recording is open: every staff member records their own leave
 * (pending) under time.view; Owner/Admin confirm with a minimal
 * step (leave.manage) and may create/edit/confirm records for
 * other members — records they create start confirmed. PM sees
 * the whole team's leave and capacity without money; Member,
 * Sales and Accountant see only their own records. Holidays are
 * agency-wide, managed by Owner/Admin, visible to all staff.
 * Only confirmed records move capacity (CapacityCalendar).
 */
class LeaveController extends Controller
{
    /** Owner/Admin/PM see the whole team; everyone else only self. */
    private function seesAll(Request $request): bool
    {
        return $request->user()->hasAnyRole(
            [Role::OWNER, Role::ADMIN, Role::PROJECT_MANAGER]
        );
    }

    private function canManage(Request $request): bool
    {
        return $request->user()->currentMembership()?->hasPermission('leave.manage') ?? false;
    }

    public function index(Request $request): JsonResponse
    {
        $data = $this->validateFilters($request);
        $rows = $this->scopedQuery($request, $data)
            ->with(['membership.user:id,name', 'confirmedBy.user:id,name'])
            // Actionable first: pending confirmation on top, then
            // confirmed, rejected, cancelled last — a cancelled
            // future record must never sit above a pending one.
            // Newest start date first inside each status group.
            ->orderByRaw(
                'CASE status WHEN ? THEN 0 WHEN ? THEN 1 WHEN ? THEN 2 ELSE 3 END',
                [LeaveRecord::STATUS_PENDING, LeaveRecord::STATUS_CONFIRMED,
                    LeaveRecord::STATUS_REJECTED]
            )
            ->orderByDesc('starts_on')->orderByDesc('id')
            ->limit(500)->get();

        return response()->json(['data' => [
            'rows' => $rows->map(fn (LeaveRecord $r) => $this->present($request, $r))->values()->all(),
            'pending_count' => $rows->where('status', LeaveRecord::STATUS_PENDING)->count(),
            'can_manage' => $this->canManage($request),
            'can_see_all' => $this->seesAll($request),
            'own_membership_id' => $request->user()->currentMembership()->id,
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validateRecord($request, required: true);
        $own = $request->user()->currentMembership();
        $targetId = $data['membership_id'] ?? $own->id;
        unset($data['membership_id']);

        if ($targetId !== $own->id && ! $this->canManage($request)) {
            return $this->forbidden('Only Owner/Admin can record leave for another member.');
        }
        $target = Membership::query()->where('kind', Membership::KIND_STAFF)
            ->where('is_active', true)->find($targetId);
        if (! $target) {
            return response()->json(['error' => [
                'code' => 'MEMBERSHIP_NOT_FOUND',
                'message' => 'Target membership was not found in this agency.',
            ]], 404);
        }

        $manage = $this->canManage($request);
        $record = LeaveRecord::create(array_merge($data, [
            'membership_id' => $target->id,
            'status' => $manage
                ? LeaveRecord::STATUS_CONFIRMED : LeaveRecord::STATUS_PENDING,
            'created_by_membership_id' => $own->id,
            'confirmed_by_membership_id' => $manage ? $own->id : null,
            'confirmed_at' => $manage ? now() : null,
        ]));

        return response()->json(['data' => $this->present(
            $request, $record->load(['membership.user:id,name', 'confirmedBy.user:id,name'])
        )], 201);
    }

    public function update(Request $request, LeaveRecord $leaveRecord): JsonResponse
    {
        $own = $request->user()->currentMembership();
        $isOwn = $leaveRecord->membership_id === $own->id;
        if (! $this->canManage($request)) {
            // Members edit only their own not-yet-confirmed record;
            // editing a rejected record sends it back to pending.
            if (! $isOwn || ! in_array($leaveRecord->status, [
                LeaveRecord::STATUS_PENDING, LeaveRecord::STATUS_REJECTED,
            ], true)) {
                return $this->forbidden(
                    'Only a pending or rejected record of your own can be edited; '
                    .'confirmed records are changed by Owner/Admin.'
                );
            }
        }
        $data = $this->validateRecord($request, required: false);
        unset($data['membership_id']);
        $merged = array_merge([
            'type' => $leaveRecord->type,
            'starts_on' => $leaveRecord->starts_on->toDateString(),
            'ends_on' => $leaveRecord->ends_on->toDateString(),
            'minutes_per_day' => $leaveRecord->minutes_per_day,
        ], $data);
        if ($error = $this->rangeError($merged)) {
            return $error;
        }
        if (! $this->canManage($request)
            && $leaveRecord->status === LeaveRecord::STATUS_REJECTED) {
            $data['status'] = LeaveRecord::STATUS_PENDING;
            $data['confirmed_by_membership_id'] = null;
            $data['confirmed_at'] = null;
        }
        $leaveRecord->update($data);

        return response()->json(['data' => $this->present(
            $request, $leaveRecord->load(['membership.user:id,name', 'confirmedBy.user:id,name'])
        )]);
    }

    public function confirm(Request $request, LeaveRecord $leaveRecord): JsonResponse
    {
        if (! in_array($leaveRecord->status, [
            LeaveRecord::STATUS_PENDING, LeaveRecord::STATUS_CONFIRMED,
        ], true)) {
            return $this->unprocessable('Only a pending record can be confirmed.');
        }
        $leaveRecord->update([
            'status' => LeaveRecord::STATUS_CONFIRMED,
            'confirmed_by_membership_id' => $request->user()->currentMembership()->id,
            'confirmed_at' => now(),
        ]);

        return response()->json(['data' => $this->present(
            $request, $leaveRecord->load(['membership.user:id,name', 'confirmedBy.user:id,name'])
        )]);
    }

    public function reject(Request $request, LeaveRecord $leaveRecord): JsonResponse
    {
        if ($leaveRecord->status !== LeaveRecord::STATUS_PENDING) {
            return $this->unprocessable('Only a pending record can be rejected.');
        }
        $leaveRecord->update([
            'status' => LeaveRecord::STATUS_REJECTED,
            'confirmed_by_membership_id' => $request->user()->currentMembership()->id,
            'confirmed_at' => now(),
        ]);

        return response()->json(['data' => $this->present(
            $request, $leaveRecord->load(['membership.user:id,name', 'confirmedBy.user:id,name'])
        )]);
    }

    public function cancel(Request $request, LeaveRecord $leaveRecord): JsonResponse
    {
        $own = $request->user()->currentMembership();
        if ($leaveRecord->membership_id !== $own->id && ! $this->canManage($request)) {
            return $this->forbidden('Only the owner of the record or Owner/Admin can cancel it.');
        }
        if (in_array($leaveRecord->status, [
            LeaveRecord::STATUS_PENDING, LeaveRecord::STATUS_CONFIRMED,
        ], true)) {
            $leaveRecord->update(['status' => LeaveRecord::STATUS_CANCELLED]);
        }

        return response()->json(['data' => $this->present(
            $request, $leaveRecord->load(['membership.user:id,name', 'confirmedBy.user:id,name'])
        )]);
    }

    public function export(Request $request): StreamedResponse
    {
        $data = $this->validateFilters($request);
        $rows = $this->scopedQuery($request, $data)
            ->with(['membership.user:id,name'])
            ->orderBy('starts_on')->orderBy('id')->get();
        $vi = ($data['locale'] ?? 'vi') === 'vi';
        $typeLabels = $vi
            ? ['annual_leave' => 'Nghỉ phép', 'unpaid_leave' => 'Nghỉ không lương',
                'makeup_work' => 'Làm bù']
            : ['annual_leave' => 'Annual leave', 'unpaid_leave' => 'Unpaid leave',
                'makeup_work' => 'Make-up work'];
        $statusLabels = $vi
            ? ['pending' => 'Chờ xác nhận', 'confirmed' => 'Đã xác nhận',
                'rejected' => 'Bị từ chối', 'cancelled' => 'Đã huỷ']
            : ['pending' => 'Pending', 'confirmed' => 'Confirmed',
                'rejected' => 'Rejected', 'cancelled' => 'Cancelled'];

        return $this->csv(
            'leave-records.csv',
            $vi ? ['Thành viên', 'Loại', 'Từ ngày', 'Đến ngày', 'Phút/ngày',
                'Trạng thái', 'Ghi chú']
                : ['Member', 'Type', 'Starts on', 'Ends on', 'Minutes per day',
                    'Status', 'Notes'],
            $rows->map(fn (LeaveRecord $r) => [
                $r->membership?->user?->name,
                $typeLabels[$r->type] ?? $r->type,
                $r->starts_on->toDateString(), $r->ends_on->toDateString(),
                $r->minutes_per_day,
                $statusLabels[$r->status] ?? $r->status,
                $r->notes,
            ])->all(),
        );
    }

    // --- Holidays -------------------------------------------------

    public function holidays(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'status' => ['nullable', Rule::in([...Holiday::STATUSES, 'all'])],
        ]);
        $rows = Holiday::query()
            ->when(($data['status'] ?? 'all') !== 'all',
                fn ($q) => $q->where('status', $data['status']))
            ->when($data['from'] ?? null, fn ($q, $v) => $q->where('ends_on', '>=', $v))
            ->when($data['to'] ?? null, fn ($q, $v) => $q->where('starts_on', '<=', $v))
            // Active holidays before cancelled ones, then by date —
            // same actionable-first order as the leave list.
            ->orderByRaw('CASE WHEN status = ? THEN 0 ELSE 1 END', [Holiday::STATUS_ACTIVE])
            ->orderBy('starts_on')->orderBy('id')->get();

        return response()->json(['data' => [
            'rows' => $rows->map(fn (Holiday $h) => $this->presentHoliday($h))->values()->all(),
            'can_manage' => $this->canManage($request),
        ]]);
    }

    public function storeHoliday(Request $request): JsonResponse
    {
        $data = $this->validateHoliday($request, required: true);
        $holiday = Holiday::create(array_merge($data, [
            'status' => Holiday::STATUS_ACTIVE,
            'created_by_membership_id' => $request->user()->currentMembership()->id,
        ]));

        return response()->json(['data' => $this->presentHoliday($holiday)], 201);
    }

    public function updateHoliday(Request $request, Holiday $holiday): JsonResponse
    {
        $holiday->update($this->validateHoliday($request, required: false));

        return response()->json(['data' => $this->presentHoliday($holiday)]);
    }

    public function cancelHoliday(Holiday $holiday): JsonResponse
    {
        $holiday->update(['status' => Holiday::STATUS_CANCELLED]);

        return response()->json(['data' => $this->presentHoliday($holiday)]);
    }

    public function reactivateHoliday(Holiday $holiday): JsonResponse
    {
        $holiday->update(['status' => Holiday::STATUS_ACTIVE]);

        return response()->json(['data' => $this->presentHoliday($holiday)]);
    }

    // --- Internals ------------------------------------------------

    private function scopedQuery(Request $request, array $data)
    {
        $query = LeaveRecord::query();
        if (! $this->seesAll($request)) {
            $query->where('membership_id', $request->user()->currentMembership()->id);
        } elseif (! empty($data['membership_id'])) {
            $query->where('membership_id', $data['membership_id']);
        }

        return $query
            ->when($data['from'] ?? null, fn ($q, $v) => $q->where('ends_on', '>=', $v))
            ->when($data['to'] ?? null, fn ($q, $v) => $q->where('starts_on', '<=', $v))
            ->when(($data['status'] ?? 'all') !== 'all',
                fn ($q) => $q->where('status', $data['status']))
            ->when($data['type'] ?? null, fn ($q, $v) => $q->where('type', $v));
    }

    private function present(Request $request, LeaveRecord $record): array
    {
        $own = $request->user()->currentMembership();
        $isOwn = $record->membership_id === $own->id;
        $manage = $this->canManage($request);

        return [
            'id' => $record->id,
            'membership_id' => $record->membership_id,
            'user_id' => $record->membership?->user_id,
            'member_name' => $record->membership?->user?->name,
            'type' => $record->type,
            'starts_on' => $record->starts_on->toDateString(),
            'ends_on' => $record->ends_on->toDateString(),
            'minutes_per_day' => $record->minutes_per_day,
            'status' => $record->status,
            'notes' => $record->notes,
            'is_own' => $isOwn,
            'confirmed_by_name' => $record->confirmedBy?->user?->name,
            'confirmed_at' => $record->confirmed_at?->toIso8601String(),
            'can_edit' => $manage || ($isOwn && in_array($record->status, [
                LeaveRecord::STATUS_PENDING, LeaveRecord::STATUS_REJECTED,
            ], true)),
            'can_cancel' => ($manage || $isOwn) && in_array($record->status, [
                LeaveRecord::STATUS_PENDING, LeaveRecord::STATUS_CONFIRMED,
            ], true),
            'can_confirm' => $manage && $record->status === LeaveRecord::STATUS_PENDING,
        ];
    }

    private function presentHoliday(Holiday $holiday): array
    {
        return [
            'id' => $holiday->id,
            'name' => $holiday->name,
            'starts_on' => $holiday->starts_on->toDateString(),
            'ends_on' => $holiday->ends_on->toDateString(),
            'minutes_per_day' => $holiday->minutes_per_day,
            'status' => $holiday->status,
            'notes' => $holiday->notes,
        ];
    }

    private function validateFilters(Request $request): array
    {
        return $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'status' => ['nullable', Rule::in([...LeaveRecord::STATUSES, 'all'])],
            'type' => ['nullable', Rule::in(LeaveRecord::TYPES)],
            'membership_id' => ['nullable', 'integer'],
            'locale' => ['nullable', 'in:vi,en'],
        ]);
    }

    private function validateRecord(Request $request, bool $required): array
    {
        $rule = $required ? 'required' : 'sometimes';
        $data = $request->validate([
            'membership_id' => ['sometimes', 'nullable', 'integer'],
            'type' => [$rule, Rule::in(LeaveRecord::TYPES)],
            'starts_on' => [$rule, 'date'],
            'ends_on' => [$rule, 'date', 'after_or_equal:starts_on'],
            'minutes_per_day' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:1440'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);
        if ($required && ($error = $this->rangeError($data))) {
            abort($error);
        }

        return $data;
    }

    /** Range cap + make-up minutes rule, shared by store/update. */
    private function rangeError(array $data): ?JsonResponse
    {
        $days = Carbon::parse($data['starts_on'])
            ->diffInDays(Carbon::parse($data['ends_on'])) + 1;
        if ($days > 366) {
            return $this->unprocessable('A leave record can span at most 366 days.');
        }
        if (($data['type'] ?? null) === LeaveRecord::TYPE_MAKEUP
            && empty($data['minutes_per_day'])) {
            return $this->unprocessable(
                'Make-up work needs explicit minutes per day.'
            );
        }

        return null;
    }

    private function validateHoliday(Request $request, bool $required): array
    {
        $rule = $required ? 'required' : 'sometimes';

        return $request->validate([
            'name' => [$rule, 'string', 'max:150'],
            'starts_on' => [$rule, 'date'],
            'ends_on' => [$rule, 'date', 'after_or_equal:starts_on'],
            'minutes_per_day' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:1440'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);
    }

    private function forbidden(string $message): JsonResponse
    {
        return response()->json(['error' => [
            'code' => 'FORBIDDEN', 'message' => $message,
        ]], 403);
    }

    private function unprocessable(string $message): JsonResponse
    {
        return response()->json(['error' => [
            'code' => 'LEAVE_RECORD_INVALID', 'message' => $message,
        ]], 422);
    }

    private function csv(string $filename, array $headers, array $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($headers, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // UTF-8 BOM for Excel (Vietnamese headers)
            fputcsv($out, $headers);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}

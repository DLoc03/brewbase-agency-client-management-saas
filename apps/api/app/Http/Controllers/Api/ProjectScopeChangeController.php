<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Mail\ScopeChangeRequestMail;
use App\Models\Agency;
use App\Models\Membership;
use App\Models\Project;
use App\Models\ScopeChange;
use App\Models\ScopeChangeHistory;
use App\Support\ApiError;
use App\Support\ScopeChanges;
use App\Support\WorkspaceAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Staff side of scope changes (Khoi B, FIX-097, DEC-048). A scope
 * change is its own record on a project, optionally linked to an
 * approval request and creatable independently; it is not a
 * revision round and never rewrites the project's budget,
 * estimate or due date. Lifecycle: draft -> pending_client ->
 * agreed / rejected; draft/pending -> cancelled; agreed ->
 * cancelled only with scope_changes.confirm and a reason.
 * Rejected/cancelled are terminal — re-proposing creates a new
 * record linked via supersedes_id. Internal agreement and
 * off-Portal confirmation also need scope_changes.confirm and are
 * distinguishable in data (agreement_kind) and display. Every
 * action appends history and a workspace audit row in the same
 * transaction. Money is cut server-side without
 * projects.finance.view (PM sees hours/deadline, never money).
 */
class ProjectScopeChangeController extends Controller
{
    private const RELATIONS = [
        'approvalRequest:id,title', 'proposer:id,name',
        'sender:id,name', 'responder:id,name', 'confirmer:id,name',
    ];

    /**
     * List + reconciliation totals. Actionable first: pending
     * client, then drafts, agreed, rejected/cancelled last;
     * newest first inside a group.
     */
    public function index(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $seesMoney = ScopeChanges::seesMoney($request->user());

        $changes = $project->scopeChanges()
            ->with(self::RELATIONS)
            ->orderByRaw("CASE status
                WHEN 'pending_client' THEN 0
                WHEN 'draft' THEN 1
                WHEN 'agreed' THEN 2
                WHEN 'rejected' THEN 3
                ELSE 4 END")
            ->orderByDesc('created_at')->orderByDesc('id')
            ->get();

        return response()->json(['data' => [
            'scope_changes' => $changes
                ->map(fn (ScopeChange $c) => ScopeChanges::present($c, $seesMoney))
                ->values()->all(),
            'totals' => ScopeChanges::totals($project, $seesMoney),
            'can_manage' => $request->user()->hasPermission('scope_changes.manage'),
            'can_confirm' => $request->user()->hasPermission('scope_changes.confirm'),
            'sees_money' => $seesMoney,
            'currency' => Agency::query()->whereKey($project->agency_id)->value('base_currency') ?? 'USD',
        ]]);
    }

    /** One scope change with its append-only history. */
    public function show(Request $request, Project $project, int $scopeChangeId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $change = $this->find($project, $scopeChangeId);
        $change->load([...self::RELATIONS, 'history.actor:id,name']);

        return response()->json(['data' => array_merge(
            ScopeChanges::present($change, ScopeChanges::seesMoney($request->user())),
            ['history' => ScopeChanges::presentHistory($change)],
        )]);
    }

    public function store(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        if (! $project->acceptsScopeChanges()) {
            throw new ApiException('SCOPE_CHANGE_PROJECT_CLOSED', 422);
        }
        $data = $this->validatePayload($request, $project, creating: true);

        $change = DB::transaction(function () use ($request, $project, $data) {
            $change = $project->scopeChanges()->create([
                ...$data,
                'status' => ScopeChange::STATUS_DRAFT,
                'proposed_by' => $request->user()->id,
            ]);
            $this->record($request, $change, ScopeChangeHistory::ACTION_CREATED,
                null, ScopeChange::STATUS_DRAFT,
                WorkspaceAudit::SCOPE_CHANGE_CREATED);

            return $change;
        });

        return $this->respond($request, $change, 201);
    }

    /** Edit a draft. Agreed/rejected/cancelled records are immutable. */
    public function update(Request $request, Project $project, int $scopeChangeId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $change = $this->find($project, $scopeChangeId);
        if (! $change->isDraft()) {
            throw new ApiException('SCOPE_CHANGE_INVALID_TRANSITION', 422);
        }
        $data = $this->validatePayload($request, $project, creating: false);

        DB::transaction(function () use ($request, $change, $data) {
            $changes = [];
            foreach ($data as $field => $value) {
                $old = $change->{$field};
                $oldComparable = $old instanceof \DateTimeInterface
                    ? $old->format('Y-m-d')
                    : $old;
                if ((string) ($oldComparable ?? '') !== (string) ($value ?? '')) {
                    $changes[$field] = ['old' => $oldComparable, 'new' => $value];
                }
            }
            $change->fill($data)->save();
            $this->record($request, $change, ScopeChangeHistory::ACTION_UPDATED,
                $change->status, $change->status,
                WorkspaceAudit::SCOPE_CHANGE_UPDATED,
                changes: $changes === [] ? null : $changes);
        });

        return $this->respond($request, $change->refresh());
    }

    /**
     * Send a draft to the client for confirmation: status becomes
     * pending_client, the Portal shows it, and every active Portal
     * account of the client is emailed (settled default 6). A mail
     * failure never rolls the send back — it is logged, and the
     * proposal still waits in the Portal.
     */
    public function send(Request $request, Project $project, int $scopeChangeId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $change = $this->find($project, $scopeChangeId);
        if (! $change->isDraft()) {
            throw new ApiException('SCOPE_CHANGE_INVALID_TRANSITION', 422);
        }

        DB::transaction(function () use ($request, $change) {
            $from = $change->status;
            $change->forceFill([
                'status' => ScopeChange::STATUS_PENDING_CLIENT,
                'sent_by' => $request->user()->id,
                'sent_at' => now(),
            ])->save();
            $this->record($request, $change, ScopeChangeHistory::ACTION_SENT,
                $from, ScopeChange::STATUS_PENDING_CLIENT,
                WorkspaceAudit::SCOPE_CHANGE_SENT);
        });

        $this->emailClient($project, $change->refresh());

        return $this->respond($request, $change);
    }

    /**
     * Cancel a proposal (scope_changes.manage) or an agreed change
     * (scope_changes.confirm + mandatory reason). Rejected and
     * already-cancelled records are terminal.
     */
    public function cancel(Request $request, Project $project, int $scopeChangeId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $change = $this->find($project, $scopeChangeId);
        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($change->isTerminal()) {
            throw new ApiException('SCOPE_CHANGE_INVALID_TRANSITION', 422);
        }
        if ($change->isAgreed()) {
            if (! $request->user()->hasPermission('scope_changes.confirm')) {
                return ApiError::respond('FORBIDDEN', 403);
            }
            if (trim((string) ($data['note'] ?? '')) === '') {
                throw ValidationException::withMessages([
                    'note' => ['A reason is required when cancelling an agreed scope change.'],
                ]);
            }
        }

        DB::transaction(function () use ($request, $change, $data) {
            $from = $change->status;
            $change->forceFill(['status' => ScopeChange::STATUS_CANCELLED])->save();
            $this->record($request, $change, ScopeChangeHistory::ACTION_CANCELLED,
                $from, ScopeChange::STATUS_CANCELLED,
                WorkspaceAudit::SCOPE_CHANGE_CANCELLED,
                note: $data['note'] ?? null);
        });

        return $this->respond($request, $change->refresh());
    }

    /**
     * Mark a draft agreed internally (settled default 5): the
     * change does not affect the client agreement, so it never
     * goes through the Portal. scope_changes.confirm only.
     */
    public function agreeInternal(Request $request, Project $project, int $scopeChangeId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $change = $this->find($project, $scopeChangeId);
        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:1000'],
        ]);
        if (! $change->isDraft()) {
            throw new ApiException('SCOPE_CHANGE_INVALID_TRANSITION', 422);
        }

        DB::transaction(function () use ($request, $change, $data) {
            $change->forceFill([
                'status' => ScopeChange::STATUS_AGREED,
                'agreement_kind' => ScopeChange::AGREEMENT_INTERNAL,
                'confirmed_by' => $request->user()->id,
                'responded_at' => now(),
            ])->save();
            $this->record($request, $change, ScopeChangeHistory::ACTION_AGREED_INTERNAL,
                ScopeChange::STATUS_DRAFT, ScopeChange::STATUS_AGREED,
                WorkspaceAudit::SCOPE_CHANGE_AGREED_INTERNAL,
                note: $data['note'] ?? null);
        });

        return $this->respond($request, $change->refresh());
    }

    /**
     * Record a client confirmation given outside the Portal
     * (settled default 4): source is mandatory, permission is
     * scope_changes.confirm, and the audit row names the source so
     * an off-Portal agreement is never mistaken for a Portal one.
     */
    public function agreeOffPortal(Request $request, Project $project, int $scopeChangeId): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);
        $change = $this->find($project, $scopeChangeId);
        $data = $request->validate([
            'confirmation_source' => ['required', 'string', 'max:1000'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);
        if (! $change->isDraft() && ! $change->isPendingClient()) {
            throw new ApiException('SCOPE_CHANGE_INVALID_TRANSITION', 422);
        }

        DB::transaction(function () use ($request, $change, $data) {
            $from = $change->status;
            $change->forceFill([
                'status' => ScopeChange::STATUS_AGREED,
                'agreement_kind' => ScopeChange::AGREEMENT_OFF_PORTAL,
                'confirmation_source' => trim($data['confirmation_source']),
                'confirmed_by' => $request->user()->id,
                'responded_at' => now(),
            ])->save();
            $this->record($request, $change, ScopeChangeHistory::ACTION_AGREED_OFF_PORTAL,
                $from, ScopeChange::STATUS_AGREED,
                WorkspaceAudit::SCOPE_CHANGE_AGREED_OFF_PORTAL,
                note: $data['note'] ?? null,
                metadata: ['confirmation_source' => trim($data['confirmation_source'])]);
        });

        return $this->respond($request, $change->refresh());
    }

    private function find(Project $project, int $scopeChangeId): ScopeChange
    {
        return $project->scopeChanges()->findOrFail($scopeChangeId);
    }

    private function respond(Request $request, ScopeChange $change, int $status = 200): JsonResponse
    {
        $change->load(self::RELATIONS);

        return response()->json(['data' => ScopeChanges::present(
            $change, ScopeChanges::seesMoney($request->user())
        )], $status);
    }

    /**
     * Shared create/update payload. Deltas stay nullable (null =
     * aspect unchanged, 0 = confirmed no change, negative narrows
     * scope); linked approval / superseded record must belong to
     * the same project.
     */
    private function validatePayload(Request $request, Project $project, bool $creating): array
    {
        $presence = $creating ? 'required' : 'sometimes';
        $data = $request->validate([
            'title' => [$presence, 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'origin' => ['sometimes', Rule::in(ScopeChange::ORIGINS)],
            'reason' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'internal_note' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'estimated_minutes_delta' => ['sometimes', 'nullable', 'integer', 'min:-1000000', 'max:1000000'],
            'budget_delta' => ['sometimes', 'nullable', 'numeric', 'min:-999999999', 'max:999999999'],
            'due_date_delta_days' => ['sometimes', 'nullable', 'integer', 'min:-3650', 'max:3650'],
            'new_due_date' => ['sometimes', 'nullable', 'date'],
            'approval_request_id' => ['sometimes', 'nullable', 'integer'],
            'supersedes_id' => ['sometimes', 'nullable', 'integer'],
        ]);

        $errors = [];
        if (! empty($data['approval_request_id'])
            && ! $project->approvalRequests()->whereKey($data['approval_request_id'])->exists()) {
            $errors['approval_request_id'] = ['The selected approval request does not belong to this project.'];
        }
        if (! empty($data['supersedes_id'])
            && ! $project->scopeChanges()->whereKey($data['supersedes_id'])->exists()) {
            $errors['supersedes_id'] = ['The selected scope change does not belong to this project.'];
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        // Trim text, keep explicit nulls (aspect unchanged).
        foreach (['title', 'description', 'reason', 'internal_note'] as $field) {
            if (isset($data[$field]) && is_string($data[$field])) {
                $data[$field] = trim($data[$field]);
                if ($data[$field] === '' && $field !== 'title') {
                    $data[$field] = null;
                }
            }
        }
        if (isset($data['budget_delta']) && $data['budget_delta'] !== null) {
            $data['budget_delta'] = number_format(round((float) $data['budget_delta'], 2), 2, '.', '');
        }

        return $data;
    }

    /** Append history + audit for one action, same transaction. */
    private function record(
        Request $request,
        ScopeChange $change,
        string $action,
        ?string $from,
        ?string $to,
        string $auditAction,
        ?string $note = null,
        ?array $changes = null,
        array $metadata = [],
    ): void {
        ScopeChangeHistory::create([
            'scope_change_id' => $change->id,
            'action' => $action,
            'from_status' => $from,
            'to_status' => $to,
            'changes' => $changes,
            'note' => $note !== null && trim($note) !== '' ? trim($note) : null,
            'actor_id' => $request->user()->id,
        ]);

        WorkspaceAudit::record(
            $request->user(),
            $auditAction,
            WorkspaceAudit::TARGET_SCOPE_CHANGE,
            $change->id,
            $change->title,
            array_merge([
                'project_id' => $change->project_id,
                'from_status' => $from,
                'to_status' => $to,
                'agreement_kind' => $change->agreement_kind,
                'note' => $note,
            ], $metadata),
            $request->ip(),
        );
    }

    /** Email every active Portal account of the project's client. */
    private function emailClient(Project $project, ScopeChange $change): void
    {
        try {
            $recipients = Membership::query()
                ->where('kind', Membership::KIND_CLIENT)
                ->where('client_id', $project->client_id)
                ->where('is_active', true)
                ->with('user')
                ->get()
                ->map(fn (Membership $m) => $m->user)
                ->filter(fn ($user) => $user && $user->email && ($user->is_active ?? true))
                ->unique('id');

            $portalUrl = rtrim((string) config('app.frontend_url'), '/')
                ."/portal/projects/{$project->id}?tab=scope-changes";
            $change->loadMissing(['project', 'agency']);

            foreach ($recipients as $user) {
                try {
                    $locale = in_array($user->locale, ['vi', 'en'], true) ? $user->locale : 'en';
                    Mail::to($user->email)->send(new ScopeChangeRequestMail(
                        $change, $user->name, $portalUrl, $locale,
                    ));
                } catch (Throwable $e) {
                    Log::warning('Scope change request email failed.', [
                        'scope_change_id' => $change->id,
                        'error' => $e->getMessage(),
                    ]);
                }
            }
        } catch (Throwable $e) {
            Log::warning('Scope change client email lookup failed.', [
                'scope_change_id' => $change->id,
                'error' => $e->getMessage(),
            ]);
        }
    }
}

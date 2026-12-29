<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Api\Concerns\ResolvesPortalProject;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\ScopeChange;
use App\Models\ScopeChangeHistory;
use App\Support\Notifier;
use App\Support\ScopeChanges;
use App\Support\WorkspaceAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Portal side of scope changes (Khoi B, FIX-097, DEC-048). The
 * client sees only proposals actually sent to them on their own
 * projects — never drafts, never internal notes, never revision
 * classification labels. Confirming or rejecting follows the
 * approval claim pattern: the first response wins atomically,
 * rejection requires a note (error on the exact field), and the
 * proposer plus the project manager are notified in-app.
 * Confirmation is a business agreement, not an e-signature.
 */
class PortalScopeChangeController extends Controller
{
    use ResolvesPortalProject;

    private const RELATIONS = [
        'approvalRequest:id,title', 'proposer:id,name', 'responder:id,name',
    ];

    /**
     * Sent proposals of the client's project, waiting-for-decision
     * first, then agreed, rejected/cancelled last.
     */
    public function index(Request $request, int $projectId): JsonResponse
    {
        $project = $this->portalProject($projectId);

        $changes = $project->scopeChanges()
            // Only proposals actually sent to the client, plus
            // off-Portal agreements the client already confirmed
            // outside. Drafts, cancelled drafts and internally
            // agreed changes never involved the client.
            ->where(fn ($q) => $q
                ->whereNotNull('sent_at')
                ->orWhere('agreement_kind', ScopeChange::AGREEMENT_OFF_PORTAL))
            ->with(self::RELATIONS)
            ->orderByRaw("CASE status
                WHEN 'pending_client' THEN 0
                WHEN 'agreed' THEN 1
                WHEN 'rejected' THEN 2
                ELSE 3 END")
            ->orderByDesc('created_at')->orderByDesc('id')
            ->get();

        return response()->json(['data' => [
            'scope_changes' => $changes
                ->map(fn (ScopeChange $c) => ScopeChanges::present($c, true, portal: true))
                ->values()->all(),
            'pending_count' => $changes
                ->where('status', ScopeChange::STATUS_PENDING_CLIENT)->count(),
            'currency' => Agency::query()->whereKey($project->agency_id)->value('base_currency') ?? 'USD',
        ]]);
    }

    /**
     * Confirm (agreed) or reject (note mandatory) a sent proposal.
     * The claim update only lands while the record is still
     * pending_client, so two client accounts answering at once
     * produce exactly one result.
     */
    public function respond(Request $request, int $projectId, int $scopeChangeId): JsonResponse
    {
        $project = $this->portalProject($projectId);
        $change = $project->scopeChanges()
            ->where('status', '!=', ScopeChange::STATUS_DRAFT)
            ->findOrFail($scopeChangeId);

        $data = $request->validate([
            'decision' => ['required', Rule::in(ScopeChange::DECISIONS)],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);
        if ($data['decision'] === ScopeChange::STATUS_REJECTED
            && trim((string) ($data['note'] ?? '')) === '') {
            throw ValidationException::withMessages([
                'note' => ['A note is required when rejecting a scope change.'],
            ]);
        }

        $agreed = $data['decision'] === ScopeChange::STATUS_AGREED;
        $claimed = DB::transaction(function () use ($request, $change, $data, $agreed) {
            $claimed = ScopeChange::query()
                ->whereKey($change->id)
                ->where('status', ScopeChange::STATUS_PENDING_CLIENT)
                ->update([
                    'status' => $data['decision'],
                    'agreement_kind' => $agreed ? ScopeChange::AGREEMENT_PORTAL : null,
                    'responded_by' => $request->user()->id,
                    'responded_at' => now(),
                    'response_note' => isset($data['note']) && trim($data['note']) !== ''
                        ? trim($data['note'])
                        : null,
                    'updated_at' => now(),
                ]);
            if ($claimed === 0) {
                return 0;
            }

            $change->refresh();
            ScopeChangeHistory::create([
                'scope_change_id' => $change->id,
                'action' => $agreed
                    ? ScopeChangeHistory::ACTION_AGREED
                    : ScopeChangeHistory::ACTION_REJECTED,
                'from_status' => ScopeChange::STATUS_PENDING_CLIENT,
                'to_status' => $data['decision'],
                'note' => $change->response_note,
                'actor_id' => $request->user()->id,
            ]);
            WorkspaceAudit::record(
                $request->user(),
                $agreed
                    ? WorkspaceAudit::SCOPE_CHANGE_AGREED
                    : WorkspaceAudit::SCOPE_CHANGE_REJECTED,
                WorkspaceAudit::TARGET_SCOPE_CHANGE,
                $change->id,
                $change->title,
                [
                    'project_id' => $change->project_id,
                    'from_status' => ScopeChange::STATUS_PENDING_CLIENT,
                    'to_status' => $data['decision'],
                    'agreement_kind' => $change->agreement_kind,
                    'note' => $change->response_note,
                ],
                $request->ip(),
            );

            return $claimed;
        });

        if ($claimed === 0) {
            throw new ApiException('SCOPE_CHANGE_ALREADY_RESPONDED', 422);
        }

        $change->refresh();
        Notifier::notifyMany(
            [$change->proposed_by, $project->project_manager_id],
            Notifier::TYPE_PORTAL_SCOPE_CHANGE_RESPONSE,
            [
                'project_id' => $project->id,
                'project_name' => $project->name,
                'scope_change_id' => $change->id,
                'scope_change_title' => $change->title,
                'decision' => $change->status,
                'actor_name' => $request->user()->name,
            ],
            actorId: $request->user()->id,
        );

        $change->load(self::RELATIONS);

        return response()->json(['data' => ScopeChanges::present($change, true, portal: true)]);
    }
}

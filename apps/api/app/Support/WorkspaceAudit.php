<?php

namespace App\Support;

use App\Models\User;
use App\Models\WorkspaceAuditLog;

/**
 * The single write point for the Workspace audit log (BE-032,
 * RC-5a) — the PlatformAudit pattern applied inside the agency
 * tenant. Rules enforced here so no call site can get them wrong:
 * - The actor is snapshotted (id + name + email + first role key at
 *   action time) with no foreign key: rows survive the account.
 * - Action keys are stable machine codes; the FE translates them.
 * - Metadata is scrubbed recursively: any key naming a password,
 *   token or secret is dropped before the row is written.
 * - Callers record inside the same DB transaction as the action
 *   itself, so the trace and the change commit or roll back
 *   together — never a success row before commit.
 */
class WorkspaceAudit
{
    public const TIME_ENTRY_COST_BACKFILLED = 'time_entry.cost_backfilled';

    public const TIME_ENTRY_INTERNAL_EDITED_BY_OTHER = 'time_entry.internal_edited_by_other';

    public const TIME_ENTRY_INTERNAL_DELETED_BY_OTHER = 'time_entry.internal_deleted_by_other';

    public const FILE_DOWNLOAD_LOCKED = 'project_file.download_locked';

    public const FILE_DOWNLOAD_UNLOCKED = 'project_file.download_unlocked';

    // Khoi B (FIX-097, DEC-048): every classification and scope
    // change action is audited in the same transaction.
    public const REVISION_CLASSIFIED = 'approval.revision_classified';

    public const REVISION_RECLASSIFIED = 'approval.revision_reclassified';

    public const SCOPE_CHANGE_CREATED = 'scope_change.created';

    public const SCOPE_CHANGE_UPDATED = 'scope_change.updated';

    public const SCOPE_CHANGE_SENT = 'scope_change.sent';

    public const SCOPE_CHANGE_AGREED = 'scope_change.agreed';

    public const SCOPE_CHANGE_REJECTED = 'scope_change.rejected';

    public const SCOPE_CHANGE_CANCELLED = 'scope_change.cancelled';

    public const SCOPE_CHANGE_AGREED_INTERNAL = 'scope_change.agreed_internal';

    public const SCOPE_CHANGE_AGREED_OFF_PORTAL = 'scope_change.agreed_off_portal';

    public const TARGET_TIME_ENTRY = 'time_entry';

    public const TARGET_PROJECT_FILE = 'project_file';

    public const TARGET_APPROVAL_REQUEST = 'approval_request';

    public const TARGET_SCOPE_CHANGE = 'scope_change';

    /**
     * @param  array<string, mixed>  $metadata
     */
    public static function record(
        User $actor,
        string $action,
        ?string $targetType = null,
        ?int $targetId = null,
        ?string $targetLabel = null,
        array $metadata = [],
        ?string $ipAddress = null,
    ): WorkspaceAuditLog {
        return WorkspaceAuditLog::create([
            'actor_id' => $actor->id,
            'actor_name' => $actor->name,
            'actor_email' => $actor->email,
            'actor_role' => $actor->currentMembership()?->roleKeys()[0] ?? null,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'target_label' => $targetLabel,
            'metadata' => self::scrub($metadata),
            'ip_address' => $ipAddress,
        ]);
    }

    /**
     * Drop secret-bearing keys at any depth. Matching is on the key
     * name only; values of ordinary keys pass through untouched.
     *
     * @param  array<string, mixed>  $metadata
     * @return array<string, mixed>
     */
    private static function scrub(array $metadata): array
    {
        $clean = [];

        foreach ($metadata as $key => $value) {
            if (is_string($key) && preg_match('/password|token|secret/i', $key) === 1) {
                continue;
            }

            $clean[$key] = is_array($value) ? self::scrub($value) : $value;
        }

        return $clean;
    }
}

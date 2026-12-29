/**
 * Khoi B (FIX-097, DEC-048): scope changes + revision-reason
 * classification — shared types and pure helpers for the Workspace
 * project detail, the Portal confirmation tab and BI-3.
 *
 * A revision round is not necessarily a scope change, and a scope
 * change is its own record on the project (optionally linked to an
 * approval request). Deltas are nullable: null means the aspect
 * does not change, 0 means confirmed no change, a negative value
 * narrows the scope. Only agreed rows count into official totals.
 */

export const REVISION_REASONS = [
  "client_change",
  "agency_error",
  "scope_addition",
  "other",
] as const;
export type RevisionReason = (typeof REVISION_REASONS)[number];

export interface ClassificationReason {
  reason_code: RevisionReason;
  is_primary: boolean;
  note: string | null;
}

export interface RevisionClassification {
  batch_id: string;
  primary_reason: RevisionReason;
  reasons: ClassificationReason[];
  classified_by: { id: number; name: string } | null;
  classified_at: string | null;
  is_revision: boolean;
}

export interface ClassificationHistoryBatch extends RevisionClassification {
  change_reason: string | null;
  supersedes_batch_id: string | null;
}

export type ScopeChangeStatus =
  | "draft"
  | "pending_client"
  | "agreed"
  | "rejected"
  | "cancelled";

export type ScopeAgreementKind = "portal" | "off_portal" | "internal";

export interface ScopeChange {
  id: number;
  project_id: number;
  approval_request_id: number | null;
  approval_title: string | null;
  supersedes_id: number | null;
  title: string;
  description: string | null;
  origin: "client" | "agency";
  reason: string | null;
  estimated_minutes_delta: number | null;
  /** Null when unchanged — and always null for roles without money. */
  budget_delta: string | null;
  due_date_delta_days: number | null;
  new_due_date: string | null;
  status: ScopeChangeStatus;
  agreement_kind: ScopeAgreementKind | null;
  proposed_by: { id: number; name: string } | null;
  sent_at: string | null;
  responded_by: { id: number; name: string } | null;
  responded_at: string | null;
  response_note: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Staff payload only; absent on the Portal. */
  internal_note?: string | null;
  confirmation_source?: string | null;
  confirmed_by?: { id: number; name: string } | null;
  sent_by?: { id: number; name: string } | null;
  history?: ScopeChangeHistoryEntry[];
}

export interface ScopeChangeHistoryEntry {
  id: number;
  action: string;
  from_status: string | null;
  to_status: string | null;
  changes: Record<string, { old: unknown; new: unknown }> | null;
  note: string | null;
  actor: { id: number; name: string } | null;
  created_at: string | null;
}

export interface ScopeChangeTotals {
  hours: {
    original_minutes: number | null;
    agreed_delta_minutes: number | null;
    proposed_delta_minutes: number | null;
    current_minutes: number | null;
    reconciled_minutes: number | null;
    reconciles: boolean | null;
  };
  budget: {
    current_budget: string | null;
    agreed_delta: string | null;
    proposed_delta: string | null;
  };
  due_date: {
    current_due_date: string | null;
    agreed_delta_days: number | null;
    proposed_delta_days: number | null;
  };
  counts: {
    draft: number;
    pending_client: number;
    agreed: number;
    rejected: number;
    cancelled: number;
  };
}

export interface ScopeChangeListPayload {
  scope_changes: ScopeChange[];
  totals: ScopeChangeTotals;
  can_manage: boolean;
  can_confirm: boolean;
  sees_money: boolean;
  currency: string;
}

/** Actionable first: waiting on the client, drafts, agreed, closed last. */
export function scopeChangePriority(status: ScopeChangeStatus): number {
  switch (status) {
    case "pending_client":
      return 0;
    case "draft":
      return 1;
    case "agreed":
      return 2;
    case "rejected":
      return 3;
    default:
      return 4;
  }
}

export function sortScopeChanges<T extends { status: ScopeChangeStatus; created_at: string | null }>(
  list: T[],
): T[] {
  return [...list].sort((a, b) => {
    const byPriority = scopeChangePriority(a.status) - scopeChangePriority(b.status);
    if (byPriority !== 0) return byPriority;
    return String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
  });
}

/**
 * Signed hours label for a minutes delta: "+2h", "-0.5h", "0h".
 * Null (aspect unchanged) stays null so the UI can omit the row —
 * never rendered as zero.
 */
export function formatDeltaHours(minutes: number | null | undefined): string | null {
  if (minutes === null || minutes === undefined) return null;
  const hours = minutes / 60;
  const rounded = Math.round(hours * 100) / 100;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded}h`;
}

/** Signed day label: "+5d", "-2d", "0d"; null stays null. */
export function formatDeltaDays(days: number | null | undefined): string | null {
  if (days === null || days === undefined) return null;
  return `${days > 0 ? "+" : ""}${days}d`;
}

/**
 * Parse an hours input into exact minutes. Empty input means the
 * aspect does not change (null); "0" is a confirmed no-change.
 * Returns undefined for unparsable input so the form can flag the
 * exact field instead of sending a guess.
 */
export function parseHoursInput(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const hours = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(hours)) return undefined;
  return Math.round(hours * 60);
}

/** Minutes back into an editable hours string; null stays empty. */
export function minutesToHoursInput(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "";
  return String(Math.round((minutes / 60) * 100) / 100);
}

export interface ClassificationSelection {
  reason_code: RevisionReason;
  is_primary: boolean;
  note: string;
}

/**
 * Client-side check mirroring the backend rules, so common cases
 * never round-trip. Returns a Projects.revisionReasons error key
 * suffix (with the offending reason for field placement), or null.
 */
export function classificationError(
  selection: ClassificationSelection[],
  isRevision: boolean,
  changeReason: string,
): { key: string; reason?: RevisionReason } | null {
  if (selection.length === 0) return { key: "errors.noReason" };
  if (selection.filter((r) => r.is_primary).length !== 1) {
    return { key: "errors.primaryRequired" };
  }
  const other = selection.find((r) => r.reason_code === "other");
  if (other && !other.note.trim()) {
    return { key: "errors.otherNoteRequired", reason: "other" };
  }
  if (isRevision && !changeReason.trim()) {
    return { key: "errors.changeReasonRequired" };
  }
  return null;
}

/**
 * Map a failed classification/scope-change call to the exact input
 * that owns the error (UI_GUIDELINES §10): a VALIDATION_FAILED
 * naming a field belongs under that field. Returns the backend
 * field name, or null for a form-level error.
 */
export function validationFieldOf(body: unknown): string | null {
  const error = (body as { error?: { code?: unknown; details?: unknown } } | null)?.error;
  if (error?.code !== "VALIDATION_FAILED") return null;
  const details = error.details as Record<string, unknown> | null | undefined;
  if (!details) return null;
  const fields = Object.keys(details);
  return fields.length > 0 ? fields[0] : null;
}

/** Stable machine error code of an API error body, if any. */
export function apiErrorCode(body: unknown): string | null {
  const error = (body as { error?: { code?: unknown } } | null)?.error;
  return typeof error?.code === "string" ? error.code : null;
}

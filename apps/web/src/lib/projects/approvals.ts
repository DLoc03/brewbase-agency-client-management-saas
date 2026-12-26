/**
 * AP-2 approval due dates (DEC-042, BE-034/FE-055): shared types
 * and pure helpers for the Workspace + Portal approval lists.
 * Overdue is derived by the backend in the agency timezone and
 * arrives as `is_overdue`; the frontend never re-derives it from
 * the viewer's clock. "Due today" is a display nicety only.
 */

export interface ApprovalDueFields {
  status: string;
  due_date?: string | null;
  is_overdue?: boolean;
  created_at?: string;
}

export type ApprovalDueState = "none" | "upcoming" | "due_today" | "overdue";

/** Local YYYY-MM-DD for a Date, matching backend date-only values. */
export function toDateOnly(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function approvalDueState(
  approval: ApprovalDueFields,
  today: string = toDateOnly(new Date()),
): ApprovalDueState {
  if (!approval.due_date || approval.status !== "pending") return "none";
  if (approval.is_overdue) return "overdue";
  if (approval.due_date === today) return "due_today";
  // A past due_date the backend did not flag (agency timezone ahead
  // of the viewer) still reads as due, never silently upcoming.
  if (approval.due_date < today) return "overdue";
  return "upcoming";
}

/**
 * Pending approvals first, soonest deadline first, no-deadline
 * last; responded requests keep newest-first after them. Mirrors
 * the Portal backend ordering so both surfaces read the same.
 */
export function sortApprovalsByDue<T extends ApprovalDueFields>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const aPending = a.status === "pending";
    const bPending = b.status === "pending";
    if (aPending !== bPending) return aPending ? -1 : 1;
    if (aPending && bPending) {
      if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
      if (a.due_date) return -1;
      if (b.due_date) return 1;
    }
    return String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
  });
}

/**
 * Reconciliation timestamps (FIX-094): created/responded moments
 * render with date AND time in the agency timezone, so a same-day
 * response (e.g. approved 0 minutes after creation) can be checked
 * against the BI response-time figures. Falls back to the viewer's
 * timezone when the agency timezone is unknown or invalid.
 */
export function formatApprovalDateTime(
  value: string | null | undefined,
  locale: string,
  timeZone?: string | null,
): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  };
  try {
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      ...options,
      timeZone: timeZone || undefined,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(
      locale === "vi" ? "vi-VN" : "en-US",
      options,
    ).format(date);
  }
}

/** Common.approvalDates key naming the response moment by outcome. */
export function approvalRespondedLabelKey(status: string): string {
  if (status === "approved") return "approvalDates.approvedAt";
  if (status === "changes_requested")
    return "approvalDates.changesRequestedAt";
  return "approvalDates.respondedAt";
}

/** Locale date for a YYYY-MM-DD value, pinned to local midnight. */
export function formatDueDate(value: string, locale: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return locale === "vi"
    ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date)
    : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

/**
 * Map a failed due-date update to an i18n key suffix under
 * Common.approvalDue — never surface a raw status/code.
 */
export function approvalDueErrorKey(status: number | null | undefined): string {
  if (status === 422) return "errors.alreadyResponded";
  if (status === 403 || status === 404) return "errors.notAvailable";
  return "errors.generic";
}

/**
 * AP-5 acceptance record (DEC-042, BE-037/FE-058): one responded
 * approval request downloads as one PDF record on both surfaces.
 * Pending requests have no outcome to record yet, so the button
 * never renders for them (the backend also answers 422
 * APPROVAL_NOT_RESPONDED).
 */
export function isApprovalResponded(status: string): boolean {
  return status === "approved" || status === "changes_requested";
}

/** BFF path of the acceptance-record PDF for a surface. */
export function approvalRecordPath(
  surface: "app" | "portal",
  projectId: string | number,
  approvalId: string | number,
): string {
  return surface === "portal"
    ? `/api/portal/projects/${projectId}/approvals/${approvalId}/record.pdf`
    : `/api/projects/${projectId}/approvals/${approvalId}/record.pdf`;
}

/**
 * Map a failed record download to an i18n key suffix under
 * Common.approvalRecord — never surface a raw status/code.
 */
export function approvalRecordErrorKey(status: number | null | undefined): string {
  if (status === 422) return "errors.notResponded";
  if (status === 403 || status === 404) return "errors.notAvailable";
  return "errors.generic";
}

/** Read the filename from a Content-Disposition header (RFC 6266). */
export function recordFilenameFromDisposition(
  disposition: string | null,
  fallback: string,
): string {
  if (!disposition) return fallback;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1].trim());
    } catch {
      // Malformed percent-encoding: fall through to the plain parameter.
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  if (plain?.[1]) return plain[1].trim();
  return fallback;
}

/** Backend cap on the Portal response comment (RespondApprovalRequest). */
export const APPROVAL_COMMENT_MAX = 5000;

export type PortalApprovalResponseError =
  | { field: "comment"; key: "commentRequired" | "commentTooLong" }
  | { field: "form"; key: "alreadyResponded" | "loadError" };

/**
 * Map a failed Portal respond call to the exact input that owns the
 * error (UI_GUIDELINES §10): a VALIDATION_FAILED naming `comment`
 * belongs under that request's comment box — never under the card
 * heading and never relabelled "already responded", which is only
 * the APPROVAL_ALREADY_RESPONDED race. Keys are Portal-namespace
 * suffixes; raw API messages never reach the screen.
 */
export function portalApprovalResponseError(
  body: unknown,
  comment: string,
): PortalApprovalResponseError {
  const error = (body as { error?: { code?: unknown; details?: unknown } } | null)?.error;
  if (error?.code === "VALIDATION_FAILED") {
    const details = error.details as Record<string, unknown> | null | undefined;
    if (details && "comment" in details) {
      return {
        field: "comment",
        key: comment.trim().length > APPROVAL_COMMENT_MAX ? "commentTooLong" : "commentRequired",
      };
    }
  }
  if (error?.code === "APPROVAL_ALREADY_RESPONDED") {
    return { field: "form", key: "alreadyResponded" };
  }
  return { field: "form", key: "loadError" };
}

/**
 * Client-side check mirroring the backend rules, so the common
 * cases never round-trip: requesting changes needs a comment, and
 * any comment is capped. Returns the Portal key for the comment
 * field, or null when the input is acceptable.
 */
export function portalApprovalCommentErrorKey(
  decision: "approved" | "changes_requested",
  comment: string,
): "commentRequired" | "commentTooLong" | null {
  if (comment.trim().length > APPROVAL_COMMENT_MAX) return "commentTooLong";
  if (decision === "changes_requested" && !comment.trim()) return "commentRequired";
  return null;
}

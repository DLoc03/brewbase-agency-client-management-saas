import { describe, expect, it } from "vitest";
import {
  approvalDueErrorKey,
  approvalRespondedLabelKey,
  formatApprovalDateTime,
  approvalDueState,
  approvalRecordErrorKey,
  approvalRecordPath,
  formatDueDate,
  isApprovalResponded,
  recordFilenameFromDisposition,
  sortApprovalsByDue,
  portalApprovalCommentErrorKey,
  portalApprovalResponseError,
} from "./approvals";

describe("approvalDueState", () => {
  const today = "2026-12-15";
  it("is none without a due date or once responded", () => {
    expect(approvalDueState({ status: "pending", due_date: null }, today)).toBe("none");
    expect(approvalDueState({ status: "approved", due_date: "2026-12-01", is_overdue: true }, today)).toBe("none");
  });
  it("trusts the backend overdue flag", () => {
    expect(approvalDueState({ status: "pending", due_date: "2026-12-20", is_overdue: true }, today)).toBe("overdue");
  });
  it("marks due today and upcoming", () => {
    expect(approvalDueState({ status: "pending", due_date: today }, today)).toBe("due_today");
    expect(approvalDueState({ status: "pending", due_date: "2026-12-20" }, today)).toBe("upcoming");
  });
  it("never reads a past date as upcoming", () => {
    expect(approvalDueState({ status: "pending", due_date: "2026-12-14" }, today)).toBe("overdue");
  });
});

describe("sortApprovalsByDue", () => {
  it("puts pending soonest-deadline first, no-deadline last, responded after", () => {
    const list = [
      { id: 1, status: "approved", due_date: "2026-12-01", created_at: "2026-12-10" },
      { id: 2, status: "pending", due_date: null, created_at: "2026-12-12" },
      { id: 3, status: "pending", due_date: "2026-12-20", created_at: "2026-12-11" },
      { id: 4, status: "pending", due_date: "2026-12-16", created_at: "2026-12-09" },
    ];
    expect(sortApprovalsByDue(list).map((a) => a.id)).toEqual([4, 3, 2, 1]);
  });
});

describe("formatDueDate / approvalDueErrorKey", () => {
  it("formats vi and en without timezone shift", () => {
    expect(formatDueDate("2026-12-30", "vi")).toBe("30/12/2026");
    expect(formatDueDate("2026-12-30", "en")).toBe("Dec 30, 2026");
  });
  it("maps failures to localized keys", () => {
    expect(approvalDueErrorKey(422)).toBe("errors.alreadyResponded");
    expect(approvalDueErrorKey(403)).toBe("errors.notAvailable");
    expect(approvalDueErrorKey(500)).toBe("errors.generic");
  });
});

describe("acceptance record (AP-5)", () => {
  it("only responded requests have a record", () => {
    expect(isApprovalResponded("approved")).toBe(true);
    expect(isApprovalResponded("changes_requested")).toBe(true);
    expect(isApprovalResponded("pending")).toBe(false);
  });
  it("builds the BFF path per surface", () => {
    expect(approvalRecordPath("app", 7, 42)).toBe(
      "/api/projects/7/approvals/42/record.pdf",
    );
    expect(approvalRecordPath("portal", 7, 42)).toBe(
      "/api/portal/projects/7/approvals/42/record.pdf",
    );
  });
  it("maps failures to localized keys", () => {
    expect(approvalRecordErrorKey(422)).toBe("errors.notResponded");
    expect(approvalRecordErrorKey(403)).toBe("errors.notAvailable");
    expect(approvalRecordErrorKey(404)).toBe("errors.notAvailable");
    expect(approvalRecordErrorKey(500)).toBe("errors.generic");
    expect(approvalRecordErrorKey(null)).toBe("errors.generic");
  });
  it("reads the localized filename from Content-Disposition", () => {
    expect(
      recordFilenameFromDisposition(
        'attachment; filename="bien-ban-nghiem-thu-42.pdf"',
        "fallback.pdf",
      ),
    ).toBe("bien-ban-nghiem-thu-42.pdf");
    expect(recordFilenameFromDisposition(null, "fallback.pdf")).toBe(
      "fallback.pdf",
    );
  });
});

describe("approval reconciliation dates (FIX-094)", () => {
  it("formats date and time in the agency timezone", () => {
    // 03:05 UTC is 10:05 in Asia/Ho_Chi_Minh (UTC+7).
    const out = formatApprovalDateTime("2026-12-15T03:05:00Z", "vi", "Asia/Ho_Chi_Minh");
    expect(out).toContain("15");
    expect(out).toContain("10:05");
    const en = formatApprovalDateTime("2026-12-15T03:05:00Z", "en", "Asia/Ho_Chi_Minh");
    expect(en).toContain("Dec 15, 2026");
    expect(en).toContain("10:05");
  });
  it("returns null for missing or invalid values", () => {
    expect(formatApprovalDateTime(null, "vi", "Asia/Ho_Chi_Minh")).toBeNull();
    expect(formatApprovalDateTime("not-a-date", "vi")).toBeNull();
  });
  it("falls back instead of throwing on an invalid timezone", () => {
    expect(formatApprovalDateTime("2026-12-15T03:05:00Z", "en", "Nope/Zone")).toContain("2026");
  });
  it("names the response moment by outcome", () => {
    expect(approvalRespondedLabelKey("approved")).toBe("approvalDates.approvedAt");
    expect(approvalRespondedLabelKey("changes_requested")).toBe("approvalDates.changesRequestedAt");
    expect(approvalRespondedLabelKey("pending")).toBe("approvalDates.respondedAt");
  });
});

describe("Portal respond validation lands on the comment field (Lat 5 acceptance)", () => {
  it("requires a comment only when requesting changes", () => {
    expect(portalApprovalCommentErrorKey("changes_requested", "  ")).toBe("commentRequired");
    expect(portalApprovalCommentErrorKey("changes_requested", "Sua mau nay")).toBeNull();
    expect(portalApprovalCommentErrorKey("approved", "")).toBeNull();
  });
  it("caps the comment at the backend limit on either decision", () => {
    const long = "x".repeat(5001);
    expect(portalApprovalCommentErrorKey("changes_requested", long)).toBe("commentTooLong");
    expect(portalApprovalCommentErrorKey("approved", long)).toBe("commentTooLong");
  });
  it("maps a comment VALIDATION_FAILED to the comment field, not already-responded", () => {
    const body = { error: { code: "VALIDATION_FAILED", details: { comment: ["required"] } } };
    expect(portalApprovalResponseError(body, "")).toEqual({ field: "comment", key: "commentRequired" });
    expect(portalApprovalResponseError(body, "x".repeat(5001))).toEqual({ field: "comment", key: "commentTooLong" });
  });
  it("keeps the already-responded race and other failures at form level", () => {
    expect(portalApprovalResponseError({ error: { code: "APPROVAL_ALREADY_RESPONDED" } }, "hi"))
      .toEqual({ field: "form", key: "alreadyResponded" });
    expect(portalApprovalResponseError(null, "hi")).toEqual({ field: "form", key: "loadError" });
    expect(portalApprovalResponseError({ error: { code: "VALIDATION_FAILED", details: { decision: ["bad"] } } }, "hi"))
      .toEqual({ field: "form", key: "loadError" });
  });
});

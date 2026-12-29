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

import {
  approvalBatchDisplayName,
  approvalCounts,
  approvalListQueryString,
  approvalPriority,
  collectApprovalBatches,
  dateOnlyInTimeZone,
  filterApprovalItems,
  groupApprovalsByBatch,
  mergeApprovalItems,
  normalizeApprovalSearch,
  parseApprovalListResponse,
  sortApprovalItems,
  type ApprovalListFields,
} from "./approvals";

describe("approval list priority per surface (FIX-096 preview)", () => {
  const today = "2026-12-28";
  const changes = { status: "changes_requested", due_date: "2026-12-20" };
  const overdue = { status: "pending", due_date: "2026-12-25", is_overdue: true };
  const pending = { status: "pending", due_date: "2026-12-30" };
  const approved = { status: "approved", due_date: "2026-12-20" };

  it("Workspace: unclassified changes first, then overdue pending", () => {
    // Khoi B: the classification queue leads the Workspace list.
    const classified = { ...changes, classification: { primary_reason: "agency_error" } };
    expect(approvalPriority(changes, "app", today)).toBe(0);
    expect(approvalPriority(classified, "app", today)).toBe(1);
    expect(approvalPriority(overdue, "app", today)).toBe(2);
    expect(approvalPriority(pending, "app", today)).toBe(3);
    expect(approvalPriority(approved, "app", today)).toBe(4);
  });

  it("Portal: overdue pending first, changes after pending", () => {
    expect(approvalPriority(overdue, "portal", today)).toBe(0);
    expect(approvalPriority(pending, "portal", today)).toBe(1);
    expect(approvalPriority(changes, "portal", today)).toBe(2);
    expect(approvalPriority(approved, "portal", today)).toBe(3);
  });

  it("counts action items per surface", () => {
    const list = [changes, overdue, pending, approved];
    expect(approvalCounts(list, "app", today)).toEqual({
      all: 4, action: 2, pending: 2, changes_requested: 1, approved: 1,
      unclassified: 1,
    });
    expect(approvalCounts(list, "portal", today).action).toBe(2);
  });
});

describe("approval list filter/sort/group (FIX-096)", () => {
  const today = "2026-12-28";
  const batch = (id: number, title: string | null, created: string, status = "pending") => ({
    id, title, status, requests_count: null, created_at: created,
  });
  const items: ApprovalListFields[] = [
    { id: 1, title: "Trang chủ v2", status: "approved", due_date: "2026-12-17", created_at: "2026-12-15", delivery_batch: batch(10, "Trang chủ", "2026-12-15T03:00:00Z", "completed") },
    { id: 2, title: "Logo final", status: "changes_requested", due_date: "2026-12-23", created_at: "2026-12-20", delivery_batch: batch(11, null, "2026-12-20T03:00:00Z", "changes_requested") },
    { id: 3, title: "Báo giá bổ sung", status: "pending", due_date: "2026-12-24", is_overdue: true, created_at: "2026-12-22", delivery_batch: batch(12, null, "2026-12-22T03:00:00Z") },
    { id: 4, title: "Duyệt cũ", status: "approved", due_date: null, created_at: "2026-12-05", delivery_batch: null },
  ];

  it("search ignores Vietnamese diacritics", () => {
    expect(normalizeApprovalSearch("Báo Giá Đợt")).toBe("bao gia dot");
    const found = filterApprovalItems(
      items, { filter: "all", batchId: "all", search: "bao gia" }, "app", today,
    );
    expect(found.map((i) => i.id)).toEqual([3]);
  });

  it("action filter and legacy batch filter stay client-side", () => {
    expect(
      filterApprovalItems(items, { filter: "action", batchId: "all", search: "" }, "app", today)
        .map((i) => i.id),
    ).toEqual([2, 3]);
    expect(
      filterApprovalItems(items, { filter: "all", batchId: "none", search: "" }, "portal", today)
        .map((i) => i.id),
    ).toEqual([4]);
  });

  it("sorts by priority, due, newest, oldest", () => {
    expect(sortApprovalItems(items, "priority", "app", today).map((i) => i.id))
      .toEqual([2, 3, 1, 4]);
    expect(sortApprovalItems(items, "priority", "portal", today).map((i) => i.id))
      .toEqual([3, 2, 1, 4]);
    expect(sortApprovalItems(items, "due", "app", today).map((i) => i.id))
      .toEqual([1, 2, 3, 4]);
    expect(sortApprovalItems(items, "newest", "app", today).map((i) => i.id))
      .toEqual([3, 2, 1, 4]);
    expect(sortApprovalItems(items, "oldest", "app", today).map((i) => i.id))
      .toEqual([4, 1, 2, 3]);
  });

  it("groups by batch with legacy last and whole-batch progress", () => {
    const groups = groupApprovalsByBatch(items, items, [], "priority", "app", today);
    expect(groups.map((g) => g.key)).toEqual(["11", "12", "10", "none"]);
    expect(groups[2].status).toBe("completed");
    expect(groups[2].approved).toBe(1);
    expect(groups[2].total).toBe(1);
    // Filtering to approved must not rewrite batch 11's progress.
    const onlyApproved = filterApprovalItems(
      items, { filter: "approved", batchId: "all", search: "" }, "app", today,
    );
    const filtered = groupApprovalsByBatch(onlyApproved, items, [], "priority", "app", today);
    expect(filtered.map((g) => g.key)).toEqual(["10", "none"]);
  });

  it("computes batch status when the API sends none", () => {
    const noStatus: ApprovalListFields[] = [
      { id: 1, title: "A", status: "approved", created_at: "2026-12-15", delivery_batch: { id: 20, title: null, created_at: "2026-12-15" } },
      { id: 2, title: "B", status: "changes_requested", created_at: "2026-12-16", delivery_batch: { id: 21, title: null, created_at: "2026-12-16" } },
    ];
    const groups = groupApprovalsByBatch(noStatus, noStatus, [], "priority", "app", today);
    expect(groups.find((g) => g.key === "20")?.status).toBe("completed");
    expect(groups.find((g) => g.key === "21")?.status).toBe("changes_requested");
  });

  it("server batch metadata wins for progress and status", () => {
    const groups = groupApprovalsByBatch(
      items, items,
      [{ id: 11, title: null, status: "changes_requested", requests_count: 5, approved_count: 3, created_at: "2026-12-20T03:00:00Z" }],
      "priority", "app", today,
    );
    const g = groups.find((x) => x.key === "11");
    expect(g?.total).toBe(5);
    expect(g?.approved).toBe(3);
    expect(g?.status).toBe("changes_requested");
  });
});

describe("automatic batch label (FIX-096)", () => {
  const labels = {
    autoWithDate: (date: string) => `Đợt tự động · ${date}`,
    auto: "Đợt tự động",
  };
  const fmt = (d: string) => formatDueDate(d, "vi");

  it("uses the title when the batch has one", () => {
    expect(
      approvalBatchDisplayName(
        { id: 7, title: "Bộ nhận diện", created_at: "2026-12-20T03:00:00Z" },
        labels, fmt, "Asia/Ho_Chi_Minh",
      ),
    ).toBe("Bộ nhận diện");
  });

  it("shows sent date instead of the database id", () => {
    expect(
      approvalBatchDisplayName(
        { id: 7, title: null, created_at: "2026-12-20T03:00:00Z" },
        labels, fmt, "Asia/Ho_Chi_Minh",
      ),
    ).toBe("Đợt tự động · 20/12/2026");
    expect(
      approvalBatchDisplayName({ id: 7, title: "  ", created_at: null }, labels, fmt),
    ).toBe("Đợt tự động");
  });

  it("dateOnlyInTimeZone respects the agency timezone", () => {
    // 20:30 UTC is already the next day in Asia/Ho_Chi_Minh.
    expect(dateOnlyInTimeZone("2026-12-20T20:30:00Z", "Asia/Ho_Chi_Minh"))
      .toBe("2026-12-21");
    expect(dateOnlyInTimeZone("2026-12-20", "Asia/Ho_Chi_Minh")).toBe("2026-12-20");
    expect(dateOnlyInTimeZone(null)).toBeNull();
  });
});

describe("approval list contract parsing (FIX-096)", () => {
  it("builds the contract query (action_needed, none, group_by)", () => {
    const qs = approvalListQueryString({
      filter: "pending", batchId: "11", search: " logo ", sort: "due", page: 2, perPage: 100,
    });
    const params = new URLSearchParams(qs);
    expect(params.get("status")).toBe("pending");
    expect(params.get("delivery_batch_id")).toBe("11");
    expect(params.get("search")).toBe("logo");
    expect(params.get("sort")).toBe("due");
    expect(params.get("page")).toBe("2");
    expect(params.get("group_by")).toBe("batch");

    const action = new URLSearchParams(
      approvalListQueryString({
        filter: "action", batchId: "none", search: "", sort: "priority", page: 1, perPage: 100,
      }),
    );
    expect(action.get("status")).toBe("action_needed");
    expect(action.get("delivery_batch_id")).toBe("none");
  });

  it("parses summary, batches and pagination when present", () => {
    const parsed = parseApprovalListResponse(
      {
        data: [{ id: 1 }],
        meta: { current_page: 1, last_page: 3, per_page: 100, total: 250 },
        summary: { all: 250, action: 9, pending: 20, changes_requested: 4, approved: 226 },
        batches: [{ id: 11, title: null, status: "pending", requests_count: 5, approved_count: 3, created_at: "2026-12-20" }],
      },
      1,
    );
    expect(parsed.counts).toEqual({
      all: 250, action: 9, pending: 20, changes_requested: 4, approved: 226,
    });
    expect(parsed.batches[0].approved_count).toBe(3);
    expect(parsed.hasMore).toBe(true);
  });

  it("flattens the group_by=batch shape and lifts batch payloads", () => {
    const parsed = parseApprovalListResponse(
      {
        data: [
          {
            delivery_batch: { id: 11, title: null, is_auto: true, status: "changes_requested", requests_count: 3, approved_count: 1, created_at: "2026-12-20T03:00:00Z" },
            approvals: [{ id: 1 }, { id: 2 }],
            approvals_count: 2,
          },
          { delivery_batch: null, approvals: [{ id: 3 }], approvals_count: 1 },
        ],
        meta: { current_page: 1, last_page: 2, per_page: 100, total: 150 },
        summary: { all: 9, action_needed: 4, pending: 5, changes_requested: 2, approved: 2 },
      },
      1,
    );
    expect(parsed.items).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(parsed.batches).toHaveLength(1);
    expect(parsed.batches[0].requests_count).toBe(3);
    expect(parsed.counts?.action).toBe(4);
    expect(parsed.hasMore).toBe(true);
  });

  it("tolerates the old response shape (data only)", () => {
    const parsed = parseApprovalListResponse({ data: [{ id: 1 }, { id: 2 }] }, 1);
    expect(parsed.items).toHaveLength(2);
    expect(parsed.counts).toBeNull();
    expect(parsed.batches).toEqual([]);
    expect(parsed.hasMore).toBe(false);
  });

  it("union-merges pages, fresh copy wins", () => {
    const merged = mergeApprovalItems(
      [{ id: 1, status: "pending" }, { id: 2, status: "pending" }],
      [{ id: 2, status: "approved" }, { id: 3, status: "pending" }],
    );
    expect(merged).toEqual([
      { id: 1, status: "pending" },
      { id: 2, status: "approved" },
      { id: 3, status: "pending" },
    ]);
  });

  it("collects batch options from items and the server list", () => {
    const batches = collectApprovalBatches(
      [
        { id: 1, status: "pending", delivery_batch: { id: 11, title: null, created_at: "2026-12-20" } },
        { id: 2, status: "pending", delivery_batch: null },
      ],
      [{ id: 12, title: "Mới", created_at: "2026-12-22" }],
    );
    expect(batches.map((b) => b.id)).toEqual([12, 11]);
  });
});

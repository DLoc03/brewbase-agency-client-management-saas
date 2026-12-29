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

/**
 * FIX-096 (Khoi A feedback): approval list toolbar — summary
 * counts, search, batch filter, sorting, batch grouping with
 * per-batch pagination — shared by Workspace and Portal, built
 * to the approved preview (brewbase-preview-danh-sach-phe-duyet).
 *
 * Contract (ListsProjectApprovals, both index endpoints):
 *   GET approvals?status=&delivery_batch_id=&search=&sort=
 *                &group_by=batch&page=&per_page=
 *   status ∈ pending | approved | changes_requested |
 *            action_needed (Workspace: sent back + overdue
 *            pending; Portal: everything pending)
 *   delivery_batch_id ∈ batch id | "none" (legacy unbatched)
 *   sort ∈ priority | due | newest | oldest
 *   group_by=batch pages over batch groups (per_page = groups,
 *   a batch is never split across pages, unbatched group last);
 *   data[] = { delivery_batch, approvals[], approvals_count }
 *   summary = { all, action_needed, pending, changes_requested,
 *   approved } — respects search + batch, ignores status.
 * Fallback: every field beyond `data` is optional here. An older
 * API that ignores the params and returns the flat item list
 * still works — filtering/sorting/grouping re-derive client-side
 * over the loaded items, so a small contract drift never breaks
 * the page.
 */

export type ApprovalSurface = "app" | "portal";
export type ApprovalStatusFilter =
  | "all"
  | "action"
  | "pending"
  | "changes_requested"
  | "unclassified"
  | "approved";
export type ApprovalSort = "priority" | "due" | "newest" | "oldest";
export type ApprovalViewMode = "group" | "flat";
/** "all" | "none" (legacy, no batch) | batch id as string. */
export type ApprovalBatchFilter = string;

export interface ApprovalBatchFields {
  id: number;
  title?: string | null;
  status?: string | null;
  requests_count?: number | null;
  approved_count?: number | null;
  created_at?: string | null;
}

export interface ApprovalListFields extends ApprovalDueFields {
  id: number;
  title?: string | null;
  /** Pinned file name when the API sends it (server search also
   *  matches it; titles already default to it at creation). */
  file_name?: string | null;
  original_name?: string | null;
  delivery_batch_id?: number | null;
  delivery_batch?: ApprovalBatchFields | null;
  /** Staff payload only (Khoi B): null = unclassified revision. */
  classification?: { primary_reason: string } | null;
}

export interface ApprovalCounts {
  all: number;
  action: number;
  pending: number;
  changes_requested: number;
  approved: number;
  /** Classification queue size; Workspace summary only. */
  unclassified?: number;
}

export interface ApprovalListQuery {
  filter: ApprovalStatusFilter;
  batchId: ApprovalBatchFilter;
  search: string;
  sort: ApprovalSort;
  page: number;
  perPage: number;
}

export const APPROVAL_LIST_PER_PAGE = 100;

/**
 * "Needs handling first" rank, per surface (approved preview):
 * Workspace — sent back for changes first (the agency must fix
 * and resend), then pending overdue, pending, approved.
 * Portal — pending overdue (the client must decide), pending,
 * changes requested (agency is working), approved.
 */
export function approvalPriority(
  approval: ApprovalDueFields,
  surface: ApprovalSurface,
  today: string = toDateOnly(new Date()),
): number {
  const overdue = approvalDueState(approval, today) === "overdue";
  if (surface === "portal") {
    if (approval.status === "pending" && overdue) return 0;
    if (approval.status === "pending") return 1;
    if (approval.status === "changes_requested") return 2;
    return 3;
  }
  // Khoi B: the classification queue leads — sent back and not
  // yet classified before classified sent-back rows.
  const classified = (approval as unknown as ApprovalListFields).classification != null;
  if (approval.status === "changes_requested" && !classified) return 0;
  if (approval.status === "changes_requested") return 1;
  if (approval.status === "pending" && overdue) return 2;
  if (approval.status === "pending") return 3;
  return 4;
}

export function approvalNeedsAction(
  approval: ApprovalDueFields,
  surface: ApprovalSurface,
  today?: string,
): boolean {
  // Workspace: sent back (classified or not) + overdue pending.
  // Portal: pending (overdue or not).
  return approvalPriority(approval, surface, today) <= (surface === "portal" ? 1 : 2);
}

export function approvalCounts<T extends ApprovalDueFields>(
  list: T[],
  surface: ApprovalSurface,
  today?: string,
): ApprovalCounts {
  return {
    all: list.length,
    action: list.filter((a) => approvalNeedsAction(a, surface, today)).length,
    pending: list.filter((a) => a.status === "pending").length,
    changes_requested: list.filter((a) => a.status === "changes_requested")
      .length,
    approved: list.filter((a) => a.status === "approved").length,
    unclassified: list.filter(
      (a) =>
        a.status === "changes_requested" &&
        (a as unknown as ApprovalListFields).classification == null,
    ).length,
  };
}

/** Lowercase + strip Vietnamese diacritics for title search. */
export function normalizeApprovalSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

export function approvalBatchIdOf(
  approval: ApprovalListFields,
): number | null {
  if (approval.delivery_batch?.id != null) return approval.delivery_batch.id;
  return approval.delivery_batch_id ?? null;
}

export function filterApprovalItems<T extends ApprovalListFields>(
  list: T[],
  query: Pick<ApprovalListQuery, "filter" | "batchId" | "search">,
  surface: ApprovalSurface,
  today?: string,
): T[] {
  const needle = normalizeApprovalSearch(query.search);
  return list.filter((a) => {
    if (query.filter === "action") {
      if (!approvalNeedsAction(a, surface, today)) return false;
    } else if (query.filter === "unclassified") {
      if (a.status !== "changes_requested" || a.classification != null) return false;
    } else if (query.filter !== "all" && a.status !== query.filter) {
      return false;
    }
    if (query.batchId === "none") {
      if (approvalBatchIdOf(a) !== null) return false;
    } else if (query.batchId !== "all") {
      if (String(approvalBatchIdOf(a)) !== query.batchId) return false;
    }
    if (
      needle &&
      !normalizeApprovalSearch(a.title ?? "").includes(needle) &&
      !normalizeApprovalSearch(a.file_name ?? a.original_name ?? "").includes(needle)
    ) {
      return false;
    }
    return true;
  });
}

function compareDueAsc<T extends ApprovalDueFields>(a: T, b: T): number {
  if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
  if (a.due_date) return -1;
  if (b.due_date) return 1;
  return 0;
}

function compareCreatedDesc<T extends ApprovalDueFields & { id: number }>(
  a: T,
  b: T,
): number {
  return (
    String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")) ||
    b.id - a.id
  );
}

export function sortApprovalItems<T extends ApprovalListFields>(
  list: T[],
  sort: ApprovalSort,
  surface: ApprovalSurface,
  today?: string,
): T[] {
  const arr = [...list];
  switch (sort) {
    case "due":
      arr.sort((a, b) => compareDueAsc(a, b) || compareCreatedDesc(a, b));
      break;
    case "newest":
      arr.sort(compareCreatedDesc);
      break;
    case "oldest":
      arr.sort((a, b) => -compareCreatedDesc(a, b));
      break;
    default:
      arr.sort(
        (a, b) =>
          approvalPriority(a, surface, today) -
            approvalPriority(b, surface, today) ||
          compareDueAsc(a, b) ||
          compareCreatedDesc(a, b),
      );
  }
  return arr;
}

export type ApprovalBatchStatus = "pending" | "changes_requested" | "completed";

export function approvalBatchStatusOf(
  items: Array<{ status: string }>,
): ApprovalBatchStatus {
  if (items.length > 0 && items.every((i) => i.status === "approved")) {
    return "completed";
  }
  if (items.some((i) => i.status === "changes_requested")) {
    return "changes_requested";
  }
  return "pending";
}

export interface ApprovalBatchGroup<T extends ApprovalListFields> {
  /** Batch id as string, or "none" for the legacy bucket. */
  key: string;
  batch: ApprovalBatchFields | null;
  items: T[];
  /** Whole-batch totals (server metadata when present). */
  total: number;
  approved: number;
  status: ApprovalBatchStatus;
  /** Batch sent moment (batch created_at, else earliest item). */
  sentAt: string | null;
}

/**
 * Group the filtered items by delivery batch. Progress/status
 * describe the WHOLE batch: server batch metadata wins, then the
 * unfiltered loaded items, then the filtered subset — so filtering
 * to one status never rewrites a batch's x/y. Order (preview):
 * legacy bucket last; priority sort puts the batch holding the
 * most urgent request first, then newest batch; oldest reverses
 * batch age; other sorts keep newest batch first.
 */
export function groupApprovalsByBatch<T extends ApprovalListFields>(
  filtered: T[],
  allLoaded: T[],
  knownBatches: ApprovalBatchFields[],
  sort: ApprovalSort,
  surface: ApprovalSurface,
  today?: string,
): ApprovalBatchGroup<T>[] {
  const known = new Map(knownBatches.map((b) => [String(b.id), b]));
  const byKey = new Map<string, T[]>();
  for (const item of filtered) {
    const id = approvalBatchIdOf(item);
    const key = id === null ? "none" : String(id);
    const bucket = byKey.get(key);
    if (bucket) bucket.push(item);
    else byKey.set(key, [item]);
  }

  const groups: ApprovalBatchGroup<T>[] = [];
  for (const [key, items] of byKey) {
    const embedded = items.find((i) => i.delivery_batch)?.delivery_batch;
    const batch =
      key === "none" ? null : { ...(embedded ?? { id: Number(key) }), ...known.get(key) };
    const wholeBatch =
      key === "none"
        ? allLoaded.filter((i) => approvalBatchIdOf(i) === null)
        : allLoaded.filter((i) => String(approvalBatchIdOf(i)) === key);
    const basis = wholeBatch.length > 0 ? wholeBatch : items;
    const total = batch?.requests_count ?? basis.length;
    const approved =
      batch?.approved_count ??
      basis.filter((i) => i.status === "approved").length;
    const status =
      batch?.status === "pending" ||
      batch?.status === "changes_requested" ||
      batch?.status === "completed"
        ? batch.status
        : approvalBatchStatusOf(basis);
    const sentAt =
      batch?.created_at ??
      basis
        .map((i) => i.created_at ?? null)
        .filter((v): v is string => !!v)
        .sort()[0] ??
      null;
    groups.push({
      key,
      batch,
      items: sortApprovalItems(items, sort, surface, today),
      total,
      approved,
      status,
      sentAt,
    });
  }

  const minPriority = (g: ApprovalBatchGroup<T>) =>
    Math.min(...g.items.map((i) => approvalPriority(i, surface, today)));
  groups.sort((a, b) => {
    if (a.key === "none") return 1;
    if (b.key === "none") return -1;
    if (sort === "priority") {
      const diff = minPriority(a) - minPriority(b);
      if (diff !== 0) return diff;
    }
    const sent = String(a.sentAt ?? "").localeCompare(String(b.sentAt ?? ""));
    return sort === "oldest" ? sent : -sent;
  });
  return groups;
}

/** YYYY-MM-DD of an ISO moment in a timezone (agency tz when known). */
export function dateOnlyInTimeZone(
  value: string | null | undefined,
  timeZone?: string | null,
): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    // en-CA renders ISO order: YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: timeZone || undefined,
    }).format(date);
  } catch {
    return toDateOnly(date);
  }
}

/**
 * Display name of a delivery batch (FIX-096): the batch title when
 * it has one, otherwise "automatic batch · sent date" — never the
 * internal database id. `labels.autoWithDate` / `labels.auto`
 * come from i18n; `formatDate` localizes a YYYY-MM-DD value.
 */
export function approvalBatchDisplayName(
  batch: ApprovalBatchFields | null | undefined,
  labels: { autoWithDate: (date: string) => string; auto: string },
  formatDate: (dateOnly: string) => string,
  timeZone?: string | null,
): string {
  const title = batch?.title?.trim();
  if (title) return title;
  const sent = dateOnlyInTimeZone(batch?.created_at, timeZone);
  return sent ? labels.autoWithDate(formatDate(sent)) : labels.auto;
}

/** Query string for the approvals GET (see contract note above).
 *  group_by=batch: per_page counts batch groups, so load-more
 *  never splits a batch; the parser also accepts the flat shape. */
export function approvalListQueryString(query: ApprovalListQuery): string {
  const params = new URLSearchParams();
  params.set("per_page", String(query.perPage));
  params.set("page", String(query.page));
  params.set("sort", query.sort);
  params.set("group_by", "batch");
  if (query.filter === "action") {
    params.set("status", "action_needed");
  } else if (query.filter !== "all") {
    params.set("status", query.filter);
  }
  if (query.batchId !== "all") {
    params.set("delivery_batch_id", query.batchId);
  }
  const search = query.search.trim();
  if (search) params.set("search", search);
  return params.toString();
}

export interface ApprovalListPage<T> {
  items: T[];
  counts: ApprovalCounts | null;
  batches: ApprovalBatchFields[];
  page: number;
  hasMore: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function parseCounts(raw: unknown): ApprovalCounts | null {
  const r = asRecord(raw);
  if (!r) return null;
  const all = asNumber(r.all ?? r.total);
  const pending = asNumber(r.pending);
  const changes = asNumber(r.changes_requested);
  const approved = asNumber(r.approved);
  if (all === null && pending === null && changes === null && approved === null) {
    return null;
  }
  return {
    all: all ?? (pending ?? 0) + (changes ?? 0) + (approved ?? 0),
    action: asNumber(r.action ?? r.action_needed ?? r.needs_action) ?? 0,
    pending: pending ?? 0,
    changes_requested: changes ?? 0,
    approved: approved ?? 0,
    unclassified: asNumber(r.unclassified) ?? undefined,
  };
}

function parseBatch(raw: unknown): ApprovalBatchFields | null {
  const r = asRecord(raw);
  const id = asNumber(r?.id);
  if (!r || id === null) return null;
  return {
    id,
    title: typeof r.title === "string" ? r.title : null,
    status: typeof r.status === "string" ? r.status : null,
    requests_count: asNumber(r.requests_count ?? r.total ?? r.requests_total),
    approved_count: asNumber(
      r.approved_count ?? r.completed_count ?? r.approved_requests_count,
    ),
    created_at: typeof r.created_at === "string" ? r.created_at : null,
  };
}

/**
 * Tolerant parse of an approvals list response: `data` is the only
 * required field; summary counts, the batch list and pagination
 * meta are picked up wherever the backend puts them
 * (top-level or under `meta`) and stay null/empty when absent.
 */
export function parseApprovalListResponse<T>(
  body: unknown,
  requestedPage: number,
): ApprovalListPage<T> {
  const root = asRecord(body);
  const rawData = Array.isArray(root?.data) ? root.data : [];
  // group_by=batch shape: data[] = { delivery_batch, approvals[] }.
  // Flatten to items and lift the batch payloads (whole-batch
  // counts) into the batch list; the flat shape passes through.
  const groupedBatches: ApprovalBatchFields[] = [];
  const items: T[] = [];
  for (const entry of rawData) {
    const record = asRecord(entry);
    if (record && Array.isArray(record.approvals)) {
      const batch = parseBatch(record.delivery_batch);
      if (batch) groupedBatches.push(batch);
      items.push(...(record.approvals as T[]));
    } else {
      items.push(entry as T);
    }
  }
  const meta = asRecord(root?.meta);
  const counts =
    parseCounts(root?.summary) ??
    parseCounts(root?.counts) ??
    parseCounts(meta?.summary) ??
    parseCounts(meta?.counts);
  const rawBatches =
    root?.batches ?? root?.delivery_batches ?? meta?.batches ?? meta?.delivery_batches;
  const batches = [
    ...(Array.isArray(rawBatches)
      ? rawBatches
          .map(parseBatch)
          .filter((b): b is ApprovalBatchFields => b !== null)
      : []),
    ...groupedBatches,
  ];
  const page = asNumber(meta?.current_page ?? meta?.page) ?? requestedPage;
  const lastPage = asNumber(meta?.last_page ?? meta?.lastPage);
  const total = asNumber(meta?.total);
  const perPage = asNumber(meta?.per_page ?? meta?.perPage);
  const hasMore =
    (lastPage !== null && page < lastPage) ||
    (typeof meta?.next_page_url === "string" && meta.next_page_url !== "") ||
    (total !== null && perPage !== null && page * perPage < total);
  return { items, counts, batches, page, hasMore };
}

/**
 * Union-merge a freshly fetched page into the loaded items
 * (fresh copy wins per id). Filtered/paginated refetches grow the
 * known set instead of replacing it, so sibling views (overview
 * card, deliverables, pending badge) never lose rows, and the
 * client-side derivation stays correct even when the server
 * already filtered.
 */
export function mergeApprovalItems<T extends { id: number }>(
  previous: T[],
  next: T[],
): T[] {
  const byId = new Map(previous.map((i) => [i.id, i]));
  for (const item of next) byId.set(item.id, item);
  return [...byId.values()];
}

/** Batch options known from loaded items + any server batch list. */
export function collectApprovalBatches<T extends ApprovalListFields>(
  items: T[],
  serverBatches: ApprovalBatchFields[],
): ApprovalBatchFields[] {
  const byId = new Map<number, ApprovalBatchFields>();
  for (const item of items) {
    const batch = item.delivery_batch;
    if (batch?.id != null && !byId.has(batch.id)) byId.set(batch.id, batch);
  }
  for (const batch of serverBatches) {
    byId.set(batch.id, { ...byId.get(batch.id), ...batch });
  }
  return [...byId.values()].sort((a, b) =>
    String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")),
  );
}

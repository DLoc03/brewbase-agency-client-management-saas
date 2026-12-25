import type {
  BackfillMissingPage,
  BackfillPreview,
  BackfillResult,
  BackfillSelectionPayload,
  CapacityResponse,
  CapacityRow,
  CapacityStatus,
  MemberRate,
  MemberRatePayload,
  MemberRatesResponse,
  ProjectExpense,
  ProjectExpensePage,
  ProjectExpensePayload,
  GenerateDraftInvoicePayload,
  ProjectEstimateHistoryRow,
  ProjectProfitability,
  TimeEntry,
  InternalActivityCatalogue,
  InternalActivityCategory,
  UnbilledPreview,
  TimeEntryPage,
  TimeEntryPayload,
} from "./types";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers || {}),
    },
  });
  expireSessionIfUnauthorized("staff", res.status, path);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg) as Error & {
      code?: string;
      status?: number;
      field?: string;
    };
    err.code = body?.error?.code;
    err.status = res.status;
    err.field = body?.error?.details?.field;
    throw err;
  }
  return body as T;
}

export async function listTimeEntriesPage(
  params: Record<string, string | number | boolean | undefined> = {}
): Promise<TimeEntryPage> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "" && v !== null) qs.set(k, String(v));
  });
  const q = qs.toString();
  return request<TimeEntryPage>(`/api/time-entries${q ? `?${q}` : ""}`);
}

export async function createTimeEntry(payload: TimeEntryPayload) {
  const res = await request<{ data: TimeEntry }>("/api/time-entries", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updateTimeEntry(id: number, payload: Partial<TimeEntryPayload>) {
  const res = await request<{ data: TimeEntry }>(`/api/time-entries/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function deleteTimeEntry(id: number, editReason?: string | null) {
  await request(`/api/time-entries/${id}`, {
    method: "DELETE",
    ...(editReason ? { body: JSON.stringify({ edit_reason: editReason }) } : {}),
  });
}

/** Lat 2 (BI-102): standard + custom internal-activity catalogue. */
export async function listInternalActivities(
  includeInactive = false
): Promise<InternalActivityCatalogue> {
  const res = await request<{ data: InternalActivityCatalogue }>(
    `/api/time-entries/internal-activities${includeInactive ? "?include_inactive=1" : ""}`
  );
  return res.data;
}

export async function createInternalActivity(name: string) {
  const res = await request<{ data: InternalActivityCategory }>(
    "/api/time-entries/internal-activities",
    { method: "POST", body: JSON.stringify({ name }) }
  );
  return res.data;
}

export async function updateInternalActivity(
  id: number,
  payload: { name?: string; is_active?: boolean }
) {
  const res = await request<{ data: InternalActivityCategory }>(
    `/api/time-entries/internal-activities/${id}`,
    { method: "PATCH", body: JSON.stringify(payload) }
  );
  return res.data;
}

/** "2h 30m" / "45m" / "2h" — exact minutes, no rounding (DEC-041). */
export function formatMinutes(total: number): string {
  const sign = total < 0 ? "-" : "";
  const abs = Math.abs(Math.round(total));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m}m`;
  if (m === 0) return `${sign}${h}h`;
  return `${sign}${h}h ${m}m`;
}

/** RC-2 (BE-029): member rates, Owner-only — API answers 403 otherwise. */
export async function listMemberRates(): Promise<MemberRatesResponse> {
  return request<MemberRatesResponse>("/api/time/rates");
}

export async function updateMemberRate(
  membershipId: number,
  payload: MemberRatePayload
): Promise<MemberRate> {
  const res = await request<{ data: MemberRate }>(`/api/time/rates/${membershipId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return res.data;
}

/** RC-2 (BE-029): weekly capacity; `week` is any YYYY-MM-DD inside the week. */
export async function getWeeklyCapacity(week?: string): Promise<CapacityResponse> {
  const q = week ? `?week=${encodeURIComponent(week)}` : "";
  return request<CapacityResponse>(`/api/time/capacity${q}`);
}

/**
 * Status shown for a capacity row. Committed minutes beyond the
 * weekly capacity are always "overloaded" (RC-2 acceptance fix:
 * the chip must never read "busy" while the row itself shows
 * committed over capacity, e.g. 41h against a 40h week); at or
 * under capacity the API status stands (busy from 80%).
 */
export function effectiveCapacityStatus(
  row: Pick<CapacityRow, "committed_minutes" | "weekly_capacity_minutes" | "status">
): CapacityStatus {
  // Lat 4: missing schedule reads unknown, never overloaded/zero.
  if (row.weekly_capacity_minutes === null) return "unknown";
  if (row.committed_minutes > row.weekly_capacity_minutes) return "overloaded";
  return row.status;
}

/** Shift a YYYY-MM-DD anchor by whole weeks, staying on the same weekday. */
export function shiftWeek(anchor: string, weeks: number): string {
  const d = new Date(`${anchor}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeks * 7);
  return d.toISOString().slice(0, 10);
}

/** RC-3 (BE-030): project expenses. Create/update ride multipart so a
 * receipt file can travel with the fields; update uses POST with
 * _method=PATCH, exactly like the backend contract. */
function expenseFormData(payload: ProjectExpensePayload, receipt?: File | null): FormData {
  const fd = new FormData();
  fd.set("kind", payload.kind);
  fd.set("category", payload.category);
  fd.set("description", payload.description);
  fd.set("amount", String(payload.amount));
  fd.set("currency", payload.currency);
  if (payload.converted_amount !== undefined && payload.converted_amount !== null) {
    fd.set("converted_amount", String(payload.converted_amount));
  }
  if (payload.markup_percent !== undefined && payload.markup_percent !== null) {
    fd.set("markup_percent", String(payload.markup_percent));
  }
  fd.set("spent_on", payload.spent_on);
  if (receipt) fd.set("receipt", receipt);
  return fd;
}

async function requestForm<T>(path: string, fd: FormData): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: fd,
  });
  expireSessionIfUnauthorized("staff", res.status, path);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg) as Error & {
      code?: string;
      status?: number;
      field?: string;
    };
    err.code = body?.error?.code;
    err.status = res.status;
    err.field = body?.error?.details?.field;
    throw err;
  }
  return body as T;
}

export async function listProjectExpensesPage(
  projectId: number,
  params: Record<string, string | number | undefined> = {}
): Promise<ProjectExpensePage> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const q = qs.toString();
  return request<ProjectExpensePage>(
    `/api/projects/${projectId}/expenses${q ? `?${q}` : ""}`
  );
}

export async function createProjectExpense(
  projectId: number,
  payload: ProjectExpensePayload,
  receipt?: File | null
): Promise<ProjectExpense> {
  const res = await requestForm<{ data: ProjectExpense }>(
    `/api/projects/${projectId}/expenses`,
    expenseFormData(payload, receipt)
  );
  return res.data;
}

export async function updateProjectExpense(
  projectId: number,
  expenseId: number,
  payload: ProjectExpensePayload,
  receipt?: File | null
): Promise<ProjectExpense> {
  const fd = expenseFormData(payload, receipt);
  fd.set("_method", "PATCH");
  const res = await requestForm<{ data: ProjectExpense }>(
    `/api/projects/${projectId}/expenses/${expenseId}`,
    fd
  );
  return res.data;
}

export async function deleteProjectExpense(projectId: number, expenseId: number) {
  await request(`/api/projects/${projectId}/expenses/${expenseId}`, {
    method: "DELETE",
  });
}

/** RC-3 (BE-030): profitability — money block only for the Owner. */
export async function getProjectProfitability(
  projectId: number
): Promise<ProjectProfitability> {
  const res = await request<{ data: ProjectProfitability }>(
    `/api/projects/${projectId}/profitability`
  );
  return res.data;
}

/** BI-101 Lat 1: estimated-hours change history (hours only). */
export async function getProjectEstimateHistory(
  projectId: number
): Promise<ProjectEstimateHistoryRow[]> {
  const res = await request<{ data: ProjectEstimateHistoryRow[] }>(
    `/api/projects/${projectId}/estimate-history`
  );
  return res.data;
}

/** RC-4 (BE-031): unbilled preview — invoices.create permission. */
export async function getUnbilledPreview(
  projectId: number
): Promise<UnbilledPreview> {
  const res = await request<{ data: UnbilledPreview }>(
    `/api/projects/${projectId}/unbilled`
  );
  return res.data;
}

export async function generateDraftInvoice(
  projectId: number,
  payload: GenerateDraftInvoicePayload
): Promise<{ id: number }> {
  const res = await request<{ data: { id: number } }>(
    `/api/projects/${projectId}/unbilled/invoice`,
    { method: "POST", body: JSON.stringify(payload) }
  );
  return res.data;
}

/**
 * Selected totals for the unbilled preview, exact minutes at the
 * snapshot rate (half-up 2dp per group, mirroring BE-031) plus the
 * selected pass-through billable amounts.
 */
export function unbilledSelectionTotals(
  preview: UnbilledPreview,
  selectedEntryIds: ReadonlySet<number>,
  selectedExpenseIds: ReadonlySet<number>
): { minutes: number; timeAmount: number; expenseAmount: number; total: number } {
  let minutes = 0;
  let timeAmount = 0;
  for (const group of preview.time_groups) {
    const selected = group.entries.filter((e) => selectedEntryIds.has(e.id));
    if (selected.length === 0) continue;
    const groupMinutes = selected.reduce((sum, e) => sum + e.duration_minutes, 0);
    minutes += groupMinutes;
    timeAmount +=
      Math.round(((groupMinutes / 60) * Number(group.billable_rate)) * 100) / 100;
  }
  const expenseAmount = preview.expenses
    .filter((e) => selectedExpenseIds.has(e.id))
    .reduce((sum, e) => sum + Number(e.billable_amount), 0);
  const round2 = (v: number) => Math.round(v * 100) / 100;
  return {
    minutes,
    timeAmount: round2(timeAmount),
    expenseAmount: round2(expenseAmount),
    total: round2(timeAmount + expenseAmount),
  };
}

/** RC-5 (BE-032): backfill missing cost snapshots — Owner-only. */
export async function listBackfillMissingPage(
  params: Record<string, string | number | undefined> = {}
): Promise<BackfillMissingPage> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const q = qs.toString();
  return request<BackfillMissingPage>(`/api/time/backfill/missing${q ? `?${q}` : ""}`);
}

export async function previewBackfill(
  payload: BackfillSelectionPayload
): Promise<BackfillPreview> {
  const res = await request<{ data: BackfillPreview }>("/api/time/backfill/preview", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function executeBackfill(
  payload: BackfillSelectionPayload
): Promise<BackfillResult> {
  const res = await request<{ data: BackfillResult }>("/api/time/backfill", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data;
}

/** Backend batch cap (BE-032): one preview/execute covers at most 500 entries. */
export const BACKFILL_MAX_BATCH = 500;

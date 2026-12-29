import type {
  CashFlow,
  ClientProfitability,
  DataQuality,
  DrillExpenseRow,
  DrillInvoiceRow,
  DrillPaymentRow,
  DrillTimeEntryRow,
  ProductivityPeople,
  ProductivityTeams,
  ProductivityTrend,
  ProductivityUnbilled,
  ProductivityDrillCapacityRow,
  ProductivityDrillEntry,
  ProductivityDrillTask,
  ApprovalClientRow,
  ApprovalDrill,
  ApprovalLockedFiles,
  ApprovalPending,
  ApprovalProjectRow,
  ApprovalSummary,
  ApprovalTrendBucket,
  ProjectProfitability,
  ReceivablesAging,
} from "./types";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";

async function request<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: "application/json" } });
  expireSessionIfUnauthorized("staff", res.status, path);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(
      body?.error?.message || `Request failed (${res.status})`,
    ) as Error & { code?: string; status?: number };
    err.code = body?.error?.code;
    err.status = res.status;
    throw err;
  }
  return body as T;
}

export type BiPeriodParams = { from?: string; to?: string };

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

export async function getProjectProfitability(
  params: BiPeriodParams & { sort?: string } = {},
) {
  const res = await request<{ data: ProjectProfitability }>(
    `/api/bi/profitability/projects${qs(params)}`,
  );
  return res.data;
}

export async function getClientProfitability(params: BiPeriodParams = {}) {
  const res = await request<{ data: ClientProfitability }>(
    `/api/bi/profitability/clients${qs(params)}`,
  );
  return res.data;
}

export async function getCashFlow(params: BiPeriodParams = {}) {
  const res = await request<{ data: CashFlow }>(`/api/bi/cash-flow${qs(params)}`);
  return res.data;
}

export async function getReceivablesAging() {
  const res = await request<{ data: ReceivablesAging }>(
    "/api/bi/receivables/aging",
  );
  return res.data;
}

export async function getDataQuality(params: BiPeriodParams = {}) {
  const res = await request<{ data: DataQuality }>(
    `/api/bi/data-quality${qs(params)}`,
  );
  return res.data;
}

export type DrillInvoicesParams = BiPeriodParams & {
  kind: "draft" | "overdue" | "issued";
  bucket?: string;
  project_id?: number;
  client_id?: number;
};

export async function getDrillInvoices(params: DrillInvoicesParams) {
  const res = await request<{
    data: { currency: string | null; rows: DrillInvoiceRow[]; total: string };
  }>(`/api/bi/drill-down/invoices${qs(params)}`);
  return res.data;
}

export async function getDrillPayments(
  params: BiPeriodParams & { project_id?: number; client_id?: number } = {},
) {
  const res = await request<{
    data: { currency: string | null; rows: DrillPaymentRow[]; total: string };
  }>(`/api/bi/drill-down/payments${qs(params)}`);
  return res.data;
}

export async function getDrillTimeEntries(
  params: BiPeriodParams & { project_id: number },
) {
  const res = await request<{
    data: {
      currency: string | null;
      rows: DrillTimeEntryRow[];
      total_cost: string;
      missing_snapshot_minutes: number;
    };
  }>(`/api/bi/drill-down/time-entries${qs(params)}`);
  return res.data;
}

export async function getDrillExpenses(
  params: BiPeriodParams & { project_id: number },
) {
  const res = await request<{
    data: { currency: string | null; rows: DrillExpenseRow[] };
  }>(`/api/bi/drill-down/expenses${qs(params)}`);
  return res.data;
}

/** CSV export URLs (same query + permission as the screen, DEC-044). */
export async function getDrillOperatingCosts(
  params: BiPeriodParams & { category?: string } = {},
) {
  const res = await request<{
    data: {
      currency: string | null;
      rows: import("@/lib/operating-costs/types").OperatingCost[];
      total: string;
    };
  }>(`/api/bi/drill-down/operating-costs${qs(params)}`);
  return res.data;
}

export function biExportUrl(
  kind: "projects" | "clients" | "cashFlow" | "aging" | "operating",
  params: BiPeriodParams & { sort?: string; locale: string },
): string {
  const path =
    kind === "projects"
      ? "/api/bi/profitability/projects/export"
      : kind === "clients"
        ? "/api/bi/profitability/clients/export"
        : kind === "cashFlow"
          ? "/api/bi/cash-flow/export"
          : kind === "operating"
            ? "/api/bi/operating-profit/export"
            : "/api/bi/receivables/aging/export";
  const { from, to, sort, locale } = params;
  return `${path}${qs(kind === "aging" ? { locale } : { from, to, sort, locale })}`;
}

/** Percent with sign for delta chips; null stays null (no fake 0%). */
export function formatDeltaPercent(
  value: number | null | undefined,
  locale: string,
): string | null {
  if (value === null || value === undefined) return null;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  if (value > 0) return `+${formatted}%`;
  if (value < 0) return `−${formatted}%`;
  return `${formatted}%`;
}

export function formatPercent(
  value: number | null | undefined,
  locale: string,
): string | null {
  if (value === null || value === undefined) return null;
  return `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

/** Minutes as "11h 50m" (same reading as the time screens). */
export function formatMinutes(minutes: number): string {
  const sign = minutes < 0 ? "−" : "";
  const abs = Math.abs(Math.round(minutes));
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  if (hours === 0) return `${sign}${rest}m`;
  return rest === 0 ? `${sign}${hours}h` : `${sign}${hours}h ${rest}m`;
}

/** BI-2 Productivity & Capacity (FE-066, contract section 6). */
export type ProductivityParams = BiPeriodParams & {
  user_id?: number;
  team_id?: number;
  project_id?: number;
  client_id?: number;
};

export async function getProductivityPeople(params: ProductivityParams = {}) {
  const res = await request<{ data: ProductivityPeople }>(
    `/api/bi/productivity/people${qs(params)}`,
  );
  return res.data;
}

export async function getProductivityTeams(params: ProductivityParams = {}) {
  const res = await request<{ data: ProductivityTeams }>(
    `/api/bi/productivity/teams${qs(params)}`,
  );
  return res.data;
}

export async function getProductivityTrend(
  params: ProductivityParams & { granularity?: "week" | "month" } = {},
) {
  const res = await request<{ data: ProductivityTrend }>(
    `/api/bi/productivity/trend${qs(params)}`,
  );
  return res.data;
}

export async function getProductivityUnbilled(params: ProductivityParams = {}) {
  const res = await request<{ data: ProductivityUnbilled }>(
    `/api/bi/productivity/unbilled${qs(params)}`,
  );
  return res.data;
}

export async function getProductivityDrillEntries(
  params: ProductivityParams & { billable?: boolean; unbilled?: boolean } = {},
) {
  const res = await request<{
    data: {
      rows: ProductivityDrillEntry[];
      total_minutes: number;
      billable_minutes: number;
    };
  }>(
    `/api/bi/productivity/drill-down/time-entries${qs({
      ...params,
      billable: params.billable === undefined ? undefined : params.billable ? 1 : 0,
      unbilled: params.unbilled === undefined ? undefined : params.unbilled ? 1 : 0,
    })}`,
  );
  return res.data;
}

export async function getProductivityDrillTasks(userId?: number) {
  const res = await request<{
    data: { rows: ProductivityDrillTask[]; total_remaining_estimate_minutes: number };
  }>(`/api/bi/productivity/drill-down/committed-tasks${qs({ user_id: userId })}`);
  return res.data;
}

export async function getProductivityDrillCapacity(
  params: ProductivityParams = {},
) {
  const res = await request<{
    data: {
      rows: ProductivityDrillCapacityRow[];
      total_effective_minutes: number;
    };
  }>(`/api/bi/productivity/drill-down/capacity${qs(params)}`);
  return res.data;
}

export function productivityExportUrl(
  kind: "people" | "teams" | "trend" | "unbilled",
  params: ProductivityParams & { granularity?: string; locale: string },
): string {
  return `/api/bi/productivity/${kind}/export${qs(params)}`;
}

/** BI-3 Approval Operations (FE-068, contract section 7). */
export type ApprovalParams = BiPeriodParams & {
  client_id?: number;
  project_id?: number;
};

export async function getApprovalSummary(params: ApprovalParams = {}) {
  const res = await request<{ data: ApprovalSummary }>(
    `/api/bi/approvals/summary${qs(params)}`,
  );
  return res.data;
}

export async function getApprovalClients(params: ApprovalParams = {}) {
  const res = await request<{
    data: { from: string; to: string; rows: ApprovalClientRow[] };
  }>(`/api/bi/approvals/clients${qs(params)}`);
  return res.data;
}

export async function getApprovalProjects(params: ApprovalParams = {}) {
  const res = await request<{
    data: { from: string; to: string; rows: ApprovalProjectRow[] };
  }>(`/api/bi/approvals/projects${qs(params)}`);
  return res.data;
}

export async function getApprovalTrend(
  params: ApprovalParams & { granularity?: "week" | "month" } = {},
) {
  const res = await request<{
    data: {
      from: string;
      to: string;
      granularity: "week" | "month";
      buckets: ApprovalTrendBucket[];
    };
  }>(`/api/bi/approvals/trend${qs(params)}`);
  return res.data;
}

export async function getApprovalPending(params: ApprovalParams = {}) {
  const res = await request<{ data: ApprovalPending }>(
    `/api/bi/approvals/pending${qs(params)}`,
  );
  return res.data;
}

export async function getApprovalLockedFiles(params: ApprovalParams = {}) {
  const res = await request<{ data: ApprovalLockedFiles }>(
    `/api/bi/approvals/locked-files${qs(params)}`,
  );
  return res.data;
}

export type ApprovalDrillParams = ApprovalParams & {
  status?: "pending" | "approved" | "changes_requested";
  group?:
    | "pending"
    | "overdue"
    | "due_today"
    | "due_soon"
    | "long_wait"
    | "long_wait_no_due"
    | "no_due_date";
  object_type?: "file" | "milestone" | "text";
  /** Khoi B: drill into revision rounds by primary reason. */
  reason?: "client_change" | "agency_error" | "scope_addition" | "other" | "unclassified";
  page?: number;
  per_page?: number;
};

export async function getApprovalDrill(params: ApprovalDrillParams = {}) {
  const res = await request<{ data: ApprovalDrill }>(
    `/api/bi/approvals/drill-down/approvals${qs(params)}`,
  );
  return res.data;
}

export function approvalExportUrl(
  kind: "clients" | "projects" | "trend" | "pending" | "locked-files",
  params: ApprovalParams & { granularity?: string; locale: string },
): string {
  return `/api/bi/approvals/${kind}/export${qs(params)}`;
}

/**
 * Response duration in friendly day/hour form (spec section 4):
 * 26 hours reads "1d 2h" via the caller's unit labels, never raw
 * decimal hours. Null stays null.
 */
export function formatResponseHours(
  hours: number | null | undefined,
  units: { day: string; hour: string; minute: string },
): string | null {
  if (hours === null || hours === undefined) return null;
  const totalMinutes = Math.round(hours * 60);
  const days = Math.floor(totalMinutes / 1440);
  const restHours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0)
    return restHours > 0
      ? `${days}${units.day} ${restHours}${units.hour}`
      : `${days}${units.day}`;
  if (restHours > 0)
    return minutes > 0
      ? `${restHours}${units.hour} ${minutes}${units.minute}`
      : `${restHours}${units.hour}`;
  return `${minutes}${units.minute}`;
}

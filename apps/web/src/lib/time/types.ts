export type TimeEntryType = "project" | "internal";

export interface TimeEntry {
  id: number;
  membership_id: number;
  entry_type: TimeEntryType;
  member: { id: number; name: string; email: string } | null;
  project: { id: number; name: string } | null;
  task: { id: number; title: string } | null;
  /** Lat 2 internal time: standard activity key XOR custom category. */
  internal_activity_key: string | null;
  internal_activity_category: { id: number; name: string; is_active: boolean } | null;
  client: { id: number; name: string } | null;
  lead: { id: number; name: string; company_name: string | null } | null;
  started_at: string;
  ended_at: string;
  duration_minutes: number;
  billable: boolean;
  note: string | null;
  source: string;
  billed: boolean;
  edited_by: number | null;
  edited_at: string | null;
  edit_reason: string | null;
  original_started_at: string | null;
  original_ended_at: string | null;
  original_duration_minutes: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface TimeEntryTotals {
  total_minutes: number;
  billable_minutes: number;
  non_billable_minutes: number;
  project_billable_minutes: number;
  project_non_billable_minutes: number;
  internal_minutes: number;
}

export interface InternalActivityCategory {
  id: number;
  name: string;
  is_active: boolean;
}

export interface InternalActivityCatalogue {
  standard: string[];
  custom: InternalActivityCategory[];
  can_manage: boolean;
}

export interface TimeEntryPage {
  data: TimeEntry[];
  totals?: TimeEntryTotals;
  meta?: { current_page: number; last_page: number; per_page: number; total: number };
}

export interface TimeEntryPayload {
  entry_type: TimeEntryType;
  project_id: number | null;
  task_id: number | null;
  internal_activity_key: string | null;
  internal_activity_category_id: number | null;
  client_id: number | null;
  lead_id: number | null;
  started_at: string;
  ended_at: string;
  billable: boolean;
  note: string | null;
  edit_reason?: string | null;
}

/** RC-2 (BE-029): member hourly rates — Owner-only payload. */
export interface MemberRate {
  membership_id: number;
  user_id: number;
  name: string;
  email: string;
  roles: string[];
  cost_rate: number | null;
  billable_rate: number | null;
  /** Lat 4: effective schedule total; null = no schedule. */
  weekly_capacity_minutes: number | null;
  schedule_source?: "member" | "agency" | "missing";
}

export interface MemberRatesResponse {
  data: MemberRate[];
  currency: string;
}

export interface MemberRatePayload {
  cost_rate?: number | null;
  billable_rate?: number | null;
  weekly_capacity_minutes?: number;
}

export type CapacityStatus = "available" | "busy" | "overloaded" | "unknown";

export interface CapacityRow {
  membership_id: number;
  user_id: number;
  name: string;
  email: string;
  roles: string[];
  /** Lat 4 real capacity of the week; null = missing schedule. */
  weekly_capacity_minutes: number | null;
  logged_minutes: number;
  remaining_estimate_minutes: number;
  committed_minutes: number;
  utilization_percent: number | null;
  status: CapacityStatus;
  schedule_source: "member" | "agency" | "missing";
  weekly_scheduled_minutes: number | null;
  scheduled_minutes: number | null;
  holiday_minutes: number | null;
  leave_minutes: number | null;
  annual_leave_minutes: number | null;
  unpaid_leave_minutes: number | null;
  makeup_minutes: number | null;
  capacity_minutes: number | null;
  capacity_complete: boolean;
  incomplete_reasons: string[];
  pending_leave_minutes: number | null;
  pending_leave_records: number;
  has_pending_leave: boolean;
}

export interface CapacityResponse {
  data: CapacityRow[];
  week: { start: string; end: string; timezone: string };
}

/** RC-3 (BE-030): project expenses + profitability. */
export type ExpenseKind = "pass_through" | "internal";
export type ExpenseCategory =
  | "domain"
  | "hosting"
  | "stock"
  | "printing"
  | "outsourcing"
  | "other";

export interface ProjectExpense {
  id: number;
  project_id: number;
  membership_id: number;
  recorded_by: { id: number; name: string; email: string } | null;
  kind: ExpenseKind;
  category: ExpenseCategory;
  description: string;
  /** Decimal strings from the API, e.g. "120.00". */
  amount: string;
  currency: string;
  converted_amount: string;
  markup_percent: string;
  spent_on: string;
  has_receipt: boolean;
  receipt_name: string | null;
  billed: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface ProjectExpenseTotals {
  pass_through_total: string;
  internal_total: string;
}

export interface ProjectExpensePage {
  data: ProjectExpense[];
  totals?: ProjectExpenseTotals;
  meta?: { current_page: number; last_page: number; per_page: number; total: number };
}

export interface ProjectExpensePayload {
  kind: ExpenseKind;
  category: ExpenseCategory;
  description: string;
  amount: number;
  currency: string;
  converted_amount?: number | null;
  markup_percent?: number | null;
  spent_on: string;
}

export type ProjectEstimateStatus = "not_set" | "on_track" | "warning_80" | "over_100";

export interface ProjectEstimateFigures {
  project_estimated_minutes: number | null;
  logged_minutes: number;
  billable_minutes: number;
  non_billable_minutes: number;
  remaining_minutes: number | null;
  used_percent: number | null;
  status: ProjectEstimateStatus;
  task_estimated_minutes: number;
  tasks_missing_estimate: number;
  progress_percent: number;
  forecast_total_minutes: number | null;
  forecast_over_minutes: number | null;
  scope_creep_risk: boolean;
}

export interface ProjectEstimateHistoryRow {
  id: number;
  old_minutes: number | null;
  new_minutes: number | null;
  reason: string | null;
  changed_by_name: string | null;
  created_at: string | null;
}

export interface ProfitabilityHours {
  total_minutes: number;
  billable_minutes: number;
  non_billable_minutes: number;
  estimated_minutes: number;
  estimate?: ProjectEstimateFigures;
  by_member: {
    membership_id: number;
    name: string | null;
    minutes: number;
    billable_minutes: number;
  }[];
  by_task: {
    task_id: number;
    title: string;
    estimated_minutes: number | null;
    logged_minutes: number;
  }[];
}

export interface ProfitabilityMoney {
  budget: string | null;
  invoiced_total: string;
  collected_total: string;
  time_cost: string;
  time_cost_missing_rate_minutes: number;
  time_cost_missing_rate_entries: number;
  internal_expenses_total: string;
  total_cost: string;
  profit_vs_invoiced: string;
  profit_vs_collected: string;
  margin_percent_vs_invoiced: number | null;
  cost_vs_budget_percent: number | null;
  profit_complete: boolean;
  unbilled: {
    time_minutes: number;
    time_entries: number;
    time_value: string;
    time_value_missing_rate_minutes: number;
    expenses_total: string;
    expenses_count: number;
    has_unbilled: boolean;
  };
  pass_through: {
    spent_total: string;
    billed_total: string;
    unbilled_total: string;
  };
}

export interface ProjectProfitability {
  project: { id: number; name: string };
  currency: string;
  hours: ProfitabilityHours;
  /** Present only for the Owner (projects.profitability.view). */
  money?: ProfitabilityMoney;
}

/** RC-4 (BE-031): time-to-billing preview + draft generation. */
export interface UnbilledTimeEntry {
  id: number;
  task_id: number | null;
  task_title: string | null;
  started_at: string;
  duration_minutes: number;
}

export interface UnbilledTimeGroup {
  membership_id: number;
  member_name: string | null;
  /** Decimal strings from the API, e.g. "150000.00". */
  billable_rate: string;
  minutes: number;
  hours: string;
  amount: string;
  entry_ids: number[];
  entries: UnbilledTimeEntry[];
}

export interface UnbilledMissingRateEntry {
  id: number;
  membership_id: number;
  member_name: string | null;
  task_id: number | null;
  started_at: string;
  duration_minutes: number;
}

export interface UnbilledExpense {
  id: number;
  category: ExpenseCategory;
  description: string;
  spent_on: string;
  converted_amount: string;
  markup_percent: string;
  billable_amount: string;
}

export interface UnbilledPreview {
  project_id: number;
  client: { id: number; name: string | null };
  currency: string;
  time_groups: UnbilledTimeGroup[];
  missing_rate_entries: UnbilledMissingRateEntry[];
  expenses: UnbilledExpense[];
  totals: { time_amount: string; expense_amount: string; total: string };
}

export interface GenerateDraftInvoicePayload {
  time_entry_ids: number[];
  expense_ids: number[];
  issue_date?: string;
  due_date?: string;
  tax_rate?: number;
  notes?: string;
}

/** RC-5 (BE-032): backfill missing cost snapshots — Owner-only. */
export type BackfillMethod = "current" | "historical";
export type BackfillStatusFilter = "missing" | "has_snapshot" | "all";
export type BackfillMissingReason = "recorded_before_rate" | "no_rate_ever";
export type BackfillIneligibleReason =
  | "already_has_snapshot"
  | "no_cost_rate"
  | "no_billable_rate"
  | "no_rate_for_date"
  | "overlapping_rates";
export type BackfillWarning = "current_differs_from_historical" | "billable_rate_missing";

export interface BackfillEntry {
  id: number;
  membership: { id: number; user_id: number; name: string };
  entry_type?: string;
  internal_activity_key?: string | null;
  internal_activity_category?: { id: number; name: string } | null;
  /** Null for internal entries (Lat 2) — they belong to no project. */
  project: { id: number; name: string } | null;
  task: { id: number; title: string } | null;
  work_date: string;
  started_at: string;
  duration_minutes: number;
  billable: boolean;
  billed: boolean;
  cost_rate_snapshot: number | null;
  billable_rate_snapshot: number | null;
}

export interface BackfillMissingEntry extends BackfillEntry {
  missing_reason: BackfillMissingReason | null;
}

export interface BackfillMissingPage {
  data: BackfillMissingEntry[];
  meta?: { current_page: number; last_page: number; per_page: number; total: number };
  totals?: { entries: number; minutes: number };
  currency?: string;
}

export interface BackfillRecord extends BackfillEntry {
  eligible: boolean;
  reason: BackfillIneligibleReason | null;
  applied_cost_rate: number | null;
  applied_billable_rate: number | null;
  rate_history_id: number | null;
  rate_source: "current" | "history" | null;
  estimated_cost: number | null;
  warnings: BackfillWarning[];
  /** Present on execute results only. */
  status?: "success" | "failed";
}

export interface BackfillPreview {
  method: BackfillMethod;
  include_billable: boolean;
  currency: string;
  records: BackfillRecord[];
  totals: {
    selected: number;
    eligible: number;
    ineligible: number;
    minutes: number;
    estimated_cost: number;
  };
}

export interface BackfillResult {
  batch_id: string;
  method: BackfillMethod;
  include_billable: boolean;
  currency: string;
  records: BackfillRecord[];
  totals: {
    selected: number;
    succeeded: number;
    failed: number;
    cost_added: number;
  };
}

export interface BackfillSelectionPayload {
  time_entry_ids: number[];
  method: BackfillMethod;
  include_billable?: boolean;
  reason?: string;
}

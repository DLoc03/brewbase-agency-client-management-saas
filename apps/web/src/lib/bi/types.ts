/**
 * BI-1 Profitability & Cash Flow payloads (BE-040, DEC-044;
 * docs/BI_CONTRACT.md). Money arrives as decimal strings in the agency
 * base currency; margin/delta percents are numbers or null (null when
 * the base is zero — never render null as 0%).
 */
export type DraftBacklog = {
  count: number;
  total: string;
  oldest_created_at: string | null;
  oldest_age_days: number | null;
};

export type ProfitFigures = {
  revenue: string;
  draft_total: string;
  time_cost: string;
  missing_snapshot_minutes: number;
  missing_snapshot_entries: number;
  internal_expenses: string;
  pass_through_total: string;
  pass_through_markup: string;
  profit: string;
  margin_percent: number | null;
  collected: string;
  has_manual_conversion?: boolean;
};

export type ProjectProfitRow = ProfitFigures & {
  project_id: number;
  project_name: string;
  client_id: number | null;
  client_name: string | null;
  status: string;
  lifetime: ProfitFigures;
  estimate?: import("@/lib/time/types").ProjectEstimateFigures;
};

export type ClientProfitRow = Omit<ProfitFigures, "has_manual_conversion"> & {
  client_id: number | null;
  client_name: string | null;
  project_count: number;
  revenue_share_percent: number | null;
};

export type { OperatingSummary } from "@/lib/operating-costs/types";
import type { OperatingSummary } from "@/lib/operating-costs/types";

export type ProjectProfitability = {
  currency: string | null;
  from: string;
  to: string;
  previous_from: string;
  previous_to: string;
  rows: ProjectProfitRow[];
  totals: ProfitFigures;
  previous_totals: ProfitFigures;
  delta_percent: {
    revenue: number | null;
    profit: number | null;
    collected: number | null;
  };
  draft_backlog: DraftBacklog;
  /** Lat 3 operating-profit layer over the same period totals. */
  operating: OperatingSummary;
  previous_operating: OperatingSummary;
};

export type ClientProfitability = {
  currency: string | null;
  from: string;
  to: string;
  rows: ClientProfitRow[];
  totals: ProfitFigures;
  previous_totals: ProfitFigures;
};

export type CashFlowMonth = {
  month: string;
  issued: string;
  collected: string;
  draft: string;
};

export type CashFlowTotals = {
  issued: string;
  collected: string;
  draft: string;
  collection_rate_percent: number | null;
};

export type CashFlow = {
  currency: string | null;
  from: string;
  to: string;
  months: CashFlowMonth[];
  totals: CashFlowTotals;
  previous_totals: CashFlowTotals;
  delta_percent: { issued: number | null; collected: number | null };
  draft_backlog: DraftBacklog;
};

export type AgingBucketKey = "1_30" | "31_60" | "61_90" | "over_90";

export type ReceivablesAging = {
  currency: string | null;
  outstanding_total: string;
  not_yet_due_total: string;
  aging: Array<{
    bucket: AgingBucketKey;
    amount: string;
    invoice_count: number;
  }>;
  draft_backlog: DraftBacklog;
};

export type DataQuality = {
  currency: string | null;
  from: string;
  to: string;
  snapshot_coverage_percent: number | null;
  missing_snapshot_minutes: number;
  missing_snapshot_entries: number;
  unbilled_billable_minutes: number;
  unbilled_billable_entries: number;
  unbilled_estimated_value: string;
  unbilled_missing_rate_minutes: number;
  active_projects_missing_estimate: number;
  projects_with_cost_no_invoice: number;
  manual_conversion_expenses: number;
  /** Lat 3 operating-ledger completeness for the period. */
  operating_costs_recorded: boolean;
  operating_costs_count: number;
  operating_costs_total: string | null;
  operating_coverage_months: number;
  operating_period_months: number;
  operating_partial_coverage: boolean;
  operating_double_count_risk: boolean;
  draft_backlog: DraftBacklog;
};

export type DrillInvoiceRow = {
  id: number;
  number: string;
  status: string;
  client_id: number | null;
  client_name: string | null;
  project_id: number | null;
  project_name: string | null;
  issue_date: string | null;
  due_date: string | null;
  total: string;
  paid_total: string;
  balance_due: string;
  days_overdue: number;
};

export type DrillPaymentRow = {
  id: number;
  invoice_id: number;
  invoice_number: string | null;
  paid_on: string | null;
  amount: string;
  method: string | null;
};

export type DrillTimeEntryRow = {
  id: number;
  member_name: string | null;
  started_at: string | null;
  duration_minutes: number;
  billable: boolean;
  cost_rate_snapshot: string | null;
  cost: string | null;
};

export type DrillExpenseRow = {
  id: number;
  kind: string;
  category: string;
  description: string | null;
  spent_on: string | null;
  amount: string;
  currency: string;
  converted_amount: string;
  markup_percent: number;
  markup_amount: string;
};

/** BI-2 Productivity & Capacity payloads (BE-041, contract section 6). */
export type HourFigures = {
  logged_minutes: number;
  billable_minutes: number;
  non_billable_minutes: number;
  /** Lat 2 three-way split: project billable / project
   *  non-billable / internal (never folded into non-billable). */
  project_billable_minutes: number;
  project_non_billable_minutes: number;
  internal_minutes: number;
  billable_ratio_percent: number | null;
};

/** Owner-only internal operating cost; absent for other roles. */
export type InternalCostFigures = {
  internal_cost?: string;
  internal_missing_snapshot_minutes?: number;
  internal_cost_complete?: boolean;
};

export type CommittedWeek = {
  week_start: string;
  week_end: string;
  /** Lat 4 real capacity of the week; null = missing schedule. */
  weekly_capacity_minutes: number | null;
  logged_minutes: number;
  remaining_estimate_minutes: number;
  committed_minutes: number;
  utilization_percent: number | null;
  status: "available" | "busy" | "overloaded" | "unknown";
  schedule_source: "member" | "agency" | "missing";
  scheduled_minutes: number | null;
  holiday_minutes: number | null;
  leave_minutes: number | null;
  makeup_minutes: number | null;
  capacity_complete: boolean;
  has_pending_leave: boolean;
  pending_leave_minutes: number | null;
};

export type ProductivityPersonRow = HourFigures & InternalCostFigures & {
  membership_id: number;
  user_id: number;
  name: string;
  email: string;
  has_avatar: boolean;
  roles: string[];
  weekly_capacity_minutes: number | null;
  period_capacity_minutes: number | null;
  scheduled_minutes: number | null;
  holiday_minutes: number | null;
  leave_minutes: number | null;
  makeup_minutes: number | null;
  schedule_source: "member" | "agency" | "missing";
  capacity_complete: boolean;
  incomplete_reasons: string[];
  pending_leave_minutes: number | null;
  pending_leave_records: number;
  has_pending_leave: boolean;
  capacity_utilization_percent: number | null;
  committed_week: CommittedWeek;
  unbilled_minutes: number;
  unbilled_entries: number;
  open_tasks: number;
  overdue_tasks: number;
  /** Owner-only; absent (not null) for Admin/PM/Team Member. */
  unbilled_estimated_value?: string;
  unbilled_missing_rate_minutes?: number;
};

export type ProductivityTotals = HourFigures & InternalCostFigures & {
  period_capacity_minutes: number | null;
  scheduled_minutes: number | null;
  holiday_minutes: number | null;
  leave_minutes: number | null;
  makeup_minutes: number | null;
  capacity_complete: boolean;
  incomplete_capacity_members: number;
  pending_leave_records: number;
  capacity_utilization_percent: number | null;
  unbilled_minutes: number;
  unbilled_estimated_value?: string;
};

export type ProductivityPeople = {
  currency: string | null;
  from: string;
  to: string;
  previous_from: string;
  previous_to: string;
  rows: ProductivityPersonRow[];
  totals: ProductivityTotals;
  previous_totals: ProductivityTotals;
  delta_percent: { logged_minutes: number | null; billable_minutes: number | null };
  data_quality: {
    missing_snapshot_minutes: number;
    missing_snapshot_entries: number;
    members_without_entries: number;
    zero_capacity_members: number;
    open_tasks_missing_estimate: number;
    entries_on_done_or_closed_minutes: number;
    entries_on_done_or_closed_entries: number;
    internal_minutes: number;
    internal_missing_snapshot_minutes: number;
    internal_missing_snapshot_entries: number;
    missing_schedule_members: number;
    pending_leave_records: number;
    pending_leave_minutes: number | null;
    confirmed_leave_minutes: number | null;
    holiday_minutes: number | null;
  };
};

export type ProductivityTeamRow = HourFigures & InternalCostFigures & {
  team_id: number;
  team_name: string;
  member_count: number;
  period_capacity_minutes: number | null;
  scheduled_minutes: number | null;
  holiday_minutes: number | null;
  leave_minutes: number | null;
  makeup_minutes: number | null;
  capacity_complete: boolean;
  incomplete_capacity_members: number;
  capacity_utilization_percent: number | null;
  unbilled_minutes: number;
  unbilled_estimated_value?: string;
};

export type ProductivityTeams = {
  currency: string | null;
  from: string;
  to: string;
  rows: ProductivityTeamRow[];
  agency_totals: ProductivityTotals;
  teams_overlap: boolean;
};

export type ProductivityTrendBucket = HourFigures & {
  period_start: string;
  period_end: string;
  label: string;
  capacity_minutes: number | null;
  scheduled_minutes: number | null;
  holiday_minutes: number | null;
  leave_minutes: number | null;
  makeup_minutes: number | null;
  capacity_complete: boolean;
  capacity_utilization_percent: number | null;
};

/** Lat 4 drill-down: holiday/leave/make-up behind real capacity. */
export type ProductivityDrillCapacityRow = {
  kind: "holiday" | "leave";
  id: number;
  type: string;
  name: string | null;
  starts_on: string;
  ends_on: string;
  minutes_per_day: number | null;
  status: string;
  effective_minutes: number;
  membership_id: number;
  user_id: number;
  member_name: string;
};

export type ProductivityTrend = {
  from: string;
  to: string;
  granularity: "week" | "month";
  buckets: ProductivityTrendBucket[];
  totals: ProductivityTotals;
  previous_totals: ProductivityTotals;
  delta_percent: { logged_minutes: number | null; billable_minutes: number | null };
};

export type UnbilledFigures = {
  minutes: number;
  entries: number;
  missing_rate_minutes: number;
  estimated_value?: string;
};

export type ProductivityUnbilled = UnbilledFigures & {
  currency: string | null;
  by_project: Array<UnbilledFigures & {
    project_id: number;
    project_name: string | null;
    client_id: number | null;
  }>;
  by_person: Array<UnbilledFigures & {
    membership_id: number;
    user_id: number;
    name: string | null;
  }>;
  aging: Array<UnbilledFigures & { bucket: "0_30" | "31_60" | "over_60" }>;
  warning_over_30_days: boolean;
  over_30_days_minutes: number;
  oldest_age_days: number | null;
};

export type ProductivityDrillEntry = {
  id: number;
  user_id: number | null;
  member_name: string | null;
  project_id: number | null;
  project_name: string | null;
  task_id: number | null;
  task_title: string | null;
  entry_type: "project" | "internal";
  internal_activity_key: string | null;
  internal_activity_category_id: number | null;
  internal_activity_category_name: string | null;
  client_id: number | null;
  client_name: string | null;
  lead_id: number | null;
  lead_name: string | null;
  started_at: string | null;
  duration_minutes: number;
  billable: boolean;
  unbilled: boolean;
  age_days: number;
  missing_snapshot: boolean;
};

export type ProductivityDrillTask = {
  id: number;
  user_id: number;
  member_name: string;
  project_id: number;
  project_name: string | null;
  title: string;
  status: string;
  due_date: string | null;
  estimated_minutes: number | null;
  logged_minutes: number;
  remaining_estimate_minutes: number;
};

/** BI-3 Approval Operations payloads (BE-042, contract section 7). */
export type ApprovalFigures = {
  sent_count: number;
  responded_count: number;
  pending_in_cohort_count: number;
  cohort_completion_percent: number | null;
  approved_count: number;
  changes_requested_count: number;
  approval_rate_percent: number | null;
  changes_requested_rate_percent: number | null;
  median_response_hours: number | null;
  mean_response_hours: number | null;
  on_time_count: number;
  responded_with_due_count: number;
  on_time_rate_percent: number | null;
  /** Lat 5: final vs original deadline, extensions, legacy rows. */
  on_time_final_count: number;
  on_time_final_rate_percent: number | null;
  on_time_original_count: number;
  responded_with_original_due_count: number;
  on_time_original_rate_percent: number | null;
  original_not_measurable_count: number;
  extensions_total: number;
  extended_requests_count: number;
  extensions_max: number;
  missing_responded_at_count: number;
  /** Khoi B (FIX-097): revision rounds by primary reason. Primary
   *  shares use classified rounds as the denominator; the
   *  unclassified share uses all revision rounds. Attached counts
   *  include secondary reasons and may exceed the round total. */
  revision_classified_count: number;
  revision_unclassified_count: number;
  revision_unclassified_percent: number | null;
  revision_reclassified_count: number;
  revision_reasons: Array<{
    reason_code: "client_change" | "agency_error" | "scope_addition" | "other";
    primary_count: number;
    primary_percent_of_classified: number | null;
    attached_count: number;
  }>;
};

export type ApprovalPending = {
  pending_count: number;
  overdue_count: number;
  due_today_count: number;
  due_soon_count: number;
  long_wait_count: number;
  long_wait_no_due_count: number;
  no_due_date_count: number;
  reminded_count: number;
  warning_long_wait: boolean;
  age_buckets: Array<{ bucket: "0_3" | "4_7" | "8_14" | "over_14"; count: number }>;
  oldest: {
    id: number;
    title: string;
    project_id: number;
    project_name: string | null;
    client_name: string | null;
    created_at: string;
    age_days: number;
    due_date: string | null;
  } | null;
};

export type ApprovalLockedTotals = {
  armed_count: number;
  effective_locked_count: number;
  armed_but_downloadable_count: number;
  hidden_from_portal_count: number;
  closed_project_count: number;
  /** Money keys: present only with invoices.view, absent otherwise. */
  outstanding_invoice_count?: number;
  outstanding_balance_total?: string;
  currency?: string | null;
};

export type ApprovalSummary = {
  from: string;
  to: string;
  previous_from: string;
  previous_to: string;
  figures: ApprovalFigures;
  previous_figures: ApprovalFigures;
  delta_percent: {
    sent_count: number | null;
    median_response_hours: number | null;
  };
  by_object_type: Array<ApprovalFigures & { object_type: "file" | "milestone" | "text" }>;
  repeat_requests: {
    approved_objects_count: number;
    average_requests_per_approved_object: number | null;
    distribution: { one: number; two: number; three_plus: number };
    text_approvals_excluded_count: number;
    internal_processing: {
      pairs_count: number;
      median_hours: number | null;
      mean_hours: number | null;
    };
  };
  batch_rounds: {
    approved_objects_count: number;
    average_batches_per_approved_object: number | null;
    distribution: { one: number; two: number; three_plus: number };
    not_measurable_count: number;
    text_approvals_excluded_count: number;
  };
  pending: ApprovalPending;
  locked_files: ApprovalLockedTotals;
  manual_unlocks_count: number;
  data_quality: {
    pending_without_due_date_count: number;
    long_wait_no_due_count: number;
    text_requests_count: number;
    missing_responded_at_count: number;
    missing_responded_by_count: number;
    legacy_without_history_count: number;
    legacy_without_batch_count: number;
    /** Khoi B data quality: unclassified + revised classifications. */
    unclassified_revisions_count: number;
    unclassified_revisions_percent: number | null;
    reclassified_revisions_count: number;
  };
};

export type ApprovalClientRow = ApprovalFigures & {
  client_id: number | null;
  client_name: string | null;
};

export type ApprovalProjectRow = ApprovalFigures & {
  project_id: number;
  project_name: string;
  client_id: number | null;
  client_name: string | null;
  status: string;
};

export type ApprovalTrendBucket = ApprovalFigures & {
  period_start: string;
  period_end: string;
  label: string;
};

export type ApprovalLockedFileRow = {
  file_id: number;
  file_name: string;
  version_number: number;
  project_id: number;
  project_name: string | null;
  project_status: string | null;
  client_id: number | null;
  client_name: string | null;
  client_visible: boolean;
  effective_locked: boolean;
  reason: "outstanding_invoices" | "payment_complete" | "no_outstanding_invoices";
  outstanding_invoices?: Array<{
    id: number;
    number: string;
    balance_due: string;
    due_date: string | null;
  }>;
  outstanding_balance?: string;
};

export type ApprovalLockedFiles = {
  rows: ApprovalLockedFileRow[];
  totals: ApprovalLockedTotals;
  manual_unlocks_count: number;
};

export type ApprovalDrillRow = {
  id: number;
  title: string;
  status: "pending" | "approved" | "changes_requested";
  object_type: "file" | "milestone" | "text";
  file_id: number | null;
  file_name: string | null;
  file_version_number: number | null;
  milestone_id: number | null;
  milestone_name: string | null;
  project_id: number;
  project_name: string | null;
  client_id: number | null;
  client_name: string | null;
  created_by_name: string | null;
  responded_by_name: string | null;
  created_at: string;
  responded_at: string | null;
  response_hours: number | null;
  due_date: string | null;
  is_overdue: boolean;
  age_days: number;
  reminder_due_sent_at: string | null;
  reminder_overdue_sent_at: string | null;
  /** Khoi B: staff-only classification; null = unclassified. */
  classification: {
    primary_reason: string;
    reasons: Array<{ reason_code: string; is_primary: boolean; note: string | null }>;
  } | null;
};

export type ApprovalDrill = {
  rows: ApprovalDrillRow[];
  total: number;
  page: number;
  per_page: number;
  last_page: number;
  figures: ApprovalFigures;
};

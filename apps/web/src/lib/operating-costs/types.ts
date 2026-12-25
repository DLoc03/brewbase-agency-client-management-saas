/**
 * Lat 3 (BI-103, DEC-045) agency operating costs. Money arrives as
 * decimal strings in the agency base currency (converted_amount);
 * the original amount + currency ride beside it. Operating money
 * is Owner-only end to end — other roles never receive these
 * payloads (403), so there is no money-cut variant to model.
 */
export const OPERATING_CATEGORIES = [
  "premises",
  "software",
  "marketing",
  "equipment",
  "external_services",
  "other",
] as const;

export type OperatingCategory = (typeof OPERATING_CATEGORIES)[number];

export type OperatingCost = {
  id: number;
  template_id: number | null;
  template_name: string | null;
  category: OperatingCategory;
  name: string;
  amount: string;
  currency: string;
  converted_amount: string;
  period_start: string;
  period_end: string;
  spent_on: string;
  status: "active" | "cancelled";
  includes_staff_cost: boolean;
  notes: string | null;
  recorded_by: { id: number; name: string } | null;
};

export type OperatingCostTemplate = {
  id: number;
  category: OperatingCategory;
  name: string;
  amount: string;
  currency: string;
  converted_amount: string;
  frequency: "monthly" | "quarterly";
  starts_on: string;
  ends_on: string | null;
  includes_staff_cost: boolean;
  notes: string | null;
  is_active: boolean;
  generated_count: number | null;
  last_generated_period_start: string | null;
  generated_created?: number;
  generated_skipped?: number;
};

export type CategoryTotal = {
  category: OperatingCategory;
  total: string;
  count: number;
};

export type OperatingCostList = {
  currency: string | null;
  from: string;
  to: string;
  categories: OperatingCategory[];
  rows: OperatingCost[];
  total: string;
  active_count: number;
  by_category: CategoryTotal[];
};

export type OperatingCostInput = {
  category: OperatingCategory;
  name: string;
  amount: number;
  currency: string;
  converted_amount?: number;
  period_start: string;
  period_end: string;
  spent_on?: string;
  includes_staff_cost?: boolean;
  notes?: string | null;
};

export type OperatingTemplateInput = {
  category: OperatingCategory;
  name: string;
  amount: number;
  currency: string;
  converted_amount?: number;
  frequency: "monthly" | "quarterly";
  starts_on: string;
  ends_on?: string | null;
  includes_staff_cost?: boolean;
  notes?: string | null;
  is_active?: boolean;
  generate_until?: string;
};

/**
 * Operating-profit layer (BI). operating_costs_total and
 * operating_profit are null — never "0.00" — while no operating
 * record exists for the period; incomplete_reasons names what is
 * missing so the UI can say so instead of showing a fake zero.
 */
export type OperatingSummary = {
  project_profit: string;
  internal_time_cost: string;
  internal_minutes: number;
  internal_missing_snapshot_minutes: number;
  internal_missing_snapshot_entries: number;
  operating_costs_recorded: boolean;
  operating_costs_count: number;
  operating_costs_total: string | null;
  operating_profit: string | null;
  by_category: CategoryTotal[];
  coverage: {
    months_in_period: number;
    months_covered: number;
    partial: boolean;
  };
  includes_staff_cost_total: string;
  includes_staff_cost_count: number;
  double_count_risk: boolean;
  has_manual_conversion: boolean;
  complete: boolean;
  incomplete_reasons: string[];
};

/**
 * Lat 4 (BI-104, DEC-045) real capacity: work schedules,
 * holidays, leave and make-up records. Capacity figures come
 * from the API engine; null capacity means the schedule is
 * missing (incomplete), never zero.
 */
export const LEAVE_TYPES = [
  "annual_leave",
  "unpaid_leave",
  "makeup_work",
] as const;

export type LeaveType = (typeof LEAVE_TYPES)[number];

export type LeaveStatus = "pending" | "confirmed" | "rejected" | "cancelled";

export type LeaveRecord = {
  id: number;
  membership_id: number;
  user_id: number | null;
  member_name: string | null;
  type: LeaveType;
  starts_on: string;
  ends_on: string;
  /** Null on leave = whole scheduled day; make-up always set. */
  minutes_per_day: number | null;
  status: LeaveStatus;
  notes: string | null;
  is_own: boolean;
  confirmed_by_name: string | null;
  confirmed_at: string | null;
  can_edit: boolean;
  can_cancel: boolean;
  can_confirm: boolean;
};

export type LeaveList = {
  rows: LeaveRecord[];
  pending_count: number;
  can_manage: boolean;
  can_see_all: boolean;
  own_membership_id: number;
};

export type LeaveInput = {
  membership_id?: number;
  type: LeaveType;
  starts_on: string;
  ends_on: string;
  minutes_per_day: number | null;
  notes: string | null;
};

export type Holiday = {
  id: number;
  name: string;
  starts_on: string;
  ends_on: string;
  minutes_per_day: number | null;
  status: "active" | "cancelled";
  notes: string | null;
};

export type HolidayList = {
  rows: Holiday[];
  can_manage: boolean;
};

export type HolidayInput = {
  name: string;
  starts_on: string;
  ends_on: string;
  minutes_per_day: number | null;
  notes: string | null;
};

/** ISO weekday 1 (Mon) .. 7 (Sun) -> scheduled minutes. */
export type WeekdayMinutes = Record<string, number>;

export type WorkSchedule = {
  id: number;
  membership_id: number | null;
  weekday_minutes: WeekdayMinutes;
  weekly_minutes: number;
};

export type ScheduleMember = {
  membership_id: number;
  user_id: number;
  name: string;
  email: string;
  roles: string[];
  source: "member" | "agency" | "missing";
  has_override: boolean;
  weekday_minutes: WeekdayMinutes | null;
  weekly_minutes: number | null;
};

export type WorkScheduleList = {
  agency_schedule: WorkSchedule | null;
  members: ScheduleMember[];
  can_manage: boolean;
  own_membership_id: number;
};

/** Capacity breakdown shared by capacity screen and BI-2 rows. */
export type CapacityFigures = {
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
};

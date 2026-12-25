import type {
  Holiday,
  HolidayInput,
  HolidayList,
  LeaveInput,
  LeaveList,
  LeaveRecord,
  WeekdayMinutes,
  WorkSchedule,
  WorkScheduleList,
} from "./types";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";

/** Lat 4 (BI-104) leave / holiday / work-schedule client. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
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

function qs(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

export type LeaveParams = {
  from?: string;
  to?: string;
  status?: string;
  type?: string;
};

export async function listLeaveRecords(params: LeaveParams = {}) {
  const res = await request<{ data: LeaveList }>(
    `/api/leave-records${qs(params)}`,
  );
  return res.data;
}

export async function createLeaveRecord(input: LeaveInput) {
  const res = await request<{ data: LeaveRecord }>("/api/leave-records", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function updateLeaveRecord(id: number, input: Partial<LeaveInput>) {
  const res = await request<{ data: LeaveRecord }>(`/api/leave-records/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function confirmLeaveRecord(id: number) {
  const res = await request<{ data: LeaveRecord }>(
    `/api/leave-records/${id}/confirm`,
    { method: "POST" },
  );
  return res.data;
}

export async function rejectLeaveRecord(id: number) {
  const res = await request<{ data: LeaveRecord }>(
    `/api/leave-records/${id}/reject`,
    { method: "POST" },
  );
  return res.data;
}

export async function cancelLeaveRecord(id: number) {
  const res = await request<{ data: LeaveRecord }>(
    `/api/leave-records/${id}/cancel`,
    { method: "POST" },
  );
  return res.data;
}

export function leaveRecordsExportUrl(
  params: LeaveParams & { locale: string },
): string {
  return `/api/leave-records/export${qs(params)}`;
}

export async function listHolidays() {
  const res = await request<{ data: HolidayList }>("/api/holidays");
  return res.data;
}

export async function createHoliday(input: HolidayInput) {
  const res = await request<{ data: Holiday }>("/api/holidays", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function updateHoliday(id: number, input: Partial<HolidayInput>) {
  const res = await request<{ data: Holiday }>(`/api/holidays/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function cancelHoliday(id: number) {
  const res = await request<{ data: Holiday }>(`/api/holidays/${id}/cancel`, {
    method: "POST",
  });
  return res.data;
}

export async function reactivateHoliday(id: number) {
  const res = await request<{ data: Holiday }>(
    `/api/holidays/${id}/reactivate`,
    { method: "POST" },
  );
  return res.data;
}

export async function listWorkSchedules() {
  const res = await request<{ data: WorkScheduleList }>("/api/work-schedules");
  return res.data;
}

export async function saveAgencySchedule(weekdayMinutes: WeekdayMinutes) {
  const res = await request<{ data: WorkSchedule }>(
    "/api/work-schedules/agency",
    { method: "PUT", body: JSON.stringify({ weekday_minutes: weekdayMinutes }) },
  );
  return res.data;
}

export async function deleteAgencySchedule() {
  const res = await request<{ data: { agency_schedule: null } }>(
    "/api/work-schedules/agency",
    { method: "DELETE" },
  );
  return res.data;
}

export async function saveMemberSchedule(
  membershipId: number,
  weekdayMinutes: WeekdayMinutes,
) {
  const res = await request<{ data: WorkSchedule }>(
    `/api/work-schedules/members/${membershipId}`,
    { method: "PUT", body: JSON.stringify({ weekday_minutes: weekdayMinutes }) },
  );
  return res.data;
}

export async function deleteMemberSchedule(membershipId: number) {
  const res = await request<{
    data: { membership_id: number; source: string };
  }>(`/api/work-schedules/members/${membershipId}`, { method: "DELETE" });
  return res.data;
}

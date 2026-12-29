"use client";

/**
 * Lat 4 (BI-104, DEC-045) Schedule & leave: agency default work
 * schedule + member overrides, agency holidays, and leave /
 * make-up records with minimal Owner/Admin confirmation. Only
 * confirmed records move real capacity; pending leave stays
 * visible. Scope and action rights come from the API payload
 * (can_manage / can_edit / can_confirm), never inferred here.
 * Tables on desktop, cards on mobile, geometry-matched skeleton.
 */
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { DataTable } from "@/components/ui/DataTable";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { HelpHint } from "@/components/ui/HelpHint";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  HolidayDialog,
  LeaveRecordDialog,
  ScheduleDialog,
} from "@/components/leave/LeaveDialogs";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import {
  cancelHoliday,
  cancelLeaveRecord,
  confirmLeaveRecord,
  deleteAgencySchedule,
  deleteMemberSchedule,
  leaveRecordsExportUrl,
  listHolidays,
  listLeaveRecords,
  listWorkSchedules,
  reactivateHoliday,
  rejectLeaveRecord,
  type LeaveParams,
} from "@/lib/leave/api";
import {
  LEAVE_TYPES,
  type Holiday,
  type HolidayList,
  type LeaveList,
  type LeaveRecord,
  type ScheduleMember,
  type WorkScheduleList,
} from "@/lib/leave/types";
import { formatMinutes } from "@/lib/time/api";

function PageSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-card bg-card p-4 shadow-soft">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-7 w-16" />
          </div>
        ))}
      </div>
      {[0, 1, 2].map((section) => (
        <div key={section} className="overflow-hidden rounded-card bg-card shadow-soft">
          <div className="px-4 py-3">
            <Skeleton className="h-4 w-40" />
          </div>
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex gap-4 border-t border-slate-100 px-4 py-3">
              <Skeleton className="h-4 max-w-[35%] flex-1" />
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-4 flex-1" />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export default function LeavePage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Time.leave");
  const teams = useTranslations("Teams");
  const confirmAction = useConfirm();

  const [leave, setLeave] = useState<LeaveList | null>(null);
  const [holidays, setHolidays] = useState<HolidayList | null>(null);
  const [schedules, setSchedules] = useState<WorkScheduleList | null>(null);
  const [params, setParams] = useState<LeaveParams>({ status: "all" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [recordDialog, setRecordDialog] = useState<{ record: LeaveRecord | null } | null>(null);
  const [holidayDialog, setHolidayDialog] = useState<{ holiday: Holiday | null } | null>(null);
  const [scheduleDialog, setScheduleDialog] = useState<
    { target: "agency" | ScheduleMember } | null
  >(null);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [leaveList, holidayList, scheduleList] = await Promise.all([
        listLeaveRecords(params),
        listHolidays(),
        listWorkSchedules(),
      ]);
      setLeave(leaveList);
      setHolidays(holidayList);
      setSchedules(scheduleList);
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [params, t]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  if (isLoading || !session) {
    // FIX-096 static frame: title, notes and action labels render
    // immediately (disabled); only the data sections skeleton.
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
              <HelpHint topic="leaveSchedule" />
            </div>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {t("subtitle")} {t("example")}
            </p>
            <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
              {t("priorityNote")}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium opacity-50">
              <Icon name="download" className="h-4 w-4" />
              {t("actions.exportCsv")}
            </button>
            <button type="button" disabled className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground opacity-50">
              <Icon name="plus" className="h-4 w-4" />
              {t("actions.addLeave")}
            </button>
          </div>
        </div>
        <PageSkeleton />
      </div>
    );
  }

  const header = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <HelpHint topic="leaveSchedule" />
        </div>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {t("subtitle")} {t("example")}
        </p>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          {t("priorityNote")}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={leaveRecordsExportUrl({ ...params, locale })}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium hover:bg-accent"
        >
          <Icon name="download" className="h-4 w-4" />
          {t("actions.exportCsv")}
        </a>
        <button
          type="button"
          onClick={() => setRecordDialog({ record: null })}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <Icon name="plus" className="h-4 w-4" />
          {t("actions.addLeave")}
        </button>
      </div>
    </div>
  );

  if (forbidden) {
    return (
      <div className="space-y-6">
        {header}
        <Forbidden />
      </div>
    );
  }

  const fmtDate = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  const dateRange = (from: string, to: string) =>
    from === to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`;
  const perDay = (minutes: number | null) =>
    minutes === null ? t("records.fullDay") : formatMinutes(minutes);

  const chip = (label: string, cls: string) => (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}
    >
      {label}
    </span>
  );
  const leaveStatusChip = (record: LeaveRecord) =>
    chip(
      t(`records.status.${record.status}`),
      record.status === "confirmed"
        ? "bg-emerald-50 text-emerald-700"
        : record.status === "pending"
          ? "bg-amber-50 text-amber-700"
          : record.status === "rejected"
            ? "bg-red-50 text-red-700"
            : "bg-slate-100 text-slate-600",
    );
  const sourceChip = (member: ScheduleMember) =>
    chip(
      t(`schedule.source.${member.source}`),
      member.source === "missing"
        ? "bg-red-50 text-red-700"
        : member.source === "member"
          ? "bg-violet-50 text-violet-700"
          : "bg-slate-100 text-slate-600",
    );

  const weekSummary = (member: ScheduleMember) => {
    if (!member.weekday_minutes) return "—";
    const parts = ["1", "2", "3", "4", "5", "6", "7"]
      .filter((day) => (member.weekday_minutes?.[day] ?? 0) > 0)
      .map(
        (day) =>
          `${t(`schedule.weekdays.${day}`)} ${formatMinutes(member.weekday_minutes?.[day] ?? 0)}`,
      );
    return parts.length > 0 ? parts.join(" · ") : formatMinutes(0);
  };

  const canManage = schedules?.can_manage ?? leave?.can_manage ?? false;
  const members = schedules?.members ?? [];
  const records = leave?.rows ?? [];
  const holidayRows = holidays?.rows ?? [];

  const recordActions = (record: LeaveRecord) => {
    const items = [];
    if (record.can_confirm) {
      items.push({
        label: t("actions.confirm"),
        icon: "check",
        onClick: async () => {
          await confirmLeaveRecord(record.id);
          load();
        },
      });
      items.push({
        label: t("actions.reject"),
        icon: "x",
        danger: true,
        onClick: async () => {
          const ok = await confirmAction(t("records.rejectConfirm"), {
            confirmLabel: t("actions.reject"),
          });
          if (!ok) return;
          await rejectLeaveRecord(record.id);
          load();
        },
      });
    }
    if (record.can_edit) {
      items.push({
        label: t("actions.edit"),
        icon: "pencil",
        onClick: () => setRecordDialog({ record }),
      });
    }
    if (record.can_cancel) {
      items.push({
        label: t("actions.cancel"),
        icon: "trash-2",
        danger: true,
        onClick: async () => {
          const ok = await confirmAction(t("records.cancelConfirm"), {
            confirmLabel: t("actions.cancel"),
          });
          if (!ok) return;
          await cancelLeaveRecord(record.id);
          load();
        },
      });
    }
    return items;
  };

  const holidayActions = (holiday: Holiday) => {
    if (!canManage) return [];
    return [
      {
        label: t("actions.edit"),
        icon: "pencil",
        onClick: () => setHolidayDialog({ holiday }),
      },
      holiday.status === "active"
        ? {
            label: t("actions.cancel"),
            icon: "trash-2",
            danger: true,
            onClick: async () => {
              const ok = await confirmAction(t("holidays.cancelConfirm"), {
                confirmLabel: t("actions.cancel"),
              });
              if (!ok) return;
              await cancelHoliday(holiday.id);
              load();
            },
          }
        : {
            label: t("actions.reactivate"),
            icon: "rotate-ccw",
            onClick: async () => {
              await reactivateHoliday(holiday.id);
              load();
            },
          },
    ];
  };

  const memberActions = (member: ScheduleMember) => {
    if (!canManage) return [];
    const items = [
      {
        label: t("actions.editOverride"),
        icon: "pencil",
        onClick: () => setScheduleDialog({ target: member }),
      },
    ];
    if (member.has_override) {
      items.push({
        label: t("actions.removeOverride"),
        icon: "rotate-ccw",
        onClick: async () => {
          const ok = await confirmAction(
            t("schedule.removeOverrideConfirm", { name: member.name }),
            { confirmLabel: t("actions.removeOverride") },
          );
          if (!ok) return;
          await deleteMemberSchedule(member.membership_id);
          load();
        },
      });
    }
    return items;
  };

  const memberCell = (member: ScheduleMember) => (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar
        name={member.name}
        seed={member.user_id}
        userId={member.user_id}
        surface="app"
        className="h-9 w-9 shrink-0 text-xs"
      />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium leading-snug">
          {member.name}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {member.roles.map((role) => teams(`roles.${role}`)).join(" · ") ||
            member.email}
        </span>
      </span>
    </span>
  );

  const stats: Array<[string, string, string]> = [
    ["clock", t("stats.pending"), String(leave?.pending_count ?? 0)],
    [
      "check-square",
      t("stats.confirmedLeave"),
      String(records.filter((r) => r.status === "confirmed").length),
    ],
    [
      "flag",
      t("stats.holidays"),
      String(holidayRows.filter((h) => h.status === "active").length),
    ],
    [
      "alert-triangle",
      t("stats.missingSchedule"),
      String(members.filter((m) => m.source === "missing").length),
    ],
  ];

  return (
    <div className="space-y-6">
      {header}

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-medium underline">
            {t("actions.retry")}
          </button>
        </div>
      ) : null}

      {loading && !leave ? (
        <PageSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {stats.map(([icon, label, value]) => (
              <div
                key={label}
                className="flex min-w-0 items-center gap-3 rounded-card bg-card px-4 py-3 shadow-soft"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                  <Icon name={icon} className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs text-muted-foreground">
                    {label}
                  </span>
                  <span className="block text-lg font-semibold tabular-nums">
                    {value}
                  </span>
                </span>
              </div>
            ))}
          </div>

          {/* Work schedules */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{t("schedule.title")}</h2>
              {canManage ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduleDialog({ target: "agency" })}
                    className="inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-accent"
                  >
                    <Icon name="pencil" className="h-4 w-4" />
                    {t("actions.editAgencySchedule")}
                  </button>
                  {schedules?.agency_schedule ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmAction(
                          t("schedule.removeAgencyConfirm"),
                          { confirmLabel: t("actions.removeAgencySchedule") },
                        );
                        if (!ok) return;
                        await deleteAgencySchedule();
                        load();
                      }}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                    >
                      <Icon name="trash-2" className="h-4 w-4" />
                      {t("actions.removeAgencySchedule")}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="rounded-card bg-card p-4 shadow-soft">
              <p className="text-sm">
                <span className="font-medium">{t("schedule.agencyDefault")}: </span>
                {schedules?.agency_schedule ? (
                  <span className="tabular-nums">
                    {t("schedule.perWeek", {
                      duration: formatMinutes(
                        schedules.agency_schedule.weekly_minutes,
                      ),
                    })}
                  </span>
                ) : (
                  <span className="text-red-700">{t("schedule.agencyMissing")}</span>
                )}
              </p>
            </div>
            {members.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-card/50 p-6 text-center text-sm text-muted-foreground">
                {t("schedule.empty")}
              </p>
            ) : (
              <>
                <div className="hidden lg:block">
                  <DataTable
                    columns={[
                      {
                        key: "member",
                        header: t("records.member"),
                        width: "w-[28%]",
                        render: memberCell,
                      },
                      {
                        key: "source",
                        header: t("schedule.title"),
                        width: "w-[18%]",
                        render: (m: ScheduleMember) => sourceChip(m),
                      },
                      {
                        key: "week",
                        header: t("schedule.hoursPerDay"),
                        width: "w-[34%]",
                        render: (m: ScheduleMember) => (
                          <span className="text-sm tabular-nums">{weekSummary(m)}</span>
                        ),
                      },
                      {
                        key: "weekly",
                        header: t("schedule.perWeek", { duration: "" }).trim(),
                        width: "w-[12%]",
                        cellClassName: "tabular-nums",
                        render: (m: ScheduleMember) =>
                          m.weekly_minutes === null
                            ? "—"
                            : formatMinutes(m.weekly_minutes),
                      },
                      {
                        key: "actions",
                        header: "",
                        width: "w-[8%]",
                        render: (m: ScheduleMember) =>
                          memberActions(m).length > 0 ? (
                            <ActionMenu items={memberActions(m)} />
                          ) : null,
                      },
                    ]}
                    rows={members}
                    rowKey={(m) => m.membership_id}
                  />
                </div>
                <div className="space-y-3 lg:hidden">
                  {members.map((member) => (
                    <div
                      key={member.membership_id}
                      className="min-w-0 rounded-card bg-card p-4 shadow-soft"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        {memberCell(member)}
                        {memberActions(member).length > 0 ? (
                          <ActionMenu items={memberActions(member)} />
                        ) : null}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {sourceChip(member)}
                        <span className="text-sm font-semibold tabular-nums">
                          {member.weekly_minutes === null
                            ? "—"
                            : t("schedule.perWeek", {
                                duration: formatMinutes(member.weekly_minutes),
                              })}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                        {weekSummary(member)}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Holidays */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{t("holidays.title")}</h2>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => setHolidayDialog({ holiday: null })}
                  className="inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-accent"
                >
                  <Icon name="plus" className="h-4 w-4" />
                  {t("actions.addHoliday")}
                </button>
              ) : null}
            </div>
            {holidayRows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-card/50 p-6 text-center text-sm text-muted-foreground">
                {t("holidays.empty")}
              </p>
            ) : (
              <>
                <div className="hidden lg:block">
                  <DataTable
                    columns={[
                      {
                        key: "name",
                        header: t("holidays.name"),
                        width: "w-[34%]",
                        render: (h: Holiday) => (
                          <span className="block truncate text-sm font-medium">
                            {h.name}
                          </span>
                        ),
                      },
                      {
                        key: "dates",
                        header: t("holidays.dates"),
                        width: "w-[28%]",
                        cellClassName: "tabular-nums",
                        render: (h: Holiday) => dateRange(h.starts_on, h.ends_on),
                      },
                      {
                        key: "perDay",
                        header: t("holidays.perDay"),
                        width: "w-[18%]",
                        render: (h: Holiday) => perDay(h.minutes_per_day),
                      },
                      {
                        key: "status",
                        header: t("records.statusLabel"),
                        width: "w-[12%]",
                        render: (h: Holiday) =>
                          chip(
                            t(`holidays.status.${h.status}`),
                            h.status === "active"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600",
                          ),
                      },
                      {
                        key: "actions",
                        header: "",
                        width: "w-[8%]",
                        render: (h: Holiday) =>
                          holidayActions(h).length > 0 ? (
                            <ActionMenu items={holidayActions(h)} />
                          ) : null,
                      },
                    ]}
                    rows={holidayRows}
                    rowKey={(h) => h.id}
                  />
                </div>
                <div className="space-y-3 lg:hidden">
                  {holidayRows.map((holiday) => (
                    <div
                      key={holiday.id}
                      className="min-w-0 rounded-card bg-card p-4 shadow-soft"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">
                            {holiday.name}
                          </span>
                          <span className="block text-xs text-muted-foreground tabular-nums">
                            {dateRange(holiday.starts_on, holiday.ends_on)} ·{" "}
                            {perDay(holiday.minutes_per_day)}
                          </span>
                        </span>
                        {holidayActions(holiday).length > 0 ? (
                          <ActionMenu items={holidayActions(holiday)} />
                        ) : null}
                      </div>
                      <div className="mt-2">
                        {chip(
                          t(`holidays.status.${holiday.status}`),
                          holiday.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600",
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Leave records */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold">{t("records.title")}</h2>
            <div className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-soft sm:flex-row sm:flex-wrap">
              <div className="min-w-0 flex-1 sm:max-w-52">
                <label htmlFor="leave-filter-status" className="mb-1 block text-sm font-medium">
                  {t("records.statusLabel")}
                </label>
                <Select
                  id="leave-filter-status"
                  value={params.status ?? "all"}
                  onValueChange={(v) => setParams({ ...params, status: v })}
                  ariaLabel={t("records.statusLabel")}
                  options={[
                    { value: "all", label: t("records.status.all") },
                    ...(["pending", "confirmed", "rejected", "cancelled"] as const).map(
                      (status) => ({
                        value: status,
                        label: t(`records.status.${status}`),
                      }),
                    ),
                  ]}
                />
              </div>
              <div className="min-w-0 flex-1 sm:max-w-52">
                <label htmlFor="leave-filter-type" className="mb-1 block text-sm font-medium">
                  {t("records.type")}
                </label>
                <Select
                  id="leave-filter-type"
                  value={params.type ?? ""}
                  onValueChange={(v) =>
                    setParams({ ...params, type: v || undefined })
                  }
                  ariaLabel={t("records.type")}
                  options={[
                    { value: "", label: t("records.filterTypeAll") },
                    ...LEAVE_TYPES.map((type) => ({
                      value: type,
                      label: t(`records.types.${type}`),
                    })),
                  ]}
                />
              </div>
            </div>
            {records.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-card/50 p-6 text-center text-sm text-muted-foreground">
                {t("records.empty")}
              </p>
            ) : (
              <>
                <div className="hidden lg:block">
                  <DataTable
                    columns={[
                      {
                        key: "member",
                        header: t("records.member"),
                        width: "w-[22%]",
                        render: (r: LeaveRecord) => (
                          <span className="block truncate text-sm font-medium">
                            {r.member_name ?? "—"}
                          </span>
                        ),
                      },
                      {
                        key: "type",
                        header: t("records.type"),
                        width: "w-[18%]",
                        render: (r: LeaveRecord) => t(`records.types.${r.type}`),
                      },
                      {
                        key: "dates",
                        header: t("records.dates"),
                        width: "w-[26%]",
                        cellClassName: "tabular-nums",
                        render: (r: LeaveRecord) => (
                          <span>
                            {dateRange(r.starts_on, r.ends_on)}
                            <span className="block text-xs text-muted-foreground">
                              {perDay(r.minutes_per_day)}
                              {r.notes ? ` · ${r.notes}` : ""}
                            </span>
                          </span>
                        ),
                      },
                      {
                        key: "status",
                        header: t("records.statusLabel"),
                        width: "w-[26%]",
                        render: (r: LeaveRecord) => (
                          <span>
                            {leaveStatusChip(r)}
                            {r.confirmed_by_name ? (
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {t("records.confirmedBy", {
                                  name: r.confirmed_by_name,
                                })}
                              </span>
                            ) : null}
                          </span>
                        ),
                      },
                      {
                        key: "actions",
                        header: "",
                        width: "w-[8%]",
                        render: (r: LeaveRecord) =>
                          recordActions(r).length > 0 ? (
                            <ActionMenu items={recordActions(r)} />
                          ) : null,
                      },
                    ]}
                    rows={records}
                    rowKey={(r) => r.id}
                  />
                </div>
                <div className="space-y-3 lg:hidden">
                  {records.map((record) => (
                    <div
                      key={record.id}
                      className="min-w-0 rounded-card bg-card p-4 shadow-soft"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">
                            {record.member_name ?? "—"} ·{" "}
                            {t(`records.types.${record.type}`)}
                          </span>
                          <span className="block text-xs text-muted-foreground tabular-nums">
                            {dateRange(record.starts_on, record.ends_on)} ·{" "}
                            {perDay(record.minutes_per_day)}
                          </span>
                          {record.notes ? (
                            <span className="mt-1 block truncate text-xs text-muted-foreground">
                              {record.notes}
                            </span>
                          ) : null}
                        </span>
                        {recordActions(record).length > 0 ? (
                          <ActionMenu items={recordActions(record)} />
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {leaveStatusChip(record)}
                        {record.confirmed_by_name ? (
                          <span className="text-xs text-muted-foreground">
                            {t("records.confirmedBy", {
                              name: record.confirmed_by_name,
                            })}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      )}

      {recordDialog ? (
        <LeaveRecordDialog
          record={recordDialog.record}
          members={members}
          canManage={canManage}
          ownMembershipId={leave?.own_membership_id ?? 0}
          onClose={() => setRecordDialog(null)}
          onSaved={load}
        />
      ) : null}
      {holidayDialog ? (
        <HolidayDialog
          holiday={holidayDialog.holiday}
          onClose={() => setHolidayDialog(null)}
          onSaved={load}
        />
      ) : null}
      {scheduleDialog ? (
        <ScheduleDialog
          target={scheduleDialog.target}
          initial={
            scheduleDialog.target === "agency"
              ? (schedules?.agency_schedule?.weekday_minutes ?? null)
              : scheduleDialog.target.weekday_minutes
          }
          onClose={() => setScheduleDialog(null)}
          onSaved={load}
        />
      ) : null}
    </div>
  );
}

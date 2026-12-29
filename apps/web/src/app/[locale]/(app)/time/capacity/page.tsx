"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { HelpHint } from "@/components/ui/HelpHint";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import {
  effectiveCapacityStatus,
  formatMinutes,
  getWeeklyCapacity,
  shiftWeek,
} from "@/lib/time/api";
import type { CapacityResponse, CapacityRow, CapacityStatus } from "@/lib/time/types";

/**
 * Weekly capacity (FE-048, DEC-041 RC-2; Lat 4 BI-104 real
 * capacity): scheduled hours minus holidays and confirmed leave
 * plus make-up work, against logged + remaining estimate.
 * Missing schedule reads incomplete (unknown), never zero.
 * Scope (own row vs whole team) comes from the API.
 */
export default function CapacityPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Time");
  const teams = useTranslations("Teams");

  const [data, setData] = useState<CapacityResponse | null>(null);
  const [weekAnchor, setWeekAnchor] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getWeeklyCapacity(weekAnchor);
      setData(res);
      setHasLoaded(true);
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("capacity.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [weekAnchor, t]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);

  if (isLoading || !session) {
    // FIX-096 static frame: title, description, week navigation
    // and stat labels render immediately (disabled); week range,
    // stat values and rows are skeletons in place.
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{t("capacity.title")}</h1>
              <HelpHint topic="capacity" />
            </div>
            <p className="text-sm text-muted-foreground">{t("capacity.subtitle")}</p>
            <Skeleton className="mt-1 h-5 w-56 max-w-full" />
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <button type="button" disabled className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-white px-3 py-2 text-sm font-medium opacity-50 sm:flex-none">
              <Icon name="chevron-left" className="h-4 w-4" />
              {t("capacity.prevWeek")}
            </button>
            <button type="button" disabled className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-white px-3 py-2 text-sm font-medium opacity-50 sm:flex-none">
              {t("capacity.thisWeek")}
            </button>
            <button type="button" disabled className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-white px-3 py-2 text-sm font-medium opacity-50 sm:flex-none">
              {t("capacity.nextWeek")}
              <Icon name="chevron-left" className="h-4 w-4 rotate-180" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {([
            ["users", t("capacity.stats.members")],
            ["clock", t("capacity.stats.logged")],
            ["alert-triangle", t("capacity.stats.overloaded")],
            ["clock", t("capacity.stats.pending")],
          ] as const).map(([icon, label]) => (
            <div key={label} className="flex items-center gap-3 rounded-card bg-card px-4 py-3 text-card-foreground shadow-soft">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                <Icon name={icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs text-muted-foreground">{label}</span>
                <Skeleton className="mt-0.5 h-7 w-16" />
              </span>
            </div>
          ))}
        </div>
        <div className="min-h-[320px]">
          <div className="hidden lg:block">
            <DataTableSkeleton columns={["w-[24%]", "w-[12%]", "w-[14%]", "w-[14%]", "w-[22%]", "w-[14%]"]} />
          </div>
          <div className="space-y-3 lg:hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} aria-hidden className="rounded-card bg-card p-4 shadow-soft">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                  <Skeleton className="h-8 w-16" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const fmtDay = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const moveWeek = (weeks: number) => {
    const base = weekAnchor ?? data?.week.start;
    if (!base) return;
    setWeekAnchor(shiftWeek(base, weeks));
  };

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{t("capacity.title")}</h1>
          <HelpHint topic="capacity" />
        </div>
        <p className="text-sm text-muted-foreground">{t("capacity.subtitle")}</p>
        {data && (
          <p className="mt-1 text-sm font-medium tabular-nums">
            {t("capacity.weekRange", {
              start: fmtDay(data.week.start),
              end: fmtDay(data.week.end),
            })}
          </p>
        )}
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
        <button
          type="button"
          onClick={() => moveWeek(-1)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-white px-3 py-2 text-sm font-medium sm:flex-none"
        >
          <Icon name="chevron-left" className="h-4 w-4" />
          {t("capacity.prevWeek")}
        </button>
        <button
          type="button"
          onClick={() => setWeekAnchor(undefined)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-white px-3 py-2 text-sm font-medium sm:flex-none"
        >
          {t("capacity.thisWeek")}
        </button>
        <button
          type="button"
          onClick={() => moveWeek(1)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-white px-3 py-2 text-sm font-medium sm:flex-none"
        >
          {t("capacity.nextWeek")}
          <Icon name="chevron-left" className="h-4 w-4 rotate-180" />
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

  const statusChip = (status: CapacityStatus) => {
    const cls =
      status === "overloaded" || status === "unknown"
        ? "bg-red-50 text-red-700"
        : status === "busy"
          ? "bg-amber-50 text-amber-700"
          : "bg-emerald-50 text-emerald-700";
    return (
      <span
        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}
      >
        {t(`capacity.status.${status}`)}
      </span>
    );
  };

  const utilization = (r: CapacityRow) => {
    const pct = r.utilization_percent;
    const barPct = pct === null ? (r.committed_minutes > 0 ? 100 : 0) : Math.min(pct, 100);
    const status = effectiveCapacityStatus(r);
    const barCls =
      status === "overloaded"
        ? "bg-red-500"
        : status === "busy"
          ? "bg-amber-500"
          : "bg-emerald-500";
    return (
      <span className="block min-w-0">
        <span className="flex items-center gap-2">
          <span
            className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={pct ?? undefined}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span className={`block h-full rounded-full ${barCls}`} style={{ width: `${barPct}%` }} />
          </span>
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {pct === null ? "—" : `${pct}%`}
          </span>
        </span>
        <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
          {r.weekly_capacity_minutes === null
            ? t("capacity.incomplete")
            : t("capacity.committedOf", {
                committed: formatMinutes(r.committed_minutes),
                capacity: formatMinutes(r.weekly_capacity_minutes),
              })}
        </span>
        {r.scheduled_minutes !== null ? (
          <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
            {t("capacity.breakdown", {
              scheduled: formatMinutes(r.scheduled_minutes),
              deducted: formatMinutes(
                (r.holiday_minutes ?? 0) + (r.leave_minutes ?? 0),
              ),
              makeup: formatMinutes(r.makeup_minutes ?? 0),
            })}
          </span>
        ) : null}
        {r.has_pending_leave && r.pending_leave_minutes !== null ? (
          <span className="mt-0.5 block text-xs font-medium text-amber-700 tabular-nums">
            {t("capacity.pendingLeave", {
              duration: formatMinutes(r.pending_leave_minutes),
            })}
          </span>
        ) : null}
      </span>
    );
  };

  const memberCell = (r: CapacityRow) => (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={r.name} seed={r.user_id} userId={r.user_id} surface="app" className="h-9 w-9 shrink-0 text-xs" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium leading-snug text-foreground">{r.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {r.roles.map((role) => teams(`roles.${role}`)).join(" · ") || r.email}
        </span>
      </span>
    </span>
  );

  const rows = data?.data ?? [];
  const overloadedCount = rows.filter((r) => effectiveCapacityStatus(r) === "overloaded").length;

  return (
    <div className="space-y-6">
      {header}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 font-medium underline"
          >
            <Icon name="refresh" className="h-4 w-4" />
            {t("actions.retry")}
          </button>
        </div>
      )}

      {hasLoaded && rows.length > 0 && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {(
            [
              ["users", t("capacity.stats.members"), String(rows.length)],
              [
                "clock",
                t("capacity.stats.logged"),
                formatMinutes(rows.reduce((sum, r) => sum + r.logged_minutes, 0)),
              ],
              [
                "alert-triangle",
                t("capacity.stats.overloaded"),
                String(overloadedCount),
              ],
              [
                "clock",
                t("capacity.stats.pending"),
                String(
                  rows.reduce((sum, r) => sum + r.pending_leave_records, 0),
                ),
              ],
            ] as const
          ).map(([icon, label, value]) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-card bg-card px-4 py-3 text-card-foreground shadow-soft"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                <Icon name={icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs text-muted-foreground">{label}</span>
                <span className="block text-lg font-semibold tabular-nums">{value}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="min-h-[320px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton
                  columns={["w-[24%]", "w-[12%]", "w-[14%]", "w-[14%]", "w-[22%]", "w-[14%]"]}
                />
              </div>
              <div className="space-y-3 lg:hidden">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} aria-hidden className="rounded-card bg-card p-4 shadow-soft">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="h-3 w-2/3" />
                      </div>
                      <Skeleton className="h-8 w-16" />
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="min-h-[240px]" />
          )
        ) : rows.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="users" className="h-8 w-8 text-muted-foreground" />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("capacity.empty.title")}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("capacity.empty.description")}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block">
              <DataTable
                columns={[
                  {
                    key: "member",
                    header: t("fields.member"),
                    width: "w-[24%]",
                    render: memberCell,
                  },
                  {
                    key: "capacity",
                    header: t("capacity.fields.realCapacity"),
                    width: "w-[12%]",
                    cellClassName: "tabular-nums",
                    render: (r) =>
                      r.weekly_capacity_minutes === null
                        ? "—"
                        : formatMinutes(r.weekly_capacity_minutes),
                  },
                  {
                    key: "logged",
                    header: t("capacity.fields.logged"),
                    width: "w-[14%]",
                    cellClassName: "tabular-nums",
                    render: (r) => formatMinutes(r.logged_minutes),
                  },
                  {
                    key: "remaining",
                    header: t("capacity.fields.remaining"),
                    width: "w-[14%]",
                    cellClassName: "tabular-nums",
                    render: (r) => formatMinutes(r.remaining_estimate_minutes),
                  },
                  {
                    key: "utilization",
                    header: t("capacity.fields.utilization"),
                    width: "w-[22%]",
                    render: utilization,
                  },
                  {
                    key: "status",
                    header: t("fields.status"),
                    width: "w-[14%]",
                    render: (r) => statusChip(effectiveCapacityStatus(r)),
                  },
                ]}
                rows={rows}
                rowKey={(r) => r.membership_id}
              />
            </div>
            <div className="space-y-3 lg:hidden">
              {rows.map((r) => (
                <div
                  key={r.membership_id}
                  className="min-w-0 rounded-card bg-card p-4 text-card-foreground shadow-soft"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    {memberCell(r)}
                    <span className="shrink-0">{statusChip(effectiveCapacityStatus(r))}</span>
                  </div>
                  <div className="mt-3">{utilization(r)}</div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    {(
                      [
                        [t("capacity.fields.scheduled"), r.scheduled_minutes],
                        [
                          t("capacity.fields.holidayLeave"),
                          r.holiday_minutes === null && r.leave_minutes === null
                            ? null
                            : (r.holiday_minutes ?? 0) + (r.leave_minutes ?? 0),
                        ],
                        [t("capacity.fields.makeup"), r.makeup_minutes],
                        [t("capacity.fields.realCapacity"), r.weekly_capacity_minutes],
                        [t("capacity.fields.logged"), r.logged_minutes],
                        [t("capacity.fields.remaining"), r.remaining_estimate_minutes],
                      ] as const
                    ).map(([label, minutes]) => (
                      <div key={label} className="min-w-0 rounded-lg bg-muted/40 px-2 py-2">
                        <dt className="truncate text-[11px] text-muted-foreground">{label}</dt>
                        <dd className="text-sm font-semibold tabular-nums">
                          {minutes === null ? "—" : formatMinutes(minutes)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

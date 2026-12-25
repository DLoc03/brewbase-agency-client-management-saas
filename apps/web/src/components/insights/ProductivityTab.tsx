"use client";

/**
 * FE-066 BI-2b — Productivity & Capacity tab (DEC-044, contract
 * section 6; Lat 4 BI-104 real capacity). Capacity utilization
 * and billable ratio sit side by
 * side as two different questions, never one score; people default
 * to name order with no ranking or judgement colours. Unbilled money
 * renders only when the backend sent it (Owner-only); Team Member
 * sees their own row because the backend pins the scope.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Avatar } from "@/components/ui/Avatar";
import { Select } from "@/components/ui/Select";
import { isForbiddenError } from "@/components/ui/Forbidden";
import { Skeleton, SkeletonTabBody } from "@/components/ui/Skeleton";
import { formatMoney } from "@/lib/currency";
import {
  formatDeltaPercent,
  formatMinutes,
  formatPercent,
  getProductivityDrillCapacity,
  getProductivityDrillEntries,
  getProductivityDrillTasks,
  getProductivityPeople,
  getProductivityTeams,
  getProductivityTrend,
  getProductivityUnbilled,
  productivityExportUrl,
  type BiPeriodParams,
  type ProductivityParams,
} from "@/lib/bi/api";
import type {
  CommittedWeek,
  ProductivityDrillCapacityRow,
  ProductivityDrillEntry,
  ProductivityDrillTask,
  ProductivityPeople,
  ProductivityPersonRow,
  ProductivityTeams,
  ProductivityTrend,
  ProductivityUnbilled,
} from "@/lib/bi/types";
import { listTeams } from "@/lib/team/api";
import { listClients, listProjects } from "@/lib/projects/api";

type T = ReturnType<typeof useTranslations>;
type View = "people" | "teams" | "trend" | "unbilled";
type Drill =
  | { kind: "entries"; title: string; params: ProductivityParams & { unbilled?: boolean } }
  | { kind: "tasks"; title: string; userId: number }
  | { kind: "capacity"; title: string; params: ProductivityParams };

function money(value: string | undefined, currency: string, locale: string) {
  return value === undefined ? "—" : (formatMoney(value, currency, locale) ?? "—");
}

function pct(value: number | null, locale: string) {
  return formatPercent(value, locale) ?? "—";
}

function useData<TData>(
  loader: () => Promise<TData>,
  deps: unknown[],
  onForbidden: () => void,
  t: T,
) {
  const [data, setData] = useState<TData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await loader());
    } catch (e) {
      if (isForbiddenError(e)) {
        onForbidden();
        return;
      }
      setError(t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    load();
  }, [load]);
  return { data, loading: loading && !data, error };
}

function Loading({ loading }: { loading: boolean }) {
  if (!loading) return null;
  return <SkeletonTabBody />;
}

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5">
      <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
      {sub ? <div className="mt-1.5 flex flex-wrap items-center gap-2">{sub}</div> : null}
    </div>
  );
}

function Delta({ value, locale, t }: { value: number | null; locale: string; t: T }) {
  const formatted = formatDeltaPercent(value, locale);
  if (!formatted)
    return <span className="text-xs text-muted-foreground">{t("period.noDelta")}</span>;
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {formatted} {t("period.vsPrevious")}
    </span>
  );
}

function ExportLink({ href, t }: { href: string; t: T }) {
  return (
    <a
      href={href}
      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
    >
      <Icon name="download" className="h-4 w-4" />
      {t("exportCsv")}
    </a>
  );
}

const STATUS_CLASS: Record<CommittedWeek["status"], string> = {
  available: "bg-emerald-50 text-emerald-700",
  busy: "bg-amber-50 text-amber-700",
  overloaded: "bg-red-50 text-red-700",
  unknown: "bg-red-50 text-red-700",
};

/** Lat 4 breakdown line: scheduled − holiday/leave + make-up. */
function capacityBreakdown(
  t: T,
  figure: {
    scheduled_minutes: number | null;
    holiday_minutes: number | null;
    leave_minutes: number | null;
    makeup_minutes: number | null;
    capacity_complete: boolean;
  },
): string | null {
  if (!figure.capacity_complete) return t("productivity.metrics.capacityIncomplete");
  if (figure.scheduled_minutes === null) return null;
  return t("productivity.metrics.capacityBreakdown", {
    scheduled: formatMinutes(figure.scheduled_minutes),
    deducted: formatMinutes(
      (figure.holiday_minutes ?? 0) + (figure.leave_minutes ?? 0),
    ),
    makeup: formatMinutes(figure.makeup_minutes ?? 0),
  });
}

function CommittedChip({
  week,
  locale,
  t,
}: {
  week: CommittedWeek;
  locale: string;
  t: T;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[week.status]}`}
    >
      {t(`productivity.status.${week.status}`)} · {pct(week.utilization_percent, locale)}
    </span>
  );
}

const TH =
  "truncate whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";

export function ProductivityTab({
  period,
  currency,
  locale,
  t,
  onForbidden,
}: {
  period: BiPeriodParams;
  currency: string;
  locale: string;
  t: T;
  onForbidden: () => void;
}) {
  const [view, setView] = useState<View>("people");
  const [teamId, setTeamId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [clientId, setClientId] = useState("");
  const [granularity, setGranularity] = useState<"week" | "month">("week");
  const [drill, setDrill] = useState<Drill | null>(null);
  const [options, setOptions] = useState<{
    teams: Array<{ id: number; name: string }>;
    projects: Array<{ id: number; name: string }>;
    clients: Array<{ id: number; name: string }>;
  }>({ teams: [], projects: [], clients: [] });

  useEffect(() => {
    // Filter options are best-effort: a role without directory access
    // simply gets no filter choices, the tab itself still works.
    Promise.allSettled([listTeams(), listProjects({ per_page: 100 }), listClients()]).then(
      ([teams, projects, clients]) =>
        setOptions({
          teams: teams.status === "fulfilled" ? teams.value : [],
          projects: projects.status === "fulfilled" ? projects.value : [],
          clients: clients.status === "fulfilled" ? clients.value : [],
        }),
    );
  }, []);

  const filters: ProductivityParams = {
    ...period,
    team_id: teamId ? Number(teamId) : undefined,
    project_id: projectId ? Number(projectId) : undefined,
    client_id: clientId ? Number(clientId) : undefined,
  };
  const filterDeps = [period.from, period.to, teamId, projectId, clientId];
  const sliced = Boolean(projectId || clientId);

  const people = useData<ProductivityPeople>(
    () => getProductivityPeople(filters),
    filterDeps,
    onForbidden,
    t,
  );
  const teams = useData<ProductivityTeams>(
    () => getProductivityTeams(filters),
    filterDeps,
    onForbidden,
    t,
  );
  const trend = useData<ProductivityTrend>(
    () => getProductivityTrend({ ...filters, granularity }),
    [...filterDeps, granularity],
    onForbidden,
    t,
  );
  const unbilled = useData<ProductivityUnbilled>(
    () => getProductivityUnbilled(filters),
    filterDeps,
    onForbidden,
    t,
  );

  const personMenu = (row: ProductivityPersonRow) => [
    {
      label: t("productivity.drillEntries"),
      icon: "clock",
      onClick: () =>
        setDrill({
          kind: "entries",
          title: `${t("productivity.drillEntries")} · ${row.name}`,
          params: { ...filters, user_id: row.user_id },
        }),
    },
    {
      label: t("productivity.drillCommitted"),
      icon: "check-square",
      onClick: () =>
        setDrill({
          kind: "tasks",
          title: `${t("productivity.drillCommitted")} · ${row.name}`,
          userId: row.user_id,
        }),
    },
    {
      label: t("productivity.drillCapacity"),
      icon: "flag",
      onClick: () =>
        setDrill({
          kind: "capacity",
          title: `${t("productivity.drillCapacity")} · ${row.name}`,
          params: { ...filters, user_id: row.user_id },
        }),
    },
    {
      label: t("productivity.drillUnbilled"),
      icon: "receipt",
      onClick: () =>
        setDrill({
          kind: "entries",
          title: `${t("productivity.drillUnbilled")} · ${row.name}`,
          params: { user_id: row.user_id, unbilled: true },
        }),
    },
  ];

  const filterSelect = (
    label: string,
    value: string,
    set: (v: string) => void,
    items: Array<{ id: number; name: string }>,
  ) =>
    items.length > 0 ? (
      <div className="min-w-0 flex-1 sm:max-w-52">
        <label className="mb-1 block text-sm font-medium">{label}</label>
        <Select
          value={value}
          onValueChange={set}
          ariaLabel={label}
          options={[
            { value: "", label: t("productivity.allFilter") },
            ...items.map((i) => ({ value: String(i.id), label: i.name })),
          ]}
        />
      </div>
    ) : null;

  const exportKind = view;
  const active =
    view === "people" ? people : view === "teams" ? teams : view === "trend" ? trend : unbilled;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        {filterSelect(t("productivity.filterTeam"), teamId, setTeamId, options.teams)}
        {filterSelect(t("productivity.filterProject"), projectId, setProjectId, options.projects)}
        {filterSelect(t("productivity.filterClient"), clientId, setClientId, options.clients)}
        <div className="sm:ml-auto">
          <ExportLink
            t={t}
            href={productivityExportUrl(exportKind, { ...filters, granularity, locale })}
          />
        </div>
      </div>
      {sliced ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("productivity.slicedNote")}
        </p>
      ) : null}

      <div
        role="tablist"
        aria-label={t("tabs.productivity")}
        className="flex flex-wrap gap-2"
      >
        {(["people", "teams", "trend", "unbilled"] as View[]).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors motion-reduce:transition-none ${
              view === v
                ? "bg-primary text-primary-foreground"
                : "bg-white text-muted-foreground shadow-soft hover:text-foreground"
            }`}
          >
            {t(`productivity.views.${v}`)}
          </button>
        ))}
      </div>

      {active.error ? (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {active.error}
        </div>
      ) : null}
      <Loading loading={active.loading} />

      {view === "people" && people.data ? (
        <PeopleView
          data={people.data}
          currency={currency}
          locale={locale}
          t={t}
          menu={personMenu}
        />
      ) : null}
      {view === "teams" && teams.data ? (
        <TeamsView data={teams.data} currency={currency} locale={locale} t={t} />
      ) : null}
      {view === "trend" && trend.data ? (
        <TrendView
          data={trend.data}
          locale={locale}
          t={t}
          granularity={granularity}
          setGranularity={setGranularity}
        />
      ) : null}
      {view === "unbilled" && unbilled.data ? (
        <UnbilledView
          data={unbilled.data}
          currency={currency}
          locale={locale}
          t={t}
          onProject={(row) =>
            setDrill({
              kind: "entries",
              title: `${t("productivity.drillUnbilled")} · ${row.project_name ?? ""}`,
              params: { project_id: row.project_id, unbilled: true },
            })
          }
        />
      ) : null}

      {drill ? (
        <ProductivityDrillDialog
          drill={drill}
          locale={locale}
          t={t}
          onClose={() => setDrill(null)}
        />
      ) : null}
    </div>
  );
}

function PeopleView({
  data,
  currency,
  locale,
  t,
  menu,
}: {
  data: ProductivityPeople;
  currency: string;
  locale: string;
  t: T;
  menu: (row: ProductivityPersonRow) => Array<{
    label: string;
    icon: string;
    onClick: () => void;
  }>;
}) {
  const totals = data.totals;
  const dq = data.data_quality;
  const qualityNotes: string[] = [];
  if (dq.missing_snapshot_minutes > 0)
    qualityNotes.push(
      t("productivity.quality.missingSnapshot", {
        duration: formatMinutes(dq.missing_snapshot_minutes),
        count: dq.missing_snapshot_entries,
      }),
    );
  if (dq.members_without_entries > 0)
    qualityNotes.push(
      t("productivity.quality.noEntries", { count: dq.members_without_entries }),
    );
  if (dq.zero_capacity_members > 0)
    qualityNotes.push(
      t("productivity.quality.zeroCapacity", { count: dq.zero_capacity_members }),
    );
  if (dq.open_tasks_missing_estimate > 0)
    qualityNotes.push(
      t("productivity.quality.missingEstimate", {
        count: dq.open_tasks_missing_estimate,
      }),
    );
  if (dq.internal_missing_snapshot_minutes > 0)
    qualityNotes.push(
      t("productivity.quality.internalMissingSnapshot", {
        duration: formatMinutes(dq.internal_missing_snapshot_minutes),
        count: dq.internal_missing_snapshot_entries,
      }),
    );
  if (dq.missing_schedule_members > 0)
    qualityNotes.push(
      t("productivity.quality.missingSchedule", {
        count: dq.missing_schedule_members,
      }),
    );
  if (dq.pending_leave_records > 0)
    qualityNotes.push(
      t("productivity.quality.pendingLeave", {
        count: dq.pending_leave_records,
        duration:
          dq.pending_leave_minutes === null
            ? "—"
            : formatMinutes(dq.pending_leave_minutes),
      }),
    );
  if (dq.entries_on_done_or_closed_minutes > 0)
    qualityNotes.push(
      t("productivity.quality.closedWork", {
        duration: formatMinutes(dq.entries_on_done_or_closed_minutes),
        count: dq.entries_on_done_or_closed_entries,
      }),
    );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat
          label={t("productivity.metrics.logged")}
          value={formatMinutes(totals.logged_minutes)}
          sub={<Delta value={data.delta_percent.logged_minutes} locale={locale} t={t} />}
        />
        <Stat
          label={t("productivity.metrics.billableRatio")}
          value={pct(totals.billable_ratio_percent, locale)}
          sub={
            <span className="text-xs text-muted-foreground">
              {t("productivity.metrics.billableSplit", {
                billable: formatMinutes(totals.project_billable_minutes),
                nonBillable: formatMinutes(totals.project_non_billable_minutes),
                internal: formatMinutes(totals.internal_minutes),
              })}
            </span>
          }
        />
        <Stat
          label={t("productivity.metrics.capacityUse")}
          value={pct(totals.capacity_utilization_percent, locale)}
          sub={
            <span className="text-xs text-muted-foreground">
              {totals.period_capacity_minutes !== null
                ? `${t("productivity.metrics.capacityOf", {
                    capacity: formatMinutes(totals.period_capacity_minutes),
                  })} · ${capacityBreakdown(t, totals) ?? ""}`
                : totals.capacity_complete
                  ? t("productivity.metrics.capacityHidden")
                  : t("productivity.metrics.capacityIncomplete")}
            </span>
          }
        />
        <Stat
          label={t("productivity.metrics.internal")}
          value={formatMinutes(totals.internal_minutes)}
          sub={
            totals.internal_cost !== undefined ? (
              <span className="text-xs text-muted-foreground">
                {t("productivity.metrics.internalCost", {
                  value: money(totals.internal_cost, currency, locale),
                })}
                {totals.internal_cost_complete === false &&
                totals.internal_missing_snapshot_minutes
                  ? ` · ${t("productivity.metrics.internalMissing", {
                      duration: formatMinutes(totals.internal_missing_snapshot_minutes),
                    })}`
                  : ""}
              </span>
            ) : undefined
          }
        />
        <Stat
          label={t("productivity.metrics.unbilled")}
          value={formatMinutes(totals.unbilled_minutes)}
          sub={
            totals.unbilled_estimated_value !== undefined ? (
              <span className="text-xs text-muted-foreground">
                {t("productivity.metrics.unbilledValue", {
                  value: money(totals.unbilled_estimated_value, currency, locale),
                })}
              </span>
            ) : undefined
          }
        />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t("period.previous", { from: data.previous_from, to: data.previous_to })} ·{" "}
        {t("productivity.contextNote")} {t("productivity.capacityNote")}
      </p>

      {data.rows.length === 0 ? (
        <div className="flex min-h-[160px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/60">
                  <th className={`${TH} w-[26%] text-left`}>{t("productivity.columns.member")}</th>
                  <th className={`${TH} w-[13%] text-right`}>{t("productivity.metrics.logged")}</th>
                  <th className={`${TH} w-[17%] text-right`}>{t("productivity.metrics.billableRatio")}</th>
                  <th className={`${TH} w-[15%] text-right`}>{t("productivity.metrics.capacityUse")}</th>
                  <th className={`${TH} w-[17%] text-right`}>{t("productivity.metrics.committedWeek")}</th>
                  <th className={`${TH} w-[8%] text-right`}>{t("productivity.metrics.unbilled")}</th>
                  <th className="w-[4%] px-2 py-3" aria-label={t("productivity.drillEntries")} />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((row) => (
                  <tr key={row.membership_id} className="hover:bg-slate-50/60">
                    <td className="min-w-0 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={row.name} userId={row.user_id} className="h-8 w-8 text-xs" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{row.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {t("productivity.openTasks", {
                              open: row.open_tasks,
                              overdue: row.overdue_tasks,
                            })}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatMinutes(row.logged_minutes)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {pct(row.billable_ratio_percent, locale)}
                      <span className="block text-xs text-muted-foreground">
                        {formatMinutes(row.project_billable_minutes)} /{" "}
                        {formatMinutes(row.project_non_billable_minutes)} /{" "}
                        {formatMinutes(row.internal_minutes)}
                      </span>
                      {row.internal_cost !== undefined ? (
                        <span className="block text-xs text-muted-foreground">
                          {t("productivity.metrics.internalCost", {
                            value: money(row.internal_cost, currency, locale),
                          })}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {pct(row.capacity_utilization_percent, locale)}
                      {row.period_capacity_minutes !== null ? (
                        <span className="block text-xs text-muted-foreground">
                          {t("productivity.metrics.capacityOf", {
                            capacity: formatMinutes(row.period_capacity_minutes),
                          })}
                        </span>
                      ) : null}
                      {capacityBreakdown(t, row) ? (
                        <span className="block text-xs text-muted-foreground">
                          {capacityBreakdown(t, row)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <CommittedChip week={row.committed_week} locale={locale} t={t} />
                      <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                        {formatMinutes(row.committed_week.committed_minutes)} /{" "}
                        {row.committed_week.weekly_capacity_minutes === null
                          ? "—"
                          : formatMinutes(row.committed_week.weekly_capacity_minutes)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatMinutes(row.unbilled_minutes)}
                      {row.unbilled_estimated_value !== undefined ? (
                        <span className="block text-xs text-muted-foreground">
                          {money(row.unbilled_estimated_value, currency, locale)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-2 py-3 text-right">
                      <ActionMenu items={menu(row)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {data.rows.map((row) => (
              <article key={row.membership_id} className="min-w-0 rounded-card bg-card p-4 shadow-soft">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={row.name} userId={row.user_id} className="h-8 w-8 text-xs" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{row.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t("productivity.openTasks", {
                          open: row.open_tasks,
                          overdue: row.overdue_tasks,
                        })}
                      </p>
                    </div>
                  </div>
                  <ActionMenu items={menu(row)} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  {(
                    [
                      [t("productivity.metrics.logged"), formatMinutes(row.logged_minutes)],
                      [
                        t("productivity.metrics.billableRatio"),
                        pct(row.billable_ratio_percent, locale),
                      ],
                      [
                        t("productivity.metrics.capacityUse"),
                        pct(row.capacity_utilization_percent, locale),
                      ],
                      [t("productivity.metrics.internal"), formatMinutes(row.internal_minutes)],
                      [t("productivity.metrics.unbilled"), formatMinutes(row.unbilled_minutes)],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
                      <dd className="truncate font-medium tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <CommittedChip week={row.committed_week} locale={locale} t={t} />
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {t("productivity.metrics.committedWeek")}{" "}
                    {formatMinutes(row.committed_week.committed_minutes)} /{" "}
                    {row.committed_week.weekly_capacity_minutes === null
                      ? "—"
                      : formatMinutes(row.committed_week.weekly_capacity_minutes)}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {qualityNotes.length > 0 ? (
        <div className="rounded-card bg-card p-4 shadow-soft sm:p-5">
          <p className="text-sm font-semibold">{t("productivity.quality.title")}</p>
          <ul className="mt-2 space-y-1 text-sm leading-relaxed text-muted-foreground">
            {qualityNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function TeamsView({
  data,
  currency,
  locale,
  t,
}: {
  data: ProductivityTeams;
  currency: string;
  locale: string;
  t: T;
}) {
  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t("productivity.teamsOverlapNote")}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={t("productivity.agencyLogged")}
          value={formatMinutes(data.agency_totals.logged_minutes)}
        />
        <Stat
          label={t("productivity.metrics.billableRatio")}
          value={pct(data.agency_totals.billable_ratio_percent, locale)}
        />
        <Stat
          label={t("productivity.metrics.capacityUse")}
          value={pct(data.agency_totals.capacity_utilization_percent, locale)}
        />
        <Stat
          label={t("productivity.metrics.internal")}
          value={formatMinutes(data.agency_totals.internal_minutes)}
          sub={
            data.agency_totals.internal_cost !== undefined ? (
              <span className="text-xs text-muted-foreground">
                {t("productivity.metrics.internalCost", {
                  value: money(data.agency_totals.internal_cost, currency, locale),
                })}
              </span>
            ) : undefined
          }
        />
      </div>
      {data.rows.length === 0 ? (
        <div className="flex min-h-[160px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/60">
                  <th className={`${TH} w-[28%] text-left`}>{t("productivity.columns.team")}</th>
                  <th className={`${TH} w-[14%] text-right`}>{t("productivity.metrics.logged")}</th>
                  <th className={`${TH} w-[18%] text-right`}>{t("productivity.metrics.billableRatio")}</th>
                  <th className={`${TH} w-[16%] text-right`}>{t("productivity.metrics.capacityUse")}</th>
                  <th className={`${TH} w-[24%] text-right`}>{t("productivity.metrics.unbilled")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((row) => (
                  <tr key={row.team_id} className="hover:bg-slate-50/60">
                    <td className="min-w-0 px-4 py-3">
                      <p className="truncate font-medium">{row.team_name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t("productivity.memberCount", { count: row.member_count })}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatMinutes(row.logged_minutes)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {pct(row.billable_ratio_percent, locale)}
                      <span className="block text-xs text-muted-foreground">
                        {t("productivity.metrics.internal")}{" "}
                        {formatMinutes(row.internal_minutes)}
                        {row.internal_cost !== undefined
                          ? ` · ${money(row.internal_cost, currency, locale)}`
                          : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {pct(row.capacity_utilization_percent, locale)}
                      {capacityBreakdown(t, row) ? (
                        <span className="block text-xs text-muted-foreground">
                          {capacityBreakdown(t, row)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatMinutes(row.unbilled_minutes)}
                      {row.unbilled_estimated_value !== undefined ? (
                        <span className="block text-xs text-muted-foreground">
                          {money(row.unbilled_estimated_value, currency, locale)}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {data.rows.map((row) => (
              <article key={row.team_id} className="min-w-0 rounded-card bg-card p-4 shadow-soft">
                <p className="truncate text-sm font-medium">{row.team_name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {t("productivity.memberCount", { count: row.member_count })}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  {(
                    [
                      [t("productivity.metrics.logged"), formatMinutes(row.logged_minutes)],
                      [
                        t("productivity.metrics.billableRatio"),
                        pct(row.billable_ratio_percent, locale),
                      ],
                      [
                        t("productivity.metrics.capacityUse"),
                        pct(row.capacity_utilization_percent, locale),
                      ],
                      [t("productivity.metrics.unbilled"), formatMinutes(row.unbilled_minutes)],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
                      <dd className="truncate font-medium tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function TrendView({
  data,
  locale,
  t,
  granularity,
  setGranularity,
}: {
  data: ProductivityTrend;
  locale: string;
  t: T;
  granularity: "week" | "month";
  setGranularity: (g: "week" | "month") => void;
}) {
  const max = Math.max(1, ...data.buckets.map((b) => b.logged_minutes));
  const label = (bucket: ProductivityTrend["buckets"][number]) =>
    granularity === "month"
      ? bucket.label
      : `${bucket.period_start} – ${bucket.period_end}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium">{t("productivity.granularity")}</span>
        <Select
          value={granularity}
          onValueChange={(v) => setGranularity(v as "week" | "month")}
          ariaLabel={t("productivity.granularity")}
          className="w-44"
          options={[
            { value: "week", label: t("productivity.byWeek") },
            { value: "month", label: t("productivity.byMonth") },
          ]}
        />
        <Delta value={data.delta_percent.logged_minutes} locale={locale} t={t} />
      </div>
      <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50/60">
              <th className={`${TH} w-[28%] text-left`}>{t("productivity.columns.period")}</th>
              <th className={`${TH} w-[22%] text-left`}>{t("productivity.metrics.logged")}</th>
              <th className={`${TH} w-[18%] text-right`}>{t("productivity.metrics.billableRatio")}</th>
              <th className={`${TH} w-[16%] text-right`}>{t("productivity.metrics.capacityUse")}</th>
              <th className={`${TH} w-[16%] text-right`}>{t("productivity.metrics.internal")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.buckets.map((bucket) => (
              <tr key={bucket.period_start} className="hover:bg-slate-50/60">
                <td className="truncate px-4 py-3 font-medium tabular-nums">{label(bucket)}</td>
                <td className="min-w-0 px-4 py-3">
                  <span className="tabular-nums">{formatMinutes(bucket.logged_minutes)}</span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${Math.round((bucket.logged_minutes / max) * 100)}%` }}
                    />
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(bucket.billable_ratio_percent, locale)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(bucket.capacity_utilization_percent, locale)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMinutes(bucket.internal_minutes)}
                  <span className="block text-xs text-muted-foreground">
                    {t("productivity.metrics.billable")}{" "}
                    {formatMinutes(bucket.project_billable_minutes)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 md:hidden">
        {data.buckets.map((bucket) => (
          <article key={bucket.period_start} className="min-w-0 rounded-card bg-card p-4 shadow-soft">
            <p className="truncate text-sm font-semibold tabular-nums">{label(bucket)}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  [t("productivity.metrics.logged"), formatMinutes(bucket.logged_minutes)],
                  [t("productivity.metrics.billable"), formatMinutes(bucket.project_billable_minutes)],
                  [t("productivity.metrics.internal"), formatMinutes(bucket.internal_minutes)],
                  [
                    t("productivity.metrics.billableRatio"),
                    pct(bucket.billable_ratio_percent, locale),
                  ],
                  [
                    t("productivity.metrics.capacityUse"),
                    pct(bucket.capacity_utilization_percent, locale),
                  ],
                ] as const
              ).map(([name, value]) => (
                <div key={name} className="min-w-0">
                  <dt className="truncate text-xs text-muted-foreground">{name}</dt>
                  <dd className="truncate font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </div>
  );
}

function UnbilledView({
  data,
  currency,
  locale,
  t,
  onProject,
}: {
  data: ProductivityUnbilled;
  currency: string;
  locale: string;
  t: T;
  onProject: (row: ProductivityUnbilled["by_project"][number]) => void;
}) {
  return (
    <div className="space-y-4">
      {data.warning_over_30_days ? (
        <div className="flex flex-col gap-3 rounded-card bg-amber-50 p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <Icon name="alert-triangle" className="h-4 w-4 shrink-0" />
              {t("productivity.unbilledWarning.title")}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-amber-800">
              {t("productivity.unbilledWarning.body", {
                duration: formatMinutes(data.over_30_days_minutes),
                oldest: data.oldest_age_days ?? 0,
              })}
            </p>
          </div>
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={t("productivity.metrics.unbilled")}
          value={formatMinutes(data.minutes)}
          sub={
            data.estimated_value !== undefined ? (
              <span className="text-xs text-muted-foreground">
                {t("productivity.metrics.unbilledValue", {
                  value: money(data.estimated_value, currency, locale),
                })}
              </span>
            ) : undefined
          }
        />
        {data.aging.map((bucket) => (
          <Stat
            key={bucket.bucket}
            label={t(`productivity.aging.${bucket.bucket}`)}
            value={formatMinutes(bucket.minutes)}
            sub={
              <span className="text-xs text-muted-foreground">
                {t("productivity.entryCount", { count: bucket.entries })}
                {bucket.estimated_value !== undefined
                  ? ` · ${money(bucket.estimated_value, currency, locale)}`
                  : ""}
              </span>
            }
          />
        ))}
      </div>
      {data.missing_rate_minutes > 0 ? (
        <p className="text-xs leading-relaxed text-amber-700">
          {t("productivity.missingRateNote", {
            duration: formatMinutes(data.missing_rate_minutes),
          })}
        </p>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t("productivity.unbilledByProject")}</h2>
        {data.by_project.length === 0 ? (
          <div className="flex min-h-[120px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
            <p className="text-sm text-muted-foreground">{t("productivity.noUnbilled")}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.by_project.map((row) => (
              <article
                key={row.project_id}
                className="flex min-w-0 flex-col gap-3 rounded-card bg-card p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{row.project_name ?? "—"}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatMinutes(row.minutes)} ·{" "}
                    {t("productivity.entryCount", { count: row.entries })}
                    {row.estimated_value !== undefined
                      ? ` · ${money(row.estimated_value, currency, locale)}`
                      : ""}
                    {row.missing_rate_minutes > 0
                      ? ` · ${t("productivity.missingRateShort", {
                          duration: formatMinutes(row.missing_rate_minutes),
                        })}`
                      : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onProject(row)}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
                  >
                    <Icon name="eye" className="h-4 w-4" />
                    {t("productivity.viewEntries")}
                  </button>
                  <Link
                    href={`/projects/${row.project_id}`}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 motion-reduce:transition-none"
                  >
                    <Icon name="receipt" className="h-4 w-4" />
                    {t("productivity.openProjectUnbilled")}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {data.by_person.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">{t("productivity.unbilledByPerson")}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.by_person.map((row) => (
              <article key={row.membership_id} className="min-w-0 rounded-card bg-card p-4 shadow-soft">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={row.name ?? "?"} userId={row.user_id} className="h-8 w-8 text-xs" />
                  <p className="min-w-0 truncate text-sm font-medium">{row.name ?? "—"}</p>
                </div>
                <p className="mt-2 text-sm tabular-nums">
                  {formatMinutes(row.minutes)}
                  {row.estimated_value !== undefined ? (
                    <span className="text-muted-foreground">
                      {" "}
                      · {money(row.estimated_value, currency, locale)}
                    </span>
                  ) : null}
                </p>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function ProductivityDrillDialog({
  drill,
  locale,
  t,
  onClose,
}: {
  drill: Drill;
  locale: string;
  t: T;
  onClose: () => void;
}) {
  const tt = useTranslations("Time");
  const [entries, setEntries] = useState<ProductivityDrillEntry[] | null>(null);
  const [tasks, setTasks] = useState<ProductivityDrillTask[] | null>(null);
  const [capacityRows, setCapacityRows] = useState<
    ProductivityDrillCapacityRow[] | null
  >(null);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (drill.kind === "entries") {
          const res = await getProductivityDrillEntries(drill.params);
          if (!cancelled) {
            setEntries(res.rows);
            setTotal(res.total_minutes);
          }
        } else if (drill.kind === "tasks") {
          const res = await getProductivityDrillTasks(drill.userId);
          if (!cancelled) {
            setTasks(res.rows);
            setTotal(res.total_remaining_estimate_minutes);
          }
        } else {
          const res = await getProductivityDrillCapacity(drill.params);
          if (!cancelled) {
            setCapacityRows(res.rows);
            setTotal(res.total_effective_minutes);
          }
        }
      } catch {
        if (!cancelled) setError(t("errors.loadFailed"));
      }
    })();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      document.removeEventListener("keydown", onKey);
    };
  }, [drill, onClose, t]);

  const date = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value))
      : "—";
  const rows =
    drill.kind === "entries" ? entries : drill.kind === "tasks" ? tasks : capacityRows;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div aria-hidden="true" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={drill.title}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col rounded-card bg-card text-card-foreground shadow-soft-lg"
      >
        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <h2 className="min-w-0 text-base font-semibold">{drill.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("drill.close")}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-secondary transition-colors hover:bg-slate-200/70 motion-reduce:transition-none"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          {error ? (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          ) : !rows ? (
            <Skeleton className="h-40 w-full" />
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("drill.empty")}</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {drill.kind === "entries"
                  ? entries?.map((row) => (
                      <li
                        key={row.id}
                        className="flex min-w-0 items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {row.entry_type === "internal"
                              ? (row.internal_activity_category_name ??
                                (row.internal_activity_key
                                  ? tt(`internalActivities.${row.internal_activity_key}`)
                                  : "—"))
                              : (row.project_name ?? "—")}
                            {row.task_title ? (
                              <span className="text-muted-foreground"> · {row.task_title}</span>
                            ) : null}
                            {row.entry_type === "internal" && (row.client_name || row.lead_name) ? (
                              <span className="text-muted-foreground">
                                {" "}
                                · {row.client_name ?? row.lead_name}
                              </span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.member_name ?? "—"} · {date(row.started_at)}
                            {row.entry_type === "internal"
                              ? ` · ${tt("badges.internal")}`
                              : row.billable
                                ? ` · ${t("drill.billable")}`
                                : ""}
                            {row.unbilled
                              ? ` · ${t("productivity.ageDays", { days: row.age_days })}`
                              : ""}
                            {row.missing_snapshot ? ` · ${t("drill.noRate")}` : ""}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums">
                          {formatMinutes(row.duration_minutes)}
                        </p>
                      </li>
                    ))
                  : drill.kind === "capacity"
                    ? capacityRows?.map((row) => (
                        <li
                          key={`${row.kind}-${row.id}`}
                          className="flex min-w-0 items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {row.kind === "holiday"
                                ? (row.name ?? tt("leave.holidays.title"))
                                : tt(`leave.records.types.${row.type}`)}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {row.member_name} · {row.starts_on}
                              {row.ends_on !== row.starts_on
                                ? ` – ${row.ends_on}`
                                : ""}
                              {" · "}
                              {row.kind === "holiday"
                                ? tt(`leave.holidays.status.${row.status}`)
                                : tt(`leave.records.status.${row.status}`)}
                            </p>
                          </div>
                          <p className="shrink-0 text-sm font-semibold tabular-nums">
                            {formatMinutes(row.effective_minutes)}
                          </p>
                        </li>
                      ))
                    : tasks?.map((row) => (
                      <li
                        key={row.id}
                        className="flex min-w-0 items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{row.title}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.project_name ?? "—"}
                            {row.due_date ? ` · ${t("drill.dueDate")} ${date(row.due_date)}` : ""}
                            {" · "}
                            {t("productivity.estimateSplit", {
                              estimate:
                                row.estimated_minutes !== null
                                  ? formatMinutes(row.estimated_minutes)
                                  : "—",
                              logged: formatMinutes(row.logged_minutes),
                            })}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums">
                          {formatMinutes(row.remaining_estimate_minutes)}
                        </p>
                      </li>
                    ))}
              </ul>
              {total !== null ? (
                <p className="mt-4 border-t border-slate-100 pt-3 text-right text-sm font-semibold tabular-nums">
                  {t("total")}: {formatMinutes(total)}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

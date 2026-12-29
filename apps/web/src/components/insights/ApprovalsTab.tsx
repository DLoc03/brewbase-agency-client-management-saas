"use client";

/**
 * FE-068 BI-3b — Approval Operations tab (DEC-044, contract section
 * 7). Median response time headlines with cohort completion always
 * beside it, pending groups are never merged into one warning, and
 * download-lock money renders only when the backend sent it
 * (invoices.view checked independently there). No client ranking:
 * rows stay in name order with a context note.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { isForbiddenError } from "@/components/ui/Forbidden";
import { Skeleton, SkeletonTabBody } from "@/components/ui/Skeleton";
import { formatMoney } from "@/lib/currency";
import {
  approvalExportUrl,
  formatDeltaPercent,
  formatPercent,
  formatResponseHours,
  getApprovalClients,
  getApprovalDrill,
  getApprovalLockedFiles,
  getApprovalPending,
  getApprovalProjects,
  getApprovalSummary,
  getApprovalTrend,
  type ApprovalDrillParams,
  type ApprovalParams,
  type BiPeriodParams,
} from "@/lib/bi/api";
import type {
  ApprovalClientRow,
  ApprovalDrill,
  ApprovalFigures,
  ApprovalLockedFiles,
  ApprovalPending,
  ApprovalProjectRow,
  ApprovalSummary,
  ApprovalTrendBucket,
} from "@/lib/bi/types";
import { listClients, listProjects } from "@/lib/projects/api";
import { formatApprovalDateTime } from "@/lib/projects/approvals";

type T = ReturnType<typeof useTranslations>;
type View = "overview" | "clients" | "projects" | "trend" | "pending" | "locked";
type Drill = { title: string; params: ApprovalDrillParams };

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
  valueClass = "text-foreground",
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5">
      <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={`mt-2 truncate text-2xl font-semibold tabular-nums ${valueClass}`}>
        {value}
      </p>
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

const TH =
  "truncate whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";

function useDuration(t: T) {
  const units = {
    day: t("approvals.units.day"),
    hour: t("approvals.units.hour"),
    minute: t("approvals.units.minute"),
  };
  return (hours: number | null | undefined) =>
    formatResponseHours(hours, units) ?? "—";
}

function cohortLine(figures: ApprovalFigures, locale: string, t: T) {
  return t("approvals.cohortLine", {
    sent: figures.sent_count,
    responded: figures.responded_count,
    pending: figures.pending_in_cohort_count,
    completion: pct(figures.cohort_completion_percent, locale),
  });
}

export function ApprovalsTab({
  period,
  currency,
  locale,
  timeZone,
  t,
  onForbidden,
}: {
  period: BiPeriodParams;
  currency: string;
  locale: string;
  timeZone?: string | null;
  t: T;
  onForbidden: () => void;
}) {
  const [view, setView] = useState<View>("overview");
  const [projectId, setProjectId] = useState("");
  const [clientId, setClientId] = useState("");
  const [granularity, setGranularity] = useState<"week" | "month">("week");
  const [drill, setDrill] = useState<Drill | null>(null);
  const [options, setOptions] = useState<{
    projects: Array<{ id: number; name: string }>;
    clients: Array<{ id: number; name: string }>;
  }>({ projects: [], clients: [] });

  useEffect(() => {
    Promise.allSettled([listProjects({ per_page: 100 }), listClients()]).then(
      ([projects, clients]) =>
        setOptions({
          projects: projects.status === "fulfilled" ? projects.value : [],
          clients: clients.status === "fulfilled" ? clients.value : [],
        }),
    );
  }, []);

  const filters: ApprovalParams = {
    ...period,
    project_id: projectId ? Number(projectId) : undefined,
    client_id: clientId ? Number(clientId) : undefined,
  };
  const deps = [period.from, period.to, projectId, clientId];

  const summary = useData<ApprovalSummary>(
    () => getApprovalSummary(filters),
    deps,
    onForbidden,
    t,
  );
  const clients = useData(
    () => getApprovalClients(filters),
    deps,
    onForbidden,
    t,
  );
  const projects = useData(
    () => getApprovalProjects(filters),
    deps,
    onForbidden,
    t,
  );
  const trend = useData(
    () => getApprovalTrend({ ...filters, granularity }),
    [...deps, granularity],
    onForbidden,
    t,
  );
  const pending = useData<ApprovalPending>(
    () => getApprovalPending(filters),
    deps,
    onForbidden,
    t,
  );
  const locked = useData<ApprovalLockedFiles>(
    () => getApprovalLockedFiles(filters),
    deps,
    onForbidden,
    t,
  );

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
            { value: "", label: t("approvals.allFilter") },
            ...items.map((i) => ({ value: String(i.id), label: i.name })),
          ]}
        />
      </div>
    ) : null;

  const exportKind =
    view === "clients"
      ? "clients"
      : view === "projects"
        ? "projects"
        : view === "trend"
          ? "trend"
          : view === "pending"
            ? "pending"
            : view === "locked"
              ? "locked-files"
              : null;
  const active =
    view === "overview"
      ? summary
      : view === "clients"
        ? clients
        : view === "projects"
          ? projects
          : view === "trend"
            ? trend
            : view === "pending"
              ? pending
              : locked;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        {filterSelect(t("approvals.filterClient"), clientId, setClientId, options.clients)}
        {filterSelect(t("approvals.filterProject"), projectId, setProjectId, options.projects)}
        {exportKind ? (
          <div className="sm:ml-auto">
            <ExportLink
              t={t}
              href={approvalExportUrl(exportKind, { ...filters, granularity, locale })}
            />
          </div>
        ) : null}
      </div>

      <div role="tablist" aria-label={t("tabs.approvals")} className="flex flex-wrap gap-2">
        {(["overview", "clients", "projects", "trend", "pending", "locked"] as View[]).map(
          (v) => (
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
              {t(`approvals.views.${v}`)}
            </button>
          ),
        )}
      </div>

      {active.error ? (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {active.error}
        </div>
      ) : null}
      <Loading loading={active.loading} />

      {view === "overview" && summary.data ? (
        <OverviewView
          data={summary.data}
          currency={currency}
          locale={locale}
          t={t}
          onDrill={(title, params) => setDrill({ title, params: { ...filters, ...params } })}
          onViewPending={() => setView("pending")}
          onViewLocked={() => setView("locked")}
        />
      ) : null}
      {view === "clients" && clients.data ? (
        <FiguresTable
          rows={clients.data.rows.map((row: ApprovalClientRow) => ({
            key: String(row.client_id ?? "none"),
            name: row.client_name ?? "—",
            figures: row,
            drillParams: { client_id: row.client_id ?? undefined },
          }))}
          nameLabel={t("approvals.columns.client")}
          locale={locale}
          t={t}
          contextNote
          onDrill={(title, params) => setDrill({ title, params: { ...filters, ...params } })}
        />
      ) : null}
      {view === "projects" && projects.data ? (
        <FiguresTable
          rows={projects.data.rows.map((row: ApprovalProjectRow) => ({
            key: String(row.project_id),
            name: row.project_name,
            sub: row.client_name ?? undefined,
            figures: row,
            drillParams: { project_id: row.project_id },
          }))}
          nameLabel={t("approvals.columns.project")}
          locale={locale}
          t={t}
          onDrill={(title, params) => setDrill({ title, params: { ...filters, ...params } })}
        />
      ) : null}
      {view === "trend" && trend.data ? (
        <TrendView
          buckets={trend.data.buckets}
          granularity={granularity}
          setGranularity={setGranularity}
          locale={locale}
          t={t}
        />
      ) : null}
      {view === "pending" && pending.data ? (
        <PendingView
          data={pending.data}
          locale={locale}
          t={t}
          onDrill={(title, params) => setDrill({ title, params: { ...filters, ...params } })}
        />
      ) : null}
      {view === "locked" && locked.data ? (
        <LockedView data={locked.data} currency={currency} locale={locale} t={t} />
      ) : null}

      {drill ? (
        <ApprovalDrillDialog
          drill={drill}
          locale={locale}
          timeZone={timeZone}
          t={t}
          onClose={() => setDrill(null)}
        />
      ) : null}
    </div>
  );
}

type DrillOpener = (title: string, params: ApprovalDrillParams) => void;

function OverviewView({
  data,
  currency,
  locale,
  t,
  onDrill,
  onViewPending,
  onViewLocked,
}: {
  data: ApprovalSummary;
  currency: string;
  locale: string;
  t: T;
  onDrill: DrillOpener;
  onViewPending: () => void;
  onViewLocked: () => void;
}) {
  const duration = useDuration(t);
  const tr = useTranslations("Projects.revisionReasons");
  const f = data.figures;
  const repeat = data.repeat_requests;
  const quality = data.data_quality;
  const qualityNotes: string[] = [];
  if (quality.pending_without_due_date_count > 0)
    qualityNotes.push(
      t("approvals.quality.pendingNoDue", {
        count: quality.pending_without_due_date_count,
      }),
    );
  if (quality.long_wait_no_due_count > 0)
    qualityNotes.push(
      t("approvals.quality.longWaitNoDue", { count: quality.long_wait_no_due_count }),
    );
  if (quality.text_requests_count > 0)
    qualityNotes.push(
      t("approvals.quality.textRequests", { count: quality.text_requests_count }),
    );
  if (quality.missing_responded_at_count > 0)
    qualityNotes.push(
      t("approvals.quality.missingRespondedAt", {
        count: quality.missing_responded_at_count,
      }),
    );
  if (quality.missing_responded_by_count > 0)
    qualityNotes.push(
      t("approvals.quality.missingRespondedBy", {
        count: quality.missing_responded_by_count,
      }),
    );
  if (quality.legacy_without_history_count > 0)
    qualityNotes.push(
      t("approvals.quality.legacyHistory", {
        count: quality.legacy_without_history_count,
      }),
    );
  if (quality.legacy_without_batch_count > 0)
    qualityNotes.push(
      t("approvals.quality.legacyBatch", {
        count: quality.legacy_without_batch_count,
      }),
    );
  // Khoi B: unclassified share is data quality, never a reason rate.
  if (quality.unclassified_revisions_count > 0)
    qualityNotes.push(
      t("approvals.reasons.classified", {
        classified: f.revision_classified_count,
        unclassified: quality.unclassified_revisions_count,
        percent: pct(quality.unclassified_revisions_percent, locale),
        total: f.changes_requested_count,
      }),
    );
  if (quality.reclassified_revisions_count > 0)
    qualityNotes.push(
      t("approvals.reasons.reclassified", {
        count: quality.reclassified_revisions_count,
      }),
    );

  return (
    <div className="space-y-4">
      {data.pending.warning_long_wait ? (
        <div className="flex flex-col gap-3 rounded-card bg-amber-50 p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <Icon name="alert-triangle" className="h-4 w-4 shrink-0" />
              {t("approvals.pending.warningTitle")}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-amber-800">
              {t("approvals.pending.warningBody", {
                count: data.pending.long_wait_count,
                noDue: data.pending.long_wait_no_due_count,
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={onViewPending}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700 motion-reduce:transition-none"
          >
            <Icon name="eye" className="h-4 w-4" />
            {t("approvals.pending.viewGroup")}
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={t("approvals.metrics.median")}
          value={duration(f.median_response_hours)}
          sub={
            <>
              <Delta value={data.delta_percent.median_response_hours} locale={locale} t={t} />
              <span className="text-xs text-muted-foreground">
                {t("approvals.metrics.meanSub", { value: duration(f.mean_response_hours) })}
              </span>
            </>
          }
        />
        <Stat
          label={t("approvals.metrics.cohort")}
          value={pct(f.cohort_completion_percent, locale)}
          sub={
            <span className="text-xs text-muted-foreground">
              {t("approvals.metrics.respondedOf", {
                responded: f.responded_count,
                sent: f.sent_count,
              })}
            </span>
          }
        />
        <Stat
          label={t("approvals.metrics.approvalRate")}
          value={pct(f.approval_rate_percent, locale)}
          sub={
            <span className="text-xs text-muted-foreground">
              {t("approvals.metrics.approvalSplit", {
                approved: f.approved_count,
                changes: f.changes_requested_count,
              })}{" "}
              · {t("approvals.metrics.changesRate")}{" "}
              {pct(f.changes_requested_rate_percent, locale)}
            </span>
          }
        />
        <Stat
          label={t("approvals.metrics.onTimeFinal")}
          value={pct(f.on_time_final_rate_percent, locale)}
          sub={
            <span className="text-xs text-muted-foreground">
              {t("approvals.metrics.onTimeSplit", {
                onTime: f.on_time_final_count,
                withDue: f.responded_with_due_count,
              })}
              {" · "}
              {t("approvals.metrics.onTimeOriginal")}{" "}
              {pct(f.on_time_original_rate_percent, locale)} (
              {t("approvals.metrics.onTimeOriginalSplit", {
                onTime: f.on_time_original_count,
                withDue: f.responded_with_original_due_count,
              })}
              )
              {f.extensions_total > 0
                ? ` · ${t("approvals.metrics.extensions", {
                    total: f.extensions_total,
                    count: f.extended_requests_count,
                  })}`
                : ""}
              {f.original_not_measurable_count > 0
                ? ` · ${t("approvals.metrics.notMeasurable", {
                    count: f.original_not_measurable_count,
                  })}`
                : ""}
            </span>
          }
        />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {cohortLine(f, locale, t)} ·{" "}
        {t("period.previous", { from: data.previous_from, to: data.previous_to })} ·{" "}
        {t("approvals.cohortNote")}
      </p>

      <div className="rounded-card bg-card p-4 shadow-soft sm:p-5">
        <p className="text-sm font-semibold">{t("approvals.byObjectTitle")}</p>
        <ul className="mt-3 divide-y divide-slate-100">
          {data.by_object_type.map((row) => (
            <li
              key={row.object_type}
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {t(`approvals.objectTypes.${row.object_type}`)}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {cohortLine(row, locale, t)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3 text-sm tabular-nums">
                <span>
                  {t("approvals.columns.median")}: {duration(row.median_response_hours)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onDrill(
                      `${t("approvals.drill.byObject")} · ${t(`approvals.objectTypes.${row.object_type}`)}`,
                      { object_type: row.object_type },
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
                >
                  <Icon name="eye" className="h-4 w-4" />
                  {t("approvals.pending.viewGroup")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-card bg-card p-4 sm:p-5">
        <p className="text-sm font-medium">{t("approvals.reasons.title")}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t("approvals.reasons.note")}
        </p>
        {f.changes_requested_count === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {t("approvals.reasons.empty")}
          </p>
        ) : (
          <>
            <p className="mt-2 text-xs tabular-nums text-muted-foreground">
              {t("approvals.reasons.classified", {
                classified: f.revision_classified_count,
                unclassified: f.revision_unclassified_count,
                percent: pct(f.revision_unclassified_percent, locale),
                total: f.changes_requested_count,
              })}
              {f.revision_reclassified_count > 0
                ? ` · ${t("approvals.reasons.reclassified", { count: f.revision_reclassified_count })}`
                : ""}
            </p>
            <ul className="mt-2 divide-y divide-slate-100">
              {f.revision_reasons.map((row) => (
                <li
                  key={row.reason_code}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {tr(`reasons.${row.reason_code}`)}
                    </p>
                    <p className="truncate text-xs tabular-nums text-muted-foreground">
                      {t("approvals.reasons.primaryShare", {
                        count: row.primary_count,
                        percent: pct(row.primary_percent_of_classified, locale),
                      })}
                      {" · "}
                      {t("approvals.reasons.attached", { count: row.attached_count })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onDrill(
                        `${t("approvals.reasons.title")} · ${tr(`reasons.${row.reason_code}`)}`,
                        { reason: row.reason_code, status: "changes_requested" },
                      )
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
                  >
                    <Icon name="eye" className="h-4 w-4" />
                    {t("approvals.pending.viewGroup")}
                  </button>
                </li>
              ))}
              <li className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {t("approvals.reasons.unclassified")}
                  </p>
                  <p className="truncate text-xs tabular-nums text-muted-foreground">
                    {f.revision_unclassified_count} · {pct(f.revision_unclassified_percent, locale)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onDrill(
                      `${t("approvals.reasons.title")} · ${t("approvals.reasons.unclassified")}`,
                      { reason: "unclassified", status: "changes_requested" },
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
                >
                  <Icon name="eye" className="h-4 w-4" />
                  {t("approvals.pending.viewGroup")}
                </button>
              </li>
            </ul>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5">
          <p className="text-sm font-semibold">{t("approvals.repeat.title")}</p>
          <p className="mt-2 text-sm tabular-nums">
            {repeat.average_requests_per_approved_object !== null
              ? t("approvals.repeat.average", {
                  value: repeat.average_requests_per_approved_object,
                })
              : "—"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("approvals.repeat.approvedObjects", {
              count: repeat.approved_objects_count,
            })}{" "}
            ·{" "}
            {t("approvals.repeat.distribution", {
              one: repeat.distribution.one,
              two: repeat.distribution.two,
              threePlus: repeat.distribution.three_plus,
            })}
          </p>
          {repeat.text_approvals_excluded_count > 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {t("approvals.repeat.textExcluded", {
                count: repeat.text_approvals_excluded_count,
              })}
            </p>
          ) : null}
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {t("approvals.repeat.limitNote")}
          </p>
          <p className="mt-3 text-sm font-semibold">{t("approvals.repeat.batchTitle")}</p>
          <p className="mt-1 text-sm tabular-nums">
            {data.batch_rounds.average_batches_per_approved_object !== null
              ? t("approvals.repeat.batchAverage", {
                  value: data.batch_rounds.average_batches_per_approved_object,
                })
              : "—"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("approvals.repeat.approvedObjects", {
              count: data.batch_rounds.approved_objects_count,
            })}{" "}
            ·{" "}
            {t("approvals.repeat.batchDistribution", {
              one: data.batch_rounds.distribution.one,
              two: data.batch_rounds.distribution.two,
              threePlus: data.batch_rounds.distribution.three_plus,
            })}
          </p>
          {data.batch_rounds.not_measurable_count > 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {t("approvals.repeat.batchNotMeasurable", {
                count: data.batch_rounds.not_measurable_count,
              })}
            </p>
          ) : null}
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {t("approvals.repeat.batchNote")}
          </p>
          <p className="mt-3 text-sm font-semibold">{t("approvals.repeat.internalTitle")}</p>
          <p className="mt-1 text-sm tabular-nums">
            {t("approvals.repeat.internalMedian", {
              value: duration(repeat.internal_processing.median_hours),
              pairs: repeat.internal_processing.pairs_count,
            })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("approvals.repeat.internalLimit")}
          </p>
        </div>

        <div className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5">
          <p className="text-sm font-semibold">{t("approvals.locked.title")}</p>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
            {(
              [
                [t("approvals.locked.armed"), data.locked_files.armed_count],
                [t("approvals.locked.effective"), data.locked_files.effective_locked_count],
                [
                  t("approvals.locked.downloadable"),
                  data.locked_files.armed_but_downloadable_count,
                ],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="truncate text-xs text-muted-foreground">{label}</dt>
                <dd className="truncate text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {data.locked_files.outstanding_balance_total !== undefined ? (
            <p className="mt-2 text-sm tabular-nums">
              {t("approvals.locked.moneyBehind", {
                total:
                  formatMoney(
                    data.locked_files.outstanding_balance_total,
                    data.locked_files.currency || currency,
                    locale,
                  ) ?? "—",
                count: data.locked_files.outstanding_invoice_count ?? 0,
              })}
            </p>
          ) : null}
          <p className="mt-1 text-sm text-muted-foreground">
            {t("approvals.locked.manualUnlocks", { count: data.manual_unlocks_count })}
          </p>
          <button
            type="button"
            onClick={onViewLocked}
            className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
          >
            <Icon name="eye" className="h-4 w-4" />
            {t("approvals.pending.viewGroup")}
          </button>
        </div>
      </div>

      {qualityNotes.length > 0 ? (
        <div className="rounded-card bg-card p-4 shadow-soft sm:p-5">
          <p className="text-sm font-semibold">{t("approvals.quality.title")}</p>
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

function FiguresTable({
  rows,
  nameLabel,
  locale,
  t,
  contextNote = false,
  onDrill,
}: {
  rows: Array<{
    key: string;
    name: string;
    sub?: string;
    figures: ApprovalFigures;
    drillParams: ApprovalDrillParams;
  }>;
  nameLabel: string;
  locale: string;
  t: T;
  contextNote?: boolean;
  onDrill: DrillOpener;
}) {
  const duration = useDuration(t);
  if (rows.length === 0)
    return (
      <div className="flex min-h-[160px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      </div>
    );
  const menu = (row: (typeof rows)[number]) => [
    {
      label: t("approvals.drill.sent"),
      icon: "eye",
      onClick: () => onDrill(`${t("approvals.drill.sent")} · ${row.name}`, row.drillParams),
    },
    {
      label: t("approvals.drill.responded"),
      icon: "check-square",
      onClick: () =>
        onDrill(`${t("approvals.drill.responded")} · ${row.name}`, {
          ...row.drillParams,
          status: "approved",
        }),
    },
  ];
  return (
    <div className="space-y-4">
      {contextNote ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("approvals.contextNote")} {t("approvals.cohortNote")}
        </p>
      ) : null}
      <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50/60">
              <th className={`${TH} w-[26%] text-left`}>{nameLabel}</th>
              <th className={`${TH} w-[20%] text-right`}>{t("approvals.columns.cohort")}</th>
              <th className={`${TH} w-[18%] text-right`}>{t("approvals.columns.median")}</th>
              <th className={`${TH} w-[16%] text-right`}>
                {t("approvals.columns.approvalRate")}
              </th>
              <th className={`${TH} w-[14%] text-right`}>{t("approvals.columns.onTime")}</th>
              <th className="w-[6%] px-2 py-3" aria-label={t("approvals.drill.sent")} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.key} className="hover:bg-slate-50/60">
                <td className="min-w-0 px-4 py-3">
                  <p className="truncate font-medium">{row.name}</p>
                  {row.sub ? (
                    <p className="truncate text-xs text-muted-foreground">{row.sub}</p>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(row.figures.cohort_completion_percent, locale)}
                  <span className="block text-xs text-muted-foreground">
                    {t("approvals.metrics.respondedOf", {
                      responded: row.figures.responded_count,
                      sent: row.figures.sent_count,
                    })}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {duration(row.figures.median_response_hours)}
                  <span className="block text-xs text-muted-foreground">
                    {t("approvals.metrics.mean")} {duration(row.figures.mean_response_hours)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(row.figures.approval_rate_percent, locale)}
                  <span className="block text-xs text-muted-foreground">
                    {t("approvals.metrics.approvalSplit", {
                      approved: row.figures.approved_count,
                      changes: row.figures.changes_requested_count,
                    })}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(row.figures.on_time_final_rate_percent, locale)}
                  <span className="block text-xs text-muted-foreground">
                    {t("approvals.columns.onTimeOriginal")}{" "}
                    {pct(row.figures.on_time_original_rate_percent, locale)}
                    {row.figures.extensions_total > 0
                      ? ` · ${t("approvals.metrics.extensions", {
                          total: row.figures.extensions_total,
                          count: row.figures.extended_requests_count,
                        })}`
                      : ""}
                  </span>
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
        {rows.map((row) => (
          <article key={row.key} className="min-w-0 rounded-card bg-card p-4 shadow-soft">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {cohortLine(row.figures, locale, t)}
                </p>
              </div>
              <ActionMenu items={menu(row)} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  [t("approvals.columns.median"), duration(row.figures.median_response_hours)],
                  [t("approvals.metrics.mean"), duration(row.figures.mean_response_hours)],
                  [
                    t("approvals.columns.approvalRate"),
                    pct(row.figures.approval_rate_percent, locale),
                  ],
                  [t("approvals.columns.onTime"), pct(row.figures.on_time_final_rate_percent, locale)],
                  [
                    t("approvals.columns.onTimeOriginal"),
                    pct(row.figures.on_time_original_rate_percent, locale),
                  ],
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
    </div>
  );
}

function TrendView({
  buckets,
  granularity,
  setGranularity,
  locale,
  t,
}: {
  buckets: ApprovalTrendBucket[];
  granularity: "week" | "month";
  setGranularity: (g: "week" | "month") => void;
  locale: string;
  t: T;
}) {
  const duration = useDuration(t);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{t("approvals.granularity")}</span>
        <Select
          value={granularity}
          onValueChange={(v) => setGranularity(v as "week" | "month")}
          ariaLabel={t("approvals.granularity")}
          className="w-40"
          options={[
            { value: "week", label: t("approvals.byWeek") },
            { value: "month", label: t("approvals.byMonth") },
          ]}
        />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t("approvals.cohortNote")}
      </p>
      <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50/60">
              <th className={`${TH} w-[24%] text-left`}>{t("approvals.columns.period")}</th>
              <th className={`${TH} w-[20%] text-right`}>{t("approvals.columns.cohort")}</th>
              <th className={`${TH} w-[20%] text-right`}>{t("approvals.columns.median")}</th>
              <th className={`${TH} w-[18%] text-right`}>
                {t("approvals.columns.approvalRate")}
              </th>
              <th className={`${TH} w-[18%] text-right`}>{t("approvals.columns.onTime")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {buckets.map((bucket) => (
              <tr key={bucket.period_start} className="hover:bg-slate-50/60">
                <td className="min-w-0 px-4 py-3">
                  <p className="truncate font-medium tabular-nums">{bucket.label}</p>
                  <p className="truncate text-xs tabular-nums text-muted-foreground">
                    {bucket.period_start} – {bucket.period_end}
                  </p>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(bucket.cohort_completion_percent, locale)}
                  <span className="block text-xs text-muted-foreground">
                    {t("approvals.metrics.respondedOf", {
                      responded: bucket.responded_count,
                      sent: bucket.sent_count,
                    })}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {duration(bucket.median_response_hours)}
                  <span className="block text-xs text-muted-foreground">
                    {t("approvals.metrics.mean")} {duration(bucket.mean_response_hours)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(bucket.approval_rate_percent, locale)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {pct(bucket.on_time_final_rate_percent, locale)}
                  <span className="block text-xs text-muted-foreground">
                    {t("approvals.columns.onTimeOriginal")}{" "}
                    {pct(bucket.on_time_original_rate_percent, locale)}
                    {bucket.extensions_total > 0
                      ? ` · ${t("approvals.metrics.extensions", {
                          total: bucket.extensions_total,
                          count: bucket.extended_requests_count,
                        })}`
                      : ""}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 md:hidden">
        {buckets.map((bucket) => (
          <article
            key={bucket.period_start}
            className="min-w-0 rounded-card bg-card p-4 shadow-soft"
          >
            <p className="truncate text-sm font-semibold tabular-nums">{bucket.label}</p>
            <p className="truncate text-xs text-muted-foreground">
              {cohortLine(bucket, locale, t)}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  [t("approvals.columns.median"), duration(bucket.median_response_hours)],
                  [t("approvals.metrics.mean"), duration(bucket.mean_response_hours)],
                  [
                    t("approvals.columns.approvalRate"),
                    pct(bucket.approval_rate_percent, locale),
                  ],
                  [t("approvals.columns.onTime"), pct(bucket.on_time_final_rate_percent, locale)],
                  [
                    t("approvals.columns.onTimeOriginal"),
                    pct(bucket.on_time_original_rate_percent, locale),
                  ],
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
    </div>
  );
}

const PENDING_GROUPS = [
  { key: "pending", count: (d: ApprovalPending) => d.pending_count, group: "pending", tone: "bg-slate-100 text-slate-700" },
  { key: "overdue", count: (d: ApprovalPending) => d.overdue_count, group: "overdue", tone: "bg-red-50 text-red-700" },
  { key: "dueToday", count: (d: ApprovalPending) => d.due_today_count, group: "due_today", tone: "bg-amber-50 text-amber-700" },
  { key: "dueSoon", count: (d: ApprovalPending) => d.due_soon_count, group: "due_soon", tone: "bg-amber-50 text-amber-700" },
  { key: "longWait", count: (d: ApprovalPending) => d.long_wait_count, group: "long_wait", tone: "bg-red-50 text-red-700" },
  { key: "longWaitNoDue", count: (d: ApprovalPending) => d.long_wait_no_due_count, group: "long_wait_no_due", tone: "bg-red-50 text-red-700" },
  { key: "noDue", count: (d: ApprovalPending) => d.no_due_date_count, group: "no_due_date", tone: "bg-slate-100 text-slate-700" },
  { key: "reminded", count: (d: ApprovalPending) => d.reminded_count, group: null, tone: "bg-slate-100 text-slate-700" },
] as const;

function PendingView({
  data,
  locale,
  t,
  onDrill,
}: {
  data: ApprovalPending;
  locale: string;
  t: T;
  onDrill: DrillOpener;
}) {
  void locale;
  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold">{t("approvals.pending.title")}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PENDING_GROUPS.map((item) => (
          <div key={item.key} className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5">
            <p className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t(`approvals.pending.groups.${item.key}`)}
              </span>
              <span
                className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${item.tone}`}
              >
                {item.count(data)}
              </span>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {t(`approvals.pending.hints.${item.key}`)}
            </p>
            {item.group ? (
              <button
                type="button"
                onClick={() =>
                  onDrill(t(`approvals.pending.groups.${item.key}`), {
                    group: item.group,
                  })
                }
                className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
              >
                <Icon name="eye" className="h-4 w-4" />
                {t("approvals.pending.viewGroup")}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <div className="rounded-card bg-card p-4 shadow-soft sm:p-5">
        <ul className="flex flex-wrap gap-2">
          {data.age_buckets.map((bucket) => (
            <li
              key={bucket.bucket}
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-700"
            >
              {t(`approvals.pending.ageBuckets.${bucket.bucket}`)}: {bucket.count}
            </li>
          ))}
        </ul>
        {data.oldest ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {t("approvals.pending.oldest", {
              title: data.oldest.title,
              project: data.oldest.project_name ?? "—",
              days: data.oldest.age_days,
            })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function LockedView({
  data,
  currency,
  locale,
  t,
}: {
  data: ApprovalLockedFiles;
  currency: string;
  locale: string;
  t: T;
}) {
  const totals = data.totals;
  const moneyCurrency = totals.currency || currency;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label={t("approvals.locked.armed")} value={String(totals.armed_count)} />
        <Stat
          label={t("approvals.locked.effective")}
          value={String(totals.effective_locked_count)}
          valueClass={totals.effective_locked_count > 0 ? "text-red-600" : "text-foreground"}
          sub={
            totals.outstanding_balance_total !== undefined ? (
              <span className="text-xs text-muted-foreground">
                {t("approvals.locked.moneyBehind", {
                  total:
                    formatMoney(totals.outstanding_balance_total, moneyCurrency, locale) ??
                    "—",
                  count: totals.outstanding_invoice_count ?? 0,
                })}
              </span>
            ) : undefined
          }
        />
        <Stat
          label={t("approvals.locked.downloadable")}
          value={String(totals.armed_but_downloadable_count)}
          sub={
            <span className="text-xs text-muted-foreground">
              {t("approvals.locked.manualUnlocks", { count: data.manual_unlocks_count })}
            </span>
          }
        />
      </div>
      {totals.hidden_from_portal_count > 0 ? (
        <p className="text-xs leading-relaxed text-amber-700">
          {t("approvals.locked.hiddenNote", { count: totals.hidden_from_portal_count })}
        </p>
      ) : null}
      {totals.closed_project_count > 0 ? (
        <p className="text-xs leading-relaxed text-amber-700">
          {t("approvals.locked.closedNote", { count: totals.closed_project_count })}
        </p>
      ) : null}
      {data.rows.length === 0 ? (
        <div className="flex min-h-[160px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
          <p className="text-sm text-muted-foreground">{t("approvals.locked.noLocked")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.rows.map((row) => (
            <article
              key={row.file_id}
              className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5"
            >
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {row.file_name}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {t("approvals.locked.version", { version: row.version_number })}
                    </span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.project_name ?? "—"}
                    {row.client_name ? ` · ${row.client_name}` : ""}
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                    row.effective_locked
                      ? "bg-red-50 text-red-700"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {t(`approvals.locked.reason.${row.reason}`)}
                </span>
              </div>
              {row.outstanding_invoices && row.outstanding_invoices.length > 0 ? (
                <p className="mt-2 text-sm tabular-nums text-muted-foreground">
                  {t("approvals.locked.invoicesBehind", {
                    list: row.outstanding_invoices
                      .map(
                        (invoice) =>
                          `${invoice.number} · ${
                            formatMoney(invoice.balance_due, moneyCurrency, locale) ?? "—"
                          }`,
                      )
                      .join(", "),
                  })}
                </p>
              ) : null}
              <Link
                href={`/projects/${row.project_id}`}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
              >
                <Icon name="arrow-right" className="h-4 w-4" />
                {t("approvals.drill.openProject")}
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700",
  approved: "bg-emerald-50 text-emerald-700",
  changes_requested: "bg-amber-50 text-amber-700",
};

function ApprovalDrillDialog({
  drill,
  locale,
  timeZone,
  t,
  onClose,
}: {
  drill: Drill;
  locale: string;
  timeZone?: string | null;
  t: T;
  onClose: () => void;
}) {
  const duration = useDuration(t);
  const tr = useTranslations("Projects.revisionReasons");
  const [data, setData] = useState<ApprovalDrill | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getApprovalDrill({ ...drill.params, page, per_page: perPage });
        if (!cancelled) setData(res);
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
  }, [drill, page, perPage, onClose, t]);

  const date = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value))
      : "—";
  // Sent/responded moments carry the time of day in the agency
  // timezone (FIX-094) so same-day responses reconcile with the
  // response-time figures; due_date stays a plain calendar date.
  const dateTime = (value: string | null) =>
    formatApprovalDateTime(value, locale, timeZone) ?? "—";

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
          ) : !data ? (
            <Skeleton className="h-40 w-full" />
          ) : data.rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("drill.empty")}
            </p>
          ) : (
            <>
              <p className="text-xs leading-relaxed tabular-nums text-muted-foreground">
                {t("approvals.drill.figuresLine", {
                  sent: data.figures.sent_count,
                  responded: data.figures.responded_count,
                  completion: pct(data.figures.cohort_completion_percent, locale),
                  median: duration(data.figures.median_response_hours),
                })}
              </p>
              <ul className="mt-2 divide-y divide-slate-100">
                {data.rows.map((row) => (
                  <li key={row.id} className="min-w-0 py-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-sm font-medium">
                        {row.title}
                      </p>
                      <span
                        className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[row.status]}`}
                      >
                        {t(`approvals.drill.status.${row.status}`)}
                      </span>
                      {row.is_overdue ? (
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                          {t("approvals.drill.overdueChip")}
                        </span>
                      ) : null}
                      {row.status === "changes_requested" ? (
                        <span
                          className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                            row.classification
                              ? "bg-[#7B61FF]/10 text-[#5B3DF0]"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {row.classification
                            ? row.classification.reasons
                                .map((r) => tr(`reasons.${r.reason_code}`))
                                .join(" · ")
                            : t("approvals.reasons.unclassified")}
                        </span>
                      ) : null}
                      {row.reminder_due_sent_at || row.reminder_overdue_sent_at ? (
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {t("approvals.drill.remindedChip")}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {row.project_name ?? "—"}
                      {row.client_name ? ` · ${row.client_name}` : ""} ·{" "}
                      {t(`approvals.objectTypes.${row.object_type}`)}
                      {row.file_name ? ` · ${row.file_name}` : ""}
                      {row.milestone_name ? ` · ${row.milestone_name}` : ""}
                    </p>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                      {t("approvals.drill.sentAt", { date: dateTime(row.created_at) })}
                      {row.responded_at
                        ? ` · ${t("approvals.drill.respondedAt", { date: dateTime(row.responded_at) })} · ${t("approvals.drill.responseTime", { duration: duration(row.response_hours) })}`
                        : ` · ${t("approvals.drill.ageDays", { days: row.age_days })}`}
                      {row.due_date
                        ? ` · ${t("approvals.drill.dueDate", { date: date(row.due_date) })}`
                        : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Link
                        href={`/projects/${row.project_id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
                      >
                        <Icon name="arrow-right" className="h-4 w-4" />
                        {t("approvals.drill.openProject")}
                      </Link>
                      {row.status !== "pending" ? (
                        <a
                          href={`/api/projects/${row.project_id}/approvals/${row.id}/record.pdf?locale=${locale}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
                        >
                          <Icon name="file-text" className="h-4 w-4" />
                          {t("approvals.drill.record")}
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
              {data.total > 0 ? (
                <Pagination
                  page={data.page}
                  perPage={data.per_page}
                  total={data.total}
                  lastPage={data.last_page}
                  onPageChange={setPage}
                  onPerPageChange={(next) => {
                    setPerPage(next);
                    setPage(1);
                  }}
                />
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

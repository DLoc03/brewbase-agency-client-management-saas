"use client";

/**
 * FE-065 BI-1b — Business Insights (DEC-044). Profitability tabs render
 * only with projects.profitability.view (Owner-only this round), cash
 * flow/aging with invoices.view; the backend enforces the same split on
 * API, drill-down and CSV, so hidden tabs are presentation, not security.
 * One question-mark button at the page head opens the guide list for the
 * four BI topics (multi-feature card rule, PO 2026-12-15), each guide
 * carrying its formulas for reconciliation.
 */
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { ProductivityTab } from "@/components/insights/ProductivityTab";
import { ApprovalsTab } from "@/components/insights/ApprovalsTab";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Select } from "@/components/ui/Select";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { Skeleton, SkeletonTabBar, SkeletonTabBody } from "@/components/ui/Skeleton";
import { formatMoney } from "@/lib/currency";
import { statusBadgeClass } from "@/lib/status-colors";
import {
  biExportUrl,
  formatDeltaPercent,
  formatMinutes,
  formatPercent,
  getCashFlow,
  getClientProfitability,
  getDataQuality,
  getDrillExpenses,
  getDrillInvoices,
  getDrillOperatingCosts,
  getDrillPayments,
  getDrillTimeEntries,
  getProjectProfitability,
  getReceivablesAging,
  type BiPeriodParams,
} from "@/lib/bi/api";
import type {
  AgingBucketKey,
  CashFlow,
  ClientProfitability,
  DataQuality,
  DraftBacklog,
  DrillExpenseRow,
  DrillInvoiceRow,
  DrillPaymentRow,
  DrillTimeEntryRow,
  ProjectProfitability,
  ReceivablesAging,
} from "@/lib/bi/types";

const TABS = [
  "projects",
  "clients",
  "cashFlow",
  "aging",
  "productivity",
  "approvals",
  "dataQuality",
] as const;
type TabKey = (typeof TABS)[number];

function permissionFor(tab: TabKey): string {
  // BI-2 (FE-066): productivity follows workload.view — Team Member
  // reaches only this tab and only their own row (backend-pinned).
  if (tab === "productivity") return "workload.view";
  // BI-3 (FE-068): approvals gate is portal.approvals.manage or a
  // Team Member scoped to visible projects; canSeeTab handles the
  // role half, the backend controller enforces both.
  if (tab === "approvals") return "portal.approvals.manage";
  return tab === "cashFlow" || tab === "aging"
    ? "invoices.view"
    : "projects.profitability.view";
}

type DrillRequest =
  | { kind: "invoices"; title: string; params: Parameters<typeof getDrillInvoices>[0] }
  | { kind: "payments"; title: string; params: Parameters<typeof getDrillPayments>[0] }
  | { kind: "time"; title: string; params: Parameters<typeof getDrillTimeEntries>[0] }
  | { kind: "expenses"; title: string; params: Parameters<typeof getDrillExpenses>[0] }
  | { kind: "operating"; title: string; params: Parameters<typeof getDrillOperatingCosts>[0] };

type T = ReturnType<typeof useTranslations>;

function money(
  value: string | number | null | undefined,
  currency: string,
  locale: string,
): string {
  return formatMoney(value, currency, locale) ?? "—";
}

function profitClass(value: string): string {
  const n = parseFloat(value);
  if (Number.isNaN(n) || n === 0) return "text-foreground";
  return n > 0 ? "text-emerald-600" : "text-red-600";
}

function DeltaChip({
  value,
  locale,
  t,
}: {
  value: number | null;
  locale: string;
  t: T;
}) {
  const formatted = formatDeltaPercent(value, locale);
  if (!formatted) {
    return (
      <span className="text-xs text-muted-foreground">{t("period.noDelta")}</span>
    );
  }
  const positive = (value ?? 0) >= 0;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${
        positive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
      }`}
    >
      {formatted} {t("period.vsPrevious")}
    </span>
  );
}

function StatCard({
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

function DraftBanner({
  backlog,
  currency,
  locale,
  t,
  onView,
}: {
  backlog: DraftBacklog;
  currency: string;
  locale: string;
  t: T;
  onView: () => void;
}) {
  if (backlog.count === 0) return null;
  const oldest =
    backlog.oldest_age_days !== null
      ? t("draftBacklog.oldest", { days: backlog.oldest_age_days })
      : "";
  return (
    <div className="flex flex-col gap-3 rounded-card bg-amber-50 p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
          <Icon name="alert-triangle" className="h-4 w-4 shrink-0" />
          {t("draftBacklog.title")}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-amber-800">
          {t("draftBacklog.body", {
            count: backlog.count,
            total: money(backlog.total, currency, locale),
            oldest,
          })}
        </p>
      </div>
      <button
        type="button"
        onClick={onView}
        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700 motion-reduce:transition-none"
      >
        <Icon name="eye" className="h-4 w-4" />
        {t("draftBacklog.view")}
      </button>
    </div>
  );
}

function LoadingBlock({ loading }: { loading: boolean }) {
  if (!loading) return null;
  return <SkeletonTabBody />;
}

function ErrorBlock({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}

function EmptyBlock({ t }: { t: T }) {
  return (
    <div className="flex min-h-[160px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
      <p className="text-sm text-muted-foreground">{t("empty")}</p>
    </div>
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

/** Shared tab loader: fetch on period change, 403 hides the tab. */
function useTabData<TData>(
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

type TabProps = {
  period: BiPeriodParams;
  currency: string;
  locale: string;
  t: T;
  onForbidden: () => void;
  openDrill: (drill: DrillRequest) => void;
};

/**
 * Lat 3 (BI-103) operating-profit layer: project profit minus
 * internal-time cost minus agency operating costs. A period with
 * no operating record shows "not recorded", never a fake zero;
 * incomplete reasons and the salary double-count risk render
 * beside the numbers they qualify.
 */
function OperatingSection({
  data,
  period,
  currency,
  locale,
  t,
  openDrill,
}: {
  data: ProjectProfitability;
  period: BiPeriodParams;
  currency: string;
  locale: string;
  t: T;
  openDrill: (drill: DrillRequest) => void;
}) {
  const tCosts = useTranslations("OperatingCosts");
  const operating = data.operating;
  const previous = data.previous_operating;
  const delta =
    operating.operating_profit !== null && previous.operating_profit !== null
      ? (() => {
          const prev = parseFloat(previous.operating_profit);
          if (prev === 0) return null;
          return (
            ((parseFloat(operating.operating_profit) - prev) / Math.abs(prev)) * 100
          );
        })()
      : null;
  const reasonText = (reason: string) =>
    reason === "operating_costs_partial_coverage"
      ? t("operating.reasons.operating_costs_partial_coverage", {
          covered: operating.coverage.months_covered,
          months: operating.coverage.months_in_period,
        })
      : t(`operating.reasons.${reason}` as never);

  return (
    <section className="space-y-3 rounded-card bg-card p-4 shadow-soft sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t("operating.title")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("operating.subtitle")}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() =>
              openDrill({
                kind: "operating",
                title: t("drill.operatingCosts"),
                params: period,
              })
            }
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
          >
            <Icon name="wallet" className="h-4 w-4" />
            {t("operating.viewRecords")}
          </button>
          <a
            href={biExportUrl("operating", { ...period, locale })}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
          >
            <Icon name="download" className="h-4 w-4" />
            {t("operating.exportCsv")}
          </a>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label={t("operating.projectProfit")}
          value={money(operating.project_profit, currency, locale)}
          valueClass={profitClass(operating.project_profit)}
        />
        <StatCard
          label={t("operating.internalTimeCost")}
          value={`−${money(operating.internal_time_cost, currency, locale)}`}
          sub={
            <span className="text-xs text-muted-foreground">
              {formatMinutes(operating.internal_minutes)}
            </span>
          }
        />
        <StatCard
          label={t("operating.operatingCosts")}
          value={
            operating.operating_costs_total !== null
              ? `−${money(operating.operating_costs_total, currency, locale)}`
              : t("operating.notRecorded")
          }
          valueClass={
            operating.operating_costs_total !== null
              ? "text-foreground"
              : "text-amber-700"
          }
        />
        <StatCard
          label={t("operating.operatingProfit")}
          value={
            operating.operating_profit !== null
              ? money(operating.operating_profit, currency, locale)
              : t("operating.notRecorded")
          }
          valueClass={
            operating.operating_profit !== null
              ? profitClass(operating.operating_profit)
              : "text-amber-700"
          }
          sub={<DeltaChip value={delta} locale={locale} t={t} />}
        />
      </div>
      {!operating.complete ? (
        <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p className="flex items-center gap-2 font-medium">
            <Icon name="alert-triangle" className="h-4 w-4 shrink-0" />
            {t("operating.incompleteTitle")}
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {operating.incomplete_reasons.map((reason) => (
              <li key={reason}>{reasonText(reason)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {operating.double_count_risk ? (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
          {t("operating.doubleCount", {
            total: money(operating.includes_staff_cost_total, currency, locale),
          })}
        </p>
      ) : null}
      {operating.has_manual_conversion ? (
        <p className="text-xs text-muted-foreground">
          {t("operating.manualConversion")}
        </p>
      ) : null}
      {operating.operating_costs_recorded ? (
        <div>
          <p className="mb-2 text-sm font-medium">{t("operating.byCategory")}</p>
          <ul className="divide-y divide-slate-100">
            {operating.by_category
              .filter((row) => row.count > 0)
              .map((row) => (
                <li
                  key={row.category}
                  className="flex min-w-0 items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="min-w-0 truncate">
                    {tCosts(`categories.${row.category}`)}
                    <span className="text-muted-foreground"> · {row.count}</span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {money(row.total, currency, locale)}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function ProjectsTab({ period, currency, locale, t, onForbidden, openDrill }: TabProps) {
  const tProjects = useTranslations("Projects");
  const [sort, setSort] = useState("profit");
  const { data, loading, error } = useTabData<ProjectProfitability>(
    () => getProjectProfitability({ ...period, sort }),
    [period.from, period.to, sort],
    onForbidden,
    t,
  );

  const drillItems = (row: ProjectProfitability["rows"][number]) => [
    {
      label: t("drill.invoices"),
      icon: "receipt",
      onClick: () =>
        openDrill({
          kind: "invoices",
          title: `${t("drill.invoices")} · ${row.project_name}`,
          params: { kind: "issued", ...period, project_id: row.project_id },
        }),
    },
    {
      label: t("drill.timeEntries"),
      icon: "clock",
      onClick: () =>
        openDrill({
          kind: "time",
          title: `${t("drill.timeEntries")} · ${row.project_name}`,
          params: { ...period, project_id: row.project_id },
        }),
    },
    {
      label: t("drill.expenses"),
      icon: "wallet",
      onClick: () =>
        openDrill({
          kind: "expenses",
          title: `${t("drill.expenses")} · ${row.project_name}`,
          params: { ...period, project_id: row.project_id },
        }),
    },
    {
      label: t("drill.payments"),
      icon: "check",
      onClick: () =>
        openDrill({
          kind: "payments",
          title: `${t("drill.payments")} · ${row.project_name}`,
          params: { ...period, project_id: row.project_id },
        }),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{t("projects.sort")}</span>
          <Select
            value={sort}
            onValueChange={setSort}
            ariaLabel={t("projects.sort")}
            className="w-52"
            options={[
              { value: "profit", label: t("projects.sortProfit") },
              { value: "margin_percent", label: t("projects.sortMargin") },
              { value: "revenue", label: t("projects.sortRevenue") },
            ]}
          />
        </div>
        <ExportLink
          t={t}
          href={biExportUrl("projects", { ...period, sort, locale })}
        />
      </div>
      <ErrorBlock message={error} />
      <LoadingBlock loading={loading} />
      {data ? (
        <>
          <DraftBanner
            backlog={data.draft_backlog}
            currency={currency}
            locale={locale}
            t={t}
            onView={() =>
              openDrill({
                kind: "invoices",
                title: t("drill.draftInvoices"),
                params: { kind: "draft" },
              })
            }
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t("metrics.revenue")}
              value={money(data.totals.revenue, currency, locale)}
              sub={<DeltaChip value={data.delta_percent.revenue} locale={locale} t={t} />}
            />
            <StatCard
              label={t("metrics.profit")}
              value={money(data.totals.profit, currency, locale)}
              valueClass={profitClass(data.totals.profit)}
              sub={<DeltaChip value={data.delta_percent.profit} locale={locale} t={t} />}
            />
            <StatCard
              label={t("metrics.margin")}
              value={formatPercent(data.totals.margin_percent, locale) ?? "—"}
            />
            <StatCard
              label={t("metrics.collected")}
              value={money(data.totals.collected, currency, locale)}
              sub={<DeltaChip value={data.delta_percent.collected} locale={locale} t={t} />}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("period.previous", {
              from: data.previous_from,
              to: data.previous_to,
            })}
          </p>
          <OperatingSection
            data={data}
            period={period}
            currency={currency}
            locale={locale}
            t={t}
            openDrill={openDrill}
          />
          {data.rows.length === 0 ? (
            <EmptyBlock t={t} />
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
                <table className="w-full table-fixed border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50/60">
                      {[
                        ["projects.project", "w-[26%] text-left"],
                        ["metrics.revenue", "w-[15%] text-right"],
                        ["metrics.profit", "w-[15%] text-right"],
                        ["metrics.margin", "w-[11%] text-right"],
                        ["metrics.lifetimeProfit", "w-[16%] text-right"],
                        ["metrics.collected", "w-[13%] text-right"],
                      ].map(([key, cls]) => (
                        <th
                          key={key}
                          className={`${cls} truncate whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`}
                        >
                          {t(key)}
                        </th>
                      ))}
                      <th className="w-[4%] px-2 py-3" aria-label={t("drill.invoices")} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.rows.map((row) => (
                      <tr key={row.project_id} className="hover:bg-slate-50/60">
                        <td className="min-w-0 px-4 py-3">
                          <p className="truncate font-medium">{row.project_name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.client_name ?? "—"} ·{" "}
                            {tProjects(`statuses.${row.status}` as never)}
                          </p>
                          {row.missing_snapshot_minutes > 0 ? (
                            <p className="mt-0.5 truncate text-xs text-amber-700">
                              {t("projects.missingSnapshot", {
                                duration: formatMinutes(row.missing_snapshot_minutes),
                                count: row.missing_snapshot_entries,
                              })}
                            </p>
                          ) : null}
                          {row.estimate ? (
                            <p className={`mt-0.5 truncate text-xs ${row.estimate.status === "over_100" ? "text-red-700" : row.estimate.status === "warning_80" || row.estimate.status === "not_set" ? "text-amber-700" : "text-muted-foreground"}`}>
                              {row.estimate.project_estimated_minutes === null
                                ? t("projects.estimateNotSet")
                                : t("projects.estimateLine", {
                                    estimated: formatMinutes(row.estimate.project_estimated_minutes),
                                    logged: formatMinutes(row.estimate.logged_minutes),
                                    used: Math.round(row.estimate.used_percent ?? 0),
                                  })}
                            </p>
                          ) : null}
                          {row.has_manual_conversion ? (
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {t("projects.manualConversion")}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {money(row.revenue, currency, locale)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-medium tabular-nums ${profitClass(row.profit)}`}
                        >
                          {money(row.profit, currency, locale)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatPercent(row.margin_percent, locale) ?? "—"}
                        </td>
                        <td
                          className={`px-4 py-3 text-right tabular-nums ${profitClass(row.lifetime.profit)}`}
                        >
                          {money(row.lifetime.profit, currency, locale)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {money(row.collected, currency, locale)}
                        </td>
                        <td className="px-2 py-3 text-right">
                          <ActionMenu items={drillItems(row)} />
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50/60 font-medium">
                      <td className="px-4 py-3">{t("total")}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {money(data.totals.revenue, currency, locale)}
                      </td>
                      <td className={`px-4 py-3 text-right tabular-nums ${profitClass(data.totals.profit)}`}>
                        {money(data.totals.profit, currency, locale)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatPercent(data.totals.margin_percent, locale) ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground">—</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {money(data.totals.collected, currency, locale)}
                      </td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="space-y-3 md:hidden">
                {data.rows.map((row) => (
                  <article
                    key={row.project_id}
                    className="min-w-0 rounded-card bg-card p-4 shadow-soft"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{row.project_name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {row.client_name ?? "—"}
                        </p>
                      </div>
                      <ActionMenu items={drillItems(row)} />
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      {(
                        [
                          ["metrics.revenue", money(row.revenue, currency, locale)],
                          ["metrics.profit", money(row.profit, currency, locale)],
                          [
                            "metrics.margin",
                            formatPercent(row.margin_percent, locale) ?? "—",
                          ],
                          [
                            "metrics.lifetimeProfit",
                            money(row.lifetime.profit, currency, locale),
                          ],
                        ] as const
                      ).map(([key, value]) => (
                        <div key={key} className="min-w-0">
                          <dt className="truncate text-xs text-muted-foreground">
                            {t(key)}
                          </dt>
                          <dd className="truncate font-medium tabular-nums">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      {t("projects.detail", {
                        timeCost: money(row.time_cost, currency, locale),
                        internal: money(row.internal_expenses, currency, locale),
                        markup: money(row.pass_through_markup, currency, locale),
                        draft: money(row.draft_total, currency, locale),
                      })}
                    </p>
                    {row.estimate ? (
                      <p className={`mt-1 text-xs ${row.estimate.status === "over_100" ? "text-red-700" : row.estimate.status === "warning_80" || row.estimate.status === "not_set" ? "text-amber-700" : "text-muted-foreground"}`}>
                        {row.estimate.project_estimated_minutes === null
                          ? t("projects.estimateNotSet")
                          : t("projects.estimateLine", {
                              estimated: formatMinutes(row.estimate.project_estimated_minutes),
                              logged: formatMinutes(row.estimate.logged_minutes),
                              used: Math.round(row.estimate.used_percent ?? 0),
                            })}
                      </p>
                    ) : null}
                    {row.missing_snapshot_minutes > 0 ? (
                      <p className="mt-1 text-xs text-amber-700">
                        {t("projects.missingSnapshot", {
                          duration: formatMinutes(row.missing_snapshot_minutes),
                          count: row.missing_snapshot_entries,
                        })}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}

function ClientsTab({ period, currency, locale, t, onForbidden, openDrill }: TabProps) {
  const { data, loading, error } = useTabData<ClientProfitability>(
    () => getClientProfitability(period),
    [period.from, period.to],
    onForbidden,
    t,
  );

  const drillItems = (row: ClientProfitability["rows"][number]) => [
    {
      label: t("drill.invoices"),
      icon: "receipt",
      onClick: () =>
        openDrill({
          kind: "invoices",
          title: `${t("drill.invoices")} · ${row.client_name ?? ""}`,
          params: {
            kind: "issued",
            ...period,
            client_id: row.client_id ?? undefined,
          },
        }),
    },
    {
      label: t("drill.payments"),
      icon: "check",
      onClick: () =>
        openDrill({
          kind: "payments",
          title: `${t("drill.payments")} · ${row.client_name ?? ""}`,
          params: { ...period, client_id: row.client_id ?? undefined },
        }),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ExportLink t={t} href={biExportUrl("clients", { ...period, locale })} />
      </div>
      <ErrorBlock message={error} />
      <LoadingBlock loading={loading} />
      {data ? (
        data.rows.length === 0 ? (
          <EmptyBlock t={t} />
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
              <table className="w-full table-fixed border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50/60">
                    {[
                      ["clients.client", "w-[24%] text-left"],
                      ["clients.projectCount", "w-[11%] text-right"],
                      ["metrics.revenue", "w-[16%] text-right"],
                      ["clients.revenueShare", "w-[14%] text-right"],
                      ["metrics.profit", "w-[16%] text-right"],
                      ["metrics.margin", "w-[11%] text-right"],
                    ].map(([key, cls]) => (
                      <th
                        key={key}
                        className={`${cls} truncate whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`}
                      >
                        {t(key)}
                      </th>
                    ))}
                    <th className="w-[8%] px-2 py-3" aria-label={t("drill.invoices")} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((row) => (
                    <tr key={String(row.client_id)} className="hover:bg-slate-50/60">
                      <td className="truncate px-4 py-3 font-medium">
                        {row.client_name ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {row.project_count}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {money(row.revenue, currency, locale)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatPercent(row.revenue_share_percent, locale) ?? "—"}
                      </td>
                      <td className={`px-4 py-3 text-right font-medium tabular-nums ${profitClass(row.profit)}`}>
                        {money(row.profit, currency, locale)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatPercent(row.margin_percent, locale) ?? "—"}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <ActionMenu items={drillItems(row)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 md:hidden">
              {data.rows.map((row) => (
                <article
                  key={String(row.client_id)}
                  className="min-w-0 rounded-card bg-card p-4 shadow-soft"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <p className="min-w-0 truncate font-medium">
                      {row.client_name ?? "—"}
                    </p>
                    <ActionMenu items={drillItems(row)} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    {(
                      [
                        ["metrics.revenue", money(row.revenue, currency, locale)],
                        ["metrics.profit", money(row.profit, currency, locale)],
                        [
                          "clients.revenueShare",
                          formatPercent(row.revenue_share_percent, locale) ?? "—",
                        ],
                        [
                          "metrics.margin",
                          formatPercent(row.margin_percent, locale) ?? "—",
                        ],
                      ] as const
                    ).map(([key, value]) => (
                      <div key={key} className="min-w-0">
                        <dt className="truncate text-xs text-muted-foreground">
                          {t(key)}
                        </dt>
                        <dd className="truncate font-medium tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
          </>
        )
      ) : null}
    </div>
  );
}

function CashFlowTab({ period, currency, locale, t, onForbidden, openDrill }: TabProps) {
  const { data, loading, error } = useTabData<CashFlow>(
    () => getCashFlow(period),
    [period.from, period.to],
    onForbidden,
    t,
  );
  const maxMonth = data
    ? Math.max(
        1,
        ...data.months.flatMap((m) => [parseFloat(m.issued), parseFloat(m.collected)]),
      )
    : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() =>
            openDrill({
              kind: "invoices",
              title: t("drill.invoices"),
              params: { kind: "issued", ...period },
            })
          }
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
        >
          <Icon name="receipt" className="h-4 w-4" />
          {t("cashFlow.viewIssued")}
        </button>
        <button
          type="button"
          onClick={() =>
            openDrill({ kind: "payments", title: t("drill.payments"), params: period })
          }
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
        >
          <Icon name="check" className="h-4 w-4" />
          {t("cashFlow.viewPayments")}
        </button>
        <ExportLink t={t} href={biExportUrl("cashFlow", { ...period, locale })} />
      </div>
      <ErrorBlock message={error} />
      <LoadingBlock loading={loading} />
      {data ? (
        <>
          <DraftBanner
            backlog={data.draft_backlog}
            currency={currency}
            locale={locale}
            t={t}
            onView={() =>
              openDrill({
                kind: "invoices",
                title: t("drill.draftInvoices"),
                params: { kind: "draft" },
              })
            }
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t("metrics.issued")}
              value={money(data.totals.issued, currency, locale)}
              sub={<DeltaChip value={data.delta_percent.issued} locale={locale} t={t} />}
            />
            <StatCard
              label={t("metrics.collected")}
              value={money(data.totals.collected, currency, locale)}
              valueClass="text-emerald-600"
              sub={<DeltaChip value={data.delta_percent.collected} locale={locale} t={t} />}
            />
            <StatCard
              label={t("metrics.collectionRate")}
              value={formatPercent(data.totals.collection_rate_percent, locale) ?? "—"}
            />
            <StatCard
              label={t("metrics.draft")}
              value={money(data.totals.draft, currency, locale)}
              valueClass="text-amber-700"
            />
          </div>
          {/* Mobile: one card per month — the fixed table squeezed the
              month column into broken lines at phone widths. */}
          <div className="space-y-3 sm:hidden">
            {data.months.map((month) => (
              <article
                key={month.month}
                className="min-w-0 rounded-card bg-card p-4 shadow-soft"
              >
                <p className="font-medium tabular-nums">{month.month}</p>
                <dl className="mt-3 space-y-2 text-sm">
                  {(
                    [
                      ["metrics.issued", month.issued, "bg-primary/70"],
                      ["metrics.collected", month.collected, "bg-emerald-500/70"],
                    ] as const
                  ).map(([key, value, barClass]) => (
                    <div key={key} className="min-w-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="min-w-0 truncate text-muted-foreground">
                          {t(key)}
                        </dt>
                        <dd className="shrink-0 font-medium tabular-nums">
                          {money(value, currency, locale)}
                        </dd>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`mt-1 block h-2 rounded-full ${barClass}`}
                        style={{
                          width: `${Math.max(2, (parseFloat(value) / maxMonth) * 100)}%`,
                        }}
                      />
                    </div>
                  ))}
                </dl>
              </article>
            ))}
            <article className="min-w-0 rounded-card bg-slate-50/60 p-4 shadow-soft">
              <p className="font-medium">{t("total")}</p>
              <dl className="mt-3 space-y-2 text-sm">
                {(
                  [
                    ["metrics.issued", data.totals.issued],
                    ["metrics.collected", data.totals.collected],
                  ] as const
                ).map(([key, value]) => (
                  <div
                    key={key}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <dt className="min-w-0 truncate text-muted-foreground">
                      {t(key)}
                    </dt>
                    <dd className="shrink-0 font-medium tabular-nums">
                      {money(value, currency, locale)}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          </div>
          <div className="hidden overflow-hidden rounded-card bg-card shadow-soft sm:block">
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/60">
                  <th className="w-[18%] truncate whitespace-nowrap px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("cashFlow.month")}
                  </th>
                  <th className="w-[41%] truncate whitespace-nowrap px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("metrics.issued")}
                  </th>
                  <th className="w-[41%] truncate whitespace-nowrap px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("metrics.collected")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.months.map((month) => (
                  <tr key={month.month}>
                    <td className="px-4 py-3 font-medium tabular-nums">{month.month}</td>
                    {([month.issued, month.collected] as const).map((value, index) => (
                      <td key={index} className="px-4 py-3">
                        <div className="flex items-center justify-end gap-3">
                          <span
                            aria-hidden="true"
                            className={`hidden h-2 rounded-full sm:block ${
                              index === 0 ? "bg-primary/70" : "bg-emerald-500/70"
                            }`}
                            style={{
                              width: `${Math.max(2, (parseFloat(value) / maxMonth) * 96)}px`,
                            }}
                          />
                          <span className="tabular-nums">
                            {money(value, currency, locale)}
                          </span>
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="bg-slate-50/60 font-medium">
                  <td className="px-4 py-3">{t("total")}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {money(data.totals.issued, currency, locale)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {money(data.totals.collected, currency, locale)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}

const BUCKET_LABEL: Record<AgingBucketKey, string> = {
  "1_30": "aging.bucket1_30",
  "31_60": "aging.bucket31_60",
  "61_90": "aging.bucket61_90",
  over_90: "aging.bucketOver_90",
};

function AgingTab({ currency, locale, t, onForbidden, openDrill }: TabProps) {
  const { data, loading, error } = useTabData<ReceivablesAging>(
    () => getReceivablesAging(),
    [],
    onForbidden,
    t,
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ExportLink t={t} href={biExportUrl("aging", { locale })} />
      </div>
      <ErrorBlock message={error} />
      <LoadingBlock loading={loading} />
      {data ? (
        <>
          <DraftBanner
            backlog={data.draft_backlog}
            currency={currency}
            locale={locale}
            t={t}
            onView={() =>
              openDrill({
                kind: "invoices",
                title: t("drill.draftInvoices"),
                params: { kind: "draft" },
              })
            }
          />
          <p className="text-sm text-muted-foreground">{t("aging.note")}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <StatCard
              label={t("metrics.outstanding")}
              value={money(data.outstanding_total, currency, locale)}
            />
            <StatCard
              label={t("metrics.notYetDue")}
              value={money(data.not_yet_due_total, currency, locale)}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.aging.map((bucket) => (
              <button
                key={bucket.bucket}
                type="button"
                onClick={() =>
                  openDrill({
                    kind: "invoices",
                    title: `${t("drill.overdueInvoices")} · ${t(BUCKET_LABEL[bucket.bucket])}`,
                    params: { kind: "overdue", bucket: bucket.bucket },
                  })
                }
                className="min-w-0 cursor-pointer rounded-card bg-card p-4 text-left shadow-soft transition-colors hover:bg-slate-50 motion-reduce:transition-none sm:p-5"
              >
                <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t(BUCKET_LABEL[bucket.bucket])}
                </p>
                <p
                  className={`mt-2 truncate text-2xl font-semibold tabular-nums ${
                    parseFloat(bucket.amount) > 0 ? "text-red-600" : "text-foreground"
                  }`}
                >
                  {money(bucket.amount, currency, locale)}
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {t("aging.invoiceCount", { count: bucket.invoice_count })}
                </p>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function DataQualityTab({ period, currency, locale, t, onForbidden, openDrill }: TabProps) {
  const { data, loading, error } = useTabData<DataQuality>(
    () => getDataQuality(period),
    [period.from, period.to],
    onForbidden,
    t,
  );

  return (
    <div className="space-y-4">
      <ErrorBlock message={error} />
      <LoadingBlock loading={loading} />
      {data ? (
        <>
          <DraftBanner
            backlog={data.draft_backlog}
            currency={currency}
            locale={locale}
            t={t}
            onView={() =>
              openDrill({
                kind: "invoices",
                title: t("drill.draftInvoices"),
                params: { kind: "draft" },
              })
            }
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label={t("dataQuality.coverage")}
              value={formatPercent(data.snapshot_coverage_percent, locale) ?? "—"}
              sub={
                <span className="text-xs text-muted-foreground">
                  {t("dataQuality.coverageNote")}
                </span>
              }
            />
            <StatCard
              label={t("dataQuality.missingSnapshot")}
              value={formatMinutes(data.missing_snapshot_minutes)}
              valueClass={
                data.missing_snapshot_minutes > 0 ? "text-amber-700" : "text-foreground"
              }
              sub={
                <span className="text-xs text-muted-foreground">
                  {t("dataQuality.missingSnapshotNote", {
                    count: data.missing_snapshot_entries,
                  })}
                </span>
              }
            />
            <StatCard
              label={t("dataQuality.unbilled")}
              value={formatMinutes(data.unbilled_billable_minutes)}
              sub={
                <span className="text-xs text-muted-foreground">
                  {t("dataQuality.unbilledNote", {
                    count: data.unbilled_billable_entries,
                    value: money(data.unbilled_estimated_value, currency, locale),
                    missingRate: formatMinutes(data.unbilled_missing_rate_minutes),
                  })}
                </span>
              }
            />
            <StatCard
              label={t("dataQuality.missingEstimate")}
              value={String(data.active_projects_missing_estimate)}
              sub={
                <span className="text-xs text-muted-foreground">
                  {t("dataQuality.missingEstimateNote")}
                </span>
              }
            />
            <StatCard
              label={t("dataQuality.costNoInvoice")}
              value={String(data.projects_with_cost_no_invoice)}
              sub={
                <span className="text-xs text-muted-foreground">
                  {t("dataQuality.costNoInvoiceNote")}
                </span>
              }
            />
            <StatCard
              label={t("dataQuality.manualConversion")}
              value={String(data.manual_conversion_expenses)}
              sub={
                <span className="text-xs text-muted-foreground">
                  {t("dataQuality.manualConversionNote")}
                </span>
              }
            />
            <StatCard
              label={t("dataQuality.operatingCosts")}
              value={
                data.operating_costs_recorded
                  ? money(data.operating_costs_total, currency, locale)
                  : t("operating.notRecorded")
              }
              valueClass={
                data.operating_costs_recorded ? "text-foreground" : "text-amber-700"
              }
              sub={
                <span className="text-xs text-muted-foreground">
                  {data.operating_costs_recorded
                    ? t("dataQuality.operatingCostsNote", {
                        count: data.operating_costs_count,
                        covered: data.operating_coverage_months,
                        months: data.operating_period_months,
                      })
                    : t("dataQuality.operatingNotRecorded")}
                  {data.operating_double_count_risk
                    ? ` ${t("dataQuality.operatingDoubleCount")}`
                    : ""}
                </span>
              }
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

type DrillData =
  | { kind: "invoices"; rows: DrillInvoiceRow[]; total: string }
  | { kind: "payments"; rows: DrillPaymentRow[]; total: string }
  | {
      kind: "time";
      rows: DrillTimeEntryRow[];
      total: string;
      missingMinutes: number;
    }
  | { kind: "expenses"; rows: DrillExpenseRow[]; total: string }
  | {
      kind: "operating";
      rows: import("@/lib/operating-costs/types").OperatingCost[];
      total: string;
    };

function DrillDialog({
  drill,
  currency,
  locale,
  t,
  onClose,
}: {
  drill: DrillRequest;
  currency: string;
  locale: string;
  t: T;
  onClose: () => void;
}) {
  const tInvoices = useTranslations("Finance");
  const tCosts = useTranslations("OperatingCosts");
  const [data, setData] = useState<DrillData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let next: DrillData;
        if (drill.kind === "invoices") {
          const res = await getDrillInvoices(drill.params);
          next = { kind: "invoices", rows: res.rows, total: res.total };
        } else if (drill.kind === "payments") {
          const res = await getDrillPayments(drill.params);
          next = { kind: "payments", rows: res.rows, total: res.total };
        } else if (drill.kind === "time") {
          const res = await getDrillTimeEntries(drill.params);
          next = {
            kind: "time",
            rows: res.rows,
            total: res.total_cost,
            missingMinutes: res.missing_snapshot_minutes,
          };
        } else if (drill.kind === "operating") {
          const res = await getDrillOperatingCosts(drill.params);
          next = { kind: "operating", rows: res.rows, total: res.total };
        } else {
          const res = await getDrillExpenses(drill.params);
          next = {
            kind: "expenses",
            rows: res.rows,
            total: res.rows
              .reduce((sum, row) => sum + parseFloat(row.converted_amount), 0)
              .toFixed(2),
          };
        }
        if (!cancelled) setData(next);
      } catch {
        if (!cancelled) setError(t("errors.loadFailed"));
      }
    })();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelled = true;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drill, onClose, t]);

  const date = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
          new Date(`${value.slice(0, 10)}T00:00:00`),
        )
      : "—";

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
          <ErrorBlock message={error} />
          {!data && !error ? (
            <Skeleton className="h-40 w-full" />
          ) : data && data.rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("drill.empty")}
            </p>
          ) : data ? (
            <>
              <ul className="divide-y divide-slate-100">
                {data.kind === "invoices"
                  ? data.rows.map((row) => (
                      <li key={row.id} className="min-w-0 py-3">
                        <div className="flex min-w-0 items-center justify-between gap-3">
                          <p className="min-w-0 truncate text-sm font-medium">
                            {row.number}
                            <span className="text-muted-foreground">
                              {" "}
                              · {row.client_name ?? "—"}
                              {row.project_name ? ` · ${row.project_name}` : ""}
                            </span>
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(row.status)}`}
                          >
                            {tInvoices(`statuses.${row.status}` as never)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {t("drill.issueDate")} {date(row.issue_date)} ·{" "}
                          {t("drill.dueDate")} {date(row.due_date)}
                          {row.days_overdue > 0
                            ? ` · ${t("drill.daysOverdue", { days: row.days_overdue })}`
                            : ""}
                        </p>
                        <p className="mt-1 text-sm tabular-nums">
                          {money(row.total, currency, locale)}
                          <span className="text-muted-foreground">
                            {" "}
                            · {t("drill.balance")}{" "}
                            {money(row.balance_due, currency, locale)}
                          </span>
                        </p>
                      </li>
                    ))
                  : data.kind === "payments"
                    ? data.rows.map((row) => (
                        <li
                          key={row.id}
                          className="flex min-w-0 items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {row.invoice_number ?? "—"}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {t("drill.paidOn")} {date(row.paid_on)}
                              {row.method ? ` · ${row.method}` : ""}
                            </p>
                          </div>
                          <p className="shrink-0 text-sm font-semibold tabular-nums">
                            {money(row.amount, currency, locale)}
                          </p>
                        </li>
                      ))
                    : data.kind === "time"
                      ? data.rows.map((row) => (
                          <li
                            key={row.id}
                            className="flex min-w-0 items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {row.member_name ?? "—"}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {date(row.started_at)} ·{" "}
                                {formatMinutes(row.duration_minutes)}
                                {row.billable ? ` · ${t("drill.billable")}` : ""}
                              </p>
                            </div>
                            <p className="shrink-0 text-right text-sm tabular-nums">
                              {row.cost !== null ? (
                                money(row.cost, currency, locale)
                              ) : (
                                <span className="text-amber-700">{t("drill.noRate")}</span>
                              )}
                              {row.cost_rate_snapshot !== null ? (
                                <span className="block text-xs text-muted-foreground">
                                  {t("drill.rate")}{" "}
                                  {money(row.cost_rate_snapshot, currency, locale)}/h
                                </span>
                              ) : null}
                            </p>
                          </li>
                        ))
                      : data.kind === "operating"
                        ? data.rows.map((row) => (
                            <li
                              key={row.id}
                              className="flex min-w-0 items-center justify-between gap-3 py-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">
                                  {row.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {tCosts(`categories.${row.category}`)} ·{" "}
                                  {date(row.period_start)} – {date(row.period_end)}
                                  {row.includes_staff_cost
                                    ? ` · ${tCosts("staffCostChip")}`
                                    : ""}
                                  {row.currency !== currency
                                    ? ` · ${t("drill.original")} ${money(row.amount, row.currency, locale)}`
                                    : ""}
                                </p>
                              </div>
                              <p className="shrink-0 text-sm font-semibold tabular-nums">
                                {money(row.converted_amount, currency, locale)}
                              </p>
                            </li>
                          ))
                        : data.rows.map((row) => (
                          <li
                            key={row.id}
                            className="flex min-w-0 items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {row.description || row.category}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {row.kind === "pass_through"
                                  ? t("drill.kindPassThrough")
                                  : t("drill.kindInternal")}{" "}
                                · {date(row.spent_on)} · {t("drill.original")}{" "}
                                {money(row.amount, row.currency, locale)}
                                {row.markup_percent > 0
                                  ? ` · ${t("drill.markup", { percent: row.markup_percent })} ${money(row.markup_amount, currency, locale)}`
                                  : ""}
                              </p>
                            </div>
                            <p className="shrink-0 text-sm font-semibold tabular-nums">
                              {money(row.converted_amount, currency, locale)}
                            </p>
                          </li>
                        ))}
              </ul>
              {data.kind === "time" && data.missingMinutes > 0 ? (
                <p className="mt-3 text-xs text-amber-700">
                  {t("drill.missingSnapshotNote", {
                    duration: formatMinutes(data.missingMinutes),
                  })}
                </p>
              ) : null}
              <p className="mt-4 border-t border-slate-100 pt-3 text-right text-sm font-semibold tabular-nums">
                {t("total")}: {money(data.total, currency, locale)}
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function defaultPeriod(months = 6): { from: string; to: string } {
  const today = new Date();
  const to = today.toISOString().slice(0, 10);
  const fromDate = new Date(today.getFullYear(), today.getMonth() - (months - 1), 1);
  const from = `${fromDate.getFullYear()}-${String(fromDate.getMonth() + 1).padStart(2, "0")}-01`;
  return { from, to };
}

export default function InsightsPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("BusinessInsights");
  const c = useTranslations("Common");
  const [hiddenTabs, setHiddenTabs] = useState<Set<TabKey>>(new Set());
  const [activeTab, setActiveTab] = useState<TabKey | undefined>(undefined);
  // DEC-046: tabs stay mounted once visited, so switching back
  // shows the loaded data immediately instead of a cold skeleton.
  const [visitedTabs, setVisitedTabs] = useState<Set<TabKey>>(new Set());
  useEffect(() => {
    if (!activeTab) return;
    setVisitedTabs((prev) => (prev.has(activeTab) ? prev : new Set(prev).add(activeTab)));
  }, [activeTab]);
  const [period, setPeriod] = useState<BiPeriodParams>({});
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [drill, setDrill] = useState<DrillRequest | null>(null);
  const closeDrill = useCallback(() => setDrill(null), []);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const allowedTabs = TABS.filter((tab) => {
    if (hiddenTabs.has(tab) || !session) return false;
    if (tab === "approvals")
      return (
        session.user.permissions.includes("portal.approvals.manage") ||
        session.user.roles.includes("team_member")
      );
    return session.user.permissions.includes(permissionFor(tab));
  });

  useEffect(() => {
    if (!session || allowedTabs.length === 0) return;
    if (activeTab === undefined || !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, hiddenTabs]);

  if (isLoading || !session) {
    // FIX-096 static frame: title, notes and period filter labels
    // render immediately (disabled); allowed tabs are
    // permission-dependent, so the tab bar is a same-height
    // skeleton and only the tab body is a data skeleton.
    return (
      <div className="space-y-6" aria-busy="true">
        <div>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
            <HelpHint
              topics={[
                "biProfitability",
                "biOperatingProfit",
                "biCashFlow",
                "biAging",
                "biCapacityVsBillable",
                "biCommittedWeek",
                "biUnbilledHours",
                "biApprovalResponse",
                "biApprovalRepeat",
                "biApprovalWait",
                "biApprovalLock",
                "biDataQuality",
              ]}
            />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("noteProfitNotCompany")} {t("noteDraftSeparate")}
          </p>
        </div>
        <div className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-soft sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-0 flex-1 sm:max-w-48">
            <label htmlFor="bi-from" className="mb-1 block text-sm font-medium">
              {t("period.from")}
            </label>
            <input
              id="bi-from"
              type="date"
              value={draftFrom}
              disabled
              className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="min-w-0 flex-1 sm:max-w-48">
            <label htmlFor="bi-to" className="mb-1 block text-sm font-medium">
              {t("period.to")}
            </label>
            <input
              id="bi-to"
              type="date"
              value={draftTo}
              disabled
              className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground opacity-50"
          >
            <Icon name="check" className="h-4 w-4" />
            {t("period.apply")}
          </button>
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium opacity-50"
          >
            <Icon name="rotate-ccw" className="h-4 w-4" />
            {t("period.reset")}
          </button>
        </div>
        <SkeletonTabBar count={4} />
        <SkeletonTabBody />
      </div>
    );
  }

  const currency = session.agency.base_currency || "USD";
  const hideTab = (tab: TabKey) => () =>
    setHiddenTabs((prev) => new Set(prev).add(tab));

  const applyPeriod = (event: React.FormEvent) => {
    event.preventDefault();
    if (draftFrom && draftTo && draftFrom > draftTo) {
      setFormError(t("errors.fromAfterTo"));
      return;
    }
    setFormError(null);
    setPeriod({
      from: draftFrom || undefined,
      to: draftTo || undefined,
    });
  };

  const resetPeriod = () => {
    const next = defaultPeriod(
      activeTab === "productivity" || activeTab === "approvals" ? 3 : 6,
    );
    setDraftFrom(next.from);
    setDraftTo(next.to);
    setFormError(null);
    setPeriod(next);
  };

  const tabProps: TabProps = {
    period,
    currency,
    locale,
    t,
    onForbidden: () => {},
    openDrill: setDrill,
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <HelpHint
            topics={[
              "biProfitability",
              "biOperatingProfit",
              "biCashFlow",
              "biAging",
              "biCapacityVsBillable",
              "biCommittedWeek",
              "biUnbilledHours",
              "biApprovalResponse",
              "biApprovalRepeat",
              "biApprovalWait",
              "biApprovalLock",
              "biDataQuality",
            ]}
          />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t("noteProfitNotCompany")} {t("noteDraftSeparate")}
        </p>
      </div>

      {allowedTabs.length === 0 ? (
        <Forbidden />
      ) : (
        <>
          <form
            onSubmit={applyPeriod}
            className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-soft sm:flex-row sm:flex-wrap sm:items-end"
          >
            <div className="min-w-0 flex-1 sm:max-w-48">
              <label
                htmlFor="bi-from"
                className="mb-1 block text-sm font-medium"
              >
                {t("period.from")}
              </label>
              <input
                id="bi-from"
                type="date"
                value={draftFrom}
                onChange={(e) => setDraftFrom(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0 flex-1 sm:max-w-48">
              <label htmlFor="bi-to" className="mb-1 block text-sm font-medium">
                {t("period.to")}
              </label>
              <input
                id="bi-to"
                type="date"
                value={draftTo}
                onChange={(e) => setDraftTo(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 motion-reduce:transition-none"
            >
              <Icon name="check" className="h-4 w-4" />
              {t("period.apply")}
            </button>
            <button
              type="button"
              onClick={resetPeriod}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
            >
              <Icon name="rotate-ccw" className="h-4 w-4" />
              {t(
                activeTab === "productivity" || activeTab === "approvals"
                  ? "period.reset3"
                  : "period.reset",
              )}
            </button>
          </form>
          <ErrorBlock message={formError} />

          <div className="scrollbar-thin flex gap-2 overflow-x-auto overflow-y-hidden border-b border-slate-100">
            {allowedTabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`-mb-px inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors motion-reduce:transition-none ${
                  activeTab === tab
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t(`tabs.${tab}`)}
              </button>
            ))}
          </div>

          {allowedTabs
            .filter((tab) => visitedTabs.has(tab) || tab === activeTab)
            .map((tab) => (
              <div key={tab} className={tab === activeTab ? undefined : "hidden"}>
                {tab === "projects" ? (
                  <ProjectsTab {...tabProps} onForbidden={hideTab("projects")} />
                ) : tab === "clients" ? (
                  <ClientsTab {...tabProps} onForbidden={hideTab("clients")} />
                ) : tab === "cashFlow" ? (
                  <CashFlowTab {...tabProps} onForbidden={hideTab("cashFlow")} />
                ) : tab === "aging" ? (
                  <AgingTab {...tabProps} onForbidden={hideTab("aging")} />
                ) : tab === "productivity" ? (
                  <ProductivityTab
                    period={period}
                    currency={currency}
                    locale={locale}
                    t={t}
                    onForbidden={hideTab("productivity")}
                  />
                ) : tab === "approvals" ? (
                  <ApprovalsTab
                    period={period}
                    currency={currency}
                    locale={locale}
                    timeZone={session.agency.timezone}
                    t={t}
                    onForbidden={hideTab("approvals")}
                  />
                ) : tab === "dataQuality" ? (
                  <DataQualityTab {...tabProps} onForbidden={hideTab("dataQuality")} />
                ) : null}
              </div>
            ))}
        </>
      )}

      {drill ? (
        <DrillDialog
          drill={drill}
          currency={currency}
          locale={locale}
          t={t}
          onClose={closeDrill}
        />
      ) : null}
    </div>
  );
}

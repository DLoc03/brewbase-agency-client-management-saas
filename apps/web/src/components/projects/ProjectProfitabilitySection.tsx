"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Skeleton, useDelayedSkeleton } from "@/components/ui/Skeleton";
import { formatMoney } from "@/lib/currency";
import { formatMinutes, getProjectProfitability } from "@/lib/time/api";
import type { ProjectProfitability } from "@/lib/time/types";

/**
 * Project profitability section (FE-049, DEC-041 RC-3). The UI
 * renders exactly what the API returns: the Owner payload carries
 * the money block, a Project Manager payload carries hours only —
 * the section never second-guesses permissions.
 */
export function ProjectProfitabilitySection({
  projectId,
  refreshKey = 0,
}: {
  projectId: number;
  /** Bumped by the parent after task/expense mutations so the
   *  aggregate refetches instead of going stale until reload. */
  refreshKey?: number;
}) {
  const locale = useLocale();
  const t = useTranslations("Time");

  const [data, setData] = useState<ProjectProfitability | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await getProjectProfitability(projectId));
      setHasLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("profitability.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [projectId, t]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const showSkeleton = useDelayedSkeleton(loading && !hasLoaded);
  const money = data?.money;
  const currency = data?.currency || "USD";
  const fmt = (value: string | number | null | undefined) =>
    formatMoney(value, currency, locale) ?? "—";
  const percent = (value: number | null | undefined) =>
    value === null || value === undefined
      ? "—"
      : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}%`;
  const profitClass = (value: string) =>
    Number(value) < 0 ? "text-red-700" : "text-green-700";

  const statCard = (icon: string, label: string, value: string, valueClass = "") => (
    <div
      key={label}
      className="flex items-center gap-3 rounded-card bg-slate-50 px-4 py-3"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs text-muted-foreground">{label}</span>
        <span className={`block truncate text-lg font-semibold tabular-nums ${valueClass}`}>
          {value}
        </span>
      </span>
    </div>
  );

  const detailRow = (label: string, value: string, valueClass = "") => (
    <div key={label} className="flex items-center justify-between gap-3 py-1.5">
      <span className="min-w-0 truncate text-sm text-muted-foreground">{label}</span>
      <span className={`shrink-0 text-sm font-medium tabular-nums ${valueClass}`}>
        {value}
      </span>
    </div>
  );

  return (
    <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
      <div className="mb-1">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-lg font-semibold">{t("profitability.title")}</h2>
          <HelpHint
            topics={["profitabilityMetrics", "passThroughCosts", "projectHoursMetrics"]}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {money
            ? t("profitability.description")
            : t("profitability.descriptionHours")}
        </p>
      </div>

      {error && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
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

      <div className="mt-4 min-h-[240px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} aria-hidden className="rounded-card bg-slate-50 px-4 py-3">
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="mt-2 h-6 w-2/3" />
                  </div>
                ))}
              </div>
              <div className="hidden lg:block">
                <DataTableSkeleton columns={["w-[40%]", "w-[30%]", "w-[30%]"]} framed={false} />
              </div>
            </div>
          ) : (
            <div className="min-h-[240px]" />
          )
        ) : !data ? null : data.hours.total_minutes === 0 && !money ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="chart-bar" className="h-8 w-8 text-muted-foreground" />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("profitability.empty.title")}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("profitability.empty.description")}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {money && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {statCard("wallet", t("profitability.stats.totalCost"), fmt(money.total_cost))}
                  {statCard(
                    "chart-bar",
                    t("profitability.stats.profitVsInvoiced"),
                    fmt(money.profit_vs_invoiced),
                    profitClass(money.profit_vs_invoiced)
                  )}
                  {statCard(
                    "check",
                    t("profitability.stats.profitVsCollected"),
                    fmt(money.profit_vs_collected),
                    profitClass(money.profit_vs_collected)
                  )}
                  {statCard(
                    "receipt",
                    t("profitability.stats.margin"),
                    percent(money.margin_percent_vs_invoiced)
                  )}
                </div>

                {!money.profit_complete && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    <Icon name="alert-triangle" className="h-3.5 w-3.5" />
                    {t("profitability.profitIncomplete")}
                  </span>
                )}
                {money.unbilled?.has_unbilled && (
                  <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {t("profitability.unbilledWarning", {
                        duration: formatMinutes(money.unbilled.time_minutes),
                        timeValue: fmt(money.unbilled.time_value),
                        expenses: fmt(money.unbilled.expenses_total),
                      })}
                    </span>
                  </div>
                )}
                {money.time_cost_missing_rate_minutes > 0 && (
                  <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {t("profitability.missingRate", {
                        duration: formatMinutes(money.time_cost_missing_rate_minutes),
                        entries: money.time_cost_missing_rate_entries,
                      })}
                    </span>
                  </div>
                )}
                {money.cost_vs_budget_percent !== null &&
                  money.cost_vs_budget_percent > 100 && (
                    <div className="flex items-start gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                      <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{t("profitability.overBudget")}</span>
                    </div>
                  )}

                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="min-w-0">
                    {detailRow(t("profitability.fields.budget"), fmt(money.budget))}
                    {detailRow(t("profitability.fields.invoiced"), fmt(money.invoiced_total))}
                    {detailRow(t("profitability.fields.collected"), fmt(money.collected_total))}
                    {detailRow(t("profitability.fields.timeCost"), fmt(money.time_cost))}
                    {detailRow(
                      t("profitability.fields.internalExpenses"),
                      fmt(money.internal_expenses_total)
                    )}
                    {detailRow(t("profitability.fields.totalCost"), fmt(money.total_cost))}
                    {detailRow(
                      t("profitability.fields.costVsBudget"),
                      percent(money.cost_vs_budget_percent),
                      money.cost_vs_budget_percent !== null &&
                        money.cost_vs_budget_percent > 100
                        ? "text-red-700"
                        : ""
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="pb-1 text-sm font-semibold">
                      {t("profitability.fields.passThrough")}
                    </h3>
                    {detailRow(
                      t("profitability.fields.passThroughSpent"),
                      fmt(money.pass_through.spent_total)
                    )}
                    {detailRow(
                      t("profitability.fields.passThroughBilled"),
                      fmt(money.pass_through.billed_total)
                    )}
                    {detailRow(
                      t("profitability.fields.passThroughUnbilled"),
                      fmt(money.pass_through.unbilled_total)
                    )}
                  </div>
                </div>
              </>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {statCard("clock", t("profitability.fields.hoursTotal"), formatMinutes(data.hours.total_minutes))}
              {statCard("check", t("profitability.fields.hoursBillable"), formatMinutes(data.hours.billable_minutes))}
              {statCard("clock", t("profitability.fields.hoursNonBillable"), formatMinutes(data.hours.non_billable_minutes))}
              {statCard("clock", t("profitability.fields.estimated"), formatMinutes(data.hours.estimated_minutes))}
            </div>

            {data.hours.by_member.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">
                  {t("profitability.byMember")}
                </h3>
                <div className="hidden lg:block">
                  <DataTable
                    framed={false}
                    columns={[
                      {
                        key: "member",
                        header: t("profitability.fields.member"),
                        width: "w-[40%]",
                        render: (r) => (
                          <span className="block truncate font-medium">{r.name ?? "—"}</span>
                        ),
                      },
                      {
                        key: "logged",
                        header: t("profitability.fields.logged"),
                        width: "w-[30%]",
                        cellClassName: "tabular-nums",
                        render: (r) => formatMinutes(r.minutes),
                      },
                      {
                        key: "billable",
                        header: t("profitability.fields.hoursBillable"),
                        width: "w-[30%]",
                        cellClassName: "tabular-nums",
                        render: (r) => formatMinutes(r.billable_minutes),
                      },
                    ]}
                    rows={data.hours.by_member}
                    rowKey={(r) => r.membership_id}
                  />
                </div>
                <div className="space-y-2 lg:hidden">
                  {data.hours.by_member.map((r) => (
                    <div
                      key={r.membership_id}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-card bg-slate-50 px-4 py-3"
                    >
                      <span className="min-w-0 truncate font-medium">{r.name ?? "—"}</span>
                      <span className="shrink-0 text-sm tabular-nums">
                        {formatMinutes(r.minutes)} · {formatMinutes(r.billable_minutes)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.hours.by_task.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">
                  {t("profitability.byTask")}
                </h3>
                <div className="hidden lg:block">
                  <DataTable
                    framed={false}
                    columns={[
                      {
                        key: "task",
                        header: t("profitability.fields.task"),
                        width: "w-[40%]",
                        render: (r) => (
                          <span className="block truncate font-medium" title={r.title}>
                            {r.title}
                          </span>
                        ),
                      },
                      {
                        key: "estimated",
                        header: t("profitability.fields.estimated"),
                        width: "w-[30%]",
                        cellClassName: "tabular-nums",
                        render: (r) =>
                          r.estimated_minutes === null
                            ? "—"
                            : formatMinutes(r.estimated_minutes),
                      },
                      {
                        key: "logged",
                        header: t("profitability.fields.logged"),
                        width: "w-[30%]",
                        cellClassName: "tabular-nums",
                        render: (r) => (
                          <span
                            className={
                              r.estimated_minutes !== null &&
                              r.logged_minutes > r.estimated_minutes
                                ? "font-medium text-red-700"
                                : ""
                            }
                          >
                            {formatMinutes(r.logged_minutes)}
                          </span>
                        ),
                      },
                    ]}
                    rows={data.hours.by_task}
                    rowKey={(r) => r.task_id}
                  />
                </div>
                <div className="space-y-2 lg:hidden">
                  {data.hours.by_task.map((r) => (
                    <div
                      key={r.task_id}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-card bg-slate-50 px-4 py-3"
                    >
                      <span className="min-w-0 truncate font-medium">{r.title}</span>
                      <span className="shrink-0 text-sm tabular-nums">
                        {formatMinutes(r.logged_minutes)} /{" "}
                        {r.estimated_minutes === null
                          ? "—"
                          : formatMinutes(r.estimated_minutes)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

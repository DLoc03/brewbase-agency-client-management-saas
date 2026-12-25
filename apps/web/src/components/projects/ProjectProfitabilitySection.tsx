"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { formatMoney } from "@/lib/currency";
import { formatMinutes, getProjectEstimateHistory } from "@/lib/time/api";
import { updateProject } from "@/lib/projects/api";
import type { ProjectEstimateHistoryRow, ProjectProfitability } from "@/lib/time/types";

/**
 * Project hours/profitability sections (FE-049, DEC-041 RC-3;
 * DEC-047 five-zone project detail). One payload, two homes:
 * variant="hours" renders the Hours & scope zone (estimate,
 * logged split, per-member/task hours — no money), variant=
 * "money" renders the Finance-zone profit block (Owner only,
 * present only when the API sent money). The parent page owns
 * the fetch so the health strip and both zones share one
 * response; the UI never second-guesses permissions.
 */
export function ProjectProfitabilitySection({
  projectId,
  variant,
  data,
  loading,
  hasLoaded,
  error,
  onRetry,
  onEstimateSaved,
  canUpdateProject = false,
}: {
  projectId: number;
  variant: "hours" | "money";
  data: ProjectProfitability | null;
  loading: boolean;
  hasLoaded: boolean;
  error: string | null;
  onRetry: () => void;
  onEstimateSaved?: () => void;
  canUpdateProject?: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations("Time");

  const [estimateHours, setEstimateHours] = useState("");
  const [estimateReason, setEstimateReason] = useState("");
  const [estimateSaving, setEstimateSaving] = useState(false);
  const [estimateSaved, setEstimateSaved] = useState(false);
  const [history, setHistory] = useState<ProjectEstimateHistoryRow[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const est = data?.hours.estimate?.project_estimated_minutes;
    setEstimateHours(est != null ? String(est / 60) : "");
  }, [data?.hours.estimate?.project_estimated_minutes]);

  const saveEstimate = async (clear: boolean) => {
    setEstimateSaving(true);
    setEstimateSaved(false);
    setSaveError(null);
    try {
      await updateProject(projectId, {
        estimated_minutes: clear
          ? null
          : Math.round(Number(estimateHours) * 60),
        estimate_change_reason: estimateReason || null,
      });
      setEstimateReason("");
      setHistory(null);
      onEstimateSaved?.();
      setEstimateSaved(true);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t("profitability.estimate.saveFailed"));
    } finally {
      setEstimateSaving(false);
    }
  };

  const toggleHistory = async () => {
    if (history !== null) {
      setHistory(null);
      return;
    }
    setHistoryError(null);
    try {
      setHistory(await getProjectEstimateHistory(projectId));
    } catch {
      setHistoryError(t("profitability.estimate.loadHistoryFailed"));
    }
  };

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);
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
          <h2 className="text-lg font-semibold">
            {variant === "hours" ? t("profitability.hoursTitle") : t("profitability.title")}
          </h2>
          <HelpHint
            topics={
              variant === "hours"
                ? ["projectHoursMetrics"]
                : ["profitabilityMetrics", "passThroughCosts"]
            }
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {variant === "hours"
            ? t("profitability.descriptionHours")
            : t("profitability.description")}
        </p>
      </div>

      {(error || saveError) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{saveError ?? error}</span>
          <button
            type="button"
            onClick={onRetry}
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
        ) : !data ? null : variant === "money" && !money ? null : data.hours.total_minutes === 0 && variant === "money" ? (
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
            {variant === "money" && money && (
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

            {variant === "hours" && data.hours.estimate && (
              <div className="rounded-card bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{t("profitability.estimate.title")}</h3>
                  {data.hours.estimate.status === "not_set" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      <Icon name="alert-triangle" className="h-3.5 w-3.5" />
                      {t("profitability.estimate.notSet")}
                    </span>
                  ) : data.hours.estimate.status === "over_100" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">
                      <Icon name="alert-triangle" className="h-3.5 w-3.5" />
                      {t("profitability.estimate.over100")}
                    </span>
                  ) : data.hours.estimate.status === "warning_80" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                      <Icon name="alert-triangle" className="h-3.5 w-3.5" />
                      {t("profitability.estimate.warning80")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                      <Icon name="check" className="h-3.5 w-3.5" />
                      {t("profitability.estimate.onTrack")}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("profitability.estimate.description")}
                </p>
                {data.hours.estimate.project_estimated_minutes === null ? (
                  <p className="mt-3 text-sm text-amber-800">
                    {t("profitability.estimate.notSetNote")}
                  </p>
                ) : (
                  <>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {statCard("clock", t("profitability.estimate.estimated"), formatMinutes(data.hours.estimate.project_estimated_minutes))}
                      {statCard("clock", t("profitability.fields.hoursTotal"), formatMinutes(data.hours.estimate.logged_minutes))}
                      {statCard("clock", t("profitability.estimate.remaining"), formatMinutes(data.hours.estimate.remaining_minutes ?? 0), (data.hours.estimate.remaining_minutes ?? 0) < 0 ? "text-red-700" : "")}
                      {statCard("chart-bar", t("profitability.estimate.used"), percent(data.hours.estimate.used_percent))}
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
                      <div
                        className={`h-full rounded-full ${data.hours.estimate.status === "over_100" ? "bg-red-500" : data.hours.estimate.status === "warning_80" ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${Math.min(data.hours.estimate.used_percent ?? 0, 100)}%` }}
                      />
                    </div>
                  </>
                )}
                <div className="mt-3 grid gap-6 lg:grid-cols-2">
                  <div className="min-w-0">
                    {detailRow(t("profitability.estimate.taskEstimate"), formatMinutes(data.hours.estimate.task_estimated_minutes))}
                    {data.hours.estimate.tasks_missing_estimate > 0 &&
                      detailRow(
                        t("profitability.estimate.tasksMissingEstimate", { count: data.hours.estimate.tasks_missing_estimate }),
                        "—",
                        "text-amber-800"
                      )}
                  </div>
                  <div className="min-w-0">
                    {data.hours.estimate.forecast_total_minutes !== null && (
                      <>
                        {detailRow(
                          t("profitability.estimate.forecast"),
                          formatMinutes(data.hours.estimate.forecast_total_minutes),
                          data.hours.estimate.scope_creep_risk ? "text-red-700" : ""
                        )}
                        <p className="py-1 text-xs text-muted-foreground">
                          {t("profitability.estimate.forecastNote", { progress: data.hours.estimate.progress_percent })}
                        </p>
                      </>
                    )}
                  </div>
                </div>
                {data.hours.estimate.scope_creep_risk &&
                  data.hours.estimate.forecast_over_minutes !== null && (
                    <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                      <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        {t("profitability.estimate.scopeCreep", {
                          duration: formatMinutes(data.hours.estimate.forecast_over_minutes),
                        })}
                      </span>
                    </div>
                  )}
                {canUpdateProject && (
                  <div className="mt-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-sm font-medium">{t("profitability.estimate.hoursLabel")}</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder={t("profitability.estimate.hoursPlaceholder")}
                          value={estimateHours}
                          onChange={(e) => setEstimateHours(e.target.value)}
                          className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-medium">{t("profitability.estimate.reasonLabel")}</label>
                        <input
                          type="text"
                          placeholder={t("profitability.estimate.reasonPlaceholder")}
                          value={estimateReason}
                          onChange={(e) => setEstimateReason(e.target.value)}
                          className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={estimateSaving || !estimateHours || Number(estimateHours) <= 0}
                        onClick={() => saveEstimate(false)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Icon name="check" className="h-4 w-4" />
                        {t("profitability.estimate.save")}
                      </button>
                      {data.hours.estimate.project_estimated_minutes !== null && (
                        <button
                          type="button"
                          disabled={estimateSaving}
                          onClick={() => saveEstimate(true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 disabled:opacity-50"
                        >
                          <Icon name="trash-2" className="h-4 w-4" />
                          {t("profitability.estimate.clear")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={toggleHistory}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium text-violet-700 hover:underline"
                      >
                        <Icon name="clock" className="h-4 w-4" />
                        {t("profitability.estimate.history")}
                      </button>
                      {estimateSaved && (
                        <span className="inline-flex items-center gap-1 text-sm text-emerald-700">
                          <Icon name="check" className="h-4 w-4" />
                          {t("profitability.estimate.saved")}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {historyError && <p className="mt-2 text-sm text-red-700">{historyError}</p>}
                {history !== null && (
                  <div className="mt-3 space-y-1">
                    {history.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("profitability.estimate.historyEmpty")}</p>
                    ) : (
                      history.map((row) => (
                        <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm">
                          <span className="font-medium tabular-nums">
                            {t("profitability.estimate.historyChange", {
                              old: row.old_minutes === null ? t("profitability.estimate.notSetValue") : formatMinutes(row.old_minutes),
                              new: row.new_minutes === null ? t("profitability.estimate.notSetValue") : formatMinutes(row.new_minutes),
                            })}
                          </span>
                          <span className="text-muted-foreground">
                            {[row.reason, row.changed_by_name, row.created_at ? new Date(row.created_at).toLocaleString(locale) : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {variant === "hours" && (
              <>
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
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

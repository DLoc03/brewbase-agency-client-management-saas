"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { useTranslations, useLocale } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { Skeleton, SkeletonTableCard, useColdSkeleton } from "@/components/ui/Skeleton";
import { getAnalyticsOverview } from "@/lib/analytics/api";
import type { AnalyticsOverview } from "@/lib/analytics/types";
import { statusBadgeClass } from "@/lib/status-colors";
import { formatMoney } from "@/lib/currency";

export default function DashboardPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Analytics");
  const tLeads = useTranslations("Leads");
  const tProjects = useTranslations("Projects");

  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    getAnalyticsOverview()
      .then((data) => {
        if (cancelled) return;
        setOverview(data);
        setHasLoaded(true);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : t("errors.loadFailed"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, t]);

  if (isLoading || !session) {
    // FIX-096 static frame: greeting/agency are session data, so
    // same-height bars anchor the header; HelpHint is static.
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight">{t("title")}</h1>
              <HelpHint topic="dashboardMetrics" />
            </div>
            {/* Agency line is session data: reserve its exact
                text-sm height so it swaps in without pushing. */}
            <p className="h-5 text-sm text-muted-foreground" aria-hidden="true" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-card bg-card p-5 shadow-soft">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="mt-4 h-8 w-16" />
                <Skeleton className="mt-2 h-3 w-28" />
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <SkeletonTableCard rows={4} columns={4} />
          </div>
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <SkeletonTableCard rows={4} columns={4} />
          </div>
        </div>
      </div>
    );
  }

  const currency = session.agency.base_currency || "USD";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-xl font-semibold tracking-tight">
              {t("welcome", { name: session.user.name })}
            </h1>
            <HelpHint topic="dashboardMetrics" />
          </div>
          <p className="text-sm text-muted-foreground">
            {t("agency", { agency: session.agency.name })}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !hasLoaded ? (
        showSkeleton ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-card bg-card p-5 shadow-soft">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="mt-4 h-8 w-16" />
                  <Skeleton className="mt-2 h-3 w-28" />
                </div>
              ))}
            </div>
            <div className="space-y-3">
              <Skeleton className="h-5 w-40" />
              <SkeletonTableCard rows={4} columns={4} />
            </div>
            <div className="space-y-3">
              <Skeleton className="h-5 w-40" />
              <SkeletonTableCard rows={4} columns={4} />
            </div>
          </div>
        ) : (
          <div className="min-h-[240px]" />
        )
      ) : (
        <div className="space-y-8">
          {overview?.sales && (
            <section className="space-y-3">
              <h2 className="text-base font-semibold tracking-tight">{t("sections.sales")}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label={t("sales.newLeadsThisMonth")}
                  value={overview.sales.new_leads_this_month}
                  delta={overview.sales.new_leads_delta_percent}
                  icon="user-plus"
                  tint="bg-primary/10 text-primary-text"
                  comparison={t("comparison.vsLastMonth")}
                />
                <StatCard
                  label={t("sales.activeClients")}
                  value={overview.sales.active_clients}
                  icon="users"
                  tint="bg-sky-100 text-sky-700"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="text-xs font-medium text-muted-foreground self-center">
                  {t("sales.leadsByStage")}:
                </span>
                {Object.entries(overview.sales.leads_by_stage).map(([stage, count]) => (
                  <span
                    key={stage}
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(stage)}`}
                  >
                    {tLeads(`statuses.${stage}`)} {count}
                  </span>
                ))}
              </div>
            </section>
          )}

          {overview?.projects && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight">
                  {overview.projects.scope === "mine"
                    ? t("sections.projectsMine")
                    : t("sections.projects")}
                </h2>
                <Link
                  href="/reports?tab=projects"
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  {t("links.viewReport")}
                  <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="text-xs font-medium text-muted-foreground self-center">
                  {t("projects.byStatus")}:
                </span>
                {Object.entries(overview.projects.projects_by_status).map(([status, count]) => (
                  <span
                    key={status}
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(status)}`}
                  >
                    {tProjects(`statuses.${status}`)} {count}
                  </span>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <StatCard
                  label={t("projects.tasksOverdue")}
                  value={overview.projects.overdue_tasks}
                  icon="check-square"
                  tint="bg-red-100 text-red-600"
                  valueClassName={overview.projects.overdue_tasks > 0 ? "text-red-600" : undefined}
                />
                <StatCard
                  label={t("projects.projectsOverdue")}
                  value={overview.projects.overdue_projects}
                  icon="folder-kanban"
                  tint="bg-amber-100 text-amber-700"
                  valueClassName={overview.projects.overdue_projects > 0 ? "text-red-600" : undefined}
                />
              </div>
            </section>
          )}

          {overview?.finance && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight">{t("sections.finance")}</h2>
                <Link
                  href="/reports?tab=revenue"
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  {t("links.viewReport")}
                  <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <StatCard
                  label={t("finance.collectedThisMonth")}
                  value={formatMoney(overview.finance.collected_this_month, currency, locale) || "0"}
                  delta={overview.finance.collected_delta_percent}
                  icon="chart-bar"
                  tint="bg-emerald-100 text-emerald-700"
                  comparison={t("comparison.vsLastMonth")}
                />
                <StatCard
                  label={t("finance.invoicedThisMonth")}
                  value={formatMoney(overview.finance.invoiced_this_month, currency, locale) || "0"}
                  icon="receipt"
                  tint="bg-primary/10 text-primary-text"
                />
                <StatCard
                  label={t("finance.outstanding")}
                  value={formatMoney(overview.finance.outstanding_total, currency, locale) || "0"}
                  icon="file-text"
                  tint="bg-amber-100 text-amber-700"
                />
              </div>

              <div className="rounded-card bg-card p-5 shadow-soft">
                <div className="mb-3 text-sm font-semibold text-foreground">
                  {t("finance.monthlySeries")}
                </div>
                {(() => {
                  const series = overview.finance.monthly_series || [];
                  const max = Math.max(
                    1,
                    ...series.map((p) => Math.max(parseFloat(p.invoiced) || 0, parseFloat(p.collected) || 0)),
                  );
                  return (
                    <>
                      <div className="flex items-end gap-2 h-44">
                        {series.map((p) => {
                          const invH = ((parseFloat(p.invoiced) || 0) / max) * 100;
                          const colH = ((parseFloat(p.collected) || 0) / max) * 100;
                          return (
                            <div key={p.month} className="flex flex-1 flex-col items-center gap-1">
                              <div className="flex w-full items-end justify-center gap-1 h-36">
                                <div
                                  className="w-1/2 rounded-t-md bg-violet-300"
                                  style={{ height: `${invH}%` }}
                                  title={`${p.month}: ${formatMoney(p.invoiced, currency, locale)}`}
                                />
                                <div
                                  className="w-1/2 rounded-t-md bg-primary"
                                  style={{ height: `${colH}%` }}
                                  title={`${p.month}: ${formatMoney(p.collected, currency, locale)}`}
                                />
                              </div>
                              <span className="text-[10px] text-muted-foreground">{p.month.slice(5)}</span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block h-3 w-3 rounded-sm bg-violet-300" />
                          {t("finance.legendInvoiced")}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block h-3 w-3 rounded-sm bg-primary" />
                          {t("finance.legendCollected")}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </section>
          )}

          {overview?.personal && (
            <section className="space-y-3">
              <h2 className="text-base font-semibold tracking-tight">{t("sections.personal")}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <StatCard
                  label={t("personal.myOpenTasks")}
                  value={overview.personal.my_open_tasks}
                  icon="check-square"
                  tint="bg-sky-100 text-sky-700"
                />
                <StatCard
                  label={t("personal.myOverdueTasks")}
                  value={overview.personal.my_overdue_tasks}
                  icon="check-square"
                  tint="bg-red-100 text-red-600"
                  valueClassName={overview.personal.my_overdue_tasks > 0 ? "text-red-600" : undefined}
                />
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  delta,
  icon,
  tint,
  comparison,
  valueClassName,
}: {
  label: string;
  value: string | number;
  delta?: number | null;
  icon: string;
  tint: string;
  comparison?: string;
  valueClassName?: string;
}) {
  const hasDelta = delta !== null && delta !== undefined;
  return (
    <div className="rounded-card bg-card p-5 shadow-soft">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tint}`}>
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <span className="line-clamp-2 min-h-10 min-w-0 text-sm font-medium leading-5 text-muted-foreground">
          {label}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span
          className={`text-[28px] font-semibold leading-none tabular-nums ${
            valueClassName ?? "text-foreground"
          }`}
        >
          {value}
        </span>
        {hasDelta && (
          <span
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
              delta > 0
                ? "bg-green-100 text-green-800"
                : delta < 0
                ? "bg-red-100 text-red-800"
                : "bg-secondary text-secondary-foreground"
            }`}
          >
            {delta !== 0 && (
              <Icon
                name="arrow-right"
                className={`h-3 w-3 ${delta > 0 ? "-rotate-90" : "rotate-90"}`}
              />
            )}
            {delta > 0 ? "+" : ""}
            {delta}%
          </span>
        )}
      </div>
      {hasDelta && comparison && (
        <div className="mt-2 text-xs text-muted-foreground">{comparison}</div>
      )}
    </div>
  );
}

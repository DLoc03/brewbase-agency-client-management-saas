"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { getPlatformOverview, usePlatformAuth } from "@/lib/platform";
import type { PlatformAgency, PlatformOverview } from "@/lib/platform";

const PAGE = "w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8 2xl:px-12";
const CARD = "rounded-2xl bg-white shadow-soft";
const METRIC_GRID = "grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4";
const LIST_GRID = "grid gap-4 lg:grid-cols-2";
const SECTION_SPACE = "space-y-4 sm:space-y-6";

type OverviewError = "forbidden" | "loadFailed";

function OverviewHeader() {
  const t = useTranslations("Platform.overview");
  return (
    <header className="mb-4 sm:mb-6">
      <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t("title")}</h1>
      <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
    </header>
  );
}

function MetricCard({
  label,
  value,
  icon,
  formatNumber,
}: {
  label: string;
  value: number;
  icon: string;
  formatNumber: (value: number) => string;
}) {
  return (
    <div className={`${CARD} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-[28px] font-semibold leading-none tabular-nums text-slate-900">
            {formatNumber(value)}
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-800">
          <Icon name={icon} className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function AgencyList({
  title,
  agencies,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  formatNumber,
}: {
  title: string;
  agencies: PlatformAgency[];
  emptyTitle: string;
  emptyDescription: string;
  emptyIcon: string;
  formatNumber: (value: number) => string;
}) {
  const tCounters = useTranslations("Platform.overview.counters");
  const items = [
    { key: "staff", label: tCounters("staff"), value: (a: PlatformAgency) => a.counters.staff_members },
    { key: "clients", label: tCounters("clients"), value: (a: PlatformAgency) => a.counters.clients },
    { key: "projects", label: tCounters("projects"), value: (a: PlatformAgency) => a.counters.projects },
    { key: "invoices", label: tCounters("invoices"), value: (a: PlatformAgency) => a.counters.invoices },
  ];

  return (
    <section className={`${CARD} p-4 sm:p-6`}>
      <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
      {agencies.length === 0 ? (
        <div className="mt-4 flex min-h-[160px] flex-col items-center justify-center rounded-lg bg-slate-50 p-4 text-center">
          <Icon name={emptyIcon} className="mb-2 h-7 w-7 text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900">{emptyTitle}</h3>
          <p className="mt-1 text-sm text-slate-500">{emptyDescription}</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-1">
          {agencies.map((agency) => (
            <li key={agency.id}>
              <Link
                href={`/platform/agencies/${agency.id}`}
                className="block rounded-lg px-3 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
              >
                <p className="truncate text-sm font-medium text-slate-900">{agency.name}</p>
                <p className="mt-1 truncate text-xs text-slate-500">{agency.slug}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  {items.map((item) => (
                    <span key={item.key}>
                      <span className="text-slate-400">{item.label}</span> {formatNumber(item.value(agency))}
                    </span>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function OverviewContent({ overview }: { overview: PlatformOverview }) {
  const t = useTranslations("Platform.overview");
  const locale = useLocale();
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const formatNumber = useCallback((value: number) => numberFormat.format(value), [numberFormat]);
  const { metrics } = overview;

  const metricCards = [
    { key: "agenciesTotal", value: metrics.agencies_total, icon: "building-2" },
    { key: "agenciesLocked", value: metrics.agencies_locked, icon: "shield-alert" },
    { key: "usersTotal", value: metrics.users_total, icon: "user" },
    { key: "staffMembershipsActive", value: metrics.staff_memberships_active, icon: "users" },
    { key: "clientMembershipsActive", value: metrics.client_memberships_active, icon: "user-plus" },
    { key: "projectsTotal", value: metrics.projects_total, icon: "folder-kanban" },
    { key: "invoicesTotal", value: metrics.invoices_total, icon: "receipt" },
    { key: "agenciesCreatedLast30Days", value: metrics.agencies_created_last_30_days, icon: "chart-bar" },
  ];

  return (
    <div className={SECTION_SPACE}>
      <div className={METRIC_GRID}>
        {metricCards.map((metric) => (
          <MetricCard
            key={metric.key}
            label={t(`metrics.${metric.key}` as never)}
            value={metric.value}
            icon={metric.icon}
            formatNumber={formatNumber}
          />
        ))}
      </div>
      <div className={LIST_GRID}>
        <AgencyList
          title={t("recentAgencies.title")}
          agencies={overview.recent_agencies}
          emptyTitle={t("recentAgencies.emptyTitle")}
          emptyDescription={t("recentAgencies.emptyDescription")}
          emptyIcon="building-2"
          formatNumber={formatNumber}
        />
        <AgencyList
          title={t("lockedAgencies.title")}
          agencies={overview.locked_agencies}
          emptyTitle={t("lockedAgencies.emptyTitle")}
          emptyDescription={t("lockedAgencies.emptyDescription")}
          emptyIcon="check-square"
          formatNumber={formatNumber}
        />
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className={SECTION_SPACE} aria-hidden="true">
      <div className={METRIC_GRID}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className={`${CARD} p-4`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-2 h-7 w-16" />
              </div>
              <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            </div>
          </div>
        ))}
      </div>
      <div className={LIST_GRID}>
        {Array.from({ length: 2 }).map((_, listIndex) => (
          <section key={listIndex} className={`${CARD} p-4 sm:p-6`}>
            <Skeleton className="h-5 w-32" />
            <div className="mt-4 space-y-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="rounded-lg px-3 py-3">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="mt-1 h-3 w-1/4" />
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function PlatformOverviewPage() {
  const t = useTranslations("Platform.overview");
  const { session, isLoading: authLoading } = usePlatformAuth();
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<OverviewError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getPlatformOverview();
      setOverview(data);
    } catch (e) {
      const err = e as Error & { code?: string };
      setError(err.code === "FORBIDDEN" ? "forbidden" : "loadFailed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      void load();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [session, authLoading, load]);

  const showSkeleton = useColdSkeleton(!overview && !error && (authLoading || loading));

  return (
    <div className={PAGE} aria-busy={loading || authLoading}>
      {error ? (
        <>
          <OverviewHeader />
          <div role="alert" className="rounded-2xl bg-red-50 px-4 py-4 text-sm text-red-700 shadow-soft">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Icon name="alert-triangle" className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                <p>{error === "forbidden" ? t("errors.forbidden") : t("errors.loadFailed")}</p>
              </div>
              <button
                type="button"
                onClick={() => void load()}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-800 shadow-soft-sm transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:self-center"
              >
                <Icon name="rotate-ccw" className="h-4 w-4" />
                {t("retry")}
              </button>
            </div>
          </div>
        </>
      ) : showSkeleton ? (
        <>
          <div className="mb-4 sm:mb-6">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="mt-2 h-4 w-3/4" />
          </div>
          <OverviewSkeleton />
        </>
      ) : overview ? (
        <>
          <OverviewHeader />
          <OverviewContent overview={overview} />
        </>
      ) : (
        <>
          <OverviewHeader />
          <div className="min-h-[320px]" aria-busy={loading || authLoading} />
        </>
      )}
    </div>
  );
}

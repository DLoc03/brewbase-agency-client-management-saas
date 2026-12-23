"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { SkeletonCardGrid, useColdSkeleton } from "@/components/ui/Skeleton";
import { listPlatformAuditLogsPage, PLATFORM_AUDIT_ACTIONS, usePlatformAuth } from "@/lib/platform";
import type { PlatformAuditLog } from "@/lib/platform";

const PAGE = "w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8 2xl:px-12";
const CARD = "rounded-2xl bg-white shadow-soft";
const TABLE_COLUMNS = ["w-[16%]", "w-[22%]", "w-[16%]", "w-[18%]", "w-[28%]"];

const ACTION_LABEL_KEYS: Record<string, string> = {
  "agency.created": "actions.agencyCreated",
  "agency.updated": "actions.agencyUpdated",
  "agency.locked": "actions.agencyLocked",
  "agency.unlocked": "actions.agencyUnlocked",
  "agency.deleted": "actions.agencyDeleted",
  "user.deactivated": "actions.userDeactivated",
  "user.reactivated": "actions.userReactivated",
  "account.created": "actions.accountCreated",
  "account.updated": "actions.accountUpdated",
  "account.deactivated": "actions.accountDeactivated",
  "account.reactivated": "actions.accountReactivated",
};

const ACTION_TONES: Record<string, string> = {
  "agency.created": "bg-emerald-50 text-emerald-700",
  "agency.updated": "bg-sky-50 text-sky-700",
  "agency.locked": "bg-red-50 text-red-700",
  "agency.unlocked": "bg-teal-50 text-teal-700",
  "agency.deleted": "bg-red-100 text-red-800",
  "user.deactivated": "bg-red-50 text-red-700",
  "user.reactivated": "bg-teal-50 text-teal-700",
  "account.created": "bg-emerald-50 text-emerald-700",
  "account.updated": "bg-sky-50 text-sky-700",
  "account.deactivated": "bg-red-50 text-red-700",
  "account.reactivated": "bg-teal-50 text-teal-700",
};

const FIELD_LABEL_KEYS: Record<string, string> = {
  name: "fields.name",
  base_currency: "fields.baseCurrency",
  timezone: "fields.timezone",
  role: "fields.role",
};

const KNOWN_ROLES = ["super_admin", "platform_admin", "customer_service"];

type AuditError = "forbidden" | "loadFailed";

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function AuditHeader() {
  const t = useTranslations("Platform.audit");
  return (
    <header className="min-w-0">
      <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t("title")}</h1>
      <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
    </header>
  );
}

function ActionChip({ action }: { action: string }) {
  const t = useTranslations("Platform.audit");
  const labelKey = ACTION_LABEL_KEYS[action];
  const tone = ACTION_TONES[action] ?? "bg-slate-100 text-slate-700";
  return (
    <span className={`inline-block max-w-full shrink-0 truncate whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      {labelKey ? t(labelKey as never) : action}
    </span>
  );
}

function ActorCell({ log }: { log: PlatformAuditLog }) {
  const tPlatform = useTranslations("Platform");
  const { actor } = log;
  const name = actor.name ?? actor.email ?? "—";
  const roleLabel = actor.role
    ? KNOWN_ROLES.includes(actor.role)
      ? tPlatform(`roles.${actor.role}` as never)
      : actor.role
    : null;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={name} seed={actor.id ?? name} userId={actor.id} surface="platform-account" className="h-8 w-8 text-xs" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900" title={actor.email ?? undefined}>
          {name}
        </p>
        {roleLabel && <p className="truncate text-xs text-slate-500">{roleLabel}</p>}
      </div>
    </div>
  );
}

function TargetCell({ log }: { log: PlatformAuditLog }) {
  const { target } = log;
  const label = target.label ?? "—";
  return (
    <div className="min-w-0">
      {target.type === "agency" && target.id !== null ? (
        <Link
          href={`/platform/agencies/${target.id}`}
          className="block truncate text-sm font-medium text-red-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
        >
          {label}
        </Link>
      ) : (
        <p className="truncate text-sm font-medium text-slate-900">{label}</p>
      )}
      {target.id !== null && <p className="truncate text-xs text-slate-500">#{target.id}</p>}
    </div>
  );
}

function DetailsCell({ log }: { log: PlatformAuditLog }) {
  const t = useTranslations("Platform.audit");
  const changes = log.metadata?.changes;
  const changeEntries = changes ? Object.entries(changes) : [];
  if (changeEntries.length === 0 && !log.ip_address) {
    return <span className="text-sm text-slate-400">—</span>;
  }
  return (
    <div className="min-w-0 space-y-1">
      {changeEntries.map(([field, change]) => {
        const labelKey = FIELD_LABEL_KEYS[field];
        return (
          <p key={field} className="break-words text-xs text-slate-600">
            <span className="font-medium text-slate-500">{labelKey ? t(labelKey as never) : field}:</span>{" "}
            {formatValue(change?.from)} → {formatValue(change?.to)}
          </p>
        );
      })}
      {log.ip_address && (
        <p className="truncate text-xs text-slate-400">
          {t("ipLabel")} {log.ip_address}
        </p>
      )}
    </div>
  );
}

export default function PlatformAuditLogsPage() {
  const t = useTranslations("Platform.audit");
  const locale = useLocale();
  const { session, isLoading: authLoading, hasPermission } = usePlatformAuth();

  const [logs, setLogs] = useState<PlatformAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<AuditError | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");

  const canView = hasPermission("platform.audit.view");

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }),
    [locale]
  );
  const formatTime = useCallback(
    (value: string | null) => {
      if (!value) return "—";
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
    },
    [dateFormat]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPlatformAuditLogsPage({
        page,
        per_page: perPage,
        action: actionFilter || undefined,
      });
      setLogs(res.data || []);
      setTotal(res.meta?.total ?? res.data?.length ?? 0);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
    } catch (e) {
      const err = e as Error & { code?: string; status?: number };
      setError(err.code === "FORBIDDEN" || err.status === 403 ? "forbidden" : "loadFailed");
    } finally {
      setLoading(false);
    }
  }, [page, perPage, actionFilter]);

  useEffect(() => {
    if (!session) {
      if (!authLoading) setLoading(false);
      return;
    }
    if (!canView) {
      setError("forbidden");
      setLoading(false);
      return;
    }
    void load();
  }, [session, authLoading, canView, load]);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const showSkeleton = useColdSkeleton(!hasLoaded && !error && (authLoading || loading));
  const refetching = loading && hasLoaded;

  const filterOptions = [
    { value: "", label: t("filterAll") },
    ...PLATFORM_AUDIT_ACTIONS.map((action) => ({
      value: action,
      label: t(ACTION_LABEL_KEYS[action] as never),
    })),
  ];

  return (
    <div className={PAGE} aria-busy={loading || authLoading}>
      <div className="mb-4 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <AuditHeader />
        {canView && !error && (
          <div className="w-full shrink-0 sm:w-56">
            <label htmlFor="audit-action-filter" className="mb-1.5 block text-xs font-medium text-slate-500">
              {t("filterLabel")}
            </label>
            <Select
              id="audit-action-filter"
              ariaLabel={t("filterLabel")}
              value={actionFilter}
              onValueChange={(value) => {
                setActionFilter(value);
                setPage(1);
              }}
              options={filterOptions}
            />
          </div>
        )}
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-4 text-sm text-red-700 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Icon name="alert-triangle" className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              <p>{error === "forbidden" ? t("errors.forbidden") : t("errors.loadFailed")}</p>
            </div>
            {error === "loadFailed" && (
              <button
                type="button"
                onClick={() => void load()}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-800 shadow-soft-sm transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:self-center"
              >
                <Icon name="rotate-ccw" className="h-4 w-4" />
                {t("retry")}
              </button>
            )}
          </div>
        </div>
      ) : showSkeleton ? (
        <>
          <div className="hidden lg:block" aria-hidden="true">
            <DataTableSkeleton columns={TABLE_COLUMNS} rows={8} />
          </div>
          <div className="lg:hidden" aria-hidden="true">
            <SkeletonCardGrid count={6} variant="lg3" />
          </div>
        </>
      ) : !hasLoaded ? (
        <div className="min-h-[320px]" aria-busy={loading || authLoading} />
      ) : logs.length === 0 ? (
        <div className={`${CARD} flex min-h-[240px] flex-col items-center justify-center p-8 text-center`}>
          <Icon name="file-text" className="mb-3 h-8 w-8 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-900">{t("empty.title")}</h3>
          <p className="mt-1 text-sm text-slate-500">{t("empty.description")}</p>
        </div>
      ) : (
        <div
          aria-busy={refetching}
          className={refetching ? "pointer-events-none opacity-60 transition-opacity" : undefined}
        >
          <div className="hidden lg:block">
            <DataTable
              columns={[
                {
                  key: "time",
                  header: t("columns.time"),
                  width: TABLE_COLUMNS[0],
                  render: (log) => (
                    <span className="block truncate text-slate-600" title={formatTime(log.created_at)}>
                      {formatTime(log.created_at)}
                    </span>
                  ),
                },
                {
                  key: "actor",
                  header: t("columns.actor"),
                  width: TABLE_COLUMNS[1],
                  render: (log) => <ActorCell log={log} />,
                },
                {
                  key: "action",
                  header: t("columns.action"),
                  width: TABLE_COLUMNS[2],
                  render: (log) => <ActionChip action={log.action} />,
                },
                {
                  key: "target",
                  header: t("columns.target"),
                  width: TABLE_COLUMNS[3],
                  render: (log) => <TargetCell log={log} />,
                },
                {
                  key: "details",
                  header: t("columns.details"),
                  width: TABLE_COLUMNS[4],
                  render: (log) => <DetailsCell log={log} />,
                },
              ]}
              rows={logs}
              rowKey={(log) => log.id}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:hidden">
            {logs.map((log) => (
              <article key={log.id} className={`${CARD} min-w-0 p-4`}>
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <ActorCell log={log} />
                  </div>
                  <ActionChip action={log.action} />
                </div>
                <div className="mt-3 min-w-0">
                  <TargetCell log={log} />
                </div>
                <div className="mt-3 min-w-0">
                  <DetailsCell log={log} />
                </div>
                <p className="mt-3 truncate text-xs text-slate-400">{formatTime(log.created_at)}</p>
              </article>
            ))}
          </div>
        </div>
      )}

      {hasLoaded && !error && total > 0 && (
        <div className="mt-4">
          <Pagination
            page={page}
            perPage={perPage}
            total={total}
            lastPage={lastPage}
            onPageChange={setPage}
            onPerPageChange={(n) => {
              setPerPage(n);
              setPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
}

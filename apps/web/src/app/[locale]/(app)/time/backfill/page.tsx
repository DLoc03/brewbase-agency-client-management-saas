"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { HelpHint } from "@/components/ui/HelpHint";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/lib/auth";
import { formatMoney } from "@/lib/currency";
import { useRouter } from "@/i18n/routing";
import { listProjects, listTasks } from "@/lib/projects/api";
import type { Project, Task } from "@/lib/projects/types";
import { listUsers } from "@/lib/team/api";
import { internalActivityLabel } from "@/lib/time/activity";
import type { DirectoryUser } from "@/lib/team/types";
import {
  BACKFILL_MAX_BATCH,
  executeBackfill,
  formatMinutes,
  listBackfillMissingPage,
  previewBackfill,
} from "@/lib/time/api";
import type {
  BackfillMethod,
  BackfillMissingEntry,
  BackfillPreview,
  BackfillRecord,
  BackfillResult,
  BackfillStatusFilter,
} from "@/lib/time/types";

/**
 * Backfill Time Entry Costs (FE-051, RC-5b; PO-approved plan
 * 2026-12-14). Owner-only via time.backfill: pick entries missing a
 * cost snapshot, price them at the current or historical rate,
 * preview every record, then execute — the backend never overwrites
 * an existing snapshot and reports per-record results.
 */
export default function BackfillPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Time");

  const [rows, setRows] = useState<BackfillMissingEntry[]>([]);
  const [totals, setTotals] = useState<{ entries: number; minutes: number } | null>(null);
  const [currency, setCurrency] = useState("");
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<DirectoryUser[]>([]);
  const [filterProject, setFilterProject] = useState("");
  const [filterTask, setFilterTask] = useState("");
  const [filterMember, setFilterMember] = useState("");
  const [filterStatus, setFilterStatus] = useState<BackfillStatusFilter>("missing");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");

  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [method, setMethod] = useState<BackfillMethod>("current");
  const [includeBillable, setIncludeBillable] = useState(false);
  const [reason, setReason] = useState("");

  const [preview, setPreview] = useState<BackfillPreview | null>(null);
  const [result, setResult] = useState<BackfillResult | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const selectPageRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  useEffect(() => {
    if (!session) return;
    listProjects({ per_page: 100 }).then(setProjects).catch(() => setProjects([]));
    listUsers({ per_page: 100 }).then(setMembers).catch(() => setMembers([]));
  }, [session]);

  useEffect(() => {
    if (!filterProject) {
      setTasks([]);
      return;
    }
    listTasks(Number(filterProject)).then(setTasks).catch(() => setTasks([]));
  }, [filterProject]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listBackfillMissingPage({
        membership_id: filterMember || undefined,
        project_id: filterProject || undefined,
        task_id: filterTask || undefined,
        status: filterStatus,
        from: filterFrom || undefined,
        // Inclusive end date: the API compares started_at <= to.
        to: filterTo ? `${filterTo} 23:59:59` : undefined,
        page,
        per_page: perPage,
      });
      setRows(res.data || []);
      setTotals(res.totals ?? null);
      setCurrency(res.currency || "");
      setTotal(res.meta?.total ?? (res.data || []).length);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("backfill.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [filterMember, filterProject, filterTask, filterStatus, filterFrom, filterTo, page, perPage, t]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);
  const resetPage = () => setPage(1);

  const pageIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const pageSelectedCount = pageIds.filter((id) => selected.has(id)).length;
  const allPageSelected = pageIds.length > 0 && pageSelectedCount === pageIds.length;

  useEffect(() => {
    if (selectPageRef.current) {
      selectPageRef.current.indeterminate =
        pageSelectedCount > 0 && pageSelectedCount < pageIds.length;
    }
  }, [pageSelectedCount, pageIds.length]);

  const toggleOne = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allPageSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });

  const overCap = selected.size > BACKFILL_MAX_BATCH;

  const money = (value: number) =>
    formatMoney(value, currency || "USD", locale) ?? String(value);

  const localizedError = (e: unknown, fallbackKey: string) => {
    const code = (e as { code?: string })?.code;
    const status = (e as { status?: number })?.status;
    if (code === "CROSS_TENANT_REFERENCE") return t("backfill.errors.crossTenant");
    // Backend business errors carry a code and an already-localized
    // message; anything else (5xx, network, raw "Request failed")
    // gets the friendly localized fallback, never the raw text.
    if (code && status !== undefined && status < 500 && e instanceof Error && e.message) {
      return e.message;
    }
    return t(fallbackKey);
  };

  const handlePreview = async () => {
    if (selected.size === 0 || overCap) return;
    setPreviewing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await previewBackfill({
        time_entry_ids: [...selected],
        method,
        include_billable: includeBillable,
      });
      setPreview(res);
      setResult(null);
      setDialogError(null);
    } catch (e) {
      setError(localizedError(e, "backfill.errors.previewFailed"));
    } finally {
      setPreviewing(false);
    }
  };

  const handleExecute = async () => {
    if (!preview) return;
    setExecuting(true);
    setDialogError(null);
    try {
      const res = await executeBackfill({
        time_entry_ids: preview.records.map((r) => r.id),
        method: preview.method,
        include_billable: preview.include_billable,
        reason: reason.trim() || undefined,
      });
      setResult(res);
      setPreview(null);
      // Keep failed records selected so a retry is one click away.
      setSelected(
        new Set(res.records.filter((r) => r.status === "failed").map((r) => r.id))
      );
      setNotice(
        t("backfill.result.notice", {
          succeeded: res.totals.succeeded,
          failed: res.totals.failed,
          amount: money(res.totals.cost_added),
        })
      );
      await load();
    } catch (e) {
      setDialogError(localizedError(e, "backfill.errors.executeFailed"));
    } finally {
      setExecuting(false);
    }
  };

  if (isLoading || !session) {
    // FIX-096 static frame: title, description, filter labels and
    // stat labels render immediately (disabled, static options
    // only); only the rows are a skeleton.
    return (
      <div className="space-y-6" aria-busy="true">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{t("backfill.title")}</h1>
            <HelpHint topic="backfillRates" />
          </div>
          <p className="text-sm text-muted-foreground">{t("backfill.subtitle")}</p>
        </div>
        <section className="rounded-card bg-card p-4 text-card-foreground shadow-soft sm:p-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <Select value={filterMember} onValueChange={setFilterMember} disabled options={[{ value: "", label: t("filters.allMembers") }]} className="w-full" ariaLabel={t("fields.member")} />
            <Select value={filterProject} onValueChange={setFilterProject} disabled options={[{ value: "", label: t("filters.allProjects") }]} className="w-full" ariaLabel={t("fields.project")} />
            <Select value={filterTask} onValueChange={setFilterTask} disabled options={[{ value: "", label: t("filters.allTasks") }]} className="w-full" ariaLabel={t("fields.task")} />
            <Select
              value={filterStatus}
              onValueChange={(v) => setFilterStatus(v as BackfillStatusFilter)}
              disabled
              options={[
                { value: "missing", label: t("backfill.filters.statusMissing") },
                { value: "has_snapshot", label: t("backfill.filters.statusHasSnapshot") },
                { value: "all", label: t("backfill.filters.statusAll") },
              ]}
              className="w-full"
              ariaLabel={t("fields.status")}
            />
            <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
              <span className="shrink-0">{t("filters.from")}</span>
              <input type="date" value={filterFrom} disabled className="w-full min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm" />
            </label>
            <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
              <span className="shrink-0">{t("filters.to")}</span>
              <input type="date" value={filterTo} disabled className="w-full min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm" />
            </label>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {([
              ["clock", t("backfill.stats.entries")],
              ["chart-bar", t("backfill.stats.duration")],
              ["check-square", t("backfill.stats.selected")],
            ] as const).map(([icon, label]) => (
              <div key={label} className="rounded-lg bg-muted/40 px-4 py-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon name={icon} className="h-3.5 w-3.5" />
                  {label}
                </p>
                <Skeleton className="mt-0.5 h-7 w-16" />
              </div>
            ))}
          </div>
        </section>
        <div className="min-h-[320px]">
          <div className="hidden lg:block">
            <DataTableSkeleton columns={["w-[6%]", "w-[24%]", "w-[28%]", "w-[14%]", "w-[12%]", "w-[16%]"]} />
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

  const header = (
    <div>
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight">{t("backfill.title")}</h1>
        <HelpHint topic="backfillRates" />
      </div>
      <p className="text-sm text-muted-foreground">{t("backfill.subtitle")}</p>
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

  const fmtWorkDate = (date: string) =>
    new Date(`${date}T00:00:00`).toLocaleDateString(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const memberCell = (r: BackfillMissingEntry | BackfillRecord) => (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={r.membership.name} seed={r.membership.id} userId={r.membership.user_id} className="h-9 w-9 shrink-0 text-xs" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium leading-snug text-foreground">{r.membership.name}</span>
        <span className="block truncate text-xs text-muted-foreground">#{r.id}</span>
      </span>
    </span>
  );

  const projectLabel = (r: BackfillMissingEntry | BackfillRecord) =>
    r.project?.name ??
    internalActivityLabel(
      {
        internal_activity_key: r.internal_activity_key ?? null,
        internal_activity_category: r.internal_activity_category ?? null,
      },
      (k) => t(k)
    );

  const projectCell = (r: BackfillMissingEntry | BackfillRecord) => (
    <span className="min-w-0">
      <span className="block truncate font-medium text-foreground">{projectLabel(r)}</span>
      {r.task && (
        <span className="block truncate text-xs text-muted-foreground">{r.task.title}</span>
      )}
    </span>
  );

  const snapshotChip = (r: BackfillMissingEntry) =>
    r.missing_reason ? (
      <span className="whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
        {t(`backfill.missingReason.${r.missing_reason}`)}
      </span>
    ) : (
      <span className="whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
        {t("backfill.missingReason.hasSnapshot")}
      </span>
    );

  const checkboxCell = (r: BackfillMissingEntry) => (
    <input
      type="checkbox"
      checked={selected.has(r.id)}
      onChange={() => toggleOne(r.id)}
      aria-label={t("backfill.selectEntry", { id: r.id })}
      className="h-4 w-4 shrink-0 cursor-pointer accent-violet-600"
    />
  );

  const inputCls = "w-full min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm";

  const recordOutcome = (r: BackfillRecord) => {
    if (r.status === "success") {
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
          <Icon name="check" className="h-3 w-3" />
          {t("backfill.result.success")}
        </span>
      );
    }
    if (r.status === "failed" || !r.eligible) {
      return (
        <span className="whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
          {r.reason ? t(`backfill.ineligible.${r.reason}`) : t("backfill.result.failed")}
        </span>
      );
    }
    // Preview state: eligible and not yet written — the snapshot
    // is still missing until execute succeeds.
    return (
      <span className="whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
        {t("backfill.result.eligible")}
      </span>
    );
  };

  const recordList = (records: BackfillRecord[]) => (
    <ul className="divide-y divide-slate-100">
      {records.map((r) => (
        <li key={r.id} className="min-w-0 py-3">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
            {memberCell(r)}
            <span className="shrink-0">{recordOutcome(r)}</span>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("backfill.fields.projectTask")}</dt>
              <dd className="truncate font-medium">{projectLabel(r)}</dd>
              {r.task && <dd className="truncate text-muted-foreground">{r.task.title}</dd>}
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("backfill.fields.workDate")}</dt>
              <dd className="font-medium tabular-nums">
                {fmtWorkDate(r.work_date)} · {formatMinutes(r.duration_minutes)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("backfill.fields.rate")}</dt>
              <dd className="font-medium tabular-nums">
                {r.applied_cost_rate !== null ? money(r.applied_cost_rate) : "—"}
              </dd>
              {r.rate_source && (
                <dd className="text-muted-foreground">
                  {t(`backfill.source.${r.rate_source}`)}
                </dd>
              )}
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("backfill.fields.estimatedCost")}</dt>
              <dd className="font-medium tabular-nums">
                {r.estimated_cost !== null ? money(r.estimated_cost) : "—"}
              </dd>
            </div>
          </dl>
          {r.warnings.length > 0 && (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <Icon name="alert-triangle" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{r.warnings.map((w) => t(`backfill.warnings.${w}`)).join(" · ")}</span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );

  const dialogShell = (children: React.ReactNode) => (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg">
        {children}
      </div>
    </div>
  );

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
      {notice && !error && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>
      )}

      <section className="rounded-card bg-card p-4 text-card-foreground shadow-soft sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <Select
            value={filterMember}
            onValueChange={(v) => {
              setFilterMember(v);
              resetPage();
            }}
            options={[
              { value: "", label: t("filters.allMembers") },
              ...members
                .filter((m) => m.membership_id)
                .map((m) => ({ value: String(m.membership_id), label: m.name })),
            ]}
            className="w-full"
            ariaLabel={t("fields.member")}
          />
          <Select
            value={filterProject}
            onValueChange={(v) => {
              setFilterProject(v);
              setFilterTask("");
              resetPage();
            }}
            options={[
              { value: "", label: t("filters.allProjects") },
              ...projects.map((p) => ({ value: String(p.id), label: p.name })),
            ]}
            className="w-full"
            ariaLabel={t("fields.project")}
          />
          <Select
            value={filterTask}
            onValueChange={(v) => {
              setFilterTask(v);
              resetPage();
            }}
            options={[
              { value: "", label: t("filters.allTasks") },
              ...tasks.map((task) => ({ value: String(task.id), label: task.title })),
            ]}
            disabled={!filterProject}
            className="w-full"
            ariaLabel={t("fields.task")}
          />
          <Select
            value={filterStatus}
            onValueChange={(v) => {
              setFilterStatus(v as BackfillStatusFilter);
              resetPage();
            }}
            options={[
              { value: "missing", label: t("backfill.filters.statusMissing") },
              { value: "has_snapshot", label: t("backfill.filters.statusHasSnapshot") },
              { value: "all", label: t("backfill.filters.statusAll") },
            ]}
            className="w-full"
            ariaLabel={t("fields.status")}
          />
          <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <span className="shrink-0">{t("filters.from")}</span>
            <input
              type="date"
              value={filterFrom}
              onChange={(e) => {
                setFilterFrom(e.target.value);
                resetPage();
              }}
              className={inputCls}
            />
          </label>
          <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <span className="shrink-0">{t("filters.to")}</span>
            <input
              type="date"
              value={filterTo}
              onChange={(e) => {
                setFilterTo(e.target.value);
                resetPage();
              }}
              className={inputCls}
            />
          </label>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(
            [
              ["clock", t("backfill.stats.entries"), String(totals?.entries ?? 0)],
              [
                "chart-bar",
                t("backfill.stats.duration"),
                formatMinutes(totals?.minutes ?? 0),
              ],
              ["check-square", t("backfill.stats.selected"), String(selected.size)],
            ] as const
          ).map(([icon, label, value]) => (
            <div key={label} className="rounded-lg bg-muted/40 px-4 py-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon name={icon} className="h-3.5 w-3.5" />
                {label}
              </p>
              <p className="text-lg font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="min-h-[320px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton columns={["w-[6%]", "w-[24%]", "w-[28%]", "w-[14%]", "w-[12%]", "w-[16%]"]} />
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
            <Icon name="check-square" className="h-8 w-8 text-muted-foreground" />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("backfill.empty.title")}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("backfill.empty.description")}
            </p>
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-3 lg:hidden">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={togglePage}
                  className="h-4 w-4 cursor-pointer accent-violet-600"
                />
                {t("backfill.selectPage")}
              </label>
              <span className="text-sm text-muted-foreground">
                {t("backfill.selectedCount", { count: selected.size })}
              </span>
            </div>
            <div className="hidden lg:block">
              <DataTable
                columns={[
                  {
                    key: "select",
                    header: (
                      <input
                        ref={selectPageRef}
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={togglePage}
                        aria-label={t("backfill.selectPage")}
                        className="h-4 w-4 cursor-pointer accent-violet-600"
                      />
                    ),
                    width: "w-[6%]",
                    render: checkboxCell,
                  },
                  {
                    key: "member",
                    header: t("backfill.fields.member"),
                    width: "w-[24%]",
                    render: memberCell,
                  },
                  {
                    key: "project",
                    header: t("backfill.fields.projectTask"),
                    width: "w-[28%]",
                    render: projectCell,
                  },
                  {
                    key: "workDate",
                    header: t("backfill.fields.workDate"),
                    width: "w-[14%]",
                    cellClassName: "tabular-nums whitespace-nowrap",
                    render: (r) => fmtWorkDate(r.work_date),
                  },
                  {
                    key: "duration",
                    header: t("backfill.fields.duration"),
                    width: "w-[12%]",
                    cellClassName: "tabular-nums whitespace-nowrap",
                    render: (r) => formatMinutes(r.duration_minutes),
                  },
                  {
                    key: "snapshot",
                    header: t("backfill.fields.snapshot"),
                    width: "w-[16%]",
                    render: snapshotChip,
                  },
                ]}
                rows={rows}
                rowKey={(r) => r.id}
              />
            </div>
            <div className="space-y-3 lg:hidden">
              {rows.map((r) => (
                <div
                  key={r.id}
                  className="min-w-0 rounded-card bg-card p-4 text-card-foreground shadow-soft"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="pt-2">{checkboxCell(r)}</span>
                    <div className="min-w-0 flex-1">{memberCell(r)}</div>
                    <span className="shrink-0">{snapshotChip(r)}</span>
                  </div>
                  <div className="mt-3 min-w-0">{projectCell(r)}</div>
                  <p className="mt-2 text-sm tabular-nums text-muted-foreground">
                    {fmtWorkDate(r.work_date)} · {formatMinutes(r.duration_minutes)}
                  </p>
                </div>
              ))}
            </div>
            {total > 0 && (
              <Pagination
                page={page}
                perPage={perPage}
                total={total}
                lastPage={lastPage}
                onPageChange={setPage}
                onPerPageChange={(v) => {
                  setPerPage(v);
                  resetPage();
                }}
              />
            )}
          </>
        )}
      </div>

      <section className="rounded-card bg-card p-4 text-card-foreground shadow-soft sm:p-6">
        <h2 className="text-base font-semibold">{t("backfill.method.title")}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(
            [
              ["current", t("backfill.method.current"), t("backfill.method.currentDescription")],
              [
                "historical",
                t("backfill.method.historical"),
                t("backfill.method.historicalDescription"),
              ],
            ] as const
          ).map(([value, label, description]) => (
            <label
              key={value}
              className={`flex cursor-pointer items-start gap-3 rounded-lg px-4 py-3 transition-colors ${
                method === value ? "bg-violet-50" : "bg-muted/40 hover:bg-muted/60"
              }`}
            >
              <input
                type="radio"
                name="backfill-method"
                value={value}
                checked={method === value}
                onChange={() => setMethod(value)}
                className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-violet-600"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
              </span>
            </label>
          ))}
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={includeBillable}
            onChange={(e) => setIncludeBillable(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-violet-600"
          />
          <span>{t("backfill.method.includeBillable")}</span>
        </label>

        <label className="mt-4 block text-sm">
          <span className="mb-1 block font-medium">{t("backfill.method.reason")}</span>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("backfill.method.reasonPlaceholder")}
            maxLength={1000}
            className={inputCls}
          />
        </label>

        {overCap && (
          <p className="mt-4 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t("backfill.batchCap", { max: BACKFILL_MAX_BATCH })}</span>
          </p>
        )}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handlePreview}
            disabled={selected.size === 0 || overCap || previewing}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <Icon name="eye" className="h-4 w-4" />
            {t("backfill.previewAction")}
          </button>
          <span className="text-sm text-muted-foreground">
            {t("backfill.selectedCount", { count: selected.size })}
          </span>
          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-medium text-foreground shadow-soft-sm sm:w-auto"
            >
              {t("backfill.clearSelection")}
            </button>
          )}
        </div>
      </section>

      {preview &&
        dialogShell(
          <>
            <div>
              <h2 className="text-lg font-semibold">{t("backfill.preview.title")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("backfill.preview.description")}
              </p>
              <p className="mt-2 text-sm font-medium tabular-nums">
                {t("backfill.preview.summary", {
                  eligible: preview.totals.eligible,
                  selected: preview.totals.selected,
                  duration: formatMinutes(preview.totals.minutes),
                  amount: money(preview.totals.estimated_cost),
                })}
              </p>
              {preview.totals.ineligible > 0 && (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {t("backfill.preview.ineligibleCount", {
                      count: preview.totals.ineligible,
                    })}
                  </span>
                </p>
              )}
            </div>
            {recordList(preview.records)}
            {dialogError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{dialogError}</p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setPreview(null)}
                disabled={executing}
                className="inline-flex w-full items-center justify-center rounded-md bg-white px-4 py-2 text-sm font-medium text-foreground shadow-soft-sm disabled:opacity-50 sm:w-auto"
              >
                {t("backfill.preview.cancel")}
              </button>
              <button
                type="button"
                onClick={handleExecute}
                disabled={executing || preview.totals.eligible === 0}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                <Icon name="check" className="h-4 w-4" />
                {t("backfill.preview.confirm")}
              </button>
            </div>
          </>
        )}

      {result &&
        dialogShell(
          <>
            <div>
              <h2 className="text-lg font-semibold">{t("backfill.result.title")}</h2>
              <p className="mt-2 text-sm font-medium tabular-nums">
                {t("backfill.result.summary", {
                  succeeded: result.totals.succeeded,
                  failed: result.totals.failed,
                  amount: money(result.totals.cost_added),
                })}
              </p>
            </div>
            {recordList(result.records)}
            <div className="flex flex-col sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setResult(null)}
                className="inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground sm:w-auto"
              >
                {t("backfill.result.close")}
              </button>
            </div>
          </>
        )}
    </div>
  );
}

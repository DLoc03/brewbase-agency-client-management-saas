"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { TimeEntryDialog } from "@/components/time/TimeEntryDialog";
import { InternalActivitiesDialog } from "@/components/time/InternalActivitiesDialog";
import { internalActivityLabel } from "@/lib/time/activity";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { listProjects, listTasks } from "@/lib/projects/api";
import type { Project, Task } from "@/lib/projects/types";
import { listUsers } from "@/lib/team/api";
import type { DirectoryUser } from "@/lib/team/types";
import { deleteTimeEntry, formatMinutes, listTimeEntriesPage } from "@/lib/time/api";
import type { TimeEntry, TimeEntryTotals } from "@/lib/time/types";

export default function TimePage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Time");
  const confirmAction = useConfirm();

  const [rows, setRows] = useState<TimeEntry[]>([]);
  const [totals, setTotals] = useState<TimeEntryTotals | null>(null);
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
  const [filterBillable, setFilterBillable] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [deleteReasonEntry, setDeleteReasonEntry] = useState<TimeEntry | null>(null);
  const [deleteReason, setDeleteReason] = useState("");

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
      const res = await listTimeEntriesPage({
        project_id: filterProject || undefined,
        task_id: filterTask || undefined,
        membership_id: filterMember || undefined,
        billable: filterBillable || undefined,
        entry_type: filterType || undefined,
        from: filterFrom || undefined,
        to: filterTo || undefined,
        page,
        per_page: perPage,
      });
      setRows(res.data || []);
      setTotals(res.totals ?? null);
      setTotal(res.meta?.total ?? (res.data || []).length);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [filterProject, filterTask, filterMember, filterBillable, filterType, filterFrom, filterTo, page, perPage, t]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);

  const resetPage = () => setPage(1);

  const roles = session?.user.roles ?? [];
  const isOwnerAdmin = roles.includes("agency_owner") || roles.includes("admin");
  const seesWholeTeam = isOwnerAdmin || roles.includes("project_manager");
  const canManageActivities =
    !!session?.user.permissions.includes("time.activities.manage");
  // Lat 2: someone else's internal entry is Owner/Admin-only
  // (with a reason); project entries keep the RC-1 team scope.
  const canMutate = (entry: TimeEntry) => {
    if (entry.member?.id === session?.user.id) return true;
    if (entry.entry_type === "internal") return isOwnerAdmin;
    return seesWholeTeam;
  };
  const needsDeleteReason = (entry: TimeEntry) =>
    entry.entry_type === "internal" && entry.member?.id !== session?.user.id;

  const handleDelete = async (entry: TimeEntry) => {
    if (needsDeleteReason(entry)) {
      setDeleteReason("");
      setDeleteReasonEntry(entry);
      return;
    }
    if (!(await confirmAction(t("confirmDelete"), { intent: "delete" }))) return;
    try {
      await deleteTimeEntry(entry.id);
      setNotice(t("deleted"));
      await load();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(code === "TIME_ENTRY_BILLED_LOCKED" ? t("errors.billedLocked") : e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  const confirmDeleteWithReason = async () => {
    if (!deleteReasonEntry || !deleteReason.trim()) return;
    try {
      await deleteTimeEntry(deleteReasonEntry.id, deleteReason.trim());
      setDeleteReasonEntry(null);
      setNotice(t("deleted"));
      await load();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(
        code === "TIME_ENTRY_EDIT_REASON_REQUIRED"
          ? t("errors.editReasonRequired")
          : e instanceof Error
            ? e.message
            : t("errors.deleteFailed")
      );
    }
  };

  if (isLoading || !session) {
    // FIX-096 static frame: title, description, filter labels and
    // totals labels render immediately (disabled, static options
    // only); permission button and rows are skeletons in place.
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
              <HelpHint topic="timeEntry" />
            </div>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Skeleton className="h-10 w-full rounded-md sm:w-44" />
            <button
              type="button"
              disabled
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground opacity-50 sm:w-auto"
            >
              <Icon name="clock" className="h-4 w-4" />
              {t("actions.logTime")}
            </button>
          </div>
        </div>
        <section className="rounded-card bg-card p-4 text-card-foreground shadow-soft sm:p-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-7">
            <Select value={filterProject} onValueChange={setFilterProject} disabled options={[{ value: "", label: t("filters.allProjects") }]} className="w-full" ariaLabel={t("fields.project")} />
            <Select value={filterTask} onValueChange={setFilterTask} disabled options={[{ value: "", label: t("filters.allTasks") }]} className="w-full" ariaLabel={t("fields.task")} />
            <Select value={filterMember} onValueChange={setFilterMember} disabled options={[{ value: "", label: t("filters.allMembers") }]} className="w-full" ariaLabel={t("fields.member")} />
            <Select
              value={filterType}
              onValueChange={setFilterType}
              disabled
              options={[
                { value: "", label: t("filters.allTypes") },
                { value: "project", label: t("filters.projectOnly") },
                { value: "internal", label: t("filters.internalOnly") },
              ]}
              className="w-full"
              ariaLabel={t("fields.entryType")}
            />
            <Select
              value={filterBillable}
              onValueChange={setFilterBillable}
              disabled
              options={[
                { value: "", label: t("filters.allBillable") },
                { value: "true", label: t("filters.billableOnly") },
                { value: "false", label: t("filters.nonBillableOnly") },
              ]}
              className="w-full"
              ariaLabel={t("fields.billable")}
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
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[t("totals.total"), t("totals.projectBillable"), t("totals.projectNonBillable"), t("totals.internal")].map((label) => (
              <div key={label} className="rounded-lg bg-muted/40 px-4 py-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <Skeleton className="mt-1 h-7 w-20" />
              </div>
            ))}
          </div>
        </section>
        <div className="min-h-[320px]">
          <div className="hidden lg:block">
            <DataTableSkeleton columns={["w-[22%]", "w-[24%]", "w-[20%]", "w-[12%]", "w-[14%]", "w-[8%]"]} />
          </div>
          <div className="space-y-3 lg:hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} aria-hidden className="rounded-card bg-card p-4 shadow-soft">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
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
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <HelpHint topic="timeEntry" />
        </div>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        {canManageActivities && (
          <button
            type="button"
            onClick={() => setActivitiesOpen(true)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-accent sm:w-auto"
          >
            <Icon name="building-2" className="h-4 w-4" />
            {t("actions.manageActivities")}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground sm:w-auto"
        >
          <Icon name="clock" className="h-4 w-4" />
          {t("actions.logTime")}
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

  const fmtWhen = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });

  const fmtDay = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false });

  const editedChip = (r: TimeEntry) =>
    r.edited_at ? (
      <span
        title={
          r.original_duration_minutes !== null
            ? t("dialog.editedTrace", {
                duration: formatMinutes(r.original_duration_minutes),
                when: fmtWhen(r.edited_at),
              })
            : undefined
        }
        className="whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700"
      >
        {t("badges.edited")}
      </span>
    ) : null;

  const badges = (r: TimeEntry, includeEdited = true) => (
    <span className="flex flex-wrap gap-1">
      {r.entry_type === "internal" ? (
        <span className="whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">
          {t("badges.internal")}
        </span>
      ) : (
        <span
          className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
            r.billable ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {r.billable ? t("badges.billable") : t("badges.nonBillable")}
        </span>
      )}
      {r.billed && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
          <Icon name="lock" className="h-3 w-3" />
          {t("badges.billed")}
        </span>
      )}
      {includeEdited && editedChip(r)}
    </span>
  );

  const rowActions = (r: TimeEntry) =>
    r.billed || !canMutate(r) ? null : (
      <ActionMenu
        items={[
          {
            label: t("actions.edit"),
            icon: "pencil",
            onClick: () => {
              setEditing(r);
              setDialogOpen(true);
            },
          },
          {
            label: t("actions.delete"),
            icon: "trash-2",
            danger: true,
            onClick: () => handleDelete(r),
          },
        ]}
      />
    );

  const inputCls = "w-full min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm";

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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-7">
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
            value={filterType}
            onValueChange={(v) => {
              setFilterType(v);
              resetPage();
            }}
            options={[
              { value: "", label: t("filters.allTypes") },
              { value: "project", label: t("filters.projectOnly") },
              { value: "internal", label: t("filters.internalOnly") },
            ]}
            className="w-full"
            ariaLabel={t("fields.entryType")}
          />
          <Select
            value={filterBillable}
            onValueChange={(v) => {
              setFilterBillable(v);
              resetPage();
            }}
            options={[
              { value: "", label: t("filters.allBillable") },
              { value: "true", label: t("filters.billableOnly") },
              { value: "false", label: t("filters.nonBillableOnly") },
            ]}
            className="w-full"
            ariaLabel={t("fields.billable")}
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

        {totals && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                [t("totals.total"), totals.total_minutes],
                [t("totals.projectBillable"), totals.project_billable_minutes],
                [t("totals.projectNonBillable"), totals.project_non_billable_minutes],
                [t("totals.internal"), totals.internal_minutes],
              ] as const
            ).map(([label, minutes]) => (
              <div key={label} className="rounded-lg bg-muted/40 px-4 py-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-lg font-semibold tabular-nums">{formatMinutes(minutes)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="min-h-[320px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton columns={["w-[22%]", "w-[24%]", "w-[20%]", "w-[12%]", "w-[14%]", "w-[8%]"]} />
              </div>
              <div className="space-y-3 lg:hidden">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} aria-hidden className="rounded-card bg-card p-4 shadow-soft">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="h-3 w-1/3" />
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
            <Icon name="clock" className="h-8 w-8 text-muted-foreground" />
            <h3 className="mt-3 text-base font-semibold text-foreground">{t("empty.title")}</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("empty.description")}</p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block">
              <DataTable
                columns={[
                  {
                    key: "member",
                    header: t("fields.member"),
                    width: "w-[20%]",
                    render: (r) => (
                      <span className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={r.member?.name ?? "?"}
                          seed={r.member?.id ?? r.membership_id} userId={r.member?.id}
                          className="h-9 w-9 shrink-0 text-xs"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-foreground">
                            {r.member?.name ?? "—"}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {fmtWhen(r.started_at)}
                          </span>
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: "work",
                    header: t("fields.workItem"),
                    width: "w-[24%]",
                    render: (r) => (
                      <span className="block min-w-0">
                        <span
                          className="block truncate font-medium text-foreground"
                          title={
                            r.entry_type === "internal"
                              ? internalActivityLabel(r, (k) => t(k))
                              : (r.task?.title ?? r.project?.name ?? undefined)
                          }
                        >
                          {r.entry_type === "internal"
                            ? internalActivityLabel(r, (k) => t(k))
                            : (r.task?.title ?? r.project?.name ?? "—")}
                        </span>
                        {r.entry_type !== "internal" && r.task && r.project && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {r.project.name}
                          </span>
                        )}
                        {r.entry_type === "internal" && (r.client || r.lead) && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {r.client?.name ?? r.lead?.name}
                          </span>
                        )}
                        {r.note && (
                          <span
                            className="block truncate text-xs text-muted-foreground"
                            title={r.note}
                          >
                            {r.note}
                          </span>
                        )}
                      </span>
                    ),
                  },
                  {
                    key: "interval",
                    header: t("fields.date"),
                    width: "w-[20%]",
                    render: (r) => (
                      <span className="flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
                        <span className="tabular-nums">
                          {fmtDay(r.started_at)} · {fmtTime(r.started_at)}–{fmtTime(r.ended_at)}
                        </span>
                        {editedChip(r)}
                      </span>
                    ),
                  },
                  {
                    key: "duration",
                    header: t("fields.duration"),
                    width: "w-[10%]",
                    cellClassName: "text-base font-semibold tabular-nums",
                    render: (r) => formatMinutes(r.duration_minutes),
                  },
                  {
                    key: "status",
                    header: t("fields.status"),
                    width: "w-[18%]",
                    render: (r) => badges(r, false),
                  },
                  {
                    key: "actions",
                    header: "",
                    width: "w-[8%]",
                    render: (r) => rowActions(r),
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
                    <Avatar
                      name={r.member?.name ?? "?"}
                      seed={r.member?.id ?? r.membership_id} userId={r.member?.id}
                      className="h-10 w-10 shrink-0 text-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {r.entry_type === "internal"
                          ? internalActivityLabel(r, (k) => t(k))
                          : (r.task?.title ?? r.project?.name ?? "—")}
                      </p>
                      {r.entry_type !== "internal" && r.task && r.project && (
                        <p className="truncate text-xs text-muted-foreground">{r.project.name}</p>
                      )}
                      {r.entry_type === "internal" && (r.client || r.lead) && (
                        <p className="truncate text-xs text-muted-foreground">
                          {r.client?.name ?? r.lead?.name}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {r.member?.name ?? "—"} · {fmtWhen(r.started_at)}
                      </p>
                      {r.note && (
                        <p className="mt-1 truncate text-xs text-muted-foreground" title={r.note}>
                          {r.note}
                        </p>
                      )}
                      <div className="mt-2">{badges(r)}</div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-base font-semibold tabular-nums">
                        {formatMinutes(r.duration_minutes)}
                      </span>
                      {rowActions(r)}
                    </div>
                  </div>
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
                onPerPageChange={(n) => {
                  setPerPage(n);
                  setPage(1);
                }}
              />
            )}
          </>
        )}
      </div>

      {dialogOpen && (
        <TimeEntryDialog
          entry={editing}
          projects={projects}
          currentUserId={session.user.id}
          onClose={() => setDialogOpen(false)}
          onSaved={() => {
            setNotice(t("saved"));
            load();
          }}
        />
      )}
      {activitiesOpen && (
        <InternalActivitiesDialog onClose={() => setActivitiesOpen(false)} />
      )}
      {deleteReasonEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-soft-lg">
            <h2 className="text-lg font-semibold">{t("deleteReason.title")}</h2>
            <p className="text-sm text-muted-foreground">{t("deleteReason.description")}</p>
            <input
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder={t("placeholders.editReason")}
              maxLength={500}
              className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteReasonEntry(null)}
                className="inline-flex items-center justify-center rounded-md border border-border px-4 py-2 text-sm"
              >
                {t("actions.cancel")}
              </button>
              <button
                type="button"
                disabled={!deleteReason.trim()}
                onClick={confirmDeleteWithReason}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 disabled:opacity-50"
              >
                <Icon name="trash-2" className="h-4 w-4" />
                {t("actions.delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

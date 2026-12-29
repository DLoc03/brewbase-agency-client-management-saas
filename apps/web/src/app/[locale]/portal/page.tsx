"use client";

import { usePortalAuth } from "@/lib/portal-auth";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PortalCard, portalCardClass } from "@/components/portal/PortalCard";
import { CardIcon } from "@/components/portal/CardIcon";
import { PhaseBar } from "@/components/portal/PhaseBar";
import { StatusDot, projectStatusTone } from "@/components/portal/StatusDot";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { PortalLanding } from "@/components/portal/PortalLanding";
import { formatMoney } from "@/lib/currency";
import { ApprovalDueChip } from "@/components/projects/ApprovalDueChip";

/**
 * Portal Overview — FE-038 Part 2 redesign.
 * The client home answers three questions only: what needs me,
 * where are my projects, what changed lately. Everything renders
 * from the dashboard payload (GET /api/portal/dashboard); milestone
 * phases come from the per-project Portal payload, which only ever
 * carries client-visible milestones. There is deliberately NO
 * single agency-contact card in the side column and NO
 * internal-task data on this page: managers differ per project, so
 * each project card names its own manager (BE-021), and progress is
 * phase-based, never a task counter.
 */

interface DashboardProject {
  id: number;
  name: string;
  status: string;
  project_manager?: { id: number; name: string } | null;
  start_date: string | null;
  due_date: string | null;
}

interface PortalMilestone {
  id: number;
  name: string;
  due_date: string | null;
  status: string;
  progress_percent: number;
}

interface DashboardData {
  projects: DashboardProject[];
  pending_approvals: {
    count: number;
    items: Array<{ id: number; project_id: number; project_name: string; title: string; due_date?: string | null; is_overdue?: boolean; created_at: string }>;
  };
  unpaid_invoices: {
    count: number;
    total_due: number;
    /** BE-021: earliest due date among the open invoices + the
     *  workspace base currency, both from the dashboard payload. */
    next_due_date?: string | null;
    currency?: string;
  };
  recent_files: Array<{
    id: number;
    original_name: string;
    project_id: number;
    uploader_kind: string;
    uploaded_by?: { id: number; name: string } | null;
    created_at: string;
  }>;
}

/** Date-only values (YYYY-MM-DD) are pinned to local midnight so the
 *  rendered day never shifts with the viewer's timezone. */
function parseDate(value: string): Date {
  return new Date(value.length === 10 ? `${value}T00:00:00` : value);
}

/** Long form per the PO brief: vi → 30/12/2026, en → Dec 30, 2026. */
function formatDateLong(value: string | null, locale: string): string | null {
  if (!value) return null;
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return null;
  return locale === "vi"
    ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date)
    : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

/** Short form for meta lines: vi → 30/12, en → Dec 30. */
function formatDateShort(value: string, locale: string): string {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return locale === "vi"
    ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(date)
    : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

function OverviewSkeleton() {
  return (
    <div aria-hidden className="space-y-8">
      <div>
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <PortalCard key={i} className="p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-[10px]" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="mt-4 h-6 w-2/3" />
            <Skeleton className="mt-3 h-4 w-1/2" />
            <Skeleton className="mt-5 h-9 w-32" />
          </PortalCard>
        ))}
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Skeleton className="h-6 w-40" />
          <div className="mt-4 space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <PortalCard key={i} className="p-5">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="mt-3 h-4 w-1/3" />
                <Skeleton className="mt-5 h-2 w-full rounded-full" />
                <Skeleton className="mt-3 h-4 w-1/2" />
              </PortalCard>
            ))}
          </div>
        </div>
        <PortalCard className="h-fit p-5">
          <Skeleton className="h-5 w-32" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="mt-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="mt-2 h-3 w-1/2" />
            </div>
          ))}
        </PortalCard>
      </div>
    </div>
  );
}

export default function PortalDashboardPage() {
  const { session, isLoading } = usePortalAuth();
  const locale = useLocale();
  const t = useTranslations("Portal");
  const to = useTranslations("Portal.overview");
  const tp = useTranslations("Portal.projects");
  const ts = useTranslations("Projects");

  const [data, setData] = useState<DashboardData | null>(null);
  // Milestones per project, enriched from the Portal project payload:
  // undefined = still loading, null = unavailable (card renders
  // without the phase bar rather than with invented phases).
  const [milestones, setMilestones] = useState<Record<number, PortalMilestone[] | null>>({});
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useColdSkeleton(loading && !data && !error);

  // FIX-072: no page-level guard here. `/portal` is public (FE-034):
  // no session → <PortalLanding/>, session → overview. Protection for
  // sub-pages stays with middleware + PortalAuthProvider.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/portal/dashboard", { headers: { Accept: "application/json" } });
        expireSessionIfUnauthorized("portal", res.status, "/api/portal/dashboard");
        if (!res.ok) throw new Error("fail");
        const body = await res.json();
        if (!cancelled) setData(body.data as DashboardData);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [session]);

  // Phase data lives on the project payload, not the dashboard one:
  // enrich each listed project with its client-visible milestones.
  useEffect(() => {
    if (!data || data.projects.length === 0) return;
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        data.projects.map(async (project) => {
          try {
            const res = await fetch(`/api/portal/projects/${project.id}`, {
              headers: { Accept: "application/json" },
            });
            if (!res.ok) return [project.id, null] as const;
            const body = await res.json();
            const list = (body.data?.milestones ?? []) as PortalMilestone[];
            return [project.id, list] as const;
          } catch {
            return [project.id, null] as const;
          }
        })
      );
      if (!cancelled) setMilestones(Object.fromEntries(entries));
    })();
    return () => { cancelled = true; };
  }, [data]);

  const recentEvents = useMemo(() => {
    if (!data) return [];
    const projectName = (id: number) => data.projects.find((p) => p.id === id)?.name;
    const events = [
      ...data.pending_approvals.items.map((a) => ({
        key: `approval-${a.id}`,
        projectId: a.project_id,
        text: to("recentApproval", { title: a.title }),
        meta: [projectName(a.project_id) ?? a.project_name, formatDateShort(a.created_at, locale)]
          .filter(Boolean)
          .join(" · "),
        at: parseDate(a.created_at).getTime() || 0,
      })),
      ...data.recent_files.map((f) => ({
        key: `file-${f.id}`,
        projectId: f.project_id,
        text:
          f.uploader_kind === "client"
            ? to("recentFileUploaded", { file: f.original_name })
            : to("recentFileShared", { author: f.uploaded_by?.name ?? t("unknownAuthor"), file: f.original_name }),
        meta: [projectName(f.project_id), formatDateShort(f.created_at, locale)].filter(Boolean).join(" · "),
        at: parseDate(f.created_at).getTime() || 0,
      })),
    ];
    return events.sort((a, b) => b.at - a.at).slice(0, 5);
  }, [data, locale, t, to]);

  if (isLoading) {
    // FIX-096: greeting is session data; anchor with the same
    // overview skeleton frame instead of a blank page.
    return (
      <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8" aria-busy="true">
        <OverviewSkeleton />
      </main>
    );
  }
  if (!session) return <PortalLanding />;

  const projects = data?.projects ?? [];
  const approvals = data?.pending_approvals;
  const unpaid = data?.unpaid_invoices;
  const waitingCount = (approvals?.count ?? 0) + (unpaid?.count ?? 0);
  const activeProjects = projects.filter((p) => p.status === "in_progress").length;
  // BE-021: the invoice card formats with the workspace currency the
  // dashboard payload now carries (USD only as a legacy fallback —
  // other Portal surfaces keep their existing convention).
  const currency = unpaid?.currency ?? "USD";
  const nextDueLong = unpaid?.next_due_date ? formatDateLong(unpaid.next_due_date, locale) : null;

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      {error && (
        <p className="mb-5 rounded-[var(--portal-card-radius)] bg-red-50 px-4 py-3 text-sm text-red-700">
          {tp("loadError")}
        </p>
      )}

      {showSkeleton ? (
        <OverviewSkeleton />
      ) : !data ? (
        <div className="min-h-[60vh]" />
      ) : (
        <div className="space-y-8">
          {/* Greeting + waiting summary */}
          <section>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
              {to("greeting", { name: session.client.name })}
            </h1>
            <p className="mt-2 text-[15px] text-slate-600">
              {waitingCount > 0 ? to("summaryWaiting", { count: waitingCount }) : to("summaryOnTrack")}
            </p>
          </section>

          {/* Action cards: only what genuinely waits on the client */}
          {waitingCount === 0 ? (
            <PortalCard className="p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <CardIcon icon="check" tone="done" />
                <StatusDot tone="done" label={to("onTrackTitle")} className="font-medium text-slate-900" />
              </div>
              <p className="mt-3 text-sm text-slate-600">{to("onTrackText")}</p>
            </PortalCard>
          ) : (
            <div className={`grid gap-4 ${approvals && approvals.count > 0 ? "md:grid-cols-2" : ""}`}>
              {approvals && approvals.count > 0 && (
                <PortalCard className="min-w-0 p-5 sm:p-6">
                  <div className="flex items-center gap-3">
                    <CardIcon icon="check-square" tone="action" />
                    <StatusDot tone="action" label={t("pendingApprovals")} className="font-medium" />
                  </div>
                  <h2 className="mt-3 line-clamp-2 text-lg font-semibold text-slate-900">
                    {approvals.items[0]?.title}
                  </h2>
                  {approvals.items[0] && (
                    <p className="mt-2 flex">
                      <ApprovalDueChip approval={{ status: "pending", due_date: approvals.items[0].due_date, is_overdue: approvals.items[0].is_overdue }} surface="portal" />
                    </p>
                  )}
                  <p className="mt-1.5 truncate text-sm text-slate-600">
                    {approvals.items[0]?.project_name}
                    {approvals.count > 1 && (
                      <span className="text-slate-500"> · {to("approvalsMore", { count: approvals.count - 1 })}</span>
                    )}
                  </p>
                  <Link
                    href={`/portal/projects/${approvals.items[0]?.project_id}?tab=approvals`}
                    className="mt-5 inline-flex items-center justify-center rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand-on)] transition-colors hover:bg-[var(--brand-hover)]"
                  >
                    {to("reviewButton")}
                  </Link>
                </PortalCard>
              )}

              <PortalCard className="min-w-0 p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <CardIcon icon="receipt" tone={unpaid && unpaid.count > 0 ? "action" : "done"} />
                  <StatusDot
                    tone={unpaid && unpaid.count > 0 ? "action" : "done"}
                    label={t("login.tileInvoicesTitle")}
                    className="font-medium"
                  />
                </div>
                {unpaid && unpaid.count > 0 ? (
                  <>
                    <p className="mt-3 text-2xl font-semibold text-slate-900">
                      {formatMoney(unpaid.total_due, currency, locale) ?? unpaid.total_due}
                    </p>
                    <p className="mt-1.5 text-sm text-slate-600">
                      {to("invoiceDue", { count: unpaid.count })}
                      {nextDueLong && <> · {to("invoiceNextDue", { date: nextDueLong })}</>}
                    </p>
                    <Link
                      href="/portal/invoices"
                      className="mt-5 inline-flex items-center justify-center rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-soft-sm transition-colors hover:bg-slate-50"
                    >
                      {to("payButton")}
                    </Link>
                  </>
                ) : (
                  <>
                    <h2 className="mt-3 text-lg font-semibold text-slate-900">{to("paidUpTitle")}</h2>
                    <p className="mt-1.5 text-sm text-slate-600">{to("paidUpHint")}</p>
                    <Link
                      href="/portal/invoices"
                      className="mt-4 inline-block text-sm font-medium text-[var(--brand-ink)] hover:underline"
                    >
                      {to("paymentHistoryLink")}
                    </Link>
                  </>
                )}
              </PortalCard>
            </div>
          )}

          {/* Projects (main column) + recent updates (side column) */}
          <div className="grid min-w-0 gap-6 lg:grid-cols-3">
            <section className="min-w-0 lg:col-span-2">
              <div className="flex min-w-0 items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold text-slate-900">{tp("title")}</h2>
                {activeProjects > 0 && (
                  <span className="shrink-0 text-sm text-slate-500">{to("activeCount", { count: activeProjects })}</span>
                )}
              </div>

              {projects.length === 0 ? (
                <PortalCard className="mt-4 p-6 text-center sm:p-8">
                  <p className="text-sm font-medium text-slate-700">{tp("empty")}</p>
                  <p className="mt-1 text-sm text-slate-500">{tp("emptyHint")}</p>
                </PortalCard>
              ) : (
                <div className="mt-4 space-y-4">
                  {projects.map((project) => {
                    const phases = milestones[project.id];
                    const start = formatDateLong(project.start_date, locale);
                    const end = formatDateLong(project.due_date, locale);
                    const dateRange = [start, end].filter(Boolean).join(" – ");
                    const total = phases?.length ?? 0;
                    const firstOpen = phases ? phases.findIndex((m) => m.status !== "completed") : -1;
                    const currentIdx = phases && total > 0 ? (firstOpen === -1 ? total - 1 : firstOpen) : -1;
                    const current = currentIdx >= 0 ? phases?.[currentIdx] : undefined;
                    const next = phases && firstOpen >= 0 ? phases[firstOpen + 1] : undefined;
                    const nextDate = next ? formatDateLong(next.due_date, locale) : null;
                    return (
                      <Link
                        key={project.id}
                        href={`/portal/projects/${project.id}`}
                        className={`${portalCardClass} block min-w-0 p-5 transition-shadow hover:shadow-soft-lg sm:p-6`}
                      >
                        <div className="flex min-w-0 items-start justify-between gap-3">
                          <h3 className="min-w-0 truncate text-base font-semibold text-slate-900 sm:text-lg">
                            {project.name}
                          </h3>
                          <StatusDot
                            tone={projectStatusTone(project.status)}
                            label={ts(`statuses.${project.status}`)}
                            className="shrink-0"
                          />
                        </div>
                        {dateRange && <p className="mt-1.5 text-sm text-slate-500">{dateRange}</p>}
                        {project.project_manager && (
                          <p className="mt-1 truncate text-sm text-slate-500">
                            {to("managedBy", { name: project.project_manager.name })}
                          </p>
                        )}

                        {phases === undefined ? (
                          <div aria-hidden className="mt-5">
                            <Skeleton className="h-2 w-full rounded-full" />
                            <Skeleton className="mt-3 h-4 w-1/2" />
                          </div>
                        ) : phases && phases.length > 0 ? (
                          <>
                            <div className="mt-5">
                              <PhaseBar segments={phases} />
                            </div>
                            <div className="mt-3 flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                              <p className="min-w-0 text-slate-600">
                                {to("phaseLine", { current: currentIdx + 1, total })}
                                {current && (
                                  <>
                                    {" · "}
                                    <span className="font-medium text-slate-900">{current.name}</span>
                                  </>
                                )}
                              </p>
                              {next && (
                                <p className="min-w-0 text-slate-500">
                                  {to("nextMilestone", { name: next.name })}
                                  {nextDate && <> · {nextDate}</>}
                                </p>
                              )}
                            </div>
                          </>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            {recentEvents.length > 0 && (
              <aside className="min-w-0">
                <PortalCard className="p-5 sm:p-6">
                  <div className="flex items-center gap-2.5">
                    <CardIcon icon="clock" tone="progress" size="sm" />
                    <h3 className="text-base font-semibold text-slate-900">{to("recentTitle")}</h3>
                  </div>
                  <ul className="mt-2 divide-y divide-slate-100">
                    {recentEvents.map((event) => (
                      <li key={event.key}>
                        <Link
                          href={`/portal/projects/${event.projectId}`}
                          className="-mx-2 block cursor-pointer rounded-lg px-2 py-3 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[var(--brand-ink)]/40"
                        >
                          <p className="line-clamp-2 text-sm text-slate-900">{event.text}</p>
                          {event.meta && <p className="mt-0.5 truncate text-xs text-slate-500">{event.meta}</p>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </PortalCard>
              </aside>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

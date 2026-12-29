"use client";

import { usePortalAuth, type PortalProject } from "@/lib/portal-auth";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/currency";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/shell/Icon";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { PortalCard } from "@/components/portal/PortalCard";
import { CardIcon } from "@/components/portal/CardIcon";
import { StatusDot, projectStatusTone, type StatusTone } from "@/components/portal/StatusDot";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { FileVersionsDialog } from "@/components/projects/FileVersionsDialog";
import { FileCommentsDialog } from "@/components/projects/FileCommentsDialog";
import {
  downloadLockState,
  isDownloadBlocked,
  replaceCurrentVersion,
  versionLabel,
  type DownloadLockState,
} from "@/lib/projects/files";
import { DownloadLockChip } from "@/components/projects/DownloadLockChip";
import { ApprovalDueChip } from "@/components/projects/ApprovalDueChip";
import { ApprovalDates } from "@/components/projects/ApprovalDates";
import { ApprovalBatchHistory, type ApprovalBatchHistoryData } from "@/components/projects/ApprovalBatchHistory";
import { ApprovalRecordButton } from "@/components/projects/ApprovalRecordButton";
import {
  APPROVAL_LIST_PER_PAGE,
  approvalListQueryString,
  mergeApprovalItems,
  parseApprovalListResponse,
  portalApprovalCommentErrorKey,
  portalApprovalResponseError,
  sortApprovalsByDue,
  type ApprovalBatchFields,
  type ApprovalCounts,
  type ApprovalListQuery,
} from "@/lib/projects/approvals";
import { ApprovalList } from "@/components/projects/ApprovalList";
import { PortalScopeChanges } from "@/components/portal/PortalScopeChanges";
import { HelpHint } from "@/components/ui/HelpHint";

/**
 * Portal Project Detail — FE-038 Part 3 redesign.
 * Header card with a per-milestone phase strip (progress lives ONLY
 * there — the stat-card row, the progress ring and the project-level
 * task percent are gone), then tabs directly under the header:
 * Overview · Deliverables · Approvals (badge) · Files · History.
 * There is deliberately NO Discussion tab on the Portal (PO brief):
 * the comments UI is removed from this page only — the backend
 * comment endpoints and the composed history feed are untouched.
 * Internal tasks are never rendered anywhere on this page; the only
 * progress shown is milestone-based, over client-visible milestones.
 *
 * There is no deliverable entity in the system: the "Deliverables"
 * views are the project's approval requests — the items the agency
 * sends the client for review — re-labelled from the client's point
 * of view (pending → waiting for your approval, changes requested →
 * agency is working on it, approved → approved). Project finances
 * are summed from the client's own Portal invoice list, filtered to
 * this project and to issued invoices only (derived sent / overdue
 * / paid); the project payload itself carries no finance block.
 */

// Khoi B (FIX-097): scope-change confirmation tab; the request
// email deep-links here with ?tab=scope-changes.
type Tab = "overview" | "deliverables" | "approvals" | "scope-changes" | "files" | "history";
const TAB_VALUES: Tab[] = ["overview", "deliverables", "approvals", "scope-changes", "files", "history"];

function fileIcon(name: string, mime: string): string {
  const n = name.toLowerCase();
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(n)) return "image";
  if (mime === "application/pdf" || /\.pdf$/i.test(n)) return "file-text";
  if (/\.(xlsx?|csv|ods)$/i.test(n) || mime.includes("spreadsheet") || mime.includes("csv")) return "file-spreadsheet";
  if (/\.(zip|rar|7z|tar|gz)$/i.test(n) || mime.includes("zip") || mime.includes("archive")) return "archive";
  return "file";
}

function Dropzone({ onFile, label, error }: { onFile: (f: File) => void; label: string; error: string | null }) {
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) { setSelected(f); onFile(f); } }}
      onClick={() => inputRef.current?.click()}
      className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors ${dragging ? "border-[var(--brand-ink)] bg-[var(--brand-tint)]" : "border-slate-300 bg-white hover:border-slate-400"}`}
    >
      <Icon name="upload" className="h-6 w-6 text-[var(--brand-ink)]" />
      <p className="mt-2 text-sm text-slate-500">{selected ? selected.name : label}</p>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
      <input ref={inputRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setSelected(f); onFile(f); } e.target.value = ""; }} />
    </div>
  );
}

interface PortalFile { id: number; original_name: string; size_bytes: number; mime_type: string; uploader_kind: string; client_visible: boolean; version_group_id?: number; version_number?: number; is_current_version?: boolean; comments_count?: number; download_locked?: boolean; download_lock?: DownloadLockState | null; created_at: string; uploaded_by?: { id: number; name: string } }
interface PortalApproval extends ApprovalBatchHistoryData { id: number; title: string; description: string | null; status: string; due_date?: string | null; is_overdue?: boolean; file_version_number?: number | null; response_comment: string | null; responded_at: string | null; created_at: string; created_by?: { id: number; name: string } | null; responded_by?: { id: number; name: string } }
interface HistoryEvent { type: string; occurred_at: string; [k: string]: unknown }
interface PortalInvoiceLite { id: number; status: string; total: string | number; paid_total: string | number; balance_due: string | number; project: { id: number; name: string } | null }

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

function toDateOnly(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Monday of the week containing the given date (local time). */
function weekStartOf(d: Date): Date {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Whole days from today until the given date (negative = past). */
function daysUntil(value: string): number {
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((startOfDay(parseDate(value)) - startOfDay(new Date())) / 86_400_000);
}

/** Approval status → StatusDot tone, shared by the Approvals tab and
 *  the client-view Deliverables lists. */
function approvalTone(status: string): StatusTone {
  switch (status) {
    case "approved": return "done";
    case "changes_requested": return "progress";
    default: return "action";
  }
}

function DetailSkeleton({ staticBreadcrumb = false }: { staticBreadcrumb?: boolean }) {
  // FE-038 Part 3 §9: geometric twin of the new structure — breadcrumb,
  // header card with phase strip, tab row, two-column tab body.
  return (
    <div aria-hidden className="space-y-6">
      {staticBreadcrumb ? null : <Skeleton className="h-4 w-44" />}
      <PortalCard className="p-5 sm:p-6">
        <Skeleton className="h-8 w-2/3 max-w-full" />
        <Skeleton className="mt-3 h-4 w-1/2" />
        <div className="mt-7 grid gap-5 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i}>
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="mt-2.5 h-4 w-3/4" />
              <Skeleton className="mt-1.5 h-3 w-1/2" />
            </div>
          ))}
        </div>
      </PortalCard>
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-lg" />
        ))}
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <PortalCard key={i} className="p-5 sm:p-6">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="mt-4 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-2/3" />
            </PortalCard>
          ))}
        </div>
        <div className="space-y-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <PortalCard key={i} className="p-5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-3 h-5 w-2/3" />
              <Skeleton className="mt-2 h-4 w-1/2" />
            </PortalCard>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PortalProjectDetailPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  const td = useTranslations("Portal.detail");
  return (
    <Suspense
      fallback={
        // FIX-096 static frame even before the page mounts.
        <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-6 sm:px-6 lg:px-8" aria-busy="true">
          <nav aria-label="breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm text-slate-500">
            <Link href="/portal" className="shrink-0 transition-colors hover:text-slate-900">
              {td("breadcrumbProjects")}
            </Link>
            <span aria-hidden>/</span>
            <Skeleton className="h-4 w-40 max-w-full" />
          </nav>
          <div className="mt-4">
            <DetailSkeleton staticBreadcrumb />
          </div>
        </main>
      }
    >
      <ProjectDetail projectId={projectId} />
    </Suspense>
  );
}

function ProjectDetail({ projectId }: { projectId: string }) {
  const { session, isLoading } = usePortalAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("Portal");
  const td = useTranslations("Portal.detail");
  const to = useTranslations("Portal.overview");
  const tNav = useTranslations("Portal.nav");
  const tProject = useTranslations("Portal.projects");
  const ts = useTranslations("Projects");
  const tc = useTranslations("Common");
  const locale = useLocale();

  const [project, setProject] = useState<PortalProject | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useColdSkeleton(loading && !project && !loadError);

  const paramTab = searchParams.get("tab");
  const [tab, setTabState] = useState<Tab>(
    TAB_VALUES.includes(paramTab as Tab) ? (paramTab as Tab) : "overview"
  );
  const setTab = (next: Tab) => {
    setTabState(next);
    const url = next === "overview" ? `/portal/projects/${projectId}` : `/portal/projects/${projectId}?tab=${next}`;
    router.replace(url, { scroll: false });
  };

  const [files, setFiles] = useState<PortalFile[]>([]);
  const [approvals, setApprovals] = useState<PortalApproval[]>([]);
  // FIX-096: approval list summary/batches/pagination from the API
  // when it returns them; client-side derivation otherwise.
  const [approvalCounts, setApprovalCounts] = useState<ApprovalCounts | null>(null);
  const [approvalBatches, setApprovalBatches] = useState<ApprovalBatchFields[]>([]);
  const [approvalHasMore, setApprovalHasMore] = useState(false);
  const [approvalLoadingMore, setApprovalLoadingMore] = useState(false);
  const approvalQueryRef = useRef<ApprovalListQuery>({
    filter: "all", batchId: "all", search: "", sort: "priority",
    page: 1, perPage: APPROVAL_LIST_PER_PAGE,
  });
  const approvalPageRef = useRef(1);
  const [respondingId, setRespondingId] = useState<number | null>(null);
  // Per-request state: several pending approvals render side by
  // side, so a shared comment/error would mirror one request's
  // text into every box and park the message at the card heading
  // instead of under the input that owns it (UI_GUIDELINES §10).
  const [responseComments, setResponseComments] = useState<Record<number, string>>({});
  const [approvalFieldErrors, setApprovalFieldErrors] = useState<Record<number, string>>({});
  const [approvalFormErrors, setApprovalFormErrors] = useState<Record<number, string>>({});
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [scopePending, setScopePending] = useState(0);
  const [invoices, setInvoices] = useState<PortalInvoiceLite[] | null>(null);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/portal/login");
  }, [isLoading, session, router]);

  // Khoi B: scope-change tab badge (proposals awaiting decision).
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/portal/projects/${projectId}/scope-changes`, {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        if (!cancelled && typeof body?.data?.pending_count === "number") {
          setScopePending(body.data.pending_count);
        }
      } catch {
        // Badge only; the tab itself reports load errors.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, projectId]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/portal/projects/${projectId}`, { headers: { Accept: "application/json" } });
        expireSessionIfUnauthorized("portal", res.status, `/api/portal/projects/${projectId}`);
        if (!res.ok) throw new Error("load failed");
        const body = await res.json();
        if (!cancelled) setProject(body.data as PortalProject);
      } catch {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [session, projectId]);

  // FIX-096: fetch one approvals page with the list contract
  // (status/delivery_batch_id/search/sort/page/per_page), union-
  // merging into the loaded items so the overview card,
  // deliverables and pending badge never lose rows. A 400/422
  // (backend not taking the new params yet) retries bare.
  const fetchApprovals = async (query: ApprovalListQuery, append: boolean) => {
    const page = append ? approvalPageRef.current + 1 : 1;
    const q = { ...query, page };
    approvalQueryRef.current = q;
    if (append) setApprovalLoadingMore(true);
    try {
      let url = `/api/portal/projects/${projectId}/approvals?${approvalListQueryString(q)}`;
      let res = await fetch(url, { headers: { Accept: "application/json" } });
      expireSessionIfUnauthorized("portal", res.status, url);
      if (!res.ok && (res.status === 400 || res.status === 422)) {
        url = `/api/portal/projects/${projectId}/approvals?per_page=${q.perPage}&page=${page}`;
        res = await fetch(url, { headers: { Accept: "application/json" } });
        expireSessionIfUnauthorized("portal", res.status, url);
      }
      if (!res.ok) return;
      const parsed = parseApprovalListResponse<PortalApproval>(await res.json(), page);
      approvalPageRef.current = parsed.page;
      setApprovals((prev) => mergeApprovalItems(prev, parsed.items));
      if (parsed.counts) setApprovalCounts(parsed.counts);
      if (parsed.batches.length > 0) {
        setApprovalBatches((prev) => {
          const byId = new Map(prev.map((b) => [b.id, b]));
          for (const batch of parsed.batches) {
            byId.set(batch.id, { ...byId.get(batch.id), ...batch });
          }
          return [...byId.values()];
        });
      }
      setApprovalHasMore(parsed.hasMore);
    } catch {
      // Keep the loaded list; the toolbar still filters client-side.
    } finally {
      if (append) setApprovalLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!session || !project) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/portal/projects/${projectId}/files?per_page=100`, { headers: { Accept: "application/json" } });
        expireSessionIfUnauthorized("portal", res.status, `/api/portal/projects/${projectId}/files?per_page=100`);
        if (res.ok) { const b = await res.json(); if (!cancelled) setFiles(b.data || []); }
      } catch {}
      if (!cancelled) void fetchApprovals(approvalQueryRef.current, false);
      try {
        const res = await fetch(`/api/portal/projects/${projectId}/history?per_page=100`, { headers: { Accept: "application/json" } });
        expireSessionIfUnauthorized("portal", res.status, `/api/portal/projects/${projectId}/history?per_page=100`);
        if (res.ok) { const b = await res.json(); if (!cancelled) setHistory(b.data || []); }
      } catch {}
      try {
        const res = await fetch(`/api/portal/invoices?per_page=100`, { headers: { Accept: "application/json" } });
        expireSessionIfUnauthorized("portal", res.status, `/api/portal/invoices?per_page=100`);
        if (res.ok) { const b = await res.json(); if (!cancelled) setInvoices(Array.isArray(b.data) ? b.data : []); }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [session, project, projectId]);

  const [fileError, setFileError] = useState<string | null>(null);
  // AP-1 (FE-054): version history dialog for one current file.
  const [versionFile, setVersionFile] = useState<PortalFile | null>(null);
  const [commentsFile, setCommentsFile] = useState<PortalFile | null>(null);
  const sideUploadRef = useRef<HTMLInputElement>(null);
  const handleUpload = async (file: File) => {
    setFileError(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch(`/api/portal/projects/${projectId}/files`, { method: "POST", body: fd });
      expireSessionIfUnauthorized("portal", res.status, `/api/portal/projects/${projectId}/files`);
      if (res.ok) {
        const b = await res.json();
        setFiles((prev) => [b.data, ...prev]);
      } else {
        const b = await res.json().catch(() => null);
        setFileError(b?.error?.message || t("uploadFailed"));
      }
    } catch {
      setFileError(t("uploadFailed"));
    }
  };

  const handleDeleteFile = async (fileId: number) => {
    setFileError(null);
    try {
      const res = await fetch(`/api/portal/projects/${projectId}/files/${fileId}`, { method: "DELETE" });
      expireSessionIfUnauthorized("portal", res.status, `/api/portal/projects/${projectId}/files/${fileId}`);
      if (res.ok) {
        setFiles((prev) => prev.filter((f) => f.id !== fileId));
      } else {
        const b = await res.json().catch(() => null);
        setFileError(b?.error?.message || t("deleteFailed"));
      }
    } catch {
      setFileError(t("deleteFailed"));
    }
  };

  const handleRespond = async (approvalId: number, decision: "approved" | "changes_requested") => {
    const comment = responseComments[approvalId] ?? "";
    const clearErrors = () => {
      setApprovalFieldErrors((prev) => { const next = { ...prev }; delete next[approvalId]; return next; });
      setApprovalFormErrors((prev) => { const next = { ...prev }; delete next[approvalId]; return next; });
    };
    clearErrors();
    const commentErrorKey = portalApprovalCommentErrorKey(decision, comment);
    if (commentErrorKey) {
      setApprovalFieldErrors((prev) => ({ ...prev, [approvalId]: t(commentErrorKey) }));
      document.getElementById(`approval-comment-${approvalId}`)?.focus();
      return;
    }
    setRespondingId(approvalId);
    try {
      const res = await fetch(`/api/portal/projects/${projectId}/approvals/${approvalId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ decision, comment: comment.trim() || undefined }),
      });
      expireSessionIfUnauthorized("portal", res.status, `/api/portal/projects/${projectId}/approvals/${approvalId}/respond`);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const mapped = portalApprovalResponseError(body, comment);
        if (mapped.field === "comment") {
          setApprovalFieldErrors((prev) => ({ ...prev, [approvalId]: t(mapped.key) }));
          document.getElementById(`approval-comment-${approvalId}`)?.focus();
        } else {
          setApprovalFormErrors((prev) => ({ ...prev, [approvalId]: t(mapped.key) }));
        }
        if (mapped.key === "alreadyResponded") {
          void fetchApprovals(approvalQueryRef.current, false);
        }
        return;
      }
      const b = await res.json();
      // FIX-096: the response carries the batch's new status, so
      // sibling requests in the same batch refresh their batch
      // chip immediately instead of waiting for a reload; the
      // refetch then reconciles counts/progress with the server.
      setApprovals((prev) =>
        prev.map((a) => {
          if (a.id === approvalId) return b.data;
          const batch = b.data?.delivery_batch;
          if (batch && a.delivery_batch?.id === batch.id) {
            return { ...a, delivery_batch: { ...a.delivery_batch, ...batch } };
          }
          return a;
        }),
      );
      void fetchApprovals(approvalQueryRef.current, false);
      setResponseComments((prev) => { const next = { ...prev }; delete next[approvalId]; return next; });
    } catch {
      setApprovalFormErrors((prev) => ({ ...prev, [approvalId]: t("loadError") }));
    } finally {
      setRespondingId(null);
    }
  };

  const milestones = project?.milestones ?? [];
  const pendingApprovals = sortApprovalsByDue(approvals.filter((a) => a.status === "pending"));
  const currentPhaseIdx = milestones.findIndex((m) => m.status !== "completed");
  const nextMilestone = currentPhaseIdx >= 0 ? milestones[currentPhaseIdx] : undefined;

  // Project finance from the client's own Portal invoice list: only
  // issued invoices of THIS project count (derived sent / overdue /
  // paid) — drafts and cancelled invoices are not project finance,
  // and agency-wide totals are never presented as project figures.
  const finance = useMemo(() => {
    if (!invoices || !project) return null;
    const mine = invoices.filter(
      (inv) => inv.project?.id === project.id && ["sent", "overdue", "paid"].includes(inv.status)
    );
    if (mine.length === 0) return null;
    const sum = (pick: (inv: PortalInvoiceLite) => string | number) =>
      mine.reduce((acc, inv) => acc + (parseFloat(String(pick(inv))) || 0), 0);
    return { count: mine.length, total: sum((i) => i.total), paid: sum((i) => i.paid_total), remaining: sum((i) => i.balance_due) };
  }, [invoices, project]);

  // "Updates from the agency": the composed project history feed,
  // newest first, grouped by week (Monday–Sunday) for the overview.
  const updateGroups = useMemo(() => {
    const groups: Array<{ key: string; label: string; events: HistoryEvent[] }> = [];
    for (const e of history.slice(0, 8)) {
      const at = parseDate(String(e.occurred_at ?? ""));
      if (Number.isNaN(at.getTime())) continue;
      const ws = weekStartOf(at);
      const we = new Date(ws);
      we.setDate(we.getDate() + 6);
      const key = toDateOnly(ws);
      let group = groups.find((g) => g.key === key);
      if (!group) {
        group = {
          key,
          label: td("weekLabel", { start: formatDateShort(toDateOnly(ws), locale), end: formatDateShort(toDateOnly(we), locale) }),
          events: [],
        };
        groups.push(group);
      }
      group.events.push(e);
    }
    return groups;
  }, [history, locale, td]);

  if (isLoading || !session) {
    // FIX-096 static frame: breadcrumb label anchors the page;
    // project name/title are data, so the rest stays skeleton.
    return (
      <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-6 sm:px-6 lg:px-8" aria-busy="true">
        <nav aria-label="breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm text-slate-500">
          <Link href="/portal" className="shrink-0 transition-colors hover:text-slate-900">
            {td("breadcrumbProjects")}
          </Link>
          <span aria-hidden>/</span>
          <Skeleton className="h-4 w-40 max-w-full" />
        </nav>
        <div className="mt-4">
          <DetailSkeleton staticBreadcrumb />
        </div>
      </main>
    );
  }

  const historyText = (e: HistoryEvent): string => {
    const d = e as Record<string, unknown>;
    const actorName = String((d.actor as { name?: string } | null)?.name ?? (d.author as { name?: string } | null)?.name ?? "");
    const title = String(d.approval_title ?? "");
    const number = String(d.invoice_number ?? "");
    const amount = formatMoney(d.amount as string | number, "USD", locale) || String(d.amount ?? "");
    switch (String(d.type)) {
      case "comment": {
        const body = String(d.body ?? "");
        const excerpt = body.length > 80 ? body.slice(0, 80) + "…" : body;
        return d.file_name
          ? t("historyTypes.fileComment", { actor: actorName, file: String(d.file_name), version: versionLabel(d.file_version_number as number), excerpt })
          : t("historyTypes.comment", { actor: actorName, excerpt });
      }
      case "approval_requested":
        return t("historyTypes.approval_requested", { title });
      case "approval_responded": {
        const decLabel = String(d.decision ?? "") === "approved" ? t("historyDecisionApproved") : t("historyDecisionChanges");
        return t("historyTypes.approval_responded", { actor: actorName, decision: decLabel, title });
      }
      case "invoice_issued":
        return t("historyTypes.invoice_issued", { number, amount });
      case "invoice_paid":
        return t("historyTypes.invoice_paid", { number, amount });
      case "file_download_locked":
        return t("historyTypes.fileDownloadLocked", { actor: actorName, file: String(d.file_name ?? "") });
      case "file_download_unlocked":
        return t(
          d.manual ? "historyTypes.fileDownloadUnlockedManual" : "historyTypes.fileDownloadUnlocked",
          { actor: actorName, file: String(d.file_name ?? "") },
        );
      default:
        return String(d.type);
    }
  };

  const deliverableLabel = (status: string): string =>
    status === "approved"
      ? td("deliverableStatus.approved")
      : status === "changes_requested"
        ? td("deliverableStatus.working")
        : td("deliverableStatus.pending");

  const renderDeliverables = (list: PortalApproval[]) =>
    list.length === 0 ? (
      <p className="mt-3 text-sm text-slate-500">{td("deliverablesEmpty")}</p>
    ) : (
      <ul className="divide-y divide-slate-100">
        {list.map((a) => (
          <li key={a.id} className="flex min-w-0 flex-col items-start gap-2 py-3 first:pt-4 sm:flex-row sm:justify-between sm:gap-3">
            <div className="min-w-0 max-w-full">
              <p className="break-words text-sm font-medium text-slate-900 sm:truncate">{a.title}</p>
              <p className="mt-0.5 truncate text-[13px] text-slate-500">
                {[a.created_by?.name, formatDateShort(a.created_at, locale)].filter(Boolean).join(" · ")}
              </p>
              {a.description && <p className="mt-0.5 line-clamp-1 text-[13px] text-slate-500">{a.description}</p>}
            </div>
            <span className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
              <ApprovalDueChip approval={a} surface="portal" />
              <StatusDot tone={approvalTone(a.status)} label={deliverableLabel(a.status)} className="shrink-0" />
            </span>
          </li>
        ))}
      </ul>
    );

  const tabs: Array<{ id: Tab; label: string; badge?: number }> = [
    { id: "overview", label: tNav("overview") },
    { id: "deliverables", label: td("deliverablesTab") },
    { id: "approvals", label: t("approvals"), badge: pendingApprovals.length },
    { id: "scope-changes", label: t("scopeChanges.tab"), badge: scopePending },
    { id: "files", label: t("files") },
    { id: "history", label: t("history") },
  ];

  const startLong = formatDateLong(project?.start_date ?? null, locale);
  const endLong = formatDateLong(project?.due_date ?? null, locale);
  const dateRange = [startLong, endLong].filter(Boolean).join(" – ");
  const nextDays = nextMilestone?.due_date ? daysUntil(nextMilestone.due_date) : null;
  const nextDaysText =
    nextDays === null ? null : nextDays > 0 ? td("daysLeft", { count: nextDays }) : nextDays === 0 ? td("dueToday") : td("overdueDays", { count: -nextDays });
  const financePct = finance && finance.total > 0 ? Math.max(0, Math.min(100, Math.round((finance.paid / finance.total) * 100))) : 0;

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-6 sm:px-6 lg:px-8">
      {loadError ? (
        <p className="rounded-[var(--portal-card-radius)] bg-red-50 px-4 py-3 text-sm text-red-700">{tProject("loadError")}</p>
      ) : showSkeleton ? (
        <DetailSkeleton />
      ) : !project ? (
        <div className="min-h-[60vh]" />
      ) : (
        <div>
          {/* Breadcrumb: "Projects" points at the Portal overview —
              there is no project-list page (Part 3 assumption). */}
          <nav aria-label="breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm text-slate-500">
            <Link href="/portal" className="shrink-0 transition-colors hover:text-slate-900">
              {td("breadcrumbProjects")}
            </Link>
            <span aria-hidden>/</span>
            <span className="truncate font-medium text-slate-900">{project.name}</span>
          </nav>

          {/* Header card: identity + the phase strip. Progress is
              shown ONLY here, per milestone — no stat cards, no
              progress ring, no task-based percent. The project
              manager (BE-021) sits at the card's right edge when
              the payload carries one — name + avatar only, there
              is deliberately no message action on the Portal. */}
          <PortalCard className="mt-4 p-5 sm:p-6">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-6 gap-y-4">
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                  <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{project.name}</h1>
                  <StatusDot tone={projectStatusTone(project.status)} label={ts(`statuses.${project.status}`)} className="shrink-0" />
                </div>
                {project.description && (
                  <p className="mt-2 whitespace-pre-line text-[15px] text-slate-600">{project.description}</p>
                )}
                {dateRange && <p className="mt-1.5 text-sm text-slate-500">{dateRange}</p>}
              </div>
              {project.project_manager && (
                <div className="flex shrink-0 items-center gap-3">
                  <Avatar name={project.project_manager.name} seed={project.project_manager.id} userId={project.project_manager.id} surface="portal" className="h-10 w-10 text-sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{project.project_manager.name}</p>
                    <p className="truncate text-xs text-slate-500">{td("projectManager")}</p>
                  </div>
                </div>
              )}
            </div>

            {milestones.length === 0 ? (
              <p className="mt-5 text-sm text-slate-500">{tProject("noMilestones")}</p>
            ) : (
              <div className="mt-7 flex min-w-0 flex-wrap gap-x-6 gap-y-5">
                {milestones.map((m, i) => {
                  const done = m.status === "completed";
                  const current = i === currentPhaseIdx;
                  const pct = done ? 100 : Math.max(0, Math.min(100, Math.round(m.progress_percent ?? 0)));
                  const dueShort = m.due_date ? formatDateShort(m.due_date, locale) : null;
                  const sub = done
                    ? [ts("milestoneStatuses.completed"), dueShort].filter(Boolean).join(" · ")
                    : current
                      ? dueShort
                        ? `${ts(`milestoneStatuses.${m.status}`)} · ${td("phaseDue", { date: dueShort })}`
                        : ts(`milestoneStatuses.${m.status}`)
                      : dueShort
                        ? td("phaseExpected", { date: dueShort })
                        : ts(`milestoneStatuses.${m.status}`);
                  return (
                    <div key={m.id} className="min-w-[150px] flex-1">
                      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-[var(--brand)] transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <p className={`mt-2.5 truncate text-sm ${current ? "font-semibold text-[var(--brand-ink)]" : "font-medium text-slate-700"}`}>
                        {i + 1} · {m.name}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] text-slate-500">{sub}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </PortalCard>

          {/* Tabs directly under the header card. NO Discussion tab
              exists on the Portal (PO brief) — see the file header. */}
          <div className="mt-6 flex items-center justify-between gap-2 border-b border-slate-200">
            <div className="flex gap-1 overflow-x-auto overflow-y-hidden">
              {tabs.map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setTab(tb.id)}
                  className={`-mb-px inline-flex shrink-0 items-center whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    tab === tb.id ? "border-[var(--brand-ink)] text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {tb.label}
                  {tb.badge !== undefined && tb.badge > 0 && (
                    <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-amber-800">
                      {tb.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-1.5 pb-1.5">
              <HelpHint topics={["fileVersions", "fileComments", "downloadLock", "approvalDeadline", "acceptanceRecord"]} variant="portal" />
            </div>
          </div>

          <div className="mt-6">
            {tab === "overview" && (
              <div className="grid min-w-0 gap-6 lg:grid-cols-3">
                <div className="min-w-0 space-y-6 lg:col-span-2">
                  {/* FE-052 (PO 2026-12-14): the pinned "waiting for
                      your approval" block carries NO border — the
                      pale-orange fill alone marks it as the action
                      blocking the agency. */}
                  {pendingApprovals.length > 0 && (
                    <div className="rounded-[var(--portal-card-radius)] bg-[#FFFAEB] p-5 shadow-[var(--portal-card-shadow)] sm:p-6">
                      <div className="flex items-center gap-3">
                        <CardIcon icon="check-square" tone="action" />
                        <StatusDot tone="action" label={t("pendingApprovals")} className="font-medium" />
                      </div>
                      <h3 className="mt-3 text-lg font-semibold text-slate-900">{pendingApprovals[0].title}</h3>
                      <p className="mt-2 flex"><ApprovalDueChip approval={pendingApprovals[0]} surface="portal" /></p>
                      {pendingApprovals[0].description && (
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{pendingApprovals[0].description}</p>
                      )}
                      {pendingApprovals.length > 1 && (
                        <p className="mt-1 text-sm text-slate-500">{to("approvalsMore", { count: pendingApprovals.length - 1 })}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => setTab("approvals")}
                        className="mt-4 inline-flex items-center justify-center rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand-on)] transition-colors hover:bg-[var(--brand-hover)]"
                      >
                        {td("openReview")}
                      </button>
                    </div>
                  )}

                  <PortalCard className="p-5 sm:p-6">
                    <h3 className="text-base font-semibold text-slate-900">{td("deliverablesTab")}</h3>
                    {renderDeliverables(approvals)}
                  </PortalCard>

                  <PortalCard className="p-5 sm:p-6">
                    <h3 className="text-base font-semibold text-slate-900">{td("updatesTitle")}</h3>
                    {updateGroups.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">{td("updatesEmpty")}</p>
                    ) : (
                      <div>
                        {updateGroups.map((group, gi) => (
                          <div key={group.key} className="mt-4 flex min-w-0 gap-3">
                            <span
                              aria-hidden
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${gi === 0 ? "bg-[var(--brand)]" : "bg-slate-300"}`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-medium text-slate-500">{group.label}</p>
                              {group.events.map((e, ei) => (
                                <p key={ei} className="mt-1.5 text-sm leading-relaxed text-slate-700">
                                  {historyText(e)}
                                </p>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </PortalCard>
                </div>

                <aside className="min-w-0 space-y-6">
                  {nextMilestone && (
                    <PortalCard className="p-5">
                      <div className="flex items-center gap-2.5">
                        <CardIcon icon="flag" tone="progress" size="sm" />
                        <p className="text-sm text-slate-500">{td("upcomingTitle")}</p>
                      </div>
                      <p className="mt-2 text-base font-semibold text-slate-900">{nextMilestone.name}</p>
                      {(nextMilestone.due_date || nextDaysText) && (
                        <p className="mt-1 text-sm text-slate-500">
                          {[formatDateLong(nextMilestone.due_date, locale), nextDaysText].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </PortalCard>
                  )}

                  {finance && (
                    <PortalCard className="p-5">
                      <div className="flex items-center gap-2.5">
                        <CardIcon icon="wallet" tone="brand" size="sm" />
                        <p className="text-sm text-slate-500">{td("financeTitle")}</p>
                      </div>
                      <p className="mt-2 text-2xl font-semibold text-slate-900">
                        {formatMoney(finance.total, "USD", locale) ?? finance.total}
                      </p>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-[var(--brand)] transition-all" style={{ width: `${financePct}%` }} />
                      </div>
                      <div className="mt-3 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                        <span className="text-slate-600">{td("financePaid", { amount: formatMoney(finance.paid, "USD", locale) ?? finance.paid })}</span>
                        <span className="text-slate-600">{td("financeRemaining", { amount: formatMoney(finance.remaining, "USD", locale) ?? finance.remaining })}</span>
                      </div>
                      <Link href="/portal/invoices" className="mt-3 inline-block text-sm font-medium text-[var(--brand-ink)] hover:underline">
                        {td("viewInvoices")}
                      </Link>
                    </PortalCard>
                  )}

                  <PortalCard className="p-5">
                    <div className="flex items-center gap-2.5">
                      <CardIcon icon="folder" tone="idle" size="sm" />
                      <p className="text-sm text-slate-500">{td("documentsTitle")}</p>
                    </div>
                    {files.length === 0 ? (
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">{td("documentsEmpty")}</p>
                    ) : (
                      <ul className="mt-3 space-y-3">
                        {files.slice(0, 4).map((f) => (
                          <li key={f.id} className="flex min-w-0 items-center gap-2.5">
                            <Icon name={fileIcon(f.original_name, f.mime_type)} className="h-5 w-5 shrink-0 text-slate-500" />
                            <div className="min-w-0 flex-1">
                              <p className="flex min-w-0 items-center gap-2">
                                <span className="truncate text-sm font-medium text-slate-900">{f.original_name}</span>
                                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--brand-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-ink)]">{versionLabel(f.version_number)}</span>
                                <DownloadLockChip file={f} surface="portal" />
                              </p>
                              <p className="text-xs text-slate-500">{formatDateShort(f.created_at, locale)}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    <button
                      type="button"
                      onClick={() => sideUploadRef.current?.click()}
                      className="mt-4 flex w-full items-center justify-center rounded-lg border border-dashed border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-[var(--brand-ink)] hover:text-[var(--brand-ink)]"
                    >
                      {td("uploadFile")}
                    </button>
                    <input
                      ref={sideUploadRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ""; }}
                    />
                    {fileError && <p className="mt-2 text-sm text-red-700">{fileError}</p>}
                    {files.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setTab("files")}
                        className="mt-3 text-sm font-medium text-[var(--brand-ink)] hover:underline"
                      >
                        {t("viewAll")}
                      </button>
                    )}
                  </PortalCard>
                </aside>
              </div>
            )}

            {tab === "deliverables" && (
              <PortalCard className="p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-slate-900">{td("deliverablesTab")}</h2>
                {renderDeliverables(approvals)}
              </PortalCard>
            )}

            {tab === "approvals" && (
              <PortalCard className="p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-slate-900">{t("approvals")}</h2>
                <ApprovalList
                  surface="portal"
                  items={approvals}
                  serverCounts={approvalCounts}
                  serverBatches={approvalBatches}
                  hasMore={approvalHasMore}
                  loadingMore={approvalLoadingMore}
                  timeZone={session?.membership?.agency?.timezone}
                  emptyLabel={t("noApprovals")}
                  onQueryChange={(q) => void fetchApprovals(q, false)}
                  onLoadMore={(q) => void fetchApprovals(q, true)}
                  renderItem={(a, ctx) => (
                      <li key={a.id} className="min-w-0 py-3.5">
                        <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <p className="min-w-0 max-w-full break-words text-sm font-medium text-slate-900 sm:flex-1 sm:truncate">{a.title}</p>
                          <span className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                            {a.file_version_number != null && (
                              <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--brand-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-ink)]">
                                {tc("fileVersions.approvalVersion", { version: versionLabel(a.file_version_number) })}
                              </span>
                            )}
                            <ApprovalDueChip approval={a} surface="portal" />
                            <StatusDot tone={approvalTone(a.status)} label={t(`approvalStatuses.${a.status}`)} className="shrink-0" />
                          </span>
                        </div>
                        {/* §12: name + avatar of the person behind the item */}
                        {a.created_by && (
                          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <Avatar name={a.created_by.name} seed={a.created_by.id} userId={a.created_by.id} surface="portal" className="h-5 w-5 shrink-0 text-[9px]" />
                            <span className="truncate font-medium text-slate-700">{a.created_by.name}</span>
                          </p>
                        )}
                        {a.description && <p className="mt-1 text-[13px] text-slate-500">{a.description}</p>}
                        <ApprovalDates approval={a} timeZone={session?.membership?.agency?.timezone} className="mt-1 text-xs tabular-nums text-slate-500" />
                        <ApprovalBatchHistory approval={a} className="mt-1" hideBatchChip={ctx.grouped} timeZone={session?.membership?.agency?.timezone} />
                        {a.status === "pending" && (
                          <div className="mt-3 space-y-2">
                            <textarea
                              id={`approval-comment-${a.id}`}
                              value={responseComments[a.id] ?? ""}
                              onChange={(e) => {
                                setResponseComments((prev) => ({ ...prev, [a.id]: e.target.value }));
                                if (approvalFieldErrors[a.id]) {
                                  setApprovalFieldErrors((prev) => { const next = { ...prev }; delete next[a.id]; return next; });
                                }
                              }}
                              rows={2}
                              aria-invalid={approvalFieldErrors[a.id] ? true : undefined}
                              aria-describedby={approvalFieldErrors[a.id] ? `approval-comment-error-${a.id}` : undefined}
                              className={`w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 ${approvalFieldErrors[a.id] ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 focus:border-[var(--brand-ink)] focus:ring-[var(--brand-ink)]/30"}`}
                              placeholder={t("comment")}
                            />
                            {approvalFieldErrors[a.id] && (
                              <p id={`approval-comment-error-${a.id}`} role="alert" className="text-sm text-red-700">{approvalFieldErrors[a.id]}</p>
                            )}
                            {approvalFormErrors[a.id] && (
                              <p role="alert" className="text-sm text-red-700">{approvalFormErrors[a.id]}</p>
                            )}
                            <div className="flex flex-wrap gap-2">
                              <button type="button" disabled={respondingId === a.id} onClick={() => handleRespond(a.id, "approved")} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-medium text-[var(--brand-on)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-50">
                                <Icon name="check" className="h-3.5 w-3.5" />
                                {t("approve")}
                              </button>
                              <button type="button" disabled={respondingId === a.id} onClick={() => handleRespond(a.id, "changes_requested")} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50">
                                <Icon name="x" className="h-3.5 w-3.5" />
                                {t("requestChanges")}
                              </button>
                            </div>
                          </div>
                        )}
                        {a.response_comment && a.responded_at && (
                          // §12: approval response is a separate block with Reply icon
                          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <Icon name="reply" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <Avatar name={a.responded_by?.name ?? "Unknown"} seed={a.responded_by?.id ?? 0} userId={a.responded_by?.id} surface="portal" className="h-5 w-5 text-[9px]" />
                              <span className="text-xs font-medium text-slate-700">{a.responded_by?.name ?? "Unknown"}</span>
                            </div>
                            <p className="mt-1 text-sm text-slate-500">{a.response_comment}</p>
                          </div>
                        )}
                        {a.status !== "pending" && (
                          <div className="mt-3">
                            <ApprovalRecordButton surface="portal" projectId={projectId} approvalId={a.id} status={a.status} />
                          </div>
                        )}
                      </li>
                  )}
                />
              </PortalCard>
            )}

            {tab === "files" && (
              <PortalCard className="p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-slate-900">{t("files")}</h2>
                <Dropzone onFile={handleUpload} label={t("upload")} error={fileError} />
                {files.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">{t("noFiles")}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {files.map((f) => (
                      <li key={f.id} className="flex min-w-0 items-start gap-3 py-3">
                        <Icon name={fileIcon(f.original_name, f.mime_type)} className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
                        <div className="min-w-0 flex-1">
                          <p className="flex min-w-0 items-center gap-2">
                            <span className="truncate text-sm font-medium text-slate-900">{f.original_name}</span>
                            <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--brand-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-ink)]">{versionLabel(f.version_number)}</span>
                            <DownloadLockChip file={f} surface="portal" />
                          </p>
                          {f.uploaded_by && (
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                              <Avatar name={f.uploaded_by.name} seed={f.uploaded_by.id} userId={f.uploaded_by.id} surface="portal" className="h-5 w-5 shrink-0 text-[9px]" />
                              <span className="truncate"><span className="font-medium text-slate-700">{f.uploaded_by.name}</span> · {String(f.created_at).slice(0, 10)}</span>
                            </p>
                          )}
                          {isDownloadBlocked(f) && (
                            <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                              <p className="flex items-start gap-1.5">
                                <Icon name="lock" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{tc("downloadLock.lockedHint")}</span>
                              </p>
                              <ul className="mt-1.5 space-y-1">
                                {downloadLockState(f).outstanding_invoices.map((inv) => (
                                  <li key={inv.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span>
                                      {tc("downloadLock.outstandingInvoice", {
                                        number: inv.number,
                                        amount: formatMoney(inv.balance_due, inv.currency || "USD", locale),
                                      })}
                                      {inv.due_date
                                        ? ` · ${tc("downloadLock.dueOn", { date: formatDateLong(inv.due_date, locale) ?? inv.due_date })}`
                                        : ""}
                                    </span>
                                    <Link
                                      href={`/portal/invoices/${inv.id}`}
                                      className="font-semibold text-[var(--brand-ink)] hover:underline"
                                    >
                                      {tc("downloadLock.viewInvoice")}
                                    </Link>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setCommentsFile(f)}
                          aria-label={`${tc("fileVersions.comments")} ${versionLabel(f.version_number)}`}
                          title={tc("fileVersions.comments")}
                          className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Icon name="message-circle" className="h-5 w-5" />
                          {(f.comments_count ?? 0) > 0 && (
                            <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-[var(--brand-tint)] px-1 text-[10px] font-semibold leading-4 text-[var(--brand-ink)]">
                              {f.comments_count}
                            </span>
                          )}
                        </button>
                        <ActionMenu
                          items={[
                            {
                              label: tc("fileVersions.comments"),
                              icon: "message-circle",
                              onClick: () => setCommentsFile(f),
                            },
                            {
                              label: tc("fileVersions.history"),
                              icon: "clock",
                              onClick: () => setVersionFile(f),
                            },
                            {
                              label: isDownloadBlocked(f) ? tc("downloadLock.locked") : t("download"),
                              icon: isDownloadBlocked(f) ? "lock" : "download",
                              disabled: isDownloadBlocked(f),
                              onClick: () => { window.location.href = `/api/portal/projects/${projectId}/files/${f.id}/download`; },
                            },
                            ...(f.uploader_kind === "client"
                              ? [{
                                  label: t("delete"),
                                  icon: "trash-2",
                                  danger: true,
                                  onClick: () => handleDeleteFile(f.id),
                                }]
                              : []),
                          ]}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </PortalCard>
            )}

            {tab === "scope-changes" && (
              <PortalCard className="p-5 sm:p-6">
                <PortalScopeChanges
                  projectId={projectId}
                  currency="USD"
                  brand="var(--brand)"
                  onPendingChange={setScopePending}
                />
              </PortalCard>
            )}

            {tab === "history" && (
              <PortalCard className="p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-slate-900">{t("history")}</h2>
                {history.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">{t("noHistory")}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {history.map((e, i) => {
                      const d = e as Record<string, unknown>;
                      const actorName = String((d.actor as { name?: string } | null)?.name ?? (d.author as { name?: string } | null)?.name ?? "");
                      const actorId = Number((d.actor as { id?: number } | null)?.id ?? (d.author as { id?: number } | null)?.id ?? 0);
                      return (
                        <li key={i} className="flex min-w-0 gap-3 py-3 text-sm text-slate-700">
                          <Avatar name={actorName || "?"} seed={actorId} userId={actorId} surface="portal" className="h-8 w-8 shrink-0 text-xs" />
                          <div className="min-w-0 flex-1">
                            <p className="text-slate-900">{historyText(e)}</p>
                            <p className="mt-1 text-xs text-slate-500">{new Date(String(d.occurred_at)).toLocaleString(locale)}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </PortalCard>
            )}
          </div>
        </div>
      )}
      {versionFile && (
        <FileVersionsDialog
          file={versionFile}
          versionsPath={`/api/portal/projects/${projectId}/files/${versionFile.id}/versions`}
          downloadPath={(fileId) => `/api/portal/projects/${projectId}/files/${fileId}/download`}
          canUpload={versionFile.uploader_kind === "client"}
          canDeleteVersion={(v) => v.uploader_kind === "client"}
          deletePath={(fileId) => `/api/portal/projects/${projectId}/files/${fileId}`}
          variant="portal"
          surface="portal"
          onUploaded={(next) => {
            setFiles((prev) => replaceCurrentVersion(prev, next as PortalFile));
            setVersionFile(next as PortalFile);
          }}
          onDeleted={(current) => {
            setFiles((prev) =>
              current
                ? replaceCurrentVersion(prev, current as PortalFile)
                : prev.filter((f) => (f.version_group_id ?? f.id) !== (versionFile.version_group_id ?? versionFile.id)),
            );
            if (current) setVersionFile(current as PortalFile);
          }}
          onClose={() => setVersionFile(null)}
          commentsPathFor={(fileId) => `/api/portal/projects/${projectId}/files/${fileId}/comments`}
          currentUserId={session.client.id}
          canModerateComments={false}
          onCommentsCountChange={(fileId, count) =>
            setFiles((prev) => prev.map((x) => (x.id === fileId ? { ...x, comments_count: count } : x)))
          }
        />
      )}
      {commentsFile && (
        <FileCommentsDialog
          file={commentsFile}
          commentsPath={`/api/portal/projects/${projectId}/files/${commentsFile.id}/comments`}
          variant="portal"
          surface="portal"
          currentUserId={session.client.id}
          canModerate={false}
          onCountChange={(fileId, count) =>
            setFiles((prev) => prev.map((x) => (x.id === fileId ? { ...x, comments_count: count } : x)))
          }
          onClose={() => setCommentsFile(null)}
        />
      )}
    </main>
  );
}

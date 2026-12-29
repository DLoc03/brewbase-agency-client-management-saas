"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useRouter as useI18nRouter } from "@/i18n/routing";
import { useTranslations, useLocale } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Select } from "@/components/ui/Select";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { priorityBadgeClass, statusBadgeClass } from "@/lib/status-colors";
import { formatMoney } from "@/lib/currency";
import { formatMinutes, getProjectProfitability } from "@/lib/time/api";
import type { ProjectProfitability } from "@/lib/time/types";
import { Avatar } from "@/components/ui/Avatar";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { ProjectExpensesSection } from "@/components/projects/ProjectExpensesSection";
import { ProjectProfitabilitySection } from "@/components/projects/ProjectProfitabilitySection";
import { ProjectUnbilledSection } from "@/components/projects/ProjectUnbilledSection";
import { FileVersionsDialog } from "@/components/projects/FileVersionsDialog";
import { FileCommentsDialog } from "@/components/projects/FileCommentsDialog";
import {
  downloadLockErrorKey,
  downloadLockState,
  replaceCurrentVersion,
  versionLabel,
} from "@/lib/projects/files";
import { DownloadLockChip } from "@/components/projects/DownloadLockChip";
import { ApprovalDueChip } from "@/components/projects/ApprovalDueChip";
import { ApprovalDates } from "@/components/projects/ApprovalDates";
import { ApprovalBatchHistory } from "@/components/projects/ApprovalBatchHistory";
import { ApprovalRecordButton } from "@/components/projects/ApprovalRecordButton";
import { ApprovalList } from "@/components/projects/ApprovalList";
import { RevisionClassificationPanel } from "@/components/projects/RevisionClassificationPanel";
import { ScopeChangesSection } from "@/components/projects/ScopeChangesSection";
import { TaskAvatarGroup } from "@/components/projects/TaskAvatarGroup";
import { HelpHint } from "@/components/ui/HelpHint";
import {
  APPROVAL_LIST_PER_PAGE,
  approvalBatchDisplayName,
  approvalDueErrorKey,
  approvalListQueryString,
  formatDueDate,
  mergeApprovalItems,
  parseApprovalListResponse,
  type ApprovalBatchFields,
  type ApprovalCounts,
  type ApprovalListQuery,
} from "@/lib/projects/approvals";
import {
  getProject,
  updateProject,
  deleteProject,
  listMembers,
  addMember,
  removeMember,
  listMilestones,
  createMilestone,
  updateMilestone,
  deleteMilestone,
  listTasks,
  createTask,
  updateTask,
  deleteTask,
  getTimeline,
} from "@/lib/projects/api";
import { assignTeamToProject, listTeams, listUsers, removeTeamFromProject } from "@/lib/team/api";
import type { Team } from "@/lib/team/types";
import type {
  Project,
  ProjectStatus,
  Milestone,
  MilestoneStatus,
  Task,
  TaskStatus,
  TaskPriority,
  TimelineItem,
} from "@/lib/projects/types";

const PROJECT_STATUSES: ProjectStatus[] = ["draft", "in_progress", "on_hold", "completed", "cancelled"];
const TASK_STATUSES: TaskStatus[] = ["todo", "in_progress", "in_review", "done"];
const TASK_PRIORITIES: TaskPriority[] = ["low", "medium", "high", "urgent"];
const MILESTONE_STATUSES: MilestoneStatus[] = ["planned", "in_progress", "completed"];

function fileIcon(name: string, mime: string): string {
  const n = name.toLowerCase();
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(n)) return "image";
  if (mime === "application/pdf" || /\.pdf$/i.test(n)) return "file-text";
  if (/\.(xlsx?|csv|ods)$/i.test(n) || mime.includes("spreadsheet") || mime.includes("csv")) return "file-spreadsheet";
  if (/\.(zip|rar|7z|tar|gz)$/i.test(n) || mime.includes("zip") || mime.includes("archive")) return "archive";
  return "file";
}

function DropzoneInternal({ onFile, label }: { onFile: (f: File) => void; label: string }) {
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) { setSelected(f); onFile(f); } }}
      onClick={() => inputRef.current?.click()}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${dragging ? "border-primary bg-primary/5" : "border-border bg-muted/30 hover:border-primary/50 hover:bg-primary/5"}`}
    >
      <Icon name="upload" className="h-6 w-6 text-muted-foreground" />
      <p className="mt-2 text-sm text-muted-foreground">{selected ? selected.name : label}</p>
      <input ref={inputRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setSelected(f); onFile(f); } e.target.value = ""; }} />
    </div>
  );
}

function approvalStatusClass(status: string): string {
  switch (status) {
    case "approved": return "bg-emerald-100 text-emerald-800";
    case "changes_requested": return "bg-amber-100 text-amber-800";
    default: return "bg-slate-100 text-slate-700";
  }
}

/** FIX-096: merge batch lists by id (fresh copy wins), keeping
 *  locally created batches the server list does not know yet. */
function mergeBatchLists(
  prev: ApprovalBatchFields[],
  next: ApprovalBatchFields[],
): ApprovalBatchFields[] {
  const byId = new Map(prev.map((b) => [b.id, b]));
  for (const batch of next) byId.set(batch.id, { ...byId.get(batch.id), ...batch });
  return [...byId.values()];
}

export default function ProjectDetailPage() {
  const params = useParams();
  const id = Number(params?.id);
  const { session, isLoading } = useAuth();
  const router = useI18nRouter();
  const locale = useLocale();
  const t = useTranslations("Projects");
  const confirmAction = useConfirm();
  const c = useTranslations("Common");

  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<{ id: number; name: string; email: string; via_team_id: number | null }[]>([]);
  const [directory, setDirectory] = useState<{ id: number; name: string; email: string }[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [milestoneError, setMilestoneError] = useState<string | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  // Portal-visibility toggles in flight (key: `task-<id>` /
  // `milestone-<id>`), so a double click cannot flip twice.
  const [visibilityPending, setVisibilityPending] = useState<Set<string>>(new Set());
  // Bumped after mutations that change the profitability aggregate
  // (task create/delete, expense save/delete) so the section
  // refetches instead of showing stale totals until a page reload.
  const [profitabilityRefresh, setProfitabilityRefresh] = useState(0);
  // DEC-047: the page owns the profitability fetch once; the health
  // strip, Hours & scope zone and Finance zone all read it.
  const [profitability, setProfitability] = useState<ProjectProfitability | null>(null);
  const [profitabilityLoading, setProfitabilityLoading] = useState(true);
  const [profitabilityLoaded, setProfitabilityLoaded] = useState(false);
  const [profitabilityError, setProfitabilityError] = useState<string | null>(null);
  const [activeZone, setActiveZone] = useState("zone-overview");
  const [forbidden, setForbidden] = useState(false);

  // Client Portal (FE-023)
  const [portalFiles, setPortalFiles] = useState<any[]>([]);
  const [portalComments, setPortalComments] = useState<any[]>([]);
  const [portalApprovals, setPortalApprovals] = useState<any[]>([]);
  const [portalHistory, setPortalHistory] = useState<any[]>([]);
  const [portalTab, setPortalTab] = useState<"files" | "discussion" | "approvals" | "history">("files");
  const [portalCommentDraft, setPortalCommentDraft] = useState("");
  const [portalApprovalTitle, setPortalApprovalTitle] = useState("");
  const [portalApprovalDesc, setPortalApprovalDesc] = useState("");
  const [portalError, setPortalError] = useState<string | null>(null);
  // AP-1 (FE-054): file version history dialog + approval file pick.
  const [versionFile, setVersionFile] = useState<any | null>(null);
  const [commentsFile, setCommentsFile] = useState<any | null>(null);
  // AP-3 deep link from a file-comment notification
  // (?fileComments=<id>&fileName=..&fileVersion=..): open that
  // version's comment dialog, then strip the query so a refresh
  // does not reopen it.
  const searchParams = useSearchParams();
  useEffect(() => {
    const fileId = searchParams.get("fileComments");
    if (!fileId) return;
    setCommentsFile({
      id: Number(fileId),
      original_name: searchParams.get("fileName") || "",
      version_number: Number(searchParams.get("fileVersion") || 1),
    });
    router.replace(`/projects/${id}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  const [portalApprovalFileId, setPortalApprovalFileId] = useState("");
  // AP-2 (FE-055): optional approval deadline + inline edit.
  const [portalApprovalDue, setPortalApprovalDue] = useState("");
  const [editingDueId, setEditingDueId] = useState<number | null>(null);
  const [editingDueValue, setEditingDueValue] = useState("");
  const [editingDueReason, setEditingDueReason] = useState("");
  const [savingDue, setSavingDue] = useState(false);
  // Lat 5 (BI-105): delivery batch for the next send — "" auto-
  // creates one batch per send, "new" names a new batch, an id
  // joins that existing batch.
  const [deliveryBatches, setDeliveryBatches] = useState<any[]>([]);
  // FIX-096: approval list summary/pagination from the API when it
  // returns them; the list component falls back to client-side
  // counts/grouping over the loaded items when it does not.
  const [approvalCounts, setApprovalCounts] = useState<ApprovalCounts | null>(null);
  const [approvalHasMore, setApprovalHasMore] = useState(false);
  const [approvalLoadingMore, setApprovalLoadingMore] = useState(false);
  const approvalQueryRef = useRef<ApprovalListQuery>({
    filter: "all", batchId: "all", search: "", sort: "priority",
    page: 1, perPage: APPROVAL_LIST_PER_PAGE,
  });
  const approvalPageRef = useRef(1);
  const [portalApprovalBatch, setPortalApprovalBatch] = useState("");
  const [portalApprovalBatchTitle, setPortalApprovalBatchTitle] = useState("");

  // task filters
  const [taskStatus, setTaskStatus] = useState("");
  const [taskPriority, setTaskPriority] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskMilestone, setTaskMilestone] = useState("");

  // modals
  const [showMember, setShowMember] = useState(false);
  const [memberUserId, setMemberUserId] = useState("");
  const [showMilestone, setShowMilestone] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState({ name: "", description: "", due_date: "", status: "planned", manual_progress_percent: "" });
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null);
  const [showTask, setShowTask] = useState(false);
  const [teamAssignId, setTeamAssignId] = useState("");
  const [teamResult, setTeamResult] = useState<string | null>(null);
  const [assignTeams, setAssignTeams] = useState<Team[]>([]);

  // The team list also resolves the names behind each member's via_team_id
  // (FIX-021 labels), so load it for every viewer, not only project managers;
  // a failed load just leaves the labels unresolved.
  useEffect(() => {
    if (session) {
      listTeams()
        .then(setAssignTeams)
        .catch(() => setAssignTeams([]));
    }
  }, [session]);
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    status: "todo",
    priority: "medium",
    assignee_id: "",
    collaborator_ids: [] as number[],
    due_date: "",
    milestone_id: "",
    estimated_hours: "",
  });

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  // First-load skeleton follows the DEC-021 timing (appears only after ~200 ms).
  const showSkeleton = useColdSkeleton(loading && !project);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, m, ms, tl] = await Promise.all([
        getProject(id),
        listMembers(id),
        listMilestones(id),
        getTimeline(id),
      ]);
      setProject(p);
      setMembers(m);
      setMilestones(ms);
      setTimeline(tl);
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  const loadTasks = async () => {
    try {
      const data = await listTasks(id, {
        status: taskStatus || undefined,
        priority: taskPriority || undefined,
        assignee_id: taskAssignee ? Number(taskAssignee) : undefined,
        milestone_id: taskMilestone ? Number(taskMilestone) : undefined,
      });
      setTasks(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.loadFailed"));
    }
  };

  // FIX-096: fetch one approvals page with the list contract
  // (status/delivery_batch_id/search/sort/page/per_page), union-
  // merging into the loaded items. A 400/422 (backend not taking
  // the new params yet) retries bare; summary counts, the batch
  // list and pagination meta are used when returned and ignored
  // when absent — the list derives them client-side instead.
  const fetchApprovals = async (query: ApprovalListQuery, append: boolean) => {
    const page = append ? approvalPageRef.current + 1 : 1;
    const q = { ...query, page };
    approvalQueryRef.current = q;
    if (append) setApprovalLoadingMore(true);
    try {
      let res = await fetch(
        `/api/projects/${id}/approvals?${approvalListQueryString(q)}`,
        { headers: { Accept: "application/json" } },
      );
      if (!res.ok && (res.status === 400 || res.status === 422)) {
        res = await fetch(
          `/api/projects/${id}/approvals?per_page=${q.perPage}&page=${page}`,
          { headers: { Accept: "application/json" } },
        );
      }
      if (!res.ok) return;
      const parsed = parseApprovalListResponse<any>(await res.json(), page);
      approvalPageRef.current = parsed.page;
      setPortalApprovals((prev) => mergeApprovalItems(prev, parsed.items));
      if (parsed.counts) setApprovalCounts(parsed.counts);
      if (parsed.batches.length > 0) {
        setDeliveryBatches((prev) => mergeBatchLists(prev, parsed.batches));
      }
      setApprovalHasMore(parsed.hasMore);
    } catch {
      // Keep the loaded list; the toolbar still filters client-side.
    } finally {
      if (append) setApprovalLoadingMore(false);
    }
  };

  useEffect(() => {
    if (session && id) loadAll();
  }, [session, id]);

  useEffect(() => {
    if (!session || !id) return;
    let cancelled = false;
    const loadPortal = async () => {
      const fetchJson = async (url: string) => {
        try {
          const res = await fetch(url, { headers: { Accept: "application/json" } });
          if (!res.ok) return [];
          const b = await res.json();
          return b.data || [];
        } catch {
          return [];
        }
      };
      const [files, comments, history, batches] = await Promise.all([
        fetchJson(`/api/projects/${id}/files?per_page=100`),
        fetchJson(`/api/projects/${id}/portal-comments?per_page=100`),
        fetchJson(`/api/projects/${id}/history?per_page=100`),
        fetchJson(`/api/projects/${id}/delivery-batches`),
      ]);
      if (cancelled) return;
      setPortalFiles(files);
      setPortalComments(comments);
      setPortalHistory(history);
      if (Array.isArray(batches) && batches.length > 0) {
        setDeliveryBatches((prev) => mergeBatchLists(prev, batches));
      }
      void fetchApprovals(approvalQueryRef.current, false);
    };
    loadPortal();
    return () => { cancelled = true; };
  }, [session, id]);

  useEffect(() => {
    if (session && id) loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, id, taskStatus, taskPriority, taskAssignee, taskMilestone]);

  const canManageMembers = !!session?.user.permissions.includes("projects.members.manage");
  const canManageMilestones = !!session?.user.permissions.includes("milestones.manage");
  const canCreateTask = !!session?.user.permissions.includes("tasks.create");
  const canUpdateTask = !!session?.user.permissions.includes("tasks.update");
  const canDeleteTask = !!session?.user.permissions.includes("tasks.delete");
  const canUpdateProject = !!session?.user.permissions.includes("projects.update");
  const canDeleteProject = !!session?.user.permissions.includes("projects.delete");
  const canManagePortalFiles = !!session?.user.permissions.includes("portal.files.manage");
  // AP-4 (FE-057): arm/disarm the payment download lock, whole
  // version group, behind a confirmation that spells out the
  // consequence (manual unlock while money is owed is audited).
  const toggleDownloadLock = async (f: any) => {
    const lock = downloadLockState(f);
    const next = !lock.armed;
    const confirmed = await confirmAction(
      next
        ? c("downloadLock.confirmArm", { file: f.original_name })
        : lock.effective_locked
          ? c("downloadLock.confirmDisarmManual", { file: f.original_name })
          : c("downloadLock.confirmDisarm", { file: f.original_name }),
      {
        intent: "primary",
        title: next ? c("downloadLock.confirmArmTitle") : c("downloadLock.confirmDisarmTitle"),
        confirmLabel: next ? c("downloadLock.arm") : c("downloadLock.disarm"),
        icon: next ? "lock" : "lock-open",
      },
    );
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/projects/${id}/files/${f.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ download_locked: next }),
      });
      if (!res.ok) {
        setPortalError(c(`downloadLock.${downloadLockErrorKey(res.status)}`));
        return;
      }
      const b = await res.json().catch(() => null);
      setPortalError(null);
      setPortalFiles((prev) =>
        prev.map((x) =>
          x.id === f.id
            ? { ...x, ...(b?.data ?? {}), download_locked: next, download_lock: b?.data?.download_lock ?? x.download_lock }
            : x,
        ),
      );
    } catch {
      setPortalError(c("downloadLock.errors.generic"));
    }
  };
  const canManagePortalApprovals = !!session?.user.permissions.includes("portal.approvals.manage");
  // RC-3 (FE-049): expenses behind expenses.view/manage; profitability
  // money is Owner-only, PMs receive the hours-only payload.
  const canViewExpenses = !!session?.user.permissions.includes("expenses.view");
  const canManageExpenses = !!session?.user.permissions.includes("expenses.manage");
  // RC-4 (FE-050): time-to-billing behind invoices.create (DEC-041).
  const canCreateInvoice = !!session?.user.permissions.includes("invoices.create");
  const canViewProfitability = !!session?.user.permissions.includes("projects.profitability.view");
  // DEC-047 five-zone layout. Zone visibility follows the server
  // gates: hours for Owner/Admin/PM/Accountant/Member (Sales gets
  // 403 from the profitability endpoint), budget reconciliation
  // behind projects.finance.view, profit money Owner-only. A zone
  // the role cannot see is not rendered and not in the anchor bar.
  const roles = session?.user.roles ?? [];
  const canViewHours = roles.some((r) =>
    ["agency_owner", "admin", "project_manager", "accountant", "team_member"].includes(r)
  );
  const canViewFinance = !!session?.user.permissions.includes("projects.finance.view");
  // DEC-048 (Khoi B): Sales Manager joins the client zone so the
  // classification queue and scope-change records are reachable
  // with scope_changes.manage; money stays behind the finance gate.
  const canViewClientZone = roles.some((r) =>
    ["agency_owner", "admin", "project_manager", "sales_manager", "team_member"].includes(r)
  );
  const canManageScopeChanges = !!session?.user.permissions.includes("scope_changes.manage");
  const canConfirmScopeChanges = !!session?.user.permissions.includes("scope_changes.confirm");
  const showFinanceZone = canViewFinance || canViewProfitability || canViewExpenses || canCreateInvoice;
  const zones = [
    { id: "zone-overview", label: t("detail.zones.overview"), visible: true },
    { id: "zone-work", label: t("detail.zones.work"), visible: true },
    { id: "zone-hours", label: t("detail.zones.hoursScope"), visible: canViewHours },
    { id: "zone-client", label: t("detail.zones.client"), visible: canViewClientZone },
    { id: "zone-finance", label: t("detail.zones.finance"), visible: showFinanceZone },
  ].filter((z) => z.visible);

  useEffect(() => {
    if (!session || !canViewHours) {
      setProfitabilityLoading(false);
      return;
    }
    let cancelled = false;
    setProfitabilityLoading(true);
    getProjectProfitability(id)
      .then((data) => {
        if (cancelled) return;
        setProfitability(data);
        setProfitabilityError(null);
        setProfitabilityLoaded(true);
      })
      .catch((e) => {
        if (cancelled) return;
        setProfitabilityError(e instanceof Error ? e.message : t("errors.loadFailed"));
      })
      .finally(() => {
        if (!cancelled) setProfitabilityLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, id, canViewHours, profitabilityRefresh]);

  // Anchor bar: highlight the zone currently under the sticky bars.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveZone(entry.target.id);
        }
      },
      { rootMargin: "-96px 0px -60% 0px" }
    );
    zones.forEach((z) => {
      const el = document.getElementById(z.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zones.map((z) => z.id).join(","), project?.id]);

  const scrollToZone = (zoneId: string) => {
    document.getElementById(zoneId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const currency = session?.agency.base_currency || "USD";
  // FIX-021 (option A): surface which teams currently contribute members.
  const teamNameFor = (teamId: number) =>
    assignTeams.find((tm) => tm.id === teamId)?.name ?? t("teamAssignment.deletedTeam");
  const assignedTeams = Array.from(
    members.reduce((acc, m) => {
      if (m.via_team_id != null) acc.set(m.via_team_id, (acc.get(m.via_team_id) ?? 0) + 1);
      return acc;
    }, new Map<number, number>()),
  ).map(([teamId, count]) => ({ id: teamId, name: teamNameFor(teamId), count }));

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addMember(id, Number(memberUserId));
      setMemberUserId("");
      setShowMember(false);
      const m = await listMembers(id);
      setMembers(m);
    } catch (e) {
      setMemberError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleRemoveMember = async (userId: number) => {
    try {
      await removeMember(id, userId);
      setMembers((prev) => prev.filter((m) => m.id !== userId));
    } catch (e) {
      setMemberError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: milestoneForm.name,
        description: milestoneForm.description || null,
        due_date: milestoneForm.due_date || null,
        status: milestoneForm.status,
        // BE-021: empty = no override (Portal computes from tasks).
        manual_progress_percent:
          milestoneForm.manual_progress_percent.trim() === ""
            ? null
            : Number(milestoneForm.manual_progress_percent),
      };
      if (editingMilestone) {
        await updateMilestone(id, editingMilestone.id, payload);
      } else {
        await createMilestone(id, payload);
      }
      setShowMilestone(false);
      setEditingMilestone(null);
      setMilestoneForm({ name: "", description: "", due_date: "", status: "planned", manual_progress_percent: "" });
      const ms = await listMilestones(id);
      setMilestones(ms);
      const tl = await getTimeline(id);
      setTimeline(tl);
      const p = await getProject(id);
      setProject(p);
    } catch (e) {
      setMilestoneError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleDeleteMilestone = async (milestoneId: number) => {
    if (!(await confirmAction(t("confirmDeleteMilestone"), { intent: "delete" }))) return;
    try {
      await deleteMilestone(id, milestoneId);
      setMilestones((prev) => prev.filter((m) => m.id !== milestoneId));
      const tl = await getTimeline(id);
      setTimeline(tl);
    } catch (e) {
      setMilestoneError(e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createTask(id, {
        title: taskForm.title,
        description: taskForm.description || null,
        status: taskForm.status,
        priority: taskForm.priority,
        assignee_id: taskForm.assignee_id ? Number(taskForm.assignee_id) : null,
        collaborator_ids: taskForm.collaborator_ids.filter((cid) => cid !== Number(taskForm.assignee_id)),
        due_date: taskForm.due_date || null,
        milestone_id: taskForm.milestone_id ? Number(taskForm.milestone_id) : null,
        estimated_minutes: taskForm.estimated_hours ? Math.round(Number(taskForm.estimated_hours) * 60) : null,
      });
      setShowTask(false);
      setTaskForm({
        title: "",
        description: "",
        status: "todo",
        priority: "medium",
        assignee_id: "",
        collaborator_ids: [],
        due_date: "",
        milestone_id: "",
        estimated_hours: "",
      });
      await loadTasks();
      // Milestone counters (done/total, progress) and the
      // profitability estimate aggregate derive from tasks, so they
      // must refetch too — otherwise a milestone keeps showing 0/0
      // and estimate 0 until a manual reload.
      const [ms, tl, p] = await Promise.all([
        listMilestones(id),
        getTimeline(id),
        getProject(id),
      ]);
      setMilestones(ms);
      setTimeline(tl);
      setProject(p);
      setProfitabilityRefresh((n) => n + 1);
    } catch (e) {
      setTaskError(e instanceof Error ? e.message : t("errors.createFailed"));
    }
  };

  // Portal-visibility eye toggles. Optimistic: the icon flips on
  // click and reverts with a visible error if the PATCH fails,
  // instead of depending solely on the response payload (a response
  // missing client_visible previously wrote `undefined`, which the
  // `!== false` render reads as visible — the click looked dead).
  const handleToggleTaskVisibility = async (task: Task) => {
    const key = `task-${task.id}`;
    if (visibilityPending.has(key)) return;
    const previous = task.client_visible !== false;
    const next = !previous;
    setVisibilityPending((prev) => new Set(prev).add(key));
    setTaskError(null);
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, client_visible: next } : t)));
    try {
      const updated = await updateTask(task.id, { client_visible: next });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id ? { ...t, client_visible: updated.client_visible ?? next } : t
        )
      );
    } catch (e) {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, client_visible: previous } : t)));
      setTaskError(e instanceof Error ? e.message : t("errors.updateFailed"));
    } finally {
      setVisibilityPending((prev) => {
        const copy = new Set(prev);
        copy.delete(key);
        return copy;
      });
    }
  };

  const handleToggleMilestoneVisibility = async (m: Milestone) => {
    const key = `milestone-${m.id}`;
    if (visibilityPending.has(key)) return;
    const previous = m.client_visible !== false;
    const next = !previous;
    setVisibilityPending((prev) => new Set(prev).add(key));
    setMilestoneError(null);
    setMilestones((prev) => prev.map((x) => (x.id === m.id ? { ...x, client_visible: next } : x)));
    try {
      const updated = await updateMilestone(id, m.id, { client_visible: next });
      setMilestones((prev) =>
        prev.map((x) =>
          x.id === m.id ? { ...x, client_visible: updated.client_visible ?? next } : x
        )
      );
    } catch (e) {
      setMilestones((prev) => prev.map((x) => (x.id === m.id ? { ...x, client_visible: previous } : x)));
      setMilestoneError(e instanceof Error ? e.message : t("errors.updateFailed"));
    } finally {
      setVisibilityPending((prev) => {
        const copy = new Set(prev);
        copy.delete(key);
        return copy;
      });
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    if (!(await confirmAction(t("confirmDeleteTask"), { intent: "delete" }))) return;
    try {
      await deleteTask(taskId);
      await loadTasks();
      const [ms, tl, p] = await Promise.all([
        listMilestones(id),
        getTimeline(id),
        getProject(id),
      ]);
      setMilestones(ms);
      setTimeline(tl);
      setProject(p);
      setProfitabilityRefresh((n) => n + 1);
    } catch (e) {
      setTaskError(e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  const handleAssignTeam = async () => {
    if (!teamAssignId) return;
    setTeamResult(null);
    try {
      const res = await assignTeamToProject(id, Number(teamAssignId));
      const added = res.added_user_ids?.length ?? 0;
      setTeamResult(t("teamAssignment.resultAssigned", { added }));
      const p = await getProject(id);
      setProject(p);
      const m = await listMembers(id);
      setMembers(m);
    } catch (e) {
      setTeamError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleRemoveTeam = async () => {
    if (!teamAssignId) return;
    setTeamResult(null);
    try {
      const res = await removeTeamFromProject(id, Number(teamAssignId));
      const removed = res.removed_user_ids?.length ?? 0;
      const kept = res.kept_user_ids?.length ?? 0;
      setTeamResult(t("teamAssignment.resultRemoved", { removed, kept }));
      const m = await listMembers(id);
      setMembers(m);
    } catch (e) {
      setTeamError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  // FIX-096: static frame first — the session gate renders the same
  // geometric detail skeleton as the data load, never centred text
  // that real content bursts out of.
  const detailSkeleton = (
  <div aria-hidden className="space-y-6">
    <Skeleton className="h-5 w-24" />
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <Skeleton className="h-6 w-20 rounded-full" />
    </div>
    <section className="flex flex-wrap gap-x-8 gap-y-3 rounded-card bg-card p-4 shadow-soft">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </section>
    <div className="flex gap-1 rounded-card bg-card px-2 py-2 shadow-soft">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-8 w-24 rounded-md" />
      ))}
    </div>
    <section className="space-y-3 rounded-card bg-card p-6 shadow-soft">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-2/3" />
    </section>
    <section className="space-y-4 rounded-card bg-card p-6 shadow-soft">
      <Skeleton className="h-5 w-32" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-1.5 w-full rounded-full" />
      </div>
    </section>
    <section className="space-y-4 rounded-card bg-card p-6 shadow-soft">
      <Skeleton className="h-5 w-24" />
      <div className="hidden lg:block">
        <DataTableSkeleton
          framed={false}
          rows={4}
          columns={["w-[34%]", "w-[14%]", "w-[12%]", "w-[18%]", "w-[12%]", "w-[10%]"]}
        />
      </div>
      <div className="space-y-3 lg:hidden">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    </section>
  </div>

  );

  if (isLoading || !session) {
    return detailSkeleton;
  }

  if (!project) {
    if (forbidden) {
      return <Forbidden />;
    }
    if (!loading) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm text-muted-foreground">{error ?? c("loading")}</p>
        </div>
      );
    }
    if (!showSkeleton) {
      // Fast load: hold the layout height without flashing a skeleton (DEC-021).
      return <div className="min-h-[60vh]" />;
    }
    return detailSkeleton;
  }

  const nextMilestone = milestones
    .filter((m) => m.status !== "completed")
    .sort((a, b) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"))[0];
  const pendingApprovals = portalApprovals.filter(
    (a) => a.status === "pending" || a.status === "awaiting"
  ).length;
  const pct = project.progress_percent ?? 0;
  const done = project.tasks_done_count ?? 0;
  const total = project.tasks_count ?? 0;
  const openTasks = total - done;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/projects")}
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
            {t("actions.back")}
          </button>
        {canDeleteProject && (
          <button
            type="button"
            onClick={async () => {
              if (
                !(await confirmAction(t("confirmDelete"), {
                  intent: "delete",
                  typedConfirmation: project.name,
                }))
              )
                return;
              try {
                await deleteProject(id, project.name);
                router.push("/projects");
              } catch (e) {
                setError(e instanceof Error ? e.message : t("errors.deleteFailed"));
              }
            }}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
          ><Icon name="trash-2" className="h-4 w-4" /> 
            {t("actions.delete")}
          </button>
        )}
        </div>
        <div className="min-w-0">
          <h1 className="break-words text-xl font-semibold tracking-tight">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            {project.client?.name ?? "—"} · {t(`statuses.${project.status}`)}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {openTasks > 0 && project.status === "completed" && (
        <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t("detail.progressWarning")}
        </div>
      )}

      {/* DEC-047 health strip: summary numbers first, detail in its zone. */}
      <section className="rounded-card bg-card p-4 text-card-foreground shadow-soft">
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <button type="button" onClick={() => scrollToZone("zone-work")} className="text-left">
            <p className="text-xs text-muted-foreground">{t("detail.health.progress")}</p>
            <p className="text-sm font-semibold tabular-nums">{pct}% · {done}/{total}</p>
          </button>
          {canViewHours && profitability && (
            <button type="button" onClick={() => scrollToZone("zone-hours")} className="text-left">
              <p className="text-xs text-muted-foreground">{t("detail.health.hours")}</p>
              <p className="text-sm font-semibold tabular-nums">
                {profitability.hours.estimate?.project_estimated_minutes != null
                  ? t("detail.health.hoursValue", {
                      logged: formatMinutes(profitability.hours.total_minutes),
                      estimated: formatMinutes(profitability.hours.estimate.project_estimated_minutes),
                      percent: Math.round(
                        (profitability.hours.total_minutes /
                          profitability.hours.estimate.project_estimated_minutes) * 100
                      ),
                    })
                  : t("detail.health.hoursNoEstimate", {
                      logged: formatMinutes(profitability.hours.total_minutes),
                    })}
              </p>
            </button>
          )}
          <div>
            <p className="text-xs text-muted-foreground">{t("detail.health.dueDate")}</p>
            <p className="text-sm font-semibold tabular-nums">{project.due_date ?? "—"}</p>
          </div>
          {nextMilestone && (
            <button type="button" onClick={() => scrollToZone("zone-work")} className="min-w-0 text-left">
              <p className="text-xs text-muted-foreground">{t("detail.health.nextMilestone")}</p>
              <p className="max-w-[220px] truncate text-sm font-semibold">
                {nextMilestone.name}
                {nextMilestone.due_date ? ` · ${nextMilestone.due_date}` : ""}
              </p>
            </button>
          )}
          {canViewClientZone && (
            <button type="button" onClick={() => scrollToZone("zone-client")} className="text-left">
              <p className="text-xs text-muted-foreground">{t("detail.health.pendingApprovals")}</p>
              <p className="text-sm font-semibold tabular-nums">{pendingApprovals}</p>
            </button>
          )}
          {canViewFinance && roles.some((r) => ["agency_owner", "admin", "accountant"].includes(r)) && (
            <>
              <button type="button" onClick={() => scrollToZone("zone-finance")} className="text-left">
                <p className="text-xs text-muted-foreground">{t("detail.health.budgetRemaining")}</p>
                <p className="text-sm font-semibold tabular-nums">
                  {formatMoney(project.remaining_budget, currency, locale) || "—"}
                </p>
              </button>
              <button type="button" onClick={() => scrollToZone("zone-finance")} className="text-left">
                <p className="text-xs text-muted-foreground">{t("detail.health.invoiced")}</p>
                <p className="text-sm font-semibold tabular-nums">
                  {formatMoney(project.invoiced_total, currency, locale) || "0"}
                </p>
              </button>
            </>
          )}
        </div>
      </section>

      {/* DEC-047 anchor bar: only zones this role can see. */}
      <nav
        aria-label={t("detail.zones.anchorLabel")}
        className="sticky top-2 z-20 -mx-1 overflow-x-auto overflow-y-hidden rounded-card bg-card px-2 py-2 shadow-soft"
      >
        <div className="flex gap-1 whitespace-nowrap">
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => scrollToZone(z.id)}
              aria-current={activeZone === z.id ? "true" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                activeZone === z.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </nav>

      <div id="zone-overview" className="scroll-mt-20 space-y-6">
      {/* Overview */}
      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <h2 className="mb-4 text-lg font-semibold">{t("detail.overview")}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.client")}</p>
            <p className="break-words text-sm font-medium">{project.client?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.manager")}</p>
            <p className="break-words text-sm font-medium">{project.project_manager?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.startDate")}</p>
            <p className="break-words text-sm font-semibold">{project.start_date ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.dueDate")}</p>
            <p className="break-words text-sm font-semibold">{project.due_date ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.status")}</p>
            {canUpdateProject ? (
              <Select
                value={project.status}
                onValueChange={async (v) => {
                  try {
                    const updated = await updateProject(id, { status: v });
                    setProject(updated);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : t("errors.updateFailed"));
                  }
                }}
                options={PROJECT_STATUSES.map((s) => ({ value: s, label: t(`statuses.${s}`) }))}
                className="mt-1 w-[170px]"
              />
            ) : (
              <p className="text-sm font-semibold">{t(`statuses.${project.status}`)}</p>
            )}
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs text-muted-foreground">{t("fields.progress")}</p>
            <div className="mt-1 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
              <span className="text-sm font-semibold tabular-nums">
                {pct}% · {done}/{total}
              </span>
            </div>
          </div>
        </div>
        {project.description && (
          <p className="mt-4 text-sm text-muted-foreground">{project.description}</p>
        )}
      </section>

      {/* Members */}
      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("detail.members")}</h2>
          {memberError && (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {memberError}
            </div>
          )}
          {canManageMembers && (
            <button
              type="button"
              onClick={async () => {
                setShowMember(true);
                if (directory.length === 0) {
                  try {
                    const users = await listUsers();
                    setDirectory(users.map((u) => ({ id: u.id, name: u.name, email: u.email })));
                  } catch {
                    /* directory unavailable — the picker stays empty */
                  }
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
            >
              <Icon name="user-plus" className="h-3.5 w-3.5" />
              {t("actions.addMember")}
            </button>
          )}
        </div>
        {members.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("detail.noMembers")}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary py-1 pl-1 pr-3 text-xs font-medium text-secondary-foreground"
              >
                <Avatar name={m.name} seed={m.id} userId={m.id} surface="app" className="h-5 w-5 text-[10px]" />
                <span className="whitespace-nowrap">{m.name}</span>
                {m.via_team_id != null && (
                  <span className="whitespace-nowrap rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary-text">
                    {teamNameFor(m.via_team_id)}
                  </span>
                )}
                {canManageMembers && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(m.id)}
                    className="rounded-full p-1 text-red-600 transition-colors hover:bg-red-100 hover:text-red-800"
                    aria-label={t("actions.remove")}
                  >
                    <Icon name="x" className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Team assignment (FE-009) */}
      {session.user.permissions.includes("projects.update") && (
        <details className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
          <summary className="cursor-pointer text-lg font-semibold">{t("teamAssignment.title")}</summary>
          <div className="mt-4">
          {teamError && (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {teamError}
            </div>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{t("teamAssignment.assignedTeams")}:</span>
            {assignedTeams.length === 0 ? (
              <span className="text-sm text-muted-foreground">{t("teamAssignment.noTeamsAssigned")}</span>
            ) : (
              assignedTeams.map((tm) => (
                <span
                  key={tm.id}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
                >
                  {tm.name}
                  <span className="text-muted-foreground">· {t("teamAssignment.teamMembersCount", { count: tm.count })}</span>
                </span>
              ))
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={teamAssignId}
              onValueChange={setTeamAssignId}
              options={[
                { value: "", label: t("teamAssignment.selectTeam") },
                ...assignTeams.map((tm) => ({ value: String(tm.id), label: tm.name })),
              ]}
              className="w-56"
            />
            <button
              type="button"
              onClick={handleAssignTeam}
              disabled={!teamAssignId}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
            ><Icon name="user-plus" className="h-4 w-4" /> 
              {t("teamAssignment.assign")}
            </button>
            <button
              type="button"
              onClick={handleRemoveTeam}
              disabled={!teamAssignId}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-red-200 px-3 py-2 text-sm text-red-600 disabled:opacity-60"
            ><Icon name="x" className="h-4 w-4" /> 
              {t("teamAssignment.remove")}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t("teamAssignment.note")}</p>
          {teamResult && (
            <p className="mt-2 text-sm text-muted-foreground">{teamResult}</p>
          )}
          </div>
        </details>
      )}
      </div>

      <div id="zone-work" className="scroll-mt-20 space-y-6">
      {/* Milestones */}
      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("detail.milestones")}</h2>
          {milestoneError && (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {milestoneError}
            </div>
          )}
          {canManageMilestones && (
            <button
              type="button"
              onClick={() => {
                setEditingMilestone(null);
                setMilestoneForm({ name: "", description: "", due_date: "", status: "planned", manual_progress_percent: "" });
                setShowMilestone(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
            >
              <Icon name="plus" className="h-3.5 w-3.5" />
              {t("actions.addMilestone")}
            </button>
          )}
        </div>
        {milestones.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("detail.noMilestones")}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {milestones.map((m) => {
              const mpct = m.progress_percent ?? 0;
              const mdone = m.tasks_done_count ?? 0;
              const mtotal = m.tasks_count ?? 0;
              return (
                <div key={m.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.due_date ?? "—"} · {t(`milestoneStatuses.${m.status}`)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={!canManageMilestones || visibilityPending.has(`milestone-${m.id}`)}
                      aria-pressed={m.client_visible !== false}
                      aria-label={m.client_visible !== false ? t("portal.clientHidden") : t("portal.clientVisible")}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleMilestoneVisibility(m);
                      }}
                      title={m.client_visible !== false ? t("portal.clientHidden") : t("portal.clientVisible")}
                      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
                    >
                      <Icon name={m.client_visible !== false ? "eye" : "eye-off"} className="h-4 w-4" />
                    </button>
                    {canManageMilestones && (
                      <ActionMenu
                        items={[
                          {
                            label: t("actions.edit"),
                            icon: "pencil",
                            onClick: () => {
                              setEditingMilestone(m);
                              setMilestoneForm({
                                name: m.name,
                                description: m.description ?? "",
                                due_date: m.due_date ?? "",
                                status: m.status,
                                manual_progress_percent:
                                  m.manual_progress_percent != null ? String(m.manual_progress_percent) : "",
                              });
                              setShowMilestone(true);
                            },
                          },
                          {
                            label: t("actions.delete"),
                            icon: "trash-2",
                            danger: true,
                            onClick: () => handleDeleteMilestone(m.id),
                          },
                        ]}
                      />
                    )}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, Math.max(0, mpct))}%` }}
                      />
                    </div>
                    <span className="text-xs tabular-nums">
                      {mpct}% · {mdone}/{mtotal}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Tasks */}
      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t("detail.tasks")}</h2>
          {taskError && (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {taskError}
            </div>
          )}
          {canCreateTask && (
            <button
              type="button"
              onClick={() => setShowTask(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
            >
              <Icon name="plus" className="h-3.5 w-3.5" />
              {t("actions.addTask")}
            </button>
          )}
        </div>
        <div className="mb-4 flex flex-wrap gap-3">
          <Select
            value={taskStatus}
            onValueChange={setTaskStatus}
            options={[
              { value: "", label: `${t("filters.all")} ${t("fields.status")}` },
              ...TASK_STATUSES.map((s) => ({ value: s, label: t(`taskStatuses.${s}`) })),
            ]}
            className="w-[190px] max-w-full"
          />
          <Select
            value={taskPriority}
            onValueChange={setTaskPriority}
            options={[
              { value: "", label: `${t("filters.all")} ${t("fields.priority")}` },
              ...TASK_PRIORITIES.map((p) => ({ value: p, label: t(`priorities.${p}`) })),
            ]}
            className="w-[190px] max-w-full"
          />
          <Select
            value={taskAssignee}
            onValueChange={setTaskAssignee}
            options={[
              { value: "", label: `${t("filters.all")} ${t("fields.assignee")}` },
              ...members.map((m) => ({ value: String(m.id), label: m.name })),
            ]}
            className="w-[190px] max-w-full"
          />
          <Select
            value={taskMilestone}
            onValueChange={setTaskMilestone}
            options={[
              { value: "", label: `${t("filters.all")} ${t("fields.milestone")}` },
              ...milestones.map((m) => ({ value: String(m.id), label: m.name })),
            ]}
            className="w-[190px] max-w-full"
          />
        </div>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("detail.noTasks")}</p>
        ) : (
          <div aria-busy={loading} className={loading ? "pointer-events-none opacity-60 transition-opacity" : undefined}>
            <div className="hidden lg:block">
              <DataTable
                framed={false}
                onRowClick={(task) => router.push(`/projects/${id}/tasks/${task.id}`)}
                columns={[
                  {
                    key: "title",
                    header: t("fields.title"),
                    width: "w-[34%]",
                    render: (task) => (
                      <span className="block max-w-full truncate font-medium text-foreground">{task.title}</span>
                    ),
                  },
                  {
                    key: "status",
                    header: t("fields.status"),
                    width: "w-[14%]",
                    render: (task) => (
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(task.status)}`}>
                        {t(`taskStatuses.${task.status}`)}
                      </span>
                    ),
                  },
                  {
                    key: "priority",
                    header: t("fields.priority"),
                    width: "w-[12%]",
                    render: (task) => (
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${priorityBadgeClass(task.priority)}`}>
                        {t(`priorities.${task.priority}`)}
                      </span>
                    ),
                  },
                  {
                    key: "assignee",
                    header: t("fields.team"),
                    width: "w-[12%]",
                    render: (task) => (
                      <TaskAvatarGroup
                        task={task}
                        overflowLabel={(count) => t("task.teamOverflow", { count })}
                      />
                    ),
                  },
                  {
                    key: "time",
                    header: `${t("fields.logged")} / ${t("fields.estimatedHours")}`,
                    width: "w-[14%]",
                    cellClassName: "tabular-nums whitespace-nowrap",
                    render: (task) =>
                      task.estimated_minutes != null || (task.logged_minutes ?? 0) > 0
                        ? `${formatMinutes(task.logged_minutes ?? 0)} / ${task.estimated_minutes != null ? formatMinutes(task.estimated_minutes) : "—"}`
                        : "—",
                  },
                  {
                    key: "dueDate",
                    header: t("fields.dueDate"),
                    width: "w-[12%]",
                    cellClassName: "tabular-nums",
                    render: (task) => task.due_date?.slice(0, 10) ?? "—",
                  },
                  {
                    key: "portal",
                    header: t("portal.clientVisible"),
                    width: "w-[8%]",
                    render: (task) => (
                      <button
                        type="button"
                        disabled={!canUpdateTask || visibilityPending.has(`task-${task.id}`)}
                        aria-pressed={task.client_visible !== false}
                        aria-label={task.client_visible !== false ? t("portal.clientHidden") : t("portal.clientVisible")}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleTaskVisibility(task);
                        }}
                        title={task.client_visible !== false ? t("portal.clientHidden") : t("portal.clientVisible")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent disabled:opacity-50"
                      >
                        <Icon name={task.client_visible !== false ? "eye" : "eye-off"} className="h-4 w-4" />
                      </button>
                    ),
                  },
                  {
                    key: "actions",
                    header: "",
                    width: "w-[10%]",
                    render: (task) =>
                      canDeleteTask ? (
                        <ActionMenu
                          items={[
                            {
                              label: t("actions.delete"),
                              icon: "trash-2",
                              danger: true,
                              onClick: () => handleDeleteTask(task.id),
                            },
                          ]}
                        />
                      ) : null,
                  },
                ]}
                rows={tasks}
                rowKey={(task) => task.id}
              />
            </div>
            <div className="divide-y divide-slate-100 lg:hidden">
            {tasks.map((task) => (
              <div
                key={task.id}
                onClick={() => router.push(`/projects/${id}/tasks/${task.id}`)}
                className="flex cursor-pointer items-start gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{task.title}</p>
                  {task.assignee || (task.collaborators?.length ?? 0) > 0 ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <TaskAvatarGroup
                        task={task}
                        size="sm"
                        overflowLabel={(count) => t("task.teamOverflow", { count })}
                      />
                      {task.due_date ? <span className="truncate">{task.due_date.slice(0, 10)}</span> : null}
                    </p>
                  ) : task.due_date ? (
                    <p className="mt-1 text-xs text-muted-foreground">{task.due_date.slice(0, 10)}</p>
                  ) : null}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(task.status)}`}>
                      {t(`taskStatuses.${task.status}`)}
                    </span>
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${priorityBadgeClass(task.priority)}`}>
                      {t(`priorities.${task.priority}`)}
                    </span>
                    {canUpdateTask && (
                      <button
                        type="button"
                        disabled={visibilityPending.has(`task-${task.id}`)}
                        aria-pressed={task.client_visible !== false}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleTaskVisibility(task);
                        }}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium disabled:opacity-50 ${task.client_visible !== false ? "bg-slate-100 text-slate-700" : "bg-slate-50 text-slate-400"}`}
                      >
                        <Icon name={task.client_visible !== false ? "eye" : "eye-off"} className="h-3 w-3" />
                        {task.client_visible !== false ? t("portal.clientVisible") : t("portal.clientHidden")}
                      </button>
                    )}
                  </div>
                </div>
                {(canDeleteTask || canUpdateTask) && (
                  <ActionMenu
                    items={[
                      ...(canUpdateTask ? [{
                        label: task.client_visible !== false ? t("portal.clientHidden") : t("portal.clientVisible"),
                        icon: task.client_visible !== false ? "eye-off" : "eye",
                        onClick: () => handleToggleTaskVisibility(task),
                      }] : []),
                      ...(canDeleteTask ? [{
                        label: t("actions.delete"),
                        icon: "trash-2",
                        danger: true,
                        onClick: () => handleDeleteTask(task.id),
                      }] : []),
                    ]}
                  />
                )}
              </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Timeline */}
      <details className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <summary className="cursor-pointer text-lg font-semibold">{t("detail.timeline")}</summary>
        {timeline.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("detail.noTasks")}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {timeline.map((item, idx) => (
              <li key={`${item.type}-${item.id}-${idx}`} className="flex items-center gap-3 text-sm">
                <span className="w-20 shrink-0 text-xs text-muted-foreground">
                  {item.due_date ?? "—"}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    item.type === "milestone"
                      ? "bg-blue-100 text-blue-700"
                      : "bg-secondary text-secondary-foreground"
                  }`}
                >
                  {t(`timelineTypes.${item.type}`)}
                </span>
                <span className="truncate">{item.name}</span>
                {item.type === "milestone" && item.progress_percent != null && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {item.progress_percent}%
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </details>
      </div>

      {canViewHours && (
        <div id="zone-hours" className="scroll-mt-20 space-y-6">
          <ProjectProfitabilitySection
            projectId={id}
            variant="hours"
            data={profitability}
            loading={profitabilityLoading}
            hasLoaded={profitabilityLoaded}
            error={profitabilityError}
            onRetry={() => setProfitabilityRefresh((n) => n + 1)}
            onEstimateSaved={() => setProfitabilityRefresh((n) => n + 1)}
            canUpdateProject={canUpdateProject}
          />
          <section className="rounded-card bg-card p-6 text-card-foreground">
            <ScopeChangesSection projectId={id} currency={currency} variant="hours" />
          </section>
        </div>
      )}

      {canViewClientZone && (
        <div id="zone-client" className="scroll-mt-20 space-y-6">
        {/* Client Portal (FE-023) */}
        <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{t("portal.portalSection")}</h2>
            <HelpHint topics={["fileVersions", "fileComments", "downloadLock", "approvalDeadline", "acceptanceRecord"]} />
          </div>
          <p className="mb-4 text-sm text-muted-foreground">{t("portal.sectionDescription")}</p>
          <div className="flex flex-wrap gap-2 border-b border-slate-100 mb-4">
            {(["files","discussion","approvals","history"] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setPortalTab(tb)}
                className={`flex-1 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                  portalTab === tb ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t(`portal.${tb === "files" ? "files" : tb === "discussion" ? "discussion" : tb === "approvals" ? "approvals" : "history"}`)}
              </button>
            ))}
          </div>
          {portalError && (
            <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{portalError}</div>
          )}

          {portalTab === "files" && (
            <div className="space-y-3">
              {canManagePortalFiles && (
                <DropzoneInternal onFile={async (f) => {
                  const fd = new FormData();
                  fd.append("file", f);
                  try {
                    const res = await fetch(`/api/projects/${id}/files`, { method: "POST", body: fd });
                    if (res.ok) {
                      const b = await res.json();
                      setPortalFiles((prev) => [b.data, ...prev]);
                    } else {
                      const b = await res.json().catch(()=>null);
                      setPortalError(b?.error?.message || c("uploadFailed"));
                    }
                  } catch { setPortalError(c("uploadFailed")); }
                }} label={t("portal.upload")} />
              )}
              {portalFiles.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("portal.noFiles")}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {portalFiles.map((f: any) => (
                    <li key={f.id} className="flex items-center gap-3 py-3 text-sm">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                        <Icon name={fileIcon(f.original_name, f.mime_type)} className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium" title={f.original_name}>{f.original_name}</p>
                        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          {f.uploaded_by && (
                            <span className="flex min-w-0 items-center gap-1.5">
                              <Avatar name={f.uploaded_by.name} seed={f.uploaded_by.id} userId={f.uploaded_by.id} surface="app" className="h-5 w-5 shrink-0 text-[9px]" />
                              <span className="truncate">
                                <span className="font-medium text-foreground">{f.uploaded_by.name}</span>
                                {" · "}
                                {Number.isNaN(Date.parse(String(f.created_at)))
                                  ? String(f.created_at).slice(0, 10)
                                  : new Date(String(f.created_at)).toLocaleDateString(locale)}
                              </span>
                            </span>
                          )}
                          <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">
                            {versionLabel(f.version_number)}
                          </span>
                          <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${f.client_visible ? "bg-slate-100 text-slate-700" : "bg-slate-50 text-slate-400"}`}>
                            <Icon name={f.client_visible ? "eye" : "eye-off"} className="h-3 w-3" />
                            {f.client_visible ? t("portal.clientVisible") : t("portal.clientHidden")}
                          </span>
                          <DownloadLockChip file={f} surface="app" />
                        </div>
                        {downloadLockState(f).armed && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {downloadLockState(f).effective_locked
                              ? `${c("downloadLock.reasonOutstanding")}: ${downloadLockState(f).outstanding_invoices.map((inv) => `${inv.number} · ${formatMoney(inv.balance_due, inv.currency || currency, locale)}`).join(", ")}`
                              : downloadLockState(f).reason === "payment_complete"
                                ? c("downloadLock.reasonPaymentComplete")
                                : c("downloadLock.reasonNoOutstanding")}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => setCommentsFile(f)}
                        aria-label={`${c("fileVersions.comments")} ${versionLabel(f.version_number)}`}
                        title={c("fileVersions.comments")}
                        className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Icon name="message-circle" className="h-5 w-5" />
                        {(f.comments_count ?? 0) > 0 && (
                          <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-violet-100 px-1 text-[10px] font-semibold leading-4 text-violet-700">
                            {f.comments_count}
                          </span>
                        )}
                      </button>
                      <ActionMenu
                        items={[
                          ...(canManagePortalFiles
                            ? [{
                                label: f.client_visible ? t("portal.clientHidden") : t("portal.clientVisible"),
                                icon: f.client_visible ? "eye-off" : "eye",
                                onClick: async () => {
                                  await fetch(`/api/projects/${id}/files/${f.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_visible: !f.client_visible }) });
                                  setPortalFiles((prev) => prev.map((x) => x.id === f.id ? { ...x, client_visible: !f.client_visible } : x));
                                },
                              }]
                            : []),
                          ...(canManagePortalFiles && f.uploader_kind === "staff"
                            ? [{
                                label: downloadLockState(f).armed ? c("downloadLock.disarm") : c("downloadLock.arm"),
                                icon: downloadLockState(f).armed ? "lock-open" : "lock",
                                onClick: () => void toggleDownloadLock(f),
                              }]
                            : []),
                          {
                            label: c("fileVersions.comments"),
                            icon: "message-circle",
                            onClick: () => setCommentsFile(f),
                          },
                          {
                            label: c("fileVersions.history"),
                            icon: "clock",
                            onClick: () => setVersionFile(f),
                          },
                          {
                            label: t("portal.download"),
                            icon: "download",
                            onClick: () => { window.location.href = `/api/projects/${id}/files/${f.id}/download`; },
                          },
                          ...(canManagePortalFiles
                            ? [{
                                label: t("portal.delete"),
                                icon: "trash-2",
                                danger: true,
                                onClick: async () => {
                                  const dr = await fetch(`/api/projects/${id}/files/${f.id}`, { method: "DELETE" });
                                  if (dr.ok) setPortalFiles((prev) => prev.filter((x) => x.id !== f.id));
                                  else { const b = await dr.json().catch(()=>null); setPortalError(b?.error?.message || c("deleteFailed")); }
                                },
                              }]
                            : []),
                        ]}
                      />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {portalTab === "discussion" && (
            <div className="space-y-3">
              {portalComments.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("portal.noComments")}</p>
              ) : (
                <ul className="space-y-3">
                  {portalComments.map((c: any) => (
                    <li key={c.id} className={`flex gap-3 rounded-xl px-4 py-3 text-sm ${c.author_kind === "client" ? "bg-emerald-50/60" : "bg-violet-50/60"}`}>
                      <Avatar name={c.author?.name ?? (c.author_kind === "client" ? "Client" : "Agency")} seed={c.author?.id ?? c.id} userId={c.author?.id} surface="app" className="h-8 w-8 shrink-0 text-xs" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-muted-foreground">{c.author?.name ?? (c.author_kind === "client" ? "Client" : "Agency")} · {String(c.created_at).slice(0, 10)}</p>
                        <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                        {canManagePortalFiles && (
                          <button type="button" onClick={async () => {
                            await fetch(`/api/projects/${id}/portal-comments/${c.id}`, { method: "DELETE" });
                            setPortalComments((prev) => prev.filter((x) => x.id !== c.id));
                          }} className="inline-flex items-center justify-center gap-1.5 mt-1 text-xs text-red-600 hover:underline"><Icon name="trash-2" className="h-3.5 w-3.5" /> {t("portal.delete")}</button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={async (e) => {
                e.preventDefault();
                if (!portalCommentDraft.trim()) return;
                const res = await fetch(`/api/projects/${id}/portal-comments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: portalCommentDraft.trim() }) });
                if (res.ok) { const b = await res.json(); setPortalComments((prev) => [...prev, b.data]); setPortalCommentDraft(""); } else { const b = await res.json().catch(()=>null); setPortalError(b?.error?.message || "Comment failed"); }
              }} className="space-y-2">
                <textarea value={portalCommentDraft} onChange={(e) => setPortalCommentDraft(e.target.value)} rows={3} className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm" placeholder={t("portal.comment")} />
                <div className="flex justify-end">
                  <button type="submit" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent">
                    <Icon name="send" className="h-4 w-4" />
                    {t("portal.send")}
                  </button>
                </div>
              </form>
            </div>
          )}

          {portalTab === "approvals" && (
            <div className="space-y-3">
              {canManagePortalApprovals && (
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  if (!portalApprovalTitle.trim() && !portalApprovalFileId) return;
                  const res = await fetch(`/api/projects/${id}/approvals`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: portalApprovalTitle.trim() || undefined, description: portalApprovalDesc.trim() || undefined, file_id: portalApprovalFileId ? Number(portalApprovalFileId) : undefined, due_date: portalApprovalDue || undefined, delivery_batch_id: portalApprovalBatch && portalApprovalBatch !== "new" ? Number(portalApprovalBatch) : undefined, batch_title: portalApprovalBatch === "new" ? portalApprovalBatchTitle.trim() || undefined : undefined }) });
                  if (res.ok) { const b = await res.json(); setPortalApprovals((prev) => [b.data, ...prev]); if (b.data?.delivery_batch) setDeliveryBatches((prev) => prev.some((x) => x.id === b.data.delivery_batch.id) ? prev.map((x) => x.id === b.data.delivery_batch.id ? { ...x, ...b.data.delivery_batch, requests_count: (x.requests_count ?? 0) + 1 } : x) : [{ ...b.data.delivery_batch, requests_count: b.data.delivery_batch.requests_count ?? 1 }, ...prev]); void fetchApprovals(approvalQueryRef.current, false); setPortalApprovalTitle(""); setPortalApprovalDesc(""); setPortalApprovalFileId(""); setPortalApprovalDue(""); setPortalApprovalBatch(""); setPortalApprovalBatchTitle(""); } else { const b = await res.json().catch(()=>null); setPortalError(b?.error?.message || "Approval failed"); }
                }} className="space-y-2 rounded-md bg-muted/30 p-3">
                  <input value={portalApprovalTitle} onChange={(e) => setPortalApprovalTitle(e.target.value)} placeholder={t("portal.approvals")} className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm" />
                  <textarea value={portalApprovalDesc} onChange={(e) => setPortalApprovalDesc(e.target.value)} rows={2} className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm" placeholder={t("fields.description")} />
                  <Select
                    value={portalApprovalFileId}
                    onValueChange={setPortalApprovalFileId}
                    options={[
                      { value: "", label: t("portal.noFileAttached") },
                      ...portalFiles.map((f: any) => ({ value: String(f.id), label: `${f.original_name} · ${versionLabel(f.version_number)}` })),
                    ]}
                    className="w-full"
                    ariaLabel={t("portal.attachFile")}
                  />
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">{t("portal.batch")}</label>
                    <Select
                      value={portalApprovalBatch}
                      onValueChange={setPortalApprovalBatch}
                      options={[
                        { value: "", label: t("portal.batchAuto") },
                        { value: "new", label: t("portal.batchNew") },
                        ...deliveryBatches.map((b: any) => ({ value: String(b.id), label: `${approvalBatchDisplayName(b, { autoWithDate: (date) => c("approvalList.batchAuto", { date }), auto: c("approvalList.batchAutoNoDate") }, (dateOnly) => formatDueDate(dateOnly, locale), session?.agency?.timezone)} · ${t(`portal.batchStatuses.${b.status}`)}` })),
                      ]}
                      className="w-full"
                      ariaLabel={t("portal.batch")}
                    />
                    {portalApprovalBatch === "new" && (
                      <input value={portalApprovalBatchTitle} onChange={(e) => setPortalApprovalBatchTitle(e.target.value)} placeholder={t("portal.batchTitle")} className="mt-2 w-full rounded-md border border-border bg-white px-3 py-2 text-sm" />
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">{t("portal.batchHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="approval-due-date" className="mb-1 block text-xs font-medium text-muted-foreground">{t("portal.dueDate")}</label>
                    <input id="approval-due-date" type="date" value={portalApprovalDue} onChange={(e) => setPortalApprovalDue(e.target.value)} className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm sm:w-auto" />
                    <p className="mt-1 text-xs text-muted-foreground">{t("portal.dueDateHint")}</p>
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent sm:w-auto"><Icon name="plus" className="h-4 w-4" /> {t("actions.create")}</button>
                  </div>
                </form>
              )}
              <ApprovalList
                surface="app"
                items={portalApprovals}
                serverCounts={approvalCounts}
                serverBatches={deliveryBatches}
                hasMore={approvalHasMore}
                loadingMore={approvalLoadingMore}
                timeZone={session?.agency?.timezone}
                emptyLabel={t("portal.noApprovals")}
                onQueryChange={(q) => void fetchApprovals(q, false)}
                onLoadMore={(q) => void fetchApprovals(q, true)}
                renderItem={(a: any, ctx) => (
                    <li key={a.id} className="py-3.5 text-sm">
                      <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="min-w-0 break-words font-medium">{a.title}</p>
                        <span className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                          {a.file_version_number != null && (
                            <span className="inline-flex items-center whitespace-nowrap rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">
                              {c("fileVersions.approvalVersion", { version: versionLabel(a.file_version_number) })}
                            </span>
                          )}
                          <ApprovalDueChip approval={a} surface="app" />
                          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${approvalStatusClass(a.status)}`}>{t(`portal.approvalStatuses.${a.status}`)}</span>
                        </span>
                      </div>
                      {a.created_by && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Avatar name={a.created_by.name} seed={a.created_by.id} userId={a.created_by.id} surface="app" className="h-5 w-5 shrink-0 text-[9px]" />
                          <span className="truncate font-medium text-foreground">{a.created_by.name}</span>
                        </p>
                      )}
                      {a.description && <p className="mt-1 text-[13px] text-muted-foreground">{a.description}</p>}
                      <ApprovalDates approval={a} timeZone={session?.agency?.timezone} className="mt-1 text-xs tabular-nums text-muted-foreground" />
                      <ApprovalBatchHistory approval={a} className="mt-1" hideBatchChip={ctx.grouped} timeZone={session?.agency?.timezone} />
                      {a.response_comment && a.responded_at && (
                        <div className="mt-3 rounded-lg bg-muted/50 px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Icon name="reply" className="h-3.5 w-3.5 text-muted-foreground" />
                            <Avatar name={a.responded_by?.name ?? "Unknown"} seed={a.responded_by?.id ?? 0} userId={a.responded_by?.id} surface="app" className="h-5 w-5 text-[9px]" />
                            <span className="text-xs font-medium">{a.responded_by?.name ?? "Unknown"}</span>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{a.response_comment}</p>
                        </div>
                      )}
                      {a.status !== "pending" && (
                        <div className="mt-2">
                          <ApprovalRecordButton surface="app" projectId={id} approvalId={a.id} status={a.status} />
                        </div>
                      )}
                      <RevisionClassificationPanel
                        projectId={id}
                        approval={a}
                        canManage={canManageScopeChanges}
                        canConfirm={canConfirmScopeChanges}
                        onClassified={(approvalId, classification) => {
                          setPortalApprovals((prev) =>
                            prev.map((x) => (x.id === approvalId ? { ...x, classification } : x)),
                          );
                          void fetchApprovals(approvalQueryRef.current, false);
                        }}
                      />
                      {canManagePortalApprovals && a.status === "pending" && editingDueId !== a.id && (
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                          <button type="button" onClick={() => { setEditingDueId(a.id); setEditingDueValue(a.due_date ?? ""); setEditingDueReason(""); setPortalError(null); }} className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-violet-700 hover:underline"><Icon name="clock" className="h-3.5 w-3.5" /> {t("portal.editDue")}</button>
                          <button type="button" onClick={async () => {
                            await fetch(`/api/projects/${id}/approvals/${a.id}`, { method: "DELETE" });
                            setPortalApprovals((prev) => prev.filter((x) => x.id !== a.id)); void fetchApprovals(approvalQueryRef.current, false);
                          }} className="inline-flex items-center justify-center gap-1.5 text-xs text-red-600 hover:underline"><Icon name="trash-2" className="h-3.5 w-3.5" /> {t("actions.delete")}</button>
                        </div>
                      )}
                      {canManagePortalApprovals && a.status === "pending" && editingDueId === a.id && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-3">
                          <input type="date" aria-label={t("portal.dueDate")} value={editingDueValue} onChange={(e) => setEditingDueValue(e.target.value)} className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm sm:w-auto" />
                          <input type="text" aria-label={t("portal.dueReason")} value={editingDueReason} onChange={(e) => setEditingDueReason(e.target.value)} placeholder={t("portal.dueReasonPlaceholder")} maxLength={1000} className="w-full min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm" />
                          <button type="button" disabled={savingDue} onClick={async () => {
                            setSavingDue(true);
                            const res = await fetch(`/api/projects/${id}/approvals/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ due_date: editingDueValue || null, reason: editingDueReason.trim() || undefined }) });
                            setSavingDue(false);
                            if (res.ok) { const b = await res.json(); setPortalApprovals((prev) => prev.map((x) => (x.id === a.id ? b.data : x))); setEditingDueId(null); }
                            else setPortalError(c(`approvalDue.${approvalDueErrorKey(res.status)}`));
                          }} className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50 sm:w-auto"><Icon name="check" className="h-3.5 w-3.5" /> {t("portal.saveDue")}</button>
                          {a.due_date && (
                            <button type="button" disabled={savingDue} onClick={async () => {
                              setSavingDue(true);
                              const res = await fetch(`/api/projects/${id}/approvals/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ due_date: null, reason: editingDueReason.trim() || undefined }) });
                              setSavingDue(false);
                              if (res.ok) { const b = await res.json(); setPortalApprovals((prev) => prev.map((x) => (x.id === a.id ? b.data : x))); setEditingDueId(null); }
                              else setPortalError(c(`approvalDue.${approvalDueErrorKey(res.status)}`));
                            }} className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border bg-white px-3 py-2 text-xs font-medium hover:bg-accent disabled:opacity-50 sm:w-auto">{t("portal.clearDue")}</button>
                          )}
                          <button type="button" onClick={() => setEditingDueId(null)} className="inline-flex w-full items-center justify-center rounded-md px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-accent sm:w-auto">{t("portal.cancelEditDue")}</button>
                        </div>
                      )}
                    </li>
                )}
              />
            </div>
          )}

          {portalTab === "history" && (
            <div className="space-y-2">
              {portalHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("portal.noHistory")}</p>
              ) : (
                <ul className="space-y-3">
                  {portalHistory.map((e: any, i: number) => {
                    const d = e as Record<string, unknown>;
                    const actorName = String((d.actor as { name?: string } | null)?.name ?? (d.author as { name?: string } | null)?.name ?? "");
                    const actorId = Number((d.actor as { id?: number } | null)?.id ?? (d.author as { id?: number } | null)?.id ?? 0);
                    const title = String(d.approval_title ?? "");
                    const number = String(d.invoice_number ?? "");
                    const amount = formatMoney(d.amount as string | number, currency, locale) || String(d.amount ?? "");
                    const decisionRaw = String(d.decision ?? "");
                    const excerpt = String(d.body ?? "").slice(0, 80);
                    const excerptDisplay = String(d.body ?? "").length > 80 ? excerpt + "…" : excerpt;
                    let text = "";
                    switch (String(d.type)) {
                      case "comment":
                        text = d.file_name
                          ? t("portal.historyTypes.fileComment", { actor: actorName, file: String(d.file_name), version: versionLabel(d.file_version_number as number), excerpt: excerptDisplay })
                          : t("portal.historyTypes.comment", { actor: actorName, excerpt: excerptDisplay });
                        break;
                      case "approval_requested":
                        text = t("portal.historyTypes.approval_requested", { title });
                        break;
                      case "approval_responded": {
                        const decLabel = decisionRaw === "approved" ? t("portal.historyDecisionApproved") : t("portal.historyDecisionChanges");
                        text = t("portal.historyTypes.approval_responded", { actor: actorName, decision: decLabel, title });
                        break;
                      }
                      case "invoice_issued":
                        text = t("portal.historyTypes.invoice_issued", { number, amount });
                        break;
                      case "invoice_paid":
                        text = t("portal.historyTypes.invoice_paid", { number, amount });
                        break;
                      case "file_download_locked":
                        text = t("portal.historyTypes.fileDownloadLocked", { actor: actorName, file: String(d.file_name ?? "") });
                        break;
                      case "file_download_unlocked":
                        text = t(
                          d.manual ? "portal.historyTypes.fileDownloadUnlockedManual" : "portal.historyTypes.fileDownloadUnlocked",
                          { actor: actorName, file: String(d.file_name ?? "") },
                        );
                        break;
                      default:
                        text = String(d.type);
                    }
                    return (
                      <li key={i} className="flex gap-3 rounded-xl bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                        <Avatar name={actorName || "?"} seed={actorId} userId={actorId} surface="app" className="h-8 w-8 shrink-0 text-xs" />
                        <div className="min-w-0 flex-1">
                          <p className="text-foreground">{text}</p>
                          <p className="mt-1 text-xs">{new Date(String(d.occurred_at)).toLocaleString(locale)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>
        <section className="rounded-card bg-card p-6 text-card-foreground">
          <ScopeChangesSection
            projectId={id}
            currency={currency}
            variant="client"
            approvals={portalApprovals}
          />
        </section>
        </div>
      )}

      {showFinanceZone && (
        <div id="zone-finance" className="scroll-mt-20 space-y-6">
          {/* Budget reconciliation (read-only, BE-008 / FINANCE_CONTRACT §6),
              gated by projects.finance.view since DEC-047. */}
          {canViewFinance && (
        <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="text-lg font-semibold">{t("detail.budgetReconciliation")}</h2>
              <HelpHint topic="budgetReconciliation" />
            </div>
            <p className="text-xs text-muted-foreground">
              {t("budget.reconciliationHint")}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">{t("fields.budget")}</p>
              <p className="text-sm font-semibold tabular-nums">
                {project.budget != null ? formatMoney(project.budget, currency, locale) : "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("budget.invoiced")}</p>
              <p className="text-sm font-semibold tabular-nums text-blue-700">
                {formatMoney(project.invoiced_total, currency, locale) || "0"}
              </p>
              {Number(project.draft_total || 0) > 0 && (
                <p className="text-xs tabular-nums text-muted-foreground">
                  {t("budget.draft")}: {formatMoney(project.draft_total, currency, locale)}
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("budget.collected")}</p>
              <p className="text-sm font-semibold tabular-nums text-green-700">
                {formatMoney(project.collected_total, currency, locale) || "0"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("budget.remaining")}</p>
              <p className="text-sm font-semibold tabular-nums text-foreground">
                {formatMoney(project.remaining_budget ?? (project.budget != null ? Number(project.budget) - Number(project.invoiced_total || 0) : null), currency, locale) || "—"}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {t("budget.note")}
          </p>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <ScopeChangesSection projectId={id} currency={currency} variant="finance" />
          </div>
        </section>
          )}
          {canViewProfitability && (
            <ProjectProfitabilitySection
              projectId={id}
              variant="money"
              data={profitability}
              loading={profitabilityLoading}
              hasLoaded={profitabilityLoaded}
              error={profitabilityError}
              onRetry={() => setProfitabilityRefresh((n) => n + 1)}
              canUpdateProject={canUpdateProject}
            />
          )}
          {canViewExpenses && (
            <ProjectExpensesSection
              projectId={id}
              baseCurrency={currency}
              canManage={canManageExpenses}
              onChanged={() => setProfitabilityRefresh((n) => n + 1)}
            />
          )}
          {canCreateInvoice && <ProjectUnbilledSection projectId={id} />}
        </div>
      )}

      {/* Member modal */}
      {showMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleAddMember} className="w-full max-w-sm space-y-4 rounded-lg bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">{t("actions.addMember")}</h2>
            {memberError && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {memberError}
              </div>
            )}
            <Select
              value={memberUserId}
              onValueChange={setMemberUserId}
              placeholder={t("selectMember")}
              options={directory
                .filter((u) => !members.some((m) => m.id === u.id))
                .map((u) => ({ value: String(u.id), label: `${u.name} (${u.email})` }))}
              className="w-full"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowMember(false)} className="rounded-md border border-border px-4 py-2 text-sm">
                {t("actions.cancel")}
              </button>
              <button type="submit" disabled={!memberUserId} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
                <Icon name="user-plus" className="h-4 w-4" />
                {t("actions.addMember")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Milestone modal */}
      {showMilestone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveMilestone} className="w-full max-w-lg space-y-4 rounded-lg bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">
              {editingMilestone ? t("actions.edit") : t("actions.addMilestone")}
            </h2>
            {milestoneError && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {milestoneError}
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.name")} <span className="text-red-500" aria-hidden="true">*</span></label>
              <input
                required
                placeholder={t("placeholders.milestoneName")}
                value={milestoneForm.name}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, name: e.target.value })}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.description")}</label>
              <textarea
                placeholder={t("placeholders.milestoneDescription")}
                value={milestoneForm.description}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, description: e.target.value })}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                rows={2}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.dueDate")}</label>
                <input
                  type="date"
                  value={milestoneForm.due_date}
                  onChange={(e) => setMilestoneForm({ ...milestoneForm, due_date: e.target.value })}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.status")}</label>
                <Select
                  value={milestoneForm.status}
                  onValueChange={(v) => setMilestoneForm({ ...milestoneForm, status: v })}
                  options={MILESTONE_STATUSES.map((s) => ({ value: s, label: t(`milestoneStatuses.${s}`) }))}
                  className="w-full"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.manualProgress")}</label>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={milestoneForm.manual_progress_percent}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, manual_progress_percent: e.target.value })}
                placeholder={t("fields.manualProgressPlaceholder")}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
              />
              <p className="text-xs text-muted-foreground">{t("fields.manualProgressHint")}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowMilestone(false)} className="rounded-md border border-border px-4 py-2 text-sm">
                {t("actions.cancel")}
              </button>
              <button type="submit" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
                <Icon name="check" className="h-4 w-4" />
                {t("actions.save")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Task modal */}


      {versionFile && (
        <FileVersionsDialog
          file={versionFile}
          versionsPath={`/api/projects/${id}/files/${versionFile.id}/versions`}
          downloadPath={(fileId) => `/api/projects/${id}/files/${fileId}/download`}
          canUpload={canManagePortalFiles}
          canDeleteVersion={() => canManagePortalFiles}
          deletePath={(fileId) => `/api/projects/${id}/files/${fileId}`}
          variant="workspace"
          surface="staff"
          onUploaded={(next) => {
            setPortalFiles((prev) => replaceCurrentVersion(prev, next as any));
            setVersionFile(next);
          }}
          onDeleted={(current) => {
            setPortalFiles((prev) =>
              current
                ? replaceCurrentVersion(prev, current as any)
                : prev.filter((f) => (f.version_group_id ?? f.id) !== (versionFile.version_group_id ?? versionFile.id)),
            );
            if (current) setVersionFile(current);
          }}
          onClose={() => setVersionFile(null)}
          commentsPathFor={(fileId) => `/api/projects/${id}/files/${fileId}/comments`}
          currentUserId={session?.user.id ?? null}
          canModerateComments={!!session?.user.roles.some((r) => r === "agency_owner" || r === "admin")}
          onCommentsCountChange={(fileId, count) =>
            setPortalFiles((prev) => prev.map((x) => (x.id === fileId ? { ...x, comments_count: count } : x)))
          }
        />
      )}

      {commentsFile && (
        <FileCommentsDialog
          file={commentsFile}
          commentsPath={`/api/projects/${id}/files/${commentsFile.id}/comments`}
          variant="workspace"
          surface="staff"
          currentUserId={session?.user.id ?? null}
          canModerate={!!session?.user.roles.some((r) => r === "agency_owner" || r === "admin")}
          onCountChange={(fileId, count) =>
            setPortalFiles((prev) => prev.map((x) => (x.id === fileId ? { ...x, comments_count: count } : x)))
          }
          onClose={() => setCommentsFile(null)}
        />
      )}

      {showTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleCreateTask} className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-lg bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">{t("actions.addTask")}</h2>
            {taskError && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {taskError}
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.title")} <span className="text-red-500" aria-hidden="true">*</span></label>
              <input
                required
                placeholder={t("placeholders.taskTitle")}
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.description")}</label>
              <textarea
                placeholder={t("placeholders.taskDescription")}
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                rows={3}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.status")}</label>
                <Select
                  value={taskForm.status}
                  onValueChange={(v) => setTaskForm({ ...taskForm, status: v })}
                  options={TASK_STATUSES.map((s) => ({ value: s, label: t(`taskStatuses.${s}`) }))}
                  className="w-full"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.priority")}</label>
                <Select
                  value={taskForm.priority}
                  onValueChange={(v) => setTaskForm({ ...taskForm, priority: v })}
                  options={TASK_PRIORITIES.map((p) => ({ value: p, label: t(`priorities.${p}`) }))}
                  className="w-full"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.assignee")}</label>
                <Select
                  value={taskForm.assignee_id}
                  onValueChange={(v) => setTaskForm({ ...taskForm, assignee_id: v })}
                  options={[
                    { value: "", label: "—" },
                    ...members.map((m) => ({ value: String(m.id), label: m.name })),
                  ]}
                  className="w-full"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.milestone")}</label>
                <Select
                  value={taskForm.milestone_id}
                  onValueChange={(v) => setTaskForm({ ...taskForm, milestone_id: v })}
                  options={[
                    { value: "", label: "—" },
                    ...milestones.map((m) => ({ value: String(m.id), label: m.name })),
                  ]}
                  className="w-full"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.dueDate")}</label>
                <input
                  type="date"
                  value={taskForm.due_date}
                  onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.estimatedHours")}</label>
                <input
                  type="number"
                  min="0"
                  step="0.25"
                  placeholder={t("placeholders.estimatedHours")}
                  value={taskForm.estimated_hours}
                  onChange={(e) => setTaskForm({ ...taskForm, estimated_hours: e.target.value })}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.collaborators")}</label>
              <p className="text-xs text-muted-foreground">{t("task.collaboratorsHint")}</p>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                {members
                  .filter((m) => String(m.id) !== taskForm.assignee_id)
                  .map((m) => (
                    <label key={m.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                      <input
                        type="checkbox"
                        checked={taskForm.collaborator_ids.includes(m.id)}
                        onChange={(e) =>
                          setTaskForm({
                            ...taskForm,
                            collaborator_ids: e.target.checked
                              ? [...taskForm.collaborator_ids, m.id]
                              : taskForm.collaborator_ids.filter((cid) => cid !== m.id),
                          })
                        }
                        className="h-4 w-4 shrink-0"
                      />
                      <Avatar name={m.name} seed={m.id} userId={m.id} surface="app" className="h-6 w-6 shrink-0 text-[10px]" />
                      <span className="min-w-0 truncate">{m.name}</span>
                    </label>
                  ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowTask(false)} className="rounded-md border border-border px-4 py-2 text-sm">
                {t("actions.cancel")}
              </button>
              <button type="submit" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
                <Icon name="plus" className="h-4 w-4" />
                {t("actions.create")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
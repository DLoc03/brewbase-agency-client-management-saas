"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useRouter as useI18nRouter } from "@/i18n/routing";
import { useTranslations, useLocale } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { SkeletonDetailPage } from "@/components/ui/Skeleton";
import { Select } from "@/components/ui/Select";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Avatar } from "@/components/ui/Avatar";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { priorityBadgeClass } from "@/lib/status-colors";
import { TimeEntryDialog } from "@/components/time/TimeEntryDialog";
import { formatMinutes } from "@/lib/time/api";
import {
  getTask,
  updateTask,
  deleteTask,
  listChecklist,
  addChecklistItem,
  updateChecklistItem,
  deleteChecklistItem,
  listComments,
  addComment,
  deleteComment,
  listMembers,
  addTaskCollaborator,
  removeTaskCollaborator,
} from "@/lib/projects/api";
import { collaboratorErrorKey } from "@/lib/projects/collaborators";
import { HelpHint } from "@/components/ui/HelpHint";
import type { Task, TaskStatus, TaskPriority, ChecklistItem, TaskComment } from "@/lib/projects/types";

const TASK_STATUSES: TaskStatus[] = ["todo", "in_progress", "in_review", "done"];
const TASK_PRIORITIES: TaskPriority[] = ["low", "medium", "high", "urgent"];

export default function TaskDetailPage() {
  const params = useParams();
  const projectId = Number(params?.id);
  const taskId = Number(params?.taskId);

  const { session, isLoading } = useAuth();
  const router = useI18nRouter();
  const t = useTranslations("Projects");
  const tt = useTranslations("Time");
  const c = useTranslations("Common");

  const [task, setTask] = useState<Task | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checklistError, setChecklistError] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [members, setMembers] = useState<{ id: number; name: string; email: string }[]>([]);
  const [collaboratorPick, setCollaboratorPick] = useState("");
  const [reassignPick, setReassignPick] = useState("");
  const [keepPrevious, setKeepPrevious] = useState(true);
  const [collaboratorError, setCollaboratorError] = useState<string | null>(null);
  const [newChecklist, setNewChecklist] = useState("");
  const [estimateHours, setEstimateHours] = useState("");
  const [logTimeOpen, setLogTimeOpen] = useState(false);
  const [newComment, setNewComment] = useState("");

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const tk = await getTask(taskId);
      setTask(tk);
      setEstimateHours(tk.estimated_minutes != null ? String(tk.estimated_minutes / 60) : "");
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("errors.loadFailed"));
      setLoading(false);
      return;
    }
    // Secondary data: a 403 (or any failure) here must not turn the
    // whole page into a "Request failed (403)" banner for a viewer.
    try {
      setChecklist(await listChecklist(taskId));
    } catch {
      setChecklist([]);
    }
    try {
      setComments(await listComments(taskId));
    } catch {
      setComments([]);
    }
    try {
      setMembers(await listMembers(projectId));
    } catch {
      setMembers([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (session && taskId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, taskId]);

  const canUpdate = !!session?.user.permissions.includes("tasks.update");
  const canCommentPerm = !!session?.user.permissions.includes("tasks.comments.manage");
  const canAct = task?.can_act !== false;
  // DEC-043: collaborators may comment and log time without can_act.
  const canComment = canCommentPerm && task?.can_comment !== false;
  const canLogTime = canAct || !!task?.is_collaborator;
  const canManageCollaborators = canAct && canUpdate;
  const canDelete = !!session?.user.permissions.includes("tasks.delete");
  const confirmAction = useConfirm();
  const canDeleteComment = (comment: TaskComment) =>
    comment.author?.id === session?.user.id ||
    session?.user.roles.includes("agency_owner") ||
    session?.user.roles.includes("admin");

  const handleStatusChange = async (status: TaskStatus) => {
    try {
      const updated = await updateTask(taskId, { status });
      setTask(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleSaveEstimate = async () => {
    try {
      const updated = await updateTask(taskId, {
        estimated_minutes: estimateHours ? Math.round(Number(estimateHours) * 60) : null,
      });
      setTask(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklist.trim()) return;
    try {
      const item = await addChecklistItem(taskId, newChecklist.trim());
      setChecklist((prev) => [...prev, item]);
      setNewChecklist("");
    } catch (e) {
      setChecklistError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleToggleChecklist = async (item: ChecklistItem) => {
    try {
      const updated = await updateChecklistItem(taskId, item.id, { is_done: !item.is_done });
      setChecklist((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
    } catch (e) {
      setChecklistError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleDeleteChecklist = async (itemId: number) => {
    try {
      await deleteChecklistItem(taskId, itemId);
      setChecklist((prev) => prev.filter((x) => x.id !== itemId));
    } catch (e) {
      setChecklistError(e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      const comment = await addComment(taskId, newComment.trim());
      setComments((prev) => [comment, ...prev]);
      setNewComment("");
    } catch (e) {
      setCommentError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    try {
      await deleteComment(taskId, commentId);
      setComments((prev) => prev.filter((x) => x.id !== commentId));
    } catch (e) {
      setCommentError(e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  const handleAddCollaborator = async () => {
    if (!collaboratorPick) return;
    setCollaboratorError(null);
    try {
      const updated = await addTaskCollaborator(taskId, Number(collaboratorPick));
      setTask(updated);
      setCollaboratorPick("");
    } catch (e) {
      setCollaboratorError(t(collaboratorErrorKey(e)));
    }
  };

  const handleReassign = async () => {
    if (!reassignPick) return;
    setCollaboratorError(null);
    try {
      const updated = await updateTask(taskId, {
        assignee_id: reassignPick === "none" ? null : Number(reassignPick),
        keep_previous_assignee_as_collaborator: keepPrevious,
      });
      setTask(updated);
      setReassignPick("");
    } catch (e) {
      setCollaboratorError(e instanceof Error ? e.message : t("errors.updateFailed"));
    }
  };

  const handleRemoveCollaborator = async (userId: number) => {
    setCollaboratorError(null);
    try {
      const updated = await removeTaskCollaborator(taskId, userId);
      setTask(updated);
    } catch (e) {
      setCollaboratorError(t(collaboratorErrorKey(e)));
    }
  };

  if (isLoading || !session) {
    return (
      <SkeletonDetailPage
        backLink={(
          <button type="button" onClick={() => router.push(`/projects/${projectId}`)} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <Icon name="chevron-left" className="h-4 w-4" />
            {t("actions.back")}
          </button>
        )}
      />
    );
  }

  if (loading || !task) {
    if (forbidden) return <Forbidden />;
    if (!loading && error) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      );
    }
    return (
      <SkeletonDetailPage
        backLink={(
          <button type="button" onClick={() => router.push(`/projects/${projectId}`)} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <Icon name="chevron-left" className="h-4 w-4" />
            {t("actions.back")}
          </button>
        )}
      />
    );
  }

  const handleToggleVisibility = async () => {
    if (!task) return;
    try {
      const updated = await updateTask(task.id, { client_visible: !(task.client_visible !== false) });
      setTask({ ...task, client_visible: updated.client_visible });
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.loadFailed"));
    }
  };

  const handleDeleteTask = async () => {
    if (!task) return;
    if (!(await confirmAction(t("confirmDeleteTask"), { intent: "delete" }))) return;
    try {
      await deleteTask(task.id);
      router.push(`/projects/${projectId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div>
          <button
            type="button"
            onClick={() => router.push(`/projects/${projectId}`)}
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
            {t("actions.back")}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-xl font-semibold tracking-tight">{task.title}</h1>
          <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${task.client_visible !== false ? "bg-slate-100 text-slate-700" : "bg-slate-50 text-slate-400"}`}>
            <Icon name={task.client_visible !== false ? "eye" : "eye-off"} className="h-3 w-3" />
            {task.client_visible !== false ? t("portal.clientVisible") : t("portal.clientHidden")}
          </span>
        </div>
        {!canAct && canLogTime && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLogTimeOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm"
            >
              <Icon name="clock" className="h-4 w-4" />
              {tt("actions.logTime")}
            </button>
          </div>
        )}
        {canAct && (canUpdate || canDelete) && (
          <div className="flex flex-wrap gap-2">
            {canUpdate && (
              <button
                type="button"
                onClick={handleToggleVisibility}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm"
              >
                <Icon name={task.client_visible !== false ? "eye-off" : "eye"} className="h-4 w-4" />
                {task.client_visible !== false ? t("portal.clientHidden") : t("portal.clientVisible")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setLogTimeOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm"
            >
              <Icon name="clock" className="h-4 w-4" />
              {tt("actions.logTime")}
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={handleDeleteTask}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700"
              >
                <Icon name="trash-2" className="h-4 w-4" />
                {t("actions.delete")}
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <h2 className="mb-4 text-lg font-semibold">{t("detail.overview")}</h2>
        {!canAct && (
          <p className="mb-4 text-sm text-muted-foreground">
            {task.is_collaborator ? t("task.collaboratorNote") : t("task.readOnlyNote")}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.status")}</p>
            {canAct && canUpdate ? (
              <Select
                value={task.status}
                onValueChange={(v) => handleStatusChange(v as TaskStatus)}
                options={TASK_STATUSES.map((s) => ({ value: s, label: t(`taskStatuses.${s}`) }))}
                className="mt-1 w-[170px]"
              />
            ) : (
              <p className="font-medium">{t(`taskStatuses.${task.status}`)}</p>
            )}
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.priority")}</p>
            <p className="mt-1">
              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${priorityBadgeClass(task.priority)}`}>
                {t(`priorities.${task.priority}`)}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.assignee")}</p>
            {task.assignee ? (
              <p className="mt-1 flex items-center gap-2 font-medium">
                <Avatar name={task.assignee.name} seed={task.assignee.id} userId={task.assignee.id} surface="app" className="h-7 w-7 shrink-0 text-[10px]" />
                <span className="truncate">{task.assignee.name}</span>
              </p>
            ) : (
              <p className="font-medium">—</p>
            )}
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.dueDate")}</p>
            <p className="font-medium">{task.due_date ? task.due_date.slice(0, 10) : "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.milestone")}</p>
            <p className="font-medium">{task.milestone?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.estimatedHours")}</p>
            {canAct && canUpdate ? (
              <span className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.25"
                  placeholder={t("placeholders.estimatedHours")}
                  value={estimateHours}
                  onChange={(e) => setEstimateHours(e.target.value)}
                  className="w-24 rounded-md border border-border bg-white px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={handleSaveEstimate}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent"
                >
                  <Icon name="check" className="h-4 w-4" />
                  {tt("actions.save")}
                </button>
              </span>
            ) : (
              <p className="font-medium">
                {task.estimated_minutes != null ? formatMinutes(task.estimated_minutes) : "—"}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.logged")}</p>
            <p className="font-medium tabular-nums">
              {formatMinutes(task.logged_minutes ?? 0)}
              {task.estimated_minutes != null
                ? ` / ${formatMinutes(task.estimated_minutes)}`
                : ""}
            </p>
          </div>
        </div>
        {task.description && (
          <div className="mt-4 rounded-md bg-muted/50 p-3">
            <p className="text-sm text-foreground whitespace-pre-wrap">
              {task.description}
            </p>
          </div>
        )}
      </section>

      {/* Collaborators (DEC-043) */}
      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">{t("task.collaborators")}</h2>
          <HelpHint topic="collaborators" />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t("task.collaboratorsHint")}</p>
        {canAct && canUpdate && (
          <div className="mt-4 rounded-lg bg-slate-50 p-4">
            <p className="text-sm font-medium">{t("task.reassign")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("task.reassignHint")}</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <Select
                value={reassignPick}
                onValueChange={setReassignPick}
                options={[
                  { value: "", label: t("task.reassignPick") },
                  ...members
                    .filter((m) => m.id !== task.assignee?.id)
                    .map((m) => ({ value: String(m.id), label: m.name })),
                  ...(task.assignee
                    ? [{ value: "none", label: t("task.reassignUnassign") }]
                    : []),
                ]}
                className="w-full sm:w-[260px]"
              />
              <button
                type="button"
                disabled={!reassignPick}
                onClick={handleReassign}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50 sm:self-start"
              >
                <Icon name="arrow-right" className="h-4 w-4" />
                {t("task.reassign")}
              </button>
            </div>
            {task.assignee && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={keepPrevious}
                  onChange={(e) => setKeepPrevious(e.target.checked)}
                  className="h-4 w-4"
                />
                {t("task.keepPreviousAsCollaborator")}
              </label>
            )}
          </div>
        )}
        {collaboratorError && (
          <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {collaboratorError}
          </div>
        )}
        {(task.collaborators?.length ?? 0) === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t("task.noCollaborators")}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {(task.collaborators ?? []).map((person) => (
              <li key={person.id} className="flex items-center gap-3">
                <Avatar name={person.name} seed={person.id} userId={person.id} surface="app" className="h-8 w-8 shrink-0 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium leading-snug">{person.name}</span>
                  {person.email ? (
                    <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
                  ) : null}
                </span>
                {canManageCollaborators && (
                  <ActionMenu
                    items={[
                      {
                        label: t("task.removeCollaborator"),
                        icon: "trash-2",
                        danger: true,
                        onClick: () => handleRemoveCollaborator(person.id),
                      },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {canManageCollaborators && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select
              value={collaboratorPick}
              onValueChange={setCollaboratorPick}
              options={[
                { value: "", label: t("task.addCollaborator") },
                ...members
                  .filter(
                    (m) =>
                      m.id !== task.assignee?.id &&
                      !(task.collaborators ?? []).some((person) => person.id === m.id),
                  )
                  .map((m) => ({ value: String(m.id), label: m.name })),
              ]}
              className="w-full sm:w-[260px]"
            />
            <button
              type="button"
              disabled={!collaboratorPick}
              onClick={handleAddCollaborator}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50 sm:self-start"
            >
              <Icon name="user-plus" className="h-4 w-4" />
              {t("task.addCollaborator")}
            </button>
          </div>
        )}
      </section>

      {/* Checklist */}
      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <h2 className="mb-4 text-lg font-semibold">{t("task.checklist")}</h2>
        {checklistError && (
          <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {checklistError}
          </div>
        )}
        {canAct && (
          <form onSubmit={handleAddChecklist} className="mb-4 flex min-w-0 gap-2">
            <input
              value={newChecklist}
              onChange={(e) => setNewChecklist(e.target.value)}
              placeholder={t("actions.addChecklist")}
              className="min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent"
            >
              <Icon name="plus" className="h-4 w-4" />
              {t("actions.addChecklist")}
            </button>
          </form>
        )}
        {checklist.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("task.noChecklist")}</p>
        ) : (
          <ul className="space-y-2">
            {checklist.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={item.is_done}
                  disabled={!canAct}
                  onChange={() => handleToggleChecklist(item)}
                  className="h-4 w-4 disabled:opacity-50"
                />
                <span className={item.is_done ? "text-muted-foreground line-through" : ""}>
                  {item.title}
                </span>
                {canAct && canUpdate && (
                  <ActionMenu
                    className="ml-auto"
                    items={[
                      {
                        label: t("actions.delete"),
                        icon: "trash-2",
                        danger: true,
                        onClick: () => handleDeleteChecklist(item.id),
                      },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Comments */}
      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <h2 className="mb-4 text-lg font-semibold">{t("task.comments")}</h2>
        {commentError && (
          <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {commentError}
          </div>
        )}
        {canComment ? (
          <form onSubmit={handleAddComment} className="mb-4 space-y-2">
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              rows={3}
              className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
              placeholder={t("actions.addComment")}
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                <Icon name="send" className="h-4 w-4" />
                {t("actions.addComment")}
              </button>
            </div>
          </form>
        ) : !canAct && !task.is_collaborator ? (
          <p className="mb-4 text-sm text-muted-foreground">{t("task.readOnlyNote")}</p>
        ) : null}
        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("task.noComments")}</p>
        ) : (
          <ul className="space-y-3">
            {comments.map((comment) => (
              <li key={comment.id} className="rounded-md bg-muted/50 p-3">
                <div className="flex items-start gap-3">
                  <Avatar
                    name={comment.author?.name ?? "?"}
                    seed={comment.author?.id ?? comment.id} userId={comment.author?.id} surface="app"
                    className="h-8 w-8 shrink-0 text-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">
                        {comment.author?.name ?? "—"}
                        {comment.created_at ? (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {comment.created_at.slice(0, 10)}
                          </span>
                        ) : null}
                      </p>
                      {canDeleteComment(comment) && (
                        <ActionMenu
                          items={[
                            {
                              label: t("actions.delete"),
                              icon: "trash-2",
                              danger: true,
                              onClick: () => handleDeleteComment(comment.id),
                            },
                          ]}
                        />
                      )}
                    </div>
                    <p className="mt-1 text-sm whitespace-pre-wrap">{comment.body}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {logTimeOpen && (
        <TimeEntryDialog
          entry={null}
          presetProjectId={projectId}
          presetTaskId={taskId}
          projects={[{ id: projectId, name: task.project?.name ?? `#${projectId}` }]}
          onClose={() => setLogTimeOpen(false)}
          onSaved={() => load()}
        />
      )}
    </div>
  );
}
"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";
import {
  canDeleteFileComment,
  canEditFileComment,
  fileCommentErrorKey,
  isEditedFileComment,
  type FileCommentItem,
} from "@/lib/projects/file-comments";
import { versionLabel, type ProjectFileItem } from "@/lib/projects/files";

/**
 * AP-3 (FE-056) comment thread pinned to one concrete file version,
 * shared by Workspace and Portal. Height-limited dialog with
 * internal scroll (PO dialog rule); Portal follows the agency brand
 * with the white-guard variables, Workspace the violet primary.
 * Edit is the author's alone; delete is author or staff moderator.
 */
export function FileCommentsDialog({
  file,
  commentsPath,
  variant,
  surface,
  currentUserId,
  canModerate,
  onCountChange,
  onClose,
}: {
  file: ProjectFileItem;
  /** BFF path of the comments endpoint for this file version. */
  commentsPath: string;
  variant: "workspace" | "portal";
  surface: "staff" | "portal";
  currentUserId: number | null;
  /** Staff Owner/Admin may delete others' comments; Portal false. */
  canModerate: boolean;
  onCountChange: (fileId: number, count: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Common.fileComments");
  const locale = useLocale();
  const [comments, setComments] = useState<FileCommentItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const accentChip =
    variant === "portal"
      ? "bg-[var(--brand-tint)] text-[var(--brand-ink)]"
      : "bg-violet-100 text-violet-700";
  const primaryButton =
    variant === "portal"
      ? "bg-[var(--brand)] text-[var(--brand-on)] hover:bg-[var(--brand-hover)]"
      : "bg-primary text-primary-foreground hover:bg-primary/90";
  const focusRing =
    variant === "portal"
      ? "focus:border-[var(--brand-ink)] focus:ring-[var(--brand-ink)]/30"
      : "focus:border-primary focus:ring-primary/30";

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(commentsPath, { headers: { Accept: "application/json" } });
      expireSessionIfUnauthorized(surface, res.status, commentsPath);
      if (!res.ok) {
        setError(t(fileCommentErrorKey(res.status)));
        return;
      }
      const body = await res.json();
      const list: FileCommentItem[] = Array.isArray(body.data) ? body.data : [];
      setComments(list);
      onCountChange(file.id, list.length);
    } catch {
      setError(t("errors.generic"));
    }
    // onCountChange is a stable-enough parent setter; file.id is fixed per open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commentsPath, file.id, surface, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(commentsPath, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ body }),
      });
      expireSessionIfUnauthorized(surface, res.status, commentsPath);
      if (!res.ok) {
        setError(t(fileCommentErrorKey(res.status)));
        return;
      }
      const created = (await res.json()).data as FileCommentItem;
      setComments((prev) => {
        const next = [...(prev ?? []), created];
        onCountChange(file.id, next.length);
        return next;
      });
      setDraft("");
    } catch {
      setError(t("errors.generic"));
    } finally {
      setSending(false);
    }
  };

  const saveEdit = async (comment: FileCommentItem) => {
    const body = editDraft.trim();
    if (!body || savingId !== null) return;
    setSavingId(comment.id);
    setError(null);
    try {
      const path = `${commentsPath}/${comment.id}`;
      const res = await fetch(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ body }),
      });
      expireSessionIfUnauthorized(surface, res.status, path);
      if (!res.ok) {
        setError(t(fileCommentErrorKey(res.status)));
        return;
      }
      const updated = (await res.json()).data as FileCommentItem;
      setComments((prev) => (prev ?? []).map((c) => (c.id === comment.id ? updated : c)));
      setEditingId(null);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setSavingId(null);
    }
  };

  const deleteComment = async (comment: FileCommentItem) => {
    setDeletingId(comment.id);
    setError(null);
    try {
      const path = `${commentsPath}/${comment.id}`;
      const res = await fetch(path, { method: "DELETE" });
      expireSessionIfUnauthorized(surface, res.status, path);
      if (!res.ok) {
        setError(t(fileCommentErrorKey(res.status)));
        return;
      }
      setConfirmDeleteId(null);
      setComments((prev) => {
        const next = (prev ?? []).filter((c) => c.id !== comment.id);
        onCountChange(file.id, next.length);
        return next;
      });
    } catch {
      setError(t("errors.generic"));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        onClick={(e) => e.stopPropagation()}
        className="scrollbar-thin relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col rounded-2xl bg-white p-6 shadow-soft-lg"
      >
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {t("title")}
              <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${accentChip}`}>
                {versionLabel(file.version_number)}
              </span>
            </h2>
            <p className="truncate text-sm text-muted-foreground" title={file.original_name}>
              {file.original_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => void load()} className="cursor-pointer font-medium underline">
              {t("retry")}
            </button>
          </div>
        )}

        <div className="scrollbar-thin mt-4 min-h-24 flex-1 overflow-y-auto pr-1">
          {comments === null && !error ? (
            <div className="space-y-3" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-start gap-3">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3 w-1/3" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : comments !== null && comments.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="space-y-4">
              {(comments ?? []).map((comment) => {
                const authorName = comment.author?.name ?? t("unknownAuthor");
                const mine = canEditFileComment(comment, currentUserId);
                return (
                  <li key={comment.id} className="flex min-w-0 gap-3 text-sm">
                    <Avatar
                      name={authorName}
                      seed={comment.author?.id ?? comment.id}
                      userId={comment.author?.id}
                      surface={surface === "portal" ? "portal" : "app"}
                      className="h-8 w-8 shrink-0 text-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="truncate font-medium">{authorName}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {new Date(comment.created_at).toLocaleString(locale)}
                          {isEditedFileComment(comment) ? ` · ${t("edited")}` : ""}
                        </span>
                      </p>
                      {editingId === comment.id ? (
                        <div className="mt-2 space-y-2">
                          <textarea
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            rows={3}
                            autoFocus
                            className={`w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 ${focusRing}`}
                            placeholder={t("placeholder")}
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={savingId === comment.id || !editDraft.trim()}
                              onClick={() => void saveEdit(comment)}
                              className={`inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 sm:w-auto ${primaryButton}`}
                            >
                              <Icon name="check" className="h-3.5 w-3.5" />
                              {savingId === comment.id ? t("saving") : t("save")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 sm:w-auto"
                            >
                              {t("cancel")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="mt-1 whitespace-pre-wrap break-words">{comment.body}</p>
                          {(mine || canDeleteFileComment(comment, currentUserId, canModerate)) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              {mine && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(comment.id);
                                    setEditDraft(comment.body);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100"
                                >
                                  <Icon name="pencil" className="h-3.5 w-3.5" />
                                  {t("edit")}
                                </button>
                              )}
                              {canDeleteFileComment(comment, currentUserId, canModerate) &&
                                (confirmDeleteId === comment.id ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={deletingId === comment.id}
                                      onClick={() => void deleteComment(comment)}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
                                    >
                                      {deletingId === comment.id ? t("deleting") : t("deleteConfirm")}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="inline-flex cursor-pointer items-center rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100"
                                    >
                                      {t("cancel")}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(comment.id)}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                                  >
                                    <Icon name="trash-2" className="h-3.5 w-3.5" />
                                    {t("delete")}
                                  </button>
                                ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            className={`w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 ${focusRing}`}
            placeholder={t("placeholder")}
          />
          <div className="flex sm:justify-end">
            <button
              type="button"
              disabled={sending || !draft.trim()}
              onClick={() => void send()}
              className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 sm:w-auto ${primaryButton}`}
            >
              <Icon name="send" className="h-4 w-4" />
              {sending ? t("sending") : t("send")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

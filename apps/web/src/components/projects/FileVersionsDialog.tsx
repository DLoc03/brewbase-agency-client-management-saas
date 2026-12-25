"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { FileCommentsDialog } from "@/components/projects/FileCommentsDialog";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";
import {
  formatFileSize,
  isDownloadBlocked,
  versionErrorKey,
  versionLabel,
  type ProjectFileItem,
} from "@/lib/projects/files";
import { DownloadLockChip } from "@/components/projects/DownloadLockChip";

/**
 * AP-1 (FE-054) version history dialog, shared by Workspace and
 * Portal. Height-limited with internal scroll (PO dialog rule);
 * Portal variant follows the agency brand colour with the white
 * guard variables, Workspace uses the violet primary.
 */
export function FileVersionsDialog({
  file,
  versionsPath,
  downloadPath,
  canUpload,
  canDeleteVersion,
  deletePath,
  variant,
  surface,
  onUploaded,
  onDeleted,
  onClose,
  commentsPathFor,
  currentUserId,
  canModerateComments,
  onCommentsCountChange,
}: {
  file: ProjectFileItem;
  /** BFF path of the versions endpoint for this file. */
  versionsPath: string;
  downloadPath: (fileId: number) => string;
  canUpload: boolean;
  /** FE-059: per-version delete permission (e.g. Portal: own files). */
  canDeleteVersion: (version: ProjectFileItem) => boolean;
  deletePath: (fileId: number) => string;
  variant: "workspace" | "portal";
  surface: "staff" | "portal";
  onUploaded: (next: ProjectFileItem) => void;
  /** Remaining current version after a delete, or null if none left. */
  onDeleted: (current: ProjectFileItem | null) => void;
  onClose: () => void;
  /** AP-3 (FE-056): comments endpoint per version; omit to hide. */
  commentsPathFor?: (fileId: number) => string;
  currentUserId?: number | null;
  canModerateComments?: boolean;
  onCommentsCountChange?: (fileId: number, count: number) => void;
}) {
  const t = useTranslations("Common.fileVersions");
  const dl = useTranslations("Common.downloadLock");
  const locale = useLocale();
  const [versions, setVersions] = useState<ProjectFileItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [commentsVersion, setCommentsVersion] = useState<ProjectFileItem | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(versionsPath, { headers: { Accept: "application/json" } });
      expireSessionIfUnauthorized(surface, res.status, versionsPath);
      if (!res.ok) {
        setError(t(versionErrorKey(res.status)));
        return;
      }
      const body = await res.json();
      setVersions(Array.isArray(body.data) ? body.data : []);
    } catch {
      setError(t("errors.generic"));
    }
  }, [surface, t, versionsPath]);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = async (picked: File) => {
    setUploading(true);
    setError(null);
    const fd = new FormData();
    fd.append("file", picked);
    try {
      const res = await fetch(versionsPath, { method: "POST", body: fd });
      expireSessionIfUnauthorized(surface, res.status, versionsPath);
      if (!res.ok) {
        setError(t(versionErrorKey(res.status)));
        return;
      }
      const body = await res.json();
      onUploaded(body.data as ProjectFileItem);
      await load();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setUploading(false);
    }
  };

  const deleteVersion = async (version: ProjectFileItem) => {
    setDeletingId(version.id);
    setError(null);
    try {
      const res = await fetch(deletePath(version.id), { method: "DELETE" });
      expireSessionIfUnauthorized(surface, res.status, deletePath(version.id));
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        // FE-059: a version pinned to an approval request is blocked
        // by the backend — say so plainly, never a raw code.
        setError(
          body?.error?.code === "FILE_VERSION_IN_APPROVAL"
            ? t("errors.inApproval")
            : t(versionErrorKey(res.status)),
        );
        return;
      }
      setConfirmDeleteId(null);
      const remaining = (versions ?? []).filter((v) => v.id !== version.id);
      setVersions(remaining);
      onDeleted(remaining[0] ?? null);
      if (remaining.length === 0) onClose();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setDeletingId(null);
    }
  };

  const accentChip =
    variant === "portal"
      ? "bg-[var(--brand-tint)] text-[var(--brand-ink)]"
      : "bg-violet-100 text-violet-700";
  const primaryButton =
    variant === "portal"
      ? "bg-[var(--brand)] text-[var(--brand-on)] hover:bg-[var(--brand-hover)]"
      : "bg-primary text-primary-foreground hover:bg-primary/90";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("history")}
        onClick={(e) => e.stopPropagation()}
        className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg"
      >
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{t("history")}</h2>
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
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => void load()} className="cursor-pointer font-medium underline">
              {t("retry")}
            </button>
          </div>
        )}

        {versions === null && !error ? (
          <div className="space-y-3" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : versions !== null && versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noVersions")}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(versions ?? []).map((v) => (
              <li key={v.id} className="flex min-w-0 items-center gap-3 py-3 text-sm">
                <span
                  className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${accentChip}`}
                >
                  {versionLabel(v.version_number)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate font-medium" title={v.original_name}>
                      {v.original_name}
                    </span>
                    {v.is_current_version && (
                      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        {t("current")}
                      </span>
                    )}
                    <DownloadLockChip file={v} surface={variant === "portal" ? "portal" : "app"} />
                  </p>
                  <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {v.uploaded_by && (
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Avatar name={v.uploaded_by.name} seed={v.uploaded_by.id} userId={v.uploaded_by.id} surface={surface === "portal" ? "portal" : "app"} className="h-5 w-5 shrink-0 text-[9px]" />
                        <span className="truncate font-medium text-foreground">{v.uploaded_by.name}</span>
                      </span>
                    )}
                    <span className="shrink-0">
                      {new Date(String(v.created_at)).toLocaleString(locale)} · {formatFileSize(v.size_bytes, locale)}
                    </span>
                  </p>
                </div>
                {canDeleteVersion(v) &&
                  (confirmDeleteId === v.id ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={deletingId === v.id}
                        onClick={() => void deleteVersion(v)}
                        className="cursor-pointer rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
                      >
                        {deletingId === v.id ? t("deleting") : t("deleteConfirm")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100"
                      >
                        {t("cancel")}
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(v.id)}
                      aria-label={`${t("deleteVersion")} ${versionLabel(v.version_number)}`}
                      title={t("deleteVersion")}
                      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                    >
                      <Icon name="trash-2" className="h-5 w-5" />
                    </button>
                  ))}
                {commentsPathFor && (
                  <button
                    type="button"
                    onClick={() => setCommentsVersion(v)}
                    aria-label={`${t("comments")} ${versionLabel(v.version_number)}`}
                    title={t("comments")}
                    className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Icon name="message-circle" className="h-5 w-5" />
                    {(v.comments_count ?? 0) > 0 && (
                      <span className={`absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-4 ${accentChip}`}>
                        {v.comments_count}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  disabled={variant === "portal" && isDownloadBlocked(v)}
                  onClick={() => {
                    window.location.href = downloadPath(v.id);
                  }}
                  aria-label={`${t("download")} ${versionLabel(v.version_number)}`}
                  title={
                    variant === "portal" && isDownloadBlocked(v)
                      ? dl("lockedHint")
                      : undefined
                  }
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    variant === "portal" && isDownloadBlocked(v)
                      ? "cursor-not-allowed text-slate-300"
                      : "cursor-pointer text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                  }`}
                >
                  <Icon
                    name={variant === "portal" && isDownloadBlocked(v) ? "lock" : "download"}
                    className="h-5 w-5"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}

        {canUpload && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const picked = e.dataTransfer.files?.[0];
              if (picked && !uploading) void upload(picked);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
              dragging ? "border-primary bg-primary/5" : "border-border bg-muted/30"
            }`}
          >
            <p className="text-sm text-muted-foreground">{t("uploadHint")}</p>
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className={`mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 sm:w-auto ${primaryButton}`}
            >
              <Icon name="upload" className="h-4 w-4" />
              {uploading ? t("uploading") : t("uploadNewVersion")}
            </button>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) void upload(picked);
                e.target.value = "";
              }}
            />
          </div>
        )}
      </div>
      {commentsVersion && commentsPathFor && (
        <FileCommentsDialog
          file={commentsVersion}
          commentsPath={commentsPathFor(commentsVersion.id)}
          variant={variant}
          surface={surface}
          currentUserId={currentUserId ?? null}
          canModerate={canModerateComments ?? false}
          onCountChange={(fileId, count) => {
            setVersions((prev) => (prev ?? []).map((v) => (v.id === fileId ? { ...v, comments_count: count } : v)));
            onCommentsCountChange?.(fileId, count);
          }}
          onClose={() => setCommentsVersion(null)}
        />
      )}
    </div>
  );
}

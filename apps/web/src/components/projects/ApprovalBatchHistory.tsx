"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  approvalBatchDisplayName,
  formatDueDate,
} from "@/lib/projects/approvals";

/**
 * Lat 5 (BI-105): delivery-batch chip + due-date history for one
 * approval request, shared by the staff project detail and the
 * client Portal. Legacy requests (sent before history/batches
 * existed) say so plainly instead of showing an invented original
 * deadline or batch.
 */
export interface ApprovalBatchHistoryData {
  original_due_date?: string | null;
  history_tracked?: boolean;
  extension_count?: number;
  due_date_changes?: Array<{
    id: number;
    old_due_date: string | null;
    new_due_date: string | null;
    reason: string | null;
    is_extension: boolean;
    changed_by: { id: number; name: string } | null;
    created_at: string | null;
  }>;
  delivery_batch?: {
    id: number;
    title: string | null;
    status: "pending" | "changes_requested" | "completed";
    requests_count: number | null;
    created_at: string | null;
  } | null;
}

const batchStatusClass: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700",
  changes_requested: "bg-amber-100 text-amber-800",
  completed: "bg-emerald-100 text-emerald-800",
};

export function ApprovalBatchHistory({
  approval,
  className = "",
  hideBatchChip = false,
  timeZone,
}: {
  approval: ApprovalBatchHistoryData;
  className?: string;
  /** FIX-096: grouped lists already name the batch in the group
   *  header, so the per-item chip would only repeat it. */
  hideBatchChip?: boolean;
  timeZone?: string | null;
}) {
  const t = useTranslations("Projects");
  const c = useTranslations("Common");
  const locale = useLocale();
  const fmtDate = (date: string | null | undefined) =>
    date
      ? new Date(`${date}T00:00:00`).toLocaleDateString(locale, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : t("portal.dueNoDate");

  const batch = approval.delivery_batch ?? null;
  const changes = approval.due_date_changes ?? [];
  const tracked = approval.history_tracked === true;

  return (
    <div className={`space-y-1 text-xs text-muted-foreground ${className}`}>
      <p className="flex flex-wrap items-center gap-2">
        {batch && !hideBatchChip ? (
          <span
            className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 font-medium ${batchStatusClass[batch.status] ?? batchStatusClass.pending}`}
          >
            {/* FIX-096: untitled (automatic) batches read as
                "automatic batch · sent date", never the DB id. */}
            {approvalBatchDisplayName(
              batch,
              {
                autoWithDate: (date) => c("approvalList.batchAuto", { date }),
                auto: c("approvalList.batchAutoNoDate"),
              },
              (dateOnly) => formatDueDate(dateOnly, locale),
              timeZone,
            )}{" "}
            · {t(`portal.batchStatuses.${batch.status}`)}
          </span>
        ) : null}
        {tracked && approval.original_due_date ? (
          <span className="tabular-nums">
            {t("portal.originalDue", { date: fmtDate(approval.original_due_date) })}
          </span>
        ) : null}
        {(approval.extension_count ?? 0) > 0 ? (
          <span>{t("portal.extensionsCount", { count: approval.extension_count ?? 0 })}</span>
        ) : null}
        {!tracked ? <span>{t("portal.historyNotMeasurable")}</span> : null}
      </p>
      {changes.length > 0 ? (
        <details>
          <summary className="cursor-pointer font-medium hover:underline">
            {t("portal.dueHistory")} ({changes.length})
          </summary>
          <ul className="mt-1 space-y-0.5">
            {changes.map((change) => (
              <li key={change.id} className="tabular-nums">
                {t("portal.dueChange", {
                  old: fmtDate(change.old_due_date),
                  new: fmtDate(change.new_due_date),
                })}
                {change.changed_by
                  ? ` · ${t("portal.dueChangeBy", { name: change.changed_by.name })}`
                  : ""}
                {change.reason ? ` · ${change.reason}` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

import type { NotificationItem } from "@/lib/notifications/types";

export type NotificationTranslate = (
  key: string,
  values?: Record<string, string>,
) => string;

function safeTaskStatus(tp: NotificationTranslate, key: string): string {
  try {
    return tp(`taskStatuses.${key}`);
  } catch {
    return key;
  }
}

function safeFinanceStatus(tf: NotificationTranslate, key: string): string {
  try {
    return tf(`statuses.${key}`);
  } catch {
    return key;
  }
}

export function buildNotificationContent(
  n: NotificationItem,
  t: NotificationTranslate,
  tp: NotificationTranslate,
  tf: NotificationTranslate,
): string {
  const d = (n.data || {}) as Record<string, unknown>;
  const actor = String(d.actor_name ?? "");
  const task = String(d.task_title ?? "");
  const invoice = String(d.invoice_number ?? "");
  const milestone = String(d.milestone_name ?? d.milestone_title ?? "");
  const lead = String(d.lead_name ?? "");
  const from = d.from_status
    ? safeTaskStatus(tp, String(d.from_status))
    : String(d.from_status ?? "");
  const to = d.to_status
    ? safeTaskStatus(tp, String(d.to_status))
    : String(d.to_status ?? "");
  const status = d.to_status
    ? safeFinanceStatus(tf, String(d.to_status))
    : String(d.to_status ?? "");
  switch (n.type) {
    case "task.assigned":
      return t("types.task_assigned", { actor, task });
    case "task.reassigned":
      return d.new_assignee_name
        ? t("types.task_reassigned", {
            actor,
            task,
            assignee: String(d.new_assignee_name),
          })
        : t("types.task_reassigned_unassigned", { actor, task });
    case "task.collaborator_added":
      return t("types.task_collaborator_added", { actor, task });
    case "task.status_changed":
      return t("types.task_status_changed", { actor, task, from, to });
    case "task.commented":
      return t("types.task_commented", { actor, task });
    case "invoice.status_changed":
      return t("types.invoice_status_changed", { invoice, status });
    case "reminder.task_due":
      return t("types.reminder_task_due", { task });
    case "reminder.task_overdue":
      return t("types.reminder_task_overdue", { task });
    case "reminder.milestone_due":
      return t("types.reminder_milestone_due", { milestone });
    case "reminder.milestone_overdue":
      return t("types.reminder_milestone_overdue", { milestone });
    case "reminder.lead_followup":
      return t("types.reminder_lead_followup", { lead });
    case "reminder.invoice_overdue":
      return t("types.reminder_invoice_overdue", { invoice });
    case "reminder.approval_due":
      return t("types.reminder_approval_due", {
        approval: String(d.approval_title ?? ""),
        project: String(d.project_name ?? ""),
      });
    case "reminder.approval_overdue":
      return t("types.reminder_approval_overdue", {
        approval: String(d.approval_title ?? ""),
        project: String(d.project_name ?? ""),
      });
    case "portal.comment":
      // AP-3: a comment pinned to a file version names the file,
      // its version and the project; the plain project thread
      // keeps the generic copy.
      if (d.file_name) {
        return t("types.portal_file_comment", {
          actor,
          file: String(d.file_name),
          version: String(d.file_version_number ?? 1),
          project: String(d.project_name ?? ""),
        });
      }
      return t("types.portal_comment", {
        actor,
        project: String(d.project_name ?? ""),
      });
    case "portal.approval_response":
      return t("types.portal_approval_response", {
        actor: String((n.data || {}).actor_name ?? ""),
        project: String((n.data || {}).project_name ?? ""),
        approval: String((n.data || {}).approval_title ?? ""),
        decision: String((n.data || {}).decision ?? ""),
      });
    case "portal.scope_change_response":
      return t("types.portal_scope_change_response", {
        actor: String((n.data || {}).actor_name ?? ""),
        project: String((n.data || {}).project_name ?? ""),
        title: String((n.data || {}).scope_change_title ?? ""),
      });
    default:
      return n.type;
  }
}

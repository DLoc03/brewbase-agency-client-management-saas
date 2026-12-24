"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Select } from "@/components/ui/Select";
import {
  createTimeEntry,
  formatMinutes,
  listInternalActivities,
  updateTimeEntry,
} from "@/lib/time/api";
import type {
  InternalActivityCatalogue,
  TimeEntry,
  TimeEntryType,
} from "@/lib/time/types";
import { listTasks } from "@/lib/projects/api";
import type { Task } from "@/lib/projects/types";
import { listClients } from "@/lib/clients/api";
import { listLeads } from "@/lib/leads/api";

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultInterval(): { start: string; end: string } {
  const end = new Date();
  end.setSeconds(0, 0);
  const start = new Date(end.getTime() - 60 * 60 * 1000);
  return { start: toLocalInput(start.toISOString()), end: toLocalInput(end.toISOString()) };
}

/**
 * Log/edit manual time. Lat 2 (BI-102): two shapes — project time
 * (project/task/billable) and internal time (activity, optional
 * client/lead link, never billable, no project). Correcting
 * someone else's internal entry (Owner/Admin) requires a reason.
 */
export function TimeEntryDialog({
  entry,
  presetProjectId,
  presetTaskId,
  projects,
  currentUserId,
  onClose,
  onSaved,
}: {
  entry: TimeEntry | null;
  presetProjectId?: number;
  presetTaskId?: number;
  projects: { id: number; name: string }[];
  currentUserId?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("Time");
  const [entryType, setEntryType] = useState<TimeEntryType>("project");
  const [projectId, setProjectId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activity, setActivity] = useState("");
  const [catalogue, setCatalogue] = useState<InternalActivityCatalogue | null>(null);
  const [clientId, setClientId] = useState("");
  const [leadId, setLeadId] = useState("");
  const [clients, setClients] = useState<{ id: number; name: string }[]>([]);
  const [leads, setLeads] = useState<{ id: number; name: string }[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [billable, setBillable] = useState(true);
  const [note, setNote] = useState("");
  const [editReason, setEditReason] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const internal = entryType === "internal";
  const needsEditReason =
    !!entry &&
    entry.entry_type === "internal" &&
    currentUserId !== undefined &&
    entry.member?.id !== currentUserId;
  // Logging from a task stays project time.
  const lockProjectMode = !!presetTaskId && !entry;

  useEffect(() => {
    if (entry) {
      setEntryType(entry.entry_type);
      setProjectId(entry.project ? String(entry.project.id) : "");
      setTaskId(entry.task ? String(entry.task.id) : "");
      setActivity(
        entry.internal_activity_category
          ? `custom:${entry.internal_activity_category.id}`
          : entry.internal_activity_key
            ? `key:${entry.internal_activity_key}`
            : ""
      );
      setClientId(entry.client ? String(entry.client.id) : "");
      setLeadId(entry.lead ? String(entry.lead.id) : "");
      setStart(toLocalInput(entry.started_at));
      setEnd(toLocalInput(entry.ended_at));
      setBillable(entry.billable);
      setNote(entry.note ?? "");
    } else {
      const d = defaultInterval();
      setEntryType("project");
      setProjectId(presetProjectId ? String(presetProjectId) : "");
      setTaskId(presetTaskId ? String(presetTaskId) : "");
      setActivity("");
      setClientId("");
      setLeadId("");
      setStart(d.start);
      setEnd(d.end);
      setBillable(true);
      setNote("");
    }
    setEditReason("");
    setFieldError(null);
    setFormError(null);
  }, [entry, presetProjectId, presetTaskId]);

  useEffect(() => {
    if (!projectId || internal) {
      setTasks([]);
      return;
    }
    let cancelled = false;
    listTasks(Number(projectId))
      .then((rows) => {
        if (!cancelled) setTasks(rows);
      })
      .catch(() => {
        if (!cancelled) setTasks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, internal]);

  // Catalogue + optional client/lead pickers load lazily for
  // internal time; roles without clients/leads access simply get
  // empty optional pickers (the API still validates the link).
  useEffect(() => {
    if (!internal) return;
    let cancelled = false;
    listInternalActivities()
      .then((data) => {
        if (!cancelled) setCatalogue(data);
      })
      .catch(() => {
        if (!cancelled) setCatalogue(null);
      });
    listClients({ per_page: 100 })
      .then((rows) => {
        if (!cancelled) setClients(rows.map((c) => ({ id: c.id, name: c.name })));
      })
      .catch(() => {
        if (!cancelled) setClients([]);
      });
    listLeads({ per_page: 100 })
      .then((rows) => {
        if (!cancelled)
          setLeads(
            rows.map((l) => ({
              id: l.id,
              name: l.company_name ? `${l.name} · ${l.company_name}` : l.name,
            }))
          );
      })
      .catch(() => {
        if (!cancelled) setLeads([]);
      });
    return () => {
      cancelled = true;
    };
  }, [internal]);

  const durationMinutes =
    start && end ? Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setFormError(null);
    if (!internal && !projectId) {
      setFieldError(t("errors.projectRequired"));
      return;
    }
    if (internal && !activity) {
      setFieldError(t("errors.activityRequired"));
      return;
    }
    if (!start || !end || durationMinutes <= 0 || durationMinutes > 24 * 60) {
      setFieldError(t("errors.intervalInvalid"));
      return;
    }
    if (needsEditReason && !editReason.trim()) {
      setFieldError(t("errors.editReasonRequired"));
      return;
    }
    const payload = {
      entry_type: entryType,
      project_id: internal ? null : Number(projectId),
      task_id: internal ? null : taskId ? Number(taskId) : null,
      internal_activity_key: internal && activity.startsWith("key:")
        ? activity.slice(4)
        : null,
      internal_activity_category_id:
        internal && activity.startsWith("custom:")
          ? Number(activity.slice(7))
          : null,
      client_id: internal && clientId ? Number(clientId) : null,
      lead_id: internal && leadId ? Number(leadId) : null,
      started_at: new Date(start).toISOString(),
      ended_at: new Date(end).toISOString(),
      billable: internal ? false : billable,
      note: note.trim() || null,
      ...(needsEditReason ? { edit_reason: editReason.trim() } : {}),
    };
    setSaving(true);
    try {
      if (entry) await updateTimeEntry(entry.id, payload);
      else await createTimeEntry(payload);
      onSaved();
      onClose();
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "TIME_ENTRY_BILLED_LOCKED") setFormError(t("errors.billedLocked"));
      else if (code === "TIME_ENTRY_EDIT_REASON_REQUIRED")
        setFormError(t("errors.editReasonRequired"));
      else if (code === "CROSS_TENANT_REFERENCE") setFormError(t("errors.crossTenant"));
      else if (code === "FORBIDDEN") setFormError(t("errors.forbiddenOther"));
      else setFormError(err instanceof Error ? err.message : t("errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full rounded-md border border-border bg-white px-3 py-2 text-sm";
  const modeButton = (mode: TimeEntryType, label: string, icon: string) => (
    <button
      type="button"
      onClick={() => setEntryType(mode)}
      aria-pressed={entryType === mode}
      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
        entryType === mode
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-accent"
      }`}
    >
      <Icon name={icon} className="h-4 w-4" />
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg"
      >
        <h2 className="text-lg font-semibold">
          {entry ? t("dialog.editTitle") : t("dialog.createTitle")}
        </h2>
        {formError && (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
        )}
        {entry?.edited_at && entry.original_duration_minutes !== null && (
          <p className="text-xs text-muted-foreground">
            {t("dialog.editedTrace", {
              duration: formatMinutes(entry.original_duration_minutes),
              when: new Date(entry.edited_at).toLocaleString(),
            })}
            {entry.edit_reason ? ` · ${entry.edit_reason}` : ""}
          </p>
        )}
        {!lockProjectMode && (
          <div className="flex gap-1 rounded-lg bg-muted/50 p-1">
            {modeButton("project", t("dialog.modeProject"), "folder-kanban")}
            {modeButton("internal", t("dialog.modeInternal"), "building-2")}
          </div>
        )}
        {internal ? (
          <>
            <p className="text-sm text-muted-foreground">{t("dialog.internalNote")}</p>
            <div className="space-y-2">
              <label className="text-sm font-medium">
                {t("fields.activity")} <span className="text-red-500" aria-hidden="true">*</span>
              </label>
              <Select
                value={activity}
                onValueChange={setActivity}
                options={[
                  // Keep the entry's current custom category selectable
                  // with its real name even when it was deactivated (and
                  // so is absent from the active catalogue) — otherwise
                  // the Select falls back to showing the raw value.
                  ...(entry?.internal_activity_category &&
                  !(catalogue?.custom ?? []).some(
                    (c) => c.id === entry.internal_activity_category!.id
                  )
                    ? [
                        {
                          value: `custom:${entry.internal_activity_category.id}`,
                          label: entry.internal_activity_category.name,
                        },
                      ]
                    : []),
                  ...(catalogue?.standard ?? []).map((key) => ({
                    value: `key:${key}`,
                    label: t(`internalActivities.${key}`),
                  })),
                  ...(catalogue?.custom ?? []).map((c) => ({
                    value: `custom:${c.id}`,
                    label: c.name,
                  })),
                ]}
                placeholder={t("placeholders.activity")}
                className="w-full"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.client")}</label>
                <Select
                  value={clientId}
                  onValueChange={setClientId}
                  options={[
                    { value: "", label: t("placeholders.noClient") },
                    ...clients.map((c) => ({ value: String(c.id), label: c.name })),
                  ]}
                  placeholder={t("placeholders.noClient")}
                  className="w-full"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.lead")}</label>
                <Select
                  value={leadId}
                  onValueChange={setLeadId}
                  options={[
                    { value: "", label: t("placeholders.noLead") },
                    ...leads.map((l) => ({ value: String(l.id), label: l.name })),
                  ]}
                  placeholder={t("placeholders.noLead")}
                  className="w-full"
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-2">
              <label className="text-sm font-medium">
                {t("fields.project")} <span className="text-red-500" aria-hidden="true">*</span>
              </label>
              <Select
                value={projectId}
                onValueChange={(v) => {
                  setProjectId(v);
                  setTaskId("");
                }}
                options={projects.map((p) => ({ value: String(p.id), label: p.name }))}
                placeholder={t("placeholders.project")}
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.task")}</label>
              <Select
                value={taskId}
                onValueChange={setTaskId}
                options={[
                  { value: "", label: t("placeholders.task") },
                  ...tasks.map((task) => ({ value: String(task.id), label: task.title })),
                ]}
                placeholder={t("placeholders.task")}
                disabled={!projectId}
                className="w-full"
              />
            </div>
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t("fields.startedAt")} <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t("fields.endedAt")} <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
        {durationMinutes > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("fields.duration")}:{" "}
            <span className="font-semibold text-foreground">{formatMinutes(durationMinutes)}</span>
          </p>
        )}
        {fieldError && <p className="text-sm text-red-700">{fieldError}</p>}
        {!internal && (
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={billable}
              onChange={(e) => setBillable(e.target.checked)}
              className="h-4 w-4"
            />
            {t("fields.billable")}
          </label>
        )}
        <div className="space-y-2">
          <label className="text-sm font-medium">{t("fields.note")}</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("placeholders.note")}
            rows={3}
            maxLength={1000}
            className={inputCls}
          />
        </div>
        {needsEditReason && (
          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t("fields.editReason")} <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder={t("placeholders.editReason")}
              maxLength={500}
              className={inputCls}
            />
            <p className="text-xs text-muted-foreground">{t("dialog.editReasonNote")}</p>
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex w-full items-center justify-center rounded-md border border-border px-4 py-2 text-sm sm:w-auto"
          >
            {t("actions.cancel")}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50 sm:w-auto"
          >
            <Icon name="clock" className="h-4 w-4" />
            {t("actions.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

"use client";

/**
 * Khoi B (FIX-097, DEC-048): scope-change block on Project
 * Detail. Three placements share one endpoint:
 * - client zone: the full record list, actionable first, with
 *   create/edit/send/cancel/internal/off-Portal actions;
 * - hours zone: original + agreed = current reconciliation;
 * - finance zone: budget reconciliation behind the money gate.
 * Only agreed records count into official figures; drafts and
 * pending proposals stay apart. Nothing here rewrites the
 * project's budget, estimate or due date. Static heading and
 * description render immediately; the skeleton covers data only.
 */

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { formatMoney } from "@/lib/currency";
import {
  apiErrorCode,
  formatDeltaDays,
  formatDeltaHours,
  minutesToHoursInput,
  parseHoursInput,
  sortScopeChanges,
  validationFieldOf,
  type ScopeChange,
  type ScopeChangeHistoryEntry,
  type ScopeChangeListPayload,
} from "@/lib/projects/scope-changes";

export interface ScopeChangeApprovalOption {
  id: number;
  title?: string | null;
  status: string;
}

const STATUS_CHIP: Record<ScopeChange["status"], string> = {
  draft: "bg-slate-100 text-slate-700",
  pending_client: "bg-amber-100 text-amber-800",
  agreed: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  cancelled: "bg-slate-100 text-slate-500",
};

const KIND_CHIP: Record<string, string> = {
  portal: "bg-emerald-50 text-emerald-700",
  off_portal: "bg-sky-50 text-sky-700",
  internal: "bg-[#7B61FF]/10 text-[#5B3DF0]",
};

function hoursLabel(minutes: number | null): string | null {
  if (minutes === null) return null;
  const hours = minutes / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}h`;
}

interface FormState {
  id: number | null;
  supersedesId: number | null;
  title: string;
  description: string;
  origin: "client" | "agency";
  reason: string;
  internalNote: string;
  hours: string;
  budget: string;
  dueDays: string;
  newDueDate: string;
  approvalId: string;
}

const EMPTY_FORM: FormState = {
  id: null,
  supersedesId: null,
  title: "",
  description: "",
  origin: "agency",
  reason: "",
  internalNote: "",
  hours: "",
  budget: "",
  dueDays: "",
  newDueDate: "",
  approvalId: "",
};

export function ScopeChangesSection({
  projectId,
  currency,
  variant,
  approvals = [],
}: {
  projectId: string | number;
  currency: string;
  variant: "client" | "hours" | "finance";
  approvals?: ScopeChangeApprovalOption[];
}) {
  const t = useTranslations("Projects.scopeChanges");
  const locale = useLocale();
  const [payload, setPayload] = useState<ScopeChangeListPayload | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | "form" | null>(null);
  const [actionPanel, setActionPanel] = useState<{
    id: number;
    kind: "cancel" | "internal" | "off_portal";
    note: string;
    error: string | null;
  } | null>(null);
  const [history, setHistory] = useState<Record<number, ScopeChangeHistoryEntry[] | null>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/scope-changes`, {
        headers: { Accept: "application/json" },
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.data) {
        setLoadError(true);
        return;
      }
      setLoadError(false);
      setPayload(body.data as ScopeChangeListPayload);
    } catch {
      setLoadError(true);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = payload ? sortScopeChanges(payload.scope_changes) : [];
  const totals = payload?.totals ?? null;
  const canManage = payload?.can_manage ?? false;
  const canConfirm = payload?.can_confirm ?? false;
  const seesMoney = payload?.sees_money ?? false;

  const impactParts = (item: ScopeChange): string[] => {
    const parts: string[] = [];
    const hours = formatDeltaHours(item.estimated_minutes_delta);
    if (hours !== null) parts.push(t("impact.hours", { value: hours }));
    if (item.budget_delta !== null && item.budget_delta !== undefined) {
      const budgetDelta = Number(item.budget_delta);
      const sign = budgetDelta > 0 ? "+" : budgetDelta < 0 ? "−" : "";
      parts.push(
        t("impact.budget", {
          value: `${sign}${formatMoney(Math.abs(budgetDelta), currency, locale)}`,
        }),
      );
    }
    const days = formatDeltaDays(item.due_date_delta_days);
    if (days !== null) parts.push(t("impact.dueDays", { value: days }));
    if (item.new_due_date) {
      parts.push(
        t("impact.newDue", {
          date: new Date(`${item.new_due_date}T00:00:00`).toLocaleDateString(locale),
        }),
      );
    }
    return parts;
  };

  const openCreate = (supersedes?: ScopeChange) => {
    setForm({
      ...EMPTY_FORM,
      supersedesId: supersedes?.id ?? null,
      title: supersedes?.title ?? "",
      description: supersedes?.description ?? "",
      origin: supersedes?.origin ?? "agency",
    });
    setFieldErrors({});
    setFormError(null);
  };

  const openEdit = (item: ScopeChange) => {
    setForm({
      id: item.id,
      supersedesId: item.supersedes_id,
      title: item.title,
      description: item.description ?? "",
      origin: item.origin,
      reason: item.reason ?? "",
      internalNote: item.internal_note ?? "",
      hours: minutesToHoursInput(item.estimated_minutes_delta),
      budget:
        item.budget_delta === null || item.budget_delta === undefined
          ? ""
          : String(item.budget_delta),
      dueDays:
        item.due_date_delta_days === null ? "" : String(item.due_date_delta_days),
      newDueDate: item.new_due_date ?? "",
      approvalId: item.approval_request_id ? String(item.approval_request_id) : "",
    });
    setFieldErrors({});
    setFormError(null);
  };

  const submitForm = async () => {
    if (!form) return;
    const errors: Record<string, string> = {};
    if (!form.title.trim()) errors.title = t("errors.titleRequired");
    const minutes = parseHoursInput(form.hours);
    if (minutes === undefined) errors.hours = t("errors.hoursInvalid");
    let budget: number | null = null;
    if (seesMoney && form.budget.trim() !== "") {
      budget = Number(form.budget.replace(",", "."));
      if (!Number.isFinite(budget)) errors.budget = t("errors.budgetInvalid");
    }
    let dueDays: number | null = null;
    if (form.dueDays.trim() !== "") {
      dueDays = Number(form.dueDays);
      if (!Number.isInteger(dueDays)) errors.dueDays = t("errors.dueDaysInvalid");
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const body: Record<string, unknown> = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      origin: form.origin,
      reason: form.reason.trim() || null,
      internal_note: form.internalNote.trim() || null,
      estimated_minutes_delta: minutes ?? null,
      due_date_delta_days: dueDays,
      new_due_date: form.newDueDate || null,
      approval_request_id: form.approvalId ? Number(form.approvalId) : null,
    };
    if (seesMoney) body.budget_delta = budget;
    if (form.id === null && form.supersedesId !== null) {
      body.supersedes_id = form.supersedesId;
    }

    setBusyId("form");
    setFormError(null);
    try {
      const res = await fetch(
        form.id === null
          ? `/api/projects/${projectId}/scope-changes`
          : `/api/projects/${projectId}/scope-changes/${form.id}`,
        {
          method: form.id === null ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const responseBody = await res.json().catch(() => null);
      if (!res.ok) {
        const field = validationFieldOf(responseBody);
        const code = apiErrorCode(responseBody);
        const fieldMap: Record<string, [string, string]> = {
          title: ["title", t("errors.titleRequired")],
          estimated_minutes_delta: ["hours", t("errors.hoursInvalid")],
          budget_delta: ["budget", t("errors.budgetInvalid")],
          due_date_delta_days: ["dueDays", t("errors.dueDaysInvalid")],
        };
        if (field && fieldMap[field]) {
          setFieldErrors({ [fieldMap[field][0]]: fieldMap[field][1] });
        } else if (code === "SCOPE_CHANGE_PROJECT_CLOSED") {
          setFormError(t("errors.projectClosed"));
        } else if (code === "SCOPE_CHANGE_INVALID_TRANSITION") {
          setFormError(t("errors.invalidTransition"));
        } else if (res.status === 403) {
          setFormError(t("errors.forbidden"));
        } else {
          setFormError(t("errors.generic"));
        }
        return;
      }
      setForm(null);
      await load();
    } catch {
      setFormError(t("errors.generic"));
    } finally {
      setBusyId(null);
    }
  };

  const runAction = async (
    item: ScopeChange,
    action: "send" | "cancel" | "agree-internal" | "agree-off-portal",
    actionBody: Record<string, unknown> = {},
  ): Promise<boolean> => {
    setBusyId(item.id);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/scope-changes/${item.id}/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(actionBody),
        },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const code = apiErrorCode(body);
        const message =
          code === "SCOPE_CHANGE_INVALID_TRANSITION"
            ? t("errors.invalidTransition")
            : res.status === 403
              ? t("errors.forbidden")
              : t("errors.generic");
        setActionPanel((prev) =>
          prev && prev.id === item.id ? { ...prev, error: message } : prev,
        );
        if (!actionPanel || actionPanel.id !== item.id) setFormError(message);
        return false;
      }
      setActionPanel(null);
      setFormError(null);
      await load();
      return true;
    } catch {
      setFormError(t("errors.generic"));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const submitPanel = async (item: ScopeChange) => {
    if (!actionPanel) return;
    if (actionPanel.kind === "cancel" && item.status === "agreed" && !actionPanel.note.trim()) {
      setActionPanel({ ...actionPanel, error: t("errors.cancelNoteRequired") });
      return;
    }
    if (actionPanel.kind === "off_portal" && !actionPanel.note.trim()) {
      setActionPanel({ ...actionPanel, error: t("errors.sourceRequired") });
      return;
    }
    if (actionPanel.kind === "cancel") {
      await runAction(item, "cancel", { note: actionPanel.note.trim() || undefined });
    } else if (actionPanel.kind === "internal") {
      await runAction(item, "agree-internal", {
        note: actionPanel.note.trim() || undefined,
      });
    } else {
      await runAction(item, "agree-off-portal", {
        confirmation_source: actionPanel.note.trim(),
      });
    }
  };

  const toggleHistory = async (item: ScopeChange) => {
    if (item.id in history) {
      setHistory((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }
    setHistory((prev) => ({ ...prev, [item.id]: null }));
    try {
      const res = await fetch(`/api/projects/${projectId}/scope-changes/${item.id}`, {
        headers: { Accept: "application/json" },
      });
      const body = await res.json().catch(() => null);
      setHistory((prev) => ({
        ...prev,
        [item.id]: res.ok ? (body?.data?.history ?? []) : [],
      }));
    } catch {
      setHistory((prev) => ({ ...prev, [item.id]: [] }));
    }
  };

  const inputCls =
    "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/30";
  const labelCls = "mb-1 block text-xs font-medium text-slate-700";
  const errorCls = "mt-1 text-sm text-red-700";
  const actionBtnCls =
    "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50";
  const skeleton = (
    <div aria-hidden className="mt-3 space-y-2">
      <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
      <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
      <div className="h-4 w-3/5 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
    </div>
  );

  if (variant === "hours" || variant === "finance") {
    const isHours = variant === "hours";
    const rows: Array<[string, string]> = !totals
      ? []
      : isHours
        ? [
            [t("totals.original"), hoursLabel(totals.hours.original_minutes) ?? t("totals.notRecorded")],
            [t("totals.agreedDelta"), formatDeltaHours(totals.hours.agreed_delta_minutes) ?? t("totals.notRecorded")],
            [t("totals.proposedDelta"), formatDeltaHours(totals.hours.proposed_delta_minutes) ?? t("totals.notRecorded")],
            [t("totals.reconciled"), hoursLabel(totals.hours.reconciled_minutes) ?? t("totals.notRecorded")],
            [t("totals.current"), hoursLabel(totals.hours.current_minutes) ?? t("totals.notRecorded")],
          ]
        : [
            [
              t("totals.currentBudget"),
              totals.budget.current_budget === null
                ? t("totals.notRecorded")
                : formatMoney(Number(totals.budget.current_budget), currency, locale) ?? t("totals.notRecorded"),
            ],
            [
              t("totals.agreedBudgetDelta"),
              totals.budget.agreed_delta === null
                ? t("totals.notRecorded")
                : formatMoney(Number(totals.budget.agreed_delta), currency, locale) ?? t("totals.notRecorded"),
            ],
            [
              t("totals.proposedBudgetDelta"),
              totals.budget.proposed_delta === null
                ? t("totals.notRecorded")
                : formatMoney(Number(totals.budget.proposed_delta), currency, locale) ?? t("totals.notRecorded"),
            ],
          ];
    return (
      <section className="min-w-0">
        <h3 className="text-sm font-medium text-slate-900">
          {isHours ? t("totals.hoursTitle") : t("totals.budgetTitle")}
        </h3>
        {payload === null && !loadError ? (
          skeleton
        ) : loadError ? (
          <p className="mt-2 text-sm text-red-700">{t("errors.generic")}</p>
        ) : (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {rows.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-0.5 truncate text-sm font-medium tabular-nums text-slate-900">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {isHours && totals?.hours.reconciles === false && (
              <p className="mt-3 flex items-start gap-1.5 text-sm text-amber-800">
                <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                {t("totals.reconcileWarning")}
              </p>
            )}
            {!isHours && <p className="mt-3 text-xs text-slate-500">{t("totals.budgetNote")}</p>}
          </>
        )}
      </section>
    );
  }

  const field = (
    key: string,
    label: string,
    node: React.ReactNode,
  ) => (
    <div className="min-w-0">
      <label htmlFor={`scope-change-${key}`} className={labelCls}>
        {label}
      </label>
      {node}
      {fieldErrors[key] && (
        <p id={`scope-change-${key}-error`} role="alert" className={errorCls}>
          {fieldErrors[key]}
        </p>
      )}
    </div>
  );

  const textInput = (
    key: keyof FormState,
    placeholder?: string,
    type: string = "text",
  ) =>
    form && (
      <input
        id={`scope-change-${key}`}
        type={type}
        value={String(form[key] ?? "")}
        placeholder={placeholder}
        aria-invalid={fieldErrors[key] ? true : undefined}
        aria-describedby={fieldErrors[key] ? `scope-change-${key}-error` : undefined}
        onChange={(e) => {
          setForm({ ...form, [key]: e.target.value });
          setFieldErrors((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }}
        className={`${inputCls} ${fieldErrors[key] ? "border-red-400 focus:border-red-500 focus:ring-red-200" : ""}`}
      />
    );

  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-slate-900">{t("title")}</h3>
          <p className="mt-1 max-w-2xl text-[13px] text-slate-500">{t("description")}</p>
        </div>
        {canManage && !form && (
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#7B61FF] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#6A4FF0] sm:w-auto"
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            {t("create")}
          </button>
        )}
      </div>

      {form && (
        <div className="mt-4 min-w-0 space-y-3 rounded-xl bg-slate-50 p-3 sm:p-4">
          <h4 className="text-sm font-medium text-slate-900">
            {form.id === null ? t("create") : t("edit")}
          </h4>
          {form.supersedesId !== null && form.id === null && (
            <p className="text-xs text-slate-500">{t("meta.supersedes")}</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {field("title", t("fields.title"), textInput("title", t("fields.titlePlaceholder")))}
            {field(
              "origin",
              t("fields.origin"),
              <select
                id="scope-change-origin"
                value={form.origin}
                onChange={(e) =>
                  setForm({ ...form, origin: e.target.value as FormState["origin"] })
                }
                className={inputCls}
              >
                <option value="agency">{t("origins.agency")}</option>
                <option value="client">{t("origins.client")}</option>
              </select>,
            )}
          </div>
          {field(
            "description",
            t("fields.description"),
            <textarea
              id="scope-change-description"
              rows={3}
              value={form.description}
              placeholder={t("fields.descriptionPlaceholder")}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={inputCls}
            />,
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {field("reason", t("fields.reason"), textInput("reason", t("fields.reasonPlaceholder")))}
            {field(
              "internalNote",
              t("fields.internalNote"),
              textInput("internalNote", t("fields.internalNotePlaceholder")),
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {field("hours", t("fields.hoursDelta"), textInput("hours", t("fields.hoursDeltaPlaceholder")))}
            {seesMoney &&
              field("budget", t("fields.budgetDelta"), textInput("budget", t("fields.budgetDeltaPlaceholder")))}
            {field("dueDays", t("fields.dueDeltaDays"), textInput("dueDays", t("fields.dueDeltaDaysPlaceholder")))}
            {field("newDueDate", t("fields.newDueDate"), textInput("newDueDate", undefined, "date"))}
          </div>
          <p className="text-xs text-slate-500">{t("fields.deltaHint")}</p>
          {approvals.length > 0 &&
            field(
              "approvalId",
              t("fields.approval"),
              <select
                id="scope-change-approvalId"
                value={form.approvalId}
                onChange={(e) => setForm({ ...form, approvalId: e.target.value })}
                className={inputCls}
              >
                <option value="">{t("fields.approvalNone")}</option>
                {approvals.map((approval) => (
                  <option key={approval.id} value={approval.id}>
                    {approval.title ?? `#${approval.id}`}
                  </option>
                ))}
              </select>,
            )}
          {formError && (
            <p role="alert" className="text-sm text-red-700">
              {formError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyId === "form"}
              onClick={() => void submitForm()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#7B61FF] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#6A4FF0] disabled:opacity-50 sm:w-auto"
            >
              <Icon name="check" className="h-3.5 w-3.5" />
              {t("save")}
            </button>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="inline-flex w-full items-center justify-center rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:w-auto"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}

      {payload === null && !loadError ? (
        skeleton
      ) : loadError ? (
        <p className="mt-3 text-sm text-red-700">{t("errors.generic")}</p>
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">{t("empty")}</p>
      ) : (
        <ul className="mt-3 min-w-0 divide-y divide-slate-100">
          {items.map((item) => {
            const parts = impactParts(item);
            const panel = actionPanel?.id === item.id ? actionPanel : null;
            const itemHistory = history[item.id];
            return (
              <li key={item.id} className="min-w-0 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words text-sm font-medium text-slate-900">
                    {item.title}
                  </span>
                  <span
                    className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CHIP[item.status]}`}
                  >
                    {t(`statuses.${item.status}`)}
                  </span>
                  {item.status === "agreed" && item.agreement_kind && (
                    <span
                      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${KIND_CHIP[item.agreement_kind]}`}
                    >
                      {t(`agreementKinds.${item.agreement_kind}`)}
                    </span>
                  )}
                  <span className="text-xs text-slate-500">{t(`origins.${item.origin}`)}</span>
                </div>
                {item.description && (
                  <p className="mt-1 break-words text-sm text-slate-700">{item.description}</p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  {parts.length > 0 ? parts.join(" · ") : t("impact.noImpact")}
                </p>
                <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                  {item.proposed_by && <p>{t("meta.proposedBy", { name: item.proposed_by.name })}</p>}
                  {item.approval_request_id !== null && (
                    <p>
                      {t("meta.linkedApproval", {
                        title: item.approval_title ?? `#${item.approval_request_id}`,
                      })}
                    </p>
                  )}
                  {item.supersedes_id !== null && <p>{t("meta.supersedes")}</p>}
                  {item.response_note && (
                    <p>{t("meta.rejectionNote", { note: item.response_note })}</p>
                  )}
                  {item.confirmation_source && (
                    <p>{t("meta.confirmationSource", { source: item.confirmation_source })}</p>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap gap-2">
                  {canManage && item.status === "draft" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void runAction(item, "send")}
                        className={`${actionBtnCls} bg-[#7B61FF] text-white hover:bg-[#6A4FF0]`}
                      >
                        <Icon name="send" className="h-3.5 w-3.5" />
                        {t("send")}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className={`${actionBtnCls} text-slate-700 hover:bg-slate-100`}
                      >
                        <Icon name="pencil" className="h-3.5 w-3.5" />
                        {t("edit")}
                      </button>
                    </>
                  )}
                  {canConfirm && item.status === "draft" && (
                    <button
                      type="button"
                      onClick={() =>
                        setActionPanel({ id: item.id, kind: "internal", note: "", error: null })
                      }
                      className={`${actionBtnCls} bg-[#7B61FF]/10 text-[#5B3DF0] hover:bg-[#7B61FF]/20`}
                    >
                      <Icon name="check" className="h-3.5 w-3.5" />
                      {t("agreeInternal")}
                    </button>
                  )}
                  {canConfirm && (item.status === "draft" || item.status === "pending_client") && (
                    <button
                      type="button"
                      onClick={() =>
                        setActionPanel({ id: item.id, kind: "off_portal", note: "", error: null })
                      }
                      className={`${actionBtnCls} bg-sky-50 text-sky-700 hover:bg-sky-100`}
                    >
                      <Icon name="check" className="h-3.5 w-3.5" />
                      {t("agreeOffPortal")}
                    </button>
                  )}
                  {canManage &&
                    (item.status === "draft" ||
                      item.status === "pending_client" ||
                      (item.status === "agreed" && canConfirm)) && (
                      <button
                        type="button"
                        onClick={() =>
                          setActionPanel({ id: item.id, kind: "cancel", note: "", error: null })
                        }
                        className={`${actionBtnCls} text-red-700 hover:bg-red-50`}
                      >
                        <Icon name="x" className="h-3.5 w-3.5" />
                        {t("cancelChange")}
                      </button>
                    )}
                  {canManage && (item.status === "rejected" || item.status === "cancelled") && (
                    <button
                      type="button"
                      onClick={() => openCreate(item)}
                      className={`${actionBtnCls} text-[#5B3DF0] hover:bg-[#7B61FF]/10`}
                    >
                      <Icon name="refresh" className="h-3.5 w-3.5" />
                      {t("create")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void toggleHistory(item)}
                    aria-expanded={item.id in history}
                    className={`${actionBtnCls} text-slate-600 hover:bg-slate-100`}
                  >
                    <Icon name="clock" className="h-3.5 w-3.5" />
                    {t("history")}
                  </button>
                </div>

                {panel && (
                  <div className="mt-3 min-w-0 rounded-xl bg-slate-50 p-3">
                    <label
                      htmlFor={`scope-change-panel-${item.id}`}
                      className={labelCls}
                    >
                      {panel.kind === "cancel"
                        ? t("fields.cancelNote")
                        : panel.kind === "off_portal"
                          ? t("fields.confirmationSource")
                          : t("fields.internalNoteAction")}
                    </label>
                    <input
                      id={`scope-change-panel-${item.id}`}
                      type="text"
                      value={panel.note}
                      maxLength={1000}
                      placeholder={
                        panel.kind === "cancel"
                          ? t("fields.cancelNotePlaceholder")
                          : panel.kind === "off_portal"
                            ? t("fields.confirmationSourcePlaceholder")
                            : undefined
                      }
                      aria-invalid={panel.error ? true : undefined}
                      aria-describedby={panel.error ? `scope-change-panel-error-${item.id}` : undefined}
                      onChange={(e) =>
                        setActionPanel({ ...panel, note: e.target.value, error: null })
                      }
                      className={`${inputCls} ${panel.error ? "border-red-400 focus:border-red-500 focus:ring-red-200" : ""}`}
                    />
                    {panel.error && (
                      <p id={`scope-change-panel-error-${item.id}`} role="alert" className={errorCls}>
                        {panel.error}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void submitPanel(item)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#7B61FF] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#6A4FF0] disabled:opacity-50 sm:w-auto"
                      >
                        <Icon name="check" className="h-3.5 w-3.5" />
                        {panel.kind === "cancel"
                          ? t("cancelChange")
                          : panel.kind === "off_portal"
                            ? t("agreeOffPortal")
                            : t("agreeInternal")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionPanel(null)}
                        className="inline-flex w-full items-center justify-center rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:w-auto"
                      >
                        {t("cancel")}
                      </button>
                    </div>
                  </div>
                )}

                {item.id in history && (
                  <div className="mt-2 min-w-0">
                    {itemHistory === null || itemHistory === undefined ? (
                      skeleton
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {itemHistory.map((entry) => (
                          <li key={entry.id} className="py-1.5 text-xs text-slate-600">
                            <span className="font-medium text-slate-900">
                              {t(`historyActions.${entry.action}`)}
                            </span>
                            {entry.actor && <span> — {entry.actor.name}</span>}
                            {entry.note && (
                              <span className="block text-slate-500">
                                {entry.note === "project_closed" ? t("projectClosedNote") : entry.note}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {formError && !form && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {formError}
        </p>
      )}
    </section>
  );
}

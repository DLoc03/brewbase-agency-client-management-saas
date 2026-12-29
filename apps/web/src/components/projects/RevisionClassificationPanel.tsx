"use client";

/**
 * Khoi B (FIX-097, DEC-048): revision-reason classification inside
 * a Workspace approval item. The client never picks a label; the
 * agency classifies a sent-back request with one or more reasons
 * and exactly one primary. Unclassified rows are the queue and
 * read first. Revising needs the confirm permission plus a
 * mandatory reason; history is append-only. Internal surface
 * only — the Portal never renders this panel.
 */

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import {
  REVISION_REASONS,
  apiErrorCode,
  classificationError,
  validationFieldOf,
  type ClassificationHistoryBatch,
  type RevisionClassification,
  type RevisionReason,
} from "@/lib/projects/scope-changes";

interface ApprovalLike {
  id: number;
  status: string;
  classification?: RevisionClassification | null;
}

export function RevisionClassificationPanel({
  projectId,
  approval,
  canManage,
  canConfirm,
  onClassified,
}: {
  projectId: string | number;
  approval: ApprovalLike;
  canManage: boolean;
  canConfirm: boolean;
  onClassified: (approvalId: number, classification: RevisionClassification) => void;
}) {
  const t = useTranslations("Projects.revisionReasons");
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<ClassificationHistoryBatch[] | null>(null);
  const [selected, setSelected] = useState<Record<string, { primary: boolean; note: string }>>({});
  const [changeReason, setChangeReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (approval.status !== "changes_requested") return null;

  const classification = approval.classification ?? null;
  const isRevision = classification !== null;
  const canEdit = isRevision ? canConfirm : canManage;

  const openForm = () => {
    const initial: Record<string, { primary: boolean; note: string }> = {};
    for (const reason of classification?.reasons ?? []) {
      initial[reason.reason_code] = {
        primary: reason.is_primary,
        note: reason.note ?? "",
      };
    }
    setSelected(initial);
    setChangeReason("");
    setFieldErrors({});
    setFormError(null);
    setOpen(true);
  };

  const toggleReason = (code: RevisionReason, checked: boolean) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (checked) {
        next[code] = { primary: Object.keys(next).length === 0, note: "" };
      } else {
        delete next[code];
        // Keep exactly one primary when the primary is removed.
        const keys = Object.keys(next);
        if (keys.length > 0 && !keys.some((k) => next[k].primary)) {
          next[keys[0]] = { ...next[keys[0]], primary: true };
        }
      }
      return next;
    });
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.reasons;
      delete next[`note-${code}`];
      return next;
    });
  };

  const setPrimary = (code: RevisionReason) => {
    setSelected((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([key, value]) => [
          key,
          { ...value, primary: key === code },
        ]),
      ),
    );
  };

  const submit = async () => {
    const reasons = Object.entries(selected).map(([code, value]) => ({
      reason_code: code as RevisionReason,
      is_primary: value.primary,
      note: value.note,
    }));
    const localError = classificationError(reasons, isRevision, changeReason);
    if (localError) {
      const field =
        localError.key === "errors.otherNoteRequired"
          ? "note-other"
          : localError.key === "errors.changeReasonRequired"
            ? "change_reason"
            : "reasons";
      setFieldErrors({ [field]: t(localError.key) });
      return;
    }
    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/approvals/${approval.id}/classification`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reasons: reasons.map((r) => ({
              reason_code: r.reason_code,
              is_primary: r.is_primary,
              note: r.note.trim() || undefined,
            })),
            change_reason: isRevision ? changeReason.trim() : undefined,
          }),
        },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const field = validationFieldOf(body);
        const code = apiErrorCode(body);
        if (field === "change_reason") {
          setFieldErrors({ change_reason: t("errors.changeReasonRequired") });
        } else if (field?.startsWith("reasons")) {
          setFieldErrors({
            [field.endsWith(".note") ? "note-other" : "reasons"]:
              field.endsWith(".note")
                ? t("errors.otherNoteRequired")
                : t("errors.primaryRequired"),
          });
        } else if (code === "REVISION_NOT_CLASSIFIABLE") {
          setFormError(t("errors.notClassifiable"));
        } else if (res.status === 403) {
          setFormError(t("errors.forbidden"));
        } else {
          setFormError(t("errors.generic"));
        }
        return;
      }
      onClassified(approval.id, body.data.classification);
      setOpen(false);
      setHistory(null);
    } catch {
      setFormError(t("errors.generic"));
    } finally {
      setSaving(false);
    }
  };

  const toggleHistory = async () => {
    if (historyOpen) {
      setHistoryOpen(false);
      return;
    }
    setHistoryOpen(true);
    if (history !== null) return;
    try {
      const res = await fetch(
        `/api/projects/${projectId}/approvals/${approval.id}/classification-history`,
        { headers: { Accept: "application/json" } },
      );
      const body = await res.json().catch(() => null);
      setHistory(res.ok ? (body?.data?.history ?? []) : []);
    } catch {
      setHistory([]);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/30";
  const errorCls = "mt-1 text-sm text-red-700";

  return (
    <div className="mt-3 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">{t("title")}</span>
        {classification ? (
          classification.reasons.map((reason) => (
            <span
              key={reason.reason_code}
              className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                reason.is_primary
                  ? "bg-[#7B61FF]/10 text-[#5B3DF0]"
                  : "bg-slate-100 text-slate-700"
              }`}
              title={reason.note ?? undefined}
            >
              {t(`reasons.${reason.reason_code}`)}
              {reason.is_primary ? ` · ${t("primary")}` : ""}
            </span>
          ))
        ) : (
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
            {t("unclassified")}
          </span>
        )}
        {classification?.classified_by && (
          <span className="text-xs text-slate-500">
            {t("classifiedBy", { name: classification.classified_by.name })}
          </span>
        )}
      </div>
      {!classification && (
        <p className="mt-1 text-xs text-slate-500">{t("queueHint")}</p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-3">
        {canEdit && !open && (
          <button
            type="button"
            onClick={openForm}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#5B3DF0] hover:underline"
          >
            <Icon name="flag" className="h-3.5 w-3.5" />
            {isRevision ? t("reclassify") : t("classify")}
          </button>
        )}
        <button
          type="button"
          onClick={() => void toggleHistory()}
          aria-expanded={historyOpen}
          className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 hover:underline"
        >
          <Icon name="clock" className="h-3.5 w-3.5" />
          {t("history")}
        </button>
      </div>

      {historyOpen && (
        <div className="mt-2 min-w-0">
          {history === null ? (
            <div aria-hidden className="space-y-2">
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
            </div>
          ) : history.length === 0 ? (
            <p className="text-xs text-slate-500">{t("historyEmpty")}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((batch) => (
                <li key={batch.batch_id} className="py-2 text-xs text-slate-600">
                  <span className="font-medium text-slate-900">
                    {batch.reasons
                      .map(
                        (r) =>
                          `${t(`reasons.${r.reason_code}`)}${r.is_primary ? ` (${t("primary")})` : ""}`,
                      )
                      .join(" · ")}
                  </span>
                  {batch.classified_by && (
                    <span> — {t("classifiedBy", { name: batch.classified_by.name })}</span>
                  )}
                  {batch.change_reason && (
                    <span className="block text-slate-500">
                      {t("changeReason")}: {batch.change_reason}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {open && (
        <div className="mt-3 min-w-0 space-y-3 rounded-xl bg-slate-50 p-3">
          <fieldset>
            <legend className="text-xs font-medium text-slate-700">{t("title")}</legend>
            <div className="mt-2 space-y-2">
              {REVISION_REASONS.map((code) => {
                const entry = selected[code];
                return (
                  <div key={code} className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <label className="inline-flex items-center gap-2 text-sm text-slate-900">
                        <input
                          type="checkbox"
                          checked={!!entry}
                          onChange={(e) => toggleReason(code, e.target.checked)}
                          className="h-4 w-4 accent-[#7B61FF]"
                        />
                        {t(`reasons.${code}`)}
                      </label>
                      {entry && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="radio"
                            name={`primary-${approval.id}`}
                            checked={entry.primary}
                            onChange={() => setPrimary(code)}
                            className="h-3.5 w-3.5 accent-[#7B61FF]"
                          />
                          {t("primary")}
                        </label>
                      )}
                    </div>
                    {entry && (
                      <div className="mt-1 pl-6">
                        <input
                          type="text"
                          value={entry.note}
                          maxLength={1000}
                          onChange={(e) =>
                            setSelected((prev) => ({
                              ...prev,
                              [code]: { ...prev[code], note: e.target.value },
                            }))
                          }
                          placeholder={
                            code === "other" ? t("otherNotePlaceholder") : t("notePlaceholder")
                          }
                          aria-invalid={fieldErrors[`note-${code}`] ? true : undefined}
                          aria-describedby={
                            fieldErrors[`note-${code}`]
                              ? `classification-note-error-${approval.id}-${code}`
                              : undefined
                          }
                          className={`${inputCls} ${fieldErrors[`note-${code}`] ? "border-red-400 focus:border-red-500 focus:ring-red-200" : ""}`}
                        />
                        {fieldErrors[`note-${code}`] && (
                          <p
                            id={`classification-note-error-${approval.id}-${code}`}
                            role="alert"
                            className={errorCls}
                          >
                            {fieldErrors[`note-${code}`]}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {fieldErrors.reasons && (
              <p role="alert" className={errorCls}>
                {fieldErrors.reasons}
              </p>
            )}
          </fieldset>

          {isRevision && (
            <div>
              <label
                htmlFor={`classification-change-reason-${approval.id}`}
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                {t("changeReason")}
              </label>
              <input
                id={`classification-change-reason-${approval.id}`}
                type="text"
                value={changeReason}
                maxLength={1000}
                onChange={(e) => {
                  setChangeReason(e.target.value);
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.change_reason;
                    return next;
                  });
                }}
                placeholder={t("changeReasonPlaceholder")}
                aria-invalid={fieldErrors.change_reason ? true : undefined}
                aria-describedby={
                  fieldErrors.change_reason
                    ? `classification-change-reason-error-${approval.id}`
                    : undefined
                }
                className={`${inputCls} ${fieldErrors.change_reason ? "border-red-400 focus:border-red-500 focus:ring-red-200" : ""}`}
              />
              {fieldErrors.change_reason && (
                <p
                  id={`classification-change-reason-error-${approval.id}`}
                  role="alert"
                  className={errorCls}
                >
                  {fieldErrors.change_reason}
                </p>
              )}
            </div>
          )}

          {formError && (
            <p role="alert" className="text-sm text-red-700">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void submit()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#7B61FF] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#6A4FF0] disabled:opacity-50 sm:w-auto"
            >
              <Icon name="check" className="h-3.5 w-3.5" />
              {t("save")}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex w-full items-center justify-center rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:w-auto"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

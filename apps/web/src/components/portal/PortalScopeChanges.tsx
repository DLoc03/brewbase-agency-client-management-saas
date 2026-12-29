"use client";

/**
 * Khoi B (FIX-097, DEC-048): Portal scope-change confirmation.
 * The client only ever sees records sent to them (plus agreed
 * off-Portal ones) — no drafts, no internal notes, no revision
 * classification. Confirm/reject claim atomically server-side;
 * rejecting requires a note, validated at the exact textarea.
 * Brand colour comes from the Portal shell.
 */

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { formatMoney } from "@/lib/currency";
import {
  apiErrorCode,
  formatDeltaDays,
  formatDeltaHours,
  sortScopeChanges,
  type ScopeChange,
} from "@/lib/projects/scope-changes";

const STATUS_CHIP: Record<string, string> = {
  pending_client: "bg-amber-100 text-amber-800",
  agreed: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  cancelled: "bg-slate-100 text-slate-500",
};

export function PortalScopeChanges({
  projectId,
  currency,
  brand,
  onPendingChange,
}: {
  projectId: string;
  currency: string;
  brand: string;
  onPendingChange?: (pending: number) => void;
}) {
  const t = useTranslations("Portal.scopeChanges");
  const locale = useLocale();
  const [items, setItems] = useState<ScopeChange[] | null>(null);
  const [payloadCurrency, setPayloadCurrency] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<number, string>>({});
  const [itemErrors, setItemErrors] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/portal/projects/${projectId}/scope-changes`, {
        headers: { Accept: "application/json" },
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(body?.data?.scope_changes)) {
        setLoadError(true);
        return;
      }
      const list = sortScopeChanges(body.data.scope_changes as ScopeChange[]);
      if (typeof body.data.currency === "string") setPayloadCurrency(body.data.currency);
      setLoadError(false);
      setItems(list);
      onPendingChange?.(list.filter((i) => i.status === "pending_client").length);
    } catch {
      setLoadError(true);
    }
  }, [projectId, onPendingChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const respond = async (item: ScopeChange, decision: "agreed" | "rejected") => {
    const note = (notes[item.id] ?? "").trim();
    if (decision === "rejected" && !note) {
      setFieldErrors((prev) => ({ ...prev, [item.id]: t("errors.noteRequired") }));
      return;
    }
    setBusyId(item.id);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    setItemErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    try {
      const res = await fetch(
        `/api/portal/projects/${projectId}/scope-changes/${item.id}/respond`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, note: note || undefined }),
        },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const code = apiErrorCode(body);
        if (code === "SCOPE_CHANGE_ALREADY_RESPONDED") {
          setItemErrors((prev) => ({
            ...prev,
            [item.id]: t("errors.alreadyResponded"),
          }));
          await load();
        } else if (res.status === 422) {
          setFieldErrors((prev) => ({ ...prev, [item.id]: t("errors.noteRequired") }));
        } else {
          setItemErrors((prev) => ({ ...prev, [item.id]: t("errors.generic") }));
        }
        return;
      }
      await load();
    } catch {
      setItemErrors((prev) => ({ ...prev, [item.id]: t("errors.generic") }));
    } finally {
      setBusyId(null);
    }
  };

  const impactParts = (item: ScopeChange): string[] => {
    const parts: string[] = [];
    const hours = formatDeltaHours(item.estimated_minutes_delta);
    if (hours !== null) parts.push(t("impact.hours", { value: hours }));
    if (item.budget_delta !== null && item.budget_delta !== undefined) {
      const budgetDelta = Number(item.budget_delta);
      const sign = budgetDelta > 0 ? "+" : budgetDelta < 0 ? "−" : "";
      parts.push(
        t("impact.budget", {
          value: `${sign}${formatMoney(Math.abs(budgetDelta), payloadCurrency ?? currency, locale)}`,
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

  const pending = items?.filter((i) => i.status === "pending_client").length ?? 0;

  return (
    <section className="min-w-0">
      <h2 className="text-base font-medium text-slate-900">{t("title")}</h2>
      <p className="mt-1 max-w-2xl text-sm text-slate-500">{t("description")}</p>
      {pending > 0 && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
          <Icon name="clock" className="h-3.5 w-3.5" />
          {t("pendingBadge", { count: pending })}
        </p>
      )}

      {items === null && !loadError ? (
        <div aria-hidden className="mt-4 space-y-2">
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
          <div className="h-4 w-3/5 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
        </div>
      ) : loadError ? (
        <p className="mt-4 text-sm text-red-700">{t("errors.generic")}</p>
      ) : !items || items.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">{t("empty")}</p>
      ) : (
        <ul className="mt-4 min-w-0 divide-y divide-slate-100">
          {items.map((item) => {
            const parts = impactParts(item);
            return (
              <li key={item.id} className="min-w-0 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words text-sm font-medium text-slate-900">
                    {item.title}
                  </span>
                  <span
                    className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CHIP[item.status] ?? STATUS_CHIP.cancelled}`}
                  >
                    {t(`statuses.${item.status}`)}
                  </span>
                  {item.status === "agreed" && item.agreement_kind && (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {t(`agreementKinds.${item.agreement_kind}`)}
                    </span>
                  )}
                </div>
                {item.description && (
                  <p className="mt-1 break-words text-sm text-slate-700">{item.description}</p>
                )}
                {item.reason && (
                  <p className="mt-1 break-words text-sm text-slate-500">{item.reason}</p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  {parts.length > 0 ? parts.join(" · ") : t("impact.noImpact")}
                </p>
                {item.response_note && item.status === "rejected" && (
                  <p className="mt-1 break-words text-xs text-slate-500">{item.response_note}</p>
                )}

                {item.status === "pending_client" && (
                  <div className="mt-3 min-w-0">
                    <label htmlFor={`portal-scope-note-${item.id}`} className="sr-only">
                      {t("notePlaceholder")}
                    </label>
                    <textarea
                      id={`portal-scope-note-${item.id}`}
                      rows={2}
                      value={notes[item.id] ?? ""}
                      placeholder={t("notePlaceholder")}
                      aria-invalid={fieldErrors[item.id] ? true : undefined}
                      aria-describedby={
                        fieldErrors[item.id] ? `portal-scope-note-error-${item.id}` : undefined
                      }
                      onChange={(e) => {
                        setNotes((prev) => ({ ...prev, [item.id]: e.target.value }));
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next[item.id];
                          return next;
                        });
                      }}
                      className={`w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:ring-2 ${
                        fieldErrors[item.id]
                          ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                          : "border-slate-200 focus:ring-slate-200"
                      }`}
                      style={
                        fieldErrors[item.id] || !brand.startsWith("#")
                          ? undefined
                          : ({ "--tw-ring-color": `${brand}55` } as React.CSSProperties)
                      }
                    />
                    {fieldErrors[item.id] && (
                      <p
                        id={`portal-scope-note-error-${item.id}`}
                        role="alert"
                        className="mt-1 text-sm text-red-700"
                      >
                        {fieldErrors[item.id]}
                      </p>
                    )}
                    {itemErrors[item.id] && (
                      <p role="alert" className="mt-1 text-sm text-red-700">
                        {itemErrors[item.id]}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void respond(item, "agreed")}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto"
                        style={{ backgroundColor: brand }}
                      >
                        <Icon name="check" className="h-4 w-4" />
                        {t("confirm")}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void respond(item, "rejected")}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 sm:w-auto"
                      >
                        <Icon name="x" className="h-4 w-4" />
                        {t("reject")}
                      </button>
                    </div>
                  </div>
                )}
                {item.status !== "pending_client" && itemErrors[item.id] && (
                  <p role="alert" className="mt-1 text-sm text-red-700">
                    {itemErrors[item.id]}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

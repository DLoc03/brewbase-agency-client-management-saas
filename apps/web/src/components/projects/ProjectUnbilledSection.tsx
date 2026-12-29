"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { HelpHint } from "@/components/ui/HelpHint";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { formatMoney } from "@/lib/currency";
import {
  formatMinutes,
  generateDraftInvoice,
  getUnbilledPreview,
  unbilledSelectionTotals,
} from "@/lib/time/api";
import type { UnbilledPreview } from "@/lib/time/types";

const inputCls =
  "mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-foreground outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200";
const labelCls = "block text-sm font-medium text-foreground";
const errorCls = "mt-1 text-xs text-red-700";

/**
 * Time-to-billing section (FE-050, DEC-041 RC-4). Preview of the
 * project's unbilled billable time (grouped by member + snapshot
 * rate) and pass-through expenses; the selection generates a draft
 * invoice through the Finance flow. Entries without a billable
 * snapshot are surfaced with a warning and cannot be selected.
 * Rendered only behind the invoices.create permission.
 */
export function ProjectUnbilledSection({ projectId }: { projectId: number }) {
  const locale = useLocale();
  const t = useTranslations("Time");
  const router = useRouter();

  const [data, setData] = useState<UnbilledPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEntries, setSelectedEntries] = useState<Set<number>>(new Set());
  const [selectedExpenses, setSelectedExpenses] = useState<Set<number>>(new Set());

  const [dialogOpen, setDialogOpen] = useState(false);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [taxRate, setTaxRate] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const preview = await getUnbilledPreview(projectId);
      setData(preview);
      setSelectedEntries(
        new Set(preview.time_groups.flatMap((g) => g.entry_ids))
      );
      setSelectedExpenses(new Set(preview.expenses.map((e) => e.id)));
      setHasLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("billing.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [projectId, t]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!dialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !generating) setDialogOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialogOpen, generating]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);
  const currency = data?.currency || "USD";
  const fmt = (value: string | number | null | undefined) =>
    formatMoney(value, currency, locale) ?? "—";
  const dateFmt = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(iso));

  const totals = useMemo(
    () =>
      data
        ? unbilledSelectionTotals(data, selectedEntries, selectedExpenses)
        : { minutes: 0, timeAmount: 0, expenseAmount: 0, total: 0 },
    [data, selectedEntries, selectedExpenses]
  );
  const nothingSelected =
    selectedEntries.size === 0 && selectedExpenses.size === 0;
  const isEmpty =
    data !== null &&
    data.time_groups.length === 0 &&
    data.expenses.length === 0 &&
    data.missing_rate_entries.length === 0;
  const missingMinutes =
    data?.missing_rate_entries.reduce((s, e) => s + e.duration_minutes, 0) ?? 0;

  const toggle = (
    set: Set<number>,
    apply: (next: Set<number>) => void,
    ids: number[],
    checked: boolean
  ) => {
    const next = new Set(set);
    ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
    apply(next);
  };

  const statCard = (icon: string, label: string, value: string) => (
    <div key={label} className="flex items-center gap-3 rounded-card bg-slate-50 px-4 py-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs text-muted-foreground">{label}</span>
        <span className="block truncate text-base font-semibold tabular-nums">{value}</span>
      </span>
    </div>
  );

  const generate = async () => {
    const errors: Record<string, string> = {};
    const tax = taxRate.trim() === "" ? undefined : Number(taxRate);
    if (tax !== undefined && (!Number.isFinite(tax) || tax < 0 || tax > 100)) {
      errors.taxRate = t("billing.errors.taxInvalid");
    }
    if (dueDate && issueDate && dueDate < issueDate) {
      errors.dueDate = t("billing.errors.dueBeforeIssue");
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    if (nothingSelected) {
      setFormError(t("billing.errors.nothingSelected"));
      return;
    }
    setGenerating(true);
    setFormError(null);
    try {
      const invoice = await generateDraftInvoice(projectId, {
        time_entry_ids: Array.from(selectedEntries),
        expense_ids: Array.from(selectedExpenses),
        ...(issueDate ? { issue_date: issueDate } : {}),
        ...(dueDate ? { due_date: dueDate } : {}),
        ...(tax !== undefined ? { tax_rate: tax } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      router.push(`/invoices/${invoice.id}`);
    } catch (e) {
      const code = (e as Error & { code?: string }).code;
      const byCode: Record<string, string> = {
        BILLING_NOTHING_SELECTED: t("billing.errors.nothingSelected"),
        BILLING_MISSING_RATE: t("billing.errors.missingRate"),
        BILLING_RECORD_NOT_ELIGIBLE: t("billing.errors.notEligible"),
        CROSS_TENANT_REFERENCE: t("billing.errors.crossTenant"),
      };
      setFormError(
        (code && byCode[code]) ||
          (e instanceof Error ? e.message : t("billing.errors.generateFailed"))
      );
      setGenerating(false);
    }
  };

  return (
    <section className="rounded-card bg-card p-6 text-sm text-card-foreground shadow-soft">
      <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-base font-semibold">{t("billing.title")}</h2>
            <HelpHint topic="unbilledBilling" />
          </div>
          <p className="text-[13px] text-muted-foreground">{t("billing.description")}</p>
        </div>
        {data && !isEmpty && (
          <button
            type="button"
            disabled={nothingSelected}
            onClick={() => {
              setFormError(null);
              setFieldErrors({});
              setDialogOpen(true);
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <Icon name="receipt" className="h-4 w-4" />
            {t("billing.generate")}
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 font-medium underline"
          >
            <Icon name="refresh" className="h-4 w-4" />
            {t("actions.retry")}
          </button>
        </div>
      )}

      <div className="mt-4 min-h-[200px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} aria-hidden className="rounded-card bg-slate-50 px-4 py-3">
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="mt-2 h-6 w-2/3" />
                  </div>
                ))}
              </div>
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <div className="min-h-[200px]" />
          )
        ) : !data ? null : isEmpty ? (
          <div className="flex min-h-[180px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="receipt" className="h-8 w-8 text-muted-foreground" />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("billing.empty.title")}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("billing.empty.description")}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {statCard("clock", t("billing.stats.selectedTime"), formatMinutes(totals.minutes))}
              {statCard("wallet", t("billing.stats.timeAmount"), fmt(totals.timeAmount))}
              {statCard("receipt", t("billing.stats.expenseAmount"), fmt(totals.expenseAmount))}
              {statCard("check", t("billing.stats.total"), fmt(totals.total))}
            </div>

            {data.missing_rate_entries.length > 0 && (
              <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <div className="flex items-start gap-2">
                  <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <span className="font-medium">{t("billing.missingRateHeading")}: </span>
                    {t("billing.missingRate", {
                      duration: formatMinutes(missingMinutes),
                      entries: data.missing_rate_entries.length,
                    })}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 pl-6">
                  {data.missing_rate_entries.map((e) => (
                    <li key={e.id} className="flex min-w-0 items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar name={e.member_name ?? "?"} seed={e.membership_id} surface="app" className="h-5 w-5 shrink-0 text-[9px]" />
                        <span className="truncate">
                          <span className="font-medium">{e.member_name ?? "—"}</span> · {dateFmt(e.started_at)}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatMinutes(e.duration_minutes)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.time_groups.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">{t("billing.timeHeading")}</h3>
                <div className="space-y-3">
                  {data.time_groups.map((group) => {
                    const allSelected = group.entry_ids.every((id) =>
                      selectedEntries.has(id)
                    );
                    const someSelected = group.entry_ids.some((id) =>
                      selectedEntries.has(id)
                    );
                    return (
                      <div
                        key={`${group.membership_id}-${group.billable_rate}`}
                        className="min-w-0 rounded-card bg-slate-50 px-4 py-3"
                      >
                        <label className="flex cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = someSelected && !allSelected;
                            }}
                            onChange={(e) =>
                              toggle(
                                selectedEntries,
                                setSelectedEntries,
                                group.entry_ids,
                                e.target.checked
                              )
                            }
                            className="h-4 w-4 shrink-0 accent-violet-600"
                          />
                          <Avatar name={group.member_name ?? "?"} seed={group.membership_id} surface="app" className="h-6 w-6 shrink-0 text-[10px]" />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">
                            {group.member_name ?? "—"}
                          </span>
                          <span className="hidden shrink-0 text-sm tabular-nums text-muted-foreground sm:block">
                            {formatMinutes(group.minutes)} · {fmt(group.billable_rate)}
                            {` / h`}
                          </span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums">
                            {fmt(group.amount)}
                          </span>
                        </label>
                        <ul className="mt-2 space-y-1 pl-7 sm:pl-16">
                          {group.entries.map((entry) => (
                            <li key={entry.id}>
                              <label className="flex cursor-pointer items-center gap-3 text-sm">
                                <input
                                  type="checkbox"
                                  checked={selectedEntries.has(entry.id)}
                                  onChange={(e) =>
                                    toggle(
                                      selectedEntries,
                                      setSelectedEntries,
                                      [entry.id],
                                      e.target.checked
                                    )
                                  }
                                  className="h-4 w-4 shrink-0 accent-violet-600"
                                />
                                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                                  {dateFmt(entry.started_at)}
                                  {entry.task_title ? ` · ${entry.task_title}` : ""}
                                </span>
                                <span className="shrink-0 tabular-nums">
                                  {formatMinutes(entry.duration_minutes)}
                                </span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {data.expenses.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">
                  {t("billing.expensesHeading")}
                </h3>
                <div className="space-y-2">
                  {data.expenses.map((expense) => (
                    <div
                      key={expense.id}
                      className="min-w-0 rounded-card bg-slate-50 px-4 py-3"
                    >
                      <label className="flex cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selectedExpenses.has(expense.id)}
                          onChange={(e) =>
                            toggle(
                              selectedExpenses,
                              setSelectedExpenses,
                              [expense.id],
                              e.target.checked
                            )
                          }
                          className="h-4 w-4 shrink-0 accent-violet-600"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium" title={expense.description}>
                            {expense.description}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {t(`expenses.category.${expense.category}`)} ·{" "}
                            {dateFmt(expense.spent_on)} · {t("billing.fields.converted")}{" "}
                            {fmt(expense.converted_amount)}
                            {Number(expense.markup_percent) > 0
                              ? ` · ${t("billing.fields.markup")} ${Number(expense.markup_percent)}%`
                              : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">
                          {fmt(expense.billable_amount)}
                        </span>
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {dialogOpen && data && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !generating && setDialogOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("billing.dialog.title")}
            className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 text-sm shadow-soft-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-semibold">{t("billing.dialog.title")}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("billing.dialog.description", {
                  client: data.client.name ?? "—",
                })}
              </p>
              <p className="mt-2 text-sm font-medium">
                {t("billing.dialog.summary", {
                  entries: selectedEntries.size,
                  expenses: selectedExpenses.size,
                })}{" "}
                · {fmt(totals.total)}
              </p>
            </div>

            {formError && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="billing-issue-date" className={labelCls}>
                  {t("billing.dialog.issueDate")}
                </label>
                <input
                  id="billing-issue-date"
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="billing-due-date" className={labelCls}>
                  {t("billing.dialog.dueDate")}
                </label>
                <input
                  id="billing-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={inputCls}
                />
                {fieldErrors.dueDate && (
                  <p className={errorCls}>{fieldErrors.dueDate}</p>
                )}
              </div>
              <div>
                <label htmlFor="billing-tax-rate" className={labelCls}>
                  {t("billing.dialog.taxRate")}
                </label>
                <input
                  id="billing-tax-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  inputMode="decimal"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  placeholder={t("billing.placeholders.taxRate")}
                  className={inputCls}
                />
                {fieldErrors.taxRate && (
                  <p className={errorCls}>{fieldErrors.taxRate}</p>
                )}
              </div>
              <div>
                <label htmlFor="billing-notes" className={labelCls}>
                  {t("billing.dialog.notes")}
                </label>
                <input
                  id="billing-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("billing.placeholders.notes")}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={generating}
                onClick={() => setDialogOpen(false)}
                className="inline-flex w-full items-center justify-center rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50 sm:w-auto"
              >
                {t("billing.dialog.cancel")}
              </button>
              <button
                type="button"
                disabled={generating || nothingSelected}
                onClick={generate}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                <Icon name="check" className="h-4 w-4" />
                {t("billing.dialog.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

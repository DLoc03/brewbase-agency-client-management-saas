"use client";

/**
 * Lat 3 (BI-103) operating-cost dialogs. One form shape serves a
 * one-off/period record and a recurring template; the copy states
 * the non-retroactive rule at the point of editing (a record edit
 * changes one period, a template edit shapes future periods).
 * Dropdowns use the shared portal Select so they are never clipped
 * by the dialog scroll region.
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Select } from "@/components/ui/Select";
import {
  createOperatingCost,
  createOperatingTemplate,
  generateOperatingTemplate,
  updateOperatingCost,
  updateOperatingTemplate,
} from "@/lib/operating-costs/api";
import {
  OPERATING_CATEGORIES,
  type OperatingCategory,
  type OperatingCost,
  type OperatingCostTemplate,
} from "@/lib/operating-costs/types";

const inputClass =
  "w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const labelClass = "mb-1 block text-sm font-medium";

function monthBounds(offset = 0): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { start: fmt(start), end: fmt(end) };
}

type FormState = {
  name: string;
  category: OperatingCategory;
  amount: string;
  currency: string;
  converted: string;
  periodStart: string;
  periodEnd: string;
  spentOn: string;
  frequency: "monthly" | "quarterly";
  startsOn: string;
  endsOn: string;
  generateUntil: string;
  includesStaffCost: boolean;
  notes: string;
};

function initialState(
  kind: "record" | "template",
  baseCurrency: string,
  record?: OperatingCost | null,
  template?: OperatingCostTemplate | null,
): FormState {
  const bounds = monthBounds();
  const source = kind === "record" ? record : template;
  return {
    name: source?.name ?? "",
    category: source?.category ?? "premises",
    amount: source ? String(parseFloat(source.amount)) : "",
    currency: source?.currency ?? baseCurrency,
    converted:
      source && source.currency !== baseCurrency
        ? String(parseFloat(source.converted_amount))
        : "",
    periodStart: record?.period_start ?? bounds.start,
    periodEnd: record?.period_end ?? bounds.end,
    spentOn: record?.spent_on ?? bounds.start,
    frequency: template?.frequency ?? "monthly",
    startsOn: template?.starts_on ?? bounds.start,
    endsOn: template?.ends_on ?? "",
    generateUntil: bounds.end,
    includesStaffCost: source?.includes_staff_cost ?? false,
    notes: source?.notes ?? "",
  };
}

export function OperatingCostFormDialog({
  kind,
  baseCurrency,
  record,
  template,
  onClose,
  onSaved,
}: {
  kind: "record" | "template";
  baseCurrency: string;
  record?: OperatingCost | null;
  template?: OperatingCostTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("OperatingCosts");
  const editing = kind === "record" ? !!record : !!template;
  const [form, setForm] = useState<FormState>(() =>
    initialState(kind, baseCurrency, record, template),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    const amount = parseFloat(form.amount);
    if (!form.name.trim()) return setError(t("errors.nameRequired"));
    if (Number.isNaN(amount) || amount < 0)
      return setError(t("errors.amountInvalid"));
    if (!/^[A-Za-z]{3}$/.test(form.currency.trim()))
      return setError(t("errors.currencyInvalid"));
    if (kind === "record" && form.periodEnd < form.periodStart)
      return setError(t("errors.periodInvalid"));
    const converted = form.converted.trim()
      ? parseFloat(form.converted)
      : undefined;
    if (converted !== undefined && (Number.isNaN(converted) || converted < 0))
      return setError(t("errors.amountInvalid"));

    setSaving(true);
    setError(null);
    try {
      const common = {
        category: form.category,
        name: form.name.trim(),
        amount,
        currency: form.currency.trim().toUpperCase(),
        converted_amount:
          converted ??
          (form.currency.trim().toUpperCase() === baseCurrency ? amount : undefined),
        includes_staff_cost: form.includesStaffCost,
        notes: form.notes.trim() || null,
      };
      if (kind === "record") {
        const input = {
          ...common,
          period_start: form.periodStart,
          period_end: form.periodEnd,
          spent_on: form.spentOn || form.periodStart,
        };
        if (record) await updateOperatingCost(record.id, input);
        else await createOperatingCost(input);
      } else {
        const input = {
          ...common,
          frequency: form.frequency,
          starts_on: form.startsOn,
          ends_on: form.endsOn || null,
          generate_until: editing ? undefined : form.generateUntil || undefined,
        };
        if (template) await updateOperatingTemplate(template.id, input);
        else await createOperatingTemplate(input);
      }
      onSaved();
      onClose();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(
        code === "OPERATING_COST_TEMPLATE_INACTIVE"
          ? t("errors.templateInactive")
          : t("errors.saveFailed"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-soft-lg sm:p-6">
        <h2 className="text-base font-semibold">
          {kind === "record"
            ? editing
              ? t("form.editTitle")
              : t("form.createTitle")
            : editing
              ? t("form.editTemplateTitle")
              : t("form.createTemplateTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {kind === "record" ? t("form.recordNote") : t("form.templateNote")}
        </p>
        {error ? (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="oc-name" className={labelClass}>
              {t("form.name")}
            </label>
            <input
              id="oc-name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="oc-category" className={labelClass}>
              {t("form.category")}
            </label>
            <Select
              id="oc-category"
              value={form.category}
              onValueChange={(v) => set("category", v as OperatingCategory)}
              ariaLabel={t("form.category")}
              options={OPERATING_CATEGORIES.map((category) => ({
                value: category,
                label: t(`categories.${category}`),
              }))}
            />
          </div>
          {kind === "template" ? (
            <div>
              <label htmlFor="oc-frequency" className={labelClass}>
                {t("form.frequency")}
              </label>
              <Select
                id="oc-frequency"
                value={form.frequency}
                onValueChange={(v) =>
                  set("frequency", v as "monthly" | "quarterly")
                }
                ariaLabel={t("form.frequency")}
                options={[
                  { value: "monthly", label: t("frequencies.monthly") },
                  { value: "quarterly", label: t("frequencies.quarterly") },
                ]}
              />
            </div>
          ) : null}
          <div>
            <label htmlFor="oc-amount" className={labelClass}>
              {t("form.amount")}
            </label>
            <input
              id="oc-amount"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => set("amount", e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="oc-currency" className={labelClass}>
              {t("form.currency")}
            </label>
            <input
              id="oc-currency"
              maxLength={3}
              value={form.currency}
              onChange={(e) => set("currency", e.target.value.toUpperCase())}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="oc-converted" className={labelClass}>
              {t("form.convertedAmount", { currency: baseCurrency })}
            </label>
            <input
              id="oc-converted"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={form.converted}
              onChange={(e) => set("converted", e.target.value)}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("form.convertedHint", { currency: baseCurrency })}
            </p>
          </div>
          {kind === "record" ? (
            <>
              <div>
                <label htmlFor="oc-period-start" className={labelClass}>
                  {t("form.periodStart")}
                </label>
                <input
                  id="oc-period-start"
                  type="date"
                  value={form.periodStart}
                  onChange={(e) => set("periodStart", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="oc-period-end" className={labelClass}>
                  {t("form.periodEnd")}
                </label>
                <input
                  id="oc-period-end"
                  type="date"
                  value={form.periodEnd}
                  onChange={(e) => set("periodEnd", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="oc-spent-on" className={labelClass}>
                  {t("form.spentOn")}
                </label>
                <input
                  id="oc-spent-on"
                  type="date"
                  value={form.spentOn}
                  onChange={(e) => set("spentOn", e.target.value)}
                  className={inputClass}
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="oc-starts-on" className={labelClass}>
                  {t("form.startsOn")}
                </label>
                <input
                  id="oc-starts-on"
                  type="date"
                  value={form.startsOn}
                  onChange={(e) => set("startsOn", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="oc-ends-on" className={labelClass}>
                  {t("form.endsOn")}
                </label>
                <input
                  id="oc-ends-on"
                  type="date"
                  value={form.endsOn}
                  onChange={(e) => set("endsOn", e.target.value)}
                  className={inputClass}
                />
              </div>
              {!editing ? (
                <div className="sm:col-span-2">
                  <label htmlFor="oc-generate-until" className={labelClass}>
                    {t("form.generateUntil")}
                  </label>
                  <input
                    id="oc-generate-until"
                    type="date"
                    value={form.generateUntil}
                    onChange={(e) => set("generateUntil", e.target.value)}
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("form.generateUntilHint")}
                  </p>
                </div>
              ) : null}
            </>
          )}
          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.includesStaffCost}
                onChange={(e) => set("includesStaffCost", e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>{t("form.includesStaffCost")}</span>
            </label>
            {form.includesStaffCost ? (
              <p className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
                {t("doubleCountWarning")}
              </p>
            ) : null}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="oc-notes" className={labelClass}>
              {t("form.notes")}
            </label>
            <textarea
              id="oc-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
          >
            {t("actions.close")}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 motion-reduce:transition-none"
          >
            <Icon name="check" className="h-4 w-4" />
            {t("actions.save")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function GeneratePeriodsDialog({
  template,
  onClose,
  onSaved,
}: {
  template: OperatingCostTemplate;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("OperatingCosts");
  const [until, setUntil] = useState(monthBounds(2).end);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const generate = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = await generateOperatingTemplate(template.id, until);
      setResult(
        t("form.generatedResult", {
          created: data.created,
          skipped: data.skipped,
        }),
      );
      onSaved();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(
        code === "OPERATING_COST_TEMPLATE_INACTIVE"
          ? t("errors.templateInactive")
          : t("errors.saveFailed"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-soft-lg sm:p-6">
        <h2 className="text-base font-semibold">{t("form.generateTitle")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("form.generateBody", { name: template.name })}
        </p>
        {error ? (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}
        {result ? (
          <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {result}
          </div>
        ) : null}
        <div>
          <label htmlFor="oc-generate-until" className={labelClass}>
            {t("form.generateUntilLabel")}
          </label>
          <input
            id="oc-generate-until"
            type="date"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
          >
            {t("actions.close")}
          </button>
          <button
            type="button"
            disabled={saving || !until}
            onClick={generate}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 motion-reduce:transition-none"
          >
            <Icon name="plus" className="h-4 w-4" />
            {t("actions.generate")}
          </button>
        </div>
      </div>
    </div>
  );
}

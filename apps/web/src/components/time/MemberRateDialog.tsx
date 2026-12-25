"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { updateMemberRate } from "@/lib/time/api";
import type { MemberRate } from "@/lib/time/types";

/**
 * Edit one member's hourly rates + weekly capacity (FE-048).
 * Owner-only screen; empty rate field clears the rate (null).
 * Capacity is edited in hours and stored as minutes.
 */
export function MemberRateDialog({
  member,
  currency,
  onClose,
  onSaved,
}: {
  member: MemberRate;
  currency: string;
  onClose: () => void;
  onSaved: (updated: MemberRate) => void;
}) {
  const t = useTranslations("Time");
  const [costRate, setCostRate] = useState(
    member.cost_rate === null ? "" : String(member.cost_rate)
  );
  const [billableRate, setBillableRate] = useState(
    member.billable_rate === null ? "" : String(member.billable_rate)
  );
  const [capacityHours, setCapacityHours] = useState(
    member.weekly_capacity_minutes === null
      ? ""
      : String(member.weekly_capacity_minutes / 60)
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const parseRate = (value: string): number | null | undefined => {
    if (value.trim() === "") return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  const handleSave = async () => {
    const errors: Record<string, string> = {};
    const cost = parseRate(costRate);
    if (cost === undefined) errors.costRate = t("rates.errors.rateInvalid");
    const billable = parseRate(billableRate);
    if (billable === undefined) errors.billableRate = t("rates.errors.rateInvalid");
    const hours = capacityHours.trim() === "" ? null : Number(capacityHours);
    if (hours !== null && (!Number.isFinite(hours) || hours < 0 || hours > 168)) {
      errors.capacity = t("rates.errors.capacityInvalid");
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    setFormError(null);
    try {
      const updated = await updateMemberRate(member.membership_id, {
        cost_rate: cost,
        billable_rate: billable,
        ...(hours === null
          ? {}
          : { weekly_capacity_minutes: Math.round(hours * 60) }),
      });
      onSaved(updated);
      onClose();
    } catch (e) {
      const status = (e as { status?: number }).status;
      setFormError(
        status === 403
          ? t("rates.errors.forbidden")
          : e instanceof Error
            ? e.message
            : t("rates.errors.saveFailed")
      );
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    "w-full rounded-md border border-border bg-white px-3 py-2 text-sm tabular-nums";
  const labelCls = "block text-sm font-medium";
  const errorCls = "mt-1 text-xs text-red-600";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("rates.dialog.title", { name: member.name })}
        className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={member.name} seed={member.user_id} userId={member.user_id} surface="app" className="h-10 w-10 shrink-0 text-sm" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">
                {t("rates.dialog.title", { name: member.name })}
              </h2>
              <p className="truncate text-xs text-muted-foreground">{member.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t("actions.cancel")}
            className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm text-muted-foreground">
          {t("rates.dialog.description", { currency })}
        </p>

        {formError && (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
        )}

        <div>
          <label htmlFor="rate-cost" className={labelCls}>
            {t("rates.fields.costRate", { currency })}
          </label>
          <input
            id="rate-cost"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={costRate}
            onChange={(e) => setCostRate(e.target.value)}
            placeholder={t("rates.placeholders.costRate")}
            className={inputCls}
          />
          {fieldErrors.costRate && <p className={errorCls}>{fieldErrors.costRate}</p>}
        </div>

        <div>
          <label htmlFor="rate-billable" className={labelCls}>
            {t("rates.fields.billableRate", { currency })}
          </label>
          <input
            id="rate-billable"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={billableRate}
            onChange={(e) => setBillableRate(e.target.value)}
            placeholder={t("rates.placeholders.billableRate")}
            className={inputCls}
          />
          {fieldErrors.billableRate && <p className={errorCls}>{fieldErrors.billableRate}</p>}
        </div>

        <div>
          <label htmlFor="rate-capacity" className={labelCls}>
            {t("rates.fields.capacityHours")}
          </label>
          <input
            id="rate-capacity"
            type="number"
            min="0"
            max="168"
            step="any"
            inputMode="decimal"
            value={capacityHours}
            onChange={(e) => setCapacityHours(e.target.value)}
            placeholder={t("rates.placeholders.capacityHours")}
            className={inputCls}
          />
          {fieldErrors.capacity && <p className={errorCls}>{fieldErrors.capacity}</p>}
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex w-full items-center justify-center rounded-md border border-border bg-white px-4 py-2 text-sm font-medium sm:w-auto"
          >
            {t("actions.cancel")}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60 sm:w-auto"
          >
            <Icon name="check" className="h-4 w-4" />
            {t("actions.save")}
          </button>
        </div>
      </div>
    </div>
  );
}

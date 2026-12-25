"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import {
  createInternalActivity,
  listInternalActivities,
  updateInternalActivity,
} from "@/lib/time/api";
import type { InternalActivityCatalogue } from "@/lib/time/types";

/**
 * Internal-activity catalogue manager (Lat 2, BI-102): standard
 * activities are fixed; Owner/Admin add custom categories and
 * deactivate/reactivate them (never delete — old entries keep
 * their label).
 */
export function InternalActivitiesDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Time");
  const [catalogue, setCatalogue] = useState<InternalActivityCatalogue | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setCatalogue(await listInternalActivities(true));
    } catch {
      setError(t("activities.errors.loadFailed"));
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await createInternalActivity(name.trim());
      setName("");
      await load();
    } catch {
      setError(t("activities.errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (id: number, isActive: boolean) => {
    setError(null);
    try {
      await updateInternalActivity(id, { is_active: !isActive });
      await load();
    } catch {
      setError(t("activities.errors.saveFailed"));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg">
        <h2 className="text-lg font-semibold">{t("activities.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("activities.description")}</p>
        {error && (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t("activities.standard")}</h3>
          <div className="flex flex-wrap gap-1.5">
            {(catalogue?.standard ?? []).map((key) => (
              <span
                key={key}
                className="whitespace-nowrap rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
              >
                {t(`internalActivities.${key}`)}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t("activities.custom")}</h3>
          {(catalogue?.custom ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("activities.emptyCustom")}</p>
          ) : (
            <ul className="space-y-1.5">
              {(catalogue?.custom ?? []).map((c) => (
                <li
                  key={c.id}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2"
                >
                  <span
                    className={`min-w-0 truncate text-sm font-medium ${
                      c.is_active ? "" : "text-muted-foreground line-through"
                    }`}
                  >
                    {c.name}
                  </span>
                  {catalogue?.can_manage && (
                    <button
                      type="button"
                      onClick={() => toggle(c.id, c.is_active)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                        c.is_active
                          ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                          : "border-border hover:bg-accent"
                      }`}
                    >
                      <Icon name={c.is_active ? "eye-off" : "eye"} className="h-3.5 w-3.5" />
                      {c.is_active ? t("activities.deactivate") : t("activities.activate")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        {catalogue?.can_manage && (
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("activities.addLabel")}</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("activities.addPlaceholder")}
                maxLength={100}
                className="min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={saving || !name.trim()}
                onClick={add}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                <Icon name="plus" className="h-4 w-4" />
                {t("activities.add")}
              </button>
            </div>
          </div>
        )}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-md border border-border px-4 py-2 text-sm"
          >
            {t("actions.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}

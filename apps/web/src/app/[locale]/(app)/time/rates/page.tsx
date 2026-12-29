"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { MemberRateDialog } from "@/components/time/MemberRateDialog";
import { useAuth } from "@/lib/auth";
import { formatMoney } from "@/lib/currency";
import { useRouter } from "@/i18n/routing";
import { formatMinutes, listMemberRates } from "@/lib/time/api";
import type { MemberRate } from "@/lib/time/types";

/**
 * Member hourly rates + weekly capacity settings (FE-048, DEC-041
 * RC-2). Owner-only this round: the tab is hidden without
 * time.rates.view and the API answers 403 to anyone else.
 */
export default function MemberRatesPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Time");
  const teams = useTranslations("Teams");

  const [rows, setRows] = useState<MemberRate[]>([]);
  const [currency, setCurrency] = useState("");
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [editing, setEditing] = useState<MemberRate | null>(null);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listMemberRates();
      setRows(res.data || []);
      setCurrency(res.currency || "");
      setHasLoaded(true);
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("rates.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);

  if (isLoading || !session) {
    // FIX-096 static frame: title and currency-free description
    // render immediately; only the rows are a skeleton.
    return (
      <div className="space-y-6" aria-busy="true">
        <div>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{t("rates.title")}</h1>
            <HelpHint topic="memberRates" />
          </div>
          <p className="text-sm text-muted-foreground">{t("rates.subtitleNoCurrency")}</p>
        </div>
        <div className="min-h-[320px]">
          <div className="hidden lg:block">
            <DataTableSkeleton columns={["w-[28%]", "w-[20%]", "w-[20%]", "w-[16%]", "w-[16%]"]} />
          </div>
          <div className="space-y-3 lg:hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} aria-hidden className="rounded-card bg-card p-4 shadow-soft">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                  <Skeleton className="h-8 w-16" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const header = (
    <div>
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight">{t("rates.title")}</h1>
        <HelpHint topic="memberRates" />
      </div>
      <p className="text-sm text-muted-foreground">
        {currency
          ? t("rates.subtitle", { currency })
          : t("rates.subtitleNoCurrency")}
      </p>
    </div>
  );

  if (forbidden) {
    return (
      <div className="space-y-6">
        {header}
        <Forbidden />
      </div>
    );
  }

  const rateCell = (value: number | null) =>
    value === null ? (
      <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
        {t("rates.notSet")}
      </span>
    ) : (
      <span className="tabular-nums">
        {t("rates.perHour", { amount: formatMoney(value, currency || "USD", locale) ?? String(value) })}
      </span>
    );

  const memberCell = (r: MemberRate) => (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={r.name} seed={r.user_id} userId={r.user_id} surface="app" className="h-9 w-9 shrink-0 text-xs" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium leading-snug text-foreground">{r.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {r.roles.map((role) => teams(`roles.${role}`)).join(" · ") || r.email}
        </span>
      </span>
    </span>
  );

  const rowActions = (r: MemberRate) => (
    <ActionMenu
      items={[
        {
          label: t("actions.edit"),
          icon: "pencil",
          onClick: () => setEditing(r),
        },
      ]}
    />
  );

  return (
    <div className="space-y-6">
      {header}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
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
      {notice && !error && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>
      )}

      <div className="min-h-[320px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton columns={["w-[28%]", "w-[20%]", "w-[20%]", "w-[16%]", "w-[16%]"]} />
              </div>
              <div className="space-y-3 lg:hidden">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} aria-hidden className="rounded-card bg-card p-4 shadow-soft">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="h-3 w-2/3" />
                      </div>
                      <Skeleton className="h-8 w-16" />
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="min-h-[240px]" />
          )
        ) : rows.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="wallet" className="h-8 w-8 text-muted-foreground" />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("rates.empty.title")}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("rates.empty.description")}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block">
              <DataTable
                columns={[
                  {
                    key: "member",
                    header: t("fields.member"),
                    width: "w-[28%]",
                    render: memberCell,
                  },
                  {
                    key: "costRate",
                    header: t("rates.fields.costRateShort"),
                    width: "w-[20%]",
                    render: (r) => rateCell(r.cost_rate),
                  },
                  {
                    key: "billableRate",
                    header: t("rates.fields.billableRateShort"),
                    width: "w-[20%]",
                    render: (r) => rateCell(r.billable_rate),
                  },
                  {
                    key: "capacity",
                    header: t("rates.fields.capacity"),
                    width: "w-[16%]",
                    cellClassName: "tabular-nums",
                    render: (r) =>
                      r.weekly_capacity_minutes === null
                        ? "—"
                        : t("rates.capacityPerWeek", {
                            duration: formatMinutes(r.weekly_capacity_minutes),
                          }),
                  },
                  {
                    key: "actions",
                    header: "",
                    width: "w-[16%]",
                    render: rowActions,
                  },
                ]}
                rows={rows}
                rowKey={(r) => r.membership_id}
              />
            </div>
            <div className="space-y-3 lg:hidden">
              {rows.map((r) => (
                <div
                  key={r.membership_id}
                  className="min-w-0 rounded-card bg-card p-4 text-card-foreground shadow-soft"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    {memberCell(r)}
                    <span className="shrink-0">{rowActions(r)}</span>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="min-w-0 rounded-lg bg-muted/40 px-2 py-2">
                      <dt className="truncate text-[11px] text-muted-foreground">
                        {t("rates.fields.costRateShort")}
                      </dt>
                      <dd className="truncate text-sm font-semibold">{rateCell(r.cost_rate)}</dd>
                    </div>
                    <div className="min-w-0 rounded-lg bg-muted/40 px-2 py-2">
                      <dt className="truncate text-[11px] text-muted-foreground">
                        {t("rates.fields.billableRateShort")}
                      </dt>
                      <dd className="truncate text-sm font-semibold">{rateCell(r.billable_rate)}</dd>
                    </div>
                    <div className="min-w-0 rounded-lg bg-muted/40 px-2 py-2">
                      <dt className="truncate text-[11px] text-muted-foreground">
                        {t("rates.fields.capacity")}
                      </dt>
                      <dd className="text-sm font-semibold tabular-nums">
                        {r.weekly_capacity_minutes === null
                          ? "—"
                          : formatMinutes(r.weekly_capacity_minutes)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {editing && (
        <MemberRateDialog
          member={editing}
          currency={currency}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setRows((prev) =>
              prev.map((r) => (r.membership_id === updated.membership_id ? updated : r))
            );
            setNotice(t("rates.saved"));
          }}
        />
      )}
    </div>
  );
}

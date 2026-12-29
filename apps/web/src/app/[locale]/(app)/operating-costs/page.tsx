"use client";

/**
 * Lat 3 (BI-103, DEC-045) agency operating-cost ledger. Owner-only
 * money: the sidebar entry hides without operating_costs.view and
 * this page answers the shared 403 state on a direct link, while
 * the backend enforces the same gate on API/drill-down/CSV.
 * Records table on desktop, cards on mobile; geometry-matched
 * skeleton on cold load (DEC-046).
 */
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Select } from "@/components/ui/Select";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { Skeleton } from "@/components/ui/Skeleton";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  GeneratePeriodsDialog,
  OperatingCostFormDialog,
} from "@/components/operating-costs/OperatingCostDialogs";
import { formatMoney } from "@/lib/currency";
import {
  cancelOperatingCost,
  listOperatingCosts,
  listOperatingTemplates,
  operatingCostsExportUrl,
  reactivateOperatingCost,
  updateOperatingTemplate,
  type OperatingCostParams,
} from "@/lib/operating-costs/api";
import {
  OPERATING_CATEGORIES,
  type OperatingCost,
  type OperatingCostList,
  type OperatingCostTemplate,
} from "@/lib/operating-costs/types";

function currentMonth(): { from: string; to: string } {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: fmt(from), to: fmt(to) };
}

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-card bg-card p-4 shadow-soft sm:p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-7 w-28" />
            <Skeleton className="mt-2 h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-card bg-card shadow-soft">
        <div className="flex gap-4 px-4 py-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-3 flex-1" />
          ))}
        </div>
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="flex gap-4 border-t border-slate-100 px-4 py-3">
            <Skeleton className="h-4 max-w-[40%] flex-1" />
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-4 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OperatingCostsPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("OperatingCosts");
  const confirmAction = useConfirm();
  const [tab, setTab] = useState<"records" | "templates">("records");
  const [params, setParams] = useState<OperatingCostParams>(() => ({
    ...currentMonth(),
    status: "all",
  }));
  const [draft, setDraft] = useState<OperatingCostParams>(params);
  const [data, setData] = useState<OperatingCostList | null>(null);
  const [templates, setTemplates] = useState<OperatingCostTemplate[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordDialog, setRecordDialog] = useState<
    { record: OperatingCost | null } | null
  >(null);
  const [templateDialog, setTemplateDialog] = useState<
    { template: OperatingCostTemplate | null } | null
  >(null);
  const [generateFor, setGenerateFor] = useState<OperatingCostTemplate | null>(null);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const canView =
    session?.user.permissions.includes("operating_costs.view") ?? false;

  const load = useCallback(async () => {
    if (!canView) return;
    setError(null);
    try {
      const [list, templateList] = await Promise.all([
        listOperatingCosts(params),
        listOperatingTemplates(),
      ]);
      setData(list);
      setTemplates(templateList.rows);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [canView, params, t]);

  useEffect(() => {
    load();
  }, [load]);

  // FIX-096 static frame: filter labels are static text, so the
  // disabled filter form renders from the first frame (session
  // gate and data load alike); only summary/table are skeletons.
  const staticFilterForm = (
    <div className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-soft sm:flex-row sm:flex-wrap sm:items-end">
      <div className="min-w-0 flex-1 sm:max-w-44">
        <label htmlFor="oc-from" className="mb-1 block text-sm font-medium">
          {t("filters.from")}
        </label>
        <input id="oc-from" type="date" value={draft.from ?? ""} disabled className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm" />
      </div>
      <div className="min-w-0 flex-1 sm:max-w-44">
        <label htmlFor="oc-to" className="mb-1 block text-sm font-medium">
          {t("filters.to")}
        </label>
        <input id="oc-to" type="date" value={draft.to ?? ""} disabled className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm" />
      </div>
      <div className="min-w-0 flex-1 sm:max-w-52">
        <label htmlFor="oc-filter-category" className="mb-1 block text-sm font-medium">
          {t("filters.category")}
        </label>
        <Select
          id="oc-filter-category"
          value={draft.category ?? ""}
          onValueChange={() => {}}
          disabled
          ariaLabel={t("filters.category")}
          options={[
            { value: "", label: t("filters.allCategories") },
            ...OPERATING_CATEGORIES.map((category) => ({
              value: category,
              label: t(`categories.${category}`),
            })),
          ]}
        />
      </div>
      <div className="min-w-0 flex-1 sm:max-w-44">
        <label htmlFor="oc-filter-status" className="mb-1 block text-sm font-medium">
          {t("filters.status")}
        </label>
        <Select
          id="oc-filter-status"
          value={draft.status ?? "all"}
          onValueChange={() => {}}
          disabled
          ariaLabel={t("filters.status")}
          options={[
            { value: "all", label: t("statuses.all") },
            { value: "active", label: t("statuses.active") },
            { value: "cancelled", label: t("statuses.cancelled") },
          ]}
        />
      </div>
      <button type="button" disabled className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground opacity-50">
        <Icon name="check" className="h-4 w-4" />
        {t("filters.apply")}
      </button>
      <button type="button" disabled className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium opacity-50">
        <Icon name="rotate-ccw" className="h-4 w-4" />
        {t("filters.reset")}
      </button>
    </div>
  );

  if (isLoading || !session) {
    return (
      <div className="space-y-4 sm:space-y-6" aria-busy="true">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
              <HelpHint topics={["biOperatingProfit"]} />
            </div>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {t("subtitle")} {t("ownerOnlyNote")}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium opacity-50">
              <Icon name="download" className="h-4 w-4" />
              {t("actions.exportCsv")}
            </button>
            <button type="button" disabled className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground opacity-50">
              <Icon name="plus" className="h-4 w-4" />
              {t("actions.add")}
            </button>
          </div>
        </div>
        <div className="scrollbar-thin flex gap-2 overflow-x-auto overflow-y-hidden border-b border-slate-100">
          {(["records", "templates"] as const).map((key) => (
            <button
              key={key}
              type="button"
              disabled
              className={`-mb-px inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
                tab === key
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground"
              }`}
            >
              {t(`tabs.${key}`)}
            </button>
          ))}
        </div>
        {staticFilterForm}
        <PageSkeleton />
      </div>
    );
  }
  if (!canView || forbidden) return <Forbidden />;

  const currency = data?.currency || session.agency.base_currency || "USD";
  const money = (value: string | null, cur = currency) =>
    formatMoney(value, cur, locale) ?? "—";
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
      new Date(`${value}T00:00:00`),
    );

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    setParams(draft);
  };
  const resetFilters = () => {
    const next = { ...currentMonth(), status: "all" };
    setDraft(next);
    setParams(next);
  };

  const recordActions = (row: OperatingCost) => [
    {
      label: t("actions.edit"),
      icon: "pencil",
      onClick: () => setRecordDialog({ record: row }),
    },
    row.status === "active"
      ? {
          label: t("actions.cancelRecord"),
          icon: "trash-2",
          danger: true,
          onClick: async () => {
            const ok = await confirmAction(t("actions.confirmCancelBody"), {
              title: t("actions.confirmCancelTitle"),
              confirmLabel: t("actions.confirmCancel"),
            });
            if (!ok) return;
            await cancelOperatingCost(row.id);
            load();
          },
        }
      : {
          label: t("actions.reactivate"),
          icon: "rotate-ccw",
          onClick: async () => {
            await reactivateOperatingCost(row.id);
            load();
          },
        },
  ];

  const templateActions = (row: OperatingCostTemplate) => [
    {
      label: t("actions.edit"),
      icon: "pencil",
      onClick: () => setTemplateDialog({ template: row }),
    },
    {
      label: t("actions.generate"),
      icon: "plus",
      onClick: () => setGenerateFor(row),
      disabled: !row.is_active,
    },
    {
      label: row.is_active ? t("actions.deactivate") : t("actions.activate"),
      icon: row.is_active ? "eye-off" : "eye",
      onClick: async () => {
        await updateOperatingTemplate(row.id, { is_active: !row.is_active });
        load();
      },
    },
  ];

  const statusChip = (status: OperatingCost["status"]) => (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
        status === "active"
          ? "bg-emerald-50 text-emerald-700"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {t(`statuses.${status}`)}
    </span>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
            <HelpHint topics={["biOperatingProfit"]} />
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {t("subtitle")} {t("ownerOnlyNote")}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href={operatingCostsExportUrl({ ...params, locale })}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
          >
            <Icon name="download" className="h-4 w-4" />
            {t("actions.exportCsv")}
          </a>
          <button
            type="button"
            onClick={() =>
              tab === "records"
                ? setRecordDialog({ record: null })
                : setTemplateDialog({ template: null })
            }
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 motion-reduce:transition-none"
          >
            <Icon name="plus" className="h-4 w-4" />
            {tab === "records" ? t("actions.add") : t("actions.addTemplate")}
          </button>
        </div>
      </div>

      <div className="scrollbar-thin flex gap-2 overflow-x-auto overflow-y-hidden border-b border-slate-100">
        {(["records", "templates"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`-mb-px inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors motion-reduce:transition-none ${
              tab === key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t(`tabs.${key}`)}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {loading && !data ? (
        <>
          {tab === "records" ? staticFilterForm : null}
          <PageSkeleton />
        </>
      ) : tab === "records" && data ? (
        <>
          <form
            onSubmit={applyFilters}
            className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-soft sm:flex-row sm:flex-wrap sm:items-end"
          >
            <div className="min-w-0 flex-1 sm:max-w-44">
              <label htmlFor="oc-from" className="mb-1 block text-sm font-medium">
                {t("filters.from")}
              </label>
              <input
                id="oc-from"
                type="date"
                value={draft.from ?? ""}
                onChange={(e) => setDraft({ ...draft, from: e.target.value })}
                className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0 flex-1 sm:max-w-44">
              <label htmlFor="oc-to" className="mb-1 block text-sm font-medium">
                {t("filters.to")}
              </label>
              <input
                id="oc-to"
                type="date"
                value={draft.to ?? ""}
                onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                className="w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0 flex-1 sm:max-w-52">
              <label htmlFor="oc-filter-category" className="mb-1 block text-sm font-medium">
                {t("filters.category")}
              </label>
              <Select
                id="oc-filter-category"
                value={draft.category ?? ""}
                onValueChange={(v) =>
                  setDraft({ ...draft, category: v || undefined })
                }
                ariaLabel={t("filters.category")}
                options={[
                  { value: "", label: t("filters.allCategories") },
                  ...OPERATING_CATEGORIES.map((category) => ({
                    value: category,
                    label: t(`categories.${category}`),
                  })),
                ]}
              />
            </div>
            <div className="min-w-0 flex-1 sm:max-w-44">
              <label htmlFor="oc-filter-status" className="mb-1 block text-sm font-medium">
                {t("filters.status")}
              </label>
              <Select
                id="oc-filter-status"
                value={draft.status ?? "all"}
                onValueChange={(v) => setDraft({ ...draft, status: v })}
                ariaLabel={t("filters.status")}
                options={[
                  { value: "all", label: t("statuses.all") },
                  { value: "active", label: t("statuses.active") },
                  { value: "cancelled", label: t("statuses.cancelled") },
                ]}
              />
            </div>
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 motion-reduce:transition-none"
            >
              <Icon name="check" className="h-4 w-4" />
              {t("filters.apply")}
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-accent motion-reduce:transition-none"
            >
              <Icon name="rotate-ccw" className="h-4 w-4" />
              {t("filters.reset")}
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <div className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5">
              <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("summary.total")}
              </p>
              <p className="mt-2 truncate text-2xl font-semibold tabular-nums">
                {money(data.total)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("summary.count", { count: data.active_count })}
              </p>
            </div>
            {data.by_category
              .filter((row) => row.count > 0)
              .slice(0, 3)
              .map((row) => (
                <div
                  key={row.category}
                  className="min-w-0 rounded-card bg-card p-4 shadow-soft sm:p-5"
                >
                  <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t(`categories.${row.category}`)}
                  </p>
                  <p className="mt-2 truncate text-2xl font-semibold tabular-nums">
                    {money(row.total)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("summary.count", { count: row.count })}
                  </p>
                </div>
              ))}
          </div>

          {data.rows.length === 0 ? (
            <div className="flex min-h-[160px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
              <p className="max-w-xl text-sm text-muted-foreground">{t("empty")}</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
                <table className="w-full table-fixed border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50/60">
                      {[
                        ["table.name", "w-[28%] text-left"],
                        ["table.category", "w-[16%] text-left"],
                        ["table.period", "w-[22%] text-left"],
                        ["table.spentOn", "w-[14%] text-left"],
                        ["table.amount", "w-[16%] text-right"],
                      ].map(([key, cls]) => (
                        <th
                          key={key}
                          className={`${cls} truncate whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`}
                        >
                          {t(key)}
                        </th>
                      ))}
                      <th className="w-[4%] px-2 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.rows.map((row) => (
                      <tr
                        key={row.id}
                        className={`hover:bg-slate-50/60 ${row.status === "cancelled" ? "opacity-60" : ""}`}
                      >
                        <td className="min-w-0 px-4 py-3">
                          <p className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-medium">{row.name}</span>
                            {statusChip(row.status)}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.template_name
                              ? `${t("table.template")}: ${row.template_name}`
                              : (row.notes ?? "—")}
                            {row.includes_staff_cost
                              ? ` · ${t("staffCostChip")}`
                              : ""}
                          </p>
                        </td>
                        <td className="truncate px-4 py-3">
                          {t(`categories.${row.category}`)}
                        </td>
                        <td className="truncate px-4 py-3 tabular-nums">
                          {date(row.period_start)} – {date(row.period_end)}
                        </td>
                        <td className="truncate px-4 py-3 tabular-nums">
                          {date(row.spent_on)}
                        </td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {money(row.converted_amount)}
                          {row.currency !== currency ? (
                            <span className="block truncate text-xs font-normal text-muted-foreground">
                              {money(row.amount, row.currency)}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2 py-3 text-right">
                          <ActionMenu items={recordActions(row)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="space-y-3 md:hidden">
                {data.rows.map((row) => (
                  <article
                    key={row.id}
                    className={`min-w-0 rounded-card bg-card p-4 shadow-soft ${row.status === "cancelled" ? "opacity-60" : ""}`}
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{row.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {t(`categories.${row.category}`)} · {date(row.period_start)} –{" "}
                          {date(row.period_end)}
                        </p>
                      </div>
                      <ActionMenu items={recordActions(row)} />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {statusChip(row.status)}
                      {row.includes_staff_cost ? (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                          {t("staffCostChip")}
                        </span>
                      ) : null}
                      <span className="ml-auto text-base font-semibold tabular-nums">
                        {money(row.converted_amount)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      ) : tab === "templates" && templates ? (
        templates.length === 0 ? (
          <div className="flex min-h-[160px] items-center justify-center rounded-card bg-card p-6 text-center shadow-soft">
            <p className="max-w-xl text-sm text-muted-foreground">
              {t("emptyTemplates")}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-card bg-card shadow-soft md:block">
              <table className="w-full table-fixed border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50/60">
                    {[
                      ["templateTable.name", "w-[28%] text-left"],
                      ["templateTable.frequency", "w-[14%] text-left"],
                      ["templateTable.startsOn", "w-[20%] text-left"],
                      ["templateTable.amount", "w-[18%] text-right"],
                      ["templateTable.generated", "w-[16%] text-left"],
                    ].map(([key, cls]) => (
                      <th
                        key={key}
                        className={`${cls} truncate whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`}
                      >
                        {t(key)}
                      </th>
                    ))}
                    <th className="w-[4%] px-2 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {templates.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50/60 ${row.is_active ? "" : "opacity-60"}`}
                    >
                      <td className="min-w-0 px-4 py-3">
                        <p className="truncate font-medium">{row.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {t(`categories.${row.category}`)} ·{" "}
                          {t(`templateState.${row.is_active ? "active" : "inactive"}`)}
                          {row.includes_staff_cost ? ` · ${t("staffCostChip")}` : ""}
                        </p>
                      </td>
                      <td className="truncate px-4 py-3">
                        {t(`frequencies.${row.frequency}`)}
                      </td>
                      <td className="truncate px-4 py-3 tabular-nums">
                        {date(row.starts_on)}
                        {row.ends_on ? ` – ${date(row.ends_on)}` : ""}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {money(row.converted_amount)}
                      </td>
                      <td className="truncate px-4 py-3 text-xs text-muted-foreground">
                        {row.generated_count
                          ? t("generatedInfo", {
                              count: row.generated_count,
                              last: row.last_generated_period_start
                                ? date(row.last_generated_period_start)
                                : "—",
                            })
                          : t("generatedNone")}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <ActionMenu items={templateActions(row)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 md:hidden">
              {templates.map((row) => (
                <article
                  key={row.id}
                  className={`min-w-0 rounded-card bg-card p-4 shadow-soft ${row.is_active ? "" : "opacity-60"}`}
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{row.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t(`categories.${row.category}`)} ·{" "}
                        {t(`frequencies.${row.frequency}`)} · {date(row.starts_on)}
                      </p>
                    </div>
                    <ActionMenu items={templateActions(row)} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {row.generated_count
                        ? t("generatedInfo", {
                            count: row.generated_count,
                            last: row.last_generated_period_start
                              ? date(row.last_generated_period_start)
                              : "—",
                          })
                        : t("generatedNone")}
                    </span>
                    <span className="ml-auto text-base font-semibold tabular-nums text-foreground">
                      {money(row.converted_amount)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </>
        )
      ) : null}

      {recordDialog ? (
        <OperatingCostFormDialog
          kind="record"
          baseCurrency={currency}
          record={recordDialog.record}
          onClose={() => setRecordDialog(null)}
          onSaved={load}
        />
      ) : null}
      {templateDialog ? (
        <OperatingCostFormDialog
          kind="template"
          baseCurrency={currency}
          template={templateDialog.template}
          onClose={() => setTemplateDialog(null)}
          onSaved={load}
        />
      ) : null}
      {generateFor ? (
        <GeneratePeriodsDialog
          template={generateFor}
          onClose={() => setGenerateFor(null)}
          onSaved={load}
        />
      ) : null}
    </div>
  );
}

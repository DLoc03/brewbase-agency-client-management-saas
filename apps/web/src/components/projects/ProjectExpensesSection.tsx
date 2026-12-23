"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Skeleton, useDelayedSkeleton } from "@/components/ui/Skeleton";
import { ExpenseDialog } from "@/components/projects/ExpenseDialog";
import { formatMoney } from "@/lib/currency";
import { deleteProjectExpense, listProjectExpensesPage } from "@/lib/time/api";
import type {
  ExpenseCategory,
  ExpenseKind,
  ProjectExpense,
  ProjectExpenseTotals,
} from "@/lib/time/types";

const KINDS: ExpenseKind[] = ["pass_through", "internal"];
const CATEGORIES: ExpenseCategory[] = [
  "domain",
  "hosting",
  "stock",
  "printing",
  "outsourcing",
  "other",
];

/**
 * Project expenses section on the project detail (FE-049, DEC-041
 * RC-3): pass-through costs paid on the client's behalf beside
 * internal project costs, with private receipts. Billed expenses
 * are locked and expose no edit/delete actions.
 */
export function ProjectExpensesSection({
  projectId,
  baseCurrency,
  canManage,
  onChanged,
}: {
  projectId: number;
  baseCurrency: string;
  canManage: boolean;
  /** Called after an expense is saved/deleted so sibling aggregates
   *  (profitability) refetch instead of showing stale totals. */
  onChanged?: () => void;
}) {
  const locale = useLocale();
  const t = useTranslations("Time");
  const confirmAction = useConfirm();

  const [rows, setRows] = useState<ProjectExpense[]>([]);
  const [totals, setTotals] = useState<ProjectExpenseTotals | null>(null);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogExpense, setDialogExpense] = useState<ProjectExpense | null | "new">(
    null
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listProjectExpensesPage(projectId, {
        kind: kind || undefined,
        category: category || undefined,
        page,
        per_page: perPage,
      });
      setRows(res.data || []);
      setTotals(res.totals ?? null);
      setTotal(res.meta?.total ?? res.data?.length ?? 0);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("expenses.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [projectId, kind, category, page, perPage, t]);

  useEffect(() => {
    load();
  }, [load]);

  const showSkeleton = useDelayedSkeleton(loading && !hasLoaded);

  const money = (value: string | number | null | undefined, currency = baseCurrency) =>
    formatMoney(value, currency, locale) ?? "—";

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(`${iso}T00:00:00`));

  const kindChip = (value: ExpenseKind) => (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
        value === "pass_through"
          ? "bg-sky-100 text-sky-800"
          : "bg-slate-100 text-slate-700"
      }`}
    >
      {t(`expenses.kind.${value}`)}
    </span>
  );

  const amountCell = (r: ProjectExpense) => (
    <span className="block min-w-0">
      <span className="block truncate font-medium tabular-nums">
        {money(r.converted_amount)}
      </span>
      {r.currency !== baseCurrency && (
        <span className="block truncate text-xs text-muted-foreground tabular-nums">
          {money(r.amount, r.currency)}
        </span>
      )}
      {Number(r.markup_percent) > 0 && (
        <span className="block truncate text-xs text-muted-foreground tabular-nums">
          +{Number(r.markup_percent)}%
        </span>
      )}
    </span>
  );

  const descriptionCell = (r: ProjectExpense) => (
    <span className="block min-w-0">
      <span className="block truncate font-medium text-foreground" title={r.description}>
        {r.description}
      </span>
      <span className="block truncate text-xs text-muted-foreground">
        {t(`expenses.category.${r.category}`)}
        {r.recorded_by ? ` · ${r.recorded_by.name}` : ""}
      </span>
    </span>
  );

  const handleDelete = async (r: ProjectExpense) => {
    if (!(await confirmAction(t("expenses.confirmDelete"), { intent: "delete" }))) {
      return;
    }
    try {
      await deleteProjectExpense(projectId, r.id);
      setNotice(t("expenses.deleted"));
      await load();
      onChanged?.();
    } catch (e) {
      const err = e as { code?: string };
      setError(
        err.code === "EXPENSE_BILLED_LOCKED"
          ? t("expenses.errors.billedLocked")
          : e instanceof Error
            ? e.message
            : t("expenses.errors.deleteFailed")
      );
    }
  };

  const rowActions = (r: ProjectExpense) => {
    const items = [];
    if (r.has_receipt) {
      items.push({
        label: t("expenses.downloadReceipt"),
        icon: "download",
        onClick: () => {
          window.location.href = `/api/projects/${projectId}/expenses/${r.id}/receipt`;
        },
      });
    }
    if (canManage && !r.billed) {
      items.push(
        { label: t("actions.edit"), icon: "pencil", onClick: () => setDialogExpense(r) },
        {
          label: t("actions.delete"),
          icon: "trash-2",
          danger: true,
          onClick: () => handleDelete(r),
        }
      );
    }
    if (items.length === 0) return null;
    return <ActionMenu items={items} />;
  };

  const statusCell = (r: ProjectExpense) =>
    r.billed ? (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
        <Icon name="lock" className="h-3 w-3" />
        {t("expenses.badges.billed")}
      </span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  return (
    <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
      <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-lg font-semibold">{t("expenses.title")}</h2>
            <HelpHint topic="projectExpenses" />
          </div>
          <p className="text-sm text-muted-foreground">{t("expenses.description")}</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setDialogExpense("new")}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground sm:w-auto"
          >
            <Icon name="plus" className="h-4 w-4" />
            {t("expenses.add")}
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
      {notice && !error && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {hasLoaded && totals && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(
            [
              ["receipt", t("expenses.totals.passThrough"), money(totals.pass_through_total)],
              ["wallet", t("expenses.totals.internal"), money(totals.internal_total)],
            ] as const
          ).map(([icon, label, value]) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-card bg-slate-50 px-4 py-3"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                <Icon name={icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs text-muted-foreground">{label}</span>
                <span className="block truncate text-lg font-semibold tabular-nums">
                  {value}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <Select
          value={kind}
          onValueChange={(v) => {
            setKind(v);
            setPage(1);
          }}
          options={[
            { value: "", label: t("expenses.filters.allKinds") },
            ...KINDS.map((k) => ({ value: k, label: t(`expenses.kind.${k}`) })),
          ]}
          ariaLabel={t("expenses.fields.kind")}
          className="w-full sm:w-[200px]"
        />
        <Select
          value={category}
          onValueChange={(v) => {
            setCategory(v);
            setPage(1);
          }}
          options={[
            { value: "", label: t("expenses.filters.allCategories") },
            ...CATEGORIES.map((c) => ({
              value: c,
              label: t(`expenses.category.${c}`),
            })),
          ]}
          ariaLabel={t("expenses.fields.category")}
          className="w-full sm:w-[200px]"
        />
      </div>

      <div className="mt-4 min-h-[240px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton
                  columns={["w-[30%]", "w-[14%]", "w-[18%]", "w-[14%]", "w-[14%]", "w-[10%]"]}
                  framed={false}
                />
              </div>
              <div className="space-y-3 lg:hidden">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} aria-hidden className="rounded-card bg-slate-50 p-4">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-3 w-2/3" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="min-h-[240px]" />
          )
        ) : rows.length === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="receipt" className="h-8 w-8 text-muted-foreground" />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("expenses.empty.title")}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("expenses.empty.description")}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block">
              <DataTable
                framed={false}
                columns={[
                  {
                    key: "description",
                    header: t("expenses.fields.description"),
                    width: "w-[30%]",
                    render: descriptionCell,
                  },
                  {
                    key: "kind",
                    header: t("expenses.fields.kind"),
                    width: "w-[14%]",
                    render: (r) => kindChip(r.kind),
                  },
                  {
                    key: "amount",
                    header: t("expenses.fields.amount"),
                    width: "w-[18%]",
                    render: amountCell,
                  },
                  {
                    key: "date",
                    header: t("expenses.fields.date"),
                    width: "w-[14%]",
                    cellClassName: "tabular-nums whitespace-nowrap",
                    render: (r) => formatDate(r.spent_on),
                  },
                  {
                    key: "status",
                    header: t("expenses.fields.status"),
                    width: "w-[14%]",
                    render: statusCell,
                  },
                  {
                    key: "actions",
                    header: "",
                    width: "w-[10%]",
                    render: rowActions,
                  },
                ]}
                rows={rows}
                rowKey={(r) => r.id}
              />
            </div>
            <div className="space-y-3 lg:hidden">
              {rows.map((r) => (
                <div
                  key={r.id}
                  className="min-w-0 rounded-card bg-slate-50 p-4 text-card-foreground"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    {descriptionCell(r)}
                    <span className="shrink-0">{rowActions(r)}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {kindChip(r.kind)}
                    {r.billed && statusCell(r)}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatDate(r.spent_on)}
                    </span>
                  </div>
                  <div className="mt-2">{amountCell(r)}</div>
                </div>
              ))}
            </div>
            {total > 0 && (
              <Pagination
                page={page}
                perPage={perPage}
                total={total}
                lastPage={lastPage}
                onPageChange={setPage}
                onPerPageChange={(v) => {
                  setPerPage(v);
                  setPage(1);
                }}
              />
            )}
          </>
        )}
      </div>

      {dialogExpense !== null && (
        <ExpenseDialog
          projectId={projectId}
          baseCurrency={baseCurrency}
          expense={dialogExpense === "new" ? null : dialogExpense}
          onClose={() => setDialogExpense(null)}
          onSaved={() => {
            setNotice(t("expenses.saved"));
            load();
            onChanged?.();
          }}
        />
      )}
    </section>
  );
}

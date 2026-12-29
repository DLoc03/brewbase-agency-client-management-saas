"use client";

/**
 * FIX-096 (Khoi A feedback): shared approval list for Workspace
 * and Portal, built to the approved preview — clickable summary
 * counts, title search, batch filter, priority/due/newest/oldest
 * sorting, batch grouping (status chip, x/y progress, collapse,
 * completed batches collapsed by default), flat view, legacy
 * "no batch" group last, load-more per batch.
 *
 * The parent owns fetching: `onQueryChange` fires (debounced for
 * search) with the contract query so the server can filter/sort/
 * paginate, `onLoadMore` fetches the next page. Rendering always
 * re-derives filter/sort/group client-side over the loaded items,
 * so the list stays correct when the API does not return the new
 * fields yet (counts/batches/meta all optional).
 *
 * Item rendering stays with the parent (`renderItem` returns the
 * <li>), keeping each surface's existing actions — create/edit
 * deadline/history on Workspace, respond + field validation on
 * Portal — exactly as they were. `ctx.grouped` tells the item
 * whether the batch chip is already in the group header.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import {
  APPROVAL_LIST_PER_PAGE,
  approvalBatchDisplayName,
  approvalCounts,
  collectApprovalBatches,
  dateOnlyInTimeZone,
  filterApprovalItems,
  formatDueDate,
  groupApprovalsByBatch,
  sortApprovalItems,
  type ApprovalBatchFields,
  type ApprovalCounts,
  type ApprovalListFields,
  type ApprovalListQuery,
  type ApprovalSort,
  type ApprovalStatusFilter,
  type ApprovalSurface,
  type ApprovalViewMode,
} from "@/lib/projects/approvals";

const GROUPS_PER_STEP = 4;
const FLAT_PER_STEP = 24;

const batchStatusClass: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700",
  changes_requested: "bg-amber-100 text-amber-800",
  completed: "bg-emerald-100 text-emerald-800",
};

const SUMMARY_DEFS: Array<{
  key: ApprovalStatusFilter;
  labelKey: string;
  dot: string;
}> = [
  { key: "all", labelKey: "summary.all", dot: "bg-slate-400" },
  { key: "action", labelKey: "summary.action", dot: "bg-red-600" },
  { key: "pending", labelKey: "summary.pending", dot: "bg-slate-500" },
  { key: "changes_requested", labelKey: "summary.changesRequested", dot: "bg-amber-600" },
  // Khoi B classification queue — Workspace only, filtered below.
  { key: "unclassified", labelKey: "summary.unclassified", dot: "bg-[#7B61FF]" },
  { key: "approved", labelKey: "summary.approved", dot: "bg-emerald-600" },
];

export interface ApprovalListItemContext {
  grouped: boolean;
}

export function ApprovalList<T extends ApprovalListFields>({
  surface,
  items,
  serverCounts,
  serverBatches,
  hasMore,
  loadingMore,
  timeZone,
  emptyLabel,
  onQueryChange,
  onLoadMore,
  renderItem,
}: {
  surface: ApprovalSurface;
  items: T[];
  /** Summary counts from the API when it returns them. */
  serverCounts?: ApprovalCounts | null;
  /** Batch list from the API when it returns one. */
  serverBatches?: ApprovalBatchFields[];
  /** Server has another page for the current query. */
  hasMore?: boolean;
  loadingMore?: boolean;
  timeZone?: string | null;
  /** Shown when the project has no approval requests at all. */
  emptyLabel: string;
  onQueryChange?: (query: ApprovalListQuery) => void;
  onLoadMore?: (query: ApprovalListQuery) => void;
  renderItem: (item: T, ctx: ApprovalListItemContext) => ReactNode;
}) {
  const c = useTranslations("Common");
  const tp = useTranslations("Projects");
  const locale = useLocale();

  const [filter, setFilter] = useState<ApprovalStatusFilter>("all");
  const [batchId, setBatchId] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ApprovalSort>("priority");
  const [view, setView] = useState<ApprovalViewMode>("group");
  const [shownGroups, setShownGroups] = useState(GROUPS_PER_STEP);
  const [shownFlat, setShownFlat] = useState(FLAT_PER_STEP);
  const [closedGroups, setClosedGroups] = useState<Set<string>>(new Set());
  const [openedGroups, setOpenedGroups] = useState<Set<string>>(new Set());

  const query: ApprovalListQuery = useMemo(
    () => ({
      filter,
      batchId,
      search: search.trim(),
      sort,
      page: 1,
      perPage: APPROVAL_LIST_PER_PAGE,
    }),
    [filter, batchId, search, sort],
  );

  // Server refetch on query change (search debounced); the first
  // render is the parent's initial load, already in flight.
  const onQueryChangeRef = useRef(onQueryChange);
  onQueryChangeRef.current = onQueryChange;
  const firstQueryRef = useRef(true);
  useEffect(() => {
    if (firstQueryRef.current) {
      firstQueryRef.current = false;
      return;
    }
    const timer = setTimeout(
      () => onQueryChangeRef.current?.(query),
      query.search ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [query]);

  const resetPaging = () => {
    setShownGroups(GROUPS_PER_STEP);
    setShownFlat(FLAT_PER_STEP);
  };

  const counts = serverCounts ?? approvalCounts(items, surface);
  const batches = useMemo(
    () => collectApprovalBatches(items, serverBatches ?? []),
    [items, serverBatches],
  );
  const hasLegacy = items.some(
    (i) => (i.delivery_batch?.id ?? i.delivery_batch_id ?? null) === null,
  );

  const filtered = useMemo(
    () => filterApprovalItems(items, query, surface),
    [items, query, surface],
  );
  const groups = useMemo(
    () => groupApprovalsByBatch(filtered, items, batches, sort, surface),
    [filtered, items, batches, sort, surface],
  );
  const flatItems = useMemo(
    () => sortApprovalItems(filtered, sort, surface),
    [filtered, sort, surface],
  );

  const batchName = (batch: ApprovalBatchFields | null) =>
    batch === null
      ? c("approvalList.legacyGroup")
      : approvalBatchDisplayName(
          batch,
          {
            autoWithDate: (date) => c("approvalList.batchAuto", { date }),
            auto: c("approvalList.batchAutoNoDate"),
          },
          (dateOnly) => formatDueDate(dateOnly, locale),
          timeZone,
        );

  // Surface identity: violet #7B61FF internal, agency brand Portal.
  const accentPill =
    surface === "portal"
      ? "border-[var(--brand-ink)] bg-[var(--brand-tint)] text-[var(--brand-ink)]"
      : "border-[#7B61FF] bg-[#7B61FF]/10 text-[#5B3DF0]";
  const accentBar = surface === "portal" ? "bg-[var(--brand)]" : "bg-[#7B61FF]";
  const accentText =
    surface === "portal" ? "text-[var(--brand-ink)]" : "text-[#5B3DF0]";
  const focusRing =
    surface === "portal"
      ? "focus:border-[var(--brand-ink)] focus:ring-[var(--brand-ink)]/30"
      : "focus:border-[#7B61FF] focus:ring-[#7B61FF]/30";
  const controlCls = `min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 outline-none focus:ring-2 ${focusRing}`;

  const isGroupClosed = (key: string, status: string) =>
    closedGroups.has(key) ||
    (status === "completed" && filter === "all" && !openedGroups.has(key));

  const toggleGroup = (key: string, wasClosed: boolean) => {
    setClosedGroups((prev) => {
      const next = new Set(prev);
      if (wasClosed) next.delete(key);
      else next.add(key);
      return next;
    });
    setOpenedGroups((prev) => {
      const next = new Set(prev);
      if (wasClosed) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const visibleGroups = groups.slice(0, shownGroups);
  const visibleFlat = flatItems.slice(0, shownFlat);
  const hiddenCount =
    view === "group"
      ? groups.length - visibleGroups.length
      : flatItems.length - visibleFlat.length;
  const showLoadMore = hiddenCount > 0 || !!hasMore;

  const handleLoadMore = () => {
    if (hiddenCount > 0) {
      if (view === "group") setShownGroups((n) => n + GROUPS_PER_STEP);
      else setShownFlat((n) => n + FLAT_PER_STEP);
      return;
    }
    onLoadMore?.(query);
  };

  if (items.length === 0 && (!serverCounts || serverCounts.all === 0)) {
    return <p className="text-sm text-slate-500">{emptyLabel}</p>;
  }

  return (
    <div className="text-sm">
      <p className="text-[13px] text-slate-500">
        {c(surface === "portal" ? "approvalList.subPortal" : "approvalList.subApp")}
      </p>

      {/* Summary counts — click to filter (preview pills). */}
      <div className="mt-3 flex flex-wrap gap-2">
        {SUMMARY_DEFS.filter(
          (def) => surface === "app" || def.key !== "unclassified",
        ).map((def) => {
          const active = filter === def.key;
          return (
            <button
              key={def.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setFilter(def.key);
                resetPaging();
              }}
              className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-[13px] transition-colors ${
                active
                  ? accentPill
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span aria-hidden className={`mr-1.5 h-[7px] w-[7px] rounded-full ${def.dot}`} />
              {c(`approvalList.${def.labelKey}`)}
              <span className="ml-1.5 font-semibold tabular-nums">{counts[def.key]}</span>
            </button>
          );
        })}
      </div>

      {/* Toolbar: search · batch · sort · grouped/flat. */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-y border-slate-200 bg-slate-50/60 px-2 py-2.5">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            resetPaging();
          }}
          placeholder={c("approvalList.searchPlaceholder")}
          aria-label={c("approvalList.searchPlaceholder")}
          className={`${controlCls} min-w-[140px] flex-1 basis-[180px]`}
        />
        <select
          value={batchId}
          onChange={(e) => {
            setBatchId(e.target.value);
            resetPaging();
          }}
          aria-label={c("approvalList.batchFilter")}
          className={`${controlCls} max-w-full flex-1 basis-[44%] sm:flex-none sm:basis-auto`}
        >
          <option value="all">{c("approvalList.batchAll")}</option>
          {batches.map((batch) => (
            <option key={batch.id} value={String(batch.id)}>
              {batchName(batch)}
            </option>
          ))}
          {hasLegacy && <option value="none">{c("approvalList.legacyGroup")}</option>}
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as ApprovalSort);
            resetPaging();
          }}
          aria-label={c("approvalList.sortLabel")}
          className={`${controlCls} max-w-full flex-1 basis-[44%] sm:flex-none sm:basis-auto`}
        >
          <option value="priority">{c("approvalList.sort.priority")}</option>
          <option value="due">{c("approvalList.sort.due")}</option>
          <option value="newest">{c("approvalList.sort.newest")}</option>
          <option value="oldest">{c("approvalList.sort.oldest")}</option>
        </select>
        <div
          role="group"
          aria-label={c("approvalList.viewLabel")}
          className="inline-flex gap-0.5 rounded-lg bg-slate-200/70 p-[3px]"
        >
          {(
            [
              ["group", "approvalList.view.group"],
              ["flat", "approvalList.view.flat"],
            ] as Array<[ApprovalViewMode, string]>
          ).map(([mode, labelKey]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={view === mode}
              onClick={() => {
                setView(mode);
                resetPaging();
              }}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                view === mode
                  ? "border border-slate-200 bg-white text-slate-900"
                  : "border border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {c(labelKey)}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="px-2 py-8 text-center text-[13px] text-slate-500">
          {c("approvalList.noMatch")}
        </p>
      ) : view === "flat" ? (
        <ul className="divide-y divide-slate-100">
          {visibleFlat.map((item) => renderItem(item, { grouped: false }))}
        </ul>
      ) : (
        <div>
          {visibleGroups.map((group) => {
            const closed = isGroupClosed(group.key, group.status);
            const sentDateOnly = dateOnlyInTimeZone(group.sentAt, timeZone);
            const percent =
              group.total > 0
                ? Math.round((group.approved / group.total) * 100)
                : 0;
            return (
              <div key={group.key} className="border-t border-slate-200 first:border-t-0">
                <button
                  type="button"
                  aria-expanded={!closed}
                  onClick={() => toggleGroup(group.key, closed)}
                  className="flex w-full min-w-0 items-center gap-2.5 bg-slate-50 px-2 py-2.5 text-left transition-colors hover:bg-slate-100/70 sm:px-3"
                >
                  <Icon
                    name="chevron-down"
                    className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${closed ? "-rotate-90" : ""}`}
                  />
                  <span className="min-w-0 truncate text-sm font-medium text-slate-900">
                    {batchName(group.batch)}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium leading-normal ${batchStatusClass[group.status]}`}
                  >
                    {tp(`portal.batchStatuses.${group.status}`)}
                  </span>
                  <span
                    aria-hidden
                    className="hidden h-[5px] min-w-[40px] max-w-[140px] flex-1 overflow-hidden rounded-full bg-slate-200 sm:block"
                  >
                    <span
                      className={`block h-full rounded-full ${accentBar}`}
                      style={{ width: `${percent}%` }}
                    />
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-slate-500">
                    {c("approvalList.groupProgress", {
                      done: group.approved,
                      total: group.total,
                    })}
                  </span>
                  {sentDateOnly && group.batch?.title && (
                    <span className="hidden shrink-0 whitespace-nowrap text-xs tabular-nums text-slate-500 md:inline">
                      {c("approvalList.groupSent", {
                        date: formatDueDate(sentDateOnly, locale),
                      })}
                    </span>
                  )}
                </button>
                {!closed && (
                  <ul className="divide-y divide-slate-100 sm:pl-4">
                    {group.items.map((item) => renderItem(item, { grouped: true }))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showLoadMore && filtered.length > 0 && (
        <button
          type="button"
          disabled={loadingMore}
          onClick={handleLoadMore}
          className={`block w-full border-t border-slate-200 px-3 py-3 text-center text-[13px] font-medium transition-colors hover:bg-slate-50 disabled:opacity-50 ${accentText}`}
        >
          {loadingMore
            ? c("approvalList.loadingMore")
            : hiddenCount > 0
              ? view === "group"
                ? c("approvalList.loadMoreGroups", {
                    shown: visibleGroups.length,
                    total: groups.length,
                  })
                : c("approvalList.loadMoreItems", {
                    shown: visibleFlat.length,
                    total: flatItems.length,
                  })
              : c(view === "group" ? "approvalList.loadMoreGroupsPlain" : "approvalList.loadMoreItemsPlain")}
        </button>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonCardGrid, useColdSkeleton } from "@/components/ui/Skeleton";
import { listPlatformUsersPage, usePlatformAuth } from "@/lib/platform";
import type { PlatformDirectoryUser, PlatformDirectoryUserStatus } from "@/lib/platform";

const PAGE = "w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8 2xl:px-12";
const CARD = "rounded-2xl bg-white shadow-soft";
const TABLE_COLUMNS = ["w-[34%]", "w-[18%]", "w-[24%]", "w-[24%]"];
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-100";

type UsersError = "forbidden" | "loadFailed";

const STATUS_STYLES: Record<PlatformDirectoryUserStatus, string> = {
  active: "bg-emerald-50 text-emerald-700",
  deactivated: "bg-red-50 text-red-700",
  agency_deleted: "bg-red-100 text-red-800",
  no_active_membership: "bg-slate-100 text-slate-600",
};

const STATUS_KEYS: Record<PlatformDirectoryUserStatus, string> = {
  active: "statuses.active",
  deactivated: "statuses.inactive",
  agency_deleted: "statuses.agencyDeleted",
  no_active_membership: "statuses.noActiveMembership",
};

/**
 * FIX-091 (PO follow-up): the Status column carries the person's
 * real platform situation — someone whose only agency was deleted
 * reads "Agency deleted" here, not "Active" beside a contradictory
 * membership summary. The deleted-agency chip that used to sit in
 * the Membership column is gone to avoid saying it twice.
 */
function StatusChip({ status }: { status: PlatformDirectoryUserStatus }) {
  const t = useTranslations("Platform.users");
  return (
    <span
      className={`inline-block max-w-full shrink-0 truncate whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {t(STATUS_KEYS[status])}
    </span>
  );
}

function UserCell({ user }: { user: PlatformDirectoryUser }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={user.name} seed={user.id} userId={user.id} surface="platform" className="h-9 w-9 text-sm" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
        <p className="truncate text-xs text-slate-500">{user.email}</p>
      </div>
    </div>
  );
}

export default function PlatformUsersPage() {
  const t = useTranslations("Platform.users");
  const locale = useLocale();
  const router = useRouter();
  const { session, isLoading: authLoading, hasPermission } = usePlatformAuth();

  const [users, setUsers] = useState<PlatformDirectoryUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<UsersError | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const canView = hasPermission("platform.users.view");

  // Debounce the search box so typing does not spam the API.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }),
    [locale]
  );
  const formatTime = useCallback(
    (value: string | null) => {
      if (!value) return "—";
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
    },
    [dateFormat]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPlatformUsersPage({
        page,
        per_page: perPage,
        search: search || undefined,
      });
      setUsers(res.data || []);
      setTotal(res.meta?.total ?? res.data?.length ?? 0);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
    } catch (e) {
      const err = e as Error & { code?: string; status?: number };
      setError(err.code === "FORBIDDEN" || err.status === 403 ? "forbidden" : "loadFailed");
    } finally {
      setLoading(false);
    }
  }, [page, perPage, search]);

  useEffect(() => {
    if (!session) {
      if (!authLoading) setLoading(false);
      return;
    }
    if (!canView) {
      setError("forbidden");
      setLoading(false);
      return;
    }
    void load();
  }, [session, authLoading, canView, load]);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const showSkeleton = useColdSkeleton(!hasLoaded && !error && (authLoading || loading));
  const refetching = loading && hasLoaded;

  return (
    <div className={PAGE} aria-busy={loading || authLoading}>
      <div className="mb-4 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <header className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t("title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
        </header>
        {canView && !error && (
          <div className="w-full shrink-0 sm:w-72">
            <label htmlFor="users-search" className="mb-1.5 block text-xs font-medium text-slate-500">
              {t("searchLabel")}
            </label>
            <input
              id="users-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className={INPUT}
            />
          </div>
        )}
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-4 text-sm text-red-700 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Icon name="alert-triangle" className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              <p>{error === "forbidden" ? t("errors.forbidden") : t("errors.loadFailed")}</p>
            </div>
            {error === "loadFailed" && (
              <button
                type="button"
                onClick={() => void load()}
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-800 shadow-soft-sm transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                <Icon name="rotate-ccw" className="h-4 w-4" />
                {t("retry")}
              </button>
            )}
          </div>
        </div>
      ) : showSkeleton ? (
        <>
          <div className="hidden lg:block" aria-hidden="true">
            <DataTableSkeleton columns={TABLE_COLUMNS} rows={8} />
          </div>
          <div className="lg:hidden" aria-hidden="true">
            <SkeletonCardGrid count={6} variant="lg3" />
          </div>
        </>
      ) : !hasLoaded ? (
        <div className="min-h-[320px]" aria-busy={loading || authLoading} />
      ) : users.length === 0 ? (
        <div className={`${CARD} flex min-h-[240px] flex-col items-center justify-center p-8 text-center`}>
          <Icon name="users" className="mb-3 h-8 w-8 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-900">{t("empty.title")}</h3>
          <p className="mt-1 text-sm text-slate-500">{t("empty.description")}</p>
        </div>
      ) : (
        <div
          aria-busy={refetching}
          className={refetching ? "pointer-events-none opacity-60 transition-opacity" : undefined}
        >
          <div className="hidden lg:block">
            <DataTable
              columns={[
                {
                  key: "user",
                  header: t("columns.user"),
                  width: TABLE_COLUMNS[0],
                  render: (user) => <UserCell user={user} />,
                },
                {
                  key: "status",
                  header: t("columns.status"),
                  width: TABLE_COLUMNS[1],
                  render: (user) => <StatusChip status={user.platform_status} />,
                },
                {
                  key: "memberships",
                  header: t("columns.memberships"),
                  width: TABLE_COLUMNS[2],
                  render: (user) => (
                    <span className="block truncate text-slate-600">
                      {t("membershipsSummary", {
                        active: user.active_memberships_count,
                        total: user.memberships_count,
                      })}
                    </span>
                  ),
                },
                {
                  key: "lastLogin",
                  header: t("columns.lastLogin"),
                  width: TABLE_COLUMNS[3],
                  render: (user) => (
                    <span className="block truncate text-slate-600" title={formatTime(user.last_login_at)}>
                      {formatTime(user.last_login_at)}
                    </span>
                  ),
                },
              ]}
              rows={users}
              rowKey={(user) => user.id}
              onRowClick={(user) => router.push(`/platform/users/${user.id}`)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:hidden">
            {users.map((user) => (
              <article
                key={user.id}
                className={`${CARD} min-w-0 cursor-pointer p-4`}
                onClick={() => router.push(`/platform/users/${user.id}`)}
              >
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <UserCell user={user} />
                  </div>
                  <StatusChip status={user.platform_status} />
                </div>
                <p className="mt-3 truncate text-xs text-slate-500">
                  {t("membershipsSummary", {
                    active: user.active_memberships_count,
                    total: user.memberships_count,
                  })}
                </p>
                <p className="mt-1 truncate text-xs text-slate-400">
                  {t("columns.lastLogin")}: {formatTime(user.last_login_at)}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      {hasLoaded && !error && total > 0 && (
        <div className="mt-4">
          <Pagination
            page={page}
            perPage={perPage}
            total={total}
            lastPage={lastPage}
            onPageChange={setPage}
            onPerPageChange={(n) => {
              setPerPage(n);
              setPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
}

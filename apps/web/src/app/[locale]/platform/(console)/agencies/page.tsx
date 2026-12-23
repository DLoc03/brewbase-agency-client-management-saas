"use client";

import { useEffect, useState } from "react";
import { usePlatformAuth } from "@/lib/platform";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonCardGrid, useColdSkeleton } from "@/components/ui/Skeleton";
import { statusBadgeClass } from "@/lib/status-colors";
import { listPlatformAgenciesPage } from "@/lib/platform";
import type { PlatformAgency } from "@/lib/platform";

export default function PlatformAgenciesPage() {
  const { session, hasPermission } = usePlatformAuth();
  const router = useRouter();
  const t = useTranslations("Platform.agencies");

  const [agencies, setAgencies] = useState<PlatformAgency[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);

  const canCreate = hasPermission("platform.agencies.create");

  const [deletedSlug, setDeletedSlug] = useState<string | null>(null);

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("deleted");
    if (slug) {
      setDeletedSlug(slug);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPlatformAgenciesPage({ page, per_page: perPage });
      setAgencies(res.data || []);
      setTotal(res.meta?.total ?? res.data?.length ?? 0);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "FORBIDDEN") {
        setError(t("errors.forbidden"));
      } else {
        setError(t("errors.loadFailed"));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, page, perPage]);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);
  const refetching = loading && hasLoaded;

  return (
    <div className="w-full px-6 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("title")}</h1>
          <p className="text-sm text-slate-500">{t("subtitle")}</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => router.push("/platform/agencies/new")}
            className="inline-flex items-center gap-2 rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white hover:bg-red-900"
          >
            <Icon name="plus" className="h-4 w-4" /> {t("actions.create")}
          </button>
        )}
      </div>

      {deletedSlug && (
        <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span className="flex min-w-0 items-center gap-2">
            <Icon name="check" className="h-4 w-4 shrink-0" />
            <span className="truncate">{t("deletedNotice", { slug: deletedSlug })}</span>
          </span>
          <button
            type="button"
            aria-label={t("deletedNotice", { slug: deletedSlug })}
            onClick={() => setDeletedSlug(null)}
            className="shrink-0 cursor-pointer rounded-md p-1 transition-colors hover:bg-emerald-100"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="min-h-[320px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton columns={["w-[24%]", "w-[16%]", "w-[12%]", "w-[30%]", "w-[18%]"]} />
              </div>
              <div className="lg:hidden">
                <SkeletonCardGrid variant="xl3" />
              </div>
            </>
          ) : (
            <div className="min-h-[240px]" />
          )
        ) : agencies.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white/50 p-8 text-center">
            <Icon name="building-2" className="mb-3 h-8 w-8 text-slate-400" />
            <h3 className="text-base font-semibold text-slate-900">{t("empty.title")}</h3>
            <p className="mt-1 text-sm text-slate-500">{t("empty.description")}</p>
          </div>
        ) : (
          <div aria-busy={refetching} className={refetching ? "pointer-events-none opacity-60 transition-opacity" : undefined}>
            <div className="hidden lg:block">
              <DataTable
                columns={[
                  { key: "name", header: t("fields.name"), width: "w-[24%]", render: (a) => <span className="truncate font-medium">{a.name}</span> },
                  { key: "slug", header: t("fields.slug"), width: "w-[16%]", render: (a) => <span className="truncate text-slate-600">{a.slug}</span> },
                  {
                    key: "status",
                    header: t("fields.status"),
                    width: "w-[12%]",
                    render: (a) => (
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${a.is_deleted ? "bg-red-100 text-red-800" : statusBadgeClass(a.is_locked ? "inactive" : "active")}`}>
                        {a.is_deleted ? t("statuses.deleted") : a.is_locked ? t("statuses.locked") : t("statuses.active")}
                      </span>
                    ),
                  },
                  {
                    key: "counters",
                    header: t("fields.counters"),
                    width: "w-[30%]",
                    render: (a) => (
                      <span className="text-xs text-slate-500">
                        {t("countersInline", {
                          staff: a.counters.staff_members,
                          clients: a.counters.clients,
                          projects: a.counters.projects,
                          invoices: a.counters.invoices,
                        })}
                      </span>
                    ),
                  },
                  { key: "created", header: t("fields.createdAt"), width: "w-[18%]", render: (a) => <span className="truncate text-slate-600">{a.created_at ? new Date(a.created_at).toLocaleDateString() : "-"}</span> },
                ]}
                rows={agencies}
                rowKey={(a) => a.id}
                onRowClick={(a) => { if (!a.is_deleted) router.push(`/platform/agencies/${a.id}`); }}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 lg:hidden">
              {agencies.map((a) => (
                <div
                  key={a.id}
                  onClick={() => { if (!a.is_deleted) router.push(`/platform/agencies/${a.id}`); }}
                  className={`flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 ${a.is_deleted ? "opacity-70" : "cursor-pointer transition-shadow hover:shadow-md"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-900">{a.name}</span>
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${a.is_deleted ? "bg-red-100 text-red-800" : statusBadgeClass(a.is_locked ? "inactive" : "active")}`}>
                      {a.is_deleted ? t("statuses.deleted") : a.is_locked ? t("statuses.locked") : t("statuses.active")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{a.slug}</p>
                  <p className="text-xs text-slate-500">
                    {t("countersInline", { staff: a.counters.staff_members, clients: a.counters.clients, projects: a.counters.projects, invoices: a.counters.invoices })}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {!loading || hasLoaded ? (
        <Pagination
          page={page}
          perPage={perPage}
          total={total}
          lastPage={lastPage}
          onPageChange={setPage}
          onPerPageChange={(n) => { setPerPage(n); setPage(1); }}
        />
      ) : null}
    </div>
  );
}

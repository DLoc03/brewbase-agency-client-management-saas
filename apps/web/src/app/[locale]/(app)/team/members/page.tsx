"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Skeleton, SkeletonCardGrid, useColdSkeleton } from "@/components/ui/Skeleton";
import { Select } from "@/components/ui/Select";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { listUsersPage, listTeams } from "@/lib/team/api";
import { Pagination } from "@/components/ui/Pagination";
import type { DirectoryUser } from "@/lib/team/types";

const ROLE_KEYS = ["agency_owner", "admin", "sales_manager", "project_manager", "team_member", "accountant"];

export default function MembersPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const t = useTranslations("Teams");

  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [teams, setTeams] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [teamId, setTeamId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, tm] = await Promise.all([
        listUsersPage({
          q: q || undefined,
          role: role || undefined,
          team_id: teamId ? Number(teamId) : undefined,
          is_active: status === "" ? undefined : status === "active",
          page,
          per_page: perPage,
        }),
        listTeams({ per_page: "100" }),
      ]);
      setUsers(res.data || []);
      setTotal(res.meta?.total ?? res.data?.length ?? 0);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
      setTeams(tm.map((x) => ({ id: x.id, name: x.name })));
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, q, role, teamId, status, page, perPage]);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);
  const refetching = loading && hasLoaded;

  const canManage = !!session?.user.permissions.includes("users.update");

  if (isLoading || !session) {
    // FIX-096 static frame: title/description and filter labels
    // render immediately (disabled, static options only); the
    // invite button (permission) and list are skeletons in place.
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">{t("members")}</p>
          </div>
          <Skeleton className="h-10 w-36 rounded-md" />
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            placeholder={t("filters.search")}
            value={q}
            disabled
            className="min-w-[180px] flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm"
          />
          <Select
            value={role}
            onValueChange={setRole}
            disabled
            options={[
              { value: "", label: `${t("filters.all")} ${t("filters.role")}` },
              ...ROLE_KEYS.map((r) => ({ value: r, label: t(`roles.${r}`) })),
            ]}
            className="w-[190px] max-w-full"
          />
          <Select
            value={teamId}
            onValueChange={setTeamId}
            disabled
            options={[{ value: "", label: `${t("filters.all")} ${t("filters.team")}` }]}
            className="w-[190px] max-w-full"
          />
          <Select
            value={status}
            onValueChange={setStatus}
            disabled
            options={[
              { value: "", label: `${t("filters.all")} ${t("filters.status")}` },
              { value: "active", label: t("filters.active") },
              { value: "inactive", label: t("filters.inactive") },
            ]}
            className="w-[190px] max-w-full"
          />
        </div>
        <div className="min-h-[320px]">
          <div className="hidden lg:block">
            <DataTableSkeleton columns={["w-[28%]", "w-[27%]", "w-[15%]", "w-[18%]", "w-[12%]"]} />
          </div>
          <div className="lg:hidden">
            <SkeletonCardGrid variant="lg3" />
          </div>
        </div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("members")}</p>
        </div>
        <Forbidden />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("members")}</p>
        </div>
        {session.user.permissions.includes("invitations.manage") && (
          <button
            type="button"
            onClick={() => router.push("/team/invitations")}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            <Icon name="user-plus" className="h-4 w-4" />
            {t("invite")}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder={t("filters.search")}
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          className="min-w-[180px] flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm"
        />
        <Select
          value={role}
          onValueChange={(v) => { setRole(v); setPage(1); }}
          options={[
            { value: "", label: `${t("filters.all")} ${t("filters.role")}` },
            ...ROLE_KEYS.map((r) => ({ value: r, label: t(`roles.${r}`) })),
          ]}
          className="w-[190px] max-w-full"
        />
        <Select
          value={teamId}
          onValueChange={(v) => { setTeamId(v); setPage(1); }}
          options={[
            { value: "", label: `${t("filters.all")} ${t("filters.team")}` },
            ...teams.map((tm) => ({ value: String(tm.id), label: tm.name })),
          ]}
          className="w-[190px] max-w-full"
        />
        <Select
          value={status}
          onValueChange={(v) => { setStatus(v); setPage(1); }}
          options={[
            { value: "", label: `${t("filters.all")} ${t("filters.status")}` },
            { value: "active", label: t("filters.active") },
            { value: "inactive", label: t("filters.inactive") },
          ]}
          className="w-[190px] max-w-full"
        />
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="min-h-[320px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton columns={["w-[28%]", "w-[27%]", "w-[15%]", "w-[18%]", "w-[12%]"]} />
              </div>
              <div className="lg:hidden">
                <SkeletonCardGrid variant="lg3" />
              </div>
            </>
          ) : (
            <div className="min-h-[240px]" />
          )
        ) : users.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="users" className="mb-3 h-8 w-8 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground">{t("empty.title")}</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("empty.description")}</p>
          </div>
        ) : (
          <div aria-busy={refetching} className={refetching ? "pointer-events-none opacity-60 transition-opacity" : undefined}>
            <div className="hidden lg:block">
              <DataTable
                columns={[
                  {
                    key: "member",
                    header: t("fields.name"),
                    width: "w-[28%]",
                    render: (u) => (
                      <span className="flex min-w-0 items-center gap-3">
                        <Avatar name={u.name} seed={u.id} userId={u.id} surface="app" className="h-9 w-9 shrink-0 text-xs" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium leading-snug text-foreground">{u.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: "roles",
                    header: t("fields.roles"),
                    width: "w-[27%]",
                    render: (u) => (
                      <span className="flex flex-wrap items-center gap-1">
                        {u.roles.slice(0, 2).map((r) => (
                          <span key={r.key} className="whitespace-nowrap rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                            {t(`roles.${r.key}`)}
                          </span>
                        ))}
                        {u.roles.length > 2 && (
                          <span className="text-xs text-muted-foreground">+{u.roles.length - 2}</span>
                        )}
                      </span>
                    ),
                  },
                  {
                    key: "jobTitle",
                    header: t("fields.jobTitle"),
                    width: "w-[15%]",
                    render: (u) => <span className="block truncate">{u.job_title ?? "—"}</span>,
                  },
                  {
                    key: "teams",
                    header: t("fields.teams"),
                    width: "w-[18%]",
                    render: (u) => (
                      <span className="block truncate">{u.teams.length ? u.teams.map((tm) => tm.name).join(", ") : t("membersDetail.noTeams")}</span>
                    ),
                  },
                  {
                    key: "status",
                    header: t("fields.status"),
                    width: "w-[12%]",
                    render: (u) => (
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${u.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        {u.is_active ? t("filters.active") : t("filters.inactive")}
                      </span>
                    ),
                  },
                ]}
                rows={users}
                rowKey={(u) => u.id}
                onRowClick={(u) => router.push(`/team/members/${u.id}`)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:hidden">
            {users.map((u) => (
              <div
                key={u.id}
                onClick={() => router.push(`/team/members/${u.id}`)}
                className="flex cursor-pointer flex-col gap-3 rounded-card bg-card p-4 text-card-foreground shadow-soft transition-shadow hover:shadow-soft-lg"
              >
                <div className="flex items-start justify-between gap-2">
                  <Avatar name={u.name} seed={u.id} userId={u.id} surface="app" className="h-10 w-10 text-sm" />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-medium leading-snug">{u.name}</h3>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    {u.job_title && <p className="truncate text-xs text-muted-foreground">{u.job_title}</p>}
                  </div>
                  <div className="flex shrink-0 items-start gap-1">
                    <span
                      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                        u.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      }`}
                    >
                      {u.is_active ? t("filters.active") : t("filters.inactive")}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {u.roles.map((r) => (
                    <span key={r.key} className="whitespace-nowrap rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                      {t(`roles.${r.key}`)}
                    </span>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground">
                  {u.teams.length ? u.teams.map((tm) => tm.name).join(", ") : t("membersDetail.noTeams")}
                </div>
              </div>
              ))}
            </div>
            {total > 0 && (
              <div className="mt-6">
                <Pagination
                  page={page}
                  perPage={perPage}
                  total={total}
                  lastPage={lastPage}
                  onPageChange={setPage}
                  onPerPageChange={(value) => {
                    setPerPage(value);
                    setPage(1);
                  }}
                  disabled={loading}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
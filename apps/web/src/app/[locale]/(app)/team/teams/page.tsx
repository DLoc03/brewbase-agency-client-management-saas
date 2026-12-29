"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Skeleton, SkeletonCardGrid } from "@/components/ui/Skeleton";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import { listTeams, listTeamsPage, createTeam, deleteTeam, listUsers } from "@/lib/team/api";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import type { Team } from "@/lib/team/types";

export default function TeamsPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const t = useTranslations("Teams");
  const confirmAction = useConfirm();

  const [teams, setTeams] = useState<Team[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", lead_id: "" });
  const [directory, setDirectory] = useState<{ id: number; name: string; email: string }[]>([]);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listTeamsPage({ page, per_page: perPage });
      setTeams(res.data || []);
      setTotal(res.meta?.total ?? res.data?.length ?? 0);
      setLastPage(res.meta?.last_page ?? 1);
      setForbidden(false);
      listUsers()
        .then((users) => setDirectory(users.map((u) => ({ id: u.id, name: u.name, email: u.email }))))
        .catch(() => undefined);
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
  }, [session, page, perPage]);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const canCreate = !!session?.user.permissions.includes("teams.create");
  const canDelete = !!session?.user.permissions.includes("teams.delete");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await createTeam({
        name: form.name,
        description: form.description || null,
        lead_id: form.lead_id ? Number(form.lead_id) : null,
      });
      setShowCreate(false);
      setForm({ name: "", description: "", lead_id: "" });
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : t("errors.createFailed"));
    }
  };

  const handleDelete = async (id: number) => {
    if (!(await confirmAction(t("confirmDeleteTeam"), { intent: "delete" }))) return;
    try {
      await deleteTeam(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  if (isLoading || !session) {
    // FIX-096 static frame: title/description render immediately;
    // create button (permission) and grid are skeletons in place.
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">{t("teams")}</p>
          </div>
          <Skeleton className="h-10 w-36 rounded-md" />
        </div>
        <div className="min-h-[320px]">
          <SkeletonCardGrid count={6} />
        </div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("teams")}</p>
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
          <p className="text-sm text-muted-foreground">{t("teams")}</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            <Icon name="plus" className="h-4 w-4" />
            {t("newTeam")}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="min-h-[320px]">
        {loading && teams.length === 0 ? (
          <SkeletonCardGrid count={6} />
        ) : teams.length === 0 && !loading ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="users" className="mb-3 h-8 w-8 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground">{t("empty.title")}</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("empty.description")}</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((team) => (
              <div
                key={team.id}
                onClick={() => router.push(`/team/teams/${team.id}`)}
                className="flex cursor-pointer flex-col gap-3 rounded-card bg-card p-4 text-card-foreground shadow-soft transition-shadow hover:shadow-soft-lg"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-medium whitespace-nowrap max-w-full">{team.name}</h3>
                    <p className="truncate text-xs text-muted-foreground whitespace-nowrap max-w-full">{team.description ?? "—"}</p>
                  </div>
                  <div className="flex shrink-0 items-start gap-1">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                      {team.members_count ?? 0} {t("fields.membersCount")}
                    </span>
                    <ActionMenu
                      items={[
                        ...(canDelete
                          ? [
                              {
                                label: t("actions.delete"),
                                icon: "trash-2",
                                danger: true,
                                onClick: () => handleDelete(team.id),
                              },
                            ]
                          : []),
                      ]}
                      className="min-w-0"
                    />
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("fields.lead")}: {team.lead?.name ?? "—"}
                </div>
              </div>
            ))}
          </div>
        )}
        {!loading && teams.length > 0 && total > 0 && (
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

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg space-y-4 rounded-lg bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">{t("newTeam")}</h2>
            {formError && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError}
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.teamName")} <span className="text-red-500" aria-hidden="true">*</span></label>
              <input
                required
                placeholder={t("placeholders.teamName")}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.description")}</label>
              <textarea
                placeholder={t("placeholders.teamDescription")}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("fields.lead")}</label>
              <Select
                value={form.lead_id}
                onValueChange={(v) => setForm({ ...form, lead_id: v })}
                options={[
                  { value: "", label: "—" },
                  ...directory.map((u) => ({ value: String(u.id), label: `${u.name} (${u.email})` })),
                ]}
                className="w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-md border border-border px-4 py-2 text-sm">
                {t("actions.cancel")}
              </button>
              <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Icon name="plus" className="h-4 w-4" /> 
                {t("actions.create")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
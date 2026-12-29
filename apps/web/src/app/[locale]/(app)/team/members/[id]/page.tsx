"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useRouter as useI18nRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { SkeletonDetailPage } from "@/components/ui/Skeleton";
import { Avatar } from "@/components/ui/Avatar";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  SavedConfirmation,
  useSavedConfirmation,
} from "@/components/ui/SavedConfirmation";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import {
  getUser,
  updateUser,
  updateUserRoles,
  updateUserActivation,
  listRoles,
  transferOwnership,
} from "@/lib/team/api";
import type { DirectoryUser, RoleOption } from "@/lib/team/types";

export default function MemberDetailPage() {
  const params = useParams();
  const id = Number(params?.id);
  const { session, isLoading, logout } = useAuth();
  const router = useI18nRouter();
  const t = useTranslations("Teams");
  const c = useTranslations("Common");
  const confirmAction = useConfirm();

  const [user, setUser] = useState<DirectoryUser | null>(null);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  // FIX-058: one saved confirmation per form (shared pattern).
  const profileSaved = useSavedConfirmation();
  const rolesSaved = useSavedConfirmation();
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const [form, setForm] = useState({ name: "", job_title: "", phone: "", locale: "en" });
  const [selectedRoles, setSelectedRoles] = useState<number[]>([]);

  const isOwner = !!session?.user.roles.includes("agency_owner");
  const isAdmin = !!session?.user.roles.includes("admin") && !isOwner;

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const u = await getUser(id);
      setUser(u);
      setForm({
        name: u.name,
        job_title: u.job_title ?? "",
        phone: u.phone ?? "",
        locale: u.locale,
      });
      setSelectedRoles(u.roles.map((r) => r.id));
      const canManageRolesNow = !!session?.user.permissions.includes("users.roles.manage");
      if (canManageRolesNow) {
        try {
          const roleList = await listRoles();
          setRoles(roleList);
        } catch {
          // Catalogue failure must not break the member detail page:
          // fall back to a read-only role view.
          setRoles([]);
        }
      } else {
        setRoles([]);
      }
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session && id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, id]);

  const canUpdateProfile = !!session?.user.permissions.includes("users.update");
  const canManageRoles = !!session?.user.permissions.includes("users.roles.manage");
  const canActivate = !!session?.user.permissions.includes("users.activation");

  // admin limit: admin cannot manage admin roles/accounts unless owner
  const targetIsAdmin = !!user?.roles.some((r) => r.key === "admin");
  const adminLimited = isAdmin && (targetIsAdmin || selectedRoles.some((rid) => roles.find((r) => r.id === rid)?.key === "admin"));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await updateUser(id, {
        name: form.name,
        job_title: form.job_title || null,
        phone: form.phone || null,
        locale: form.locale,
      });
      setUser(updated);
      profileSaved.flashSaved();
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "VALIDATION_FAILED") {
        setProfileError(c("errors.validationFailed"));
      } else {
        setProfileError(e instanceof Error ? e.message : t("errors.updateFailed"));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminLimited) return;
    if (selectedRoles.length === 0) {
      setRolesError(t("invitationsForm.validation.roleRequired"));
      return;
    }
    setSaving(true);
    try {
      const updated = await updateUserRoles(id, selectedRoles);
      setUser(updated);
      rolesSaved.flashSaved();
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "VALIDATION_FAILED") {
        setRolesError(c("errors.validationFailed"));
      } else {
        setRolesError(e instanceof Error ? e.message : t("errors.updateFailed"));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleActivation = async (isActive: boolean) => {
    if (isAdmin && targetIsAdmin) return;
    setSaving(true);
    try {
      const updated = await updateUserActivation(id, isActive);
      setUser(updated);
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "VALIDATION_FAILED") {
        setError(c("errors.validationFailed"));
      } else {
        setError(e instanceof Error ? e.message : t("errors.updateFailed"));
      }
    } finally {
      setSaving(false);
    }
  };


  const handleTransferOwnership = async () => {
    if (!user?.membership_id) return;
    const confirmed = await confirmAction(
      t("ownershipTransfer.confirmBody", { name: user.name }),
      { intent: "delete", confirmLabel: t("ownershipTransfer.confirmTitle", { name: user.name }) }
    );
    if (!confirmed) return;
    setTransferring(true);
    setTransferError(null);
    try {
      await transferOwnership(user.membership_id);
      await logout();
      // reason: token revoked server-side; redirect to login with notice
      router.replace("/login?notice=ownership_transferred");
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "OWNER_REQUIRED") {
        setTransferError(t("errors.OWNER_REQUIRED"));
      } else if (err.code === "VALIDATION_FAILED") {
        setTransferError(t("errors.ownershipTransferSelf"));
      } else if ((err as { status?: number }).status === 404) {
        setTransferError(t("errors.ownershipTransferNotFound"));
      } else {
        setTransferError(e instanceof Error ? e.message : t("errors.ownershipTransferFailed"));
      }
    } finally {
      setTransferring(false);
    }
  };

  if (isLoading || !session) {
    return (
      <SkeletonDetailPage
        backLink={(
          <button type="button" onClick={() => router.push("/team/members")} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <Icon name="chevron-left" className="h-4 w-4" />
            {t("actions.back")}
          </button>
        )}
      />
    );
  }

  if (loading || !user) {
    if (forbidden) return <Forbidden />;
    if (!loading && error) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      );
    }
    return (
      <SkeletonDetailPage
        backLink={(
          <button type="button" onClick={() => router.push("/team/members")} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <Icon name="chevron-left" className="h-4 w-4" />
            {t("actions.back")}
          </button>
        )}
      />
    );
  }

  const visibleRoles = roles.filter((r) => {
    if (isAdmin && r.key === "admin") return false;
    if (r.key === "agency_owner") return false; // never grant owner
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <button type="button" onClick={() => router.push("/team/members")} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"><Icon name="chevron-left" className="h-4 w-4" />
          {t("actions.back")}
        </button>
        <div className="mt-3 flex min-w-0 items-center gap-3">
          <Avatar name={user.name} seed={user.id} userId={user.id} surface="app" className="h-12 w-12 shrink-0 text-base" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight">{user.name}</h1>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
        <h2 className="mb-4 text-lg font-semibold">{t("membersDetail.title")}</h2>
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">{t("fields.email")}</p>
            <p className="font-medium">{user.email}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t("membersDetail.openTasks")}</p>
            <p className="font-medium">{user.open_tasks_count ?? 0}</p>
          </div>
        </div>
        <div className="mb-4">
          <p className="text-xs text-muted-foreground">{t("fields.teams")}</p>
          <p className="font-medium">
            {user.teams.length ? user.teams.map((tm) => tm.name).join(", ") : t("membersDetail.noTeams")}
          </p>
        </div>
        <div className="mb-4">
          <p className="text-xs text-muted-foreground">{t("fields.roles")}</p>
          <div className="flex flex-wrap gap-1 mt-1">
            {user.roles.length === 0 ? (
              <span className="text-sm text-muted-foreground">{t("membersDetail.noRoles")}</span>
            ) : (
              user.roles.map((r) => (
                <span key={r.key} className="whitespace-nowrap rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                  {t(`roles.${r.key}`)}
                </span>
              ))
            )}
          </div>
        </div>
      </section>

      {canUpdateProfile && (
        <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
          <h2 className="mb-4 text-lg font-semibold">{t("actions.edit")}</h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            {profileError && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {profileError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.name")}</label>
                <input
                  placeholder={t("placeholders.name")}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.jobTitle")}</label>
                <input
                  placeholder={t("placeholders.jobTitle")}
                  value={form.job_title}
                  onChange={(e) => setForm({ ...form, job_title: e.target.value })}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("fields.phone")}</label>
                <input
                  placeholder={t("placeholders.phone")}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"><Icon name="check" className="h-4 w-4" /> 
                {saving ? c("loading") : t("actions.save")}
              </button>
              {/* FIX-058: saved confirmation under the Save button. */}
              <SavedConfirmation saved={profileSaved.saved} fading={profileSaved.fading} />
            </div>
          </form>
        </section>
      )}

      {canManageRoles && roles.length > 0 && (
        <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
          <h2 className="mb-4 text-lg font-semibold">{t("actions.changeRoles")}</h2>
          {adminLimited && (
            <p className="mb-2 text-sm text-amber-700">{t("membersDetail.adminLimited")}</p>
          )}
          <form onSubmit={handleSaveRoles} className="space-y-4">
            {rolesError && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {rolesError}
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              {visibleRoles.map((r) => (
                <label key={r.id} className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedRoles.includes(r.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedRoles((prev) => [...prev, r.id]);
                      else setSelectedRoles((prev) => prev.filter((x) => x !== r.id));
                    }}
                    disabled={adminLimited}
                  />
                  {t(`roles.${r.key}`)}
                </label>
              ))}
            </div>
            <div className="flex flex-col items-end gap-2">
              <button
                type="submit"
                disabled={saving || adminLimited}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60"
              ><Icon name="check" className="h-4 w-4" /> 
                {saving ? c("loading") : t("actions.save")}
              </button>
              {/* FIX-058: saved confirmation under the Save button. */}
              <SavedConfirmation saved={rolesSaved.saved} fading={rolesSaved.fading} />
            </div>
          </form>
        </section>
      )}

      {canActivate && !(isAdmin && targetIsAdmin) && (
        <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
          <h2 className="mb-4 text-lg font-semibold">{t("fields.status")}</h2>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={user.is_active || saving}
              onClick={() => handleActivation(true)}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-4 py-2 text-sm disabled:opacity-60"
            ><Icon name="check" className="h-4 w-4" /> 
              {t("actions.activate")}
            </button>
            <button
              type="button"
              disabled={!user.is_active || saving}
              onClick={() => handleActivation(false)}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-red-200 px-4 py-2 text-sm text-red-600 disabled:opacity-60"
            ><Icon name="lock" className="h-4 w-4" /> 
              {t("actions.deactivate")}
            </button>
          </div>
        </section>
      )}

      {isOwner && user.is_active && user.id !== session?.user.id && (
        <section className="rounded-card bg-card p-6 text-card-foreground shadow-soft">
          <h2 className="mb-1 text-lg font-semibold">{t("ownershipTransfer.title")}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{t("ownershipTransfer.description")}</p>
          {transferError && (
            <div className="mb-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {transferError}
            </div>
          )}
          <button
            type="button"
            disabled={transferring || saving}
            onClick={handleTransferOwnership}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60"
          >
            <Icon name="shield-alert" className="h-4 w-4" />
            {transferring ? c("loading") : t("ownershipTransfer.action")}
          </button>
        </section>
      )}
    </div>
  );
}
"use client";

/**
 * Platform Console cross-agency user detail — FE-046 (SA-4, DEC-040 D4,
 * contract §5.5). Identity summary plus every membership across agencies;
 * roles holding `platform.users.deactivate` can deactivate/reactivate the
 * identity (immediate session revocation) behind a confirm dialog.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable } from "@/components/ui/DataTable";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  deactivatePlatformUser,
  getPlatformUser,
  reactivatePlatformUser,
  usePlatformAuth,
} from "@/lib/platform";
import type {
  PlatformDirectoryUserDetail,
  PlatformDirectoryUserStatus,
  PlatformUserMembership,
} from "@/lib/platform";

const PAGE = "w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8 2xl:px-12";
const CARD = "rounded-2xl bg-white p-4 shadow-soft sm:p-6";
const SECTION_SPACE = "space-y-4 sm:space-y-6";
const CHIP = "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium";
const TABLE_COLUMNS = ["w-[30%]", "w-[14%]", "w-[24%]", "w-[18%]", "w-[14%]"];
const STAFF_ROLES = ["agency_owner", "admin", "sales_manager", "project_manager", "team_member", "accountant"];

type LoadError = "forbidden" | "notFound" | "loadFailed";

function BackLink() {
  const t = useTranslations("Platform.users.detail");
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push("/platform/users")}
      className="mb-4 inline-flex cursor-pointer items-center gap-1 text-sm text-slate-500 transition-colors hover:text-slate-900"
    >
      <Icon name="chevron-left" className="h-4 w-4" /> {t("back")}
    </button>
  );
}

function StatusChip({ isActive }: { isActive: boolean }) {
  const t = useTranslations("Platform.users");
  return (
    <span className={`${CHIP} ${isActive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
      {t(isActive ? "statuses.active" : "statuses.inactive")}
    </span>
  );
}

const DIRECTORY_STATUS_STYLES: Record<PlatformDirectoryUserStatus, string> = {
  active: "bg-emerald-50 text-emerald-700",
  deactivated: "bg-red-50 text-red-700",
  agency_deleted: "bg-red-100 text-red-800",
  no_active_membership: "bg-slate-100 text-slate-600",
};

const DIRECTORY_STATUS_KEYS: Record<PlatformDirectoryUserStatus, string> = {
  active: "statuses.active",
  deactivated: "statuses.inactive",
  agency_deleted: "statuses.agencyDeleted",
  no_active_membership: "statuses.noActiveMembership",
};

/** Identity status, same derived value as the directory list (FIX-091). */
function DirectoryStatusChip({ status }: { status: PlatformDirectoryUserStatus }) {
  const t = useTranslations("Platform.users");
  return (
    <span className={`${CHIP} ${DIRECTORY_STATUS_STYLES[status]}`}>
      {t(DIRECTORY_STATUS_KEYS[status])}
    </span>
  );
}

export default function PlatformUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations("Platform.users.detail");
  const tUsers = useTranslations("Platform.users");
  const tAgency = useTranslations("Platform.agency");
  const locale = useLocale();
  const confirm = useConfirm();
  const { session, isLoading: authLoading, hasPermission } = usePlatformAuth();

  const [id, setId] = useState<number | null>(null);
  const [user, setUser] = useState<PlatformDirectoryUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<LoadError | null>(null);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canView = hasPermission("platform.users.view");
  const canDeactivate = hasPermission("platform.users.deactivate");

  useEffect(() => {
    params.then((p) => setId(Number(p.id)));
  }, [params]);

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
    if (id === null || Number.isNaN(id)) return;
    setLoading(true);
    setError(null);
    try {
      setUser(await getPlatformUser(id));
    } catch (e) {
      const err = e as Error & { code?: string; status?: number };
      if (err.code === "FORBIDDEN" || err.status === 403) setError("forbidden");
      else if (err.status === 404) setError("notFound");
      else setError("loadFailed");
    } finally {
      setLoading(false);
    }
  }, [id]);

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

  const showSkeleton = useColdSkeleton(!user && !error && (authLoading || loading));

  const roleLabel = (role: string) =>
    STAFF_ROLES.includes(role) ? tAgency(`staffRoles.${role}` as never) : role;

  const handleToggleActive = async () => {
    if (!user || acting) return;
    const deactivating = user.is_active;
    const ok = await confirm(
      deactivating
        ? t("confirmDeactivateMessage", { name: user.name })
        : t("confirmReactivateMessage", { name: user.name }),
      {
        title: deactivating ? t("confirmDeactivateTitle") : t("confirmReactivateTitle"),
        confirmLabel: deactivating ? t("actions.deactivate") : t("actions.reactivate"),
        intent: deactivating ? "delete" : "revoke",
        icon: deactivating ? "shield-alert" : "check",
      }
    );
    if (!ok) return;
    setActing(true);
    setActionError(null);
    setNotice(null);
    try {
      const updated = deactivating
        ? await deactivatePlatformUser(user.id)
        : await reactivatePlatformUser(user.id);
      setUser(updated);
      setNotice(
        deactivating
          ? t("deactivatedNotice", { name: updated.name })
          : t("reactivatedNotice", { name: updated.name })
      );
    } catch (e) {
      const err = e as Error & { code?: string; status?: number };
      setActionError(
        err.code === "FORBIDDEN" || err.status === 403 ? tUsers("errors.forbidden") : t("actionFailed")
      );
    } finally {
      setActing(false);
    }
  };

  if (showSkeleton || (!user && !error)) {
    return (
      <div className={PAGE} aria-busy="true">
        <BackLink />
        <div className={SECTION_SPACE} aria-hidden="true">
          <div className={CARD}>
            <Skeleton className="h-6 w-56" />
            <Skeleton className="mt-3 h-4 w-72" />
            <Skeleton className="mt-6 h-20 w-full" />
          </div>
          <div className={CARD}>
            <Skeleton className="h-5 w-48" />
            <Skeleton className="mt-4 h-40 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className={PAGE}>
        <BackLink />
        <div className={`${CARD} flex min-h-[240px] flex-col items-center justify-center text-center`}>
          <Icon name="alert-triangle" className="mb-3 h-8 w-8 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-900">
            {error === "notFound" ? t("notFound.title") : tUsers("title")}
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            {error === "forbidden"
              ? tUsers("errors.forbidden")
              : error === "notFound"
                ? t("notFound.description")
                : t("loadFailed")}
          </p>
          {error === "loadFailed" && (
            <button
              type="button"
              onClick={() => void load()}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-900 sm:w-auto"
            >
              <Icon name="rotate-ccw" className="h-4 w-4" />
              {tUsers("retry")}
            </button>
          )}
        </div>
      </div>
    );
  }

  const membershipAgencyCell = (membership: PlatformUserMembership) => {
    const agency = membership.agency;
    if (!agency) return <span className="text-sm text-slate-400">—</span>;
    return (
      <div className="min-w-0">
        {agency.is_deleted ? (
          <p className="truncate text-sm font-medium text-slate-500">{agency.name}</p>
        ) : (
          <Link
            href={`/platform/agencies/${agency.id}`}
            className="block truncate text-sm font-medium text-red-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
          >
            {agency.name}
          </Link>
        )}
        <p className="truncate text-xs text-slate-500">{agency.slug}</p>
        {agency.is_deleted ? (
          <span className={`${CHIP} mt-1 bg-red-100 text-red-800`}>{t("agencyDeleted")}</span>
        ) : agency.is_locked ? (
          <span className={`${CHIP} mt-1 bg-red-50 text-red-700`}>{t("agencyLocked")}</span>
        ) : null}
      </div>
    );
  };

  const membershipRolesCell = (membership: PlatformUserMembership) =>
    membership.roles.length === 0 ? (
      <span className="text-sm text-slate-400">—</span>
    ) : (
      <div className="flex min-w-0 flex-wrap gap-1">
        {membership.roles.map((role) => (
          <span key={role} className={`${CHIP} bg-slate-100 text-slate-700`}>
            {roleLabel(role)}
          </span>
        ))}
      </div>
    );

  return (
    <div className={PAGE}>
      <BackLink />

      {notice && (
        <div
          role="status"
          className="mb-4 flex items-start justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-soft sm:mb-6"
        >
          <div className="flex min-w-0 items-start gap-2">
            <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="min-w-0">{notice}</p>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t("dismiss")}
            className="shrink-0 rounded-md p-1 text-emerald-700 transition-colors hover:bg-emerald-100"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div role="alert" className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 shadow-soft sm:mb-6">
          <div className="flex items-start gap-2">
            <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{actionError}</p>
          </div>
        </div>
      )}

      <div className={SECTION_SPACE}>
        <section className={CARD}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={user.name} seed={user.id} userId={user.id} surface="platform" className="h-12 w-12 text-base" />
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">{user.name}</h1>
                <p className="mt-0.5 truncate text-sm text-slate-500">{user.email}</p>
              </div>
            </div>
            <DirectoryStatusChip status={user.platform_status} />
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{t("fields.email")}</dt>
              <dd className="mt-1 truncate text-sm text-slate-900">{user.email}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{t("fields.locale")}</dt>
              <dd className="mt-1 truncate text-sm text-slate-900">{user.locale ?? "—"}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{t("fields.lastLogin")}</dt>
              <dd className="mt-1 truncate text-sm text-slate-900">{formatTime(user.last_login_at)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{t("fields.createdAt")}</dt>
              <dd className="mt-1 truncate text-sm text-slate-900">{formatTime(user.created_at)}</dd>
            </div>
          </dl>

          {canDeactivate && (
            <div className="mt-6">
              <button
                type="button"
                onClick={() => void handleToggleActive()}
                disabled={acting}
                className={
                  user.is_active
                    ? "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    : "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-900 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                }
              >
                <Icon name={user.is_active ? "shield-alert" : "check"} className="h-4 w-4" />
                {acting
                  ? t("acting")
                  : user.is_active
                    ? t("actions.deactivate")
                    : t("actions.reactivate")}
              </button>
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">{t("membershipsTitle")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("membershipsDescription")}</p>

          {user.memberships.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">{t("emptyMemberships")}</p>
          ) : (
            <>
              <div className="mt-4 hidden lg:block">
                <DataTable
                  framed={false}
                  columns={[
                    {
                      key: "agency",
                      header: t("columns.agency"),
                      width: TABLE_COLUMNS[0],
                      render: membershipAgencyCell,
                    },
                    {
                      key: "kind",
                      header: t("columns.kind"),
                      width: TABLE_COLUMNS[1],
                      render: (membership) => (
                        <span className={`${CHIP} bg-slate-100 text-slate-700`}>
                          {membership.kind === "client" ? t("kinds.client") : t("kinds.staff")}
                        </span>
                      ),
                    },
                    {
                      key: "roles",
                      header: t("columns.roles"),
                      width: TABLE_COLUMNS[2],
                      render: membershipRolesCell,
                    },
                    {
                      key: "client",
                      header: t("columns.client"),
                      width: TABLE_COLUMNS[3],
                      render: (membership) => (
                        <span className="block truncate text-sm text-slate-600">
                          {membership.client?.name ?? "—"}
                        </span>
                      ),
                    },
                    {
                      key: "status",
                      header: t("columns.status"),
                      width: TABLE_COLUMNS[4],
                      render: (membership) => <StatusChip isActive={membership.is_active && !membership.agency?.is_deleted} />,
                    },
                  ]}
                  rows={user.memberships}
                  rowKey={(membership) => membership.membership_id}
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 lg:hidden">
                {user.memberships.map((membership) => (
                  <article key={membership.membership_id} className="min-w-0 rounded-2xl bg-slate-50 p-4">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0">{membershipAgencyCell(membership)}</div>
                      <StatusChip isActive={membership.is_active && !membership.agency?.is_deleted} />
                    </div>
                    <div className="mt-3 flex min-w-0 flex-wrap items-center gap-1">
                      <span className={`${CHIP} bg-white text-slate-700`}>
                        {membership.kind === "client" ? t("kinds.client") : t("kinds.staff")}
                      </span>
                      {membershipRolesCell(membership)}
                    </div>
                    {membership.client && (
                      <p className="mt-2 truncate text-xs text-slate-500">
                        {t("columns.client")}: {membership.client.name}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

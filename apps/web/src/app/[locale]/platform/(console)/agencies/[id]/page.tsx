"use client";

/**
 * Platform Console agency deep detail + basic edit — FE-042 (SA-2,
 * DEC-040 D6, contract §5.2). Shows the operations summary (owner, staff
 * and client memberships, recent projects/invoices, brand/payment status)
 * and, for roles holding `platform.agencies.update`, the basic edit form
 * (name / base_currency / timezone; slug read-only).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { Icon } from "@/components/shell/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { Select } from "@/components/ui/Select";
import { Skeleton, useDelayedSkeleton } from "@/components/ui/Skeleton";
import { SavedConfirmation, useSavedConfirmation } from "@/components/ui/SavedConfirmation";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { statusBadgeClass } from "@/lib/status-colors";
import { CURRENCIES, getTimezones, normalizeTimezone } from "@/lib/settings/currency-timezone";
import {
  deletePlatformAgency,
  getPlatformAgency,
  lockPlatformAgency,
  unlockPlatformAgency,
  updatePlatformAgency,
  usePlatformAuth,
} from "@/lib/platform";
import type { PlatformAgencyDetail } from "@/lib/platform";

const PAGE = "w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8 2xl:px-12";
const CARD = "rounded-2xl bg-white p-4 shadow-soft sm:p-6";
const SECTION_SPACE = "space-y-4 sm:space-y-6";
const INPUT =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-red-800 focus:ring-2 focus:ring-red-100";
const LABEL = "mb-1.5 block text-sm font-medium text-slate-700";
const CHIP = "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium";

type LoadError = "forbidden" | "notFound" | "loadFailed";

function BackLink() {
  const t = useTranslations("Platform.agency");
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push("/platform/agencies")}
      className="mb-4 inline-flex cursor-pointer items-center gap-1 text-sm text-slate-500 transition-colors hover:text-slate-900"
    >
      <Icon name="chevron-left" className="h-4 w-4" /> {t("back")}
    </button>
  );
}

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
      {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
    </div>
  );
}

function EmptyState({ icon, title, description }: { icon: string; title: string; description: string }) {
  return (
    <div className="mt-4 flex min-h-[120px] flex-col items-center justify-center rounded-lg bg-slate-50 p-4 text-center">
      <Icon name={icon} className="mb-2 h-7 w-7 text-slate-400" />
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

function MemberStatusChip({ isActive }: { isActive: boolean }) {
  const t = useTranslations("Platform.agency");
  return (
    <span className={`${CHIP} ${statusBadgeClass(isActive ? "active" : "inactive")}`}>
      {isActive ? t("statuses.active") : t("statuses.inactive")}
    </span>
  );
}

function PersonCell({ name, email, seed }: { name: string; email: string; seed: number }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={name} seed={seed} userId={seed} surface="platform" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{name}</p>
        <p className="truncate text-xs text-slate-500">{email}</p>
      </div>
    </div>
  );
}

export default function PlatformAgencyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, isLoading: authLoading, hasPermission } = usePlatformAuth();
  const t = useTranslations("Platform.agency");
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const locale = useLocale();
  const confirmAction = useConfirm();
  const savedConfirmation = useSavedConfirmation();

  const [id, setId] = useState<number | null>(null);
  const [agency, setAgency] = useState<PlatformAgencyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<LoadError | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);

  const [formName, setFormName] = useState("");
  const [formCurrency, setFormCurrency] = useState("");
  const [formTimezone, setFormTimezone] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const canLock = hasPermission("platform.agencies.lock");
  const canUpdate = hasPermission("platform.agencies.update");
  const canDelete = hasPermission("platform.agencies.delete");

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteSlug, setDeleteSlug] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const numberFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const dateTimeFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }),
    [locale]
  );
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }), [locale]);

  const formatDateTime = useCallback(
    (value: string | null) => (value ? dateTimeFormat.format(new Date(value)) : "—"),
    [dateTimeFormat]
  );
  const formatDate = useCallback(
    (value: string | null) => (value ? dateFormat.format(new Date(`${value}T00:00:00`)) : "—"),
    [dateFormat]
  );
  const formatMoney = useCallback(
    (total: string, currency: string) => {
      const amount = Number(total);
      if (Number.isNaN(amount)) return `${total} ${currency}`;
      try {
        return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
      } catch {
        return `${numberFormat.format(amount)} ${currency}`;
      }
    },
    [locale, numberFormat]
  );

  useEffect(() => {
    params.then((p) => setId(Number(p.id)));
  }, [params]);

  const applyDetail = useCallback((detail: PlatformAgencyDetail) => {
    setAgency(detail);
    setFormName(detail.name);
    setFormCurrency(detail.base_currency);
    setFormTimezone(normalizeTimezone(detail.timezone));
  }, []);

  const load = useCallback(
    async (agencyId: number) => {
      setLoading(true);
      setError(null);
      try {
        applyDetail(await getPlatformAgency(agencyId));
      } catch (e) {
        const err = e as Error & { code?: string; status?: number };
        setError(err.code === "FORBIDDEN" ? "forbidden" : err.status === 404 ? "notFound" : "loadFailed");
      } finally {
        setLoading(false);
      }
    },
    [applyDetail]
  );

  useEffect(() => {
    if (session && id !== null) {
      void load(id);
    } else if (!authLoading && id !== null) {
      setLoading(false);
    }
  }, [session, authLoading, id, load]);

  const handleToggleLock = async () => {
    if (!agency) return;
    const message = agency.is_locked ? t("confirmUnlock") : t("confirmLock");
    const title = agency.is_locked ? t("confirmUnlockTitle") : t("confirmLockTitle");
    const confirmLabel = agency.is_locked ? t("actions.unlock") : t("actions.lock");
    if (!(await confirmAction(message, { intent: "revoke", title, confirmLabel }))) return;
    setActing(true);
    setActionError(null);
    try {
      if (agency.is_locked) {
        await unlockPlatformAgency(agency.id);
      } else {
        await lockPlatformAgency(agency.id);
      }
      // Reload the deep detail so the resolved locker name is shown.
      applyDetail(await getPlatformAgency(agency.id));
    } catch (e) {
      const err = e as Error & { code?: string };
      setActionError(err.code === "FORBIDDEN" ? t("errors.forbidden") : t("errors.actionFailed"));
    } finally {
      setActing(false);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!agency || saving) return;
    setFormError(null);
    setFieldErrors({});
    if (!formName.trim()) {
      setFieldErrors({ name: t("errors.nameRequired") });
      return;
    }
    setSaving(true);
    try {
      const updated = await updatePlatformAgency(agency.id, {
        name: formName.trim(),
        base_currency: formCurrency,
        timezone: formTimezone,
      });
      applyDetail(updated);
      savedConfirmation.flashSaved();
    } catch (e) {
      const err = e as Error & { code?: string; details?: Record<string, string[]> | null };
      if (err.code === "FORBIDDEN") {
        setFormError(t("errors.forbidden"));
      } else if (err.details && Object.keys(err.details).length > 0) {
        const mapped: Record<string, string> = {};
        Object.entries(err.details).forEach(([field, messages]) => {
          if (messages?.[0]) mapped[field] = messages[0];
        });
        setFieldErrors(mapped);
        if (Object.keys(mapped).length === 0) setFormError(t("errors.saveFailed"));
      } else {
        setFormError(t("errors.saveFailed"));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!agency || deleting || deleteSlug !== agency.slug) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deletePlatformAgency(agency.id, deleteSlug);
      router.push(`/platform/agencies?deleted=${encodeURIComponent(agency.slug)}`);
    } catch (e) {
      const err = e as Error & { code?: string };
      setDeleteError(
        err.code === "FORBIDDEN"
          ? t("errors.forbidden")
          : err.code === "AGENCY_DELETE_REQUIRES_LOCK"
            ? t("deleteDialog.errors.requiresLock")
            : err.code === "AGENCY_DELETE_SLUG_MISMATCH"
              ? t("deleteDialog.errors.slugMismatch")
              : t("deleteDialog.errors.failed")
      );
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!deleteOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) setDeleteOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [deleteOpen, deleting]);

  const showSkeleton = useDelayedSkeleton(!agency && !error && (authLoading || loading));

  if (error) {
    return (
      <div className={PAGE}>
        <BackLink />
        <div className={`${CARD} flex min-h-[240px] flex-col items-center justify-center text-center`}>
          <Icon name={error === "notFound" ? "building-2" : "alert-triangle"} className="mb-3 h-8 w-8 text-slate-400" />
          <h1 className="text-base font-semibold text-slate-900">
            {error === "notFound" ? t("notFound.title") : error === "forbidden" ? t("errors.forbidden") : t("errors.loadFailed")}
          </h1>
          {error === "notFound" ? <p className="mt-1 text-sm text-slate-500">{t("notFound.description")}</p> : null}
          {error === "loadFailed" && id !== null ? (
            <button
              type="button"
              onClick={() => void load(id)}
              disabled={loading}
              className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-800 shadow-soft-sm transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Icon name="rotate-ccw" className="h-4 w-4" />
              {t("retry")}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (showSkeleton || !agency) {
    return (
      <div className={PAGE} aria-busy={loading || authLoading}>
        <BackLink />
        {showSkeleton ? (
          <div className={SECTION_SPACE} aria-hidden="true">
            <section className={CARD}>
              <Skeleton className="h-7 w-56" />
              <Skeleton className="mt-2 h-4 w-32" />
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i}>
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="mt-2 h-4 w-32" />
                  </div>
                ))}
              </div>
            </section>
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-2xl bg-white p-4 shadow-soft">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="mt-2 h-7 w-16" />
                </div>
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <section key={i} className={CARD}>
                  <Skeleton className="h-5 w-36" />
                  {Array.from({ length: 3 }).map((_, j) => (
                    <div key={j} className="mt-4 flex items-center gap-3">
                      <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="mt-1 h-3 w-1/2" />
                      </div>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        ) : (
          <div className="min-h-[320px]" />
        )}
      </div>
    );
  }

  const counters = [
    { key: "staff", label: t("counters.staff"), value: agency.counters.staff_members, icon: "users" },
    { key: "clients", label: t("counters.clients"), value: agency.counters.clients, icon: "user-plus" },
    { key: "projects", label: t("counters.projects"), value: agency.counters.projects, icon: "folder-kanban" },
    { key: "invoices", label: t("counters.invoices"), value: agency.counters.invoices, icon: "receipt" },
  ];

  const lockedByLabel = agency.locked_by
    ? agency.locked_by.name
      ? agency.locked_by.email
        ? `${agency.locked_by.name} (${agency.locked_by.email})`
        : agency.locked_by.name
      : t("lockedByUnknown", { id: agency.locked_by.id })
    : "—";

  const roleLabel = (role: string) => {
    const known = ["agency_owner", "admin", "sales_manager", "project_manager", "team_member", "accountant"];
    return known.includes(role) ? t(`staffRoles.${role}` as never) : role;
  };
  const projectStatusLabel = (status: string) => {
    const known = ["draft", "in_progress", "on_hold", "completed", "cancelled"];
    return known.includes(status) ? t(`projectStatuses.${status}` as never) : status;
  };
  const invoiceStatusLabel = (status: string) => {
    const known = ["draft", "sent", "paid", "overdue", "cancelled"];
    return known.includes(status) ? t(`invoiceStatuses.${status}` as never) : status;
  };

  return (
    <div className={PAGE}>
      <BackLink />
      <div className={SECTION_SPACE}>
        {/* Header */}
        <section className={CARD}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">{agency.name}</h1>
              <p className="mt-1 truncate text-sm text-slate-500">{agency.slug}</p>
            </div>
            <span className={`${CHIP} ${statusBadgeClass(agency.is_locked ? "inactive" : "active")}`}>
              {agency.is_locked ? t("statuses.locked") : t("statuses.active")}
            </span>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("fields.baseCurrency")}</dt>
              <dd className="mt-1 text-sm text-slate-900">{agency.base_currency}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("fields.timezone")}</dt>
              <dd className="mt-1 break-words text-sm text-slate-900">{agency.timezone}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("fields.createdAt")}</dt>
              <dd className="mt-1 text-sm text-slate-900">{formatDateTime(agency.created_at)}</dd>
            </div>
            {agency.is_locked ? (
              <>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("fields.lockedBy")}</dt>
                  <dd className="mt-1 break-words text-sm text-slate-900">{lockedByLabel}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("fields.lockedAt")}</dt>
                  <dd className="mt-1 text-sm text-slate-900">{formatDateTime(agency.locked_at)}</dd>
                </div>
              </>
            ) : null}
          </dl>

          {actionError ? (
            <div role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {actionError}
            </div>
          ) : null}

          {canLock ? (
            <div className="mt-6">
              <button
                type="button"
                disabled={acting}
                onClick={() => void handleToggleLock()}
                className={
                  agency.is_locked
                    ? "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-soft-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    : "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                }
              >
                <Icon name={agency.is_locked ? "rotate-ccw" : "shield-alert"} className="h-4 w-4" />
                {acting ? t("acting") : agency.is_locked ? t("actions.unlock") : t("actions.lock")}
              </button>
            </div>
          ) : null}
        </section>

        {/* Counters */}
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {counters.map((counter) => (
            <div key={counter.key} className="rounded-2xl bg-white p-4 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-500">{counter.label}</p>
                  <p className="mt-2 text-[28px] font-semibold leading-none tabular-nums text-slate-900">
                    {numberFormat.format(counter.value)}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-800">
                  <Icon name={counter.icon} className="h-5 w-5" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Owner + brand/payment */}
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={CARD}>
            <SectionTitle title={t("sections.owner")} />
            {agency.owner ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <PersonCell name={agency.owner.name} email={agency.owner.email} seed={agency.owner.user_id} />
                <MemberStatusChip isActive={agency.owner.is_active} />
              </div>
            ) : (
              <EmptyState icon="user" title={t("ownerEmpty.title")} description={t("ownerEmpty.description")} />
            )}
          </section>

          <section className={CARD}>
            <SectionTitle title={t("sections.brandPayment")} description={t("descriptions.brandPayment")} />
            <dl className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-sm text-slate-500">{t("brand.color")}</dt>
                <dd className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  {agency.brand.brand_color ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 rounded-md shadow-soft-sm"
                        style={{ backgroundColor: agency.brand.brand_color }}
                      />
                      <span className="tabular-nums">{agency.brand.brand_color}</span>
                    </>
                  ) : (
                    t("brand.colorNotSet")
                  )}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-sm text-slate-500">{t("brand.logo")}</dt>
                <dd>
                  <span className={`${CHIP} ${statusBadgeClass(agency.brand.has_logo ? "active" : "draft")}`}>
                    {agency.brand.has_logo ? t("brand.logoConfigured") : t("brand.logoNotConfigured")}
                  </span>
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-sm text-slate-500">{t("payment.details")}</dt>
                <dd>
                  <span className={`${CHIP} ${statusBadgeClass(agency.payment.details_configured ? "active" : "draft")}`}>
                    {agency.payment.details_configured ? t("payment.configured") : t("payment.notConfigured")}
                  </span>
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-sm text-slate-500">{t("payment.qr")}</dt>
                <dd>
                  <span className={`${CHIP} ${statusBadgeClass(agency.payment.qr_configured ? "active" : "draft")}`}>
                    {agency.payment.qr_configured ? t("payment.configured") : t("payment.notConfigured")}
                  </span>
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Staff members */}
        <section className={CARD}>
          <SectionTitle title={t("sections.staffMembers")} description={t("descriptions.staffMembers")} />
          {agency.staff_members.length === 0 ? (
            <EmptyState icon="users" title={t("staffEmpty.title")} description={t("staffEmpty.description")} />
          ) : (
            <>
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.name")}</th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.roles")}</th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.status")}</th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.lastLoginAt")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agency.staff_members.map((member) => (
                      <tr key={member.membership_id} className="border-b border-slate-100 last:border-0">
                        <td className="max-w-[280px] px-3 py-3">
                          <PersonCell name={member.name} email={member.email} seed={member.user_id} />
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {member.roles.map((role) => (
                              <span key={role} className={`${CHIP} bg-slate-100 text-slate-700`}>
                                {roleLabel(role)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <MemberStatusChip isActive={member.is_active} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                          {member.last_login_at ? formatDateTime(member.last_login_at) : t("neverLoggedIn")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-4 space-y-3 md:hidden">
                {agency.staff_members.map((member) => (
                  <li key={member.membership_id} className="rounded-lg bg-slate-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <PersonCell name={member.name} email={member.email} seed={member.user_id} />
                      <MemberStatusChip isActive={member.is_active} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {member.roles.map((role) => (
                        <span key={role} className={`${CHIP} bg-white text-slate-700`}>
                          {roleLabel(role)}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      {t("fields.lastLoginAt")}:{" "}
                      {member.last_login_at ? formatDateTime(member.last_login_at) : t("neverLoggedIn")}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Client memberships */}
        <section className={CARD}>
          <SectionTitle title={t("sections.clientMemberships")} />
          {agency.client_memberships.length === 0 ? (
            <EmptyState icon="user-plus" title={t("clientEmpty.title")} description={t("clientEmpty.description")} />
          ) : (
            <>
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.name")}</th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.client")}</th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.status")}</th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">{t("fields.lastLoginAt")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agency.client_memberships.map((member) => (
                      <tr key={member.membership_id} className="border-b border-slate-100 last:border-0">
                        <td className="max-w-[280px] px-3 py-3">
                          <PersonCell name={member.name} email={member.email} seed={member.user_id} />
                        </td>
                        <td className="max-w-[240px] truncate px-3 py-3 text-slate-600">{member.client?.name ?? "—"}</td>
                        <td className="px-3 py-3">
                          <MemberStatusChip isActive={member.is_active} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                          {member.last_login_at ? formatDateTime(member.last_login_at) : t("neverLoggedIn")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-4 space-y-3 md:hidden">
                {agency.client_memberships.map((member) => (
                  <li key={member.membership_id} className="rounded-lg bg-slate-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <PersonCell name={member.name} email={member.email} seed={member.user_id} />
                      <MemberStatusChip isActive={member.is_active} />
                    </div>
                    <p className="mt-2 truncate text-xs text-slate-500">
                      {t("fields.client")}: {member.client?.name ?? "—"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {t("fields.lastLoginAt")}:{" "}
                      {member.last_login_at ? formatDateTime(member.last_login_at) : t("neverLoggedIn")}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Recent projects + invoices */}
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={CARD}>
            <SectionTitle title={t("sections.recentProjects")} />
            {agency.recent_projects.length === 0 ? (
              <EmptyState icon="folder-kanban" title={t("projectsEmpty.title")} description={t("projectsEmpty.description")} />
            ) : (
              <ul className="mt-4 space-y-1">
                {agency.recent_projects.map((project) => (
                  <li key={project.id} className="rounded-lg px-3 py-3 hover:bg-slate-50">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 truncate text-sm font-medium text-slate-900">{project.name}</p>
                      <span className={`${CHIP} ${statusBadgeClass(project.status)}`}>
                        {projectStatusLabel(project.status)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {project.client?.name ?? "—"}
                      {project.due_date ? ` · ${t("fields.dueDate")}: ${formatDate(project.due_date)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={CARD}>
            <SectionTitle title={t("sections.recentInvoices")} />
            {agency.recent_invoices.length === 0 ? (
              <EmptyState icon="receipt" title={t("invoicesEmpty.title")} description={t("invoicesEmpty.description")} />
            ) : (
              <ul className="mt-4 space-y-1">
                {agency.recent_invoices.map((invoice) => (
                  <li key={invoice.id} className="rounded-lg px-3 py-3 hover:bg-slate-50">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 truncate text-sm font-medium text-slate-900">{invoice.number}</p>
                      <span className={`${CHIP} ${statusBadgeClass(invoice.status)}`}>
                        {invoiceStatusLabel(invoice.status)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {invoice.client?.name ?? "—"} · {t("fields.total")}:{" "}
                      <span className="font-medium text-slate-700">{formatMoney(invoice.total, invoice.currency)}</span>
                      {invoice.due_date ? ` · ${t("fields.dueDate")}: ${formatDate(invoice.due_date)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Edit form */}
        {canUpdate ? (
          <section className={CARD}>
            <SectionTitle title={t("sections.edit")} description={t("descriptions.edit")} />
            <form onSubmit={handleSave} className="mt-4" noValidate>
              {formError ? (
                <div role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </div>
              ) : null}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="agency-name" className={LABEL}>
                    {t("fields.name")} <span aria-hidden="true" className="text-red-700">*</span>
                  </label>
                  <input
                    id="agency-name"
                    className={INPUT}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder={t("placeholders.name")}
                    maxLength={255}
                  />
                  {fieldErrors.name ? (
                    <p role="alert" className="mt-1.5 text-sm text-red-700">{fieldErrors.name}</p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="agency-slug" className={LABEL}>
                    {t("fields.slug")}
                  </label>
                  <input
                    id="agency-slug"
                    className={`${INPUT} cursor-not-allowed bg-slate-100 text-slate-500`}
                    value={agency.slug}
                    readOnly
                    aria-readonly="true"
                  />
                  <p className="mt-1.5 text-xs text-slate-500">{fieldErrors.slug ?? t("slugHint")}</p>
                </div>
                <div>
                  <label htmlFor="agency-currency" className={LABEL}>
                    {t("fields.baseCurrency")} <span aria-hidden="true" className="text-red-700">*</span>
                  </label>
                  <Select
                    id="agency-currency"
                    value={formCurrency}
                    onValueChange={setFormCurrency}
                    options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
                    ariaLabel={t("fields.baseCurrency")}
                  />
                  {fieldErrors.base_currency ? (
                    <p role="alert" className="mt-1.5 text-sm text-red-700">{fieldErrors.base_currency}</p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="agency-timezone" className={LABEL}>
                    {t("fields.timezone")} <span aria-hidden="true" className="text-red-700">*</span>
                  </label>
                  <Select
                    id="agency-timezone"
                    value={formTimezone}
                    onValueChange={setFormTimezone}
                    options={getTimezones(formTimezone).map((tz) => ({ value: tz, label: tz }))}
                    ariaLabel={t("fields.timezone")}
                  />
                  {fieldErrors.timezone ? (
                    <p role="alert" className="mt-1.5 text-sm text-red-700">{fieldErrors.timezone}</p>
                  ) : null}
                </div>
              </div>
              <div className="mt-6">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-900 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  <Icon name="check" className="h-4 w-4" />
                  {saving ? t("actions.saving") : t("actions.save")}
                </button>
                <SavedConfirmation saved={savedConfirmation.saved} fading={savedConfirmation.fading} className="mt-2" />
              </div>
            </form>
          </section>
        ) : null}

        {/* Danger zone — SA-3 soft delete (DEC-040 D3) */}
        {canDelete ? (
          <section className={CARD}>
            <SectionTitle title={t("sections.dangerZone")} description={t("descriptions.dangerZone")} />
            {!agency.is_locked ? (
              <p className="mt-3 flex items-start gap-2 text-sm text-slate-500">
                <Icon name="shield-alert" className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                {t("danger.lockFirst")}
              </p>
            ) : null}
            <div className="mt-4">
              <button
                type="button"
                disabled={!agency.is_locked}
                onClick={() => {
                  setDeleteSlug("");
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                <Icon name="trash-2" className="h-4 w-4" />
                {t("actions.delete")}
              </button>
            </div>
          </section>
        ) : null}
      </div>

      {deleteOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-black/50"
            onClick={() => {
              if (!deleting) setDeleteOpen(false);
            }}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-agency-title"
            aria-describedby="delete-agency-description"
            className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg"
          >
            <div
              aria-hidden="true"
              className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700"
            >
              <Icon name="alert-triangle" className="h-6 w-6" />
            </div>
            <h2 id="delete-agency-title" className="text-lg font-semibold text-slate-900">
              {t("deleteDialog.title")}
            </h2>
            <p id="delete-agency-description" className="mt-2 text-sm text-slate-500">
              {t("deleteDialog.description")}
            </p>
            {deleteError ? (
              <div role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {deleteError}
              </div>
            ) : null}
            <form
              className="mt-4"
              onSubmit={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              <label htmlFor="delete-agency-slug" className={LABEL}>
                {t("deleteDialog.slugLabel", { slug: agency.slug })}
              </label>
              <input
                id="delete-agency-slug"
                className={INPUT}
                value={deleteSlug}
                onChange={(e) => setDeleteSlug(e.target.value)}
                placeholder={t("deleteDialog.slugPlaceholder")}
                autoComplete="off"
                autoFocus
              />
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteOpen(false)}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-soft-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {tCommon("actions.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={deleting || deleteSlug !== agency.slug}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  <Icon name="trash-2" className="h-4 w-4" />
                  {deleting ? t("actions.deleting") : t("actions.delete")}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

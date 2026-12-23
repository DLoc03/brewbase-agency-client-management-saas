"use client";

/**
 * Platform Console platform-account management — FE-046 (SA-4, DEC-040 D7
 * flipped, contract §5.5). Super Admin only (`platform.accounts.manage`):
 * list, create, rename/re-role, deactivate/reactivate. The API safety
 * rails (no self-deactivation, last active Super Admin) surface as
 * localized messages; passwords are never set for somebody else here.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Select } from "@/components/ui/Select";
import { SkeletonCardGrid, useColdSkeleton } from "@/components/ui/Skeleton";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  createPlatformAccount,
  deactivatePlatformAccount,
  listPlatformAccountsPage,
  reactivatePlatformAccount,
  updatePlatformAccount,
  usePlatformAuth,
} from "@/lib/platform";
import type { PlatformAccount, PlatformRole } from "@/lib/platform";

const PAGE = "w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8 2xl:px-12";
const CARD = "rounded-2xl bg-white shadow-soft";
const TABLE_COLUMNS = ["w-[36%]", "w-[22%]", "w-[16%]", "w-[18%]", "w-[8%]"];
const INPUT =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-red-800 focus:ring-2 focus:ring-red-100";
const LABEL = "mb-1.5 block text-sm font-medium text-slate-700";
const CHIP = "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium";
const ROLES: PlatformRole[] = ["super_admin", "platform_admin", "customer_service"];

type AccountsError = "forbidden" | "loadFailed";
type DialogMode = { kind: "create" } | { kind: "edit"; account: PlatformAccount };

function StatusChip({ isActive }: { isActive: boolean }) {
  const t = useTranslations("Platform.accounts");
  return (
    <span className={`${CHIP} ${isActive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
      {t(isActive ? "statuses.active" : "statuses.inactive")}
    </span>
  );
}

export default function PlatformAccountsPage() {
  const t = useTranslations("Platform.accounts");
  const tPlatform = useTranslations("Platform");
  const locale = useLocale();
  const confirm = useConfirm();
  const { session, isLoading: authLoading, hasPermission } = usePlatformAuth();

  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<AccountsError | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<number | null>(null);

  const [dialog, setDialog] = useState<DialogMode | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formRole, setFormRole] = useState<PlatformRole>("customer_service");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = hasPermission("platform.accounts.manage");

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }),
    [locale]
  );
  const formatDate = useCallback(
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
      const res = await listPlatformAccountsPage({
        page,
        per_page: perPage,
        search: search || undefined,
      });
      setAccounts(res.data || []);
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
    if (!canManage) {
      setError("forbidden");
      setLoading(false);
      return;
    }
    void load();
  }, [session, authLoading, canManage, load]);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const showSkeleton = useColdSkeleton(!hasLoaded && !error && (authLoading || loading));
  const refetching = loading && hasLoaded;

  const localizedActionError = useCallback(
    (e: unknown): string => {
      const err = e as Error & { code?: string; status?: number };
      if (err.code === "CANNOT_DEACTIVATE_SELF") return t("errors.cannotDeactivateSelf");
      if (err.code === "PLATFORM_LAST_SUPER_ADMIN") return t("errors.lastSuperAdmin");
      if (err.code === "FORBIDDEN" || err.status === 403) return t("errors.forbidden");
      return t("errors.actionFailed");
    },
    [t]
  );

  const openCreate = () => {
    setFormName("");
    setFormEmail("");
    setFormPassword("");
    setFormRole("customer_service");
    setFieldErrors({});
    setFormError(null);
    setDialog({ kind: "create" });
  };

  const openEdit = (account: PlatformAccount) => {
    setFormName(account.name);
    setFormEmail(account.email);
    setFormPassword("");
    setFormRole(account.role);
    setFieldErrors({});
    setFormError(null);
    setDialog({ kind: "edit", account });
  };

  const handleSubmit = async () => {
    if (!dialog || saving) return;
    const errors: Record<string, string> = {};
    if (!formName.trim()) errors.name = t("errors.nameRequired");
    if (dialog.kind === "create") {
      if (!formEmail.trim()) errors.email = t("errors.emailRequired");
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formEmail.trim())) errors.email = t("errors.emailInvalid");
      if (formPassword.length < 8) errors.password = t("errors.passwordTooShort");
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    setFormError(null);
    try {
      if (dialog.kind === "create") {
        const created = await createPlatformAccount({
          name: formName.trim(),
          email: formEmail.trim(),
          password: formPassword,
          role: formRole,
        });
        setNotice(t("createdNotice", { email: created.email }));
      } else {
        const updated = await updatePlatformAccount(dialog.account.id, {
          name: formName.trim(),
          role: formRole,
        });
        setNotice(t("updatedNotice", { email: updated.email }));
      }
      setDialog(null);
      await load();
    } catch (e) {
      const err = e as Error & { details?: Record<string, string[]> | null };
      const details = err.details ?? {};
      const mapped: Record<string, string> = {};
      Object.entries(details).forEach(([field, messages]) => {
        if (messages?.[0]) mapped[field] = messages[0];
      });
      if (Object.keys(mapped).length > 0) setFieldErrors(mapped);
      else setFormError(localizedActionError(e));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (account: PlatformAccount) => {
    if (actingId !== null) return;
    const deactivating = account.is_active;
    const ok = await confirm(
      deactivating
        ? t("confirmDeactivateMessage", { name: account.name })
        : t("confirmReactivateMessage", { name: account.name }),
      {
        title: deactivating ? t("confirmDeactivateTitle") : t("confirmReactivateTitle"),
        confirmLabel: deactivating ? t("actions.deactivate") : t("actions.reactivate"),
        intent: deactivating ? "delete" : "revoke",
        icon: deactivating ? "shield-alert" : "check",
      }
    );
    if (!ok) return;
    setActingId(account.id);
    setActionError(null);
    setNotice(null);
    try {
      if (deactivating) {
        await deactivatePlatformAccount(account.id);
        setNotice(t("deactivatedNotice", { email: account.email }));
      } else {
        await reactivatePlatformAccount(account.id);
        setNotice(t("reactivatedNotice", { email: account.email }));
      }
      await load();
    } catch (e) {
      setActionError(localizedActionError(e));
    } finally {
      setActingId(null);
    }
  };

  const accountCell = (account: PlatformAccount) => (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={account.name} seed={account.id} userId={account.id} surface="platform-account" className="h-9 w-9 text-sm" />
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-900">
          <span className="truncate">{account.name}</span>
          {account.is_current && (
            <span className={`${CHIP} bg-red-50 text-red-800`}>{t("currentBadge")}</span>
          )}
        </p>
        <p className="truncate text-xs text-slate-500">{account.email}</p>
      </div>
    </div>
  );

  const roleChip = (account: PlatformAccount) => (
    <span className={`${CHIP} bg-slate-100 text-slate-700`}>
      {tPlatform(`roles.${account.role}` as never)}
    </span>
  );

  const actionButtons = (account: PlatformAccount) => (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <button
        type="button"
        onClick={() => openEdit(account)}
        disabled={actingId !== null}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-soft-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        <Icon name="pencil" className="h-4 w-4" />
        {t("actions.edit")}
      </button>
      {!account.is_current &&
        (account.is_active ? (
          <button
            type="button"
            onClick={() => void handleToggleActive(account)}
            disabled={actingId !== null}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <Icon name="shield-alert" className="h-4 w-4" />
            {actingId === account.id ? t("acting") : t("actions.deactivate")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleToggleActive(account)}
            disabled={actingId !== null}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-800 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-red-900 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <Icon name="check" className="h-4 w-4" />
            {actingId === account.id ? t("acting") : t("actions.reactivate")}
          </button>
        ))}
    </div>
  );

  // Desktop table row actions live behind the kebab menu (UI_GUIDELINES
  // §7, PO feedback 2026-12-11); mobile cards keep the inline buttons.
  const actionMenu = (account: PlatformAccount) => (
    <div className="flex justify-end">
      <ActionMenu
        items={[
          {
            label: t("actions.edit"),
            icon: "pencil",
            onClick: () => openEdit(account),
          },
          ...(!account.is_current
            ? [
                account.is_active
                  ? {
                      label: t("actions.deactivate"),
                      icon: "shield-alert",
                      danger: true,
                      onClick: () => void handleToggleActive(account),
                    }
                  : {
                      label: t("actions.reactivate"),
                      icon: "check",
                      onClick: () => void handleToggleActive(account),
                    },
              ]
            : []),
        ]}
      />
    </div>
  );

  return (
    <div className={PAGE} aria-busy={loading || authLoading}>
      <div className="mb-4 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <header className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t("title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
        </header>
        {canManage && !error && (
          <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row sm:items-end">
            <div className="w-full sm:w-64">
              <label htmlFor="accounts-search" className="mb-1.5 block text-xs font-medium text-slate-500">
                {t("searchLabel")}
              </label>
              <input
                id="accounts-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t("searchPlaceholder")}
                className={INPUT}
              />
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-900 sm:w-auto"
            >
              <Icon name="user-plus" className="h-4 w-4" />
              {t("actions.create")}
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="mb-4 flex items-start justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-soft"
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
        <div role="alert" className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 shadow-soft">
          <div className="flex items-start gap-2">
            <Icon name="alert-triangle" className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{actionError}</p>
          </div>
        </div>
      )}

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
            <DataTableSkeleton columns={TABLE_COLUMNS} rows={6} />
          </div>
          <div className="lg:hidden" aria-hidden="true">
            <SkeletonCardGrid count={4} variant="lg3" />
          </div>
        </>
      ) : !hasLoaded ? (
        <div className="min-h-[320px]" aria-busy={loading || authLoading} />
      ) : accounts.length === 0 ? (
        <div className={`${CARD} flex min-h-[240px] flex-col items-center justify-center p-8 text-center`}>
          <Icon name="shield-alert" className="mb-3 h-8 w-8 text-slate-400" />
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
                  key: "account",
                  header: t("columns.account"),
                  width: TABLE_COLUMNS[0],
                  render: accountCell,
                },
                {
                  key: "role",
                  header: t("columns.role"),
                  width: TABLE_COLUMNS[1],
                  render: roleChip,
                },
                {
                  key: "status",
                  header: t("columns.status"),
                  width: TABLE_COLUMNS[2],
                  render: (account) => <StatusChip isActive={account.is_active} />,
                },
                {
                  key: "createdAt",
                  header: t("columns.createdAt"),
                  width: TABLE_COLUMNS[3],
                  render: (account) => (
                    <span className="block truncate text-slate-600">{formatDate(account.created_at)}</span>
                  ),
                },
                {
                  key: "actions",
                  header: <span className="sr-only">{t("columns.actions")}</span>,
                  width: TABLE_COLUMNS[4],
                  render: actionMenu,
                },
              ]}
              rows={accounts}
              rowKey={(account) => account.id}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:hidden">
            {accounts.map((account) => (
              <article key={account.id} className={`${CARD} min-w-0 p-4`}>
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">{accountCell(account)}</div>
                  <StatusChip isActive={account.is_active} />
                </div>
                <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
                  {roleChip(account)}
                  <span className="truncate text-xs text-slate-400">
                    {t("columns.createdAt")}: {formatDate(account.created_at)}
                  </span>
                </div>
                <div className="mt-4">{actionButtons(account)}</div>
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

      {dialog ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-black/50"
            onClick={() => {
              if (!saving) setDialog(null);
            }}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-dialog-title"
            className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg"
          >
            <h2 id="account-dialog-title" className="text-lg font-semibold text-slate-900">
              {dialog.kind === "create" ? t("form.createTitle") : t("form.editTitle")}
            </h2>
            {formError ? (
              <div role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError}
              </div>
            ) : null}
            <form
              className="mt-4 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit();
              }}
            >
              <div>
                <label htmlFor="account-name" className={LABEL}>
                  {t("form.name")} <span className="text-red-700">*</span>
                </label>
                <input
                  id="account-name"
                  className={INPUT}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={t("form.namePlaceholder")}
                  autoComplete="name"
                  autoFocus
                />
                {fieldErrors.name && <p className="mt-1.5 text-sm text-red-700">{fieldErrors.name}</p>}
              </div>

              <div>
                <label htmlFor="account-email" className={LABEL}>
                  {t("form.email")} <span className="text-red-700">*</span>
                </label>
                <input
                  id="account-email"
                  type="email"
                  className={`${INPUT} ${dialog.kind === "edit" ? "bg-slate-100 text-slate-500" : ""}`}
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder={t("form.emailPlaceholder")}
                  autoComplete="email"
                  readOnly={dialog.kind === "edit"}
                />
                {dialog.kind === "edit" ? (
                  <p className="mt-1.5 text-xs text-slate-500">{t("form.emailReadOnlyHint")}</p>
                ) : fieldErrors.email ? (
                  <p className="mt-1.5 text-sm text-red-700">{fieldErrors.email}</p>
                ) : null}
              </div>

              {dialog.kind === "create" && (
                <div>
                  <label htmlFor="account-password" className={LABEL}>
                    {t("form.password")} <span className="text-red-700">*</span>
                  </label>
                  <PasswordInput
                    id="account-password"
                    className={INPUT}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={t("form.passwordPlaceholder")}
                    autoComplete="new-password"
                  />
                  {fieldErrors.password ? (
                    <p className="mt-1.5 text-sm text-red-700">{fieldErrors.password}</p>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-500">{t("form.passwordHint")}</p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="account-role" className={LABEL}>
                  {t("form.role")} <span className="text-red-700">*</span>
                </label>
                <Select
                  id="account-role"
                  ariaLabel={t("form.role")}
                  value={formRole}
                  onValueChange={(value) => setFormRole(value as PlatformRole)}
                  options={ROLES.map((role) => ({
                    value: role,
                    label: tPlatform(`roles.${role}` as never),
                  }))}
                />
                {fieldErrors.role && <p className="mt-1.5 text-sm text-red-700">{fieldErrors.role}</p>}
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setDialog(null)}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-soft-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {t("actions.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-900 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  <Icon name={dialog.kind === "create" ? "user-plus" : "check"} className="h-4 w-4" />
                  {saving
                    ? dialog.kind === "create"
                      ? t("actions.creating")
                      : t("actions.saving")
                    : dialog.kind === "create"
                      ? t("actions.create")
                      : t("actions.save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

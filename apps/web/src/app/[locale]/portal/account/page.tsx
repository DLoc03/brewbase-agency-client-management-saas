"use client";

/**
 * FE-031 — Portal Account page (`/portal/account`), DEC-035 slice 2.
 *
 * Minimal account surface for Portal clients inside the existing Portal
 * layout (PortalAuthProvider + Portal header kept by the parent layout):
 *  - read-only account context (client company, agency, login email,
 *    last sign-in from `last_login_at`);
 *  - editable display name → PATCH /portal/auth/profile (existing BFF),
 *    session refreshed from the response, FIX-058 saved confirmation;
 *  - change password → POST /portal/auth/change-password (new BFF),
 *    `CURRENT_PASSWORD_MISMATCH` mapped to a localized form error.
 *
 * No language picker here (DEC-035 D6 — header switcher owns locale),
 * email is read-only (D4). Colours follow the agency brand (FE-052).
 * `PasswordInput` reused.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { PortalGlassCard } from "@/components/portal/PortalGlass";
import { Skeleton } from "@/components/ui/Skeleton";
import { changePassword, deleteAvatar, uploadAvatar, usePortalAuth } from "@/lib/portal-auth";

const INPUT_CLASS =
  "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-[var(--brand-ink)] focus:ring-2 focus:ring-[var(--brand-ink)]/30 disabled:opacity-60";

export default function PortalAccountPage() {
  const { session, isLoading, updateProfileName, avatarVersion, setAvatarPresent } = usePortalAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Portal.account");
  const changePasswordRef = useRef<HTMLDivElement>(null);

  // Redirect signed-out visitors to Portal login.
  useEffect(() => {
    if (!isLoading && !session) router.replace("/portal/login");
  }, [isLoading, session, router]);

  // Scroll to the change-password section when arriving with #change-password.
  useEffect(() => {
    if (isLoading || !session) return;
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#change-password") return;
    const el = changePasswordRef.current;
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [isLoading, session]);

  // ---- Display name form -------------------------------------------
  const [name, setName] = useState(session?.client?.name ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);

  // Sync the field if the session name changes underneath us.
  useEffect(() => {
    setName(session?.client?.name ?? "");
  }, [session?.client?.name]);

  // FIX-058 saved confirmation: line under Save, check icon, auto-fade.
  const [saved, setSaved] = useState(false);
  const [savedFading, setSavedFading] = useState(false);
  const savedTimers = useRef<{
    fade?: ReturnType<typeof setTimeout>;
    hide?: ReturnType<typeof setTimeout>;
  }>({});

  const clearSavedTimers = useCallback(() => {
    clearTimeout(savedTimers.current.fade);
    clearTimeout(savedTimers.current.hide);
  }, []);

  const flashSaved = useCallback(() => {
    clearSavedTimers();
    setSaved(true);
    setSavedFading(false);
    savedTimers.current.fade = setTimeout(() => setSavedFading(true), 2500);
    savedTimers.current.hide = setTimeout(() => {
      setSaved(false);
      setSavedFading(false);
    }, 3000);
  }, [clearSavedTimers]);

  useEffect(() => clearSavedTimers, [clearSavedTimers]);

  // ---- Profile picture (FE-052) ------------------------------------
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setAvatarFailed(false), [avatarVersion]);

  async function onAvatarFile(file: File | undefined) {
    if (!file) return;
    setAvatarError(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setAvatarError(t("avatarInvalid"));
      return;
    }
    setAvatarBusy(true);
    try {
      const result = await uploadAvatar(file);
      if (result.success) setAvatarPresent(result.present);
      else setAvatarError(t("avatarError"));
    } catch {
      setAvatarError(t("avatarError"));
    } finally {
      setAvatarBusy(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  }

  async function onAvatarRemove() {
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const result = await deleteAvatar();
      if (result.success) setAvatarPresent(result.present);
      else setAvatarError(t("avatarError"));
    } catch {
      setAvatarError(t("avatarError"));
    } finally {
      setAvatarBusy(false);
    }
  }

  // ---- Change password form ----------------------------------------
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  if (isLoading || !session) {
    // FIX-096 static frame: title, section headings and field
    // labels render immediately; only session values skeleton.
    return (
      <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8" aria-busy="true">
        <div className="mb-6 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("subtitle")}</p>
        </div>
        <div className="space-y-6">
          <PortalGlassCard className="min-w-0 p-6 sm:p-7">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("contextTitle")}</h2>
            <dl className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
              {[t("clientLabel"), t("agencyLabel"), t("emailLabel"), t("lastLoginLabel")].map((label) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
                  <dd className="mt-1">
                    <Skeleton className="h-5 w-40 max-w-full" />
                  </dd>
                </div>
              ))}
            </dl>
          </PortalGlassCard>
          <PortalGlassCard className="min-w-0 p-6 sm:p-7">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("avatarTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600">{t("avatarHint")}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <Skeleton className="h-16 w-16 shrink-0 rounded-full" />
              <Skeleton className="h-10 w-36 rounded-lg" />
            </div>
          </PortalGlassCard>
          <PortalGlassCard className="min-w-0 p-6 sm:p-7">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("nameTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600">{t("nameHint")}</p>
            <div className="mt-4 flex max-w-xl flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-slate-700">{t("nameLabel")}</span>
                <Skeleton className="h-[42px] w-full rounded-lg" />
              </div>
              <Skeleton className="h-10 w-full rounded-lg sm:w-28" />
            </div>
          </PortalGlassCard>
          <PortalGlassCard className="min-w-0 p-6 sm:p-7">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("passwordTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600">{t("passwordNote")}</p>
            <div className="mt-4 flex max-w-xl flex-col gap-3">
              {[t("currentPasswordLabel"), t("newPasswordLabel")].map((label) => (
                <div key={label} className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-slate-700">{label}</span>
                  <Skeleton className="h-[42px] w-full rounded-lg" />
                </div>
              ))}
              <Skeleton className="h-10 w-full rounded-lg sm:w-44" />
            </div>
          </PortalGlassCard>
        </div>
      </main>
    );
  }

  // Account context (read-only). Client company name comes from the
  // membership block (QA-012/FIX-062: never a top-level client_id).
  const clientCompany =
    session.membership?.client?.name ?? session.client.name ?? "";
  const agencyName =
    session.agency?.name ?? session.membership?.agency?.name ?? "";
  const email = session.client.email ?? "";
  const lastLogin = session.client.last_login_at
    ? formatDateTime(session.client.last_login_at, locale)
    : null;

  async function onSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    setNameError(null);
    if (!trimmed) {
      setNameError(t("nameRequired"));
      return;
    }
    if (trimmed.length > 255) {
      setNameError(t("nameTooLong"));
      return;
    }
    setSavingName(true);
    try {
      const result = await updateProfileName(trimmed);
      if (result.success) {
        setName(result.data.name);
        flashSaved();
      } else {
        setNameError(t("nameSaveError"));
      }
    } catch {
      setNameError(t("nameSaveError"));
    } finally {
      setSavingName(false);
    }
  }

  async function onChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordChanged(false);
    if (!currentPassword) {
      setPasswordError(t("currentPasswordRequired"));
      return;
    }
    if (!newPassword) {
      setPasswordError(t("newPasswordRequired"));
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(t("newPasswordMinLength"));
      return;
    }
    setChangingPassword(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      if (result.success) {
        setCurrentPassword("");
        setNewPassword("");
        setPasswordChanged(true);
      } else if (result.code === "CURRENT_PASSWORD_MISMATCH") {
        // 422 CURRENT_PASSWORD_MISMATCH → localized form error, never raw API text.
        setPasswordError(t("errors.CURRENT_PASSWORD_MISMATCH"));
      } else if (result.code === "VALIDATION_FAILED") {
        setPasswordError(t("errors.VALIDATION_FAILED"));
      } else {
        setPasswordError(t("errors.UNKNOWN"));
      }
    } catch {
      setPasswordError(t("errors.UNKNOWN"));
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <div className="mb-6 min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("subtitle")}</p>
      </div>

      <div className="space-y-6">
        {/* Account context (read-only) */}
        <PortalGlassCard className="min-w-0 p-6 sm:p-7">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("contextTitle")}</h2>
          <dl className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
            <ContextField label={t("clientLabel")} value={clientCompany} />
            <ContextField label={t("agencyLabel")} value={agencyName} />
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("emailLabel")}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-slate-900">{email}</dd>
              <p className="mt-1 text-xs text-slate-500">{t("emailReadOnlyHint")}</p>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("lastLoginLabel")}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-slate-900">
                {lastLogin ?? t("lastLoginNever")}
              </dd>
            </div>
          </dl>
        </PortalGlassCard>

        {/* Profile picture (FE-052) */}
        <PortalGlassCard className="min-w-0 p-6 sm:p-7">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("avatarTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("avatarHint")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {session.client.has_avatar && !avatarFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/portal/auth/avatar?v=${avatarVersion}`}
                alt=""
                onError={() => setAvatarFailed(true)}
                className="h-16 w-16 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--brand)] text-xl font-semibold text-[var(--brand-on)]"
              >
                {(session.client.name.trim().split(/\s+/).pop() ?? "?").charAt(0).toUpperCase()}
              </span>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void onAvatarFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on)] transition hover:bg-[var(--brand-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-ink)] focus-visible:ring-offset-2 disabled:opacity-60 sm:w-auto"
              >
                <Icon name="upload" className="h-4 w-4" />
                {avatarBusy ? t("avatarUploading") : session.client.has_avatar ? t("avatarChange") : t("avatarUpload")}
              </button>
              {session.client.has_avatar && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => void onAvatarRemove()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60 sm:w-auto"
                >
                  <Icon name="trash-2" className="h-4 w-4" />
                  {t("avatarRemove")}
                </button>
              )}
            </div>
          </div>
          {avatarError && (
            <p role="alert" className="mt-3 text-xs font-medium text-red-600">
              {avatarError}
            </p>
          )}
        </PortalGlassCard>

        {/* Display name */}
        <PortalGlassCard className="min-w-0 p-6 sm:p-7">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("nameTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("nameHint")}</p>
          <form onSubmit={onSaveName} noValidate className="mt-4 flex max-w-xl flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="account-name" className="text-sm font-medium text-slate-700">
                {t("nameLabel")}
              </label>
              <input
                id="account-name"
                type="text"
                placeholder={t("placeholders.name")}
                value={name}
                maxLength={255}
                autoComplete="name"
                disabled={savingName}
                aria-invalid={!!nameError}
                className={INPUT_CLASS}
                onChange={(e) => setName(e.target.value)}
              />
              {nameError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {nameError}
                </p>
              )}
            </div>
            <div className="flex flex-col items-start gap-2">
              <button
                type="submit"
                disabled={savingName}
                className={[
                  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-[var(--brand-on)] transition",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-ink)] focus-visible:ring-offset-2",
                  "w-full sm:w-auto",
                  savingName ? "cursor-not-allowed bg-[var(--brand)] opacity-60" : "bg-[var(--brand)] hover:bg-[var(--brand-hover)] active:bg-[var(--brand-hover)]",
                ].join(" ")}
              >
                <Icon name="check" className="h-4 w-4" />
                {savingName ? t("saving") : t("save")}
              </button>
              {/* FIX-058: saved confirmation under Save, check icon, auto-fade. */}
              {saved && (
                <p
                  role="status"
                  aria-live="polite"
                  className={`flex items-center gap-1.5 text-sm font-medium text-[var(--brand-ink)] transition-opacity duration-500 ${
                    savedFading ? "opacity-0" : "opacity-100"
                  }`}
                >
                  <Icon name="check" className="h-4 w-4" />
                  {t("saved")}
                </p>
              )}
            </div>
          </form>
        </PortalGlassCard>

        {/* Change password */}
        <div ref={changePasswordRef} id="change-password">
        <PortalGlassCard className="min-w-0 p-6 sm:p-7">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("passwordTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("passwordNote")}</p>
          <form onSubmit={onChangePassword} noValidate className="mt-4 flex max-w-xl flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="current-password" className="text-sm font-medium text-slate-700">
                {t("currentPasswordLabel")}
              </label>
              <PasswordInput
                id="current-password"
                autoComplete="current-password"
                placeholder={t("passwordPlaceholder")}
                value={currentPassword}
                disabled={changingPassword}
                aria-invalid={!!passwordError}
                className={INPUT_CLASS}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-password" className="text-sm font-medium text-slate-700">
                {t("newPasswordLabel")}
              </label>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                placeholder={t("passwordPlaceholder")}
                value={newPassword}
                disabled={changingPassword}
                aria-invalid={!!passwordError}
                className={INPUT_CLASS}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            {passwordError && (
              <p role="alert" aria-live="assertive" className="text-xs font-medium text-red-600">
                {passwordError}
              </p>
            )}
            {passwordChanged && (
              <p
                role="status"
                aria-live="polite"
                className="flex items-center gap-1.5 text-sm font-medium text-[var(--brand-ink)]"
              >
                <Icon name="check" className="h-4 w-4" />
                {t("passwordChanged")}
              </p>
            )}
            <button
              type="submit"
              disabled={changingPassword}
              className={[
                "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-[var(--brand-on)] transition",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-ink)] focus-visible:ring-offset-2",
                "w-full sm:w-auto sm:self-start",
                changingPassword ? "cursor-not-allowed bg-[var(--brand)] opacity-60" : "bg-[var(--brand)] hover:bg-[var(--brand-hover)] active:bg-[var(--brand-hover)]",
              ].join(" ")}
            >
              {changingPassword ? t("changingPassword") : t("changePassword")}
            </button>
          </form>
        </PortalGlassCard>
        </div>
      </div>
    </main>
  );
}

function ContextField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900">{value || "—"}</dd>
    </div>
  );
}

function formatDateTime(value: string, locale: string): string {
  try {
    return new Date(value).toLocaleString(locale);
  } catch {
    return value;
  }
}

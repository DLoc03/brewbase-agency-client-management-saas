"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { usePlatformAuth } from "@/lib/platform";
import { clientPlatformChangePassword, uploadPlatformAvatar, deletePlatformAvatar } from "@/lib/platform";
import { AvatarUpload } from "@/components/ui/AvatarUpload";
import { Skeleton } from "@/components/ui/Skeleton";

const INPUT_CLASS =
  "rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-red-800 focus:ring-2 focus:ring-red-100 disabled:opacity-60";

export default function PlatformAccountPage() {
  const { session, isLoading, avatarVersion, setAvatarPresent } = usePlatformAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Platform.account");
  const tRoot = useTranslations("Platform");

  useEffect(() => {
    if (!isLoading && !session) router.replace("/platform/login");
  }, [isLoading, session, router]);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const savedTimers = useRef<{ hide?: ReturnType<typeof setTimeout> }>({});
  useEffect(() => () => clearTimeout(savedTimers.current.hide), []);

  if (isLoading || !session) {
    // FIX-096 static frame: title, section headings and field
    // labels render immediately; only session values skeleton.
    return (
      <div className="w-full min-w-0 px-6 py-8" aria-busy="true">
        <div className="mb-6 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
        </div>
        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("profileTitle")}</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              {[t("nameLabel"), t("emailLabel"), t("roleLabel")].map((label) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
                  <dd className="mt-1">
                    <Skeleton className="h-5 w-40 max-w-full" />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("avatarTitle")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("avatarHint")}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <Skeleton className="h-16 w-16 shrink-0 rounded-full" />
              <Skeleton className="h-10 w-36 rounded-lg" />
            </div>
          </section>
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("changePasswordTitle")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("passwordNote")}</p>
            <div className="mt-4 flex flex-col gap-3">
              {[t("currentPasswordLabel"), t("newPasswordLabel")].map((label) => (
                <div key={label} className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-slate-700">{label}</span>
                  <Skeleton className="h-[42px] w-full rounded-lg" />
                </div>
              ))}
              <Skeleton className="h-10 w-full rounded-lg sm:w-44" />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const name = session.platformUser.name ?? "";
  const email = session.platformUser.email ?? "";
  const role = session.platformUser.role;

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
      const result = await clientPlatformChangePassword(currentPassword, newPassword, locale);
      if (result.success) {
        setCurrentPassword("");
        setNewPassword("");
        setPasswordChanged(true);
      } else if (result.code === "CURRENT_PASSWORD_MISMATCH") {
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
    <div className="w-full min-w-0 px-6 py-8">
      <div className="mb-6 min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
      </div>

      <div className="space-y-6">
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("profileTitle")}</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("nameLabel")}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-slate-900">{name || "-"}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("emailLabel")}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-slate-900">{email}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("roleLabel")}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-slate-900">{tRoot(`roles.${role}` as never)}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <AvatarUpload
            name={name}
            seed={session.platformUser.id}
            imageSrc={`/api/platform/auth/avatar?v=${avatarVersion}`}
            hasAvatar={Boolean(session.platformUser.has_avatar)}
            labels={{
              title: t("avatarTitle"),
              hint: t("avatarHint"),
              upload: t("avatarUpload"),
              change: t("avatarChange"),
              remove: t("avatarRemove"),
              uploading: t("avatarUploading"),
              invalid: t("avatarInvalid"),
              error: t("avatarError"),
            }}
            accentClass="bg-red-800 text-white hover:bg-red-900"
            ringClass="ring-red-200"
            onUpload={async (file) => {
              const result = await uploadPlatformAvatar(file);
              if (result.success) setAvatarPresent(result.present);
              return result.success;
            }}
            onRemove={async () => {
              const result = await deletePlatformAvatar();
              if (result.success) setAvatarPresent(result.present);
              return result.success;
            }}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("changePasswordTitle")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("passwordNote")}</p>
          <form onSubmit={onChangePassword} noValidate className="mt-4 flex flex-col gap-3">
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
              <p role="status" aria-live="polite" className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <Icon name="check" className="h-4 w-4" />
                {t("passwordChanged")}
              </p>
            )}
            <button
              type="submit"
              disabled={changingPassword}
              className={[
                "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2",
                "w-full sm:w-auto sm:self-start",
                changingPassword ? "cursor-not-allowed bg-red-400" : "bg-red-800 hover:bg-red-900 active:bg-red-950",
              ].join(" ")}
            >
              <Icon name="lock" className="h-4 w-4" />
              {changingPassword ? t("changingPassword") : t("changePassword")}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}


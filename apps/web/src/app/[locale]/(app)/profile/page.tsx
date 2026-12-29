"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Skeleton, useColdSkeleton } from "@/components/ui/Skeleton";
import { updateProfile, changePassword, uploadAvatar, deleteAvatar } from "@/lib/auth";
import { AvatarUpload } from "@/components/ui/AvatarUpload";

const inputCls =
  "w-full rounded-md border border-border bg-white px-3 py-2 text-sm";
// Fixed read-only fields (account email) use a muted surface per §17.
const readOnlyCls = inputCls.replace("bg-white", "bg-muted");
const labelCls = "mb-1 block text-sm font-medium";

export default function ProfilePage() {
  const { session, isLoading, updateSession, avatarVersion, setAvatarPresent } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Profile");

  // Personal info
  const [name, setName] = useState("");
  const [nameDirty, setNameDirty] = useState(false);
  const [email, setEmail] = useState("");
  // Workspace info
  const [jobTitle, setJobTitle] = useState("");
  const [jobTitleDirty, setJobTitleDirty] = useState(false);
  const [phone, setPhone] = useState("");
  const [phoneDirty, setPhoneDirty] = useState(false);

  // Profile save state
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
  const [pwSaved, setPwSaved] = useState(false);

  const showSkeleton = useColdSkeleton(isLoading || !session);

  useEffect(() => {
    if (isLoading) return;
    if (!session) {
      router.replace("/login");
      return;
    }
  }, [isLoading, session, router]);

  // Hydrate fields from session without clobbering user edits.
  useEffect(() => {
    if (!session) return;
    if (!nameDirty) setName(session.user.name);
  }, [session, nameDirty]);
  useEffect(() => {
    if (!session) return;
    if (!nameDirty) setEmail(session.user.email);
  }, [session, nameDirty]);
  useEffect(() => {
    if (!session) return;
    if (!jobTitleDirty) setJobTitle(session.membership?.job_title ?? "");
  }, [session, jobTitleDirty]);
  useEffect(() => {
    if (!session) return;
    if (!phoneDirty) setPhone(session.membership?.phone ?? "");
  }, [session, phoneDirty]);

  const formatLastLogin = (iso: string | null | undefined) => {
    if (!iso) return t("hints.lastLoginNever");
    try {
      const tz = session?.agency?.timezone;
      const formatted = new Intl.DateTimeFormat(
        locale === "vi" ? "vi-VN" : "en-US",
        {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: tz || undefined,
        }
      ).format(new Date(iso));
      return t("hints.lastLogin", { date: formatted });
    } catch {
      return t("hints.lastLogin", { date: new Date(iso).toLocaleString() });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setProfileSaved(false);
    setFieldErrors({});
    if (!name.trim()) {
      setFieldErrors({ name: t("errors.nameRequired") });
      return;
    }
    setSaving(true);
    try {
      const result = await updateProfile(
        {
          name: name.trim(),
          job_title: jobTitle.trim() === "" ? null : jobTitle.trim(),
          phone: phone.trim() === "" ? null : phone.trim(),
        },
        locale
      );
      if (!result.success) {
        if (result.code === "VALIDATION_FAILED" && result.details) {
          const fe: Record<string, string> = {};
          for (const [k, v] of Object.entries(result.details)) {
            if (k === "name") fe.name = t("errors.invalidValue");
            else if (k === "job_title") fe.jobTitle = t("errors.invalidValue");
            else if (k === "phone") fe.phone = t("errors.invalidValue");
          }
          setFieldErrors(fe);
          if (Object.keys(fe).length === 0) setSaveError(t("errors.saveFailed"));
        } else {
          setSaveError(t("errors.saveFailed"));
        }
        return;
      }
      updateSession({
        user: {
          ...result.user,
          roles: session?.user.roles ?? result.user.roles,
          permissions: session?.user.permissions ?? result.user.permissions,
        },
        agency: result.agency,
        membership: result.membership,
      });
      setNameDirty(false);
      setJobTitleDirty(false);
      setPhoneDirty(false);
      setName(result.user.name);
      setJobTitle(result.membership?.job_title ?? "");
      setPhone(result.membership?.phone ?? "");
      setEmail(result.user.email);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSaved(false);
    setPwFieldErrors({});
    const fe: Record<string, string> = {};
    if (!currentPassword) fe.currentPassword = t("errors.currentPasswordRequired");
    if (!newPassword) fe.newPassword = t("errors.newPasswordRequired");
    else if (newPassword.length < 8) fe.newPassword = t("errors.newPasswordMin");
    if (Object.keys(fe).length > 0) {
      setPwFieldErrors(fe);
      return;
    }
    setPwSaving(true);
    try {
      const result = await changePassword(currentPassword, newPassword, locale);
      if (!result.success) {
        if (result.code === "CURRENT_PASSWORD_MISMATCH") {
          setPwFieldErrors({ currentPassword: t("errors.currentMismatch") });
        } else if (result.code === "VALIDATION_FAILED" && result.details) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(result.details)) {
            if (k === "current_password")
              mapped.currentPassword = t("errors.currentMismatch");
            else if (k === "new_password") mapped.newPassword = t("errors.newPasswordMin");
          }
          setPwFieldErrors(mapped);
          if (Object.keys(mapped).length === 0) setPwError(t("errors.passwordChangeFailed"));
        } else {
          setPwError(t("errors.passwordChangeFailed"));
        }
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPwSaved(true);
      setTimeout(() => setPwSaved(false), 3000);
    } finally {
      setPwSaving(false);
    }
  };

  if (showSkeleton) {
    return (
      <div className="max-w-2xl space-y-6 p-4 md:p-6" aria-busy="true">
        {/* FIX-096 static frame: title/description and section
            heading as real text from the first frame. */}
        <div>
          <h1 className="text-xl font-semibold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="space-y-4 rounded-card bg-card shadow-soft p-6">
          <div>
            <h2 className="text-lg font-medium">{t("avatar.title")}</h2>
            <p className="text-sm text-muted-foreground">{t("avatar.hint")}</p>
          </div>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {/* Profile picture (FE-053) */}
      <section className="rounded-card bg-card shadow-soft p-6">
        <AvatarUpload
          name={session?.user.name ?? ""}
          seed={session?.user.id}
          imageSrc={`/api/auth/avatar?v=${avatarVersion}`}
          hasAvatar={Boolean(session?.user.has_avatar)}
          labels={{
            title: t("avatar.title"),
            hint: t("avatar.hint"),
            upload: t("avatar.upload"),
            change: t("avatar.change"),
            remove: t("avatar.remove"),
            uploading: t("avatar.uploading"),
            invalid: t("avatar.invalid"),
            error: t("avatar.error"),
          }}
          accentClass="bg-primary text-primary-foreground hover:opacity-90"
          ringClass="ring-violet-200"
          onUpload={async (file) => {
            const result = await uploadAvatar(file);
            if (result.success) setAvatarPresent(result.present);
            return result.success;
          }}
          onRemove={async () => {
            const result = await deleteAvatar();
            if (result.success) setAvatarPresent(result.present);
            return result.success;
          }}
        />
      </section>

      {/* Personal info */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-card bg-card shadow-soft p-6"
      >
        <div>
          <h2 className="text-lg font-medium">{t("sections.personal")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("sections.personalHint")}
          </p>
        </div>

        <div>
          <label className={labelCls} htmlFor="name">
            {t("fields.name")}
          </label>
          <input
            id="name"
            className={inputCls}
            placeholder={t("placeholders.name")}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameDirty(true);
            }}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("hints.nameGlobal")}
          </p>
          {fieldErrors.name && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
          )}
        </div>

        <div>
          <label className={labelCls} htmlFor="email">
            {t("fields.email")}
          </label>
          <input
            id="email"
            className={`${readOnlyCls} cursor-not-allowed opacity-70`}
            value={email}
            readOnly
            disabled
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("hints.emailReadOnly")}
          </p>
        </div>

        <p className="text-xs text-muted-foreground">
          {formatLastLogin(session?.user.last_login_at)}
        </p>

        {/* Workspace info */}
        <div className="border-t border-slate-100 pt-4">
          <h2 className="text-lg font-medium">{t("sections.workspace")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("sections.workspaceHint")}
          </p>
        </div>

        <div>
          <label className={labelCls} htmlFor="jobTitle">
            {t("fields.jobTitle")}
          </label>
          <input
            id="jobTitle"
            className={inputCls}
            placeholder={t("placeholders.jobTitle")}
            value={jobTitle}
            onChange={(e) => {
              setJobTitle(e.target.value);
              setJobTitleDirty(true);
            }}
          />
          {fieldErrors.jobTitle && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.jobTitle}</p>
          )}
        </div>

        <div>
          <label className={labelCls} htmlFor="phone">
            {t("fields.phone")}
          </label>
          <input
            id="phone"
            className={inputCls}
            placeholder={t("placeholders.phone")}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setPhoneDirty(true);
            }}
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          {t("hints.workspaceOnly")}
        </p>

        {saveError && <p className="text-sm text-red-700">{saveError}</p>}
        {profileSaved && (
          <p className="flex items-center gap-1 text-sm text-green-700">
            <Icon name="check" className="h-4 w-4" />
            {t("saved")}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {saving ? t("actions.saving") : t("actions.save")}
        </button>
      </form>

      {/* Change password */}
      <form
        onSubmit={handleSavePassword}
        className="space-y-4 rounded-card bg-card shadow-soft p-6"
      >
        <div>
          <h2 className="text-lg font-medium">{t("sections.password")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("sections.passwordHint")}
          </p>
        </div>

        <div>
          <label className={labelCls} htmlFor="currentPassword">
            {t("fields.currentPassword")}
          </label>
          <PasswordInput
            id="currentPassword"
            className={inputCls}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
          />
          {pwFieldErrors.currentPassword && (
            <p className="mt-1 text-xs text-red-600">
              {pwFieldErrors.currentPassword}
            </p>
          )}
        </div>

        <div>
          <label className={labelCls} htmlFor="newPassword">
            {t("fields.newPassword")}
          </label>
          <PasswordInput
            id="newPassword"
            className={inputCls}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
          />
          {pwFieldErrors.newPassword && (
            <p className="mt-1 text-xs text-red-600">
              {pwFieldErrors.newPassword}
            </p>
          )}
        </div>

        {pwError && <p className="text-sm text-red-700">{pwError}</p>}
        {pwSaved && (
          <p className="flex items-center gap-1 text-sm text-green-700">
            <Icon name="check" className="h-4 w-4" />
            {t("saved")}
          </p>
        )}

        <button
          type="submit"
          disabled={pwSaving}
          className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-accent disabled:opacity-50"
        >
          {pwSaving ? t("actions.changing") : t("actions.changePassword")}
        </button>
      </form>
    </div>
  );
}

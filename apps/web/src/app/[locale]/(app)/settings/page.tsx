"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  SavedConfirmation,
  useSavedConfirmation,
} from "@/components/ui/SavedConfirmation";
import { Skeleton } from "@/components/ui/Skeleton";
import { useColdSkeleton } from "@/components/ui/Skeleton";
import { CURRENCIES, getTimezones, normalizeTimezone } from "@/lib/settings/currency-timezone";
import {
  getSettings,
  updateSettings,
  uploadPaymentQr,
  deletePaymentQr,
  paymentQrUrl,
  uploadLogo,
  deleteLogo,
  logoUrl,
  type WorkspaceSettings,
} from "@/lib/settings/api";
import { AgencyPaymentDetails } from "@/lib/invoices/types";

const inputCls =
  "w-full rounded-md border border-border bg-white px-3 py-2 text-sm";
// Fixed read-only fields (workspace slug) use a muted surface per §17.
const readOnlyCls = inputCls.replace("bg-white", "bg-muted");
const labelCls = "mb-1 block text-sm font-medium";

export default function SettingsPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const t = useTranslations("Settings");
  const tf = useTranslations("Finance");
  const tc = useTranslations("Common");
  const confirmAction = useConfirm();

  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [baseCurrency, setBaseCurrency] = useState("USD");
  const [timezone, setTimezone] = useState("UTC");
  // BE-021: Portal brand colour as typed in the form ("" = default).
  const [brandColor, setBrandColor] = useState("");
  const [paymentDetails, setPaymentDetails] = useState<AgencyPaymentDetails>({
    bank_name: null,
    bank_account_number: null,
    bank_account_holder: null,
    vietqr_payload: null,
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // FIX-058: one saved confirmation per form (shared pattern).
  const generalSaved = useSavedConfirmation();
  const paymentSaved = useSavedConfirmation();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [qrPresent, setQrPresent] = useState(false);
  const [qrVersion, setQrVersion] = useState(0);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrUploading, setQrUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  // BE-021: branding logo block, mirroring the payment QR block.
  const [logoPresent, setLogoPresent] = useState(false);
  const [logoVersion, setLogoVersion] = useState(0);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const [logoDragOver, setLogoDragOver] = useState(false);

  const perms = session?.user.permissions ?? [];
  const canEdit = perms.includes("agencies.settings.manage");

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);

  useEffect(() => {
    if (isLoading) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await getSettings();
        if (cancelled) return;
        setSettings(data);
        setName(data.name);
        setBaseCurrency(data.base_currency);
        setTimezone(normalizeTimezone(data.timezone));
        setBrandColor(data.brand_color ?? "");
        setPaymentDetails(data.payment_details);
        setQrPresent(data.payment_qr.present);
        setLogoPresent(data.logo.present);
        setHasLoaded(true);
      } catch {
        if (!cancelled) setLoadError(t("errors.loadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoading, session, router, t]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaveError(null);
    setFieldErrors({});
    if (!name.trim()) {
      setFieldErrors({ name: t("errors.nameRequired") });
      return;
    }
    // BE-021: an empty colour clears to the Portal default; anything
    // else must be a full #RRGGBB hex (the API validates it too).
    const brandColorValue = brandColor.trim();
    if (brandColorValue && !/^#[0-9A-Fa-f]{6}$/.test(brandColorValue)) {
      setFieldErrors({ brandColor: t("errors.invalidValue") });
      return;
    }
    setSaving(true);
    try {
      const data = await updateSettings({
        name: name.trim(),
        base_currency: baseCurrency,
        timezone,
        brand_color: brandColorValue ? brandColorValue : null,
      });
      setSettings(data);
      setName(data.name);
      setBaseCurrency(data.base_currency);
      setTimezone(normalizeTimezone(data.timezone));
      setBrandColor(data.brand_color ?? "");
      setPaymentDetails(data.payment_details);
      setQrPresent(data.payment_qr.present);
      setLogoPresent(data.logo.present);
      generalSaved.flashSaved();
    } catch (err) {
      const e = err as Error & { code?: string; details?: Record<string, string[]> | null };
      if (e.code === "VALIDATION_FAILED" && e.details) {
        const fe: Record<string, string> = {};
        for (const [k, v] of Object.entries(e.details)) {
          if (k === "name") fe.name = t("errors.invalidValue");
          else if (k === "base_currency") fe.baseCurrency = t("errors.invalidValue");
          else if (k === "timezone") fe.timezone = t("errors.invalidValue");
          else if (k === "brand_color") fe.brandColor = t("errors.invalidValue");
        }
        setFieldErrors(fe);
        if (Object.keys(fe).length === 0) setSaveError(t("errors.saveFailed"));
      } else {
        setSaveError(t("errors.saveFailed"));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaveError(null);
    // Payment details still use the legacy endpoint (kept by BE-017).
    // We reuse the agency id from settings? The legacy endpoint needs agencyId.
    // Since session agency id is available:
    const agencyId = session?.agency.id;
    if (!agencyId) return;
    setSaving(true);
    try {
      const { updateAgencyPaymentDetails } = await import("@/lib/invoices/api");
      const res = await updateAgencyPaymentDetails(agencyId, {
        bank_name: paymentDetails.bank_name || null,
        bank_account_number: paymentDetails.bank_account_number || null,
        bank_account_holder: paymentDetails.bank_account_holder || null,
        vietqr_payload: paymentDetails.vietqr_payload || null,
      });
      setPaymentDetails(res);
      paymentSaved.flashSaved();
    } catch {
      setSaveError(t("errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const validateFile = (file: File): string | null => {
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) return t("payment.qrInvalidType");
    if (file.size > 5 * 1024 * 1024) return t("payment.qrTooLarge");
    return null;
  };

  const doUpload = async (file: File) => {
    const err = validateFile(file);
    if (err) {
      setQrError(err);
      return;
    }
    setQrError(null);
    setQrUploading(true);
    try {
      const res = await uploadPaymentQr(file);
      setQrPresent(res.present);
      setQrVersion((v) => v + 1);
    } catch {
      setQrError(t("payment.qrUploadFailed"));
    } finally {
      setQrUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) doUpload(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) doUpload(file);
  };

  const handleDeleteQr = async () => {
    if (!(await confirmAction(t("payment.qrConfirmDelete"), { intent: "delete" }))) return;
    setQrError(null);
    try {
      const res = await deletePaymentQr();
      setQrPresent(res.present);
      setQrVersion((v) => v + 1);
    } catch {
      setQrError(t("payment.qrUploadFailed"));
    }
  };

  // BE-021: logo handlers mirror the QR ones above, string for string.
  const validateLogoFile = (file: File): string | null => {
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) return t("branding.logoInvalidType");
    if (file.size > 5 * 1024 * 1024) return t("branding.logoTooLarge");
    return null;
  };

  const doUploadLogo = async (file: File) => {
    const err = validateLogoFile(file);
    if (err) {
      setLogoError(err);
      return;
    }
    setLogoError(null);
    setLogoUploading(true);
    try {
      const res = await uploadLogo(file);
      setLogoPresent(res.present);
      setLogoVersion((v) => v + 1);
    } catch {
      setLogoError(t("branding.logoUploadFailed"));
    } finally {
      setLogoUploading(false);
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) doUploadLogo(file);
    if (logoFileInputRef.current) logoFileInputRef.current.value = "";
  };

  const handleLogoDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setLogoDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) doUploadLogo(file);
  };

  const handleDeleteLogo = async () => {
    if (!(await confirmAction(t("branding.logoConfirmDelete"), { intent: "delete" }))) return;
    setLogoError(null);
    try {
      const res = await deleteLogo();
      setLogoPresent(res.present);
      setLogoVersion((v) => v + 1);
    } catch {
      setLogoError(t("branding.logoUploadFailed"));
    }
  };

  if (isLoading || loading) {
    if (showSkeleton) {
      return (
        <div className="w-full max-w-5xl px-6 py-6 space-y-8" aria-busy="true">
          {/* FIX-096 static frame: same container as the real page,
              title/description/section heading as real text. */}
          <div>
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
              <HelpHint topic="agencySettings" />
            </div>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
          <section className="rounded-card bg-card shadow-soft p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{t("sections.general")}</h2>
              <p className="text-xs text-muted-foreground">{t("sections.generalHint")}</p>
            </div>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </section>
        </div>
      );
    }
    return null;
  }

  if (loadError) {
    return <div className="max-w-5xl px-6 py-6 text-red-700">{loadError}</div>;
  }

  const timezones = getTimezones(timezone);

  return (
    <div className="w-full max-w-5xl px-6 py-6 space-y-8">
      <div>
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <HelpHint topic="agencySettings" />
        </div>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {!canEdit && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t("readOnlyHint")}
        </p>
      )}

      {/* General settings */}
      <section className="rounded-card bg-card shadow-soft p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{t("sections.general")}</h2>
          <p className="text-xs text-muted-foreground">{t("sections.generalHint")}</p>
        </div>
        <form onSubmit={handleSaveGeneral} className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <label className={labelCls}>{t("general.name")}</label>
            <input
              placeholder={t("placeholders.agencyName")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!canEdit}
              className={inputCls}
            />
            {fieldErrors.name && <p className="text-xs text-red-600">{fieldErrors.name}</p>}
          </div>
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <label className={labelCls}>{t("general.slug")}</label>
            <input value={settings?.slug ?? ""} readOnly className={readOnlyCls} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2 lg:col-span-2">
            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>{t("general.baseCurrency")}</label>
              <select
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value)}
                disabled={!canEdit}
                className={inputCls}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">{t("general.currencyWarning")}</p>
              {fieldErrors.baseCurrency && <p className="text-xs text-red-600">{fieldErrors.baseCurrency}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>{t("general.timezone")}</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                disabled={!canEdit}
                className={inputCls}
              >
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">{t("general.timezoneWarning")}</p>
              {fieldErrors.timezone && <p className="text-xs text-red-600">{fieldErrors.timezone}</p>}
            </div>
          </div>
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <label className={labelCls}>{t("general.brandColor")}</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={/^#[0-9A-Fa-f]{6}$/.test(brandColor.trim()) ? brandColor.trim() : "#0e7c66"}
                onChange={(e) => setBrandColor(e.target.value)}
                disabled={!canEdit}
                className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-border bg-white px-1 py-1 disabled:cursor-default"
              />
              <input
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                disabled={!canEdit}
                placeholder="#0E7C66"
                className={inputCls}
              />
            </div>
            <p className="text-xs text-muted-foreground">{t("general.brandColorHint")}</p>
            {fieldErrors.brandColor && <p className="text-xs text-red-600">{fieldErrors.brandColor}</p>}
          </div>
          {saveError && <p className="text-sm text-red-700 lg:col-span-2">{saveError}</p>}
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              onClick={handleSaveGeneral}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 lg:col-span-2 lg:w-auto lg:justify-self-start"
            >
              <Icon name="check-square" className="h-4 w-4" /> {saving ? t("saving") : t("actions.save")}
            </button>
          )}
          {/* FIX-058: saved confirmation under the Save button. */}
          <SavedConfirmation
            saved={generalSaved.saved}
            fading={generalSaved.fading}
            className="lg:col-span-2"
          />
        </form>
      </section>

      {/* Branding (BE-021): logo shown in the Client Portal header */}
      <section className="rounded-card bg-card shadow-soft p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{t("sections.branding")}</h2>
          <p className="text-xs text-muted-foreground">{t("sections.brandingHint")}</p>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">{t("branding.logoTitle")}</h3>
          <p className="text-xs text-muted-foreground">{t("branding.logoHint")}</p>

          {logoError && <p className="text-sm text-red-700">{logoError}</p>}

          {logoPresent ? (
            <div className="space-y-3">
              <img
                src={`${logoUrl}?v=${logoVersion}`}
                alt={t("branding.logoTitle")}
                className="max-h-48 rounded-md"
              />
              {canEdit && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => logoFileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
                  >
                    <Icon name="arrow-right" className="h-4 w-4" /> {t("branding.logoChange")}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteLogo}
                    className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-100"
                  >
                    <Icon name="trash-2" className="h-4 w-4" /> {t("branding.logoDelete")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            canEdit ? (
              <div
                onDragOver={(e) => { e.preventDefault(); setLogoDragOver(true); }}
                onDragLeave={() => setLogoDragOver(false)}
                onDrop={handleLogoDrop}
                onClick={() => logoFileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition ${
                  logoDragOver ? "border-primary bg-primary/5" : "border-border"
                }`}
              >
                <Icon name="file-text" className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">{t("branding.logoEmpty")}</p>
                {logoUploading && <p className="text-xs text-muted-foreground">{tc("loading")}</p>}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("branding.logoEmpty")}</p>
            )
          )}

          <input
            ref={logoFileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleLogoFileChange}
          />
        </div>
      </section>

      {/* Payment settings */}
      <section className="rounded-card bg-card shadow-soft p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{t("sections.payment")}</h2>
          <p className="text-xs text-muted-foreground">{t("sections.paymentHint")}</p>
        </div>

        <form onSubmit={handleSavePayment} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>{tf("paymentDetails.bankName")}</label>
              <input
                placeholder={tf("placeholders.bankName")}
                value={paymentDetails.bank_name ?? ""}
                onChange={(e) => setPaymentDetails((d) => ({ ...d, bank_name: e.target.value }))}
                disabled={!canEdit}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{tf("paymentDetails.bankAccountNumber")}</label>
              <input
                placeholder={tf("placeholders.bankAccountNumber")}
                value={paymentDetails.bank_account_number ?? ""}
                onChange={(e) => setPaymentDetails((d) => ({ ...d, bank_account_number: e.target.value }))}
                disabled={!canEdit}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>{tf("paymentDetails.bankAccountHolder")}</label>
              <input
                placeholder={tf("placeholders.bankAccountHolder")}
                value={paymentDetails.bank_account_holder ?? ""}
                onChange={(e) => setPaymentDetails((d) => ({ ...d, bank_account_holder: e.target.value }))}
                disabled={!canEdit}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>{tf("paymentDetails.vietqrPayload")}</label>
              <textarea
                placeholder={tf("placeholders.vietqrPayload")}
                value={paymentDetails.vietqr_payload ?? ""}
                onChange={(e) => setPaymentDetails((d) => ({ ...d, vietqr_payload: e.target.value }))}
                disabled={!canEdit}
                className={inputCls}
                rows={3}
              />
            </div>
          </div>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-accent disabled:opacity-50"
            >
              <Icon name="check-square" className="h-4 w-4" /> {saving ? t("saving") : tf("actions.save")}
            </button>
          )}
          {/* FIX-058: saved confirmation under the Save button. */}
          <SavedConfirmation saved={paymentSaved.saved} fading={paymentSaved.fading} />
        </form>

        {/* QR dropzone */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">{t("payment.qrTitle")}</h3>
          <p className="text-xs text-muted-foreground">{t("payment.qrHint")}</p>

          {qrError && <p className="text-sm text-red-700">{qrError}</p>}

          {qrPresent ? (
            <div className="space-y-3">
              <img
                src={`${paymentQrUrl}?v=${qrVersion}`}
                alt={t("payment.qrTitle")}
                className="max-h-48 rounded-md"
              />
              {canEdit && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
                  >
                    <Icon name="arrow-right" className="h-4 w-4" /> {t("payment.qrChange")}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteQr}
                    className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-100"
                  >
                    <Icon name="trash-2" className="h-4 w-4" /> {t("payment.qrDelete")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            canEdit ? (
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition ${
                  dragOver ? "border-primary bg-primary/5" : "border-border"
                }`}
              >
                <Icon name="file-text" className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">{t("payment.qrEmpty")}</p>
                {qrUploading && <p className="text-xs text-muted-foreground">{tc("loading")}</p>}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("payment.qrEmpty")}</p>
            )
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      </section>
    </div>
  );
}

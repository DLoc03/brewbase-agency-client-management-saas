"use client";

import { Link } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { PortalGlassCard } from "@/components/portal/PortalGlass";

const FEATURES = [
  { key: "progress", icon: "chart-bar" },
  { key: "invoices", icon: "receipt" },
  { key: "files", icon: "file-text" },
  { key: "approvals", icon: "check-square" },
] as const;

export function PortalLanding() {
  const t = useTranslations("Portal.landing");

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      {/* Hero */}
      <section className="grid items-center gap-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
            {t("heroTitle")}
          </h1>
          <p className="mt-4 max-w-xl text-base text-slate-600 sm:text-lg">
            {t("heroSubtitle")}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/portal/login"
              prefetch={false}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--brand)] px-6 py-3 text-sm font-semibold text-[var(--brand-on)] transition-colors hover:bg-[var(--brand-hover)]"
            >
              {t("ctaPrimary")}
              <Icon name="arrow-right" className="h-4 w-4" />
            </Link>
            <a
              href="#features"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white shadow-soft-sm px-6 py-3 text-sm font-semibold text-[var(--brand-ink)] transition-colors hover:bg-[var(--brand-tint)]"
            >
              {t("ctaSecondary")}
            </a>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <PortalGlassCard className="min-w-0 p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {t("previewProgress")}
              </p>
              <span className="text-xs font-semibold text-[var(--brand-ink)]">72%</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--brand-tint)]">
              <div className="h-full w-[72%] rounded-full bg-[var(--brand)]" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">Website redesign</p>
            <p className="text-xs text-slate-600">18 / 25 tasks done</p>
          </PortalGlassCard>

          <PortalGlassCard className="min-w-0 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {t("previewInvoice")}
            </p>
            <p className="mt-3 text-2xl font-bold text-slate-900">$4,200</p>
            <p className="text-xs text-slate-600">Due in 7 days</p>
            <span className="mt-3 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
              Pending
            </span>
          </PortalGlassCard>

          <PortalGlassCard className="min-w-0 p-5 sm:col-span-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {t("previewMilestone")}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <Icon name="check-square" className="h-5 w-5 text-[var(--brand-ink)]" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  Phase 2 — Design approval
                </p>
                <p className="text-xs text-slate-600">Completed · Apr 12</p>
              </div>
            </div>
          </PortalGlassCard>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mt-16 scroll-mt-24">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {t("featuresTitle")}
          </h2>
          <p className="mt-2 text-sm text-slate-600">{t("featuresSubtitle")}</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <PortalGlassCard key={f.key} className="min-w-0 p-6">
              <Icon
                name={f.icon}
                className="h-6 w-6 text-[var(--brand-ink)]"
              />
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                {t(`feature${capitalize(f.key)}Title` as never)}
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                {t(`feature${capitalize(f.key)}Desc` as never)}
              </p>
            </PortalGlassCard>
          ))}
        </div>
      </section>

      {/* Steps band */}
      <section className="mt-16 overflow-hidden rounded-2xl bg-[var(--brand-hover)] px-6 py-10 text-[var(--brand-on)] shadow-soft-lg sm:px-10">
        <h2 className="text-center text-2xl font-bold tracking-tight">{t("stepsTitle")}</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-lg font-bold">
                {n}
              </div>
              <h3 className="mt-3 text-base font-semibold">
                {t(`step${n}Title` as never)}
              </h3>
              <p className="mt-1 text-sm opacity-80">
                {t(`step${n}Desc` as never)}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

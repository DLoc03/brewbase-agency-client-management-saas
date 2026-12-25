"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { useAuth } from "@/lib/auth";

/**
 * Time section tabs (FE-048): entries · weekly capacity ·
 * schedule & leave (Lat 4) · member rates · backfill (FE-051).
 * Tabs render only with their permission (capacity needs
 * workload.view, rates/backfill are Owner-only this round);
 * the API still answers 403 on a direct link without it.
 */
export default function TimeLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Time");
  const pathname = usePathname();
  const { session } = useAuth();
  const canSeeCapacity = !!session?.user.permissions.includes("workload.view");
  const canSeeRates = !!session?.user.permissions.includes("time.rates.view");
  const canBackfill = !!session?.user.permissions.includes("time.backfill");

  const tabs = [
    { href: "/time", label: t("tabs.entries"), exact: true },
    ...(canSeeCapacity
      ? [{ href: "/time/capacity", label: t("tabs.capacity"), exact: false }]
      : []),
    { href: "/time/leave", label: t("tabs.leave"), exact: false },
    ...(canSeeRates
      ? [{ href: "/time/rates", label: t("tabs.rates"), exact: false }]
      : []),
    ...(canBackfill
      ? [{ href: "/time/backfill", label: t("tabs.backfill"), exact: false }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <nav
        aria-label={t("title")}
        className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-100"
      >
        {tabs.map((tab) => {
          const active = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:border-slate-300 hover:text-foreground"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PlatformSidebar } from "@/components/platform/PlatformSidebar";
import { Icon } from "@/components/shell/Icon";
import { useTranslations } from "next-intl";
import { RouteProgress, useMainScrollReset } from "@/components/shell/RouteProgress";

export default function PlatformConsoleLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("Platform");
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  useMainScrollReset(mainRef);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50 text-slate-900">
      <RouteProgress />
      {/* Desktop sidebar */}
      <div className="hidden md:flex md:shrink-0">
        <PlatformSidebar />
      </div>

      {/* Mobile drawer (overlay, does not push content) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label={t("closeMenu")}
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative h-full w-[min(16rem,80vw)] shadow-soft-lg">
            <PlatformSidebar onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <div className="flex h-14 items-center gap-3 bg-white px-4 shadow-soft-sm md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100"
            aria-label={t("openMenu")}
          >
            <Icon name="menu" className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-slate-800">{t("brand")}</span>
        </div>

        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
          {children}
        </main>
      </div>
    </div>
  );
}

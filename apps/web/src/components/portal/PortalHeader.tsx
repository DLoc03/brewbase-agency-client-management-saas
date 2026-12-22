"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { LocaleSwitcher } from "@/components/auth/LocaleSwitcher";
import { PortalNav } from "@/components/portal/PortalNav";
import { portalCardClass } from "@/components/portal/PortalCard";
import {
  fetchPortalMemberships,
  updateProfileLocale,
  usePortalAuth,
  type PortalAgencyMembership,
} from "@/lib/portal-auth";
import { useConfirm } from "@/components/ui/ConfirmDialog";

function initialOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? "?";
  return last.charAt(0).toUpperCase();
}

// First word's initial — the agency tile shows the agency name's
// first letter (mockup: "D" for Demo Agency), unlike the user
// avatar which follows the last-name-word convention.
function firstInitialOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0] ?? "?";
  return first.charAt(0).toUpperCase();
}

// FIX-075: "Hồ sơ" menu item label (existing key, no new i18n keys).
function DrawerProfileLabel() {
  const t = useTranslations("Shell.userMenu");
  return <>{t("profile")}</>;
}

// FIX-075: language switch row (EN/VI) inside the mobile drawer.
// Reuses the existing switch mechanics of LocaleSwitcher
// (router.replace + profile locale write-through, FIX-054).
// FE-038: the active option now uses the agency brand colour.
function DrawerLanguageRow() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname() || "/portal";
  const t = useTranslations("Common");
  const { session } = usePortalAuth();
  const [isPending, startTransition] = useTransition();

  const switchTo = (next: string) => {
    if (next === locale || isPending) return;
    startTransition(() => {
      router.replace(pathname, { locale: next });
    });
    if (session) {
      void updateProfileLocale(next);
    }
  };

  const optionClass = (active: boolean) =>
    `rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
      active ? "bg-[var(--brand)] text-[var(--brand-on)]" : "text-slate-600 hover:bg-slate-100"
    }`;

  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <span className="text-sm text-slate-700">{t("language")}</span>
      <div
        role="group"
        aria-label={t("switchLanguage")}
        className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5"
      >
        <button type="button" onClick={() => switchTo("en")} aria-pressed={locale === "en"} className={optionClass(locale === "en")}>
          EN
        </button>
        <button type="button" onClick={() => switchTo("vi")} aria-pressed={locale === "vi"} className={optionClass(locale === "vi")}>
          VI
        </button>
      </div>
    </div>
  );
}

/**
 * FE-038: white-label agency block at the left of the Portal header.
 * Tile = the agency's logo image when it has uploaded one (BE-021,
 * streamed via /api/portal/agency-logo; a failed load falls back to
 * the tile), otherwise the agency initial on the brand colour;
 * beside it the agency name — a bordered switcher button with a
 * dropdown ONLY when the identity holds 2+ client memberships
 * (list from GET /api/portal/auth/memberships, switch via the
 * existing backend switch-agency endpoint through the Portal BFF).
 * With a single membership the name is plain text, per the PO brief.
 */
function AgencyBlock() {
  const t = useTranslations("Portal");
  const locale = useLocale();
  const { session, switchAgency } = usePortalAuth();
  const [memberships, setMemberships] = useState<PortalAgencyMembership[]>([]);
  const [open, setOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<number | null>(null);
  const [switchError, setSwitchError] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const agencyName = session?.agency?.name ?? session?.membership?.agency?.name ?? "";
  const currentMembershipId = session?.membership?.id ?? null;

  useEffect(() => {
    if (!session) return;
    let mounted = true;
    void (async () => {
      const result = await fetchPortalMemberships(locale);
      if (!mounted) return;
      if (result.success) setMemberships(result.memberships);
    })();
    return () => {
      mounted = false;
    };
    // Refetch when the bound agency changes (post-switch reload also
    // remounts, this keeps the list correct either way).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.agency?.id]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  const canSwitch = memberships.length >= 2;

  const handleSwitch = async (membership: PortalAgencyMembership) => {
    if (switchingId !== null) return;
    if (membership.id === currentMembershipId) {
      setOpen(false);
      return;
    }
    setSwitchError(false);
    setSwitchingId(membership.id);
    const ok = await switchAgency(membership.id);
    if (ok) {
      // Full reload: every Portal section is agency-scoped, so the
      // page data must be refetched under the new membership.
      window.location.reload();
      return;
    }
    setSwitchingId(null);
    setSwitchError(true);
  };

  const showLogo = !!session?.agency?.has_logo && !logoFailed;

  return (
    <div className="flex min-w-0 items-center gap-3">
      {showLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/api/portal/agency-logo"
          alt=""
          onError={() => setLogoFailed(true)}
          className="h-10 w-10 shrink-0 rounded-lg object-contain"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--brand)] text-base font-bold text-[var(--brand-on)]"
        >
          {firstInitialOf(agencyName || "?")}
        </span>
      )}

      {canSwitch ? (
        <div ref={wrapperRef} className="relative min-w-0">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={t("header.switchAgency")}
            className="flex max-w-[220px] items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-soft-sm transition-colors hover:bg-slate-50 sm:max-w-[280px]"
          >
            <span className="min-w-0 text-left">
              <span className="block truncate leading-tight">{agencyName}</span>
              <span className="block truncate text-xs font-normal leading-tight text-slate-500">
                {t("header.agencySubtitle")}
              </span>
            </span>
            <Icon name="chevron-down" className="h-4 w-4 shrink-0 text-slate-500" />
          </button>

          {open && (
            <div
              role="menu"
              className={`${portalCardClass} absolute left-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] p-1`}
            >
              {memberships.map((membership) => {
                const isCurrent = membership.id === currentMembershipId;
                return (
                  <button
                    key={membership.id}
                    type="button"
                    role="menuitem"
                    disabled={switchingId !== null}
                    onClick={() => void handleSwitch(membership)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-50 disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">
                        {membership.agency.name}
                      </span>
                      {membership.client?.name && (
                        <span className="block truncate text-xs text-slate-500">
                          {membership.client.name}
                        </span>
                      )}
                    </span>
                    {isCurrent && (
                      <Icon name="check" className="h-4 w-4 shrink-0 text-[var(--brand-ink)]" />
                    )}
                  </button>
                );
              })}
              {switchError && (
                <p role="alert" className="px-3 py-2 text-xs font-medium text-red-600">
                  {t("header.switchFailed")}
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold leading-tight text-slate-900">
            {agencyName}
          </span>
          <span className="block truncate text-xs leading-tight text-slate-500">
            {t("header.agencySubtitle")}
          </span>
        </span>
      )}
    </div>
  );
}

// FE-052: profile picture when the identity has uploaded one,
// otherwise the brand initial tile (unchanged fallback).
function UserAvatar({ name, sizeClass }: { name: string; sizeClass: string }) {
  const { session, avatarVersion } = usePortalAuth();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [avatarVersion]);
  if (session?.client?.has_avatar && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/portal/auth/avatar?v=${avatarVersion}`}
        alt=""
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-2 ring-slate-200`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-[var(--brand)] text-sm font-semibold text-[var(--brand-on)] ring-2 ring-slate-200`}
    >
      {initialOf(name || "?")}
    </span>
  );
}

export function PortalHeader() {
  const t = useTranslations("Portal");
  const pathname = usePathname() || "";
  const { session, logout, isLoading } = usePortalAuth();
  const locale = useLocale();
  const confirm = useConfirm();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<{ right: number; top: number } | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerEntered, setDrawerEntered] = useState(false);
  const avatarRootRef = useRef<HTMLDivElement>(null);
  const avatarButtonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const mobileButtonRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);

  const clientCompany = session?.membership?.client?.name ?? session?.client?.name ?? "";
  const agencyName = session?.agency?.name ?? session?.membership?.agency?.name ?? "";
  const userName = session?.client?.name ?? "";
  const userEmail = session?.client?.email ?? "";
  // FIX-075 Mẫu D: customer context block at the top of the mobile drawer.
  const customerName = clientCompany || agencyName || userName || "";

  // FIX-070: the dropdown renders through a portal with fixed
  // positioning (same approach as the shared ActionMenu, FIX-020).
  // Rendered in place it was clipped: the header's backdrop-blur
  // creates a stacking context, so the dropdown's z-50 only competed
  // inside the header and the Portal glass cards (own stacking
  // contexts, later in DOM order) painted over its lower half — the
  // menu items, Sign out included, were unreachable. FE-038: the
  // header no longer blurs, but the fixed/portal rendering stays —
  // page cards below keep their own stacking contexts.
  const placeDropdown = () => {
    const btn = avatarButtonRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    // w-64 = 256px; keep the menu fully inside the viewport.
    const right = Math.min(
      Math.max(8, window.innerWidth - r.right),
      Math.max(8, window.innerWidth - 256 - 8),
    );
    setDropdownPos({ right, top: r.bottom + 8 });
  };

  // Measure and position as soon as the (initially hidden) menu mounts.
  useLayoutEffect(() => {
    if (dropdownOpen) placeDropdown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dropdownOpen]);

  // Close dropdown on outside click / Escape; follow the button on
  // scroll / resize. The menu lives in a portal, so the outside check
  // must cover both the button root and the menu element.
  useEffect(() => {
    if (!dropdownOpen) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        avatarRootRef.current && !avatarRootRef.current.contains(target) &&
        dropdownRef.current && !dropdownRef.current.contains(target)
      ) {
        setDropdownOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    const onMove = () => placeDropdown();
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dropdownOpen]);

  // FIX-073: the mobile menu is a drawer sliding in from the left over a
  // backdrop. It renders through a portal with fixed positioning (same
  // approach as FIX-070/FIX-072): the header's backdrop-blur would
  // otherwise create a stacking context that lets later page content
  // paint over it, and a fixed overlay never shifts page content.
  // Close on: picking an item, clicking the backdrop, re-clicking the
  // hamburger, or pressing Escape.
  useEffect(() => {
    if (!mobileOpen) {
      setDrawerEntered(false);
      return;
    }
    const id = requestAnimationFrame(() => setDrawerEntered(true));
    return () => cancelAnimationFrame(id);
  }, [mobileOpen]);

  // Close drawer on outside click / Escape. The panel lives in a portal,
  // so the outside check must cover both the hamburger button and the
  // panel element.
  useEffect(() => {
    if (!mobileOpen) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        mobileButtonRef.current && !mobileButtonRef.current.contains(target) &&
        mobilePanelRef.current && !mobilePanelRef.current.contains(target)
      ) {
        setMobileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  // Close mobile panel on route change.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleSignOut = async () => {
    setDropdownOpen(false);
    setMobileOpen(false);
    const ok = await confirm(t("header.signOutConfirmMessage"), {
      title: t("header.signOutConfirmTitle"),
      confirmLabel: t("header.signOut"),
      intent: "revoke",
      icon: "log-out",
    });
    if (!ok) return;
    await logout();
    // FIX-072: after sign-out return to the public landing page
    // (/portal). Full reload, not router.replace: while the session
    // was alive the middleware redirected /portal/login back to
    // /portal, and Next's client router cache can keep serving that
    // cached redirect for the guest header's sign-in link — clicking
    // it then appears to do nothing until a manual reload. A hard
    // navigation drops the router cache (same pattern as the
    // agency switch and the dead-session recovery).
    window.location.replace(`/${locale}/portal`);
  };

  const isOverview = pathname === "/portal" || pathname === "/portal/";
  const isInvoices = pathname === "/portal/invoices" || pathname.startsWith("/portal/invoices/");

  // Drawer nav items: active state is a brand-tint pill (FE-038,
  // replacing the Mẫu D emerald-50 pill).
  const mobileItemClass = (active: boolean) =>
    `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
      active ? "bg-[var(--brand-tint)] text-[var(--brand-ink)]" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
    }`;

  if (!session && isLoading) {
    // Session bootstrap still running: render no sign-in link yet.
    // The guest header used to flash here on every authenticated
    // page load, and its /portal/login link prefetched while the
    // portal_token cookie existed — middleware redirected that
    // prefetch to /portal and the cached redirect later swallowed
    // the real sign-in click after logout.
    return (
      <header className="bg-white shadow-soft-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <span className="truncate text-lg font-bold tracking-tight text-slate-900">
            {t("brand")}
          </span>
        </div>
      </header>
    );
  }

  if (!session) {
    // Guest header (public landing / auth pages): no agency context
    // exists yet, so no white-label block — just the product wordmark
    // as plain text (FE-038 removed the Brewbase logo tile and the
    // "Partner Access" chip), language switch and the sign-in action.
    return (
      <header className="bg-white shadow-soft-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <span className="truncate text-lg font-bold tracking-tight text-slate-900">
            {t("brand")}
          </span>
          <div className="flex shrink-0 items-center gap-3">
            <LocaleSwitcher />
            <Link
              href="/portal/login"
              prefetch={false}
              className="inline-flex items-center justify-center rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-[var(--brand-on)] transition-colors hover:bg-[var(--brand-hover)]"
            >
              {t("landing.ctaPrimary")}
            </Link>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="relative z-50 bg-white shadow-soft-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: white-label agency block (tile + name / switcher) */}
        <AgencyBlock />

        {/* Center: nav (desktop only) */}
        <div className="hidden flex-1 justify-center lg:flex">
          <PortalNav />
        </div>

        {/* Right */}
        <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
          <button
            ref={mobileButtonRef}
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            aria-label={t("header.openMenu")}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            <Icon name="menu" className="h-5 w-5" />
          </button>

          {/* On mobile the header keeps only the agency block +
              hamburger; language switching + account live inside the
              drawer (FIX-075 behaviour, kept by FE-038). */}
          <span className="hidden lg:inline-flex">
            <LocaleSwitcher />
          </span>

          <div ref={avatarRootRef} className="relative hidden lg:block">
            <button
              ref={avatarButtonRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={dropdownOpen}
              aria-label={t("header.accountMenu")}
              onClick={() => {
                if (dropdownOpen) setDropdownPos(null);
                setDropdownOpen((v) => !v);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-ink)] focus-visible:ring-offset-2"
            >
              <UserAvatar name={userName} sizeClass="h-10 w-10" />
            </button>

            {dropdownOpen &&
              createPortal(
                <div
                  ref={dropdownRef}
                  role="menu"
                  style={
                    dropdownPos
                      ? { top: dropdownPos.top, right: dropdownPos.right }
                      : { top: 0, right: 0, visibility: "hidden" }
                  }
                  className={`${portalCardClass} fixed z-50 w-64 overflow-hidden`}
                >
                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                  <UserAvatar name={userName} sizeClass="h-9 w-9" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {userName}
                    </p>
                    <p className="truncate text-xs text-slate-500">{userEmail}</p>
                  </div>
                </div>
                <div className="p-1">
                  <Link
                    href="/portal/account"
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Icon name="user" className="h-4 w-4 shrink-0" />
                    {t("nav.account")}
                  </Link>
                  <Link
                    href="/portal/account#change-password"
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Icon name="lock" className="h-4 w-4 shrink-0" />
                    {t("header.changePassword")}
                  </Link>
                </div>
                <div className="border-t border-slate-100 p-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Icon name="log-out" className="h-4 w-4 shrink-0" />
                    {t("header.signOut")}
                  </button>
                </div>
                </div>,
                document.body,
              )}
          </div>
        </div>
      </div>

      {/* FIX-073 + FIX-075 drawer mechanics kept; FE-038 reskin: the
          top block uses the agency brand colour (customer context:
          avatar + customer name, white text); nav items carry icons;
          active is a brand-tint pill. Account block (avatar + name +
          email), Hồ sơ → /portal/account, EN/VI language row and a
          danger Đăng xuất button sit at the bottom inside the drawer.
          Close on: picking an item · clicking backdrop · re-clicking
          hamburger · Escape. 280px wide, 280ms slide, slate-900/50
          backdrop. Sign-out still goes through the shared ConfirmDialog. */}
      {mobileOpen &&
        createPortal(
          <>
            <div
              aria-hidden="true"
              className={`fixed inset-0 z-40 bg-slate-900/50 transition-opacity duration-[280ms] ease-out lg:hidden ${
                drawerEntered ? "opacity-100" : "opacity-0"
              }`}
              onClick={() => setMobileOpen(false)}
            />
            <div
              ref={mobilePanelRef}
              role="dialog"
              aria-modal="true"
              aria-label={t("header.openMenu")}
              className={`fixed left-0 top-0 z-50 flex h-full w-[280px] max-w-[calc(100vw-3rem)] flex-col overflow-y-auto bg-white shadow-xl transition-transform duration-[280ms] ease-out lg:hidden ${
                drawerEntered ? "translate-x-0" : "-translate-x-full"
              }`}
            >
              {/* Customer context block */}
              <div className="flex shrink-0 items-center gap-3 bg-[var(--brand)] px-4 py-4 text-[var(--brand-on)]">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm font-semibold ring-2 ring-slate-200"
                >
                  {initialOf(customerName || "?")}
                </span>
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {customerName || agencyName}
                </p>
              </div>

              {/* Navigation */}
              <nav className="flex flex-col gap-1 px-2 py-3">
                <Link
                  href="/portal"
                  onClick={() => setMobileOpen(false)}
                  className={mobileItemClass(isOverview)}
                >
                  <Icon name="layout-dashboard" className="h-4 w-4 shrink-0" />
                  {t("nav.overview")}
                </Link>
                <Link
                  href="/portal/invoices"
                  onClick={() => setMobileOpen(false)}
                  className={mobileItemClass(isInvoices)}
                >
                  <Icon name="receipt" className="h-4 w-4 shrink-0" />
                  {t("nav.invoices")}
                </Link>
              </nav>

              {/* Account block */}
              <div className="mt-auto flex flex-col gap-1 border-t border-slate-100 px-2 py-3">
                <div className="flex items-center gap-3 px-3 py-2">
                  <UserAvatar name={userName} sizeClass="h-9 w-9" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{userName}</p>
                    <p className="truncate text-xs text-slate-500">{userEmail}</p>
                  </div>
                </div>
                <Link
                  href="/portal/account"
                  onClick={() => setMobileOpen(false)}
                  className={mobileItemClass(pathname === "/portal/account" || pathname.startsWith("/portal/account/"))}
                >
                  <Icon name="user" className="h-4 w-4 shrink-0" />
                  <DrawerProfileLabel />
                </Link>
                <DrawerLanguageRow />
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100"
                >
                  <Icon name="log-out" className="h-4 w-4 shrink-0" />
                  {t("header.signOut")}
                </button>
              </div>
            </div>
          </>,
          document.body,
        )}
    </header>
  );
}

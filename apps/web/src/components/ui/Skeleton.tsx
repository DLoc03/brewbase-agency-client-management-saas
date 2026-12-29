"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Skeleton loading system (DEC-021, UI_GUIDELINES section 9).
 *
 * A skeleton is a geometric twin of the real content: same frame,
 * same heights, so data swaps in without layout shift. The pulse
 * animation only runs under motion-safe, so users who prefer
 * reduced motion get a static skeleton (DEC-021).
 *
 * FIX-096 static-frame rule: the page frame that does not depend
 * on the session or on API data (title, description, filter
 * labels, back link, section headings) renders as real text from
 * the first frame — translations are available synchronously, so
 * it must never wait behind the `isLoading || !session` gate.
 * Only data regions and permission-dependent controls (create
 * buttons, allowed tabs) get a same-geometry skeleton in place.
 * A whole-page skeleton / centred "loading" text behind the
 * session gate pushes the real header down when data arrives.
 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`motion-safe:animate-pulse rounded bg-muted ${className}`} />;
}

/**
 * DEC-046 timing, cold load / route change: the geometric skeleton
 * shows from the first frame. The old ~200 ms wait (DEC-021) left a
 * low empty placeholder that real content then burst out of,
 * pushing everything below it. A same-geometry skeleton cannot
 * push anything, however fast the data returns.
 */
export function useColdSkeleton(active: boolean): boolean {
  return active;
}

/**
 * DEC-046 timing, in-place refetch only: a skeleton appears only
 * when loading lasts longer than ~200 ms, and once visible it
 * stays for at least ~350 ms so it cannot blink. Cold loads use
 * useColdSkeleton instead; refetches keep previous data visible
 * wherever the page supports it.
 */
export function useDelayedSkeleton(active: boolean, delayMs = 200, minMs = 350): boolean {
  const [show, setShow] = useState(false);
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    let showTimer: ReturnType<typeof setTimeout> | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    if (active) {
      showTimer = setTimeout(() => {
        shownAtRef.current = Date.now();
        setShow(true);
      }, delayMs);
    } else if (shownAtRef.current !== null) {
      const elapsed = Date.now() - shownAtRef.current;
      const remain = Math.max(0, minMs - elapsed);
      hideTimer = setTimeout(() => {
        shownAtRef.current = null;
        setShow(false);
      }, remain);
    }

    return () => {
      if (showTimer) clearTimeout(showTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [active, delayMs, minMs]);

  return show;
}

/** Twin of a standard data card (list grid cell) while loading. */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="h-4 w-1/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={`h-4 ${i === lines - 1 ? "w-1/2" : "w-5/6"}`} />
      ))}
    </div>
  );
}

/** A grid of card twins matching the list grids (sm:2, xl/lg:3). */
export function SkeletonCardGrid({ count = 6, variant = "xl3" }: { count?: number; variant?: "xl3" | "lg3" }) {
  return (
    <div aria-hidden className={`grid gap-4 sm:grid-cols-2 ${variant === "xl3" ? "xl:grid-cols-3" : "lg:grid-cols-3"}`}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

/** Twin of a row of statistic cards (icon disc, label, value, sub-line). */
export function SkeletonStatRow({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-card bg-card p-5 shadow-soft">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="mt-4 h-8 w-20" />
          <Skeleton className="mt-2 h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

/** Twin of a data table inside a card: header row plus body rows. */
export function SkeletonTableCard({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div aria-hidden className="overflow-hidden rounded-card bg-card shadow-soft">
      <div className="flex gap-4 bg-slate-50/60 px-4 py-3">
        {Array.from({ length: columns }).map((_, c) => (
          <Skeleton key={c} className="h-3 flex-1" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex gap-4 px-4 py-3">
            {Array.from({ length: columns }).map((_, c) => (
              <Skeleton key={c} className={`h-4 flex-1 ${c === 0 ? "max-w-[40%]" : ""}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Twin of an insights/report tab body: stat row above a table card. */
export function SkeletonTabBody() {
  return (
    <div aria-hidden className="space-y-4">
      <SkeletonStatRow count={4} />
      <SkeletonTableCard rows={6} columns={5} />
    </div>
  );
}

/** Twin of a permission-dependent tab bar (labels wait for the
 * session, so only same-height pills show; the border row and
 * height match the real tabs so nothing below moves). */
export function SkeletonTabBar({ count = 3 }: { count?: number }) {
  return (
    <div aria-hidden className="flex h-9 items-center gap-2 border-b border-slate-100">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-4 w-24" />
      ))}
    </div>
  );
}

/** Twin of a detail page: back link, title, meta line, stats, sections.
 * Pass `backLink` to render the static back link as real text from
 * the first frame instead of a grey bar (FIX-096). */
export function SkeletonDetailPage({ backLink }: { backLink?: ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {backLink ?? <Skeleton className="h-5 w-32" />}
        <Skeleton className="h-7 w-72 max-w-full" />
        <Skeleton className="h-5 w-48" />
      </div>
      <SkeletonStatRow count={4} />
      <div className="rounded-card bg-card p-5 shadow-soft">
        <Skeleton className="h-5 w-40" />
        <div className="mt-4 space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
      <SkeletonTableCard rows={5} columns={4} />
    </div>
  );
}

/**
 * Route-segment fallback frame with the REAL static title and
 * description (FIX-096 follow-up, 80% acceptance): a grey bar in
 * place of the title, with no description line, made the real
 * header push everything down when the page chunk mounted.
 * Per-route loading.tsx passes the page's own translated
 * title/subtitle; only the data region below is a skeleton.
 */
export function PageLoadingFrame({
  title,
  subtitle,
  variant = "list",
  className = "space-y-6",
  titleClassName = "text-xl font-semibold tracking-tight",
  subtitleClassName = "text-sm text-muted-foreground",
}: {
  title: string;
  subtitle?: string;
  variant?: "list" | "form" | "cards";
  className?: string;
  titleClassName?: string;
  subtitleClassName?: string;
}) {
  return (
    <div className={className} aria-busy="true">
      <div>
        <h1 className={titleClassName}>{title}</h1>
        {subtitle ? <p className={subtitleClassName}>{subtitle}</p> : null}
      </div>
      {variant === "list" ? (
        <>
          <div aria-hidden className="flex flex-wrap gap-3">
            <Skeleton className="h-10 w-64 max-w-full rounded-lg" />
            <Skeleton className="h-10 w-40 rounded-lg" />
            <Skeleton className="h-10 w-40 rounded-lg" />
          </div>
          <SkeletonTableCard rows={8} columns={5} />
        </>
      ) : variant === "cards" ? (
        <SkeletonCardGrid count={6} />
      ) : (
        <div aria-hidden className="space-y-4 rounded-card bg-card p-5 shadow-soft">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </div>
  );
}

/** Data-region twin of a list page: filter bar, table card.
 * No title skeleton — static headers render as real text via
 * PageLoadingFrame in per-route loading.tsx (FIX-096). */
export function SkeletonListPage() {
  return (
    <div aria-hidden className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-10 w-64 max-w-full rounded-lg" />
        <Skeleton className="h-10 w-40 rounded-lg" />
        <Skeleton className="h-10 w-40 rounded-lg" />
      </div>
      <SkeletonTableCard rows={8} columns={5} />
    </div>
  );
}

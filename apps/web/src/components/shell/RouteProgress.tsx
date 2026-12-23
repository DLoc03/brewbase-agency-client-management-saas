"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { usePathname } from "next/navigation";

/**
 * Thin route-change progress bar (DEC-046), the YouTube/Facebook
 * signal that a click registered while the next page's skeleton
 * takes over the content region. Starts on internal link clicks
 * and back/forward, completes when the pathname changes.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const firstRender = useRef(true);

  useEffect(() => {
    const start = () => setState("running");
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || anchor.target === "_blank") return;
      if (href.split("?")[0] === window.location.pathname) return;
      start();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", start);
    };
  }, []);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setState((s) => (s === "running" ? "done" : s));
    const timer = setTimeout(() => setState("idle"), 350);
    return () => clearTimeout(timer);
  }, [pathname]);

  if (state === "idle") return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5">
      <div
        className={`h-full bg-primary transition-[width,opacity] duration-300 ease-out motion-reduce:transition-none ${
          state === "running" ? "w-4/5 opacity-100" : "w-full opacity-0"
        }`}
      />
    </div>
  );
}

/**
 * Reset the shell's scroll region to the top on route change so a
 * new page never starts at the previous page's scroll offset.
 * Back/forward keeps the browser-restored position.
 */
export function useMainScrollReset(ref: RefObject<HTMLElement | null>) {
  const pathname = usePathname();
  const popRef = useRef(false);
  const firstRender = useRef(true);

  useEffect(() => {
    const onPop = () => {
      popRef.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (popRef.current) {
      popRef.current = false;
      return;
    }
    ref.current?.scrollTo({ top: 0 });
  }, [pathname, ref]);
}

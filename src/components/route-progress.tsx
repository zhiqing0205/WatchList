"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const SHOW_DELAY = 200; // Only show overlay if navigation takes longer than this

export function RouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navKeyRef = useRef(`${pathname}?${searchParams.toString()}`);

  const cleanup = useCallback(() => {
    if (showTimerRef.current) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const startLoading = useCallback(() => {
    cleanup();
    // Only show progress for slow navigation.
    showTimerRef.current = setTimeout(() => {
      setVisible(true);
      hideTimerRef.current = setTimeout(() => setVisible(false), 10000);
    }, SHOW_DELAY);
  }, [cleanup]);

  const finishLoading = useCallback(() => {
    cleanup();
    // If overlay is visible, hide it after a brief moment
    // If it hasn't appeared yet, the cleanup() already cancelled the timer
    hideTimerRef.current = setTimeout(() => {
      setVisible(false);
    }, 100);
  }, [cleanup]);

  // Detect navigation completion
  useEffect(() => {
    const newKey = `${pathname}?${searchParams.toString()}`;
    if (newKey !== navKeyRef.current) {
      navKeyRef.current = newKey;
      finishLoading();
    }
  }, [pathname, searchParams, finishLoading]);

  // Intercept clicks on internal links
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      const anchor = e.target.closest("a");
      if (!anchor || !anchor.href) return;
      if (anchor.target === "_blank" || anchor.download) return;
      try {
        const url = new URL(anchor.href, window.location.origin);
        if (url.origin !== window.location.origin) return;
        const currentKey = `${pathname}?${searchParams.toString()}`;
        const newKey = `${url.pathname}?${url.searchParams.toString()}`;
        if (newKey !== currentKey) {
          startLoading();
        }
      } catch {
        // Invalid URL, ignore
      }
    };

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      cleanup();
    };
  }, [pathname, searchParams, startLoading, cleanup]);

  if (!visible) return null;

  return (
    <div role="progressbar" aria-label="页面加载中" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5">
      <div className="h-full animate-[route-bar_4s_ease-out_forwards] bg-primary" />
    </div>
  );
}

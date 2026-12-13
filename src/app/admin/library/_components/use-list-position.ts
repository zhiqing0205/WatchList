"use client";

import { useLayoutEffect, useRef, useState } from "react";

const INITIAL_ROWS = 12;
const PAGE_SIZE = 24;
const STORAGE_KEY = "watchlist:library-position";
type Position = { query: string; top: number; count: number };

function savedPosition(query: string) {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const stored: Position | null = raw && JSON.parse(raw);
    if (stored && stored.query === query && Number.isSafeInteger(stored.count) && Number.isFinite(stored.top)) return stored;
  } catch { /* Browsers may disallow session storage. */ }
  return { query, top: 0, count: INITIAL_ROWS };
}

export function useListPosition(query: string, items: readonly unknown[]) {
  const total = items.length;
  const firstTotal = useRef(total);
  const lastTop = useRef(0);
  const [count, setCount] = useState(INITIAL_ROWS);
  const sentinel = useRef<HTMLButtonElement>(null);
  const restored = useRef(false);
  const target = useRef<Position | null>(null);
  const visible = Math.min(count, total);

  // The first server update after a shallow URL change can call scrollIntoView
  // on the page wrapper. Restore after Next's layout handler, before painting.
  useLayoutEffect(() => {
    if (!restored.current) return;
    const main = document.getElementById("admin-scroll");
    if (!main) return;
    const previous = lastTop.current;
    const frame = requestAnimationFrame(() => {
      if (main.scrollTop !== previous) main.scrollTop = previous;
    });
    return () => cancelAnimationFrame(frame);
  }, [items]);

  useLayoutEffect(() => {
    const main = document.getElementById("admin-scroll");
    if (!main) return;
    const position = savedPosition(query);
    lastTop.current = position.top;
    target.current = position;
    restored.current = false;
    const frame = requestAnimationFrame(() => {
      const needed = Math.max(INITIAL_ROWS, Math.min(firstTotal.current, position.count));
      setCount(needed);
      if (needed <= INITIAL_ROWS) {
        main.scrollTop = position.top;
        restored.current = true;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [query]);

  useLayoutEffect(() => {
    const main = document.getElementById("admin-scroll");
    if (!main) return;
    if (!restored.current && target.current && count >= Math.min(total, target.current.count)) {
      main.scrollTop = target.current.top;
      restored.current = true;
    }
    const remember = () => {
      if (!restored.current) return;
      lastTop.current = main.scrollTop;
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ query, top: main.scrollTop, count }));
      } catch { /* Scroll still works when storage is unavailable. */ }
    };
    main.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("pagehide", remember);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && restored.current) setCount(n => n + PAGE_SIZE);
    }, { root: main, rootMargin: "320px 0px" });
    if (sentinel.current) observer.observe(sentinel.current);
    return () => {
      main.removeEventListener("scroll", remember);
      window.removeEventListener("pagehide", remember);
      observer.disconnect();
    };
  }, [count, query, total]);

  return { visible, sentinel, more: () => setCount(n => n + PAGE_SIZE) };
}

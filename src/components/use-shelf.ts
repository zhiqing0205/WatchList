"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { shelfDestination } from "@/lib/shelf";

export function useShelf(
  track: RefObject<HTMLDivElement | null>,
  active: boolean,
  items: readonly unknown[],
  padding = 0,
) {
  const [edges, setEdges] = useState({ first: true, last: true });
  const destination = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el || !active) return;
    const update = () => {
      const first = el.scrollLeft <= 2;
      const last = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setEdges((old) => (old.first === first && old.last === last ? old : { first, last }));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        destination.current = null;
      }, 160);
    };
    const observer = new ResizeObserver(() => {
      const image = el.querySelector<HTMLElement>("[data-artwork]");
      if (image)
        el.parentElement?.style.setProperty("--arrow-y", image.offsetHeight / 2 + el.clientTop + 4 + "px");
      update();
    });
    observer.observe(el);
    const first = el.querySelector<HTMLElement>("[data-artwork]");
    if (first) observer.observe(first);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      if (timer.current) clearTimeout(timer.current);
      destination.current = null;
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [active, track, items]);
  function move(direction: -1 | 1) {
    const el = track.current;
    if (!el || el.children.length < 2) return;
    const first = el.children[0].getBoundingClientRect();
    const stride = el.children[1].getBoundingClientRect().left - first.left;
    const pageSize = Math.floor((el.clientWidth - padding + stride - first.width + 1) / stride);
    const left = shelfDestination(
      destination.current ?? el.scrollLeft,
      stride,
      pageSize,
      el.scrollWidth - el.clientWidth,
      direction,
    );
    destination.current = left;
    el.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return { edges, move };
}

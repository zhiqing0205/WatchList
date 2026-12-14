"use client";

import { useEffect, useRef, useState } from "react";
import { List, MessageSquareText, Pause, Play, ThumbsUp } from "lucide-react";
import type { Review } from "@/lib/reviews";

type Mode = "moving" | "list" | "off";
const preference = "watchlist:review-display";
function Note({ review: r, repeat = false }: { review: Review; repeat?: boolean }) {
  return (
    <a
      href={r.link}
      target="_blank"
      rel="noreferrer"
      tabIndex={repeat ? -1 : undefined}
      className="review-note inline-flex shrink-0 items-center gap-3 rounded-full border border-white/15 bg-black/55 px-3.5 py-1.5 text-[13px] leading-5 backdrop-blur-sm text-[#f3eee4] hover:border-primary/60 focus-visible:outline"
    >
      <span>{r.excerpt}</span>
      {r.author && <span className="text-xs text-white/55">{r.author}</span>}
      {r.votes != null && (
        <span className="inline-flex items-center gap-1 text-xs text-primary tabular-nums">
          <ThumbsUp size={12} />
          {r.votes.toLocaleString("zh-CN")}
        </span>
      )}
    </a>
  );
}
export function Audience({ reviews, scope }: { reviews: Review[]; scope: string }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [paused, setPaused] = useState(false);
  const [away, setAway] = useState(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function restore() {
      let preferred: string | null = null;
      try {
        preferred = localStorage.getItem(preference);
      } catch {}
      setMode(
        preferred === "off"
          ? "off"
          : reduced.matches || preferred === "list" || reviews.length < 3
            ? "list"
            : "moving",
      );
    }
    restore();
    const observer = new IntersectionObserver(([e]) => setAway(!e.isIntersecting));
    if (section.current) observer.observe(section.current);
    reduced.addEventListener("change", restore);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", restore);
    };
  }, [reviews.length]);
  function choose(next: Mode) {
    setMode(next);
    setPaused(false);
    try {
      localStorage.setItem(preference, next);
    } catch {}
  }
  if (mode===null) return null;
  const source = reviews[0].votes === null ? "TMDB 影评摘录" : "豆瓣高赞短评";
  const count = reviews.length >= 6 ? 2 : 1;
  const lanes = Array.from({ length: count }, (_, i) => reviews.filter((_, j) => j % count === i));
  const controls =
    "inline-flex h-8 items-center gap-1 rounded-md px-1.5 text-xs text-white/85 hover:bg-white/10 hover:text-white";
  return (
    <section
      ref={section}
      aria-label="观众短评"
      data-closed={mode === "off" ? "" : undefined}
      className="min-w-0 text-white drop-shadow-sm"
    >
      <div className="flex items-center justify-between gap-1">
        <h2 className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90 md:text-sm">
          <MessageSquareText size={17} className="text-primary" />
          {source}
          {scope && <span className="text-xs text-white/55">{scope}</span>}
        </h2>
        <div className="flex items-center rounded-full bg-black/40 px-1 backdrop-blur-sm">
          {mode === "moving" && (
            <button className={controls} onClick={() => setPaused((v) => !v)}>
              {paused ? <Play size={14} /> : <Pause size={14} />}
              {paused ? "继续" : "暂停"}
            </button>
          )}
          {mode !== "off" && reviews.length >= 3 && (
            <button className={controls} onClick={() => choose(mode === "list" ? "moving" : "list")}>
              <List size={15} />
              {mode === "list" ? "弹幕" : "列表"}
            </button>
          )}
          <button
            className={controls}
            onClick={() => choose(mode === "off" ? (reviews.length < 3 ? "list" : "moving") : "off")}
          >
            {mode === "off" ? "显示短评" : "关闭"}
          </button>
        </div>
      </div>
      {mode === "moving" && (
        <div data-danmaku className="review-strip mt-1.5 space-y-1.5 overflow-hidden">
          {lanes.map((lane, k) => (
            <div
              key={k}
              className="review-track flex w-max whitespace-nowrap"
              style={{
                animationPlayState: paused || away ? "paused" : undefined,
                animationDelay: -k * 6 + "s",
                animationDuration:
                  Math.max(
                    32,
                    lane.reduce((seconds, row) => seconds + 6 + row.excerpt.length * 0.29, 0),
                  ) + "s",
              }}
            >
              {[0, 1].map((n) => (
                <div key={n} aria-hidden={!!n} className="flex items-center gap-5 pr-5">
                  {lane.map((r) => (
                    <Note key={r.link} review={r} repeat={!!n} />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {mode === "list" && (
        <div className="mt-2 grid max-h-20 gap-2 overflow-y-auto overscroll-contain md:grid-cols-2">
          {reviews.map((r) => (
            <Note key={r.link} review={r} />
          ))}
        </div>
      )}
    </section>
  );
}

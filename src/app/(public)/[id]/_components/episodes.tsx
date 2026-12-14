"use client";

import { useState, useEffect } from "react";
import { ChevronDown, Check, ListVideo } from "lucide-react";
import type { TmdbEpisode } from "@/lib/tmdb";

type Season = { number: number; count: number; year: string };
export function Episodes({
  tmdbId,
  seasons,
  current,
  episode,
}: {
  tmdbId: number;
  seasons: Season[];
  current: number;
  episode: number;
}) {
  const [selected, select] = useState(seasons.find((s) => s.number === current)?.number ?? seasons[0].number);
  const [expanded, expand] = useState<number | null>(null);
  const [retry, refresh] = useState(0);
  const [data, setData] = useState<{ season: number; rows: TmdbEpisode[] | null }>();
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    fetch("/api/tmdb/season/" + tmdbId + "/" + selected, { signal })
      .then(async (res) => {
        const result = await res.json();
        if (!res.ok || !Array.isArray(result.episodes)) throw new Error();
        if (!signal.aborted) setData({ season: selected, rows: result.episodes });
      })
      .catch(() => {
        if (!signal.aborted) setData({ season: selected, rows: null });
      });
    return () => controller.abort();
  }, [tmdbId, selected, retry]);
  const season = seasons.find((s) => s.number === selected)!;
  const rows = data?.season === selected ? data.rows : undefined;
  return (
    <section className="rounded-xl border border-white/10 bg-white/[.035] p-4 md:p-5" aria-label="分集指南">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <ListVideo size={19} className="text-primary" />
        <h2 className="font-semibold">分集指南</h2>
        <span className="text-xs text-muted-foreground">
          {season.year && season.year + " · "}
          {rows?.length || season.count} 集
        </span>
        {seasons.length > 1 && (
          <select
            aria-label="切换季"
            value={selected}
            onChange={(e) => {
              select(Number(e.target.value));
              expand(null);
            }}
            className="ml-auto rounded-lg border bg-card px-2 py-1.5 text-xs"
          >
            {seasons.map((s) => (
              <option key={s.number} value={s.number}>
                第 {s.number} 季
              </option>
            ))}
          </select>
        )}
      </div>
      <div
        key={selected}
        aria-busy={rows === undefined}
        className="overflow-y-auto overscroll-contain border-t border-white/10 pr-1"
        style={{ height: Math.min(4, season.count) * 56 + 2 }}
      >
        {rows === undefined ? (
          Array.from({ length: Math.min(4, season.count) }, (_, i) => (
            <div key={i} className="my-5 h-9 animate-pulse rounded-lg bg-white/[.045]" />
          ))
        ) : rows === null ? (
          <button
            onClick={() => {
              setData(undefined);
              refresh((n) => n + 1);
            }}
            className="py-5 text-sm text-primary"
          >
            分集加载失败，点击重试
          </button>
        ) : !rows.length ? (
          <p className="py-5 text-sm text-muted-foreground">TMDB 暂未提供本季分集信息。</p>
        ) : (
          rows.map((row) => {
            const n = row.episode_number;
            const seen = selected < current || (selected === current && n <= episode);
            const open = n === expanded;
            return (
              <div key={n} className="border-b border-white/5 last:border-none">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => expand(open ? null : n)}
                  className="flex h-[55px] w-full items-center gap-3 text-left text-sm hover:text-primary"
                >
                  <span className="flex w-9 shrink-0 items-center gap-1 text-xs tabular-nums text-primary">
                    {String(n).padStart(2, "0")}
                    {seen && <Check size={13} aria-label="已看" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{row.name || "第 " + n + " 集"}</span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">{row.air_date}</span>
                  {row.runtime != null && row.runtime > 0 && (
                    <span className="text-xs text-muted-foreground">{row.runtime} 分钟</span>
                  )}
                  <ChevronDown size={15} className={open ? "rotate-180" : ""} />
                </button>
                {open && (
                  <p className="pb-4 pl-12 text-sm leading-6 text-white/70">{row.overview || "暂无本集简介"}</p>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

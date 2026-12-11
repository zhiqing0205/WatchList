"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { getImageUrl, getCountryName } from "@/lib/tmdb";
import { computeTvWatchedInfo } from "@/lib/progress";
import { formatDoubanVotes } from "@/lib/douban";
import { STATUS_LABELS, STATUS_BADGE_COLORS } from "@/lib/status";
import type { MediaCardItem } from "@/components/media-card";
import {
  Flame,
  Star,
  ArrowRight,
  Play,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";

const AUTO_ROTATE_MS = 6500;

export function HeroStageCarousel({
  items,
  showDoubanRating,
}: {
  items: MediaCardItem[];
  showDoubanRating: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = items.length > 0 ? activeIndex % items.length : 0;
  const spotlight = items[safeIndex];

  const goNext = useCallback(() => {
    if (items.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % items.length);
  }, [items.length]);

  const goPrev = useCallback(() => {
    if (items.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
  }, [items.length]);

  // Auto-rotate carousel; respects hover/focus, tab visibility, and prefers-reduced-motion
  useEffect(() => {
    if (items.length <= 1 || paused) return;

    const mq =
      typeof window !== "undefined"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (mq?.matches) return;

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, AUTO_ROTATE_MS);

    return () => clearInterval(timer);
  }, [items.length, paused]);

  if (!spotlight) return null;

  const tvInfo =
    spotlight.mediaType === "tv" && spotlight.tvProgress
      ? computeTvWatchedInfo(spotlight.tvProgress)
      : null;
  const watchPercent =
    spotlight.mediaType === "movie"
      ? spotlight.movieProgress?.watched
        ? 100
        : 0
      : tvInfo?.progressPercent || 0;
  const genres: string[] = spotlight.genres ? JSON.parse(spotlight.genres) : [];

  return (
    <section
      className="relative mb-10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* Dynamic blurred ambient backdrop bleed synchronized with active slide */}
      {(spotlight.backdropPath || spotlight.posterPath) && (
        <div
          className="pointer-events-none absolute -inset-x-12 -top-16 -z-10 h-[520px] overflow-hidden opacity-35 blur-[90px] saturate-150 transition-all duration-700"
          aria-hidden="true"
        >
          <Image
            src={getImageUrl(spotlight.backdropPath || spotlight.posterPath, "w780")}
            alt=""
            fill
            className="object-cover"
          />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Widescreen Cinema Stage */}
        <div
          className={`relative flex min-h-[390px] flex-col justify-between overflow-hidden rounded-[18px] border border-[#2B3444] bg-[#141821] sm:min-h-[440px] ${
            items.length > 1 ? "lg:col-span-8" : "lg:col-span-12"
          }`}
        >
          {/* Crossfading backdrop layers */}
          {items.map((slide, idx) => {
            const img = slide.backdropPath || slide.posterPath;
            if (!img) return null;
            const isActive = idx === safeIndex;
            return (
              <Image
                key={slide.id}
                src={getImageUrl(img, "w1280")}
                alt={slide.title}
                fill
                priority={idx === 0}
                className={`object-cover transition-all duration-700 ${
                  isActive ? "scale-100 opacity-60" : "scale-[1.03] opacity-0"
                }`}
              />
            );
          })}

          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(11,13,18,0.40) 0%, rgba(11,13,18,0.55) 45%, rgba(11,13,18,0.96) 100%)",
            }}
          />

          {/* Top bar: Status + Genre tags + Carousel controls */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2C14E] px-3 py-1 font-mono text-[11px] font-semibold text-[#0B0D12]">
                <Flame className="h-3 w-3" />
                {(spotlight.sortOrder || 0) > 0
                  ? "置顶精选"
                  : STATUS_LABELS[spotlight.status as keyof typeof STATUS_LABELS] || "精选"}
              </span>
              <span className="rounded-full border border-white/15 bg-[#0B0D12]/65 px-3 py-1 font-mono text-[11px] text-[#F5F2E9] backdrop-blur-md">
                {spotlight.mediaType === "tv" ? "剧集" : "电影"}
                {spotlight.releaseDate ? ` · ${spotlight.releaseDate.substring(0, 4)}` : ""}
                {spotlight.originCountry ? ` · ${getCountryName(spotlight.originCountry)}` : ""}
              </span>
              {genres.slice(0, 2).map((g, i) => (
                <span
                  key={g}
                  className={`hidden rounded-full border px-2.5 py-0.5 text-[11px] backdrop-blur-md sm:inline-block ${
                    i === 0
                      ? "border-[#F27D62]/45 bg-[#0B0D12]/65 text-[#F27D62]"
                      : "border-white/15 bg-[#0B0D12]/55 text-[#F5F2E9]/85"
                  }`}
                >
                  {g}
                </span>
              ))}
            </div>

            {items.length > 1 && (
              <div className="flex items-center gap-1.5">
                <span className="mr-1 rounded-full border border-white/15 bg-[#0B0D12]/70 px-2.5 py-1 font-mono text-[11px] text-[#F5F2E9]/90 backdrop-blur-md num">
                  {String(safeIndex + 1).padStart(2, "0")} /{" "}
                  {String(items.length).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="上一部精选"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0B0D12]/70 text-[#F5F2E9] backdrop-blur-md transition-colors hover:border-[#F2C14E] hover:text-[#F2C14E]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="下一部精选"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0B0D12]/70 text-[#F5F2E9] backdrop-blur-md transition-colors hover:border-[#F2C14E] hover:text-[#F2C14E]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Bottom hero content */}
          <div className="relative z-10 space-y-4 p-5 pt-10 sm:p-7">
            <div>
              <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2E9] sm:text-5xl">
                {spotlight.title}
              </h1>
              {spotlight.originalTitle && spotlight.originalTitle !== spotlight.title && (
                <p className="mt-1 font-mono text-xs text-[#9AA5B6]">
                  {spotlight.originalTitle}
                </p>
              )}
            </div>

            {/* Dual Ratings (Douban + TMDB) + Progress */}
            <div className="flex flex-wrap items-center gap-2.5">
              {showDoubanRating &&
                spotlight.doubanRating != null &&
                spotlight.doubanRating > 0 && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#4ADE80]/40 bg-[#0B0D12]/80 px-3 py-1 backdrop-blur-sm">
                    <span className="text-xs font-medium text-[#4ADE80]">豆瓣</span>
                    <span className="font-mono text-sm font-semibold text-[#4ADE80] num">
                      {spotlight.doubanRating.toFixed(1)}
                    </span>
                    {formatDoubanVotes(spotlight.doubanVotes) && (
                      <span className="hidden font-mono text-[10px] text-[#9AA5B6] sm:inline">
                        {formatDoubanVotes(spotlight.doubanVotes)}
                      </span>
                    )}
                  </div>
                )}
              {spotlight.voteAverage != null && spotlight.voteAverage > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F2C14E]/40 bg-[#0B0D12]/80 px-3 py-1 backdrop-blur-sm">
                  <Star className="h-3.5 w-3.5 fill-[#F2C14E] text-[#F2C14E]" />
                  <span className="text-xs text-[#9AA5B6]">TMDB</span>
                  <span className="font-mono text-sm font-semibold text-[#F2C14E] num">
                    {spotlight.voteAverage.toFixed(1)}
                  </span>
                </div>
              )}
              {tvInfo &&
                spotlight.tvProgress &&
                (spotlight.tvProgress.currentEpisode || 0) > 0 && (
                  <span className="rounded-full border border-[#F27D62]/40 bg-[#F27D62]/15 px-3 py-1 font-mono text-xs font-medium text-[#F27D62]">
                    看到 S{String(spotlight.tvProgress.currentSeason).padStart(2, "0")}E
                    {String(spotlight.tvProgress.currentEpisode).padStart(2, "0")} ·{" "}
                    {tvInfo.progressPercent}%
                  </span>
                )}
            </div>

            {spotlight.overview && (
              <p className="max-w-2xl line-clamp-2 text-sm leading-relaxed text-[#9AA5B6]">
                {spotlight.overview}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={`/${spotlight.id}`}
                className="inline-flex items-center gap-2 rounded-[10px] bg-[#F2C14E] px-4 py-2.5 text-sm font-semibold text-[#0B0D12] transition-colors hover:bg-[#e5b543]"
              >
                查看详情
                <ArrowRight className="h-4 w-4" />
              </Link>
              {spotlight.playUrl && (
                <a
                  href={spotlight.playUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#2B3444] bg-[#1B2230]/90 px-4 py-2.5 text-sm font-medium text-[#F5F2E9] transition-colors hover:border-[#F2C14E]/60"
                >
                  <Play className="h-4 w-4 fill-[#F2C14E] text-[#F2C14E]" />
                  立即播放
                </a>
              )}
              {showDoubanRating && spotlight.doubanUrl && (
                <a
                  href={spotlight.doubanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#4ADE80]/35 bg-[#4ADE80]/10 px-4 py-2.5 text-sm font-medium text-[#4ADE80] transition-colors hover:bg-[#4ADE80]/20"
                >
                  <ExternalLink className="h-4 w-4" />
                  豆瓣主页
                </a>
              )}
            </div>
          </div>

          {/* Bottom Cinema Timeline Progress Strip */}
          <div className="relative z-10 h-[3px] w-full bg-[#2B3444]">
            <div
              className="h-full bg-[#F2C14E] shadow-[0_0_10px_rgba(242,193,78,0.85)] transition-all duration-500"
              style={{ width: `${Math.max(watchPercent, 4)}%` }}
            />
          </div>
        </div>

        {/* Right Interactive Up-Next Rail */}
        {items.length > 1 && (
          <div className="flex flex-col rounded-[18px] border border-[#2B3444] bg-[#141821]/90 p-4 backdrop-blur-sm sm:p-5 lg:col-span-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#2B3444] pb-3">
              <h2 className="font-display text-base font-semibold text-[#F5F2E9]">
                近期焦点
              </h2>
              <span className="rounded-full bg-[#1B2230] px-2.5 py-0.5 font-mono text-[11px] text-[#9AA5B6]">
                {paused ? "PAUSED" : "AUTO"}
              </span>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-2">
              {items.map((item, idx) => {
                const isActive = idx === safeIndex;
                const hasDouban =
                  showDoubanRating && item.doubanRating != null && item.doubanRating > 0;
                const hasTmdb = item.voteAverage != null && item.voteAverage > 0;

                return (
                  <div
                    key={item.id}
                    className={`group relative flex items-center gap-3 overflow-hidden rounded-[12px] border p-2 transition-colors ${
                      isActive
                        ? "border-[#F2C14E]/60 bg-[#1B2230]"
                        : "border-transparent hover:border-[#2B3444] hover:bg-[#1B2230]/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-[8px] border border-[#2B3444] bg-[#1B2230]">
                        <Image
                          src={getImageUrl(item.posterPath, "w185")}
                          alt={item.title}
                          fill
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0 text-[9px] font-semibold ${
                              STATUS_BADGE_COLORS[item.status as keyof typeof STATUS_BADGE_COLORS]
                            }`}
                          >
                            {STATUS_LABELS[item.status as keyof typeof STATUS_LABELS]}
                          </span>
                          <p
                            className={`truncate font-display text-sm font-semibold transition-colors ${
                              isActive
                                ? "text-[#F2C14E]"
                                : "text-[#F5F2E9] group-hover:text-[#F2C14E]"
                            }`}
                          >
                            {item.title}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#9AA5B6] num">
                          <span>
                            {item.mediaType === "tv" ? "剧集" : "电影"}
                            {item.releaseDate ? ` · ${item.releaseDate.substring(0, 4)}` : ""}
                          </span>
                          {hasDouban && (
                            <span className="text-[#4ADE80]">
                              豆 {item.doubanRating!.toFixed(1)}
                            </span>
                          )}
                          {hasTmdb && (
                            <span className="text-[#F2C14E]">
                              ★ {item.voteAverage!.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <Link
                      href={`/${item.id}`}
                      aria-label={`打开 ${item.title} 详情`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2B3444] bg-[#141821] text-[#9AA5B6] transition-colors hover:border-[#F2C14E] hover:text-[#F2C14E]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>

                    {/* Active slide highlight rule */}
                    {isActive && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#F2C14E]/80" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

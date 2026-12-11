"use client";

import { useState, useCallback, useRef, useLayoutEffect, createContext, useContext } from "react";
import Image from "next/image";
import Link from "next/link";
import { createPortal } from "react-dom";
import { getImageUrl, getCountryName } from "@/lib/tmdb";
import { computeTvWatchedInfo } from "@/lib/progress";
import { formatDoubanVotes } from "@/lib/douban";
import { Badge } from "@/components/ui/badge";
import { ChevronRight, Star, Play, ExternalLink } from "lucide-react";
import type { MediaItem } from "@/db/schema";
import { STATUS_LABELS, STATUS_BADGE_COLORS } from "@/lib/status";

interface TvProgressInfo {
  currentSeason: number | null;
  currentEpisode: number | null;
  totalSeasons: number | null;
  seasonDetails: string | null;
}

interface MovieProgressInfo {
  watched: boolean | null;
  watchedAt: string | null;
}

export type MediaCardItem = MediaItem & {
  tvProgress?: TvProgressInfo | null;
  movieProgress?: MovieProgressInfo | null;
};

const GridHoverContext = createContext<{
  hoveredId: number | null;
  onHoverStart: (id: number, el: HTMLElement) => void;
  onHoverEnd: () => void;
}>({ hoveredId: null, onHoverStart: () => {}, onHoverEnd: () => {} });

function computeWatchPercent(item: MediaCardItem): number {
  if (item.mediaType === "movie") {
    return item.movieProgress?.watched ? 100 : 0;
  }
  if (item.mediaType === "tv" && item.tvProgress) {
    return computeTvWatchedInfo(item.tvProgress).progressPercent;
  }
  return 0;
}

function getTvStats(tvProgress: TvProgressInfo | null | undefined) {
  if (!tvProgress) return null;
  const seasonDetails: { season_number: number; episode_count: number }[] =
    tvProgress.seasonDetails ? JSON.parse(tvProgress.seasonDetails) : [];
  const seasons = seasonDetails.filter((s) => s.season_number > 0);
  const totalSeasons = seasons.length || tvProgress.totalSeasons || 0;
  const totalEpisodes = seasons.reduce(
    (sum, s) => sum + (s.episode_count || 0),
    0
  );
  return { totalSeasons, totalEpisodes };
}

const PREVIEW_DELAY = 380;

export function MediaCard({
  item,
  showDoubanRating = true,
}: {
  item: MediaCardItem;
  showDoubanRating?: boolean;
}) {
  const watchPercent = computeWatchPercent(item);
  const tvStats =
    item.mediaType === "tv" ? getTvStats(item.tvProgress) : null;
  const tmdbRating =
    item.voteAverage != null && item.voteAverage > 0
      ? parseFloat(item.voteAverage.toFixed(1))
      : null;
  const doubanRating =
    showDoubanRating && item.doubanRating != null && item.doubanRating > 0
      ? parseFloat(item.doubanRating.toFixed(1))
      : null;
  const countryName = getCountryName(item.originCountry);

  const { hoveredId, onHoverStart, onHoverEnd } = useContext(GridHoverContext);
  const isHovered = hoveredId === item.id;

  const cardRef = useRef<HTMLAnchorElement>(null);

  const handleMouseEnter = useCallback(() => {
    if (cardRef.current) {
      onHoverStart(item.id, cardRef.current);
    }
  }, [item.id, onHoverStart]);

  const handleMouseLeave = useCallback(() => {
    onHoverEnd();
  }, [onHoverEnd]);

  const isPinned = (item.sortOrder || 0) > 0;

  return (
    <Link
      ref={cardRef}
      href={`/${item.id}`}
      className={`group flex flex-col overflow-hidden rounded-[18px] border bg-[#141821] transition-all duration-200 hover:-translate-y-1 hover:bg-[#1B2230] ${
        isPinned
          ? "border-[#F2C14E]/60 hover:border-[#F2C14E]"
          : "border-[#2B3444] hover:border-[#F2C14E]/60"
      }`}
      style={{
        position: "relative",
        zIndex: isHovered ? 101 : undefined,
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Full-color poster artwork */}
      <div className="relative aspect-[2/3] overflow-hidden bg-[#1B2230]">
        <Image
          src={getImageUrl(item.posterPath, "w342")}
          alt={item.title}
          fill
          className="object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
        />

        {/* Edge gradients for crisp badge legibility */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#0B0D12]/75 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B0D12]/85 via-[#0B0D12]/35 to-transparent" />

        {/* Top left: status pill + pin dot */}
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <Badge
            variant="secondary"
            className={`${STATUS_BADGE_COLORS[item.status as keyof typeof STATUS_BADGE_COLORS]} rounded-full border-0 px-2 py-0.5 text-[10px] font-semibold`}
          >
            {STATUS_LABELS[item.status as keyof typeof STATUS_LABELS]}
          </Badge>
          {isPinned && (
            <span
              className="h-2 w-2 rounded-full bg-[#F2C14E] ring-2 ring-[#0B0D12]"
              title="置顶"
            />
          )}
        </div>

        {/* Top right: Dual ratings (Douban + TMDB, never personal rating) */}
        {(doubanRating !== null || tmdbRating !== null) && (
          <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1">
            {doubanRating !== null && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-[#4ADE80]/45 bg-[#0B0D12]/85 px-2 py-0.5 font-mono text-[11px] font-medium leading-none text-[#4ADE80] backdrop-blur-sm num"
                title="豆瓣评分"
              >
                <span className="font-sans text-[9px] font-semibold">豆</span>
                {doubanRating.toFixed(1)}
              </span>
            )}
            {tmdbRating !== null && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-[#F2C14E]/45 bg-[#0B0D12]/85 px-2 py-0.5 font-mono text-[11px] font-medium leading-none text-[#F2C14E] backdrop-blur-sm num"
                title="TMDB 评分"
              >
                <Star className="h-2.5 w-2.5 fill-[#F2C14E] text-[#F2C14E]" />
                {tmdbRating.toFixed(1)}
              </span>
            )}
          </div>
        )}

        {/* Bottom overlay: country & seasons */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between font-mono text-[10px] text-[#F5F2E9]/90">
          <span className="rounded-full bg-[#0B0D12]/70 px-2 py-0.5 backdrop-blur-sm">
            {countryName || (item.mediaType === "tv" ? "TV" : "MOVIE")}
          </span>
          {item.playUrl && (
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F2C14E] text-[#0B0D12] opacity-90 transition-transform group-hover:scale-110">
              <Play className="h-2.5 w-2.5 fill-current" />
            </span>
          )}
        </div>

        {/* Video-player timeline progress bar along bottom edge of poster */}
        {watchPercent > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#2B3444]/80">
            <div
              className="h-full bg-[#F2C14E] shadow-[0_0_8px_rgba(242,193,78,0.85)] transition-all"
              style={{ width: `${watchPercent}%` }}
            />
          </div>
        )}
      </div>

      {/* Card Footer */}
      <div className="flex flex-1 flex-col justify-between gap-1.5 p-3.5">
        <h3 className="line-clamp-1 font-display text-[15px] font-semibold leading-snug text-[#F5F2E9] transition-colors group-hover:text-[#F2C14E]">
          {item.title}
        </h3>
        <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#9AA5B6] num">
          <span className="truncate">
            {item.mediaType === "tv" ? "剧集" : "电影"}
            {item.releaseDate ? ` · ${item.releaseDate.substring(0, 4)}` : " · 待定"}
          </span>
          {item.mediaType === "tv" &&
          item.tvProgress &&
          (item.tvProgress.currentEpisode || 0) > 0 ? (
            <span className="shrink-0 rounded-full bg-[#F27D62]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#F27D62]">
              S{String(item.tvProgress.currentSeason).padStart(2, "0")}E
              {String(item.tvProgress.currentEpisode).padStart(2, "0")}
            </span>
          ) : tvStats && tvStats.totalEpisodes > 0 ? (
            <span className="shrink-0 text-[10px]">
              {tvStats.totalSeasons}季·{tvStats.totalEpisodes}集
            </span>
          ) : item.movieProgress?.watched ? (
            <span className="shrink-0 rounded-full bg-[#4ADE80]/15 px-1.5 py-0.5 text-[10px] text-[#4ADE80]">
              已看
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

/* ── Preview Popup ──────────────────────────────────── */

function PreviewPopup({
  item,
  anchorRect,
  showDoubanRating = true,
}: {
  item: MediaCardItem;
  anchorRect: DOMRect;
  showDoubanRating?: boolean;
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const genres: string[] = item.genres ? JSON.parse(item.genres) : [];
  const tvStats = item.mediaType === "tv" ? getTvStats(item.tvProgress) : null;
  const countryName = getCountryName(item.originCountry);
  const tmdbRating =
    item.voteAverage != null && item.voteAverage > 0 ? item.voteAverage : null;
  const doubanRating =
    showDoubanRating && item.doubanRating != null && item.doubanRating > 0
      ? item.doubanRating
      : null;
  const doubanVotesText = formatDoubanVotes(item.doubanVotes);

  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;

    const pw = popup.offsetWidth;
    const ph = popup.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 14;

    let left: number;
    if (anchorRect.right + gap + pw < vw) {
      left = anchorRect.right + gap;
    } else if (anchorRect.left - gap - pw > 0) {
      left = anchorRect.left - gap - pw;
    } else {
      left = Math.max(8, (vw - pw) / 2);
    }

    let top = anchorRect.top + anchorRect.height / 2 - ph / 2;
    if (top < 12) top = 12;
    if (top + ph > vh - 12) top = vh - 12 - ph;

    popup.style.top = `${top}px`;
    popup.style.left = `${left}px`;
    popup.style.opacity = "1";
  }, [anchorRect]);

  return createPortal(
    <div
      ref={popupRef}
      className="fixed z-[102] w-[336px] max-w-[42vw] overflow-hidden rounded-[14px] border border-[#2B3444] bg-[#1B2230] shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
      style={{
        top: -9999,
        left: -9999,
        maxHeight: "calc(100vh - 24px)",
        opacity: 0,
        transition: "opacity 160ms ease",
        pointerEvents: "none",
      }}
    >
      {/* Mini widescreen still preview */}
      {item.backdropPath && (
        <div className="relative h-28 w-full overflow-hidden bg-[#141821]">
          <Image
            src={getImageUrl(item.backdropPath, "w780")}
            alt=""
            fill
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B2230] via-[#1B2230]/40 to-transparent" />
        </div>
      )}

      <div className="p-4">
        <h3 className="font-display text-lg font-bold leading-tight text-[#F5F2E9]">
          {item.title}
        </h3>
        {item.originalTitle && item.originalTitle !== item.title && (
          <p className="mt-0.5 text-xs text-[#9AA5B6]">{item.originalTitle}</p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#9AA5B6]">
          <span>{item.mediaType === "tv" ? "剧集" : "电影"}</span>
          <span className="text-[#2B3444]">·</span>
          <span>{item.releaseDate || "播出时间未定"}</span>
          {countryName && (
            <>
              <span className="text-[#2B3444]">·</span>
              <span>{countryName}</span>
            </>
          )}
        </div>

        {genres.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {genres.slice(0, 4).map((g) => (
              <Badge
                key={g}
                variant="outline"
                className="rounded-full border-[#2B3444] bg-[#141821] px-2 py-0 text-[10px] font-normal text-[#9AA5B6]"
              >
                {g}
              </Badge>
            ))}
          </div>
        )}

        {/* Dual Ratings (Douban + TMDB, never personal rating) */}
        {(doubanRating !== null || tmdbRating !== null) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#2B3444] pt-3">
            {doubanRating !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#4ADE80]/35 bg-[#4ADE80]/10 px-2.5 py-1">
                <span className="text-[11px] font-medium text-[#4ADE80]">豆瓣</span>
                <span className="font-mono text-xs font-semibold text-[#4ADE80] num">
                  {doubanRating.toFixed(1)}
                </span>
                {doubanVotesText && (
                  <span className="font-mono text-[10px] text-[#9AA5B6]">
                    {doubanVotesText}
                  </span>
                )}
              </div>
            )}
            {tmdbRating !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F2C14E]/35 bg-[#F2C14E]/10 px-2.5 py-1">
                <Star className="h-3 w-3 fill-[#F2C14E] text-[#F2C14E]" />
                <span className="text-[11px] text-[#9AA5B6]">TMDB</span>
                <span className="font-mono text-xs font-semibold text-[#F2C14E] num">
                  {tmdbRating.toFixed(1)}
                </span>
              </div>
            )}
          </div>
        )}

        {(tvStats || item.movieProgress?.watched) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs text-[#9AA5B6]">
            {tvStats && tvStats.totalEpisodes > 0 && (
              <span>
                {tvStats.totalSeasons}季 {tvStats.totalEpisodes}集
              </span>
            )}
            {item.tvProgress && (item.tvProgress.currentEpisode || 0) > 0 && (
              <span className="rounded-full bg-[#F27D62]/15 px-2 py-0.5 text-[#F27D62]">
                S{String(item.tvProgress.currentSeason).padStart(2, "0")}
                E{String(item.tvProgress.currentEpisode).padStart(2, "0")}
              </span>
            )}
            {item.movieProgress?.watched && (
              <span className="text-[#4ADE80]">已观看</span>
            )}
          </div>
        )}

        {item.overview && (
          <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[#9AA5B6]">
            {item.overview}
          </p>
        )}

        {(item.playUrl || (showDoubanRating && item.doubanUrl)) && (
          <div className="mt-3 flex items-center gap-3 text-xs">
            {item.playUrl && (
              <div className="flex items-center gap-1 text-[#F2C14E]">
                <Play className="h-3 w-3" />
                <span>可播放</span>
              </div>
            )}
            {showDoubanRating && item.doubanUrl && (
              <div className="flex items-center gap-1 text-[#4ADE80]">
                <ExternalLink className="h-3 w-3" />
                <span>已关联豆瓣</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

/* ── MediaGrid ──────────────────────────────────────── */

export function MediaGrid({
  items,
  maxRows,
  overflowHref,
  overflowTotal,
  showDoubanRating = true,
}: {
  items: MediaCardItem[];
  maxRows?: number;
  overflowHref?: string;
  overflowTotal?: number;
  showDoubanRating?: boolean;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);

  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [hoveredRect, setHoveredRect] = useState<DOMRect | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const hoveredItem = hoveredId !== null ? items.find((i) => i.id === hoveredId) : null;

  const handleHoverStart = useCallback((id: number, el: HTMLElement) => {
    setHoveredId(id);
    setHoveredRect(el.getBoundingClientRect());
    setShowPreview(false);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      setHoveredRect(el.getBoundingClientRect());
      setShowPreview(true);
    }, PREVIEW_DELAY);
  }, []);

  const handleHoverEnd = useCallback(() => {
    setHoveredId(null);
    setShowPreview(false);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
  }, []);

  useLayoutEffect(() => {
    if (!maxRows || !gridRef.current) return;

    const check = () => {
      const el = gridRef.current;
      if (!el || el.children.length === 0) return;
      const firstTop = (el.children[0] as HTMLElement).offsetTop;
      let cols = 0;
      for (let i = 0; i < el.children.length; i++) {
        if ((el.children[i] as HTMLElement).offsetTop === firstTop) cols++;
        else break;
      }
      const capacity = maxRows * cols;
      setHasOverflow((overflowTotal ?? items.length) > capacity);
    };

    check();

    const ro = new ResizeObserver(check);
    ro.observe(gridRef.current);
    return () => ro.disconnect();
  }, [maxRows, items.length, overflowTotal]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-[#2B3444] bg-[#141821]/60 py-20 text-[#9AA5B6]">
        <p className="font-display text-lg font-semibold text-[#F5F2E9]">暂无影视内容</p>
        <p className="mt-1 text-sm">稍后再来看看吧</p>
      </div>
    );
  }

  return (
    <GridHoverContext.Provider
      value={{ hoveredId, onHoverStart: handleHoverStart, onHoverEnd: handleHoverEnd }}
    >
      <div
        ref={gridRef}
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-5"
        style={
          maxRows
            ? {
                gridTemplateRows: `repeat(${maxRows}, auto)`,
                gridAutoRows: 0,
                overflow: "hidden",
              }
            : undefined
        }
      >
        {items.map((item) => (
          <MediaCard
            key={item.id}
            item={item}
            showDoubanRating={showDoubanRating}
          />
        ))}
      </div>
      {maxRows && hasOverflow && overflowHref && (
        <div className="mt-5 text-center">
          <Link
            href={overflowHref}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B3444] bg-[#141821] px-4 py-2 font-mono text-xs text-[#9AA5B6] transition-colors hover:border-[#F2C14E]/60 hover:bg-[#1B2230] hover:text-[#F5F2E9]"
          >
            查看全部{overflowTotal ? ` ${overflowTotal} 部` : ""}
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
      {showPreview && hoveredItem && hoveredRect && (
        <PreviewPopup
          item={hoveredItem}
          anchorRect={hoveredRect}
          showDoubanRating={showDoubanRating}
        />
      )}
      {typeof document !== "undefined" &&
        createPortal(
          <div
            className="pointer-events-none fixed inset-0 z-[100] bg-[#0B0D12]/55 transition-opacity duration-200"
            style={{ opacity: hoveredId !== null ? 1 : 0 }}
          />,
          document.body
        )}
    </GridHoverContext.Provider>
  );
}

"use client";

import { useState, useCallback, useRef, useEffect, createContext, useContext } from "react";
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

// Context for grid-level hover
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

// Shared duration for zoom + fade (ms)
const ZOOM_DURATION = 480;

type AnimPhase = "idle" | "zooming" | "sweep-ready" | "sweeping";

export function MediaCard({
  item,
  showDoubanRating = true,
}: {
  item: MediaCardItem;
  showDoubanRating?: boolean;
}) {
  const watchPercent = computeWatchPercent(item);
  const isFullColor =
    item.status === "airing" ||
    item.status === "planned" ||
    item.status === "upcoming";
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
  const [phase, setPhase] = useState<AnimPhase>("idle");
  const [hovered, setHovered] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnter = useCallback(() => {
    setHovered(true);
    setPhase("zooming");
    timerRef.current = setTimeout(() => {
      setPhase("sweep-ready");
    }, ZOOM_DURATION);

    if (cardRef.current) {
      onHoverStart(item.id, cardRef.current);
    }
  }, [item.id, onHoverStart]);

  const handleMouseLeave = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setHovered(false);
    setPhase("idle");
    onHoverEnd();
  }, [onHoverEnd]);

  // When React renders "sweep-ready", schedule the actual sweep on next frame
  useEffect(() => {
    if (phase !== "sweep-ready") return;
    const raf = requestAnimationFrame(() => {
      setPhase("sweeping");
    });
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const imageScale = hovered ? "scale(1.04)" : "scale(1)";
  const transitionTiming = `${ZOOM_DURATION}ms ease-in-out`;

  // Color layer styles per phase
  const colorStyle = ((): React.CSSProperties => {
    if (phase === "idle") {
      return {
        clipPath: `inset(0 ${100 - watchPercent}% 0 0)`,
        opacity: 1,
        transition: `opacity 0.25s ease-out, clip-path 0.25s ease-out, transform ${transitionTiming}`,
        transform: imageScale,
      };
    }
    if (phase === "zooming") {
      return {
        clipPath: `inset(0 ${100 - watchPercent}% 0 0)`,
        opacity: 0,
        transition: `opacity ${transitionTiming}, transform ${transitionTiming}`,
        transform: imageScale,
      };
    }
    if (phase === "sweep-ready") {
      return {
        clipPath: "inset(0 100% 0 0)",
        opacity: 0,
        transition: "none",
        transform: imageScale,
      };
    }
    return {
      clipPath: `inset(0 ${100 - watchPercent}% 0 0)`,
      opacity: 1,
      transition: `opacity 0.2s ease-out, clip-path ${transitionTiming}, transform ${transitionTiming}`,
      transform: imageScale,
    };
  })();

  const isPinned = (item.sortOrder || 0) > 0;

  return (
    <Link
      ref={cardRef}
      href={`/${item.id}`}
      className={`group flex flex-col rounded-[10px] border bg-card p-2.5 transition-all duration-200 hover:-translate-y-[3px] ${
        isPinned
          ? "border-coral/60 hover:border-coral"
          : "border-border hover:border-coral/60"
      }`}
      style={{
        position: "relative",
        zIndex: isHovered ? 101 : undefined,
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-[6px] bg-muted">
        {/* Grayscale base layer */}
        <Image
          src={getImageUrl(item.posterPath)}
          alt={item.title}
          fill
          className={`object-cover ${isFullColor ? "" : "grayscale"}`}
          style={{
            transform: imageScale,
            transition: `transform ${transitionTiming}`,
          }}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
        />
        {/* Color layer - opacity fade + clip sweep */}
        {!isFullColor && (
          <Image
            src={getImageUrl(item.posterPath)}
            alt=""
            fill
            className="object-cover"
            style={colorStyle}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
            aria-hidden
          />
        )}

        {/* Subtle edge gradients for badge legibility */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#17262E]/75 via-[#17262E]/25 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#17262E]/55 to-transparent" />

        {/* Top left: status badge */}
        <div className="absolute left-2 top-2 flex items-center gap-1">
          <Badge
            variant="secondary"
            className={`${STATUS_BADGE_COLORS[item.status as keyof typeof STATUS_BADGE_COLORS]} rounded-[2px] border-0 px-1.5 py-0 text-[10px] font-medium text-[#FFFDF7]`}
          >
            {STATUS_LABELS[item.status as keyof typeof STATUS_LABELS]}
          </Badge>
          {isPinned && (
            <span
              className="inline-block h-2 w-2 rounded-full bg-coral ring-2 ring-[#FFFDF7]/80"
              title="置顶"
            />
          )}
        </div>

        {/* Top right: Douban & TMDB ratings (both displayed when available, never personal rating) */}
        {(doubanRating !== null || tmdbRating !== null) && (
          <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
            {doubanRating !== null && (
              <span
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#4CAF72]/45 bg-[#10261A]/88 px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-[#7EE6A8] tabular-nums"
                title="豆瓣评分"
              >
                <span className="text-[9px] font-sans opacity-90">豆</span>
                {doubanRating.toFixed(1)}
              </span>
            )}
            {tmdbRating !== null && (
              <span
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#D49A3A]/45 bg-[#17262E]/88 px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-[#F0C368] tabular-nums"
                title="TMDB 评分"
              >
                <Star className="h-2.5 w-2.5 fill-[#D49A3A] text-[#D49A3A]" />
                {tmdbRating.toFixed(1)}
              </span>
            )}
          </div>
        )}

        {/* Bottom overlay inside poster: episode / watch progress */}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono text-[#F3F0E8]/90">
          <span>{countryName || (item.mediaType === "tv" ? "TV" : "FILM")}</span>
          {item.mediaType === "tv" && item.tvProgress && (item.tvProgress.currentEpisode || 0) > 0 ? (
            <span className="rounded-[2px] bg-[#17262E]/80 px-1.5 py-0.5 text-[#F0C368]">
              S{String(item.tvProgress.currentSeason).padStart(2, "0")}E
              {String(item.tvProgress.currentEpisode).padStart(2, "0")}
            </span>
          ) : tvStats && tvStats.totalEpisodes > 0 ? (
            <span className="rounded-[2px] bg-[#17262E]/75 px-1.5 py-0.5">
              {tvStats.totalSeasons}季·{tvStats.totalEpisodes}集
            </span>
          ) : item.movieProgress?.watched ? (
            <span className="rounded-[2px] bg-[#65755F]/90 px-1.5 py-0.5 text-[#FFFDF7]">
              已看
            </span>
          ) : null}
        </div>
      </div>

      {/* Editorial caption below poster */}
      <div className="mt-2.5 flex flex-col gap-1 px-0.5">
        <h3 className="line-clamp-1 font-serif text-[15px] font-normal leading-snug text-foreground transition-colors duration-150 group-hover:text-coral">
          {item.title}
        </h3>
        <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
          <span>
            {item.mediaType === "tv" ? "剧集" : "电影"}
            {item.releaseDate ? ` · ${item.releaseDate.substring(0, 4)}` : " · 待定"}
          </span>
          {item.doubanUrl && showDoubanRating && (
            <span className="text-[10px] text-douban">豆瓣</span>
          )}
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
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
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

  useEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;

    const pw = popup.offsetWidth;
    const ph = popup.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 12;

    let left: number;
    let top: number;

    if (anchorRect.right + gap + pw < vw) {
      left = anchorRect.right + gap;
    } else if (anchorRect.left - gap - pw > 0) {
      left = anchorRect.left - gap - pw;
    } else {
      left = Math.max(8, (vw - pw) / 2);
    }

    top = anchorRect.top + anchorRect.height / 2 - ph / 2;
    if (top < 8) top = 8;
    if (top + ph > vh - 8) top = vh - 8 - ph;

    setPos({ top, left });
  }, [anchorRect]);

  return createPortal(
    <div
      ref={popupRef}
      className="fixed z-[102] w-80 max-w-[40vw] rounded-[10px] border border-border bg-card p-5 shadow-xl"
      style={{
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        maxHeight: "calc(100vh - 32px)",
        opacity: pos ? 1 : 0,
        transition: "opacity 0.16s ease",
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* Title */}
      <h3 className="font-serif text-xl font-normal leading-tight text-foreground">
        {item.title}
      </h3>
      {item.originalTitle && item.originalTitle !== item.title && (
        <p className="mt-0.5 text-xs text-muted-foreground">{item.originalTitle}</p>
      )}

      {/* Meta */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
        <span>{item.mediaType === "tv" ? "剧集" : "电影"}</span>
        <span className="text-border">·</span>
        <span>{item.releaseDate || "播出时间未定"}</span>
        {countryName && (
          <>
            <span className="text-border">·</span>
            <span>{countryName}</span>
          </>
        )}
      </div>

      {/* Genres */}
      {genres.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {genres.slice(0, 4).map((g) => (
            <Badge
              key={g}
              variant="outline"
              className="rounded-[2px] border-border px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
            >
              {g}
            </Badge>
          ))}
        </div>
      )}

      {/* Dual Ratings (Douban + TMDB) + Progress */}
      <div className="mt-3 flex flex-wrap items-center gap-2.5 border-t border-border/70 pt-3">
        {doubanRating !== null && (
          <div className="inline-flex items-center gap-1.5 rounded-[4px] border border-douban/30 bg-douban/10 px-2 py-1">
            <span className="text-[11px] font-medium text-douban">豆瓣</span>
            <span className="font-mono text-sm font-medium text-douban tabular-nums">
              {doubanRating.toFixed(1)}
            </span>
            {doubanVotesText && (
              <span className="font-mono text-[10px] text-muted-foreground">
                ({doubanVotesText})
              </span>
            )}
          </div>
        )}
        {tmdbRating !== null && (
          <div className="inline-flex items-center gap-1.5 rounded-[4px] border border-ochre/35 bg-ochre/10 px-2 py-1">
            <Star className="h-3.5 w-3.5 fill-ochre text-ochre" />
            <span className="text-[11px] text-muted-foreground">TMDB</span>
            <span className="font-mono text-sm font-medium text-foreground tabular-nums">
              {tmdbRating.toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {/* Watch progress */}
      {(tvStats || item.movieProgress?.watched) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
          {tvStats && tvStats.totalEpisodes > 0 && (
            <span>
              {tvStats.totalSeasons}季 {tvStats.totalEpisodes}集
            </span>
          )}
          {item.tvProgress && (item.tvProgress.currentEpisode || 0) > 0 && (
            <span className="rounded-[2px] bg-mist px-1.5 py-0.5 text-coral">
              S{String(item.tvProgress.currentSeason).padStart(2, "0")}
              E{String(item.tvProgress.currentEpisode).padStart(2, "0")}
            </span>
          )}
          {item.movieProgress?.watched && (
            <span className="text-sage">已观看</span>
          )}
        </div>
      )}

      {/* Overview */}
      {item.overview && (
        <p className="mt-2.5 line-clamp-4 text-xs leading-relaxed text-muted-foreground">
          {item.overview}
        </p>
      )}

      {/* Hints */}
      {(item.playUrl || (showDoubanRating && item.doubanUrl)) && (
        <div className="mt-3 flex items-center gap-3 text-xs">
          {item.playUrl && (
            <div className="flex items-center gap-1 text-coral">
              <Play className="h-3 w-3" />
              <span>可播放</span>
            </div>
          )}
          {showDoubanRating && item.doubanUrl && (
            <div className="flex items-center gap-1 text-douban">
              <ExternalLink className="h-3 w-3" />
              <span>已关联豆瓣</span>
            </div>
          )}
        </div>
      )}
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

  // Hover preview state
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
    }, ZOOM_DURATION);
  }, []);

  const handleHoverEnd = useCallback(() => {
    setHoveredId(null);
    setShowPreview(false);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
  }, []);

  useEffect(() => {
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
      <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-card/50 py-20 text-muted-foreground">
        <p className="font-serif text-xl text-foreground">暂无影视内容</p>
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
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-6"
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
            className="inline-flex items-center gap-1 rounded-[6px] border border-border bg-card px-4 py-2 font-mono text-xs text-muted-foreground transition-colors hover:border-coral/60 hover:bg-mist hover:text-foreground"
          >
            查看全部{overflowTotal ? ` ${overflowTotal} 部` : ""}
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
      {/* Preview popup */}
      {showPreview && hoveredItem && hoveredRect && (
        <PreviewPopup
          item={hoveredItem}
          anchorRect={hoveredRect}
          showDoubanRating={showDoubanRating}
        />
      )}
      {/* Full-screen dim overlay */}
      {typeof document !== "undefined" &&
        createPortal(
          <div
            className="pointer-events-none fixed inset-0 z-[100] bg-[#17262E]/35 transition-opacity duration-200"
            style={{ opacity: hoveredId !== null ? 1 : 0 }}
          />,
          document.body
        )}
    </GridHoverContext.Provider>
  );
}

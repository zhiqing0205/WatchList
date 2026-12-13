"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { getImageUrl } from "@/lib/tmdb";
import { STATUS_LABELS } from "@/lib/status";
import type { CatalogCard } from "@/lib/catalog";
import { rememberCatalog, restoreCatalog } from "./catalog-navigation";

export function MediaCard({ item, wide, showStatus, showDoubanRating }: {
  item: CatalogCard;
  wide?: boolean;
  showStatus?: boolean;
  showDoubanRating: boolean;
}) {
  const tv = item.tv;
  const progress = tv && tv.episode > 0 && item.status !== "completed";
  const caption = [
    item.releaseDate?.slice(0, 4),
    progress ? `看到 S${tv.season} E${tv.episode}`
      : tv?.episodes ? `${tv.seasons > 1 ? tv.seasons + " 季 " : ""}${tv.episodes} 集`
      : item.mediaType === "movie" ? "电影" : "剧集",
    showStatus && STATUS_LABELS[item.status],
  ].filter(Boolean).join(" · ");
  const hasDb = showDoubanRating && !!item.doubanRating;
  const artwork = wide && item.backdropPath ? getImageUrl(item.backdropPath, "w780") : getImageUrl(item.posterPath, "w342");
  return (
    <Link href={`/${item.id}`} prefetch={false} onNavigate={() => rememberCatalog(item.id)}
      className="group relative block min-w-0 rounded-xl text-white">
      <div className={`relative overflow-hidden rounded-xl bg-white/[.055] transition-shadow group-hover:ring-1 group-hover:ring-primary/50 ${wide ? "aspect-video" : "aspect-[2/3]"}`}>
        <Image src={artwork} alt="" fill
          sizes={wide ? "(max-width: 640px) 82vw, (max-width: 1024px) 45vw, 30vw" : "(max-width: 639px) 43vw, (max-width: 900px) 24vw, 16vw"}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.045]" />
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent ${wide ? "h-1/2" : "h-1/4"}`} />
        {wide && (
          <div className="absolute inset-x-5 bottom-4 pr-14">
            <h3 className="truncate text-lg font-semibold tracking-wide group-hover:text-primary md:text-xl">{item.title}</h3>
            <div className="mt-1.5 truncate text-xs text-white/70">{caption}</div>
          </div>
        )}
        {(hasDb || !!item.voteAverage) && (
          <div className={`absolute flex flex-wrap items-center justify-end gap-2 text-xs font-semibold text-primary tabular-nums drop-shadow-md ${wide ? "right-4 bottom-4 flex-col items-end" : "right-3 bottom-2.5"}`}>
            {hasDb && <span className="text-[#78efa6]" title="豆瓣评分">豆 {item.doubanRating!.toFixed(1)}</span>}
            {!!item.voteAverage && <span className="inline-flex items-center gap-1" title="TMDB 评分"><Star className="size-3 fill-current" />{item.voteAverage.toFixed(1)}</span>}
          </div>
        )}
        {item.overview && <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-2 bg-gradient-to-t from-black via-black/90 to-transparent px-4 pt-10 pb-4 text-xs leading-5 text-white/85 opacity-0 transition-all duration-300 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 lg:block">
          {wide && <div className="mb-1 font-semibold text-white">{item.title}</div>}
          <p className="line-clamp-3">{item.overview}</p>
        </div>}
        {progress && <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
          <div className="h-full bg-primary" style={{ width: `${tv.percent}%` }} />
        </div>}
      </div>
      {!wide && <div className="pt-3">
        <h3 className="truncate text-sm font-medium transition-colors group-hover:text-primary md:text-base">{item.title}</h3>
        <div className="mt-1 truncate text-xs text-white/55">{caption}</div>
      </div>}
    </Link>
  );
}

export function MediaGrid({ items, shelf, wide, deferred = false, showDoubanRating = true }: {
  items: CatalogCard[];
  shelf?: boolean;
  wide?: boolean;
  deferred?: boolean;
  showDoubanRating?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(restoreCatalog);
    return () => cancelAnimationFrame(frame);
  }, [items]);
  const [revealed, setRevealed] = useState(!deferred);
  useEffect(() => {
    if (revealed || !track.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setRevealed(true);
      }
    }, { rootMargin: "440px 0px" });
    observer.observe(track.current);
    return () => observer.disconnect();
  }, [revealed]);
  const [edges, setEdges] = useState({ first: true, last: true });
  useEffect(() => {
    const el = track.current;
    if (!el || !shelf || !revealed) return;
    function update() {
      if (!el) return;
      const first = el.scrollLeft < 3;
      const last = el.scrollLeft + el.clientWidth >= el.scrollWidth - 3;
      setEdges(old => old.first === first && old.last === last ? old : { first, last });
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    update();
    return () => { el.removeEventListener("scroll", update); observer.disconnect(); };
  }, [items, shelf, revealed]);

  const grid = shelf
    ? wide
      ? "grid-flow-col auto-cols-[83%] sm:auto-cols-[calc((100%-1rem)/2)] lg:auto-cols-[calc((100%-2.5rem)/3)]"
      : "grid-flow-col auto-cols-[42%] sm:auto-cols-[calc((100%-3rem)/4)] lg:auto-cols-[calc((100%-5rem)/5)] xl:auto-cols-[calc((100%-6.25rem)/6)]"
    : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";
  return (
    <div className="relative">
      <div ref={track} className={`grid gap-x-3 gap-y-7 sm:gap-x-4 lg:gap-x-5 ${grid} ${shelf ? "cinema-scroll -mx-1 overflow-x-auto p-1" : ""}`}>
        {revealed ? items.map(item => <MediaCard key={item.id} item={item} wide={wide} showStatus={!shelf} showDoubanRating={showDoubanRating} />) :
          items.slice(0, 6).map(item => (
            <Link prefetch={false} href={`/${item.id}`} onNavigate={() => rememberCatalog(item.id)} key={item.id} className="min-w-0 rounded-xl">
              <div className={`rounded-xl bg-white/5 ${wide ? "aspect-video" : "aspect-[2/3]"}`} />
              <span className={wide ? "sr-only" : "block h-[52px] truncate pt-3 text-sm md:h-14 md:text-base"}>{item.title}</span>
            </Link>
          ))}
      </div>
      {shelf && ([-1, 1] as const).map(direction => {
        if (direction < 0 ? edges.first : edges.last) return null;
        const Icon = direction < 0 ? ChevronLeft : ChevronRight;
        return (
          <button type="button" key={direction} aria-label={direction < 0 ? "向左浏览" : "向右浏览"}
            className={`absolute top-[44%] hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/75 text-white shadow-md backdrop-blur hover:text-primary md:grid ${direction < 0 ? "-left-5" : "-right-5"}`}
            onClick={() => { const el = track.current; if (el) el.scrollBy({left: direction * el.clientWidth, behavior: "smooth"}); }}>
            <Icon size={19} />
          </button>
        );
      })}
    </div>
  );
}

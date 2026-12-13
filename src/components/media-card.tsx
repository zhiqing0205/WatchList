"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { getImageUrl } from "@/lib/tmdb";
import { STATUS_LABELS } from "@/lib/status";
import type { CatalogCard } from "@/lib/catalog";
import { rememberCatalog, restoreCatalog } from "./catalog-navigation";
import { shelfDestination } from "@/lib/shelf";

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
  const artwork = wide && item.backdropPath ? getImageUrl(item.backdropPath, "w1280") : getImageUrl(item.posterPath, "w780");
  return (
    <Link href={`/${item.id}`} prefetch={false} onNavigate={() => rememberCatalog(item.id)}
      className="group relative block min-w-0 rounded-xl text-white">
      <div data-artwork className={`cinema-art relative overflow-hidden rounded-xl bg-white/[.055] transition-shadow group-hover:ring-1 group-hover:ring-primary/50 ${wide ? "aspect-video" : "aspect-[2/3]"}`}>
        <Image src={artwork} alt="" fill quality={85}
          sizes={wide ? "(max-width: 639px) 83vw, (max-width: 1023px) 45vw, (min-width: 1820px) 540px, 30vw" : "(max-width: 639px) 43vw, (max-width: 1023px) 24vw, (max-width: 1279px) 18vw, (min-width: 1820px) 260px, 15vw"}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.045]" />
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 to-transparent ${wide ? "h-[65%]" : "h-[32%]"}`} />
        {wide && (
          <div className="absolute inset-x-5 bottom-4 pr-20">
            <h3 className="truncate text-lg font-semibold tracking-wide group-hover:text-primary md:text-xl">{item.title}</h3>
            <div className="mt-1.5 truncate text-xs text-white/70">{caption}</div>
          </div>
        )}
        {(hasDb || !!item.voteAverage) && (
          <div className={`absolute flex flex-wrap items-center justify-end gap-2 text-xs font-semibold text-primary tabular-nums drop-shadow-md ${wide ? "right-4 bottom-4 flex-col items-end" : "right-3 bottom-2.5"}`}>
            {hasDb && <span className="text-[#78efa6]" title={["豆瓣", item.doubanScope, item.doubanVotes && item.doubanVotes.toLocaleString("zh-CN") + " 人评价"].filter(Boolean).join(" · ")}>豆{item.doubanScope === "第 1 季" ? " S1" : item.doubanScope} {item.doubanRating!.toFixed(1)}</span>}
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
  const destination = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el || !shelf || !revealed) return;
    const update = () => {
      const first = el.scrollLeft <= 2;
      const last = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setEdges(old => old.first === first && old.last === last ? old : { first, last });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { destination.current = null; }, 160);
    };
    const observer = new ResizeObserver(() => {
      const image = el.querySelector<HTMLElement>("[data-artwork]");
      if (image) el.parentElement?.style.setProperty("--arrow-y", (image.offsetHeight / 2 + el.clientTop + 4) + "px");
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
  }, [shelf, revealed, items]);
  function move(direction: -1 | 1) {
    const el = track.current;
    if (!el || el.children.length < 2) return;
    const first = el.children[0].getBoundingClientRect();
    const stride = el.children[1].getBoundingClientRect().left - first.left;
    const pageSize = Math.floor((el.clientWidth - 8 + stride - first.width + 1) / stride);
    const left = shelfDestination(destination.current ?? el.scrollLeft, stride, pageSize,
      el.scrollWidth - el.clientWidth, direction);
    destination.current = left;
    el.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  const grid = shelf
    ? wide
      ? "grid-flow-col auto-cols-[83%] sm:auto-cols-[calc((100%-1rem)/2)] lg:auto-cols-[calc((100%-2.5rem)/3)]"
      : "grid-flow-col auto-cols-[42%] sm:auto-cols-[calc((100%-3rem)/4)] lg:auto-cols-[calc((100%-5rem)/5)] xl:auto-cols-[calc((100%-6.25rem)/6)]"
    : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";
  return (
    <div className="relative">
      <div ref={track} data-shelf={shelf || undefined} onKeyDown={event => {
        if (!shelf || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const link = event.target as HTMLElement;
        const adjacent = event.key === "ArrowLeft" ? link.previousElementSibling : link.nextElementSibling;
        if (adjacent instanceof HTMLElement) adjacent.focus();
      }} className={`grid gap-x-3 gap-y-7 sm:gap-x-4 lg:gap-x-5 ${grid} ${shelf ? "cinema-scroll -mx-1 scroll-px-1 overflow-x-auto p-1" : ""}`}>
        {revealed ? items.map(item => <MediaCard key={item.id} item={item} wide={wide} showStatus={!shelf} showDoubanRating={showDoubanRating} />) :
          items.slice(0, 6).map(item => (
            <Link prefetch={false} href={`/${item.id}`} onNavigate={() => rememberCatalog(item.id)} key={item.id} className="min-w-0 rounded-xl">
              <div className={`rounded-xl bg-white/5 ${wide ? "aspect-video" : "aspect-[2/3]"}`} />
              <span className={wide ? "sr-only" : "block h-[52px] truncate pt-3 text-sm md:h-14 md:text-base"}>{item.title}</span>
            </Link>
          ))}
      </div>
      {shelf && !(edges.first && edges.last) && <>
        <button type="button" aria-label="向左浏览" disabled={edges.first}
          className="shelf-arrow shelf-back" onClick={() => move(-1)}><ChevronLeft size={19} /></button>
        <button type="button" aria-label="向右浏览" disabled={edges.last}
          className="shelf-arrow shelf-next" onClick={() => move(1)}><ChevronRight size={19} /></button>
      </>}
    </div>
  );
}

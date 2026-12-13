"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play, Star } from "lucide-react";
import type { CatalogCard } from "@/lib/catalog";
import { STATUS_LABELS } from "@/lib/status";
import { getImageUrl, getCountryName } from "@/lib/tmdb";
import { readGenres } from "@/lib/progress";
import { rememberCatalog } from "./catalog-navigation";

const DURATION = 9000;

export function HeroStageCarousel({ items, showDoubanRating }: {
  items: CatalogCard[];
  showDoubanRating: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [motionOff, setMotionOff] = useState(false);
  const touch = useRef<{x: number; y: number} | null>(null);
  const hero = useRef<HTMLElement>(null);
  const size = items.length;
  const active = size ? index % size : 0;
  const slide = items[active];
  const [tone, setTone] = useState<Record<number, string>>({});

  function rememberTone(image: HTMLImageElement, id: number) {
    if (tone[id]) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0, 1, 1);
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
      setTone(previous => ({ ...previous, [id]: `rgb(${r}, ${g}, ${b})` }));
    } catch { /* Cross-origin images keep the default ambient color. */ }
  }

  const currentTone = slide && tone[slide.id];
  useEffect(() => {
    const shell = hero.current?.closest<HTMLElement>(".cinema-shell");
    if (!shell || !currentTone) return;
    shell.style.setProperty("--tint", currentTone);
    return () => { shell.style.removeProperty("--tint"); };
  }, [currentTone]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setMotionOff(media.matches);
    syncMotion();
    let inView = true;
    const syncVisibility = () => setHidden(document.hidden || !inView);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncVisibility();
    });
    if (hero.current) observer.observe(hero.current);
    media.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  const stopped = paused || motionOff || hidden || hovering;
  useEffect(() => {
    if (size < 2 || stopped) return;
    const timeout = setTimeout(() => setIndex((active + 1) % size), DURATION);
    return () => clearTimeout(timeout);
  }, [size, stopped, active]);

  if (!slide) return null;
  const switchTo = (next: number) => setIndex((next + size) % size);
  const tv = slide.tv;
  const meta = [
    slide.releaseDate?.slice(0, 4),
    getCountryName(slide.originCountry),
    ...readGenres(slide.genres).slice(0, 2),
    tv?.episodes ? `${tv.seasons > 1 ? tv.seasons + " 季 " : ""}${tv.episodes} 集` : slide.mediaType === "movie" ? "电影" : "剧集",
  ].filter(Boolean);
  const db = showDoubanRating && slide.doubanUrl;
  const thumbClass = "grid size-9 shrink-0 place-items-center rounded-full border border-white/25 bg-black/20 text-white transition-colors hover:border-primary hover:text-primary";
  return (
    <section ref={hero} aria-label="精选影视" aria-roledescription="轮播"
      className="cinema-hero relative isolate flex flex-col justify-end overflow-hidden"
      onTouchStart={event => {
        const finger = event.touches[0];
        touch.current = { x: finger.clientX, y: finger.clientY };
      }}
      onTouchEnd={event => {
        if (!touch.current) return;
        const dx = event.changedTouches[0].clientX - touch.current.x;
        const dy = event.changedTouches[0].clientY - touch.current.y;
        if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) switchTo(active + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
      onKeyDown={event => {
        if (event.key === "ArrowRight") switchTo(active + 1);
        if (event.key === "ArrowLeft") switchTo(active - 1);
      }}
      onFocusCapture={event => { if (event.target.matches(":focus-visible")) setPaused(true); }}>
      <div aria-hidden="true" className="absolute inset-0 -z-20">
        {items.map((item, i) => {
          const visible = i === active;
          if (!visible && (!ready || (i !== (active + size - 1) % size && i !== (active + 1) % size))) return null;
          return (
            <div key={item.id} className={`absolute inset-0 transition-opacity duration-700 ${visible ? "opacity-100" : "opacity-0"}`}>
              <Image alt="" src={getImageUrl(item.backdropPath || item.posterPath, "original")} quality={90}
                onLoad={event => { setReady(true); rememberTone(event.currentTarget, item.id); }}
                onError={() => setReady(true)}
                fill sizes="(max-width: 767px) 850px, 100vw" fetchPriority={visible ? "high" : "low"} loading={visible ? "eager" : "lazy"}
                className={`cinema-picture object-cover ${visible ? "cinema-drift" : ""}`}
                style={{ animationPlayState: stopped ? "paused" : "running" }} />
            </div>
          );
        })}
      </div>
      <div className="cinema-light pointer-events-none absolute inset-0 -z-10" />
      <div className="cinema-wrap flex flex-col justify-end pt-28 pb-6 md:min-h-[inherit] md:pt-32 md:pb-14">
        <div key={slide.id} className="cinema-copy max-w-xl text-white md:max-w-[52%]" aria-live={paused ? "polite" : "off"}>
          <div className="flex items-center gap-3 text-xs font-medium tracking-[.2em] text-primary md:text-sm">
            <span className="h-0.5 w-7 bg-primary" />
            {(slide.sortOrder ?? 0) > 0 ? "置顶精选" : STATUS_LABELS[slide.status]}
            {tv && tv.episode > 0 && slide.status !== "completed" && <span className="tracking-normal">已看至第 {tv.season} 季第 {tv.episode} 集</span>}
          </div>
          <h1 className="my-4 line-clamp-2 font-serif text-[clamp(2.35rem,5.1vw,5.25rem)] leading-[1.15] font-bold tracking-[.065em] text-balance drop-shadow-lg md:my-5">
            {slide.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/85 md:text-sm">
            {!!slide.voteAverage && <span className="inline-flex items-center gap-1 font-semibold text-primary" title="TMDB 评分">
              <Star className="size-4 fill-current" />{slide.voteAverage.toFixed(1)} <span className="text-[10px] tracking-wide">TMDB</span>
            </span>}
            {showDoubanRating && !!slide.doubanRating && <span className="font-semibold text-[#72e69b]">豆瓣 {slide.doubanScope} {slide.doubanRating.toFixed(1)}{!!slide.doubanVotes && <span className="ml-1.5 text-xs font-normal text-white/70">{slide.doubanVotes.toLocaleString("zh-CN")} 人评价</span>}</span>}
            <span>{meta.join("  ·  ")}</span>
          </div>
          {slide.overview && <p className="mt-4 line-clamp-2 max-w-lg text-sm leading-6 text-white/75 drop-shadow md:text-[15px] md:leading-7">{slide.overview}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3 md:mt-7">
            <Link href={`/${slide.id}`} prefetch={false} onNavigate={() => rememberCatalog(slide.id)}
              className="inline-flex h-11 items-center gap-3 rounded-full bg-primary px-6 text-sm font-semibold text-black transition-colors hover:bg-[#ffdd95] md:h-12 md:px-7 md:text-[15px]">
              查看详情 <ArrowRight size={17} />
            </Link>
            {slide.playUrl && <a href={slide.playUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-5 text-sm backdrop-blur-md hover:bg-white/25 md:h-12">
              <Play size={15} fill="currentColor" /> 播放
            </a>}
            {db && <a href={db} target="_blank" rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 text-sm backdrop-blur-md hover:bg-white/15 md:h-12">
              豆瓣 <ArrowUpRight size={16} />
            </a>}
          </div>
        </div>
        {size > 1 && (
          <div className="mt-7 flex items-center justify-between gap-4 md:mt-9"
            onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
            <div className="flex items-center gap-2.5 md:gap-4">
              <span className="font-mono text-sm font-medium text-white">{String(active + 1).padStart(2, "0")}</span>
              <div className="flex gap-1.5">
                {items.map((item, i) => (
                  <button key={item.id} type="button" aria-label={`精选第 ${i + 1} 部，${item.title}`} onClick={() => switchTo(i)} aria-current={i === active}
                    className="flex h-7 w-5 items-center sm:w-8">
                    <span className={`relative block h-[3px] w-full overflow-hidden rounded ${i === active ? "bg-primary" : "bg-white/25"}`}/>
                  </button>
                ))}
              </div>
              <span className="font-mono text-xs text-white/55">{String(size).padStart(2, "0")}</span>
              <button type="button" className="grid size-8 place-items-center text-white/80 hover:text-primary"
                aria-label={paused || motionOff ? "播放轮播" : "暂停轮播"} onClick={() => {
                  setPaused(!(paused || motionOff));
                  setMotionOff(false);
                }}>{paused || motionOff ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}</button>
            </div>
            <div className="flex items-center gap-2 lg:gap-4">
              <button aria-label="上一部精选" onClick={() => switchTo(active - 1)} className={thumbClass}><ChevronLeft size={18} /></button>
              <div className="hidden gap-3 lg:flex">
                {items.map((item, i) => (
                  <button key={item.id} type="button" onClick={() => switchTo(i)} aria-label={`切换到${item.title}`} aria-pressed={i === active} title={item.title}
                    className={`relative aspect-video w-[clamp(74px,7.5vw,132px)] overflow-hidden rounded-lg transition-all ${i === active ? "ring-2 ring-primary ring-offset-2 ring-offset-black/70" : "opacity-55 hover:opacity-100"}`}>
                    <Image src={getImageUrl(item.backdropPath || item.posterPath, item.backdropPath ? "w300" : "w185")} fill sizes="120px" alt="" className="object-cover" />
                  </button>
                ))}
              </div>
              <button aria-label="下一部精选" onClick={() => switchTo(active + 1)} className={thumbClass}><ChevronRight size={18} /></button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

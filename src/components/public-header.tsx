"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { AppIcon } from "./app-icon";
import { PublicSearch } from "./public-search";

const items = [
  { label: "首页", href: "/" },
  { label: "剧集", href: "/?type=tv" },
  { label: "电影", href: "/?type=movie" },
  { label: "已看", href: "/?status=completed" },
];

export function PublicHeader() {
  const pathname = usePathname();
  const params = useSearchParams();
  const [searching, setSearching] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const home = pathname === "/" && !["type", "q", "status", "page", "all"].some(key => params.get(key));
  const overlay = home || /^\/\d+$/.test(pathname);
  const current = pathname !== "/" ? "" : home ? "/" : params.get("type")
    ? `/?type=${params.get("type")}` : `/?status=${params.get("status")}`;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`sticky top-0 z-50 transition-colors duration-300 ${overlay ? "-mb-16 md:-mb-20" : ""} ${scrolled || searching || !overlay ? "bg-background/90 shadow-sm backdrop-blur-xl" : "bg-gradient-to-b from-black/60 to-transparent"}`}>
      <div className="cinema-wrap flex h-16 items-center gap-3 min-[375px]:gap-4 sm:gap-7 md:h-20 lg:gap-12">
        <Link href="/" onClick={() => setSearching(false)} className="flex shrink-0 items-center gap-2.5" aria-label="追剧清单首页">
          <AppIcon className="size-7 shrink-0 text-primary md:size-9" />
          <span className="hidden text-xl font-bold tracking-wider text-white sm:inline">追剧清单</span>
        </Link>
        <nav className="flex flex-1 items-center gap-2 min-[375px]:gap-4 text-sm font-medium whitespace-nowrap sm:gap-7 md:gap-9 md:text-[15px]" aria-label="片库分类">
          {items.map(({ label, href }) => (
            <Link key={href} href={href} onClick={() => setSearching(false)}
              aria-current={current === href ? "page" : undefined}
              className={`relative py-2 transition-colors hover:text-white ${current === href ? "font-semibold text-primary after:absolute after:inset-x-1/4 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary" : "text-white/80"}`}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="hidden md:block">
            <PublicSearch />
          </div>
          <button type="button" aria-label={searching ? "关闭搜索" : "打开搜索"} aria-expanded={searching}
            className="grid size-8 place-items-center md:hidden" onClick={() => setSearching(!searching)}>
            {searching ? <X size={19} /> : <Search size={19} />}
          </button>
          <Link href="/admin" prefetch={false} aria-label="管理后台" title="管理后台"
            className="flex h-8 items-center justify-center gap-2 text-sm text-white/80 hover:text-primary md:h-9 md:border-l md:border-white/20 md:pl-5">
            <SlidersHorizontal className="size-[18px]" />
            <span className="hidden lg:inline">管理</span>
          </Link>
        </div>
      </div>
      {searching && (
        <div className="absolute inset-x-0 bg-background/95 px-5 pb-4 md:hidden">
          <PublicSearch autoFocus />
        </div>
      )}
    </header>
  );
}

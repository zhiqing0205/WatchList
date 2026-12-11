import Link from "next/link";
import { Suspense } from "react";
import { SlidersHorizontal } from "lucide-react";
import { PublicSearch } from "@/components/public-search";
import { AnimatedBackground } from "@/components/animated-background";
import { AppIcon } from "@/components/app-icon";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D12] text-[#F5F2E9]">
      <AnimatedBackground />
      <header className="sticky top-0 z-50 border-b border-[#2B3444] bg-[#0B0D12]/88 backdrop-blur-md">
        <div className="mx-auto flex h-[64px] max-w-[1500px] items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6 lg:px-10">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <AppIcon className="h-8 w-8 shrink-0" />
            <div className="flex items-baseline gap-2">
              <span className="font-display text-xl font-bold tracking-tight text-[#F5F2E9] transition-colors group-hover:text-[#F2C14E]">
                追剧清单
              </span>
              <span className="hidden rounded-full border border-[#2B3444] bg-[#141821] px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#9AA5B6] lg:inline-block">
                WATCHLIST
              </span>
            </div>
          </Link>

          <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">
            <Suspense fallback={<div className="h-9 w-40 rounded-[10px] bg-[#141821]" />}>
              <PublicSearch />
            </Suspense>

            <nav className="hidden items-center gap-1 rounded-full border border-[#2B3444] bg-[#141821] p-1 text-xs font-medium md:flex">
              <Link
                href="/"
                className="rounded-full px-3.5 py-1.5 text-[#9AA5B6] transition-colors hover:bg-[#1B2230] hover:text-[#F5F2E9]"
              >
                全部
              </Link>
              <Link
                href="/?type=tv"
                className="rounded-full px-3.5 py-1.5 text-[#9AA5B6] transition-colors hover:bg-[#1B2230] hover:text-[#F5F2E9]"
              >
                剧集
              </Link>
              <Link
                href="/?type=movie"
                className="rounded-full px-3.5 py-1.5 text-[#9AA5B6] transition-colors hover:bg-[#1B2230] hover:text-[#F5F2E9]"
              >
                电影
              </Link>
            </nav>

            <Link
              href="/admin"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-[#2B3444] bg-[#141821] px-3 text-xs font-medium text-[#F5F2E9] transition-colors hover:border-[#F2C14E]/60 hover:bg-[#1B2230] hover:text-[#F2C14E]"
              title="管理控制台"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">控制台</span>
            </Link>
          </div>
        </div>

        {/* Mobile quick nav */}
        <nav className="flex items-center justify-center gap-2 border-t border-[#2B3444]/70 px-4 py-2 text-xs font-medium md:hidden">
          <Link
            href="/"
            className="rounded-full border border-[#2B3444] bg-[#141821] px-3.5 py-1 text-[#9AA5B6] transition-colors hover:text-[#F5F2E9]"
          >
            全部
          </Link>
          <Link
            href="/?type=tv"
            className="rounded-full border border-[#2B3444] bg-[#141821] px-3.5 py-1 text-[#9AA5B6] transition-colors hover:text-[#F5F2E9]"
          >
            剧集
          </Link>
          <Link
            href="/?type=movie"
            className="rounded-full border border-[#2B3444] bg-[#141821] px-3.5 py-1 text-[#9AA5B6] transition-colors hover:text-[#F5F2E9]"
          >
            电影
          </Link>
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="relative z-10 border-t border-[#2B3444] bg-[#0B0D12]">
        <div className="mx-auto flex max-w-[1500px] flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-[#9AA5B6] sm:flex-row sm:px-6 lg:px-10">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-sm font-semibold text-[#F5F2E9]">
              追剧清单
            </span>
            <span className="text-[#2B3444]">·</span>
            <span className="font-mono text-[11px]">
              &copy; {new Date().getFullYear()} 记录每一部好剧
            </span>
          </div>
          <p className="font-mono text-[11px]">
            UI by{" "}
            <a
              href="https://vibefather.ai/templates/danmaku-video-platform"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#F5F2E9] underline decoration-[#2B3444] underline-offset-4 transition-colors hover:text-[#F2C14E]"
            >
              VibeFather · Danmaku Video Platform
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}

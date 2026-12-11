import Link from "next/link";
import { Settings } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { PublicSearch } from "@/components/public-search";
import { AnimatedBackground } from "@/components/animated-background";
import { AppIcon } from "@/components/app-icon";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <AnimatedBackground />
      <header className="sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[60px] max-w-[1440px] items-center justify-between px-5 sm:h-[72px] sm:px-8 lg:px-12">
          <Link href="/" className="group flex items-center gap-2.5">
            <AppIcon className="h-7 w-7 shrink-0" />
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-2xl tracking-tight text-foreground transition-colors group-hover:text-coral">
                追剧清单
              </span>
              <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:inline">
                WatchList
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-5">
            <nav className="hidden items-center gap-6 text-sm font-medium sm:flex">
              <Link
                href="/"
                className="text-muted-foreground transition-colors hover:text-coral"
              >
                全部
              </Link>
              <Link
                href="/?type=tv"
                className="text-muted-foreground transition-colors hover:text-coral"
              >
                剧集
              </Link>
              <Link
                href="/?type=movie"
                className="text-muted-foreground transition-colors hover:text-coral"
              >
                电影
              </Link>
            </nav>
            <div className="hidden h-4 w-px bg-border sm:block" />
            <PublicSearch />
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              asChild
              className="h-9 w-9 rounded-full text-muted-foreground hover:bg-mist hover:text-foreground"
              title="管理后台"
            >
              <Link href="/admin">
                <Settings className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Mobile nav bar */}
        <nav className="flex items-center justify-center gap-8 border-t border-border/70 py-2 text-sm font-medium sm:hidden">
          <Link
            href="/"
            className="text-muted-foreground transition-colors hover:text-coral"
          >
            全部
          </Link>
          <Link
            href="/?type=tv"
            className="text-muted-foreground transition-colors hover:text-coral"
          >
            剧集
          </Link>
          <Link
            href="/?type=movie"
            className="text-muted-foreground transition-colors hover:text-coral"
          >
            电影
          </Link>
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="relative z-10 border-t border-border/30 bg-night-blue text-[#F3F0E8]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-3 px-5 py-7 text-xs sm:flex-row sm:px-8 lg:px-12">
          <div className="flex items-center gap-2.5">
            <span className="font-serif text-lg tracking-tight text-[#FFFDF7]">
              追剧清单
            </span>
            <span className="text-[#9AA8B0]">·</span>
            <span className="font-mono text-[11px] text-[#9AA8B0]">
              &copy; {new Date().getFullYear()} WatchList
            </span>
          </div>
          <p className="font-mono text-[11px] text-[#9AA8B0]">
            Design inspired by{" "}
            <a
              href="https://vibefather.ai/templates/movie-rating-community"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[#D7D2C5]/40 underline-offset-4 transition-colors hover:text-[#FFFDF7]"
            >
              VibeFather · Movie Rating Community
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}

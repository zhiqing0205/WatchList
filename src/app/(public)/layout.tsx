import Link from "next/link";
import { Suspense } from "react";
import { PublicHeader } from "@/components/public-header";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="cinema-shell relative isolate flex min-h-screen flex-col overflow-x-clip text-foreground">
      <div aria-hidden="true" className="cinema-haze" />
      <Suspense fallback={<div className="h-16" />}>
        <PublicHeader />
      </Suspense>
      <main className="flex-1">{children}</main>
      <footer className="cinema-wrap mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-7 text-xs text-white/50">
        <Link href="/" className="hover:text-primary">追剧清单 · {new Date().getFullYear()}</Link>
        <a href="https://vibefather.ai/templates/danmaku-video-platform" target="_blank" rel="noopener noreferrer" className="hover:text-white">
          UI by VibeFather · Danmaku Video Platform
        </a>
      </footer>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutGrid,
  Library,
  Layers3, Radio, Sparkles,
  Settings,
  LogOut,
  ScrollText,
  History,
  ExternalLink,
  Menu,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AdminPulseIcon } from "@/components/app-icon";

const monitorNav = [
  { href: "/admin", label: "仪表盘", icon: LayoutGrid },
  { href: "/admin/library", label: "影视管理", icon: Library },
  { href: "/admin/monitor", label: "追剧监控", icon: Radio },
  { href: "/admin/seasons", label: "分季核对", icon: Layers3 },
  { href: "/admin/discover", label: "为你推荐", icon: Sparkles },
  { href: "/admin/library/ratings", label: "评分历史", icon: History },
];

const systemNav = [
  { href: "/admin/logs", label: "系统日志", icon: ScrollText },
  { href: "/admin/settings", label: "系统设置", icon: Settings },
];

function isNavActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/library") {
    return (
      pathname === "/admin/library" ||
      (pathname.startsWith("/admin/library/") &&
        !pathname.startsWith("/admin/library/tags") &&
        !pathname.startsWith("/admin/library/ratings"))
    );
  }
  return pathname.startsWith(href);
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderNavSection = (
    title: string,
    items: typeof monitorNav,
    onNavigate?: () => void
  ) => (
    <div className="space-y-1">
      <div className="px-3 pb-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#5A6675]">
        {title}
      </div>
      {items.map((item) => {
        const active = isNavActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors",
              active
                ? "bg-[#161D26] text-[#E6EDF3]"
                : "text-[#8B98A8] hover:bg-[#161D26]/70 hover:text-[#E6EDF3]"
            )}
          >
            {active && (
              <span className="absolute left-0 top-1/2 h-[18px] w-[2px] -translate-y-1/2 rounded-r bg-[#C6FF3D]" />
            )}
            <item.icon
              className={cn(
                "h-[18px] w-[18px]",
                active ? "text-[#C6FF3D]" : "text-[#8B98A8]"
              )}
              strokeWidth={1.75}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="admin-theme flex h-dvh overflow-hidden bg-[#0B0F14] text-[#E6EDF3]">
      {/* Desktop sidebar (248px Home Energy style) */}
      <aside className="hidden w-[204px] lg:w-[224px] shrink-0 overflow-y-auto border-r border-[#1F2833] bg-[#0B0F14] px-4 py-5 md:flex md:flex-col md:justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <AdminPulseIcon className="h-7 w-7 shrink-0" />
            <span className="font-display text-lg font-semibold tracking-tight text-[#E6EDF3]">
              WatchList
            </span>

          </div>

          <nav className="space-y-5">
            {renderNavSection("片库", monitorNav)}
            {renderNavSection("系统", systemNav)}
          </nav>
        </div>

        {/* Bottom status & actions card */}
        <div className="space-y-2 rounded-[14px] border border-[#1F2833] bg-[#11161D] p-3">
          <div className="flex items-center gap-2 px-1.5 py-1 text-xs text-[#8B98A8]">
            <span className="h-2 w-2 rounded-full bg-[#C6FF3D] animate-pulse-ring" />
            <span className="font-mono text-[11px]">系统运行中</span>
          </div>
          <Link
            href="/"
            className="flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-xs font-medium text-[#8B98A8] transition-colors hover:bg-[#161D26] hover:text-[#E6EDF3]"
          >
            <ExternalLink className="h-4 w-4 text-[#C6FF3D]" />
            查看前台站点
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-full justify-start gap-2.5 rounded-[10px] px-2.5 text-xs text-[#8B98A8] hover:bg-[#161D26] hover:text-[#FFB547]"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            <LogOut className="h-4 w-4" />
            退出登录
          </Button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile slide-out menu */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col overflow-y-auto justify-between border-r border-[#1F2833] bg-[#0B0F14] px-4 py-5 transition-transform duration-200 md:hidden",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <AdminPulseIcon className="h-7 w-7" />
              <span className="font-display text-lg font-semibold text-[#E6EDF3]">
                WatchList
              </span>
            </div>
            <button aria-label="关闭导航"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-[10px] p-1.5 text-[#8B98A8] hover:bg-[#161D26]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="space-y-5">
            {renderNavSection("片库", monitorNav, () => setMobileMenuOpen(false))}
            {renderNavSection("系统", systemNav, () => setMobileMenuOpen(false))}
          </nav>
        </div>

        <div className="space-y-1.5 border-t border-[#1F2833] pt-3">
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-xs text-[#8B98A8] hover:bg-[#161D26] hover:text-[#E6EDF3]"
          >
            <ExternalLink className="h-4 w-4 text-[#C6FF3D]" />
            查看前台站点
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-full justify-start gap-2.5 rounded-[10px] px-2.5 text-xs text-[#8B98A8] hover:bg-[#161D26] hover:text-[#FFB547]"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            <LogOut className="h-4 w-4" />
            退出登录
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#1F2833] bg-[#0B0F14]/90 px-4 backdrop-blur-md md:hidden">
          <div className="flex items-center gap-3">
            <button aria-label="打开导航"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-[10px] p-1.5 text-[#8B98A8] hover:bg-[#161D26]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <AdminPulseIcon className="h-6 w-6" />
            <span className="font-display text-base font-semibold text-[#E6EDF3]">
              WatchList
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F2833] bg-[#11161D] px-2.5 py-1 font-mono text-[10px] text-[#C6FF3D]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C6FF3D]" />
            LIVE
          </span>
        </header>
        <main id="admin-scroll" className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}

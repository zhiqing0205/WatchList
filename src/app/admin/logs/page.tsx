export const dynamic = "force-dynamic";

import Link from "next/link";
import { getSystemLogs } from "@/app/admin/_actions/media";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Info, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { formatDateTimeCST } from "@/lib/utils";
import { LogFeed } from "./_components/log-feed";

const levelConfig: Record<string, { label: string; color: string; bg: string; icon: typeof Info }> = {
  info: { label: "信息", color: "bg-blue-500", bg: "bg-blue-500/10 text-blue-600", icon: Info },
  warn: { label: "警告", color: "bg-yellow-500", bg: "bg-yellow-500/10 text-yellow-600", icon: AlertTriangle },
  error: { label: "错误", color: "bg-red-500", bg: "bg-red-500/10 text-red-600", icon: XCircle },
};

interface Props {
  searchParams: Promise<{ level?: string; action?: string }>;
}

export default async function LogsPage({ searchParams }: Props) {
  const params = await searchParams;
  const level = params.level || undefined;
  const action = params.action || undefined;
  const { items, total, byLevel, latestRepair } = await getSystemLogs(1, 30, { level, action });

  function filterUrl(key: string, value: string | undefined) {
    const p = new URLSearchParams();
    if (level && key !== "level") p.set("level", level);
    if (action && key !== "action") p.set("action", action);
    if (value) p.set(key, value);
    return `/admin/logs${p.toString() ? `?${p.toString()}` : ""}`;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl tracking-tight">系统日志</h1>
        <span className="font-mono text-xs text-muted-foreground">共 {total} 条</span>
      </div>

      {/* Level summary cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {(["info", "warn", "error"] as const).map((lv) => {
          const cfg = levelConfig[lv];
          const LvIcon = cfg.icon;
          const count = byLevel[lv] || 0;
          return (
            <Link key={lv} href={filterUrl("level", level === lv ? undefined : lv)}>
              <Card className={`transition-colors hover:bg-accent/50 ${level === lv ? "ring-2 ring-primary" : ""}`}>
                <CardContent className="flex items-center gap-2 p-2 sm:gap-3 sm:p-4">
                  <div className={`hidden size-9 items-center justify-center rounded-lg sm:flex ${cfg.bg}`}>
                    <LvIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{cfg.label}</p>
                    <p className="text-lg font-bold leading-none mt-0.5">{count}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {latestRepair && !action && (!level || level === "warn") && (
        <Link href="/admin/logs?action=tmdb_relinked" className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm hover:bg-primary/10">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="space-y-1.5">
            <p>最近修复 · {latestRepair.message}</p>
            <p className="text-xs text-muted-foreground">{formatDateTimeCST(latestRepair.createdAt)} · 历史警告仍保留在日志中</p>
          </div>
        </Link>
      )}

      {(level || action) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">当前筛选</span>
          {level && (
          <Link href={filterUrl("level", undefined)}>
            <Badge variant="default" className="cursor-pointer gap-1">
              <span className={`h-1.5 w-1.5 rounded-full ${levelConfig[level]?.color}`} />
              {levelConfig[level]?.label}
              <span className="ml-1 text-[10px] opacity-70">✕</span>
            </Badge>
          </Link>
          )}
          {action && <Link href={filterUrl("action", undefined)}>
            <Badge className="gap-1">{action === "tmdb_relinked" ? "TMDB 修复记录" : action} ×</Badge>
          </Link>}
        </div>
      )}

      {/* Log feed with infinite scroll */}
      <LogFeed key={`${level}-${action}-${items[0]?.id}`} initialItems={items} total={total} filterLevel={level} filterAction={action} />
    </div>
  );
}

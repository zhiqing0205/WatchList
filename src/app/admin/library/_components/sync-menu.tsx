"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, DatabaseZap, Loader2, RefreshCw, Square, Star, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { doubanState } from "@/lib/douban-rating";
import type { LibraryRow } from "@/lib/catalog";

type Mode = "douban" | "metadata" | "ratings" | "incomplete";
type Job = { mode: Mode; done: number; total: number };

export function SyncMenu({ rows, selected, onComplete }: {
  rows: LibraryRow[]; selected?: boolean; onComplete?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const stop = useRef(false);
  const missing = rows.filter(row => !row.doubanUrl);
  const linked = rows.filter(row => row.doubanUrl);
  const incomplete = linked.filter(row => ["pending", "partial"].includes(doubanState(row)));
  useEffect(() => () => { stop.current = true; }, []);

  async function run(mode: Mode) {
    const ratings = mode === "ratings" || mode === "incomplete";
    const ids = (mode === "douban" ? missing : mode === "incomplete" ? incomplete : ratings ? linked : rows).map(row => row.id);
    if (!ids.length || job) return;
    setOpen(false);
    stop.current = false;
    const size = ratings ? 3 : mode === "douban" ? 4 : 12;
    let done = 0, success = 0, failed = 0, unrated = 0;
    setJob({ mode, done, total: ids.length });
    try {
      while (done < ids.length && !stop.current) {
        const batch = ids.slice(done, done + size);
        if (done && mode !== "metadata") await new Promise(resolve => setTimeout(resolve, 3500));
        if (stop.current) break;
        const res = await fetch(`/api/admin/${ratings ? "douban" : mode}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: ratings ? "ratings" : "sync", onlyMissing: mode === "incomplete", ids: batch }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "更新失败");
        done += data.paused && mode === "douban" ? data.checked : batch.length - (data.pending || 0);
        success += data.success;
        failed += data.failed;
        unrated += data.noScore || 0;
        setJob({ mode, done, total: ids.length });
        if (data.paused) throw new Error(mode !== "metadata" ? "豆瓣暂不可用，已暂停同步" : "TMDB 暂不可用，已暂停更新");
        if (data.pending) throw new Error("部分条目尚未处理，请稍后重试");
      }
      const message = ratings ? `获取评分 ${success} 部，暂未开分 ${unrated} 部` : mode === "douban"
        ? `补齐 ${success} 部，待核对 ${done - success - failed} 部`
        : `已更新 ${success} 部`;
      if (failed) toast.warning(`${message}，失败 ${failed} 部，请查看系统日志`);
      else toast.success(`${stop.current ? "已停止，" : ""}${message}`);
      if (!stop.current && !failed) onComplete?.();
    } catch (error) {
      toast.error(`${error instanceof Error ? error.message : "请求失败"}，已完成 ${success} 部`);
    } finally {
      setJob(null);
      router.refresh();
    }
  }

  if (job) return (
    <div role="status" className="flex items-center gap-2 text-xs text-primary tabular-nums">
      <Loader2 className="size-3.5 animate-spin" />
      {job.mode === "douban" ? "匹配中" : "更新中"} {job.done}/{job.total}
      <button className="rounded-md border p-2 hover:text-destructive" title="当前批次完成后停止"
        aria-label="当前批次完成后停止" onClick={() => { stop.current = true; toast.info("当前批次完成后停止"); }}>
        <Square size={12} />
      </button>
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" disabled={!rows.length} aria-label={selected ? "更新所选" : "片库同步"} className="h-9 gap-1.5">
          <RefreshCw size={14} />{selected ? "更新所选" : "同步"}<ChevronDown className="size-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="admin-theme w-72 space-y-1 bg-card p-2">
        {incomplete.length > 0 && <button className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-secondary"
          onClick={() => run("incomplete")}>
          <Star className="mt-1 size-4 text-douban" />
          <span className="space-y-1 text-sm">补齐评分和人数 · {incomplete.length} 部
            <span className="block text-xs text-muted-foreground">跳过已获取和暂未开分的条目</span>
          </span>
        </button>}
        <button className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-secondary disabled:opacity-50"
          onClick={() => run("ratings")} disabled={!linked.length}>
          <RefreshCw className="mt-1 size-4 text-douban" />
          <span className="space-y-1 text-sm">更新豆瓣评分 · {linked.length} 部
            <span className="block text-xs text-muted-foreground">同步{selected ? "所选" : "所有已关联"}条目的评分和人数</span>
          </span>
        </button>
        <button className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-secondary disabled:opacity-50"
          onClick={() => run("douban")} disabled={!missing.length}>
          <WandSparkles className="mt-1 size-4 text-douban" />
          <span className="space-y-1 text-sm">补齐豆瓣链接 · {missing.length} 部
            <span className="block text-xs text-muted-foreground">只补唯一匹配，保留已有链接</span>
          </span>
        </button>
        <button className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-secondary" onClick={() => run("metadata")}>
          <DatabaseZap className="mt-1 size-4 text-primary" />
          <span className="space-y-1 text-sm">更新{selected ? "所选" : "全部"}元数据 · {rows.length} 部
            <span className="block text-xs text-muted-foreground">从 TMDB 同步海报、评分和集数</span>
          </span>
        </button>
      </PopoverContent>
    </Popover>
  );
}

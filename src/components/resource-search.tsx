"use client";
import Link from "next/link";
import { useRef, useState, useEffect } from "react";
import { Copy, ExternalLink, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SourceName, SourceHit } from "@/lib/source-results";

const providers = ["mteam", "pansou"] as const;
const labels = { mteam: "M-Team", pansou: "PanSou" };
type Result = { hits?: SourceHit[] | null; error?: string };
type Props = { title: string; iconOnly?: boolean; cinema?: boolean; className?: string };

export function ResourceSearch({ title, iconOnly, className, cinema = false }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size={iconOnly ? "icon-sm" : "sm"}
          type="button"
          variant="outline"
          title="搜资源"
          aria-label={iconOnly ? "搜资源 " + title : undefined}
          className={className}
        >
          <Search />
          {!iconOnly && "搜资源"}
        </Button>
      </DialogTrigger>
      {open && <SearchBox cinema={cinema} initial={title.slice(0, 120)} />}
    </Dialog>
  );
}

function SearchBox({ initial, cinema }: { initial: string; cinema: boolean }) {
  const [draft, setDraft] = useState(initial);
  const [query, setQuery] = useState({ title: initial });
  const [drive, setDrive] = useState("");
  const [channel, setChannel] = useState("");
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<SourceName | null>(null);
  const [limit, setLimit] = useState(20);
  const [results, setResults] = useState<Partial<Record<SourceName, Result>>>({});
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    for (const source of providers) {
      void (async () => {
        let value: Result;
        try {
          const response = await fetch("/api/admin/resources", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source, title: query.title }),
            signal: controller.signal,
            cache: "no-store",
          });
          value = response.status === 401 ? { error: "登录已过期，请重新登录" } : await response.json();
        } catch {
          value = { error: "请求未完成，请稍后重试" };
        }
        if (!controller.signal.aborted) setResults((old) => ({ ...old, [source]: value }));
      })();
    }
    return () => controller.abort();
  }, [query]);
  function reset() {
    setLimit(20);
    list.current?.scrollTo({ top: 0 });
  }
  const shown = tab ? [tab] : providers;
  const filtered = shown
    .flatMap((source) => (results[source]?.hits || []).map((r) => ({ ...r, source })))
    .filter((r) => (r.title + " " + r.detail).toLowerCase().includes(filter.trim().toLowerCase()));
  const pan = filtered.filter((r) => r.source === "pansou");
  const groups = (values: string[]) => {
    const entries = new Map<string, number>();
    for (const name of values) if (name) entries.set(name, (entries.get(name) ?? 0) + 1);
    return [...entries].sort((a, b) => b[1] - a[1]);
  };
  const drives = groups(pan.map((r) => r.detail));
  const channels = groups(pan.filter((r) => !drive || r.detail === drive).map((r) => r.channel || ""));
  const hits = filtered.filter((r) => (!drive || r.detail === drive) && (!channel || r.channel === channel));
  const loading = shown.filter((s) => !results[s]);
  return (
    <DialogContent
      className={
        (cinema ? "cinema-shell border-white/15 shadow-2xl " : "admin-theme ") +
        "flex h-[min(90dvh,780px)] flex-col gap-3 overflow-hidden rounded-2xl bg-card p-4 sm:max-w-3xl sm:p-6"
      }
      onOpenAutoFocus={(e) => e.preventDefault()}
    >
      <div>
        <DialogTitle className="text-lg">搜资源</DialogTitle>
        <DialogDescription className="mt-1 text-xs">
          实时查询 M-Team 和 PanSou，关闭后不保留结果。
        </DialogDescription>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          setResults({});
          setFilter("");
          setDrive("");
          setChannel("");
          reset();
          setQuery({ title: draft.trim() });
        }}
      >
        <Input
          aria-label="资源关键词"
          value={draft}
          maxLength={120}
          placeholder="输入片名、年份或季号"
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button
          type="submit"
          size="sm"
          disabled={!draft.trim() || (loading.length > 0 && draft.trim() === query.title)}
        >
          {loading.length > 0 && draft.trim() === query.title ? <Loader2 className="animate-spin" /> : <Search />}
          搜索
        </Button>
      </form>
      <div className="flex flex-wrap gap-1">
        {([null, ...providers] as const).map((s) => (
          <Button
            key={s || "all"}
            size="sm"
            variant={s === tab ? "secondary" : "ghost"}
            aria-pressed={s === tab}
            onClick={() => {
              setTab(s);
              setDrive("");
              setChannel("");
              reset();
            }}
          >
            {s && !results[s] && <Loader2 className="size-3 animate-spin" />}
            {s ? labels[s] : "全部"} {s ? (results[s]?.hits?.length ?? (results[s] ? "–" : "…")) : ""}
          </Button>
        ))}
      </div>
      <Input
        type="search"
        placeholder="筛选结果，如 2160p、S02、夸克"
        aria-label="筛选结果"
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value);
          setDrive("");
          setChannel("");
          reset();
        }}
      />
      {tab !== "mteam" && drives.length > 0 && (
        <div className="flex min-w-0 flex-col gap-2 border-t pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">PanSou 网盘</span>
            {channels.length > 0 && (
              <select
                aria-label="频道或插件"
                value={channel}
                className="h-7 min-w-0 max-w-[52%] truncate rounded-md border bg-card px-1.5 text-xs text-foreground"
                onChange={(e) => {
                  setTab("pansou");
                  setChannel(e.target.value);
                  reset();
                }}
              >
                <option value="">所有频道及插件</option>
                {channels.map(([name, count]) => (
                  <option value={name} key={name}>
                    {name} · {count}
                  </option>
                ))}
              </select>
            )}
            <span className="ml-auto text-xs tabular-nums text-muted-foreground" aria-live="polite">
              {hits.length} 条
            </span>
          </div>
          <div
            aria-label="按网盘筛选"
            role="group"
            className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto overscroll-contain pr-1"
          >
            {([["", pan.length], ...drives] as [string, number][]).map(([name, count]) => (
              <button
                type="button"
                key={name}
                aria-pressed={tab === "pansou" && drive === name}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-secondary/35 px-2.5 py-1.5 text-xs hover:border-primary/60 aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary"
                onClick={() => {
                  setTab("pansou");
                  setDrive(name);
                  setChannel("");
                  reset();
                }}
              >
                {name || "全部网盘"}
                <span className="text-[11px] tabular-nums opacity-70">{count}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div
        key={query.title}
        ref={list}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t pr-1"
      >
        {loading.length > 0 && !hits.length && (
          <div aria-hidden className="space-y-5 py-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex animate-pulse items-center gap-4 motion-reduce:animate-none">
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-16 rounded bg-primary/20" />
                  <div className="h-4 w-11/12 rounded bg-white/10" />
                  <div className="h-3 w-2/3 rounded bg-white/5" />
                </div>
                <div className="h-8 w-14 rounded border border-white/10" />
              </div>
            ))}
          </div>
        )}
        {shown.map((s) => {
          const value = results[s];
          if (!value)
            return (
              <p key={s} role="status" className="flex gap-2 py-3 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                {labels[s]} 搜索中
              </p>
            );
          const msg =
            value.error || (value.hits === null ? "尚未配置" : !value.hits?.length ? "未找到匹配结果" : "");
          return msg ? (
            <p key={s} className="py-2 text-sm text-muted-foreground">
              {labels[s]} · {msg}{" "}
              {value.hits === null && (
                <Link className="text-primary" href="/admin/settings#sources">
                  前往设置
                </Link>
              )}
            </p>
          ) : null;
        })}
        {!loading.length && !hits.length && filter && (
          <p className="py-4 text-sm text-muted-foreground">没有符合筛选条件的结果</p>
        )}
        {hits.slice(0, limit).map((item, i) => (
          <article key={i} className="flex items-start gap-3 border-b py-3 text-sm">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-xs text-primary">
                {item.source === "mteam" ? "M-Team" : item.detail}
                {item.channel && <span className="text-muted-foreground">{item.channel}</span>}
              </p>
              <p className="leading-5 break-words [overflow-wrap:anywhere]">{item.title}</p>
              {item.source === "mteam" && (
                <p className="text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">{item.detail}</p>
              )}
              {item.password && (
                <button
                  className="inline-flex items-center gap-1 text-xs text-primary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(item.password!);
                      toast.success("已复制提取码");
                    } catch {
                      toast.error("请手动复制提取码");
                    }
                  }}
                >
                  <Copy className="size-3" />
                  提取码 {item.password}
                </button>
              )}
            </div>
            {item.url ? (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-2 text-xs hover:text-primary"
              >
                打开
                <ExternalLink size={13} />
              </a>
            ) : (
              <span className="text-xs text-muted-foreground">仅标题</span>
            )}
          </article>
        ))}
        {hits.length > limit && (
          <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit((n) => n + 20)}>
            加载更多 · {limit} / {hits.length}
          </Button>
        )}
      </div>
    </DialogContent>
  );
}

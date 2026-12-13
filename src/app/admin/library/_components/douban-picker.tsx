"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getDoubanSearchUrl, normalizeDoubanUrl } from "@/lib/douban";
import { candidateSeason, seasonCandidates, type DoubanCandidate } from "@/lib/douban-match";

type Props = {
  title: string;
  tv: boolean;
  onPick: (url: string) => void;
  adding?: boolean;
  busy?: boolean;
  season?: number;
};

export function DoubanPicker({ title, tv, onPick, adding, busy, season = 1 }: Props) {
  const [text, setText] = useState(title);
  const [search, setSearch] = useState({ query: title });
  const [rows, setRows] = useState<DoubanCandidate[]>([]);
  const [state, setState] = useState<"loading" | "failed" | "ready">("loading");
  const url = normalizeDoubanUrl(text);
  const choose = adding ? "绑定并添加" : "选用";
  const run = () => {
    if (busy || !text.trim()) return;
    if (url) { onPick(url); return; }
    setState("loading");
    setSearch({ query: text.trim() });
  };
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/douban", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "lookup", query: search.query }), signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error();
      const { candidates } = await response.json();
      if (controller.signal.aborted) return;
      setRows(candidates.filter((entry: DoubanCandidate) => entry.type === (tv ? "tv" : "movie")));
      setState("ready");
    }).catch(() => { if (!controller.signal.aborted) setState("failed"); });
    return () => controller.abort();
  }, [search, tv]);

  return <div className="space-y-2 rounded-lg border border-douban/20 bg-douban/5 p-3 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="font-medium text-douban">搜索豆瓣</span>
      <a target="_blank" rel="noreferrer" className="hover:underline" href={url || getDoubanSearchUrl(text)}>
        去豆瓣核对 <ExternalLink className="inline size-3" />
      </a>
    </div>
    <div className="flex items-center gap-2">
      <Input value={text} aria-label="豆瓣关键词" maxLength={120} placeholder="片名、别名、豆瓣链接或 ID"
        onChange={e => setText(e.target.value)} onKeyDown={e => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); if (!url) run(); }
        }} />
      <Button type="button" variant="outline" size="sm" disabled={busy || !text.trim()} onClick={run}>
        {url ? choose : <><Search />搜索</>}
      </Button>
    </div>
    {url ? <p>请核对条目和季号后绑定。</p> : text.trim() !== search.query ? <p>点击搜索查看新候选。</p> :
      state === "loading" ? <Loader2 className="mx-auto my-3 size-4 animate-spin" /> :
      state === "failed" || !rows.length ? <p className="text-muted-foreground">
        {state === "failed" ? "豆瓣搜索暂不可用" : "没找到同类型条目"}，可换一个片名或粘贴豆瓣链接。
      </p> :
      seasonCandidates(rows, season).map(row => {
        const n = candidateSeason(row);
        const conflict = !!n && n !== season;
        return <div key={row.id} className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
        <a className="min-w-0 hover:text-douban" href={normalizeDoubanUrl(row.id)!} target="_blank" rel="noreferrer">
          <span className="font-medium">{row.title}</span>
          <span className="mt-1 block text-muted-foreground">{row.year || "年份未知"}{row.episodes ? " · " + row.episodes + " 集" : ""}</span>
          {row.subtitle && row.subtitle !== row.title && <span className="mt-1 block truncate text-muted-foreground">{row.subtitle}</span>}
        </a>
        <Button type="button" size="sm" variant="secondary" disabled={busy || conflict} onClick={() => onPick(normalizeDoubanUrl(row.id)!)}>
          {conflict ? "第 " + n + " 季" : choose}
        </Button>
      </div>;
    })}
  </div>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Loader2, ScanSearch, ExternalLink, Check, Search } from "lucide-react";
import { toast } from "sonner";
import { getImageUrl } from "@/lib/tmdb";
import { formatDoubanVotes, normalizeDoubanUrl } from "@/lib/douban";
import type { ReviewRow } from "@/lib/season-review";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DoubanPicker } from "../library/_components/douban-picker";

type Season = ReviewRow["seasons"][number];
const state = (s: Season) => (s.bound ? "已绑定" : s.skipped ? "已跳过" : !s.episodes ? "待定档" : "待核对");

export function ReviewCenter({ initial }: { initial: ReviewRow[] }) {
  const [rows, setRows] = useState(initial);
  const [filter, setFilter] = useState("待核对");
  const [text, setText] = useState("");
  const [picker, setPicker] = useState("");
  const [busy, setBusy] = useState("");
  const [choice, setChoice] = useState<{ id: number; season: number; url: string }>();
  const cancel = useRef(false);
  useEffect(
    () => () => {
      cancel.current = true;
    },
    [],
  );
  const matching = rows.filter((r) => r.title.toLowerCase().includes(text.trim().toLowerCase()));
  const visible = matching
    .map((r) => ({ ...r, seasons: r.seasons.filter((s) => filter === "全部" || filter === state(s)) }))
    .filter((r) => r.seasons.length);
  const pending = matching.filter((r) => r.seasons.some((s) => state(s) === "待核对" && !s.whole));
  async function apply(action: object) {
    const response = await fetch("/api/admin/seasons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    setRows((old) => old.map((r) => (r.id === result.row.id ? result.row : r)));
    return result.changed as number;
  }
  async function run(series: ReviewRow[], action?: object) {
    cancel.current = false;
    let count = 0;
    try {
      for (const [i, row] of series.entries()) {
        if (i > 0) await new Promise((done) => setTimeout(done, 2800));
        if (cancel.current) break;
        setBusy(action ? "保存中" : "核对 " + (i + 1) + "/" + series.length + " · " + row.title);
        count += await apply(action ?? { mode: "scan", id: row.id });
      }
      setChoice(undefined);
      setPicker("");
      toast.success(action ? "已保存" : (cancel.current ? "已暂停" : "核对完成") + "，新增绑定 " + count + " 季");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "请求失败");
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">分季核对</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {rows.length} 部多季剧 · 自动绑定剧名、季别、年份和集数唯一吻合的后续季
          </p>
        </div>
        {busy ? (
          <Button
            variant="outline"
            disabled={busy === "保存中"}
            onClick={() => {
              cancel.current = true;
            }}
          >
            <Loader2 className="animate-spin" />
            {busy} · 停止
          </Button>
        ) : (
          <Button disabled={!pending.length} onClick={() => run(pending)}>
            <ScanSearch />
            扫描待核对剧集 · {pending.length}
          </Button>
        )}
      </header>
      <div className="flex flex-wrap items-center gap-2">
        {["待核对", "已绑定", "已跳过", "待定档", "全部"].map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "secondary" : "ghost"}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {f} {matching.flatMap((r) => r.seasons).filter((s) => f === "全部" || state(s) === f).length}
          </Button>
        ))}
        <Input
          className="w-full sm:ml-auto sm:w-48"
          placeholder="筛选剧名"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {!visible.length && (
        <p className="rounded-xl border py-16 text-center text-muted-foreground">当前分类没有相符的季</p>
      )}
      {visible.map((row) => (
        <article key={row.id} className="overflow-hidden rounded-2xl border bg-card">
          <div className="flex items-center gap-3 bg-white/[.025] px-4 py-3">
            <Image
              alt=""
              width={40}
              height={60}
              className="rounded object-cover"
              src={getImageUrl(row.poster, "w185")}
            />
            <div className="min-w-0 flex-1">
              <Link href={"/admin/library/" + row.id} className="font-semibold hover:text-primary">
                {row.title} <ExternalLink className="inline size-3" />
              </Link>
              <p className="mt-1 text-xs text-muted-foreground">
                {row.checked
                  ? "最近核对 " + new Date(row.checked).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" })
                  : "尚未扫描"}
              </p>
            </div>
            {row.seasons.some((s) => !s.whole && !s.bound && !s.skipped) && (
              <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run([row])}>
                自动匹配
              </Button>
            )}
          </div>
          {row.seasons.map((s) => {
            const key = row.id + "-" + s.season;
            const here = choice?.id === row.id && choice.season === s.season;
            const select = (url: string) => setChoice({ id: row.id, season: s.season, url });
            return (
              <div key={key} className="space-y-3 border-t px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-mono font-semibold text-primary">
                    {s.whole ? "全剧" : "S" + String(s.season).padStart(2, "0")}
                  </span>
                  <span>{s.name || "第 " + s.season + " 季"}</span>
                  <span className="mr-auto text-xs text-muted-foreground">
                    {s.year || "年份待核"} · {s.episodes ? s.episodes + " 集" : "集数待定"}
                  </span>
                  {s.bound && s.season > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!!busy}
                      onClick={() => run([row], { mode: "refresh", id: row.id, season: s.season })}
                    >
                      刷新评分
                    </Button>
                  )}
                  {s.bound ? (
                    <a className="text-douban" href={s.bound.url} target="_blank" rel="noreferrer">
                      <Check className="inline size-4" /> 豆瓣{" "}
                      {s.bound.rating?.toFixed(1) ??
                        ("checkedAt" in s.bound && s.bound.checkedAt ? "暂无评分" : "已关联")}{" "}
                      {formatDoubanVotes(s.bound.votes)} ↗
                    </a>
                  ) : s.whole ? (
                    <Link href={"/admin/library/" + row.id}>编辑全剧</Link>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        disabled={!!busy}
                        variant="ghost"
                        onClick={() =>
                          run([row], { mode: "skip", id: row.id, season: s.season, skip: !s.skipped })
                        }
                      >
                        {s.skipped ? "恢复" : "跳过"}
                      </Button>
                      {!s.skipped && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!!busy}
                          onClick={() => {
                            setChoice(undefined);
                            setPicker(key === picker ? "" : key);
                          }}
                        >
                          <Search />
                          {key === picker ? "收起" : "搜豆瓣"}
                        </Button>
                      )}
                    </>
                  )}
                </div>
                {!s.bound && !s.skipped && !s.whole && (
                  <>
                    {s.candidates.map(({ candidate: c, issues }) => (
                      <div
                        key={c.id}
                        className="flex items-center gap-2 rounded-lg bg-background/60 px-3 py-2 text-xs"
                      >
                        <a
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 hover:text-primary"
                          href={normalizeDoubanUrl(c.id)!}
                        >
                          {c.title} ↗ · {c.year} · {c.episodes || "?"} 集
                          <span className="mt-1 block text-amber-300/80">
                            {issues.join(" · ") || "请确认对应关系"}
                          </span>
                        </a>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!!busy}
                          onClick={() => select(normalizeDoubanUrl(c.id)!)}
                        >
                          选用
                        </Button>
                      </div>
                    ))}
                    {row.checked && !s.candidates.length && (
                      <p className="text-xs text-muted-foreground">
                        没有可确认的候选，可使用副标题搜索或粘贴链接。
                      </p>
                    )}
                    {picker === key && (
                      <DoubanPicker title={row.title} tv season={s.season} busy={!!busy} onPick={select} />
                    )}
                    {here && (
                      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 p-3 text-sm">
                        <a href={choice.url} target="_blank" rel="noreferrer" className="mr-auto text-douban">
                          核对豆瓣 {choice.url.split("/")[4]} ↗
                        </a>
                        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setChoice(undefined)}>
                          取消
                        </Button>
                        <Button
                          size="sm"
                          disabled={!!busy}
                          onClick={() => run([row], { mode: "bind", ...choice })}
                        >
                          确认绑定第 {s.season} 季
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </article>
      ))}
    </div>
  );
}

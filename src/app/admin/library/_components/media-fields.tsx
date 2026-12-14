"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Plus, RefreshCw, Search, Save, WandSparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { saveMedia } from "@/app/admin/_actions/media";
import { STATUS_VALUES, STATUS_LABELS, type StatusValue } from "@/lib/status";
import { getDoubanSearchUrl, normalizeDoubanUrl } from "@/lib/douban";
import { inferTvStatus, readSeasons } from "@/lib/progress";
import type { EditItem } from "@/lib/catalog";
import { DoubanPicker } from "./douban-picker";
import { readDoubanSeasons, type DoubanSeasons } from "@/lib/douban-seasons";

type Draft = { url: string; score: string; votes: string; checkedAt: string | null };
const empty: Draft = { url: "", score: "", votes: "", checkedAt: null };
import type { Tag } from "@/db/schema";
import type { MediaChanges } from "@/lib/change-media";

type Props = {
  item: EditItem;
  tags: Tag[];
  onSaved?: () => void;
  onCancel?: () => void;
  onBusy?: (busy: boolean) => void;
  onDirty?: (dirty: boolean) => void;
};

const selectClass = "h-9 w-full rounded-lg border border-input bg-input/30 px-3 text-sm font-normal";

export function MediaFields({ item, tags, onSaved, onCancel, onBusy, onDirty }: Props) {
  const tv = item.progress && "currentSeason" in item.progress ? item.progress : null;
  const film = item.progress && "watched" in item.progress ? item.progress : null;
  const seasons = readSeasons(tv?.seasonDetails ?? null);
  const [season, setSeason] = useState(tv?.currentSeason ?? 1);
  const [episode, setEpisode] = useState(String(tv?.currentEpisode ?? 0));
  const [watched, setWatched] = useState(!!film?.watched);
  const [status, setStatus] = useState<StatusValue>(item.status);
  const [rating, setRating] = useState(String(item.rating ?? ""));
  const [notes, setNotes] = useState(item.notes ?? "");
  const [play, setPlay] = useState(item.playUrl ?? "");
  const [visible, setVisible] = useState(item.isVisible !== false);
  const [ids, setIds] = useState(item.tags.map(t => t.id));
  const [newTags, setNewTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const initial = readDoubanSeasons(item.doubanSeasons);
  const [whole, setWhole] = useState(initial.whole);
  const [subject, setSubject] = useState(1);
  const [picker, setPicker] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() => {
    const base: Record<number, Draft> = { 1: { url: item.doubanUrl ?? "", score: String(item.doubanRating ?? ""),
      votes: String(item.doubanVotes ?? ""), checkedAt: item.doubanUpdatedAt } };
    for (const e of initial.entries) base[e.season] = { url: e.url, score: String(e.rating ?? ""), votes: String(e.votes ?? ""), checkedAt: e.checkedAt };
    return base;
  });
  const draft = drafts[subject] ?? empty;
  const { url, score, votes } = draft;
  const options = seasons.length ? seasons : Array.from({ length: tv?.totalSeasons || 1 }, (_, i) => ({ season_number: i + 1, episode_count: 0 }));
  const hasExtra = Object.entries(drafts).some(([n, d]) => n !== "1" && d.url.trim());
  function update(patch: Partial<Draft>) {
    setDrafts(prev => ({ ...prev, [subject]: { ...(prev[subject] ?? empty), ...patch } }));
    dirty();
  }
  const [looking, setLooking] = useState<"match" | "rating" | null>(null);
  const [saving, setSaving] = useState(false);
  const total = seasons.find(s => s.season_number === season)?.episode_count;
  const dirty = () => onDirty?.(true);

  function progress(currentSeason: number, value: string) {
    setSeason(currentSeason);
    setEpisode(value);
    if (value && tv) {
      const currentEpisode = Number(value);
      // The last explicit edit wins, including edits after “已看” or “想看”.
      const initial = status === "upcoming" && currentEpisode > 0 ? "watching" : status;
      setStatus(inferTvStatus(initial, { currentSeason, currentEpisode }, tv.seasonDetails));
    }
    dirty();
  }

  function pendingTags() {
    const name = tagDraft.trim();
    if (!name) return { selected: ids, fresh: newTags };
    const existing = tags.find(tag => tag.name.toLowerCase() === name.toLowerCase());
    if (existing) return { selected: [...new Set([...ids, existing.id])], fresh: newTags };
    const known = newTags.some(tag => tag.toLowerCase() === name.toLowerCase());
    return { selected: ids, fresh: known ? newTags : [...newTags, name] };
  }

  function addTag() {
    const { selected, fresh } = pendingTags();
    setIds(selected);
    setNewTags(fresh);
    setTagDraft("");
    dirty();
  }

  function updateStatus(value: StatusValue) {
    setStatus(value);
    const last = seasons.filter(s => s.episode_count > 0).at(-1);
    if (value === "completed") {
      if (last) { setSeason(last.season_number); setEpisode(String(last.episode_count)); }
      setWatched(true);
    } else if (value === "planned" || value === "upcoming") {
      setSeason(1); setEpisode("0"); setWatched(false);
    }
  }

  async function lookup(mode: "match" | "rating", selected = url) {
    setLooking(mode);
    setPicker(false);
    try {
      if (mode === "match") {
        const response = await fetch("/api/admin/douban", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "search", id: item.id }),
        });
        const result = await response.json();
        if (!response.ok) { toast.error(result.error ?? "豆瓣暂不可用"); return; }
        if (!result.match) { toast.info("未找到唯一匹配，请搜索豆瓣并核对候选"); return; }
        selected = result.match.id;
      }
      const nextUrl = normalizeDoubanUrl(selected);
      if (!nextUrl) { toast.error("请填写有效的豆瓣链接或 ID"); return; }
      const previous = nextUrl === normalizeDoubanUrl(url) ? draft : empty;
      update({ ...previous, url: nextUrl });
      const response = await fetch("/api/douban/fetch", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: nextUrl, mediaType: item.mediaType }),
      });
      if (!response.ok) { toast.info("评分暂未获取，可先保存链接"); return; }
      const result = await response.json();
      update({ score: String(result.rating ?? previous.score), votes: String(result.votes ?? previous.votes),
        checkedAt: new Date().toISOString() });
      if (result.rating == null) toast.info(previous.score ? "暂未返回新评分，保留已有评分" : "豆瓣暂未开分，保存后记录本次查询");
      else toast.success("已获取豆瓣评分，保存后生效");
    } catch { toast.error("豆瓣请求失败，请稍后重试"); }
    finally { setLooking(null); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || looking) return;
    const changes: MediaChanges = {};
    if (status !== item.status) changes.status = status;
    if (tv && (season !== tv.currentSeason || Number(episode) !== tv.currentEpisode)) {
      changes.tv = { currentSeason: season, currentEpisode: Number(episode) };
    }
    if (film && watched !== !!film.watched) changes.watched = watched;
    if (rating !== String(item.rating ?? "")) changes.rating = rating ? Number(rating) : null;
    if (notes !== (item.notes ?? "")) changes.notes = notes || null;
    if (play !== (item.playUrl ?? "")) changes.playUrl = play.trim() || null;
    if (visible !== (item.isVisible !== false)) changes.isVisible = visible;
    const { selected, fresh } = pendingTags();
    if (selected.length !== item.tags.length || item.tags.some(t => !selected.includes(t.id))) changes.tagIds = selected;
    if (fresh.length) changes.newTags = fresh;
    const main = drafts[1];
    if (Object.values(drafts).some(d => d.url.trim() && !normalizeDoubanUrl(d.url))) {
      toast.error("请核对各季豆瓣链接或 ID"); return;
    }
    const normalized = normalizeDoubanUrl(main.url);
    if (main.url.trim() !== (item.doubanUrl ?? "")) changes.doubanUrl = normalized;
    if (normalized && main.checkedAt && main.checkedAt !== item.doubanUpdatedAt) {
      changes.checkedDoubanUrl = normalized;
    }
    if (main.score !== String(item.doubanRating ?? "") || changes.doubanUrl !== undefined) changes.doubanRating = main.score ? Number(main.score) : null;
    if (main.votes !== String(item.doubanVotes ?? "") || changes.doubanUrl !== undefined) changes.doubanVotes = main.votes ? Number(main.votes) : null;
    const bindings: DoubanSeasons = { whole, entries: [] };
    for (const [key, entry] of Object.entries(drafts)) {
      if (key === "1") continue;
      const url = normalizeDoubanUrl(entry.url);
      if (!url) {
        if (entry.score || entry.votes) { toast.error("请填写第 " + key + " 季的豆瓣条目"); return; }
        continue;
      }
      if (url === normalized || bindings.entries.some(e => e.url === url)) { toast.error("同一条目不能重复绑定多季"); return; }
      bindings.entries.push({ season: Number(key), url, rating: Number(entry.score) || null, votes: Number(entry.votes) || null, checkedAt: entry.checkedAt });
    }
    if (JSON.stringify(initial) !== JSON.stringify(bindings)) changes.seasons = bindings;
    if (!Object.keys(changes).length) { onSaved?.(); return; }
    setSaving(true);
    onBusy?.(true);
    try {
      const result = await saveMedia(item.id, changes);
      if (result.error) { toast.error(result.error); return; }
      toast.success("已保存");
      onDirty?.(false);
      onSaved?.();
    } catch { toast.error("保存失败，已保留编辑内容"); }
    finally { setSaving(false); onBusy?.(false); }
  }

  return (
    <form onSubmit={submit} onChange={event => {
      if (!(event.target instanceof HTMLElement) || !["豆瓣关键词", "评分归属"].includes(event.target.getAttribute("aria-label") ?? "")) dirty();
    }} className="flex min-h-0 flex-1 flex-col">
      <div data-scroll-body className={onCancel ? "min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y" : ""}>
      <fieldset disabled={saving} className="min-w-0 space-y-5 px-5 py-5 text-sm sm:px-6">
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-2"><span>观看状态</span>
            <select className={selectClass} value={status} onChange={event => updateStatus(event.target.value as StatusValue)}>
              {STATUS_VALUES.map(value => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}
            </select>
          </label>
          <label className="space-y-2"><span>我的评分</span>
            <Input type="number" min={1} max={10} step={1} value={rating} onChange={event => setRating(event.target.value)} placeholder="1 到 10 分" />
          </label>
        </div>
        {tv && <div className="space-y-3">
          <div className="flex items-end gap-3">
            <label className="flex-1 space-y-2"><span>当前季</span>
              <select className={selectClass} value={season} onChange={event => progress(Number(event.target.value), "0")}>
                {(seasons.length ? seasons.map(s => s.season_number) : Array.from({length: tv.totalSeasons || 1}, (_, i) => i + 1)).map(n =>
                  <option value={n} key={n}>第 {n} 季</option>)}
              </select>
            </label>
            <label className="flex-1 space-y-2"><span>已看集数{total ? ` / ${total}` : ""}</span>
              <Input type="number" required min="0" max={total || undefined} value={episode} onChange={event => progress(season, event.target.value)} />
            </label>
            <Button type="button" variant="secondary" disabled={!!total && Number(episode) >= total}
              onClick={() => progress(season, String(Number(episode) + 1))}>+1 集</Button>
          </div>
          {!!total && <details open={!onSaved} className="text-xs text-muted-foreground">
            <summary className="cursor-pointer hover:text-foreground">选择集数</summary>
            <div className="mt-2 grid max-h-44 grid-cols-7 gap-1 overflow-y-auto sm:grid-cols-12">
              {Array.from({length: total}, (_, i) => i + 1).map(n =>
                <button type="button" key={n} onClick={() => progress(season, String(n))}
                  className={`h-8 rounded-md ${n <= Number(episode) ? "bg-primary text-primary-foreground" : "bg-muted hover:text-white"}`}>{n}</button>)}
            </div>
          </details>}
        </div>}
        <div className="flex flex-wrap gap-5">
          {film && <label className="flex items-center gap-2"><Switch checked={watched} onCheckedChange={value => {
            setWatched(value); setStatus(value ? "completed" : "planned"); dirty();
          }} />已看完</label>}
          <label className="flex items-center gap-2"><Switch checked={visible} onCheckedChange={value => { setVisible(value); dirty(); }} />前台显示</label>
        </div>
        <label className="block space-y-2"><span>观影笔记</span>
          <Textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="写下观影感受…" rows={3} />
        </label>
        <label className="block space-y-2"><span>播放链接</span>
          <Input value={play} onChange={event => setPlay(event.target.value)} placeholder="https://…" />
        </label>
        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="doubanUrl">豆瓣条目</label>
            {url && !score && <span className="text-xs text-muted-foreground">{draft.checkedAt ? "已查询 · 暂未开分" : "已绑定 · 评分待查询"}</span>}
            <a href={normalizeDoubanUrl(url) || getDoubanSearchUrl(item.title)} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-douban hover:underline">
              {normalizeDoubanUrl(url) ? "核对条目" : "去豆瓣搜索"}<ExternalLink size={12} />
            </a>
          </div>
          {tv && <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">评分归属
              <select aria-label="评分归属" disabled={!!looking} className={selectClass + " flex-1"} value={whole ? 0 : subject}
                onChange={e => {
                  const n = Number(e.target.value);
                  if (whole !== !n) dirty();
                  setWhole(!n); setSubject(n || 1); setPicker(false);
                }}>
                <option value={0} disabled={hasExtra}>全剧共用{hasExtra ? "（请先清空其他季链接）" : ""}</option>
                {options.map(s => <option value={s.season_number} key={s.season_number}>
                  第 {s.season_number} 季{s.episode_count ? " · " + s.episode_count + " 集" : ""}{drafts[s.season_number]?.url ? " · 已绑定" : ""}
                </option>)}
              </select>
            </label>
            <p className="text-xs text-muted-foreground">{whole ? "豆瓣合并收录时，所有季共用下方条目。" : "可逐季绑定并一次保存。片单展示第 1 季，详情展示所有已绑定季。"}</p>
          </div>}
          <div className="flex flex-wrap items-center gap-2">
            <Input id="doubanUrl" value={url} disabled={!!looking} onChange={event => {
              const value = event.target.value;
              update({ ...(normalizeDoubanUrl(value) !== normalizeDoubanUrl(url) ? empty : {}), url: value });
            }} className="min-w-28 flex-1" placeholder="豆瓣链接或 ID" />
            <Button type="button" variant="outline" disabled={!!looking} onClick={() => setPicker(!picker)}><Search />{picker ? "收起" : "搜豆瓣"}</Button>
            {subject === 1 && !whole && !url && <Button type="button" variant="outline" disabled={!!looking} onClick={() => lookup("match")}>
              {looking === "match" ? <Loader2 className="animate-spin" /> : <WandSparkles />}自动匹配
            </Button>}
            {url && <Button type="button" title="获取评分" aria-label="获取评分" variant="outline" disabled={!!looking} onClick={() => lookup("rating")}>
              {looking === "rating" ? <Loader2 className="animate-spin" /> : <RefreshCw />}<span className="hidden sm:inline">获取评分</span>
            </Button>}
          </div>
          {picker && <DoubanPicker season={whole ? 0 : subject} title={item.title} tv={!!tv} onPick={selected => lookup("rating", selected)} />}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5 text-xs text-muted-foreground">豆瓣评分<Input type="number" min={0} max={10} step=".1" value={score} disabled={!!looking} onChange={event => update({ score: event.target.value })} placeholder="暂无评分" /></label>
            <label className="space-y-1.5 text-xs text-muted-foreground">评价人数<Input type="number" min={0} value={votes} disabled={!!looking} onChange={event => update({ votes: event.target.value })} placeholder="可选" /></label>
          </div>
        </div>
        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span>标签</span>
            <Link href="/admin/library/tags" target="_blank" className="text-xs text-muted-foreground hover:text-primary">管理标签 ↗</Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {tags.map(tag => <button key={tag.id} type="button" aria-pressed={ids.includes(tag.id)}
              className={`rounded-md border px-2.5 py-1.5 text-xs ${ids.includes(tag.id) ? "border-primary/25 bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}
              onClick={() => { setIds(prev => prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id]); dirty(); }}>
              {tag.name}
            </button>)}
            {newTags.map(name => <button key={name} type="button" aria-label={`移除新标签${name}`}
              className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-2.5 py-1.5 text-xs text-primary"
              onClick={() => setNewTags(prev => prev.filter(tag => tag !== name))}>
              {name} <X size={12} />
            </button>)}
          </div>
          <div className="flex items-center gap-2">
            <Input aria-label="新标签" value={tagDraft} disabled={newTags.length >= 20}
              placeholder="新建标签，保存时生效" maxLength={40}
              onChange={event => setTagDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  if (tagDraft.trim()) addTag();
                }
              }} />
            <Button type="button" variant="outline" disabled={!tagDraft.trim()} onClick={addTag}><Plus />添加标签</Button>
          </div>
        </div>
      </fieldset>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t bg-card px-5 py-4 sm:px-6">
        {onCancel && <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>取消</Button>}
        <Button type="submit" disabled={saving || !!looking}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />}保存
        </Button>
      </div>
    </form>
  );
}

"use client";

import { ResourceSearch } from "@/components/resource-search";
import { useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, CheckCircle, ExternalLink,
  Eye, EyeOff, Loader2, Pencil, Pin, PinOff, RefreshCw, Star, Tags, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { doubanState } from "@/lib/douban-rating";
import { formatDoubanVotes } from "@/lib/douban";
import { getImageUrl } from "@/lib/tmdb";
import { STATUS_LABELS } from "@/lib/status";
import { LIBRARY_SORTS, filterLibrary, sortKey } from "@/lib/library-sort";
import type { LibraryIndex, LibraryRow } from "@/lib/catalog";
import { readLibraryTable, type LibraryTable } from "@/lib/library-table";
import { batchMarkCompleted, batchDelete, batchSetVisibility, togglePin } from "@/app/admin/_actions/media";
import { TvProgressControl, MovieProgressControl, StatusControl } from "./progress-controls";
import { LibrarySearch } from "./library-search";
import { AddMediaButton } from "./search-media-dialog";
import { DeleteMediaButton } from "./delete-button";
import { useListPosition } from "./use-list-position";
import { EditDialog } from "./edit-dialog";
import { SyncMenu } from "./sync-menu";

const RatingHistoryModal = dynamic(() => import("./rating-history-modal").then(m => m.RatingHistoryModal));

const buttonStyle = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs transition-colors hover:bg-accent disabled:opacity-50";
const filterStyle = "h-10 appearance-none rounded-lg border border-input bg-card pl-3 pr-7 text-sm focus-visible:ring-1 focus-visible:ring-primary";
const iconStyle = "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-primary";

type Change = (changes: Record<string, string>) => void;

export function LibraryList({ table }: { table: LibraryTable }) {
  const index = useMemo(() => readLibraryTable(table), [table]);
  const params = useSearchParams();
  const query = params.toString();
  const [refreshing, refresh] = useTransition();
  const router = useRouter();
  const sorted = useMemo(() => filterLibrary(index, new URLSearchParams(query)), [index, query]);
  const sort = sortKey(params.get("sort"));
  const ascending = params.get("dir") === "asc";
  const SortIcon = ascending ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  const status = params.get("status") || "";
  const type = params.get("type") || "";
  const search = params.get("search") || "";
  const douban = params.get("douban") || "";
  const change: Change = changes => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page");
    window.history.replaceState(null, "", next.size ? `/admin/library?${next}` : "/admin/library");
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">影视管理</h1>
          <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">{sorted.length} 部</span>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/library/tags" className={buttonStyle} aria-label="标签管理" title="标签管理">
            <Tags size={15} /><span className="hidden lg:inline">标签管理</span>
          </Link>
          <SyncMenu rows={index.rows} />
          <AddMediaButton library={index.rows.map(row => row.tmdbId)} />
        </div>
      </div>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex w-full flex-1 basis-56 items-center">
            <LibrarySearch initial={search} onChange={value => change({ search: value })} />
          </div>
          <div className="flex items-center gap-2">
            <label className="relative">
              <select aria-label="影视类型" className={filterStyle} value={type} onChange={event => change({ type: event.target.value })}>
                <option value="">全部类型</option><option value="tv">剧集</option><option value="movie">电影</option>
              </select>
              <ChevronDown size={13} className="pointer-events-none absolute top-3.5 right-2" />
            </label>
            <label className="relative">
              <select aria-label="排序方式" className={filterStyle} value={sort}
                onChange={event => change({ sort: event.target.value, dir: event.target.value === "title" ? "asc" : "desc" })}>
                {Object.entries(LIBRARY_SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <ChevronDown size={13} className="pointer-events-none absolute top-3.5 right-2" />
            </label>
            <button type="button" title={ascending ? "切换到降序" : "切换到升序"} aria-label={ascending ? "切换到降序" : "切换到升序"}
              className={buttonStyle + " h-10 px-2.5"} onClick={() => change({ dir: ascending ? "desc" : "asc" })}>
              <SortIcon size={16} /><span className="hidden xl:inline">{ascending ? "升序" : "降序"}</span>
            </button>
            <button type="button" aria-label="刷新列表" title="刷新列表" disabled={refreshing} className={buttonStyle + " h-10 px-2.5"}
              onClick={() => refresh(() => router.refresh())}>
              <RefreshCw className={refreshing ? "animate-spin" : ""} size={15} />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries({ "": "全部", ...STATUS_LABELS }).map(([value, label]) => (
            <button key={value} aria-pressed={status === value} onClick={() => change({ status: value })}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${status === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>{label}</button>
          ))}
          <label className="relative">
            <select aria-label="豆瓣状态" value={douban} onChange={e => change({ douban: e.target.value })}
              className={`h-9 appearance-none rounded-lg border bg-card pr-7 pl-3 text-xs ${douban ? "border-douban/40 text-douban" : "text-muted-foreground"}`}>
              <option value="">豆瓣状态</option>
              <option value="missing">缺豆瓣链接</option>
              <option value="incomplete">评分或人数待获取</option>
              <option value="unrated">豆瓣暂未开分</option>
              <option value="complete">已有评分和人数</option>
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute top-3 right-2" />
          </label>
          {["tag", "genre"].map(key => params.get(key) && <button key={key} onClick={() => change({ [key]: "" })} className={buttonStyle}>
            {params.get(key)}<X size={13} />
          </button>)}
          {(type || search || status || douban || params.get("tag") || params.get("genre")) && (
            <button className="ml-1 text-xs text-muted-foreground hover:text-primary" onClick={() => change({
              status: "", type: "", search: "", genre: "", tag: "", douban: "",
            })}>清除筛选</button>
          )}
        </div>
      </div>
      <Rows key={query} items={sorted} query={query} tags={index.tags} change={change} />
    </div>
  );
}

function Rows({ items, query, tags, change }: {
  items: LibraryRow[]; query: string; tags: LibraryIndex["tags"]; change: Change;
}) {
  const { visible, sentinel, more } = useListPosition(query, items);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirm, setConfirm] = useState<"complete" | "delete" | null>(null);
  const [pending, start] = useTransition();
  const [rating, setRating] = useState<LibraryRow | null>(null);
  const [editing, setEditing] = useState<LibraryRow | null>(null);
  const shown = items.slice(0, visible);
  const checked = shown.filter(i => selected.has(i.id));
  const allChecked = checked.length > 0 && checked.length === visible;
  const clear = () => setSelected(new Set());
  const batch = (action: "complete" | "delete" | "show" | "hide") => {
    const ids = checked.map(row => row.id);
    setConfirm(null);
    start(async () => {
      try {
        if (action === "delete") await batchDelete(ids);
        else if (action === "complete") await batchMarkCompleted(ids);
        else await batchSetVisibility(ids, action === "show");
        toast.success(`已处理 ${ids.length} 部影视`);
        clear();
      } catch { toast.error("批量操作失败，请重试"); }
    });
  };
  if (!items.length && !editing) return <p className="py-20 text-center text-sm text-muted-foreground">暂无匹配的影视</p>;
  return (
    <>
      <div className="rounded-xl border border-border bg-card/50 [overflow-anchor:none]">
        <div className="sticky top-0 z-10 flex min-h-11 flex-wrap items-center gap-2 rounded-t-xl border-b border-border bg-card px-3 py-2 text-xs text-muted-foreground shadow-sm sm:px-4">
          <label className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" aria-label="全选已加载" checked={allChecked} className="size-4 accent-primary"
              onChange={() => allChecked ? clear() : setSelected(new Set(shown.map(row => row.id)))} />
            {checked.length ? `已选 ${checked.length} 部` : "全选已加载"}
          </label>
          {checked.length > 0 ? (
            <>
              <button className={buttonStyle} onClick={() => setConfirm("complete")} disabled={pending}><CheckCircle size={14} />已看</button>
              <SyncMenu rows={checked} selected onComplete={clear} />
              <button className={buttonStyle} onClick={() => batch("show")} disabled={pending}><Eye size={14} />显示</button>
              <button className={buttonStyle} onClick={() => batch("hide")} disabled={pending}><EyeOff size={14} />隐藏</button>
              <button className={buttonStyle + " text-red-400"} onClick={() => setConfirm("delete")} disabled={pending}><Trash2 size={14} />删除</button>
              <button className={iconStyle} aria-label="取消选择" onClick={clear}>{pending ? <Loader2 className="animate-spin" size={15} /> : <X size={15} />}</button>
            </>
          ) : (
            <span className="ml-auto tabular-nums">已加载 {visible} / {items.length}</span>
          )}
        </div>
        {shown.map(item => <LibraryEntry key={item.id} item={item} tags={tags} checked={selected.has(item.id)}
          onSelect={() => setSelected(previous => {
            const next = new Set(previous);
            if (next.has(item.id)) next.delete(item.id);
            else next.add(item.id);
            return next;
          })}
          onEdit={() => setEditing(item)} onRating={() => setRating(item)} onTag={tag => change({ tag })} />)}
        {visible < items.length && <button ref={sentinel} onClick={more} className="w-full py-4 text-xs text-muted-foreground hover:text-primary">加载更多</button>}
      </div>
      {editing && <EditDialog row={editing} tags={tags} close={() => setEditing(null)} />}
      {rating && <RatingHistoryModal open onOpenChange={open => { if (!open) setRating(null); }}
        mediaItemId={rating.id} title={rating.title} currentRating={rating.voteAverage} />}
      <AlertDialog open={!!confirm} onOpenChange={open => { if (!open) setConfirm(null); }}>
        <AlertDialogContent className="admin-theme">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "delete" ? "删除所选影视" : "全部标记已看"}</AlertDialogTitle>
            <AlertDialogDescription>{confirm === "delete"
              ? `确定删除这 ${checked.length} 部影视及其记录？此操作不可撤销。`
              : `将这 ${checked.length} 部标记为已看，剧集进度会更新到最后一集。`}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant={confirm === "delete" ? "destructive" : "default"} onClick={() => confirm && batch(confirm)}>确定</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function LibraryEntry({ item, checked, tags, onSelect, onEdit, onRating, onTag }: {
  item: LibraryRow; checked: boolean; tags: LibraryIndex["tags"];
  onSelect: () => void; onEdit: () => void; onRating: () => void; onTag: (name: string) => void;
}) {
  const [pending, start] = useTransition();
  const pinned = (item.sortOrder ?? 0) > 0;
  return (
    <article data-media-id={item.id} className={`group flex items-center gap-3 border-b border-border px-3 py-3 transition-colors last:border-b-0 hover:bg-white/[.025] sm:gap-4 sm:px-4 ${checked ? "bg-primary/5" : ""}`}>
      <input type="checkbox" className="size-4 shrink-0 accent-primary" aria-label={`选择${item.title}`} checked={checked} onChange={onSelect} />
      <button type="button" onClick={onEdit} className="relative h-[72px] w-12 shrink-0 overflow-hidden rounded-md bg-secondary" aria-label={`打开${item.title}`}>
        <Image src={getImageUrl(item.posterPath, "w92")} width={48} height={72} alt="" className="size-full object-cover" />
      </button>
      <div className="relative flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 lg:flex-nowrap">
        <div className="min-w-0 flex-1 basis-full space-y-1 lg:basis-auto">
          <div className="flex min-h-7 items-center gap-2 pr-[86px] lg:min-h-0 lg:pr-0">
            <button type="button" onClick={onEdit} className="truncate text-left text-sm font-semibold hover:text-primary sm:text-[15px]">{item.title}</button>
            {pinned && <Pin className="size-3 shrink-0 fill-primary text-primary" aria-label="已置顶" />}
            {!item.isVisible && <EyeOff className="size-3 shrink-0 text-muted-foreground" aria-label="已隐藏" />}
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
            <span>{item.mediaType === "movie" ? "电影" : "剧集"} · {item.releaseDate || "未定档"}</span>
            {!!item.voteAverage && <button type="button" onClick={onRating} title="查看 TMDB 评分历史" className="inline-flex items-center gap-1 text-[#ffc361]">
              <Star size={11} fill="currentColor" />{item.voteAverage.toFixed(1)}
            </button>}
            {item.doubanUrl && <a href={item.doubanUrl} target="_blank" rel="noreferrer" title={item.doubanVotes ? `豆瓣 · ${item.doubanVotes.toLocaleString("zh-CN")} 人评价` : "豆瓣条目"}
              className="inline-flex items-center gap-1 text-douban">
              豆瓣 {item.doubanScope} {item.doubanRating?.toFixed(1) || (doubanState(item) === "unrated" ? "暂未开分" : "已绑定 · 待查询")}
              {!!item.doubanVotes && <span className="text-douban/80">· {formatDoubanVotes(item.doubanVotes)}</span>}
              <ExternalLink size={11} /></a>}
            {item.rating && <span>我的 {item.rating}</span>}
          </div>
          {item.tagIds.length > 0 && <div className="hidden h-5 items-center gap-2 overflow-hidden text-[11px] text-muted-foreground sm:flex">
            {tags.filter(tag => item.tagIds.includes(tag.id)).map(tag => <button type="button" key={tag.id}
              onClick={() => onTag(tag.name)} className="shrink-0 hover:text-primary">{tag.name}</button>)}
          </div>}
        </div>
        <div className="absolute top-0 right-0 lg:static"><StatusControl mediaItemId={item.id} status={item.status} /></div>
        <div className="flex items-center lg:w-44 lg:justify-center">
          {item.mediaType === "tv" && item.tvProgress && <TvProgressControl mediaItemId={item.id} progress={item.tvProgress} status={item.status} />}
          {item.mediaType === "movie" && <MovieProgressControl mediaItemId={item.id} watched={!!item.movieProgress?.watched} />}
        </div>
        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" title={pinned ? "取消置顶" : "置顶"} aria-label={pinned ? "取消置顶" : "置顶"} className={iconStyle} disabled={pending}
            onClick={() => start(async () => {
              try {
                const result = await togglePin(item.id);
                toast.success(result ? "已置顶" : "已取消置顶");
              } catch { toast.error("置顶操作失败"); }
            })}>
            {pending ? <Loader2 size={15} className="animate-spin" /> : pinned ? <PinOff size={15} /> : <Pin size={15} />}
          </button>
          <ResourceSearch title={item.title} iconOnly className="size-8 border-none bg-transparent text-muted-foreground" />
          <button type="button" className={iconStyle} title="编辑" aria-label={`编辑${item.title}`} onClick={onEdit}><Pencil size={15} /></button>
          <DeleteMediaButton id={item.id} title={item.title} />
        </div>
      </div>
    </article>
  );
}

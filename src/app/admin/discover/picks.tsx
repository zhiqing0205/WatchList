"use client";

import { ResourceSearch } from "@/components/resource-search";
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Dices, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { distinctTitles, mixPicks, type RegionFilter } from "@/lib/recommend";
import { getImageUrl, getCountryName } from "@/lib/tmdb";
import { dismissSuggestion, getSuggestions, getLibraryIdentities } from "../_actions/discover";
import { importMediaByTmdbId } from "../_actions/media";

type Data = Awaited<ReturnType<typeof getSuggestions>>;
export function Picks({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [region, setRegion] = useState<RegionFilter>("taste");
  const [type, setType] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(12);
  const [moreBusy, setMoreBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [extraLibrary, setExtraLibrary] = useState<Data["library"]>([]);
  const items = useMemo(
    () =>
      mixPicks(
        distinctTitles([...initial.library, ...extraLibrary], data.picks).filter(
          (r) => !hiddenIds.includes(r.mediaType + "-" + r.tmdbId),
        ),
        region,
        type,
      ),
    [initial.library, extraLibrary, data.picks, region, type, hiddenIds],
  );
  const buffered = items.length > limit;
  const hasMore = buffered || (page < 7 && data.count > 0);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || busy || moreBusy || retry) return;
    let live = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || !live) return;
        observer.disconnect();
        if (buffered) {
          setLimit((n) => n + 12);
          return;
        }
        setMoreBusy(true);
        getSuggestions(page + 1)
          .then((next) => {
            if (next.failed && !next.picks.length) {
              setRetry(true);
              return;
            }
            setData((old) => ({ ...next, picks: distinctTitles(next.library, [...old.picks, ...next.picks]) }));
            setPage((n) => n + 1);
          })
          .catch(() => setRetry(true))
          .finally(() => setMoreBusy(false));
      },
      { root: document.getElementById("admin-scroll"), rootMargin: "0px 0px 350px 0px" },
    );
    observer.observe(node);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [busy, moreBusy, retry, hasMore, buffered, page, limit, region, type, items.length]);
  // A title can also be added from a different tab while this feed is open.
  useEffect(() => {
    let active = true;
    function revisit() {
      if (document.visibilityState !== "visible") return;
      getLibraryIdentities()
        .then((rows) => {
          if (active) setExtraLibrary(rows);
        })
        .catch(() => {});
    }
    document.addEventListener("visibilitychange", revisit);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", revisit);
    };
  }, []);
  async function act(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  }
  async function refresh(n: number) {
    const next = await getSuggestions(n);
    if (next.failed && !next.picks.length && data.picks.length) {
      toast.error("TMDB 暂时不可用，已保留当前推荐");
      return;
    }
    setData(next);
    setRetry(false);
    setPage(n);
    setLimit(12);
  }

  return (
    <>
      <div className="rounded-2xl border bg-gradient-to-br from-[#1c332e] to-card p-5">
        <p className="mb-1 font-semibold">国产优先 · 精选日韩</p>
        <p className="text-sm">参考 {data.count} 部观影记录 · 已过滤片库和不感兴趣的作品</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {data.top.map((g) => (
            <span key={g} className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
              {g}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="推荐地区">
        {(
          [
            ["taste", "按偏好"],
            ["china", "国产及港澳台"],
            ["jk", "日韩"],
            ["other", "其他地区"],
          ] as const
        ).map(([value, label]) => (
          <Button
            size="sm"
            key={value}
            variant={value === region ? "secondary" : "ghost"}
            aria-pressed={value === region}
            onClick={() => {
              setRegion(value);
              setLimit(12);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {["", "tv", "movie"].map((t, i) => (
          <Button
            size="sm"
            key={t}
            variant={t === type ? "secondary" : "ghost"}
            onClick={() => {
              setType(t);
              setLimit(12);
            }}
          >
            {["全部", "剧集", "电影"][i]}
          </Button>
        ))}
        <Button
          size="sm"
          disabled={busy || moreBusy}
          className="ml-auto"
          onClick={() => act(() => refresh(page + 1))}
        >
          <Dices />
          {busy ? "处理中" : "换一批"}
        </Button>
        {!!data.hidden && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy || moreBusy}
            onClick={() =>
              act(async () => {
                await dismissSuggestion("reset");
                setHiddenIds([]);
                await refresh(page);
              })
            }
          >
            恢复已隐藏 · {data.hidden}
          </Button>
        )}
      </div>
      {!!data.failed && <p className="text-xs text-amber-300">部分 TMDB 推荐暂不可用，可稍后换一批。</p>}
      {!items.length && !hasMore && (
        <p className="py-12 text-center text-muted-foreground">
          {!data.count
            ? "先记录几部看过的影视，推荐会随进度和个人评分更新。"
            : "本批没有合适作品，可切换类别或换一批。"}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-5">
        {items.slice(0, limit).map((item) => {
          const id = item.mediaType + "-" + item.tmdbId;
          const remove = (hide: boolean) =>
            setData((old) => ({
              ...old,
              hidden: old.hidden + Number(hide),
              picks: old.picks.filter((r) => r.tmdbId !== item.tmdbId || r.mediaType !== item.mediaType),
            }));
          return (
            <article
              data-tmdb={item.tmdbId}
              data-country={item.country ?? ""}
              data-type={item.mediaType}
              key={id}
              className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card"
            >
              <div className="relative aspect-[3/4]">
                <Image
                  src={getImageUrl(item.poster, "w780")}
                  alt=""
                  fill
                  sizes="(max-width:640px) 45vw, 280px"
                  className="object-cover"
                />
                <button
                  aria-label={"不感兴趣 " + item.title}
                  title="不感兴趣"
                  disabled={busy || moreBusy}
                  className="absolute top-2 right-2 rounded-full bg-black/70 p-2"
                  onClick={() =>
                    act(async () => {
                      await dismissSuggestion(id);
                      setHiddenIds((prev) => [...prev, id]);
                      remove(true);
                    })
                  }
                >
                  <X size={14} />
                </button>
                {!!item.score && (
                  <span className="absolute bottom-2 left-2 rounded bg-black/75 px-2 py-1 text-xs text-amber-300">
                    ★ {item.score.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={"https://www.themoviedb.org/" + item.mediaType + "/" + item.tmdbId}
                  className="font-semibold hover:text-primary"
                >
                  {item.title} ↗
                </a>
                <p className="text-xs text-muted-foreground">
                  {[item.year, getCountryName(item.country), item.mediaType === "movie" ? "电影" : "剧集"]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="text-xs leading-5 text-primary/85">{item.reason}</p>
                {item.overview && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">简介</summary>
                    <p className="py-2 leading-5">{item.overview}</p>
                  </details>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-auto"
                  disabled={busy || moreBusy}
                  onClick={() =>
                    act(async () => {
                      const result = await importMediaByTmdbId(item.tmdbId, item.mediaType);
                      if (result.error) {
                        if (result.id) remove(false);
                        toast.error(result.error);
                        return;
                      }
                      remove(false);
                      toast.success("已加入片库");
                    })
                  }
                >
                  <Plus />
                  加入片库
                </Button>
                <ResourceSearch title={item.title} />
              </div>
            </article>
          );
        })}
      </div>
      <div
        ref={sentinel}
        role="status"
        className="flex min-h-12 items-center justify-center text-sm text-muted-foreground"
      >
        {retry ? (
          <Button variant="outline" onClick={() => setRetry(false)}>
            加载失败，点击重试
          </Button>
        ) : moreBusy ? (
          "正在查找下一批…"
        ) : !hasMore && items.length > 0 ? (
          "已经看完本轮推荐"
        ) : null}
      </div>
    </>
  );
}

"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { Loader2, Star, TrendingUp, TrendingDown, Minus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { getAllRatingHistory } from "@/app/admin/_actions/media";
import { getImageUrl } from "@/lib/tmdb";

interface RatingRecord {
  id: number;
  voteAverage: number;
  source?: string | null;
  recordedAt: string | null;
  mediaItemId: number;
  title: string;
  posterPath: string | null;
  mediaType: string;
  previousVoteAverage: number | null;
}

function formatDateTime(dateStr: string | null) {
  if (!dateStr) return "";
  const iso = dateStr.includes("T") ? dateStr : dateStr + "Z";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const PAGE_SIZE = 20;

export function RatingHistoryFeed({
  initialItems,
  total,
}: {
  initialItems: RatingRecord[];
  total: number;
}) {
  const [items, setItems] = useState(initialItems);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const hasMore = items.length < total;

  const [previous, setPrevious] = useState(initialItems);
  if (previous !== initialItems) {
    setPrevious(initialItems);
    setItems(initialItems);
    setPage(1);
  }

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const nextPage = page + 1;
      const result = await getAllRatingHistory({ page: nextPage, limit: PAGE_SIZE });
      setItems((prev) => [...prev, ...result.items]);
      setPage(nextPage);
    } catch {
      toast.error("加载失败");
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, page]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore]);

  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-[#8B98A8]">
        暂无评分历史记录
      </p>
    );
  }

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {items.map((item) => {
        const isDouban = item.source === "douban";
        const diff =
          item.previousVoteAverage != null
            ? Math.round((item.voteAverage - item.previousVoteAverage) * 100) / 100
            : null;

        return (
          <Link
            key={item.id}
            href={`/admin/library/${item.mediaItemId}`}
            className="flex gap-3 rounded-[12px] border border-[#1F2833] bg-[#11161D] p-3 transition-colors hover:border-[#2A3542] hover:bg-[#161D26]"
          >
            <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-[6px] border border-[#1F2833] sm:h-16 sm:w-12">
              <Image
                src={getImageUrl(item.posterPath, "w92")}
                alt={item.title}
                fill
                className="object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-medium text-[#E6EDF3]">{item.title}</p>
                <Badge
                  variant="outline"
                  className="shrink-0 rounded-full border-[#2A3542] text-[10px] text-[#8B98A8]"
                >
                  {item.mediaType === "tv" ? "剧集" : "电影"}
                </Badge>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                    isDouban
                      ? "bg-[#4ADE80]/15 text-[#4ADE80]"
                      : "bg-[#FFB547]/15 text-[#FFB547]"
                  }`}
                >
                  {isDouban ? "豆瓣" : "TMDB"}
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono num">
                <div className="flex items-center gap-1">
                  <Star
                    className={`h-3.5 w-3.5 ${
                      isDouban
                        ? "fill-[#4ADE80] text-[#4ADE80]"
                        : "fill-[#FFB547] text-[#FFB547]"
                    }`}
                  />
                  <span className="text-sm font-semibold text-[#E6EDF3]">
                    {isDouban ? item.voteAverage.toFixed(1) : item.voteAverage.toFixed(2)}
                  </span>
                </div>
                {diff !== null && Math.abs(diff) >= 0.01 && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      diff > 0
                        ? "bg-[rgba(198,255,61,0.12)] text-[#C6FF3D]"
                        : "bg-[rgba(255,181,71,0.12)] text-[#FFB547]"
                    }`}
                  >
                    {diff > 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {diff > 0 ? "+" : ""}
                    {diff.toFixed(2)}
                  </span>
                )}
                {diff !== null && Math.abs(diff) < 0.01 && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#161D26] px-2 py-0.5 text-[11px] text-[#8B98A8]">
                    <Minus className="h-3 w-3" />
                    0.00
                  </span>
                )}
                {diff === null && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[rgba(198,255,61,0.10)] px-2 py-0.5 text-[11px] font-medium text-[#C6FF3D]">
                    <Sparkles className="h-3 w-3" />
                    首次记录
                  </span>
                )}
              </div>
            </div>

            <span className="shrink-0 self-start whitespace-nowrap font-mono text-[10px] text-[#5A6675] sm:text-xs">
              {formatDateTime(item.recordedAt)}
            </span>
          </Link>
        );
      })}

      {hasMore && (
        <div ref={sentinelRef} className="col-span-full flex justify-center py-4">
          {loading && <Loader2 className="h-5 w-5 animate-spin text-[#8B98A8]" />}
        </div>
      )}

      {!hasMore && items.length > 0 && (
        <p className="col-span-full py-3 text-center font-mono text-xs text-[#5A6675]">
          共 {total} 条记录
        </p>
      )}
    </div>
  );
}

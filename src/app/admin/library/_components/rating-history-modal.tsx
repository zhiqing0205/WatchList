"use client";

import { useState, useEffect } from "react";
import { Star, Loader2, TrendingUp, TrendingDown, Minus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getRatingHistory } from "@/app/admin/_actions/media";
import { RatingTrendChart } from "@/components/rating-trend-chart";

interface RatingHistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mediaItemId: number;
  title: string;
  currentRating: number | null;
}

interface RatingPoint {
  id: number;
  voteAverage: number;
  source?: string | null;
  recordedAt: string | null;
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return "";
  const iso = dateStr.includes("T") ? dateStr : dateStr + "Z";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function RatingHistoryModal({
  open,
  onOpenChange,
  mediaItemId,
  title,
  currentRating,
}: RatingHistoryModalProps) {
  const [data, setData] = useState<RatingPoint[]>([]);
  const [fetchedKey, setFetchedKey] = useState<string | null>(null);
  const currentKey = open ? `${mediaItemId}` : null;
  const loading = open && fetchedKey !== currentKey;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getRatingHistory(mediaItemId)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setFetchedKey(`${mediaItemId}`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData([]);
          setFetchedKey(`${mediaItemId}`);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, mediaItemId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-[#1F2833] bg-[#11161D] text-[#E6EDF3]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-base">
            <Star className="h-4 w-4 fill-[#FFB547] text-[#FFB547]" />
            {title} · 评分历史
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-[#8B98A8]" />
          </div>
        ) : data.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#8B98A8]">
            <Star className="mx-auto mb-2 h-8 w-8 text-[#5A6675]" />
            <p>暂无评分历史</p>
            <p className="mt-1 text-xs">评分变化 ≥ 0.05 时将自动记录</p>
            {currentRating != null && (
              <p className="mt-3 font-mono text-lg font-semibold text-[#FFB547] num">
                {currentRating.toFixed(2)}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[#1F2833] bg-[#0B0F14] p-3">
              <RatingTrendChart data={data} currentRating={currentRating} />
            </div>

            <div className="max-h-64 overflow-y-auto rounded-[12px] border border-[#1F2833]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#161D26] text-xs text-[#8B98A8]">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">时间</th>
                    <th className="px-3 py-2 text-left font-medium">来源</th>
                    <th className="px-3 py-2 text-right font-medium">评分</th>
                    <th className="px-3 py-2 text-right font-medium">变化</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data].reverse().map((point, idx) => {
                    const src = point.source || "tmdb";
                    const reversedIdx = data.length - 1 - idx;
                    // Find previous record with the same source
                    let prev: RatingPoint | null = null;
                    for (let j = reversedIdx - 1; j >= 0; j--) {
                      if ((data[j].source || "tmdb") === src) {
                        prev = data[j];
                        break;
                      }
                    }
                    const diffRounded = prev
                      ? round2(point.voteAverage - prev.voteAverage)
                      : null;

                    return (
                      <tr
                        key={point.id}
                        className="border-t border-[#1F2833] transition-colors hover:bg-[#161D26]"
                      >
                        <td className="px-3 py-2 font-mono text-xs text-[#8B98A8]">
                          {formatDate(point.recordedAt)}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                              src === "douban"
                                ? "bg-[#4ADE80]/15 text-[#4ADE80]"
                                : "bg-[#FFB547]/15 text-[#FFB547]"
                            }`}
                          >
                            {src === "douban" ? "豆瓣" : "TMDB"}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-medium num">
                          {src === "douban"
                            ? point.voteAverage.toFixed(1)
                            : point.voteAverage.toFixed(3)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono num">
                          {diffRounded === null ? (
                            <span className="text-xs text-[#5A6675]">--</span>
                          ) : diffRounded > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#C6FF3D]">
                              <TrendingUp className="h-3 w-3" />+
                              {diffRounded.toFixed(2)}
                            </span>
                          ) : diffRounded < 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#FFB547]">
                              <TrendingDown className="h-3 w-3" />
                              {diffRounded.toFixed(2)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-xs text-[#5A6675]">
                              <Minus className="h-3 w-3" />
                              0.00
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

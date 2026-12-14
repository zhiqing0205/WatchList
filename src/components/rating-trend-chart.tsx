"use client";

import { useState, useRef, useEffect } from "react";
import { Star } from "lucide-react";
import { buildMonotonePath, buildAreaPath } from "@/lib/svg-chart";

interface RatingPoint {
  voteAverage: number;
  source?: string | null;
  recordedAt: string | null;
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return "";
  const iso = dateStr.includes("T") ? dateStr : dateStr + "Z";
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function formatScore(val: number, source: "tmdb" | "douban") {
  if (source === "douban") return val.toFixed(1);
  return val.toFixed(2);
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function RatingTrendChart({
  data,
  currentRating,
  className,
}: {
  data: RatingPoint[];
  currentRating?: number | null;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const tmdbPoints = data.filter((d) => (d.source || "tmdb") === "tmdb");
  const doubanPoints = data.filter((d) => d.source === "douban");
  const hasBoth = tmdbPoints.length > 0 && doubanPoints.length > 0;

  const [selectedSource, setSelectedSource] = useState<"tmdb" | "douban">(
    tmdbPoints.length > 0 ? "tmdb" : doubanPoints.length > 0 ? "douban" : "tmdb"
  );
  const activeSource: "tmdb" | "douban" =
    selectedSource === "douban" && doubanPoints.length > 0
      ? "douban"
      : tmdbPoints.length > 0
        ? "tmdb"
        : doubanPoints.length > 0
          ? "douban"
          : "tmdb";
  const activeData = activeSource === "douban" ? doubanPoints : tmdbPoints;
  const strokeColor = activeSource === "douban" ? "var(--douban)" : "var(--amber-accent)";

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (activeData.length === 0) {
    return (
      <div className={className}>
        <div className="flex items-center gap-3 rounded-[10px] border border-border bg-raised/70 px-3.5 py-2.5">
          <Star className="h-4 w-4 shrink-0 fill-amber-accent text-amber-accent" />
          <div className="text-xs">
            <span className="font-mono text-sm font-semibold text-amber-accent num">
              {currentRating != null ? currentRating.toFixed(2) : "-"}
            </span>
            <span className="ml-2 text-muted-foreground">
              暂无历史曲线，仅当评分变化 ≥ 0.05 时记录
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (activeData.length === 1) {
    return (
      <div className={className}>
        {hasBoth && (
          <div className="mb-2 flex items-center gap-1.5">
            {(["tmdb", "douban"] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => {
                  setSelectedSource(src);
                  setHoverIdx(null);
                }}
                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] ${
                  activeSource === src
                    ? "bg-amber-accent font-semibold text-primary-foreground"
                    : "border border-border bg-raised text-muted-foreground"
                }`}
              >
                {src === "douban" ? "豆瓣" : "TMDB"}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-3 rounded-[10px] border border-border bg-raised/70 px-3.5 py-2.5">
          <Star
            className="h-4 w-4 shrink-0"
            style={{ fill: strokeColor, color: strokeColor }}
          />
          <div className="text-xs">
            <span
              className="font-mono text-sm font-semibold num"
              style={{ color: strokeColor }}
            >
              {formatScore(activeData[0].voteAverage, activeSource)}
            </span>
            <span className="ml-2 text-muted-foreground">
              首次采集于 {formatDate(activeData[0].recordedAt)}，变化 ≥ 0.05 时追加记录
            </span>
          </div>
        </div>
      </div>
    );
  }

  const chartData = activeData.map((d) => ({
    date: formatDate(d.recordedAt),
    score: d.voteAverage,
  }));

  const scores = chartData.map((d) => d.score);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const avg = round2(scores.reduce((a, b) => a + b, 0) / scores.length);

  const yMin = round2(Math.max(0, Math.floor(minScore * 10) / 10 - 0.25));
  const yMax = round2(Math.min(10, Math.ceil(maxScore * 10) / 10 + 0.25));
  const ySpan = Math.max(yMax - yMin, 0.4);

  const height = 148;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 24;
  const innerW = Math.max(width - padLeft - padRight, 60);
  const innerH = height - padTop - padBottom;

  const points = chartData.map((d, i) => {
    const x =
      chartData.length === 1
        ? padLeft + innerW / 2
        : padLeft + (i / (chartData.length - 1)) * innerW;
    const y = padTop + (1 - (d.score - yMin) / ySpan) * innerH;
    return { x, y, ...d };
  });

  const linePath = buildMonotonePath(points);
  const areaPath = buildAreaPath(points, padTop + innerH);
  const avgY = padTop + (1 - (avg - yMin) / ySpan) * innerH;

  const minIdx = scores.indexOf(minScore);
  const maxIdx = scores.lastIndexOf(maxScore);
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const gradId = `trend-grad-${activeSource}`;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const dist = Math.abs(points[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  return (
    <div ref={containerRef} className={className}>
      {/* Source toggle + Summary pills */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] num">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-border bg-raised px-2 py-0.5 text-muted-foreground">
            均值 <span className="text-foreground">{formatScore(avg, activeSource)}</span>
          </span>
          <span className="rounded-full border border-douban/30 bg-douban/10 px-2 py-0.5 text-douban">
            最高 {formatScore(maxScore, activeSource)}
          </span>
          {minScore !== maxScore && (
            <span className="rounded-full border border-coral-accent/30 bg-coral-accent/10 px-2 py-0.5 text-coral-accent">
              最低 {formatScore(minScore, activeSource)}
            </span>
          )}
        </div>
        {hasBoth && (
          <div className="inline-flex rounded-full border border-border bg-raised p-0.5">
            {(["tmdb", "douban"] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => {
                  setSelectedSource(src);
                  setHoverIdx(null);
                }}
                className={`rounded-full px-2 py-0.5 text-[10px] transition-colors ${
                  activeSource === src
                    ? "bg-amber-accent font-semibold text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {src === "douban" ? "豆瓣" : "TMDB"}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="relative">
        <svg
          width={width}
          height={height}
          className="overflow-visible select-none"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.30" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[yMin, round2((yMin + yMax) / 2), yMax].map((tick, idx) => {
            const y = padTop + (1 - (tick - yMin) / ySpan) * innerH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + innerW}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray="2 4"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize={10}
                  fill="var(--muted-foreground)"
                  className="font-mono"
                >
                  {tick.toFixed(2)}
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            y1={avgY}
            x2={padLeft + innerW}
            y2={avgY}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.45}
            strokeDasharray="4 3"
            strokeWidth={1}
          />

          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2}
            strokeLinecap="round"
          />

          {points.map((p, idx) => {
            const isMax = idx === maxIdx && minScore !== maxScore;
            const isMin = idx === minIdx && minScore !== maxScore;
            if (!isMax && !isMin) {
              return (
                <circle
                  key={idx}
                  cx={p.x}
                  cy={p.y}
                  r={hoverIdx === idx ? 4 : 2}
                  fill={strokeColor}
                />
              );
            }
            const color = isMax ? "var(--douban)" : "var(--coral-accent)";
            return (
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r={7} fill={color} fillOpacity={0.18} />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={3.5}
                  fill={color}
                  stroke="var(--surface)"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}

          <text
            x={padLeft}
            y={height - 4}
            textAnchor="start"
            fontSize={10}
            fill="var(--muted-foreground)"
            className="font-mono"
          >
            {chartData[0].date}
          </text>
          <text
            x={padLeft + innerW}
            y={height - 4}
            textAnchor="end"
            fontSize={10}
            fill="var(--muted-foreground)"
            className="font-mono"
          >
            {chartData[chartData.length - 1].date}
          </text>

          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={padTop + innerH}
                stroke="var(--muted-foreground)"
                strokeOpacity={0.5}
                strokeWidth={1}
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r={5}
                fill={strokeColor}
                stroke="var(--primary-foreground)"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>

        {activePoint && (
          <div
            className="pointer-events-none absolute top-1 z-10 rounded-[10px] border border-border bg-raised px-2.5 py-1.5 font-mono text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            style={{
              left: activePoint.x > width * 0.65 ? undefined : activePoint.x + 10,
              right: activePoint.x > width * 0.65 ? width - activePoint.x + 10 : undefined,
            }}
          >
            <div className="text-muted-foreground">{activePoint.date}</div>
            <div className="font-semibold num" style={{ color: strokeColor }}>
              {activeSource === "douban" ? "豆瓣" : "TMDB"}{" "}
              {activeSource === "douban"
                ? activePoint.score.toFixed(1)
                : activePoint.score.toFixed(3)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

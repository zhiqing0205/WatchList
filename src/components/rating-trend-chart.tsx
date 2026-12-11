"use client";

import { useState, useRef, useEffect } from "react";
import { Star } from "lucide-react";
import { buildMonotonePath, buildAreaPath } from "@/lib/svg-chart";

interface RatingPoint {
  voteAverage: number;
  recordedAt: string | null;
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "Z");
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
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

  if (data.length === 0) {
    return (
      <div className={className}>
        <div className="flex items-center gap-3 rounded-[10px] border border-[#2B3444] bg-[#1B2230]/70 px-3.5 py-2.5">
          <Star className="h-4 w-4 shrink-0 fill-[#F2C14E] text-[#F2C14E]" />
          <div className="text-xs">
            <span className="font-mono text-sm font-semibold text-[#F2C14E] num">
              {currentRating != null ? currentRating.toFixed(1) : "-"}
            </span>
            <span className="ml-2 text-[#9AA5B6]">
              暂无历史曲线，将在定时刷新后自动记录变化
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (data.length === 1) {
    return (
      <div className={className}>
        <div className="flex items-center gap-3 rounded-[10px] border border-[#2B3444] bg-[#1B2230]/70 px-3.5 py-2.5">
          <Star className="h-4 w-4 shrink-0 fill-[#F2C14E] text-[#F2C14E]" />
          <div className="text-xs">
            <span className="font-mono text-sm font-semibold text-[#F2C14E] num">
              {data[0].voteAverage.toFixed(1)}
            </span>
            <span className="ml-2 text-[#9AA5B6]">
              首次采集于 {formatDate(data[0].recordedAt)}，后续刷新将绘制波动曲线
            </span>
          </div>
        </div>
      </div>
    );
  }

  const chartData = data.map((d) => ({
    date: formatDate(d.recordedAt),
    score: round1(d.voteAverage),
  }));

  const scores = chartData.map((d) => d.score);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const avg = round1(scores.reduce((a, b) => a + b, 0) / scores.length);

  const yMin = round1(Math.max(0, Math.floor(minScore * 10) / 10 - 0.3));
  const yMax = round1(Math.min(10, Math.ceil(maxScore * 10) / 10 + 0.3));
  const ySpan = Math.max(yMax - yMin, 0.5);

  const height = 148;
  const padLeft = 32;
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
      {/* Summary pills */}
      <div className="mb-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] num">
        <span className="rounded-full border border-[#2B3444] bg-[#1B2230] px-2 py-0.5 text-[#9AA5B6]">
          均值 <span className="text-[#F5F2E9]">{avg.toFixed(1)}</span>
        </span>
        <span className="rounded-full border border-[#4ADE80]/30 bg-[#4ADE80]/10 px-2 py-0.5 text-[#4ADE80]">
          最高 {maxScore.toFixed(1)}
        </span>
        {minScore !== maxScore && (
          <span className="rounded-full border border-[#F27D62]/30 bg-[#F27D62]/10 px-2 py-0.5 text-[#F27D62]">
            最低 {minScore.toFixed(1)}
          </span>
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
            <linearGradient id="danmaku-rating-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F2C14E" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#F2C14E" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Y ticks & dashed gridlines */}
          {[yMin, round1((yMin + yMax) / 2), yMax].map((tick, idx) => {
            const y = padTop + (1 - (tick - yMin) / ySpan) * innerH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + innerW}
                  y2={y}
                  stroke="#2B3444"
                  strokeDasharray="2 4"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize={10}
                  fill="#9AA5B6"
                  className="font-mono"
                >
                  {tick.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Average reference line */}
          <line
            x1={padLeft}
            y1={avgY}
            x2={padLeft + innerW}
            y2={avgY}
            stroke="#9AA5B6"
            strokeOpacity={0.45}
            strokeDasharray="4 3"
            strokeWidth={1}
          />

          {/* Area fill & glowing monotone curve */}
          <path d={areaPath} fill="url(#danmaku-rating-area)" />
          <path
            d={linePath}
            fill="none"
            stroke="#F2C14E"
            strokeWidth={2}
            strokeLinecap="round"
            style={{ filter: "drop-shadow(0 0 6px rgba(242, 193, 78, 0.35))" }}
          />

          {/* Min & Max markers */}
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
                  fill="#F2C14E"
                />
              );
            }
            const color = isMax ? "#4ADE80" : "#F27D62";
            return (
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r={7} fill={color} fillOpacity={0.18} />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={3.5}
                  fill={color}
                  stroke="#141821"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}

          {/* X start / end labels */}
          <text
            x={padLeft}
            y={height - 4}
            textAnchor="start"
            fontSize={10}
            fill="#9AA5B6"
            className="font-mono"
          >
            {chartData[0].date}
          </text>
          <text
            x={padLeft + innerW}
            y={height - 4}
            textAnchor="end"
            fontSize={10}
            fill="#9AA5B6"
            className="font-mono"
          >
            {chartData[chartData.length - 1].date}
          </text>

          {/* Crosshair on hover */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={padTop + innerH}
                stroke="#9AA5B6"
                strokeOpacity={0.5}
                strokeWidth={1}
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r={5}
                fill="#F2C14E"
                stroke="#0B0D12"
                strokeWidth={2}
                style={{ filter: "drop-shadow(0 0 8px rgba(242, 193, 78, 0.7))" }}
              />
            </g>
          )}
        </svg>

        {/* Floating Tooltip */}
        {activePoint && (
          <div
            className="pointer-events-none absolute top-1 z-10 rounded-[10px] border border-[#2B3444] bg-[#1B2230] px-2.5 py-1.5 font-mono text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            style={{
              left: activePoint.x > width * 0.65 ? undefined : activePoint.x + 10,
              right: activePoint.x > width * 0.65 ? width - activePoint.x + 10 : undefined,
            }}
          >
            <div className="text-[#9AA5B6]">{activePoint.date}</div>
            <div className="font-semibold text-[#F2C14E] num">
              TMDB {activePoint.score.toFixed(1)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

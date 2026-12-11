"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { STATUS_HEX_COLORS, STATUS_LABELS } from "@/lib/status";
import { getCountryName } from "@/lib/tmdb";
import {
  niceTicks,
  buildMonotonePath,
  buildAreaPath,
  describeGaugeArc,
} from "@/lib/svg-chart";
import { Tv, Film, Activity, Star, Sparkles } from "lucide-react";

/* ── 1. KPI Sparkline Tile ───────────────────────────── */

const kpiIcons = {
  total: Tv,
  added: Sparkles,
  completed: Activity,
  douban: Star,
  film: Film,
};

interface KpiSparklineTileProps {
  title: string;
  value: string | number;
  unit?: string;
  caption: string;
  delta?: string;
  tone?: "lime" | "amber";
  iconKey: keyof typeof kpiIcons;
  sparkData: number[];
}

export function KpiSparklineTile({
  title,
  value,
  unit,
  caption,
  delta,
  tone = "lime",
  iconKey,
  sparkData,
}: KpiSparklineTileProps) {
  const Icon = kpiIcons[iconKey] || Activity;
  const stroke = tone === "amber" ? "#FFB547" : "#C6FF3D";
  const glowBg =
    tone === "amber" ? "rgba(255,181,71,0.12)" : "rgba(198,255,61,0.10)";
  const gradId = `spark-${iconKey}-${tone}`;

  const safeData = sparkData.length >= 2 ? sparkData : [0, ...sparkData, 0];
  const min = Math.min(...safeData);
  const max = Math.max(...safeData, min + 1);
  const w = 112;
  const h = 36;
  const pad = 4;

  const pts = safeData.map((v, i) => ({
    x: pad + (i / (safeData.length - 1)) * (w - pad * 2),
    y: pad + (1 - (v - min) / (max - min)) * (h - pad * 2),
  }));
  const lineD = buildMonotonePath(pts);
  const areaD = buildAreaPath(pts, h);
  const lastPt = pts[pts.length - 1];

  return (
    <div className="group flex min-h-[156px] flex-col justify-between rounded-[16px] border border-[#1F2833] bg-[#11161D] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2A3542]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#161D26]"
            style={{ color: stroke }}
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="text-[13px] font-medium text-[#8B98A8]">{title}</span>
        </div>
        {delta && (
          <span
            className="rounded-full px-2 py-0.5 font-mono text-[11px] font-medium num"
            style={{ backgroundColor: glowBg, color: stroke }}
          >
            {delta}
          </span>
        )}
      </div>

      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="font-display text-[30px] font-semibold leading-none tracking-tight text-[#E6EDF3] sm:text-[32px] num">
          {value}
        </span>
        {unit && <span className="text-sm text-[#8B98A8]">{unit}</span>}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <span className="truncate text-xs text-[#5A6675]">{caption}</span>
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="shrink-0 overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaD} fill={`url(#${gradId})`} />
          <path
            d={lineD}
            fill="none"
            stroke={stroke}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <circle
            cx={lastPt.x}
            cy={lastPt.y}
            r={3}
            fill={stroke}
            style={{ filter: `drop-shadow(0 0 6px ${stroke})` }}
          />
        </svg>
      </div>
    </div>
  );
}

/* ── 2. Hero Dual-Series Monotone Area Chart ─────────── */

interface MonthPoint {
  month: string;
  count: number;
}

export function WatchActivityHeroChart({
  monthlyAdds,
  monthlyCompleted,
}: {
  monthlyAdds: MonthPoint[];
  monthlyCompleted: MonthPoint[];
}) {
  const [range, setRange] = useState<"6m" | "12m">("12m");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);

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

  // Build continuous trailing 12-month timeline
  const now = new Date();
  const fullMonths: { key: string; label: string; added: number; completed: number }[] = [];
  const addMap = Object.fromEntries(monthlyAdds.map((d) => [d.month, d.count]));
  const compMap = Object.fromEntries(monthlyCompleted.map((d) => [d.month, d.count]));

  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const label = `${d.getUTCMonth() + 1}月`;
    fullMonths.push({
      key,
      label,
      added: addMap[key] || 0,
      completed: compMap[key] || 0,
    });
  }

  const series = range === "6m" ? fullMonths.slice(-6) : fullMonths;
  const totalAdded = series.reduce((sum, s) => sum + s.added, 0);
  const totalCompleted = series.reduce((sum, s) => sum + s.completed, 0);

  const maxVal = Math.max(
    ...series.map((s) => Math.max(s.added, s.completed)),
    2
  );
  const ticks = niceTicks(maxVal, 4);
  const yMax = ticks[ticks.length - 1];

  const height = 272;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 28;
  const innerW = Math.max(width - padLeft - padRight, 120);
  const innerH = height - padTop - padBottom;

  const addedPts = series.map((s, i) => ({
    x: padLeft + (i / Math.max(series.length - 1, 1)) * innerW,
    y: padTop + (1 - s.added / yMax) * innerH,
  }));
  const completedPts = series.map((s, i) => ({
    x: padLeft + (i / Math.max(series.length - 1, 1)) * innerW,
    y: padTop + (1 - s.completed / yMax) * innerH,
  }));

  const addedLine = buildMonotonePath(addedPts);
  const addedArea = buildAreaPath(addedPts, padTop + innerH);
  const completedLine = buildMonotonePath(completedPts);

  let peakIdx = 0;
  for (let i = 1; i < series.length; i++) {
    if (series[i].added >= series[peakIdx].added) peakIdx = i;
  }
  const peakPt = addedPts[peakIdx];
  const hasPeak = series[peakIdx]?.added > 0;

  const activeIdx = hoverIdx !== null && series[hoverIdx] ? hoverIdx : null;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    let closest = 0;
    let best = Infinity;
    for (let i = 0; i < addedPts.length; i++) {
      const dist = Math.abs(addedPts[i].x - relX);
      if (dist < best) {
        best = dist;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  return (
    <div
      className="relative overflow-hidden rounded-[16px] border border-[#1F2833] bg-[#11161D] p-5"
      style={{
        backgroundImage:
          "radial-gradient(600px circle at 30% 0%, rgba(198,255,61,0.08), transparent 60%)",
      }}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#E6EDF3]">
            入库与完结趋势
          </h3>
          <p className="mt-0.5 text-xs text-[#8B98A8]">
            近 {range === "6m" ? "6" : "12"} 个月共入库{" "}
            <span className="font-mono text-[#C6FF3D] num">{totalAdded}</span> 部 · 看完{" "}
            <span className="font-mono text-[#E6EDF3] num">{totalCompleted}</span> 部
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs text-[#8B98A8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-[#C6FF3D]" />
              入库
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 border-t border-dashed border-[#8B98A8]" />
              看完
            </span>
          </div>

          {/* Segmented switcher */}
          <div
            role="radiogroup"
            aria-label="时间范围"
            className="inline-flex rounded-[12px] border border-[#1F2833] bg-[#0B0F14] p-1"
          >
            {(
              [
                { key: "6m", label: "6个月" },
                { key: "12m", label: "12个月" },
              ] as const
            ).map((opt) => {
              const active = range === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRange(opt.key)}
                  className={`rounded-[9px] px-3 py-1 font-mono text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#C6FF3D] text-[#0B0F14]"
                      : "text-[#8B98A8] hover:text-[#E6EDF3]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full">
        <svg
          width={width}
          height={height}
          className="overflow-visible select-none"
          tabIndex={0}
          role="img"
          aria-label="入库与完结月度趋势图"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              setHoverIdx((prev) =>
                prev === null ? 0 : Math.min(series.length - 1, prev + 1)
              );
            } else if (e.key === "ArrowLeft") {
              setHoverIdx((prev) =>
                prev === null ? series.length - 1 : Math.max(0, prev - 1)
              );
            } else if (e.key === "Escape") {
              setHoverIdx(null);
            }
          }}
        >
          <defs>
            <linearGradient id="energy-usage-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C6FF3D" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#C6FF3D" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Y gridlines */}
          {ticks.map((tick) => {
            const y = padTop + (1 - tick / yMax) * innerH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + innerW}
                  y2={y}
                  stroke="#1F2833"
                  strokeDasharray="2 4"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize={11}
                  fill="#5A6675"
                  className="font-mono num"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Completed dashed line */}
          <path
            d={completedLine}
            fill="none"
            stroke="#8B98A8"
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />

          {/* Added glowing area + line */}
          <path d={addedArea} fill="url(#energy-usage-grad)" />
          <path
            d={addedLine}
            fill="none"
            stroke="#C6FF3D"
            strokeWidth={2.2}
            strokeLinecap="round"
            style={{ filter: "drop-shadow(0 0 8px rgba(198,255,61,0.35))" }}
          />

          {/* Peak marker */}
          {hasPeak && peakPt && (
            <g>
              <circle cx={peakPt.x} cy={peakPt.y} r={10} fill="#FFB547" fillOpacity={0.22} />
              <circle cx={peakPt.x} cy={peakPt.y} r={4} fill="#FFB547" />
              <text
                x={peakPt.x}
                y={peakPt.y - 12}
                textAnchor="middle"
                fontSize={10}
                fill="#FFB547"
                className="font-mono"
              >
                Peak {series[peakIdx].added}
              </text>
            </g>
          )}

          {/* X axis labels */}
          {series.map((s, idx) => {
            if (width < 460 && range === "12m" && idx % 2 === 1) return null;
            return (
              <text
                key={s.key}
                x={addedPts[idx].x}
                y={height - 6}
                textAnchor="middle"
                fontSize={11}
                fill={activeIdx === idx ? "#E6EDF3" : "#5A6675"}
                className="font-mono"
              >
                {s.label}
              </text>
            );
          })}

          {/* Crosshair */}
          {activeIdx !== null && (
            <g>
              <line
                x1={addedPts[activeIdx].x}
                y1={padTop}
                x2={addedPts[activeIdx].x}
                y2={padTop + innerH}
                stroke="#2A3542"
                strokeWidth={1}
              />
              <circle
                cx={completedPts[activeIdx].x}
                cy={completedPts[activeIdx].y}
                r={4}
                fill="#8B98A8"
                stroke="#0B0F14"
                strokeWidth={1.5}
              />
              <circle
                cx={addedPts[activeIdx].x}
                cy={addedPts[activeIdx].y}
                r={5}
                fill="#C6FF3D"
                stroke="#0B0F14"
                strokeWidth={2}
                style={{ filter: "drop-shadow(0 0 12px rgba(198,255,61,0.65))" }}
              />
            </g>
          )}
        </svg>

        {activeIdx !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-40 rounded-[10px] border border-[#2A3542] bg-[#161D26] p-2.5 text-xs shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
            style={{
              left: addedPts[activeIdx].x > width * 0.65 ? undefined : addedPts[activeIdx].x + 12,
              right:
                addedPts[activeIdx].x > width * 0.65
                  ? width - addedPts[activeIdx].x + 12
                  : undefined,
            }}
          >
            <div className="mb-1.5 font-mono text-[11px] text-[#8B98A8]">
              {series[activeIdx].key}
            </div>
            <div className="flex items-center justify-between font-mono text-xs num">
              <span className="text-[#C6FF3D]">入库</span>
              <span className="font-medium text-[#E6EDF3]">{series[activeIdx].added} 部</span>
            </div>
            <div className="mt-1 flex items-center justify-between font-mono text-xs num">
              <span className="text-[#8B98A8]">看完</span>
              <span className="font-medium text-[#E6EDF3]">{series[activeIdx].completed} 部</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── 3. 240° Completion Arc Gauge ────────────────────── */

export function CompletionArcGauge({
  total,
  completedCount,
  watchingCount,
  avgDoubanRating,
  avgTmdbRating,
}: {
  total: number;
  completedCount: number;
  watchingCount: number;
  avgDoubanRating: number | null;
  avgTmdbRating: number | null;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((completedCount / total) * 100)) : 0;
  const startDeg = 210;
  const sweepDeg = 240;
  const endDeg = startDeg - (pct / 100) * sweepDeg;

  const cx = 110;
  const cy = 110;
  const r = 84;
  const trackPath = describeGaugeArc(cx, cy, r, 210, -30);
  const valuePath = pct > 0 ? describeGaugeArc(cx, cy, r, startDeg, endDeg) : "";

  const endRad = (endDeg * Math.PI) / 180;
  const dotX = cx + r * Math.cos(endRad);
  const dotY = cy - r * Math.sin(endRad);

  return (
    <div className="flex flex-col justify-between rounded-[16px] border border-[#1F2833] bg-[#11161D] p-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#E6EDF3]">
            片库完结率
          </h3>
          <p className="mt-0.5 text-xs text-[#8B98A8]">
            已看 {completedCount} / {total} 部作品
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F2833] bg-[#161D26] px-2.5 py-1 font-mono text-[11px] text-[#C6FF3D]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#C6FF3D] animate-pulse-ring" />
          LIVE
        </span>
      </div>

      <div className="my-2 flex items-center justify-center">
        <svg viewBox="0 0 220 176" className="w-full max-w-[250px] overflow-visible">
          <defs>
            <linearGradient id="gauge-lime-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#8FBF1F" />
              <stop offset="100%" stopColor="#C6FF3D" />
            </linearGradient>
          </defs>

          {/* 11 outer tick marks */}
          {Array.from({ length: 11 }, (_, i) => {
            const deg = 210 - (i / 10) * 240;
            const rad = (deg * Math.PI) / 180;
            const x1 = cx + (r + 12) * Math.cos(rad);
            const y1 = cy - (r + 12) * Math.sin(rad);
            const x2 = cx + (r + 17) * Math.cos(rad);
            const y2 = cy - (r + 17) * Math.sin(rad);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#2A3542"
                strokeWidth={1.5}
              />
            );
          })}

          <text x={24} y={162} fontSize={10} fill="#5A6675" className="font-mono">
            0%
          </text>
          <text
            x={110}
            y={12}
            textAnchor="middle"
            fontSize={10}
            fill="#5A6675"
            className="font-mono"
          >
            50%
          </text>
          <text
            x={196}
            y={162}
            textAnchor="end"
            fontSize={10}
            fill="#5A6675"
            className="font-mono"
          >
            100%
          </text>

          {/* Track arc */}
          <path
            d={trackPath}
            fill="none"
            stroke="#1F2833"
            strokeWidth={14}
            strokeLinecap="round"
          />

          {/* Active arc */}
          {valuePath && (
            <>
              <path
                d={valuePath}
                fill="none"
                stroke="url(#gauge-lime-grad)"
                strokeWidth={14}
                strokeLinecap="round"
              />
              <circle
                cx={dotX}
                cy={dotY}
                r={5}
                fill="#0B0F14"
                stroke="#C6FF3D"
                strokeWidth={3}
                style={{ filter: "drop-shadow(0 0 8px rgba(198,255,61,0.75))" }}
              />
            </>
          )}

          {/* Center readout */}
          <text
            x={cx}
            y={cy + 2}
            textAnchor="middle"
            fontSize={38}
            fontWeight={600}
            fill="#E6EDF3"
            className="font-display num"
          >
            {pct}
            <tspan fontSize={16} fill="#8B98A8">
              %
            </tspan>
          </text>
          <text
            x={cx}
            y={cy + 24}
            textAnchor="middle"
            fontSize={11}
            fill="#8B98A8"
          >
            在看 {watchingCount} 部
          </text>
        </svg>
      </div>

      {/* 3-column mini stat strip */}
      <div className="grid grid-cols-3 divide-x divide-[#1F2833] border-t border-[#1F2833] pt-3 text-center">
        <div>
          <div className="text-[11px] text-[#5A6675]">正在追看</div>
          <div className="mt-0.5 font-mono text-sm font-medium text-[#C6FF3D] num">
            {watchingCount} 部
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#5A6675]">豆瓣均分</div>
          <div className="mt-0.5 font-mono text-sm font-medium text-[#E6EDF3] num">
            {avgDoubanRating != null ? avgDoubanRating.toFixed(1) : "—"}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#5A6675]">TMDB 均分</div>
          <div className="mt-0.5 font-mono text-sm font-medium text-[#FFB547] num">
            {avgTmdbRating != null ? avgTmdbRating.toFixed(1) : "—"}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 4. Multi-Mode Glowing Breakdown Bar Chart ──────── */

type BreakdownMode = "status" | "ratings" | "tags" | "countries";

export function InteractiveBreakdownChart({
  byStatus,
  tmdbRatings,
  doubanRatings,
  tagDistribution,
  countryDistribution,
}: {
  byStatus: Record<string, number>;
  tmdbRatings: { rating: number; count: number }[];
  doubanRatings: { rating: number; count: number }[];
  tagDistribution: { name: string; color: string | null; count: number }[];
  countryDistribution: { country: string; count: number }[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<BreakdownMode>("ratings");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);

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

  const height = 248;
  const padTop = 26;
  const padBottom = 36;
  const padSide = 12;
  const innerW = Math.max(width - padSide * 2, 120);
  const innerH = height - padTop - padBottom;

  // Prepare items per mode
  const singleBars = (() => {
    if (mode === "status") {
      return Object.entries(byStatus)
        .filter(([, count]) => count > 0)
        .map(([status, count]) => ({
          key: status,
          label: STATUS_LABELS[status as keyof typeof STATUS_LABELS] || status,
          count,
          href: `/admin/library?status=${encodeURIComponent(status)}`,
        }))
        .sort((a, b) => b.count - a.count);
    }
    if (mode === "tags") {
      return tagDistribution.slice(0, 8).map((t) => ({
        key: t.name,
        label: t.name,
        count: t.count,
        href: `/admin/library?tag=${encodeURIComponent(t.name)}`,
      }));
    }
    if (mode === "countries") {
      return countryDistribution.map((c) => ({
        key: c.country,
        label: getCountryName(c.country) || c.country,
        count: c.count,
        href: "/admin/library",
      }));
    }
    return [];
  })();

  const ratingBuckets = Array.from({ length: 10 }, (_, i) => {
    const score = i + 1;
    const tmdb = tmdbRatings.find((r) => r.rating === score)?.count || 0;
    const douban = doubanRatings.find((r) => r.rating === score)?.count || 0;
    return { score, tmdb, douban };
  });

  const subline: Record<BreakdownMode, string> = {
    ratings: "1–10 分段：豆瓣评分 vs TMDB 评分分布对比",
    status: "各观看状态条目数量（点击柱条筛选片库）",
    tags: "热门标签分布（点击柱条跳转对应片库）",
    countries: "作品国家 / 地区来源分布",
  };

  return (
    <div className="rounded-[16px] border border-[#1F2833] bg-[#11161D] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#E6EDF3]">
            片库结构分析
          </h3>
          <p className="mt-0.5 text-xs text-[#8B98A8]">{subline[mode]}</p>
        </div>

        <div className="inline-flex flex-wrap rounded-[12px] border border-[#1F2833] bg-[#0B0F14] p-1">
          {(
            [
              { key: "ratings", label: "评分对比" },
              { key: "status", label: "状态" },
              { key: "tags", label: "标签" },
              { key: "countries", label: "地区" },
            ] as const
          ).map((tab) => {
            const active = mode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setMode(tab.key);
                  setHoverIdx(null);
                }}
                className={`rounded-[9px] px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border border-[#2A3542] bg-[#161D26] text-[#E6EDF3]"
                    : "text-[#8B98A8] hover:text-[#E6EDF3]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {mode === "ratings" && (
        <div className="mb-2 flex items-center gap-4 text-xs text-[#8B98A8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#C6FF3D]" />
            豆瓣评分
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#FFB547]" />
            TMDB 评分
          </span>
        </div>
      )}

      <div ref={containerRef} className="relative w-full">
        {mode === "ratings" ? (
          (() => {
            const maxBucket = Math.max(
              ...ratingBuckets.map((b) => Math.max(b.tmdb, b.douban)),
              1
            );
            const slotW = innerW / ratingBuckets.length;
            const barW = Math.min(18, Math.max(6, slotW * 0.28));
            const baselineY = padTop + innerH;

            return (
              <svg width={width} height={height} className="overflow-visible select-none">
                <line
                  x1={padSide}
                  y1={baselineY}
                  x2={padSide + innerW}
                  y2={baselineY}
                  stroke="#1F2833"
                  strokeDasharray="2 4"
                />
                {ratingBuckets.map((b, idx) => {
                  const cx = padSide + slotW * idx + slotW / 2;
                  const doubanH = (b.douban / maxBucket) * innerH;
                  const tmdbH = (b.tmdb / maxBucket) * innerH;
                  const isHover = hoverIdx === idx;
                  return (
                    <g
                      key={b.score}
                      className="cursor-pointer"
                      onPointerEnter={() => setHoverIdx(idx)}
                      onPointerLeave={() => setHoverIdx(null)}
                    >
                      <rect
                        x={cx - slotW / 2}
                        y={padTop}
                        width={slotW}
                        height={innerH}
                        fill={isHover ? "rgba(255,255,255,0.03)" : "transparent"}
                        rx={6}
                      />
                      {/* Douban bar */}
                      <rect
                        x={cx - barW - 1.5}
                        y={baselineY - doubanH}
                        width={barW}
                        height={Math.max(doubanH, b.douban > 0 ? 3 : 0)}
                        rx={3}
                        fill="#C6FF3D"
                        fillOpacity={isHover ? 1 : 0.85}
                        style={
                          isHover
                            ? { filter: "drop-shadow(0 0 8px rgba(198,255,61,0.45))" }
                            : undefined
                        }
                      />
                      {/* TMDB bar */}
                      <rect
                        x={cx + 1.5}
                        y={baselineY - tmdbH}
                        width={barW}
                        height={Math.max(tmdbH, b.tmdb > 0 ? 3 : 0)}
                        rx={3}
                        fill="#FFB547"
                        fillOpacity={isHover ? 1 : 0.82}
                        style={
                          isHover
                            ? { filter: "drop-shadow(0 0 8px rgba(255,181,71,0.45))" }
                            : undefined
                        }
                      />
                      <text
                        x={cx}
                        y={baselineY + 18}
                        textAnchor="middle"
                        fontSize={11}
                        fill={isHover ? "#E6EDF3" : "#5A6675"}
                        className="font-mono num"
                      >
                        {b.score}分
                      </text>
                    </g>
                  );
                })}
              </svg>
            );
          })()
        ) : singleBars.length === 0 ? (
          <div className="flex h-[220px] items-center justify-center text-sm text-[#5A6675]">
            暂无数据
          </div>
        ) : (
          (() => {
            const maxVal = Math.max(...singleBars.map((b) => b.count), 1);
            const totalSum = singleBars.reduce((acc, b) => acc + b.count, 0) || 1;
            const slotW = innerW / singleBars.length;
            const barW = Math.min(52, slotW * 0.48);
            const baselineY = padTop + innerH;

            return (
              <svg width={width} height={height} className="overflow-visible select-none">
                <line
                  x1={padSide}
                  y1={baselineY}
                  x2={padSide + innerW}
                  y2={baselineY}
                  stroke="#1F2833"
                  strokeDasharray="2 4"
                />
                {singleBars.map((b, idx) => {
                  const cx = padSide + slotW * idx + slotW / 2;
                  const bh = Math.max(4, (b.count / maxVal) * innerH);
                  const isTop = b.count === maxVal;
                  const isHover = hoverIdx === idx;
                  const pct = Math.round((b.count / totalSum) * 100);
                  const fill = isTop
                    ? "#C6FF3D"
                    : isHover
                      ? "rgba(198,255,61,0.65)"
                      : "#2A3542";

                  return (
                    <g
                      key={b.key}
                      className="cursor-pointer"
                      onClick={() => router.push(b.href)}
                      onPointerEnter={() => setHoverIdx(idx)}
                      onPointerLeave={() => setHoverIdx(null)}
                    >
                      <text
                        x={cx}
                        y={baselineY - bh - 7}
                        textAnchor="middle"
                        fontSize={11}
                        fill={isTop || isHover ? "#E6EDF3" : "#8B98A8"}
                        className="font-mono num"
                      >
                        {b.count}
                      </text>
                      <rect
                        x={cx - barW / 2}
                        y={baselineY - bh}
                        width={barW}
                        height={bh}
                        rx={5}
                        fill={fill}
                        style={
                          isTop
                            ? { filter: "drop-shadow(0 0 14px rgba(198,255,61,0.35))" }
                            : undefined
                        }
                      />
                      <text
                        x={cx}
                        y={baselineY + 16}
                        textAnchor="middle"
                        fontSize={11}
                        fill={isHover ? "#E6EDF3" : "#8B98A8"}
                      >
                        {b.label.length > 5 ? `${b.label.slice(0, 5)}…` : b.label}
                      </text>
                      <text
                        x={cx}
                        y={baselineY + 30}
                        textAnchor="middle"
                        fontSize={10}
                        fill="#5A6675"
                        className="font-mono num"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}
              </svg>
            );
          })()
        )}

        {/* Hover Tooltip for ratings mode */}
        {mode === "ratings" && hoverIdx !== null && ratingBuckets[hoverIdx] && (
          <div className="pointer-events-none absolute right-2 top-0 rounded-[10px] border border-[#2A3542] bg-[#161D26] px-3 py-2 font-mono text-xs shadow-[0_8px_24px_rgba(0,0,0,0.4)] num">
            <div className="mb-1 text-[#8B98A8]">
              {ratingBuckets[hoverIdx].score}.0 – {ratingBuckets[hoverIdx].score}.9 分
            </div>
            <div className="text-[#C6FF3D]">
              豆瓣 {ratingBuckets[hoverIdx].douban} 部
            </div>
            <div className="text-[#FFB547]">
              TMDB {ratingBuckets[hoverIdx].tmdb} 部
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── 5. Status Proportion Strip (Tariff-strip style) ─── */

export function StatusProportionStrip({
  byStatus,
  total,
}: {
  byStatus: Record<string, number>;
  total: number;
}) {
  const segments = Object.entries(byStatus)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => ({
      key: status,
      label: STATUS_LABELS[status as keyof typeof STATUS_LABELS] || status,
      count,
      pct: total > 0 ? Math.round((count / total) * 100) : 0,
      color: STATUS_HEX_COLORS[status as keyof typeof STATUS_HEX_COLORS] || "#8B98A8",
    }))
    .sort((a, b) => b.count - a.count);

  if (segments.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex h-9 w-full overflow-hidden rounded-[10px] border border-[#1F2833] bg-[#0B0F14]">
        {segments.map((seg) => (
          <div
            key={seg.key}
            title={`${seg.label} ${seg.count}部 (${seg.pct}%)`}
            className="flex items-center justify-center border-r border-[#0B0F14]/60 px-1 font-mono text-[10px] font-semibold text-[#0B0F14] last:border-r-0 num"
            style={{
              width: `${Math.max((seg.count / Math.max(total, 1)) * 100, 4)}%`,
              backgroundColor: seg.color,
            }}
          >
            {seg.pct >= 10 ? `${seg.pct}%` : ""}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
        {segments.map((seg) => (
          <div key={seg.key} className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: seg.color }}
            />
            <span className="text-[#8B98A8]">{seg.label}</span>
            <span className="font-mono text-[#E6EDF3] num">{seg.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

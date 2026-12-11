export const dynamic = "force-dynamic";

import Link from "next/link";
import { getDashboardStats } from "@/app/admin/_actions/media";
import { formatShortDateCST, formatDateTimeCST } from "@/lib/utils";
import { STATUS_LABELS, STATUS_BADGE_COLORS } from "@/lib/status";
import {
  KpiSparklineTile,
  WatchActivityHeroChart,
  CompletionArcGauge,
  InteractiveBreakdownChart,
  StatusProportionStrip,
} from "./_components/dashboard-charts";
import { CloudUpload } from "lucide-react";

const actionLabels: Record<string, string> = {
  episode_watched: "更新进度",
  movie_watched: "观影记录",
  status_changed: "状态变更",
  rating_changed: "评分变更",
  added: "新增影视",
};

function parseHistoryDetail(detail: string | null): Record<string, unknown> | null {
  if (!detail) return null;
  try {
    return JSON.parse(detail) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function HistoryDetail({ action, detail }: { action: string; detail: string | null }) {
  const d = parseHistoryDetail(detail);
  if (!d) return null;

  switch (action) {
    case "episode_watched":
      return (
        <div className="flex items-center gap-1.5 font-mono text-[11px] num">
          {Boolean(d.from) && (
            <span className="rounded bg-[#161D26] px-1.5 py-0.5 text-[#8B98A8]">
              {String(d.from)}
            </span>
          )}
          {Boolean(d.from) && <span className="text-[#5A6675]">→</span>}
          <span className="rounded bg-[rgba(198,255,61,0.10)] px-1.5 py-0.5 font-medium text-[#C6FF3D]">
            {String(d.to)}
          </span>
        </div>
      );
    case "status_changed": {
      const fromKey = String(d.from || "");
      const toKey = String(d.to || "");
      const fromLabel = STATUS_LABELS[fromKey as keyof typeof STATUS_LABELS] || fromKey;
      const toLabel = STATUS_LABELS[toKey as keyof typeof STATUS_LABELS] || toKey;
      const fromColor =
        STATUS_BADGE_COLORS[fromKey as keyof typeof STATUS_BADGE_COLORS] ||
        "bg-[#2A3542] text-[#E6EDF3]";
      const toColor =
        STATUS_BADGE_COLORS[toKey as keyof typeof STATUS_BADGE_COLORS] ||
        "bg-[#2A3542] text-[#E6EDF3]";
      return (
        <div className="flex items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${fromColor}`}>
            {fromLabel}
          </span>
          <span className="text-[11px] text-[#5A6675]">→</span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${toColor}`}>
            {toLabel}
          </span>
        </div>
      );
    }
    case "movie_watched":
      return (
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
            d.watched
              ? "bg-[rgba(198,255,61,0.12)] text-[#C6FF3D]"
              : "bg-[#161D26] text-[#8B98A8]"
          }`}
        >
          {d.watched ? "标记已看" : "标记未看"}
        </span>
      );
    case "rating_changed":
      return (
        <div className="flex items-center gap-1.5 font-mono text-[11px] num">
          <span className="rounded bg-[#161D26] px-1.5 py-0.5 text-[#8B98A8]">
            {d.from != null ? String(d.from) : "无"}
          </span>
          <span className="text-[#5A6675]">→</span>
          <span className="rounded bg-[rgba(255,181,71,0.12)] px-1.5 py-0.5 font-medium text-[#FFB547]">
            {d.to != null ? String(d.to) : "无"}
          </span>
        </div>
      );
    case "added":
      return (
        <span className="rounded-full bg-[rgba(198,255,61,0.10)] px-2 py-0.5 text-[10px] font-medium text-[#C6FF3D]">
          {d.mediaType === "tv" ? "添加剧集" : "添加电影"}
        </span>
      );
    default:
      return null;
  }
}

export default async function AdminDashboard() {
  const stats = await getDashboardStats();
  const completedCount = stats.byStatus.completed || 0;
  const watchingCount = stats.byStatus.watching || 0;
  const doubanCoverage =
    stats.total > 0 ? Math.round((stats.doubanCount / stats.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-[1320px] space-y-5">
      {/* Top telemetry header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1F2833] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#E6EDF3]">
            观影遥测仪表盘
          </h1>
          <p className="mt-0.5 text-xs text-[#8B98A8]">
            剧集 {stats.byType.tv || 0} 部 · 电影 {stats.byType.movie || 0} 部 · 累计已追{" "}
            <span className="font-mono text-[#E6EDF3] num">{stats.tvWatchedEpisodes}</span> /{" "}
            <span className="font-mono text-[#8B98A8] num">{stats.tvTotalEpisodes}</span> 集
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#1F2833] bg-[#11161D] px-3 font-mono text-xs text-[#8B98A8]">
            <CloudUpload className="h-3.5 w-3.5 text-[#C6FF3D]" />
            <span>
              {stats.lastBackupTime ? formatDateTimeCST(stats.lastBackupTime) : "未配置备份"}
            </span>
          </div>
          <div className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#1F2833] bg-[#11161D] px-3 font-mono text-xs text-[#E6EDF3]">
            <span className="h-2 w-2 rounded-full bg-[#C6FF3D] animate-pulse-ring" />
            <span className="num">Live · {stats.total} 作品</span>
          </div>
        </div>
      </div>

      {/* Row 1: 4 KPI Sparkline Tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiSparklineTile
          title="影视总数"
          value={stats.total}
          unit="部"
          caption={`剧集 ${stats.byType.tv || 0} · 电影 ${stats.byType.movie || 0}`}
          delta={`+${stats.recent7dAdded} 周`}
          tone="lime"
          iconKey="total"
          sparkData={
            stats.monthlyAdds.length >= 2
              ? stats.monthlyAdds.map((m) => m.count)
              : stats.daily7dAdded
          }
        />
        <KpiSparklineTile
          title="近七日入库"
          value={stats.recent7dAdded}
          unit="部"
          caption="最近 7 天新增片目"
          delta="7D"
          tone="lime"
          iconKey="added"
          sparkData={stats.daily7dAdded}
        />
        <KpiSparklineTile
          title="近七日看完"
          value={stats.recent7dCompleted}
          unit="部"
          caption={`累计已看 ${completedCount} 部`}
          delta={
            stats.total > 0
              ? `${Math.round((completedCount / stats.total) * 100)}%`
              : "0%"
          }
          tone="amber"
          iconKey="completed"
          sparkData={stats.daily7dCompleted}
        />
        <KpiSparklineTile
          title="豆瓣关联"
          value={stats.doubanCount}
          unit="部"
          caption={
            stats.avgDoubanRating != null
              ? `豆瓣均分 ${stats.avgDoubanRating.toFixed(1)}`
              : "暂未绑定豆瓣"
          }
          delta={`${doubanCoverage}%`}
          tone="lime"
          iconKey="douban"
          sparkData={
            stats.doubanRatingDistribution.length >= 2
              ? stats.doubanRatingDistribution.map((r) => r.count)
              : [0, stats.doubanCount]
          }
        />
      </div>

      {/* Row 2: Hero Activity Chart (8 cols) + Completion Arc Gauge (4 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <WatchActivityHeroChart
            monthlyAdds={stats.monthlyAdds}
            monthlyCompleted={stats.monthlyCompleted}
          />
        </div>
        <div className="lg:col-span-4">
          <CompletionArcGauge
            total={stats.total}
            completedCount={completedCount}
            watchingCount={watchingCount}
            avgDoubanRating={stats.avgDoubanRating}
            avgTmdbRating={stats.avgTmdbRating}
          />
        </div>
      </div>

      {/* Row 3: Multi-Mode Breakdown Bar Chart (7 cols) + Status Strip & Activity Timeline (5 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <InteractiveBreakdownChart
            byStatus={stats.byStatus}
            tmdbRatings={stats.ratingDistribution}
            doubanRatings={stats.doubanRatingDistribution}
            tagDistribution={stats.tagDistribution}
            countryDistribution={stats.countryDistribution}
          />
        </div>

        <div className="flex flex-col gap-5 rounded-[16px] border border-[#1F2833] bg-[#11161D] p-5 lg:col-span-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#E6EDF3]">
              状态占比条
            </h3>
            <p className="mt-0.5 mb-3 text-xs text-[#8B98A8]">
              全库观影状态实时比例
            </p>
            <StatusProportionStrip byStatus={stats.byStatus} total={stats.total} />
          </div>

          <div className="border-t border-[#1F2833] pt-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#E6EDF3]">
                最近动态
              </h3>
              <Link
                href="/admin/logs"
                className="font-mono text-[11px] text-[#C6FF3D] hover:underline"
              >
                全部日志 →
              </Link>
            </div>

            {stats.recentHistory.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#5A6675]">暂无动态</p>
            ) : (
              <div className="space-y-3">
                {stats.recentHistory.slice(0, 6).map((row) => {
                  const isRatingOrAlert = row.history.action === "rating_changed";
                  return (
                    <Link
                      key={row.history.id}
                      href={`/admin/library/${row.history.mediaItemId}`}
                      className="group grid grid-cols-[52px_12px_1fr] items-start gap-2.5 rounded-[10px] px-1.5 py-1 transition-colors hover:bg-[#161D26]"
                    >
                      <span className="pt-0.5 font-mono text-[11px] text-[#5A6675] num">
                        {formatShortDateCST(row.history.createdAt)}
                      </span>
                      <div className="relative flex flex-col items-center pt-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isRatingOrAlert ? "bg-[#FFB547]" : "bg-[#C6FF3D]"
                          }`}
                        />
                        <span className="mt-1 h-5 w-px bg-[#1F2833]" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-medium text-[#E6EDF3] group-hover:text-[#C6FF3D]">
                            {row.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[#8B98A8]">
                            {actionLabels[row.history.action] || row.history.action}
                          </span>
                        </div>
                        <HistoryDetail
                          action={row.history.action}
                          detail={row.history.detail}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1F2833] pt-4 font-mono text-xs text-[#5A6675]">
        <span>WatchList Console · Home Energy Dashboard UI</span>
        <a
          href="https://vibefather.ai/templates/home-energy-dashboard"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#C6FF3D]"
        >
          Template by VibeFather
        </a>
      </div>
    </div>
  );
}

export const dynamic = "force-dynamic";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getMediaItemById,
  getRatingHistory,
  getPublicDisplayConfig,
} from "@/app/admin/_actions/media";
import { getImageUrl, getCountryName, getMediaDetails } from "@/lib/tmdb";
import { formatDoubanVotes } from "@/lib/douban";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Play, ArrowLeft, Star, ExternalLink, MessageSquareQuote } from "lucide-react";
import { auth } from "@/lib/auth";
import { computeTvWatchedInfo } from "@/lib/progress";
import { STATUS_LABELS, STATUS_BADGE_COLORS } from "@/lib/status";
import { CastSection } from "./_components/cast-section";
import { RatingTrendChart } from "@/components/rating-trend-chart";
import type { Metadata } from "next";
import type { TmdbCastMember } from "@/lib/tmdb";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = await getMediaItemById(Number(id));
  if (!item) return { title: "未找到" };
  return {
    title: `${item.title} | 追剧清单`,
    description: item.overview || undefined,
  };
}

async function CastSectionLoader({
  mediaType,
  tmdbId,
  isLoggedIn,
}: {
  mediaType: "movie" | "tv";
  tmdbId: number;
  isLoggedIn: boolean;
}) {
  let cast: TmdbCastMember[] = [];
  try {
    const details = await getMediaDetails(mediaType, tmdbId);
    cast = details.credits?.cast?.slice(0, 30) || [];
  } catch {
    // Cast is optional
  }
  return <CastSection cast={cast} isLoggedIn={isLoggedIn} />;
}

export default async function MediaDetailPage({ params }: Props) {
  const { id } = await params;
  const item = await getMediaItemById(Number(id));

  if (!item) notFound();

  const [session, displayConfig, ratingHistoryData] = await Promise.all([
    auth(),
    getPublicDisplayConfig(),
    getRatingHistory(item.id),
  ]);
  const isLoggedIn = !!session?.user;
  const { showDoubanRating } = displayConfig;

  const genres: string[] = item.genres ? JSON.parse(item.genres) : [];
  const tvProg =
    item.mediaType === "tv" &&
    item.progress &&
    "currentSeason" in item.progress
      ? item.progress
      : null;
  const movieProg =
    item.mediaType === "movie" &&
    item.progress &&
    "watched" in item.progress
      ? item.progress
      : null;

  const tvInfo = tvProg ? computeTvWatchedInfo(tvProg) : null;
  const watchPercent =
    item.mediaType === "movie"
      ? movieProg?.watched
        ? 100
        : 0
      : tvInfo?.progressPercent || 0;
  const doubanVotesText = formatDoubanVotes(item.doubanVotes);

  const hasDoubanRating =
    showDoubanRating && item.doubanRating != null && item.doubanRating > 0;
  const hasTmdbRating = item.voteAverage != null && item.voteAverage > 0;
  const hasAnyRating = hasDoubanRating || hasTmdbRating;

  return (
    <div className="relative mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-6 lg:px-10">
      {/* Ambient blurred backdrop bleed */}
      {(item.backdropPath || item.posterPath) && (
        <div
          className="pointer-events-none absolute -inset-x-10 -top-12 -z-10 h-[520px] overflow-hidden opacity-35 blur-[95px] saturate-150"
          aria-hidden="true"
        >
          <Image
            src={getImageUrl(item.backdropPath || item.posterPath, "w780")}
            alt=""
            fill
            className="object-cover"
          />
        </div>
      )}

      {/* Top breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2B3444] bg-[#141821]/90 px-3.5 py-1.5 font-mono text-xs text-[#F5F2E9] backdrop-blur-sm transition-colors hover:border-[#F2C14E]/60 hover:bg-[#1B2230] hover:text-[#F2C14E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回片单
        </Link>
        <div className="flex items-center gap-2 font-mono text-xs text-[#9AA5B6]">
          <span>{item.mediaType === "tv" ? "剧集" : "电影"}</span>
          <span>/</span>
          <span>{item.releaseDate || "时间未定"}</span>
          {item.originCountry && (
            <>
              <span>/</span>
              <span>{getCountryName(item.originCountry)}</span>
            </>
          )}
        </div>
      </div>

      {/* Danmaku Cinema Watch Stage */}
      <section className="relative overflow-hidden rounded-[18px] border border-[#2B3444] bg-[#141821]">
        {item.backdropPath && (
          <div className="pointer-events-none absolute inset-0 opacity-35">
            <Image
              src={getImageUrl(item.backdropPath, "w1280")}
              alt=""
              fill
              className="object-cover"
              priority
            />
          </div>
        )}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(110deg, rgba(11,13,18,0.95) 0%, rgba(20,24,33,0.86) 55%, rgba(11,13,18,0.94) 100%)",
          }}
        />

        <div className="relative z-10 flex flex-col gap-7 p-6 sm:p-8 lg:flex-row lg:items-stretch lg:gap-8">
          {/* Left: Poster */}
          <div className="mx-auto w-48 shrink-0 md:w-56 lg:mx-0">
            <div className="relative aspect-[2/3] overflow-hidden rounded-[14px] border border-[#2B3444] bg-[#1B2230] shadow-2xl">
              <Image
                src={getImageUrl(item.posterPath)}
                alt={item.title}
                fill
                className="object-cover"
                priority
              />
            </div>
          </div>

          {/* Center: Title, Meta, Overview, Actions */}
          <div className="flex min-w-0 flex-1 flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                    STATUS_BADGE_COLORS[item.status as keyof typeof STATUS_BADGE_COLORS] || "bg-[#2B3444] text-[#F5F2E9]"
                  }`}
                >
                  {STATUS_LABELS[item.status as keyof typeof STATUS_LABELS] || item.status}
                </span>
                {genres.map((g) => (
                  <span
                    key={g}
                    className="rounded-full border border-[#2B3444] bg-[#1B2230]/80 px-2.5 py-0.5 text-xs text-[#9AA5B6]"
                  >
                    {g}
                  </span>
                ))}
              </div>

              <div>
                <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-[#F5F2E9] sm:text-5xl">
                  {item.title}
                </h1>
                {item.originalTitle && item.originalTitle !== item.title && (
                  <p className="mt-1.5 font-mono text-sm text-[#9AA5B6]">
                    {item.originalTitle}
                  </p>
                )}
              </div>

              {item.overview && (
                <p className="max-w-3xl text-sm leading-relaxed text-[#F5F2E9]/85">
                  {item.overview}
                </p>
              )}
            </div>

            {(item.playUrl || (showDoubanRating && item.doubanUrl)) && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {item.playUrl && (
                  <a
                    href={item.playUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-[10px] bg-[#F2C14E] px-5 py-2.5 text-sm font-semibold text-[#0B0D12] transition-colors hover:bg-[#e5b543]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    立即播放
                  </a>
                )}
                {showDoubanRating && item.doubanUrl && (
                  <a
                    href={item.doubanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-[10px] border border-[#4ADE80]/40 bg-[#4ADE80]/10 px-5 py-2.5 text-sm font-medium text-[#4ADE80] transition-colors hover:bg-[#4ADE80]/20"
                  >
                    <ExternalLink className="h-4 w-4" />
                    豆瓣主页
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Right: Dedicated Dual-Rating Scoreboard Panel */}
          {hasAnyRating && (
            <div className="flex shrink-0 flex-col justify-center gap-3 border-t border-white/10 pt-5 lg:w-[236px] lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9AA5B6]">
                评分概览 · RATINGS
              </div>

              {hasDoubanRating && (
                <div className="rounded-[14px] border border-[#4ADE80]/35 bg-[#0B0D12]/80 p-4 backdrop-blur-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#4ADE80]">豆瓣评分</span>
                    {item.doubanUrl && (
                      <a
                        href={item.doubanUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#4ADE80]/80 hover:text-[#4ADE80]"
                        title="打开豆瓣页面"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-semibold text-[#4ADE80] num">
                      {item.doubanRating!.toFixed(1)}
                    </span>
                    <span className="font-mono text-xs text-[#9AA5B6]">/ 10</span>
                  </div>
                  {doubanVotesText && (
                    <div className="mt-1 font-mono text-[11px] text-[#9AA5B6]">
                      {doubanVotesText}
                    </div>
                  )}
                </div>
              )}

              {hasTmdbRating && (
                <div className="rounded-[14px] border border-[#F2C14E]/35 bg-[#0B0D12]/80 p-4 backdrop-blur-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#9AA5B6]">TMDB 评分</span>
                    <Star className="h-3.5 w-3.5 fill-[#F2C14E] text-[#F2C14E]" />
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-semibold text-[#F2C14E] num">
                      {item.voteAverage!.toFixed(1)}
                    </span>
                    <span className="font-mono text-xs text-[#9AA5B6]">/ 10</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[#9AA5B6] num">
                    精确值 {item.voteAverage!.toFixed(3)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Integrated Video-Player Timeline Progress Bar */}
        <div className="relative z-10 border-t border-[#2B3444] bg-[#0B0D12]/85 px-6 py-4 backdrop-blur-sm">
          {tvProg && tvInfo ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs num">
                <div className="flex items-center gap-3">
                  <span className="text-base font-semibold text-[#F2C14E]">
                    S{String(tvProg.currentSeason).padStart(2, "0")}E
                    {String(tvProg.currentEpisode).padStart(2, "0")}
                  </span>
                  <span className="text-[#9AA5B6]">
                    / S{String(tvProg.currentSeason).padStart(2, "0")}E
                    {String(tvInfo.currentSeasonTotalEpisodes).padStart(2, "0")}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[#9AA5B6]">
                  <span>
                    已看 {tvInfo.watchedEps} / {tvInfo.totalEps} 集 · 共{" "}
                    {tvProg.totalSeasons || 1} 季
                  </span>
                  <span className="rounded-full bg-[#1B2230] px-2 py-0.5 text-[#F2C14E]">
                    {watchPercent}%
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#2B3444]">
                <div
                  className="h-full rounded-full bg-[#F2C14E] shadow-[0_0_10px_rgba(242,193,78,0.6)] transition-all"
                  style={{ width: `${watchPercent}%` }}
                />
              </div>
            </div>
          ) : movieProg ? (
            <div className="flex items-center justify-between font-mono text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    movieProg.watched ? "bg-[#4ADE80]" : "bg-[#9AA5B6]/40"
                  }`}
                />
                <span className={movieProg.watched ? "text-[#4ADE80]" : "text-[#9AA5B6]"}>
                  {movieProg.watched ? "已观看完整影片" : "尚未观看"}
                </span>
              </div>
              <span className="text-[#9AA5B6]">{watchPercent}%</span>
            </div>
          ) : (
            <div className="font-mono text-xs text-[#9AA5B6]">暂无观看进度记录</div>
          )}
        </div>
      </section>

      {/* Lower 12-column content grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Creator Note card */}
          {item.notes && (
            <section className="rounded-[14px] border border-[#2B3444] border-l-[3px] border-l-[#F27D62] bg-[#141821] p-6">
              <div className="mb-3 flex items-center gap-2">
                <MessageSquareQuote className="h-4 w-4 text-[#F27D62]" />
                <h2 className="font-display text-lg font-semibold text-[#F5F2E9]">
                  观影笔记
                </h2>
                <span className="rounded-full bg-[#F27D62]/15 px-2 py-0.5 font-mono text-[10px] text-[#F27D62]">
                  CREATOR NOTE
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#F5F2E9]/85">
                {item.notes}
              </p>
            </section>
          )}

          {/* Non-blocking streamed Cast Section */}
          <Suspense
            fallback={
              <div className="rounded-[14px] border border-[#2B3444] bg-[#141821] p-6">
                <Skeleton className="mb-4 h-6 w-28" />
                <div className="flex flex-wrap gap-5">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="w-20 space-y-2 text-center">
                      <Skeleton className="mx-auto h-20 w-20 rounded-full" />
                      <Skeleton className="mx-auto h-3 w-14" />
                    </div>
                  ))}
                </div>
              </div>
            }
          >
            <CastSectionLoader
              mediaType={item.mediaType as "movie" | "tv"}
              tmdbId={item.tmdbId}
              isLoggedIn={isLoggedIn}
            />
          </Suspense>
        </div>

        {/* Right sidebar */}
        <div className="space-y-6 lg:col-span-4">
          {/* Glowing SVG Rating Trend */}
          <section className="rounded-[14px] border border-[#2B3444] bg-[#141821] p-5">
            <div className="mb-3 flex items-center justify-between border-b border-[#2B3444] pb-2.5">
              <h2 className="font-display text-base font-semibold text-[#F5F2E9]">
                评分轨迹
              </h2>
              <span className="font-mono text-[11px] text-[#9AA5B6]">趋势变化</span>
            </div>
            <RatingTrendChart data={ratingHistoryData} currentRating={item.voteAverage} />
          </section>

          {/* Metadata & Tags */}
          <section className="space-y-4 rounded-[14px] border border-[#2B3444] bg-[#141821] p-5">
            <h2 className="border-b border-[#2B3444] pb-2.5 font-display text-base font-semibold text-[#F5F2E9]">
              档案信息
            </h2>
            <dl className="space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#9AA5B6]">类型</dt>
                <dd className="text-[#F5F2E9]">{item.mediaType === "tv" ? "剧集" : "电影"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#9AA5B6]">首播/上映</dt>
                <dd className="text-[#F5F2E9]">{item.releaseDate || "未定"}</dd>
              </div>
              {item.originCountry && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#9AA5B6]">国家/地区</dt>
                  <dd className="text-[#F5F2E9]">{getCountryName(item.originCountry)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#9AA5B6]">TMDB ID</dt>
                <dd className="text-[#F5F2E9]">{item.tmdbId}</dd>
              </div>
              {showDoubanRating && item.doubanUrl && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#9AA5B6]">豆瓣条目</dt>
                  <dd>
                    <a
                      href={item.doubanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#4ADE80] hover:underline"
                    >
                      前往豆瓣
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            {item.tags.length > 0 && (
              <div className="border-t border-[#2B3444] pt-4">
                <h3 className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-[#9AA5B6]">
                  关联标签
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <Link key={tag.id} href={`/tags/${tag.slug}`}>
                      <Badge
                        variant="outline"
                        className="rounded-full border-[#2B3444] bg-[#1B2230] px-2.5 py-0.5 text-xs transition-colors hover:border-[#F2C14E]/60"
                        style={{
                          color: tag.color || undefined,
                          borderColor: tag.color || undefined,
                        }}
                      >
                        {tag.name}
                      </Badge>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

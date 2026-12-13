export const dynamic = "force-dynamic";

import { getMediaItem, publicRatingHistory } from "@/lib/catalog";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getPublicDisplayConfig,
} from "@/app/admin/_actions/media";
import { getImageUrl, getCountryName, getMediaDetails } from "@/lib/tmdb";
import { readDoubanSeasons, scopeLabel } from "@/lib/douban-seasons";
import { formatDoubanVotes } from "@/lib/douban";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Play, Star, ExternalLink, MessageSquareQuote } from "lucide-react";
import { auth } from "@/lib/auth";
import { computeTvWatchedInfo, readGenres } from "@/lib/progress";
import { BackToCatalog } from "@/components/catalog-navigation";
import { STATUS_LABELS } from "@/lib/status";
import { CastSection } from "./_components/cast-section";
import { RatingTrendChart } from "@/components/rating-trend-chart";
import type { Metadata } from "next";
import type { TmdbCastMember } from "@/lib/tmdb";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = await getMediaItem(Number(id));
  if (!item?.isVisible) return { title: "未找到" };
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
  const mediaId = Number(id);
  if (!Number.isSafeInteger(mediaId) || mediaId < 1) notFound();
  const [item, session, displayConfig, ratingHistoryData] = await Promise.all([
    getMediaItem(mediaId),
    auth(),
    getPublicDisplayConfig(),
    publicRatingHistory(mediaId),
  ]);
  if (!item?.isVisible) notFound();
  const isLoggedIn = !!session?.user;
  const { showDoubanRating } = displayConfig;

  const genres: string[] = readGenres(item.genres);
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
  const scope = scopeLabel(tvProg?.totalSeasons, item.doubanSeasons);
  const extra = showDoubanRating ? readDoubanSeasons(item.doubanSeasons).entries : [];
  const doubanVotesText = item.doubanVotes ? item.doubanVotes.toLocaleString("zh-CN") + " 人评价" : "";

  const hasDoubanRating =
    showDoubanRating && item.doubanRating != null && item.doubanRating > 0;
  const hasTmdbRating = item.voteAverage != null && item.voteAverage > 0;
  const metadata = [
    item.releaseDate || "未定档", getCountryName(item.originCountry),
    item.mediaType === "tv" ? "剧集" : "电影", ...genres,
  ].filter(Boolean).join(" · ");
  return (
    <>
      <section className="relative isolate overflow-hidden">
        {item.backdropPath && (
          <div className="absolute inset-0 -z-20 max-md:h-[390px]">
            <Image src={getImageUrl(item.backdropPath, "original")} quality={90} alt="" fill sizes="(max-width: 767px) 700px, 100vw"
              className="object-cover object-[58%_30%]" fetchPriority="high" loading="eager" />
          </div>
        )}
        <div className="cinema-detail-light pointer-events-none absolute inset-0 -z-10" />
        <div className="cinema-wrap pt-[5.25rem] pb-6 md:pt-28 md:pb-9">
          <BackToCatalog id={item.id} />
          <div className={`grid items-end gap-x-5 gap-y-5 md:gap-x-8 md:pt-20 lg:pt-28 ${item.posterPath ? "grid-cols-[82px_minmax(0,1fr)] md:grid-cols-[180px_minmax(0,1fr)] lg:grid-cols-[210px_minmax(0,1fr)]" : "grid-cols-1"} ${item.backdropPath ? "pt-36" : "pt-10"}`}>
            {item.posterPath && (
              <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5 shadow-2xl ring-1 ring-white/20 md:row-span-2 md:rounded-xl">
                <Image src={getImageUrl(item.posterPath, "w780")} quality={85} alt={item.title} sizes="(max-width: 767px) 82px, 210px" fill className="object-cover" loading="eager" />
              </div>
            )}
            <div className="min-w-0 text-white">
              <div className="mb-2.5 flex flex-wrap items-center gap-3 text-sm tabular-nums md:mb-4">
                <span className="rounded-full border border-white/25 bg-black/40 px-2.5 py-1 text-xs backdrop-blur-sm">{STATUS_LABELS[item.status]}</span>
                {hasTmdbRating && <span title={`TMDB ${item.voteAverage!.toFixed(3)}`} className="inline-flex items-center gap-1 font-semibold text-primary">
                  <Star size={14} fill="currentColor" />{item.voteAverage!.toFixed(1)}<span className="text-[10px]">TMDB</span>
                </span>}
                {hasDoubanRating && <span className="font-semibold text-[#78efa6]" title={doubanVotesText ?? undefined}>
                  豆瓣 {scope} {item.doubanRating!.toFixed(1)}
                </span>}
              </div>
              <h1 className="font-serif text-3xl leading-[1.2] font-bold tracking-[.04em] break-words drop-shadow-lg md:text-5xl lg:text-6xl">{item.title}</h1>
              {item.originalTitle && item.originalTitle !== item.title && (
                <p className="mt-2 text-sm text-white/70 md:text-base">{item.originalTitle}</p>
              )}
            </div>
            <div className="col-span-full max-w-[630px] space-y-4 self-start md:col-span-1">
              <p className="text-sm leading-relaxed text-white/70">{metadata}</p>
              {item.overview && <p className="text-sm leading-7 text-white/85 md:text-[15px]">{item.overview}</p>}
              {(item.playUrl || (showDoubanRating && item.doubanUrl)) && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {item.playUrl && (
                    <a href={item.playUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-black hover:bg-[#ffdd95]">
                      <Play className="size-4 fill-current" />立即播放
                    </a>
                  )}
                  {showDoubanRating && item.doubanUrl && (
                    <a href={item.doubanUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full border border-[#78efa6]/40 bg-[#4ade80]/10 px-5 text-sm font-medium text-[#78efa6] backdrop-blur-md hover:bg-[#4ade80]/20">
                      豆瓣主页<ExternalLink className="size-4" />
                    </a>
                  )}
                  {hasDoubanRating && doubanVotesText && <span className="text-xs text-white/60">{doubanVotesText}</span>}
                </div>
              )}
            </div>
          </div>
          <div className="mt-9 border-t border-white/15 pt-5 text-sm text-white/70">
            {tvProg && tvInfo ? (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span className="font-medium text-primary">
                    {tvInfo.isFullyWatched ? "已看完" : tvInfo.watchedEps ? `看到第 ${tvProg.currentSeason || 1} 季第 ${tvProg.currentEpisode || 0} 集` : "尚未开始"}
                  </span>
                  <span className="text-xs md:text-sm">
                    {tvProg.totalSeasons || 1} 季 · 已看 {tvInfo.watchedEps} / {tvInfo.totalEps || "待定"} 集
                    <span className="ml-3 text-primary">{watchPercent}%</span>
                  </span>
                </div>
                <div role="progressbar" aria-label="观看进度" aria-valuenow={watchPercent} className="h-1 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${watchPercent}%` }} />
                </div>
              </>
            ) : movieProg ? (
              <span className={movieProg.watched ? "text-primary" : ""}>{movieProg.watched ? "已观看完整影片" : "尚未观看"}</span>
            ) : "暂无观看进度记录"}
          </div>
        </div>
      </section>

      <div className="cinema-wrap grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 empty:hidden lg:col-span-8">
          {/* Creator Note card */}
          {item.notes && (
            <section className="rounded-[14px] border border-white/10 border-l-[3px] border-l-primary bg-white/[.035] p-6">
              <div className="mb-3 flex items-center gap-2">
                <MessageSquareQuote className="h-4 w-4 text-primary" />
                <h2 className="font-display text-lg font-semibold text-[#F5F2E9]">
                  观影笔记
                </h2>

              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#F5F2E9]/85">
                {item.notes}
              </p>
            </section>
          )}

          {/* Non-blocking streamed Cast Section */}
          <Suspense
            fallback={
              <div className="rounded-[14px] border border-white/10 bg-white/[.035] p-6">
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
        <div className="space-y-6 lg:col-span-4 lg:first-of-type:col-span-12 lg:[div:empty+&]:col-span-12">
          {extra.length > 0 && <section className="space-y-3 rounded-[14px] border border-white/10 bg-white/[.035] p-5">
            <h2 className="font-semibold">分季豆瓣评分</h2>
            {[...(item.doubanUrl ? [{ season: 1, url: item.doubanUrl, rating: item.doubanRating, votes: item.doubanVotes }] : []),
              ...extra].map(e => <a key={e.season} href={e.url} target="_blank" rel="noreferrer"
              className="flex items-center gap-3 border-t border-white/10 pt-3 text-sm hover:text-douban">
              第 {e.season} 季 <strong className="text-[#78efa6]">{e.rating?.toFixed(1) ?? "暂无评分"}</strong>
              <span className="ml-auto text-xs text-white/60" title={e.votes ? e.votes.toLocaleString("zh-CN") + " 人评价" : ""}>{formatDoubanVotes(e.votes)} ↗</span>
            </a>)}
          </section>}
          <section className="rounded-[14px] border border-white/10 bg-white/[.035] p-5">
            <div className="mb-3 flex items-center justify-between border-b border-[#2B3444] pb-2.5">
              <h2 className="font-display text-base font-semibold text-[#F5F2E9]">
                评分轨迹{showDoubanRating && scope && item.doubanUrl && <span className="ml-2 text-xs text-white/55">豆瓣 · {scope}</span>}
              </h2>

            </div>
            <RatingTrendChart data={showDoubanRating ? ratingHistoryData : ratingHistoryData.filter(row => row.source !== "douban")} currentRating={item.voteAverage} />
          </section>

          {/* Metadata & Tags */}
          <section className="space-y-4 rounded-[14px] border border-white/10 bg-white/[.035] p-5">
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
    </>
  );
}

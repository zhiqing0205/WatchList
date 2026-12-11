export const dynamic = "force-dynamic";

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
import { Button } from "@/components/ui/button";
import { Play, ArrowLeft, Star, ExternalLink } from "lucide-react";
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

  // Fetch cast from TMDB
  let cast: TmdbCastMember[] = [];
  try {
    const details = await getMediaDetails(
      item.mediaType as "movie" | "tv",
      item.tmdbId
    );
    cast = details.credits?.cast?.slice(0, 30) || [];
  } catch {
    // Silently fail - cast is optional
  }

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

  const doubanVotesText = formatDoubanVotes(item.doubanVotes);

  return (
    <div className="min-h-screen">
      {/* Night Blue Editorial Hero Band */}
      <section className="relative overflow-hidden border-b border-border bg-night-blue text-[#F3F0E8]">
        {item.backdropPath && (
          <div className="pointer-events-none absolute inset-0 opacity-25">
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
              "linear-gradient(180deg, rgba(23, 38, 46, 0.84) 0%, rgba(32, 57, 67, 0.90) 60%, rgba(23, 38, 46, 0.96) 100%)",
          }}
        />

        <div className="relative z-10 mx-auto max-w-[1440px] px-5 pt-5 pb-10 sm:px-8 lg:px-12 lg:pb-12">
          {/* Back button */}
          <div className="mb-6">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-xs text-[#F3F0E8]/85 transition-colors hover:bg-white/20 hover:text-[#FFFDF7]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回片单
            </Link>
          </div>

          <div className="flex flex-col gap-8 md:flex-row lg:gap-10">
            {/* Poster */}
            <div className="mx-auto w-52 flex-shrink-0 md:mx-0 md:w-64">
              <div className="relative aspect-[2/3] overflow-hidden rounded-[10px] border border-white/15 shadow-2xl">
                <Image
                  src={getImageUrl(item.posterPath)}
                  alt={item.title}
                  fill
                  className="object-cover"
                  priority
                />
              </div>
            </div>

            {/* Info + Synopsis */}
            <div className="flex min-w-0 flex-1 flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div>
                  <h1 className="font-serif text-[36px] leading-[1.04] tracking-tight text-[#FFFDF7] sm:text-[48px]">
                    {item.title}
                  </h1>
                  {item.originalTitle && item.originalTitle !== item.title && (
                    <p className="mt-1.5 text-base text-[#D7D2C5]/75">
                      {item.originalTitle}
                    </p>
                  )}
                </div>

                {/* Meta row */}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    className={`${STATUS_BADGE_COLORS[item.status as keyof typeof STATUS_BADGE_COLORS] || "bg-[#667178]"} rounded-[2px] border-0 px-2 py-0.5 text-xs text-[#FFFDF7]`}
                  >
                    {STATUS_LABELS[item.status as keyof typeof STATUS_LABELS] || item.status}
                  </Badge>
                  <span className="rounded-[2px] border border-white/20 bg-white/5 px-2 py-0.5 font-mono text-xs text-[#F3F0E8]">
                    {item.mediaType === "tv" ? "剧集" : "电影"}
                  </span>
                  <span className="font-mono text-xs text-[#D7D2C5]/80">
                    {item.releaseDate || "播出时间未定"}
                  </span>
                  {item.originCountry && (
                    <span className="font-mono text-xs text-[#D7D2C5]/80">
                      · {getCountryName(item.originCountry)}
                    </span>
                  )}
                  {genres.map((g) => (
                    <Badge
                      key={g}
                      variant="outline"
                      className="rounded-[2px] border-white/20 text-[11px] font-normal text-[#F3F0E8]/85"
                    >
                      {g}
                    </Badge>
                  ))}
                </div>

                {/* Dual Ratings (Douban + TMDB, personal rating intentionally hidden) */}
                {( (showDoubanRating && item.doubanRating != null && item.doubanRating > 0) ||
                   (item.voteAverage != null && item.voteAverage > 0) ) && (
                  <div className="flex flex-wrap items-stretch gap-3 pt-1">
                    {showDoubanRating && item.doubanRating != null && item.doubanRating > 0 && (
                      <div className="flex items-center gap-3 rounded-[10px] border border-[#4CAF72]/40 bg-[#10261A]/75 px-4 py-2.5">
                        <div>
                          <div className="text-[11px] font-medium text-[#7EE6A8]">
                            豆瓣评分
                          </div>
                          {doubanVotesText && (
                            <div className="font-mono text-[10px] text-[#D7D2C5]/70">
                              {doubanVotesText}
                            </div>
                          )}
                        </div>
                        <span className="font-mono text-2xl font-medium text-[#7EE6A8] tabular-nums">
                          {item.doubanRating.toFixed(1)}
                        </span>
                      </div>
                    )}

                    {item.voteAverage !== null &&
                      item.voteAverage !== undefined &&
                      item.voteAverage > 0 && (
                        <div className="flex items-center gap-3 rounded-[10px] border border-[#D49A3A]/40 bg-[#17262E]/75 px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <Star className="h-4 w-4 fill-[#D49A3A] text-[#D49A3A]" />
                            <span className="text-[11px] font-medium text-[#D7D2C5]/90">
                              TMDB 评分
                            </span>
                          </div>
                          <span className="font-mono text-2xl font-medium text-[#F0C368] tabular-nums">
                            {item.voteAverage.toFixed(1)}
                          </span>
                        </div>
                      )}
                  </div>
                )}

                {/* Progress */}
                {tvProg && (() => {
                  const info = computeTvWatchedInfo(tvProg);
                  return (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-2xl font-medium text-[#F0C368]">
                          S{String(tvProg.currentSeason).padStart(2, "0")}E
                          {String(tvProg.currentEpisode).padStart(2, "0")}
                        </span>
                        <span className="font-mono text-sm text-[#D7D2C5]/65">
                          / S{String(tvProg.currentSeason).padStart(2, "0")}E
                          {String(info.currentSeasonTotalEpisodes).padStart(2, "0")}
                        </span>
                        <span className="rounded-[2px] bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[#FFFDF7]">
                          {info.progressPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-[#C85F49] transition-all"
                          style={{ width: `${info.progressPercent}%` }}
                        />
                      </div>
                      <p className="font-mono text-xs text-[#D7D2C5]/70">
                        已看 {info.watchedEps} / {info.totalEps} 集 · 共{" "}
                        {tvProg.totalSeasons || (info.currentSeasonTotalEpisodes > 0 ? tvProg.totalSeasons : 1) || 1} 季
                      </p>
                    </div>
                  );
                })()}
                {movieProg && (
                  <div className="inline-flex items-center gap-2 rounded-[6px] border border-white/20 bg-white/5 px-3 py-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${movieProg.watched ? "bg-[#98A992]" : "bg-white/30"}`}
                    />
                    <span
                      className={`font-mono text-xs font-medium ${movieProg.watched ? "text-[#98A992]" : "text-[#D7D2C5]/70"}`}
                    >
                      {movieProg.watched ? "已观看" : "未观看"}
                    </span>
                  </div>
                )}

                {/* Synopsis */}
                {item.overview && (
                  <p className="max-w-3xl text-sm leading-relaxed text-[#F3F0E8]/85">
                    {item.overview}
                  </p>
                )}
              </div>

              {/* Actions */}
              {(item.playUrl || (showDoubanRating && item.doubanUrl)) && (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {item.playUrl && (
                    <Button
                      size="lg"
                      asChild
                      className="rounded-[6px] bg-[#C85F49] text-[#FFFDF7] hover:bg-[#b5533e]"
                    >
                      <a
                        href={item.playUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Play className="mr-2 h-4 w-4" />
                        立即播放
                      </a>
                    </Button>
                  )}
                  {showDoubanRating && item.doubanUrl && (
                    <Button
                      size="lg"
                      variant="outline"
                      asChild
                      className="rounded-[6px] border-[#4CAF72]/50 bg-[#10261A]/60 text-[#7EE6A8] hover:bg-[#10261A] hover:text-[#9CF0BE]"
                    >
                      <a
                        href={item.doubanUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="mr-2 h-4 w-4" />
                        豆瓣主页
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Lower Editorial Canvas Content */}
      <div className="mx-auto max-w-[1440px] space-y-10 px-5 py-10 sm:px-8 lg:px-12">
        {/* Rating trend */}
        <section className="rounded-[10px] border border-border bg-card p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between border-b border-border/70 pb-2.5">
            <h2 className="font-serif text-xl font-normal tracking-tight text-foreground">
              TMDB 评分趋势
            </h2>
            <span className="font-mono text-xs text-muted-foreground">
              历史记录
            </span>
          </div>
          <div className="max-w-xl">
            <RatingTrendChart data={ratingHistoryData} currentRating={item.voteAverage} />
          </div>
        </section>

        {/* Cast section */}
        <CastSection cast={cast} isLoggedIn={isLoggedIn} />

        {/* Notes + Tags */}
        {(item.notes || item.tags.length > 0) && (
          <section className="grid gap-8 md:grid-cols-3">
            {item.notes && (
              <div className="rounded-[10px] border border-border bg-card p-6 md:col-span-2">
                <h2 className="mb-3 border-b border-border/70 pb-2 font-serif text-xl font-normal text-foreground">
                  观影笔记
                </h2>
                <blockquote className="border-l-2 border-coral pl-4 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {item.notes}
                </blockquote>
              </div>
            )}
            {item.tags.length > 0 && (
              <div className="rounded-[10px] border border-border bg-card p-6">
                <h2 className="mb-3 border-b border-border/70 pb-2 font-serif text-xl font-normal text-foreground">
                  相关标签
                </h2>
                <div className="flex flex-wrap gap-2">
                  {item.tags.map((tag) => (
                    <Link key={tag.id} href={`/tags/${tag.slug}`}>
                      <Badge
                        variant="outline"
                        className="rounded-[2px] border-border bg-background/60 px-2.5 py-1 text-xs transition-colors hover:border-coral/60 hover:bg-mist"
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
        )}
      </div>
    </div>
  );
}

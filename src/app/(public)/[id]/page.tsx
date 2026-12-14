export const dynamic = "force-dynamic";

import { ResourceSearch } from "@/components/resource-search";
import { getMediaItem, publicRatingHistory, relatedLibrary } from "@/lib/catalog";
import { cache, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicDisplayConfig } from "@/app/admin/_actions/media";
import { getImageUrl, getCountryName, filmExtras, englishReviews } from "@/lib/tmdb";
import { readDoubanSeasons, scopeLabel } from "@/lib/douban-seasons";
import { extractDoubanId, loadPopularComments, formatDoubanVotes } from "@/lib/douban";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Play, Star, ExternalLink, MessageSquareQuote } from "lucide-react";
import { auth } from "@/lib/auth";
import { computeTvWatchedInfo, readGenres, readSeasons } from "@/lib/progress";
import { BackToCatalog } from "@/components/catalog-navigation";
import { STATUS_LABELS } from "@/lib/status";
import { CastSection } from "./_components/cast-section";
import { RatingTrendChart } from "@/components/rating-trend-chart";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { configValues } from "@/lib/activity";
import { displayBackdrop } from "@/lib/artwork";
import { tmdbComments } from "@/lib/reviews";
import { Audience } from "./_components/audience";
import { Episodes } from "./_components/episodes";
import { Stills } from "./_components/stills";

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

const getExtras = cache(async (type: "tv" | "movie", id: number) => filmExtras(type, id).catch(() => null));
type Film = { mediaType: "movie" | "tv"; tmdbId: number };
function stills(details: Awaited<ReturnType<typeof getExtras>>) {
  return [
    ...new Set(
      (details?.images?.backdrops ?? [])
        .filter((image) => image.width >= 700 && displayBackdrop(image.file_path))
        .map((image) => image.file_path),
    ),
  ].slice(0, 10);
}
async function AlternateBackdrop({ mediaType, tmdbId }: Film) {
  const path = stills(await getExtras(mediaType, tmdbId))[0];
  return path ? (
    <Image
      src={getImageUrl(path, "original")}
      quality={90}
      alt=""
      fill
      sizes="(max-width: 767px) 700px, 100vw"
      className="object-cover object-[58%_30%]"
      loading="eager"
    />
  ) : null;
}
async function CastSectionLoader({
  mediaType,
  tmdbId,
  isLoggedIn,
  title,
}: Film & { isLoggedIn: boolean; title: string }) {
  const details = await getExtras(mediaType, tmdbId);
  const cast = details?.credits?.cast?.slice(0, 30) ?? [];
  const images = stills(details);
  const creators = details?.created_by?.map((person) => person.name) || [];
  const directors =
    details?.credits?.crew?.filter((person) => person.job === "Director").map((person) => person.name) || [];
  const people = [...new Set([...directors, ...creators])].slice(0, 4);
  return (
    <>
      {(people.length > 0 || !!details?.runtime) && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 border-b border-white/10 pb-4 text-sm text-white/70">
          {!!people.length && (
            <span>
              <span className="mr-3 text-white/45">{directors.length ? "导演" : "主创"}</span>
              {people.join("、")}
            </span>
          )}
          {!!details?.runtime && (
            <span>
              <span className="mr-3 text-white/45">片长</span>
              {details.runtime} 分钟
            </span>
          )}
        </div>
      )}
      {images.length > 1 && <Stills paths={images} title={title} />}
      {cast.length > 0 && <CastSection cast={cast} isLoggedIn={isLoggedIn} />}
    </>
  );
}
const comments = unstable_cache(
  async (subject: string, type: "tv" | "movie") => {
    const config = await configValues(["douban_proxy_url"]);
    // Reject transient failures so a temporary outage cannot replace a good cache entry.
    return loadPopularComments(subject, type, config.douban_proxy_url);
  },
  ["film-short-reviews-v2"],
  { revalidate: 3600 },
);
async function Reviews({ mediaType, tmdbId, url, scope }: Film & { url: string | null; scope: string }) {
  const subject = url && extractDoubanId(url);
  const popular = subject ? await comments(subject, mediaType).catch(() => []) : [];
  if (popular.length) return <Audience reviews={popular} scope={scope} />;
  const details = await getExtras(mediaType, tmdbId);
  let excerpts = tmdbComments(details?.reviews?.results);
  if (details && !excerpts.length) {
    const english = await englishReviews(mediaType, tmdbId).catch(() => null);
    excerpts = tmdbComments(english?.results);
  }
  return excerpts.length ? <Audience reviews={excerpts} scope="" /> : null;
}

async function Related({
  id,
  genres,
  origin,
  type,
}: {
  id: number;
  genres: string[];
  origin: string | null;
  type: string;
}) {
  const rows = await relatedLibrary(id, genres, origin, type);
  if (!rows.length) return null;
  return (
    <section aria-label="片库相似作品" className="cinema-wrap mt-9 border-t border-white/10 pt-6">
      <h2 className="mb-5 text-lg font-semibold">片库里的相似作品</h2>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 md:gap-5">
        {rows.map((r) => (
          <Link key={r.id} href={"/" + r.id} prefetch={false} className="group min-w-0">
            <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-card">
              <Image
                src={getImageUrl(r.poster, "w500")}
                alt=""
                fill
                sizes="(max-width:640px) 30vw, 15vw"
                className="object-cover transition-transform group-hover:scale-105"
              />
            </div>
            <p className="mt-2 truncate text-sm group-hover:text-primary">{r.title}</p>
            <p className="text-xs text-muted-foreground">
              {[r.date?.slice(0, 4), r.mediaType === "tv" ? "剧集" : "电影"].filter(Boolean).join(" · ")}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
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
  const backdrop = displayBackdrop(item.backdropPath);
  const { showDoubanRating } = displayConfig;

  const genres: string[] = readGenres(item.genres);
  const tvProg =
    item.mediaType === "tv" && item.progress && "currentSeason" in item.progress ? item.progress : null;
  const movieProg =
    item.mediaType === "movie" && item.progress && "watched" in item.progress ? item.progress : null;

  const tvInfo = tvProg ? computeTvWatchedInfo(tvProg) : null;
  const availableSeasons = readSeasons(tvProg?.seasonDetails ?? null)
    .filter((s) => s.episode_count > 0)
    .map((s) => ({ number: s.season_number, count: s.episode_count, year: s.air_date?.slice(0, 4) || "" }));
  const watchPercent = item.mediaType === "movie" ? (movieProg?.watched ? 100 : 0) : tvInfo?.progressPercent || 0;
  const scope = scopeLabel(tvProg?.totalSeasons, item.doubanSeasons);
  const extra = showDoubanRating ? readDoubanSeasons(item.doubanSeasons).entries : [];
  const doubanVotesText = item.doubanVotes ? item.doubanVotes.toLocaleString("zh-CN") + " 人评价" : "";

  const hasDoubanRating = showDoubanRating && item.doubanRating != null && item.doubanRating > 0;
  const hasTmdbRating = item.voteAverage != null && item.voteAverage > 0;
  const metadata = [
    item.releaseDate || "未定档",
    getCountryName(item.originCountry),
    item.mediaType === "tv" ? "剧集" : "电影",
    ...genres,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-20 max-md:h-[390px]">
          {(backdrop || item.posterPath) && (
            <Image
              src={getImageUrl(backdrop || item.posterPath, backdrop ? "original" : "w780")}
              quality={90}
              alt=""
              fill
              sizes="(max-width: 767px) 700px, 100vw"
              className={backdrop ? "object-cover object-[58%_30%]" : "scale-110 object-cover opacity-50 blur-2xl"}
              fetchPriority="high"
              loading="eager"
            />
          )}
          {!backdrop && (
            <Suspense fallback={null}>
              <AlternateBackdrop mediaType={item.mediaType} tmdbId={item.tmdbId} />
            </Suspense>
          )}
        </div>
        <div className="cinema-detail-light pointer-events-none absolute inset-0 -z-10" />
        <div className="cinema-wrap pt-[5.25rem] pb-6 md:pt-28 md:pb-9">
          <BackToCatalog id={item.id} />
          <div className="review-space flex flex-col justify-center py-3">
            <Suspense fallback={null}>
              <Reviews
                mediaType={item.mediaType}
                tmdbId={item.tmdbId}
                url={showDoubanRating ? item.doubanUrl : null}
                scope={scope}
              />
            </Suspense>
          </div>
          <div
            className={`grid items-end gap-x-5 gap-y-5 md:gap-x-8 ${item.posterPath ? "grid-cols-[82px_minmax(0,1fr)] md:grid-cols-[180px_minmax(0,1fr)] lg:grid-cols-[210px_minmax(0,1fr)]" : "grid-cols-1"}`}
          >
            {item.posterPath && (
              <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5 shadow-2xl ring-1 ring-white/20 md:row-span-2 md:rounded-xl">
                <Image
                  src={getImageUrl(item.posterPath, "w780")}
                  quality={85}
                  alt={item.title}
                  sizes="(max-width: 767px) 82px, 210px"
                  fill
                  className="object-cover"
                  loading="eager"
                />
              </div>
            )}
            <div className="min-w-0 text-white">
              <div className="mb-2.5 flex flex-wrap items-center gap-3 text-sm tabular-nums md:mb-4">
                <span className="rounded-full border border-white/25 bg-black/40 px-2.5 py-1 text-xs backdrop-blur-sm">
                  {STATUS_LABELS[item.status]}
                </span>
                {hasTmdbRating && (
                  <span
                    title={`TMDB ${item.voteAverage!.toFixed(3)}`}
                    className="inline-flex items-center gap-1 font-semibold text-primary"
                  >
                    <Star size={14} fill="currentColor" />
                    {item.voteAverage!.toFixed(1)}
                    <span className="text-[10px]">TMDB</span>
                  </span>
                )}
                {hasDoubanRating && (
                  <span className="font-semibold text-douban" title={doubanVotesText ?? undefined}>
                    豆瓣 {scope} {item.doubanRating!.toFixed(1)}
                  </span>
                )}
              </div>
              <h1 className="font-serif text-3xl leading-[1.2] font-bold tracking-[.04em] break-words drop-shadow-lg md:text-5xl lg:text-6xl">
                {item.title}
              </h1>
              {item.originalTitle && item.originalTitle !== item.title && (
                <p className="mt-2 text-sm text-white/70 md:text-base">{item.originalTitle}</p>
              )}
            </div>
            <div className="col-span-full max-w-[630px] space-y-4 self-start md:col-span-1">
              <p className="text-sm leading-relaxed text-white/70">{metadata}</p>
              {item.overview && <p className="text-sm leading-7 text-white/85 md:text-[15px]">{item.overview}</p>}
              {(isLoggedIn || item.playUrl || (showDoubanRating && item.doubanUrl)) && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {item.playUrl && (
                    <a
                      href={item.playUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-black hover:bg-[#f3dfc2]"
                    >
                      <Play className="size-4 fill-current" />
                      立即播放
                    </a>
                  )}
                  {isLoggedIn && (
                    <ResourceSearch
                      cinema
                      title={item.title}
                      className="h-11 rounded-full border-white/25 bg-black/20 px-5 text-sm text-white hover:bg-white/10"
                    />
                  )}
                  {showDoubanRating && item.doubanUrl && (
                    <a
                      href={item.doubanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center gap-2 rounded-full border border-douban/40 bg-douban/10 px-5 text-sm font-medium text-douban backdrop-blur-md hover:bg-douban/20"
                    >
                      豆瓣主页
                      <ExternalLink className="size-4" />
                    </a>
                  )}
                  {hasDoubanRating && doubanVotesText && (
                    <span className="text-xs text-white/60">{doubanVotesText}</span>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="mt-9 border-t border-white/15 pt-5 text-sm text-white/70">
            {tvProg && tvInfo && (tvProg.currentEpisode ?? 0) > tvInfo.currentSeasonTotalEpisodes ? (
              <span className="font-medium text-primary">
                看到第 {tvProg.currentSeason || 1} 季第 {tvProg.currentEpisode} 集
              </span>
            ) : tvProg && tvInfo ? (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span className="font-medium text-primary">
                    {tvInfo.isFullyWatched
                      ? "已看完"
                      : tvInfo.watchedEps
                        ? `看到第 ${tvProg.currentSeason || 1} 季第 ${tvProg.currentEpisode || 0} 集`
                        : "尚未开始"}
                  </span>
                  <span className="text-xs md:text-sm">
                    {tvProg.totalSeasons || 1} 季 · 已看 {tvInfo.watchedEps} / {tvInfo.totalEps || "待定"} 集
                    <span className="ml-3 text-primary">{watchPercent}%</span>
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="观看进度"
                  aria-valuenow={watchPercent}
                  className="h-1 overflow-hidden rounded-full bg-white/15"
                >
                  <div className="h-full rounded-full bg-primary" style={{ width: `${watchPercent}%` }} />
                </div>
              </>
            ) : movieProg ? (
              <span className={movieProg.watched ? "text-primary" : ""}>
                {movieProg.watched ? "已观看完整影片" : "尚未观看"}
              </span>
            ) : (
              "暂无观看进度记录"
            )}
          </div>
        </div>
      </section>

      <div className="cinema-wrap grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 empty:hidden lg:col-span-8">
          {/* Creator Note card */}
          {item.notes && (
            <section className="rounded-[14px] border border-white/10 border-l-[3px] border-l-primary bg-white/[.035] p-6">
              <div className="mb-3 flex items-center gap-2">
                <MessageSquareQuote className="h-4 w-4 text-primary" />
                <h2 className="font-display text-lg font-semibold text-foreground">观影笔记</h2>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">{item.notes}</p>
            </section>
          )}

          {!!availableSeasons.length && tvProg && (
            <Episodes
              tmdbId={item.tmdbId}
              seasons={availableSeasons}
              current={tvProg.currentSeason || 1}
              episode={tvProg.currentEpisode || 0}
            />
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
              title={item.title}
              mediaType={item.mediaType as "movie" | "tv"}
              tmdbId={item.tmdbId}
              isLoggedIn={isLoggedIn}
            />
          </Suspense>
        </div>

        {/* Right sidebar */}
        <div className="space-y-6 lg:col-span-4 lg:first-of-type:col-span-12 lg:[div:empty+&]:col-span-12">
          {extra.length > 0 && (
            <section className="space-y-3 rounded-[14px] border border-white/10 bg-white/[.035] p-5">
              <h2 className="font-semibold">分季豆瓣评分</h2>
              {[
                ...(item.doubanUrl
                  ? [{ season: 1, url: item.doubanUrl, rating: item.doubanRating, votes: item.doubanVotes }]
                  : []),
                ...extra,
              ].map((e) => (
                <a
                  key={e.season}
                  href={e.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 border-t border-white/10 pt-3 text-sm hover:text-douban"
                >
                  第 {e.season} 季 <strong className="text-douban">{e.rating?.toFixed(1) ?? "暂无评分"}</strong>
                  <span
                    className="ml-auto text-xs text-white/60"
                    title={e.votes ? e.votes.toLocaleString("zh-CN") + " 人评价" : ""}
                  >
                    {formatDoubanVotes(e.votes)} ↗
                  </span>
                </a>
              ))}
            </section>
          )}
          <section className="rounded-[14px] border border-white/10 bg-white/[.035] p-5">
            <div className="mb-3 flex items-center justify-between border-b border-[#454239] pb-2.5">
              <h2 className="font-display text-base font-semibold text-foreground">
                评分轨迹
                {showDoubanRating && scope && item.doubanUrl && (
                  <span className="ml-2 text-xs text-white/55">豆瓣 · {scope}</span>
                )}
              </h2>
            </div>
            <RatingTrendChart
              data={
                showDoubanRating ? ratingHistoryData : ratingHistoryData.filter((row) => row.source !== "douban")
              }
              currentRating={item.voteAverage}
            />
          </section>

          {/* Metadata & Tags */}
          <section className="space-y-4 rounded-[14px] border border-white/10 bg-white/[.035] p-5">
            <h2 className="border-b border-[#454239] pb-2.5 font-display text-base font-semibold text-foreground">
              档案信息
            </h2>
            <dl className="space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">类型</dt>
                <dd className="text-foreground">{item.mediaType === "tv" ? "剧集" : "电影"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">首播/上映</dt>
                <dd className="text-foreground">{item.releaseDate || "未定"}</dd>
              </div>
              {item.originCountry && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">国家/地区</dt>
                  <dd className="text-foreground">{getCountryName(item.originCountry)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">TMDB ID</dt>
                <dd className="text-foreground">{item.tmdbId}</dd>
              </div>
              {showDoubanRating && item.doubanUrl && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">豆瓣条目</dt>
                  <dd>
                    <a
                      href={item.doubanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-douban hover:underline"
                    >
                      前往豆瓣
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            {item.tags.length > 0 && (
              <div className="border-t border-[#454239] pt-4">
                <h3 className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  关联标签
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <Link key={tag.id} href={`/tags/${tag.slug}`}>
                      <Badge
                        variant="outline"
                        className="rounded-full border-[#454239] bg-raised px-2.5 py-0.5 text-xs transition-colors hover:border-amber-accent/60"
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
      <Suspense fallback={null}>
        <Related id={item.id} genres={genres} origin={item.originCountry} type={item.mediaType} />
      </Suspense>
    </>
  );
}

export const dynamic = "force-dynamic";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  getMediaItemsWithProgress,
  getMediaItemsGroupedByStatus,
  getAllTags,
  getPublicDisplayConfig,
} from "@/app/admin/_actions/media";
import { FilterBar } from "@/components/filter-bar";
import { Pagination } from "@/components/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusSection } from "@/components/status-section";
import { SortButtons } from "@/components/sort-controls";
import { MediaGrid, type MediaCardItem } from "@/components/media-card";
import { STATUS_LABELS, STATUS_BADGE_COLORS, HOMEPAGE_STATUS_ORDER } from "@/lib/status";
import { getImageUrl, getCountryName } from "@/lib/tmdb";
import { computeTvWatchedInfo } from "@/lib/progress";
import { formatDoubanVotes } from "@/lib/douban";
import { Clapperboard, Star, ExternalLink, Play, ArrowRight, Flame } from "lucide-react";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickHeroAndRail(
  groups: { status: string; items: MediaCardItem[] }[],
  movieItems: MediaCardItem[]
): { spotlight: MediaCardItem | null; upNext: MediaCardItem[] } {
  const pool: MediaCardItem[] = [];
  const seen = new Set<number>();

  // Prioritize pinned items, then watching/airing/planned, then remaining
  const orderedAll: MediaCardItem[] = [];
  for (const g of groups) orderedAll.push(...g.items);
  orderedAll.push(...movieItems);

  const pinned = orderedAll.filter((i) => (i.sortOrder || 0) > 0);
  const priorityStatuses = ["watching", "airing", "planned", "upcoming", "completed"];

  for (const item of pinned) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      pool.push(item);
    }
  }
  for (const st of priorityStatuses) {
    for (const item of orderedAll) {
      if (item.status === st && !seen.has(item.id)) {
        seen.add(item.id);
        pool.push(item);
      }
    }
  }
  for (const item of orderedAll) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      pool.push(item);
    }
  }

  return {
    spotlight: pool[0] || null,
    upNext: pool.slice(1, 5),
  };
}

export default async function HomePage({ searchParams }: Props) {
  const params = await searchParams;
  const page = Number(params.page) || 1;
  const status = (params.status as string) || undefined;
  const mediaType = (params.type as string) || undefined;
  const search = (params.q as string) || undefined;
  const sort = (params.sort as string) || "date";
  const dir = (params.dir as string) || "desc";

  const [tags, displayConfig] = await Promise.all([
    getAllTags(),
    getPublicDisplayConfig(),
  ]);
  const { showDoubanRating } = displayConfig;

  const isFiltered = !!status || !!mediaType || !!search || page > 1;

  if (isFiltered) {
    const { items, totalPages } = await getMediaItemsWithProgress({
      status,
      mediaType,
      search,
      page,
      limit: 20,
      visibleOnly: true,
      sortField: sort,
      sortDir: dir,
    });

    const urlParams = new URLSearchParams();
    if (status) urlParams.set("status", status);
    if (mediaType) urlParams.set("type", mediaType);
    if (search) urlParams.set("q", search);
    if (sort !== "date") urlParams.set("sort", sort);
    if (dir !== "desc") urlParams.set("dir", dir);
    const baseUrl = `/${urlParams.toString() ? `?${urlParams.toString()}` : ""}`;

    return (
      <div className="mx-auto max-w-[1500px] px-4 py-7 sm:px-6 lg:px-10">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F2E9] sm:text-4xl">
            {search
              ? `检索「${search}」`
              : status
                ? STATUS_LABELS[status as keyof typeof STATUS_LABELS] || status
                : mediaType === "tv"
                  ? "剧集片库"
                  : mediaType === "movie"
                    ? "电影片库"
                    : "全部片单"}
          </h1>
          {search && (
            <span className="font-mono text-xs text-[#9AA5B6]">
              找到 {items.length === 0 ? "0" : totalPages > 1 ? `${totalPages} 页` : `${items.length}`} 个结果
            </span>
          )}
        </div>
        <Suspense fallback={<Skeleton className="h-20 w-full rounded-[14px]" />}>
          <FilterBar tags={tags} />
        </Suspense>
        <div className="mt-6">
          <div className="mb-5 flex justify-end">
            <Suspense fallback={null}>
              <SortButtons />
            </Suspense>
          </div>
          <MediaGrid items={items} showDoubanRating={showDoubanRating} />
        </div>
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          baseUrl={baseUrl}
        />
      </div>
    );
  }

  // Default: grouped by status
  const allStatuses = HOMEPAGE_STATUS_ORDER;
  const statusSorts: Record<string, { sortField?: string; sortDir?: string }> = {};
  for (const s of allStatuses) {
    const sf = params[`sort_${s}`] as string | undefined;
    const sd = params[`dir_${s}`] as string | undefined;
    if (sf || sd) {
      statusSorts[s] = { sortField: sf || "date", sortDir: sd || "desc" };
    }
  }

  const [groups, movieResult] = await Promise.all([
    getMediaItemsGroupedByStatus({
      mediaType: mediaType || "tv",
      visibleOnly: true,
      limit: 15,
      sortField: "date",
      sortDir: "desc",
      statusSorts,
    }),
    getMediaItemsWithProgress({
      mediaType: "movie",
      visibleOnly: true,
      limit: 15,
      sortField: "date",
      sortDir: "desc",
    }),
  ]);

  const movieItems = movieResult.items;
  const movieTotal = movieResult.total;
  const { spotlight, upNext } = pickHeroAndRail(groups, movieItems);

  const spotlightTvInfo =
    spotlight?.mediaType === "tv" && spotlight.tvProgress
      ? computeTvWatchedInfo(spotlight.tvProgress)
      : null;
  const spotlightPercent = spotlight
    ? spotlight.mediaType === "movie"
      ? spotlight.movieProgress?.watched
        ? 100
        : 0
      : spotlightTvInfo?.progressPercent || 0
    : 0;
  const spotlightGenres: string[] = spotlight?.genres
    ? JSON.parse(spotlight.genres)
    : [];

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      {/* Danmaku Cinema Stage + Up-Next Rail */}
      {spotlight && (
        <section className="mb-10 grid gap-5 lg:grid-cols-12">
          {/* Widescreen Hero Stage */}
          <div
            className={`relative flex min-h-[380px] flex-col justify-between overflow-hidden rounded-[18px] border border-[#2B3444] bg-[#141821] sm:min-h-[430px] ${
              upNext.length > 0 ? "lg:col-span-8" : "lg:col-span-12"
            }`}
          >
            {(spotlight.backdropPath || spotlight.posterPath) && (
              <Image
                src={getImageUrl(spotlight.backdropPath || spotlight.posterPath, "w1280")}
                alt={spotlight.title}
                fill
                className="object-cover opacity-55"
                priority
              />
            )}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(11,13,18,0.45) 0%, rgba(11,13,18,0.55) 42%, rgba(11,13,18,0.96) 100%)",
              }}
            />

            {/* Top stage bar + subtle danmaku-style floating metadata pills */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-5 sm:p-7">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2C14E] px-3 py-1 font-mono text-[11px] font-semibold text-[#0B0D12]">
                  <Flame className="h-3 w-3" />
                  {(spotlight.sortOrder || 0) > 0
                    ? "置顶精选"
                    : STATUS_LABELS[spotlight.status as keyof typeof STATUS_LABELS] || "精选"}
                </span>
                <span className="rounded-full border border-white/15 bg-[#0B0D12]/65 px-3 py-1 font-mono text-[11px] text-[#F5F2E9] backdrop-blur-md">
                  {spotlight.mediaType === "tv" ? "剧集" : "电影"}
                  {spotlight.releaseDate ? ` · ${spotlight.releaseDate.substring(0, 4)}` : ""}
                  {spotlight.originCountry ? ` · ${getCountryName(spotlight.originCountry)}` : ""}
                </span>
              </div>

              {spotlightGenres.length > 0 && (
                <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
                  {spotlightGenres.slice(0, 3).map((g, i) => (
                    <span
                      key={g}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] backdrop-blur-md ${
                        i === 0
                          ? "border-[#F27D62]/45 bg-[#0B0D12]/65 text-[#F27D62]"
                          : "border-white/15 bg-[#0B0D12]/55 text-[#F5F2E9]/85"
                      }`}
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom hero content */}
            <div className="relative z-10 space-y-4 p-5 pt-10 sm:p-7">
              <div>
                <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2E9] sm:text-5xl">
                  {spotlight.title}
                </h1>
                {spotlight.originalTitle && spotlight.originalTitle !== spotlight.title && (
                  <p className="mt-1 font-mono text-xs text-[#9AA5B6]">
                    {spotlight.originalTitle}
                  </p>
                )}
              </div>

              {/* Dual Ratings (Douban + TMDB, personal rating hidden) + Progress */}
              <div className="flex flex-wrap items-center gap-2.5">
                {showDoubanRating &&
                  spotlight.doubanRating != null &&
                  spotlight.doubanRating > 0 && (
                    <div className="inline-flex items-center gap-2 rounded-full border border-[#4ADE80]/40 bg-[#0B0D12]/80 px-3 py-1 backdrop-blur-sm">
                      <span className="text-xs font-medium text-[#4ADE80]">豆瓣</span>
                      <span className="font-mono text-sm font-semibold text-[#4ADE80] num">
                        {spotlight.doubanRating.toFixed(1)}
                      </span>
                      {formatDoubanVotes(spotlight.doubanVotes) && (
                        <span className="hidden font-mono text-[10px] text-[#9AA5B6] sm:inline">
                          {formatDoubanVotes(spotlight.doubanVotes)}
                        </span>
                      )}
                    </div>
                  )}
                {spotlight.voteAverage != null && spotlight.voteAverage > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F2C14E]/40 bg-[#0B0D12]/80 px-3 py-1 backdrop-blur-sm">
                    <Star className="h-3.5 w-3.5 fill-[#F2C14E] text-[#F2C14E]" />
                    <span className="text-xs text-[#9AA5B6]">TMDB</span>
                    <span className="font-mono text-sm font-semibold text-[#F2C14E] num">
                      {spotlight.voteAverage.toFixed(1)}
                    </span>
                  </div>
                )}
                {spotlightTvInfo &&
                  spotlight.tvProgress &&
                  (spotlight.tvProgress.currentEpisode || 0) > 0 && (
                    <span className="rounded-full border border-[#F27D62]/40 bg-[#F27D62]/15 px-3 py-1 font-mono text-xs font-medium text-[#F27D62]">
                      看到 S{String(spotlight.tvProgress.currentSeason).padStart(2, "0")}E
                      {String(spotlight.tvProgress.currentEpisode).padStart(2, "0")} ·{" "}
                      {spotlightTvInfo.progressPercent}%
                    </span>
                  )}
              </div>

              {spotlight.overview && (
                <p className="max-w-2xl line-clamp-2 text-sm leading-relaxed text-[#9AA5B6]">
                  {spotlight.overview}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={`/${spotlight.id}`}
                  className="inline-flex items-center gap-2 rounded-[10px] bg-[#F2C14E] px-4 py-2.5 text-sm font-semibold text-[#0B0D12] transition-colors hover:bg-[#e5b543]"
                >
                  查看详情
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {spotlight.playUrl && (
                  <a
                    href={spotlight.playUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#2B3444] bg-[#1B2230]/90 px-4 py-2.5 text-sm font-medium text-[#F5F2E9] transition-colors hover:border-[#F2C14E]/60"
                  >
                    <Play className="h-4 w-4 fill-[#F2C14E] text-[#F2C14E]" />
                    立即播放
                  </a>
                )}
                {showDoubanRating && spotlight.doubanUrl && (
                  <a
                    href={spotlight.doubanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#4ADE80]/35 bg-[#4ADE80]/10 px-4 py-2.5 text-sm font-medium text-[#4ADE80] transition-colors hover:bg-[#4ADE80]/20"
                  >
                    <ExternalLink className="h-4 w-4" />
                    豆瓣主页
                  </a>
                )}
              </div>
            </div>

            {/* Bottom Cinema Timeline Progress Strip */}
            <div className="relative z-10 h-[3px] w-full bg-[#2B3444]">
              <div
                className="h-full bg-[#F2C14E] shadow-[0_0_10px_rgba(242,193,78,0.85)]"
                style={{ width: `${Math.max(spotlightPercent, 4)}%` }}
              />
            </div>
          </div>

          {/* Right Up-Next Rail */}
          {upNext.length > 0 && (
            <div className="flex flex-col rounded-[18px] border border-[#2B3444] bg-[#141821] p-4 sm:p-5 lg:col-span-4">
              <div className="mb-3 flex items-center justify-between border-b border-[#2B3444] pb-3">
                <h2 className="font-display text-base font-semibold text-[#F5F2E9]">
                  近期焦点
                </h2>
                <span className="rounded-full bg-[#1B2230] px-2.5 py-0.5 font-mono text-[11px] text-[#9AA5B6]">
                  UP NEXT
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-2">
                {upNext.map((item) => {
                  const hasDouban =
                    showDoubanRating && item.doubanRating != null && item.doubanRating > 0;
                  const hasTmdb = item.voteAverage != null && item.voteAverage > 0;
                  return (
                    <Link
                      key={item.id}
                      href={`/${item.id}`}
                      className="group flex items-center gap-3 rounded-[12px] border border-transparent p-2 transition-colors hover:border-[#2B3444] hover:bg-[#1B2230]"
                    >
                      <div className="relative h-16 w-11 shrink-0 overflow-hidden rounded-[8px] border border-[#2B3444] bg-[#1B2230]">
                        <Image
                          src={getImageUrl(item.posterPath, "w185")}
                          alt={item.title}
                          fill
                          className="object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0 text-[9px] font-semibold ${
                              STATUS_BADGE_COLORS[item.status as keyof typeof STATUS_BADGE_COLORS]
                            }`}
                          >
                            {STATUS_LABELS[item.status as keyof typeof STATUS_LABELS]}
                          </span>
                          <p className="truncate font-display text-sm font-semibold text-[#F5F2E9] transition-colors group-hover:text-[#F2C14E]">
                            {item.title}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#9AA5B6] num">
                          <span>
                            {item.mediaType === "tv" ? "剧集" : "电影"}
                            {item.releaseDate ? ` · ${item.releaseDate.substring(0, 4)}` : ""}
                          </span>
                          {hasDouban && (
                            <span className="text-[#4ADE80]">
                              豆 {item.doubanRating!.toFixed(1)}
                            </span>
                          )}
                          {hasTmdb && (
                            <span className="text-[#F2C14E]">
                              ★ {item.voteAverage!.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      <Suspense fallback={<Skeleton className="h-20 w-full rounded-[14px]" />}>
        <FilterBar tags={tags} hideStatus />
      </Suspense>

      {groups.length === 0 && movieItems.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-[18px] border border-dashed border-[#2B3444] bg-[#141821]/60 py-20 text-[#9AA5B6]">
          <p className="font-display text-lg font-semibold text-[#F5F2E9]">暂无影视内容</p>
          <p className="mt-1 text-sm">稍后再来看看吧</p>
        </div>
      ) : (
        <div className="mt-10 space-y-12">
          {groups.map((group) => (
            <div key={group.status} className="space-y-12">
              <StatusSection
                status={group.status}
                label={STATUS_LABELS[group.status as keyof typeof STATUS_LABELS] || group.status}
                items={group.items}
                total={group.total}
                showDoubanRating={showDoubanRating}
              />
              {group.status === "planned" && movieItems.length > 0 && (
                <section>
                  <div className="mb-5 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#2B3444] bg-[#141821]">
                        <Clapperboard className="h-4 w-4 text-[#F27D62]" />
                      </span>
                      <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2E9]">
                        电影
                      </h2>
                      <span className="rounded-full border border-[#2B3444] bg-[#1B2230] px-2.5 py-0.5 font-mono text-xs text-[#F2C14E] tabular-nums">
                        {movieTotal}
                      </span>
                    </div>
                  </div>
                  <MediaGrid
                    items={movieItems}
                    maxRows={3}
                    overflowHref="/?type=movie"
                    overflowTotal={movieTotal}
                    showDoubanRating={showDoubanRating}
                  />
                </section>
              )}
            </div>
          ))}
          {movieItems.length > 0 &&
            !groups.some((g) => g.status === "planned") && (
              <section>
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#2B3444] bg-[#141821]">
                      <Clapperboard className="h-4 w-4 text-[#F27D62]" />
                    </span>
                    <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2E9]">
                      电影
                    </h2>
                    <span className="rounded-full border border-[#2B3444] bg-[#1B2230] px-2.5 py-0.5 font-mono text-xs text-[#F2C14E] tabular-nums">
                      {movieTotal}
                    </span>
                  </div>
                </div>
                <MediaGrid
                  items={movieItems}
                  maxRows={3}
                  overflowHref="/?type=movie"
                  overflowTotal={movieTotal}
                  showDoubanRating={showDoubanRating}
                />
              </section>
            )}
        </div>
      )}
    </div>
  );
}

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
import { STATUS_LABELS, HOMEPAGE_STATUS_ORDER } from "@/lib/status";
import { getImageUrl, getCountryName } from "@/lib/tmdb";
import { computeTvWatchedInfo } from "@/lib/progress";
import { formatDoubanVotes } from "@/lib/douban";
import { Clapperboard, Star, ExternalLink, Play, ArrowRight } from "lucide-react";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickSpotlightItem(
  groups: { status: string; items: MediaCardItem[] }[],
  movieItems: MediaCardItem[]
): MediaCardItem | null {
  const allCandidates: MediaCardItem[] = [];
  for (const g of groups) {
    allCandidates.push(...g.items);
  }
  allCandidates.push(...movieItems);
  if (allCandidates.length === 0) return null;

  const pinned = allCandidates.find((i) => (i.sortOrder || 0) > 0);
  if (pinned) return pinned;

  const priorityOrder = ["watching", "airing", "planned", "completed"];
  for (const st of priorityOrder) {
    const match = allCandidates.find((i) => i.status === st);
    if (match) return match;
  }
  return allCandidates[0];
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

  // If filters are applied, show flat paginated view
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
      <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
        <div className="mb-6">
          <h1 className="font-serif text-[38px] leading-none tracking-tight sm:text-[48px]">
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
        </div>
        <Suspense fallback={<Skeleton className="h-20 w-full" />}>
          <FilterBar tags={tags} />
        </Suspense>
        {search && (
          <p className="mt-4 font-mono text-xs text-muted-foreground">
            搜索「{search}」找到{" "}
            {items.length === 0 ? "0" : totalPages > 1 ? `${totalPages} 页` : `${items.length}`} 个结果
          </p>
        )}
        <div className="mt-6">
          <div className="mb-4 flex justify-end border-b border-border pb-3">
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
    // Status groups show only TV shows to avoid movies being drowned
    getMediaItemsGroupedByStatus({
      mediaType: mediaType || "tv",
      visibleOnly: true,
      limit: 15,
      sortField: "date",
      sortDir: "desc",
      statusSorts,
    }),
    // Movies get their own dedicated section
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
  const spotlight = pickSpotlightItem(groups, movieItems);

  const spotlightTvInfo =
    spotlight?.mediaType === "tv" && spotlight.tvProgress
      ? computeTvWatchedInfo(spotlight.tvProgress)
      : null;

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
      {/* Night Blue Featured Spotlight Composition */}
      {spotlight && (
        <section className="relative mb-10 overflow-hidden rounded-2xl border border-border bg-night-blue text-[#F3F0E8]">
          {spotlight.backdropPath && (
            <div className="pointer-events-none absolute inset-0 opacity-20">
              <Image
                src={getImageUrl(spotlight.backdropPath, "w1280")}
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
                "linear-gradient(105deg, rgba(23, 38, 46, 0.96) 0%, rgba(32, 57, 67, 0.90) 58%, rgba(23, 38, 46, 0.94) 100%)",
            }}
          />

          <div className="relative z-10 grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_220px] lg:gap-10 lg:p-10">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-[2px] bg-[#C85F49] px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-widest text-[#FFFDF7]">
                  {(spotlight.sortOrder || 0) > 0
                    ? "置顶精选"
                    : STATUS_LABELS[spotlight.status as keyof typeof STATUS_LABELS] || "精选"}
                </span>
                <span className="font-mono text-xs text-[#D7D2C5]/80">
                  {spotlight.mediaType === "tv" ? "剧集" : "电影"}
                  {spotlight.releaseDate ? ` · ${spotlight.releaseDate.substring(0, 4)}` : ""}
                  {spotlight.originCountry ? ` · ${getCountryName(spotlight.originCountry)}` : ""}
                </span>
              </div>

              <div>
                <h1 className="font-serif text-[36px] leading-[1.02] tracking-tight text-[#FFFDF7] sm:text-[48px] lg:text-[56px]">
                  {spotlight.title}
                </h1>
                {spotlight.originalTitle && spotlight.originalTitle !== spotlight.title && (
                  <p className="mt-1.5 font-mono text-xs text-[#D7D2C5]/70">
                    {spotlight.originalTitle}
                  </p>
                )}
              </div>

              {/* Dual Rating Display (Douban + TMDB, no personal rating) */}
              <div className="flex flex-wrap items-center gap-3">
                {showDoubanRating && spotlight.doubanRating != null && spotlight.doubanRating > 0 && (
                  <div className="inline-flex items-center gap-2 rounded-[6px] border border-[#4CAF72]/40 bg-[#10261A]/75 px-3 py-1.5">
                    <span className="text-xs font-medium text-[#7EE6A8]">豆瓣评分</span>
                    <span className="font-mono text-base font-medium text-[#7EE6A8] tabular-nums">
                      {spotlight.doubanRating.toFixed(1)}
                    </span>
                    {formatDoubanVotes(spotlight.doubanVotes) && (
                      <span className="font-mono text-[11px] text-[#D7D2C5]/70">
                        {formatDoubanVotes(spotlight.doubanVotes)}
                      </span>
                    )}
                  </div>
                )}
                {spotlight.voteAverage != null && spotlight.voteAverage > 0 && (
                  <div className="inline-flex items-center gap-2 rounded-[6px] border border-[#D49A3A]/40 bg-[#17262E]/75 px-3 py-1.5">
                    <Star className="h-3.5 w-3.5 fill-[#D49A3A] text-[#D49A3A]" />
                    <span className="text-xs text-[#D7D2C5]/80">TMDB</span>
                    <span className="font-mono text-base font-medium text-[#F0C368] tabular-nums">
                      {spotlight.voteAverage.toFixed(1)}
                    </span>
                  </div>
                )}
                {spotlightTvInfo && spotlight.tvProgress && (spotlight.tvProgress.currentEpisode || 0) > 0 && (
                  <div className="inline-flex items-center gap-2 rounded-[6px] border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-[#F3F0E8]">
                    <span>
                      看到 S{String(spotlight.tvProgress.currentSeason).padStart(2, "0")}E
                      {String(spotlight.tvProgress.currentEpisode).padStart(2, "0")}
                    </span>
                    <span className="text-[#E0AC52]">{spotlightTvInfo.progressPercent}%</span>
                  </div>
                )}
              </div>

              {spotlight.overview && (
                <p className="max-w-2xl line-clamp-3 text-sm leading-relaxed text-[#D7D2C5]/85">
                  {spotlight.overview}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={`/${spotlight.id}`}
                  className="inline-flex items-center gap-2 rounded-[6px] bg-[#C85F49] px-4 py-2 text-sm font-medium text-[#FFFDF7] transition-colors hover:bg-[#b5533e]"
                >
                  查看详情
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {spotlight.playUrl && (
                  <a
                    href={spotlight.playUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-[#FFFDF7] transition-colors hover:bg-white/20"
                  >
                    <Play className="h-4 w-4" />
                    播放
                  </a>
                )}
                {showDoubanRating && spotlight.doubanUrl && (
                  <a
                    href={spotlight.doubanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#4CAF72]/45 bg-[#10261A]/60 px-4 py-2 text-sm font-medium text-[#7EE6A8] transition-colors hover:bg-[#10261A]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    豆瓣主页
                  </a>
                )}
              </div>
            </div>

            <Link
              href={`/${spotlight.id}`}
              className="mx-auto hidden aspect-[2/3] w-48 overflow-hidden rounded-[10px] border border-white/15 shadow-2xl transition-transform duration-200 hover:-translate-y-1 sm:block lg:w-full"
            >
              <Image
                src={getImageUrl(spotlight.posterPath)}
                alt={spotlight.title}
                width={260}
                height={390}
                className="h-full w-full object-cover"
                priority
              />
            </Link>
          </div>
        </section>
      )}

      <Suspense fallback={<Skeleton className="h-20 w-full" />}>
        <FilterBar tags={tags} hideStatus />
      </Suspense>

      {groups.length === 0 && movieItems.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-card/50 py-20 text-muted-foreground">
          <p className="font-serif text-xl text-foreground">暂无影视内容</p>
          <p className="mt-1 text-sm">稍后再来看看吧</p>
        </div>
      ) : (
        <div className="mt-10 space-y-14">
          {/* Status groups with movie section inserted after "想看" */}
          {groups.map((group) => (
            <div key={group.status} className="space-y-14">
              <StatusSection
                status={group.status}
                label={STATUS_LABELS[group.status as keyof typeof STATUS_LABELS] || group.status}
                items={group.items}
                total={group.total}
                showDoubanRating={showDoubanRating}
              />
              {/* Movie section right after 想看 (planned) */}
              {group.status === "planned" && movieItems.length > 0 && (
                <section>
                  <div className="mb-5 flex items-center justify-between border-b border-border pb-3">
                    <div className="flex items-baseline gap-2.5">
                      <span className="inline-flex items-center translate-y-0.5">
                        <Clapperboard className="h-4 w-4 text-coral" />
                      </span>
                      <h2 className="font-serif text-2xl font-normal tracking-tight sm:text-[28px]">
                        电影
                      </h2>
                      <span className="rounded-[2px] border border-border bg-card px-1.5 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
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
          {/* Fallback: if no "planned" group exists, show movies at the end */}
          {movieItems.length > 0 &&
            !groups.some((g) => g.status === "planned") && (
              <section>
                <div className="mb-5 flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-baseline gap-2.5">
                    <span className="inline-flex items-center translate-y-0.5">
                      <Clapperboard className="h-4 w-4 text-coral" />
                    </span>
                    <h2 className="font-serif text-2xl font-normal tracking-tight sm:text-[28px]">
                      电影
                    </h2>
                    <span className="rounded-[2px] border border-border bg-card px-1.5 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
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

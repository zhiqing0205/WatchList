export const dynamic = "force-dynamic";

import { Suspense } from "react";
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
import { HeroStageCarousel } from "@/components/hero-stage-carousel";
import { STATUS_LABELS, HOMEPAGE_STATUS_ORDER } from "@/lib/status";
import { Clapperboard } from "lucide-react";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickHeroItems(
  groups: { status: string; items: MediaCardItem[] }[],
  movieItems: MediaCardItem[]
): MediaCardItem[] {
  const pool: MediaCardItem[] = [];
  const seen = new Set<number>();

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

  return pool.slice(0, 5);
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
  const heroItems = pickHeroItems(groups, movieItems);

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      {/* Auto-rotating Danmaku Cinema Hero Carousel */}
      <HeroStageCarousel items={heroItems} showDoubanRating={showDoubanRating} />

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

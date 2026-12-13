import Link from "next/link";
import { FilterBar } from "@/components/filter-bar";
import { Pagination } from "@/components/pagination";
import { StatusSection } from "@/components/status-section";
import { SortButtons } from "@/components/sort-controls";
import { MediaGrid } from "@/components/media-card";
import { HeroStageCarousel } from "@/components/hero-stage-carousel";
import { STATUS_LABELS, HOMEPAGE_STATUS_ORDER, type StatusValue } from "@/lib/status";
import { getHomeCatalog, getCatalog, type CatalogCard, type CatalogSort } from "@/lib/catalog";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function pickHeroItems(shelves: {items: CatalogCard[]}[]) {
  const all = shelves.flatMap(group => group.items);
  const priority = ["watching", "airing", "planned", "upcoming", "completed", "on_hold", "dropped"];
  return all.filter(item => item.backdropPath || item.posterPath)
    .sort((a, b) => (b.sortOrder ?? 0) - (a.sortOrder ?? 0)
      || Number(!!b.backdropPath) - Number(!!a.backdropPath)
      || priority.indexOf(a.status) - priority.indexOf(b.status)
      || (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""))
    .slice(0, 5);
}

export default async function HomePage({ searchParams }: Props) {
  const params = await searchParams;
  const param = (key: string) => typeof params[key] === "string" ? params[key] : "";
  const page = Math.min(100000, Math.max(1, Math.floor(Number(param("page"))) || 1));
  const status = param("status");
  const mediaType = param("type");
  const search = param("q").trim();
  const field = param("sort");
  const dir = param("dir");

  if (status || mediaType || search || param("all") || page > 1) {
    const { items, total, totalPages, tags, showDoubanRating } = await getCatalog({
      page, status, mediaType, search, field, dir,
    });
    const query = new URLSearchParams();
    for (const key of ["status", "type", "q", "sort", "dir", "all"]) {
      if (param(key)) query.set(key, param(key));
    }
    const title = search ? `搜索「${search}」` : STATUS_LABELS[status as StatusValue] ||
      (mediaType === "tv" ? "剧集" : mediaType === "movie" ? "电影" : "全部片单");
    return (
      <div className="cinema-wrap pt-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-4">
            <h1 className="line-clamp-2 text-3xl font-semibold break-all">{title}</h1>
            <span className="shrink-0 text-sm text-white/55">{total} 部</span>
          </div>
          <SortButtons />
        </div>
        <FilterBar tags={tags} />
        <MediaGrid items={items} showDoubanRating={showDoubanRating} />
        {items.length === 0 && <div className="py-24 text-center text-white/60">
          暂无匹配的影视，<Link href="/?all=1" className="text-primary">查看全部</Link>
        </div>}
        <Pagination currentPage={page} totalPages={totalPages} baseUrl={query.size ? `/?${query}` : "/"} />
      </div>
    );
  }

  const sorts: Record<string, CatalogSort> = {};
  for (const key of [...HOMEPAGE_STATUS_ORDER, "movie"]) {
    const field = param(`sort_${key}`);
    if (field) sorts[key] = { field, dir: param(`dir_${key}`) };
  }
  const { shelves, tags, showDoubanRating } = await getHomeCatalog(sorts);
  const heroItems = pickHeroItems(shelves);
  return (
    <>
      {heroItems.length > 0 && <HeroStageCarousel items={heroItems} showDoubanRating={showDoubanRating} />}
      <div className={`cinema-wrap space-y-10 md:space-y-12 ${heroItems.length ? "pt-5 md:pt-4" : "pt-32"}`}>
        {shelves.length === 0 && <p className="py-28 text-center text-white/65">暂无影视内容</p>}
        {shelves.map((group, i) => (
          <StatusSection key={group.status} {...group} showDoubanRating={showDoubanRating}
            tags={i === 0 ? tags : undefined} sort={sorts[group.status]} />
        ))}
      </div>
    </>
  );
}

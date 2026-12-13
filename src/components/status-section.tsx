import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { MediaGrid } from "@/components/media-card";
import { SortButtons } from "@/components/sort-controls";
import { TagMenu } from "@/components/filter-bar";
import { STATUS_LABELS, type StatusValue } from "@/lib/status";
import type { CatalogCard, CatalogSort } from "@/lib/catalog";
import type { Tag } from "@/db/schema";

export function StatusSection({ status, items, total, showDoubanRating, tags, sort }: {
  status: string;
  items: CatalogCard[];
  total: number;
  showDoubanRating: boolean;
  tags?: Tag[];
  sort?: CatalogSort;
}) {
  const movie = status === "movie";
  const label = movie ? "电影" : STATUS_LABELS[status as StatusValue];
  const query = new URLSearchParams({ type: movie ? "movie" : "tv" });
  if (!movie) query.set("status", status);
  if (sort?.field) query.set("sort", sort.field);
  if (sort?.dir) query.set("dir", sort.dir);

  return (
    <section aria-label={label} className="cinema-shelf scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-3 md:mb-5">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[1.35rem] font-semibold tracking-wider text-white md:text-[1.65rem]">{label}</h2>
          <span className="font-mono text-xs text-white/55 tabular-nums md:text-sm">{total} 部</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-white/60 sm:gap-6 sm:text-sm">
          {tags && <TagMenu tags={tags} />}
          <SortButtons statusKey={status} />
          <Link href={`/?${query}`} className="inline-flex items-center gap-1 hover:text-primary" aria-label={`查看全部${label}`}>
            全部 <ChevronRight size={14} />
          </Link>
        </div>
      </div>
      <MediaGrid items={items} shelf deferred={!tags} wide={status === "airing" || total <= 3} showDoubanRating={showDoubanRating} />
    </section>
  );
}

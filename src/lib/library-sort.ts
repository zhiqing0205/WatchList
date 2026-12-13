import { doubanState } from "@/lib/douban-rating";
import type { LibraryIndex, LibraryRow } from "@/lib/catalog";
import { computeTvWatchedInfo } from "@/lib/progress";

export const LIBRARY_SORTS = {
  updated: "修改时间",
  created: "添加时间",
  date: "播出时间",
  title: "片名",
  rating: "我的评分",
  tmdb: "TMDB 评分",
  douban: "豆瓣评分",
  episodes: "总集数",
  progress: "观看进度",
} as const;

export type SortKey = keyof typeof LIBRARY_SORTS;
export function sortKey(value: string | null): SortKey {
  return value && Object.hasOwn(LIBRARY_SORTS, value) ? value as SortKey : "updated";
}

function sortValue(row: LibraryRow, sort: SortKey) {
  switch (sort) {
    case "title": return row.title;
    case "created": return row.createdAt;
    case "date": return row.releaseDate || null;
    case "rating": return row.rating;
    case "tmdb": return row.voteAverage || null;
    case "douban": return row.doubanRating || null;
    case "episodes": return row.tvProgress ? computeTvWatchedInfo(row.tvProgress).totalEps || null : null;
    case "progress": return row.tvProgress ? computeTvWatchedInfo(row.tvProgress).progressPercent : row.movieProgress?.watched ? 100 : 0;
    default: return row.updatedAt;
  }
}

const byName = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });

export function filterLibrary({ rows, tags }: LibraryIndex, params: URLSearchParams) {
  const key = sortKey(params.get("sort"));
  const direction = params.get("dir") === "asc" ? 1 : -1;
  const status = params.get("status");
  const type = params.get("type");
  const search = params.get("search")?.trim().toLowerCase();
  const genre = params.get("genre");
  const tag = params.get("tag");
  const tagId = tags.find(t => t.name === tag)?.id;
  const douban = params.get("douban");

  return rows
    .filter(row => (!type || row.mediaType === type)
      && (!status || row.status === status)
      && (!search || row.title.toLowerCase().includes(search) || row.originalTitle?.toLowerCase().includes(search))
      && (!genre || row.genres?.includes(genre))
      && (!tag || (tagId !== undefined && row.tagIds.includes(tagId)))
      && (!douban || (douban === "incomplete" ? ["pending", "partial"].includes(doubanState(row)) : doubanState(row) === douban)))
    .map(row => ({ row, value: sortValue(row, key) }))
    .sort(({ row: a, value: av }, { row: b, value: bv }) => {
      // Pinned items stay together, unrated/undated items always come last.
      const pinned = (b.sortOrder ?? 0) - (a.sortOrder ?? 0);
      if (pinned) return pinned;
      if (av == null || bv == null) return Number(av == null) - Number(bv == null) || b.id - a.id;
      const result = typeof av === "string" && typeof bv === "string" ? byName.compare(av, bv) : Number(av) - Number(bv);
      return direction * result || (key === "created" ? direction : -1) * (a.id - b.id);
    })
    .map(({ row }) => row);
}

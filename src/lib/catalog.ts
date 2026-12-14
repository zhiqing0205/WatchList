import { displayBackdrop } from "./artwork";
import { scopeLabel } from "./douban-seasons";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { and, asc, desc, eq, like, or, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems as media, tvProgress as tv, movieProgress as movie, ratingHistory, tags, mediaTags, siteConfig } from "@/db/schema";
import { HOMEPAGE_STATUS_ORDER, type StatusValue } from "@/lib/status";
import { computeTvWatchedInfo, readSeasons } from "@/lib/progress";

export const CATALOG_TAG = "public-catalog";

const baseFields = {
  id: media.id,
  title: media.title,
  mediaType: media.mediaType,
  posterPath: media.posterPath,
  releaseDate: media.releaseDate,
  genres: media.genres,
  status: media.status,
  sortOrder: media.sortOrder,
  voteAverage: media.voteAverage,
  doubanUrl: media.doubanUrl,
  doubanRating: media.doubanRating,
  doubanVotes: media.doubanVotes,
  doubanSeasons: media.doubanSeasons,
  tvProgress: {
    currentSeason: tv.currentSeason,
    currentEpisode: tv.currentEpisode,
    totalSeasons: tv.totalSeasons,
    seasonDetails: tv.seasonDetails,
  },
};

// Keep private notes and long synopses off the admin list. Everything needed
// to sort, search or change progress is in the index, even on a slow link.
export async function getLibraryIndex() {
  await ensureMigrated();
  const [rows, tagRows, links] = await db.batch([
    db.select({
      ...baseFields,
      tmdbId: media.tmdbId,
      doubanUpdatedAt: media.doubanUpdatedAt,
      originalTitle: media.originalTitle,
      movieProgress: { watched: movie.watched },
      isVisible: media.isVisible,
      rating: media.rating,
      createdAt: media.createdAt,
      updatedAt: media.updatedAt,
    }).from(media)
      .leftJoin(tv, eq(media.id, tv.mediaItemId))
      .leftJoin(movie, eq(media.id, movie.mediaItemId)),
    db.select().from(tags).orderBy(tags.sortOrder, tags.id),
    db.select().from(mediaTags),
  ]);
  const tagIds = new Map<number, number[]>();
  for (const { mediaItemId, tagId } of links) {
    const list = tagIds.get(mediaItemId) ?? [];
    list.push(tagId);
    tagIds.set(mediaItemId, list);
  }
  return {
    rows: rows.map(row => ({
      ...row,
      doubanScope: scopeLabel(row.tvProgress?.totalSeasons, row.doubanSeasons),
      originalTitle: row.originalTitle === row.title ? null : row.originalTitle,
      // Only season numbers and lengths are needed by the progress picker.
      tvProgress: row.tvProgress && {
        ...row.tvProgress,
        seasonDetails: JSON.stringify(readSeasons(row.tvProgress.seasonDetails).map(({ season_number, episode_count }) =>
          ({ season_number, episode_count }))),
      },
      tagIds: tagIds.get(row.id) ?? [],
    })),
    tags: tagRows,
  };
}

export type LibraryIndex = Awaited<ReturnType<typeof getLibraryIndex>>;
export type LibraryRow = LibraryIndex["rows"][number];

export const getMediaItem = cache(async (id: number) => {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  await ensureMigrated();
  const [[row], itemTags] = await db.batch([
    db.select({ item: media, tv, movie }).from(media)
      .leftJoin(tv, eq(media.id, tv.mediaItemId))
      .leftJoin(movie, eq(media.id, movie.mediaItemId))
      .where(eq(media.id, id)).limit(1),
    db.select({ tag: tags }).from(mediaTags).innerJoin(tags, eq(tags.id, mediaTags.tagId))
      .where(eq(mediaTags.mediaItemId, id)),
  ]);
  if (!row) return null;
  return {
    ...row.item,
    progress: row.item.mediaType === "tv" ? row.tv : row.movie,
    tags: itemTags.map(({ tag }) => tag),
  };
});

export async function publicRatingHistory(mediaItemId: number) {
  await ensureMigrated();
  return db.select({ id: ratingHistory.id, voteAverage: ratingHistory.voteAverage, source: ratingHistory.source, recordedAt: ratingHistory.recordedAt })
    .from(ratingHistory).where(eq(ratingHistory.mediaItemId, mediaItemId))
    .orderBy(asc(ratingHistory.recordedAt));
}

export type EditItem = NonNullable<Awaited<ReturnType<typeof getMediaItem>>>;

export interface CatalogSort { field?: string; dir?: string }
interface CatalogOptions extends CatalogSort {
  status?: string;
  mediaType?: string;
  search?: string;
  tagSlug?: string;
  page?: number;
}

function publicQuery({ field, dir, mediaType, status, search, tagSlug, page = 1 }: CatalogOptions, limit: number) {
  const conditions = [eq(media.isVisible, true)];
  if (mediaType) conditions.push(eq(media.mediaType, mediaType as "tv" | "movie"));
  if (status) conditions.push(eq(media.status, status as StatusValue));
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(or(like(media.title, pattern), like(media.originalTitle, pattern))!);
  }
  if (tagSlug) {
    conditions.push(sql`${media.id} IN (SELECT mt.media_item_id FROM media_tags mt
      JOIN tags t ON t.id = mt.tag_id WHERE t.slug = ${tagSlug})`);
  }

  const sortBy = field === "rating"
    ? sql`COALESCE(NULLIF(${media.doubanRating}, 0), NULLIF(${media.voteAverage}, 0))`
    : field === "episodes"
      ? sql`(SELECT sum(json_extract(value,'$.episode_count')) FROM json_each(
          CASE WHEN json_valid(${tv.seasonDetails}) THEN ${tv.seasonDetails} ELSE '[]' END
        ) WHERE json_extract(value,'$.season_number') > 0)`
      : field === "updated" ? media.updatedAt : sql`NULLIF(${media.releaseDate}, '')`;
  const direction = dir === "asc" ? sql`asc` : sql`desc`;

  return db.select({
    ...baseFields,
    overview: sql<string | null>`substr(${media.overview}, 1, 190)`,
    backdropPath: media.backdropPath,
    originCountry: media.originCountry,
    playUrl: media.playUrl,
    total: sql<number>`count(*) over ()`,
  }).from(media)
    .leftJoin(tv, eq(media.id, tv.mediaItemId))
    .where(and(...conditions))
    .orderBy(desc(media.sortOrder), sql`${sortBy} ${direction} nulls last`, desc(media.id))
    .limit(limit).offset((page - 1) * limit);
}

type PublicRow = Awaited<ReturnType<typeof publicQuery>>[number];

function card(row: PublicRow, show: boolean) {
  const { tvProgress } = row;
  const tvInfo = tvProgress && computeTvWatchedInfo(tvProgress);
  return {
    id: row.id, title: row.title, mediaType: row.mediaType, status: row.status,
    releaseDate: row.releaseDate, sortOrder: row.sortOrder, originCountry: row.originCountry,
    genres: row.genres, overview: row.overview, posterPath: row.posterPath, backdropPath: displayBackdrop(row.backdropPath),
    voteAverage: row.voteAverage, doubanRating: show ? row.doubanRating : null, doubanUrl: show ? row.doubanUrl : null,
    doubanScope: show ? scopeLabel(tvProgress?.totalSeasons, row.doubanSeasons) : "",
    doubanVotes: show ? row.doubanVotes : null, playUrl: row.playUrl,
    tv: tvInfo && tvProgress && {
      season: tvProgress.currentSeason ?? 1,
      episode: tvProgress.currentEpisode ?? 0,
      seasons: tvProgress.totalSeasons ?? 1,
      episodes: tvInfo.totalEps,
      percent: tvInfo.progressPercent,
    },
  };
}
export type CatalogCard = ReturnType<typeof card>;

function displayQuery() {
  return db.select({ value: siteConfig.value }).from(siteConfig)
    .where(eq(siteConfig.key, "show_douban_rating")).limit(1);
}

export async function getCatalog(options: CatalogOptions, limit = 20) {
  await ensureMigrated();
  const [rows, allTags, [settings]] = await db.batch([
    publicQuery(options, limit),
    db.select().from(tags).orderBy(tags.sortOrder, tags.id),
    displayQuery(),
  ]);
  const total = rows[0]?.total ?? 0;
  return {
    items: rows.map(row => card(row, settings?.value !== "false")),
    total,
    totalPages: Math.ceil(total / limit),
    tags: allTags,
    showDoubanRating: settings?.value !== "false",
  };
}

// One database round trip for all shelves, their counts, settings and tags.
async function homeCatalog(sorts: Record<string, CatalogSort>) {
  await ensureMigrated();
  const [allTags, [settings], movieRows, ...groups] = await db.batch([
    db.select().from(tags).orderBy(tags.sortOrder, tags.id),
    displayQuery(),
    publicQuery({ mediaType: "movie", ...sorts.movie }, 12),
    ...HOMEPAGE_STATUS_ORDER.map(status =>
      publicQuery({ mediaType: "tv", status, ...sorts[status] }, 12)
    ),
  ]);
  const shelf = (status: string, rows: PublicRow[]) => ({
    status, total: rows[0]?.total ?? 0, items: rows.map(row => card(row, settings?.value !== "false")),
  });
  const shelves = groups.map((rows, index) => shelf(HOMEPAGE_STATUS_ORDER[index], rows));
  shelves.splice(HOMEPAGE_STATUS_ORDER.indexOf("planned") + 1, 0, shelf("movie", movieRows));
  return {
    shelves: shelves.filter(group => group.total > 0),
    tags: allTags,
    showDoubanRating: settings?.value !== "false",
  };
}

const cachedHome = unstable_cache(() => homeCatalog({}), ["home-shelves-v4"], {
  revalidate: 300,
  tags: [CATALOG_TAG],
});

export function getHomeCatalog(sorts: Record<string, CatalogSort>) {
  // Only cache the common landing page, never an unbounded set of URL combinations.
  return Object.keys(sorts).length ? homeCatalog(sorts) : cachedHome();
}

// Public artwork only. Never expose hidden titles, personal notes or playback links.
const relatedIndex = unstable_cache(async()=>{
  await ensureMigrated();
  return db.select({id:media.id,title:media.title,poster:media.posterPath,mediaType:media.mediaType,
    genres:media.genres,origin:media.originCountry,date:media.releaseDate})
    .from(media).where(eq(media.isVisible,true));
},["related-library-v1"],{revalidate:300,tags:[CATALOG_TAG]});

export async function relatedLibrary(id:number,genres:string[],origin:string|null,type:string){
 const rows=await relatedIndex();
 return rows.filter(r=>r.id!==id&&r.poster)
   .map(row=>({row,common:genres.filter(name=>row.genres?.includes('"'+name+'"')).length}))
   .filter(r=>r.common>0)
   .map(({row,common})=>({...row,score:common*3+Number(row.mediaType===type)*2+Number(!!origin&&row.origin===origin)}))
   .sort((a,b)=>b.score-a.score||(b.date??"").localeCompare(a.date??"")).slice(0,6);
}

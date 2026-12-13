"use server";

import { db, ensureMigrated } from "@/db";
import { mediaItems, tvProgress, movieProgress, mediaTags, tags, progressHistory, systemLogs, ratingHistory } from "@/db/schema";
import { eq, desc, asc, sql, and, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { TmdbMediaDetails } from "@/lib/tmdb";
import { getLastEpisodeFromDetails, computeTvWatchedInfo } from "@/lib/progress";
import { after } from "next/server";
import { isTmdbAiring, isUpcoming } from "@/lib/metadata";
import { configValues, writeSystemLog } from "@/lib/activity";
import { matchNewItem } from "@/lib/douban-sync";

import { getMediaItem } from "@/lib/catalog";
import { invalidateCatalog, revalidateAll } from "@/lib/invalidate";
import { requireAdmin } from "@/lib/admin";
import { changeMedia, type MediaChanges } from "@/lib/change-media";

async function addMediaFromTmdb(
  details: TmdbMediaDetails,
  mediaType: "movie" | "tv"
) {
  await requireAdmin();
  await ensureMigrated();
  const title = details.title || details.name || "Unknown";
  const originalTitle = details.original_title || details.original_name;
  const releaseDate = details.release_date || details.first_air_date;
  const genres = JSON.stringify(details.genres.map((g) => g.name));
  const originCountry = details.origin_country?.[0] || null;
  const initialStatus = isTmdbAiring(mediaType, details.status, releaseDate)
    ? "airing"
    : isUpcoming(releaseDate)
      ? "upcoming"
      : "planned";

  const existing = await db
    .select()
    .from(mediaItems)
    .where(eq(mediaItems.tmdbId, details.id))
    .limit(1);

  if (existing.length > 0) {
    return { error: "该影视已在库中", id: existing[0].id };
  }

  const [inserted] = await db
    .insert(mediaItems)
    .values({
      tmdbId: details.id,
      mediaType,
      title,
      originalTitle,
      overview: details.overview,
      posterPath: details.poster_path,
      backdropPath: details.backdrop_path,
      releaseDate,
      voteAverage: details.vote_average,
      genres,
      originCountry,
      status: initialStatus,
    })
    .returning();

  const progress = mediaType === "tv"
    ? db.insert(tvProgress).values({
        mediaItemId: inserted.id,
        totalSeasons: details.number_of_seasons || 1,
        seasonDetails: details.seasons ? JSON.stringify(details.seasons.map(({ season_number, episode_count, name }) => ({
          season_number, episode_count, name,
        }))) : null,
      })
    : db.insert(movieProgress).values({ mediaItemId: inserted.id });
  const genresToAdd = details.genres.map(genre => ({
    name: genre.name, slug: genre.name.toLowerCase().replace(/\s+/g, "-").replace(/[^\w-]/g, "") || `genre-${genre.id}`,
  }));
  const extra = [];
  if (genresToAdd.length) {
    extra.push(db.insert(tags).values(genresToAdd).onConflictDoNothing());
    extra.push(db.insert(mediaTags).select(
      db.select({ mediaItemId: sql<number>`${inserted.id}`.as("media_item_id"), tagId: tags.id })
        .from(tags).where(inArray(tags.slug, genresToAdd.map(g => g.slug)))
    ));
  }
  if (details.vote_average > 0) extra.push(db.insert(ratingHistory).values({
    mediaItemId: inserted.id, voteAverage: details.vote_average, source: "tmdb",
  }));
  await db.batch([
    progress, ...extra,
    db.insert(progressHistory).values({ mediaItemId: inserted.id, action: "added", detail: JSON.stringify({ title, mediaType }) }),
    db.insert(systemLogs).values({ action: "media_added", message: `添加影视「${title}」`, detail: JSON.stringify({ mediaType, tmdbId: details.id }) }),
  ]);
  revalidateAll();
  after(async () => {
    try { await matchNewItem(inserted.id); }
    catch { await writeSystemLog("warn", "douban_match", `「${title}」自动匹配暂不可用，可稍后重试`, { id: inserted.id }); }
  });
  return { success: true, id: inserted.id };
}

export async function getMediaItemById(id: number) {
  await requireAdmin();
  return getMediaItem(id);
}

export async function saveMedia(id: number, changes: MediaChanges) {
  await requireAdmin();
  const result = await changeMedia(id, changes);
  if (result.changed) revalidateAll(id);
  return result;
}

export async function deleteMediaItem(id: number) {
  await requireAdmin();
  await ensureMigrated();
  const [item] = await db.select({ title: mediaItems.title }).from(mediaItems).where(eq(mediaItems.id, id)).limit(1);
  await db.delete(mediaItems).where(eq(mediaItems.id, id));
  await writeSystemLog("info", "media_deleted", `删除影视「${item?.title || id}」`, { id });
  revalidateAll();
}

// Batch operations
export async function batchMarkCompleted(ids: number[]) {
  await requireAdmin();
  await ensureMigrated();
  const rows = await db.select({
    id: mediaItems.id, status: mediaItems.status, seasons: tvProgress.seasonDetails,
  }).from(mediaItems)
    .leftJoin(tvProgress, eq(mediaItems.id, tvProgress.mediaItemId))
    .where(inArray(mediaItems.id, ids));
  const changes = rows.filter(row => row.status !== "completed").map(row => ({
    action: "status_changed", mediaItemId: row.id, detail: JSON.stringify({ from: row.status, to: "completed" }),
  }));
  const now = sql`datetime('now')`;
  const episodes = rows.flatMap(row => {
    const last = getLastEpisodeFromDetails(row.seasons);
    return !last.episode ? [] : [db.update(tvProgress).set({
      currentSeason: last.season, currentEpisode: last.episode, updatedAt: now,
    }).where(eq(tvProgress.mediaItemId, row.id))];
  });
  await db.batch([
    db.update(mediaItems).set({ status: "completed", updatedAt: now }).where(inArray(mediaItems.id, ids)),
    db.update(movieProgress).set({ watched: true, watchedAt: sql`coalesce(${movieProgress.watchedAt}, datetime('now'))`, updatedAt: now })
      .where(inArray(movieProgress.mediaItemId, ids)),
    ...episodes,
    ...(changes.length ? [db.insert(progressHistory).values(changes)] : []),
    db.insert(systemLogs).values({ action: "batch_completed", message: `批量标记 ${rows.length} 个条目为已看`, detail: JSON.stringify({ ids }) }),
  ]);
  revalidateAll();
}

export async function batchDelete(ids: number[]) {
  await requireAdmin();
  await ensureMigrated();
  const deleted = await db.delete(mediaItems).where(inArray(mediaItems.id, ids)).returning({ title: mediaItems.title });
  await writeSystemLog("info", "batch_deleted", `批量删除 ${deleted.length} 个条目`, { ids, titles: deleted.map(row => row.title) });
  revalidateAll();
}

export async function batchSetVisibility(ids: number[], visible: boolean) {
  await requireAdmin();
  await ensureMigrated();
  await db.update(mediaItems).set({ isVisible: visible }).where(inArray(mediaItems.id, ids));
  await writeSystemLog("info", "batch_visibility", `批量${visible ? "显示" : "隐藏"} ${ids.length} 个条目`, { ids, visible });
  revalidateAll();
}

export async function togglePin(id: number) {
  await requireAdmin();
  await ensureMigrated();
  const [item] = await db.select({ sortOrder: mediaItems.sortOrder }).from(mediaItems).where(eq(mediaItems.id, id)).limit(1);
  if (!item) return;
  const newValue = (item.sortOrder || 0) > 0 ? 0 : 1;
  await db.update(mediaItems).set({ sortOrder: newValue }).where(eq(mediaItems.id, id));
  revalidateAll(id);
  return newValue > 0;
}

// Tags CRUD
export async function getAllTags() {
  await requireAdmin();
  await ensureMigrated();
  return db.select().from(tags).orderBy(asc(tags.sortOrder), asc(tags.name));
}

export async function createTag(data: { name: string; slug: string; color: string }) {
  await requireAdmin();
  await ensureMigrated();
  const [tag] = await db.insert(tags).values(data).returning();
  revalidateAll();
  return tag;
}

export async function updateTag(id: number, data: { name?: string; slug?: string; color?: string; sortOrder?: number }) {
  await requireAdmin();
  await ensureMigrated();
  await db.update(tags).set(data).where(eq(tags.id, id));
  revalidateAll();
}

export async function deleteTag(id: number) {
  await requireAdmin();
  await ensureMigrated();
  await db.delete(tags).where(eq(tags.id, id));
  revalidateAll();
}

export async function getMediaItemsByTagId(tagId: number) {
  await requireAdmin();
  await ensureMigrated();
  const rows = await db
    .select({
      id: mediaItems.id,
      title: mediaItems.title,
      mediaType: mediaItems.mediaType,
      posterPath: mediaItems.posterPath,
      status: mediaItems.status,
    })
    .from(mediaTags)
    .innerJoin(mediaItems, eq(mediaTags.mediaItemId, mediaItems.id))
    .where(eq(mediaTags.tagId, tagId))
    .orderBy(desc(mediaItems.updatedAt));
  return rows;
}

// Site config
export async function getSiteConfig() {
  await requireAdmin();
  await ensureMigrated();
  const { siteConfig } = await import("@/db/schema");
  const rows = await db.select().from(siteConfig);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function getPublicDisplayConfig() {
  const { show_douban_rating: showDouban } = await configValues(["show_douban_rating"]);
  return {
    showDoubanRating: showDouban !== "false",
  };
}

export async function setConfigValues(data: Record<string, string>) {
  await requireAdmin();
  await ensureMigrated();
  const { siteConfig } = await import("@/db/schema");
  const allowed = new Set(["site_title", "site_description", "items_per_page", "default_play_url_template",
    "show_douban_rating", "douban_sync_in_cron", "douban_sync_interval_days", "douban_proxy_url", "auto_match_douban"]);
  const pairs = Object.entries(data).filter(([key, value]) => allowed.has(key) && typeof value === "string")
    .map(([key, value]) => ({ key, value, updatedAt: sql`datetime('now')` }));
  if (!pairs.length) return;
  await db.insert(siteConfig).values(pairs).onConflictDoUpdate({
    target: siteConfig.key,
    set: { value: sql`excluded.value`, updatedAt: sql`datetime('now')` },
  });
  revalidatePath("/admin/settings");
  invalidateCatalog();
}

// Progress history
function progressHistoryQuery(limit: number) {
  return db
    .select({
      history: progressHistory,
      title: mediaItems.title,
      posterPath: mediaItems.posterPath,
      mediaType: mediaItems.mediaType,
    })
    .from(progressHistory)
    .innerJoin(mediaItems, eq(progressHistory.mediaItemId, mediaItems.id))
    .orderBy(desc(progressHistory.createdAt), desc(progressHistory.id))
    .limit(limit);
}

// Dashboard stats (parallelized queries for fast load)
export async function getDashboardStats() {
  await requireAdmin();
  await ensureMigrated();
  const { siteConfig: siteConfigTable } = await import("@/db/schema");

  const [
    totalCountRes,
    statusCounts,
    typeCounts,
    ratingCounts,
    doubanRatingCounts,
    avgRowRes,
    tagCounts,
    countryCounts,
    monthlyAdds,
    monthlyCompletedRows,
    recent7dAddedRes,
    recent7dCompletedRes,
    dailyAddedRows,
    dailyCompletedRows,
    ratingHistoryCountRes,
    backupRowRes,
    allTvProg,
    recentHistory,
  ] = await db.batch([
    db.select({ count: sql<number>`count(*)` }).from(mediaItems),
    db
      .select({ status: mediaItems.status, count: sql<number>`count(*)` })
      .from(mediaItems)
      .groupBy(mediaItems.status),
    db
      .select({ mediaType: mediaItems.mediaType, count: sql<number>`count(*)` })
      .from(mediaItems)
      .groupBy(mediaItems.mediaType),
    db
      .select({
        rating: sql<number>`CAST(${mediaItems.voteAverage} AS INTEGER)`,
        count: sql<number>`count(*)`,
      })
      .from(mediaItems)
      .where(sql`${mediaItems.voteAverage} IS NOT NULL AND ${mediaItems.voteAverage} > 0`)
      .groupBy(sql`CAST(${mediaItems.voteAverage} AS INTEGER)`),
    db
      .select({
        rating: sql<number>`CAST(${mediaItems.doubanRating} AS INTEGER)`,
        count: sql<number>`count(*)`,
      })
      .from(mediaItems)
      .where(sql`${mediaItems.doubanRating} IS NOT NULL AND ${mediaItems.doubanRating} > 0`)
      .groupBy(sql`CAST(${mediaItems.doubanRating} AS INTEGER)`),
    db
      .select({
        avgTmdb: sql<number | null>`AVG(CASE WHEN ${mediaItems.voteAverage} > 0 THEN ${mediaItems.voteAverage} END)`,
        avgDouban: sql<number | null>`AVG(CASE WHEN ${mediaItems.doubanRating} > 0 THEN ${mediaItems.doubanRating} END)`,
        doubanCount: sql<number>`SUM(CASE WHEN ${mediaItems.doubanRating} IS NOT NULL AND ${mediaItems.doubanRating} > 0 THEN 1 ELSE 0 END)`,
      })
      .from(mediaItems),
    db
      .select({ name: tags.name, color: tags.color, count: sql<number>`count(*)` })
      .from(mediaTags)
      .innerJoin(tags, eq(mediaTags.tagId, tags.id))
      .groupBy(tags.id)
      .orderBy(desc(sql`count(*)`)),
    db
      .select({ country: mediaItems.originCountry, count: sql<number>`count(*)` })
      .from(mediaItems)
      .where(sql`${mediaItems.originCountry} IS NOT NULL AND ${mediaItems.originCountry} != ''`)
      .groupBy(mediaItems.originCountry)
      .orderBy(desc(sql`count(*)`))
      .limit(6),
    db
      .select({
        month: sql<string>`strftime('%Y-%m', ${mediaItems.createdAt})`,
        count: sql<number>`count(*)`,
      })
      .from(mediaItems)
      .where(sql`${mediaItems.createdAt} >= datetime('now', '-12 months')`)
      .groupBy(sql`strftime('%Y-%m', ${mediaItems.createdAt})`)
      .orderBy(sql`strftime('%Y-%m', ${mediaItems.createdAt})`),
    db
      .select({
        month: sql<string>`strftime('%Y-%m', ${progressHistory.createdAt})`,
        count: sql<number>`count(*)`,
      })
      .from(progressHistory)
      .where(
        sql`${progressHistory.action} = 'status_changed' AND json_extract(${progressHistory.detail}, '$.to') = 'completed' AND ${progressHistory.createdAt} >= datetime('now', '-12 months')`
      )
      .groupBy(sql`strftime('%Y-%m', ${progressHistory.createdAt})`)
      .orderBy(sql`strftime('%Y-%m', ${progressHistory.createdAt})`),
    db
      .select({ count: sql<number>`count(*)` })
      .from(mediaItems)
      .where(sql`${mediaItems.createdAt} >= datetime('now', '-7 days')`),
    db
      .select({ count: sql<number>`count(*)` })
      .from(progressHistory)
      .where(
        sql`${progressHistory.action} = 'status_changed' AND json_extract(${progressHistory.detail}, '$.to') = 'completed' AND ${progressHistory.createdAt} >= datetime('now', '-7 days')`
      ),
    db
      .select({ day: sql<string>`date(${mediaItems.createdAt})`, count: sql<number>`count(*)` })
      .from(mediaItems)
      .where(sql`${mediaItems.createdAt} >= date('now', '-6 days')`)
      .groupBy(sql`date(${mediaItems.createdAt})`),
    db
      .select({ day: sql<string>`date(${progressHistory.createdAt})`, count: sql<number>`count(*)` })
      .from(progressHistory)
      .where(
        sql`${progressHistory.action} = 'status_changed' AND json_extract(${progressHistory.detail}, '$.to') = 'completed' AND ${progressHistory.createdAt} >= date('now', '-6 days')`
      )
      .groupBy(sql`date(${progressHistory.createdAt})`),
    db.select({ count: sql<number>`count(*)` }).from(ratingHistory),
    db
      .select()
      .from(siteConfigTable)
      .where(eq(siteConfigTable.key, "last_backup_time"))
      .limit(1),
    db
      .select({
        currentSeason: tvProgress.currentSeason,
        currentEpisode: tvProgress.currentEpisode,
        totalSeasons: tvProgress.totalSeasons,
        seasonDetails: tvProgress.seasonDetails,
      })
      .from(tvProgress),
    progressHistoryQuery(20),
  ]);

  const totalCount = totalCountRes[0];
  const avgRow = avgRowRes[0];
  const recent7dAdded = recent7dAddedRes[0];
  const recent7dCompleted = recent7dCompletedRes[0];
  const ratingHistoryCount = ratingHistoryCountRes[0];
  const backupRow = backupRowRes[0];

  const dailyAddedMap = Object.fromEntries(dailyAddedRows.map((r) => [r.day, r.count]));
  const dailyCompletedMap = Object.fromEntries(dailyCompletedRows.map((r) => [r.day, r.count]));
  const daily7dAdded: number[] = [];
  const daily7dCompleted: number[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(Date.now() - offset * 86400_000).toISOString().slice(0, 10);
    daily7dAdded.push(dailyAddedMap[d] || 0);
    daily7dCompleted.push(dailyCompletedMap[d] || 0);
  }

  let tvWatchedEpisodes = 0;
  let tvTotalEpisodes = 0;
  for (const tp of allTvProg) {
    const info = computeTvWatchedInfo(tp);
    tvWatchedEpisodes += info.watchedEps;
    tvTotalEpisodes += info.totalEps;
  }

  return {
    total: totalCount.count,
    byStatus: Object.fromEntries(statusCounts.map((s) => [s.status, s.count])),
    byType: Object.fromEntries(typeCounts.map((t) => [t.mediaType, t.count])),
    ratingDistribution: ratingCounts.map((r) => ({ rating: r.rating!, count: r.count })),
    doubanRatingDistribution: doubanRatingCounts.map((r) => ({ rating: r.rating!, count: r.count })),
    avgTmdbRating: avgRow?.avgTmdb != null ? Math.round(avgRow.avgTmdb * 10) / 10 : null,
    avgDoubanRating: avgRow?.avgDouban != null ? Math.round(avgRow.avgDouban * 10) / 10 : null,
    doubanCount: Number(avgRow?.doubanCount || 0),
    tagDistribution: tagCounts.map((t) => ({ name: t.name, color: t.color, count: t.count })),
    countryDistribution: countryCounts.map((c) => ({ country: c.country || "未知", count: c.count })),
    monthlyAdds: monthlyAdds.map((m) => ({ month: m.month, count: m.count })),
    monthlyCompleted: monthlyCompletedRows.map((m) => ({ month: m.month, count: m.count })),
    daily7dAdded,
    daily7dCompleted,
    tvWatchedEpisodes,
    tvTotalEpisodes,
    recent7dAdded: recent7dAdded.count,
    recent7dCompleted: recent7dCompleted.count,
    ratingHistoryTotal: ratingHistoryCount.count,
    lastBackupTime: backupRow?.value || null,
    recentHistory,
  };
}

// Check which TMDB IDs are already in the library
export async function checkMediaInLibrary(
  tmdbIds: number[]
): Promise<Record<number, number>> {
  await ensureMigrated();
  if (tmdbIds.length === 0) return {};

  const rows = await db
    .select({ id: mediaItems.id, tmdbId: mediaItems.tmdbId })
    .from(mediaItems)
    .where(inArray(mediaItems.tmdbId, tmdbIds));

  return Object.fromEntries(rows.map((r) => [r.tmdbId, r.id]));
}

// Import media by TMDB ID (fetches details from TMDB first)
export async function importMediaByTmdbId(
  tmdbId: number,
  mediaType: "movie" | "tv"
) {
  await requireAdmin();
  const { getMediaDetails } = await import("@/lib/tmdb");
  if (!Number.isSafeInteger(tmdbId) || tmdbId < 1 || !["tv", "movie"].includes(mediaType)) throw new Error("无效的 TMDB 条目");
  const details = await getMediaDetails(mediaType, tmdbId, { credits: false });
  return addMediaFromTmdb(details, mediaType);
}

// Get system logs with pagination
export async function getSystemLogs(page = 1, limit = 50, filters?: { level?: string; action?: string }) {
  await requireAdmin();
  await ensureMigrated();
  const conditions = [];
  if (filters?.level) conditions.push(eq(systemLogs.level, filters.level as "info" | "warn" | "error"));
  if (filters?.action) conditions.push(eq(systemLogs.action, filters.action));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [items, countResult, levelCounts] = await db.batch([
    db
      .select()
      .from(systemLogs)
      .where(where)
      .orderBy(desc(systemLogs.createdAt), desc(systemLogs.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ count: sql<number>`count(*)` }).from(systemLogs).where(where),
    db
      .select({ level: systemLogs.level, count: sql<number>`count(*)` })
      .from(systemLogs)
      .groupBy(systemLogs.level),
  ]);
  const byLevel: Record<string, number> = {};
  for (const r of levelCounts) byLevel[r.level] = r.count;

  return {
    items,
    total: countResult[0].count,
    totalPages: Math.ceil(countResult[0].count / limit),
    byLevel,
  };
}

export async function getRatingHistory(mediaItemId: number) {
  await ensureMigrated();
  return db
    .select({
      id: ratingHistory.id,
      voteAverage: ratingHistory.voteAverage,
      source: ratingHistory.source,
      recordedAt: ratingHistory.recordedAt,
    })
    .from(ratingHistory)
    .where(eq(ratingHistory.mediaItemId, mediaItemId))
    .orderBy(asc(ratingHistory.recordedAt));
}

export async function getAllRatingHistory(options?: { page?: number; limit?: number }) {
  await requireAdmin();
  await ensureMigrated();
  const { page = 1, limit = 20 } = options || {};

  const [rows, countResult, distinctMedia, changedResult] = await db.batch([
    db
      .select({
        id: ratingHistory.id,
        voteAverage: ratingHistory.voteAverage,
        source: ratingHistory.source,
        recordedAt: ratingHistory.recordedAt,
        mediaItemId: ratingHistory.mediaItemId,
        title: mediaItems.title,
        posterPath: mediaItems.posterPath,
        mediaType: mediaItems.mediaType,
        previousVoteAverage: sql<number | null>`(
          SELECT rh2.vote_average FROM rating_history rh2
          WHERE rh2.media_item_id = ${ratingHistory.mediaItemId}
            AND COALESCE(rh2.source, 'tmdb') = COALESCE(${ratingHistory.source}, 'tmdb')
            AND rh2.recorded_at < ${ratingHistory.recordedAt}
          ORDER BY rh2.recorded_at DESC LIMIT 1
        )`,
      })
      .from(ratingHistory)
      .innerJoin(mediaItems, eq(ratingHistory.mediaItemId, mediaItems.id))
      .orderBy(desc(ratingHistory.recordedAt), desc(ratingHistory.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db
      .select({ count: sql<number>`count(*)` })
      .from(ratingHistory),
    db
      .select({ count: sql<number>`count(DISTINCT ${ratingHistory.mediaItemId})` })
      .from(ratingHistory),
    db
      .select({ count: sql<number>`count(*)` })
      .from(ratingHistory)
      .where(sql`(
        SELECT rh2.vote_average FROM rating_history rh2
        WHERE rh2.media_item_id = ${ratingHistory.mediaItemId}
          AND COALESCE(rh2.source, 'tmdb') = COALESCE(${ratingHistory.source}, 'tmdb')
          AND rh2.recorded_at < ${ratingHistory.recordedAt}
        ORDER BY rh2.recorded_at DESC LIMIT 1
      ) IS NOT NULL AND ABS((
        SELECT rh2.vote_average FROM rating_history rh2
        WHERE rh2.media_item_id = ${ratingHistory.mediaItemId}
          AND COALESCE(rh2.source, 'tmdb') = COALESCE(${ratingHistory.source}, 'tmdb')
          AND rh2.recorded_at < ${ratingHistory.recordedAt}
        ORDER BY rh2.recorded_at DESC LIMIT 1
      ) - ${ratingHistory.voteAverage}) >= 0.049`),
  ]);

  return {
    items: rows,
    total: countResult[0].count,
    distinctMediaCount: distinctMedia[0].count,
    changedCount: changedResult[0].count,
  };
}

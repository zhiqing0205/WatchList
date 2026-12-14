import { and, eq, inArray, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems, tvProgress, progressHistory, systemLogs, type MediaItem } from "@/db/schema";
import { TmdbError, getMediaDetails, searchMedia, type TmdbMediaDetails } from "@/lib/tmdb";
import { confirmReplacement, replacementId } from "@/lib/metadata-match";
import { readSeasons } from "@/lib/progress";
import { recordRatingSnapshot, writeSystemLog } from "@/lib/activity";
import { invalidateCatalog } from "@/lib/invalidate";

// Check if a release date is in the future (or absent)
export function isUpcoming(releaseDate?: string | null): boolean {
  if (!releaseDate) return true;
  return new Date(releaseDate) > new Date();
}

// Determine if a TMDB item is currently airing/playing
// Items with no release date should not be set to airing
export function isTmdbAiring(mediaType: string, tmdbStatus?: string, releaseDate?: string): boolean {
  if (!releaseDate) return false;
  const release = new Date(releaseDate);
  const daysSinceRelease = (Date.now() - release.getTime()) / (1000 * 60 * 60 * 24);
  if (mediaType === "tv") {
    // "Returning Series" AND first aired within the last 2 years
    // Prevents old shows stuck as "Returning Series" from being marked airing
    return tmdbStatus === "Returning Series" && daysSinceRelease >= 0 && daysSinceRelease <= 730;
  }
  if (mediaType === "movie") {
    // Movie is "热映中" if released within the last 90 days
    if (tmdbStatus !== "Released") return false;
    return daysSinceRelease >= 0 && daysSinceRelease <= 90;
  }
  return false;
}


async function fetchDetails(item: MediaItem, seasonDetails: string | null) {
  const options = { credits: false, fresh: true };
  try {
    return await getMediaDetails(item.mediaType, item.tmdbId, options);
  } catch (error) {
    if (!(error instanceof TmdbError) || error.status !== 404 || !item.originalTitle) throw error;
    const result = await searchMedia(item.originalTitle, item.mediaType);
    const id = replacementId(item, result.results);
    if (!id || result.total_pages > 1) throw error;
    const [used] = await db.select({ id: mediaItems.id }).from(mediaItems).where(eq(mediaItems.tmdbId, id)).limit(1);
    if (used) throw error;
    const candidate = await getMediaDetails(item.mediaType, id, options);
    const episodeCount = readSeasons(seasonDetails).reduce((sum, season) => sum + season.episode_count, 0);
    if (candidate.id !== id || !confirmReplacement(item, candidate, episodeCount)) throw error;
    return candidate;
  }
}

function nextStatus(item: MediaItem, details: TmdbMediaDetails, date: string | null, manuallyStopped: boolean) {
  const status = item.status;
  if (status !== "planned" && status !== "upcoming" && status !== "airing") return status;
  if (isUpcoming(date)) return "upcoming";
  if (isTmdbAiring(item.mediaType, details.status, date ?? undefined) && !manuallyStopped) return "airing";
  return "planned";
}

async function persist(item: MediaItem, details: TmdbMediaDetails, manuallyStopped: boolean) {
  const repaired = item.tmdbId !== details.id;
  const name = details.title || details.name;
  const original = details.original_title || details.original_name || item.originalTitle;
  // Missing Chinese translations must not erase existing localized content.
  const title = name && (name !== original || item.title === item.originalTitle) ? name : item.title;
  const date = details.release_date || details.first_air_date || item.releaseDate;
  const status = repaired ? item.status : nextStatus(item, details, date, manuallyStopped);
  const update = db.update(mediaItems).set({
    tmdbId: details.id, title, originalTitle: original,
    releaseDate: date,
    overview: details.overview?.trim() || item.overview,
    posterPath: details.poster_path || item.posterPath,
    backdropPath: details.backdrop_path || item.backdropPath,
    originCountry: details.origin_country?.[0] || item.originCountry,
    genres: details.genres?.length ? JSON.stringify(details.genres.map(g => g.name)) : item.genres,
    voteAverage: details.vote_average > 0 ? details.vote_average : item.voteAverage,
    metadataUpdatedAt: sql`datetime('now')`,
    ...(status !== item.status ? {
      status: sql`CASE WHEN ${mediaItems.status} = ${item.status} THEN ${status} ELSE ${mediaItems.status} END`,
    } : {}),
  }).where(and(eq(mediaItems.id, item.id), eq(mediaItems.tmdbId, item.tmdbId))).returning({ id: mediaItems.id });
  const extra = [];
  if (item.mediaType === "tv" && details.seasons?.some(s => s.season_number > 0 && s.episode_count > 0)) {
    const seasonDetails = JSON.stringify(details.seasons.map(({ season_number, episode_count, name, air_date, id }) => ({
      season_number, episode_count, name, air_date, id,
    })));
    extra.push(db.update(tvProgress).set({ totalSeasons: details.number_of_seasons, seasonDetails })
      .where(eq(tvProgress.mediaItemId, item.id)));
  }
  if (repaired) {
    extra.push(db.insert(systemLogs).values({
      level: "info", action: "tmdb_relinked",
      message: `「${item.title}」已修复失效的 TMDB 编号 · ${item.tmdbId} → ${details.id}`,
      detail: JSON.stringify({ id: item.id, from: item.tmdbId, to: details.id }),
    }));
  }
  const [updated] = await db.batch([update, ...extra]);
  if (!updated.length) throw new Error("条目已被其他操作更新");
  return repaired;
}

export async function refreshMetadata(ids?: number[], deadline = Infinity) {
  await ensureMigrated();
  const manual = ids !== undefined;
  const [rows, stopped, missing] = await db.batch([
    db.select({ item: mediaItems, seasons: tvProgress.seasonDetails }).from(mediaItems)
      .leftJoin(tvProgress, eq(tvProgress.mediaItemId, mediaItems.id))
      .where(ids ? inArray(mediaItems.id, ids) : undefined)
      .orderBy(mediaItems.metadataUpdatedAt, mediaItems.id),
    db.selectDistinct({ id: progressHistory.mediaItemId }).from(progressHistory)
      .where(and(eq(progressHistory.action, "status_changed"),
        sql`json_valid(${progressHistory.detail}) AND json_extract(${progressHistory.detail}, '$.from') = 'airing'`)),
    db.select({ detail: systemLogs.detail }).from(systemLogs)
      .where(and(eq(systemLogs.action, "tmdb_missing"), sql`${systemLogs.createdAt} >= datetime('now','-7 days')`)),
  ]);
  const manualStops = new Set(stopped.map(row => row.id));
  const recentMisses = new Set(missing.map(row => {
    try { return JSON.parse(row.detail ?? "{}").tmdbId; } catch { return null; }
  }));
  let success = 0, failed = 0, repaired = 0, newRatings = 0, skipped = 0, cursor = 0;
  let paused = false;
  const errors: string[] = [];
  const worker = async () => {
    while (!paused && cursor < rows.length && Date.now() < deadline) {
      const { item, seasons } = rows[cursor++];
      if (!manual && recentMisses.has(item.tmdbId)) { skipped++; continue; }
      try {
        const details = await fetchDetails(item, seasons);
        if (await persist(item, details, manualStops.has(item.id))) repaired++;
        if (!manual && await recordRatingSnapshot(item.id, details.vote_average)) newRatings++;
        success++;
      } catch (error) {
        failed++;
        const notFound = error instanceof TmdbError && error.status === 404;
        const reason = notFound ? "TMDB 编号已失效，未找到唯一匹配，原记录保留" :
          error instanceof TmdbError ? error.message : error instanceof Error && error.name === "TimeoutError" ? "TMDB 请求超时" : "更新失败，请稍后重试";
        errors.push(`「${item.title}」${reason}`);
        if (notFound && !recentMisses.has(item.tmdbId)) {
          await writeSystemLog("warn", "tmdb_missing", `「${item.title}」${reason}，7 天后重试`, { id: item.id, tmdbId: item.tmdbId });
        }
        if (error instanceof TmdbError && [401, 403, 429].includes(error.status)) paused = true;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, rows.length) }, worker));
  const pending = rows.length - cursor;
  const result = { total: rows.length, success, failed, skipped, repaired, pending, paused, newRatings, errors: errors.slice(0, 12) };
  const message = [`${manual ? "手动" : "定时"}更新 · 成功 ${success} 部`, failed && `失败 ${failed} 部`,
    repaired && `修复 ${repaired} 部`, skipped && `待重试 ${skipped} 部`, pending && `未处理 ${pending} 部`,
    newRatings && `新增 ${newRatings} 条评分历史`].filter(Boolean).join("，");
  await writeSystemLog(failed || pending ? "warn" : "info", manual ? "manual_metadata_refresh" : "cron_metadata_refresh", message, result);
  if (success) invalidateCatalog();
  return result;
}

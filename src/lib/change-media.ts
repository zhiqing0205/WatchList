import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, ensureMigrated } from "@/db";
import { mediaItems, mediaTags, tags, tvProgress, movieProgress, progressHistory, systemLogs } from "@/db/schema";
import { normalizeDoubanUrl } from "@/lib/douban";
import { STATUS_LABELS, STATUS_VALUES } from "@/lib/status";
import { getLastEpisodeFromDetails, inferTvStatus, readSeasons } from "@/lib/progress";

import { seasonSchema, readDoubanSeasons, storeSeasons } from "@/lib/douban-seasons";

const editSchema = z.object({
  status: z.enum(STATUS_VALUES).optional(),
  rating: z.number().int().min(1).max(10).nullable().optional(),
  notes: z.string().nullable().optional(),
  playUrl: z.string().trim().refine(value => !/^(?:javascript|data|vbscript):/i.test(value)).nullable().optional(),
  seasons: seasonSchema.optional(),
  checkedDoubanUrl: z.string().url().optional(),
  doubanUrl: z.string().trim().refine(value => !!normalizeDoubanUrl(value)).nullable().optional(),
  doubanRating: z.number().min(0).max(10).nullable().optional(),
  doubanVotes: z.number().int().nonnegative().nullable().optional(),
  isVisible: z.boolean().optional(),
  tagIds: z.array(z.number().int().positive()).optional(),
  newTags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  tv: z.object({ currentSeason: z.number().int().positive(), currentEpisode: z.number().int().nonnegative() }).optional(),
  watched: z.boolean().optional(),
}).strict();

export type MediaChanges = z.infer<typeof editSchema>;

// One read followed by one atomic write batch. No partial changes if a tag
// disappeared, and no progress log when only the note or a link changed.
export async function changeMedia(id: number, input: MediaChanges) {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success || !Number.isSafeInteger(id) || id < 1) return { error: "请检查评分、进度和链接格式" };
  const { tv, seasons: bindings, checkedDoubanUrl, watched, tagIds, newTags, status, ...fields } = parsed.data;
  await ensureMigrated();
  const [row] = await db.select({ item: mediaItems, series: tvProgress, film: movieProgress })
    .from(mediaItems)
    .leftJoin(tvProgress, eq(tvProgress.mediaItemId, mediaItems.id))
    .leftJoin(movieProgress, eq(movieProgress.mediaItemId, mediaItems.id))
    .where(eq(mediaItems.id, id)).limit(1);
  if (!row) return { error: "这部影视已不存在，请刷新列表" };
  const { item, series, film } = row;
  let nextStatus = status ?? item.status;
  const now = sql`datetime('now')`;
  const history: (typeof progressHistory.$inferInsert)[] = [];
  const logs: (typeof systemLogs.$inferInsert)[] = [];
  const log = (action: string, message: string, detail: Record<string, unknown> = {}) => {
    logs.push({ action, level: "info", message: `「${item.title}」${message}`, detail: JSON.stringify({ id, ...detail }) });
  };
  const record = (action: string, detail: Record<string, unknown>) => {
    history.push({ action, mediaItemId: id, detail: JSON.stringify(detail) });
  };

  const writes = [];
  if (series && item.mediaType === "tv") {
    let target = tv;
    if (status === "completed") {
      const last = getLastEpisodeFromDetails(series.seasonDetails);
      if (last.episode) target = { currentSeason: last.season, currentEpisode: last.episode };
    } else if (status === "planned" || status === "upcoming") {
      target = { currentSeason: 1, currentEpisode: 0 };
    }
    if (target && (target.currentSeason !== series.currentSeason || target.currentEpisode !== series.currentEpisode)) {
      const { currentSeason: season, currentEpisode: episode } = target;
      const seasons = readSeasons(series.seasonDetails);
      const seasonInfo = seasons.find(s => s.season_number === season);
      if ((seasons.length && !seasonInfo) || (seasonInfo?.episode_count && episode > seasonInfo.episode_count)) {
        return { error: "进度超出当前季的集数范围" };
      }
      if (!status) nextStatus = inferTvStatus(item.status, target, series.seasonDetails);
      writes.push(db.update(tvProgress).set({ ...target, updatedAt: now }).where(eq(tvProgress.mediaItemId, id)));
      const detail = { from: `S${series.currentSeason}E${series.currentEpisode}`, to: `S${season}E${episode}`, season, episode };
      record("episode_watched", detail);
      log("progress_updated", `进度更新至 ${detail.to}`, detail);
    }
  } else if (film && item.mediaType === "movie") {
    const target = status === "completed" ? true : status === "planned" || status === "upcoming" ? false : watched;
    if (target !== undefined && target !== film.watched) {
      if (!status && item.status !== "airing" && item.status !== "upcoming") nextStatus = target ? "completed" : "planned";
      writes.push(db.update(movieProgress).set({ watched: target, watchedAt: target ? now : null, updatedAt: now })
        .where(eq(movieProgress.mediaItemId, id)));
      record("movie_watched", { watched: target, from: film.watched });
      log("progress_updated", target ? "标记为已观看" : "标记为未观看");
    }
  }

  if (nextStatus !== item.status) {
    const detail = { from: item.status, to: nextStatus };
    record("status_changed", detail);
    log("media_edited", `状态变更 · ${STATUS_LABELS[item.status]} → ${STATUS_LABELS[nextStatus]}`, detail);
  }
  if (fields.rating !== undefined && fields.rating !== item.rating) {
    const detail = { from: item.rating, to: fields.rating };
    record("rating_changed", detail);
    log("media_edited", `个人评分 · ${item.rating ?? "无"} → ${fields.rating ?? "无"}`, detail);
  }

  if (tagIds) {
    const unique = [...new Set(tagIds)];
    writes.push(db.delete(mediaTags).where(eq(mediaTags.mediaItemId, id)));
    if (unique.length) writes.push(db.insert(mediaTags).values(unique.map(tagId => ({ tagId, mediaItemId: id }))));
  }
  if (newTags?.length) {
    const names = [...new Set(newTags)];
    // The tags and associations are part of the same transaction as the edit.
    // Two concurrent editors using the same new name produce the same slug.
    const fresh = names.map(name => ({ name, slug: "tag-" + Buffer.from(name).toString("base64url") }));
    writes.push(db.insert(tags).values(fresh).onConflictDoNothing());
    writes.push(db.insert(mediaTags).select(
      db.select({ mediaItemId: sql<number>`${id}`.as("media_item_id"), tagId: tags.id })
        .from(tags).where(inArray(tags.slug, fresh.map(tag => tag.slug)))
    ).onConflictDoNothing());
  }

  const doubanUrl = fields.doubanUrl === undefined ? item.doubanUrl : normalizeDoubanUrl(fields.doubanUrl);
  if (checkedDoubanUrl && (!doubanUrl || normalizeDoubanUrl(checkedDoubanUrl)!==doubanUrl)) {
    return {error:"豆瓣条目已变更，请重新获取评分"};
  }
  const next = bindings ?? readDoubanSeasons(item.doubanSeasons);
  if (bindings) {
    const valid = readSeasons(series?.seasonDetails ?? null).map(s => s.season_number);
    if (!series || next.entries.some(e => valid.length ? !valid.includes(e.season) : e.season > (series.totalSeasons ?? 1))) {
      return { error: "请先核对 TMDB 季号" };
    }
  }
  if (next.entries.some(e => e.url === doubanUrl)) return { error: "多个季共用同一豆瓣条目时请选择全剧" };
  const doubanSeasons = bindings ? storeSeasons(bindings) : item.doubanSeasons;
  if (fields.doubanUrl !== undefined) fields.doubanUrl = doubanUrl;
  if (doubanUrl !== item.doubanUrl) {
    fields.doubanUrl = doubanUrl;
    // A different subject must never inherit the previous subject's score.
    if (item.doubanUrl) {
      fields.doubanRating ??= null;
      fields.doubanVotes ??= null;
    }
  }
  const changedDouban = !!checkedDoubanUrl || doubanUrl !== item.doubanUrl ||
    (fields.doubanRating !== undefined && fields.doubanRating !== item.doubanRating) ||
    (fields.doubanVotes !== undefined && fields.doubanVotes !== item.doubanVotes);
  const changedSeasons = doubanSeasons !== item.doubanSeasons;
  if (changedDouban || changedSeasons) log("media_edited", "更新了豆瓣信息", { doubanUrl });
  if (!changedDouban && !changedSeasons && !writes.length && !history.length && !Object.entries(fields).some(([key, value]) => value !== item[key as keyof typeof item])) {
    return { changed: false };
  }
  const metadataOnly = !writes.length && !history.length && Object.keys(fields).every(k => k.startsWith("douban"));
  if (!logs.length) log("media_edited", "更新了观影记录");
  if (history.length) writes.push(db.insert(progressHistory).values(history));
  writes.push(db.insert(systemLogs).values(logs));
  await db.batch([
    db.update(mediaItems).set({
      ...fields,
      ...(changedSeasons ? { doubanSeasons } : {}),
      ...(nextStatus !== item.status ? { status: nextStatus } : {}),
      ...(changedDouban ? { doubanUpdatedAt: doubanUrl && (checkedDoubanUrl || fields.doubanRating || fields.doubanVotes) ? new Date().toISOString() : null } : {}),
      // A metadata-only change must not move the item in the watch list.
      ...(metadataOnly ? {} : { updatedAt: now }),
    }).where(and(eq(mediaItems.id, id), eq(mediaItems.tmdbId, item.tmdbId))),
    ...writes,
  ]);
  return { changed: true };
}

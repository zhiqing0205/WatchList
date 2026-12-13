import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems as media, tvProgress, siteConfig } from "@/db/schema";
import { fetchDoubanRating, normalizeDoubanUrl, searchDouban } from "@/lib/douban";
import { matchDouban, type DoubanCandidate } from "@/lib/douban-match";
import { configValues, recordRatingSnapshot, writeSystemLog } from "@/lib/activity";
import { invalidateCatalog } from "@/lib/invalidate";
import { readSeasons } from "@/lib/progress";

const missing = sql`coalesce(trim(${media.doubanUrl}), '') = ''`;
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function targets(ids: number[]) {
  await ensureMigrated();
  const rows = await db.select({
    id: media.id, tmdbId: media.tmdbId, title: media.title, originalTitle: media.originalTitle, mediaType: media.mediaType,
    releaseDate: media.releaseDate, originCountry: media.originCountry, doubanUrl: media.doubanUrl,
    seasons: tvProgress.seasonDetails,
  }).from(media).leftJoin(tvProgress, eq(tvProgress.mediaItemId, media.id)).where(inArray(media.id, ids));
  return rows.map(({seasons, ...row}) => ({
    ...row, firstSeasonEpisodes: readSeasons(seasons).find(season => season.season_number === 1)?.episode_count,
  }));
}

export async function findDoubanForItem(id: number) {
  const [[item], config] = await Promise.all([targets([id]), configValues(["douban_proxy_url"])]);
  if (!item) return null;
  return searchDouban(item, config.douban_proxy_url, true);
}

type Target = Awaited<ReturnType<typeof targets>>[number];
export type CandidateSet = { id: number; candidates: DoubanCandidate[] };

async function linkOne(item: Target, candidates: DoubanCandidate[]) {
  if (item.doubanUrl?.trim()) return false;
  const match = matchDouban(item, candidates);
  if (!match) return false;
  const url = normalizeDoubanUrl(match.id);
  if (!url) return false;
  const result = await db.update(media).set({
    doubanUrl: url,
    ...(match.rating ? {
      doubanRating: sql`coalesce(${media.doubanRating}, ${match.rating})`,
      doubanVotes: sql`coalesce(${media.doubanVotes}, ${match.votes ?? null})`,
      doubanUpdatedAt: sql`coalesce(${media.doubanUpdatedAt}, ${new Date().toISOString()})`,
    } : {}),
  }).where(and(
    eq(media.id, item.id), eq(media.tmdbId, item.tmdbId), missing,
    sql`NOT EXISTS (SELECT 1 FROM media_items AS linked WHERE linked.douban_url = ${url})`,
  )).returning({ id: media.id });
  return result.length > 0;
}

// Recheck even pre-fetched candidates against the current database. Never
// trust a proposed mapping or replace a link entered during the lookup.
export async function syncDoubanLinks(ids: number[], supplied?: CandidateSet[], deadline = Infinity) {
  const [items, config] = await Promise.all([targets(ids), configValues(["douban_proxy_url"])]);
  const linked: number[] = [];
  let checked = 0, failed = 0, paused = false;
  for (const item of items) {
    if (item.doubanUrl?.trim() || !item.releaseDate) continue;
    if (!supplied && item.mediaType === "tv" && !item.firstSeasonEpisodes) continue;
    if (checked && !supplied) await delay(2000);
    if (Date.now() >= deadline) break;
    checked++;
    let candidates: DoubanCandidate[];
    if (supplied) {
      candidates = supplied.find(entry => entry.id === item.id)?.candidates ?? [];
    } else {
      try {
        const result = await searchDouban(item, config.douban_proxy_url);
        if (!result.match) continue;
        candidates = result.candidates;
      } catch {
        failed++;
        paused = true;
        break;
      }
    }
    if (await linkOne(item, candidates)) linked.push(item.id);
  }
  if (linked.length) invalidateCatalog();
  if (linked.length || failed) {
    await writeSystemLog(paused ? "warn" : "info", "douban_match",
      `豆瓣匹配 · 补齐 ${linked.length} 部，核对 ${checked} 部${paused ? "，服务暂不可用，已暂停请求" : ""}`,
      { ids: linked, checked, failed });
  }
  return { success: linked.length, checked, failed, paused, linked };
}

export async function matchNewItem(id: number) {
  const settings = await configValues(["auto_match_douban"]);
  if (settings.auto_match_douban !== "false") await syncDoubanLinks([id]);
}

// Spread lookups across daily runs. Empty or temporarily inaccessible
// subjects must not occupy the first positions in the queue forever.
export async function runDoubanMaintenance(deadline: number) {
  const config = await configValues(["douban_sync_in_cron", "douban_sync_interval_days", "douban_proxy_url", "auto_match_douban", "douban_match_cursor"]);
  let linked = 0, checked = 0, changed = 0, noScore = 0, paused = false;
  if (config.auto_match_douban !== "false" && Date.now() < deadline) {
    const cursor = Number(config.douban_match_cursor) || 0;
    const rows = await db.select({ id: media.id }).from(media)
      .where(and(missing, sql`length(${media.releaseDate}) >= 4`))
      .orderBy(sql`CASE WHEN ${media.id} > ${cursor} THEN 0 ELSE 1 END`, media.id).limit(4);
    if (rows.length) {
      const result = await syncDoubanLinks(rows.map(r => r.id), undefined, deadline);
      linked = result.success;
      paused = result.paused;
      const next = String(rows.at(-1)!.id);
      await db.insert(siteConfig).values({ key: "douban_match_cursor", value: next })
        .onConflictDoUpdate({ target: siteConfig.key, set: { value: next } });
    }
  }

  if (!paused && config.douban_sync_in_cron !== "false" && Date.now() < deadline) {
    const interval = Math.min(60, Math.max(1, Number(config.douban_sync_interval_days) || 7));
    const cutoff = new Date(Date.now() - interval * 86400000).toISOString();
    const rows = await db.select({
      id: media.id, title: media.title, mediaType: media.mediaType, url: media.doubanUrl, previous: media.doubanRating,
    }).from(media).where(and(
      sql`coalesce(trim(${media.doubanUrl}), '') != ''`,
      sql`coalesce(${media.doubanUpdatedAt}, '') < ${cutoff}`,
    )).orderBy(asc(media.doubanUpdatedAt), media.id).limit(8);
    for (const item of rows) {
      if (!item.url || Date.now() >= deadline) break;
      if (checked || linked) await delay(2000);
      let result;
      try {
        result = await fetchDoubanRating(item.url, { mediaType: item.mediaType, proxyUrl: config.douban_proxy_url });
      } catch {
        paused = true;
        await writeSystemLog("warn", "douban_cron_sync", "豆瓣评分暂不可用，已停止本轮请求，保留原评分", { id: item.id, checked });
        break;
      }
      const [updated] = await db.update(media).set({
        ...(result.rating != null ? { doubanRating: result.rating, doubanVotes: result.votes ?? undefined } : {}),
        doubanUpdatedAt: new Date().toISOString(),
      }).where(and(eq(media.id, item.id), eq(media.doubanUrl, item.url))).returning({ id: media.id });
      if (!updated) continue;
      checked++;
      if (result.rating == null) { noScore++; continue; }
      await recordRatingSnapshot(item.id, result.rating, "douban");
      if (item.previous != null && Math.abs(result.rating - item.previous) >= 0.05) {
        changed++;
        await writeSystemLog("info", "douban_rating_changed",
          `「${item.title}」豆瓣评分 ${item.previous.toFixed(1)} → ${result.rating.toFixed(1)}`,
          { id: item.id, from: item.previous, to: result.rating });
      }
    }
    if (checked) {
      invalidateCatalog();
      await writeSystemLog("info", "douban_cron_sync", `豆瓣轮询 · 检查 ${checked} 部，变化 ${changed} 部，暂无评分 ${noScore} 部`);
    }
  }
  return { linked, checked, changed, noScore, paused };
}

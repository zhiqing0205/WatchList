import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems as media, tvProgress, siteConfig } from "@/db/schema";
import { DoubanUnavailable, fetchDoubanRating, normalizeDoubanUrl, searchDouban } from "@/lib/douban";
import { matchDouban, type DoubanCandidate } from "@/lib/douban-match";
import { configValues, recordRatingSnapshot, writeSystemLog } from "@/lib/activity";
import { invalidateCatalog } from "@/lib/invalidate";
import { readSeasons } from "@/lib/progress";
import { readDoubanSeasons, storeSeasons } from "@/lib/douban-seasons";
import { doubanStatsPatch } from "@/lib/douban-rating";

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
  if (linked.length) {
    invalidateCatalog();
    if (!supplied && !paused) {
      const result = await syncDoubanRatings(linked, { source: "link", deadline, onlyMissing: true });
      paused = result.paused;
    }
  }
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
  let linked = 0, paused = false, seasonsUpdated = 0;
  let ratings = { checked: 0, changed: 0, noScore: 0, failed: 0 };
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
    const seasonRows = await db.select({ id: media.id, raw: media.doubanSeasons })
      .from(media).where(sql`${media.doubanSeasons} IS NOT NULL`);
    const due = seasonRows.flatMap(row => readDoubanSeasons(row.raw).entries
      .filter(e => !e.checkedAt || e.checkedAt < cutoff)
      .map(e => ({ id: row.id, ...e })))
      .sort((a, b) => (a.checkedAt ?? "").localeCompare(b.checkedAt ?? "")).slice(0, 3);
    // Reserve a few daily checks for subsequent seasons without mixing their
    // scores into the main subject's history or replacing a concurrent edit.
    for (const entry of due) {
      if (Date.now() + 5000 >= deadline) break;
      const row = seasonRows.find(row => row.id === entry.id);
      if (!row?.raw) continue;
      try {
        const stats = await fetchDoubanRating(entry.url, { mediaType: "tv", proxyUrl: config.douban_proxy_url });
        const data = readDoubanSeasons(row.raw);
        const current = data.entries.find(e => e.season === entry.season && e.url === entry.url);
        if (!current) continue;
        current.rating = stats.rating ?? current.rating;
        current.votes = stats.votes ?? current.votes;
        current.checkedAt = new Date().toISOString();
        const next = storeSeasons(data);
        const [written] = await db.update(media).set({ doubanSeasons: next })
          .where(and(eq(media.id, row.id), eq(media.doubanSeasons, row.raw))).returning({ id: media.id });
        if (written) { row.raw = next; seasonsUpdated++; }
      } catch {
        paused = true;
        await writeSystemLog("warn", "douban_cron_sync", "分季评分暂不可用，已保留原数据并暂停本轮同步",
          { id: entry.id, season: entry.season });
        break;
      }
      await delay(3500);
    }
    if (seasonsUpdated) invalidateCatalog();
    if (paused || Date.now() >= deadline) return { linked, ...ratings, paused, seasonsUpdated };
    // Repeatedly inaccessible subjects used to sit at the front of every
    // daily run. Defer only failed IDs, without pretending a lookup succeeded.
    // Explicit manual checks remain available immediately.
    const rows = await db.select({ id: media.id }).from(media).where(and(
      sql`${media.id} NOT IN (
        SELECT DISTINCT f.value FROM system_logs AS l,
        json_each(CASE WHEN json_valid(l.detail) THEN l.detail ELSE '{}' END, '$.failures') AS f
        WHERE l.action IN ('douban_cron_sync', 'douban_ratings') AND l.level = 'warn'
          AND l.created_at > datetime('now', '-7 days') AND f.type = 'integer'
      )`,
      sql`coalesce(trim(${media.doubanUrl}), '') != ''`,
      sql`coalesce(${media.doubanUpdatedAt}, '') < ${cutoff}`,
    )).orderBy(asc(media.doubanUpdatedAt), media.id).limit(16 - seasonsUpdated);
    if (rows.length) {
      const result = await syncDoubanRatings(rows.map(row => row.id), { source: "cron", deadline });
      ratings = result;
      paused = result.paused;
    }
  }
  return { linked, ...ratings, paused, seasonsUpdated };
}

type RatingOptions = {
  source: "manual" | "cron" | "link";
  deadline?: number;
  onlyMissing?: boolean;
};

// Only the server reads Douban scores. Never trust a score from a browser batch.
// Compare the old URL and timestamp again after the network round trip, so a
// manual edit or rebinding takes precedence. Don't touch the library sort date.
export async function syncDoubanRatings(ids: number[], {
  source, deadline = Infinity, onlyMissing = false,
}: RatingOptions) {
  await ensureMigrated();
  const [rows, config] = await Promise.all([
    db.select({
      id: media.id, title: media.title, mediaType: media.mediaType, url: media.doubanUrl,
      previous: media.doubanRating, votes: media.doubanVotes, lastCheck: media.doubanUpdatedAt,
    }).from(media).where(inArray(media.id, ids)).orderBy(asc(media.doubanUpdatedAt), media.id),
    configValues(["douban_proxy_url"]),
  ]);
  let checked = 0, success = 0, changed = 0, noScore = 0, failed = 0, skipped = 0;
  let paused = false;
  const updated: number[] = [];
  const failures: number[] = [];
  for (const item of rows) {
    const url = item.url;
    if (!url || !normalizeDoubanUrl(url) || (onlyMissing && item.previous && item.votes)) {
      skipped++;
      continue;
    }
    if (Date.now() >= deadline) break;
    if (checked || source === "link") await delay(3500);
    if (Date.now() >= deadline) break;
    checked++;
    let result;
    try {
      result = await fetchDoubanRating(url, { mediaType: item.mediaType, proxyUrl: config.douban_proxy_url });
    } catch (error) {
      failed++;
      failures.push(item.id);
      if (error instanceof DoubanUnavailable || failed >= 2) {
        paused = true;
        break;
      }
      continue;
    }
    const [written] = await db.update(media).set(doubanStatsPatch(result, new Date().toISOString()))
      .where(and(eq(media.id, item.id), eq(media.doubanUrl, url), sql`${media.doubanUpdatedAt} IS ${item.lastCheck}`))
      .returning({ id: media.id });
    if (!written) continue;
    updated.push(item.id);
    if (result.rating == null) { noScore++; continue; }
    success++;
    await recordRatingSnapshot(item.id, result.rating, "douban");
    if (item.previous != null && Math.abs(result.rating - item.previous) >= 0.05) {
      changed++;
      await writeSystemLog("info", "douban_rating_changed",
        `「${item.title}」豆瓣评分 ${item.previous.toFixed(1)} → ${result.rating.toFixed(1)}`,
        { id: item.id, from: item.previous, to: result.rating });
    }
  }
  if (updated.length) invalidateCatalog();
  if (checked) {
    const message = [`豆瓣评分与人数 · 获取评分 ${success} 部`, noScore && `暂未开分 ${noScore} 部`,
      failed && `未能获取 ${failed} 部`, paused && "本轮已暂停，原数据保留"].filter(Boolean).join("，");
    await writeSystemLog(failed ? "warn" : "info", source === "cron" ? "douban_cron_sync" : "douban_ratings",
      message, { ids: updated, failures });
  }
  return { checked, success, changed, noScore, failed, skipped, paused, updated, failures,
    pending: rows.length - checked - skipped };
}

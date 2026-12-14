import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db, ensureMigrated } from "@/db";
import { mediaItems as m, tvProgress as tv } from "@/db/schema";
import { configValues, writeSystemLog } from "./activity";
import { fetchDoubanRating, lookupSubjects, normalizeDoubanUrl } from "./douban";
import { assessSeason, candidateSeason, uniqueSeasonMatch, type SeasonTarget } from "./douban-match";
import { readDoubanSeasons, storeSeasons } from "./douban-seasons";
import { invalidateCatalog } from "./invalidate";
import { readSeasons } from "./progress";
import { getMediaDetails } from "./tmdb";

const reviewSchema = z.object({
  checked: z.string().optional(),
  skipped: z.array(z.number()).default([]),
  candidates: z
    .array(
      z.object({
        id: z.string().regex(/^\d{5,12}$/),
        title: z.string(),
        year: z.string(),
        type: z.literal("tv"),
        subtitle: z.string().optional(),
        episodes: z.number().optional(),
      }),
    )
    .default([]),
  years: z.record(z.string(), z.string()).default({}),
});
function parse(raw: string | null) {
  try {
    return reviewSchema.parse(JSON.parse(raw ?? "{}"));
  } catch {
    return reviewSchema.parse({});
  }
}
async function query(id?: number) {
  await ensureMigrated();
  return db
    .select({
      id: m.id,
      title: m.title,
      originalTitle: m.originalTitle,
      tmdbId: m.tmdbId,
      poster: m.posterPath,
      releaseDate: m.releaseDate,
      url: m.doubanUrl,
      raw: m.doubanSeasons,
      review: m.seasonReview,
      progress: tv.seasonDetails,
      total: tv.totalSeasons,
      rating: m.doubanRating,
      votes: m.doubanVotes,
    })
    .from(m)
    .innerJoin(tv, eq(tv.mediaItemId, m.id))
    .where(and(eq(m.mediaType, "tv"), gt(tv.totalSeasons, 1), id ? eq(m.id, id) : undefined))
    .orderBy(m.id);
}
type Series = Awaited<ReturnType<typeof query>>[number];
function seasonRows(row: Series) {
  const review = parse(row.review);
  const data = readDoubanSeasons(row.raw);
  const first = row.url ? { season: 1, url: row.url, rating: row.rating, votes: row.votes } : undefined;
  const links = first ? [first, ...data.entries] : data.entries;
  const targets = readSeasons(row.progress).filter((s) => !data.whole || s.season_number === 1);
  return targets.map((s) => {
    const season = s.season_number;
    const target: SeasonTarget = {
      title: row.title,
      originalTitle: row.originalTitle,
      name: s.name,
      season,
      episodes: s.episode_count,
      year:
        review.years[season] ||
        s.air_date?.slice(0, 4) ||
        (season === 1 ? row.releaseDate?.slice(0, 4) : "") ||
        "",
    };
    const bound = links.find((e) => e.season === season);
    const choices = review.candidates.filter(
      (c) =>
        !links.some((e) => e.url === normalizeDoubanUrl(c.id)) &&
        (!candidateSeason(c) || candidateSeason(c) === season),
    );
    const match = uniqueSeasonMatch(target, review.candidates);
    const candidates = choices
      .map((c) => assessSeason(target, c))
      .sort((a, b) => a.issues.length - b.issues.length)
      .slice(0, 5);
    const automatic = match && choices.some((c) => c.id === match.id) && !data.whole && season > 1 ? match : null;
    return {
      ...target,
      bound,
      candidates,
      automatic,
      skipped: review.skipped.includes(season),
      whole: data.whole,
    };
  });
}
export function presentSeries(row: Series) {
  return {
    id: row.id,
    title: row.title,
    poster: row.poster,
    checked: parse(row.review).checked,
    seasons: seasonRows(row),
  };
}
export type ReviewRow = ReturnType<typeof presentSeries>;
export async function reviewList() {
  return (await query()).map(presentSeries);
}

export const reviewInput = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("scan"), id: z.number().int().positive() }),
  z.object({
    mode: z.literal("bind"),
    id: z.number().int().positive(),
    season: z.number().int().positive(),
    url: z.string().max(300),
  }),
  z.object({
    mode: z.literal("skip"),
    id: z.number().int().positive(),
    season: z.number().int().positive(),
    skip: z.boolean(),
  }),
]);
export async function updateReview(input: z.infer<typeof reviewInput>) {
  const [row] = await query(input.id);
  if (!row) throw new Error("找不到多季剧集");
  const review = parse(row.review);
  const data = readDoubanSeasons(row.raw);
  const guard = and(
    eq(m.id, row.id),
    eq(m.tmdbId, row.tmdbId),
    sql`${m.doubanSeasons} IS ${row.raw}`,
    sql`${m.doubanUrl} IS ${row.url}`,
    sql`${m.seasonReview} IS ${row.review}`,
  );
  const patch: Partial<typeof m.$inferInsert> = {};
  const changed: number[] = [];
  const { douban_proxy_url: proxyUrl } = await configValues(["douban_proxy_url"]);
  if (input.mode === "scan") {
    if (data.whole) throw new Error("全剧共用条目已锁定");
    const details = await getMediaDetails("tv", row.tmdbId, { credits: false });
    if (details.id !== row.tmdbId || !details.seasons?.length) throw new Error("未取得 TMDB 季表");
    const years: Record<string, string> = {};
    const valid = new Set<number>();
    for (const s of details.seasons) {
      if (s.air_date) years[s.season_number] = s.air_date.slice(0, 4);
      const old = readSeasons(row.progress).find((e) => e.season_number === s.season_number);
      if (
        old &&
        (!old.id || old.id === s.id) &&
        old.episode_count === s.episode_count &&
        s.air_date &&
        s.air_date <= new Date().toISOString().slice(0, 10)
      )
        valid.add(s.season_number);
    }
    review.years = years;
    review.candidates = (await lookupSubjects(row.title, proxyUrl))
      .filter((c) => c.type === "tv")
      .map((c) => ({ ...c, type: "tv" as const }))
      .slice(0, 16);
    // Some titles only return their first season in the general suggestions.
    // Try one season-specific query, retaining all conflicting candidates.
    const missing = seasonRows({ ...row, review: JSON.stringify(review) })
      .find(s => s.season > 1 && valid.has(s.season) && !s.bound && !s.skipped && !s.automatic && !s.candidates.length);
    if (missing) {
      const number = missing.season;
      const cn = number < 11 ? "〇一二三四五六七八九十"[number] : String(number);
      await new Promise(resolve=>setTimeout(resolve,2200));
      const more = await lookupSubjects(row.title + " 第" + cn + "季", proxyUrl);
      for (const c of more) {
        if (c.type === "tv" && !review.candidates.some(old => old.id === c.id)) review.candidates.push({ ...c, type:"tv" });
      }
    }
    review.checked = new Date().toISOString();
    const preview = seasonRows({ ...row, review: JSON.stringify(review) });
    for (const { season, automatic, skipped, bound } of preview) {
      if (!automatic || !valid.has(season) || skipped || bound) continue;
      const url = normalizeDoubanUrl(automatic.id)!;
      if (preview.filter((s) => s.automatic?.id === automatic.id).length !== 1) continue;
      data.entries.push({ season, url, rating: null, votes: null, checkedAt: null });
      changed.push(season);
    }
  } else {
    const target = seasonRows(row).find((s) => s.season === input.season);
    if (!target || target.bound || data.whole) throw new Error("该季已绑定或不再存在");
    if (input.mode === "skip") {
      review.skipped = review.skipped.filter((n) => n !== input.season);
      if (input.skip) review.skipped.push(input.season);
    } else {
      const url = normalizeDoubanUrl(input.url);
      if (!url || url === row.url || data.entries.some((e) => e.url === url))
        throw new Error("链接无效或已用于其他季");
      const stats = await fetchDoubanRating(url, { mediaType: "tv", proxyUrl }).catch(() => null);
      const rating = stats?.rating ?? null,
        votes = stats?.votes ?? null;
      const checkedAt = stats ? new Date().toISOString() : null;
      if (input.season === 1)
        Object.assign(patch, {
          doubanUrl: url,
          doubanRating: rating,
          doubanVotes: votes,
          doubanUpdatedAt: checkedAt,
        });
      else data.entries.push({ season: input.season, url, rating, votes, checkedAt });
      changed.push(input.season);
      review.skipped = review.skipped.filter((n) => n !== input.season);
    }
  }
  if (changed.length) {
    data.entries.sort((a, b) => a.season - b.season);
    patch.doubanSeasons = storeSeasons(data);
  }
  patch.seasonReview = JSON.stringify(review);
  const [written] = await db.update(m).set(patch).where(guard).returning({ id: m.id });
  if (!written) throw new Error("条目已变化，请刷新列表后重试");
  if (changed.length) {
    invalidateCatalog();
    await writeSystemLog("info", "season_match", "「" + row.title + "」绑定豆瓣季号 " + changed.join("、"), {
      id: row.id,
      mode: input.mode,
    });
  }
  return { row: presentSeries((await query(row.id))[0]), changed: changed.length };
}

export async function refreshBoundSeason(id: number, season: number) {
  const [row] = await query(id);
  if (!row?.raw) return null;
  const bindings = readDoubanSeasons(row.raw);
  const link = bindings.entries.find((e) => e.season === season);
  if (!link) return null;
  const { douban_proxy_url: proxyUrl } = await configValues(["douban_proxy_url"]);
  const stats = await fetchDoubanRating(link.url, { mediaType: "tv", proxyUrl });
  link.rating = stats.rating ?? link.rating;
  link.votes = stats.votes ?? link.votes;
  link.checkedAt = new Date().toISOString();
  const [written] = await db
    .update(m)
    .set({ doubanSeasons: storeSeasons(bindings) })
    .where(and(eq(m.id, id), eq(m.doubanSeasons, row.raw)))
    .returning({ id: m.id });
  if (!written) throw new Error("条目已变化，请刷新后重试");
  invalidateCatalog();
  return presentSeries((await query(id))[0]);
}

export async function scanDueSeries(deadline: number) {
  const cutoff = new Date(Date.now() - 7 * 86400000).toISOString();
  const due = (await reviewList())
    .filter(
      (r) =>
        (!r.checked || r.checked < cutoff) &&
        r.seasons.some((s) => !s.bound && !s.skipped && !s.whole && s.season > 1 && s.episodes > 0),
    )
    .sort((a, b) => (a.checked ?? "").localeCompare(b.checked ?? ""));
  let matched = 0;
  for (const row of due.slice(0, 3)) {
    if (Date.now() + 14000 > deadline) break;
    await new Promise((resolve) => setTimeout(resolve, 2300));
    const result = await updateReview({ mode: "scan", id: row.id });
    matched += result.changed;
  }
  return matched;
}

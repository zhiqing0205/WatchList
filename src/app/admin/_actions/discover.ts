"use server";

import { eq, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems as m, movieProgress, tvProgress, siteConfig } from "@/db/schema";
import { preferences, recommend, type Suggestion } from "@/lib/recommend";
import { relatedTitles } from "@/lib/tmdb";
import { readGenres } from "@/lib/progress";
import { requireAdmin } from "@/lib/admin";
import { configValues } from "@/lib/activity";

const genres: Record<number, string> = {
  28: "动作",
  12: "冒险",
  16: "动画",
  35: "喜剧",
  80: "犯罪",
  99: "纪录",
  18: "剧情",
  10751: "家庭",
  14: "奇幻",
  36: "历史",
  27: "恐怖",
  10402: "音乐",
  9648: "悬疑",
  10749: "爱情",
  878: "科幻",
  53: "惊悚",
  10752: "战争",
  37: "西部",
  10759: "动作冒险",
  10765: "科幻奇幻",
  10768: "战斗政治",
  10762: "儿童",
  10764: "真人秀",
  10767: "脱口秀",
};
const key = "private_hidden_suggestions";
async function exclusions(): Promise<string[]> {
  return JSON.parse((await configValues([key]))[key] || "[]");
}
export async function dismissSuggestion(id: string) {
  await requireAdmin();
  if (!/^(?:tv|movie)-\d+$/.test(id) && id !== "reset") throw new Error();
  await ensureMigrated();
  const value = JSON.stringify(id === "reset" ? [] : [...new Set([...(await exclusions()), id])].slice(-500));
  await db
    .insert(siteConfig)
    .values({ key, value })
    .onConflictDoUpdate({ target: siteConfig.key, set: { value } });
}
export async function getSuggestions(page: number) {
  await requireAdmin();
  await ensureMigrated();
  const rows = (
    await db
      .select({
        tmdbId: m.tmdbId,
        title: m.title,
        mediaType: m.mediaType,
        country: m.originCountry,
        rating: m.rating,
        status: m.status,
        genres: m.genres,
        watched: movieProgress.watched,
        episode: tvProgress.currentEpisode,
        last: sql<string | null>`(SELECT max(created_at) FROM progress_history WHERE media_item_id=${m.id}
       AND action IN ('episode_watched','movie_watched','rating_changed','status_changed'))`,
      })
      .from(m)
      .leftJoin(tvProgress, eq(tvProgress.mediaItemId, m.id))
      .leftJoin(movieProgress, eq(movieProgress.mediaItemId, m.id))
  ).map((row) => ({ ...row, genres: readGenres(row.genres), watched: !!row.watched || !!row.episode }));
  const { seeds, top } = preferences(rows);
  const batch = Math.max(0, Math.min(1000, Math.floor(page) || 0));
  const sources = (["tv", "movie"] as const).flatMap((type) => {
    const titles = seeds.filter((row) => row.mediaType === type);
    return Array.from({ length: Math.min(4, titles.length) }, (_, i) => titles[(batch * 4 + i) % titles.length]);
  });
  const hidden = await exclusions();
  const pool: Suggestion[] = [];
  const results = await Promise.allSettled(sources.map((s) => relatedTitles(s.mediaType, s.tmdbId)));
  results.forEach((result, i) => {
    if (result.status !== "fulfilled") return;
    const seed = sources[i];
    for (const [rank, r] of (result.value.results ?? []).entries()) {
      if (r.media_type && r.media_type !== seed.mediaType) continue;
      pool.push({
        tmdbId: r.id,
        mediaType: seed.mediaType,
        title: r.title || r.name || "",
        year: (r.first_air_date || r.release_date || "").slice(0, 4),
        poster: r.poster_path,
        score: r.vote_average || 0,
        overview: (r.overview || "").slice(0, 140),
        rank,
        country: "origin_country" in r && Array.isArray(r.origin_country) ? r.origin_country[0] : undefined,
        genres: (r.genre_ids || []).map((id) => genres[id]).filter(Boolean),
        from: seed.title,
      });
    }
  });
  const picks = recommend(rows, pool, hidden);
  return {
    count: seeds.length,
    top,
    picks: picks.slice(0, 60),
    hidden: hidden.length,
    failed: results.filter((r) => r.status === "rejected").length,
  };
}

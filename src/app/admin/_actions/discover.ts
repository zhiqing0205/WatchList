"use server";

import { eq, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems as m, movieProgress, tvProgress, siteConfig } from "@/db/schema";
import { candidateCountry, preferences, recommend, type Suggestion } from "@/lib/recommend";
import { discoverInCountry, relatedTitles } from "@/lib/tmdb";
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
export async function getLibraryIdentities() {
  await requireAdmin();
  await ensureMigrated();
  return db
    .select({
      tmdbId: m.tmdbId,
      title: m.title,
      originalTitle: m.originalTitle,
      releaseDate: m.releaseDate,
      mediaType: m.mediaType,
    })
    .from(m);
}
export async function getSuggestions(page: number) {
  await requireAdmin();
  await ensureMigrated();
  const rows = (
    await db
      .select({
        tmdbId: m.tmdbId,
        title: m.title,
        originalTitle: m.originalTitle,
        releaseDate: m.releaseDate,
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
    if (!titles.length) return [];
    const related = Array.from({ length: Math.min(2, titles.length) }, (_, i) => {
      const seed = titles[(batch * 2 + i) % titles.length];
      return {
        mediaType: type,
        title: seed.title,
        country: undefined,
        request: () => relatedTitles(type, seed.tmdbId),
      };
    });
    const valid =
      type === "tv"
        ? [16, 35, 80, 99, 18, 10751, 9648, 10759, 10765, 10768, 10762, 10764, 10767]
        : [28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 53, 10752, 37];
    const topGenres = preferences(rows.filter((r) => r.mediaType === type)).top;
    const ids = valid.filter((id) => topGenres.slice(0, 3).includes(genres[id]));
    const regions = ["CN", "CN", batch % 2 ? "HK" : "TW", "KR", "JP"].map((country, i) => ({
      mediaType: type,
      title: "",
      country,
      request: () =>
        discoverInCountry(type, country, ids, 1 + (country === "CN" ? (batch * 2 + i) % 16 : batch % 8)),
    }));
    return [...related, ...regions];
  });
  const hidden = await exclusions();
  const pool: Suggestion[] = [];
  const results = await Promise.allSettled(sources.map((s) => s.request()));
  results.forEach((result, i) => {
    if (result.status !== "fulfilled") return;
    const seed = sources[i];
    for (const [rank, r] of (result.value.results ?? []).entries()) {
      if (r.adult || !r.poster_path || (r.media_type && r.media_type !== seed.mediaType)) continue;
      if (!seed.title && !r.genre_ids?.some((id) => top.includes(genres[id]))) continue;
      pool.push({
        tmdbId: r.id,
        mediaType: seed.mediaType,
        title: r.title || r.name || "",
        originalTitle: r.original_title || r.original_name,
        year: (r.first_air_date || r.release_date || "").slice(0, 4),
        poster: r.poster_path,
        score: r.vote_average || 0,
        overview: (r.overview || "").slice(0, 140),
        rank,
        country: candidateCountry(r.origin_country?.[0], seed.country, r.original_language),
        genres: (r.genre_ids || []).map((id) => genres[id]).filter(Boolean),
        from: seed.title,
      });
    }
  });
  const picks = recommend(rows, pool, hidden);
  return {
    library: rows.map(({ tmdbId, title, originalTitle, releaseDate, mediaType }) => ({
      tmdbId,
      title,
      originalTitle,
      releaseDate,
      mediaType,
    })),
    count: seeds.length,
    top,
    picks,
    hidden: hidden.length,
    failed: results.filter((r) => r.status === "rejected").length,
  };
}

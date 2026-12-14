export type TasteItem = {
  tmdbId: number;
  title: string;
  mediaType: "movie" | "tv";
  genres: string[];
  country: string | null;
  rating: number | null;
  status: string;
  last: string | null;
  watched: boolean;
};
export function preferences(rows: TasteItem[]) {
  const genres = new Map<string, number>();
  const regions = new Map<string, number>();
  const seeds = [];
  for (const row of rows) {
    const seen = row.status === "completed" || row.status === "watching" || row.watched;
    if (!seen && !row.rating && row.status !== "dropped") continue;
    const strength =
      row.status === "dropped"
        ? -1
        : row.rating != null
          ? (row.rating - 5) / 2
          : row.status === "completed"
            ? 1
            : 0.6;
    if (strength > 0) seeds.push({ ...row, strength });
    for (const g of row.genres) genres.set(g, (genres.get(g) ?? 0) + strength);
    if (row.country) regions.set(row.country, (regions.get(row.country) ?? 0) + strength);
  }
  seeds.sort(
    (a, b) => b.strength - a.strength || (b.last ?? "").localeCompare(a.last ?? "") || b.tmdbId - a.tmdbId,
  );
  const top = [...genres.entries()]
    .filter((e) => e[1] > 0)
    .sort((a, b) => b[1] - a[1])
    .map((e) => e[0])
    .slice(0, 5);
  return { seeds, genres, regions, top };
}
export type Suggestion = {
  tmdbId: number;
  title: string;
  year: string;
  mediaType: "movie" | "tv";
  poster: string | null;
  score: number;
  overview: string;
  genres: string[];
  country?: string;
  from: string;
  rank: number;
};
export function recommend(rows: TasteItem[], pool: Suggestion[], hidden: string[]) {
  const profile = preferences(rows);
  const existing = new Set(rows.map((row) => row.tmdbId));
  const unique = new Map<string, Suggestion & { weight: number; reason: string }>();
  const excluded = new Set(hidden);
  for (const item of pool) {
    const key = item.mediaType + "-" + item.tmdbId;
    if (!item.title || existing.has(item.tmdbId) || excluded.has(key)) continue;
    const overlap = profile.top.filter((g) => item.genres.includes(g));
    const region = item.country && (profile.regions.get(item.country) ?? 0) > 0;
    const reason =
      "看过《" + item.from + "》" + (overlap.length ? " · 常看" + overlap.slice(0, 2).join("、") : "");
    const weight = item.score / 3 + 2 / (item.rank + 1) + overlap.length * 0.9 + (region ? 0.6 : 0);
    const prev = unique.get(key);
    if (prev) prev.weight += 0.75;
    else unique.set(key, { ...item, reason, weight });
  }
  return [...unique.values()].sort((a, b) => b.weight - a.weight);
}

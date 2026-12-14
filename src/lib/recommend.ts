export type TasteItem = {
  tmdbId: number;
  title: string;
  originalTitle?: string | null;
  releaseDate?: string | null;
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
  originalTitle?: string | null;
  releaseDate?: string | null;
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

export function regionGroup(country?: string) {
  if (["CN", "TW", "HK", "MO"].includes(country || "")) return "china";
  if (country === "KR" || country === "JP") return "jk";
  return "other";
}

// TMDB movie recommendations often omit origin_country. A filtered discovery
// query gives us a country. Language alone is only used as a regional clue.
export function candidateCountry(country?: string, filter?: string, language?: string) {
  if (country || filter) return country || filter;
  return language === "ja" ? "JP" : language === "ko" ? "KR" : undefined;
}

type Identity = Pick<TasteItem, "tmdbId" | "title" | "originalTitle" | "mediaType" | "releaseDate"> & {
  year?: string;
};
export function distinctTitles<T extends Identity>(library: Identity[], pool: T[]): T[] {
  const ids = new Set<number>();
  const names = new Map<string, Set<string>>();
  function admit(item: Identity) {
    if (ids.has(item.tmdbId)) return false;
    const keys = [item.title, item.originalTitle]
      .map((name) =>
        name
          ?.normalize("NFKC")
          .toLowerCase()
          .replace(/[\p{P}\p{Z}\s]/gu, "")
          .replace(/(?:第一季|第1季|season1|s01)$/, ""),
      )
      .filter(Boolean)
      .map((k) => item.mediaType + ":" + k);
    const year = item.releaseDate?.slice(0, 4) || item.year || "";
    const duplicate = keys.some((k) => {
      const years = names.get(k);
      return years && (!year || years.has("") || years.has(year));
    });
    ids.add(item.tmdbId);
    if (duplicate) return false;
    for (const k of keys) {
      if (!names.has(k)) names.set(k, new Set());
      names.get(k)!.add(year);
    }
    return true;
  }
  library.forEach(admit);
  return pool.filter(admit);
}
export function recommend(rows: TasteItem[], pool: Suggestion[], hidden: string[]) {
  const profile = preferences(rows);
  const existing = new Set(rows.map((row) => row.tmdbId));
  const unique = new Map<string, Suggestion & { weight: number; reason: string }>();
  const excluded = new Set(hidden);
  const maxAffinity = Math.max(1, ...profile.regions.values());
  for (const item of pool) {
    const key = item.mediaType + "-" + item.tmdbId;
    if (!item.title || existing.has(item.tmdbId) || excluded.has(key)) continue;
    const overlap = profile.top.filter((g) => item.genres.includes(g));
    const affinity = item.country ? (profile.regions.get(item.country) ?? 0) / maxAffinity : 0;
    const reason =
      [item.from ? "看过《" + item.from + "》" : "", overlap.length ? "常看" + overlap.slice(0, 2).join("、") : ""]
        .filter(Boolean)
        .join(" · ") || "同地区热门作品";
    const weight =
      Math.min(item.score, 9) / 3 +
      2 / (item.rank + 1) +
      1.5 * affinity +
      overlap.reduce((sum, g) => sum + 1.4 - profile.top.indexOf(g) * 0.18, 0);
    const prev = unique.get(key);
    if (prev) {
      prev.weight += 0.75;
      if (!prev.country && item.country) prev.country = item.country;
      if (item.from && !prev.from) {
        prev.from = item.from;
        prev.reason = reason;
      }
    } else unique.set(key, { ...item, reason, weight });
  }
  return distinctTitles(
    rows,
    [...unique.values()].sort((a, b) => b.weight - a.weight),
  );
}

type Ranked = ReturnType<typeof recommend>[number];
export type RegionFilter = "taste" | "china" | "jk" | "other";

// Mix after the movie/TV filter so that the same balance applies to each tab.
export function mixPicks(ranked: Ranked[], region: RegionFilter, type: string) {
  const eligible = ranked.filter((r) => !type || r.mediaType === type);
  if (region !== "taste") return eligible.filter((r) => regionGroup(r.country) === region);
  const domestic = eligible.filter((r) => regionGroup(r.country) === "china");
  const nearby = eligible.filter((r) => regionGroup(r.country) === "jk");
  const mixed: Ranked[] = [];
  let foreign = 0;
  while (domestic.length || nearby.length) {
    const slot = mixed.length % 12;
    const group = nearby.length && (!domestic.length || slot === 4 || slot === 10) ? nearby : domestic;
    // Vary both subject region and format when there are enough matches.
    const preferMovie = mixed.length % 3 === 2;
    let index = group.findIndex((r) => (r.mediaType === "movie") === preferMovie);
    if (group === nearby) {
      const country = foreign++ % 2 === 0 ? "KR" : "JP";
      const same = group.findIndex((r) => r.country === country && (r.mediaType === "movie") === preferMovie);
      const any = group.findIndex((r) => r.country === country);
      index = same >= 0 ? same : any >= 0 ? any : index;
    }
    mixed.push(group.splice(Math.max(index, 0), 1)[0]);
  }
  return mixed;
}

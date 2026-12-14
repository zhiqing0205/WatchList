export type DoubanCandidate = {
  id: string;
  title: string;
  type: "movie" | "tv";
  year: string;
  subtitle?: string;
  info?: string;
  episodes?: number;
  rating?: number;
  votes?: number;
};

export type DoubanTarget = {
  title: string;
  originalTitle: string | null;
  mediaType: "tv" | "movie";
  releaseDate: string | null;
  originCountry: string | null;
  firstSeasonEpisodes?: number;
};

const countries: Record<string, string[]> = {
  CN: ["中国大陆", "中国内地"], HK: ["中国香港", "香港"], TW: ["中国台湾", "台湾"],
  KR: ["韩国"], TH: ["泰国"], US: ["美国"], JP: ["日本"], GB: ["英国"],
  SG: ["新加坡"], FR: ["法国"], DE: ["德国"], ES: ["西班牙"],
};

function clean(name: string) {
  return name.normalize("NFKC").toLowerCase().replace(/[\u200B-\u200F\uFEFF\s·・：:、，,。'’_‐-]/gu, "");
}

// Only use explicit season markers. A sequel number or release year alone
// cannot identify a TV season.
export function candidateSeason(candidate: DoubanCandidate): number | null {
  if (candidate.type !== "tv") return null;
  for (const text of [candidate.title, candidate.subtitle ?? ""]) {
    const title = text.normalize("NFKC");
    const digits = title.match(/(?:第\s*0*(\d{1,3})\s*季|\b(?:season\s*|s)0*(\d{1,3})\b)/i);
    if (digits) return Number(digits[1] || digits[2]) || null;
    const chinese = title.replace(/\s/g, "").match(/第([一二三四五六七八九十]{1,3})季/);
    if (chinese) {
      const [a, b] = chinese[1].split("十");
      const digit = (n: string) => "〇一二三四五六七八九".indexOf(n);
      return b === undefined ? digit(a) || null : 10 * (digit(a) || 1) + digit(b);
    }
  }
  return null;
}

export function seasonCandidates(rows: DoubanCandidate[], selected: number) {
  const rank = (row: DoubanCandidate) => {
    const season = candidateSeason(row);
    if (season === selected) return 0;
    return season == null ? 1 : season + 1;
  };
  return [...rows].sort((a, b) => rank(a) - rank(b));
}

function hasTitle(target: DoubanTarget, candidate: DoubanCandidate) {
  if ((candidateSeason(candidate) ?? 1) > 1) return false;
  const names = [target.title, target.originalTitle ?? ""].map(clean).filter(Boolean);
  const options = [candidate.title, candidate.subtitle ?? ""].map(clean).filter(Boolean);
  const firstSeason = /(?:第[一1]季|season1|s0?1)$/iu;
  const otherSeason = /(?:第(?:[二三四五六七八九十百]+|[2-9]|\d{2,})季|(?:season|s)0?(?:[2-9]|\d{2,}))$/iu;
  // A matching original name must not turn a sequel into a first season.
  if (options.some(name => otherSeason.test(name)) && !names.some(name => otherSeason.test(name))) return false;
  // A generic untranslated series title is insufficient when the displayed
  // candidate is explicitly a later season.
  return options.some(name => names.includes(name) ||
    (target.mediaType === "tv" && firstSeason.test(name) && names.includes(name.replace(firstSeason, ""))));
}

export function matchDouban(target: DoubanTarget, candidates: DoubanCandidate[]) {
  const year = target.releaseDate?.slice(0, 4);
  if (!year || !/^\d{4}$/.test(year)) return null;
  const matches = new Map<string, DoubanCandidate>();
  for (const candidate of candidates) {
    if (!/^\d{5,12}$/.test(candidate.id) || candidate.year !== year || candidate.type !== target.mediaType) continue;
    if (!hasTitle(target, candidate)) continue;
    const region = candidate.info?.split("/")[0]?.trim();
    const expected = countries[target.originCountry ?? ""];
    if (region && expected && !expected.some(country => region.includes(country))) continue;
    if (candidate.episodes && target.firstSeasonEpisodes && candidate.episodes !== target.firstSeasonEpisodes) continue;
    matches.set(candidate.id, candidate);
  }
  if (matches.size !== 1) return null;
  return [...matches.values()][0];
}

export function parseDoubanSearch(response: unknown): DoubanCandidate[] {
  const data = response as { banned?: unknown; subjects?: { items?: unknown[] } } | null;
  if (data?.banned || !Array.isArray(data?.subjects?.items)) throw new Error("豆瓣搜索暂不可用，请稍后重试");
  const candidates: DoubanCandidate[] = [];
  for (const row of data.subjects.items) {
    const { target_type: type, target } = (row ?? {}) as {
      target_type?: string;
      target?: { id?: string; title?: string; year?: string; card_subtitle?: string; episodes_count?: number; rating?: { value?: number; count?: number } };
    };
    if ((type !== "tv" && type !== "movie") || typeof target?.title !== "string" || !target.title.trim() || !/^\d{5,12}$/.test(String(target.id))) continue;
    const score = Number(target.rating?.value);
    const votes = Number(target.rating?.count);
    const episodes = Number(target.episodes_count);
    candidates.push({
      type, id: String(target.id), title: target.title, year: String(target.year ?? ""),
      info: typeof target.card_subtitle === "string" ? target.card_subtitle : undefined,
      ...(type === "tv" && Number.isSafeInteger(episodes) && episodes > 0 ? { episodes } : {}),
      ...(score > 0 && score <= 10 ? { rating: Math.round(score * 10) / 10 } : {}),
      ...(votes > 0 && Number.isSafeInteger(votes) ? { votes } : {}),
    });
  }
  return candidates;
}

// Douban's title suggestions use type=movie for both movies and series.
// A non-empty episode field (including "unknow") identifies a series.
export function parseDoubanSuggestions(response: unknown): DoubanCandidate[] {
  if (!Array.isArray(response)) throw new Error("豆瓣搜索暂不可用，请稍后重试");
  const result: DoubanCandidate[] = [];
  for (const row of response) {
    if (row?.type !== "movie" || typeof row.title !== "string" || !row.title.trim() ||
        !/^\d{5,12}$/.test(String(row.id))) continue;
    const episodes = Number(row.episode);
    result.push({
      id: String(row.id), title: row.title, year: String(row.year ?? ""),
      type: row.episode ? "tv" : "movie",
      subtitle: typeof row.sub_title === "string" ? row.sub_title : undefined,
      ...(Number.isSafeInteger(episodes) && episodes > 0 ? { episodes } : {}),
    });
  }
  return result;
}

export type SeasonTarget = {
  title: string;
  originalTitle: string | null;
  season: number;
  name?: string;
  year: string;
  episodes: number;
};

export function assessSeason(target: SeasonTarget, candidate: DoubanCandidate) {
  const { season, episodes, year } = target;
  const names = [target.title, target.originalTitle ?? ""].map(clean).filter(Boolean);
  const suffix = /(?:第[一二三四五六七八九十百\d]+季|season0*\d+|s0*\d+)$/iu;
  const name = clean(candidate.title);
  const sub = clean(target.name ?? "").replace(/^第[一二三四五六七八九十百\d]+季/u, "");
  const number = candidateSeason(candidate);
  const same = names.includes(name.replace(suffix, ""));
  const named = sub.length >= 2 && names.some(base => name === base + sub || name === base + "之" + sub || name === base + season + sub || (sub.startsWith(base) && name === sub && name !== base));
  const numeric = names.some(base => !/\d$/.test(base) && name === base + season);
  const issues: string[] = [];
  if (candidate.type !== "tv" || !(same || named || numeric)) issues.push("剧名待核");
  if (number !== null && number !== season) issues.push("季号不符");
  if (number === null && !(numeric || named || (season === 1 && same))) issues.push("季号待核");
  if (!/^\d{4}$/.test(year) || year !== candidate.year) issues.push(year && candidate.year ? "年份不符" : "缺少年份");
  if (!episodes || episodes !== candidate.episodes) issues.push(episodes && candidate.episodes ? "集数不符" : "缺少集数");
  return { candidate, issues, exact: !issues.length };
}

export function uniqueSeasonMatch(target: SeasonTarget, candidates: DoubanCandidate[]) {
  const matches = candidates.filter(c => assessSeason(target, c).exact);
  return new Set(matches.map(c => c.id)).size === 1 ? matches[0] : null;
}

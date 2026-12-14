import { z } from "zod";
import type { TmdbMediaDetails } from "./tmdb";

const episode = z.object({
  season: z.number().int().positive(),
  number: z.number().int().positive(),
  date: z.string().nullable(),
});
const signal = z.object({
  latest: z.number().int().nonnegative(),
  full: z.boolean(),
  count: z.number().nonnegative(),
});
const schema = z.object({
  enabled: z.boolean().optional(),
  checked: z.string().optional(),
  read: z.string().optional(),
  last: episode.nullable().optional(),
  next: episode.nullable().optional(),
  state: z.enum(["连载中", "已完结", "已取消", "本季完结", "待播", "待确认"]).optional(),
  season: z.number().int().positive().optional(),
  mteam: signal.nullable().optional(),
  pansou: signal.nullable().optional(),
  errors: z.array(z.string()).default([]),
});
export type Monitor = z.infer<typeof schema>;
export function readMonitor(raw: string | null) {
  try {
    return schema.parse(JSON.parse(raw || "{}"));
  } catch {
    return schema.parse({});
  }
}
export function broadcast(details: TmdbMediaDetails, today: string) {
  function get(e: TmdbMediaDetails["last_episode_to_air"]) {
    return e && e.season_number > 0 && e.episode_number > 0
      ? { season: e.season_number, number: e.episode_number, date: e.air_date || null }
      : null;
  }
  const aired = get(details.last_episode_to_air);
  const last = aired && aired.date && aired.date <= today ? aired : null;
  const next = get(details.next_episode_to_air);
  const state: Monitor["state"] =
    details.status === "Canceled"
      ? "已取消"
      : details.status === "Ended" && !next && (!aired?.date || aired.date <= today)
        ? "已完结"
        : last && details.last_episode_to_air?.episode_type === "finale" && next?.season !== last.season
          ? "本季完结"
          : last
            ? "连载中"
            : details.first_air_date && details.first_air_date > today
              ? "待播"
              : "待确认";
  return { last, next, state };
}

function compact(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·:：._-]/g, "");
}

// Provider titles are hints only. In particular an "全集" upload cannot
// determine the broadcast status or the user's watch progress.
export function releaseHints(
  lines: string[],
  title: string,
  original: string | null,
  season: number,
  multi: boolean,
  total: number,
  year: string,
) {
  const names = [title, original || ""].map(compact).filter((n) => n.length >= 2);
  let latest = 0,
    full = false,
    count = 0;
  for (const value of new Set(lines)) {
    const line = value.normalize("NFKC").slice(0, 350);
    if (!names.some((n) => compact(line).includes(n)) || /预告|解说|花絮|剪辑|原声|trailer/i.test(line)) continue;
    const years = line.match(/\b(?:19|20)\d\d\b/g);
    if (year && years && !years.includes(year)) continue;
    const numbers = [...line.matchAll(/(?:S0*(\d{1,3})|第\s*0*(\d{1,3})\s*季)/gi)].map((m) =>
      Number(m[1] || m[2]),
    );
    const cn = line.match(/第([一二三四五六七八九十])季/);
    if (cn) numbers.push("〇一二三四五六七八九十".indexOf(cn[1]));
    if (numbers.some((n) => n !== season) || (multi && !numbers.length)) continue;
    const matches = [
      ...line.matchAll(
        /(?:更新?至|更到|已更|全|第|EP?)\s*0*(\d{1,4})(?:\s*[-~至]\s*(?:EP?)?0*(\d{1,4}))?(?:\s*[集话期]|(?!\d|\s*季))/gi,
      ),
    ];
    const ep = Math.max(
      0,
      ...matches.map((m) => Number(m[2] || m[1])).filter((n) => n > 0 && n < 1900 && (!total || n <= total)),
    );
    const pack = /全集|全\s*\d+\s*集|大结局|已完结|complete\b/i.test(line);
    if (!ep && !pack) continue;
    latest = Math.max(latest, ep);
    full ||= pack;
    count++;
  }
  return { latest, full, count };
}
export function monitorKey(m: Monitor) {
  return [
    m.state,
    m.last?.season,
    m.last?.number,
    m.season,
    m.mteam?.latest,
    m.mteam?.full,
    m.pansou?.latest,
    m.pansou?.full,
  ].join("|");
}
export function autoWatch(status: string) {
  return ["airing", "watching", "upcoming"].includes(status);
}

import { z } from "zod";

// Legacy columns describe the first season (or a single combined subject).
// Only additional seasons live here, never the watch progress or personal rating.
const entry = z.object({
  season: z.number().int().min(2).max(9999),
  url: z.string().regex(/^https:\/\/movie\.douban\.com\/subject\/\d{5,12}\/$/),
  rating: z.number().positive().max(10).nullable(),
  votes: z.number().int().positive().nullable(),
  checkedAt: z.string().datetime().nullable(),
});
export const seasonSchema = z.object({
  whole: z.boolean(),
  entries: z.array(entry).max(500),
}).refine(({ whole, entries }) =>
  (!whole || !entries.length) && new Set(entries.map(e => e.season)).size === entries.length &&
  new Set(entries.map(e => e.url)).size === entries.length);

export type DoubanSeasons = z.infer<typeof seasonSchema>;
export function readDoubanSeasons(raw?: string | null): DoubanSeasons {
  if (raw) {
    try { return seasonSchema.parse(JSON.parse(raw)); } catch { /* legacy or unavailable */ }
  }
  return { whole: false, entries: [] };
}

export function storeSeasons(data: DoubanSeasons) {
  return data.whole || data.entries.length ? JSON.stringify(data) : null;
}
export function scopeLabel(count?: number | null, raw?: string | null) {
  if ((count ?? 1) <= 1) return "";
  return readDoubanSeasons(raw).whole ? "全剧" : "第 1 季";
}

import { db, ensureMigrated } from "@/db";
import { ratingHistory, systemLogs, siteConfig } from "@/db/schema";
import { eq, desc, and, sql, inArray } from "drizzle-orm";

export async function writeSystemLog(
  level: "info" | "warn" | "error",
  action: string,
  message: string,
  detail?: Record<string, unknown>
) {
  await ensureMigrated();
  await db.insert(systemLogs).values({
    level,
    action,
    message,
    detail: detail ? JSON.stringify(detail) : null,
  });
}


export async function configValues(keys: string[]) {
  await ensureMigrated();
  const rows = await db.select().from(siteConfig).where(inArray(siteConfig.key, keys));
  return Object.fromEntries(rows.map(row => [row.key, row.value]));
}

export const RATING_CHANGE_THRESHOLD = 0.05;
const HISTORY_LIMIT = 30;

export async function recordRatingSnapshot(
  id: number,
  value: number | null,
  source: "tmdb" | "douban" = "tmdb"
) {
  if (!value || value < 0 || value > 10) return false;
  const exact = Math.round(value * 1000) / 1000;
  const sameSeries = and(eq(ratingHistory.mediaItemId, id), eq(ratingHistory.source, source));
  const latest = db.select({ value: ratingHistory.voteAverage }).from(ratingHistory)
    .where(sameSeries).orderBy(desc(ratingHistory.recordedAt), desc(ratingHistory.id)).limit(1);
  const [row] = await latest;
  if (row && Math.abs(row.value - exact) + 1e-8 < RATING_CHANGE_THRESHOLD) return false;
  await db.batch([
    db.insert(ratingHistory).values({ mediaItemId: id, voteAverage: exact, source }),
    db.delete(ratingHistory).where(and(sameSeries, sql`${ratingHistory.id} NOT IN (
      SELECT id FROM rating_history WHERE media_item_id = ${id} AND source = ${source}
      ORDER BY recorded_at DESC, id DESC LIMIT ${HISTORY_LIMIT}
    )`)),
  ]);
  return true;
}

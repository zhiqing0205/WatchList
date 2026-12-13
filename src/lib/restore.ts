import { getTableColumns } from "drizzle-orm";
import type { InStatement } from "@libsql/client";
import { mediaItems, tags, tvProgress, movieProgress, progressHistory, ratingHistory, mediaTags } from "@/db/schema";
import { seasonSchema } from "@/lib/douban-seasons";
import { normalizeDoubanUrl } from "@/lib/douban";

// Only these tables and columns may participate. Version 1 exports predate
// some nullable columns, so allow those to be absent in an older snapshot.
const tables = {
  media_items: mediaItems, tags, tv_progress: tvProgress, movie_progress: movieProgress,
  progress_history: progressHistory, rating_history: ratingHistory, media_tags: mediaTags,
};
const names = Object.keys(tables) as (keyof typeof tables)[];
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("备份缺少必要数据或格式有误，已取消恢复");
}

export function restoreStatements(text: string): InStatement[] {
  const data = JSON.parse(text);
  check(data?.version === 1 && data.tables && Object.keys(data.tables).length === names.length);
  const statements: InStatement[] = [...names].reverse().map(name => "DELETE FROM " + name);
  const media = new Map<number, string>();
  const progress = new Set<number>();
  const tagIds = new Set<number>();
  for (const table of names) {
    const columns = Object.entries(getTableColumns(tables[table]));
    const rows = data.tables[table];
    check(Array.isArray(rows));
    for (const row of rows) {
      check(row && typeof row === "object" && !Array.isArray(row));
      const fields = columns.filter(([key]) => Object.hasOwn(row, key));
      check(fields.length === Object.keys(row).length);
      for (const [key, col] of columns) {
        const value = row[key];
        if (value == null) {
          check(!col.notNull || key === "source" && value === undefined);
          continue;
        }
        check(typeof value === col.dataType);
        if (typeof value === "number") check(Number.isFinite(value));
        if (col.enumValues) check(col.enumValues.includes(value));
        if (col.name === "id" || col.name.endsWith("_id")) check(Number.isSafeInteger(value) && value > 0);
      }
      if (table === "media_items") {
        check(row.title.trim() && !media.has(row.id));
        if (row.doubanSeasons != null) seasonSchema.parse(JSON.parse(row.doubanSeasons));
        if (row.doubanUrl) check(normalizeDoubanUrl(row.doubanUrl));
        if (row.playUrl) check(!/^(javascript|data|vbscript):/i.test(row.playUrl.replace(/\s/g, "")));
        media.set(row.id, row.mediaType);
      } else if (table === "tags") {
        tagIds.add(row.id);
      } else {
        check(media.has(row.mediaItemId));
        if (table === "media_tags") check(tagIds.has(row.tagId));
        if (table === "tv_progress" || table === "movie_progress") {
          check(media.get(row.mediaItemId) === (table === "tv_progress" ? "tv" : "movie"));
          check(!progress.has(row.mediaItemId));
          progress.add(row.mediaItemId);
        }
      }
      statements.push({
        sql: "INSERT INTO " + table + " (" + fields.map(([, col]) => col.name).join(",") +
          ") VALUES (" + fields.map(() => "?").join(",") + ")",
        args: fields.map(([key]) => typeof row[key] === "boolean" ? Number(row[key]) : row[key]),
      });
    }
  }
  check(media.size > 0 && progress.size === media.size);
  return statements;
}

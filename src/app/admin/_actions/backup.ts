"use server";

import { db, client, ensureMigrated } from "@/db";
import { siteConfig } from "@/db/schema";
import { sql } from "drizzle-orm";
import { webdavTestConnection } from "@/lib/webdav";
import { backupToWebDAV as runBackup, exportData as readData, getWebDAVConfig } from "@/lib/backup";
import { requireAdmin } from "@/lib/admin";
import { revalidateAll } from "@/lib/invalidate";

export async function exportData() {
  await requireAdmin();
  return readData();
}

export async function backupToWebDAV() {
  await requireAdmin();
  return runBackup();
}

// ── Import data from JSON ─────────────────────────────────────────────

// Map camelCase keys to snake_case for SQLite columns
const camelToSnake: Record<string, string> = {
  tmdbId: "tmdb_id",
  mediaType: "media_type",
  originalTitle: "original_title",
  posterPath: "poster_path",
  backdropPath: "backdrop_path",
  releaseDate: "release_date",
  voteAverage: "vote_average",
  originCountry: "origin_country",
  playUrl: "play_url",
  doubanUrl: "douban_url",
  doubanRating: "douban_rating",
  doubanVotes: "douban_votes",
  doubanUpdatedAt: "douban_updated_at",
  sortOrder: "sort_order",
  isVisible: "is_visible",
  createdAt: "created_at",
  updatedAt: "updated_at",
  metadataUpdatedAt: "metadata_updated_at",
  mediaItemId: "media_item_id",
  currentSeason: "current_season",
  currentEpisode: "current_episode",
  totalSeasons: "total_seasons",
  seasonDetails: "season_details",
  watchedAt: "watched_at",
  tagId: "tag_id",
  recordedAt: "recorded_at",
};

function normalizeKeys(row: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    result[camelToSnake[key] || key] = value;
  }
  return result;
}

// Build an INSERT SQL string for a batch statement
function buildInsert(table: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return [];
  return rows.map((raw) => {
    const row = normalizeKeys(raw);
    const cols = Object.keys(row);
    const vals = cols.map((c) => {
      const v = row[c];
      if (v === null || v === undefined) return "NULL";
      if (typeof v === "number" || typeof v === "boolean") return String(Number(v));
      return `'${String(v).replace(/'/g, "''")}'`;
    });
    return `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(", ")}) VALUES (${vals.join(", ")})`;
  });
}

interface BackupPayload {
  version?: number;
  tables: Record<string, Record<string, unknown>[]>;
}

export async function importData(jsonString: string) {
  await requireAdmin();
  await ensureMigrated();

  const data: BackupPayload = JSON.parse(jsonString);
  if (!data.tables) {
    throw new Error("无效的备份文件：缺少 tables 字段");
  }

  const tableOrder = [
    "media_tags",
    "progress_history",
    "rating_history",
    "tv_progress",
    "movie_progress",
    "tags",
    "media_items",
  ];

  // Build batch: delete in FK-safe order, then insert in reverse order
  const stmts: string[] = [];
  for (const t of tableOrder) {
    stmts.push(`DELETE FROM \`${t}\``);
  }

  const insertOrder = [...tableOrder].reverse();
  for (const t of insertOrder) {
    const rows = data.tables[t];
    if (rows && rows.length > 0) {
      stmts.push(...buildInsert(t, rows));
    }
  }

  await client.batch(stmts.map((s) => ({ sql: s, args: [] })), "write");

  revalidateAll();
  return { success: true, message: "数据导入成功" };
}


export async function saveWebDAVConfig(data: { url: string; username: string; password: string }) {
  await requireAdmin();
  await ensureMigrated();
  await db.insert(siteConfig).values([
    { key: "webdav_url", value: data.url },
    { key: "webdav_username", value: data.username },
    { key: "webdav_password", value: data.password },
  ]).onConflictDoUpdate({
    target: siteConfig.key,
    set: { value: sql`excluded.value`, updatedAt: sql`datetime('now')` },
  });
  return { success: true };
}

export async function testWebDAVConnection() {
  await requireAdmin();
  const config = await getWebDAVConfig();
  if (!config) {
    return { ok: false, message: "请先填写并保存 WebDAV 配置" };
  }
  return webdavTestConnection(config);
}

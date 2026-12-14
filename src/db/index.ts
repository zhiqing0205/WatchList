import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

const client = createClient({
  url: process.env.TURSO_CONNECTION_URL || "file:local.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

export { client };
export const db = drizzle(client, { schema });

// Auto-migrate: create tables if they don't exist
const migrationStatements = [
  `CREATE TABLE IF NOT EXISTS \`media_items\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`tmdb_id\` integer NOT NULL,
    \`media_type\` text NOT NULL,
    \`title\` text NOT NULL,
    \`original_title\` text,
    \`overview\` text,
    \`poster_path\` text,
    \`backdrop_path\` text,
    \`release_date\` text,
    \`vote_average\` real,
    \`genres\` text,
    \`status\` text DEFAULT 'planned' NOT NULL,
    \`rating\` integer,
    \`notes\` text,
    \`play_url\` text,
    \`sort_order\` integer DEFAULT 0,
    \`is_visible\` integer DEFAULT true,
    \`created_at\` text DEFAULT (datetime('now')),
    \`updated_at\` text DEFAULT (datetime('now'))
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`media_items_tmdb_id_unique\` ON \`media_items\` (\`tmdb_id\`)`,
  `CREATE TABLE IF NOT EXISTS \`tags\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`name\` text NOT NULL,
    \`slug\` text NOT NULL,
    \`color\` text DEFAULT '#6366f1',
    \`sort_order\` integer DEFAULT 0
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`tags_slug_unique\` ON \`tags\` (\`slug\`)`,
  `CREATE TABLE IF NOT EXISTS \`media_tags\` (
    \`media_item_id\` integer NOT NULL,
    \`tag_id\` integer NOT NULL,
    PRIMARY KEY(\`media_item_id\`, \`tag_id\`),
    FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`tag_id\`) REFERENCES \`tags\`(\`id\`) ON UPDATE no action ON DELETE cascade
  )`,
  `CREATE TABLE IF NOT EXISTS \`movie_progress\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`media_item_id\` integer NOT NULL,
    \`watched\` integer DEFAULT false,
    \`watched_at\` text,
    \`updated_at\` text DEFAULT (datetime('now')),
    FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON UPDATE no action ON DELETE cascade
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`movie_progress_media_item_id_unique\` ON \`movie_progress\` (\`media_item_id\`)`,
  `CREATE TABLE IF NOT EXISTS \`tv_progress\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`media_item_id\` integer NOT NULL,
    \`current_season\` integer DEFAULT 1,
    \`current_episode\` integer DEFAULT 0,
    \`total_seasons\` integer,
    \`season_details\` text,
    \`updated_at\` text DEFAULT (datetime('now')),
    FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON UPDATE no action ON DELETE cascade
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`tv_progress_media_item_id_unique\` ON \`tv_progress\` (\`media_item_id\`)`,
  `CREATE TABLE IF NOT EXISTS \`site_config\` (
    \`key\` text PRIMARY KEY NOT NULL,
    \`value\` text,
    \`updated_at\` text DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS \`progress_history\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`media_item_id\` integer NOT NULL,
    \`action\` text NOT NULL,
    \`detail\` text,
    \`created_at\` text DEFAULT (datetime('now')),
    FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON UPDATE no action ON DELETE cascade
  )`,
  // Add origin_country column if missing
  `ALTER TABLE \`media_items\` ADD COLUMN \`origin_country\` text`,
  // Add metadata_updated_at column if missing
  `ALTER TABLE \`media_items\` ADD COLUMN \`metadata_updated_at\` text`,
  // Add Douban columns if missing
  `ALTER TABLE \`media_items\` ADD COLUMN \`douban_url\` text`,
  `ALTER TABLE \`media_items\` ADD COLUMN \`douban_rating\` real`,
  `ALTER TABLE \`media_items\` ADD COLUMN \`douban_votes\` integer`,
  `ALTER TABLE \`media_items\` ADD COLUMN \`douban_updated_at\` text`,
  `ALTER TABLE \`media_items\` ADD COLUMN \`douban_seasons\` text`,
  `ALTER TABLE \`media_items\` ADD COLUMN \`season_review\` text`,
  `ALTER TABLE \`media_items\` ADD COLUMN \`watch_monitor\` text`,
  // System logs table
  `CREATE TABLE IF NOT EXISTS \`system_logs\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`level\` text DEFAULT 'info' NOT NULL,
    \`action\` text NOT NULL,
    \`message\` text NOT NULL,
    \`detail\` text,
    \`created_at\` text DEFAULT (datetime('now'))
  )`,
  // Rating history table
  `CREATE TABLE IF NOT EXISTS \`rating_history\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`media_item_id\` integer NOT NULL,
    \`vote_average\` real NOT NULL,
    \`recorded_at\` text DEFAULT (datetime('now')),
    FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON UPDATE no action ON DELETE cascade
  )`,
  `CREATE INDEX IF NOT EXISTS \`progress_history_item_action\` ON progress_history (media_item_id, action)`,
  `CREATE INDEX IF NOT EXISTS \`media_visibility_status\` ON media_items (is_visible, media_type, status, sort_order DESC, release_date DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS \`system_logs_latest\` ON system_logs (created_at DESC, id DESC)`,
  // Add rating source column (tmdb | douban)
  `ALTER TABLE \`rating_history\` ADD COLUMN \`source\` text DEFAULT 'tmdb'`,
  `CREATE INDEX IF NOT EXISTS \`rating_item_source_time\` ON rating_history (media_item_id, source, recorded_at DESC, id DESC)`,
];

// Cold instances share the same schema check, including concurrent renders.
let migration: Promise<void> | undefined;

async function migrate() {
  const { rows } = await client.execute(`
    SELECT name FROM sqlite_master WHERE type IN ('table', 'index')
    UNION ALL SELECT 'media_items.' || name FROM pragma_table_info('media_items')
    UNION ALL SELECT 'rating_history.' || name FROM pragma_table_info('rating_history')
  `);
  const existing = new Set(rows.map((row) => String(row.name)));
  const pending = migrationStatements.filter((statement) => {
    const [, table, column] = statement.match(/ALTER TABLE `(\w+)` ADD COLUMN `(\w+)`/) ?? [];
    if (column) return !existing.has(`${table}.${column}`);
    const name = statement.match(/IF NOT EXISTS `(\w+)`/)?.[1];
    return !name || !existing.has(name);
  });
  if (pending.length) await client.batch(pending, "write");
}

export function ensureMigrated() {
  return (migration ??= migrate()
    .catch((error) => {
      // Another cold instance may have committed the same ALTER in the meantime.
      if (error instanceof Error && /duplicate column/i.test(error.message)) return migrate();
      throw error;
    })
    .catch((error) => {
      migration = undefined;
      throw error;
    }));
}

import { db, ensureMigrated } from "@/db";
import { mediaItems, tvProgress, movieProgress, tags, mediaTags, progressHistory, ratingHistory, siteConfig } from "@/db/schema";
import { sql } from "drizzle-orm";
import { webdavPut, type WebDAVConfig } from "@/lib/webdav";

export async function exportData() {
  await ensureMigrated();

  const [
    mediaItemsData,
    tvProgressData,
    movieProgressData,
    tagsData,
    mediaTagsData,
    progressHistoryData,
    ratingHistoryData,
  ] = await db.batch([
    db.select().from(mediaItems),
    db.select().from(tvProgress),
    db.select().from(movieProgress),
    db.select().from(tags),
    db.select().from(mediaTags),
    db.select().from(progressHistory),
    db.select().from(ratingHistory),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: {
      media_items: mediaItemsData,
      tv_progress: tvProgressData,
      movie_progress: movieProgressData,
      tags: tagsData,
      media_tags: mediaTagsData,
      progress_history: progressHistoryData,
      rating_history: ratingHistoryData,
    },
  };
}


export async function getWebDAVConfig(): Promise<WebDAVConfig | null> {
  await ensureMigrated();
  const rows = await db
    .select()
    .from(siteConfig)
    .where(
      sql`${siteConfig.key} IN ('webdav_url', 'webdav_username', 'webdav_password')`
    );

  const cfg: Record<string, string> = {};
  for (const r of rows) {
    if (r.value) cfg[r.key] = r.value;
  }

  if (!cfg.webdav_url || !cfg.webdav_username || !cfg.webdav_password) {
    return null;
  }

  return {
    url: cfg.webdav_url,
    username: cfg.webdav_username,
    password: cfg.webdav_password,
  };
}

export async function backupToWebDAV() {
  const config = await getWebDAVConfig();
  if (!config) {
    return { success: false, message: "WebDAV 未配置" };
  }

  const data = await exportData();
  const json = JSON.stringify(data, null, 2);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `watchlist-backup-${timestamp}.json`;

  await webdavPut(config, filename, json);

  // Update last backup time
  await db
    .insert(siteConfig)
    .values({
      key: "last_backup_time",
      value: new Date().toISOString(),
      updatedAt: sql`datetime('now')`,
    })
    .onConflictDoUpdate({
      target: siteConfig.key,
      set: { value: new Date().toISOString(), updatedAt: sql`datetime('now')` },
    });

  return { success: true, message: `备份成功：${filename}` };
}

"use server";

import { db, client, ensureMigrated } from "@/db";
import { siteConfig } from "@/db/schema";
import { sql } from "drizzle-orm";
import { webdavTestConnection } from "@/lib/webdav";
import { backupToWebDAV as runBackup, exportData as readData, getWebDAVConfig } from "@/lib/backup";
import { restoreStatements } from "@/lib/restore";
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

export async function importData(jsonString: string) {
  await requireAdmin();
  const statements = restoreStatements(jsonString);
  await ensureMigrated();
  await client.batch(statements, "write");
  revalidateAll();
  return { success: true, message: "数据导入成功" };
}


export async function saveWebDAVConfig(data: { url: string; username: string; password: string }) {
  await requireAdmin();
  await ensureMigrated();
  if (!data.password) {
    const old = await getWebDAVConfig();
    if (old && (old.url !== data.url || old.username !== data.username)) {
      throw new Error("修改备份地址或用户名时请重新输入密码");
    }
  }
  await db.insert(siteConfig).values([
    { key: "webdav_url", value: data.url },
    { key: "webdav_username", value: data.username },
    ...(data.password ? [{ key: "webdav_password", value: data.password }] : []),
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

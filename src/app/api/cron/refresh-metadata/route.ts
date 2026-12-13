import { NextResponse } from "next/server";
import { refreshMetadata } from "@/lib/metadata";
import { runDoubanMaintenance } from "@/lib/douban-sync";
import { writeSystemLog } from "@/lib/activity";
import { backupToWebDAV } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 minutes max for free tier

export async function GET(request: Request) {
  // Verify cron secret to prevent unauthorized access
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const start = Date.now();
    const result = await refreshMetadata(undefined, start + 205_000);
    const douban = await runDoubanMaintenance(start + 258_000).catch(async () => {
      await writeSystemLog("warn", "douban_cron_sync", "本次豆瓣同步未完成，其他元数据已保留");
      return null;
    });

    // Auto-backup after metadata refresh (isolated — failure won't affect cron response)
    let backup: { success: boolean; message: string } | { success: false; message: string } = {
      success: false,
      message: "skipped",
    };
    try {
      backup = await backupToWebDAV();
    } catch (e) {
      backup = {
        success: false,
        message: e instanceof Error ? e.message : String(e),
      };
    }

    return NextResponse.json({
      ok: true,
      ...result,
      douban,
      backup,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "元数据任务失败，请查看服务日志" },
      { status: 500 }
    );
  }
}

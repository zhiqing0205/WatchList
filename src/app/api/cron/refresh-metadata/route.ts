import { NextResponse } from "next/server";
import { configValues } from "@/lib/activity";
import { monitorDue } from "@/lib/monitor";
import { scanDueSeries } from "@/lib/season-review";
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
    const monitoring = await monitorDue(start + 65_000).catch(async () => {
      await writeSystemLog("warn", "monitor_check", "追剧监控未完成，其他同步继续");
      return null;
    });
    const result = await refreshMetadata(undefined, start + 185_000);
    const douban = await runDoubanMaintenance(start + 258_000).catch(async () => {
      await writeSystemLog("warn", "douban_cron_sync", "本次豆瓣同步未完成，其他元数据已保留");
      return null;
    });

    const flags = await configValues(["auto_match_douban"]);
    const seasonMatches = flags.auto_match_douban !== "false" && douban && !douban.paused
      ? await scanDueSeries(start + 278_000).catch(async () => {
        await writeSystemLog("warn", "season_match", "分季核对暂不可用，已有绑定保留");
        return null;
      }) : null;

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
      douban, monitoring, seasonMatches,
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

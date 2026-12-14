"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { monitorItem } from "@/lib/monitor";
import { SourceError } from "@/lib/source-results";
import { configInput, prepareSource, searchSource, sourceStatus } from "@/lib/monitor-sources";

export async function updateMonitor(id: number, action: "check" | "read" | "enable" | "disable") {
  await requireAdmin();
  if (!Number.isSafeInteger(id) || id < 1 || !["check", "read", "enable", "disable"].includes(action))
    throw new Error();
  return monitorItem(id, action);
}

export async function readSourceStatus() {
  await requireAdmin();
  return sourceStatus();
}
export async function sourceAction(mode: "test" | "save", values: z.infer<typeof configInput>) {
  await requireAdmin();
  const input = configInput.safeParse(values);
  if (!input.success || !["test", "save"].includes(mode)) return { error: "请核对配置格式" };
  try {
    const config = await prepareSource(input.data, mode === "save");
    if (mode === "save") return { config: await sourceStatus() };
    const rows = await searchSource(input.data.name, config, "唐朝诡事录");
    if (!rows) return { error: "请先填写配置" };
    return { message: "连接成功，返回 " + rows.length + " 条搜索结果" };
  } catch (e) {
    if (e instanceof SourceError) return { error: e.message };
    const code = e instanceof Error && "code" in e ? String(e.code) : "";
    if (["ENOTFOUND", "EAI_AGAIN"].includes(code)) return { error: "域名解析失败，请核对地址" };
    if (["ETIMEDOUT", "ABORT_ERR"].includes(code)) return { error: "连接超时，请确认部署节点可访问来源" };
    if (code.includes("CERT")) return { error: "无法验证服务的 HTTPS 证书" };
    return { error: mode === "save" ? "保存失败，原配置未改动" : "网络连接失败，请检查服务可用性" };
  }
}

"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { monitorItem } from "@/lib/monitor";
import { configInput, getSources, saveSources, searchSource, sourceStatus } from "@/lib/monitor-sources";

export async function updateMonitor(id: number, action: "check" | "read" | "enable" | "disable") {
  await requireAdmin();
  if (!Number.isSafeInteger(id) || id < 1 || !["check", "read", "enable", "disable"].includes(action))
    throw new Error();
  return monitorItem(id, action);
}
export async function updateSources(values: z.infer<typeof configInput>) {
  await requireAdmin();
  const input = configInput.safeParse(values);
  if (!input.success) return { error: "请核对密钥和地址" };
  const error = await saveSources(input.data);
  if (error) return { error };
  return { config: await sourceStatus() };
}
export async function testSource(name: "mteam" | "pansou") {
  await requireAdmin();
  if (name !== "mteam" && name !== "pansou") throw new Error();
  const config = await getSources();
  try {
    const rows = await searchSource(name, config, "唐朝诡事录");
    return rows ? "连接成功，返回 " + rows.length + " 项" : "请先保存配置";
  } catch (e) {
    const code = e instanceof Error ? e.message.match(/^服务返回 (\d+)$/)?.[1] : null;
    return code ? "服务返回 " + code + "，请检查权限和密钥" : "连接失败，请检查地址、凭据与服务可用性";
  }
}

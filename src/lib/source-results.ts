import { z } from "zod";

export type SourceName = "mteam" | "pansou";
export class SourceError extends Error {}

const envelope = z.object({
  code: z.union([z.string(), z.number()]).optional(),
  data: z.unknown().optional(),
  success: z.boolean().optional(),
});
const torrents = z.object({
  data: z.array(z.object({ name: z.string(), smallDescr: z.string().nullish() })),
});
const pan = z.object({
  merged_by_type: z.record(z.string(), z.array(z.object({ note: z.string().nullish() })).nullish()).nullish(),
  results: z.array(z.object({ title: z.string().nullish(), content: z.string().nullish() })).nullish(),
  total: z.number().optional(),
});

export function titles(source: SourceName, value: unknown) {
  const parsed = envelope.safeParse(value);
  if (!parsed.success) throw new SourceError("响应格式异常，请检查 API 地址");
  const { code, data, success } = parsed.data;
  if (success === false || (code !== undefined && !["0", "200", "SUCCESS"].includes(String(code)))) {
    const number = /^\d{1,8}$/.test(String(code)) ? "（代码 " + code + "）" : "";
    throw new SourceError("服务拒绝请求" + number + "，请检查认证和接口权限");
  }
  if (source === "mteam") {
    const response = torrents.safeParse(data);
    if (!response.success) throw new SourceError("M-Team 未返回搜索列表");
    return response.data.data.map((i) => i.name + " " + (i.smallDescr ?? ""));
  }
  const response = pan.safeParse(data ?? value);
  if (!response.success) throw new SourceError("PanSou 响应格式异常，请确认服务版本");
  const { merged_by_type, results, total } = response.data;
  if (!merged_by_type && !results && total !== 0) throw new SourceError("PanSou 未返回搜索结果，请检查接口路径");
  const merged = Object.values(merged_by_type ?? {})
    .flatMap((group) => group ?? [])
    .map((i) => i.note || "")
    .filter(Boolean);
  return merged.length ? merged : (results ?? []).map((i) => i.title || i.content || "").filter(Boolean);
}

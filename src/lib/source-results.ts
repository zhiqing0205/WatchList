import { z } from "zod";

export type SourceName = "mteam" | "pansou";
export class SourceError extends Error {}

const envelope = z.object({
  code: z.union([z.string(), z.number()]).optional(),
  data: z.unknown().optional(),
  success: z.boolean().optional(),
});

const flexible = z.union([z.string(), z.number()]).nullish().catch(null);
const torrents = z.object({
  data: z.array(
    z.object({
      name: z.string(),
      smallDescr: z.string().nullish(),
      id: flexible,
      size: flexible,
      status: z.object({ seeders: flexible }).nullish().catch(null),
    }),
  ),
});
const link = z.object({
  note: z.string().nullish(),
  url: z.string().nullish(),
  password: z.string().nullish(),
  type: z.string().nullish(),
  source: z.string().nullish().catch(null),
});
const pan = z.object({
  merged_by_type: z.record(z.string(), z.array(link).nullish()).nullish(),
  results: z
    .array(
      z.object({
        title: z.string().nullish(),
        content: z.string().nullish(),
        links: z.array(link).nullish().catch(null),
      }),
    )
    .nullish(),
  total: z.number().optional(),
});
function unpack(value: unknown) {
  const parsed = envelope.safeParse(value);
  if (!parsed.success) throw new SourceError("响应格式异常，请检查 API 地址");
  const { code, data, success } = parsed.data;
  if (success === false || (code !== undefined && !["0", "200", "SUCCESS"].includes(String(code)))) {
    const number = /^\d{1,8}$/.test(String(code)) ? "（代码 " + code + "）" : "";
    throw new SourceError("服务拒绝请求" + number + "，请检查认证和接口权限");
  }

  return data;
}
function mteamData(value: unknown) {
  const response = torrents.safeParse(unpack(value));
  if (!response.success) throw new SourceError("M-Team 未返回搜索列表");
  return response.data.data;
}
function panData(value: unknown) {
  const response = pan.safeParse(unpack(value) ?? value);
  if (!response.success) throw new SourceError("PanSou 响应格式异常，请确认服务版本");
  const { merged_by_type, results, total } = response.data;
  if (!merged_by_type && !results && total !== 0) throw new SourceError("PanSou 未返回搜索结果，请检查接口路径");
  return response.data;
}

export function titles(source: SourceName, value: unknown) {
  if (source === "mteam") return mteamData(value).map((i) => i.name + " " + (i.smallDescr ?? ""));
  const { merged_by_type, results } = panData(value);
  const merged = Object.values(merged_by_type ?? {})
    .flatMap((group) => group ?? [])
    .map((i) => i.note || "")
    .filter(Boolean);
  return merged.length ? merged : (results ?? []).map((i) => i.title || i.content || "").filter(Boolean);
}

export type SourceHit = { title: string; detail: string; url: string | null; password?: string; channel?: string };
const drives: Record<string, string> = {
  "guangyapan.com": "光鸭云盘",
  "pan.quark.cn": "夸克",
  "pan.baidu.com": "百度网盘",
  "yun.baidu.com": "百度网盘",
  "alipan.com": "阿里云盘",
  "aliyundrive.com": "阿里云盘",
  "cloud.189.cn": "天翼云盘",
  "pan.xunlei.com": "迅雷",
  "pan.uc.cn": "UC 网盘",
  "drive.uc.cn": "UC 网盘",
  "115.com": "115",
  "115cdn.com": "115",
  "anxia.com": "115",
  "123pan.com": "123 云盘",
  "123865.com": "123 云盘",
  "123684.com": "123 云盘",
  "123685.com": "123 云盘",
  "123912.com": "123 云盘",
  "123pan.cn": "123 云盘",
  "123592.com": "123 云盘",
  "caiyun.139.com": "移动云盘",
  "yun.139.com": "移动云盘",
  "drive.google.com": "Google Drive",
  "onedrive.live.com": "OneDrive",
  "1drv.ms": "OneDrive",
  "share.weiyun.com": "微云",
};
const driveNames = new Map(
  Object.entries({
    quark: "夸克",
    baidu: "百度网盘",
    aliyun: "阿里云盘",
    ali: "阿里云盘",
    alipan: "阿里云盘",
    "115": "115",
    "123": "123 云盘",
    "123pan": "123 云盘",
    tianyi: "天翼云盘",
    xunlei: "迅雷",
    uc: "UC 网盘",
    mobile: "移动云盘",
    magnet: "磁力",
    guangya: "光鸭云盘",
    others: "其他",
  }),
);

function channelName(source?: string | null) {
  const value = source?.trim().match(/^(plugin|tg|channel|telegram):([@a-z0-9_.\-\u4e00-\u9fa5]{1,64})$/i);
  return value ? (value[1].toLowerCase() === "plugin" ? "插件 · " : "频道 · ") + value[2] : undefined;
}

const torrentId = /^urn:(?:btih:(?:[a-f0-9]{40}|[a-z2-7]{32})|btmh:1220[a-f0-9]{64})$/i;

function sharedLink(raw?: string | null) {
  if (!raw || raw.length > 8192) return null;
  const value = raw.trim();
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "magnet:") {
      if (!/^magnet:\?/i.test(value) || !url.searchParams.getAll("xt").some((id) => torrentId.test(id)))
        return null;
      return { site: "磁力", url: url.href };
    }
    const host = url.hostname.replace(/^www\./, "");
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !Object.hasOwn(drives, host)
    )
      return null;
    url.protocol = "https:";
    return { site: drives[host], url: url.href };
  } catch {
    return null;
  }
}
function text(raw?: string | null) {
  return (raw || "")
    .replace(/<[^>]*>|https?:\/\/\S+|magnet:\?\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

// Only return display fields, validated share links and M-Team detail pages.
export function searchHits(source: SourceName, value: unknown): SourceHit[] {
  if (source === "mteam")
    return mteamData(value).map((i) => {
      const bytes = Number(i.size);
      const seeds = i.status?.seeders;
      return {
        title: text(i.name),
        detail: [
          bytes > 0 && Number.isFinite(bytes) ? (bytes / 2 ** 30).toFixed(2) + " GB" : "",
          seeds != null && /^\d+$/.test(String(seeds)) ? seeds + " 做种" : "",
          text(i.smallDescr),
        ]
          .filter(Boolean)
          .join(" · "),
        url: /^[1-9]\d{0,19}$/.test(String(i.id)) ? "https://kp.m-team.cc/detail/" + i.id : null,
      };
    });
  const { merged_by_type, results } = panData(value);
  const found = new Map<string, SourceHit>();
  function append(i: z.infer<typeof link>, type: string) {
    const share = sharedLink(i.url);
    const title = text(i.note);
    if (!title && !share) return;
    const key = share?.url || type + "-" + title;
    if (found.has(key)) return;
    found.set(key, {
      title: title || "查看分享",
      detail: share?.site || driveNames.get(type.toLowerCase()) || "其他",
      ...(channelName(i.source) ? { channel: channelName(i.source) } : {}),
      url: share?.url ?? null,
      password: share && i.password && /^[a-z0-9_-]{1,16}$/i.test(i.password) ? i.password : undefined,
    });
  }
  for (const [type, group] of Object.entries(merged_by_type ?? {})) for (const i of group ?? []) append(i, type);
  if (!found.size)
    for (const result of results ?? []) {
      for (const item of result.links?.length ? result.links : [{}])
        append({ ...item, note: result.title || item.note || result.content }, item.type || "网盘");
    }
  return [...found.values()].sort((a, b) => Number(!!b.url) - Number(!!a.url)).slice(0, 600);
}

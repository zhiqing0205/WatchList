import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { request } from "node:https";
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { searchHits, SourceError, titles, type SourceName } from "./source-results";
import { db } from "@/db";
import { siteConfig } from "@/db/schema";
import { configValues } from "./activity";

const key = "private_source_config";
const common = { clear: z.boolean().optional() };
export const configInput = z.discriminatedUnion("name", [
  z.object({ name: z.literal("mteam"), mteam: z.string().trim().max(1024), ...common }),
  z.object({
    name: z.literal("pansou"),
    url: z.string().trim().max(500),
    token: z.string().trim().max(4096),
    clearToken: z.boolean().optional(),
    ...common,
  }),
]);
type Secrets = { mteam: string; url: string; token: string };
function encryptionKey() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("缺少 AUTH_SECRET");
  return createHash("sha256")
    .update("watchlist-sources-v1/" + secret)
    .digest();
}
function encrypt(data: Secrets) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}
function decode(raw: string | null): Secrets {
  if (!raw) return { mteam: "", url: "", token: "" };
  const b = Buffer.from(raw, "base64");
  const d = createDecipheriv("aes-256-gcm", encryptionKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
}
export function panEndpoint(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    ipaddr.isValid(url.hostname.replace(/^\[|\]$/g, "")) ||
    !url.hostname.includes(".")
  )
    throw new Error("请使用公网 HTTPS 域名");
  url.pathname = url.pathname.replace(/\/+$/, "").replace(/\/api(?:\/search)?$/, "") + "/api/search";
  return url;
}
type Draft = z.infer<typeof configInput>;
export async function prepareSource(input: Draft, persist: boolean) {
  const previous = (await configValues([key]))[key] ?? null;
  let old: Secrets;
  try {
    old = decode(previous);
  } catch {
    throw new SourceError("现有配置无法解密，请检查 AUTH_SECRET，原数据已保留");
  }
  const next = { ...old };
  if (input.name === "mteam") {
    if (persist && process.env.MTEAM_API_KEY) throw new SourceError("M-Team 使用环境变量，请在部署设置修改");
    next.mteam = input.clear ? "" : input.mteam || old.mteam;
    if (!input.clear && !next.mteam && !process.env.MTEAM_API_KEY) throw new SourceError("请填写 M-Team API Key");
  } else {
    if (persist && process.env.PANSOU_URL) throw new SourceError("PanSou 使用环境变量，请在部署设置修改");
    if (input.clear) {
      next.url = "";
      next.token = "";
    } else if (!process.env.PANSOU_URL) {
      let endpoint;
      try {
        endpoint = panEndpoint(input.url);
      } catch {
        throw new SourceError("请填写不含查询参数的公网 HTTPS 地址");
      }
      const unchanged = !!old.url && panEndpoint(old.url).href === endpoint.href;
      if (old.token && !unchanged && !input.token && !input.clearToken)
        throw new SourceError("更换服务时请重新输入令牌，或勾选不使用令牌");
      next.url = input.url;
      next.token = input.clearToken
        ? ""
        : input.token.replace(/^Bearer\s+/i, "").trim() || (unchanged ? old.token : "");
    }
  }
  if (persist) {
    const value = encrypt(next);
    const result = previous
      ? await db
          .update(siteConfig)
          .set({ value })
          .where(and(eq(siteConfig.key, key), eq(siteConfig.value, previous)))
          .returning({ key: siteConfig.key })
      : await db
          .insert(siteConfig)
          .values({ key, value })
          .onConflictDoNothing()
          .returning({ key: siteConfig.key });
    if (!result.length) throw new SourceError("其他页面刚更新过配置，请刷新后再保存");
  }
  return effective(next);
}
export async function getSources() {
  const value = (await configValues([key]))[key];
  try {
    return effective(decode(value));
  } catch {
    return effective(null);
  }
}
function effective(settings: Secrets | null) {
  const envUrl = process.env.PANSOU_URL?.trim();
  return {
    mteam: process.env.MTEAM_API_KEY?.trim() || settings?.mteam || "",
    url: envUrl || settings?.url || "",
    token: envUrl ? process.env.PANSOU_TOKEN?.trim() || "" : settings?.token || "",
    locked: !settings,
  };
}
export async function sourceStatus() {
  const s = await getSources();
  return {
    mteam: !!s.mteam,
    url: s.url,
    token: !!s.token,
    envM: !!process.env.MTEAM_API_KEY,
    envP: !!process.env.PANSOU_URL,
    locked: s.locked,
  };
}

// Resolve once and pin the public address for the TLS connection. Never
// forward credentials through a redirect or include error bodies in logs.
async function post(url: URL, headers: Record<string, string>, body: object): Promise<unknown> {
  const signal = AbortSignal.timeout(16000);
  const records = await Promise.race([
    lookup(url.hostname, { all: true, family: 4 }),
    new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new Error()), { once: true })),
  ]);
  if (!records.length || records.some((r) => ipaddr.process(r.address).range() !== "unicast"))
    throw new SourceError("服务地址未解析到公网 IPv4，请检查服务器 DNS");
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        agent: false,
        family: 4,
        signal,
        lookup: (_host, _options, callback) => callback(null, records[0].address, 4),
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": "WatchList/1.0",
          "Accept-Encoding": "identity",
          ...headers,
        },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          const status = res.statusCode ?? 0;
          const note =
            status >= 300 && status < 400
              ? "接口发生跳转，已停止转发凭据"
              : [401, 403].includes(status)
                ? "服务拒绝认证，请核对密钥和权限"
                : status === 404
                  ? "未找到搜索接口"
                  : status === 429
                    ? "请求频繁，请稍后重试"
                    : "服务暂不可用";
          reject(new SourceError("HTTP " + status + " · " + note));
          return;
        }
        const chunks: Buffer[] = [];
        let bytes = 0;
        res.on("error", reject);
        res.on("data", (chunk: Buffer) => {
          if ((bytes += chunk.length) > 8000000) {
            res.destroy();
            reject(new SourceError("服务响应过大，请缩小搜索范围"));
          } else chunks.push(chunk);
        });
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            reject(new SourceError("返回内容不是 JSON，请确认使用 API 地址而非前端页面"));
          }
        });
      },
    );
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
}
async function querySource(source: SourceName, config: Secrets, title: string) {
  if (source === "mteam") {
    if (!config.mteam) return null;
    return post(
      new URL("https://api.m-team.cc/api/torrent/search"),
      { "x-api-key": config.mteam, Origin: "https://kp.m-team.cc" },
      { mode: "normal", keyword: title, pageNumber: 1, pageSize: 30, categories: [] },
    );
  }
  if (!config.url) return null;
  return post(
    panEndpoint(config.url),
    config.token ? { Authorization: "Bearer " + config.token.replace(/^Bearer\s+/i, "").trim() } : {},
    {
      kw: title,
      res: "merge",
      src: "all",
    },
  );
}

export async function searchSource(source: SourceName, config: Secrets, title: string) {
  const response = await querySource(source, config, title);
  return response === null ? null : titles(source, response);
}
export async function lookupResources(source: SourceName, title: string) {
  const config = await getSources();
  if (config.locked) throw new SourceError("现有配置无法解密，请检查系统设置");
  const response = await querySource(source, config, title);
  return response === null ? null : searchHits(source, response);
}

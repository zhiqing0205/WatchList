import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { request } from "node:https";
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { z } from "zod";
import { db } from "@/db";
import { siteConfig } from "@/db/schema";
import { configValues } from "./activity";

const key = "private_source_config";
export const configInput = z.object({
  mteam: z.string().trim().max(1024),
  url: z.string().trim().max(500),
  token: z.string().trim().max(4096),
  clearM: z.boolean(),
  clearP: z.boolean(),
});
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
async function saved(): Promise<Secrets> {
  const raw = (await configValues([key]))[key];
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
export async function saveSources(input: z.infer<typeof configInput>) {
  const old = await saved().catch(() => null);
  if (!old && !(input.clearM && input.clearP)) return "原密钥无法解密，请先同时清除两项再重新配置";
  const url = input.clearP ? "" : input.url;
  if (url) {
    try {
      panEndpoint(url);
    } catch {
      return "请填写不含账号和参数的公网 HTTPS 域名";
    }
  }
  const next = {
    mteam: input.clearM ? "" : input.mteam || old?.mteam || "",
    url,
    token: url ? input.token || (old?.url === url ? old.token : "") : "",
  };
  const value = encrypt(next);
  await db
    .insert(siteConfig)
    .values({ key, value })
    .onConflictDoUpdate({ target: siteConfig.key, set: { value } });
  return null;
}
export async function getSources() {
  const settings = await saved().catch(() => null);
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
  const signal = AbortSignal.timeout(8500);
  const records = await Promise.race([
    lookup(url.hostname, { all: true, family: 4 }),
    new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new Error()), { once: true })),
  ]);
  if (!records.length || records.some((r) => ipaddr.process(r.address).range() !== "unicast")) throw new Error();
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        agent: false,
        family: 4,
        signal,
        lookup: (_host, _options, callback) => callback(null, records[0].address, 4),
        headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          reject(new Error("服务返回 " + res.statusCode));
          return;
        }
        const chunks: Buffer[] = [];
        let bytes = 0;
        res.on("error", reject);
        res.on("data", (chunk: Buffer) => {
          if ((bytes += chunk.length) > 4000000) {
            res.destroy();
            reject(new Error());
          } else chunks.push(chunk);
        });
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            reject(new Error());
          }
        });
      },
    );
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
}
const mt = z.object({
  code: z.union([z.string(), z.number()]),
  data: z.object({
    data: z.array(
      z.object({
        name: z.string(),
        smallDescr: z.string().nullish(),
      }),
    ),
  }),
});
const pan = z.object({
  merged_by_type: z.record(z.string(), z.array(z.object({ note: z.string().nullish() }))).nullish(),
  total: z.number().optional(),
});
export function titles(source: "mteam" | "pansou", value: unknown) {
  if (source === "mteam") {
    const response = mt.parse(value);
    if (String(response.code) !== "0") throw new Error();
    return response.data.data.map((i) => i.name + " " + (i.smallDescr || ""));
  }
  const data = pan.parse(value);
  if (!data.merged_by_type && data.total !== 0) throw new Error();
  return Object.values(data.merged_by_type || {})
    .flat()
    .map((i) => i.note || "")
    .filter(Boolean);
}
export async function searchSource(source: "mteam" | "pansou", config: Secrets, title: string) {
  if (source === "mteam") {
    if (!config.mteam) return null;
    return titles(
      source,
      await post(
        new URL("https://api.m-team.cc/api/torrent/search"),
        { "x-api-key": config.mteam },
        { mode: "normal", keyword: title, pageNumber: 1, pageSize: 30, categories: [] },
      ),
    );
  }
  if (!config.url) return null;
  return titles(
    source,
    await post(panEndpoint(config.url), config.token ? { Authorization: "Bearer " + config.token } : {}, {
      kw: title,
      res: "merge",
      src: "all",
    }),
  );
}

import { z } from "zod";
import { configValues } from "@/lib/activity";
import { lookupSubjects } from "@/lib/douban";
import { auth } from "@/lib/auth";
import { findDoubanForItem, syncDoubanLinks, syncDoubanRatings } from "@/lib/douban-sync";

export const maxDuration = 60;

const id = z.number().int().positive();
const candidate = z.object({
  id: z.string().regex(/^\d{5,12}$/),
  title: z.string().min(1).max(300),
  type: z.enum(["movie", "tv"]),
  year: z.string().max(12),
  subtitle: z.string().max(300).optional(),
  info: z.string().max(500).optional(),
  episodes: z.number().int().positive().optional(),
  rating: z.number().positive().max(10).optional(),
  votes: z.number().int().nonnegative().optional(),
});
const bodySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("lookup"), query: z.string().trim().min(1).max(120) }),
  z.object({ mode: z.literal("search"), id }),
  z.object({ mode: z.literal("ratings"), ids: z.array(id).min(1).max(3), onlyMissing: z.boolean().optional() }),
  z.object({ mode: z.literal("sync"), ids: z.array(id).min(1).max(4) }),
  z.object({
    mode: z.literal("apply"),
    entries: z.array(z.object({ id, candidates: z.array(candidate).min(1).max(15) })).min(1).max(30),
  }),
]);

export async function POST(request: Request) {
  if (!(await auth())?.user) return Response.json({ error: "请先登录" }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "参数有误" }, { status: 400 });
  const data = body.data;
  if (data.mode === "ratings") return Response.json(await syncDoubanRatings(data.ids, {
    source: "manual", onlyMissing: data.onlyMissing, deadline: Date.now() + 39500,
  }));
  if (data.mode === "lookup" || data.mode === "search") {
    try {
      if (data.mode === "lookup") {
        const config = await configValues(["douban_proxy_url"]);
        const candidates = await lookupSubjects(data.query, config.douban_proxy_url);
        return Response.json({ candidates });
      }
      const result = await findDoubanForItem(data.id);
      return result ? Response.json(result) : Response.json({ error: "条目不存在" }, { status: 404 });
    } catch {
      return Response.json({ error: "豆瓣搜索暂不可用，可手动填入链接或稍后重试" }, { status: 503 });
    }
  }
  if (data.mode === "apply") return Response.json(await syncDoubanLinks(data.entries.map(e => e.id), data.entries));
  return Response.json(await syncDoubanLinks(data.ids, undefined, Date.now() + 38500));
}

import { auth } from "@/lib/auth";
import { lookupResources } from "@/lib/monitor-sources";
import { SourceError } from "@/lib/source-results";
import { z } from "zod";

const input = z.object({
  source: z.enum(["mteam", "pansou"]),
  title: z.string().trim().min(1).max(120),
});
const headers = { "Cache-Control": "private, no-store" };
export async function POST(request: Request) {
  if (!(await auth())?.user) return new Response(null, { status: 401, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "请输入 1 至 120 个字符的片名" }, { status: 400, headers });
  try {
    const hits = await lookupResources(parsed.data.source, parsed.data.title);
    return Response.json({ hits }, { headers });
  } catch (error) {
    const message = error instanceof SourceError ? error.message : "连接超时或请求失败，请稍后再试";
    return Response.json({ error: message }, { status: 502, headers });
  }
}

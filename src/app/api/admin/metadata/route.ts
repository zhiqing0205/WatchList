import { z } from "zod";
import { auth } from "@/lib/auth";
import { refreshMetadata } from "@/lib/metadata";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!(await auth())?.user) return Response.json({ error: "请先登录" }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const body = z.object({ mode: z.literal("sync"), ids: z.array(z.number().int().positive()).min(1).max(12) })
    .safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "参数有误" }, { status: 400 });
  return Response.json(await refreshMetadata(body.data.ids, Date.now() + 42000));
}

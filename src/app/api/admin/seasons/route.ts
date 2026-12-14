import { auth } from "@/lib/auth";
import { z } from "zod";
import { refreshBoundSeason, updateReview, reviewInput } from "@/lib/season-review";

export async function POST(request: Request) {
  if (!(await auth())?.user) return new Response(null, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const input = z
    .union([
      reviewInput,
      z.object({ mode: z.literal("refresh"), id: z.number().int().positive(), season: z.number().int().min(2) }),
    ])
    .safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "参数无效" }, { status: 400 });
  try {
    if (input.data.mode === "refresh") {
      const row = await refreshBoundSeason(input.data.id, input.data.season);
      if (!row) return Response.json({ error: "未找到分季绑定" }, { status: 404 });
      return Response.json({ row, changed: 0 });
    }
    return Response.json(await updateReview(input.data));
  } catch (error) {
    const reason =
      error instanceof Error &&
      /^(条目已变化|链接无效|该季已绑定|全剧共用|找不到多季|未取得 TMDB)/.test(error.message)
        ? error.message
        : "暂时无法核对，已暂停。请稍后重试";
    return Response.json({ error: reason }, { status: 422 });
  }
}

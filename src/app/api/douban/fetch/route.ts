import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { fetchDoubanRating } from "@/lib/douban";
import { configValues } from "@/lib/activity";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const url = typeof body?.url === "string" ? body.url : "";
    const mediaType = body?.mediaType === "tv" ? "tv" : "movie";

    if (!url.trim()) {
      return NextResponse.json(
        { ok: false, error: "请先输入豆瓣链接或条目 ID" },
        { status: 400 }
      );
    }

    const { douban_proxy_url: proxyUrl } = await configValues(["douban_proxy_url"]);
    const result = await fetchDoubanRating(url, { mediaType, proxyUrl });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "抓取豆瓣评分失败";
    return NextResponse.json({ ok: false, error: message }, { status: 422 });
  }
}

import { NextResponse } from "next/server";
import { TmdbError, getMediaDetails } from "@/lib/tmdb";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  const { type, id } = await params;
  if ((type !== "movie" && type !== "tv") || !/^[1-9]\d{0,9}$/.test(id)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  try {
    const data = await getMediaDetails(type as "movie" | "tv", Number(id));
    return NextResponse.json(data);
  } catch (error) {
    const missing = error instanceof TmdbError && error.status === 404;
    return NextResponse.json({ error: missing ? "TMDB 条目不存在" : "TMDB 暂时不可用" }, { status: missing ? 404 : 502 });
  }
}

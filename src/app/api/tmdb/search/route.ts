import { NextRequest, NextResponse } from "next/server";
import { searchMedia } from "@/lib/tmdb";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get("query")?.trim();
  const type = (searchParams.get("type") || "multi") as "movie" | "tv" | "multi";
  const page = Number(searchParams.get("page") || "1");

  if (!query || query.length > 120 || !["movie", "tv", "multi"].includes(type) || !Number.isInteger(page) || page < 1 || page > 500) {
    return NextResponse.json({ error: "请检查关键词、类型和页码" }, { status: 400 });
  }

  try {
    const data = await searchMedia(query, type, page);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Failed to search TMDB" }, { status: 500 });
  }
}

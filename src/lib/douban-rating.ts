export type DoubanStats = { rating: number | null; votes: number | null };

export function parseDoubanStats(value: unknown, count: unknown): DoubanStats {
  const score = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  const votes = typeof count === "number" || typeof count === "string" ? Number(count) : NaN;
  return {
    rating: score >= 0.1 && score <= 10 ? Math.round(score * 10) / 10 : null,
    votes: Number.isSafeInteger(votes) && votes > 0 ? votes : null,
  };
}

// A subject can have votes before a score is published. Missing values in the
// response must not erase good data obtained on a previous visit.
export function doubanStatsPatch(stats: DoubanStats, checkedAt: string) {
  return {
    ...(stats.rating !== null ? { doubanRating: stats.rating } : {}),
    ...(stats.votes !== null ? { doubanVotes: stats.votes } : {}),
    doubanUpdatedAt: checkedAt,
  };
}

export function doubanState(row: {
  doubanUrl: string | null;
  doubanRating: number | null;
  doubanVotes: number | null;
  doubanUpdatedAt: string | null;
}) {
  if (!row.doubanUrl?.trim()) return "missing";
  if (row.doubanRating && row.doubanVotes) return "complete";
  if (!row.doubanUpdatedAt) return "pending";
  return row.doubanRating ? "partial" : "unrated";
}

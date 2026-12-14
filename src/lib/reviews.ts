export type Review = { excerpt: string; author: string; votes: number | null; link: string };
function excerpt(raw: unknown) {
  if (typeof raw !== "string") return "";
  const text = raw
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length < 5 || /https?:\/\/|剧透|spoilers?|加微|公众号|二维码/i.test(text)) return "";
  const chars = Array.from(text);
  return chars.length > 48 ? chars.slice(0, 47).join("") + "…" : text;
}
function author(raw: unknown) {
  return typeof raw === "string" ? raw.trim().slice(0, 20) : "";
}
export function doubanComments(data: unknown, subject: string): Review[] {
  if (!/^\d{5,12}$/.test(subject)) return [];
  const rows = (data as { interests?: unknown[] })?.interests;
  if (!Array.isArray(rows)) return [];
  const unique = new Map<string, Review>();
  for (const r of rows) {
    const row = r as {
      id?: string | number;
      comment?: string;
      is_spoiler?: boolean;
      user?: { name?: string };
      vote_count?: number;
    };
    const text = excerpt(row?.comment);
    const votes = Number(row?.vote_count);
    if (!text || row.is_spoiler || !Number.isSafeInteger(votes) || votes < 1 || !/^\d+$/.test(String(row.id)))
      continue;
    if ((unique.get(text)?.votes ?? 0) >= votes) continue;
    unique.set(text, {
      excerpt: text,
      author: author(row.user?.name),
      votes,
      link: "https://www.douban.com/doubanapp/dispatch?uri=/movie/" + subject + "/interest/" + row.id,
    });
  }
  return [...unique.values()].sort((a, b) => (b.votes || 0) - (a.votes || 0)).slice(0, 12);
}
export function tmdbComments(rows: unknown[] = []): Review[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .flatMap((value) => {
      const row = value as { id?: string; author?: string; content?: string };
      const text = excerpt(row?.content);
      if (!text || !row.id || !/^[a-f0-9]+$/i.test(row.id)) return [];
      return [
        {
          excerpt: text,
          author: author(row.author),
          votes: null,
          link: "https://www.themoviedb.org/review/" + row.id,
        },
      ];
    })
    .slice(0, 12);
}

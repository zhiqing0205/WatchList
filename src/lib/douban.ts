import { matchDouban, parseDoubanSearch, parseDoubanSuggestions, type DoubanTarget } from "./douban-match";
import { doubanComments } from "./reviews";
import { parseDoubanStats } from "./douban-rating";

export interface DoubanFetchResult {
  doubanId: string;
  doubanUrl: string;
  rating: number | null;
  votes: number | null;
  title?: string;
}

/**
 * Extract numeric Douban subject ID from a URL or raw ID string.
 */
export function extractDoubanId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^\d{5,12}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (!/^https?:$/.test(url.protocol) || !/^(?:(?:movie|m|www)\.)?douban\.com$/i.test(url.hostname)) return null;
    return url.pathname.match(/^\/(?:(?:movie|tv)\/)?subject\/(\d{5,12})(?:\/|$)/)?.[1] ?? null;
  } catch { return null; }
}

/**
 * Normalize a Douban URL or subject ID into a canonical https://movie.douban.com/subject/<id>/ link.
 */
export function normalizeDoubanUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const id = extractDoubanId(trimmed);
  if (id) return `https://movie.douban.com/subject/${id}/`;
  return null;
}

/**
 * Build a Douban search URL for locating a movie/show by title.
 */
export function getDoubanSearchUrl(title: string): string {
  return `https://search.douban.com/movie/subject_search?search_text=${encodeURIComponent(title)}`;
}

/**
 * Format Douban vote count into readable Chinese text.
 */
export function formatDoubanVotes(votes: number | null | undefined): string | null {
  if (votes == null || votes <= 0) return null;
  if (votes >= 10000) {
    return `${(votes / 10000).toFixed(1)}万人评价`;
  }
  return `${votes.toLocaleString("zh-CN")}人评价`;
}

function applyProxyUrl(targetUrl: string, proxyUrl?: string | null): string {
  const proxy = proxyUrl?.trim();
  if (!proxy) return targetUrl;
  if (proxy.includes("{url}")) {
    return proxy.replace("{url}", encodeURIComponent(targetUrl));
  }
  if (proxy.endsWith("=")) {
    return `${proxy}${encodeURIComponent(targetUrl)}`;
  }
  return `${proxy.replace(/\/+$/, "")}/${targetUrl}`;
}

export class DoubanUnavailable extends Error {
  constructor() { super("豆瓣暂不可用，请稍后再试"); }
}

function checkAvailability(response: Response) {
  if ([401, 403, 418, 429].includes(response.status)) throw new DoubanUnavailable();
}

async function fetchFromRexxar(
  doubanId: string,
  mediaType: "movie" | "tv",
  proxyUrl?: string | null
): Promise<{ rating: number | null; votes: number | null; title?: string } | null> {
  const order: ("movie" | "tv")[] = mediaType === "tv" ? ["tv", "movie"] : ["movie", "tv"];
  for (const kind of order) {
    const targetUrl = `https://m.douban.com/rexxar/api/v2/${kind}/${doubanId}?for_mobile=1`;
    const requestUrl = applyProxyUrl(targetUrl, proxyUrl);
    try {
      const res = await fetch(requestUrl, {
        headers: {
          Referer: "https://m.douban.com/",
          "User-Agent":
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
          Accept: "application/json, text/plain, */*",
        },
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      });
      checkAvailability(res);
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.banned) throw new DoubanUnavailable();
      if (data?.id != null && String(data.id) !== doubanId) continue;
      const { rating, votes } = parseDoubanStats(data?.rating?.value, data?.rating?.count);
      if (rating !== null || votes !== null || (data?.title && data?.id != null)) {
        return { rating, votes, title: data?.title };
      }
    } catch (error) {
      if (error instanceof DoubanUnavailable) throw error;
      // Fall through to next strategy
    }
  }
  return null;
}

async function fetchFromHtml(
  doubanId: string,
  proxyUrl?: string | null
): Promise<{ rating: number | null; votes: number | null; title?: string } | null> {
  const targetUrl = `https://movie.douban.com/subject/${doubanId}/`;
  const requestUrl = applyProxyUrl(targetUrl, proxyUrl);
  try {
    const res = await fetch(requestUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    checkAvailability(res);
    if (!res.ok) return null;
    const html = await res.text();

    // Try JSON-LD first
    const ldMatch = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/i
    );
    if (ldMatch) {
      try {
        const jsonLd = JSON.parse(ldMatch[1].trim());
        const agg = jsonLd?.aggregateRating;
        const { rating, votes } = parseDoubanStats(agg?.ratingValue, agg?.ratingCount);
        if (rating !== null || votes !== null) {
          return { rating, votes, title: jsonLd?.name };
        }
      } catch {
        // Fallback to regex
      }
    }

    // Fallback regex on rating DOM
    const ratingMatch = html.match(/class="ll rating_num"[^>]*>([\d.]+)<\/strong>/i);
    const votesMatch = html.match(/property="v:votes"[^>]*>(\d+)<\/span>/i);
    const { rating, votes } = parseDoubanStats(ratingMatch?.[1], votesMatch?.[1]);
    if (rating !== null || votes !== null) {
      return { rating, votes };
    }
  } catch (error) {
    if (error instanceof DoubanUnavailable) throw error;
    return null;
  }
  return null;
}

/**
 * Fetch Douban rating & vote count for a subject URL or ID.
 */
export async function fetchDoubanRating(
  input: string,
  options?: { mediaType?: "movie" | "tv"; proxyUrl?: string | null }
): Promise<DoubanFetchResult> {
  const doubanId = extractDoubanId(input);
  if (!doubanId) {
    throw new Error("无效的豆瓣链接或条目 ID（示例：https://movie.douban.com/subject/1292052/）");
  }
  const doubanUrl = `https://movie.douban.com/subject/${doubanId}/`;
  const mediaType = options?.mediaType || "movie";

  const rexxarResult = await fetchFromRexxar(doubanId, mediaType, options?.proxyUrl);
  if (rexxarResult) {
    return {
      doubanId,
      doubanUrl,
      rating: rexxarResult.rating,
      votes: rexxarResult.votes,
      title: rexxarResult.title,
    };
  }

  const htmlResult = await fetchFromHtml(doubanId, options?.proxyUrl);
  if (htmlResult) {
    return {
      doubanId,
      doubanUrl,
      rating: htmlResult.rating,
      votes: htmlResult.votes,
      title: htmlResult.title,
    };
  }

  throw new Error(
    "无法从豆瓣自动抓取评分（可能被豆瓣反爬限制），请在「系统设置」配置豆瓣抓取代理，或直接手动填写评分"
  );
}

export async function lookupSubjects(title: string, proxyUrl?: string | null) {
  const url = "https://movie.douban.com/j/subject_suggest?q=" + encodeURIComponent(title.trim());
  const response = await fetch(applyProxyUrl(url, proxyUrl), {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000), cache: "no-store",
  });
  checkAvailability(response);
  if (!response.ok) throw new Error("豆瓣搜索暂不可用");
  return parseDoubanSuggestions(await response.json());
}

export async function searchDouban(target: DoubanTarget, proxyUrl?: string | null, interactive = false) {
  const query = encodeURIComponent(target.title.trim());
  // Series suggestions include an episode count. Keep any conflicting
  // season split in the review list instead of guessing from a shorter card.
  if (target.mediaType === "tv" && target.firstSeasonEpisodes) {
    const candidates = await lookupSubjects(target.title, proxyUrl);
    const match = matchDouban(target, candidates);
    if (!interactive || candidates.some(row => row.type === "tv" && row.year === target.releaseDate?.slice(0, 4))) {
      return { candidates, match: match?.episodes ? match : null };
    }
  }
  const url = "https://m.douban.com/rexxar/api/v2/search/subjects?type=movie&q=" + query;
  const res = await fetch(applyProxyUrl(url, proxyUrl), {
    headers: { Referer: "https://m.douban.com/", Accept: "application/json" },
    signal: AbortSignal.timeout(5500),
    cache: "no-store",
  });
  checkAvailability(res);
  if (!res.ok) throw new Error(`豆瓣搜索暂不可用（HTTP ${res.status}）`);
  const candidates = parseDoubanSearch(await res.json());
  const match = matchDouban(target, candidates);
  // When the seasons cannot be compared the editor can still pick the right
  // record from the cast and country. The background task leaves it alone.
  return { candidates, match: target.mediaType === "tv" && (!target.firstSeasonEpisodes || !match?.episodes) ? null : match };
}

export async function loadPopularComments(subject: string, type: "tv" | "movie", proxy?: string | null) {
  if (!/^\d{5,12}$/.test(subject)) return [];
  const url = `https://m.douban.com/rexxar/api/v2/${type}/${subject}/interests?count=20&order_by=hot&start=0&for_mobile=1`;
  const response = await fetch(applyProxyUrl(url, proxy), {
    headers: { Referer: "https://m.douban.com/", Accept: "application/json" },
    signal: AbortSignal.timeout(4500), cache: "no-store", redirect: "error",
  });
  if (!response.ok) throw new DoubanUnavailable();
  const data = await response.json();
  if (!Array.isArray(data?.interests)) throw new DoubanUnavailable();
  return doubanComments(data, subject);
}

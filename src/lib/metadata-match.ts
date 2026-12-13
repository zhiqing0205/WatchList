import type { MediaItem } from "@/db/schema";
import type { TmdbMediaDetails, TmdbSearchResult } from "@/lib/tmdb";

type Identity = Pick<MediaItem, "originalTitle" | "releaseDate" | "mediaType" | "originCountry" | "tmdbId">;
function normalize(text?: string | null) {
  return text?.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

// Only repair removed IDs with a single precise original-title match.
// Local and international release dates can differ by a day.
export function replacementId(item: Identity, results: TmdbSearchResult[]) {
  if (!item.originalTitle || !item.releaseDate) return null;
  const matches = results.filter(candidate => {
    const name = candidate.original_title || candidate.original_name;
    const date = candidate.release_date || candidate.first_air_date;
    return candidate.id !== item.tmdbId && (!candidate.media_type || candidate.media_type === item.mediaType)
      && normalize(name) === normalize(item.originalTitle) && date && item.releaseDate
      && Math.abs(Date.parse(date) - Date.parse(item.releaseDate)) <= 86400000;
  });
  return matches.length === 1 ? matches[0].id : null;
}

export function confirmReplacement(item: Identity, candidate: TmdbMediaDetails, expectedEpisodes?: number) {
  if (!item.originCountry || !candidate.origin_country?.includes(item.originCountry)) return false;
  if (item.mediaType === "tv" && (!expectedEpisodes || expectedEpisodes !== candidate.number_of_episodes)) return false;
  const date = candidate.release_date ?? candidate.first_air_date;
  return !!item.releaseDate && !!date && Math.abs(Date.parse(date) - Date.parse(item.releaseDate)) <= 86400000
    && !!item.originalTitle && normalize(candidate.original_title ?? candidate.original_name) === normalize(item.originalTitle);
}

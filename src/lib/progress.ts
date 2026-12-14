import type { StatusValue } from "./status";

export function readGenres(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(value => typeof value === "string") : [];
  } catch { return []; }
}

export function readSeasons(raw: string | null) {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is { season_number: number; episode_count: number; name?: string; air_date?: string | null; id?: number } =>
      entry && Number.isInteger(entry.season_number) && entry.season_number > 0 &&
      Number.isInteger(entry.episode_count) && entry.episode_count >= 0
    ).sort((a, b) => a.season_number - b.season_number);
  } catch { return []; }
}

export interface TvProgressInput {
  currentSeason: number | null;
  currentEpisode: number | null;
  totalSeasons: number | null;
  seasonDetails: string | null;
}

export interface TvWatchedInfo {
  watchedEps: number;
  totalEps: number;
  progressPercent: number;
  currentSeasonTotalEpisodes: number;
  isFullyWatched: boolean;
}

export function inferTvStatus(
  status: StatusValue,
  progress: { currentSeason: number; currentEpisode: number },
  details: string | null
): StatusValue {
  if (status === "airing" || status === "upcoming") return status;
  const last = getLastEpisodeFromDetails(details);
  const { currentSeason: season, currentEpisode: episode } = progress;
  if (last.episode > 0 && season === last.season && episode === last.episode) return "completed";
  if (season === 1 && episode === 0) return "planned";
  return "watching";
}

export function computeTvWatchedInfo(
  progress: TvProgressInput
): TvWatchedInfo {
  const seasons = readSeasons(progress.seasonDetails);

  const currentSeason = progress.currentSeason || 1;
  const currentEpisode = progress.currentEpisode || 0;

  let watchedEps = 0;
  let totalEps = 0;
  let currentSeasonTotalEpisodes = 0;

  for (const s of seasons) {
    totalEps += s.episode_count || 0;
    if (s.season_number < currentSeason) {
      watchedEps += s.episode_count || 0;
    } else if (s.season_number === currentSeason) {
      watchedEps += currentEpisode;
      currentSeasonTotalEpisodes = s.episode_count || 0;
    }
  }

  // An announced season with no episodes yet is not part of the watchable run.
  const last = seasons.findLast(s => s.episode_count > 0);
  const isFullyWatched = !!last && currentSeason === last.season_number && currentEpisode >= last.episode_count;

  const progressPercent =
    totalEps > 0 ? Math.min(100, Math.round((watchedEps / totalEps) * 100)) : 0;

  return {
    watchedEps,
    totalEps,
    progressPercent,
    currentSeasonTotalEpisodes,
    isFullyWatched,
  };
}

/**
 * Extract the last season number and its episode count from seasonDetails JSON.
 * Returns {season: 1, episode: 0} if no valid data.
 */
export function getLastEpisodeFromDetails(
  seasonDetailsJson: string | null
): { season: number; episode: number } {
  if (!seasonDetailsJson) return { season: 1, episode: 0 };
  const seasons = readSeasons(seasonDetailsJson).filter(s => s.episode_count > 0);
  if (seasons.length === 0) return { season: 1, episode: 0 };
  const last = seasons[seasons.length - 1];
  return { season: last.season_number, episode: last.episode_count };
}

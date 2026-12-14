import { eq, inArray, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems, tvProgress, movieProgress, mediaTags, tags, progressHistory, systemLogs, ratingHistory } from "@/db/schema";
import { isTmdbAiring, isUpcoming } from "@/lib/metadata";
import type { TmdbMediaDetails } from "@/lib/tmdb";

export async function addMediaFromTmdb(
  details: TmdbMediaDetails,
  mediaType: "movie" | "tv",
  binding?: Pick<typeof mediaItems.$inferInsert, "doubanUrl" | "doubanRating" | "doubanVotes" | "doubanUpdatedAt" | "doubanSeasons">,
) {
  await ensureMigrated();
  const title = details.title || details.name || "Unknown";
  const originalTitle = details.original_title || details.original_name;
  const releaseDate = details.release_date || details.first_air_date;
  const genres = JSON.stringify(details.genres.map((g) => g.name));
  const originCountry = details.origin_country?.[0] || null;
  const initialStatus = isTmdbAiring(mediaType, details.status, releaseDate)
    ? "airing"
    : isUpcoming(releaseDate)
      ? "upcoming"
      : "planned";

  const insert = db
    .insert(mediaItems)
    .values({
      tmdbId: details.id,
      mediaType,
      title,
      originalTitle,
      overview: details.overview,
      posterPath: details.poster_path,
      backdropPath: details.backdrop_path,
      releaseDate,
      voteAverage: details.vote_average,
      genres,
      originCountry,
      status: initialStatus,
      ...binding,
    })
    .returning({ id: mediaItems.id });

  // Resolve the generated key inside the batch. A failure in the progress,
  // tags or history must roll back the title itself, including on Turso.
  const itemId = sql<number>`(SELECT id FROM media_items WHERE tmdb_id = ${details.id})`;

  const progress = mediaType === "tv"
    ? db.insert(tvProgress).values({
        mediaItemId: itemId,
        totalSeasons: details.number_of_seasons || 1,
        seasonDetails: details.seasons ? JSON.stringify(details.seasons.map(({ season_number, episode_count, name, air_date, id }) => ({
          season_number, episode_count, name, air_date, id,
        }))) : null,
      })
    : db.insert(movieProgress).values({ mediaItemId: itemId });
  const genresToAdd = details.genres.map(genre => ({
    name: genre.name, slug: genre.name.toLowerCase().replace(/\s+/g, "-").replace(/[^\w-]/g, "") || `genre-${genre.id}`,
  }));
  const extra = [];
  if (genresToAdd.length) {
    extra.push(db.insert(tags).values(genresToAdd).onConflictDoNothing());
    extra.push(db.insert(mediaTags).select(
      db.select({ mediaItemId: sql<number>`${itemId}`.as("media_item_id"), tagId: tags.id })
        .from(tags).where(inArray(tags.slug, genresToAdd.map(g => g.slug)))
    ));
  }
  if (details.vote_average > 0) extra.push(db.insert(ratingHistory).values({
    mediaItemId: itemId, voteAverage: details.vote_average, source: "tmdb",
  }));
  if (binding?.doubanRating) extra.push(db.insert(ratingHistory).values({
    mediaItemId: itemId, voteAverage: binding.doubanRating, source: "douban",
  }));
  try {
    const [[inserted]] = await db.batch([
      insert, progress, ...extra,
      db.insert(progressHistory).values({ mediaItemId: itemId, action: "added", detail: JSON.stringify({ title, mediaType }) }),
      db.insert(systemLogs).values({ action: "media_added", message: `添加影视「${title}」`, detail: JSON.stringify({ mediaType, tmdbId: details.id }) }),
    ]);
    return { success: true as const, id: inserted.id, title };
  } catch (error) {
    // The unique TMDB index also handles two tabs importing the same title.
    const [existing] = await db.select({ id: mediaItems.id }).from(mediaItems)
      .where(eq(mediaItems.tmdbId, details.id)).limit(1);
    if (existing) return { error: "该影视已在库中", id: existing.id };
    throw error;
  }
}

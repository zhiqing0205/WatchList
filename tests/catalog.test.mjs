import assert from "node:assert/strict";
import test from "node:test";
import { matchDouban, parseDoubanSearch, parseDoubanSuggestions } from "../src/lib/douban-match.ts";
import { replacementId, confirmReplacement } from "../src/lib/metadata-match.ts";
import { readSeasons, getLastEpisodeFromDetails, computeTvWatchedInfo, inferTvStatus } from "../src/lib/progress.ts";
import { libraryTable, readLibraryTable } from "../src/lib/library-table.ts";

test("the compact library index preserves nullable progress, tags and non-Latin names", () => {
  const rows = [
    { id: 56, title: "夜行者", movieProgress: null, tvProgress: { currentSeason: 1 }, tagIds: [2, 5] },
    { title: "งาน", id: 60, tvProgress: null, movieProgress: { watched: false }, tagIds: [] },
  ];
  for (const index of [{ rows, tags: [{ id: 2, name: "悬疑" }] }, { rows: [], tags: [] }]) {
    assert.deepEqual(readLibraryTable(JSON.parse(JSON.stringify(libraryTable(index)))), index);
  }
});

const target = {
  title: "夜行者", originalTitle: "Night Walker", mediaType: "tv",
  releaseDate: "2024-02-29", firstSeasonEpisodes: 12, originCountry: "CN",
};

const hit = {
  id: "12345678", title: "夜行者", year: "2024", type: "tv", episodes: 12, info: "中国大陆 / 剧情",
};

test("a TV series must not be linked to the same-name movie or a sequel", () => {
  const other = { ...hit, type: "movie", id: "12345679" };
  assert.equal(matchDouban(target, [other, hit]), hit);
  assert.equal(matchDouban(target, [other]), null);
  assert.equal(matchDouban(target, [{ ...hit, title: "夜行者 第二季", subtitle: "Night Walker" }]), null);
  assert.equal(matchDouban(target, [{ ...hit, title: "夜行者2" }]), null);
  assert.equal(matchDouban(target, [{ ...hit, title: "夜行者 第一季" }])?.id, hit.id);
});

test("title suggestions distinguish films, unknown seasons and a same-year short series", () => {
  const base = { type: "movie", title: target.title, year: hit.year };
  const rows = parseDoubanSuggestions([
    { ...base, id: "12345678", episode: "12" },
    { ...base, id: "12345679", episode: "65" },
    { ...base, id: "12345680", episode: "" },
    { ...base, id: "12345681", type: "celebrity" },
    { ...base, id: "12345682", title: "其他片名", episode: "unknow" },
    null,
  ]);
  assert.equal(rows.length, 4);
  assert.equal(rows[2].type, "movie");
  assert.equal(rows[3].type, "tv");
  assert.equal(rows[3].episodes, undefined);
  assert.equal(matchDouban(target, rows)?.id, hit.id);
  assert.throws(() => parseDoubanSuggestions({ banned: true }));
});

test("differing years, episode counts, countries or multiple hits require manual review", () => {
  for (const mismatch of [{ year: "2023" }, { episodes: 36 }, { info: "韩国 / 悬疑" }, { id: "not-a-number" }]) {
    assert.equal(matchDouban(target, [{ ...hit, ...mismatch }]), null);
  }
  assert.equal(matchDouban(target, [hit, { ...hit, id: "23456789" }]), null);
  assert.equal(matchDouban({ ...target, releaseDate: null }, [hit]), null);
  assert.equal(matchDouban(target, [hit, hit])?.id, hit.id);
});

test("movie search parses real subject types and rejects unavailable responses", () => {
  const items = [
    { target_type: "person", target: { id: "23456789", title: "夜行者" } },
    { target_type: "tv", target: { ...hit, rating: { count: 419, value: 8.42 } } },
    { target_type: "tv", target: { id: "<html>" } },
  ];
  const parsed = parseDoubanSearch({ subjects: { items } });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].rating, 8.4);
  assert.equal(parsed[0].votes, 419);
  assert.throws(() => parseDoubanSearch({ banned: "blocked" }));
  assert.throws(() => parseDoubanSearch(null));
  assert.deepEqual(parseDoubanSearch({ subjects: { items: [] } }), []);
});

test("TMDB replacement must be unique, same region, within one day and same length", () => {
  const old = { ...target, tmdbId: 15 };
  const next = {
    id: 18, original_name: "Night Walker", first_air_date: "2024-03-01",
    media_type: "tv", origin_country: ["CN"], number_of_episodes: 12,
  };
  assert.equal(replacementId(old, [next]), next.id);
  assert.equal(replacementId(old, [next, { ...next, id: 19 }]), null);
  for (const delta of [{ first_air_date: "2024-03-02" }, { original_name: "Night Walker 2" }, { media_type: "movie" }]) {
    assert.equal(replacementId(old, [{ ...next, ...delta }]), null);
  }
  assert.equal(confirmReplacement(old, next, 12), true);
  assert.equal(confirmReplacement(old, { ...next, origin_country: ["KR"] }, 12), false);
  assert.equal(confirmReplacement(old, next, 36), false);
  assert.equal(confirmReplacement(old, next, undefined), false);
});

test("episode totals ignore specials and empty seasons, including legacy malformed data", () => {
  const seasonDetails = JSON.stringify([
    { season_number: 0, episode_count: 5 }, { season_number: 2, episode_count: 8 },
    { season_number: 1, episode_count: 10 }, { season_number: 3, episode_count: 0 },
  ]);
  assert.deepEqual(getLastEpisodeFromDetails(seasonDetails), { season: 2, episode: 8 });
  const stats = computeTvWatchedInfo({ seasonDetails, currentSeason: 2, currentEpisode: 4, totalSeasons: 3 });
  assert.equal(stats.totalEps, 18);
  assert.equal(stats.watchedEps, 14);
  assert.equal(stats.progressPercent, 78);
  assert.equal(stats.isFullyWatched, false);
  assert.equal(computeTvWatchedInfo({ seasonDetails, currentSeason: 2, currentEpisode: 8, totalSeasons: 3 }).isFullyWatched, true);
  for (const value of [null, "bad json", "{}", "null"]) assert.deepEqual(readSeasons(value), []);
});

test("changing the episode after selecting completed reflects the last progress choice", () => {
  const details = JSON.stringify([{ season_number: 1, episode_count: 8 }]);
  const progress = currentEpisode => ({ currentSeason: 1, currentEpisode });
  assert.equal(inferTvStatus("completed", progress(4), details), "watching");
  assert.equal(inferTvStatus("watching", progress(0), details), "planned");
  assert.equal(inferTvStatus("planned", progress(8), details), "completed");
  assert.equal(inferTvStatus("airing", progress(2), details), "airing");
});

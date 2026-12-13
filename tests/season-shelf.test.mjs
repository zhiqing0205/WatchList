import assert from "node:assert/strict";
import test from "node:test";
import { shelfDestination } from "../src/lib/shelf.ts";
import { scopeLabel, readDoubanSeasons, seasonSchema, storeSeasons } from "../src/lib/douban-seasons.ts";

test("last partial page, rounding and swipe offsets stay on whole-card pages", () => {
  const step = (x, dir) => shelfDestination(x, 209.2, 5, 1464, dir);
  assert.equal(step(0, 1), 1046);
  assert.equal(step(1045.5, 1), 1464);
  assert.equal(step(1464, -1), 1046);
  assert.equal(step(1100, -1), 1046);
  assert.equal(step(1046.5, -1), 0);
  assert.equal(step(0, -1), 0);
  assert.equal(shelfDestination(0, 0, 0, 0, 1), 0);
});

test("seasons cannot share a subject or silently replace the first season", () => {
  const subject = { season: 2, url: "https://movie.douban.com/subject/123456/", rating: 8.2, votes: 133, checkedAt: null };
  const value = { whole: false, entries: [subject] };
  assert.deepEqual(readDoubanSeasons(storeSeasons(value)), value);
  assert.equal(scopeLabel(3, null), "第 1 季");
  assert.equal(scopeLabel(3, storeSeasons({ whole: true, entries: [] })), "全剧");
  assert.equal(scopeLabel(1, null), "");
  assert.equal(storeSeasons(readDoubanSeasons(null)), null);
  assert.equal(seasonSchema.safeParse({ ...value, whole: true }).success, false);
  for (const patch of [{ season: 1 }, { season: 3 }, { url: "https://example.org/" }, { votes: -5 }]) {
    assert.equal(seasonSchema.safeParse({ whole: false, entries: [subject, { ...subject, ...patch }] }).success, false);
  }
});

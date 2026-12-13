import test from "node:test";
import assert from "node:assert/strict";
import { parseDoubanStats, doubanStatsPatch, doubanState } from "../src/lib/douban-rating.ts";

test("normalize external scores and counts without accepting placeholders", () => {
  assert.deepEqual(parseDoubanStats("8.13242", "442767"), { rating: 8.1, votes: 442767 });
  for (const invalid of [false, "", -1, null, "unavailable", 0, undefined, 1e30]) {
    assert.deepEqual(parseDoubanStats(invalid, invalid), { rating: null, votes: null });
  }
  assert.equal(parseDoubanStats(10.01, 2.5).rating, null);
  assert.equal(parseDoubanStats(10, 2.5).votes, null);
});

test("a missing external score can update votes and last check without clearing stored data", () => {
  const before = { rating: 9, doubanRating: 8.1, doubanVotes: 442767, updatedAt: "before", notes: "notes" };
  const patch = doubanStatsPatch({ rating: null, votes: 450001 }, "checked");
  assert.deepEqual({ ...before, ...patch }, { ...before, doubanVotes: 450001, doubanUpdatedAt: "checked" });
  assert.deepEqual(doubanStatsPatch({ rating: null, votes: null }, "now"), { doubanUpdatedAt: "now" });
});

test("distinguish unlinked, pending, unrated and partial titles", () => {
  const row = { doubanUrl: null, doubanRating: null, doubanVotes: null, doubanUpdatedAt: null };
  assert.equal(doubanState(row), "missing");
  row.doubanUrl = "https://movie.douban.com/subject/1234567/";
  assert.equal(doubanState(row), "pending");
  row.doubanUpdatedAt = "2026-12-12";
  assert.equal(doubanState(row), "unrated");
  row.doubanRating = 7.9;
  assert.equal(doubanState(row), "partial");
  row.doubanVotes = 630;
  assert.equal(doubanState(row), "complete");
});

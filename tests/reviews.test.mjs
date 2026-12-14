import assert from "node:assert/strict";
import test from "node:test";
import { doubanComments, tmdbComments } from "../src/lib/reviews.ts";
import { displayBackdrop } from "../src/lib/artwork.ts";

const subject = "12345678";
const sample = { id: 1, comment: "开场的长镜头很精彩", vote_count: 21, user: { name: "观众" } };

test("short reviews keep the most helpful copy and link to the original", () => {
  const result = doubanComments({ interests: [
    sample, { ...sample, id: 2, comment: "值得在大银幕看", vote_count: 36 },
    { ...sample, id: 3, comment: "  <b>开场的长镜头很精彩</b> ", vote_count: 25 },
  ] }, subject);
  assert.deepEqual(result.map(r => r.votes), [36, 25]);
  assert.equal(result[1].author, "观众");
  assert.equal(result[1].link, "https://www.douban.com/doubanapp/dispatch?uri=/movie/12345678/interest/3");
  assert.equal(result[1].excerpt, sample.comment);
});

test("empty, unsafe, unvoted and marked spoiler reviews do not appear", () => {
  const interests = [null, {}, ...[
    { vote_count: 0 }, { vote_count: -1 }, { vote_count: NaN }, { id: "../../" },
    { comment: "预告片 https://example.org/" }, { comment: "下面是剧透" }, { is_spoiler: true },
  ].map(row => ({ ...sample, ...row }))];
  for (const data of [null, {}, { interests }, { interests: 1 }]) {
    assert.deepEqual(doubanComments(data, subject), []);
  }
  assert.deepEqual(doubanComments({ interests: [sample] }, "../"), []);
});

test("long comments are excerpted on a Unicode boundary and bounded in number", () => {
  const interests = Array.from({ length: 20 }, (_, id) => ({
    ...sample, id, comment: String(id) + "🎥".repeat(100),
  }));
  const reviews = doubanComments({ interests }, subject);
  assert.equal(reviews.length, 12);
  assert.equal(reviews[0].excerpt, "0" + "🎥".repeat(46) + "…");
});

test("TMDB reviews have their own source and never get a synthetic vote count", () => {
  const content = "The performances are memorable.";
  const result = tmdbComments([null, { content, id: "bad/url" }, { id: "a0bc", content, author: "A", rating: 9 }]);
  assert.deepEqual(result, [{
    excerpt: content, author: "A", votes: null, link: "https://www.themoviedb.org/review/a0bc",
  }]);
  assert.deepEqual(tmdbComments(null), []);
});

test("only the misleading suspension still is suppressed, leaving later artwork available", () => {
  assert.equal(displayBackdrop("/dwFa86NGc8wkBs4xYc23ae5SDXs.jpg"), null);
  assert.equal(displayBackdrop(null), null);
  assert.equal(displayBackdrop("/other.jpg"), "/other.jpg");
});

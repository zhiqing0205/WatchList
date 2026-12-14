import test from "node:test";
import assert from "node:assert/strict";
import { titles } from "../src/lib/source-results.ts";

test("PanSou accepts the public API envelope, bare responses and empty success", () => {
  const data = {
    total: 1,
    merged_by_type: { pan: [{ note: "Series S01E08", url: "ignored", password: "ignored" }] },
  };
  for (const value of [data, { code: 0, message: "success", data }]) {
    assert.deepEqual(titles("pansou", value), ["Series S01E08"]);
  }
  assert.deepEqual(titles("pansou", { code: 0, data: { total: 0 } }), []);
  assert.deepEqual(titles("pansou", { code: 200, data: { results: [{ title: "Series S01E07" }] } }), [
    "Series S01E07",
  ]);
  assert.throws(() => titles("pansou", { code: 401, data: { total: 0 } }));
  assert.throws(() => titles("pansou", { message: "login" }));
});
test("M-Team reads titles only and reports errors without relaying upstream secrets", () => {
  const data = { data: [{ name: "Series", smallDescr: "E06", url: "ignored" }] };
  assert.deepEqual(titles("mteam", { code: "0", data }), ["Series E06"]);
  assert.throws(
    () => titles("mteam", { code: 403, message: "secret", data }),
    (e) => !e.message.includes("secret"),
  );
});

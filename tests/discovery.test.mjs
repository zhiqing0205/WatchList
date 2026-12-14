import assert from "node:assert/strict";
import test from "node:test";
import { uniqueSeasonMatch, assessSeason } from "../src/lib/douban-match.ts";
import { distinctTitles, candidateCountry, mixPicks, preferences, recommend } from "../src/lib/recommend.ts";
import { broadcast, releaseHints, monitorKey } from "../src/lib/airing.ts";

test("require the exact season, year, episode count and an unambiguous name", () => {
  const series = { title: "唐朝诡事录", originalTitle: null, season: 2, name: "西行", year: "2024", episodes: 40 };
  const row = { id: "12345678", title: "唐朝诡事录之西行", type: "tv", year: "2024", episodes: 40 };
  assert.equal(uniqueSeasonMatch(series, [row]), row);
  assert.equal(uniqueSeasonMatch(series, [row, { ...row, id: "12345679" }]), null);
  for (const patch of [
    { year: "2023" },
    { episodes: 36 },
    { type: "movie" },
    { title: "唐朝诡事录 第三季" },
    { title: "唐朝诡事录" },
  ]) {
    assert.equal(assessSeason(series, { ...row, ...patch }).exact, false);
  }
  assert.equal(assessSeason(series, { ...row, title: "唐朝诡事录 第二季" }).exact, true);
});
test("exclude library, hidden, low rated and duplicate candidates", () => {
  const a = {
    tmdbId: 1,
    title: "A",
    genres: ["剧情"],
    mediaType: "tv",
    status: "completed",
    rating: null,
    country: "CN",
  };
  const rows = [a, { ...a, tmdbId: 2, rating: 2, genres: ["科幻"] }];
  assert.deepEqual(preferences(rows).top, ["剧情"]);
  const candidate = { mediaType: "tv", title: "C", genres: ["剧情"], rank: 1, score: 8, from: "A" };
  assert.deepEqual(
    recommend(
      rows,
      [1, 2, 3, 3, 4].map((tmdbId) => ({ ...candidate, tmdbId })),
      ["tv-4"],
    ).map((i) => i.tmdbId),
    [3],
  );
});
test("separate last aired episodes, season finale, cancellation and series finale", () => {
  const sample = {
    last_episode_to_air: { season_number: 2, episode_number: 8, air_date: "2026-01-02", episode_type: "finale" },
  };
  const check = (details) => broadcast({ ...sample, ...details }, "2026-01-03");
  assert.equal(check({}).state, "本季完结");
  assert.equal(check({ status: "Ended" }).state, "已完结");
  assert.equal(check({ status: "Canceled" }).state, "已取消");
  assert.equal(broadcast(sample, "2026-01-01").last, null);
  assert.notEqual(monitorKey(check({})), monitorKey(check({ status: "Ended" })));
});
test("provider titles never mark a series finished and exclude other years and seasons", () => {
  const hints = releaseHints(
    [
      "星海.2025.S02E01-E08",
      "星海 S01E09",
      "星海 S02E10 预告",
      "星海 2024 S02E09",
      "星海 S02 全集",
      "其他 S02E09",
      "星海 更新至10集",
    ],
    "星海",
    null,
    2,
    true,
    10,
    "2025",
  );
  assert.deepEqual(hints, { latest: 8, full: true, count: 2 });
  assert.equal(releaseHints(["星海 更新至第09集"], "星海", null, 1, false, 10, "").latest, 9);
});

test("numbered subtitle requires both the right installment and subtitle", () => {
  const target={title:"最佳利益",season:2,name:"决战利益",year:"2023",episodes:10};
  const candidate={id:"1234567",type:"tv",year:"2023",episodes:10,title:"最佳利益2：决战利益"};
  assert.equal(assessSeason(target,candidate).exact,true);
  assert.equal(assessSeason(target,{...candidate,title:"最佳利益3：最终利益"}).exact,false);
});

test("preferred region mix remains domestic-first for all titles, TV and movies",()=>{
  const pool=["movie","tv"].flatMap(mediaType=>["US","KR","CN","JP","TW"].flatMap(country=>
    Array.from({length:12},(_,i)=>({country,mediaType,i}))));
  for(const type of ["","tv","movie"]){
    const mixed=mixPicks(pool,"taste",type);
    assert.equal(new Set(mixed).size,mixed.length);
    assert.ok(mixed.every(item=>item.country!=="US"&&(!type||item.mediaType===type)));
    const batch=mixed.slice(0,12);
    assert.equal(batch.filter(r=>["TW","CN"].includes(r.country)).length,10);
    assert.equal(batch.filter(r=>r.country==="JP").length,1);
    assert.equal(batch.filter(r=>r.country==="KR").length,1);
  }
  assert.ok(mixPicks(pool,"jk","").every(item=>["JP","KR"].includes(item.country)));
  assert.ok(mixPicks(pool,"other","").every(item=>item.country==="US"));
  assert.equal(mixPicks([{country:"CN"}],"taste","").length,1);
  assert.equal(mixPicks([{country:"KR"}],"taste","").length,1);
  assert.equal(mixPicks([],"taste","").length,0);
});
test("known origin overrides language and the regional discovery query fills missing movie origins",()=>{
  assert.equal(candidateCountry("US","CN","ja"),"US");
  assert.equal(candidateCountry(undefined,"CN","zh"),"CN");
  assert.equal(candidateCountry(undefined,undefined,"en"),undefined);
});

test("recommendations exclude aliases from the library and repeated batches without excluding remakes",()=>{
 const library=[{tmdbId:1,title:"长 夜",originalTitle:"The Night",releaseDate:"2023-04-01",mediaType:"tv"}];
 const rows=[["Other",2025],["长夜 第一季",2023],["The-Night",2023],["长夜",2025],["长夜",2025],["新片",2024]]
  .map(([title,year],i)=>({title,year:String(year),mediaType:"tv",tmdbId:i+1}));
 assert.deepEqual(distinctTitles(library,rows).map(r=>r.tmdbId),[4,6]);
 assert.deepEqual(distinctTitles(library,[...rows,...rows]).map(r=>r.tmdbId),[4,6]);
});

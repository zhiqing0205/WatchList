import test from "node:test";
import assert from "node:assert/strict";
import { searchHits, titles } from "../src/lib/source-results.ts";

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

test("M-Team links are derived only from a numeric ID and do not contain API credentials",()=>{
  const data={data:[
    {id:"123",name:"Series",smallDescr:"HD",size:2**30,status:{seeders:"23"},url:"secret",token:"secret"},
    {id:"../",name:"Bad ID"}
  ]};
  const rows=searchHits("mteam",{code:0,data});
  assert.deepEqual(rows[0],{title:"Series",detail:"1.00 GB · 23 做种 · HD",url:"https://kp.m-team.cc/detail/123"});
  assert.equal(rows[1].url,null);
});
test("PanSou deduplicates share links, limits fields and rejects unsafe URLs",()=>{
  const link={note:"First",url:"https://pan.quark.cn/s/sample",password:"Ab01",extra:"secret"};
  const items=[link,link,...["javascript:void(0)","https://pan.quark.cn.example.org/s/a","https://user@pan.quark.cn/s/b"].map((url,i)=>({...link,note:"Ignored "+i,url}))];
  const hits=searchHits("pansou",{code:200,data:{merged_by_type:{quark:items}}});
  assert.equal(hits.length,4);
  assert.deepEqual(hits[0],{title:"First",detail:"夸克",url:link.url,password:"Ab01"});
  assert.ok(hits.slice(1).every(r=>r.url===null&&!r.password));
  assert.equal(searchHits("pansou",{results:[{title:"A",links:[link]}]})[0].url,link.url);
  assert.deepEqual(searchHits("pansou",{total:0}),[]);
  assert.throws(()=>searchHits("pansou",{code:403,message:"secret"}),e=>!e.message.includes("secret"));
});

test("PanSou groups links by host, accepts channel labels and hides untrusted source metadata",()=>{
  const items=[
   {note:"Ep 1",url:"https://pan.baidu.com/s/one",source:"plugin:sample"},
   {note:"Ep 2",url:"https://pan.quark.cn/s/two",source:"tg:films"},
   {note:"Ep 3",source:"https://some.example/private"},
  ];
  const hits=searchHits("pansou",{merged_by_type:{others:items}});
  assert.deepEqual(hits.map(i=>i.detail),["百度网盘","夸克","其他"]);
  assert.deepEqual(hits.map(i=>i.channel),["插件 · sample","频道 · films",undefined]);
});

test("PanSou accepts Guangya share links and preserves the link and separate access code", () => {
  const url = "https://www.guangyapan.com/s/demo_1-A?pwd=12ab#folder";
  const hits = searchHits("pansou", { merged_by_type: { guangya: [
    { note: "Episode", url, password: "12ab" },
    { note: "Duplicate", url },
    { note: "Fake", url: "https://guangyapan.com.fake.example/s/test" },
  ] } });
  assert.equal(hits.length, 2);
  assert.equal(hits[0].detail, "光鸭云盘");
  assert.equal(hits[0].url, url);
  assert.equal(hits[0].password, "12ab");
  assert.equal(hits[1].url, null);
});

test("PanSou keeps distinct magnets with identical notes, including base32 and v2 hashes", () => {
  const links = [
    "magnet:?xt=urn:btih:" + "a".repeat(40) + "&dn=Sample%20Name",
    "magnet:?xt=urn:btih:" + "B".repeat(32),
    "magnet:?xt=urn:btmh:1220" + "c".repeat(64),
  ];
  const hits = searchHits("pansou", { data: { merged_by_type: {
    magnet: [...links,links[0]].map(url => ({note:"Sample",url})),
  } } });
  assert.deepEqual(hits.map(hit=>hit.url),links);
  assert.ok(hits.every(hit => hit.detail==="磁力"));
});

test("malformed magnets and arbitrary protocols never become open or copy actions", () => {
  for (const url of ["javascript:alert(0)", "magnet:?xt=invalid", "magnet:?xt=urn:btih:1234", "magnet://test?xt=urn:btih:"+"a".repeat(40), "data:text/plain,word"]) {
    const [hit] = searchHits("pansou",{results:[{title:"Note",links:[{type:"magnet",url}]}]});
    assert.equal(hit.url,null);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../public/"+path,import.meta.url),"utf8");
const paths = ["modes","features","how-it-works","worlds"];
test("existing home links to real pages, not disclosure anchors",()=>{
  const home=read("index.html"), app=read("app.js");
  for(const path of paths){
    assert.ok(home.includes('href="/'+path+'/"'));
    assert.ok(app.includes('href="/'+path+'/"'));
  }
  const headerNav = home.match(/<nav class="fl-nav"[^>]*>[\s\S]*?<\/nav>/)?.[0];
  assert.ok(headerNav);
  assert.doesNotMatch(headerNav, /href="#(?:app|features|modes|how|sync-worlds)"/);
  assert.match(home, /href="#app" aria-label="Live Site SYNC, play/);
  for(const control of ["createForm","joinForm","joinCode","joinName","createName"]) assert.ok(app.includes('id="'+control+'"'));
  assert.match(app,/history\.pushState\(\{\}, "", `\/\?room=/);
});
test("dedicated pages carry original distinct content with canonical links and no game scripts",()=>{
  const markers={modes:["Classic Sync","Twin","Odd One Out","Reverse","Perfect Sync"],features:["2 – 8 players","Changing modes","Pressure rounds","Big reveal"],"how-it-works":["Demo round","Join → Pick → Reveal → Sync","What is SYNC Party?"],worlds:["Live Site","Chat","Lovable",'href="/chat/"']};
  for(const path of paths){
    const page=read(path+"/index.html");
    assert.ok(page.includes('href="https://sync.jussco.company/'+path+'/"'));
    assert.ok(page.includes('href="/"'));
    assert.ok(page.includes('aria-current="page"'));
    for(const marker of markers[path]) assert.ok(page.includes(marker),marker);
    assert.doesNotMatch(page,/<script|<form|\/api\//);
  }
});

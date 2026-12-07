import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validateNote,noteHash,publishNotes,assertPrivateNotes} from './note_series.mjs';
import {slotAt,chooseReserve,released,publicationMetadata} from './reserve_release.mjs';
test('publication metadata supports reordered attributes and decoded URLs',()=>{
 assert.deepEqual(publicationMetadata(`<html><head><link href='https://example.com/a/' rel='canonical'><meta content='https://example.com/a.png?x=1&amp;y=2' property='og:image'></head></html>`),{canonical:'https://example.com/a/',image:'https://example.com/a.png?x=1&y=2'});
 assert.equal(publicationMetadata('<html></html>').image,undefined);
});
const now='2026-12-06T21:10:00Z';
const make=(slug,priority=50,topic=slug)=>({slug,meta:{reserve:{enabled:true,topic,priority,not_before:'2026-12-01T00:00:00Z',expires_at:'2026-12-10T00:00:00Z'}}});
const valid=()=>({ready:true}),hash=()=> 'verified-hash';
test('KST slots tolerate delay but never backfill afternoon or old slots',()=>{
 assert.equal(slotAt(now).slot,'morning');assert.equal(slotAt('2026-12-06T12:00:00Z').slot,'evening');assert.equal(slotAt('2026-12-06T05:52:00Z'),null);assert.equal(slotAt('2026-12-06T22:30:00Z'),null);
});

test('verified reserve remains private after nominal date until durable selection',()=>{
 const cwd=process.cwd(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'reserve-gate-'));
 const n={...make('reserve-fixture'),body:'검증할 개념을 설명합니다. '.repeat(220)};
 Object.assign(n.meta,{series:'basics',series_no:99,title:'검증용 원고',subtitle:'테스트',publish_at:'2026-12-01T06:00:00+09:00',references:[],related_terms:[]});
 n.meta.review={status:'approved',reviewer:'test-fixture',reviewed_at:'2026-12-01T00:00:00Z',content_sha256:noteHash(n)};
 try{
  process.chdir(dir);fs.mkdirSync('out');
  assert.equal(validateNote(n,now).ready,true);
  assert.equal(validateNote(n,now).due,false);
  assert.equal(publishNotes('out',{notes:[n],now}).length,0);
  assert.equal(assertPrivateNotes('out',{notes:[n],now}),1);
  const r=chooseReserve([n],[],now,validateNote,noteHash);
  fs.mkdirSync('publishing-records/columns',{recursive:true});
  fs.writeFileSync(`publishing-records/columns/${r.date}-${r.slot}.json`,JSON.stringify(r));
  assert.equal(publishNotes('out',{notes:[n],now}).length,1);
  const html=fs.readFileSync('out/blog/issues/reserve-fixture/index.html','utf8');
  assert.match(html,/blogShell/);assert.match(html,/blog-editorial.css/);
  n.body+='changed';assert.equal(validateNote(n,now).due,false);
 }finally{process.chdir(cwd);fs.rmSync(dir,{recursive:true,force:true});}
});
test('priority selection excludes expired, unverified, published and recent topics',()=>{
 const a=make('a',80),b=make('b',40),expired=make('expired',100);expired.meta.reserve.expires_at='2026-12-01';
 assert.equal(chooseReserve([a,b,expired],[],now,valid,hash).topic,'a');
 assert.equal(chooseReserve([a,b],[],now,valid,hash,['https://leeandnote.com/blog/issues/a/']).topic,'b');
 assert.equal(chooseReserve([a],[],now,()=>({ready:false}),hash),null);
 assert.equal(chooseReserve([a],[{topic:'a',scheduledAt:'2026-12-06T12:00:00Z'}],now,valid,hash),null);
});
test('slot is durable and release requires same URL/hash and nonfuture date',()=>{
 const n=make('a'),r=chooseReserve([n],[],now,valid,hash);
 assert.equal(chooseReserve([make('b')],[r],now,valid,hash),null);
 assert.equal(released(n,hash(n),now,[r]),true);
 assert.equal(released(n,'changed',now,[r]),false);
 assert.equal(released(n,hash(n),'2026-12-01',[r]),false);
 assert.equal(released(n,hash(n),'2026-12-11',[r]),false);
 assert.equal(released(n,hash(n),'2026-12-11',[{...r,status:'published'}]),true);
});

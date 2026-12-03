import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyCopy,publishedTableRows} from './daily_presentation.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {rebuildDailyPresentation} from './daily_presentation.mjs';
import {parseHTML} from 'linkedom';
test('bounded daily title and summary count reports, not distinct companies',()=>{
 const rows=Array.from({length:6},(_,i)=>({name:i<3?'삼성전자':'긴종목명'.repeat(10),code:i<3?'005930':String(i),receiptNo:String(i),cur:10+i,delta:i}));
 const c=dailyCopy('5percent','2026-11-30',[...rows,rows[0]]);
 assert.ok(c.title.length<=40);assert.match(c.title,/11\.30 5%보고 6건/);assert.match(c.description,/외 2건/);assert.doesNotMatch(c.description,/오늘|20261130/);
});
test('executive direction uses shares while ratio is independently preserved',()=>{
 const c=dailyCopy('executives','2026-11-30',[{name:'테스트(주)',receiptNo:'1',shareDelta:-848532,cur:0.16}]);
 assert.match(c.description,/-848,532주\(0.16%\)/);assert.doesNotMatch(c.title,/[()]/);
});
test('missing metrics are not made up',()=>{
 const c=dailyCopy('major-events','2026-11-30',[{name:'테스트',receiptNo:'1'}]);
 assert.doesNotMatch(c.description,/NaN|undefined|0%/);
});
test('public table recovery preserves signed shares and rejects another receipt date',()=>{
 const html=`<div class="articleBody"><table><tbody><tr><td class="stock"><strong>테스트</strong><small>005930 · KOSPI</small></td><td class="rate"><strong>19.13 → 19.13</strong></td><td class="shares"><strong>-44,663,816주</strong></td><td><a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261110000001">원문</a></td></tr></tbody></table></div>`;
 const {document}=parseHTML(html);const rows=publishedTableRows(document,'executives','2026-11-10');assert.equal(rows[0].shareDelta,-44663816);assert.equal(rows[0].delta,0);assert.equal(publishedTableRows(document,'executives','2026-11-11').length,0);
});
test('rebuild keeps URL, publication date and receipt IDs; missing source is held',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daily-layout-'));
 try {
  const date='2026-11-30',url=`/blog/executives/${date}/`;
  fs.mkdirSync(path.join(dir,url),{recursive:true});fs.mkdirSync(path.join(dir,'data/blog-disclosures'),{recursive:true});
  fs.writeFileSync(path.join(dir,url,'index.html'),`<html><head><title>Old</title><link rel="canonical" href="https://leeandnote.com${url}"><meta name="description" content="Old"><script type="application/ld+json">{"@type":"Article","datePublished":"2026-11-30"}</script></head><body><main><article><header class="blogHero"><h1>Old</h1><p class="lead">오늘</p></header><div class="articleBody"><p>20261130</p><a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261130000001">원문</a></div></article></main></body></html>`);
  assert.deepEqual(rebuildDailyPresentation(dir,{today:date}).held,[url]);
  fs.writeFileSync(path.join(dir,'data/blog-disclosures/20261130.json'),JSON.stringify([{name:'테스트',code:'005930',category:'임원·주요주주',date:'20261130',receiptNo:'20261130000001',url:'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261130000001',shareDelta:100,cur:1}]));
  assert.equal(rebuildDailyPresentation(dir,{today:date}).changes.length,1);
  const html=fs.readFileSync(path.join(dir,url,'index.html'),'utf8'),{document:d}=parseHTML(html);
  assert.match(html,/20261130000001/);assert.match(html,/"datePublished":"2026-11-30"/);
  assert.doesNotMatch(d.querySelector('article').textContent,/오늘|20261130/);
  assert.ok(fs.existsSync(path.join(dir,'daily/index.html')));
 } finally {fs.rmSync(dir,{recursive:true});}
});

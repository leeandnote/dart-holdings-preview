import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {tickerItems, applyHomeColumn} from './home_column.mjs';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'col-'));
  fs.mkdirSync(path.join(dir, 'data/blog-disclosures'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'stock/005930'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'stock/005930/index.html'), '<html></html>');
  fs.writeFileSync(path.join(dir, 'data/latest.json'), JSON.stringify({rows: [
    {'접수일': '20261203', '종목명': 'A사', '종목코드': '000001', '보고자': '갑', '직전지분율': 0, '이번지분율': 28.64, '접수번호': '20261203000001', DART_URL: 'https://dart.fss.or.kr/a'}]}));
  fs.writeFileSync(path.join(dir, 'data/blog-disclosures/20261204.json'), JSON.stringify([
    {name: '삼성전자', code: '005930', reporter: '이 재 용', shareDeltaText: '+95주', category: '임원·주요주주', date: '20261204', receiptNo: '20261204000002'}]));
  fs.writeFileSync(path.join(dir, 'data/disclosure_signals.json'), JSON.stringify({rows: [
    {'접수일': '20261204', '공시유형': '단일판매·공급계약', '종목명': 'D사', '종목코드': '000004', '계약금액': 227560800000, '매출대비비율': 11.11, '접수번호': '20261204000003'}]}));
  fs.writeFileSync(path.join(dir, 'index.html'), '<html><head></head><body><main><nav class="report-anchor"><a href="#x">데이터</a></nav><header id="report-top"></header><section id="report-data"></section><section id="report-stock"></section><section id="report-reports"></section><section id="report-verification"></section><section class="rn-home-faq"></section></main><nav class="searchReadingLinks"><a href="/x">주식 공시 보는 법</a></nav></body></html>');
  return dir;
}

test('ticker: newest first, readable lines, links to the timeline when the stock page exists', () => {
  const dir = fixture();
  try {
    const items = tickerItems(dir);
    assert.deepEqual(items.map(x => x.kind), ['대형수주', '임원보고', '5% 보고']);
    assert.equal(items[0].text, '2,276억 · 매출 대비 11.1%');
    assert.equal(items[1].text, '이재용 +95주');
    assert.equal(items[1].href, '/stock/005930/#trend');
    assert.equal(items[2].text, '갑 0% → 28.64%');
    assert.equal(items[2].href, 'https://dart.fss.or.kr/a');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('home column: section menu removed, one ticker, dots for present sections, idempotent', () => {
  const dir = fixture();
  try {
    applyHomeColumn(dir); const r = applyHomeColumn(dir);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.doesNotMatch(html, /report-anchor|id="report-stock"|id="report-reports"|id="report-verification"|searchReadingLinks/);
    assert.equal((html.match(/class="home-ticker"/g) || []).length, 1);
    assert.ok(html.indexOf('home-ticker') < html.indexOf('id="report-top"'));
    assert.equal(r.dots, 3);
    assert.match(html, /id="home-faq"/);
    assert.equal((html.match(/home-column\.css/g) || []).length, 1);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('data section: four pages, first open, real page screens, no daily counts', async () => {
  const {dataShowcaseHtml} = await import('./home_column.mjs');
  const html = dataShowcaseHtml();
  assert.equal((html.match(/<details class="data-show__item" name="home-data"/g) || []).length, 4);
  assert.equal((html.match(/ open>/g) || []).length, 1);
  for (const k of ['5percent', 'executives', 'contracts', 'major-events']) {
    assert.match(html, new RegExp(`/assets/home/${k}-1\\.webp`));
    assert.ok(fs.existsSync(path.join('site/assets/home', `${k}-2.webp`)), `${k} screen exists`);
  }
  assert.doesNotMatch(html, /건 접수|평소\(/);
});

test('home: series sections merge into one insights block, daily notes out, calm telegram card', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'col2-'));
  try {
    const card = (k, no, title, date) => `<article class="rn-note-card"><img src="/a.png"><p class="rn-note-badge">${k.toUpperCase()} no.${no}</p><h3><a href="/blog/issues/${k}${no}/">${title}</a></h3><small>${date ? `<time datetime="${date}">${date}</time> · ` : ''}3분</small></article>`;
    fs.writeFileSync(path.join(dir, 'index.html'), `<html><head></head><body><main><header id="report-top"></header>
<section id="report-curation"></section>
<section id="report-insights" class="rn-series-browser"><div id="series-panel-disclosure">${card('disclosure', 6, '유상증자', '2026-11-25')}</div><div id="series-panel-investor">${card('investor', 3, '삼성전자 임원', '')}</div><div id="series-panel-basics">${card('basics', 8, 'CES', '2026-12-05')}</div></section>
<section><h2>시리즈 한눈에</h2><div class="rn-series-tiles"></div></section>
<section id="home-daily"><ul class="rn-daily-list"><li>x</li></ul></section>
<section class="rn-subscription"><h2>새로운 공시</h2><a href="https://t.me/leeandnote">텔레그램</a><img src="/fox.png"></section></main></body></html>`);
    applyHomeColumn(dir); applyHomeColumn(dir);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.equal((html.match(/class="hd-section home-insights"/g) || []).length, 1);
    assert.doesNotMatch(html, /report-curation|rn-series-browser|rn-series-tiles|rn-daily-list|rn-subscription/);
    assert.match(html, /role="tab" id="ins-tab-latest"/);
    assert.ok(html.indexOf('CES') < html.indexOf('유상증자'), '최신 글이 먼저');
    assert.match(html, /class="home-subscribe"/);
    assert.equal((html.match(/home-subscribe"/g) || []).length, 1);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

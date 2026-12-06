import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {tourSteps, tourHtml, applyHomeTour} from './home_tour.mjs';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-'));
  fs.mkdirSync(path.join(dir, 'data/blog-disclosures'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'data/latest.json'), JSON.stringify({rows: [
    {'접수일': '20261204', '종목명': 'A사', '보고자': '갑', '직전지분율': 0, '이번지분율': 28.64},
    {'접수일': '20261204', '종목명': 'B사', '보고자': '을', '직전지분율': 10, '이번지분율': 9}]}));
  fs.writeFileSync(path.join(dir, 'data/blog-disclosures/20261204.json'), JSON.stringify([
    {name: 'C사', code: '000001', reporter: '이 재 용', reporterType: '오너·특수관계', shareDelta: 11158000, category: '임원·주요주주', date: '20261204', receiptNo: '20261204000001'}]));
  fs.writeFileSync(path.join(dir, 'data/disclosure_signals.json'), JSON.stringify({rows: [
    {'접수일': '20261204', '공시유형': '단일판매·공급계약', '종목명': 'D사', '계약금액': 5546200000000, '매출대비비율': 18.2, '계약상대방': '발주처'}]}));
  fs.writeFileSync(path.join(dir, 'index.html'), '<html><head><title>t</title></head><body><main><section id="report-top"><h1>공시를 데이터로 읽습니다</h1></section><section id="next"></section></main></body></html>');
  return dir;
}

test('tour steps are built from real data files, biggest moves first', () => {
  const dir = fixture();
  try {
    const steps = tourSteps(dir);
    assert.deepEqual(steps.map(s => s.key), ['5percent', 'executives', 'contracts']);
    assert.equal(steps[0].rows[0].value, '0% → 28.64%');
    assert.equal(steps[1].rows[0].meta, '이재용 오너');
    assert.equal(steps[2].rows[0].value, '5.5조 · 18.2%');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('tour is inserted right after the hero, once, with versioned assets', () => {
  const dir = fixture();
  try {
    assert.equal(applyHomeTour(dir), 3);
    applyHomeTour(dir);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.equal((html.match(/id="home-tour"/g) || []).length, 1);
    assert.ok(html.indexOf('id="report-top"') < html.indexOf('id="home-tour"') && html.indexOf('id="home-tour"') < html.indexOf('id="next"'));
    assert.match(html, /home-tour\.css\?v=/);
    assert.equal((html.match(/home-tour\.mjs/g) || []).length, 1);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('no tour when there is not enough data', () => {
  assert.equal(tourHtml([]), '');
});

test('hero becomes the timeline entrance: headline, search, stats, content links', () => {
  const dir = fixture();
  try {
    fs.writeFileSync(path.join(dir, 'index.html'), '<html><head></head><body><main><section id="report-top"><h1>공시를 데이터로 읽습니다</h1><div class="hd-metrics"><div><strong data-count="8779">8,779</strong></div></div></section><section id="next"></section></main><script type="application/json" id="report-question-data">[]</script></body></html>');
    applyHomeTour(dir); applyHomeTour(dir);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.match(html, /종목에 무슨 일이 있었는지/);
    assert.doesNotMatch(html, /공시를 데이터로/);
    assert.match(html, /<b>8,779<\/b>건 공시/);
    assert.equal((html.match(/class="home-hero__search"/g) || []).length, 1);
    assert.match(html, /home-hero__slogan">DISCLOSURES &amp; NEWS, ON ONE CHART/);
    assert.doesNotMatch(html, /home-hero__links/);
    assert.doesNotMatch(html, /report-question-data/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('hero shows the last update time in KST and the price close date', async () => {
  const {heroHtml} = await import('./home_tour.mjs');
  const html = heroHtml({stocks: [{code: '005930', name: '삼성전자'}], updatedAt: new Date('2026-12-06T08:58:00Z'), closeDate: '2026-12-04'});
  assert.match(html, /최종 업데이트 <time datetime="2026-12-06T08:58:00.000Z">2026\.12\.06 17:58<\/time> · 주가 12\.04 종가 기준/);
  assert.match(html, /DISCLOSURES &amp; NEWS, ON ONE CHART/);
});

test('hero lists data sources and infrastructure as plain text links', async () => {
  const {heroHtml} = await import('./home_tour.mjs');
  const html = heroHtml({stocks: []});
  for (const t of ['DATA FROM', 'BUILT ON', 'https://dart.fss.or.kr', 'https://www.cloudflare.com', 'https://github.com', 'https://www.gabia.com']) assert.ok(html.includes(t), t);
  assert.doesNotMatch(html.match(/<div class="home-sources"[\s\S]*?<\/div>/)[0], /<img/);
});

test('timeline slides: no side list when every view is a stock chart', async () => {
  const {tourHtml} = await import('./home_tour.mjs');
  const step = (code, label) => ({key: 'trend', code, label, href: `/stock/${code}/#trend`, head: `${label} 차트 타임라인`, sub: '', col: '', title: 't', desc: 'd', rows: []});
  const html = tourHtml([step('005930', '삼성전자'), step('000660', 'SK하이닉스')]);
  assert.match(html, /home-tour--slides/);
  assert.doesNotMatch(html, /home-tour__views/);
  assert.equal((html.match(/data-panel=/g) || []).length, 2);
});

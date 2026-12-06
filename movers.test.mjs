import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {headlinesFor, moversData, moversSectionHtml, moversPageBody, dayLabel, pct} from './movers.mjs';

const prices = rows => `window.__PRICE_CHUNKS__ = [${rows.map(([date, close]) => JSON.stringify({date, close})).join(',')}];`;
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-'));
  for (const d of ['data/prices', 'data/news', 'data/blog-disclosures']) fs.mkdirSync(path.join(dir, d), {recursive: true});
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  fs.writeFileSync(path.join(dir, 'data/prices/005930.js'), prices(days.map((d, i) => [d, 100 + i])));
  fs.writeFileSync(path.join(dir, 'data/prices/000001.js'), prices(days.map((d, i) => [d, i === 3 ? 130 : 100])));
  fs.writeFileSync(path.join(dir, 'data/prices/000002.js'), prices(days.map((d, i) => [d, i === 3 ? 90 : 100])));
  fs.writeFileSync(path.join(dir, 'data/news/000001.json'), JSON.stringify({items: [
    {date: '2026-12-04T01:00:00.000Z', title: '에이사 상한가… 대형 수주', url: 'https://n/1', publisher: '한국경제'},
    {date: '2026-12-04T02:00:00.000Z', title: '[특징주] 에이 사 상한가', url: 'https://n/2', publisher: '이데일리'},
    {date: '2026-12-04T03:00:00.000Z', title: '에이사 상한가… 대형 수주 (종합)', url: 'https://n/3', publisher: '연합'},
    {date: '2026-12-04T03:00:00.000Z', title: '시장 전반 강세', url: 'https://n/4', publisher: '연합'},
    {date: '2026-12-02T03:00:00.000Z', title: '에이사 지난주 이야기', url: 'https://n/5', publisher: '연합'}]}));
  fs.writeFileSync(path.join(dir, 'data/latest.json'), JSON.stringify({rows: [
    {'접수일': '20261204', '종목명': '비사', '종목코드': '000002', '보고자': '갑', '직전지분율': 6, '이번지분율': 4.9, '접수번호': '1'},
    {'접수일': '20261204', '종목명': '삼성전자', '종목코드': '005930', '보고자': '을', '직전지분율': 5, '이번지분율': 6, '접수번호': '2'},
    {'접수일': '20261204', '종목명': '에이사', '종목코드': '000001', '보고자': '병', '직전지분율': 5, '이번지분율': 7, '접수번호': '3'}]}));
  return dir;
}

test('headlines: same day, title has the name (spaces ignored), one per story, newest first', () => {
  const items = JSON.parse(fs.readFileSync(path.join(fixture(), 'data/news/000001.json'))).items;
  const h = headlinesFor(items, '에이사', '2026-12-04');
  assert.deepEqual(h.map(x => x.url), ['https://n/3', 'https://n/2']);
});

test('movers: latest day first, up and down sorted, news and disclosures attached', () => {
  const dir = fixture();
  try {
    const d = moversData(dir, {days: 3, universe: [{code: '005930', name: '삼성전자', market: 'KOSPI'}, {code: '000001', name: '에이사', market: 'KOSDAQ'}, {code: '000002', name: '비사', market: 'KOSPI'}]});
    assert.deepEqual(d.map(x => x.date), ['2026-12-04', '2026-12-03', '2026-12-02']);
    const top = d[0].up[0];
    assert.equal(top.code, '000001'); assert.equal(pct(top.chg), '+30.0%');
    assert.equal(top.news.length, 2);
    assert.equal(top.disc[0].kind, '5% 보고');
    assert.equal(d[0].down[0].code, '000002');
    assert.equal(dayLabel('2026-12-04'), '12.04 (금)');
    const home = moversSectionHtml(d);
    assert.match(home, /지난 장, 크게 움직인 종목과 그날 뉴스/);
    assert.match(home, /href="\/stock\/000001\/#trend-2026-12-04"/);
    assert.match(home, /id="mv-home-down"[^>]*hidden/);
    const page = moversPageBody(d);
    assert.equal((page.match(/role="tabpanel"/g) || []).length, 3);
    assert.match(page, /rel="noopener noreferrer nofollow"/);
    assert.match(page, /원인이라는 뜻은 아닙니다/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

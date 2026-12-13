import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {backfillPrices, backfillDisclosures} from './backfill_trend_history.mjs';
import {trendHistory} from './stock_pages.mjs';
import {backfillQueries} from './stock_trend.mjs';

const ok = body => ({ok: true, status: 200, json: async () => body});

test('prices: Naver candles fill missing days and replace wrong closes, stopping at the cutoff', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-'));
  try {
    fs.mkdirSync(path.join(root, 'data/prices'), {recursive: true});
    fs.writeFileSync(path.join(root, 'data/prices/005930.js'), `window.__PRICE_CHUNKS__ = window.__PRICE_CHUNKS__ || {}; window.__PRICE_CHUNKS__['005930'] = ${JSON.stringify([{date: '2025-01-02', close: 5}, {date: '2026-08-03', close: 1}])};`);
    const text = `[['날짜','시가','고가','저가','종가','거래량','외국인소진율'],["20260803", 9, 9, 9, 9, 1, 0],["20260804", 2, 2, 2, 2, 1, 0],["20261207", 3, 3, 3, 3, 1, 0]]`;
    let url = '';
    const r = await backfillPrices([{code: '005930', market: 'KOSPI'}], {root, cutoff: '2026-12-04', request: async u => { if (/m\.stock\.naver\.com/.test(u)) return {ok: true, status: 200, json: async () => []}; url = u; return {ok: true, status: 200, text: async () => text}; }});
    assert.match(url, /siseJson\.naver\?symbol=005930/);
    assert.equal(r.added, 1);
    assert.equal(r.changed, 1);
    const saved = JSON.parse(fs.readFileSync(path.join(root, 'data/prices/005930.js'), 'utf8').match(/= (\[.*\]);?$/)[1]);
    assert.deepEqual(saved.map(x => [x.date, x.close]), [['2025-01-02', 5], ['2026-08-03', 9], ['2026-08-04', 2]], '네이버 범위 밖의 옛 값은 두고, 겹치는 날은 네이버 값으로');
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

test('disclosures: pages through DART, keeps chart types only, history merges into the timeline', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-'));
  try {
    fs.mkdirSync(path.join(root, 'data/corp'), {recursive: true});
    fs.writeFileSync(path.join(root, 'data/corp/005930.json'), JSON.stringify({disclosures: [{corpCode: '00126380'}]}));
    const urls = [];
    const pages = {1: {status: '000', total_page: 2, list: [{rcept_dt: '20260310', rcept_no: '1', report_nm: '임원ㆍ주요주주특정증권등소유상황보고서', flr_nm: '이재용'}, {rcept_dt: '20260311', rcept_no: '2', report_nm: '기업설명회(IR)개최', flr_nm: '삼성전자'}]},
      2: {status: '000', total_page: 2, list: [{rcept_dt: '20260131', rcept_no: '3', report_nm: '연결재무제표기준영업(잠정)실적(공정공시)', flr_nm: '삼성전자'}]}};
    const r = await backfillDisclosures([{code: '005930', name: '삼성전자'}], {root, key: 'k', pause: 0, now: new Date('2026-12-06T00:00:00Z'),
      request: async url => { urls.push(url); return ok(pages[new URL(url).searchParams.get('page_no')]); }});
    assert.equal(r.calls, 2); assert.equal(r.rows, 2);
    assert.match(urls[0], /corp_code=00126380&bgn_de=20251205&end_de=20261206/);
    const h = trendHistory(root, '005930');
    assert.equal(h.from, '20251205');
    assert.deepEqual(h.rows.map(x => x.receiptNo), ['1', '3']);
    fs.mkdirSync(path.join(root, 'data/prices'), {recursive: true});
    const q = backfillQueries(root, '005930', '삼성전자');
    assert.ok(q.some(x => x.query === '"삼성전자" 실적' && x.date === '2026-01-31'));
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

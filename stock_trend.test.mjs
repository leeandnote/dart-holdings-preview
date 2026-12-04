import test from 'node:test';
import assert from 'node:assert/strict';
import {computeReaction, trendType, trendEvents, trendSection, trendGeometry} from './stock_trend.mjs';

const prices = Array.from({length: 80}, (_, i) => ({date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), close: 100 + i}));

test('reaction uses the last close before the event as the base', () => {
  const r = computeReaction(prices, '2026-01-11'); // base = 01-10 (close 109)
  assert.equal(prices[r.baseIdx].date, '2026-01-10');
  assert.equal(r.d1, 110 / 109 - 1);
  assert.equal(r.pre5, 109 / 104 - 1);
  assert.equal(computeReaction(prices, '2026-04-01').d1, null); // no price after the last day
});

test('disclosure titles map to trend types', () => {
  assert.equal(trendType('주식등의대량보유상황보고서(일반)'), '지분보고');
  assert.equal(trendType('임원ㆍ주요주주특정증권등소유상황보고서'), '임원보고');
  assert.equal(trendType('단일판매ㆍ공급계약체결'), '수주');
  assert.equal(trendType('주요사항보고서(자기주식취득결정)'), '주식·지배구조');
  assert.equal(trendType('특수관계인과의보험거래'), '기타');
});

test('same-day disclosures of one type are merged into one event', () => {
  const rows = [1, 2, 3].map(i => ({title: '임원ㆍ주요주주특정증권등소유상황보고서', date: '20260115', receiptNo: '2026011500000' + i, reporter: '임원' + i}));
  const ev = trendEvents(rows, prices);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].title, '임원보고 3건');
});

test('paid reactions (D+5, D+20) never reach the public page', () => {
  const rows = [{title: '주식등의대량보유상황보고서(일반)', date: '20260201', receiptNo: '20260201000001'}];
  const html = trendSection({code: '005930', name: '삼성전자', rows}, prices);
  const json = JSON.parse(html.match(/<script type="application\/json" id="trend-data">([\s\S]*?)<\/script>/)[1]);
  assert.ok(json.events.length === 1);
  assert.deepEqual(Object.keys(json.events[0]).filter(k => /d5|d20/.test(k)), []);
});

test('markers on the same day stack instead of overlapping', () => {
  const g = trendGeometry(prices.map(p => p.close), [70, 70, 71], 63);
  assert.deepEqual(g.marks.map(m => m.stack), [0, 1, 0]);
  assert.equal(trendGeometry(prices.map(p => p.close), [5], 63).marks[0], null); // outside the 3-month window
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { marketEvents, marketSources } from './site/calendar-market-events.mjs';
import { koreanTime } from './site/calendar-macro.mjs';

test('market events carry source, review date and unique valid dates', () => {
  assert.equal(marketEvents.length, 35);
  assert.equal(new Set(marketEvents.map(e => e.date + e.title)).size, marketEvents.length);
  for (const e of marketEvents) {
    assert.equal(new Date(e.date).toISOString().slice(0,10), e.date);
    assert.ok(marketSources[e.source][1].startsWith('https://'));
    assert.match(e.checkedAt, /^2026-(10-19|11-07|12-13)$/);
    assert.ok(e.status && e.description && e.zone && e.time);
    if(e.instant) assert.deepEqual(koreanTime(e.instant), {date:e.date,time:e.time});
  }
});
test('US calls cross midnight while China releases remain on the local date', () => {
  for(const [source,date,time] of [['meta','2026-10-22','05:30 KST'],['tesla','2026-10-22','06:30 KST'],['amazon','2026-10-30','06:00 KST']]) {
    const e=marketEvents.find(e=>e.source===source);
    assert.equal(e.date,date); assert.equal(e.time,time);
  }
  for(const e of marketEvents.filter(e=>e.source==='nbs')) {
    assert.equal(e.time,'11:00 KST'); assert.equal(e.date,e.localDate);
    assert.equal(e.status,'공식 예정');
  }
});
test('unconfirmed trade release and date-only events never invent a timestamp', () => {
  const trade=marketEvents.find(e=>e.source==='customsRule');
  assert.equal(trade.status,'규칙 기준'); assert.equal(trade.instant,undefined);
  const expiry=marketEvents.filter(e=>e.type==='expiry');
  assert.deepEqual(expiry.map(e=>e.date),['2026-10-16','2026-11-20','2026-12-18']);
  for(const e of expiry) {assert.equal(e.instant,undefined);assert.match(e.description,/AM/);}
});
test('Nasdaq-100 reconstitution: announce, trade at the close, take effect', () => {
  const ndx = marketEvents.filter(e => /나스닥100/.test(e.title));
  assert.deepEqual(ndx.map(e => e.date), ['2026-12-03', '2026-12-11', '2026-12-18', '2026-12-21']);
  for (const e of ndx) { assert.equal(e.type, 'index'); assert.equal(e.region, 'US'); }
  assert.match(ndx[1].description, /Anthropic.*코어위브/);
});

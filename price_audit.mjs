// 일봉 점검·교정: 우리 가격 파일(site/data/prices/*.js, 주로 Yahoo)을 네이버 일봉과 맞춰 본다.
//   점검 항목: 거래량 0인데 전날 종가를 그대로 복사한 날(야후가 그날 값을 못 받은 경우), 하루 ±30% 초과(가격제한폭 밖),
//             고가<저가 같은 깨진 값, 빠진 거래일, 네이버 종가와 1% 넘게 다른 날
//   --fix: 네이버 값으로 바꾼다 (네이버에 없는 날짜는 기존 값을 둔다). 네이버 일봉은 액면분할·병합이 반영된 수정주가다.
// 사용: node price_audit.mjs [--fix] [--universe] [--codes 005930,000660] [--concurrency 6] [--report report.json]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'site');
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function readChunk(file) {
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, 'utf8'), start = text.indexOf('= [');
  if (start < 0) return [];
  return JSON.parse(text.slice(start + 2).replace(/;\s*$/, '')).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date)).sort((a, b) => a.date.localeCompare(b.date));
}
export function writeChunk(file, code, items) {
  fs.writeFileSync(file, `window.__PRICE_CHUNKS__ = window.__PRICE_CHUNKS__ || {}; window.__PRICE_CHUNKS__['${code}'] = ${JSON.stringify(items)};`, 'utf8');
}

// 네이버 siseJson 응답: [['날짜','시가','고가','저가','종가','거래량','외국인소진율'], ["20261211", 1, 2, 3, 4, 5, 6.7], ...]
export function parseNaverSise(text) {
  const rows = JSON.parse(String(text).trim().replace(/'/g, '"'));
  const out = [];
  for (const r of rows.slice(1)) {
    const [d, open, high, low, close, volume] = r;
    if (!/^\d{8}$/.test(String(d).trim()) || !(close > 0)) continue;
    const ds = String(d).trim();
    out.push({date: `${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`, open: +open || close, high: +high || close, low: +low || close, close: +close, volume: +volume || 0});
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// 네이버 일별 시세: 등락의 기준이 되는 전일 기준가(= 종가 − 전일 대비)를 함께 준다.
// 일봉 종가는 넥스트레이드 포함 마지막 체결가라, 다음 날 등락률의 기준(한국거래소 정규장 종가)과 다를 수 있다.
export function parseNaverDaily(list) {
  const out = new Map();
  for (const x of list || []) {
    const date = String(x.localTradedAt || '').slice(0, 10), close = Number(String(x.closePrice).replace(/,/g, '')), diff = Number(String(x.compareToPreviousClosePrice).replace(/,/g, ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(close > 0) || !Number.isFinite(diff)) continue;
    const sign = ['4', '5'].includes(String(x.compareToPreviousPrice?.code)) && diff > 0 ? -1 : 1; // 하락인데 부호 없이 온 경우
    out.set(date, {close, base: close - sign * diff, ratio: Number(x.fluctuationsRatio)});
  }
  return out;
}
export async function fetchNaverBases(code, from, {request = fetch, timeout = 20000, pageSize = 60, maxPages = 6} = {}) {
  const out = new Map();
  for (let page = 1; page <= maxPages; page++) {
    let list;
    for (let i = 0; ; i++) {
      try { const r = await request(`https://m.stock.naver.com/api/stock/${code}/price?pageSize=${pageSize}&page=${page}`, {headers: {'user-agent': 'Mozilla/5.0'}, signal: AbortSignal.timeout(timeout)}); if (!r.ok) throw new Error('HTTP ' + r.status); list = await r.json(); break; }
      catch (e) { if (i >= 2) throw e; await sleep(2000 * (i + 1)); }
    }
    if (!Array.isArray(list) || !list.length) break;
    for (const [d, v] of parseNaverDaily(list)) out.set(d, v);
    if (String(list.at(-1).localTradedAt).slice(0, 10) < from || list.length < pageSize) break;
  }
  return out;
}
// 일봉에 전일 기준가(base)를 붙인다. 전날 종가와 같으면 붙이지 않는다(파일 크기 절약).
export function attachBases(items, bases) {
  for (let i = 0; i < items.length; i++) {
    const b = bases.get(items[i].date); if (!b || Math.abs(b.close - items[i].close) > 0.001) continue;
    if (i > 0 && Math.abs(b.base - items[i - 1].close) > 0.001) items[i].base = b.base; else delete items[i].base;
  }
  return items;
}
// 하루 등락률: 기준가가 있으면 기준가 대비, 없으면 전날 종가 대비
export const dayChange = (prev, cur) => cur.close / (cur.base || prev.close) - 1;

export async function fetchNaver(code, from, to, {request = fetch, timeout = 20000, withBase = true} = {}) {
  const items = await fetchNaverCandles(code, from, to, {request, timeout});
  if (withBase && items.length) { try { attachBases(items, await fetchNaverBases(code, from, {request, timeout})); } catch {} }
  return items;
}
async function fetchNaverCandles(code, from, to, {request = fetch, timeout = 20000} = {}) {
  const url = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${from.replace(/-/g, '')}&endTime=${to.replace(/-/g, '')}&timeframe=day`;
  for (let i = 0; ; i++) {
    try {
      const r = await request(url, {headers: {'user-agent': 'Mozilla/5.0', referer: 'https://finance.naver.com/'}, signal: AbortSignal.timeout(timeout)});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return parseNaverSise(await r.text());
    } catch (e) { if (i >= 2) throw e; await sleep(2000 * (i + 1)); }
  }
}

// 가격 파일 하나만 보고 찾을 수 있는 문제
export function auditSeries(p) {
  const issues = [];
  for (let i = 0; i < p.length; i++) {
    const x = p[i], prev = p[i - 1];
    if (x.high < x.low || x.close > x.high * 1.0001 || x.close < x.low * 0.9999) issues.push({type: 'ohlc', date: x.date});
    if (!prev) continue;
    if (!x.volume && x.close === prev.close && p[i + 1]?.volume > 0) issues.push({type: 'flat', date: x.date});
    const r = dayChange(prev, x);
    if (Math.abs(r) > 0.3001) issues.push({type: 'limit', date: x.date, change: +(r * 100).toFixed(1)});
  }
  return issues;
}

// 네이버와 날짜별로 맞춰 본다. 반환: 고친 시계열과 차이 목록
export function reconcile(ours, naver, {tolerance = 0.01} = {}) {
  const nv = new Map(naver.map(x => [x.date, x]));
  const first = naver[0]?.date, last = naver.at(-1)?.date;
  const diffs = [], merged = new Map(ours.map(x => [x.date, x]));
  for (const x of ours) {
    const n = nv.get(x.date);
    if (!n) { if (first && x.date >= first && x.date <= last) diffs.push({type: 'extra', date: x.date}); continue; }
    if (Math.abs(x.close / n.close - 1) > tolerance) diffs.push({type: 'close', date: x.date, ours: x.close, naver: n.close});
    else if (!x.volume && n.volume > 0) diffs.push({type: 'volume', date: x.date, naver: n.volume});
    else if ((n.base || 0) !== (x.base || 0)) diffs.push({type: 'base', date: x.date, ours: x.base || null, naver: n.base || null});
  }
  for (const n of naver) if (!merged.has(n.date)) diffs.push({type: 'missing', date: n.date});
  // 네이버 범위 안에서는 네이버 값이 기준. 네이버에 없는 그 범위 안의 날(휴장일 잘못 들어간 값)은 뺀다.
  for (const [d] of merged) if (first && d >= first && d <= last && !nv.has(d)) merged.delete(d);
  for (const n of naver) merged.set(n.date, n);
  return {items: [...merged.values()].sort((a, b) => a.date.localeCompare(b.date)), diffs};
}

async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({length: n}, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const fix = process.argv.includes('--fix'), concurrency = +arg('--concurrency', 6);
  const dir = path.join(ROOT, 'data/prices');
  let codes = fs.readdirSync(dir).filter(f => /^\d{6}\.js$/.test(f)).map(f => f.slice(0, 6));
  if (process.argv.includes('--universe')) { const u = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/trend-universe.json'), 'utf8')).list.map(x => x.code)); codes = codes.filter(c => u.has(c)); }
  if (arg('--codes')) codes = arg('--codes').split(',');
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const report = {checked: 0, fixed: 0, failed: [], before: {flat: 0, limit: 0, ohlc: 0}, after: {flat: 0, limit: 0, ohlc: 0}, diffs: {close: 0, volume: 0, missing: 0, extra: 0, base: 0}, stocks: []};
  await pool(codes, concurrency, async (code, k) => {
    const file = path.join(dir, code + '.js'), ours = readChunk(file);
    if (!ours.length) return;
    const before = auditSeries(ours);
    before.forEach(x => report.before[x.type]++);
    let naver;
    try { naver = await fetchNaver(code, ours[0].date, today); } catch (e) { report.failed.push(code + ':' + e.message); return; }
    report.checked++;
    if (!naver.length) { report.failed.push(code + ':empty'); return; }
    const {items, diffs} = reconcile(ours, naver);
    diffs.forEach(x => report.diffs[x.type]++);
    const after = auditSeries(items);
    after.forEach(x => report.after[x.type]++);
    if (arg('--codes')) (report.dump ||= {})[code] = {ours: ours.slice(-15), naver: naver.slice(-15), diffs: diffs.slice(-40)};
    if (diffs.length) {
      report.stocks.push({code, diffs: diffs.length, close: diffs.filter(x => x.type === 'close').length, sample: diffs.slice(-3), remaining: after.filter(x => x.type !== 'limit').length});
      if (fix) { writeChunk(file, code, items); report.fixed++; }
    }
    if ((k + 1) % 200 === 0) console.log(`[${k + 1}/${codes.length}]`);
    await sleep(60);
  });
  report.stocks.sort((a, b) => b.close - a.close);
  console.log('PRICE_AUDIT=' + JSON.stringify({...report, stocks: report.stocks.length, failed: report.failed.length, failedSample: report.failed.slice(0, 5), worst: report.stocks.slice(0, 15)}));
  for (const [c, d] of Object.entries(report.dump || {})) { const n = new Map(d.naver.map(x => [x.date, x])); console.log('DUMP ' + c + ' ' + d.ours.slice(-10).map(o => `${o.date}:${o.close}/${o.volume}|${n.get(o.date)?.close}/${n.get(o.date)?.volume}`).join(' ') + ' NAVER_LAST ' + d.naver.slice(-3).map(x => x.date + ':' + x.close).join(' ')); }
  if (arg('--report')) fs.writeFileSync(arg('--report'), JSON.stringify(report, null, 1));
}

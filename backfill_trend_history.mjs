// 차트 타임라인 1년치 채우기 (GitHub Actions에서 한 번, 이후 한 달에 한 번)
//  --prices       : 차트 타임라인 종목 최근 1년 종가를 Yahoo에서 다시 받아 site/data/prices/<code>.js 에 합친다 (빈 구간 메우기)
//  --disclosures  : DART 공시 목록 1년치 → site/data/trend-history/<code>.json (차트에 쓰는 유형만)
import fs from 'node:fs';
import path from 'node:path';
import {trendUniverse, trendType} from './stock_trend.mjs';
import {completedCloseCutoff} from './price_refresh_policy.mjs';

const ROOT = 'site';
const args = new Set(process.argv.slice(2));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// OpenDART는 분당 1,000회를 넘기면 접속을 막는다. 일시 오류는 잠시 쉬었다가 다시 시도한다.
export async function dartJson(url, {request = fetch, tries = 4, wait = [3000, 10000, 30000]} = {}) {
  for (let i = 0; ; i++) {
    try { return await (await request(url, {signal: AbortSignal.timeout(20000)})).json(); }
    catch (e) { if (i >= tries - 1) throw e; await sleep(wait[Math.min(i, wait.length - 1)]); }
  }
}
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch { return fallback; } };
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');

async function pool(list, n, worker) {
  const queue = [...list];
  await Promise.all(Array.from({length: n}, async () => { while (queue.length) await worker(queue.shift()); }));
}

// ── 주가 ──
function readChunk(root, code) {
  const file = path.join(root, 'data/prices', code + '.js');
  if (!fs.existsSync(file)) return [];
  const m = fs.readFileSync(file, 'utf8').match(/=\s*(\[.*\]);?\s*$/s);
  try { return m ? JSON.parse(m[1]) : []; } catch { return []; }
}
const round = v => Math.round(Number(v) * 100) / 100;
export async function backfillPrices(universe, {root = ROOT, request = fetch, cutoff = completedCloseCutoff()} = {}) {
  let filled = 0, added = 0; const errors = [];
  await pool(universe, 8, async s => {
    const symbol = `${s.code}.${s.market === 'KOSDAQ' ? 'KQ' : 'KS'}`;
    try {
      const res = await request(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=1y&interval=1d&events=history`, {headers: {'user-agent': 'Mozilla/5.0'}, signal: AbortSignal.timeout(15000)});
      if (!res.ok) throw new Error(String(res.status));
      const r = (await res.json())?.chart?.result?.[0], q = r?.indicators?.quote?.[0];
      if (!r?.timestamp?.length || !q) throw new Error('empty');
      const map = new Map(readChunk(root, s.code).map(x => [x.date, x]));
      const before = map.size;
      r.timestamp.forEach((t, i) => {
        const c = q.close?.[i];
        if (c == null || q.open?.[i] == null) return;
        const date = new Date((t + 9 * 3600) * 1000).toISOString().slice(0, 10);
        if (date > cutoff) return;
        if (!map.has(date)) map.set(date, {date, open: round(q.open[i]), high: round(q.high[i]), low: round(q.low[i]), close: round(c), volume: Number(q.volume?.[i] || 0)});
      });
      const items = [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
      fs.writeFileSync(path.join(root, 'data/prices', s.code + '.js'), `window.__PRICE_CHUNKS__ = window.__PRICE_CHUNKS__ || {}; window.__PRICE_CHUNKS__['${s.code}'] = ${JSON.stringify(items)};`);
      added += items.length - before; if (items.length > before) filled++;
    } catch (e) { errors.push(`${s.code}:${e.message}`); }
  });
  return {stocks: universe.length, filled, added, errors: errors.length, sample: errors.slice(0, 5)};
}

// ── DART 공시 목록 ──
export async function backfillDisclosures(universe, {root = ROOT, key = process.env.DART_API_KEY, request = fetch, days = 366, now = new Date(), pause = 250, freshDays = 7, wait} = {}) {
  if (!key) throw new Error('DART_API_KEY is missing');
  const out = path.join(root, 'data/trend-history');
  fs.mkdirSync(out, {recursive: true});
  const bgn = ymd(new Date(now.getTime() - days * 86400000)), end = ymd(now);
  let calls = 0, rowsKept = 0, done = 0; const errors = [];
  let skipped = 0;
  await pool(universe, 2, async s => {
    // 최근에 받은 종목은 건너뛴다 (새로 들어온 종목부터 채우고, 호출을 아낀다)
    const prev = readJson(path.join(out, s.code + '.json'), null);
    if (prev?.fetchedAt && now - Date.parse(prev.fetchedAt) < freshDays * 86400000) { skipped++; return; }
    const corp = readJson(path.join(root, 'data/corp', s.code + '.json'), {});
    const corpCode = corp.corpCode || corp.disclosures?.find(d => d.corpCode)?.corpCode;
    if (!corpCode) { errors.push(`${s.code}:no corp code`); return; }
    const rows = [];
    try {
      for (let page = 1, total = 1; page <= total && page <= 30; page++) {
        const url = `https://opendart.fss.or.kr/api/list.json?crtfc_key=${key}&corp_code=${corpCode}&bgn_de=${bgn}&end_de=${end}&page_no=${page}&page_count=100`;
        const j = await dartJson(url, {request, wait});
        calls++;
        await sleep(pause);
        if (j.status === '013') break; // 공시 없음
        if (j.status !== '000') throw new Error(`${j.status} ${j.message || ''}`);
        total = Number(j.total_page) || 1;
        for (const d of j.list || []) {
          const title = String(d.report_nm || '').replace(/\s+/g, ' ').trim();
          if (trendType(title) === '기타') continue; // 차트에 회색 점만 늘리는 공시는 뺀다
          rows.push({date: d.rcept_dt, receiptNo: d.rcept_no, title, reporter: String(d.flr_nm || '').trim(), url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.rcept_no}`, history: true});
        }
      }
      fs.writeFileSync(path.join(out, s.code + '.json'), JSON.stringify({code: s.code, name: s.name, from: bgn, to: end, fetchedAt: now.toISOString(), rows}));
      rowsKept += rows.length; done++;
    } catch (e) { errors.push(`${s.code}:${e.message}`); }
  });
  return {stocks: universe.length, done, skipped, calls, rows: rowsKept, errors: errors.length, sample: errors.slice(0, 5)};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const universe = trendUniverse(ROOT);
  if (args.has('--prices')) console.log('PRICES=' + JSON.stringify(await backfillPrices(universe)));
  if (args.has('--disclosures')) console.log('DISCLOSURES=' + JSON.stringify(await backfillDisclosures(universe)));
}

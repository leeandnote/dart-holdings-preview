// 차트 타임라인 종목 목록(site/data/trend-universe.json)을 만든다.
//   1) 기존 차트 종목은 모두 유지한다: 이미 고정 목록이 있으면 그 목록, 없으면 예전 방식(거래대금 상위 350) + 1년치 공시를 받아 둔 종목
//   2) 빈 자리는 시장별 시가총액 큰 순으로 채운다 (코스피 400 · 코스닥 600, stock_trend.mjs UNIVERSE_TARGET)
//   시가총액 = DART 주식총수현황(stockTotqySttus)의 보통주 발행주식총수 × 최근 종가. 종목당 1~3회 호출.
// 사용: DART_API_KEY=... node build_trend_universe.mjs [--dry] [--reset-added] [--reuse-shares]
//   --reuse-shares: 고정 목록에 이미 있는 주식 수는 다시 조회하지 않는다
//   --reset-added: 고정 목록 중 처음부터 있던 종목(source=base)만 유지하고, 시가총액으로 더한 자리는 다시 고른다
//   조회 실패가 3%를 넘으면 목록을 바꾸지 않고 멈춘다 (잘못된 시가총액 순위로 종목이 고정되지 않게)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {dartJson} from './backfill_trend_history.mjs';
import {trendCandidates, legacyUniverse, selectUniverse, UNIVERSE_FILE, UNIVERSE_TARGET} from './stock_trend.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'site');
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 최근 정기보고서 순서: 당해 3분기 → 반기 → 1분기 → 전년 사업보고서
export function reportOrder(now = new Date()) {
  const y = now.getUTCFullYear();
  return [[y, '11014'], [y, '11012'], [y, '11013'], [y - 1, '11011'], [y - 1, '11014']];
}
export const toNumber = v => { const n = Number(String(v ?? '').replace(/[^0-9.-]/g, '')); return Number.isFinite(n) ? n : 0; };
export function commonShares(list = []) {
  const row = list.find(r => String(r.se || '').replace(/\s/g, '') === '보통주');
  if (!row) return 0;
  // 발행주식총수 칸에 '발행할 주식의 총수'(정관상 한도)를 잘못 적은 보고서가 있어, 유통주식수+자기주식수와 3배 넘게 차이 나면 그쪽을 쓴다
  const istc = toNumber(row.istc_totqy), held = toNumber(row.distb_stock_co) + toNumber(row.tesstk_co);
  return held > 0 && istc > held * 3 ? held : istc;
}

export function corpCodes(root = ROOT) {
  const map = new Map();
  for (const c of readJson(path.join(root, 'data/latest.json'), {}).corps || []) if (c.stockCode && c.corpCode) map.set(c.stockCode, c.corpCode);
  const dir = path.join(root, 'data/corp');
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(n => /^\d{6}\.json$/.test(n))) {
    const code = f.slice(0, 6); if (map.has(code)) continue;
    const j = readJson(path.join(dir, f), {}); const cc = j.corpCode || (j.disclosures || []).find(d => d.corpCode)?.corpCode;
    if (cc) map.set(code, cc);
  }
  return map;
}

export async function fetchShares(corpCode, {key, request = fetch, now = new Date(), pause = 150, wait} = {}) {
  let calls = 0;
  for (const [year, rc] of reportOrder(now)) {
    const url = `https://opendart.fss.or.kr/api/stockTotqySttus.json?crtfc_key=${key}&corp_code=${corpCode}&bsns_year=${year}&reprt_code=${rc}`;
    const j = await dartJson(url, {request, wait});
    calls++; await sleep(pause);
    if (j.status === '020') throw new Error('DART 일일 한도 초과');
    if (j.status !== '000') continue;
    const shares = commonShares(j.list);
    if (shares > 0) return {shares, basis: `${year}-${rc}`, calls};
  }
  return {shares: 0, basis: null, calls};
}

export const plausibleCap = c => !(c.mcap > 0) || c.value / c.mcap >= 1e-5;

async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({length: n}, async () => { while (i < items.length) await fn(items[i++]); })); }

if (import.meta.url === `file://${process.argv[1]}`) {
  const key = process.env.DART_API_KEY; if (!key) throw new Error('DART_API_KEY is missing');
  const candidates = trendCandidates(ROOT);
  const pinned = readJson(path.join(ROOT, UNIVERSE_FILE));
  const historyDir = path.join(ROOT, 'data/trend-history');
  const reset = process.argv.includes('--reset-added'), reuse = process.argv.includes('--reuse-shares');
  const base = pinned?.list?.length
    ? pinned.list.filter(x => !reset || x.source === 'base').map(x => x.code)
    : [...new Set([...legacyUniverse(ROOT, candidates).map(x => x.code), ...(fs.existsSync(historyDir) ? fs.readdirSync(historyDir).map(f => f.slice(0, 6)) : []), '005930'])];
  const cc = corpCodes(ROOT), cached = new Map((pinned?.list || []).map(x => [x.code, x]));
  let calls = 0; const errors = [];
  await pool(candidates, 2, async c => {
    if (reuse && cached.get(c.code)?.shares > 0) { c.shares = cached.get(c.code).shares; c.mcap = c.shares * c.close; return; }
    const corp = cc.get(c.code); if (!corp) { errors.push(c.code + ':no corp code'); return; }
    try { const r = await fetchShares(corp, {key}); calls += r.calls; c.shares = r.shares || cached.get(c.code)?.shares || 0; c.basis = r.basis; c.mcap = c.shares * c.close; }
    catch (e) { errors.push(c.code + ':' + e.message); c.shares = cached.get(c.code)?.shares || 0; c.mcap = c.shares * c.close; }
  });
  // 주식 수를 잘못 적은 보고서 거르기: 하루 평균 거래대금이 시가총액의 0.001%도 안 되면 시가총액을 믿지 않는다
  let suspect = 0;
  for (const c of candidates) if (c.mcap > 0 && !plausibleCap(c)) { c.mcap = 0; suspect++; }
  const byCode = new Map(candidates.map(c => [c.code, c]));
  const list = selectUniverse(candidates, base).map(x => ({...x, shares: byCode.get(x.code)?.shares || null}));
  const summary = {candidates: candidates.length, suspect, base: base.length, baseKept: list.filter(x => x.source === 'base').length, added: list.filter(x => x.source === 'mcap').length, total: list.length, byMarket: Object.fromEntries(Object.keys(UNIVERSE_TARGET).map(m => [m, list.filter(x => x.market === m).length])), calls, errors: errors.length, sample: errors.slice(0, 5)};
  console.log('UNIVERSE=' + JSON.stringify(summary));
  if (errors.length > candidates.length * 0.03) { console.error(`시가총액 조회 실패 ${errors.length}건: 목록을 바꾸지 않습니다`); process.exit(1); }
  if (!process.argv.includes('--dry')) fs.writeFileSync(path.join(ROOT, UNIVERSE_FILE), JSON.stringify({generatedAt: new Date().toISOString(), rule: '기존 차트 종목 유지 + 시장별 시가총액 순 (코스피 400 · 코스닥 600)', target: UNIVERSE_TARGET, list}, null, 0));
}

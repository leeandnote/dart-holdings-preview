// 메모 후보 찾기: 주가가 크게 움직였는데 공시·메모가 없는 날을 뽑아 네이버 뉴스 검색 링크와 함께 보여준다.
// 주가(data/prices)와 DART 공시(data/trend-history, data/corp)만 쓴다. 기사는 읽지도 저장하지도 않는다.
//
//   node memo_candidates.mjs                 # 타임라인 전 종목, 최근 30일, '이 종목만 움직임'인 날만
//   node memo_candidates.mjs --all           # 시장·동반 종목을 따라간 날까지 전부
//   node memo_candidates.mjs 098460 005930   # 지정 종목만
//   node memo_candidates.mjs --days 90 --min 0.1 --top 50   # 기본은 움직임이 큰 순서로 20건
//
// 결과를 보고 기사를 직접 읽은 뒤, 사실을 내 문장으로 site/data/notes.json에 적는다.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPrices, trendCodes, loadMemos, newsSearchUrl, MOVE_THRESHOLD, moveContext, explainMove} from './stock_trend.mjs';

const iso = d => d.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');

export function memoCandidates(dir, code, {days = 30, min = MOVE_THRESHOLD, name, all = false, moves} = {}) {
  const prices = readPrices(dir, code);
  if (prices.length < 2) return [];
  const disc = new Set();
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } };
  for (const r of read(`data/trend-history/${code}.json`)?.rows || []) disc.add(iso(r.date));
  for (const r of read(`data/corp/${code}.json`)?.disclosures || []) if (r.date) disc.add(iso(String(r.date)));
  const memos = new Set(loadMemos(dir, code).map(m => m.date));
  const nm = name || read(`data/corp/${code}.json`)?.name || code;
  const from = Date.parse(prices.at(-1).date) - days * 86400000, out = [];
  for (let i = 1; i < prices.length; i++) {
    const d = prices[i].date, prev = prices[i - 1].date;
    if (Date.parse(d) < from) continue;
    const chg = prices[i].close / prices[i - 1].close - 1;
    if (Math.abs(chg) < min) continue;
    // 전날(장 마감 후 공시 포함)·당일 공시나 메모가 있으면 이미 설명된 날
    const explained = [...disc].some(x => x > prev && x <= d) || disc.has(prev) || memos.has(d);
    if (explained) continue;
    // 시장 전체나 같이 움직이는 종목을 따라간 날은 자동 설명으로 충분하다. 이 종목만 움직인 날만 후보로 (--all이면 전부)
    let why = null;
    try { why = explainMove(moves || moveContext(dir), code, d, chg); } catch {}
    if (!all && why && why.label !== '이 종목만 움직임') continue;
    out.push({code, name: nm, date: d, change: chg, why: why?.label || '', search: newsSearchUrl(nm, d)});
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = {};
  const codes = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--days') opt.days = Number(args[++i]);
    else if (args[i] === '--min') opt.min = Number(args[++i]);
    else if (args[i] === '--dir') opt.dir = args[++i];
    else if (args[i] === '--top') opt.top = Number(args[++i]);
    else if (args[i] === '--all') opt.all = true;
    else codes.push(args[i]);
  }
  const dir = opt.dir || path.join(path.dirname(fileURLToPath(import.meta.url)), 'site');
  const all = (codes.length ? codes : trendCodes(dir)).flatMap(c => memoCandidates(dir, c, opt));
  const top = opt.top || 20;
  const list = [...all].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, top).sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) { console.log('메모 후보가 없습니다.'); process.exit(0); }
  console.log(`메모 후보 ${all.length}건 중 움직임이 큰 ${list.length}건 (시장·동반 종목과 상관없이 혼자 ±${Math.round((opt.min ?? MOVE_THRESHOLD) * 100)}% 이상 움직인 날)\n`);
  for (const c of list) console.log(`${c.date}  ${c.name}(${c.code})  ${(c.change > 0 ? '+' : '') + (c.change * 100).toFixed(1)}%  ${c.why}\n  ${c.search}\n`);
}

// 차트 타임라인 종목의 업종 코드(DART 기업개황 induty_code)를 site/data/stock-industry.json에 모은다.
// 이미 있는 종목은 다시 묻지 않는다(새로 들어온 종목만 조회). 사용: DART_API_KEY=... node build_stock_industry.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dartJson } from './backfill_trend_history.mjs';
import { corpCodes } from './build_trend_universe.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'site');
const OUT = path.join(ROOT, 'data/stock-industry.json');
const key = process.env.DART_API_KEY; if (!key) throw new Error('DART_API_KEY is missing');
const universe = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/trend-universe.json'), 'utf8')).list;
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).codes || {} : {};
const cc = corpCodes(ROOT), codes = { ...prev }, todo = universe.filter(x => !prev[x.code] && cc.has(x.code));
let ok = 0, fail = 0;
for (const x of todo) {
  try {
    const j = await dartJson(`https://opendart.fss.or.kr/api/company.json?crtfc_key=${key}&corp_code=${cc.get(x.code)}`);
    if (j.status === '000' && j.induty_code) { codes[x.code] = j.induty_code; ok++; } else fail++;
  } catch { fail++; }
  await new Promise(r => setTimeout(r, 120));
}
fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), codes }));
console.log('STOCK_INDUSTRY=' + JSON.stringify({ universe: universe.length, asked: todo.length, ok, fail, total: Object.keys(codes).length }));

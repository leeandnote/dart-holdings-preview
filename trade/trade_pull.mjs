// 무역 통계 수집기 — 산업 리포트용 품목(HS)별·국가별 월간 수출입.
// Convex를 쓰지 않고 data/trade/ 아래 정적 JSON으로만 저장한다. 지난 달까지 받은 구간은 다시 받지 않는다(최근 3개월은 수정 반영 위해 재수집).
//
// 사용: node trade/trade_pull.mjs <kr|us...> [--hs 8486,8901] [--probe]
//   kr  관세청 품목별 국가별 수출입실적 (data.go.kr) — 필수: DATA_GO_KR_KEY (일반 인증키 Decoding)
//   us  미국 Census 국제무역 HS 국가별 수출·수입 — 필수: CENSUS_API_KEY
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'trade');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'trade', 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const modules = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const PROBE = args.includes('--probe');
const KEYS = [process.env.DATA_GO_KR_KEY, process.env.CENSUS_API_KEY].filter(Boolean);
const hide = s => KEYS.reduce((t, k) => t.split(k).join('***').split(encodeURIComponent(k)).join('***'), String(s));

const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const today = () => new Date().toISOString().slice(0, 10);
const hsList = () => Object.keys(cfg.hs).filter(h => !flag('--hs') || flag('--hs').split(',').includes(h));
const ym = d => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const monthsBack = n => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d; };

let last = 0, calls = 0;
async function fetchText(url) {
  let status = 0, body = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = Math.max(0, last + 400 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait));
    last = Date.now(); calls++;
    const r = await fetch(url, { signal: AbortSignal.timeout(120000) }).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    body = await r.text();
    if (r.ok) return { status: r.status, body };
    status = r.status;
    if (status === 400 || status === 401 || status === 403 || status === 204) break;
    await new Promise(res => setTimeout(res, 3000 * (attempt + 1)));
  }
  return { status, body };
}

// 기간 분할: 기존 데이터 마지막 달 3개월 전부터, 없으면 fromYear부터. 관세청은 1년 단위 제한
function ranges(lastYm) {
  const start = lastYm ? (() => { const d = new Date(Date.UTC(+lastYm.slice(0, 4), +lastYm.slice(4) - 1, 1)); d.setUTCMonth(d.getUTCMonth() - 3); return d; })()
    : new Date(Date.UTC(cfg.fromYear, 0, 1));
  const end = monthsBack(1), out = [];
  for (let s = new Date(start); s <= end;) {
    const e = new Date(s); e.setUTCMonth(e.getUTCMonth() + 11); const ee = e > end ? end : e;
    out.push([ym(s), ym(ee)]); s = new Date(ee); s.setUTCMonth(s.getUTCMonth() + 1);
  }
  return out;
}
function merge(f, base, rows, keyOf) {
  const doc = readJSON(f, { ...base, rows: [] }), map = new Map(doc.rows.map(r => [keyOf(r), r]));
  for (const r of rows) map.set(keyOf(r), r);
  doc.rows = [...map.values()].sort((a, b) => a.ym.localeCompare(b.ym) || String(a.country).localeCompare(String(b.country)));
  doc.lastYm = doc.rows.at(-1)?.ym || null; doc.updated = today();
  writeJSON(f, doc); return doc;
}

// ---------- kr: 관세청 ----------
const tag = (x, t) => (x.match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1]?.trim() ?? '';
async function kr() {
  const key = process.env.DATA_GO_KR_KEY; if (!key) throw new Error('DATA_GO_KR_KEY 환경변수가 필요합니다');
  for (const hs of hsList()) {
    const f = path.join(OUT, 'kr', `${hs}.json`), rows = [];
    for (const [s, e] of ranges(readJSON(f, {}).lastYm)) {
      const url = `https://apis.data.go.kr/1220000/nitemtrade/getNitemtradeList?serviceKey=${encodeURIComponent(key)}&strtYymm=${s}&endYymm=${e}&hsSgn=${hs}`;
      const { status, body } = await fetchText(url);
      if (PROBE) { console.log('probe kr', hs, s, e, status, hide(body.slice(0, 800))); return; }
      const code = tag(body, 'resultCode');
      if (status !== 200 || (code && code !== '00')) throw new Error(`관세청 오류 HTTP ${status} ${code} ${tag(body, 'resultMsg') || hide(body.slice(0, 300))}`);
      for (const it of body.split('<item>').slice(1)) {
        const y = tag(it, 'year'); if (!/^\d{4}\.\d{2}$/.test(y)) continue; // '총계' 행 제외
        rows.push({ ym: y.replace('.', ''), country: tag(it, 'statCd'), countryName: tag(it, 'statCdCntnKor1'), hs: tag(it, 'hsCd'),
          expUsd: +tag(it, 'expDlr') || 0, impUsd: +tag(it, 'impDlr') || 0, expKg: +tag(it, 'expWgt') || 0, impKg: +tag(it, 'impWgt') || 0 });
      }
    }
    const doc = merge(f, { hs, label: cfg.hs[hs], source: '관세청 품목별 국가별 수출입실적', unit: 'USD' }, rows, r => `${r.ym}|${r.country}|${r.hs}`);
    console.log('kr', hs, cfg.hs[hs], `+${rows.length}`, `총 ${doc.rows.length}`, doc.lastYm);
  }
}

// ---------- us: Census ----------
async function us() {
  const key = process.env.CENSUS_API_KEY; if (!key) throw new Error('CENSUS_API_KEY 환경변수가 필요합니다');
  for (const hs of hsList()) {
    const lvl = `HS${hs.length}`;
    for (const [flow, pre, val] of [['imports', 'I', 'GEN_VAL_MO'], ['exports', 'E', 'ALL_VAL_MO']]) {
      const f = path.join(OUT, 'us', `${flow}_${hs}.json`), from = ranges(readJSON(f, {}).lastYm)[0]?.[0]; if (!from) continue;
      const url = `https://api.census.gov/data/timeseries/intltrade/${flow}/hs?get=CTY_CODE,CTY_NAME,${val}&${pre}_COMMODITY=${hs}&COMM_LVL=${lvl}&time=from+${from.slice(0, 4)}-${from.slice(4)}&key=${key}`;
      const { status, body } = await fetchText(url);
      if (PROBE) { console.log('probe us', flow, hs, status, hide(body.slice(0, 500))); return; }
      if (status === 204 || !body.trim()) { console.log('us', flow, hs, '새 자료 없음'); continue; }
      if (status !== 200) throw new Error(`Census 오류 HTTP ${status}: ${hide(body.slice(0, 300))}`);
      const [head, ...data] = JSON.parse(body), ix = k => head.indexOf(k), rows = [];
      for (const r of data) {
        const c = r[ix('CTY_CODE')]; if (!/^\d{4}$/.test(c) || c.startsWith('0') || /^[0-9]X/.test(c)) continue; // 합계·지역 묶음 제외
        rows.push({ ym: r[ix('time')].replace('-', ''), country: c, countryName: r[ix('CTY_NAME')], usd: +r[ix(val)] || 0 });
      }
      const doc = merge(f, { hs, flow, label: cfg.hs[hs], source: `US Census ${flow} (${val})`, unit: 'USD' }, rows, r => `${r.ym}|${r.country}`);
      console.log('us', flow, hs, cfg.hs[hs], `+${rows.length}`, `총 ${doc.rows.length}`, doc.lastYm);
    }
  }
}

const run = { kr, us };
if (!modules.length) { console.error('모듈을 지정하세요:', Object.keys(run).join(' ')); process.exit(1); }
for (const m of modules) {
  try { if (!run[m]) throw new Error(`알 수 없는 모듈 ${m}`); await run[m](); }
  catch (e) { console.error(m, hide(e.stack || e)); process.exitCode = 1; }
}
writeJSON(path.join(OUT, 'index.json'), { updated: today(), hs: cfg.hs });
console.log('무역 요청 수', calls);

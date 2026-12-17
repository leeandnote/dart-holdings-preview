// 거시·산업 지표 수집기 — 미국 FRED, 한국 KOSIS(통계청). 산업 리포트의 업황·환율·금리 배경 자료.
// Convex를 쓰지 않고 data/indicators/ 아래 정적 JSON으로만 저장한다.
//
// 사용: node indicators/indicators_pull.mjs <모듈...> [--word 검색어] [--tbl orgId/tblId,...]
//   eia           config.eia 미국 에너지(LNG 수출·가스·전력) → data/indicators/eia/{id}.json
//   fred          config.fred 시리즈 → data/indicators/fred/{id}.json (일별 시리즈는 월평균으로 저장)
//   kosis-search  config.kosisSearch 검색어로 통계표 후보 → data/indicators/kosis/catalog.json
//   kosis-meta    --tbl 통계표의 항목·분류 코드 → data/indicators/kosis/meta/{orgId}_{tblId}.json
//   kosis         config.kosis 시계열 → data/indicators/kosis/series/{id}.json
// 필수 환경변수: FRED_API_KEY, KOSIS_API_KEY (모듈별)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'indicators');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'indicators', 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const modules = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const KEYS = [process.env.FRED_API_KEY, process.env.KOSIS_API_KEY, process.env.EIA_API_KEY, process.env.ECOS_API_KEY].filter(Boolean);
const hide = s => KEYS.reduce((t, k) => t.split(k).join('***').split(encodeURIComponent(k)).join('***'), String(s));
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const today = () => new Date().toISOString().slice(0, 10);
const need = k => { if (!process.env[k]) throw new Error(`${k} 환경변수가 필요합니다`); return process.env[k]; };

let last = 0, calls = 0;
async function getJSON(url) {
  let status = 0, body = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = Math.max(0, last + 600 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait));
    last = Date.now(); calls++;
    const r = await fetch(url, { signal: AbortSignal.timeout(120000) }).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    body = await r.text(); status = r.status;
    if (r.ok) { try { return JSON.parse(body); } catch { throw new Error(`JSON 아님: ${hide(body.slice(0, 300))}`); } }
    if ([400, 401, 403, 404].includes(status)) break;
    await new Promise(res => setTimeout(res, 3000 * (attempt + 1)));
  }
  throw new Error(`요청 실패 HTTP ${status}: ${hide(body.slice(0, 300))}`);
}

// ---------- FRED ----------
async function fred() {
  const key = need('FRED_API_KEY'), base = 'https://api.stlouisfed.org/fred';
  for (const [id, label] of Object.entries(cfg.fred)) {
    try {
      const info = (await getJSON(`${base}/series?series_id=${id}&api_key=${key}&file_type=json`)).seriess?.[0] || {};
      const obs = (await getJSON(`${base}/series/observations?series_id=${id}&api_key=${key}&file_type=json&observation_start=${cfg.from}-01`)).observations || [];
      const daily = /^D/.test(info.frequency_short || ''), byMonth = new Map();
      for (const o of obs) {
        if (o.value === '.') continue;
        const k = daily ? o.date.slice(0, 7) : o.date; (byMonth.get(k) || byMonth.set(k, []).get(k)).push(+o.value);
      }
      const values = [...byMonth].map(([date, v]) => ({ date, value: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4) }));
      writeJSON(path.join(OUT, 'fred', `${id}.json`), { id, label, title: info.title, units: info.units, frequency: daily ? 'Monthly (avg of daily)' : info.frequency,
        seasonal: info.seasonal_adjustment_short, lastUpdated: info.last_updated, source: `https://fred.stlouisfed.org/series/${id}`, updated: today(), values });
      console.log('fred', id, label, values.length, values.at(-1)?.date, values.at(-1)?.value);
    } catch (e) { console.error('fred', id, '실패', hide(e.message)); process.exitCode = 1; }
  }
}

// ---------- EIA (미국 에너지정보청) ----------
async function eia() {
  const key = need('EIA_API_KEY'), { _note, ...series } = cfg.eia;
  for (const [id, label] of Object.entries(series)) {
    try {
      const j = await getJSON(`https://api.eia.gov/v2/seriesid/${id}?api_key=${key}`);
      if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 200));
      const r = j.response || {}, rows = r.data || [], from = cfg.from;
      // 시리즈마다 값 필드 이름이 다름(value, sales, generation 등) → 단위 필드와 짝인 숫자 필드를 찾는다
      const vKey = rows[0] && ('value' in rows[0] ? 'value' : Object.keys(rows[0]).find(k => `${k}-units` in rows[0])) || 'value';
      const values = rows.map(d => ({ date: String(d.period), value: d[vKey] === null || d[vKey] === '' || d[vKey] === undefined ? null : +d[vKey] }))
        .filter(v => v.date >= from).sort((a, b) => a.date.localeCompare(b.date));
      writeJSON(path.join(OUT, 'eia', `${id}.json`), { id, label, units: rows[0]?.units || rows[0]?.[`${vKey}-units`] || null, description: rows[0]?.['series-description'] || rows[0]?.seriesDescription || null,
        source: 'EIA (U.S. Energy Information Administration)', updated: today(), values });
      console.log('eia', id, label, values.length, values.at(-1)?.date, values.at(-1)?.value);
    } catch (e) { console.error('eia', id, '실패', hide(e.message)); process.exitCode = 1; }
  }
}

// ---------- KOSIS ----------
const KOSIS = 'https://kosis.kr/openapi';
const kosisErr = j => (j && !Array.isArray(j) && (j.err || j.errMsg) ? `KOSIS 오류 ${j.err}: ${j.errMsg}` : null);
async function kosisSearch() {
  const key = need('KOSIS_API_KEY'), words = flag('--word') ? [flag('--word')] : cfg.kosisSearch;
  const f = path.join(OUT, 'kosis', 'catalog.json'), cat = readJSON(f, { words: {} });
  for (const w of words) {
    const j = await getJSON(`${KOSIS}/statisticsSearch.do?method=getList&apiKey=${encodeURIComponent(key)}&searchNm=${encodeURIComponent(w)}&format=json&jsonVD=Y&resultCount=50`);
    const err = kosisErr(j); if (err) { console.log('kosis-search', w, err); continue; }
    const list = (j || []).map(t => ({ orgId: t.ORG_ID, tblId: t.TBL_ID, table: t.TBL_NM, stat: t.STAT_NM, org: t.ORG_NM, start: t.STRT_PRD_DE, end: t.END_PRD_DE, cycle: t.PRD_SE }));
    cat.words[w] = { searched: today(), tables: list };
    console.log('kosis-search', w, list.length);
    for (const t of list.slice(0, 20)) console.log('  ', `${t.orgId}/${t.tblId}`, t.end, '|', t.org, '|', t.stat, '|', t.table);
  }
  writeJSON(f, cat);
}
async function kosisMeta() {
  const key = need('KOSIS_API_KEY');
  for (const t of (flag('--tbl') || '').split(',').filter(Boolean)) {
    const [orgId, tblId] = t.split('/');
    const j = await getJSON(`${KOSIS}/statisticsData.do?method=getMeta&type=ITM&apiKey=${encodeURIComponent(key)}&orgId=${orgId}&tblId=${tblId}&format=json&jsonVD=Y`);
    const err = kosisErr(j); if (err) { console.log('kosis-meta', t, err); continue; }
    const groups = {};
    for (const r of j) (groups[`${r.OBJ_ID}|${r.OBJ_NM}`] ||= []).push(`${r.ITM_ID}=${r.ITM_NM}${r.UP_ITM_ID ? `(상위 ${r.UP_ITM_ID})` : ''}`);
    writeJSON(path.join(OUT, 'kosis', 'meta', `${orgId}_${tblId}.json`), { orgId, tblId, items: j });
    console.log('kosis-meta', t);
    for (const [g, list] of Object.entries(groups)) console.log('  ', g, list.length, '|', list.slice(0, 40).join(', '));
  }
}
// kosis 항목: { id, label, orgId, tblId, prdSe: "M", itmId: "T1 T2", objL1: "ALL", objL2: "", ... }
async function kosis() {
  const key = need('KOSIS_API_KEY'), from = cfg.from.replace('-', '');
  for (const s of cfg.kosis) {
    const p = new URLSearchParams({ method: 'getList', apiKey: key, orgId: s.orgId, tblId: s.tblId, itmId: s.itmId || 'ALL', prdSe: s.prdSe || 'M',
      startPrdDe: s.prdSe === 'Y' ? from.slice(0, 4) : s.prdSe === 'Q' ? `${from.slice(0, 4)}01` : from, endPrdDe: '299912', format: 'json', jsonVD: 'Y' });
    for (let i = 1; i <= 8; i++) p.set(`objL${i}`, s[`objL${i}`] ?? (i === 1 ? 'ALL' : ''));
    try {
      const j = await getJSON(`${KOSIS}/Param/statisticsParameterData.do?${p}`), err = kosisErr(j); if (err) throw new Error(err);
      const values = j.map(r => ({ date: r.PRD_DE, value: r.DT === '' || r.DT === '-' ? null : +r.DT, item: r.ITM_NM, c1: r.C1_NM, c2: r.C2_NM, unit: r.UNIT_NM }));
      writeJSON(path.join(OUT, 'kosis', 'series', `${s.id}.json`), { ...s, table: j[0]?.TBL_NM, source: `https://kosis.kr/statHtml/statHtml.do?orgId=${s.orgId}&tblId=${s.tblId}`, updated: today(), values });
      console.log('kosis', s.id, s.label, values.length, values.at(-1)?.date);
    } catch (e) { console.error('kosis', s.id, '실패', hide(e.message)); process.exitCode = 1; }
  }
}

// ---------- ECOS (한국은행) ----------
// 키가 URL 경로에 들어가므로 오류 메시지는 반드시 hide()를 거친다.
const ECOS = 'https://ecos.bok.or.kr/api';
const ecosRows = (j, svc) => { if (j?.RESULT) throw new Error(`ECOS ${j.RESULT.CODE}: ${j.RESULT.MESSAGE}`); return j?.[svc]?.row || []; };
async function ecosItems() {
  const key = need('ECOS_API_KEY');
  for (const stat of (flag('--stat') || '').split(',').filter(Boolean)) {
    try {
      const rows = ecosRows(await getJSON(`${ECOS}/StatisticItemList/${key}/json/kr/1/2000/${stat}`), 'StatisticItemList');
      console.log('ecos-items', stat, rows[0]?.STAT_NAME, rows.length);
      const g = flag('--grep') && new RegExp(flag('--grep'));
      for (const r of rows.filter(r => r.CYCLE === 'M' && (!g || g.test(r.ITEM_NAME))).slice(0, 80)) console.log('  ', r.GRP_NAME, '|', r.ITEM_CODE, r.ITEM_NAME, '|', r.CYCLE, r.START_TIME, '~', r.END_TIME);
    } catch (e) { console.error('ecos-items', stat, '실패', hide(e.message)); process.exitCode = 1; }
  }
}
// ecos 항목: { id, label, stat, cycle: "M", items: ["코드1", "코드2"] }
async function ecos() {
  const key = need('ECOS_API_KEY'), from = cfg.from.replace('-', ''), now = new Date().toISOString().slice(0, 7).replace('-', '');
  for (const s of cfg.ecos) {
    try {
      const rows = ecosRows(await getJSON(`${ECOS}/StatisticSearch/${key}/json/kr/1/10000/${s.stat}/${s.cycle || 'M'}/${from}/${now}/${s.items.join('/')}`), 'StatisticSearch');
      const values = rows.map(r => ({ date: `${r.TIME.slice(0, 4)}-${r.TIME.slice(4, 6)}`, value: r.DATA_VALUE === '' ? null : +r.DATA_VALUE }));
      writeJSON(path.join(OUT, 'ecos', `${s.id}.json`), { ...s, table: rows[0]?.STAT_NAME, item: [rows[0]?.ITEM_NAME1, rows[0]?.ITEM_NAME2].filter(Boolean).join(' · '),
        units: rows[0]?.UNIT_NAME, source: '한국은행 경제통계시스템(ECOS)', updated: today(), values });
      console.log('ecos', s.id, s.label, values.length, values.at(-1)?.date, values.at(-1)?.value);
    } catch (e) { console.error('ecos', s.id, '실패', hide(e.message)); process.exitCode = 1; }
  }
}

const run = { fred, eia, 'kosis-search': kosisSearch, 'kosis-meta': kosisMeta, kosis, 'ecos-items': ecosItems, ecos };
if (!modules.length) { console.error('모듈을 지정하세요:', Object.keys(run).join(' ')); process.exit(1); }
for (const m of modules) {
  try { if (!run[m]) throw new Error(`알 수 없는 모듈 ${m}`); await run[m](); }
  catch (e) { console.error(m, hide(e.stack || e)); process.exitCode = 1; }
}
writeJSON(path.join(OUT, 'index.json'), { updated: today(), fred: cfg.fred, kosis: cfg.kosis.map(s => ({ id: s.id, label: s.label })) });
console.log('지표 요청 수', calls);

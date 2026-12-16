// e-Stat 수집기 — 일본 정부 통계(생산·수주·무역 등)를 산업 리포트용 시계열로 저장한다.
// Convex를 쓰지 않고 data/estat/ 아래 정적 JSON으로만 저장한다.
//
// 사용: node estat/estat_pull.mjs <모듈...> [--id 시리즈ID] [--word 검색어]
//   search  config.search 검색어로 통계표 후보 목록 → data/estat/catalog.json
//   meta    config.series(또는 --stats 통계표ID들)의 분류 코드 → data/estat/meta/{statsDataId}.json
//   pull    config.series 시계열 → data/estat/series/{id}.json
// 필수 환경변수: ESTAT_APP_ID
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'estat');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'estat', 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const modules = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const KEY = process.env.ESTAT_APP_ID || '';
if (!KEY) { console.error('ESTAT_APP_ID 환경변수가 필요합니다'); process.exit(1); }
const API = 'https://api.e-stat.go.jp/rest/3.0/app/json';

const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const today = () => new Date().toISOString().slice(0, 10);
const hide = s => String(s).split(KEY).join('***');
const arr = x => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const txt = x => (x && typeof x === 'object' ? x.$ ?? '' : x ?? '');

let last = 0, calls = 0;
async function api(method, params) {
  const qs = new URLSearchParams({ appId: KEY, lang: 'J', ...params });
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = Math.max(0, last + 500 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait));
    last = Date.now(); calls++;
    const r = await fetch(`${API}/${method}?${qs}`, { signal: AbortSignal.timeout(120000) }).catch(() => null);
    if (r?.ok) {
      const j = await r.json(), root = Object.values(j)[0], res = root?.RESULT;
      if (res && !['0', '1', 0, 1].includes(res.STATUS)) throw new Error(`e-Stat 오류 ${res.STATUS}: ${hide(res.ERROR_MSG)}`);
      return root;
    }
    await new Promise(res => setTimeout(res, 3000 * (attempt + 1)));
  }
  throw new Error(`e-Stat 요청 실패: ${method}`);
}

// ---------- search ----------
async function search() {
  const words = flag('--word') ? [flag('--word')] : cfg.search, catalog = readJSON(path.join(OUT, 'catalog.json'), { words: {} });
  for (const w of words) {
    const r = await api('getStatsList', { searchWord: w, limit: '200' });
    const list = arr(r.DATALIST_INF?.TABLE_INF).map(t => ({
      id: t['@id'], stat: txt(t.STAT_NAME), gov: txt(t.GOV_ORG), title: txt(t.TITLE), cycle: t.CYCLE, survey: t.SURVEY_DATE,
      updated: t.UPDATED_DATE, category: txt(t.STATISTICS_NAME_SPEC?.TABULATION_CATEGORY) || txt(t.STATISTICS_NAME),
    }));
    catalog.words[w] = { searched: today(), total: r.DATALIST_INF?.NUMBER, tables: list };
    console.log('search', w, '총', r.DATALIST_INF?.NUMBER, '저장', list.length);
    for (const t of list.slice(0, 15)) console.log('  ', t.id, t.cycle, t.updated, '|', t.stat, '|', t.category, '|', t.title);
  }
  writeJSON(path.join(OUT, 'catalog.json'), catalog);
}

// ---------- meta ----------
async function meta() {
  const ids = flag('--stats')?.split(',') || [...new Set(cfg.series.map(s => s.statsDataId))];
  for (const id of ids) {
    const r = await api('getMetaInfo', { statsDataId: id });
    const classes = arr(r.METADATA_INF?.CLASS_INF?.CLASS_OBJ).map(o => ({
      id: o['@id'], name: o['@name'],
      items: arr(o.CLASS).map(c => ({ code: c['@code'], name: c['@name'], level: c['@level'], unit: c['@unit'], parent: c['@parentCode'] })),
    }));
    const tbl = r.METADATA_INF?.TABLE_INF || {};
    writeJSON(path.join(OUT, 'meta', `${id}.json`), { id, stat: txt(tbl.STAT_NAME), title: txt(tbl.TITLE), updated: tbl.UPDATED_DATE, classes });
    console.log('meta', id, txt(tbl.TITLE));
    for (const c of classes) console.log('  ', c.id, c.name, c.items.length, '|', c.items.slice(0, 8).map(i => `${i.code}=${i.name}`).join(', '));
  }
}

// ---------- pull ----------
// series 항목: { id, label, statsDataId, filter: { cdCat01: "...", cdArea: "..." }, note }
async function pull() {
  const list = cfg.series.filter(s => !flag('--id') || flag('--id').split(',').includes(s.id));
  for (const s of list) {
    const values = []; let start;
    do {
      const r = await api('getStatsData', { statsDataId: s.statsDataId, metaGetFlg: 'Y', cntGetFlg: 'N', limit: '100000', ...(s.filter || {}), ...(start ? { startPosition: start } : {}) });
      const sd = r.STATISTICAL_DATA, names = {};
      for (const o of arr(sd?.CLASS_INF?.CLASS_OBJ)) names[o['@id']] = Object.fromEntries(arr(o.CLASS).map(c => [c['@code'], c['@name']]));
      for (const v of arr(sd?.DATA_INF?.VALUE)) {
        const row = { value: /^-?[\d.]+$/.test(v.$) ? +v.$ : v.$, unit: v['@unit'] };
        for (const [k, code] of Object.entries(v)) if (k.startsWith('@') && k !== '@unit') row[k.slice(1)] = names[k.slice(1)]?.[code] ? `${code}:${names[k.slice(1)][code]}` : code;
        values.push(row);
      }
      start = sd?.RESULT_INF?.NEXT_KEY;
    } while (start);
    writeJSON(path.join(OUT, 'series', `${s.id}.json`), { ...s, updated: today(), count: values.length, values });
    console.log('pull', s.id, s.label, values.length);
  }
}

const run = { search, meta, pull };
if (!modules.length) { console.error('모듈을 지정하세요:', Object.keys(run).join(' ')); process.exit(1); }
try { for (const m of modules) { if (!run[m]) throw new Error(`알 수 없는 모듈 ${m}`); await run[m](); } }
catch (e) { console.error(hide(e.stack || e)); process.exitCode = 1; }
writeJSON(path.join(OUT, 'index.json'), { updated: today(), series: cfg.series.map(s => ({ id: s.id, label: s.label })) });
console.log('e-Stat 요청 수', calls);

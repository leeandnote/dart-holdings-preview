// 네이버 데이터랩 검색어트렌드(내부 분석용). 결과는 공개 커밋하지 않고 out 폴더에만 쓴다.
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const cfg = JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8'));
const OUT = process.argv[2] || 'trends-out';
const { NAVER_DATALAB_ID: ID, NAVER_DATALAB_SECRET: SECRET } = process.env;
if (!ID || !SECRET) throw new Error('Missing NAVER_DATALAB_ID / NAVER_DATALAB_SECRET');
const hide = s => String(s).split(ID).join('***').split(SECRET).join('***');
const URLS = ['https://naverapihub.apigw.ntruss.com/datalab/v1/search', 'https://naverapihub.apigw.ntruss.com/v1/datalab/search'];
let url = null;

const end = new Date(); end.setUTCDate(0); // 지난달 말일
const endDate = end.toISOString().slice(0, 10);

async function query(groups) {
  const body = JSON.stringify({ startDate: cfg.start, endDate, timeUnit: 'month', keywordGroups: groups.map(g => ({ groupName: g.name, keywords: g.keywords })) });
  for (const u of url ? [url] : URLS) {
    const r = await fetch(u, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-NCP-APIGW-API-KEY-ID': ID, 'X-NCP-APIGW-API-KEY': SECRET }, signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    if (r.status === 404 && !url) { console.log('404', u); continue; }
    if (!r.ok) throw new Error(`HTTP ${r.status} ${hide(t).slice(0, 300)}`);
    url = u;
    const j = JSON.parse(t);
    return Object.fromEntries(j.results.map(x => [x.title, Object.fromEntries(x.data.map(d => [d.period.slice(0, 7), d.ratio]))]));
  }
  throw new Error('no endpoint');
}

// 기준 그룹(anchor)을 매 요청에 넣어 요청 간 비율을 맞춘다.
async function compare(groups, anchor) {
  const out = {}; let base = null;
  for (let i = 0; i < groups.length; i += 4) {
    const res = await query([anchor, ...groups.slice(i, i + 4)]);
    const a = Object.values(res[anchor.name]).reduce((s, v) => s + v, 0) || 1;
    if (base == null) base = a;
    for (const [k, v] of Object.entries(res)) out[k] ??= Object.fromEntries(Object.entries(v).map(([m, r]) => [m, +(r * base / a).toFixed(3)]));
  }
  return out;
}

function summary(series) {
  return Object.entries(series).map(([name, s]) => {
    const v = Object.values(s), n = v.length, sum = a => a.reduce((x, y) => x + y, 0);
    const last12 = sum(v.slice(-12)), prev12 = sum(v.slice(-24, -12));
    return { name, avg3y: +(sum(v) / n).toFixed(2), last12avg: +(last12 / 12).toFixed(2), yoy: prev12 ? +((last12 / prev12 - 1) * 100).toFixed(1) : null, peak: Object.entries(s).sort((a, b) => b[1] - a[1])[0][0] };
  }).sort((a, b) => b.last12avg - a.last12avg);
}

fs.mkdirSync(OUT, { recursive: true });
const result = { endDate, start: cfg.start, sectors: null, topics: {} };
try {
  const sec = await compare(cfg.sectors, cfg.anchor);
  result.sectors = { series: sec, summary: summary(sec) };
  console.log('sectors', Object.keys(sec).length);
  for (const [sector, list] of Object.entries(cfg.topics)) {
    const groups = list.map(k => ({ name: k[0], keywords: k }));
    const s = await query(groups);
    result.topics[sector] = { series: s, summary: summary(s) };
    console.log(sector, Object.keys(s).length);
  }
} catch (e) { console.error(hide(e.message)); process.exitCode = 1; }
fs.writeFileSync(path.join(OUT, 'trends.json'), JSON.stringify(result));

// KIPRIS Plus 특허·실용 출원 동향 수집기. data/patents/{종목코드}.json 정적 JSON만 쓴다.
// 사용: node patents/patents_pull.mjs [--probe 출원인명] [--only 종목코드,...]
// 주의: 출원은 보통 18개월 뒤 공개되므로 최근 2년 건수는 과소집계 → 매 실행마다 최근 3개 연도를 다시 센다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'patents');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'patents', 'config.json'), 'utf8'));
const names = JSON.parse(fs.readFileSync(path.join(ROOT, 'sec', 'config.json'), 'utf8')).kr;
const args = process.argv.slice(2), flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const KEY = process.env.KIPRIS_API_KEY; if (!KEY) throw new Error('KIPRIS_API_KEY 환경변수가 필요합니다');
const hide = s => String(s).split(KEY).join('***').split(encodeURIComponent(KEY)).join('***');
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const today = () => new Date().toISOString().slice(0, 10);
const tag = (x, t) => (x.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, '').trim() ?? null;

const URL_ = 'http://plus.kipris.or.kr/kipo-api/kipi/patUtiModInfoSearchSevice/getAdvancedSearch';
let calls = 0, last = 0;
async function search(params) {
  const wait = Math.max(0, last + 400 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait));
  last = Date.now(); calls++;
  const q = new URLSearchParams({ ...params, patent: 'true', utility: 'true', ServiceKey: KEY });
  const r = await fetch(`${URL_}?${q}`, { signal: AbortSignal.timeout(60000) });
  const x = await r.text();
  const code = tag(x, 'resultCode'), msg = tag(x, 'resultMsg');
  if (!r.ok || (code && !['00', '0', ''].includes(code)) || (!/<totalCount>/.test(x) && !/<items/.test(x))) throw new Error(`HTTP ${r.status} ${code} ${msg} ${hide(x.slice(0, 200))}`);
  const items = [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
  return { total: +(tag(x, 'totalCount') || 0), items };
}

if (flag('--probe')) {
  const a = flag('--probe');
  const r1 = await search({ applicant: a, applicationDate: '20240101~20241231', numOfRows: '3', pageNo: '1' });
  const r2 = await search({ applicant: a, openDate: '20251201~20261130', numOfRows: '3', pageNo: '1' });
  const r0 = await search({ applicant: a, numOfRows: '3', pageNo: '1' });
  console.log('probe', a, 'all', r0.total, '2024 출원', r1.total, '최근 12개월 공개', r2.total);
  for (const it of r1.items) console.log('  ', ['applicantName', 'applicationDate', 'openDate', 'ipcNumber', 'registerStatus', 'inventionTitle'].map(t => tag(it, t)).join(' | '));
  process.exit(0);
}

const only = flag('--only')?.split(','), year = new Date().getUTCFullYear();
const end = new Date(); end.setUTCDate(0); const endD = end.toISOString().slice(0, 10).replace(/-/g, '');
const startD = `${+endD.slice(0, 4) - 1}${endD.slice(4, 6)}01`;
for (const [code, apps] of Object.entries(cfg.applicants)) {
  if (only && !only.includes(code)) continue;
  const f = path.join(OUT, `${code}.json`), doc = readJSON(f, { code, name: names[code]?.name, sector: names[code]?.sector || null, applicants: apps, byYear: {} });
  try {
    for (let y = cfg.fromYear; y <= year; y++) {
      if (doc.byYear[y] != null && y < year - 2) continue;
      let n = 0; for (const a of apps) n += (await search({ applicant: a, applicationDate: `${y}0101~${y}1231`, numOfRows: '1', pageNo: '1' })).total;
      doc.byYear[y] = n;
    }
    // 최근 12개월 공개분(1쪽) → 기술분야(IPC 서브클래스) 분포와 대표 제목
    const recent = [];
    for (const a of apps) recent.push(...(await search({ applicant: a, openDate: `${startD}~${endD}`, numOfRows: String(cfg.recentRows), pageNo: '1', sortSpec: 'OD', descSort: 'true' })).items);
    const ipc = {};
    for (const it of recent) for (const c of new Set((tag(it, 'ipcNumber') || '').split('|').map(s => s.trim().slice(0, 4)).filter(Boolean))) ipc[c] = (ipc[c] || 0) + 1;
    Object.assign(doc, {
      applicants: apps, updated: today(), recentWindow: `${startD}~${endD}`, recentSample: recent.length,
      ipcTop: Object.entries(ipc).sort((a, b) => b[1] - a[1]).slice(0, 15),
      recent: recent.slice(0, 40).map(it => ({ title: tag(it, 'inventionTitle'), applicant: tag(it, 'applicantName'), applied: tag(it, 'applicationDate'), opened: tag(it, 'openDate'), ipc: tag(it, 'ipcNumber'), status: tag(it, 'registerStatus'), no: tag(it, 'applicationNumber') })),
      note: '출원 후 약 18개월 뒤 공개되므로 최근 2개 연도 건수는 계속 늘어난다. 출처: KIPRIS(특허청)'
    });
    writeJSON(f, doc);
    console.log('patents', code, doc.name, JSON.stringify(doc.byYear), 'recent', recent.length, doc.ipcTop.slice(0, 3).map(x => x.join(':')).join(' '));
  } catch (e) { console.error('patents', code, '실패', hide(e.message)); process.exitCode = 1; }
}
writeJSON(path.join(OUT, 'index.json'), { updated: today(), companies: Object.keys(cfg.applicants) });
console.log('KIPRIS 요청 수', calls);

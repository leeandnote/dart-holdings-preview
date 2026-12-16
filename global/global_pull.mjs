// 아시아·글로벌 보조 데이터 수집기. Convex를 쓰지 않고 data/global/ 아래 정적 JSON으로만 저장한다.
//
// 사용: node global/global_pull.mjs <comtrade|tw...> [--probe] [--months N]
//   comtrade  UN Comtrade: 중국·동남아·인도 등이 보고한 품목별·상대국별 수출입(연간 + 최근 월간)
//             필수: COMTRADE_API_KEY (무료 구독 키, 하루 500회 한도 — 1회 실행 약 30회)
//   tw        대만 MOPS 상장사 월매출(대상 기업) + 업종별 월매출 합계. 키 불필요
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'global');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'global', 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const modules = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const PROBE = args.includes('--probe');
const KEY = process.env.COMTRADE_API_KEY || '';
const hide = s => (KEY ? String(s).split(KEY).join('***') : String(s));
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const today = () => new Date().toISOString().slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let calls = 0;

// ---------- Comtrade ----------
async function ct(freq, reporter, periods) {
  const c = cfg.comtrade, qs = new URLSearchParams({ reporterCode: reporter, period: periods.join(','), cmdCode: Object.keys(c.cmd).join(','),
    flowCode: c.flows, partner2Code: '0', customsCode: 'C00', motCode: '0', includeDesc: 'true' });
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(1500); calls++;
    const r = await fetch(`https://comtradeapi.un.org/data/v1/get/C/${freq}/HS?${qs}`, { headers: { 'Ocp-Apim-Subscription-Key': KEY }, signal: AbortSignal.timeout(180000) })
      .catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    const body = await r.text();
    if (PROBE) { console.log('probe comtrade', freq, reporter, r.status, hide(body.slice(0, 600))); return null; }
    if (r.ok) { const j = JSON.parse(body); if (j.error) throw new Error(`Comtrade 오류: ${hide(j.error)}`); return j.data || []; }
    if ([400, 401, 403].includes(r.status)) throw new Error(`Comtrade HTTP ${r.status}: ${hide(body.slice(0, 300))}`);
    await sleep(5000 * (attempt + 1));
  }
  throw new Error(`Comtrade 요청 실패 ${freq} ${reporter}`);
}
const ctRow = d => ({ period: String(d.period), flow: d.flowCode, partner: d.partnerCode, partnerName: d.partnerDesc, cmd: d.cmdCode, usd: d.primaryValue, kg: d.netWgt || null });
async function comtrade() {
  if (!KEY) throw new Error('COMTRADE_API_KEY 환경변수가 필요합니다');
  const c = cfg.comtrade, now = new Date(), lastYear = now.getUTCFullYear() - 1;
  const years = []; for (let y = c.fromYear; y <= lastYear; y++) years.push(String(y));
  const months = []; for (let i = c.recentMonths; i >= 1; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); months.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`); }
  for (const [code, name] of Object.entries(c.reporters)) {
    const f = path.join(OUT, 'comtrade', `${code}.json`), doc = readJSON(f, { reporter: code, reporterName: name, annual: [], monthly: [] });
    try {
      const a = await ct('A', code, years); if (PROBE) return;
      const m = [...(await ct('M', code, months.slice(0, 12))), ...(await ct('M', code, months.slice(12)))];
      const key = r => `${r.period}|${r.flow}|${r.partner}|${r.cmd}`, merge = (old, add) => {
        const map = new Map(old.map(r => [key(r), r])); for (const r of add) map.set(key(r), r);
        return [...map.values()].sort((x, y) => x.period.localeCompare(y.period) || x.cmd.localeCompare(y.cmd) || y.usd - x.usd);
      };
      doc.annual = merge(doc.annual, a.map(ctRow)); doc.monthly = merge(doc.monthly, m.map(ctRow));
      doc.cmd = c.cmd; doc.updated = today(); doc.unit = 'USD';
      doc.lastAnnual = doc.annual.at(-1)?.period || null; doc.lastMonthly = doc.monthly.at(-1)?.period || null;
      writeJSON(f, doc);
      console.log('comtrade', code, name, '연간', a.length, '월간', m.length, '최신', doc.lastAnnual, doc.lastMonthly);
    } catch (e) { console.error('comtrade', code, name, '실패', hide(e.message)); process.exitCode = 1; }
  }
}

// ---------- 대만 MOPS 월매출 ----------
const num = s => { const v = s.replace(/<[^>]+>|,|\s|&nbsp;/g, ''); return v === '' || v === '-' ? null : +v; };
function parseMops(html) {
  const rows = [], parts = html.split(/產業別[：:]/);
  for (const part of parts.slice(1)) {
    const industry = part.slice(0, 80).replace(/<[^>]+>/g, ' ').split(/單位|\s/)[0].trim();
    for (const tr of part.split(/<tr align=right>/i).slice(1)) {
      const cells = [...tr.split(/<\/tr>/i)[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(x => x[1].replace(/<[^>]+>|&nbsp;/g, '').trim());
      if (cells.length < 10 || !/^[0-9A-Z]{4,6}$/.test(cells[0])) continue;
      const v = cells.slice(2, 10).map(num), note = cells[10] && cells[10] !== '-' ? cells[10] : '';
      rows.push({ code: cells[0], name: cells[1], industry, rev: v[0], prevMonth: v[1], lastYear: v[2], mom: v[3], yoy: v[4], ytd: v[5], ytdLastYear: v[6], ytdYoy: v[7], note });
    }
  }
  return rows;
}
async function mops(market, rocYear, month) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await sleep(1200); calls++;
    const r = await fetch(`https://mopsov.twse.com.tw/nas/t21/${market}/t21sc03_${rocYear}_${month}_0.html`, { signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (r?.status === 404) return [];
    if (r?.ok) return parseMops(new TextDecoder('big5').decode(Buffer.from(await r.arrayBuffer())));
    await sleep(4000 * (attempt + 1));
  }
  throw new Error(`MOPS 요청 실패 ${market} ${rocYear}/${month}`);
}
async function tw() {
  const t = cfg.tw, stateF = path.join(OUT, 'tw', 'state.json'), state = readJSON(stateF, { done: [] }), done = new Set(state.done);
  const comp = {}; for (const code of Object.keys(t.companies)) comp[code] = readJSON(path.join(OUT, 'tw', 'companies', `${code}.json`), { code, ...t.companies[code], months: {} });
  const indF = path.join(OUT, 'tw', 'industries.json'), ind = readJSON(indF, { unit: '천 대만달러(합계)', months: {} });
  const now = new Date(), list = [];
  for (let d = new Date(Date.UTC(t.fromYear, 0, 1)); d < new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)); d.setUTCMonth(d.getUTCMonth() + 1))
    list.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  const recent = new Set(list.slice(-2)); // 최근 2개월은 늦게 신고·정정되는 회사가 있어 다시 받는다
  const todo = list.filter(m => !done.has(m) || recent.has(m)).slice(-num2('--months', list.length));
  for (const ym of todo) {
    const [y, mo] = ym.split('-').map(Number), rows = [...await mops('sii', y - 1911, mo), ...await mops('otc', y - 1911, mo)];
    if (PROBE) { console.log('probe tw', ym, rows.length, JSON.stringify(rows.find(r => r.code === '2330'))); return; }
    if (!rows.length) { console.log('tw', ym, '아직 공개 전'); continue; }
    const sums = {};
    for (const r of rows) {
      const s = (sums[r.industry] ||= { rev: 0, lastYear: 0, n: 0 }); s.rev += r.rev || 0; s.lastYear += r.lastYear || 0; s.n++;
      if (comp[r.code]) comp[r.code].months[ym] = { rev: r.rev, yoy: r.yoy, mom: r.mom, ytdYoy: r.ytdYoy, industry: r.industry, note: r.note };
    }
    for (const s of Object.values(sums)) s.yoy = s.lastYear ? +((s.rev / s.lastYear - 1) * 100).toFixed(2) : null;
    ind.months[ym] = sums; done.add(ym);
    console.log('tw', ym, '기업', rows.length, '업종', Object.keys(sums).length, '반도체 합계 YoY', sums['半導體業']?.yoy);
  }
  for (const c of Object.values(comp)) { c.unit = '천 대만달러'; c.updated = today(); writeJSON(path.join(OUT, 'tw', 'companies', `${c.code}.json`), c); }
  ind.updated = today(); writeJSON(indF, ind);
  state.done = [...done].sort(); writeJSON(stateF, state);
  const missing = Object.values(comp).filter(c => !Object.keys(c.months).length).map(c => c.code);
  if (missing.length) console.warn('월매출 없음(코드 확인 필요):', missing.join(','));
}
function num2(k, d) { return flag(k) !== undefined ? Number(flag(k)) : d; }

const run = { comtrade, tw };
if (!modules.length) { console.error('모듈을 지정하세요:', Object.keys(run).join(' ')); process.exit(1); }
for (const m of modules) {
  try { if (!run[m]) throw new Error(`알 수 없는 모듈 ${m}`); await run[m](); }
  catch (e) { console.error(m, hide(e.stack || e)); process.exitCode = 1; }
}
writeJSON(path.join(OUT, 'index.json'), { updated: today(), comtrade: { reporters: cfg.comtrade.reporters, cmd: cfg.comtrade.cmd }, tw: cfg.tw.companies });
console.log('요청 수', calls);

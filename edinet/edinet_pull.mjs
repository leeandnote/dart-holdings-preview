// EDINET 수집기 — 일본 경쟁사·고객사의 공시 목록, 유가증권보고서·반기보고서의 재무(최대 5개년)와
// 본문(사업 내용·경영 방침·리스크·경영진 분석·R&D·설비투자·중요 계약) + 신호 문장.
// Convex를 쓰지 않고 data/edinet/ 아래 정적 JSON으로만 저장한다. 이미 받은 서류는 다시 받지 않는다.
//
// 사용: node edinet/edinet_pull.mjs <모듈...> [--only 6857,E37171] [--days N] [--max-docs N] [--force]
//   codes   EDINET 코드 목록(키 불필요)으로 증권코드 → EDINET 코드 확인
//   scan    날짜별 공시 목록을 훑어 대상 기업 서류(본인 제출 + 대상 기업에 대한 대량보유보고) 저장
//   annual  유가증권보고서(120)·반기보고서(160)의 XBRL→CSV를 받아 재무·본문 추출
// 필수 환경변수: EDINET_API_KEY (codes 모듈은 불필요)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'edinet');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'sec', 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const num = (k, d) => (flag(k) !== undefined ? Number(flag(k)) : d);
const modules = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const KEY = process.env.EDINET_API_KEY || '';
const API = 'https://api.edinet-fsa.go.jp/api/v2';

// ---------- 공통 ----------
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const day = d => d.toISOString().slice(0, 10);
const today = () => day(new Date());
const daysAgo = n => day(new Date(Date.now() - n * 864e5));
const hide = s => KEY ? String(s).split(KEY).join('***') : String(s);
const statePath = path.join(OUT, 'state.json');
const state = readJSON(statePath, { lastRun: {}, scannedTo: null });
const companyFile = k => path.join(OUT, 'companies', `${k}.json`);

let last = 0, calls = 0;
async function get(url, type = 'json') {
  let status = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = Math.max(0, last + 300 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait));
    last = Date.now(); calls++;
    const r = await fetch(url, { headers: { 'User-Agent': 'leeandnote-research' }, signal: AbortSignal.timeout(120000) }).catch(() => ({ ok: false, status: 0 }));
    if (r.ok) {
      const ct = r.headers.get('content-type') || '';
      if (type === 'json') return r.json();
      if (/json/.test(ct)) { const j = await r.json(); throw new Error(`서류 대신 오류 응답: ${hide(JSON.stringify(j).slice(0, 300))}`); }
      return Buffer.from(await r.arrayBuffer());
    }
    if (r.status === 404) return null;
    status = r.status;
    if (status === 401 || status === 403) break;
    await new Promise(res => setTimeout(res, 3000 * (attempt + 1)));
  }
  const hint = status === 401 || status === 403 ? ' — EDINET_API_KEY가 맞는지 확인' : '';
  throw new Error(`요청 실패(HTTP ${status}): ${hide(url)}${hint}`);
}

// zip 읽기 (외부 패키지 없이)
function unzip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('zip 아님');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16); const out = [];
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28),
      elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), lho = buf.readUInt32LE(p + 42);
    const name = buf.toString('latin1', p + 46, p + 46 + nlen);
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28), raw = buf.subarray(start, start + csize);
    out.push({ name, data: () => (method === 8 ? zlib.inflateRawSync(raw) : raw) });
    p += 46 + nlen + elen + clen;
  }
  return out;
}
// 따옴표를 지원하는 구분자 파서
function parseDelimited(text, sep) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

// 대상: 증권코드(4자리) 또는 EDINET 코드. links = 어떤 한국 종목의 비교 대상인지
const only = flag('--only')?.split(',');
function targets() {
  const t = {};
  for (const [code, k] of Object.entries(cfg.kr)) for (const j of k.jp || []) (t[j] ||= []).push({ code, name: k.name });
  return Object.entries(t).filter(([k]) => !only || only.includes(k));
}

// ---------- codes: 증권코드 → EDINET 코드 ----------
async function codes() {
  const f = path.join(OUT, 'codes.json'), cur = readJSON(f, null);
  if (cur && cur.updated >= daysAgo(30) && targets().every(([k]) => cur.map[k]) && !args.includes('--force')) return cur.map;
  const r = await fetch('https://disclosure2dl.edinet-fsa.go.jp/searchdocument/codelist/Edinetcode.zip', { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`EDINET 코드 목록 실패(HTTP ${r.status})`);
  const csv = unzip(Buffer.from(await r.arrayBuffer())).find(e => /\.csv$/i.test(e.name));
  const rows = parseDelimited(new TextDecoder('shift_jis').decode(csv.data()), ',').slice(2);
  const map = {};
  for (const [k] of targets()) {
    const row = rows.find(x => (/^E\d{5}$/.test(k) ? x[0] === k : x[11] === `${k}0`));
    if (row) map[k] = { edinetCode: row[0], secCode: row[11] ? row[11].slice(0, 4) : null, name: row[6], nameEn: row[7], industry: row[10], fiscalYearEnd: row[5] };
    else console.warn('EDINET 코드 없음', k);
  }
  writeJSON(f, { updated: today(), map });
  console.log('codes', Object.entries(map).map(([k, v]) => `${k}=${v.edinetCode} ${v.name}`).join(' / '));
  return map;
}

// ---------- scan: 날짜별 공시 목록 ----------
const KEEP_FIELDS = ['docID', 'docTypeCode', 'docDescription', 'filerName', 'edinetCode', 'secCode', 'periodStart', 'periodEnd',
  'submitDateTime', 'issuerEdinetCode', 'parentDocID', 'xbrlFlag', 'csvFlag', 'pdfFlag', 'englishDocFlag'];
const DOC_TYPE = { '120': '유가증권보고서', '130': '유가증권보고서 정정', '160': '반기보고서', '170': '반기보고서 정정', '180': '임시보고서',
  '190': '임시보고서 정정', '220': '자기주식 매입 현황', '350': '대량보유보고서', '360': '대량보유 변경보고서', '030': '유가증권신고서', '235': '내부통제보고서', '135': '확인서' };
async function scan() {
  if (!KEY) throw new Error('EDINET_API_KEY 환경변수가 필요합니다');
  const map = await codes(), byEdinet = {};
  for (const [k, v] of Object.entries(map)) byEdinet[v.edinetCode] = k;
  // 처음엔 400일, 이후엔 마지막 수집일 3일 전부터(늦게 올라온 서류 보완). --days로 강제 지정 가능
  const from = flag('--days') ? daysAgo(num('--days', 0))
    : state.scannedTo ? day(new Date(new Date(state.scannedTo).getTime() - 3 * 864e5)) : daysAgo(400), end = today();
  const found = {}; let days = 0;
  for (let d = new Date(from); day(d) <= end; d = new Date(d.getTime() + 864e5)) {
    const j = await get(`${API}/documents.json?date=${day(d)}&type=2&Subscription-Key=${KEY}`); days++;
    if (j?.metadata?.status && j.metadata.status !== '200') throw new Error(`목록 오류 ${day(d)}: ${hide(JSON.stringify(j.metadata).slice(0, 300))}`);
    for (const r of j?.results || []) {
      if (r.withdrawalStatus === '1' || r.disclosureStatus === '3') continue;
      const self = byEdinet[r.edinetCode], about = r.edinetCode !== r.issuerEdinetCode ? byEdinet[r.issuerEdinetCode] : undefined;
      for (const [k, role] of [[self, 'self'], [about, 'about']]) {
        if (!k) continue;
        const row = Object.fromEntries(KEEP_FIELDS.map(f => [f, r[f] ?? null]));
        (found[k] ||= []).push({ ...row, role, type: DOC_TYPE[r.docTypeCode] || r.docTypeCode,
          pdf: `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${r.docID}.pdf` });
      }
    }
  }
  for (const [k, links] of targets()) {
    const m = map[k]; if (!m) continue;
    const f = companyFile(k), doc = readJSON(f, {}), have = new Map((doc.filings || []).map(x => [x.docID, x]));
    for (const x of found[k] || []) have.set(x.docID, x);
    const filings = [...have.values()].sort((a, b) => b.submitDateTime.localeCompare(a.submitDateTime)).slice(0, 300);
    writeJSON(f, { ...doc, key: k, ...m, links, filingsUpdated: today(), filings });
    console.log('scan', k, m.name, `+${(found[k] || []).length}`, `총 ${filings.length}`);
  }
  state.scannedTo = end;
  console.log('scan 날짜 수', days, from, '→', end);
}

// ---------- annual: 유가증권보고서·반기보고서 재무 + 본문 ----------
// 요약 경영지표(SummaryOfBusinessResults)는 일본 기준·IFRS·미국 기준을 같은 형태로 최대 5개년 제공
const FIN = {
  revenue: /^(NetSales|Revenue(s)?(IFRS|USGAAP)?|OperatingRevenue\d?|NetSalesAndOperatingRevenue\d?)SummaryOfBusinessResults$|^(NetSales|Revenue|RevenueIFRS)$/,
  operatingIncome: /^(OperatingIncome(Loss)?|OperatingProfit(Loss)?(IFRS)?)(SummaryOfBusinessResults)?$/,
  ordinaryIncome: /^OrdinaryIncome(Loss)?SummaryOfBusinessResults$/,
  pretaxIncome: /^(ProfitLossBeforeTax(IFRS)?|IncomeBeforeIncomeTaxes(USGAAP)?|IncomeLossBeforeIncomeTaxes)SummaryOfBusinessResults$/,
  netIncome: /^(ProfitLoss|NetIncomeLoss)AttributableToOwnersOfParent(IFRS|USGAAP)?SummaryOfBusinessResults$/,
  rnd: /^ResearchAndDevelopmentExpenses(ResearchAndDevelopmentActivities|SGA|IFRS)?$/,
  capex: /CapitalExpenditures?.*(Overview|Total)|^TotalCapitalExpenditure/,
  employees: /^NumberOfEmployees$/,
};
const TEXT = {
  business: /^DescriptionOfBusinessTextBlock$/,
  policy: /^BusinessPolicyBusinessEnvironmentIssuesToAddressEtcTextBlock$/,
  risks: /^BusinessRisksTextBlock$/,
  mdna: /^ManagementAnalysisOfFinancialPositionOperatingResultsAndCashFlowsTextBlock$/,
  contracts: /^MaterialContractsForOperationTextBlock$/,
  rnd: /^ResearchAndDevelopmentActivitiesTextBlock$/,
  capex: /^OverviewOfCapitalExpendituresEtcTextBlock$/,
};
const SIGNALS = {
  invest: /設備投資|新工場|新棟|増産|生産能力|能力増強|拠点(を)?(新設|拡張|開設)|建設|投資(額|計画|を実施)/,
  deal: /買収|株式(の)?取得|子会社化|業務提携|資本提携|合弁|ライセンス契約|供給契約|販売契約|共同開発|出資/,
  customer: /主要(な)?(顧客|販売先|取引先)|販売先|売上(高|収益)の\s?\d|顧客(企業|からの)|特定の顧客/,
  direction: /中期経営計画|見通し|成長戦略|方針|次世代|生成AI|\bAI\b|HBM|先端パッケージ|後工程|データセンター|LNG|脱炭素|アンモニア|水素|防衛|艦艇/,
};
const clean = s => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/[ \t　]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
function signals(text, perKind = 10) {
  const out = {};
  for (const raw of text.replace(/\n/g, '').split(/(?<=。)/)) {
    const s = raw.trim(); if (s.length < 25 || s.length > 400 || /【|文中の将来|将来に関する事項/.test(s)) continue;
    for (const [k, re] of Object.entries(SIGNALS)) if (re.test(s) && (out[k] ||= []).length < perKind) { out[k].push(s); break; }
  }
  return out;
}
function extract(buf) {
  const files = unzip(buf).filter(e => /XBRL_TO_CSV\/jpcrp.*\.csv$/i.test(e.name));
  const fin = {}, text = {};
  for (const e of files) {
    const rows = parseDelimited(e.data().toString('utf16le').replace(/^﻿/, ''), '\t');
    for (const r of rows.slice(1)) {
      const [id, label, ctx, rel, consol, , , unit, val] = r; if (!id || val === undefined) continue;
      const local = id.split(':').pop();
      if (/TextBlock$/.test(local)) {
        for (const [k, re] of Object.entries(TEXT)) if (re.test(local) && !/Member/.test(ctx) && val.length > (text[k]?.length || 0)) text[k] = clean(val);
        continue;
      }
      if (!/^-?\d+(\.\d+)?$/.test(val) || /Member/.test(ctx.replace(/_NonConsolidatedMember$/, ''))) continue;
      for (const [k, re] of Object.entries(FIN)) {
        if (!re.test(local)) continue;
        const nonCon = /NonConsolidated/.test(ctx), slot = ((fin[k] ||= {})[ctx.replace(/_NonConsolidatedMember$/, '')] ||= {});
        if (nonCon ? slot.consolidated === undefined && slot.nonConsolidated === undefined : slot.consolidated === undefined)
          Object.assign(slot, nonCon ? { nonConsolidated: +val } : { consolidated: +val }, { element: local, label, rel, unit });
        break;
      }
    }
  }
  return { fin, text };
}
async function annual() {
  if (!KEY) throw new Error('EDINET_API_KEY 환경변수가 필요합니다');
  const maxDocs = num('--max-docs', 4), maxChars = 40000;
  for (const [k] of targets()) {
    const f = companyFile(k), doc = readJSON(f, null); if (!doc?.filings) { console.log('annual', k, '목록 없음(scan 먼저)'); continue; }
    const done = new Set(args.includes('--force') ? [] : (doc.reports || []).map(r => r.docID));
    const todo = doc.filings.filter(x => x.role === 'self' && ['120', '130', '160', '170'].includes(x.docTypeCode) && x.csvFlag === '1' && !done.has(x.docID)).slice(0, maxDocs);
    const reports = (doc.reports || []).filter(r => !todo.some(t => t.docID === r.docID)), tf = path.join(OUT, 'text', `${k}.json`), texts = readJSON(tf, { key: k, docs: {} });
    for (const x0 of todo) {
      const x = { ...x0, periodEnd: x0.periodEnd || x0.submitDateTime.slice(0, 10) }; // 정정 보고서는 기간이 비어 있음
      const buf = await get(`${API}/documents/${x.docID}?type=5&Subscription-Key=${KEY}`, 'bin'); if (!buf) continue;
      const { fin, text } = extract(buf);
      reports.push({ docID: x.docID, docTypeCode: x.docTypeCode, type: x.type, periodStart: x.periodStart, periodEnd: x.periodEnd, submitted: x.submitDateTime, financials: fin });
      const kind = ['120', '130'].includes(x.docTypeCode) ? 'annual' : 'interim', prev = texts.docs[kind];
      if (Object.keys(text).length && (!prev || prev.periodEnd <= x.periodEnd)) {
        const sections = Object.fromEntries(Object.entries(text).map(([s, v]) => [s, v.slice(0, maxChars)])), sig = {};
        for (const v of Object.values(text)) for (const [s, list] of Object.entries(signals(v))) (sig[s] ||= []).push(...list);
        texts.docs[kind] = { docID: x.docID, type: x.type, periodEnd: x.periodEnd, submitted: x.submitDateTime, pdf: x.pdf, sections, signals: sig };
      }
      console.log('annual', k, x.type, x.periodEnd, '재무', Object.keys(fin).join(',') || '없음', '/ 본문', Object.entries(text).map(([s, v]) => `${s}:${v.length}`).join(' ') || '없음');
    }
    reports.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
    writeJSON(f, { ...readJSON(f, {}), reportsUpdated: today(), reports });
    if (Object.keys(texts.docs).length) writeJSON(tf, texts);
  }
}

// ---------- 실행 ----------
const run = { codes, scan, annual };
if (!modules.length) { console.error('모듈을 지정하세요:', Object.keys(run).join(' ')); process.exit(1); }
try {
  for (const m of modules) {
    if (!run[m]) { console.error('알 수 없는 모듈', m); process.exit(1); }
    await run[m](); state.lastRun[m] = today();
  }
} catch (e) { console.error(hide(e.stack || e)); process.exitCode = 1; }
writeJSON(statePath, state);
writeJSON(path.join(OUT, 'index.json'), { updated: today(), targets: Object.fromEntries(targets()), lastRun: state.lastRun });
console.log('EDINET 요청 수', calls);

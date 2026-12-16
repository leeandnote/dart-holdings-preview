// SEC EDGAR 수집기 — 해외 경쟁사·고객사 동향(투자·계약·방향)과 한국 기업 언급, 미국 펀드 보유.
// Convex를 쓰지 않고 data/sec/ 아래 정적 JSON으로만 저장한다. 이미 받은 공시는 다시 받지 않는다.
//
// 사용: node sec/sec_pull.mjs <모듈...> [--only MU,BRKR] [--max-docs N] [--days N]
//   filings     관심 기업 공시 목록
//   financials  매출·영업이익·설비투자·인수·R&D·수주잔고 (XBRL)
//   events      8-K/6-K 중요 계약·인수·실적 발표 본문 + 신호 문장
//   sections    최신 10-K/20-F 사업 개요·경영진 분석 본문 + 신호 문장
//   mentions    미국 공시 본문 속 한국 기업 언급
//   nport       미국 펀드의 한국 주식 보유
// 필수 환경변수: SEC_USER_AGENT ("서비스명 연락처이메일", SEC 정책상 필수)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'sec');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'sec', 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const num = (k, d) => (flag(k) !== undefined ? Number(flag(k)) : d);
const modules = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const UA = process.env.SEC_USER_AGENT;
if (!UA || !/@/.test(UA)) { console.error('SEC_USER_AGENT 환경변수가 필요합니다. 예: "LEENOTE Research contact@example.com"'); process.exit(1); }

// ---------- 공통 ----------
let last = 0, calls = 0;
async function get(url, type = 'json') {
  let status = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = Math.max(0, last + 130 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait)); // 초당 8건 이하
    last = Date.now(); calls++;
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) }).catch(() => ({ ok: false, status: 0 }));
    if (r.ok) return type === 'json' ? r.json() : r.text();
    if (r.status === 404) return null;
    status = r.status;
    await new Promise(res => setTimeout(res, 2000 * (attempt + 1)));
  }
  const hint = status === 403 ? ' — SEC가 거부함. SEC_USER_AGENT가 "이름 이메일" 형식인지, SEC가 막는 메일 도메인(예: naver.com)이 아닌지 확인' : '';
  throw new Error(`요청 실패(HTTP ${status}): ${url}${hint} [UA 길이 ${UA.length}, 이메일 형식 ${/\S+@\S+\.\S+/.test(UA)}]`);
}
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const cik10 = c => String(c).padStart(10, '0');
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const docUrl = (cik, adsh, file) => `https://www.sec.gov/Archives/edgar/data/${cik}/${adsh.replace(/-/g, '')}/${file}`;
const statePath = path.join(OUT, 'state.json');
const state = readJSON(statePath, { lastRun: {}, nportSeen: [] });
const companyFile = t => path.join(OUT, 'companies', `${t}.json`);

const only = flag('--only')?.split(',');
const tickers = () => {
  const roles = {};
  for (const [code, k] of Object.entries(cfg.kr)) for (const [role, list] of [['peer', k.peers], ['customer', k.customers]])
    for (const t of list) (roles[t] ||= []).push({ code, name: k.name, role });
  return Object.entries(roles).filter(([t]) => !only || only.includes(t));
};

async function tickerMap() {
  const f = path.join(OUT, 'tickers.json');
  let t = readJSON(f, null);
  if (!t || t.updated < daysAgo(30)) {
    const raw = await get('https://www.sec.gov/files/company_tickers.json');
    t = { updated: today(), map: Object.fromEntries(Object.values(raw).map(x => [x.ticker, { cik: x.cik_str, name: x.title }])) };
    writeJSON(f, t);
  }
  return t.map;
}
const subCache = new Map();
async function submissions(cik) {
  if (!subCache.has(cik)) subCache.set(cik, await get(`https://data.sec.gov/submissions/CIK${cik10(cik)}.json`));
  return subCache.get(cik);
}
function recentRows(s) {
  const r = s.filings.recent, rows = [];
  for (let i = 0; i < r.form.length; i++) rows.push({ form: r.form[i], filed: r.filingDate[i], period: r.reportDate[i] || null,
    adsh: r.accessionNumber[i], items: r.items?.[i] || '', doc: r.primaryDocument[i] });
  return rows;
}

// HTML → 텍스트
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', mdash: '—', ndash: '–', bull: '•' };
const toText = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<ix:header[\s\S]*?<\/ix:header>/gi, ' ')
  .replace(/<\/(p|div|tr|li|h\d|br)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
  .replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

// 신호 문장: 어디에 투자하나 / 누구와 거래하나 / 주요 고객 / 어디로 가나
const SIGNALS = {
  invest: /capital expenditure|capex|invest(ed|ing|ment)s? (of|in)|new (facility|fab|plant|factory|site)|expan(d|ded|ding|sion of) (our )?(capacity|manufacturing|production|footprint)|construction of|greenfield/i,
  deal: /acqui(re|red|sition)|merger|definitive agreement|joint venture|partnership|strategic (alliance|collaboration|investment)|(supply|purchase|license|master|long-term) agreement|award(ed)? (a )?contract/i,
  customer: /(largest|significant|major|top \w+) customers?|customers? (accounted|represented)|% of (our )?(total |consolidated )?(net )?(revenue|sales)|concentration of (customer|revenue)/i,
  direction: /we (expect|anticipate|plan|intend|are focused)|outlook|guidance|going forward|roadmap|next[- ]generation|artificial intelligence|\bAI\b|\bHBM\b|advanced packaging|hybrid bonding|chiplet|\bLNG\b|naval|shipbuilding/i,
};
function signals(text, perKind = 12) {
  const out = {};
  const sents = text.replace(/\n/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z“"(])/);
  for (const s of sents) {
    if (s.length < 60 || s.length > 600 || /forward-looking statements|safe harbor/i.test(s)) continue;
    for (const [k, re] of Object.entries(SIGNALS)) if (re.test(s) && (out[k] ||= []).length < perKind) { out[k].push(s.trim()); break; }
  }
  return out;
}

// ---------- filings ----------
async function filings() {
  const map = await tickerMap();
  for (const [t, links] of tickers()) {
    const m = map[t]; if (!m) { console.warn('CIK 없음', t); continue; }
    const s = await submissions(m.cik);
    const rows = recentRows(s).filter(r => cfg.filings.forms.includes(r.form)).slice(0, cfg.filings.keep)
      .map(({ doc, ...r }) => ({ ...r, url: docUrl(m.cik, r.adsh, doc) }));
    const f = companyFile(t);
    writeJSON(f, { ...readJSON(f, {}), ticker: t, cik: m.cik, name: s.name, sic: s.sicDescription, country: s.addresses?.business?.stateOrCountryDescription, links, filingsUpdated: today(), filings: rows });
    console.log('filings', t, rows.length);
  }
}

// ---------- financials ----------
async function financials() {
  const map = await tickerMap();
  const { _note, ...items } = cfg.financials;
  for (const [t] of tickers()) {
    const m = map[t]; if (!m) continue;
    const facts = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik10(m.cik)}.json`); if (!facts) continue;
    const out = {};
    for (const [item, concepts] of Object.entries(items)) {
      const byPeriod = new Map(); let unit = null;
      for (const c of concepts) {
        const [tax, name] = c.split(':'); const units = facts.facts?.[tax]?.[name]?.units; if (!units) continue;
        const u = units.USD ? 'USD' : Object.keys(units)[0]; unit ||= u; if (u !== unit) continue;
        for (const x of units[u]) {
          if (!/^(10-K|10-Q|20-F|40-F|6-K)/.test(x.form) || x.end < '2021-01-01') continue;
          const key = `${x.start || ''}_${x.end}`, p = byPeriod.get(key);
          if (!p || p.filed < x.filed) byPeriod.set(key, { start: x.start || null, end: x.end, val: x.val, fp: x.fp, form: x.form, filed: x.filed });
        }
      }
      if (byPeriod.size) out[item] = { unit, values: [...byPeriod.values()].sort((a, b) => a.end.localeCompare(b.end) || (a.start || '').localeCompare(b.start || '')) };
    }
    const f = companyFile(t);
    writeJSON(f, { ...readJSON(f, {}), ticker: t, cik: m.cik, financialsUpdated: today(), financials: out });
    console.log('financials', t, Object.keys(out).join(','));
  }
}

// ---------- events: 8-K/6-K 본문 ----------
async function exhibitText(cik, adsh, primary) {
  const idx = await get(docUrl(cik, adsh, 'index.json'));
  const names = (idx?.directory?.item || []).map(x => x.name);
  const ex = names.find(n => /ex-?99[._-]?0?1\b|ex991|dex991/i.test(n) && /\.html?$/i.test(n)) || names.find(n => /ex-?99/i.test(n) && /\.html?$/i.test(n));
  const html = await get(docUrl(cik, adsh, ex || primary), 'text');
  return { file: ex || primary, text: html ? toText(html) : '' };
}
async function events() {
  const map = await tickerMap(), ev = cfg.events, from = daysAgo(num('--days', ev.lookbackDays)), maxDocs = num('--max-docs', Infinity);
  for (const [t] of tickers()) {
    const m = map[t]; if (!m) continue;
    const f = companyFile(t), doc = readJSON(f, {}), have = new Set((doc.events || []).map(e => e.adsh));
    const todo = recentRows(await submissions(m.cik)).filter(r => ev.forms.includes(r.form) && r.filed >= from && !have.has(r.adsh)
      && (r.form !== '8-K' || r.items.split(',').some(i => ev.items.includes(i.trim())))).slice(0, maxDocs);
    const add = [];
    for (const r of todo) {
      const { file, text } = await exhibitText(m.cik, r.adsh, r.doc);
      if (!text) continue;
      add.push({ adsh: r.adsh, form: r.form, filed: r.filed, items: r.items, url: docUrl(m.cik, r.adsh, file),
        title: text.split('\n').find(l => l.length > 25 && l.length < 200 && !/^(exhibit|united states|securities and exchange|form \d)/i.test(l)) || '',
        excerpt: text.slice(0, ev.textChars), signals: signals(text, 5) });
    }
    const all = [...add, ...(doc.events || [])].sort((a, b) => b.filed.localeCompare(a.filed)).slice(0, 80);
    writeJSON(f, { ...readJSON(f, {}), ticker: t, cik: m.cik, eventsUpdated: today(), events: all });
    console.log('events', t, `+${add.length}`, `총 ${all.length}`);
  }
}

// ---------- sections: 10-K/20-F 본문 ----------
// 제목 표기 차이 흡수: "Item 1." "Item 1:" "Items 1 and 2." 줄바꿈, 글자 사이 공백("B usiness")
const words = t => t.split(' ').map(w => [...w].map(c => c === "'" ? '.' : c).join('\\s?')).join('\\s+');
const head = (n, title) => new RegExp(`items?\\s*${n}\\b\\s*[.:–—-]?\\s*${words(title)}`, 'gi');
const SECTION_RULES = {
  '10-K': [['business', head('1(?:\\.?\\s*(?:and|&)\\s*2)?', 'business'), head('1A', 'risk factors')],
    ['mdna', head('7', "management's discussion"), head('7A', 'quantitative')]],
  '20-F': [['business', head('4', 'information on the company'), head('4A', 'unresolved')],
    ['mdna', head('5', 'operating and financial review'), head('6', 'directors')]],
};
function cut(text, startRe, endRe) { // 목차가 아닌 실제 본문: 가장 긴 구간
  let best = '';
  for (const m of text.matchAll(startRe)) {
    const rest = text.slice(m.index + m[0].length), e = rest.search(endRe), seg = e > 0 ? rest.slice(0, e) : '';
    if (seg.length > best.length) best = seg;
  }
  return best.trim();
}
async function sections() {
  const map = await tickerMap();
  for (const [t] of tickers()) {
    const m = map[t]; if (!m) continue;
    const annual = recentRows(await submissions(m.cik)).find(r => cfg.sections.forms.includes(r.form));
    if (!annual) { console.log('sections', t, '연간보고서 없음(10-K/20-F 미제출)'); continue; }
    const tf = path.join(OUT, 'text', `${t}.json`);
    if (!args.includes('--force') && readJSON(tf, {}).adsh === annual.adsh) { console.log('sections', t, '변경 없음'); continue; }
    const html = await get(docUrl(m.cik, annual.adsh, annual.doc), 'text'); if (!html) continue;
    const text = toText(html), out = { ticker: t, form: annual.form, filed: annual.filed, period: annual.period, adsh: annual.adsh, url: docUrl(m.cik, annual.adsh, annual.doc), sections: {}, signals: {} };
    for (const [key, s, e] of SECTION_RULES[annual.form]) {
      const body = cut(text, s, e); if (!body) continue;
      out.sections[key] = body.slice(0, cfg.sections.maxChars);
      for (const [k, v] of Object.entries(signals(body))) (out.signals[k] ||= []).push(...v);
    }
    writeJSON(tf, out);
    console.log('sections', t, annual.form, annual.filed, Object.entries(out.sections).map(([k, v]) => `${k}:${v.length}`).join(' '));
  }
}

// ---------- mentions ----------
async function efts(q, forms, from, to, cb) {
  for (let off = 0; off < 10000; off += 100) {
    const j = await get(`https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${q}"`)}&forms=${forms}&dateRange=custom&startdt=${from}&enddt=${to}&from=${off}`);
    const hs = j?.hits?.hits || []; if (!hs.length) break;
    for (const h of hs) cb(h);
    if (off + 100 >= j.hits.total.value) break;
  }
}
async function mentions() {
  for (const [code, k] of Object.entries(cfg.kr)) {
    const f = path.join(OUT, 'mentions', `${code}.json`), isNew = !fs.existsSync(f), doc = readJSON(f, { code, name: k.name, en: k.en, hits: [] });
    const from = daysAgo(num('--days', isNew ? 730 : 45)); // 새로 추가된 종목은 2년치부터
    const ids = new Set(doc.hits.map(h => h.id));
    for (const n of k.en) await efts(n, cfg.mentions.forms, from, today(), h => {
      if (ids.has(h._id)) return; ids.add(h._id);
      const [adsh, file] = h._id.split(':');
      doc.hits.push({ id: h._id, company: h._source.display_names[0].replace(/\s+\(CIK.*$/, ''), form: h._source.form, filed: h._source.file_date,
        url: docUrl(parseInt(h._source.ciks[0]), adsh, file) });
    });
    doc.hits.sort((a, b) => b.filed.localeCompare(a.filed)); doc.updated = today();
    writeJSON(f, doc); console.log('mentions', code, k.name, doc.hits.length);
  }
}

// ---------- nport ----------
const PASSIVE = /index|ETF|Dimensional|DFA|Avantis|FlexShares|SPDR|iShares|Vanguard|Schwab|State Street|College Retirement|Master Investment/i;
const THEME = /ROBO|KraneShares|xETFs|PLUS Korea|ProShares|Global X|Themes/i;
const fundType = s => THEME.test(s) ? 'theme' : /Active/i.test(s) ? 'active' : PASSIVE.test(s) ? 'passive' : 'active';
const tag = (x, t) => (x.match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1]?.trim() || '';
async function nport() {
  const maxDocs = num('--max-docs', Infinity), from = daysAgo(num('--days', cfg.nport.lookbackDays));
  const seen = new Set(state.nportSeen), docs = new Map();
  for (const q of cfg.nport.seeds) await efts(q, 'NPORT-P', from, today(), h => {
    const [adsh, file] = h._id.split(':'); if (file !== 'primary_doc.xml' || seen.has(adsh)) return;
    docs.set(adsh, { adsh, cik: parseInt(h._source.ciks[0]), trust: h._source.display_names[0].replace(/\s+\(CIK.*$/, '') });
  });
  console.log('nport 새 보고서', docs.size);
  const fundsF = path.join(OUT, 'nport', 'funds.json'), funds = readJSON(fundsF, {}), byStock = new Map(); let n = 0;
  for (const d of docs.values()) {
    if (n++ >= maxDocs) break;
    const x = await get(docUrl(d.cik, d.adsh, 'primary_doc.xml'), 'text'); if (!x) continue;
    const series = tag(x, 'seriesName') || d.trust, sid = tag(x, 'seriesId') || d.adsh, rep = tag(x, 'repPdDate');
    funds[sid] = { series, trust: d.trust, cik: d.cik, type: fundType(`${series} ${d.trust}`), lastRep: rep, lastAdsh: d.adsh, netAssets: +tag(x, 'netAssets') || null };
    for (const blk of x.split('<invstOrSec>').slice(1)) {
      const isin = (blk.match(/<isin value="(KR7[0-9A-Z]{9})"/) || [])[1]; if (!isin) continue;
      const bal = +tag(blk, 'balance'), usd = +tag(blk, 'valUSD'); if (!(bal > 0) || !(usd > 0)) continue;
      const code = isin.slice(3, 9);
      if (!byStock.has(code)) byStock.set(code, { isin, name: tag(blk, 'name'), rows: [] });
      byStock.get(code).rows.push({ sid, rep, bal, usd: Math.round(usd), pct: +(+tag(blk, 'pctVal')).toFixed(4), adsh: d.adsh });
    }
    seen.add(d.adsh);
  }
  for (const [code, s] of byStock) {
    const f = path.join(OUT, 'nport', 'stocks', `${code}.json`), doc = readJSON(f, { code, isin: s.isin, name: s.name, holders: {} });
    for (const r of s.rows) {
      const h = (doc.holders[r.sid] ||= []), i = h.findIndex(x => x.rep === r.rep), snap = { rep: r.rep, bal: r.bal, usd: r.usd, pct: r.pct, adsh: r.adsh };
      if (i >= 0) h[i] = snap; else h.push(snap);
      h.sort((a, b) => b.rep.localeCompare(a.rep)); h.length = Math.min(h.length, 8);
    }
    doc.updated = today(); writeJSON(f, doc);
  }
  writeJSON(fundsF, funds);
  state.nportSeen = [...seen].slice(-30000);
  console.log('nport 종목', byStock.size, '펀드', Object.keys(funds).length);
}

// ---------- 실행 ----------
async function probe() { // 실행 환경에서 SEC 호스트별 접근 가능 여부 확인 (값 자체는 출력하지 않음)
  const at = UA.lastIndexOf('@'), local = UA.slice(0, at).split(/\s+/).pop(), domain = UA.slice(at + 1);
  console.log('ua-check', JSON.stringify({ len: UA.length, nonAscii: [...UA].filter(c => c.charCodeAt(0) > 126).length,
    quotes: /["'<>]/.test(UA), edgeSpace: UA !== UA.trim(), newline: /[\r\n]/.test(UA), words: UA.trim().split(/\s+/).length,
    nameLen: UA.slice(0, UA.lastIndexOf(' ', at)).trim().length, localLen: local.length, domainHasDot: domain.includes('.'), domainLen: domain.length }));
  for (const u of ['https://www.sec.gov/files/company_tickers.json', 'https://data.sec.gov/submissions/CIK0000320193.json',
    'https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/index.json', 'https://efts.sec.gov/LATEST/search-index?q=%22Koh%20Young%22&forms=10-K']) {
    for (const ua of [UA, process.env.SEC_PROBE_UA].filter(Boolean)) {
      const r = await fetch(u, { headers: { 'User-Agent': ua } }).catch(e => ({ status: e.message }));
      console.log('probe', ua === UA ? 'secret' : 'alt', r.status, u);
    }
  }
}
const run = { probe, filings, financials, events, sections, mentions, nport };
if (!modules.length) { console.error('모듈을 지정하세요:', Object.keys(run).join(' ')); process.exit(1); }
for (const m of modules) {
  if (!run[m]) { console.error('알 수 없는 모듈', m); process.exit(1); }
  await run[m](); state.lastRun[m] = today();
}
writeJSON(statePath, state);
writeJSON(path.join(OUT, 'index.json'), { updated: today(), kr: cfg.kr, lastRun: state.lastRun });
console.log('SEC 요청 수', calls);

// 종목별 일정: 차트 타임라인 종목의 DART 공시 원문에서 날짜를 뽑아 site/data/stock-schedules.json에 쌓는다.
// - 대상 공시: 기업설명회(IR) 개최, 현금·현물배당 결정, 주주총회 소집결의, 유상·무상증자 결정 (회사 본인 공시만)
// - 공시 목록은 collect_stock_disclosures.mjs가 이미 저장한 site/data/corp/<code>.json을 다시 쓰고,
//   원문(OpenDART document.xml)은 처음 보는 접수번호만 1번씩 가져와 캐시한다. Convex는 쓰지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import {unzipSync} from 'fflate';

export const SCHEDULE_FILE = 'site/data/stock-schedules.json';
const SUBSIDIARY = /자회사|종속회사|주요경영사항/;
const isCorrection = title => /정정/.test(title || '');

/** 공시 제목으로 일정 종류를 정한다. 일정이 없는 공시는 null. */
export function scheduleKind(title = '') {
  if (SUBSIDIARY.test(title)) return null;
  const t = title.replace(/\s/g, '');
  if (/기업설명회/.test(t)) return 'ir';
  if (/현금ㆍ현물배당결정|현금·현물배당결정|현금배당결정/.test(t)) return 'dividend';
  if (/주주총회소집결의/.test(t)) return 'agm';
  if (/무상증자결정/.test(t) && !/유무상/.test(t)) return 'bonus';
  if (/유상증자결정|유무상증자결정/.test(t)) return 'rights';
  return null;
}

/** DART 원문(XML/HTML)을 한 줄 텍스트로 만든다. */
export function plainText(markup = '') {
  return String(markup)
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&cr;|&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

const pad = n => String(n).padStart(2, '0');
const validDate = (y, m, d) => {
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return Number.isFinite(Date.parse(iso + 'T00:00:00Z')) && new Date(iso + 'T00:00:00Z').toISOString().slice(0, 10) === iso ? iso : null;
};
// 항목명 뒤 숫자가 나오기 전까지(최대 30자)만 보고 날짜를 읽는다. "-"(해당 없음) 뒤 다음 항목 번호의 날짜를 잘못 잡지 않게 한다.
function dateAfter(text, label, {last = false, gap = 30} = {}) {
  const re = new RegExp(label + '[^0-9]{0,' + gap + '}?(\\d{4})\\s*(?:-|\\.|년)\\s*(\\d{1,2})\\s*(?:-|\\.|월)\\s*(\\d{1,2})(?:\\s*일)?(?:\\s*\\([^)]{1,3}\\))?(?:\\s+\\d{4}-\\d{2}-\\d{2})?(?:\\s*(\\d{1,2})\\s*:\\s*(\\d{2}))?', 'g');
  const hits = [...text.matchAll(re)].map(m => ({date: validDate(+m[1], +m[2], +m[3]), time: m[4] ? `${pad(+m[4])}:${m[5]}` : null, evidence: m[0].slice(0, 120)})).filter(h => h.date);
  return hits.length ? (last ? hits.at(-1) : hits[0]) : null;
}

/** 공시 종류별로 원문 텍스트에서 일정(여러 개 가능)을 뽑는다. */
// 정정공시는 앞에 '정정전/정정후' 표가 붙고 본문이 뒤에 다시 나온다. 본문 첫 항목의 마지막 위치부터 읽는다.
const ANCHOR = {ir: /1\.\s*일\s*시/g, dividend: /1\.\s*배당구분/g, agm: /주주총회\s*소집\s*결의\s*1\./g, rights: /1\.\s*신주의\s*종류와\s*수/g, bonus: /1\.\s*신주의\s*종류와\s*수/g};
export function bodyText(kind, text) {
  const hits = ANCHOR[kind] ? [...text.matchAll(ANCHOR[kind])] : [];
  return hits.length ? text.slice(hits.at(-1).index) : text;
}

export function parseSchedules(kind, fullText) {
  const text = bodyText(kind, fullText);
  const out = [];
  const add = (label, hit, extra = {}) => { if (hit) out.push({label, date: hit.date, time: hit.time, evidence: hit.evidence, ...extra}); };
  if (kind === 'ir') {
    add('기업설명회(IR)', dateAfter(text, '일\\s*시', {gap: 60}));
  } else if (kind === 'dividend') {
    add('배당기준일', dateAfter(text, '배당기준일'));
    add('배당금 지급 예정일', dateAfter(text, '배당금\\s*지급\\s*예정일자'));
  } else if (kind === 'agm') {
    const type = /임시주주총회/.test(text) && !/정기주주총회/.test(text) ? '임시주주총회' : /정기주주총회/.test(text) && !/임시주주총회/.test(text) ? '정기주주총회' : '주주총회';
    add(type, dateAfter(text, '\\d\\.\\s*일\\s*시'));
  } else if (kind === 'rights') {
    add('유상증자 신주배정기준일', dateAfter(text, '신주배정기준일'));
    add('유상증자 구주주 청약', dateAfter(text, '구주주\\s*시작일'));
    add('유상증자 납입일', dateAfter(text, '납입일'));
    add('유상증자 신주 상장예정일', dateAfter(text, '신주의\\s*상장\\s*예정일'));
  } else if (kind === 'bonus') {
    add('무상증자 신주배정기준일', dateAfter(text, '신주배정기준일'));
    add('무상증자 신주 상장예정일', dateAfter(text, '신주의\\s*상장\\s*예정일'));
  }
  // 같은 날짜·이름 중복 제거, 시각(time)은 IR만 의미 있으므로 다른 종류는 지운다.
  return [...new Map(out.map(e => [e.label + e.date, kind === 'ir' ? e : {...e, time: null}])).values()];
}

function decode(bytes) {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 300));
  const declared = /encoding=["']?(euc-kr|ks_c_5601|cp949)/i.test(head) ? 'euc-kr' : /encoding=["']?utf-8/i.test(head) ? 'utf-8' : null;
  if (declared) return new TextDecoder(declared).decode(bytes);
  const utf = new TextDecoder('utf-8').decode(bytes);
  return (utf.match(/�/g) || []).length > 5 ? new TextDecoder('euc-kr').decode(bytes) : utf;
}

/** OpenDART document.xml 응답(zip)에서 원문 텍스트를 꺼낸다. */
export function documentText(bytes) {
  const files = unzipSync(bytes);
  return Object.entries(files).filter(([name]) => /\.(xml|html?|txt)$/i.test(name)).map(([, b]) => plainText(decode(b))).join(' ');
}

/** 저장된 30일 공시 목록에서 일정 대상 공시를 고른다. */
export function scheduleCandidates(corpDir, codes) {
  const rows = [];
  for (const code of codes) {
    const file = path.join(corpDir, code + '.json');
    if (!fs.existsSync(file)) continue;
    let data; try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
    for (const d of data.disclosures || []) {
      const kind = scheduleKind(d.title);
      if (kind && /^\d{14}$/.test(d.receiptNo || '')) rows.push({code, name: d.name || data.name, receiptNo: d.receiptNo, filed: d.date, title: String(d.title).replace(/\s+/g, ' ').trim(), kind});
    }
  }
  return rows.sort((a, b) => b.receiptNo.localeCompare(a.receiptNo));
}

/** 처음 보는 접수번호만 원문을 받아 파싱한다. 실패도 기록해 다시 호출하지 않는다(일시 오류는 제외). */
export async function collectStockSchedules({key, candidates, cache = {}, maxCalls = 40, request = fetch}) {
  const parsed = {...(cache.parsed || {})};
  let calls = 0;
  for (const c of candidates) {
    if (parsed[c.receiptNo]) continue;
    if (calls >= maxCalls) break;
    const url = new URL('https://opendart.fss.or.kr/api/document.xml');
    url.searchParams.set('crtfc_key', key);
    url.searchParams.set('rcept_no', c.receiptNo);
    calls++;
    let response;
    try { response = await request(url, {signal: AbortSignal.timeout(30000)}); } catch { continue; }
    if (!response.ok) continue;
    const bytes = new Uint8Array(await response.arrayBuffer());
    let text = '';
    try { text = documentText(bytes); } catch {
      // zip이 아니면 DART 오류 응답(JSON/XML). 한도 초과(020) 등은 다시 시도할 수 있게 기록하지 않는다.
      const body = new TextDecoder('utf-8').decode(bytes.slice(0, 400));
      if (/"status"\s*:\s*"020"|<status>020</.test(body)) break;
      parsed[c.receiptNo] = {...c, events: [], note: 'no-document'};
      continue;
    }
    parsed[c.receiptNo] = {...c, events: parseSchedules(c.kind, text)};
  }
  return {parsed, calls};
}

/** 정정공시가 원공시를 대체하도록 정리하고, 종목별 일정 목록을 만든다. */
export function scheduleEvents(parsed, {today, keepPastDays = 7} = {}) {
  const records = Object.values(parsed).sort((a, b) => a.receiptNo.localeCompare(b.receiptNo));
  const superseded = new Set();
  for (const r of records) {
    if (!isCorrection(r.title)) continue;
    // 같은 종목·같은 종류에서 바로 앞 공시를 정정본이 대체한다.
    const prev = records.filter(x => x.code === r.code && x.kind === r.kind && x.receiptNo < r.receiptNo && !superseded.has(x.receiptNo)).at(-1);
    if (prev) superseded.add(prev.receiptNo);
  }
  const floor = today ? new Date(Date.parse(today + 'T00:00:00Z') - keepPastDays * 86400000).toISOString().slice(0, 10) : '0000-00-00';
  const events = [];
  for (const r of records) {
    if (superseded.has(r.receiptNo)) continue;
    for (const e of r.events || []) {
      if (e.date < floor) continue;
      events.push({code: r.code, name: r.name, date: e.date, time: e.time || null, label: e.label, kind: r.kind, receiptNo: r.receiptNo, filed: r.filed, title: r.title, url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.receiptNo}`});
    }
  }
  const unique = [...new Map(events.map(e => [[e.code, e.label, e.date, e.time].join('|'), e])).values()];
  return unique.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.code.localeCompare(b.code));
}

/** 캐시 파일 정리: 일정이 모두 지난 지 오래된 기록은 지운다(접수번호는 남겨 재호출 방지). */
export function pruneParsed(parsed, today, keepDays = 120) {
  const floor = new Date(Date.parse(today + 'T00:00:00Z') - keepDays * 86400000).toISOString().slice(0, 10).replaceAll('-', '');
  return Object.fromEntries(Object.entries(parsed).filter(([, r]) => (r.filed || '') >= floor));
}

export function readScheduleFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {parsed: {}, events: []}; }
}

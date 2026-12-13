// 차트 타임라인: 종목 페이지 맨 위에 "가격 차트 + 그날 무슨 일이 있었나(공시·뉴스)" 섹션을 만든다.
// 입력은 사이트가 이미 갖고 있는 파일과 빌드 때 모으는 뉴스만 쓴다.
//   가격: data/prices/<code>.js  (window.__PRICE_CHUNKS__['<code>'] = [{date, open, high, low, close, volume}])
//   공시: stock_pages.mjs의 stockModel 행 (title, date=YYYYMMDD, receiptNo, reporter, reporterType, shareDelta ...)
//   5% 세부: data/latest.json (직전지분율·이번지분율·증감주식수·보고사유)
//   뉴스: data/news/<code>.json (fetchTrendNews가 빌드 때 네이버 뉴스 검색 API로 모음. 네이버 API 약관(서버 보관 최대 21일)에 맞춰 최근 21일치만 둔다)
//   메모: data/notes.json (리앤노트가 직접 쓴 한 줄 메모 + 원문 링크. 영구 보관) — {"<code>": [{date: 'YYYY-MM-DD', text, url, source}]}
import {dayChange} from './price_audit.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {escapeHtml as e} from './renewal_search.mjs';

// 대상 종목: data/trend-universe.json(build_trend_universe.mjs가 만든 고정 목록)이 있으면 그것을 쓴다.
//   기존 차트 종목은 그대로 두고, 빈 자리는 시장별 시가총액 순으로 채운다 (코스피 400 · 코스닥 600).
// 파일이 없으면 예전 방식: 시장별 최근 60거래일 평균 거래대금 상위 (코스피 200 · 코스닥 150). 우선주·스팩은 뺀다.
export const UNIVERSE = {KOSPI: 200, KOSDAQ: 150};
export const UNIVERSE_TARGET = {KOSPI: 400, KOSDAQ: 600};
export const UNIVERSE_FILE = 'data/trend-universe.json';
const ALWAYS = ['005930'];
const universeCache = new Map();
// 차트에 올릴 수 있는 종목 전체: 보통주 · 스팩 제외 · 가격 120일 이상. value = 최근 60거래일 평균 거래대금
export function trendCandidates(dir) {
  const market = new Map(), names = new Map();
  const note = (code, mk, name) => { if (/^\d{6}$/.test(code || '')) { if (/^(KOSPI|KOSDAQ)$/.test(mk || '')) market.set(code, mk); if (name && !names.has(code)) names.set(code, String(name).trim()); } };
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } };
  for (const r of read('data/latest.json')?.rows || []) note(r['종목코드'], r['시장'], r['종목명']);
  for (const r of read('data/disclosure_signals.json')?.rows || []) note(r['종목코드'], r['시장'], r['종목명']);
  const daily = path.join(dir, 'data/blog-disclosures');
  if (fs.existsSync(daily)) for (const f of fs.readdirSync(daily).filter(n => /^\d{8}\.json$/.test(n))) for (const r of read('data/blog-disclosures/' + f) || []) note(r.code, r.market, r.name);
  const out = [];
  for (const [code, mk] of market) {
    if (code[5] !== '0' || /스팩|SPAC/i.test(names.get(code) || '')) continue;
    const p = readPrices(dir, code);
    if (p.length < 120) continue;
    const recent = p.slice(-60), value = recent.reduce((s, x) => s + x.close * (x.volume || 0), 0) / recent.length;
    if (value > 0) out.push({code, market: mk, name: names.get(code), value, close: p.at(-1).close, active: p.slice(-10).some(x => x.volume > 0)});
  }
  return out;
}
// 예전 방식(거래대금 상위) 목록
export function legacyUniverse(dir, candidates = trendCandidates(dir)) {
  const list = [];
  for (const mk of Object.keys(UNIVERSE)) candidates.filter(x => x.market === mk).sort((a, b) => b.value - a.value).slice(0, UNIVERSE[mk]).forEach((x, i) => list.push({...x, rank: i + 1}));
  return list;
}
// 기존 종목(base)은 모두 남기고, 시장별 목표 수까지 시가총액 큰 순으로 채운다. mcap이 없거나 거래정지인 종목은 채우기 대상에서 뺀다.
export function selectUniverse(candidates, base, {target = UNIVERSE_TARGET} = {}) {
  const keep = new Set(base), list = [];
  for (const mk of Object.keys(target)) {
    const pool = candidates.filter(x => x.market === mk);
    const kept = pool.filter(x => keep.has(x.code));
    const add = pool.filter(x => !keep.has(x.code) && x.mcap > 0 && x.active !== false) // 최근 10거래일 거래가 없는(거래정지) 종목은 새로 넣지 않는다
      .sort((a, b) => b.mcap - a.mcap).slice(0, Math.max(0, target[mk] - kept.length));
    [...kept.map(x => ({...x, source: 'base'})), ...add.map(x => ({...x, source: 'mcap'}))]
      .sort((a, b) => (b.mcap || 0) - (a.mcap || 0)).forEach((x, i) => list.push({code: x.code, market: mk, name: x.name, mcap: x.mcap || null, source: x.source, rank: i + 1}));
  }
  return list;
}
export function trendUniverse(dir) {
  if (universeCache.has(dir)) return universeCache.get(dir);
  let pinned = null;
  try { pinned = JSON.parse(fs.readFileSync(path.join(dir, UNIVERSE_FILE), 'utf8')); } catch {}
  let list;
  if (pinned?.list?.length) list = pinned.list.filter(x => readPrices(dir, x.code).length >= 60).map(x => ({code: x.code, market: x.market, name: x.name, rank: x.rank, value: x.mcap || 0}));
  else list = legacyUniverse(dir);
  for (const code of ALWAYS) if (!list.some(x => x.code === code) && readPrices(dir, code).length) list.unshift({code, market: 'KOSPI', name: '삼성전자', value: 0, rank: 0});
  universeCache.set(dir, list);
  return list;
}
export const trendCodes = dir => trendUniverse(dir).map(x => x.code);
// 같은 날 여러 이벤트가 있을 때 점 색을 정하는 순서 (앞일수록 우선)
export const PRIORITY = ['메모', '지분보고', '수주', '투자판단', '실적', '주식·지배구조', '임원보고', '뉴스', '급등락', '기타'];
export const RANGES = {'3개월': 92, '1년': 366}; // 달력 기준 일수 (가격 데이터가 빈 날이 있어도 실제 기간만큼 보이게)
const DEFAULT_RANGE = '3개월';
const ORIGIN = 'https://leeandnote.com';
export const NEWS_KEEP_DAYS = 21; // 네이버 검색 API 약관: 서버 보관은 최대 21일
export const NEWS_REFRESH_HOURS = 4; // 빌드가 몰려도 종목당 4시간에 한 번만 새로 검색한다 (하루 호출 한도 25,000회)
const NEWS_PER_DAY = 5;
export const MOVE_THRESHOLD = 0.07; // 공시·메모·뉴스 없이 이만큼 움직인 날은 '급등락'으로 표시

export const TREND_TYPES = {
  '지분보고': {color: '#E8430A', test: t => /대량보유|5%/.test(t)},
  '임원보고': {color: '#1D4ED8', test: t => /임원|주요주주특정증권/.test(t)},
  '수주': {color: '#0F766E', test: t => /단일판매|공급계약|contracts/.test(t)},
  '투자판단': {color: '#7C3AED', test: t => /투자판단|major-events/.test(t)},
  '실적': {color: '#111418', test: t => /잠정\)?실적|매출액또는손익|분기보고서|반기보고서|사업보고서/.test(t)},
  '주식·지배구조': {color: '#B45309', test: t => /자기주식|소각|유상증자|무상증자|전환사채|신주인수권|최대주주|소유주식변동/.test(t)},
  '기타': {color: '#9AA0A8', test: () => true}
};
export const NEWS_COLOR = '#0EA5E9';
export const MEMO_COLOR = '#DB2777';
export const MOVE_COLOR = '#6B7280';

// 그날(과 다음 날) 기사로 네이버 뉴스 검색을 여는 링크. 사이트에 기사를 저장하지 않고 검색 결과로 보낸다.
export function newsSearchUrl(name, isoDate) {
  const d2 = new Date(Date.parse(isoDate + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  const a = isoDate.replaceAll('-', '.'), b = d2.replaceAll('-', '.');
  return `https://search.naver.com/search.naver?where=news&query=${encodeURIComponent('"' + name + '"')}&sort=0&pd=3&ds=${a}&de=${b}&nso=so%3Ar%2Cp%3Afrom${a.replaceAll('.', '')}to${b.replaceAll('.', '')}`;
}

// ---------- 급등락 자동 설명 (주가만 사용) ----------
// 공시 없이 크게 움직인 날을 시장 전체 / 같이 움직이는 종목 / 이 종목만 으로 나눈다.
// 같이 움직이는 종목 = 타임라인 종목 중 최근 1년 일간 수익률 상관계수가 가장 높은 5곳 (0.4 이상).
const moveCache = new Map();
export function moveContext(dir) {
  if (moveCache.has(dir)) return moveCache.get(dir);
  const uni = trendUniverse(dir), names = new Map(uni.map(u => [u.code, u.name]));
  const series = new Map();
  for (const {code} of uni) {
    const px = readPrices(dir, code).slice(-260), m = new Map();
    for (let i = 1; i < px.length; i++) m.set(px[i].date, dayChange(px[i - 1], px[i]));
    if (m.size >= 60) series.set(code, m);
  }
  const dates = [...new Set([...series.values()].flatMap(m => [...m.keys()]))].sort().slice(-250);
  const market = new Map();
  for (const d of dates) { const v = [...series.values()].map(m => m.get(d)).filter(x => Number.isFinite(x) && Math.abs(x) < 0.31); if (v.length >= 30) market.set(d, v.reduce((a, b) => a + b, 0) / v.length); }
  const codes = [...series.keys()], vec = new Map(codes.map(c => [c, dates.map(d => series.get(c).get(d))]));
  const corr = (a, b) => { let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0; for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i]; if (!Number.isFinite(x) || !Number.isFinite(y)) continue; n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; } if (n < 60) return null; const cv = sab - sa * sb / n, va = saa - sa * sa / n, vb = sbb - sb * sb / n; return va > 0 && vb > 0 ? cv / Math.sqrt(va * vb) : null; };
  const peers = new Map(codes.map(c => [c, []]));
  for (let i = 0; i < codes.length; i++) for (let j = i + 1; j < codes.length; j++) {
    const k = corr(vec.get(codes[i]), vec.get(codes[j]));
    if (k === null || k < 0.4) continue;
    peers.get(codes[i]).push({code: codes[j], corr: k}); peers.get(codes[j]).push({code: codes[i], corr: k});
  }
  for (const [c, list] of peers) peers.set(c, list.sort((a, b) => b.corr - a.corr).slice(0, 5).map(p => ({...p, name: names.get(p.code) || p.code})));
  const ctx = {market, peers, ret: (code, d) => series.get(code)?.get(d)};
  moveCache.set(dir, ctx);
  return ctx;
}
// 같은 방향으로 이 종목 등락폭의 절반 이상 움직였으면 그 흐름을 따라간 것으로 본다
export function classifyMove(chg, market, peerAvg) {
  const follows = v => Number.isFinite(v) && Math.sign(v) === Math.sign(chg) && Math.abs(v) >= Math.abs(chg) * 0.5;
  if (follows(market)) return '시장 전체 흐름';
  if (follows(peerAvg)) return '같이 움직이는 종목과 동반';
  return '이 종목만 움직임';
}
export function explainMove(moves, code, date, chg) {
  if (!moves) return null;
  const market = moves.market.get(date), peers = moves.peers.get(code) || [];
  const pr = peers.map(p => ({...p, r: moves.ret(p.code, date)})).filter(p => Number.isFinite(p.r));
  const peerAvg = pr.length ? pr.reduce((a, p) => a + p.r, 0) / pr.length : null;
  return {label: classifyMove(chg, market, peerAvg), market, peerAvg, peers: pr};
}

// 리앤노트 메모 (data/notes.json)
export function loadMemos(dir, code) {
  const f = path.join(dir, 'data/notes.json');
  if (!fs.existsSync(f)) return [];
  try {
    const list = JSON.parse(fs.readFileSync(f, 'utf8'))[code] || [];
    return list.filter(m => /^\d{4}-\d{2}-\d{2}$/.test(m?.date || '') && String(m.text || '').trim()).map(m => ({date: m.date, text: String(m.text).trim(), url: /^https?:\/\//i.test(m.url || '') ? m.url : '', source: String(m.source || '').trim()}));
  } catch { return []; }
}
export const trendType = title => {
  const t = String(title || '').replace(/\s/g, '');
  return Object.keys(TREND_TYPES).find(k => TREND_TYPES[k].test(t));
};

export function readPrices(dir, code) {
  const file = path.join(dir, 'data/prices', code + '.js');
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, 'utf8');
  const start = text.indexOf('= [');
  if (start < 0) return [];
  const rows = JSON.parse(text.slice(start + 2).replace(/;\s*$/, ''));
  return rows.filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(r.close)).sort((a, b) => a.date.localeCompare(b.date));
}

// 5% 보고 세부(지분율 변화·사유)와 모아 둔 뉴스
export function loadTrendContext(dir, code) {
  const details = new Map();
  const latest = path.join(dir, 'data/latest.json');
  if (fs.existsSync(latest)) for (const r of JSON.parse(fs.readFileSync(latest, 'utf8')).rows || []) if (r['종목코드'] === code) details.set(r['접수번호'], r);
  const newsFile = path.join(dir, 'data/news', code + '.json');
  const news = fs.existsSync(newsFile) ? (JSON.parse(fs.readFileSync(newsFile, 'utf8')).items || []) : [];
  let moves = null;
  try { moves = moveContext(dir); } catch {}
  return {details, news, memos: loadMemos(dir, code), moves};
}

// 기준가 = 이벤트 날짜 "이전" 마지막 거래일 종가
export function computeReaction(prices, isoDate) {
  const after = prices.findIndex(p => p.date >= isoDate);
  const baseIdx = (after === -1 ? prices.length : after) - 1;
  if (baseIdx < 0) return null;
  const base = prices[baseIdx].close;
  return {baseIdx, pre5: baseIdx >= 5 ? base / prices[baseIdx - 5].close - 1 : null, d1: prices[baseIdx + 1] ? prices[baseIdx + 1].close / base - 1 : null};
}

const iso = d => d.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
const dot = d => d.replaceAll('-', '.');
const pct = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%');
const won = v => Math.round(v).toLocaleString('ko-KR');
const tone = v => (Number.isFinite(v) ? (v > 0 ? 'is-up' : v < 0 ? 'is-down' : '') : '');
const shares = n => (n > 0 ? '+' : '') + Math.round(n).toLocaleString('ko-KR') + '주';
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const PLAIN_TITLES = [
  [/최대주주등소유주식변동신고서/, '최대주주 측 보유주식 변동 신고'], [/기업설명회\(IR\)개최(\(안내공시\))?/, 'IR(기업설명회) 개최 안내'],
  [/분기보고서\((\d{4})\.(\d{2})\)/, '$1년 $2월 분기보고서 제출'], [/반기보고서/, '반기보고서 제출'], [/사업보고서/, '사업보고서 제출'],
  [/대규모기업집단현황공시(\[.*\])?/, '대규모기업집단 현황 공시'], [/동일인등출자계열회사와의상품ㆍ?용역거래(변경)?/, '계열사와의 상품·용역 거래$1'],
  [/특수관계인과의보험거래/, '특수관계인과의 보험 거래'], [/영업\(잠정\)실적/, '잠정 실적 발표'], [/매출액또는손익구조/, '매출·손익 30% 이상 변동'],
  [/자기주식취득결정/, '자사주 취득 결정'], [/자기주식처분결정/, '자사주 처분 결정'], [/주식소각결정/, '주식 소각 결정'], [/현금ㆍ?현물배당결정/, '배당 결정'],
  [/단일판매ㆍ?공급계약체결/, '단일판매·공급계약 체결'], [/풍문또는보도에대한해명\((미확정|확정)\)(\(.*\))?/, '풍문·보도 해명($1)'], [/조회공시요구\(풍문또는보도\)/, '풍문·보도 조회공시 요구'], [/유상증자결정/, '유상증자 결정'], [/무상증자결정/, '무상증자 결정'], [/전환사채권발행결정/, '전환사채(CB) 발행 결정']
];
export const plainTitle = t => { let x = String(t || '').replace(/\s+/g, '').replace(/^\[기재정정\]/, ''); const fix = /^\[기재정정\]/.test(String(t || '').trim()); for (const [re, to] of PLAIN_TITLES) if (re.test(x)) { x = x.replace(re, to).replace(/변경$/, ' 변경'); break; } return (fix ? '[정정] ' : '') + (x === String(t || '').replace(/\s+/g, '') ? clean(t) : x); };
const person = s => { const t = clean(s); return /^[가-힣](\s[가-힣])+$/.test(t) ? t.replace(/\s/g, '') : t; };
const firstLine = s => clean(String(s || '').split('\n').map(x => x.replace(/^[-\s]+/, '')).find(Boolean));

// 공시 한 건을 "누가 무엇을" 한 줄로
function describe(type, r, detail) {
  const who = person(r.reporter || detail?.['보고자']);
  if (type === '임원보고') {
    const role = clean(String(r.reporterType || '').split('·')[0]);
    const change = r.shareDeltaText || (Number.isFinite(r.shareDelta) ? shares(r.shareDelta) : '');
    return [who && `${who}${role ? ' ' + role : ''}`, change || '보유주식 변동 보고'].filter(Boolean).join(' · ');
  }
  if (type === '지분보고') {
    const d = detail || {};
    const before = d['직전지분율'] ?? r.prev, after = d['이번지분율'] ?? r.cur;
    const rate = Number.isFinite(Number(before)) && Number.isFinite(Number(after)) && (before !== '' && after !== '') ? `지분율 ${before}% → ${after}%` : '';
    const reason = firstLine(d['보고사유'] || r.reason);
    return [who, rate, reason].filter(Boolean).join(' · ');
  }
  return [plainTitle(r.title || r.reason), who && who !== clean(r.name) && `제출인 ${who}`].filter(Boolean).join(' · ');
}

// 같은 날 같은 유형은 1건으로 묶고, 그날 무슨 일이 있었는지 한 문장으로 요약한다
export function trendEvents(rows, prices, {details = new Map()} = {}) {
  const groups = new Map();
  for (const r of rows) {
    if (r.historyOnly || !(r.title || r.reason) || !/^\d{8}$/.test(r.date)) continue;
    const type = trendType(r.title || r.reason || r.category), key = r.date + '|' + type;
    if (!groups.has(key)) groups.set(key, {date: iso(r.date), type, items: []});
    groups.get(key).items.push(r);
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date)).map(g => {
    // 변동 규모가 큰 순서로 (예: 오너의 대량 매수가 임원 소량 변동에 묻히지 않게)
    g.items.sort((a, b) => Math.abs(b.shareDelta || 0) - Math.abs(a.shareDelta || 0));
    const n = g.items.length, first = g.items[0];
    const lines = g.items.map(r => describe(g.type, r, details.get(r.receiptNo)));
    let summary;
    if (g.type === '임원보고') {
      const known = g.items.filter(r => Number.isFinite(r.shareDelta));
      const up = known.filter(r => r.shareDelta > 0).length, down = known.filter(r => r.shareDelta < 0).length;
      summary = n > 1
        ? `임원·주요주주 ${n}명 보유주식 변동${known.length ? ` · 늘림 ${up}명, 줄임 ${down}명` : ''}${known.length ? ` · 최대 ${person(first.reporter)} ${shares(first.shareDelta)}` : ''}`
        : `${person(first.reporter)}${first.reporterType ? ' ' + clean(String(first.reporterType).split('·')[0]) : ''} 보유주식 ${first.shareDeltaText || (Number.isFinite(first.shareDelta) ? shares(first.shareDelta) : '변동')}`.trim();
    } else if (g.type === '지분보고') {
      const d0 = details.get(first.receiptNo) || {}, who0 = person(first.reporter || d0['보고자']), b0 = d0['직전지분율'], a0 = d0['이번지분율'];
      summary = n > 1 ? `5% 이상 주주 ${n}건이 지분 변동을 보고했어요` : `${who0 || '대주주'} 5% 지분 보고${b0 !== undefined && a0 !== undefined && b0 !== '' && a0 !== '' ? ` · ${b0}% → ${a0}%` : ''}`;
    } else {
      summary = n > 1 ? `${g.type === '기타' ? '기타' : g.type} 공시 ${n}건 · ${plainTitle(first.title || first.reason)} 등` : plainTitle(first.title || first.reason);
    }
    return {date: g.date, type: g.type, color: TREND_TYPES[g.type].color, summary, lines, count: n, url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${first.receiptNo}`, r: computeReaction(prices, g.date)};
  });
}

// 뉴스를 날짜별로 묶는다. 공시 이벤트에는 같은 날과 다음 날 뉴스를 붙인다(장 마감 후 공시는 다음 날 기사로 나오는 경우가 많아서).
export function newsByDay(news) {
  const days = new Map();
  for (const n of news) {
    const day = new Date(Date.parse(n.date) + 9 * 3600000).toISOString().slice(0, 10); // KST 날짜
    if (!days.has(day)) days.set(day, []);
    days.get(day).push({title: n.title, url: n.url, publisher: n.publisher});
  }
  for (const list of days.values()) list.splice(NEWS_PER_DAY);
  return days;
}
const nextDay = d => new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);

// 날짜 기준 차트 좌표 (브라우저 쪽 stock-trend.mjs와 같은 계산). 가격이 10일 넘게 비면 그 구간은 점선으로.
const GAP_DAYS = 10, DAY = 86400000;
export function timePath(rows, days, {W = 1000, H = 300, PAD = 12} = {}) {
  const end = Date.parse(rows.at(-1)[0]), from = end - days * DAY;
  let start = rows.findIndex(r => Date.parse(r[0]) >= from);
  if (start < 0) start = 0;
  const c = rows.slice(start), t0 = Date.parse(c[0][0]), span = end - t0 || 1;
  const vals = c.map(r => r[1]), min = Math.min(...vals), max = Math.max(...vals);
  const X = k => ((Date.parse(c[k][0]) - t0) / span) * W, Y = v => H - PAD - ((v - min) / (max - min || 1)) * (H - PAD * 2);
  let solid = '', gaps = '', full = '';
  c.forEach((r, k) => {
    const pt = `${X(k).toFixed(1)} ${Y(r[1]).toFixed(1)}`;
    const gap = k > 0 && Date.parse(r[0]) - Date.parse(c[k - 1][0]) > GAP_DAYS * DAY;
    full += `${k ? 'L' : 'M'}${pt} `;
    solid += `${k && !gap ? 'L' : 'M'}${pt} `;
    if (gap) gaps += `M${X(k - 1).toFixed(1)} ${Y(c[k - 1][1]).toFixed(1)} L${pt} `;
  });
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => new Date(t0 + t * span + 9 * 3600000).toISOString().slice(0, 10));
  return {start, solid: solid.trim(), gaps: gaps.trim(), area: `${full.trim()} L${W} ${H} L0 ${H} Z`, min, max, X: k => X(k - start), Y, ticks};
}

// 차트 좌표 (예전 계산: 테스트 호환용)
export function trendGeometry(closes, pis, rangeDays) {
  const start = Math.max(0, closes.length - rangeDays), c = closes.slice(start), W = 1000, H = 300, PAD = 12;
  const min = Math.min(...c), max = Math.max(...c);
  const X = i => (i / (c.length - 1)) * W, Y = v => H - PAD - ((v - min) / (max - min || 1)) * (H - PAD * 2);
  const line = c.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
  const seen = new Map();
  const marks = pis.map(pi => {
    if (pi < start) return null;
    const i = pi - start, stack = seen.get(i) || 0;
    seen.set(i, stack + 1);
    return {left: (X(i) / 10).toFixed(2), top: ((Y(c[i]) / H) * 100).toFixed(2), stack};
  });
  return {line, marks, min, max};
}

export function trendSection(model, prices, {coverageFrom, details = new Map(), news = [], memos = [], moves = null} = {}) {
  if (prices.length < 30) return '';
  const events = trendEvents(model.rows, prices, {details});
  const yearFrom = Date.parse(prices.at(-1).date) - RANGES['1년'] * 86400000;
  const keep = prices.filter(p => Date.parse(p.date) >= yearFrom), offset = prices.length - keep.length;
  const piOf = d => { const r = computeReaction(prices, d); return r ? Math.min(r.baseIdx + 1, prices.length - 1) - offset : -1; };
  const days = newsByDay(news);
  // 공시 이벤트: 같은 날·다음 날 뉴스 붙이기
  const all = events.map(ev => {
    const related = [...(days.get(ev.date) || []), ...(days.get(nextDay(ev.date)) || [])].slice(0, 3);
    return {kind: 'disclosure', date: ev.date, type: ev.type, color: ev.color, summary: ev.summary, lines: ev.lines.slice(0, 6), more: Math.max(0, ev.lines.length - 6), url: ev.url, news: related, pre5: pct(ev.r?.pre5), d1: pct(ev.r?.d1), pi: piOf(ev.date)};
  });
  // 뉴스가 있는 날마다 차트에 뉴스 점 하나 (공시가 있는 날도 포함, 같은 날 점은 위로 쌓인다)
  for (const [day, list] of days) {
    if (!list.length || day < keep[0].date) continue;
    const r = computeReaction(prices, day);
    all.push({kind: 'news', date: day, type: '뉴스', color: NEWS_COLOR, summary: list[0].title, lines: [], more: 0, url: list[0].url, news: list.slice(0, NEWS_PER_DAY), pre5: pct(r?.pre5), d1: pct(r?.d1), pi: piOf(day)});
  }
  // 리앤노트 메모: 영구 보관, 원문 링크
  for (const m of memos) {
    if (m.date < keep[0].date) continue;
    const r = computeReaction(prices, m.date);
    all.push({kind: 'memo', date: m.date, type: '메모', color: MEMO_COLOR, summary: m.text, lines: [], more: 0, url: m.url, source: m.source, pre5: pct(r?.pre5), d1: pct(r?.d1), pi: piOf(m.date)});
  }
  // 공시·메모·뉴스가 없는데 크게 움직인 날
  const marked = new Set(all.map(x => x.date));
  for (let i = 1; i < keep.length; i++) {
    const d = keep[i].date, chg = dayChange(keep[i - 1], keep[i]);
    // 전날 공시(장 마감 후 공시 포함)·메모가 있는 날도 이미 설명된 날로 본다
    if (Math.abs(chg) < MOVE_THRESHOLD || marked.has(d) || all.some(x => x.date === keep[i - 1].date && x.kind !== 'news')) continue;
    const r = computeReaction(prices, d), why = explainMove(moves, model.code, d, chg);
    const lines = why ? [`타임라인 전체 종목 평균 ${pct(why.market)}`, ...(why.peers.length ? [`같이 움직이는 종목 평균 ${pct(why.peerAvg)} · ${why.peers.map(p => `${p.name} ${pct(p.r)}`).join(', ')}`] : [])] : [];
    all.push({kind: 'move', date: d, type: '급등락', color: MOVE_COLOR, summary: `주가 ${pct(chg)} · ${why ? why.label : '공시 없음'}`, why: why?.label || '', lines, more: 0, url: '', pre5: pct(r?.pre5), d1: pct(r?.d1), pi: piOf(d)});
  }
  all.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'news') - (b.kind === 'news'));
  const chart = timePath(keep.map(x => [x.date, x.close]), RANGES[DEFAULT_RANGE]);
  const last = prices.at(-1), prev = prices.at(-2), chg = prev ? dayChange(prev, last) : null;
  const ticks = chart.ticks.map(d => dot(d.slice(5)));
  const types = [...(all.some(x => x.kind === 'memo') ? ['메모'] : []), ...Object.keys(TREND_TYPES).filter(t => events.some(ev => ev.type === t)), ...(all.some(x => x.kind === 'news') ? ['뉴스'] : []), ...(all.some(x => x.kind === 'move') ? ['급등락'] : [])];
  const colorOf = t => ({'뉴스': NEWS_COLOR, '메모': MEMO_COLOR, '급등락': MOVE_COLOR}[t] || TREND_TYPES[t].color);
  const publicData = {name: model.name, prices: keep.map(x => [x.date, x.close]), ranges: RANGES, range: DEFAULT_RANGE, priority: PRIORITY, events: all};
  const rows = all.map((ev, j) => ({ev, j})).reverse().map(({ev, j}) => `<button type="button" class="trend-row" data-ev="${j}" data-type="${e(ev.type)}"><span class="trend-row__date">${dot(ev.date)}</span><span class="trend-row__kind" style="--ev:${ev.color}">${e(ev.type)}</span><span class="trend-row__title"><i class="trend-dot" style="--ev:${ev.color}"></i><span>${e(ev.summary)}</span></span><span class="trend-row__d1 ${tone(Number.parseFloat(ev.d1) / 100)}">${e(ev.d1)}</span></button>`).join('\n');
  return `<section class="trend" id="trend" data-stock="${e(model.code)}" aria-labelledby="trend-title">
<div class="trend__head"><div><p class="trend__eyebrow">${e(model.code)} · CHART TIMELINE</p><h2 class="trend__title" id="trend-title">${stockBadge(model.code, model.name)}${e(model.name)} 차트 타임라인</h2><p class="trend__lede">차트의 점은 공시·메모·뉴스가 있었거나 주가가 크게 움직인 날이에요. 숫자는 그날 이벤트 수, 누르면 내용을 볼 수 있어요.</p></div>
<div class="trend__price"><strong>${won(last.close)}</strong><span class="${tone(chg)}">${pct(chg)}</span><small>${dot(last.date)} 종가 기준</small></div></div>
<div class="trend__filters" role="group" aria-label="이벤트 종류">${types.map(t => `<button type="button" class="trend-chip" data-filter="${e(t)}" aria-pressed="true"><i class="trend-dot" style="--ev:${colorOf(t)}"></i>${e(t)}</button>`).join('')}<div class="trend-range">${Object.keys(RANGES).map(r => `<button type="button" data-range="${r}" aria-pressed="${r === DEFAULT_RANGE}">${r}</button>`).join('')}</div></div>
<div class="trend-chart"><div class="trend-chart__plot"><svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true"><g class="trend-chart__grid"><line x1="0" y1="0" x2="1000" y2="0"/><line x1="0" y1="100" x2="1000" y2="100"/><line x1="0" y1="200" x2="1000" y2="200"/><line x1="0" y1="300" x2="1000" y2="300"/></g><path class="trend-chart__area" d="${chart.area}"/><path class="trend-chart__line" d="${chart.solid}"/><path class="trend-chart__gap" d="${chart.gaps}"/><line class="trend-chart__guide" x1="0" y1="0" x2="0" y2="300"/></svg>
<div class="trend-marks"></div>
<div class="trend-tip" role="tooltip" hidden></div></div>
<div class="trend-chart__y" aria-hidden="true"><span>${won(chart.max)}</span><span>${won((chart.max + chart.min) / 2)}</span><span>${won(chart.min)}</span></div>
<div class="trend-chart__x" aria-hidden="true">${ticks.map(t => `<span>${t}</span>`).join('')}</div></div>
<article class="trend-detail" aria-live="polite"></article>
<div class="trend-list"><div class="trend-list__head"><h3>그날 무슨 일이 있었나</h3><span>공시 ${events.length}건${all.some(x => x.kind === 'memo') ? ` · 메모 ${all.filter(x => x.kind === 'memo').length}건` : ''}${all.some(x => x.kind === 'news') ? ` · 뉴스 ${all.filter(x => x.kind === 'news').length}일` : ''}${coverageFrom ? ` · 공시 ${dot(iso(coverageFrom))}부터 수집` : ''}</span></div>
<div class="trend-row trend-row--head" aria-hidden="true"><span>날짜</span><span>구분</span><span>내용</span><span>다음 날 주가</span></div>
<div class="trend-list__rows">${rows}</div>
</div>
<p class="trend__notice">차트의 점선은 가격 데이터가 비어 있는 기간입니다. 주가 변화는 공시·뉴스 전후의 과거 관찰값이며 원인이나 향후 주가를 뜻하지 않습니다. 뉴스는 최근 21일치의 제목과 원문 링크만 보여주며 저작권은 각 언론사에 있습니다. 그보다 오래된 날은 네이버 뉴스 검색으로 연결합니다. 메모는 리앤노트가 직접 정리한 내용입니다. 투자 권유가 아닙니다.</p>
<script type="application/json" id="trend-data">${JSON.stringify(publicData).replace(/</g, '\\u003c')}</script>
</section>`;
}

// ---------- 뉴스 수집 (빌드 때 실행) ----------
const plain = v => String(v || '').replace(/<[^>]*>/g, '').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&').trim();
const PUBLISHERS = {'yna.co.kr': '연합뉴스', 'hankyung.com': '한국경제', 'mk.co.kr': '매일경제', 'chosun.com': '조선일보', 'joongang.co.kr': '중앙일보', 'donga.com': '동아일보', 'sedaily.com': '서울경제', 'edaily.co.kr': '이데일리', 'mt.co.kr': '머니투데이', 'news1.kr': '뉴스1', 'newsis.com': '뉴시스', 'hani.co.kr': '한겨레', 'khan.co.kr': '경향신문', 'etnews.com': '전자신문', 'zdnet.co.kr': '지디넷코리아', 'fnnews.com': '파이낸셜뉴스', 'asiae.co.kr': '아시아경제', 'heraldcorp.com': '헤럴드경제', 'biz.chosun.com': '조선비즈', 'inews24.com': '아이뉴스24', 'thebell.co.kr': '더벨', 'bloter.net': '블로터', 'ddaily.co.kr': '디지털데일리', 'yonhapnewstv.co.kr': '연합뉴스TV', 'sbs.co.kr': 'SBS', 'kbs.co.kr': 'KBS', 'imbc.com': 'MBC', 'jtbc.co.kr': 'JTBC', 'ytn.co.kr': 'YTN', 'nocutnews.co.kr': '노컷뉴스', 'segye.com': '세계일보', 'kmib.co.kr': '국민일보', 'seoul.co.kr': '서울신문', 'munhwa.com': '문화일보', 'hankookilbo.com': '한국일보', 'ajunews.com': '아주경제', 'businesspost.co.kr': '비즈니스포스트', 'newspim.com': '뉴스핌', 'dt.co.kr': '디지털타임스', 'etoday.co.kr': '이투데이'};
export const publisherName = host => { const h = host.replace(/^www\./, '').replace(/^m\./, ''); const k = Object.keys(PUBLISHERS).find(d => h === d || h.endsWith('.' + d)); return k ? PUBLISHERS[k] : h; };

export function mergeNews(previous, fresh, name, now = Date.now()) {
  const cutoff = now - NEWS_KEEP_DAYS * 86400000, byUrl = new Map();
  for (const n of [...previous, ...fresh]) {
    const t = Date.parse(n.date);
    if (!n?.url || !/^https?:\/\//i.test(n.url) || !Number.isFinite(t) || t < cutoff || t > now + 86400000 || !String(n.title || '').includes(name)) continue;
    if (!byUrl.has(n.url)) byUrl.set(n.url, {title: n.title, url: n.url, date: new Date(t).toISOString(), publisher: n.publisher});
  }
  // 같은 날 거의 같은 제목(통신사 받아쓰기)은 하나만 남긴다
  const seen = new Set();
  return [...byUrl.values()].sort((a, b) => b.date.localeCompare(a.date)).filter(n => {
    const key = n.date.slice(0, 10) + '|' + n.title.replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 18);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function naverNews(query, {sort = 'date', start = 1, display = 100, env, request}) {
  const r = await request(`https://naverapihub.apigw.ntruss.com/search/v1/news?query=${encodeURIComponent(query)}&display=${display}&start=${start}&sort=${sort}&format=json`, {
    headers: {'X-NCP-APIGW-API-KEY-ID': env.NAVER_CLIENT_ID, 'X-NCP-APIGW-API-KEY': env.NAVER_CLIENT_SECRET}, signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) throw Error('naver news ' + r.status);
  const data = await r.json();
  return (data.items || []).flatMap(item => {
    const url = item.originallink || item.link, t = Date.parse(item.pubDate);
    if (!/^https?:\/\//i.test(url || '') || !Number.isFinite(t)) return [];
    return [{title: plain(item.title), url, date: new Date(t).toISOString(), publisher: publisherName(new URL(url).hostname)}];
  });
}

// 뉴스가 없는 지난 날짜를 채우기 위한 검색어: 큰 지분 변동의 주인공, 5% 보고자, 실적·자사주 같은 주제
export function backfillQueries(dir, code, name, limit = 24) {
  const rows = [], out = [], seen = new Set();
  const folder = path.join(dir, 'data/blog-disclosures');
  if (fs.existsSync(folder)) for (const f of fs.readdirSync(folder).filter(n => /^\d{8}\.json$/.test(n))) { try { rows.push(...JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')).filter(r => r.code === code)); } catch {} }
  const corp = path.join(dir, 'data/corp', code + '.json');
  if (fs.existsSync(corp)) { try { rows.push(...(JSON.parse(fs.readFileSync(corp, 'utf8')).disclosures || [])); } catch {} }
  const add = (term, d) => { const key = term + d; if (!term || seen.has(key) || out.length >= limit) return; seen.add(key); out.push({query: `"${name}" ${term}`, date: iso(d)}); };
  rows.filter(r => Number.isFinite(r.shareDelta)).sort((a, b) => Math.abs(b.shareDelta) - Math.abs(a.shareDelta)).slice(0, 5).forEach(r => { add(person(r.reporter), r.date); add(person(r.reporter) + ' 지분', r.date); add(person(r.reporter) + ' 매입', r.date); });
  // 1년치 공시 목록(있으면)
  const hist = path.join(dir, 'data/trend-history', code + '.json');
  if (fs.existsSync(hist)) { try { rows.push(...(JSON.parse(fs.readFileSync(hist, 'utf8')).rows || [])); } catch {} }
  // 1년 중 하루에 크게 움직인 날(±7% 이상, 큰 순서로 6일)
  const px = readPrices(dir, code);
  px.slice(1).map((p, i) => ({date: p.date.replace(/-/g, ''), chg: dayChange(px[i], p), gap: Date.parse(p.date) - Date.parse(px[i].date)}))
    .filter(x => x.gap <= 7 * 86400000 && Math.abs(x.chg) >= 0.07).sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg)).slice(0, 6)
    .forEach(x => add(x.chg > 0 ? '급등' : '급락', x.date));
  rows.filter(r => /대량보유|5%/.test(r.title || r.category || '')).forEach(r => add(person(r.reporter), r.date));
  const topics = [[/잠정\)?실적|분기보고서|매출액또는손익/, '실적'], [/자기주식|소각/, '자사주'], [/배당/, '배당'], [/공급계약/, '수주'], [/최대주주/, '최대주주'], [/기업설명회/, 'IR']];
  rows.forEach(r => { const t = String(r.title || '').replace(/\s/g, ''); const hit = topics.find(([re]) => re.test(t)); if (hit) add(hit[1], r.date); });
  return out;
}

// 이전에 발행된 뉴스 파일(사이트에 올라가 있는 것)에 새 뉴스를 더해 data/news/<code>.json으로 쓴다.
export async function fetchTrendNews(dir, {codes = trendCodes(dir), env = process.env, request = fetch, names, concurrency = 6, backfillBudget = 0} = {}) {
  const index = path.join(dir, 'data/stock-index.json');
  const nameOf = names || (fs.existsSync(index) ? Object.fromEntries(JSON.parse(fs.readFileSync(index, 'utf8')).map(s => [s.code, s.name])) : {});
  const out = {};
  let budget = backfillBudget;
  const work = async code => {
    const corp = path.join(dir, 'data/corp', code + '.json');
    const name = nameOf[code] || (fs.existsSync(corp) ? JSON.parse(fs.readFileSync(corp, 'utf8')).name : null);
    if (!name) return;
    let previous = [], tried = new Set(), calls = 0, lastFetched = 0;
    try { const r = await request(`${ORIGIN}/data/news/${code}.json`, {signal: AbortSignal.timeout(15000)}); if (r.ok) { const j = await r.json(); previous = j.items || []; tried = new Set(j.tried || []); lastFetched = Date.parse(j.fetchedAt || '') || 0; } } catch {}
    let fresh = [], status = 'unconfigured';
    const recent = previous.length && Date.now() - lastFetched < NEWS_REFRESH_HOURS * 3600000;
    if (recent) status = 'recent';
    else if (env.NAVER_CLIENT_ID && env.NAVER_CLIENT_SECRET) {
      try {
        const q = `"${name}"`;
        // 호출 최소화: 최신 1페이지만 받고, 지난번 수집분과 이어지지 않을 때만 다음 페이지를 더 받는다
        const newestKept = previous.reduce((m, n) => (n.date > m ? n.date : m), '');
        for (const start of [1, 101, 201]) {
          const page = await naverNews(q, {sort: 'date', start, env, request});
          fresh.push(...page);
          calls++;
          const oldest = page.reduce((m, n) => (n.date < m ? n.date : m), '9999');
          if (!page.length || !newestKept || oldest <= newestKept) break; // 처음이거나 이어지면 1페이지로 끝
        }
        // 처음 수집할 때만 관련도순 1회
        if (!previous.length) { fresh.push(...await naverNews(q, {sort: 'sim', env, request})); calls++; }
        // 지난 공시 주변 기사: 이미 뉴스가 있는 날짜이거나 전에 찾아본 검색어는 다시 검색하지 않는다
        const covered = new Set(previous.map(n => new Date(Date.parse(n.date) + 9 * 3600000).toISOString().slice(0, 10)));
        for (const {query, date} of backfillQueries(dir, code, name)) {
          if (covered.has(date) || tried.has(query + '|' + date)) continue;
          if (budget <= 0) break; // 빌드당 지난 기사 검색 총량 제한 (다음 빌드에서 이어서)
          budget--;
          tried.add(query + '|' + date);
          const near = (await naverNews(query, {sort: 'sim', display: 50, env, request})).filter(x => Math.abs(Date.parse(x.date) - Date.parse(date + 'T00:00:00+09:00')) <= 3 * 86400000);
          fresh.push(...near);
          calls++;
        }
        status = 'ready';
      } catch { status = 'unavailable'; }
    }
    const items = mergeNews(previous, fresh, name);
    fs.mkdirSync(path.join(dir, 'data/news'), {recursive: true});
    fs.writeFileSync(path.join(dir, 'data/news', code + '.json'), JSON.stringify({code, name, updatedAt: new Date().toISOString(), fetchedAt: status === 'ready' ? new Date().toISOString() : (lastFetched ? new Date(lastFetched).toISOString() : null), items, tried: [...tried].slice(-300)}));
    out[code] = {status, calls, previous: previous.length, fresh: fresh.length, kept: items.length};
  };
  const queue = [...codes];
  await Promise.all(Array.from({length: Math.max(1, concurrency)}, async () => { while (queue.length) await work(queue.shift()); }));
  const all = Object.values(out);
  return {stocks: all.length, calls: all.reduce((n, x) => n + x.calls, 0), ready: all.filter(x => x.status === 'ready').length, recent: all.filter(x => x.status === 'recent').length, kept: all.reduce((n, x) => n + x.kept, 0), samsung: out['005930']};
}


// 종목 배지: 공식 로고 대신 종목명 첫 글자 + 종목코드로 정해지는 차분한 색 (로고 이미지 저작권·출처 문제 없이 목록을 구분)
const BADGE_COLORS = ['#3B5BDB', '#0B7285', '#2B8A3E', '#5F3DC4', '#C2255C', '#E8590C', '#1864AB', '#087F5B', '#862E9C', '#A61E4D', '#5C7CFA', '#495057'];
export function badgeInitial(name) {
  const t = String(name || '').replace(/^\(주\)|\(주\)$|주식회사/g, '').trim();
  const m = t.match(/^[A-Za-z]+/);
  return m ? m[0].slice(0, 2).toUpperCase() : t.slice(0, 1);
}
// 회사 로고(/logos/종목코드.svg)가 있으면 로고, 없으면 첫 글자 배지. useLogos(dir)로 빌드 폴더의 로고 목록을 읽는다
let LOGOS = null;
export function useLogos(dir) {
  const folder = path.join(dir, 'logos');
  LOGOS = fs.existsSync(folder) ? new Set(fs.readdirSync(folder).filter(f => /^[0-9A-Z]{6}\.svg$/.test(f)).map(f => f.slice(0, 6))) : new Set();
  return LOGOS.size;
}
export function stockBadge(code, name, cls = 'stock-badge') {
  const k = [...String(code)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % BADGE_COLORS.length;
  if (LOGOS?.has(String(code))) return `<span class="${cls} has-logo" aria-hidden="true"><img src="/logos/${e(code)}.svg" width="40" height="40" alt="" loading="lazy"></span>`;
  return `<span class="${cls}" style="--badge:${BADGE_COLORS[k]}" aria-hidden="true">${e(badgeInitial(name))}</span>`;
}

// /stocks/ 차트 타임라인 첫 화면: 시장별, 시가총액 순 (고정 목록이 없으면 거래대금 순)
export function stocksIndexBody(cards) {
  const group = mk => cards.filter(c => c.market === mk).sort((a, b) => (a.rank || 999) - (b.rank || 999));
  const list = items => `<ul class="stocks-list">${items.map(c => `<li><a href="/stock/${e(c.code)}/#trend">${stockBadge(c.code, c.name)}<span class="stocks-list__name"><strong>${e(c.name)}</strong><small>${e(c.code)}</small></span><span class="stocks-list__price">${won(c.close)} <em class="${tone(c.chg)}">${pct(c.chg)}</em></span><span class="stocks-list__event">${c.latest ? `<i class="trend-dot" style="--ev:${c.latest.color}"></i>${dot(c.latest.date)} · ${e(c.latest.summary)}` : '최근 공시 없음'}</span></a></li>`).join('')}</ul>`;
  const kospi = group('KOSPI'), kosdaq = group('KOSDAQ');
  return `<header class="stock-heading"><p>CHART TIMELINE</p><h1>차트 타임라인</h1><p>주가 차트 위에 공시와 뉴스를 올려, 그날 무슨 일이 있었는지 종목별로 봅니다. 코스피·코스닥 주요 ${cards.length}종목.</p></header>
<form class="stocks-search" action="/search/" method="get" role="search"><label for="stocks-q">종목명 · 종목코드</label><div><input id="stocks-q" name="q" type="search" required maxlength="40" autocomplete="off" placeholder="예: 삼성전자, 005930"><button type="submit">검색</button></div></form>
<nav class="stocks-tabs" aria-label="시장"><a href="#kospi">코스피 ${kospi.length}</a><a href="#kosdaq">코스닥 ${kosdaq.length}</a></nav>
<section id="kospi" aria-labelledby="kospi-title"><h2 id="kospi-title">코스피 ${kospi.length}종목</h2>${list(kospi)}</section>
<section id="kosdaq" aria-labelledby="kosdaq-title"><h2 id="kosdaq-title">코스닥 ${kosdaq.length}종목</h2>${list(kosdaq)}</section>
<p class="stocks-note">시장별 시가총액 상위 종목과 거래대금 상위 종목을 함께 담았고, 시가총액 순으로 정렬했습니다. 공식 지수 구성과 다를 수 있으며 우선주·스팩은 제외했습니다. 투자 권유가 아닙니다.</p>`;
}

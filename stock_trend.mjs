// 주가동향: 종목 페이지 맨 위에 "가격 차트 + 공시 이벤트 + 이벤트 전후 주가 변화" 섹션을 만든다.
// 입력은 이미 사이트가 갖고 있는 파일만 쓴다.
//   가격: data/prices/<code>.js  (window.__PRICE_CHUNKS__['<code>'] = [{date, open, high, low, close, volume}])
//   공시: stock_pages.mjs의 stockModel 행 (title, date=YYYYMMDD, receiptNo)
// 유료 구간(D+5, D+20)은 계산은 하되 공개 HTML에는 넣지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import {escapeHtml as e} from './renewal_search.mjs';

// 처음에는 삼성전자만. 넓힐 때 이 목록에 종목코드를 추가한다.
export const TREND_CODES = ['005930'];
export const RANGES = {'3개월': 63, '1년': 250}; // 무료 구간(거래일). 3년은 멤버십
const DEFAULT_RANGE = '3개월';

export const TREND_TYPES = {
  '지분보고': {color: '#E8430A', test: t => /대량보유|5%/.test(t)},
  '임원보고': {color: '#1D4ED8', test: t => /임원|주요주주특정증권/.test(t)},
  '수주': {color: '#0F766E', test: t => /단일판매|공급계약/.test(t)},
  '투자판단': {color: '#7C3AED', test: t => /투자판단/.test(t)},
  '실적': {color: '#111418', test: t => /잠정\)?실적|매출액또는손익|분기보고서|반기보고서|사업보고서/.test(t)},
  '주식·지배구조': {color: '#B45309', test: t => /자기주식|소각|유상증자|무상증자|전환사채|신주인수권|최대주주|소유주식변동/.test(t)},
  '기타': {color: '#9AA0A8', test: () => true}
};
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

// 기준가 = 이벤트 날짜 "이전" 마지막 거래일 종가
// 이벤트 전 5일 = 기준가 / 5거래일 전 종가 - 1, 다음 날 = 이벤트 당일(또는 다음 첫 거래일) 종가 / 기준가 - 1
export function computeReaction(prices, isoDate) {
  const after = prices.findIndex(p => p.date >= isoDate);
  const baseIdx = (after === -1 ? prices.length : after) - 1;
  if (baseIdx < 0) return null;
  const base = prices[baseIdx].close;
  const at = k => (prices[baseIdx + k] ? prices[baseIdx + k].close / base - 1 : null);
  return {baseIdx, pre5: baseIdx >= 5 ? base / prices[baseIdx - 5].close - 1 : null, d1: at(1), d5: at(5), d20: at(20)};
}

const iso = d => d.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
const dot = d => d.replaceAll('-', '.');
const pct = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%');
const won = v => Math.round(v).toLocaleString('ko-KR');
const tone = v => (Number.isFinite(v) ? (v > 0 ? 'is-up' : v < 0 ? 'is-down' : '') : '');

// 같은 날 같은 유형은 1건으로 묶는다 (대형주는 임원보고가 하루 수십 건)
export function trendEvents(rows, prices) {
  const groups = new Map();
  for (const r of rows) {
    if (r.historyOnly || !r.title || !/^\d{8}$/.test(r.date)) continue;
    const type = trendType(r.title), key = r.date + '|' + type;
    if (!groups.has(key)) groups.set(key, {date: iso(r.date), type, items: []});
    groups.get(key).items.push(r);
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date)).map(g => {
    const first = g.items[0], n = g.items.length;
    const title = n > 1 ? `${g.type === '기타' ? '기타 공시' : g.type} ${n}건` : String(first.title).replace(/\s+/g, ' ').trim();
    const note = n > 1 ? g.items.slice(0, 3).map(r => String(r.reporter || r.title).trim()).join(' · ') + (n > 3 ? ` 외 ${n - 3}건` : '') : (first.reporter ? `제출인 ${first.reporter}` : '');
    return {date: g.date, type: g.type, color: TREND_TYPES[g.type].color, title, note, count: n, url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${first.receiptNo}`, r: computeReaction(prices, g.date)};
  });
}

// 차트 좌표: closes(최근 1년)와 이벤트 위치(pi)로 선택 구간(rangeDays)의 선과 점 위치를 계산. 브라우저 쪽 stock-trend.mjs와 같은 계산.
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

export function trendSection(model, prices, {coverageFrom} = {}) {
  if (prices.length < 30) return '';
  const events = trendEvents(model.rows, prices);
  const keep = prices.slice(-RANGES['1년']), offset = prices.length - keep.length;
  const plotted = events.map((ev, j) => ({ev, j, pi: ev.r ? Math.min(ev.r.baseIdx + 1, prices.length - 1) - offset : -1}));
  const chart = trendGeometry(keep.map(x => x.close), plotted.map(x => x.pi), RANGES[DEFAULT_RANGE]);
  const last = prices.at(-1), prev = prices.at(-2), chg = prev ? last.close / prev.close - 1 : null;
  const startIdx = keep.length - Math.min(RANGES[DEFAULT_RANGE], keep.length);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => dot(keep[startIdx + Math.round(t * (keep.length - 1 - startIdx))].date.slice(5)));
  const types = Object.keys(TREND_TYPES).filter(t => events.some(ev => ev.type === t));
  // 공개 데이터: 이벤트 전 5일·다음 날까지만 (D+5, D+20 제외)
  const publicData = {prices: keep.map(x => [x.date, x.close]), ranges: RANGES, range: DEFAULT_RANGE, events: events.map((ev, j) => ({date: ev.date, type: ev.type, color: ev.color, title: ev.title, note: ev.note, url: ev.url, pi: plotted[j].pi, pre5: pct(ev.r?.pre5), d1: pct(ev.r?.d1)}))};
  return `<section class="trend" id="trend" data-stock="${e(model.code)}" aria-labelledby="trend-title">
<div class="trend__head"><div><p class="trend__eyebrow">${e(model.code)} · PRICE &amp; EVENTS</p><h2 class="trend__title" id="trend-title">${e(model.name)} 주가동향</h2></div>
<div class="trend__price"><strong>${won(last.close)}</strong><span class="${tone(chg)}">${pct(chg)}</span><small>${dot(last.date)} 종가 기준</small></div></div>
<div class="trend__filters" role="group" aria-label="공시 유형">${types.map(t => `<button type="button" class="trend-chip" data-filter="${e(t)}" aria-pressed="true"><i class="trend-dot" style="--ev:${TREND_TYPES[t].color}"></i>${e(t)}</button>`).join('')}<div class="trend-range">${Object.keys(RANGES).map(r => `<button type="button" data-range="${r}" aria-pressed="${r === DEFAULT_RANGE}">${r}</button>`).join('')}<button type="button" class="is-locked" disabled>3년</button></div></div>
<div class="trend-chart"><div class="trend-chart__plot"><svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true"><g class="trend-chart__grid"><line x1="0" y1="0" x2="1000" y2="0"/><line x1="0" y1="100" x2="1000" y2="100"/><line x1="0" y1="200" x2="1000" y2="200"/><line x1="0" y1="300" x2="1000" y2="300"/></g><path class="trend-chart__area" d="${chart.line} L1000 300 L0 300 Z"/><path class="trend-chart__line" d="${chart.line}"/><line class="trend-chart__guide" x1="0" y1="0" x2="0" y2="300"/></svg>
${plotted.filter(x => x.pi >= 0).map(({ev, j}) => { const m = chart.marks[j]; return `<button type="button" class="trend-mark" style="--ev:${ev.color};--stack:${m ? m.stack : 0};left:${m ? m.left : 0}%;top:${m ? m.top : 0}%" data-ev="${j}" data-type="${e(ev.type)}" aria-label="${e(dot(ev.date) + ' ' + ev.title)}"${m ? '' : ' hidden'}></button>`; }).join('')}
<div class="trend-tip" role="tooltip" hidden></div></div>
<div class="trend-chart__y" aria-hidden="true"><span>${won(chart.max)}</span><span>${won((chart.max + chart.min) / 2)}</span><span>${won(chart.min)}</span></div>
<div class="trend-chart__x" aria-hidden="true">${ticks.map(t => `<span>${t}</span>`).join('')}</div></div>
<article class="trend-detail" aria-live="polite"></article>
<div class="trend-list"><div class="trend-list__head"><h3>공시 타임라인</h3><span>${events.length}건${coverageFrom ? ` · ${dot(iso(coverageFrom))}부터 수집` : ''}</span></div>
<div class="trend-row trend-row--head" aria-hidden="true"><span>날짜</span><span>유형</span><span>내용</span><span>다음 날</span></div>
${events.map((ev, j) => ({ev, j})).reverse().map(({ev, j}) => `<button type="button" class="trend-row" data-ev="${j}" data-type="${e(ev.type)}"><span class="trend-row__date">${dot(ev.date)}</span><span class="trend-row__kind" style="--ev:${ev.color}">${e(ev.type)}</span><span class="trend-row__title"><i class="trend-dot" style="--ev:${ev.color}"></i>${e(ev.title)}</span><span class="trend-row__d1 ${tone(ev.r?.d1)}">${pct(ev.r?.d1)}</span></button>`).join('\n')}
</div>
<p class="trend__notice">주가 변화는 공시 전후의 과거 관찰값이며 원인이나 향후 주가를 뜻하지 않습니다. 같은 날 여러 공시가 있으면 함께 반영된 값입니다. 투자 권유가 아닙니다.</p>
<script type="application/json" id="trend-data">${JSON.stringify(publicData).replace(/</g, '\\u003c')}</script>
</section>`;
}

// /stocks/ 주가동향 첫 화면
export function stocksIndexBody(cards) {
  return `<header class="stock-heading"><p>PRICE &amp; EVENTS</p><h1>주가동향</h1><p>주가 차트 위에 DART 공시를 올려, 공시 전후 주가가 어떻게 움직였는지 종목별로 봅니다.</p></header>
<form class="stocks-search" action="/search/" method="get" role="search"><label for="stocks-q">종목명 · 종목코드</label><div><input id="stocks-q" name="q" type="search" required maxlength="40" autocomplete="off" placeholder="예: 삼성전자, 005930"><button type="submit">검색</button></div></form>
<section aria-labelledby="stocks-list-title"><h2 id="stocks-list-title">주가동향을 볼 수 있는 종목</h2><ul class="stocks-cards">${cards.map(c => `<li><a href="/stock/${e(c.code)}/#trend"><span class="stocks-cards__code">${e(c.code)}</span><strong>${e(c.name)}</strong><span class="stocks-cards__price">${won(c.close)} <em class="${tone(c.chg)}">${pct(c.chg)}</em></span><small>${c.latest ? `${dot(c.latest.date)} · ${e(c.latest.title)}` : '최근 공시 없음'}</small></a></li>`).join('')}</ul></section>
<p>종목은 계속 추가됩니다. 투자 권유가 아닙니다.</p>`;
}

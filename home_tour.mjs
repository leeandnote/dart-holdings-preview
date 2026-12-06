// 메인 첫 화면 아래 "사이트 둘러보기": 실제 수집 데이터로 사이트 화면을 재현해 단계별로 자동 전환한다 (Dealroom 메인의 플랫폼 투어 방식).
// 영상 파일이 아니라 빌드 때 최신 데이터로 다시 그리는 HTML이라 가볍고 항상 최신이다.
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {escapeHtml as e} from './renewal_search.mjs';
import {trendUniverse, stockBadge, useLogos, readPrices, trendEvents, loadTrendContext, computeReaction, PRIORITY, newsByDay, NEWS_COLOR, timePath} from './stock_trend.mjs';

export const TOUR_VERSION = '20261206e';
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const dot = d => String(d).replace(/^(\d{4})-?(\d{2})-?(\d{2})$/, '$1.$2.$3');
const num = v => Number(String(v ?? '').replace(/,/g, ''));
const eok = v => { const x = num(v) / 1e8; return x >= 10000 ? (x / 10000).toFixed(1).replace(/\.0$/, '') + '조' : Math.round(x).toLocaleString('ko-KR') + '억'; };
const signed = (v, unit = '') => (v > 0 ? '+' : '') + v.toLocaleString('ko-KR') + unit;
const person = s => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return /^[가-힣](\s[가-힣])+$/.test(t) ? t.replace(/\s/g, '') : t; };

function dailyRows(dir) {
  const folder = path.join(dir, 'data/blog-disclosures');
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(f => /^\d{8}\.json$/.test(f)).sort().slice(-10).flatMap(f => readJson(path.join(folder, f), []));
}
const latestDay = rows => rows.reduce((m, r) => (r.date > m ? r.date : m), '');

// 단계별 데이터: 있는 것만 단계로 만든다
export const TOUR_STOCKS = [['005930', '삼성전자'], ['000660', 'SK하이닉스']];
function trendStep(dir, code, name, daily) {
  const prices = readPrices(dir, code);
  if (prices.length <= 70) return null;
  const corp = readJson(path.join(dir, 'data/corp', code + '.json'), {});
  const byNo = new Map();
  for (const r of [...(corp.disclosures || []), ...daily.filter(r => r.code === code)]) { const prev = byNo.get(r.receiptNo); byNo.set(r.receiptNo, {...prev, ...r, title: prev?.title || r.title || r.reason}); }
  const ctx = loadTrendContext(dir, code);
  const events = trendEvents([...byNo.values()], prices, ctx);
  const g = timePath(prices.map(p => [p.date, p.close]), 92, {H: 160, PAD: 14});
  const keep = prices.slice(g.start), off = g.start;
  const X = i => g.X(i + g.start), Y = v => g.Y(v);
  // 날짜별로 묶어 점 하나 (색은 우선순위가 높은 유형)
  const days = new Map();
  const add = (date, type, color) => { const r = computeReaction(prices, date); if (!r) return; const i = Math.min(r.baseIdx + 1, prices.length - 1) - off; if (i < 0) return; if (!days.has(i)) days.set(i, []); days.get(i).push({type, color}); };
  events.forEach(ev => add(ev.date, ev.type, ev.color));
  for (const [day] of newsByDay(ctx.news)) add(day, '뉴스', NEWS_COLOR);
  const dots = [...days].map(([i, list]) => { list.sort((a, b) => PRIORITY.indexOf(a.type) - PRIORITY.indexOf(b.type)); return {x: (X(i) / 10).toFixed(2), y: ((Y(keep[i].close) / 160) * 100).toFixed(2), color: list[0].color, n: list.length}; });
  const recent = events.slice(-4).reverse();
  const last = prices.at(-1), chg = prices.length > 1 ? last.close / prices.at(-2).close - 1 : 0;
  return {key: 'trend', code, label: name, href: `/stock/${code}/#trend`, head: `${name} 차트 타임라인`, sub: `${Math.round(last.close).toLocaleString('ko-KR')}원 ${chg >= 0 ? '+' : ''}${(chg * 100).toFixed(1)}% · 최근 3개월 · 이벤트 ${days.size}일`, col: '그날 무슨 일이',
    title: '차트 위 어느 날, 무슨 공시와 뉴스가 있었나', desc: '주가 차트에 공시와 뉴스를 점으로 올려, 언제 무슨 일이 있었는지 한눈에 봐요.', spark: g.solid, sparkGaps: g.gaps, sparkArea: g.area, dots,
    rows: recent.map(ev => ({name: dot(ev.date), meta: '', value: ev.summary, tone: 0, wide: true}))};
}

export function tourSteps(dir) {
  const steps = [];
  // 1) 5% 지분보고
  const five = (readJson(path.join(dir, 'data/latest.json'), {}).rows || []).map(r => ({date: r['접수일'], name: r['종목명'], who: person(r['보고자']), before: num(r['직전지분율']), after: num(r['이번지분율'])})).filter(r => /^\d{8}$/.test(r.date) && Number.isFinite(r.after));
  const fiveDay = latestDay(five);
  if (fiveDay) {
    const day = five.filter(r => r.date === fiveDay).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
    steps.push({key: '5percent', label: '5% 지분보고', href: '/5percent', head: '5% 지분보고', sub: `${dot(fiveDay)} · ${day.length}건`, col: '지분율 변화',
      title: '누가 지분을 늘리고 줄였는지, 접수되는 대로', desc: '5% 이상 주주의 보고를 종목·보고자별로 모아 지분율 변화를 바로 비교해요.',
      rows: day.slice(0, 5).map(r => ({name: r.name, meta: r.who, value: `${r.before}% → ${r.after}%`, tone: Math.sign(r.after - r.before)}))});
  }
  // 2) 임원·주요주주
  const daily = dailyRows(dir);
  const exec = daily.filter(r => /임원|주요주주/.test(r.category || '') && Number.isFinite(r.shareDelta) && r.shareDelta !== 0);
  const execDay = latestDay(exec);
  if (execDay) {
    const day = exec.filter(r => r.date === execDay).sort((a, b) => Math.abs(b.shareDelta) - Math.abs(a.shareDelta));
    steps.push({key: 'executives', label: '임원·주요주주', href: '/executives', head: '임원·주요주주 보고', sub: `${dot(execDay)} · ${day.length}건`, col: '보유주식 변동',
      title: '내부자가 사고 판 주식 수', desc: '임원·주요주주의 보유주식 증감을 사람과 직위까지 그대로 보여줘요.',
      rows: day.slice(0, 5).map(r => ({name: r.name, meta: [person(r.reporter), String(r.reporterType || '').split('·')[0].trim()].filter(Boolean).join(' '), value: signed(r.shareDelta, '주'), tone: Math.sign(r.shareDelta)}))});
  }
  // 3) 대형 수주
  const signals = readJson(path.join(dir, 'data/disclosure_signals.json'), {}).rows || [];
  const contracts = signals.filter(r => /공급계약/.test(r['공시유형'] || '') && num(r['계약금액']) > 0);
  const cDay = latestDay(contracts.map(r => ({date: r['접수일']})));
  if (cDay) {
    const from = new Date(Date.parse(dot(cDay).replaceAll('.', '-') + 'T00:00:00Z') - 6 * 86400000).toISOString().slice(0, 10).replaceAll('-', '');
    const week = contracts.filter(r => r['접수일'] >= from).sort((a, b) => num(b['계약금액']) - num(a['계약금액']));
    steps.push({key: 'contracts', label: '대형 수주', href: '/contracts', head: '수주·공급계약', sub: `최근 7일 · ${week.length}건`, col: '계약금액 · 매출 대비',
      title: '큰 계약을 따낸 회사', desc: '단일판매·공급계약을 계약 규모 순으로, 최근 매출액 대비 비율과 함께 정리해요.',
      rows: week.slice(0, 5).map(r => ({name: r['종목명'], meta: String(r['계약상대방'] || '').trim() || String(r['계약내용'] || '').trim().slice(0, 18), value: `${eok(r['계약금액'])} · ${num(r['매출대비비율']) || '—'}%`, tone: 1}))});
  }
  // 4) 투자판단 (해당 날짜에 데이터가 있을 때만)
  const major = daily.filter(r => /투자판단/.test(r.category || ''));
  const mDay = latestDay(major);
  if (mDay) {
    const day = major.filter(r => r.date === mDay);
    steps.push({key: 'major-events', label: '투자판단', href: '/major-events', head: '투자판단 관련 주요경영사항', sub: `${dot(mDay)} · ${day.length}건`, col: '내용',
      title: '주가에 영향을 줄 경영 사항', desc: '임상·기술이전·대규모 투자 같은 투자판단 공시를 한곳에 모았어요.',
      rows: day.slice(0, 5).map(r => ({name: r.name, meta: person(r.reporter), value: String(r.reason || '').trim().slice(0, 16), tone: 0}))});
  }
  // 차트 타임라인: 종목별 슬라이드(삼성전자 → SK하이닉스). 차트 위 어느 날 공시·뉴스가 있었는지가 핵심이라 맨 앞에 둔다
  const trendSlides = TOUR_STOCKS.map(([code, name]) => trendStep(dir, code, name, daily)).filter(Boolean);
  steps.unshift(...trendSlides);
  return steps;
}

// 메인 첫 화면: 사이트 전체(차트 타임라인·공시 4종·일정·블로그)로 들어가는 입구. 검색 + 실제 숫자 + 바로가기
export const HERO_LINKS = [['/stocks/', '차트 타임라인'], ['/5percent', '5% 지분보고'], ['/executives', '임원·주요주주'], ['/contracts', '대형수주'], ['/major-events', '투자판단'], ['/calendar', '주요일정'], ['/blog/', '블로그']];

// 출처·인프라 한 줄: 제휴가 아니라 '이 데이터로, 이 위에서 만든다'는 사실만. 공식 로고 이미지 대신 글자로
const SOURCE = (href, html, cls = '') => `<a class="home-sources__item${cls}" href="${href}" target="_blank" rel="noopener noreferrer nofollow">${html}</a>`;
const SOURCES_HTML = `<div class="home-sources" aria-label="데이터 출처와 인프라"><span class="home-sources__label">DATA FROM</span>${SOURCE('https://dart.fss.or.kr', '<small>금융감독원</small> DART', ' is-dart')}${SOURCE('https://opendart.fss.or.kr', 'Open<b>DART</b>')}${SOURCE('https://www.naver.com', 'NAVER <small>뉴스</small>', ' is-naver')}${SOURCE('https://finance.yahoo.com', 'yahoo<b>!</b> finance', ' is-yahoo')}<i aria-hidden="true"></i><span class="home-sources__label">BUILT ON</span>${SOURCE('https://www.cloudflare.com', 'Cloudflare', ' is-cf')}${SOURCE('https://github.com', 'GitHub', ' is-gh')}${SOURCE('https://www.gabia.com', 'gabia', ' is-gabia')}</div>`;
const kstStamp = d => { const k = new Date(d.getTime() + 9 * 3600000).toISOString(); return `${k.slice(0, 10).replace(/-/g, '.')} ${k.slice(11, 16)}`; };
export function heroHtml({stocks = [], disclosures = 0, news = 0, updatedAt = null, closeDate = ''}) {
  const n = v => Number(v).toLocaleString('ko-KR');
  const stats = [stocks.length ? `<span><b>${n(stocks.length)}</b>종목</span>` : '', disclosures ? `<span data-stat="disclosures" data-count="${disclosures}"><b>${n(disclosures)}</b>건 공시</span>` : '', news ? `<span><b>${n(news)}</b>건 뉴스</span>` : '', (updatedAt ? `<span class="home-hero__updated"><i aria-hidden="true"></i>최종 업데이트 <time datetime="${updatedAt.toISOString()}">${kstStamp(updatedAt)}</time>${closeDate ? ` · 주가 ${closeDate.slice(5).replace('-', '.')} 종가 기준` : ''}</span>` : '<span>매일 업데이트</span>')].filter(Boolean).join('<i aria-hidden="true">·</i>');
  return `<p class="home-hero__slogan">DISCLOSURES &amp; NEWS, ON ONE CHART</p>
<h1 class="home-hero__title">종목에 무슨 일이 있었는지,<br><u>차트 위에서</u> 한눈에</h1>
<p class="home-hero__sub">DART 공시와 그날의 뉴스를 코스피·코스닥 주요 종목의 주가 차트 위에 날짜별로 올렸습니다.<br>지분 변동부터 수주, 실적, 임원 매매까지 어느 날 무슨 일이 있었는지 한 화면에서 확인하세요.</p>
<form class="home-hero__search" action="/search/" method="get" role="search"><label class="home-hero__sr" for="home-hero-q">종목명 또는 종목코드</label><input id="home-hero-q" name="q" type="search" list="home-hero-options" required maxlength="40" autocomplete="off" placeholder="종목명 또는 코드 (예: 삼성전자)"><button type="submit">타임라인 보기</button><datalist id="home-hero-options">${stocks.map(s => `<option value="${e(s.name)}">${e(s.code)}</option>`).join('')}</datalist></form>
<p class="home-hero__stats">${stats}</p>
${SOURCES_HTML}
<script type="application/json" id="home-hero-stocks">${JSON.stringify(stocks.map(s => [s.code, s.name])).replaceAll('<', '\\u003c')}</script>`;
}
function newsCount(dir, codes) {
  let total = 0;
  for (const c of codes) total += (readJson(path.join(dir, 'data/news', c + '.json'), {}).items || []).length;
  return total;
}

const icon = {
  '5percent': 'M4 20V10M10 20V6M16 20v-7M3 20h18', executives: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6',
  contracts: 'M4 7h16v12H4zM9 7V5h6v2M4 12h16', 'major-events': 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z', trend: 'M3 17l5-6 4 4 8-9M14 6h6v6'
};

export function tourHtml(steps) {
  if (!steps.length) return '';
  const single = steps.length === 1;
  const slides = !single && steps.every(x => x.key === 'trend'); // 대표 종목 차트를 넘겨 보여줄 때는 왼쪽 목록 없이
  return `<section class="home-tour${single ? ' home-tour--single' : ''}${slides ? ' home-tour--slides' : ''}" id="home-tour" aria-labelledby="home-tour-title">
<h2 class="home-tour__sr" id="home-tour-title">리앤노트 둘러보기</h2>
<div class="home-tour__frame">
<div class="home-tour__bar"><strong>LEE&amp;NOTE<span>.</span></strong><i aria-hidden="true"></i><span>${steps.every(x => x.key === 'trend') ? '차트 타임라인' : '공시 데이터'}</span><small>실제 수집 데이터로 만든 화면</small></div>
<div class="home-tour__body">
${single || slides ? '' : `<nav class="home-tour__views" aria-label="둘러보기 단계"><p>VIEWS</p>${steps.map((s, i) => `<button type="button" data-step="${i}" aria-pressed="${i === 0}">${s.code ? stockBadge(s.code, s.label, 'stock-badge home-tour__badge') : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon[s.key]}"/></svg>`}${e(s.label)}</button>`).join('')}</nav>`}
<div class="home-tour__panels">${steps.map((s, i) => `<div class="home-tour__panel" data-panel="${i}"${i ? ' hidden' : ''}>
<div class="home-tour__head"><strong>${e(s.head)}</strong><span class="home-tour__live">LIVE</span><small>${e(s.sub)}</small></div>
${s.spark ? `<div class="home-tour__chart"><svg class="home-tour__spark" viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="${s.sparkArea}"/><path d="${s.spark}"/><path class="gap" d="${s.sparkGaps}"/></svg>${(s.dots || []).map((d, k) => `<i class="home-tour__dot${d.n > 1 ? ' is-multi' : ''}" style="--ev:${d.color};left:${d.x}%;top:${d.y}%;--k:${k};--x:${d.x}">${d.n > 1 ? (d.n > 9 ? '9+' : d.n) : ''}</i>`).join('')}</div>` : ''}
<div class="home-tour__table"><div class="home-tour__row home-tour__row--head"><span>${s.rows[0]?.wide ? '날짜' : '종목'}</span><span>${e(s.col)}</span></div>
${s.rows.map((r, k) => `<a class="home-tour__row${r.wide ? ' is-wide' : ''}" href="${e(s.href)}" style="--k:${k}"><span><b>${e(r.name)}</b>${r.meta ? `<small>${e(r.meta)}</small>` : ''}</span><span class="${r.tone > 0 ? 'is-up' : r.tone < 0 ? 'is-down' : ''}">${e(r.value)}</span></a>`).join('')}
</div></div>`).join('')}</div>
</div>
${single ? '' : `<div class="home-tour__progress" aria-hidden="true">${steps.map((_, i) => `<i data-seg="${i}"><b></b></i>`).join('')}</div>`}
<div class="home-tour__foot"><div class="home-tour__caption">${steps.map((s, i) => `<div data-caption="${i}"${i ? ' hidden' : ''}><strong>${e(s.title)}</strong><p>${e(s.desc)}</p></div>`).join('')}</div>
${single ? '' : `<span class="home-tour__count"><b>01</b> / ${String(steps.length).padStart(2, '0')}</span>
<button type="button" class="home-tour__pause" aria-label="일시정지">Ⅱ</button><button type="button" class="home-tour__next">다음 →</button>`}
${steps.map((s, i) => `<a class="home-tour__go" data-go="${i}" href="${e(s.href)}"${i ? ' hidden' : ''}>${e(s.label)} 보기 →</a>`).join('')}</div>
</div></section>`;
}

// index.html의 첫 화면(#report-top) 바로 아래에 넣는다
export function applyHomeTour(dir) {
  const file = path.join(dir, 'index.html');
  if (!fs.existsSync(file)) return 0;
  const {document} = parseHTML(fs.readFileSync(file, 'utf8'));
  document.querySelector('#home-tour')?.remove();
  // 메인 둘러보기는 차트 타임라인만 (공시 4종은 아래 '공시 데이터'에서 실제 화면으로 보여준다)
  useLogos(dir);
  const all = tourSteps(dir);
  const html = tourHtml(all.filter(s => s.key === 'trend').length ? all.filter(s => s.key === 'trend') : all);
  const hero = document.querySelector('#report-top');
  if (!html || !hero) return 0;
  const disclosures = num(hero.querySelector('[data-stat="disclosures"]')?.dataset.count || hero.querySelector('.hd-metrics [data-count]')?.dataset.count || 0);
  const stocks = trendUniverse(dir);
  hero.classList.add('home-hero');
  hero.innerHTML = heroHtml({stocks, disclosures, news: newsCount(dir, stocks.map(s => s.code)), updatedAt: new Date(), closeDate: readPrices(dir, '005930').at(-1)?.date || ''});
  document.querySelector('#report-question-data')?.remove();
  hero.insertAdjacentHTML('afterend', html);
  if (!document.querySelector('link[href^="/home-tour.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `/home-tour.css?v=${TOUR_VERSION}`; document.head.append(l); }
  if (!document.querySelector('script[src^="/home-tour.mjs"]')) { const s = document.createElement('script'); s.type = 'module'; s.src = `/home-tour.mjs?v=${TOUR_VERSION}`; document.body.append(s); }
  fs.writeFileSync(file, document.toString());
  return document.querySelectorAll('#home-tour .home-tour__panel').length;
}

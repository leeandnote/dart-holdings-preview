// 메인 정리: 헤더 아래 실시간 공시 띠, 본문 760px 한 줄(카드), 오른쪽 점 내비.
// 띠는 빌드 때 최근 공시(5%·임원·대형수주)로 만들고, "오늘/어제/N일 전"은 브라우저에서 계산한다.
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {escapeHtml as e} from './renewal_search.mjs';

export const COLUMN_VERSION = '20261206g';
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const num = v => Number(String(v ?? '').replace(/,/g, ''));
const person = s => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return /^[가-힣](\s[가-힣])+$/.test(t) ? t.replace(/\s/g, '') : t; };
const pctText = v => (Math.round(Number(v) * 100) / 100).toString();
const eok = v => { const x = num(v) / 1e8; return x >= 10000 ? (x / 10000).toFixed(1).replace(/\.0$/, '') + '조' : Math.round(x).toLocaleString('ko-KR') + '억'; };
const iso = d => String(d).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');

function stockHref(dir, code, fallback) {
  if (/^\d{6}$/.test(String(code)) && fs.existsSync(path.join(dir, 'stock', String(code), 'index.html'))) return `/stock/${code}/#trend`;
  return fallback || '';
}

// 최근 공시(5%·임원·대형수주)를 날짜 내림차순으로. 띠와 '등락 종목과 그날 뉴스'가 같이 쓴다
export function recentDisclosures(dir) {
  const items = [];
  for (const r of readJson(path.join(dir, 'data/latest.json'), {}).rows || []) {
    if (!r['접수일'] || !r['종목명']) continue;
    const before = Number(r['직전지분율']), after = Number(r['이번지분율']);
    items.push({kind: '5% 보고', date: r['접수일'], no: r['접수번호'] || '', name: r['종목명'], code: r['종목코드'],
      text: `${person(r['보고자'])} ${Number.isFinite(before) && Number.isFinite(after) ? `${pctText(before)}% → ${pctText(after)}%` : ''}`.trim(), url: r['DART_URL']});
  }
  const folder = path.join(dir, 'data/blog-disclosures');
  const files = fs.existsSync(folder) ? fs.readdirSync(folder).filter(f => /^\d{8}\.json$/.test(f)).sort().slice(-5) : [];
  for (const r of files.flatMap(f => readJson(path.join(folder, f), []))) {
    if (r.category === '5%보고' || !r.name) continue;
    items.push({kind: '임원보고', date: r.date, no: r.receiptNo || '', name: r.name, code: r.code,
      text: `${person(r.reporter)} ${r.shareDeltaText || ''}`.trim(), url: r.url});
  }
  for (const r of readJson(path.join(dir, 'data/disclosure_signals.json'), {}).rows || []) {
    if (!/공급계약/.test(r['공시유형'] || '') || !r['계약금액']) continue;
    const ratio = Number(r['매출대비비율']);
    items.push({kind: '대형수주', date: r['접수일'], no: r['접수번호'] || '', name: r['종목명'], code: r['종목코드'],
      text: `${eok(r['계약금액'])}${Number.isFinite(ratio) && ratio > 0 ? ` · 매출 대비 ${ratio.toFixed(1)}%` : ''}`, url: r['DART_URL']});
  }
  const seen = new Set();
  return items.filter(x => /^\d{8}$/.test(String(x.date)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.no).localeCompare(String(a.no)))
    .filter(x => { const k = x.no || x.kind + x.name + x.text; if (seen.has(k)) return false; seen.add(k); return true; });
}
export function tickerItems(dir, {limit = 24} = {}) {
  return recentDisclosures(dir).slice(0, limit).map(x => ({...x, href: stockHref(dir, x.code, x.url)}));
}

export function tickerHtml(items) {
  if (!items.length) return '';
  const row = (hidden) => items.map(x => `<a class="home-ticker__item" href="${e(x.href || '#')}"${hidden ? ' tabindex="-1"' : ''}><b>${e(x.kind)}</b><span>${e(x.name)}</span>${x.text ? `<em>${e(x.text)}</em>` : ''}<time datetime="${iso(x.date)}">${e(iso(x.date).slice(5).replace('-', '.'))}</time></a>`).join('');
  return `<section class="home-ticker" aria-label="최근 공시">
<span class="home-ticker__label"><i aria-hidden="true"></i>최근 공시</span>
<div class="home-ticker__viewport"><div class="home-ticker__track"><div class="home-ticker__group">${row(false)}</div><div class="home-ticker__group" aria-hidden="true">${row(true)}</div></div></div>
<a class="home-ticker__cta" href="https://t.me/leeandnote" target="_blank" rel="noopener noreferrer">실시간 알림 받기 →</a>
</section>`;
}

// 점 내비: 화면에 있는 섹션만, 이 순서로
const DOTS = [
  ['report-top', '처음', null],
  ['home-tour', '둘러보기', null],
  ['home-movers', '등락 종목', null],
  ['report-data', '공시 데이터', null],
  ['home-calendar', '주요 일정', null],
  ['home-insights', '인사이트', null],
  ['home-faq', '자주 묻는 질문', '.rn-home-faq'],
];

// 공시 데이터: 네 가지 공시 페이지를 펼쳐 보는 목록. 펼친 항목에는 실제 페이지 화면 두 장이 번갈아 나온다.
export const DATA_PAGES = [
  {key: '5percent', href: '/5percent', title: '5% 지분보고', icon: 'M4 19V9m6 10V5m6 14v-7m4 7H2',
    desc: '누가 5% 넘게 사고팔았는지, 지분율이 얼마에서 얼마로 바뀌었는지 제출인별로 봅니다. 자금 유입 규모와 신규 5% 진입 종목을 먼저 정리합니다.'},
  {key: 'executives', href: '/executives', title: '임원·주요주주', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
    desc: '대표이사·임원·최대주주가 자기 회사 주식을 늘렸는지 줄였는지 확인합니다. 보유비율 변화와 추정 금액으로 큰 움직임을 먼저 보여줍니다.'},
  {key: 'contracts', href: '/contracts', title: '대형수주', icon: 'M4 7h16v12H4zM9 7V5h6v2M4 12h16',
    desc: '계약금액만이 아니라 최근 매출액 대비 비중과 계약 기간을 함께 놓고 수주의 크기를 비교합니다.'},
  {key: 'major-events', href: '/major-events', title: '투자판단', icon: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z',
    desc: '임상·기술수출·주요 경영사항처럼 주가에 영향을 줄 수 있는 공시를 유형별로 모읍니다.'},
];
const SHOT_VERSION = '20261206b';
export function dataShowcaseHtml(pages = DATA_PAGES, {shotDate = '2026.12.06'} = {}) {
  return `<p class="hd-eyebrow">DISCLOSURE DATA</p><h2>공시 데이터</h2>
<p class="data-show__lead">DART 전자공시를 네 가지로 나눠 매일 정리합니다. 항목을 열면 실제 페이지 화면을 볼 수 있어요.</p>
<div class="data-show">${pages.map((p, i) => `<details class="data-show__item" name="home-data"${i === 0 ? ' open' : ''}>
<summary><span class="data-show__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${p.icon}"/></svg></span><strong>${e(p.title)}</strong><span class="data-show__chev" aria-hidden="true"></span></summary>
<div class="data-show__body"><p>${e(p.desc)}</p><a class="data-show__more" href="${e(p.href)}">${e(p.title)} 페이지 보기 →</a>
<a class="data-show__screen" href="${e(p.href)}" aria-label="${e(p.title)} 페이지 열기"><span class="data-show__chrome" aria-hidden="true"><i></i><i></i><i></i><span>leeandnote.com${e(p.href)}</span></span>
<span class="data-show__frames"><img src="/assets/home/${p.key}-1.webp?v=${SHOT_VERSION}" width="1600" height="1000" alt="${e(p.title)} 페이지 첫 화면" loading="lazy"><img src="/assets/home/${p.key}-2.webp?v=${SHOT_VERSION}" width="1600" height="1000" alt="" loading="lazy" aria-hidden="true"></span></a>
<small class="data-show__note">실제 페이지 화면 · ${e(shotDate)} 기준</small></div>
</details>`).join('')}</div>`;
}

// 인사이트: 흩어진 큐레이션·시리즈 섹션을 하나로. 탭(최신·공시 해부·큰손 노트·기초 노트) + 가로형 목록
// 시리즈 → 블로그 카테고리(공시백과 · 위클리 공시 · 데일리 시황)
const SERIES = {disclosure: ['공시백과 · 공시 해부', '#E8430A'], basics: ['데일리 시황 · 시황 노트', '#0F766E'], investor: ['위클리 공시 · 큰손 노트', '#1F5BFF']};
const CATS = [['dictionary', '공시백과', ['disclosure']], ['weekly', '위클리 공시', ['investor']], ['daily', '데일리 시황', ['basics']]];
export function insightsHtml(groups) {
  const all = Object.values(groups).flat();
  const latest = [...new Map(all.map(c => [c.href, c])).values()].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 4);
  const tabs = [['latest', '최신 글', latest], ...CATS.map(([k, label, keys]) => [k, label, keys.flatMap(x => groups[x] || []).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 4)])].filter(([, , list]) => list.length);
  if (!tabs.length) return '';
  const row = c => { const [label, color] = SERIES[c.series] || ['인사이트', '#5B6069']; return `<li><a href="${e(c.href)}">${c.img ? `<img src="${e(c.img)}" width="1200" height="630" alt="" loading="lazy">` : '<span class="ins-noimg"></span>'}<span class="ins-body"><span class="ins-meta" style="--c:${color}"><i></i>${e(label)}${c.no ? ` <b>no.${e(c.no)}</b>` : ''}</span><strong>${e(c.title)}</strong>${c.sub ? `<span class="ins-sub">${e(c.sub)}</span>` : ''}<span class="ins-date">${e([c.date, c.read].filter(Boolean).join(' · '))}</span></span></a></li>`; };
  return `<section id="home-insights" class="hd-section home-insights" aria-labelledby="home-insights-title">
<div class="hd-section-heading"><div><p class="hd-eyebrow">INSIGHT</p><h2 id="home-insights-title">공시로 읽는 시장 이야기</h2></div><a href="/blog/">블로그 전체 →</a></div>
<div class="ins-tabs" role="tablist" aria-label="인사이트 분류">${tabs.map(([k, label], i) => `<button type="button" role="tab" id="ins-tab-${k}" aria-controls="ins-panel-${k}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${e(label)}</button>`).join('')}</div>
${tabs.map(([k, , list], i) => `<ul class="ins-list" role="tabpanel" id="ins-panel-${k}" aria-labelledby="ins-tab-${k}"${i ? ' hidden' : ''}>${list.map(row).join('')}</ul>`).join('')}
</section>`;
}
export function readInsightCard(card, series) {
  const a = card.querySelector('h3 a'), badge = card.querySelector('.rn-note-badge')?.textContent || '', small = card.querySelector('small')?.textContent || '';
  return {series, href: a?.getAttribute('href') || '#', title: (a?.textContent || '').trim(), sub: (card.querySelector('.rn-note-subtitle')?.textContent || '').trim(),
    img: card.querySelector('img')?.getAttribute('src') || '', no: (badge.match(/no\.?\s*(\d+)/i) || [])[1] || '',
    date: (card.querySelector('time')?.textContent || card.querySelector('time')?.getAttribute('datetime') || '').trim().slice(0, 10).replace(/-/g, '.'), read: (small.match(/(\d+분)/) || [])[1] || ''};
}

// 텔레그램 안내: 주황 큰 배너 대신 차분한 한 줄 카드
export function subscribeHtml(href = 'https://t.me/leeandnote') {
  return `<section class="home-subscribe" aria-label="텔레그램 알림"><span class="home-subscribe__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path d="m9 13 8-6"/></svg></span><p><strong>새 공시를 텔레그램으로 받아보세요</strong><span>지분·임원·수주 공시가 올라오면 바로 알려드려요.</span></p><a href="${e(href)}" target="_blank" rel="noopener noreferrer">채널 열기 →</a></section>`;
}

export function applyHomeColumn(dir) {
  const file = path.join(dir, 'index.html');
  if (!fs.existsSync(file)) return {ticker: 0, dots: 0};
  const {document: d} = parseHTML(fs.readFileSync(file, 'utf8'));
  const hero = d.querySelector('#report-top');
  if (!hero) return {ticker: 0, dots: 0};
  const main = hero.parentElement;
  // 헤더 아래 섹션 메뉴 줄과, 첫 화면 검색과 겹치는 '종목 하나부터' 섹션은 뺀다
  d.querySelector('nav.report-anchor')?.remove();
  d.querySelector('#report-stock')?.remove();
  // 리포트는 아직 준비 전이라 메인에서 뺀다
  d.querySelector('#report-reports')?.remove();
  d.querySelector('#report-verification')?.remove();
  // 맨 아래 글 링크 줄(주식 공시 보는 법 · JP모건 5% 지분 …)은 메인에서 뺀다
  d.querySelector('nav.searchReadingLinks')?.remove();
  d.querySelector('.home-ticker')?.remove();
  d.querySelector('.home-dots')?.remove();
  main.classList.add('home-column');
  // 공시 데이터: 건수 대신 네 가지 공시 페이지의 실제 화면
  const data = d.querySelector('#report-data');
  if (data && !data.querySelector('.data-show')) data.innerHTML = dataShowcaseHtml();
  // 인사이트: 큐레이션·시리즈·시리즈 한눈에 → 하나로
  if (!d.querySelector('section.home-insights')) {
    d.querySelector('#home-insights')?.removeAttribute('id');
    const browser = d.querySelector('#report-insights, .rn-series-browser');
    const groups = {};
    for (const k of Object.keys(SERIES)) groups[k] = [...(browser?.querySelectorAll(`#series-panel-${k} .rn-note-card`) || [])].map(c => readInsightCard(c, k));
    const html = insightsHtml(groups);
    const anchor = d.querySelector('#report-curation') || browser;
    if (html && anchor) {
      anchor.insertAdjacentHTML('beforebegin', html);
      d.querySelector('#report-curation')?.remove(); browser?.remove();
      d.querySelector('.rn-series-tiles')?.closest('section')?.remove();
    }
  }
  // 최근 데일리 노트는 메인에서 뺀다 (블로그에 있음)
  d.querySelector('.rn-daily-list')?.closest('section')?.remove();
  // 텔레그램 배너는 한 줄 카드로
  const sub = d.querySelector('.rn-subscription');
  if (sub) { sub.insertAdjacentHTML('beforebegin', subscribeHtml(sub.querySelector('a')?.getAttribute('href') || undefined)); sub.remove(); }
  // 띠
  const items = tickerItems(dir);
  hero.insertAdjacentHTML('beforebegin', tickerHtml(items));
  // 아이디가 없는 섹션에 붙인다
  for (const [id, , sel] of DOTS) {
    if (!sel || d.getElementById(id)) continue;
    const node = d.querySelector(sel);
    const sec = node && (node.matches('section') ? node : node.closest('section'));
    if (sec && !sec.id) sec.id = id;
  }
  const dots = DOTS.filter(([id]) => d.getElementById(id));
  main.insertAdjacentHTML('beforeend', `<nav class="home-dots" aria-label="메인 섹션">${dots.map(([id, label]) => `<a href="#${id}" data-dot="${id}"><span>${e(label)}</span></a>`).join('')}</nav>`);
  for (const [tag, attr, url] of [['link', 'href', `/movers.css?v=${COLUMN_VERSION}`], ['link', 'href', `/home-column.css?v=${COLUMN_VERSION}`], ['script', 'src', `/home-column.mjs?v=${COLUMN_VERSION}`]]) {
    if (d.querySelector(`${tag}[${attr}^="${url.split('?')[0]}"]`)) continue;
    const n = d.createElement(tag);
    if (tag === 'link') { n.rel = 'stylesheet'; n.href = url; d.head.append(n); } else { n.type = 'module'; n.src = url; d.body.append(n); }
  }
  fs.writeFileSync(file, d.toString());
  return {ticker: items.length, dots: dots.length};
}

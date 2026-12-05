// 메인 정리: 헤더 아래 실시간 공시 띠, 본문 760px 한 줄(카드), 오른쪽 점 내비.
// 띠는 빌드 때 최근 공시(5%·임원·대형수주)로 만들고, "오늘/어제/N일 전"은 브라우저에서 계산한다.
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {escapeHtml as e} from './renewal_search.mjs';

export const COLUMN_VERSION = '20261205c';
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

export function tickerItems(dir, {limit = 24} = {}) {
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
    .filter(x => { const k = x.no || x.kind + x.name + x.text; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, limit)
    .map(x => ({...x, href: stockHref(dir, x.code, x.url)}));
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
  ['report-data', '공시 데이터', null],
  ['home-calendar', '주요 일정', null],
  ['home-insights', '인사이트', null],
  ['home-faq', '자주 묻는 질문', '.rn-home-faq'],
];

// 공시 데이터 칸: "하루 접수 건수" 막대 + 평균선 + 첫날·마지막날 표시, 오늘 막대만 주황
export function dataTileHtml({title, href, date, count, days = [], chips = []}) {
  const n = v => Number(v).toLocaleString('ko-KR');
  const prev = days.slice(0, -1), avg = prev.length ? prev.reduce((a, d) => a + d.count, 0) / prev.length : 0;
  const diff = avg ? Math.round((count / avg - 1) * 100) : null;
  const W = 300, H = 92, top = 16, base = 70, max = Math.max(1, ...days.map(d => d.count)), bw = days.length ? Math.min(18, (W - 8) / days.length - 6) : 0;
  const x = i => 4 + (i + 0.5) * ((W - 8) / Math.max(1, days.length));
  const y = v => base - (v / max) * (base - top);
  const bars = days.map((d, i) => `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${y(d.count).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(d.count)).toFixed(1)}" rx="2" class="${i === days.length - 1 ? 'is-last' : ''}"><title>${e(d.label)} · ${n(d.count)}건</title></rect>`).join('');
  const last = days.length - 1;
  const chart = days.length > 1 ? `<figure class="data-tile__chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(title)} 최근 ${days.length}거래일 하루 접수 건수">${avg ? `<line x1="0" x2="${W}" y1="${y(avg).toFixed(1)}" y2="${y(avg).toFixed(1)}" class="avg"/><text x="0" y="${(y(avg) - 4).toFixed(1)}" class="avg-label">평균 ${n(Math.round(avg))}</text>` : ''}${bars}<line x1="0" x2="${W}" y1="${base}" y2="${base}" class="base"/><text x="${x(0).toFixed(1)}" y="${H - 4}" text-anchor="middle">${e(days[0].label)}</text><text x="${x(last).toFixed(1)}" y="${H - 4}" text-anchor="middle" class="is-last">${e(days[last].label)}</text></svg><figcaption>막대 하나 = 하루 접수 건수 · 최근 ${days.length}거래일</figcaption></figure>` : '';
  return `<article class="data-tile"><h3><a href="${e(href)}">${e(title)} <span aria-hidden="true">→</span></a></h3>
<p class="data-tile__num"><b>${n(count)}</b>건<span>${e(date)}</span></p>
${diff === null ? '' : `<p class="data-tile__cmp">평소(하루 평균 ${n(Math.round(avg))}건)보다 <em class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${diff}%</em></p>`}
${chart}
${chips.length ? `<p class="data-tile__chips"><small>많이 나온 종목</small>${chips.map(c => c.href ? `<a href="${e(c.href)}">${e(c.name)}</a>` : `<span>${e(c.name)}</span>`).join('')}</p>` : ''}</article>`;
}
export function readDataTile(a) {
  const link = a.querySelector('h3 a');
  const days = [...a.querySelectorAll('.hd-trend-data li')].map(li => { const m = li.textContent.match(/(\d{1,2}\.\d{1,2})\D+([\d,]+)건/); return m ? {label: m[1], count: Number(m[2].replace(/,/g, ''))} : null; }).filter(Boolean);
  const count = Number((a.querySelector('strong')?.childNodes[0]?.textContent || a.querySelector('strong')?.textContent || '0').replace(/[^\d]/g, '')) || 0;
  return {title: (link?.textContent || '').replace(/→/g, '').trim(), href: link?.getAttribute('href') || '#', date: (a.querySelector('.hd-card-date')?.textContent || '').trim(), count, days,
    chips: [...a.querySelectorAll('.rn-stock-chips a, .rn-stock-chips span')].slice(0, 3).map(c => ({name: c.textContent.trim(), href: c.getAttribute('href') || ''}))};
}

// 인사이트: 흩어진 큐레이션·시리즈 섹션을 하나로. 탭(최신·공시 해부·큰손 노트·기초 노트) + 가로형 목록
const SERIES = {disclosure: ['공시 해부', '#E8430A'], investor: ['큰손 노트', '#1F5BFF'], basics: ['기초 노트', '#12A36B']};
export function insightsHtml(groups) {
  const all = Object.values(groups).flat();
  const latest = [...new Map(all.map(c => [c.href, c])).values()].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 4);
  const tabs = [['latest', '최신 글', latest], ...Object.entries(SERIES).map(([k, [label]]) => [k, label, groups[k] || []])].filter(([, , list]) => list.length);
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
  d.querySelector('.home-ticker')?.remove();
  d.querySelector('.home-dots')?.remove();
  main.classList.add('home-column');
  // 공시 데이터: 막대가 무엇인지 보이게 다시 그린다
  const grid = d.querySelector('#report-data .rn-category-grid');
  if (grid && !grid.querySelector('.data-tile')) grid.innerHTML = [...grid.children].filter(a => a.tagName === 'ARTICLE').map(a => dataTileHtml(readDataTile(a))).join('');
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
  for (const [tag, attr, url] of [['link', 'href', `/home-column.css?v=${COLUMN_VERSION}`], ['script', 'src', `/home-column.mjs?v=${COLUMN_VERSION}`]]) {
    if (d.querySelector(`${tag}[${attr}^="${url.split('?')[0]}"]`)) continue;
    const n = d.createElement(tag);
    if (tag === 'link') { n.rel = 'stylesheet'; n.href = url; d.head.append(n); } else { n.type = 'module'; n.src = url; d.body.append(n); }
  }
  fs.writeFileSync(file, d.toString());
  return {ticker: items.length, dots: dots.length};
}

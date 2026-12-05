// 메인 정리: 헤더 아래 실시간 공시 띠, 본문 760px 한 줄(카드), 오른쪽 점 내비.
// 띠는 빌드 때 최근 공시(5%·임원·대형수주)로 만들고, "오늘/어제/N일 전"은 브라우저에서 계산한다.
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {escapeHtml as e} from './renewal_search.mjs';

export const COLUMN_VERSION = '20261205b';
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
  ['home-insights', '인사이트', '.rn-editor-grid'],
  ['home-daily', '데일리 노트', '.rn-daily-list'],
  ['home-faq', '자주 묻는 질문', '.rn-home-faq'],
];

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

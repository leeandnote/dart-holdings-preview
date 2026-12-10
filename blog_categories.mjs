// 블로그를 세 카테고리로: 공시백과 · 위클리 공시 · 데일리 시황
// 원고(시리즈)는 그대로 두고, 이미 만들어진 글 카드를 카테고리로 묶어 보여준다.
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {escapeHtml as e} from './renewal_search.mjs';
import {series, pageHtml, writePage} from './note_series.mjs';
import {moversData, pct} from './movers.mjs';

export const CATEGORIES = {
  dictionary: {name: '공시백과', eyebrow: 'ENCYCLOPEDIA', url: '/blog/encyclopedia/', color: '#E8430A',
    description: '공시 규정과 용어, 제도와 공시 관련 정책 소식을 실제 공시 사례로 정리합니다. 필요할 때 찾아 읽으세요.',
    groups: [['disclosure', '공시 해부'], ['term', '용어 한 입'], ['policy', '제도·정책']]},
  weekly: {name: '위클리 공시', eyebrow: 'WEEKLY', url: '/blog/weekly/', color: '#1F5BFF',
    description: '한 주 동안의 공시와 큰손의 지분 변화를 데이터로 정리합니다.',
    groups: [['weekly', '이번 주 공시'], ['investor', '큰손 노트'], ['calendar', '다음 주 캘린더']]},
  daily: {name: '데일리 시황', eyebrow: 'DAILY', url: '/daily/', color: '#0F766E',
    description: '장이 끝난 뒤 그날 크게 움직인 종목, 뉴스, 공시를 사실 위주로 정리하고, 시장을 읽는 데 필요한 배경도 함께 다룹니다.', groups: [['basics', '시황 노트']]},
};
const BADGE_TO_SERIES = Object.fromEntries(Object.entries(series).map(([k, v]) => [v.badge, k]));
export const categoryOf = key => Object.entries(CATEGORIES).find(([, c]) => c.groups.some(([g]) => g === key))?.[0] || null;
export const seriesLabel = key => Object.values(CATEGORIES).flatMap(c => c.groups).find(([g]) => g === key)?.[1] || series[key]?.name || '';

// 글 카드의 배지 "DISCLOSURE no.06" → "공시백과 · 공시 해부 no.06"
function relabel(card) {
  const b = card.querySelector('.rn-note-badge');
  if (!b || b.dataset.cat) return null;
  // 배지 형식: 예전 "DISCLOSURE no.06" / 넘버링 없는 현재 형식 "공시백과 · DISCLOSURE" 둘 다 처리
  const m = b.textContent.trim().match(/^(.+?)\s+no\.?\s*(\d+)$/i) || [null, b.textContent.trim(), ''];
  const key = BADGE_TO_SERIES[m[1]] || m[1].split('·').map(s => s.trim()).map(s => BADGE_TO_SERIES[s]).find(Boolean);
  const cat = categoryOf(key);
  if (!cat) return null;
  b.dataset.cat = cat;
  b.style.setProperty('--cat', CATEGORIES[cat].color);
  b.innerHTML = `<b>${e(CATEGORIES[cat].name)}</b> · ${e(seriesLabel(key))}${m[2] ? ` <span>no.${e(m[2])}</span>` : ''}`;
  return {key, cat};
}

const tabsHtml = current => `<nav class="rn-category-tabs bc-tabs" aria-label="블로그 분류"><a href="/blog/"${current === 'all' ? ' aria-current="page"' : ''}>전체</a>${Object.entries(CATEGORIES).map(([k, c]) => `<a href="${c.url}"${current === k ? ' aria-current="page"' : ''}>${c.name}</a>`).join('')}</nav>`;

export function moversMiniHtml(data) {
  const d = data?.[0];
  if (!d) return '';
  const row = r => `<li><a href="/stock/${e(r.code)}/#trend-${d.date}"><strong>${e(r.name)}</strong><span class="${r.chg > 0 ? 'is-up' : 'is-down'}">${pct(r.chg)}</span>${r.news[0] ? `<small>${e(r.news[0].title)}</small>` : ''}</a></li>`;
  return `<div class="bc-movers"><div class="bc-movers__head"><strong>${e(d.label)} 크게 움직인 종목</strong><a href="/movers/">등락 종목과 그날 뉴스 →</a></div><div class="bc-movers__cols"><ol>${d.up.slice(0, 3).map(row).join('')}</ol><ol>${d.down.slice(0, 3).map(row).join('')}</ol></div></div>`;
}

const CSS = `<style>
.bc-tabs a[aria-current="page"]{font-weight:800}
.rn-note-badge[data-cat] b{color:var(--cat);font-weight:800}.rn-note-badge[data-cat] span{opacity:.7}
.bc-section{margin:40px 0}.bc-section__head{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:6px}
.bc-section__head h2{margin:0;font-size:24px}.bc-section__head h2 i{display:inline-block;width:9px;height:9px;margin-right:8px;border-radius:9px;background:var(--cat);vertical-align:middle}
.bc-section__head a{font-size:14px;font-weight:700;color:#5B6069;text-decoration:none}.bc-section__head a:hover{color:#C2410C}
.bc-section>p{margin:0 0 18px;color:#5B6069;font-size:14px}
.bc-section .rn-series-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}.bc-section .rn-note-card img{display:block;width:100%;height:auto;aspect-ratio:1200/630;object-fit:cover;border-radius:12px;background:#EEF0F3}
@media (max-width:900px){.bc-section .rn-series-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:560px){.bc-section .rn-series-grid{grid-template-columns:1fr}}
.bc-sub{margin:28px 0 10px;font-size:17px}.bc-sub small{margin-left:6px;color:#8A9099;font-weight:400}
.bc-terms{display:inline-block;margin-top:8px;padding:10px 14px;border:1px solid #E1E4E8;border-radius:12px;background:#fff;font-weight:700;font-size:14px;color:#111418;text-decoration:none}
.bc-movers{margin:0 0 18px;padding:18px 20px;border:1px solid #E6E8EC;border-radius:16px;background:#fff}
.bc-movers__head{display:flex;justify-content:space-between;gap:12px;margin-bottom:10px}.bc-movers__head a{font-size:13px;font-weight:700;color:#C2410C;text-decoration:none}
.bc-movers__cols{display:grid;grid-template-columns:1fr 1fr;gap:20px}.bc-movers ol{margin:0;padding:0;list-style:none}
.bc-movers li a{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:8px 0;border-top:1px solid #ECEEF1;color:#111418;text-decoration:none}
.bc-movers li:first-child a{border-top:0}.bc-movers li strong{font-size:14px}.bc-movers li small{grid-column:1/-1;font-size:12px;color:#5B6069;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bc-movers .is-up{color:#D92D20;font-weight:700}.bc-movers .is-down{color:#1F5BFF;font-weight:700}
@media (max-width:700px){.bc-movers__cols{grid-template-columns:1fr}}
</style>`;

export function applyBlogCategories(dir) {
  const blog = path.join(dir, 'blog/index.html');
  if (!fs.existsSync(blog)) return {cards: 0};
  const {document: d} = parseHTML(fs.readFileSync(blog, 'utf8'));
  const grid = d.querySelector('.rn-series-grid, .rn-editor-grid');
  const cards = grid ? [...grid.querySelectorAll('article.rn-note-card')] : [];
  const byCat = {dictionary: [], weekly: [], daily: []};
  for (const c of cards) { const r = relabel(c); if (r && byCat[r.cat]) byCat[r.cat].push({...r, html: c.outerHTML}); }
  const movers = moversData(dir);
  // 블로그 첫 화면: 카테고리마다 최신 3편, 데일리 시황은 지난 장 요약 + 데일리 목록
  const daily = d.querySelector('#daily-notes') || d.querySelector('.rn-daily-list')?.closest('section');
  const dailyList = daily?.querySelector('.rn-daily-list')?.outerHTML || '';
  const pager = daily?.querySelector('.rn-pagination')?.outerHTML || '';
  const block = (k, list) => { const c = CATEGORIES[k]; return `<section class="bc-section" id="cat-${k}" style="--cat:${c.color}"><div class="bc-section__head"><h2><i></i>${c.name}</h2><a href="${c.url}">전체 보기 →</a></div><p>${c.description}</p><div class="rn-editor-grid rn-series-grid">${list.slice(0, 3).map(x => x.html).join('')}</div>${k === 'dictionary' ? '<a class="bc-terms" href="/stock-terms">공시 용어 Q&amp;A 바로 가기 →</a>' : ''}</section>`; };
  const main = d.querySelector('main');
  const header = main?.querySelector('.rn-discovery-heading')?.outerHTML || '<header class="rn-discovery-heading"><p>INSIGHT</p><h1>공시로 읽는 시장 이야기</h1></header>';
  if (main) main.innerHTML = `${header}${tabsHtml('all')}${block('dictionary', byCat.dictionary)}${block('weekly', byCat.weekly)}
<section class="bc-section" id="daily-notes" style="--cat:${CATEGORIES.daily.color}"><div class="bc-section__head"><h2><i></i>${CATEGORIES.daily.name}</h2><a href="/daily/">전체 보기 →</a></div><p>${CATEGORIES.daily.description}</p>${moversMiniHtml(movers)}${byCat.daily.length ? `<h3 class="bc-sub">시황 노트<small>${byCat.daily.length}편</small></h3><div class="rn-editor-grid rn-series-grid">${byCat.daily.slice(0, 3).map(x => x.html).join('')}</div><h3 class="bc-sub">일별 공시 요약</h3>` : ''}${dailyList}${pager}</section>`;
  if (!d.head.innerHTML.includes('bc-section{')) d.head.insertAdjacentHTML('beforeend', CSS);
  fs.writeFileSync(blog, d.toString());

  // 카테고리 페이지: 공시백과 · 위클리 공시
  for (const k of ['dictionary', 'weekly']) {
    const c = CATEGORIES[k], list = byCat[k];
    const subs = c.groups.map(([key, label]) => { const items = list.filter(x => x.key === key); return items.length ? `<h3 class="bc-sub">${label}<small>${items.length}편</small></h3><div class="rn-editor-grid rn-series-grid">${items.map(x => x.html).join('')}</div>` : ''; }).join('');
    const body = `<header class="rn-discovery-heading"><p>${c.eyebrow}</p><h1>${c.name}</h1><p>${c.description}</p></header>${tabsHtml(k)}<section class="bc-section" style="--cat:${c.color}">${subs || '<p>곧 첫 글이 올라옵니다.</p>'}${k === 'dictionary' ? '<a class="bc-terms" href="/stock-terms">공시 용어 Q&amp;A 바로 가기 →</a>' : ''}</section>`;
    writePage(dir, c.url, pageHtml(c.name, c.url, body, {'@context': 'https://schema.org', '@type': 'CollectionPage', name: c.name, url: 'https://leeandnote.com' + c.url}, c.description, false).replace('</head>', CSS + '<link rel="stylesheet" href="/series.css"></head>'));
  }

  // 데일리 시황: /daily/ 이름을 바꾸고 맨 위에 지난 장 요약
  const dailyFile = path.join(dir, 'daily/index.html');
  if (fs.existsSync(dailyFile)) {
    const {document: dd} = parseHTML(fs.readFileSync(dailyFile, 'utf8'));
    const h1 = dd.querySelector('main h1');
    if (h1 && !dd.querySelector('.bc-movers')) {
      h1.textContent = '데일리 시황';
      h1.insertAdjacentHTML('afterend', `<p class="bc-lead">${CATEGORIES.daily.description}</p>${tabsHtml('daily')}${moversMiniHtml(movers)}${byCat.daily.length ? `<section class="bc-section"><h3 class="bc-sub">시황 노트<small>${byCat.daily.length}편</small></h3><div class="rn-editor-grid rn-series-grid">${byCat.daily.map(x => x.html).join('')}</div><h3 class="bc-sub">일별 공시 요약</h3></section>` : ''}`);
      if (!dd.head.innerHTML.includes('/series.css')) dd.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/series.css">');
      dd.title = dd.title.replace('데일리 노트', '데일리 시황');
      dd.head.insertAdjacentHTML('beforeend', CSS);
      fs.writeFileSync(dailyFile, dd.toString());
    }
  }
  return {cards: cards.length, dictionary: byCat.dictionary.length, weekly: byCat.weekly.length, daily: byCat.daily.length};
}

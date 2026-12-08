// 배포 직전 마지막 SEO 정리: 모든 HTML의 title·description·OG를 페이지 종류별 규칙으로 맞춘다.
// - 허브/고정 페이지: site_metadata.mjs의 pages 표
// - 날짜별 데일리 노트(/blog/<category>/YYYY-MM-DD/): 날짜 + 종목명이 들어간 고유 제목·설명
// - 월별 아카이브, 블로그 목록 페이지: 고유 설명
// - 그 밖의 글·종목 페이지: 각 생성기가 쓴 제목을 유지하되 브랜드 꼬리표만 통일
// 실행 위치: 종목 링크 연결(linkStockNames) 뒤, 사이트맵 생성(buildSearchSitemaps) 앞.
import fs from 'node:fs';
import path from 'node:path';
import {metadata, pages} from './site_metadata.mjs';
import {channelLinks} from './channel_menu.mjs';

const BRAND = '리앤노트';
const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const unesc = v => String(v).replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
const text = html => unesc(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/[\s·,]+$/, '') + '…' : s);

const CATEGORY = {
  '5percent': {name: '5%보고', topic: '5% 대량보유 지분 공시', desc: (d, names, n) => `${d} 접수된 5% 대량보유상황보고 공시 요약입니다. ${names}${n} 신규 5% 보고와 지분 증감, 보고자와 보유비율 변동을 DART 원문과 함께 확인하세요.`},
  executives: {name: '임원보고', topic: '임원·주요주주 지분변동', desc: (d, names, n) => `${d} 접수된 임원·주요주주 소유상황보고 공시 요약입니다. ${names}${n} 임원과 주요주주의 매수·매도, 보유주식수와 지분율 변동을 DART 원문과 함께 확인하세요.`},
  contracts: {name: '대형수주', topic: '단일판매·공급계약 공시', desc: (d, names, n) => `${d} 접수된 단일판매·공급계약 공시 요약입니다. ${names}${n} 계약금액과 매출액 대비 비율, 계약상대방과 계약기간을 DART 원문과 함께 확인하세요.`},
  'major-events': {name: '투자판단', topic: '투자판단 주요경영사항', desc: (d, names, n) => `${d} 접수된 투자판단 관련 주요경영사항 공시 요약입니다. ${names}${n} 임상·기술이전·품목허가 등 핵심 내용을 DART 원문과 함께 확인하세요.`},
};

/** 본문에서 종목 페이지 링크의 종목명을 등장 순서대로 뽑는다. */
export function stockNames(html) {
  const main = html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] || html;
  const names = [];
  for (const m of main.matchAll(/<a\b[^>]*href="(?:https:\/\/leeandnote\.com)?\/stock\/[0-9A-Z]{6}\/"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const name = text(m[1]);
    if (name && name.length <= 20 && !/공시|보기|→/.test(name) && !names.includes(name)) names.push(name);
  }
  return names;
}

const koDate = (y, m, d) => `${Number(y)}년 ${Number(m)}월 ${Number(d)}일`;

/** 경로와 HTML로 이 페이지의 [title, description]을 정한다. null이면 기존 값을 유지한다. */
export function seoFor(route, html) {
  if (pages[route] || pages[route.replace(/\/$/, '')]) return pages[route] || pages[route.replace(/\/$/, '')];
  const h1 = text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  let m = route.match(/^\/blog\/(5percent|executives|contracts|major-events)\/(\d{4})-(\d{2})-(\d{2})\/$/);
  if (m) {
    // 11월 이후 새 양식(예: "11.20 임원보고 54건｜하나에어로 …")은 데일리 생성기가 이미 고유 제목을 쓴다.
    if (h1.includes('｜')) return null;
    const [, cat, y, mo, d] = m, c = CATEGORY[cat], dot = `${y}.${mo}.${d}`;
    const names = stockNames(html);
    const shown = names.slice(0, 3).join('·');
    const who = shown ? `${shown}${names.length > 3 ? ` 등 ${names.length}개 종목` : ''}의 ` : '';
    // 제목: 종목명(검색 키워드)을 앞에, 날짜와 공시 종류를 뒤에
    let lead;
    if (cat === '5percent' && h1 && !/요약 노트/.test(h1)) lead = h1;
    else if (cat === 'major-events' && h1 && !/요약 노트/.test(h1)) {
      const parts = h1.split('·').map(s => s.trim()).filter(Boolean);
      lead = clip(parts[0], 26) + (parts.length > 1 ? ` 외 ${parts.length - 1}건` : '');
    } else lead = names.length ? `${names.slice(0, 2).join('·')}${names.length > 2 ? ` 등 ${names.length}종목` : ''} ${c.topic}` : `${c.topic} 요약`;
    const title = `${clip(lead, 34)} · ${dot} ${c.name} | ${BRAND}`;
    const description = clip(c.desc(koDate(y, mo, d), who, '').replace(/\s+/g, ' '), 140);
    return [title, description];
  }
  m = route.match(/^\/blog\/archive\/(\d{4})-(\d{2})\/$/);
  if (m) return [`${m[1]}년 ${Number(m[2])}월 공시 노트 아카이브 | ${BRAND}`, `${m[1]}년 ${Number(m[2])}월 리앤노트에 발행된 5%보고·임원보고·대형수주·투자판단 데일리 노트와 분석 글을 날짜순으로 모았습니다.`];
  m = route.match(/^\/blog\/page\/(\d+)\/$/);
  if (m) return [`블로그 글 목록 ${m[1]}페이지 · 공시 노트 | ${BRAND}`, `리앤노트 블로그의 공시 노트와 분석 글 목록 ${m[1]}페이지입니다. 접수일별 5%보고·임원보고·대형수주·투자판단 노트를 최신순으로 볼 수 있습니다.`];
  return null;
}

function setHead(html, title, description) {
  html = /<title\b[^>]*>[\s\S]*?<\/title>/i.test(html)
    ? html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`)
    : html.replace(/<\/head>/i, `<title>${esc(title)}</title></head>`);
  const meta = `<meta name="description" content="${esc(description)}">`;
  return /<meta\b[^>]*name=["']description["'][^>]*>/i.test(html)
    ? html.replace(/<meta\b[^>]*name=["']description["'][^>]*>/i, meta)
    : html.replace(/<\/head>/i, `${meta}</head>`);
}

/** 브랜드 꼬리표 통일: "| DART 지분변동 이슈", "| 5%보고공시" 같은 옛 꼬리표를 "| 리앤노트"로. */
export function brandTitle(title) {
  const t = title.trim();
  if (/리앤노트/.test(t)) return t;
  const base = t.replace(/\s*\|\s*(DART 지분변동 이슈|5%보고공시|임원보고공시|대형수주보고|투자판단공시)\s*$/, '');
  return `${base} | ${BRAND}`;
}

const HOME_SCHEMA = {
  '@context': 'https://schema.org',
  '@graph': [
    {'@type': 'WebSite', '@id': 'https://leeandnote.com/#website', name: '리앤노트', alternateName: 'LEE&NOTE', url: 'https://leeandnote.com/', inLanguage: 'ko-KR', publisher: {'@id': 'https://leeandnote.com/#organization'}},
    {'@type': 'Organization', '@id': 'https://leeandnote.com/#organization', name: '리앤노트', alternateName: 'LEE&NOTE', url: 'https://leeandnote.com/', logo: 'https://leeandnote.com/assets/leeandnote-logo.png', sameAs: channelLinks},
  ],
};

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out); else if (e.name.endsWith('.html') && e.name !== '404.html') out.push(f);
  }
  return out;
}

export function applyFinalSeo(dist) {
  let changed = 0, ruled = 0;
  for (const file of walk(dist)) {
    const relative = path.relative(dist, file).replaceAll('\\', '/');
    let html = fs.readFileSync(file, 'utf8');
    if (!/<head\b/i.test(html)) continue;
    const canonical = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
    if (!canonical || !/^https:\/\/leeandnote\.com\//.test(canonical)) continue;
    const route = new URL(unesc(canonical)).pathname;
    const before = html;
    const rule = seoFor(route, html);
    if (rule) { html = setHead(html, rule[0], rule[1]); ruled++; }
    else {
      const title = unesc(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
      if (title && brandTitle(title) !== title) html = setHead(html, brandTitle(title), unesc(html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] || ''));
    }
    // 다른 생성기가 넣은 Organization의 sameAs가 텔레그램 하나뿐이면 전체 채널로 바꾼다
    html = html.replace(/"sameAs":\["https:\/\/t\.me\/leeandnote"\]/g, '"sameAs":' + JSON.stringify(channelLinks));
    if (route === '/' && !/"WebSite"/.test(html)) html = html.replace(/<\/head>/i, `<script type="application/ld+json">${JSON.stringify(HOME_SCHEMA)}</script></head>`);
    // og/twitter/canonical을 확정된 title·description으로 다시 맞춘다
    html = metadata(html, relative).replace(/(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i, (_, a, b, c) => a + b.replace(/\n\s*\n+/g, '\n') + c);
    if (html !== before) { fs.writeFileSync(file, html); changed++; }
  }
  return {changed, ruled};
}

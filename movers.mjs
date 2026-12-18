// 등락 종목과 그날 뉴스: 최근 거래일마다 크게 오르고 내린 종목, 그날 제목에 종목명이 들어간 뉴스, 그날 공시.
// 데이터는 이미 모아 둔 것(가격·뉴스·공시)만 쓴다. 뉴스는 제목과 링크만 보여준다.
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {escapeHtml as e} from './renewal_search.mjs';
import {trendUniverse, readPrices, stockBadge, useLogos} from './stock_trend.mjs';
import {recentDisclosures} from './home_column.mjs';
import {pageHtml, writePage} from './note_series.mjs';

export const MOVERS_VERSION = '20261206b';
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const kstDay = iso => new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(0, 10);
const squash = s => String(s || '').replace(/\s+/g, '').toLowerCase();
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export const dayLabel = d => { const t = new Date(d + 'T00:00:00Z'); return `${d.slice(5).replace('-', '.')} (${WEEK[t.getUTCDay()]})`; };
export const pct = v => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

// 그날 기사 중 제목에 종목명이 들어간 것만, 같은 이야기는 하나로
export function headlinesFor(items, name, day, limit = 3) {
  const key = squash(name), seen = new Set(), out = [];
  for (const n of [...items].sort((a, b) => String(b.date).localeCompare(String(a.date)))) {
    if (kstDay(n.date) !== day || !squash(n.title).includes(key)) continue;
    const sig = squash(n.title).replace(/[^가-힣a-z0-9]/g, '').slice(0, 10);
    if (seen.has(sig)) continue;
    seen.add(sig); out.push({title: n.title, url: n.url, publisher: n.publisher || ''});
    if (out.length >= limit) break;
  }
  return out;
}

export function moversData(dir, {days = 5, top = 30, minMove = 0.005, universe = trendUniverse(dir)} = {}) {
  if (!universe.length) return [];
  const base = readPrices(dir, '005930');
  const dates = base.map(r => r.date).slice(-(days + 1));
  if (dates.length < 2) return [];
  const disc = new Map();
  for (const x of recentDisclosures(dir)) {
    const k = `${x.code}|${String(x.date).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')}`;
    if (!disc.has(k)) disc.set(k, []);
    if (disc.get(k).length < 3) disc.get(k).push({kind: x.kind, text: x.text});
  }
  const stocks = universe.map(u => {
    const prices = readPrices(dir, u.code);
    return {...u, close: new Map(prices.map(r => [r.date, r.close])), base: new Map(prices.filter(r => r.base).map(r => [r.date, r.base])), dates: prices.map(r => r.date), news: readJson(path.join(dir, 'data/news', u.code + '.json'), {}).items || []};
  });
  const out = [];
  for (let i = 1; i < dates.length; i++) {
    const day = dates[i];
    const rows = [];
    for (const s of stocks) {
      const now = s.close.get(day);
      const k = s.dates.indexOf(day);
      if (!Number.isFinite(now) || k < 1) continue;
      const prevDate = s.dates[k - 1];
      if (Date.parse(day) - Date.parse(prevDate) > 7 * 86400000) continue; // 가격이 비어 있던 구간은 건너뛴다
      const chg = now / (s.base.get(day) || s.close.get(prevDate)) - 1; // 기준가가 있으면 기준가 대비(네이버·HTS 등락률과 같게)
      if (!Number.isFinite(chg) || Math.abs(chg) < minMove) continue;
      rows.push({code: s.code, name: s.name, market: s.market, close: now, chg});
    }
    const pick = list => list.slice(0, top).map(r => ({...r, news: headlinesFor(stocks.find(s => s.code === r.code).news, r.name, day), disc: disc.get(`${r.code}|${day}`) || []}));
    out.push({date: day, label: dayLabel(day), count: rows.length,
      up: pick(rows.filter(r => r.chg > 0).sort((a, b) => b.chg - a.chg)),
      down: pick(rows.filter(r => r.chg < 0).sort((a, b) => a.chg - b.chg))});
  }
  return out.reverse(); // 최근 날짜가 먼저
}

const won = v => Math.round(v).toLocaleString('ko-KR');
function rowHtml(r, day, {rank, compact}) {
  const href = `/stock/${r.code}/#trend-${day}`;
  const lead = r.news[0];
  const disc = r.disc.map(d => `<span class="mv-disc"><b>${e(d.kind)}</b>${e(d.text)}</span>`).join('');
  const head = `<span class="mv-rank">${rank}</span>${stockBadge(r.code, r.name, 'stock-badge mv-badge')}<span class="mv-name"><strong>${e(r.name)}</strong><small>${e(r.code)} · ${e(r.market)}</small></span><span class="mv-chg ${r.chg > 0 ? 'is-up' : 'is-down'}">${pct(r.chg)}<small>${won(r.close)}원</small></span>`;
  const story = lead ? `<span class="mv-lead">${e(lead.title)}<small>${e(lead.publisher)}</small></span>` : `<span class="mv-lead is-empty">${r.disc.length ? '관련 뉴스 없음 · 이날 공시 있음' : '제목에 종목명이 들어간 뉴스가 없어요'}</span>`;
  if (compact) return `<li><a class="mv-row" href="${e(href)}">${head}${story}${disc ? `<span class="mv-discs">${disc}</span>` : ''}</a></li>`;
  const more = r.news.map(n => `<li><a href="${e(n.url)}" target="_blank" rel="noopener noreferrer nofollow">${e(n.title)}</a><small>${e(n.publisher)}</small></li>`).join('');
  return `<li><details class="mv-item"><summary class="mv-row">${head}${story}<span class="mv-chev" aria-hidden="true"></span></summary>
<div class="mv-more">${more ? `<p class="mv-label">이날 기사</p><ul class="mv-news">${more}</ul>` : ''}${disc ? `<p class="mv-label">이날 공시</p><div class="mv-discs">${disc}</div>` : ''}<a class="mv-go" href="${e(href)}">차트 타임라인에서 이날 보기 →</a></div></details></li>`;
}

// 메인 섹션: 가장 최근 거래일, 상승·하락 5개씩
export function moversSectionHtml(data, {limit = 5} = {}) {
  const d = data[0];
  if (!d || (!d.up.length && !d.down.length)) return '';
  const list = (rows, k) => `<ol class="mv-list" role="tabpanel" id="mv-home-${k}" aria-labelledby="mv-home-tab-${k}"${k === 'down' ? ' hidden' : ''}>${rows.slice(0, limit).map((r, i) => rowHtml(r, d.date, {rank: i + 1, compact: true})).join('')}</ol>`;
  return `<section id="home-movers" class="hd-section home-movers" aria-labelledby="home-movers-title">
<div class="hd-section-heading"><div><p class="hd-eyebrow">MARKET MOVERS · ${e(d.label)}</p><h2 id="home-movers-title">지난 장, 크게 움직인 종목과 공시·뉴스</h2></div><a href="/movers/">전체 보기 →</a></div>
<div class="ins-tabs mv-tabs" role="tablist" aria-label="상승·하락"><button type="button" role="tab" id="mv-home-tab-up" aria-controls="mv-home-up" aria-selected="true">많이 오른 종목</button><button type="button" role="tab" id="mv-home-tab-down" aria-controls="mv-home-down" aria-selected="false" tabindex="-1">많이 내린 종목</button></div>
${list(d.up, 'up')}${list(d.down, 'down')}
<p class="mv-note">${e(d.label)} 종가 기준 · 차트 타임라인 종목 중 · 뉴스는 제목에 종목명이 들어간 기사만 · 누르면 그날 차트로 이동</p>
</section>`;
}

// /movers/ 페이지 본문
export function moversPageBody(data) {
  const days = data.filter(d => d.up.length || d.down.length);
  const tabs = days.map((d, i) => `<button type="button" role="tab" id="mv-day-${d.date}" aria-controls="mv-panel-${d.date}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>${e(d.label)}</button>`).join('');
  const panel = (d, i) => `<div class="mv-day" role="tabpanel" id="mv-panel-${d.date}" aria-labelledby="mv-day-${d.date}"${i ? ' hidden' : ''}>
<div class="mv-cols"><section><h2 class="is-up">많이 오른 종목 <small>${d.up.length}</small></h2><ol class="mv-list">${d.up.map((r, k) => rowHtml(r, d.date, {rank: k + 1})).join('')}</ol></section>
<section><h2 class="is-down">많이 내린 종목 <small>${d.down.length}</small></h2><ol class="mv-list">${d.down.map((r, k) => rowHtml(r, d.date, {rank: k + 1})).join('')}</ol></section></div></div>`;
  return `<header class="stock-heading mv-heading"><p>MARKET MOVERS</p><h1>등락 종목과 그날 뉴스</h1><p>최근 거래일마다 크게 오르고 내린 종목과, 그날 나온 뉴스·공시를 함께 봅니다. 줄을 누르면 기사와 공시가 펼쳐지고, 차트 타임라인에서 그날로 바로 갈 수 있어요.</p></header>
<div class="mv-days" role="tablist" aria-label="거래일">${tabs}</div>
${days.map(panel).join('')}
<p class="mv-foot">등락률은 전 거래일 종가 대비이며 차트 타임라인 종목(코스피 약 400 · 코스닥 약 600, 시가총액·거래대금 상위) 안에서 계산합니다. 뉴스는 제목에 종목명이 들어간 기사의 제목과 링크만 보여주며, 기사가 등락의 원인이라는 뜻은 아닙니다. 투자 권유가 아닙니다.</p>`;
}

export function buildMovers(dir) {
  useLogos(dir);
  const data = moversData(dir);
  if (!data.length) return {days: 0, home: false};
  const desc = '최근 거래일마다 크게 오르고 내린 종목과 그날 나온 뉴스·공시를 함께 봅니다.';
  writePage(dir, '/movers/', pageHtml('등락 종목과 그날 뉴스', '/movers/', moversPageBody(data), {'@context': 'https://schema.org', '@type': 'CollectionPage', name: '등락 종목과 그날 뉴스', url: 'https://leeandnote.com/movers/'}, desc, false)
    .replace('</head>', `<link rel="stylesheet" href="/stock-trend.css?v=20261212a"><link rel="stylesheet" href="/movers.css?v=${MOVERS_VERSION}"><script type="module" src="/movers.mjs?v=${MOVERS_VERSION}"></script></head>`));
  // 메인: 공시 데이터 바로 위
  const file = path.join(dir, 'index.html');
  let home = false;
  if (fs.existsSync(file)) {
    const {document: d} = parseHTML(fs.readFileSync(file, 'utf8'));
    d.querySelector('#home-movers')?.remove();
    const html = moversSectionHtml(data);
    const anchor = d.querySelector('#report-data');
    if (html && anchor) {
      anchor.insertAdjacentHTML('beforebegin', html);
      fs.writeFileSync(file, d.toString());
      home = true;
    }
  }
  return {days: data.length, home, up: data[0]?.up.length || 0, withNews: data[0] ? [...data[0].up, ...data[0].down].filter(r => r.news.length).length : 0};
}

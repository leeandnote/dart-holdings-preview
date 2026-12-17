// 업종별 리포트(무료 7 + 기업용 샘플 8) 공통 도구와 실행기.
// 사용: import { buildAll } from "./sector_reports.mjs"; await buildAll(출력폴더)
import fs from 'node:fs';
import path from 'node:path';
import { sbars, lineChart, printDoc, findChrome, renderPdf, readJSON, e, fmt, pct, sum, day, EUR_RATE, COUNTRY, family, DISCLAIMER } from './research_pages.mjs';
export { sbars, lineChart, e, fmt, pct, sum, day, DISCLAIMER };

export const ymF = s => s ? `${String(s).slice(0, 4)}.${String(s).replace(/\D/g, '').slice(4, 6)}` : '';
export const ymK = s => s ? `${String(s).slice(0, 4)}년 ${+String(s).replace(/\D/g, '').slice(4, 6)}월` : '';
export const usdM = v => v === 0 ? '매출 없음' : Math.abs(v) < 5e4 ? '$0.1M 미만' : `$${fmt(v / 1e6, Math.abs(v) < 1e7 ? 1 : 0)}M`;
export const usdB = v => v >= 1e10 ? `$${fmt(v / 1e9)}B` : v >= 1e9 ? `$${fmt(v / 1e9, 1)}B` : `$${fmt(v / 1e6)}M`;
export const growth = (a, b) => b ? (a / b - 1) * 100 : null;
export const J = readJSON;

// ---------- 관세청 품목별 국가별 수출입 ----------
const tradeCache = {};
export function trade(hsList, { match = null, flow = 'exp' } = {}) {
  const rows = [];
  for (const h of hsList) {
    const t = tradeCache[h] ||= readJSON(`data/trade/kr/${h}.json`);
    if (t) rows.push(...t.rows.filter(r => !match || match.test(r.hs)));
  }
  const k = flow === 'imp' ? 'impUsd' : 'expUsd', kg = flow === 'imp' ? 'impKg' : 'expKg';
  const yms = [...new Set(rows.map(r => r.ym))].sort();
  const mon = {}; for (const r of rows) mon[r.ym] = (mon[r.ym] || 0) + r[k];
  const lastYm = yms.at(-1), l12 = new Set(yms.slice(-12)), p12 = new Set(yms.slice(-24, -12));
  const tot = set => sum(rows.filter(r => set.has(r.ym)).map(r => r[k]));
  const byCountry = set => { const o = {}; for (const r of rows.filter(r => set.has(r.ym))) o[r.countryName] = (o[r.countryName] || 0) + r[k]; return o; };
  const byHs = set => { const o = {}; for (const r of rows.filter(r => set.has(r.ym))) o[r.hs] = (o[r.hs] || 0) + r[k]; return o; };
  const kgOf = set => sum(rows.filter(r => set.has(r.ym)).map(r => r[kg] || 0));
  const year = y => new Set(yms.filter(m => m.startsWith(y)));
  const ytd = y => new Set(yms.filter(m => m.startsWith(y) && m.slice(4) <= lastYm.slice(4)));
  const L12 = tot(l12), P12 = tot(p12);
  const prevYm = lastYm ? `${+lastYm.slice(0, 4) - 1}${lastYm.slice(4)}` : null;
  return { rows, yms, mon, lastYm, l12, p12, L12, P12, yoy12: growth(L12, P12), byCountry, byHs, kgOf, year, ytd, tot,
    lastMon: mon[lastYm], lastYoy: growth(mon[lastYm], mon[prevYm]),
    roll12: () => yms.slice(11).map((m, i) => ({ date: ymF(m), value: sum(yms.slice(i, i + 12).map(x => mon[x])) / 1e6 })),
    monthly: n => yms.slice(-n).map(m => ({ date: ymF(m), value: mon[m] / 1e6 })),
    topCountries: (set, n = 10) => { const o = byCountry(set), t = sum(Object.values(o)); return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([c, v]) => [c, v / 1e6, `${fmt(v / t * 100, 1)}%`]); },
    share: (set, c) => { const o = byCountry(set), t = sum(Object.values(o)); return t ? (o[c] || 0) / t * 100 : 0; },
    growers: (n = 8, min = 5e6) => { const a = byCountry(l12), b = byCountry(p12); return Object.entries(a).filter(([c, v]) => v >= min && b[c] > min / 4).map(([c, v]) => [c, growth(v, b[c]), v]).sort((x, y) => y[1] - x[1]).slice(0, n); } };
}

// ---------- SEC XBRL ----------
const secCache = {};
export const sec = t => secCache[t] ||= readJSON(`data/sec/companies/${t}.json`);
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
export function secQ(t, metric = 'revenue') {
  const v = (sec(t)?.financials?.[metric]?.values || []).filter(x => x.start && days(x.start, x.end) > 80 && days(x.start, x.end) < 100);
  const by = {}; for (const x of v) by[x.end] = x; const q = Object.values(by).sort((a, b) => a.end.localeCompare(b.end));
  const last = q.at(-1); if (!last || last.end < '2026-01-01') return null; // 오래된 공시(20-F 제출사 등)는 비교에서 제외
  const prev = q.find(x => Math.abs(days(x.end, last.end) - 364) < 20);
  return { end: last.end, val: last.val, prev: prev?.val, yoy: prev ? growth(last.val, prev.val) : null };
}
export function secBacklog(t) {
  const v = (sec(t)?.financials?.backlog?.values || []).filter(x => !x.start).sort((a, b) => a.end.localeCompare(b.end));
  const last = v.at(-1); if (!last || last.end < '2026-01-01' || last.val < 5e8) return null; // 다른 항목이 잡힌 소액 잔고 제외
  const prev = v.find(x => Math.abs(days(x.end, last.end) - 364) < 20);
  const g = prev ? growth(last.val, prev.val) : null; return { end: last.end, val: last.val, yoy: g != null && Math.abs(g) < 300 ? g : null };
}
export const secName = t => sec(t)?.name || t;

// ---------- EDINET (반기 매출 전년 대비) ----------
export function edinetHalf(code) {
  const c = readJSON(`data/edinet/companies/${code}.json`); const r = (c?.reports || []).find(x => x.type === '반기보고서' && x.financials?.revenue?.InterimDuration);
  if (!r) return null; const rv = r.financials.revenue, cur = rv.InterimDuration?.consolidated ?? rv.InterimDuration?.nonConsolidated, prv = rv.Prior1InterimDuration?.consolidated ?? rv.Prior1InterimDuration?.nonConsolidated;
  const op = r.financials.operatingIncome?.InterimDuration?.consolidated;
  const short = (s => /[a-z]/.test(s) ? s : s.toLowerCase().replace(/\b\w+/g, w => w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))(String(c.nameEn || c.name).replace(/[,\s]*(CO\.|COMPANY|Company|CORPORATION|Corporation|corporation|Ltd|LTD|LIMITED|Limited|HOLDINGS|Holdings|Inc).*$/, '').trim());
  return { name: c.nameEn || c.name, short, jp: c.name, cur, prv, yoy: growth(cur, prv), op, submitted: r.submitted?.slice(0, 10), start: r.periodStart };
}

// ---------- 대만 MOPS 월매출 ----------
export function tw(code) {
  const c = readJSON(`data/global/tw/companies/${code}.json`); if (!c) return null;
  const m = Object.keys(c.months).sort(), last = m.at(-1), L3 = m.slice(-3), P3 = L3.map(x => `${+x.slice(0, 4) - 1}${x.slice(4)}`);
  const s = k => sum(k.map(x => c.months[x]?.rev || 0));
  return { name: c.name, role: c.role, last, yoy: c.months[last].yoy, ytdYoy: c.months[last].ytdYoy, q3yoy: growth(s(L3), s(P3)), note: c.months[last].note,
    series: n => m.slice(-n).map(x => ({ date: x.replace('-', '.'), value: c.months[x].rev / 1e6 })) };
}
export function twIndustry(ind = '半導體業') {
  const t = readJSON('data/global/tw/industries.json'); const m = Object.keys(t.months).sort().filter(x => t.months[x][ind]);
  return { last: m.at(-1), cur: t.months[m.at(-1)][ind], series: n => m.slice(-n).map(x => ({ date: x.replace('-', '.'), value: t.months[x][ind].rev / 1e6 })) };
}

// ---------- 지표 ----------
export function ind(p, n = 36) { const s = readJSON(p); const v = (s?.values || []).filter(x => x.value != null && x.value !== '-'); const last = v.at(-1), prev = v.at(-13);
  return { label: s?.label, last: last && { ...last, date: String(last.date).slice(0, 7).replace("-", ".") }, yoy: last && prev ? growth(+last.value, +prev.value) : null, series: v.slice(-n).map(x => ({ date: String(x.date).slice(0, 7).replace('-', '.'), value: +x.value })) }; }

// ---------- EU TED ----------
export function ted(key, { min = 5e6, cap = 5e8, months = 12, filter = null } = {}) {
  const t = readJSON(`data/sectors/ted/${key}.json`); if (!t) return null;
  const from = day(new Date(Date.now() - months * 30.4 * 864e5));
  const all = t.notices.map(n => ({ ...n, eur: n.value && EUR_RATE[n.currency] ? n.value * EUR_RATE[n.currency] : null, fams: [...new Set((n.winners || []).map(family))] })).filter(n => n.date >= from && (!filter || filter(n)));
  const big = all.filter(n => n.eur >= min && n.eur < cap);
  const by = (f) => { const o = {}; for (const n of big) for (const k of f(n)) { const x = o[k] ||= { v: 0, c: 0 }; x.v += n.eur / Math.max(1, f(n).length); x.c++; } return Object.entries(o).sort((a, b) => b[1].v - a[1].v).map(([k, x]) => [k, x.v / 1e6, `${x.c}건`]); };
  const oldest = t.notices.reduce((m, n) => n.date < m ? n.date : m, day(new Date()));
  return { all, big, total: sum(big.map(n => n.eur)), from, oldest, kr: all.filter(n => n.korean), byWinner: () => by(n => n.fams.length ? n.fams : ['(낙찰사 미기재)']), byCountry: () => by(n => [COUNTRY[n.country] || n.country]) };
}
// 유럽 원전 낙찰: 원전 본공사·핵연료만 (가스발전·보일러·의료용 동위원소 제외)
export function nucTed(months = 12) {
  const t = readJSON('data/sectors/ted/nuclear.json'); if (!t) return [];
  const from = day(new Date(Date.now() - months * 30.4 * 864e5));
  const R = /nucle|jadern|jądrow|atomov|\bCNE\b|reaktor|reactor|Dukovan|Temel[ií]n|Paks|Cernavod|Kozlodu|Mochovce|Bohunic|Krško|Olkiluot|Forsmark|Ringhals|Oskarshamn|Loviisa|Flamanville|Borssele/i;
  return t.notices.filter(n => n.date >= from && ((n.cpv || []).some(c => c.startsWith('45251110')) || R.test(n.title || '')) && !(n.cpv || []).some(c => /^33|^09344/.test(c)) && !/nemocnic|hospital|\bASL\b|szpital|klinik|kórház|ospedal/i.test(n.buyer || ''))
    .map(n => ({ ...n, eur: n.value && EUR_RATE[n.currency] ? n.value * EUR_RATE[n.currency] : null })).sort((a, b) => (b.eur || 0) - (a.eur || 0));
}
export const nucName = n => /Cernavod/i.test(n.title) ? '루마니아 체르나보다 1호기 수명연장' : /Dukovan/i.test(n.title) ? '체코 두코바니 신규 원전' : /Paks/i.test(n.title) ? '헝가리 팍스 2호' : `${COUNTRY[n.country] || n.country} 원전 공사`;
export const tedTitle = n => String(n.title || '').replace(/^[^–]+–\s*/, '').slice(0, 46);

// ---------- 미국 연방 조달(USAspending) ----------
export function usasp(key) { const u0 = readJSON(`data/sectors/usaspending/${key}.json`); if (!u0) return null; const u = { ...u0, awards: (u0.awards || []).filter(a => !/OILBANK|TOTALENERGIES|PETROCHEM|HOTELS/i.test(a.recipient || '')) };
  return { name: u.kr || u.query, n: u.awards.length, total: sum(u.awards.map(a => a.usd)), top: [...u.awards].sort((a, b) => b.usd - a.usd), from: u.from, to: u.to, agencies: (() => { const o = {}; for (const a of u.awards) o[a.subAgency || a.agency] = (o[a.subAgency || a.agency] || 0) + a.usd; return Object.entries(o).sort((a, b) => b[1] - a[1]); })() }; }

// ---------- 페이지 조립 ----------
export const findings = list => list.map(([h, p], i) => `<div class="find"><span class="n">${String(i + 1).padStart(2, '0')}</span><h3>${h}</h3><p>${p}</p></div>`).join('');
export const chart = (title, html, src) => `<div class="ex"><span class="tt">${title}</span></div>${html}${src ? `<p class="src">${src}</p>` : ''}`;
export const table = (head, rows, { cls = '', right = [] } = {}) => `<table class="${cls}"><thead><tr>${head.map((h, i) => `<th${right.includes(i) ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr${r.me ? ' class="me"' : ''}>${r.map((c, i) => `<td class="${i === 0 ? 'b' : ''}${right.includes(i) ? ' r nw' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
export const notes = list => `<div class="grid2" style="margin-top:5mm">${list.map(([h, p]) => `<div class="nb"><b>${h}</b><p>${p}</p></div>`).join('')}</div>`;
export const signed = v => v == null ? '–' : `<span style="color:${v >= 0 ? '#C8461B' : '#0F62FE'};font-weight:600">${pct(v)}</span>`;
export const AD_FREE = `<div class="ad"><b>기업 맞춤 리포트</b><p>이 리포트를 귀사와 경쟁사 중심으로 추린 월간 PDF, 자사 vs 한·미·일·대만 경쟁사 비교 리포트를 만들어 드립니다.</p><p>leeandnote.com/research/enterprise · 카카오톡 open.kakao.com/me/leeandnote</p></div>`;
export const AD_PAID = `<div class="ad"><b>이 샘플은 업종 공통판입니다</b><p>실제 납품본은 귀사를 기준으로 경쟁사·고객사·지역을 다시 고르고, 귀사 IR 일정에 맞춰 매월 또는 분기마다 갱신합니다. 투자 의견과 목표주가는 다루지 않습니다.</p><p>leeandnote.com/research/enterprise · 카카오톡 open.kakao.com/me/leeandnote</p></div>`;
export function methodPage(rows, caveats, paid) {
  return { kick: 'METHOD', h1: '작성 기준과 출처',
    body: `<p class="body">모든 숫자는 누구나 확인할 수 있는 공개 원자료에서 가져왔고, 차트와 표는 리앤노트가 숫자를 받아 새로 만들었습니다. 데이터는 매일 자동으로 모으며, 이 PDF는 데이터가 갱신될 때마다 다시 만들어집니다.</p>
${table(['항목', '출처', '기준'], rows)}${notes([...caveats, ['투자 권유 아님', '정보 정리 자료이며 매수·매도 의견과 목표주가를 다루지 않습니다.']].slice(0, 4))}${paid ? AD_PAID : AD_FREE}` };
}
export function meta(o) {
  const updated = day(new Date());
  return { grade: o.tier === 'paid' ? 'deep' : 'tracker', updated, footL: o.tier === 'paid' ? '기업용 샘플 · 투자 권유 아님' : '무료 공개본 · 투자 권유 아님',
    footR: `데이터 기준 ${updated} · 출처 ${o.sources}`, description: o.subtitle, ...o };
}

// ---------- 실행 ----------
export async function buildAll(outDir, only = []) {
  const { FREE } = await import('./sector_reports_free.mjs');
  const { PAID } = await import('./sector_reports_paid.mjs');
  outDir = path.resolve(outDir); const chrome = findChrome(), out = [];
  for (const fn of [...FREE, ...PAID]) {
    let r; try { r = fn(); } catch (err) { console.error('FAIL', fn.name, err.stack); continue; }
    if (!r || (only.length && !only.includes(r.slug))) continue;
    const dir = path.join(outDir, r.slug); fs.mkdirSync(dir, { recursive: true });
    const html = { full: printDoc(r), cover: printDoc(r, { coverOnly: true }) };
    fs.writeFileSync(path.join(dir, 'doc.html'), html.full);
    let pdf = false; if (chrome) { try { pdf = renderPdf(chrome, html, path.join(dir, `${r.slug}.pdf`), path.join(dir, 'cover.png')); } catch (err) { console.error('PDF', r.slug, err.message); } }
    out.push({ slug: r.slug, tier: r.tier, sector: r.sector, title: r.title, summary: r.summary, pages: r.pages.length + 1, pdf, hook: r.hook, kpis: r.kpis });
    console.log(r.slug, r.pages.length + 1, pdf);
  }
  fs.writeFileSync(path.join(outDir, 'reports.json'), JSON.stringify(out, null, 1));
  return out;
}

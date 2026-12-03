import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {articleCatalog} from './related_articles.mjs';
import {disclosureRecords, escapeHtml as e} from './renewal_search.mjs';
import {pageHtml, writePage} from './note_series.mjs';

export const dailyLabels = {'5percent':'5%보고',executives:'임원보고',contracts:'수주', 'major-events':'투자판단'};
const finite = n => typeof n === 'number' && Number.isFinite(n);
const number = n => n.toLocaleString('ko-KR', {maximumFractionDigits:2});
const name = s => String(s || '').replace(/[()[\]{}]/g, '').replace(/\s+/g, ' ').trim();
export function dailyCopy(category, date, rows) {
  const unique = [...new Map(rows.map(r => [r.receiptNo || r.url, r])).values()];
  const metric = r => category === 'contracts' ? (finite(r.amount) ? `${number(r.amount / 1e8)}억원` : '')
    : category === 'executives' ? (finite(r.shareDelta) ? `${r.shareDelta > 0 ? '+' : ''}${number(r.shareDelta)}주` : '')
    : category === '5percent' ? (finite(r.cur) ? `${number(r.cur)}%` : '') : '';
  const magnitude = r => Math.abs(category === 'contracts' ? r.amount || 0 : category === 'executives' ? r.shareDelta || 0 : r.delta || 0);
  const sorted = [...unique].sort((a,b) => magnitude(b)-magnitude(a));
  const top = [], seen = new Set();
  for (const r of sorted) if (!seen.has(r.code || r.name)) {seen.add(r.code || r.name); top.push(r);}
  const prefix = `${date.slice(5,7)}.${date.slice(8,10)} ${dailyLabels[category]} ${unique.length}건`;
  const first = top[0] ? `${name(top[0].name)} ${metric(top[0])}`.trim() : '';
  const second = top[1] ? name(top[1].name) : '';
  let suffix = [first,second].filter(Boolean).join('·') + (unique.length > Math.min(2,top.length) ? ' 외' : '');
  const budget = 40-prefix.length-1;
  if(suffix.length>budget) suffix = suffix.slice(0,budget-1).trimEnd()+'…';
  const selected = top.slice(0,4);
  const details = selected.map(r => {
    const ratio = category === 'contracts' ? r.ratio : category === 'executives' ? r.cur : r.delta;
    const unit = category === '5percent' ? '%p' : '%';
    return `${name(r.name)} ${metric(r)}${finite(ratio)?`(${number(ratio)}${unit})`:''}`.trim();
  }).join(' · ');
  const receipt = `${Number(date.slice(5,7))}월 ${Number(date.slice(8,10))}일 접수`;
  return {title:prefix+(suffix?'｜'+suffix:''), description:`${receipt} · ${details}${unique.length>selected.length?` 외 ${unique.length-selected.length}건`:''}.`, count:unique.length};
}

function sourceRows(dir) {
  const rows = disclosureRecords(dir).map(r=>({...r,category:r.category==='5%보고'?'5percent':'executives'}));
  const file=path.join(dir,'data/disclosure_signals.json');
  if(fs.existsSync(file)) for(const r of JSON.parse(fs.readFileSync(file,'utf8')).rows||[]) {
    const category=/단일판매|공급계약/.test(r['공시유형'])?'contracts':/투자판단/.test(r['공시유형'])?'major-events':null;
    if(!category||!/^\d{14}$/.test(r['접수번호'])||r['접수번호'].slice(0,8)!==r['접수일'])continue;
    rows.push({category,name:r['종목명'],code:r['종목코드'],date:r['접수일'],receiptNo:r['접수번호'],url:r.DART_URL,amount:r['계약금액'],ratio:r['매출대비비율']});
  }
  return rows;
}

export function rebuildDailyPresentation(dir,{today=new Date(Date.now()+9*3600000).toISOString().slice(0,10)}={}) {
  const rows=sourceRows(dir),cutoff=new Date(today+'T00:00:00Z');cutoff.setUTCDate(cutoff.getUTCDate()-29);
  const start=cutoff.toISOString().slice(0,10),changes=[],held=[];
  for(const page of articleCatalog(dir)) {
    if(!dailyLabels[page.group])continue;
    const {document:d}=parseHTML(fs.readFileSync(page.file,'utf8'));
    for(const script of d.querySelectorAll('script[type="application/ld+json"]')){
      const j=JSON.parse(script.textContent);
      for(const n of (Array.isArray(j)?j:j['@graph']||[j]))if(n['@type']==='BreadcrumbList')n.itemListElement=[['홈','/'],['데일리 노트','/daily/'],[dailyLabels[page.group],`/blog/${page.group}/`]].map(([name,url],i)=>({'@type':'ListItem',position:i+1,name,item:'https://leeandnote.com'+url}));
      script.textContent=JSON.stringify(j).replaceAll('<','\\u003c');
    }
    fs.writeFileSync(page.file,d.toString());
    if(page.date<start||page.date>today)continue;
    const data=rows.filter(r=>r.category===page.group&&r.date===page.date.replaceAll('-',''));
    if(!data.length){held.push(page.url);continue;}
    const copy=dailyCopy(page.group,page.date,data);
    const before=d.querySelector('h1').textContent;
    d.querySelector('h1').textContent=copy.title;d.title=copy.title+' | 리앤노트';
    for(const selector of ['meta[name="description"]','meta[property="og:description"]','meta[name="twitter:description"]'])d.querySelector(selector)?.setAttribute('content',copy.description);
    for(const selector of ['meta[property="og:title"]','meta[name="twitter:title"]'])d.querySelector(selector)?.setAttribute('content',copy.title);
    const lead=d.querySelector('.blogHero .lead');if(lead)lead.textContent=copy.description;
    d.querySelectorAll('.articleBody > .summaryBox').forEach(n=>n.remove());
    d.querySelector('.articleBody').insertAdjacentHTML('afterbegin',`<p class="summaryBox rn-daily-summary">${e(copy.description)}</p>`);
    for(const script of d.querySelectorAll('script[type="application/ld+json"]')) {
      const j=JSON.parse(script.textContent);
      for(const n of (Array.isArray(j)?j:j['@graph']||[j])) if(n['@type']==='Article') {n.headline=copy.title;n.description=copy.description;}
      script.textContent=JSON.stringify(j).replaceAll('<','\\u003c');
    }
    // Visible date text only; receipt IDs, URLs, attributes and source scripts are untouched.
    const visit=n=>{if(['SCRIPT','STYLE','CODE','PRE'].includes(n.tagName))return;for(const child of n.childNodes){if(child.nodeType===3)child.textContent=child.textContent.replace(/오늘/g,`${Number(page.date.slice(5,7))}월 ${Number(page.date.slice(8,10))}일`).replace(/\b(20\d{2})(\d{2})(\d{2})\b/g,'$1.$2.$3');else visit(child);}};
    visit(d.querySelector('article'));
    fs.writeFileSync(page.file,d.toString());changes.push({url:page.url,before,after:copy.title});
  }
  const catalog=articleCatalog(dir).filter(p=>dailyLabels[p.group]).sort((a,b)=>b.date.localeCompare(a.date)||a.group.localeCompare(b.group));
  const months=[...new Set(catalog.map(p=>p.date.slice(0,7)))];
  const body=`<header><h1>데일리 노트</h1></header><nav aria-label="접수 월">${months.map(m=>`<a href="#month-${m}">${m}</a>`).join(' · ')}</nav>${months.map(m=>`<section id="month-${m}"><h2>${m}</h2><ul>${catalog.filter(p=>p.date.startsWith(m)).map(p=>`<li><a href="${p.url}">${e(p.title)}</a></li>`).join('')}</ul></section>`).join('')}`;
  writePage(dir,'/daily/',pageHtml('데일리 노트','/daily/',body,{'@context':'https://schema.org','@type':'CollectionPage',name:'데일리 노트',url:'https://leeandnote.com/daily/'},'접수일별 5%보고, 임원보고, 수주와 투자판단 공시 요약.'));
  return {changes,held};
}

import {telegramCtaHtml} from './telegram_cta.mjs';
import {sectorOf,SECTOR_REPORTS} from './sector_map.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {disclosureRecords,escapeHtml as e} from './renewal_search.mjs';
import {signalRecords} from './renewal_data.mjs';
import {articleCatalog} from './related_articles.mjs';
import {pageHtml,writePage} from './note_series.mjs';
import {calendarData,kstToday} from './site/calendar-events.mjs';
import {useLogos,trendUniverse,readPrices,trendSection,trendEvents,stocksIndexBody,loadTrendContext} from './stock_trend.mjs';
export const stockType=r=>/대량|5%/.test(r.title||r.category||'')?'지분보고':/임원|주요주주/.test(r.title||r.category||'')?'임원보고':/공급|판매|contracts/.test(r.title||r.category||'')?'수주':/투자판단|major-events/.test(r.title||r.category||'')?'투자판단':'기타';
const date=s=>s.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
export function stockModel(rows,today){
 const cutoff=new Date(Date.parse(today+'T00:00:00Z')-89*86400000).toISOString().slice(0,10).replaceAll('-','');
 const valid=rows.filter(r=>/^[0-9A-Z]{6}$/.test(r.code)&&/^\d{14}$/.test(r.receiptNo)&&r.date===r.receiptNo.slice(0,8)&&r.date<=today.replaceAll('-','')&&r.date>=cutoff);
 const groups=new Map();for(const r of valid){if(!groups.has(r.code))groups.set(r.code,new Map());const data=groups.get(r.code);if(r.historyOnly&&data.has(r.receiptNo))continue;data.set(r.receiptNo,data.get(r.receiptNo)?.historyOnly?r:{...r,...data.get(r.receiptNo)});}
 return [...groups].map(([code,data])=>({code,name:[...data.values()][0].name,rows:[...data.values()].sort((a,b)=>b.receiptNo.localeCompare(a.receiptNo)),noindex:data.size<3}));
}
// 1년치 공시 목록(backfill_trend_history.mjs가 만든 것): 차트 타임라인에만 더한다
export function trendHistory(dir,code){const f=path.join(dir,'data/trend-history',code+'.json');if(!fs.existsSync(f))return null;try{const j=JSON.parse(fs.readFileSync(f,'utf8'));return {from:j.from,rows:(j.rows||[]).filter(r=>/^\d{8}$/.test(r.date))};}catch{return null;}}
const changeLine=r=>{const who=String(r.reporter||'').replace(/\s+/g,' ').trim();const v=Number.isFinite(r.shareDelta)?`보유주식수 ${r.shareDelta>0?'+':''}${r.shareDelta.toLocaleString('ko')}주`:Number.isFinite(r.delta)?`보유비율 ${r.delta>0?'+':''}${r.delta}%p`:'';return [who,v].filter(Boolean).join(' · ');};
export function readStockSchedules(dir){const f=path.join(dir,'data/stock-schedules.json');if(!fs.existsSync(f))return [];try{return (JSON.parse(fs.readFileSync(f,'utf8')).events||[]).filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v.date)&&/^\d{14}$/.test(v.receiptNo||''));}catch{return [];}}
const md=d=>`${Number(d.slice(5,7))}.${Number(d.slice(8,10))}`;
const wd=d=>'일월화수목금토'[new Date(d+'T00:00:00Z').getUTCDay()];
// 종목 일정: DART 원문에서 뽑은 날짜(공시 링크) + 달력의 종목 관련 일정
export function scheduleSection(own,calendarEvents=[],name=''){
 const items=[...own.map(v=>({date:v.date,time:v.time,label:v.label,href:v.url,external:true,note:'DART 공시 원문'})),...calendarEvents.map(v=>({date:v.date,label:v.title,href:`/calendar?date=${v.date}`,note:'주요일정'}))].sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));
 if(!items.length)return '';
 return `<section class="stock-schedule"><h2>다가오는 일정 <small>${items.length}건</small></h2><ul>${items.map(v=>`<li><time datetime="${v.date}">${md(v.date)} (${wd(v.date)})${v.time?` ${e(v.time)}`:''}</time><a href="${e(v.href)}"${v.external?' target="_blank" rel="noopener noreferrer"':''}>${e(v.label)}</a><span>${v.note}</span></li>`).join('')}</ul><p>회사가 공시한 날짜 기준입니다. 일정은 정정공시로 바뀔 수 있으니 원문을 확인하세요.${name?` <a href="/calendar?q=${encodeURIComponent(name)}#stock-schedule">주요일정에서 보기 →</a>`:''}</p></section>`;
}
// 종목 업종 → 업종 리포트 링크(무료 리포트·기업용 샘플). 업종 코드는 build_stock_industry.mjs가 모은다.
function researchLinker(dir){
 let codes={};try{codes=JSON.parse(fs.readFileSync(path.join(dir,'data/stock-industry.json'),'utf8')).codes||{};}catch{}
 return (code,name)=>{const sec=sectorOf(codes[code]),slugs=sec&&SECTOR_REPORTS[sec];if(!slugs)return '';
  return `<aside class="stock-research" style="margin:28px 0;padding:18px 20px;border:1px solid #E0E0E0;border-left:3px solid #D63F00;background:#fff"><p style="margin:0 0 4px;font-size:12px;font-weight:600;letter-spacing:.06em;color:#C8461B">SECTOR REPORT · ${e(sec)}</p><p style="margin:0 0 10px;font-size:15px;color:#161616">${e(name)}이 속한 <b>${e(sec)}</b> 업종의 해외 수주·수출·경쟁사 흐름을 리포트로 정리했습니다.</p><p style="margin:0;display:flex;flex-wrap:wrap;gap:8px 18px;font-size:14px"><a href="/research/${slugs[0]}/" style="color:#161616;font-weight:600">무료 리포트 보기 →</a><a href="/research/${slugs[1]}/" style="color:#161616;font-weight:600">기업용 샘플 보기 →</a></p></aside>`;};
}
export function buildStockPages(dir,{today=kstToday()}={}){
 const researchLink=researchLinker(dir);
 useLogos(dir);
 const rows=[...disclosureRecords(dir),...signalRecords(dir)],folder=path.join(dir,'data/corp'),coverage=new Map();
 if(fs.existsSync(folder))for(const file of fs.readdirSync(folder).filter(n=>/^[0-9A-Z]{6}\.json$/.test(n))){const cache=JSON.parse(fs.readFileSync(path.join(folder,file),'utf8'));if(cache.coverage?.from)coverage.set(cache.code,cache.coverage.from);rows.push(...cache.disclosures||[]);rows.push(...(cache.history90||[]).map(r=>({...r,name:cache.name,code:cache.code,historyOnly:true})));}
 const latest=path.join(dir,'data/latest.json');if(fs.existsSync(latest))for(const r of JSON.parse(fs.readFileSync(latest,'utf8')).rows||[])rows.push({code:r['종목코드'],name:r['종목명'],receiptNo:r['접수번호'],date:r['접수일'],title:r['보고서명']||'5%보고',url:r.DART_URL,category:'5%보고'});
 const models=stockModel(rows,today),catalog=articleCatalog(dir).filter(p=>p.group==='issues');
 const auto=path.join(dir,'data/calendar-auto.json'),calendar=calendarData(fs.existsSync(auto)?JSON.parse(fs.readFileSync(auto,'utf8')):{}).events;
 const trendCards=[],trendInfo=new Map(trendUniverse(dir).map(x=>[x.code,x]));
 const schedules=readStockSchedules(dir).filter(v=>v.date>=today);
 for(const m of models){
  const recent=m.rows.filter(r=>!r.historyOnly&&r.date>=new Date(Date.parse(today+'T00:00:00Z')-29*86400000).toISOString().slice(0,10).replaceAll('-',''));
  const changes=m.rows.filter(r=>Number.isFinite(r.shareDelta)||Number.isFinite(r.delta)).slice(0,12);
  const related=catalog.filter(p=>p.stocks.includes(m.code)||p.title.includes(m.name)).slice(0,3);
  const events=calendar.filter(v=>v.date>=today&&(v.stockCode===m.code||v.stock_code===m.code||v.code===m.code||(v.relatedStockCodes||[]).includes(m.code))).slice(0,6);
  const own=trendInfo.has(m.code)?schedules.filter(v=>v.code===m.code).slice(0,8):[];
  // 최근 공시와 지분·임원 변동을 한 목록으로: 같은 접수번호는 하나, 변동 수치는 그 공시 아래 한 줄
  const merged=[...new Map([...recent,...changes].map(r=>[r.receiptNo||r.date+r.title,r])).values()].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.receiptNo).localeCompare(String(a.receiptNo)));
  const types=[...new Set(merged.map(stockType))];
  const description=`${m.name} 최근 수집 공시 ${merged.length}건. 접수일·공시 유형·DART 원문과 지분·임원 변동을 한 목록에서 확인합니다.`;
  const tu=trendInfo.get(m.code),prices=tu?readPrices(dir,m.code):[],ctx=prices.length?loadTrendContext(dir,m.code):null,hist=tu?trendHistory(dir,m.code):null,mt=hist?{...m,rows:[...m.rows,...hist.rows.filter(r=>!m.rows.some(x=>x.receiptNo===r.receiptNo))]}:m,trend=prices.length?trendSection(mt,prices,{coverageFrom:hist?.from||coverage.get(m.code),...ctx}):'';
  if(trend)trendCards.push({code:m.code,name:m.name,market:tu.market,rank:tu.rank,close:prices.at(-1).close,chg:prices.length>1?prices.at(-1).close/prices.at(-2).close-1:null,latest:trendEvents(m.rows,prices,ctx).at(-1)});
  const body=`<header class="stock-heading"><p>${e(m.code)} / DISCLOSURES</p><h1>${e(m.name)}</h1><p>${e(description)}</p><small>기준일 ${today} · 수집된 공개 자료 기준</small></header>${trend}${researchLink(m.code,m.name)}${scheduleSection(own,events,m.name)}<section><h2>최근 공시 <small>${merged.length}건</small></h2><div class="stock-filters" role="group" aria-label="공시 유형">${['전체',...types].map((t,i)=>`<button type="button" data-stock-filter="${e(t)}" aria-pressed="${!i}">${e(t)}</button>`).join('')}</div><ul class="stock-disclosures">${merged.map(r=>`<li data-stock-type="${e(stockType(r))}"><time>${date(r.date)}</time><span>${e(stockType(r))}</span><a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.receiptNo}" target="_blank" rel="noopener noreferrer">${e(r.title||r.reason||r.category||'공시 원문')}</a>${changeLine(r)?`<p class="stock-change">${e(changeLine(r))}</p>`:''}</li>`).join('')}</ul></section>${related.length?`<section><h2>관련 인사이트</h2><ul>${related.map(p=>`<li><a href="${p.url}">${e(p.title)}</a></li>`).join('')}</ul></section>`:''}${telegramCtaHtml()}<p class="stock-disclaimer">투자 권유가 아닙니다. 수집 공시 수는 거래 횟수와 다릅니다. 주가는 시범 운영용 참고 데이터로 한국거래소 공식 시세와 다를 수 있습니다.</p>`;
  // 검색용 제목·설명: 종목명(코드) + 검색 의도(차트·공시·일정). 차트 타임라인 종목과 공시만 있는 종목을 구분한다.
  const nextEvent=own[0]?`${own[0].label}(${Number(own[0].date.slice(5,7))}월 ${Number(own[0].date.slice(8,10))}일) 등 다가오는 일정과 `:'';
  const seoTitle=trend?`${m.name} 주가 차트 · 공시·뉴스·일정 (${m.code})`:`${m.name} 공시 모음 · 지분변동·수주 (${m.code})`;
  const seoDesc=trend
   ?`${m.name} 주가 차트 위에 공시와 뉴스를 날짜별로 올려 급등·급락 이유를 봅니다. 최근 공시 ${merged.length}건, ${nextEvent}대주주·임원 지분 변동을 DART 원문과 함께 확인하세요.`
   :`${m.name}(${m.code})의 최근 공시 ${merged.length}건을 모았습니다. 5%보고·임원 지분변동·공급계약·투자판단 공시의 접수일과 핵심 변동을 DART 원문으로 확인하세요.`;
  const url=`/stock/${m.code}/`,html=pageHtml(seoTitle,url,body,{'@context':'https://schema.org','@type':'CollectionPage',name:m.name+' 공시',url:'https://leeandnote.com'+url},seoDesc,m.noindex).replace('</head>','<link rel="stylesheet" href="/stock-pages.css?v=20261212t"><script type="module" src="/stock-pages.mjs"></script>'+(trend?'<link rel="stylesheet" href="/stock-trend.css?v=20261212a"><script type="module" src="/stock-trend.mjs?v=20261212a"></script>':'')+'</head>');
  writePage(dir,url,html);
 }
 if(trendCards.length){const desc='주가 차트 위에 공시와 뉴스를 올려 그날 무슨 일이 있었는지 종목별로 봅니다.';writePage(dir,'/stocks/',pageHtml('차트 타임라인','/stocks/',stocksIndexBody(trendCards),{'@context':'https://schema.org','@type':'CollectionPage',name:'차트 타임라인',url:'https://leeandnote.com/stocks/'},desc,false).replace('</head>','<link rel="stylesheet" href="/stock-pages.css?v=20261212t"><link rel="stylesheet" href="/stock-trend.css?v=20261212a"></head>'));}
 fs.writeFileSync(path.join(dir,'data/stock-index.json'),JSON.stringify(models.map(m=>({code:m.code,name:m.name,url:`/stock/${m.code}/`}))));
 return models;
}
export function linkStockNames(dir,models){
 const codes=new Map(models.map(m=>[m.code,m])),names=new Map();for(const m of models){if(!names.has(m.name))names.set(m.name,[]);names.get(m.name).push(m);}
 const walk=folder=>fs.readdirSync(folder,{withFileTypes:true}).flatMap(n=>n.isDirectory()?walk(path.join(folder,n.name)):n.name.endsWith('.html')?[path.join(folder,n.name)]:[]);
 let count=0;
 for(const file of walk(dir)){
  const {document:d}=parseHTML(fs.readFileSync(file,'utf8'));let changed=false;
  for(const node of d.querySelectorAll('td.stock strong,td:first-child > strong,.rn-stock-chips > span,.rankName,.stockButton,.rn-ssr-table tbody th')){
   if(node.closest('a'))continue;
   const code=node.closest('td')?.querySelector('small')?.textContent.match(/^[0-9A-Z]{6}/)?.[0];
   const text=node.childNodes[0]?.textContent.trim()||node.textContent.trim(),matches=names.get(text),m=codes.get(code)||(matches?.length===1?matches[0]:null);
   if(!m)continue;
   const inside=node.querySelector('a');
   if(inside)inside.href=`/stock/${m.code}/`;
   else{const a=d.createElement('a');a.href=`/stock/${m.code}/`;a.innerHTML=node.innerHTML;if(['STRONG','TH'].includes(node.tagName)){node.innerHTML='';node.append(a);}else{a.className=node.className;node.replaceWith(a);}}
   changed=true;count++;
  }
  if(changed)fs.writeFileSync(file,d.toString());
 }
 return count;
}

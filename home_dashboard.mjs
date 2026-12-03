import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {disclosureRecords,escapeHtml as e} from './renewal_search.mjs';
import {signalRecords} from './renewal_data.mjs';
import {articleCatalog} from './related_articles.mjs';
import {calendarData,kstToday} from './site/calendar-events.mjs';
import {calendarHtml} from './site/home-calendar-model.mjs';
const groups=[['5percent','5%보고','5% 지분보고'],['executives','임원·주요주주','임원·주요주주'],['contracts','contracts','수주·공급계약'],['major-events','major-events','투자판단']];
const dayKey=d=>d.toISOString().slice(0,10).replaceAll('-','');
export function dashboardStats(rows,today){
 const end=Date.parse(today+'T00:00:00Z'),monday=new Date(end);monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
 const unique=[...new Map(rows.filter(r=>/^\d{14}$/.test(r.receiptNo)&&r.date===r.receiptNo.slice(0,8)&&r.date<=today.replaceAll('-','')).map(r=>[r.receiptNo,r])).values()];
 return {total:unique.length,from:unique.map(r=>r.date).sort()[0],weekStart:dayKey(monday),groups:groups.map(([key,category,label])=>{
  const data=unique.filter(r=>r.category===category),latest=data.map(r=>r.date).sort().at(-1),recent=data.filter(r=>r.date===latest);
  const counts=new Map();for(const r of data)counts.set(r.date,(counts.get(r.date)||0)+1);
  return {key,label,latest,count:recent.length,names:[...new Set(recent.map(r=>r.name))].slice(0,3),week:data.filter(r=>r.date>=dayKey(monday)).length,trend:Array.from({length:14},(_,i)=>{const date=dayKey(new Date(end-(13-i)*86400000));return {date,count:counts.get(date)??null};})};})};
}
export function sparkline(trend,label){
 const max=Math.max(1,...trend.map(p=>p.count||0));let paths=[],segment=[];
 trend.forEach((p,i)=>{if(p.count===null){if(segment.length)paths.push(segment);segment=[];}else segment.push(`${8+i*18},${52-p.count/max*42}`);});if(segment.length)paths.push(segment);
 return `<svg class="hd-spark" viewBox="0 0 250 60" role="img" aria-label="${e(label)} 최근 14일 수집 건수, 수집 기록이 없는 날은 공백"><path d="M8 54H242" stroke="#ddd"/>${paths.map(points=>points.length===1?`<circle cx="${points[0].split(',')[0]}" cy="${points[0].split(',')[1]}" r="2.5" fill="currentColor"/>`:`<polyline points="${points.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5"/>`).join('')}</svg>`;
}
export function barTrend(trend,label){
 const max=Math.max(1,...trend.map(p=>p.count||0));
 return `<svg class="hd-spark" viewBox="0 0 250 60" role="img" aria-label="${e(label)} 최근 14일 수집 건수, 수집 기록 없는 날은 공백"><path d="M2 54H248" stroke="#aaa"/>${trend.map((p,i)=>p.count===null?'':`<rect x="${4+i*17.5}" y="${54-p.count/max*44}" width="10" height="${p.count/max*44}" fill="currentColor"><title>${p.date} ${p.count}건</title></rect>`).join('')}</svg>`;
}
export function buildHomeDashboard(dir,{today=kstToday()}={}){
 const file=path.join(dir,'index.html'),{document:d}=parseHTML(fs.readFileSync(file,'utf8'));
 const latestFile=path.join(dir,'data/latest.json');
 const latestRows=fs.existsSync(latestFile)?(JSON.parse(fs.readFileSync(latestFile,'utf8')).rows||[]).map(r=>({receiptNo:r['접수번호'],date:r['접수일'],name:r['종목명'],category:'5%보고'})):[];
 const stats=dashboardStats([...latestRows,...disclosureRecords(dir),...signalRecords(dir)],today);
 const insights=articleCatalog(dir).filter(p=>p.group==='issues');
 const snapshot=path.join(dir,'data/calendar-auto.json'),calendar=calendarData(fs.existsSync(snapshot)?JSON.parse(fs.readFileSync(snapshot,'utf8')):{});
 const hero=d.querySelector('.rn-discovery-heading');
 if(!hero)throw Error('Homepage header missing');
 const form=hero.querySelector('form')?.outerHTML||'';
 hero.className='rn-discovery-heading hd-hero';
 hero.innerHTML=`<p class="hd-eyebrow">LEE&NOTE / DATA & INSIGHT</p><h1>공시를 <u>데이터로</u> 읽습니다</h1><p class="hd-hero-description">지분 변화부터 기업의 결정까지.<br>원문에서 찾은 숫자와 맥락을 연결합니다.</p><nav class="hd-hero-links"><a href="/5percent">공시 데이터 탐색 →</a><a href="/blog/">인사이트 읽기 →</a></nav>`;
 const metrics=[{label:'누적 수집 공시',value:stats.total},...stats.groups.map(g=>({label:`이번 주 ${g.label}`,value:g.week})),{label:'발행 인사이트',value:insights.length}].filter(m=>m.value>0);
 const strip=`<section class="hd-metrics" aria-label="공시 데이터 집계">${metrics.map(m=>`<div><span>${m.label}</span><strong data-count="${m.value}">${m.value.toLocaleString('ko')}</strong><small>${m.label==='발행 인사이트'?'편':'건'}</small></div>`).join('')}</section><p class="hd-basis">보관 데이터 기준${stats.from?' · '+stats.from.replace(/(\d{4})(\d{2})(\d{2})/,'$1.$2.$3')+'부터':''} · 중복 접수번호 제외 · 이번 주 월요일~${e(today)} (KST)</p>`;
 hero.insertAdjacentHTML('beforeend',strip);
 hero.insertAdjacentHTML('afterend',calendarHtml(calendar.events,today)+`<div class="hd-search">${form}</div>`);
 const cards=d.querySelector('.rn-category-grid');
 if(cards){cards.innerHTML=stats.groups.filter(g=>g.count>0).map(g=>`<article><h3><a href="/${g.key}">${g.label} →</a></h3><p class="hd-card-date">${g.latest.slice(4,6)}.${g.latest.slice(6)} 접수</p><strong>${g.count.toLocaleString('ko')}<small>건</small></strong>${barTrend(g.trend,g.label)}<details class="hd-trend-data"><summary>14일 수집 기록</summary><ul>${g.trend.filter(p=>p.count!==null).map(p=>`<li>${p.date.slice(4,6)}.${p.date.slice(6)} · ${p.count}건</li>`).join('')}</ul></details><p class="rn-stock-chips">${g.names.map(n=>`<span>${e(n)}</span>`).join('')}</p></article>`).join('');if(!cards.children.length)cards.closest('section').remove();}
 const process=`<section class="hd-section hd-process" aria-labelledby="hd-process-title"><p class="hd-eyebrow">FROM SOURCE TO SIGNAL</p><h2 id="hd-process-title">공시 한 건이 <u>인사이트가 되기까지</u></h2><ol>${[['01','공시 접수','DART 공식 원문'],['02','수집','접수번호·항목 정리'],['03','해설','수치와 맥락 확인'],['04','알림','텔레그램으로 전달']].map(([n,title,desc])=>`<li><small>${n}</small><h3>${title}</h3><p>${desc}</p></li>`).join('')}</ol></section>`;
 d.querySelector('.rn-subscription')?.insertAdjacentHTML('beforebegin',process);
 d.body.classList.add('hd-home');
 d.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/home-dashboard.css"><script type="module" src="/home-dashboard.mjs"></script>');
 fs.writeFileSync(file,d.toString());
 return {total:stats.total,week:stats.groups.map(g=>({category:g.key,count:g.week})),insights:insights.length};
}

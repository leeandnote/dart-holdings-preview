import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';
import {escapeHtml as e} from './renewal_search.mjs';
import {calendarData,kstToday} from './site/calendar-events.mjs';
import {upcoming} from './site/home-calendar-model.mjs';
export function reportQuestions(stocks,events,today){
 const rows=stocks.flatMap(s=>s.rows).filter(r=>!r.historyOnly),positive=rows.filter(r=>Number.isFinite(r.delta)&&r.delta>0).sort((a,b)=>b.date.localeCompare(a.date)||b.delta-a.delta)[0];
 const samsung=stocks.find(s=>s.code==='005930')?.rows.find(r=>!r.historyOnly);
 const contracts=rows.filter(r=>/contracts|공급|판매/.test(r.category||r.title||r.reason||'')).sort((a,b)=>b.date.localeCompare(a.date));
 const next=upcoming(events,today)[0],out=[];
 const receipt=r=>`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.receiptNo}`;
 const date=r=>r.date.replace(/(\d{4})(\d{2})(\d{2})/,'$1.$2.$3');
 if(positive)out.push({q:'최근, 누가 지분을 늘렸을까요?',answer:`${positive.name} · ${positive.reporter||'제출인 원문 확인'}. 보유비율이 ${positive.delta}%p 변동했습니다. 보고는 매수 외 사유를 포함할 수 있습니다.`,basis:date(positive)+' 접수',url:receipt(positive),label:'DART 원문'});
 if(samsung)out.push({q:'삼성전자 최근 공시는?',answer:samsung.title||samsung.reason||samsung.category||'최근 접수 공시를 원문에서 확인할 수 있습니다.',basis:date(samsung)+' 접수',url:receipt(samsung),label:'DART 원문'});
 if(contracts.length)out.push({q:'최근 수주 공시, 무엇을 확인할까요?',answer:`${contracts[0].name}의 ${contracts[0].reason||contracts[0].title||'수주 공시'}. 계약금액·기간과 정정 여부를 함께 확인하세요.`,basis:date(contracts[0])+' 접수',url:receipt(contracts[0]),label:'DART 원문'});
 if(next)out.push({q:'다가오는 시장 주요 일정은?',answer:next.title,basis:next.date+' · '+next.status,url:'/calendar?date='+next.date,label:'일정과 출처'});
 return out;
}
export function upgradeHomeReport(dir,stocks,{today=kstToday()}={}){
 const file=path.join(dir,'index.html'),{document:d}=parseHTML(fs.readFileSync(file,'utf8'));
 const snapshot=path.join(dir,'data/calendar-auto.json'),calendar=calendarData(fs.existsSync(snapshot)?JSON.parse(fs.readFileSync(snapshot,'utf8')):{}),questions=reportQuestions(stocks,calendar.events,today);
 const hero=d.querySelector('.hd-hero');if(!hero)return;
 const metrics=[...hero.querySelectorAll('.hd-metrics>div')],totalWeek=metrics.slice(1,-1).reduce((sum,n)=>sum+Number(n.querySelector('[data-count]')?.dataset.count||0),0);
 const stats=[metrics[0]?.outerHTML,totalWeek?`<div><span>이번 주 수집 공시</span><strong data-count="${totalWeek}">${totalWeek.toLocaleString('ko')}</strong><small>건</small></div>`:'',metrics.at(-1)?.outerHTML].filter(Boolean).join('');
 const basis=hero.querySelector('.hd-basis')?.outerHTML||'',search=d.querySelector('.hd-search');
 hero.classList.add('report-band','report-dark');hero.id='report-top';
 hero.innerHTML=`<p class="hd-eyebrow">LEE&NOTE / DISCLOSURE INTELLIGENCE</p><h1>공시를 <u>데이터로</u> 읽습니다</h1>${questions.length?`<div class="report-conversation"><div><h2 id="report-question">${e(questions[0].q)}</h2><div class="report-progress" role="group" aria-label="질문 선택">${questions.map((q,i)=>`<button type="button" data-report-question="${i}" aria-label="${e(q.q)}" aria-pressed="${i===0}"><span>${String(i+1).padStart(2,'0')}</span><i></i></button>`).join('')}</div><label class="report-auto"><input id="report-auto" type="checkbox"> 질문 자동 전환</label></div><div class="report-answer"><img src="/assets/brand/leeandnote-avatar.png" width="42" height="42" alt="리앤노트"><div><small>수집 데이터 답변</small><p id="report-answer">${e(questions[0].answer)}</p><small id="report-basis">${e(questions[0].basis)}</small><a id="report-source" href="${e(questions[0].url)}">${e(questions[0].label)} ↗</a></div></div></div>`:''}<section class="hd-metrics" aria-label="공시 데이터 집계">${stats}</section>${basis}`;
 if(search)hero.append(search);
 const data=d.querySelector('.rn-category-grid')?.closest('section');if(data){data.id='report-data';data.classList.add('report-band','report-light');hero.after(data);}
 const cal=d.querySelector('#home-calendar');if(cal&&data)data.after(cal);
 const inspection=`<section id="report-stock" class="hd-section report-band report-dark"><p class="hd-eyebrow">STOCK CHECK</p><h2>종목 하나부터, <u>원문까지</u></h2><form action="/search/" id="report-stock-form"><label for="report-stock-input">종목명 또는 종목코드</label><div><input id="report-stock-input" name="q" list="report-stock-options" autocomplete="off" required placeholder="삼성전자 또는 005930"><button aria-label="종목 조회"><img src="/assets/icons/search.svg" width="24" height="24" alt=""></button></div><datalist id="report-stock-options">${stocks.map(s=>`<option value="${e(s.name)} (${s.code})"></option>`).join('')}</datalist></form></section>`;
 (cal||data||hero).insertAdjacentHTML('afterend',inspection);
 const process=d.querySelector('.hd-process');if(process){process.id='report-verification';d.querySelector('#report-stock').after(process);process.querySelector('ol').innerHTML=[['01','수집','DART 접수번호로 정리'],['02','정정 대조','원문과 변경 내역 확인'],['03','해설','수치와 맥락 구분'],['04','출처·기준일','확인한 자료를 명시']].map(([n,t,s])=>`<li><small>${n}</small><h3>${t}</h3><p>${s}</p></li>`).join('');process.insertAdjacentHTML('beforeend','<p><a href="/editorial-policy">편집 기준 →</a> · <a href="/contact">오류 제보 →</a></p>');}
 const browser=d.querySelector('.rn-series-browser');
 if(browser){browser.id='report-insights';if(process)process.after(browser);const curation=[['disclosure','공시, 어디서부터 읽어야 할까?'],['investor','큰손의 보고에서 무엇을 볼까요?']].map(([key,title])=>{const cards=[...browser.querySelectorAll(`#series-panel-${key} .rn-note-card`)].slice(0,3);return cards.length?`<section class="report-curation"><div class="hd-section-heading"><h2>${title}</h2><a href="/series/${key}/">시리즈 전체 보기 →</a></div><div class="report-curation-grid">${cards.map(c=>c.outerHTML).join('')}</div></section>`:'';}).join('');browser.insertAdjacentHTML('beforebegin',`<section id="report-curation" class="hd-section">${curation}</section>`);}
 const latest=d.querySelector('.rn-latest-note');if(latest)latest.remove();
 const report=`<section id="report-reports" class="hd-section report-band report-dark"><p class="hd-eyebrow">RESEARCH / REPORTS</p><h2>공시의 흐름을 <u>한 장 더 깊게</u></h2><div class="report-preview"><img src="/assets/series/weekly.png" width="1200" height="630" alt="리앤노트 주간 리포트 표지 시안" loading="lazy"><div><p>데이터를 읽는 리포트를 준비하고 있습니다.</p><ul aria-label="준비 중인 제공 형식"><li>PNG</li><li>CSV</li><li>PDF</li></ul><a href="https://t.me/leeandnote">텔레그램에서 출시 소식 받기 →</a></div></div></section>`;
 d.querySelector('.rn-subscription')?.insertAdjacentHTML('beforebegin',report);
 const anchor=d.createElement('nav');anchor.className='report-anchor';anchor.setAttribute('aria-label','메인 섹션');anchor.innerHTML=[['report-data','데이터'],['home-calendar','일정'],['report-stock','종목점검'],['report-verification','검증'],['report-curation','인사이트'],['report-reports','리포트']].filter(([id])=>d.getElementById(id)).map(([id,t])=>`<a href="#${id}">${t}</a>`).join('');hero.before(anchor);
 const script=d.createElement('script');script.type='application/json';script.id='report-question-data';script.textContent=JSON.stringify(questions).replaceAll('<','\\u003c');d.body.append(script);
 d.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/home-report.css"><script type="module" src="/home-report.mjs"></script>');
 fs.writeFileSync(file,d.toString());
}

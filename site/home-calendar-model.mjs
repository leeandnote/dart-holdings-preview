import {categories,compactTiming} from './calendar-model.mjs';
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const markets={KR:'국내',US:'미국',JP:'일본',CN:'중국',GLOBAL:'글로벌'};
export function upcoming(events,today){return events.filter(v=>v.date>=today).sort((a,b)=>a.date.localeCompare(b.date)||(a.instant||'').localeCompare(b.instant||'')).slice(0,6);}
export function agendaHtml(events,today){
 return events.map(v=>{
  const days=Math.round((Date.parse(v.date)-Date.parse(today))/86400000);
  const badge=days===0?'오늘':days>0?`D-${days}`:`D+${-days}`;
  return `<li><a href="/calendar?date=${e(v.date)}"><div class="hd-event-date"><time datetime="${e(v.date)}">${e(v.date.slice(5).replace('-','.'))}</time><span>${badge}</span></div><div><div class="hd-event-meta"><span class="hd-type" data-type="${e(v.type)}">${e(v.type==='policy'?'금리·중앙은행':categories[v.category]||'산업 일정')}</span><span>${e(markets[v.region]||'글로벌')}</span></div><strong>${e(v.title)}</strong><small>${e(v.status)}${compactTiming(v)?' · '+e(compactTiming(v)):''}</small></div><span aria-hidden="true">↗</span></a></li>`;
 }).join('');
}
export function monthHtml(events,today,selected=''){
 const month=today.slice(0,7),first=new Date(month+'-01T00:00:00Z'),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 let html=['일','월','화','수','목','금','토'].map(d=>`<span class="hd-weekday">${d}</span>`).join('');
 html+='<span aria-hidden="true"></span>'.repeat(first.getUTCDay());
 for(let day=1;day<=last;day++){
  const date=month+'-'+String(day).padStart(2,'0'),rows=events.filter(v=>v.date===date),types=[...new Set(rows.map(v=>v.type))];
  html+=`<button type="button" data-date="${date}" aria-label="${day}일, ${month}, 일정 ${rows.length}개" aria-pressed="${selected===date}"${date===today?' aria-current="date"':''}><span>${day}</span><span class="hd-dots" aria-hidden="true">${types.slice(0,3).map(t=>`<i data-type="${e(t)}"></i>`).join('')}</span></button>`;
 }
 return html;
}
export function calendarHtml(events,today){
 const rows=upcoming(events,today);if(!rows.length)return '';
 return `<section id="home-calendar" class="hd-section" aria-labelledby="hd-calendar-title"><div class="hd-section-heading"><div><p class="hd-eyebrow">MARKET CALENDAR</p><h2 id="hd-calendar-title">다가오는 일정, <u>미리 보기</u></h2></div><a href="/calendar">달력 전체 보기 →</a></div><div class="hd-calendar-layout"><div class="hd-month"><h3>${today.slice(0,4)}년 ${Number(today.slice(5,7))}월</h3><div class="hd-month-grid">${monthHtml(events,today)}</div><p>날짜만 공표된 해외 행사는 현지 날짜 기준</p></div><div class="hd-agenda"><div class="hd-agenda-heading"><h3 id="hd-agenda-title">다가오는 일정</h3><button type="button" id="hd-agenda-reset" hidden>다가오는 일정 보기</button></div><ul id="hd-events" aria-live="polite">${agendaHtml(rows,today)}</ul></div></div></section>`;
}

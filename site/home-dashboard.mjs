import {fetchCalendarData,kstToday} from './calendar-events.mjs';
import {upcoming,agendaHtml,monthHtml,calendarHtml} from './home-calendar-model.mjs';
const today=kstToday(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const data=await fetchCalendarData();
let section=document.querySelector('#home-calendar');
if(!upcoming(data.events,today).length){section?.remove();}
else{
 if(!section){document.querySelector('.hd-hero')?.insertAdjacentHTML('afterend',calendarHtml(data.events,today));section=document.querySelector('#home-calendar');}
 if(section){
  const grid=section.querySelector('.hd-month-grid'),list=section.querySelector('#hd-events'),title=section.querySelector('#hd-agenda-title'),reset=section.querySelector('#hd-agenda-reset');
  function render(date){
   const rows=date?data.events.filter(e=>e.date===date):upcoming(data.events,today);
   grid.innerHTML=monthHtml(data.events,today,date||'');
   list.innerHTML=rows.length?agendaHtml(rows,today):'<li class="hd-empty">등록된 일정이 없습니다.</li>';
   title.textContent=date?date+' 일정':'다가오는 일정';reset.hidden=!date;
  }
  render();
  grid.addEventListener('click',event=>{const b=event.target.closest('[data-date]');if(b){const date=b.dataset.date;render(date);grid.querySelector(`[data-date="${date}"]`)?.focus({preventScroll:true});}});
  reset.addEventListener('click',()=>render());
 }
}
// Content remains visible without JS and with reduced motion enabled.
if('IntersectionObserver' in window&&!reduced.matches){
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(!entry.isIntersecting)return;
  entry.target.classList.add('hd-in-view');
  entry.target.querySelectorAll('[data-count]').forEach(node=>{
   const target=Number(node.dataset.count),start=performance.now();
   const frame=now=>{const t=Math.min(1,(now-start)/700);node.textContent=Math.round(target*(1-(1-t)**3)).toLocaleString('ko');if(t<1&&!reduced.matches)requestAnimationFrame(frame);else node.textContent=target.toLocaleString('ko');};
   requestAnimationFrame(frame);
  });
  observer.unobserve(entry.target);
 }),{threshold:.08});
 document.querySelectorAll('.hd-section,.hd-metrics,.rn-discovery-section').forEach(node=>observer.observe(node));
}

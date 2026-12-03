const reduced=matchMedia('(prefers-reduced-motion: reduce)'),data=JSON.parse(document.querySelector('#report-question-data')?.textContent||'[]');
const buttons=[...document.querySelectorAll('[data-report-question]')],auto=document.querySelector('#report-auto');
let selected=0,timer,answerTimer;
function show(i){
 if(!data[i])return;selected=i;clearTimeout(answerTimer);
 const q=data[i],title=document.querySelector('#report-question'),answer=document.querySelector('#report-answer'),source=document.querySelector('#report-source');
 title.textContent=q.q;answer.textContent=reduced.matches?q.answer:'확인 중…';
 const complete=()=>{answer.textContent=q.answer;document.querySelector('#report-basis').textContent=q.basis;source.href=q.url;source.textContent=q.label+' ↗';};
 if(reduced.matches)complete();else answerTimer=setTimeout(complete,180);
 buttons.forEach((b,index)=>b.setAttribute('aria-pressed',String(index===i)));
 if(!reduced.matches)title.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:300});
}
function schedule(){clearInterval(timer);document.querySelector('.report-progress')?.classList.toggle('is-playing',Boolean(auto?.checked&&!reduced.matches));if(auto?.checked&&!reduced.matches&&data.length>1&&!document.hidden)timer=setInterval(()=>show((selected+1)%data.length),3400);}
if(auto){auto.checked=!reduced.matches;auto.addEventListener('change',schedule);reduced.addEventListener('change',()=>{if(reduced.matches){auto.checked=false;clearTimeout(answerTimer);show(selected);}schedule();});schedule();}
buttons.forEach(b=>b.addEventListener('click',()=>{auto.checked=false;show(Number(b.dataset.reportQuestion));schedule();}));
document.addEventListener('visibilitychange',schedule);
document.querySelector('.report-conversation')?.addEventListener('focusin',()=>{if(auto){auto.checked=false;schedule();}});
document.querySelector('#report-stock-form')?.addEventListener('submit',async event=>{
 event.preventDefault();const value=document.querySelector('#report-stock-input').value.trim();
 try{const response=await fetch('/data/stock-index.json');if(!response.ok)throw Error();const stocks=await response.json(),matches=stocks.filter(s=>value===s.code||value===s.name||value===`${s.name} (${s.code})`);location.href=matches.length===1?matches[0].url:'/search/?q='+encodeURIComponent(value);}catch{location.href='/search/?q='+encodeURIComponent(value);}
});

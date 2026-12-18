// 홈: 업종별 핵심 차트 모션 + 리포트 타일(무료는 PDF, 유료는 미리보기 페이지). research_pages.mjs가 리포트를 만든 뒤 부른다.
import fs from 'node:fs';
import path from 'node:path';
import { parseHTML } from 'linkedom';

const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PICK = [['반도체', 'semi-taiwan-cycle'], ['전력기기', 'power-global-vs-korea'], ['화장품', 'kbeauty-vs-us-exports'], ['방산', 'defense-export-tracker'], ['조선', 'ship-export-tracker'], ['바이오', 'bio-global-pipeline']];
const ORDER = ['반도체', '전력기기', '조선', '방산', '원전', '2차전지', '바이오', '화장품'];
const ICON = { 반도체: '<rect x="11" y="11" width="18" height="18" rx="2"/><rect x="16" y="16" width="8" height="8"/><path d="M15 6v5M20 6v5M25 6v5M15 29v5M20 29v5M25 29v5M6 15h5M6 20h5M6 25h5M29 15h5M29 20h5M29 25h5"/>', 전력기기: '<path d="M22 4 9 22h10l-2 14 14-19H21z"/>', 조선: '<path d="M5 24h30l-5 9H10zM12 24V14h14v10M18 14V8h5"/><path d="M4 36c3 0 3-2 6-2s3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2"/>', 방산: '<path d="M20 4 7 9v10c0 8 6 14 13 17 7-3 13-9 13-17V9z"/><path d="m14 20 4 4 8-8"/>', 원전: '<circle cx="20" cy="20" r="3"/><ellipse cx="20" cy="20" rx="16" ry="6"/><ellipse cx="20" cy="20" rx="16" ry="6" transform="rotate(60 20 20)"/><ellipse cx="20" cy="20" rx="16" ry="6" transform="rotate(120 20 20)"/>', '2차전지': '<rect x="6" y="12" width="26" height="16" rx="2"/><path d="M32 17h3v6h-3M11 16v8M16 16v8M21 16v8"/>', 바이오: '<path d="M15 4h10M17 4v11L8 32a3 3 0 0 0 3 4h18a3 3 0 0 0 3-4l-9-17V4"/><path d="M12 25h16"/>', 화장품: '<rect x="12" y="16" width="16" height="20" rx="3"/><path d="M16 16v-4h8v4M18 12V6h4v6"/><path d="M16 24h8"/>' };
const href = r => r.tier === 'paid' || !r.pdf ? `/research/${r.slug}/` : `/research/${r.slug}/${r.slug}.pdf`;
const CSS = `.home-research .mo{max-width:1040px;margin:0 auto;text-align:left;background:#fff;border:1px solid #E0E0E0}
.home-research .mo-tabs{display:flex;border-bottom:1px solid #E0E0E0;overflow-x:auto}
.home-research .mo-tabs button{flex:1;min-width:110px;font:inherit;font-size:14px;font-weight:500;color:#6F6F6F;background:none;border:0;border-right:1px solid #E0E0E0;padding:16px 12px 15px;cursor:pointer;position:relative;text-align:left}
.home-research .mo-tabs button:last-child{border-right:0}.mo-tabs button.on{color:#161616;font-weight:700;background:#F4F4F4}
.home-research .mo-tabs i{position:absolute;left:0;bottom:-1px;height:2px;width:0;background:#FF5000}.mo-tabs button.on i{animation:mop 7s linear forwards}
@keyframes mop{to{width:100%}}
.home-research .mo-stage{display:grid;grid-template-columns:330px 1fr;min-height:380px}
.home-research .mo-l{padding:30px 30px 26px;border-right:1px solid #E0E0E0;display:flex;flex-direction:column}
.home-research .mo-k{font-size:12px;font-weight:600;letter-spacing:.08em;color:#C8461B;text-transform:uppercase}
.home-research .mo-l h3{font-size:24px;font-weight:600;line-height:1.35;letter-spacing:-.4px;margin:10px 0 6px;color:#161616}
.home-research .mo-l p{font-size:13px;color:#6F6F6F;margin:0;line-height:1.5}
.home-research .mo-kpi{margin-top:auto;display:grid;gap:14px;padding-top:22px}
.home-research .mo-kpi div{border-top:1px solid #E0E0E0;padding-top:10px}.mo-kpi small{display:block;font-size:12px;color:#6F6F6F}
.home-research .mo-kpi b{display:block;font-size:34px;font-weight:300;letter-spacing:-1px;color:#161616;line-height:1.2;margin-top:2px}
.home-research .mo-go{margin-top:18px;display:flex;align-items:center;justify-content:space-between;font-size:14px;font-weight:600;color:#161616;border-top:1px solid #161616;padding-top:12px}
.home-research .mo-go svg{width:20px;height:20px;color:#FF5000}.mo-go:hover{color:#C8461B}
.home-research .mo-r{padding:22px 26px 16px;position:relative}.mo-r svg{width:100%;height:auto;display:block}
.home-research .mo-src{font-size:11px;color:#8D8D8D;margin-top:4px;text-align:right}
.home-research .mo-fade{animation:mof .5s ease both}@keyframes mof{from{opacity:0;transform:translateY(6px)}}
.home-research .mo-r text{font-family:Pretendard,sans-serif}
@media(max-width:860px){.mo-stage{grid-template-columns:1fr}.mo-l{border-right:0;border-bottom:1px solid #E0E0E0}}
.home-research .ibmh{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:end;margin:0 0 28px}
.home-research .ibmh h2{font-size:42px;font-weight:300;letter-spacing:-1px;margin:6px 0 0;line-height:1.15;color:#161616}
.home-research .ibmh p{font-size:16px;line-height:1.65;margin:0;color:#525252}
.home-research .hr-lead{margin:-8px 0 20px;font-size:15px;line-height:1.6;color:#525252}
.home-research .hr-k{font-size:12px;font-weight:600;letter-spacing:.08em;color:#C8461B}
.home-research .flt{display:flex;gap:6px;flex-wrap:wrap;margin:40px 0 18px}
.home-research .flt button{font:inherit;font-size:13px;font-weight:600;border:1px solid #D6D6D6;background:#fff;padding:7px 14px;border-radius:99px;cursor:pointer;color:#525252}
.home-research .flt button.on{background:#161616;color:#fff;border-color:#161616}
.home-research .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.home-research .ti{position:relative;background:#fff;border:1px solid #DCDCDC;min-height:200px;padding:18px 18px 20px;display:flex;flex-direction:column;color:inherit;text-decoration:none;transition:background .2s,border-color .2s}
.home-research .ti:hover{background:#F4F4F4;border-color:#C6C6C6}.home-research .ti.hide{display:none}
.home-research .ti h4{font-size:16px;font-weight:400;letter-spacing:-.2px;line-height:1.5;margin:10px 0 0;color:#161616}
.home-research .tl1{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#525252}
.home-research .tl1 em{font-style:normal;padding:2px 7px;border-radius:3px}.home-research .tl1 em.f{background:#FFF0E8;color:#C8461B}.home-research .tl1 em.p{background:#161616;color:#fff}
.home-research .tl1 .pg{margin-left:auto;font-weight:400;color:#6F6F6F}
.home-research .ic{width:44px;height:44px;margin-top:auto;color:#161616}
.home-research .ar{position:absolute;right:16px;bottom:18px;width:22px;height:22px;color:#FF5000}.home-research .pd .ar{color:#161616}
.home-research .ent{margin-top:32px;border-left:2px solid #FF5000;background:#F4F4F4;padding:28px 32px;display:flex;flex-wrap:wrap;align-items:center;gap:16px 30px}
.home-research .ent h3{margin:0 0 6px;font-size:20px;font-weight:600;color:#161616}.home-research .ent p{margin:0;color:#525252;font-size:14px;line-height:1.6}
.home-research .ent .b{margin-left:auto;display:flex;gap:8px}.home-research .btn{padding:12px 18px;font-weight:600;font-size:14px;text-decoration:none;background:#D63F00;color:#fff}.home-research .btn.g{background:#fff;color:#161616;border:1px solid #161616}
@media(max-width:1100px){.home-research .tiles{grid-template-columns:repeat(2,1fr)}}
.home-research .mo{max-width:100%;min-width:0;overflow:hidden}.home-research .mo-stage{grid-template-columns:minmax(0,330px) minmax(0,1fr)}
@media(max-width:860px){.home-research .mo-stage{grid-template-columns:minmax(0,1fr)}.home-research .ibmh{grid-template-columns:1fr;gap:12px}.home-research .ibmh h2{font-size:32px}}
@media(max-width:520px){.home-research .tiles{grid-template-columns:1fr}}`;
const JS = String.raw`(()=>{const D=__D__;const C=document.getElementById('moC'),NS='http://www.w3.org/2000/svg';let cur=0,tm;
const f=(v,d=1)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d});
const el=(t,a,p)=>{const n=document.createElementNS(NS,t);for(const k in a)n.setAttribute(k,a[k]);(p||C).appendChild(n);return n};
const txt=(x,y,s,a)=>{const t=el('text',Object.assign({x,y,'font-size':12,fill:'#525252'},a));t.textContent=s;return t};
const anim=(n,prop,from,to,delay)=>{n.style.transition='none';n.style[prop]=from;requestAnimationFrame(()=>requestAnimationFrame(()=>{n.style.transition=prop+' 1.1s cubic-bezier(.2,.8,.2,1) '+delay+'s';n.style[prop]=to}))};
function bars(s){const rows=s.rows.slice(0,8),W=600,L=130,R=70,H=Math.min(36,300/rows.length),neg=rows.some(r=>r[1]<0),mx=Math.max(...rows.map(r=>Math.abs(r[1]))),z=neg?L+(W-L-R)/2:L,sc=(neg?(W-L-R)/2:(W-L-R))/mx;
 el('line',{x1:z,x2:z,y1:6,y2:10+rows.length*H,stroke:'#C6C6C6'});
 rows.forEach((r,i)=>{const y=14+i*H,w=Math.abs(r[1])*sc,hl=(s.hl||[]).includes(r[0])||(!s.hl&&i===0);txt(0,y+H*.45,r[0],{'font-size':13,fill:'#161616','font-weight':hl?700:500});
  const b=el('rect',{x:r[1]<0?z-w:z,y:y+H*.12-6,width:w,height:H*.55,fill:hl?'#FF5000':'#161616'});b.style.transformOrigin=(r[1]<0?z:z)+'px 0';b.style.transformBox='view-box';anim(b,'transform','scaleX(0)','scaleX(1)',i*.06);
  const v=txt((r[1]<0?z-w-6:z+w+6),y+H*.45,(s.unit==='%'?(r[1]>0?'+':'')+f(r[1])+'%':f(r[1],s.unit==='B'?0:0)+(s.unit==='B'?'B':s.unit==='M'?'M':'')),{'font-size':13,'font-weight':600,fill:hl?'#C8461B':'#161616','text-anchor':r[1]<0?'end':'start'});v.style.opacity=0;setTimeout(()=>{v.style.transition='opacity .4s';v.style.opacity=1},700+i*60)})}
function line(s){const v=s.series.map(p=>p.value),W=600,H=300,L=56,R=86,T=20,B=34,mn=Math.min(...v),mx=Math.max(...v),pad=(mx-mn)*.1||1,lo=mn-pad,hi=mx+pad,X=i=>L+i*(W-L-R)/(v.length-1),Y=y=>T+(1-(y-lo)/(hi-lo))*(H-T-B);
 [0,1,2,3].forEach(k=>{const yv=lo+(hi-lo)*k/3;el('line',{x1:L,x2:W-R,y1:Y(yv),y2:Y(yv),stroke:k?'#E0E0E0':'#8D8D8D'});txt(L-8,Y(yv)+4,f(yv,yv<100?1:0),{'text-anchor':'end','font-size':11,fill:'#6F6F6F'})});
 const yy=d=>String(d).slice(0,4),lm=s.series.map((p,i)=>i&&yy(p.date)!==yy(s.series[i-1].date)?i:0).filter(Boolean);lm.forEach(i=>{el('line',{x1:X(i),x2:X(i),y1:T,y2:H-B,stroke:'#E0E0E0','stroke-dasharray':'2 3'});txt(X(i),H-10,yy(s.series[i].date),{'text-anchor':'middle','font-size':11,'font-weight':600,fill:'#161616'})});txt(W-R,H-10,s.series.at(-1).date,{'text-anchor':'end','font-size':11,fill:'#6F6F6F'});
 const d=v.map((y,i)=>(i?'L':'M')+X(i).toFixed(1)+','+Y(y).toFixed(1)).join('');
 const p=el('path',{d,fill:'none',stroke:'#161616','stroke-width':1.8,'stroke-linejoin':'round'});const len=p.getTotalLength();p.style.strokeDasharray=len;anim(p,'strokeDashoffset',len,0,0);
 const c=el('circle',{cx:X(v.length-1),cy:Y(v.at(-1)),r:5,fill:'#FF5000'}),t=txt(X(v.length-1)+10,Y(v.at(-1))+4,f(v.at(-1),0),{'font-size':14,'font-weight':600,fill:'#C8461B'});c.style.opacity=t.style.opacity=0;setTimeout(()=>{c.style.transition=t.style.transition='opacity .4s';c.style.opacity=t.style.opacity=1},1100);
}
function stack(s){const rows=s.rows,vert=s.legend[0]==='폴란드',cols=['#FF5000','#161616','#A8A8A8'];
 if(vert){const W=600,H=300,L=40,B=34,T=24,n=rows.length,bw=(W-L-20)/n*.56,mx=Math.max(...rows.map(r=>r[1]+r[2])),Y=v=>(H-B-T)*v/mx;
  rows.forEach((r,i)=>{const x=L+i*(W-L-20)/n+((W-L-20)/n-bw)/2;let y=H-B;[1,2].forEach((k,j)=>{const h=Y(r[k]);y-=h;const b=el('rect',{x,y,width:bw,height:h,fill:cols[j]});b.style.transformBox='view-box';b.style.transformOrigin='0 '+(H-B)+'px';anim(b,'transform','scaleY(0)','scaleY(1)',i*.08)});
   txt(x+bw/2,H-12,"'"+r[0],{'text-anchor':'middle','font-size':12,fill:'#525252'});const t=txt(x+bw/2,y-8,f((r[1]+r[2])/1e3,1)+'B',{'text-anchor':'middle','font-size':12,'font-weight':600,fill:'#161616'});t.style.opacity=0;setTimeout(()=>{t.style.transition='opacity .4s';t.style.opacity=1},900)});
  s.legend.forEach((l,j)=>{el('rect',{x:L+j*110,y:2,width:10,height:10,fill:cols[j]});txt(L+16+j*110,11,l,{'font-size':12})})}
 else{const W=600,L=120,H=Math.min(38,280/rows.length),mx=Math.max(...rows.map(r=>r[1]+r[2]+r[3])),sc=(W-L-40)/mx;
  rows.forEach((r,i)=>{const y=28+i*H;txt(0,y+H*.42,r[0],{'font-size':13,fill:'#161616','font-weight':500});let x=L;[1,2,3].forEach((k,j)=>{const w=r[k]*sc;const b=el('rect',{x,y:y+H*.1-6,width:w,height:H*.55,fill:cols[2-j]});b.style.transformBox='view-box';b.style.transformOrigin=L+'px 0';anim(b,'transform','scaleX(0)','scaleX(1)',i*.06);x+=w});txt(x+6,y+H*.42,String(r[1]+r[2]+r[3])+'건',{'font-size':13,'font-weight':600,fill:'#161616'})});
  s.legend.forEach((l,j)=>{el('rect',{x:L+j*80,y:2,width:10,height:10,fill:cols[2-j]});txt(L+16+j*80,11,l,{'font-size':12})})}}
function split(s){const rows=s.rows,W=600,L=110,R=10,H=Math.min(34,290/rows.length),bw=W-L-R;
 txt(L,12,'한국',{'font-size':12,'font-weight':600,fill:'#C8461B'});txt(W-R,12,'미국',{'font-size':12,'font-weight':600,fill:'#161616','text-anchor':'end'});
 el('line',{x1:L+bw/2,x2:L+bw/2,y1:20,y2:26+rows.length*H,stroke:'#8D8D8D','stroke-dasharray':'3 3'});
 rows.forEach((r,i)=>{const y=26+i*H,k=bw*r[1]/100;txt(0,y+H*.45,r[0],{'font-size':13,fill:'#161616','font-weight':500});el('rect',{x:L,y:y+H*.12-4,width:bw,height:H*.55,fill:'#E0E0E0'});
  const b=el('rect',{x:L,y:y+H*.12-4,width:k,height:H*.55,fill:'#FF5000'});b.style.transformBox='view-box';b.style.transformOrigin=L+'px 0';anim(b,'transform','scaleX(0)','scaleX(1)',i*.06);
  const t=txt(L+8,y+H*.45,f(r[1],0)+'%',{'font-size':12,'font-weight':600,fill:'#fff'});t.style.opacity=0;setTimeout(()=>{t.style.transition='opacity .4s';t.style.opacity=1},800+i*60)})}
function show(i){cur=i;const s=D[i];document.querySelectorAll('.home-research .mo-tabs button').forEach((b,j)=>{b.classList.toggle('on',j===i);const n=b.querySelector('i');n.style.animation='none';n.offsetWidth;n.style.animation=''});
 const L=document.querySelector('.home-research .mo-l');L.classList.remove('mo-fade');L.offsetWidth;L.classList.add('mo-fade');
 moK.textContent=s.sec+(s.tier==='paid'?' · 기업용 샘플':' · 무료 리포트');moT.textContent=s.title;moS.textContent=s.sub;moSrc.textContent='출처: '+s.src;
 moKpi.innerHTML=s.kpi.map(k=>'<div><small>'+k[0]+'</small><b>'+k[1]+'</b></div>').join('');moGo.href=s.href;moGo.textContent='';moGo.insertAdjacentHTML('afterbegin',(s.tier==='paid'?'기업용 샘플 미리보기':'리포트 PDF 보기')+' <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12h15M13 6l6 6-6 6"/></svg>');s.tier==='paid'?moGo.removeAttribute('target'):moGo.target='_blank';
 C.innerHTML='';({bars,line,stack,split,col:bars})[s.kind](s);clearTimeout(tm);tm=setTimeout(()=>show((cur+1)%D.length),7000)}
document.querySelectorAll('.home-research .mo-tabs button').forEach(b=>b.onclick=()=>show(+b.dataset.i));show(0)})();`;

export function homeResearchSection(reports, formUrl = '') {
  const by = Object.fromEntries(reports.map(r => [r.slug, r]));
  const slides = PICK.filter(([, s]) => by[s]?.hook).map(([sec, s]) => ({ sec, slug: s, tier: by[s].tier, href: href(by[s]), ...by[s].hook }));
  const list = ORDER.flatMap(sec => ['free', 'paid'].map(t => reports.find(r => r.sector === sec && r.tier === t && (sec !== '전력기기' || t === 'paid' || r.slug === 'eu-transformer-tracker')))).filter(Boolean);
  if (!slides.length || !list.length) return '';
  const tile = r => `<a class="ti${r.tier === 'paid' ? ' pd' : ''}" data-s="${e(r.sector)}" href="${href(r)}"${r.tier === 'paid' ? '' : ' target="_blank" rel="noopener"'}><div class="tl1"><span>${e(r.sector)}</span><em class="${r.tier === 'paid' ? 'p' : 'f'}">${r.tier === 'paid' ? '기업용 샘플' : '무료'}</em><span class="pg">${r.pages.length + 1}쪽</span></div><h4>${e(r.title)}</h4><svg class="ic" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">${ICON[r.sector] || ''}</svg><svg class="ar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12h15M13 6l6 6-6 6"/></svg></a>`;
  const sectors = ORDER.filter(s => list.some(r => r.sector === s));
  const ask = formUrl || '/research/enterprise/';
  return `<section id="home-research" class="hd-section home-research" aria-labelledby="homeResearchTitle"><style>${CSS}</style>
<div class="hd-section-heading"><div><p class="hd-eyebrow">SECTOR REPORTS · 무료 리포트와 기업용 샘플</p><h2 id="homeResearchTitle">해외 수주·수출·경쟁사 실적, 업종 리포트로</h2></div><a href="/research/">리포트 전체 보기 →</a></div>
<p class="hr-lead">업종마다 무료 리포트 1개와 기업용 샘플 1개를 둡니다. 무료는 PDF 전체를, 기업용 샘플은 표지와 본문 일부를 공개합니다.</p>
<div class="mo" id="mo"><div class="mo-tabs">${slides.map((s, i) => `<button type="button" data-i="${i}"${i ? '' : ' class="on"'}><span>${e(s.sec)}</span><i></i></button>`).join('')}</div>
<div class="mo-stage"><div class="mo-l"><div class="mo-k" id="moK"></div><h3 id="moT"></h3><p id="moS"></p><div class="mo-kpi" id="moKpi"></div><a class="mo-go" id="moGo"></a></div>
<div class="mo-r"><svg id="moC" viewBox="0 0 600 340" preserveAspectRatio="xMidYMid meet" role="img" aria-label="업종별 핵심 차트"></svg><div class="mo-src" id="moSrc"></div></div></div></div>
<div class="flt" role="group" aria-label="업종 필터"><button type="button" class="on" data-f="">전체</button>${sectors.map(s => `<button type="button" data-f="${e(s)}">${e(s)}</button>`).join('')}</div>
<div class="tiles">${list.map(tile).join('')}</div>
<div class="ent"><div><h3>우리 회사 기준으로 받아보고 싶다면</h3><p>영문·일문·유럽 공식 원문과 국내 공시를 한 번에 교차해 정리해 드립니다. 상장사 IR·전략팀을 위한 경쟁사·시장 월간 모니터링과 맞춤 리포트이며, 투자 의견 없이 데이터만 정리합니다.</p></div><div class="b"><a class="btn" href="${e(ask)}">샘플·견적 문의</a></div></div>
<script>${JS.replace('__D__', JSON.stringify(slides).replace(/</g, '\\u003c'))}
document.querySelectorAll('.home-research .flt button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.home-research .flt button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.home-research .ti').forEach(t=>t.classList.toggle('hide',!!b.dataset.f&&t.dataset.s!==b.dataset.f))});</script></section>`;
}

// 홈 첫 화면을 리포트 중심으로 바꾼다: 히어로 카피 교체 → 바로 아래 업종 리포트 섹션 → 종목 검색은 차트 타임라인 섹션으로 내린다.
const HERO = {
  slogan: 'DISCLOSURES · GLOBAL DATA · REPORTS',
  title: '한국부터 미국·일본·유럽까지,<br><u>공식 데이터</u>로 읽는 종목과 산업',
  sub: '각국 공시와 무역·입찰 통계를 원문에서 자동으로 모아, 종목은 타임라인으로, 산업은 리포트로 정리합니다.',
};
const HERO_CSS = `.home-hero__chips{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:28px auto 0}
.home-hero__chips a{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border:1px solid #161616;border-radius:999px;background:#fff;color:#161616;font-size:15px;font-weight:600;text-decoration:none}
.home-hero__chips a.p{background:#161616;color:#fff}.home-hero__chips a:hover{border-color:#D63F00;color:#D63F00}.home-hero__chips a.p:hover{background:#D63F00;color:#fff}
.home-tour>.home-hero__search,.home-tour>.hd-section-heading{grid-column:1/-1;flex:0 0 100%;width:100%;box-sizing:border-box}.home-tour>.home-hero__search{margin:0 0 20px;max-width:640px}
.home-hero__stats>[data-stat="reports"]+i{display:inline}
html body #report-top>p.home-hero__trust{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px;width:auto;margin:14px auto 0!important;max-width:900px;font-family:inherit;font-size:12px!important;font-weight:400!important;line-height:1.4!important;letter-spacing:0!important;text-transform:none!important;color:#525252!important}html body #report-top>p.home-hero__trust::before,html body #report-top>p.home-hero__trust::after{content:none!important;display:none!important}html body #report-top>p.home-hero__trust .ht-c{display:inline-flex;align-items:center;gap:5px;padding:3px 9px 3px 6px;border:1px solid #E0E0E0;border-radius:999px;background:#fff;color:#161616;font-weight:500}html body #report-top>p.home-hero__trust .ht-c svg{width:18px;height:12px;flex:none;box-shadow:0 0 0 1px rgba(0,0,0,.12)}html body #report-top>p.home-hero__trust .ht-c i{display:inline-grid;place-items:center;width:18px;height:12px;font-style:normal;font-size:8px;font-weight:700;letter-spacing:.02em;background:#F4F4F4;color:#525252;box-shadow:0 0 0 1px rgba(0,0,0,.12)}html body #report-top>p.home-hero__trust .ht-n{margin-left:4px;color:#525252}html body #report-top>p.home-hero__trust .ht-n b{color:#161616;font-weight:600}`;
export function applyHomeResearch(distDir, reports, formUrl = '', sourceCount = 0) {
  const f = path.join(distDir, 'index.html'); if (!fs.existsSync(f)) return false;
  const sec = homeResearchSection(reports, formUrl); if (!sec) return false;
  const { document } = parseHTML(fs.readFileSync(f, 'utf8'));
  document.querySelector('#home-research')?.remove(); document.querySelectorAll('.home-hero__chips, .home-hero__trust').forEach(n => n.remove());
  const hero = document.querySelector('#report-top'), tour = document.querySelector('#home-tour');
  if (!hero) return false;
  const set = (sel, html) => { const n = hero.querySelector(sel); if (n) n.innerHTML = html; };
  set('.home-hero__slogan', HERO.slogan); set('.home-hero__title', HERO.title); set('.home-hero__sub', HERO.sub);
  const form = hero.querySelector('.home-hero__search');
  const chips = document.createElement('div'); chips.className = 'home-hero__chips';
  chips.innerHTML = '<a class="p" href="#home-research">업종 리포트 보기</a><a href="#home-tour">종목 차트 타임라인</a>';
  if (form) form.before(chips); else hero.querySelector('.home-hero__sub')?.after(chips);
  if (form && tour) { tour.prepend(form); form.insertAdjacentHTML('beforebegin', '<div class="hd-section-heading home-tour__head"><div><p class="hd-eyebrow">CHART TIMELINE</p><h2>종목에 무슨 일이, 차트 위 공시·뉴스로</h2></div><a href="/stocks/">전체 종목 보기 →</a></div>'); }
  document.querySelectorAll('.home-tour__head').forEach((n, i) => { if (i) n.remove(); });
  const stats = hero.querySelector('.home-hero__stats');
  if (stats && !stats.querySelector('[data-stat="reports"]')) {
    stats.insertAdjacentHTML('afterbegin', `<span data-stat="reports"><b>${reports.length}</b>개 리포트</span><i aria-hidden="true">·</i>`);
    const news = [...stats.querySelectorAll(':scope > span')].find(n => /건 뉴스/.test(n.textContent));
    if (news) { if (news.nextElementSibling?.tagName === 'I') news.nextElementSibling.remove(); news.remove(); }
    const up = stats.querySelector('.home-hero__updated'); if (up) for (const t of [...up.childNodes]) if (t.nodeType === 3 && /주가 .*기준/.test(t.textContent)) t.textContent = t.textContent.replace(/\s*·\s*주가 .*기준/, '');
  }
  const trust = `<p class="home-hero__trust" aria-label="데이터 수집 국가"><span class="ht-c"><svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><path d="M10 10a5 5 0 0 1 10 0z" fill="#CD2E3A"/><path d="M10 10a5 5 0 0 0 10 0z" fill="#0047A0"/><g stroke="#000" stroke-width="1.2"><path d="M4 3.5l3 2.5M3 5l3 2.5M23 14l3-2.5M24 15.5l3-2.5M4 16.5l3-2.5M3 15l3-2.5M23 6l3 2.5M24 4.5l3 2.5"/></g></svg>한국</span><span class="ht-c"><svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><g fill="#B22234"><rect y="0" width="30" height="1.54"/><rect y="3.08" width="30" height="1.54"/><rect y="6.15" width="30" height="1.54"/><rect y="9.23" width="30" height="1.54"/><rect y="12.3" width="30" height="1.54"/><rect y="15.38" width="30" height="1.54"/><rect y="18.46" width="30" height="1.54"/></g><rect width="12" height="10.77" fill="#3C3B6E"/></svg>미국</span><span class="ht-c"><svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#BC002D"/></svg>일본</span><span class="ht-c"><i>TW</i>대만</span><span class="ht-c"><svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#003399"/><g fill="#FFCC00"><circle cx="15.00" cy="4.00" r="0.9"/><circle cx="18.00" cy="4.80" r="0.9"/><circle cx="20.20" cy="7.00" r="0.9"/><circle cx="21.00" cy="10.00" r="0.9"/><circle cx="20.20" cy="13.00" r="0.9"/><circle cx="18.00" cy="15.20" r="0.9"/><circle cx="15.00" cy="16.00" r="0.9"/><circle cx="12.00" cy="15.20" r="0.9"/><circle cx="9.80" cy="13.00" r="0.9"/><circle cx="9.00" cy="10.00" r="0.9"/><circle cx="9.80" cy="7.00" r="0.9"/><circle cx="12.00" cy="4.80" r="0.9"/></g></svg>유럽</span>${sourceCount ? `<span class="ht-n"><b>5개국</b> ${sourceCount}개 공식 출처</span>` : ''}</p>`;
  if (stats) stats.insertAdjacentHTML('afterend', trust); else chips.insertAdjacentHTML('afterend', trust);
  hero.insertAdjacentHTML('afterend', sec.replace('<style>', `<style>${HERO_CSS}`));
  fs.writeFileSync(f, document.toString());
  return true;
}

import {calendarData,fetchCalendarData} from './calendar-events.mjs';
import {categories,normalizeEvent,matchesCategory,zoneBadge,splitDay,compactTiming} from './calendar-model.mjs?v=20261207';
const {sources,events}=calendarData();
const labels={expiry:'선물·옵션 만기',index:'ETF·지수 정기변경',policy:'금리·중앙은행',macro:'물가·고용',growth:'성장·소비',earnings:'기업 실적',trade:'수출입',holiday:'휴장·단축거래',politics:'정치/지정학',industry:'산업/학회/정책',corporate:'종목 일정(공시)'};
function timing(e) { return e.time || (e.region === 'KR' ? '한국 날짜' : e.region === 'US' ? '미국 현지 날짜 · 시각 미정' : '출처 날짜 · 시각 미정'); }
const $=id=>document.getElementById(id);
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const params=new URLSearchParams(location.search),requestedDate=params.get('date');
let month=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate||'')?requestedDate.slice(0,7):today.slice(0,7),view=matchMedia('(max-width:700px)').matches?'list':'month';
function element(tag,text,className){const e=document.createElement(tag);if(text)e.textContent=text;if(className)e.className=className;return e;}
const typeFilter=$('type');
typeFilter.replaceChildren(new Option('전체 유형','all'),...Object.entries(categories).map(([key,label])=>new Option(label,key)));
const dayDialog=element('dialog');
dayDialog.id='dayDialog';
dayDialog.setAttribute('aria-labelledby','dayTitle');
const dayHeader=element('div','','dialogHeader');
const dayTitle=element('h2');dayTitle.id='dayTitle';
const closeDay=element('button','×');closeDay.type='button';closeDay.setAttribute('aria-label','일정 목록 닫기');closeDay.onclick=()=>dayDialog.close();
dayHeader.append(dayTitle,closeDay);
const dayItems=element('div');dayDialog.append(dayHeader,dayItems);document.body.append(dayDialog);
function showDay(date,rows){dayTitle.textContent=date+' 일정';dayItems.replaceChildren();for(const event of rows){const b=button(event,'agendaRow');b.append(eventTitle(event));if(compactTiming(event))b.append(element('small',compactTiming(event)));dayItems.append(b);}dayDialog.showModal();}
function eventTitle(e) {
  const row = element('span', '', 'eventTitle');
  const flag = element('img', '', 'eventFlag');
  const regions = { KR: ['kr.png','한국'], US: ['us.png','미국'], JP: ['jp.png','일본'], CN: ['cn.png','중국'], GLOBAL: ['global.svg','글로벌'] };
  const [file, name] = regions[e.region] || regions.GLOBAL;
  flag.src = '/assets/flags/' + file;
  flag.alt = name;
  flag.width = 20;
  flag.height = 15;
  row.append(flag, element('span', e.title));
  if(e.provenance==='news')row.append(element('span','뉴스 기반','zoneBadge'));
  if(e.provenance==='dart')row.append(element('span','공시','zoneBadge'));
  if (e.relatedSources) row.classList.add('isMajor');
  return row;
}
function show(event){$('detailType').textContent=labels[event.type];$('detailTitle').textContent=event.title;$('detailDate').textContent=event.date+' · '+timing(event);$('detailText').textContent=event.description;$('detailMeta').replaceChildren();const meta=[['상태',event.status],['출처',sources[event.source][0]],['출처 확인일',event.checkedAt || '2026-10-08'],['출처 시간대',event.zone]];if(event.localDate)meta.push(['현지 발표',event.localDate+' '+event.localTime]);for(const [label,value] of meta){$('detailMeta').append(element('dt',label),element('dd',value));}$('detailSource').href=sources[event.source][1];$('eventDialog').showModal();}
function button(event,cls){const b=element('button','',cls);b.type='button';b.dataset.type=event.type;b.setAttribute('aria-label',event.date+' '+event.title);b.addEventListener('click',()=>{show(event);for(const key of event.relatedSources || []){const dd=element('dd');const a=element('a',sources[key][0]);a.href=sources[key][1];a.target='_blank';a.rel='noopener noreferrer';dd.append(a);$('detailMeta').append(element('dt','상품 규정'),dd);}});return b;}
// 종목 공시 일정은 종목을 검색하거나 '종목 일정(공시)' 유형을 고를 때만 보여 거시 일정 달력이 붐비지 않게 한다.
function matches(e){const q=$('search').value.trim();if(e.provenance==='dart'&&!q&&$('type').value!=='corporate')return false;return matchesCategory(e,$('type').value)&&($('region').value==='all'||e.region===$('region').value)&&(e.title+' '+sources[e.source][0]+' '+e.relatedSectors.join(' ')+' '+(e.relatedStockCodes||[]).join(' ')).toLowerCase().includes($('search').value.trim().toLowerCase());}
function render() {
  const sort = (a,b) => a.date.localeCompare(b.date) || (a.instant || '').localeCompare(b.instant || '');
  const rows = events.filter(e => e.date.startsWith(month) && matches(e)).sort(sort);
  $('monthLabel').textContent = month.replace('-','년 ')+'월';
  $('resultCount').textContent = rows.length+'건 · 발표 시각은 한국시간, 날짜만 공표된 해외 일정은 현지 날짜';
  $('calendar').hidden = view !== 'month';
  $('agenda').hidden = view !== 'list';
  $('monthView').setAttribute('aria-pressed', view === 'month');
  $('listView').setAttribute('aria-pressed', view === 'list');
  $('calendar').replaceChildren();
  $('agenda').replaceChildren();
  const week = element('div','','calWeek');
  for (const day of ['일','월','화','수','목','금','토']) week.append(element('span',day));
  const grid = element('div','','calGrid');
  const first = new Date(month+'-01T00:00:00Z');
  const offset = first.getUTCDay();
  const count = new Date(first.getUTCFullYear(),first.getUTCMonth()+1,0).getDate();
  for (let i=0; i<Math.ceil((offset+count)/7)*7; i++) {
    const d = new Date(first);
    d.setUTCDate(1-offset+i);
    const date = d.toISOString().slice(0,10);
    const cell = element('div','','calDay'+(!date.startsWith(month)?' outside':'')+(date===today?' isToday':''));
    const time = element('time',String(d.getUTCDate()));
    time.dateTime = date;
    cell.append(time);
    const dayRows=rows.filter(e=>e.date===date);
    const day=splitDay(dayRows);
    for (const e of day.visible) {
      const b = button(e,'calEvent');
      b.append(eventTitle(e));
      if(compactTiming(e)) b.append(element('small',compactTiming(e)));
      cell.append(b);
    }
    if(day.hidden){const more=element('button',`+${day.hidden}건 더보기`,'calMore');more.type='button';more.setAttribute('aria-label',date+' 일정 '+dayRows.length+'건 모두 보기');more.onclick=()=>showDay(date,dayRows);cell.append(more);}
    grid.append(cell);
  }
  $('calendar').append(week,grid);
  for (const e of rows) {
    const b = button(e,'agendaRow');
    const date = element('span',e.date.slice(5));
    if(compactTiming(e)) date.append(element('small',compactTiming(e)));
    const text = element('span');
    text.append(eventTitle(e),element('small',labels[e.type]+' · '+sources[e.source][0]));
    b.append(date,text,element('span',e.status));
    $('agenda').append(b);
  }
  if (!rows.length) {
    const notice = month<'2026-10'||month>'2027-02'?'이 달은 아직 검수한 일정이 없다. 일정이 없다는 뜻은 아니다.':'선택한 조건에 등록된 일정이 없다.';
    $('agenda').append(element('p',notice,'calEmpty'));
    $('calendar').append(element('p',notice,'calEmpty'));
  }
  $('upcoming').replaceChildren();
  const upcoming = events.filter(e=>e.date>=today&&matches(e)).sort(sort).slice(0,3);
  for (const e of upcoming) {
    const b = button(e,'');
    b.append(element('small',[e.date,compactTiming(e)].filter(Boolean).join(' · ')),eventTitle(e),element('small',sources[e.source][0]+' · '+e.status));
    $('upcoming').append(b);
  }
  if (!upcoming.length) $('upcoming').append(element('p','조건에 맞는 예정 일정이 없다.','muted'));
}
const showBase=show;
show=function(event){
  showBase(event);
  $('detailSource').textContent=event.provenance==='news'?'뉴스 원문 확인 ↗':event.provenance==='dart'?'DART 공시 원문 확인 ↗':'공식 출처 확인 ↗';
  if(event.provenance==='news') $('detailMeta').append(element('dt','추출 근거'),element('dd',event.evidence));
  $('detailType').textContent=categories[event.category];
  for(const [label,value] of [['중요도',{high:'상',medium:'중',low:'하'}[event.importance]],['관련 업종',event.relatedSectors.join(' · ')||'미지정'],['표시 시간대',zoneBadge(event)]]) $('detailMeta').append(element('dt',label),element('dd',value));
};
function move(delta){const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);month=d.toISOString().slice(0,7);render();}
$('previous').onclick=()=>move(-1);$('next').onclick=()=>move(1);$('today').onclick=()=>{month=today.slice(0,7);render();};$('monthView').onclick=()=>{view='month';render();};$('listView').onclick=()=>{view='list';render();};for(const id of ['type','region','search'])$(id).addEventListener('input',render);$('closeDialog').onclick=()=>$('eventDialog').close();render();
fetchCalendarData().then(snapshot=>{
  Object.assign(sources,snapshot.sources);
  events.splice(0,events.length,...snapshot.events);
  render();
  const status=element('p',snapshot.updatedAt?'뉴스 일정 갱신: '+new Date(snapshot.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST':'뉴스 자동 일정은 아직 연결되지 않았습니다.','calNotice');
  $('resultCount').after(status);
  if(requestedDate){const rows=events.filter(e=>e.date===requestedDate);if(rows.length)showDay(requestedDate,rows);}
  return loadStockSchedules();
}).catch(()=>{$('resultCount').after(element('p','뉴스 기반 일정을 불러오지 못했습니다. 기존 공식 일정만 표시합니다.','calNotice'));});

// 차트 타임라인 종목의 DART 공시에서 뽑은 일정(IR·배당·주총·증자)을 달력에 합친다.
async function loadStockSchedules(){
  try{
    const response=await fetch('/data/stock-schedules.json',{cache:'no-cache',signal:AbortSignal.timeout(6000)});
    if(!response.ok)return;
    const data=await response.json(),checked=(data.updatedAt||'').slice(0,10);
    stockRows=(data.events||[]).filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v.date||'')&&/^\d{14}$/.test(v.receiptNo||'')&&/^[0-9A-Z]{6}$/.test(v.code||'')&&v.date>=today);
    renderStockSchedule();
    for(const v of data.events||[]){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date||'')||!/^\d{14}$/.test(v.receiptNo||''))continue;
      const key='dart-'+v.receiptNo;
      sources[key]=['DART 공시 원문 · '+v.title,'https://dart.fss.or.kr/dsaf001/main.do?rcpNo='+v.receiptNo];
      events.push(normalizeEvent({date:v.date,title:v.name+' '+v.label,type:'corporate',category:'corporate',region:'KR',zone:'Asia/Seoul',time:v.time?v.time+' KST':undefined,source:key,status:'공시 기준',provenance:'dart',scope:'company',importance:'medium',relatedStockCodes:[v.code],checkedAt:checked,description:`${v.name}가 DART에 제출한 「${v.title}」 공시에 적힌 날짜입니다. 정정공시로 바뀔 수 있으니 원문을 함께 확인하세요.`}));
    }
    render();
  }catch{stockRows=[];renderStockSchedule();}
}

// 종목 일정 목록: 달력을 넘기지 않고 날짜순으로 훑어보는 용도
let stockRows=null,stockKind='all',stockLimit=12;
const KIND_LABEL={ir:'IR',dividend:'배당',agm:'주총',rights:'증자',bonus:'증자'};
const kindGroup=k=>k==='rights'||k==='bonus'?'capital':k;
if(params.get('q'))$('stockSearch').value=params.get('q').slice(0,40);
function dLabel(date){const diff=Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);return diff===0?'오늘':diff===1?'내일':'D-'+diff;}
function renderStockSchedule(){
  const list=$('stockSchedList');if(!list)return;
  if(stockRows===null)return;
  const q=$('stockSearch').value.trim().toLowerCase();
  const rows=stockRows.filter(v=>(stockKind==='all'||kindGroup(v.kind)===stockKind)&&(!q||(v.name+' '+v.code).toLowerCase().includes(q))).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'99').localeCompare(b.time||'99')||a.name.localeCompare(b.name,'ko'));
  const names=[...new Map(stockRows.map(v=>[v.code,v.name])).values()].sort((a,b)=>a.localeCompare(b,'ko'));
  $('stockSchedNames').replaceChildren(...names.map(n=>new Option(n)));
  $('stockSchedCount').textContent=`앞으로 ${rows.length}건 · ${new Set(rows.map(v=>v.code)).size}종목`;
  list.replaceChildren();
  if(!rows.length){list.append(element('li',q?'이 종목은 수집된 예정 공시 일정이 없다. 최근 30일 안에 낸 IR·배당·주총·증자 공시만 반영한다.':'조건에 맞는 예정 일정이 없다.','muted stockSchedEmpty'));$('stockSchedMore').hidden=true;return;}
  const shown=rows.slice(0,stockLimit),groups=new Map();
  for(const v of shown){if(!groups.has(v.date))groups.set(v.date,[]);groups.get(v.date).push(v);}
  for(const [date,items] of groups){
    const day=element('li','','stockSchedDay');
    const head=element('div','','stockSchedDate');
    const d=new Date(date+'T00:00:00Z');
    head.append(element('strong',`${d.getUTCMonth()+1}.${d.getUTCDate()} (${'일월화수목금토'[d.getUTCDay()]})`),element('span',dLabel(date)));
    const ul=element('ul');
    for(const v of items){
      const li=element('li');
      const kind=element('span',KIND_LABEL[v.kind]||'일정','stockSchedKind');kind.dataset.kind=kindGroup(v.kind);
      const stock=element('a',v.name,'stockSchedName');stock.href='/stock/'+v.code+'/';
      const what=element('span',v.label+(v.time?' · '+v.time:''),'stockSchedLabel');
      const src=element('a','공시 원문 ↗','stockSchedSrc');src.href='https://dart.fss.or.kr/dsaf001/main.do?rcpNo='+v.receiptNo;src.target='_blank';src.rel='noopener noreferrer';
      li.append(kind,stock,what,src);ul.append(li);
    }
    day.append(head,ul);list.append(day);
  }
  $('stockSchedMore').hidden=rows.length<=stockLimit;
  $('stockSchedMore').textContent=`더 보기 (${rows.length-stockLimit}건 남음)`;
}
$('stockSearch').addEventListener('input',()=>{stockLimit=12;renderStockSchedule();});
for(const b of document.querySelectorAll('.stockSchedKinds button'))b.addEventListener('click',()=>{stockKind=b.dataset.kind;stockLimit=12;for(const x of document.querySelectorAll('.stockSchedKinds button'))x.setAttribute('aria-pressed',String(x===b));renderStockSchedule();});
$('stockSchedMore').addEventListener('click',()=>{stockLimit+=24;renderStockSchedule();});
if(params.get('q'))requestAnimationFrame(()=>$('stock-schedule').scrollIntoView({block:'start'}));

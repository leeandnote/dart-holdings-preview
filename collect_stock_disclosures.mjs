import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export const kstDay=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
const shift=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10).replaceAll('-','');
export function reserveBudget(previous,day,runId,allowance=1000){
  const state=previous?.day===day?structuredClone(previous):{day,reserved:0,runs:{}};
  if(state.runs[runId])throw Error('Run already reserved; use a new run attempt');
  if(state.reserved+allowance>15000)throw Error('Daily stock collector request budget exhausted');
  state.reserved+=allowance;state.runs[runId]={allowance};return state;
}
export function normalizeDisclosure(r){
  if(!/^[0-9A-Z]{6}$/.test(r.stock_code)||!/^\d{14}$/.test(r.rcept_no)||r.rcept_no.slice(0,8)!==r.rcept_dt)return null;
  return {code:r.stock_code,name:r.corp_name,corpCode:r.corp_code,date:r.rcept_dt,receiptNo:r.rcept_no,title:r.report_nm,reporter:r.flr_nm,market:r.corp_cls,url:`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.rcept_no}`};
}
export async function collectDisclosures({key,day=kstDay(),maxCalls=1000,request=fetch}){
  if(!key)throw Error('Missing repository secret DART_API_KEY');
  const rows=[];let calls=0,pages=1;
  for(let page=1;page<=pages;page++){
    if(calls>=maxCalls)throw Error('Reserved request allowance exhausted; snapshot not replaced');
    const url=new URL('https://opendart.fss.or.kr/api/list.json');
    for(const [k,v]of Object.entries({crtfc_key:key,bgn_de:shift(day,-29),end_de:day.replaceAll('-',''),page_count:100,page_no:page,sort:'date',sort_mth:'desc'}))url.searchParams.set(k,String(v));
    calls++;
    let response;try{response=await request(url,{signal:AbortSignal.timeout(30000)});}catch{throw Error('DART network request failed; snapshot not replaced');}
    if(!response.ok)throw Error(`DART HTTP ${response.status}`);
    const data=await response.json();
    if(data.status==='013'&&page===1)return {rows:[],calls};
    if(data.status!=='000')throw Error(`DART status ${String(data.status).replace(/[^0-9]/g,'')}`);
    if(!Array.isArray(data.list)||!Number.isInteger(Number(data.total_page))||Number(data.total_page)<1)throw Error('Invalid DART page');
    pages=Math.max(pages,Number(data.total_page));
    for(const raw of data.list){const row=normalizeDisclosure(raw);if(row)rows.push(row);}
  }
  return {rows:[...new Map(rows.map(r=>[r.receiptNo,r])).values()],calls};
}
export function saveStockSnapshots(dir,rows,day){
  fs.mkdirSync(dir,{recursive:true});
  const groups=new Map();for(const row of rows){if(!groups.has(row.code))groups.set(row.code,[]);groups.get(row.code).push(row);}
  const codes=new Set([...groups.keys(),...fs.readdirSync(dir).filter(n=>/^[0-9A-Z]{6}\.json$/.test(n)).map(n=>n.slice(0,6))]);
  for(const code of codes){
    const file=path.join(dir,code+'.json'),old=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
    const recent=groups.get(code)||[],history=[...new Map([...(old.history90||[]),...recent.map(({receiptNo,date})=>({receiptNo,date}))].filter(r=>r.date>=shift(day,-89)&&r.date<=day.replaceAll('-','')).map(r=>[r.receiptNo,r])).values()];
    const data={code,name:recent[0]?.name||old.name,asOf:day,source:'OpenDART list.json',coverage:{from:shift(day,-29),to:day.replaceAll('-','')},disclosures:recent,history90:history};
    fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);
  }
  return codes.size;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const day=kstDay(),run=process.env.STOCK_RUN_ID,file=`publishing-records/dart/${day}.json`;
  if(!run)throw Error('STOCK_RUN_ID required');
  if(process.argv.includes('--reserve')){
    const previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null,state=reserveBudget(previous,day,run);
    fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(state,null,2));
    console.log(`Reserved ${state.runs[run].allowance} calls; daily reserved ${state.reserved}`);
  }else{
    const budget=JSON.parse(fs.readFileSync(file,'utf8')).runs[run];if(!budget)throw Error('Durable reservation missing');
    const result=await collectDisclosures({key:process.env.DART_API_KEY,day,maxCalls:budget.allowance});
    const count=saveStockSnapshots('site/data/corp',result.rows,day);
    console.log(`STOCK_SNAPSHOTS=${count}; CALLS=${result.calls}`);
    // 종목별 일정: 차트 타임라인 종목의 일정 공시 원문만, 남은 예약 한도 안에서 최대 60건.
    try{
      const {trendCodes}=await import('./stock_trend.mjs');
      const S=await import('./stock_schedules.mjs');
      const old=S.readScheduleFile(S.SCHEDULE_FILE);
      const candidates=S.scheduleCandidates('site/data/corp',trendCodes('site'));
      const maxCalls=Math.max(0,Math.min(60,budget.allowance-result.calls));
      const {parsed,calls}=await S.collectStockSchedules({key:process.env.DART_API_KEY,candidates,cache:old,maxCalls});
      const kept=S.pruneParsed(parsed,day);
      fs.writeFileSync(S.SCHEDULE_FILE+'.tmp',JSON.stringify({updatedAt:new Date().toISOString(),source:'OpenDART document.xml',parsed:kept,events:S.scheduleEvents(kept,{today:day})}));
      fs.renameSync(S.SCHEDULE_FILE+'.tmp',S.SCHEDULE_FILE);
      console.log(`STOCK_SCHEDULES candidates=${candidates.length}; CALLS=${calls}`);
    }catch(error){console.log(`STOCK_SCHEDULES skipped: ${String(error?.message||error).replaceAll(process.env.DART_API_KEY||'#','***')}`);}
  }
}

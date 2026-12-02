import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const origin='https://leeandnote.com';
export function validateSnapshot(data){
 if(!Array.isArray(data?.rows)||!data.rows.length)throw Error('Published disclosure snapshot is empty');
 for(const row of data.rows){
  const receipt=String(row['접수번호']||'');
  if(!/^\d{14}$/.test(receipt))throw Error('Invalid published receipt');
 }
 return data;
}
export async function preservePublishedData(root='site'){
 for(const [name,global] of [['latest','__DART_DATA__'],['disclosure_signals','__DISCLOSURE_SIGNALS__']]){
  const r=await fetch(`${origin}/data/${name}.json`,{signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error(`Cannot preserve published ${name} data`);
  const data=validateSnapshot(await r.json()),json=JSON.stringify(data).replaceAll('<','\\u003c');
  fs.mkdirSync(path.join(root,'data'),{recursive:true});
  fs.writeFileSync(path.join(root,'data',name+'.json'),json);
  fs.writeFileSync(path.join(root,'data',name+'.js'),`window.${global} = ${json};`);
 }
 // Recent daily snapshots drive homepage counts and search; preserve these alongside the articles.
 const folder=path.join(root,'data/blog-disclosures');fs.mkdirSync(folder,{recursive:true});
 const now=new Date(Date.now()+9*3600000);
 for(let i=0;i<14;i++){
  const date=new Date(now.getTime()-i*86400000).toISOString().slice(0,10).replaceAll('-','');
  const r=await fetch(`${origin}/data/blog-disclosures/${date}.json`,{signal:AbortSignal.timeout(30000)});
  if(r.status===404)continue;if(!r.ok)throw Error(`Cannot preserve daily snapshot ${date}`);
  const rows=await r.json();
  if(!Array.isArray(rows)||rows.some(row=>row.date!==date||!String(row.receiptNo).startsWith(date)))throw Error('Invalid published daily snapshot');
  fs.writeFileSync(path.join(folder,date+'.json'),JSON.stringify(rows));
 }
 console.log('PUBLISHED_DATA_PRESERVED');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await preservePublishedData();

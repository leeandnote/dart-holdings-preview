import fs from 'node:fs';
import path from 'node:path';
import {loadNotes,validateNote,noteHash} from './note_series.mjs';
import {records,recordDir,chooseReserve} from './reserve_release.mjs';

const now=new Date().toISOString(),repo=process.env.GITHUB_REPOSITORY;
const dry=process.argv.includes('--dry-run');
const finish=process.argv.includes('--finish');
const base='https://leeandnote.com';
async function json(url){const r=await fetch(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(`HTTP ${r.status}`);return r.json();}
async function save(r){
  if(repo!=='leeandnote/dart-holdings-preview'||!process.env.GITHUB_TOKEN)throw Error('Dedicated site workflow required');
  const file=`${recordDir}/${r.date}-${r.slot}.json`,url=`https://api.github.com/repos/${repo}/contents/${file}`;
  const headers={Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json'};
  const existing=await fetch(url,{headers});
  if(!existing.ok&&existing.status!==404)throw Error('Ledger read failed');
  const previous=existing.ok?await existing.json():null;
  if(previous){
    const state=JSON.parse(Buffer.from(previous.content,'base64').toString());
    if(state.url!==r.url||state.contentSha256!==r.contentSha256)throw Error('Slot conflict: no overwrite');
    if(!finish)throw Error('Slot already reserved remotely');
  }
  const result=await fetch(url,{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({message:`Record reserve column ${r.date} ${r.slot} [skip ci]`,branch:'main',content:Buffer.from(JSON.stringify(r,null,2)).toString('base64'),...(previous?{sha:previous.sha}:{})})});
  if(!result.ok)throw Error('Ledger write failed; no release permitted');
  fs.mkdirSync(recordDir,{recursive:true});fs.writeFileSync(file,JSON.stringify(r,null,2));
}
const history=await json(`${base}/data/blog-editorial.json`);
if(finish){
  for(const r of records().filter(r=>r.status==='selected')){
    const entry=history.entries[r.url];if(entry?.noteHash!==r.contentSha256)continue;
    const response=await fetch(r.url);if(!response.ok)throw Error('Published URL unavailable');
    const html=await response.text();
    if(!html.includes('blogShell')||!html.includes('blog-editorial.css'))throw Error('Published template mismatch');
    const canonical=html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1];
    if(canonical!==r.url)throw Error('Published canonical mismatch');
    const image=html.match(/<meta\b[^>]*property="og:image"[^>]*content="([^"]+)"/i)?.[1];
    if(!image)throw Error('Published cover missing');
    const cover=await fetch(new URL(image,r.url),{signal:AbortSignal.timeout(30000)});
    if(!cover.ok||!cover.headers.get('content-type')?.startsWith('image/'))throw Error('Published cover unavailable');
    const rss=await(await fetch(`${base}/rss.xml`)).text(),sitemap=await(await fetch(`${base}/sitemap-blog.xml`)).text();
    if(!rss.includes(r.url)||!sitemap.includes(r.url))throw Error('Published discovery links missing');
    if(!dry)await save({...r,status:'published',publicVerifiedAt:new Date(response.headers.get('date')).toISOString(),publishedMetadata:entry});
  }
}else{
  const r=chooseReserve(loadNotes(),records(),now,validateNote,noteHash,Object.keys(history.entries));
  if(!r){console.log('RESERVE_SELECTION=none; no due slot or eligible verified manuscript');process.exit(0);}
  if(!dry)await save(r);
  console.log(JSON.stringify({reserveSelection:r,dryRun:dry}));
}

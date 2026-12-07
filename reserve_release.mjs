import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';

export function publicationMetadata(html){
  const {document}=parseHTML(html);
  return {
    canonical:document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    image:document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
  };
}

export const recordDir='publishing-records/columns';
export function records(dir=recordDir){
  return fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>/^\d{4}-\d{2}-\d{2}-(morning|evening)\.json$/.test(f)).map(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))):[];
}
export function released(note,hash,now,entries=records()){
  return entries.some(r=>r.url===`https://leeandnote.com/blog/issues/${note.slug}/`&&r.contentSha256===hash&&['selected','published'].includes(r.status)&&(r.status==='published'||Date.parse(now)<Date.parse(r.expiresAt))&&Number.isFinite(Date.parse(r.scheduledAt))&&Date.parse(r.scheduledAt)<=Date.parse(now));
}
export function slotAt(now){
  const date=new Date(Date.parse(now)+9*3600000);
  const hour=date.getUTCHours(),minute=hour*60+date.getUTCMinutes();
  // Late runs do not backfill missed slots. GitHub may start a scheduled job late.
  const slot=minute>=360&&minute<450?'morning':minute>=1260&&minute<1350?'evening':null;
  return slot?{date:date.toISOString().slice(0,10),slot,scheduledAt:`${date.toISOString().slice(0,10)}T${slot==='morning'?'06':'21'}:00:00+09:00`}:null;
}
export function chooseReserve(notes,entries,now,validate,hash,publicUrls=[]){
  const slot=slotAt(now);if(!slot)return null;
  if(entries.some(r=>r.date===slot.date&&r.slot===slot.slot))return null;
  if(entries.filter(r=>r.date===slot.date&&['selected','published'].includes(r.status)).length>=2)return null;
  const used=new Set([...publicUrls,...entries.map(r=>r.url)]);
  const recent=new Set(entries.filter(r=>Date.parse(now)-Date.parse(r.scheduledAt)<3*86400000).map(r=>r.topic).filter(Boolean));
  const eligible=notes.filter(n=>{
    const q=n.meta.reserve;
    return q?.enabled===true&&typeof q.topic==='string'&&Number.isFinite(q.priority)&&q.priority>=0&&q.priority<=100&&
      Number.isFinite(Date.parse(q.not_before))&&Number.isFinite(Date.parse(q.expires_at))&&
      Date.parse(q.not_before)<=Date.parse(now)&&Date.parse(now)<Date.parse(q.expires_at)&&
      !used.has(`https://leeandnote.com/blog/issues/${n.slug}/`)&&!recent.has(q.topic)&&validate(n,now).ready;
  }).sort((a,b)=>(b.meta.reserve.priority+(b.meta.reserve.preferred_slot===slot.slot?10:0))-(a.meta.reserve.priority+(a.meta.reserve.preferred_slot===slot.slot?10:0))||Date.parse(a.meta.reserve.expires_at)-Date.parse(b.meta.reserve.expires_at)||a.slug.localeCompare(b.slug));
  const n=eligible[0];
  return n?{...slot,status:'selected',url:`https://leeandnote.com/blog/issues/${n.slug}/`,contentSha256:hash(n),topic:n.meta.reserve.topic,selectedAt:now,expiresAt:n.meta.reserve.expires_at}:null;
}

export async function dailyLedger(date,{fetcher=fetch,repo=process.env.GITHUB_REPOSITORY,token=process.env.GITHUB_TOKEN}={}){
 if(!/^\d{8}$/.test(date)||repo!=='leeandnote/dart-holdings-preview'||!token)throw Error('Daily public sends require the authenticated publishing workflow');
 const iso=`${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}`;
 const url=`https://api.github.com/repos/${repo}/contents/publishing-records/daily/${iso}.json`;
 const headers={Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','Content-Type':'application/json'};
 let sha,state={reportDate:date,channels:{}};
 const old=await fetcher(url,{headers});
 if(old.ok){const j=await old.json();sha=j.sha;state=JSON.parse(Buffer.from(j.content,'base64').toString());if(!state.channels)throw Error('Unrecognized daily publication record; inspect before retry');}
 else if(old.status!==404)throw Error('Cannot read daily publishing ledger');
 async function save(){
  const r=await fetcher(url,{method:'PUT',headers,body:JSON.stringify({message:`Record daily publishing ${iso}`,content:Buffer.from(JSON.stringify(state,null,2)).toString('base64'),...(sha?{sha}:{})})});
  if(!r.ok)throw Error('Cannot persist daily publishing ledger; do not resend blindly');
  sha=(await r.json()).content.sha;
 }
 return {
  async run(channel,send){
   const prior=state.channels[channel];
   if(prior?.status==='published'){console.log(`${channel}: already published; skipped`);return prior.result;}
   if(prior)throw Error(`${channel}: ${prior.status}; compare platform state before retry`);
   state.channels[channel]={status:'attempting',at:new Date().toISOString()};await save();
   try{
    const result=await send();
    if(result==null||(Array.isArray(result)&&!result.length))throw Error('No publication ID returned');
    state.channels[channel]={status:'published',at:new Date().toISOString(),result};await save();return result;
   }catch(e){
    state.channels[channel]={status:'needs_review',at:new Date().toISOString()};
    await save();throw e;
   }
  }
 };
}

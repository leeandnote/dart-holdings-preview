import fs from 'node:fs';
import {loadTelegramConfig,loadMetaConfig,loadInstagramConfig,loadXConfig,oauth1Header} from './send_daily_social_cards.mjs';
const results=[];
async function get(url,token){
 const r=await fetch(url,{headers:token?{authorization:`Bearer ${token}`}:{},signal:AbortSignal.timeout(20000)});
 const j=await r.json();
 if(!r.ok||j.error||j.ok===false)throw new Error(`HTTP ${r.status}; API code ${j.error?.code||j.error_code||'unavailable'}`);
 return j;
}
async function check(channel,fn){
 try{results.push({channel,status:'verified',...await fn()});}
 catch(e){results.push({channel,status:'needs_attention',reason:/^HTTP /.test(e.message)?e.message:'Credential missing, identity mismatch, or network check failed'});}
}
await check('telegram',async()=>{
 const {token,chatId}=await loadTelegramConfig();
 const me=await get(`https://api.telegram.org/bot${token}/getMe`);
 const member=await get(`https://api.telegram.org/bot${token}/getChatMember?${new URLSearchParams({chat_id:chatId,user_id:String(me.result.id)})}`);
 if(!['administrator','creator'].includes(member.result.status)||member.result.can_post_messages===false)throw Error('No post permission');
 return {account:me.result.username,canPost:true};
});
for(const channel of ['threads','instagram'])await check(channel,async()=>{
 const cfg=await(channel==='threads'?loadMetaConfig():loadInstagramConfig());
 const base=channel==='threads'?'https://graph.threads.net/v1.0':'https://graph.instagram.com/v24.0';
 const user=await get(`${base}/me?fields=id,username`,cfg.accessToken);
 if(cfg.userId&&cfg.userId!=='me'&&String(user.id)!==String(cfg.userId))throw Error('Identity mismatch');
 return {account:user.username,id:user.id,scope:'identity only; publishing permission requires an actual post'};
});
await check('x',async()=>{
 const cfg=await loadXConfig(),url='https://api.x.com/2/users/me';
 const r=await fetch(url,{headers:{authorization:cfg.oauth1?oauth1Header('GET',url):`Bearer ${cfg.accessToken}`},signal:AbortSignal.timeout(20000)});
 const j=await r.json();if(!r.ok||!j.data?.id)throw Error(`HTTP ${r.status}; identity check failed`);
 return {account:j.data.username,id:j.data.id,scope:'identity only; media/post permissions not exercised'};
});
const report={checkedAt:new Date().toISOString(),readOnly:true,results};
fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/channel-preflight.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(results.some(r=>r.status!=='verified'))process.exitCode=1;

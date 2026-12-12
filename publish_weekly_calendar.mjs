import {readFile,mkdir,writeFile} from 'node:fs/promises';
import crypto from 'node:crypto';
import {loadXConfig,oauth1Header} from './send_daily_social_cards.mjs';
import {loadWeeklyIssue} from './weekly_issue.mjs';
import {loadTelegramConfig,uploadXImage,createXPost,threadsFetch,waitForThreadsContainer,publishThreadsContainer,loadInstagramConfig,instagramFetch,waitForInstagramContainer} from './send_daily_social_cards.mjs';

const week=process.argv[2];
const issue=await loadWeeklyIssue(week);
const file=`site/assets/weekly/${week}.png`;
const image=await readFile(file);
if(image.subarray(1,4).toString()!=='PNG')throw Error('Invalid PNG');
const {caption,shortCaption}=issue;
if(image.readUInt32BE(16)!==1080||image.readUInt32BE(20)!==1920)throw Error('Expected 1080x1920 PNG');
if(process.argv.includes('--dry-run')){
  console.log(JSON.stringify({week,width:image.readUInt32BE(16),height:image.readUInt32BE(20),caption,shortCaption}));
  process.exit(0);
}
const repo=process.env.GITHUB_REPOSITORY;
if(repo!=='leeandnote/dart-holdings-preview'||!process.env.GITHUB_TOKEN)throw Error('Use the dedicated GitHub workflow.');
const statePath=`publishing-records/weekly/${week}.json`;
const api=`https://api.github.com/repos/${repo}/contents/${statePath}`;
const headers={Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','Content-Type':'application/json'};
let sha;
let state={week,channels:{}};
const existing=await fetch(api,{headers});
if(existing.ok){const data=await existing.json();sha=data.sha;state=JSON.parse(Buffer.from(data.content,'base64').toString());}
else if(existing.status!==404)throw Error('Cannot read publishing ledger');
async function save(){
  const result=await fetch(api,{method:'PUT',headers,body:JSON.stringify({message:`Record weekly calendar publishing ${week}`,content:Buffer.from(JSON.stringify(state,null,2)).toString('base64'),...(sha?{sha}:{})})});
  if(!result.ok)throw Error('Cannot persist publishing ledger; do not retry publishing blindly');
  sha=(await result.json()).content.sha;
}
const url=`https://leeandnote.com/assets/weekly/${week}.png`;
const remote=await fetch(url);
if(!remote.ok||crypto.createHash('sha256').update(Buffer.from(await remote.arrayBuffer())).digest('hex')!==crypto.createHash('sha256').update(image).digest('hex'))throw Error('Public image not deployed or differs from approved image');
const igUrl=`https://leeandnote.com/assets/weekly/${week}-instagram.jpg`;
const igLocal=await readFile(`site/assets/weekly/${week}-instagram.jpg`);
const igRemote=await fetch(igUrl);
if(!igRemote.ok||crypto.createHash('sha256').update(Buffer.from(await igRemote.arrayBuffer())).digest('hex')!==crypto.createHash('sha256').update(igLocal).digest('hex'))throw Error('Instagram image not deployed');
let verifiedInstagramId;
if(process.env.RETRY_THREADS==='true'){
  const previous=state.channels.threads;
  if(previous?.status!=='needs_review'||previous.container||previous.id||!previous.error?.includes('code=190'))throw Error('Threads retry is limited to a confirmed authentication rejection.');
  const token=process.env.THREADS_ACCESS_TOKEN;
  if(!token)throw Error('Threads token missing');
  const response=await fetch('https://graph.threads.net/v1.0/me?fields=id,username',{headers:{Authorization:`Bearer ${token}`}});
  const account=await response.json();
  if(!response.ok||account.username!=='leeandnote'||!account.id)throw Error('Threads identity check failed; no post attempted.');
  console.log(`Verified Threads account ${account.username}`);
  state.history??=[];state.history.push({channel:'threads',...previous});
  delete state.channels.threads;
  await save();
}
if(process.env.RETRY_INSTAGRAM==='true'){
  const previous=state.channels.instagram;
  if(previous?.status!=='needs_review'||previous.container||previous.id||!previous.error?.includes('Error validating access token'))throw Error('Instagram retry is limited to a confirmed authentication rejection.');
  const {accessToken}=await loadInstagramConfig();
  const response=await fetch('https://graph.instagram.com/v24.0/me?fields=id,user_id,username',{headers:{Authorization:`Bearer ${accessToken}`}});
  const account=await response.json();
  if(!response.ok||account.username!=='leeandnote'||!account.user_id)throw Error('Instagram identity check failed; no post attempted.');
  verifiedInstagramId=String(account.user_id);
  console.log(`Verified Instagram account ${account.username}, user_id=${verifiedInstagramId}; configured ID will not be used for this retry.`);
  state.history??=[];state.history.push({channel:'instagram',...previous});
  delete state.channels.instagram;
  await save();
}
for(const channel of ['telegram','x','threads','instagram']){
  if(state.channels[channel]){console.log(`${channel}: existing state ${state.channels[channel].status}; no duplicate sent`);continue;}
  state.channels[channel]={status:'attempting',at:new Date().toISOString()};await save();
  try{
    let id;
    if(channel==='telegram'){
      const {token,chatId}=await loadTelegramConfig();
      const chat=await fetch(`https://api.telegram.org/bot${token}/getChat`,{method:'POST',body:new URLSearchParams({chat_id:chatId})});
      const info=await chat.json();
      if(!chat.ok||info.result?.type!=='channel'||info.result.username!=='leeandnote')throw Error('Telegram identity check failed before sending');
      const form=new FormData();form.set('chat_id',chatId);form.set('caption',caption);form.set('photo',new Blob([image],{type:'image/png'}),`${week}.png`);
      const response=await fetch(`https://api.telegram.org/bot${token}/sendPhoto`,{method:'POST',body:form});
      const result=await response.json();
      if(!response.ok||!result.ok)throw Error(`Telegram rejected request (${response.status})`);
      id=String(result.result.message_id);
      state.channels[channel].chatId=String(result.result.chat.id);
      if(result.result.chat.username)state.channels[channel].url=`https://t.me/${result.result.chat.username}/${id}`;
    }else if(channel==='x'){
      const config=await loadXConfig();
      const endpoint='https://api.x.com/2/users/me';
      const authorization=config.oauth1?oauth1Header('GET',endpoint):'Bearer '+config.accessToken;
      const profile=await fetch(endpoint,{headers:{authorization}});
      const identity=await profile.json();
      if(!profile.ok||identity.data?.username?.toLowerCase()!=='leeandnote')throw Error('X identity check failed before sending');
      const mediaId=await uploadXImage(file);id=await createXPost({text:shortCaption,mediaId});
      state.channels[channel].url=`https://x.com/i/status/${id}`;
    }else if(channel==='threads'){
      const accountResponse=await fetch('https://graph.threads.net/v1.0/me?fields=id,username',{headers:{Authorization:`Bearer ${process.env.THREADS_ACCESS_TOKEN}`}});
      const account=await accountResponse.json();
      if(!accountResponse.ok||account.username!=='leeandnote')throw Error('Threads account verification failed before publishing');
      const container=await threadsFetch('/me/threads',{media_type:'IMAGE',image_url:url,text:caption});
      state.channels[channel].container=container;await save();
      await waitForThreadsContainer(container);id=await publishThreadsContainer(container);
    }else{
      const config=await loadInstagramConfig();
      const accountResponse=await fetch('https://graph.instagram.com/v24.0/me?fields=id,user_id,username',{headers:{Authorization:`Bearer ${config.accessToken}`}});
      const account=await accountResponse.json();
      if(!accountResponse.ok||account.username!=='leeandnote'||!account.user_id)throw Error('Instagram account verification failed before publishing');
      const userId=String(account.user_id);
      const container=await instagramFetch(`/${userId}/media`,{image_url:igUrl,caption});
      state.channels[channel].container=container;await save();
      await waitForInstagramContainer(container);
      id=await instagramFetch(`/${userId}/media_publish`,{creation_id:container});
    }
    state.channels[channel]={...state.channels[channel],status:'published',id:String(id),completedAt:new Date().toISOString()};
    await save();console.log(`${channel}: published ${id}`);
  }catch(error){
    // An interrupted response can mean the post exists. Never auto-resend an uncertain attempt.
    state.channels[channel]={...state.channels[channel],status:'needs_review',error:String(error.message).replace(/https?:\/\/\S+/g,'[url]')};
    await save();console.log(`${channel}: needs_review`);
  }
}
await mkdir('weekly-result',{recursive:true});await writeFile('weekly-result/result.json',JSON.stringify(state,null,2));
if(Object.values(state.channels).some(c=>c.status!=='published'))process.exitCode=1;

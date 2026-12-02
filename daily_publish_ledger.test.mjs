import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyLedger} from './daily_publish_ledger.mjs';
function backend(){let record,revision=0;return {fetcher:async(_url,opts)=>{
 if(opts.method==='PUT'){record=JSON.parse(Buffer.from(JSON.parse(opts.body).content,'base64'));return {ok:true,json:async()=>({content:{sha:String(++revision)}})};}
 return record?{ok:true,json:async()=>({sha:String(revision),content:Buffer.from(JSON.stringify(record)).toString('base64')})}:{ok:false,status:404};
},get:()=>record};}
const settings={repo:'leeandnote/dart-holdings-preview',token:'test-only'};
test('successful channels are not sent twice across processes',async()=>{
 const b=backend();let calls=0;let ledger=await dailyLedger('20261203',{...settings,...b});
 await ledger.run('telegram',async()=>{assert.equal(b.get().channels.telegram.status,'attempting');calls++;return [123];});
 ledger=await dailyLedger('20261203',{...settings,...b});assert.deepEqual(await ledger.run('telegram',async()=>{calls++;return [456];}),[123]);assert.equal(calls,1);
});
test('uncertain failures require review, but other channels can be sent',async()=>{
 const b=backend(),ledger=await dailyLedger('20261203',{...settings,...b});
 await assert.rejects(ledger.run('x',async()=>{throw Error('timeout')}));
 assert.equal(b.get().channels.x.status,'needs_review');await assert.rejects(ledger.run('x',async()=>[2]),/compare platform/);
 await ledger.run('telegram',async()=>[3]);assert.equal(b.get().channels.telegram.status,'published');
});
test('failed ledger persistence prevents a public send',async()=>{
 let sent=false;const ledger=await dailyLedger('20261203',{...settings,fetcher:async(_u,o)=>o.method==='PUT'?{ok:false}:{ok:false,status:404}});
 await assert.rejects(ledger.run('telegram',async()=>{sent=true;return [1]}));assert.equal(sent,false);
});

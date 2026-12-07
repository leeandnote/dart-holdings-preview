import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import YAML from 'yaml';
import {columnSlot, dispatchColumn, COLUMN_CRON} from './cloudflare-scheduler/src/columns.js';
import {slotAt} from './reserve_release.mjs';
const env = {GITHUB_REPOSITORY:'leeandnote/dart-holdings-preview',GITHUB_REF:'main'};
const now = Date.parse('2026-12-07T12:25:00Z');
function mock(state=null,runs=[]) {
 const calls=[];
 const request=async(url,options)=>{calls.push({url,options});return url.includes('/contents/') ? new Response(state?JSON.stringify(state):'',{status:state?200:404}) : url.includes('/runs?') ? Response.json({workflow_runs:runs}) : new Response(null,{status:204});};
 return {calls,request};
}
test('column windows match release gate across every minute in a KST day',()=>{
 for(let minute=0;minute<1440;minute++){
  const time=Date.parse('2026-12-06T15:00:00Z')+minute*60000;
  assert.equal(columnSlot(time)?.slot,slotAt(new Date(time).toISOString())?.slot);
 }
});
test('column dispatch uses only site published-only path and no paid/news budget',async()=>{
 const m=mock();assert.equal((await dispatchColumn(env,now,{},m.request,now)).action,'column-dispatched');
 const sent=m.calls.at(-1);assert.match(sent.url,/site-deploy.yml\/dispatches$/);
 assert.deepEqual(JSON.parse(sent.options.body).inputs,{published_only:true,release_reserve:true,news_budget:'0'});
});
test('published, active, expired or delayed attempts never dispatch again',async()=>{
 for(const [state,runs,expected] of [[{status:'published'},[],'column-already-published'],[null,[{status:'queued'}],'column-site-busy'],[{status:'selected',expiresAt:'2026-12-01'},[],'column-needs-review']]){
  const m=mock(state,runs);assert.equal((await dispatchColumn(env,now,{},m.request,now)).action,expected);assert.ok(!m.calls.some(c=>c.options.method==='POST'));
 }
 const m=mock();assert.equal((await dispatchColumn(env,now,{},m.request,now+86400000)).action,'column-outside-window');assert.equal(m.calls.length,0);
});
test('workflow YAML keeps explicit manual release and valid fallback schedules',()=>{
 const workflow=YAML.parse(fs.readFileSync('.github/workflows/site-deploy.yml','utf8'));
 assert.equal(workflow.on.workflow_dispatch.inputs.release_reserve.default,false);
 assert.equal(workflow.on.schedule.length,2);
 assert.match(fs.readFileSync('cloudflare-scheduler/wrangler.toml','utf8'),new RegExp(COLUMN_CRON.replaceAll('*','\\*')));
});

import test from 'node:test';import assert from 'node:assert/strict';
import {reserveBudget,collectDisclosures,normalizeDisclosure} from './collect_stock_disclosures.mjs';
import {stockModel,stockType,linkStockNames} from './stock_pages.mjs';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
test('durable budget survives retries and fails closed at 15000',()=>{let s;for(let i=0;i<15;i++)s=reserveBudget(s,'2026-12-03',String(i));assert.throws(()=>reserveBudget(s,'2026-12-03','16'));assert.throws(()=>reserveBudget(s,'2026-12-03','0'));assert.equal(reserveBudget(s,'2026-12-04','1').reserved,1000);});
test('collector stops before exceeding reserved calls without leaking API key',async()=>{let calls=0;await assert.rejects(collectDisclosures({key:'private',maxCalls:1,request:async()=>{calls++;return {ok:true,json:async()=>({status:'000',total_page:2,list:[]})};}}),/allowance/);assert.equal(calls,1);await assert.rejects(collectDisclosures({key:'private',request:async()=>{throw Error('private');}}),e=>!e.message.includes('private'));});
test('normalize excludes non-stock records and enforces receipt date',()=>{assert.equal(normalizeDisclosure({stock_code:'',rcept_no:'1'}),null);assert.equal(normalizeDisclosure({stock_code:'005930',rcept_no:'20261203000001',rcept_dt:'20261202'}),null);});
test('stock pages use 90 day distinct receipt threshold',()=>{const rows=[1,2,3].map(i=>({code:'005930',name:'삼성전자',receiptNo:'2026120300000'+i,date:'20261203'}));assert.equal(stockModel(rows,'2026-12-03')[0].noindex,false);assert.equal(stockModel([rows[0],rows[0]],'2026-12-03')[0].noindex,true);assert.equal(stockModel(rows,'2027-04-01').length,0);assert.equal(stockType({title:'임원ㆍ주요주주특정증권등소유상황보고서'}),'임원보고');});
test('history receipts never replace full disclosure records',()=>{
 const full={code:'005930',name:'삼성전자',receiptNo:'20261203000001',date:'20261203',title:'Report'};
 const history={...full,historyOnly:true,title:undefined};
 for(const rows of [[full,history],[history,full]]){
  const record=stockModel(rows,'2026-12-03')[0].rows[0];
  assert.equal(record.title,'Report');assert.ok(!record.historyOnly);
 }
});
test('stock linking preserves table cells and recovery markup across builds',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stock-link-'));
 try{
  const file=path.join(dir,'index.html');fs.writeFileSync(file,'<html><body><table><tbody><tr><td class="stock"><strong>삼성전자</strong><small>005930</small></td></tr></tbody></table></body></html>');
  const stocks=[{code:'005930',name:'삼성전자'}];
  linkStockNames(dir,stocks);const once=fs.readFileSync(file,'utf8');
  assert.match(once,/<strong><a href="\/stock\/005930\/">삼성전자<\/a><\/strong>/);
  linkStockNames(dir,stocks);assert.equal(fs.readFileSync(file,'utf8'),once);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

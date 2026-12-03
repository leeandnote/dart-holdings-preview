import test from 'node:test';import assert from 'node:assert/strict';
import {reportQuestions} from './home_report_layout.mjs';
import {barTrend} from './home_dashboard.mjs';
test('questions are backed by real rows and missing subjects stay absent',()=>{
 assert.deepEqual(reportQuestions([],[],'2026-12-03'),[]);
 const q=reportQuestions([{code:'005930',rows:[{name:'삼성전자',date:'20261202',receiptNo:'20261202000001',delta:1.2,reporter:'제출인'}]}],[],'2026-12-03');
 assert.equal(q.length,2);assert.match(q[0].answer,/1.2%p/);assert.match(q[0].basis,/2026.12.02/);assert.match(q[0].url,/20261202000001/);
});
test('bar trend does not turn absent records into observations',()=>{
 const svg=barTrend([{date:'20261202',count:null},{date:'20261203',count:5}],'공시');assert.equal((svg.match(/<rect/g)||[]).length,1);assert.match(svg,/5건/);
});

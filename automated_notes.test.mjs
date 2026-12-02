import test from 'node:test';
import assert from 'node:assert/strict';
import {noteHash,validateNote,automatedChecks} from './note_series.mjs';
const now='2026-12-02T12:00:00Z';
function fixture(){
 const n={slug:'automated-test',body:'검증용 문장입니다. '.repeat(300),meta:{series:'basics',series_no:1,title:'테스트',subtitle:'테스트 설명',publish_at:now,related_terms:[],references:[{title:'Source A',url:'https://example.org/a',checked_at:'2026-12-02'},{title:'Source B',url:'https://example.org/b',checked_at:'2026-12-02'}]}};
 n.meta.review={status:'automated_verified',method:'source_checked_ai_editorial_v1',reviewed_at:now,content_sha256:noteHash(n),checks:Object.fromEntries(automatedChecks.map(k=>[k,{passed:true,evidence:'Test fixture only: checked against the source document.'}])),sources:n.meta.references.map(r=>({...r,official:true,content_sha256:'a'.repeat(64)}))};
 return n;
}
test('complete automated evidence permits a due note without impersonating human review',()=>{assert.deepEqual(validateNote(fixture(),now).errors,[]);});
test('changed content, missing source evidence, failed checks and future reviews fail closed',()=>{
 for(const mutate of [n=>n.body+='changed',n=>n.meta.review.sources.pop(),n=>n.meta.review.checks.numbers.passed=false,n=>n.meta.review.reviewed_at='2026-12-03T12:00:00Z',n=>delete n.meta.review]){
  const n=fixture();mutate(n);assert.equal(validateNote(n,now).ready,false);
 }
});
test('automated review does not bypass quality or future publication gates',()=>{
 const n=fixture();n.body='Short';n.meta.review.content_sha256=noteHash(n);assert.equal(validateNote(n,now).ready,false);
 const scheduled=fixture();scheduled.meta.publish_at='2026-12-03T12:00:00Z';scheduled.meta.review.content_sha256=noteHash(scheduled);assert.equal(validateNote(scheduled,now).due,false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {series} from './note_series.mjs';
import {coverSvg,coverTitle,coverLayout} from './series_covers.mjs';
test('all series use common unnumbered character-free cover layout',()=>{
 for(const key of Object.keys(series)){
  const svg=coverSvg({series:key,slug:key,title:series[key].name,series_no:99});
  assert.match(svg,/width="1200" height="630"/);
  assert.ok(svg.includes(series[key].name));
  assert.match(svg,/LEE&amp;NOTE/);
  assert.doesNotMatch(svg,/<image|linearGradient|no\.99/);
 }
});
test('cover title preserves complete fallback text and fits safe width',()=>{
 const title='해외주식은 올랐는데 원화 기준 평가 수익률은 왜 달라질까요';
 const layout=coverLayout(title);
 assert.equal(layout.lines.join('').replaceAll(' ',''),title.replaceAll(' ',''));
 assert.ok(layout.lines.length<=2&&layout.size>20);
 assert.equal(coverTitle({slug:'rights-offering-disclosure-guide'}),'유상증자 공시');
 assert.doesNotMatch(coverSvg({slug:'safe-title',series:'basics',keyword:'<외부 & 자료>'}),/<외부/);
});

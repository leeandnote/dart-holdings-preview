import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseHTML} from 'linkedom';
import {applyRenewalLayout,seoSnapshot} from './renewal_layout.mjs';

for(const file of ['site/index.html','site/5percent.html','site/calendar.html','site/blog/index.html','site/blog/issues/rights-offering-disclosure-guide/index.html']) {
  test(`preserve SEO and content, replace chrome once: ${file}`,()=>{
    const input=fs.readFileSync(file,'utf8'), output=applyRenewalLayout(input);
    assert.deepEqual(seoSnapshot(output),seoSnapshot(input));
    assert.equal(applyRenewalLayout(output),output);
    const before=parseHTML(input).document, after=parseHTML(output).document;
    assert.deepEqual([...after.querySelectorAll('main h1,article h1')].map(n=>n.textContent),[...before.querySelectorAll('main h1,article h1')].map(n=>n.textContent));
    assert.equal(after.querySelectorAll('#rn-header').length,1);
    assert.equal(after.querySelectorAll('.rn-mobile-bar > *').length,5);
    assert.equal(after.querySelector('.rn-mobile-bar > :nth-child(3)').getAttribute('href'),'https://t.me/leeandnote');
    assert.deepEqual([...after.querySelectorAll('#rn-navigation > a, #rn-navigation .rn-nav-toggle')].map(n=>n.textContent),['타임라인','공시','리포트','주요일정','블로그']);
    assert.deepEqual([...after.querySelectorAll('#rn-navigation .rn-subnav a')].map(a=>a.getAttribute('href')),['/5percent','/executives','/contracts','/major-events']);
    assert.equal(after.querySelectorAll('header.topbar').length,0);
  });
}

test('pages that already carry the old header are migrated to the new menu and logo',()=>{
  const old='<html><head><title>t</title><link rel="stylesheet" href="/renewal.css"></head><body><header id="rn-header"><div class="rn-nav-inner"><a class="rn-logo" href="/"><img src="/assets/brand/wordmark-light.png"></a><nav id="rn-navigation"><a href="/5percent">5%보고</a><a href="/blog/issues/">인사이트</a></nav></div></header><main><h1>글</h1></main><script src="/renewal.js" defer></script></body></html>';
  const out=applyRenewalLayout(old), d=parseHTML(out).document;
  assert.deepEqual([...d.querySelectorAll('#rn-navigation > a, #rn-navigation .rn-nav-toggle')].map(n=>n.textContent),['타임라인','공시','리포트','주요일정','블로그']);
  assert.equal(d.querySelector('.rn-logo img').getAttribute('src'),'/assets/brand/wordmark-dark.png');
  assert.match(d.querySelector('link[rel=stylesheet]').getAttribute('href'),/^\/renewal\.css\?v=/);
  assert.equal(applyRenewalLayout(out),out);
});

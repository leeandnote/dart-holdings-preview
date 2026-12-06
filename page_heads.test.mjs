import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {applyPageHeads} from './page_heads.mjs';

test('bare titles get a page head with an English label; existing heads get the label added once', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-'));
  try {
    fs.mkdirSync(path.join(dir, 'daily'));
    fs.writeFileSync(path.join(dir, 'stock-terms.html'), '<html><body><main><nav>홈</nav><h1>주식·공시 용어 Q&amp;A</h1><p>작성·운영 리앤노트</p><section>x</section></main></body></html>');
    fs.writeFileSync(path.join(dir, 'daily/index.html'), '<html><body><main><header><h1>데일리 시황</h1><p class="bc-lead">설명</p></header></main></body></html>');
    assert.equal(applyPageHeads(dir), 2); applyPageHeads(dir);
    const t = fs.readFileSync(path.join(dir, 'stock-terms.html'), 'utf8');
    assert.match(t, /<nav>홈<\/nav><header class="rn-page-head"><p>ENCYCLOPEDIA<\/p><h1>주식·공시 용어 Q&amp;A<\/h1><p>작성·운영 리앤노트<\/p><\/header><section>/);
    const dl = fs.readFileSync(path.join(dir, 'daily/index.html'), 'utf8');
    assert.equal((dl.match(/<p>DAILY<\/p>/g) || []).length, 1);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

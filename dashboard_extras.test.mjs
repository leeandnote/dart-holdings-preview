import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {applyDashboardExtras} from './dashboard_extras.mjs';

test('dashboards: link strip removed, DART source line under the title, alert and source cards once', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dx-'));
  try {
    fs.writeFileSync(path.join(dir, 'executives.html'), '<html><head></head><body><main><section class="pageHero"><div><p class="eyebrow">DISCLOSURE DATA</p><h1>임원·주요주주 공시</h1><p id="period" class="muted">갱신</p></div></section><section class="infoEssay">x</section></main><nav class="searchReadingLinks"><a href="/x">주식 공시 보는 법</a></nav></body></html>');
    assert.equal(applyDashboardExtras(dir), 1); applyDashboardExtras(dir);
    const h = fs.readFileSync(path.join(dir, 'executives.html'), 'utf8');
    assert.doesNotMatch(h, /searchReadingLinks/);
    assert.match(h, /<p id="period" class="muted">갱신<\/p><p class="dash-source">.*금융감독원 전자공시시스템\(DART\)/);
    assert.equal((h.match(/class="dash-extras"/g) || []).length, 1);
    assert.match(h, /href="https:\/\/t\.me\/leeandnote"/);
    assert.match(h, /임원ㆍ주요주주특정증권등소유상황보고서/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

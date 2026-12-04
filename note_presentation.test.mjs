import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {tidyNotePresentation} from './note_presentation.mjs';
test('notes keep facts and sources while moving production metadata below the article',()=>{
 const html='<html><head></head><body><article data-note-series="basics"><header><h1>Title</h1><p>Subtitle</p><p>Basis</p></header><div class="articleBody"><p class="rn-editorial-method">Old notice</p><p>Actual explanation</p><figure><ol><li>Step</li></ol></figure><table><tr><td>Data</td></tr></table><section class="rn-references">Source</section><p>이 글은 AI가 작성하고 검증했습니다.</p></div></article></body></html>';
 const {document:d}=parseHTML(tidyNotePresentation(html,{basis_date:'2026-12-05',review:{status:'automated_verified'}}));
 assert.equal(d.querySelector('header p'),null);
 assert.equal(d.querySelector('.rn-editorial-method'),null);
 assert.match(d.querySelector('.articleBody').textContent,/Actual explanation/);
 assert.equal(d.querySelector('.rn-references').textContent,'Source');
 assert.ok(d.querySelector('.note-process'));
 assert.ok(d.querySelector('.note-comparison'));
 assert.match(d.querySelector('.note-production').textContent,/AI 작성.*2026|2026.*AI 작성/);
});

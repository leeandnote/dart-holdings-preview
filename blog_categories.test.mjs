import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {applyBlogCategories, categoryOf} from './blog_categories.mjs';

const card = (badge, slug, title) => `<article class="rn-note-card"><a href="/blog/issues/${slug}/" class="rn-note-cover"><img src="/a.png"></a><div><p class="rn-note-badge">${badge}</p><h3><a href="/blog/issues/${slug}/">${title}</a></h3><small>3분</small></div></article>`;

test('series map to the three categories', () => {
  assert.equal(categoryOf('disclosure'), 'dictionary');
  assert.equal(categoryOf('basics'), 'daily');
  assert.equal(categoryOf('investor'), 'weekly');
  assert.equal(categoryOf('weekly'), 'weekly');
});

test('cards with the unnumbered "name · BADGE" badge are still categorised', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-'));
  try {
    fs.mkdirSync(path.join(dir, 'blog'), {recursive: true});
    fs.writeFileSync(path.join(dir, 'blog/index.html'), `<html><head><title>블로그</title></head><body><main><div class="rn-editor-grid rn-series-grid">${card('공시백과 · DISCLOSURE', 'rights', '유상증자')}${card('제도 노트 · POLICY &amp; LAW', 'law', '상법 개정')}${card('위클리 공시 · WEEKLY', 'w1', '이번 주 공시')}${card('기초 노트 · BASICS', 'bond', '금리와 채권')}</div></main></body></html>`);
    const r = applyBlogCategories(dir);
    assert.deepEqual([r.dictionary, r.weekly, r.daily], [2, 1, 1]);
    const html = fs.readFileSync(path.join(dir, 'blog/index.html'), 'utf8');
    assert.match(html, /<b>공시백과<\/b><\/p>/);
    assert.match(html, /유상증자/); assert.match(html, /이번 주 공시/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('blog home: tabs, dictionary/weekly/daily sections, relabelled cards, category pages, daily renamed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-'));
  try {
    fs.mkdirSync(path.join(dir, 'blog'), {recursive: true}); fs.mkdirSync(path.join(dir, 'daily'), {recursive: true});
    fs.writeFileSync(path.join(dir, 'blog/index.html'), `<html><head><title>블로그</title></head><body><main><header class="rn-discovery-heading"><p>INSIGHT</p><h1>공시로 읽는 시장 이야기</h1></header><nav class="rn-category-tabs"><a href="/blog/">전체</a><a href="/series/disclosure/">공시 해부</a></nav>
<div class="rn-editor-grid rn-series-grid">${card('DISCLOSURE no.06', 'rights', '유상증자')}${card('INVESTOR no.04', 'vip', 'VIP자산운용')}${card('BASICS no.07', 'bond', '금리와 채권')}</div>
<section id="daily-notes"><h2>데일리 노트</h2><ul class="rn-daily-list"><li><a href="/blog/5percent/x/">12.04 5%보고</a></li></ul><nav class="rn-pagination"><a href="/blog/">1</a></nav></section></main></body></html>`);
    fs.writeFileSync(path.join(dir, 'daily/index.html'), '<html><head><title>데일리 노트 | 리앤노트</title></head><body><main><header><h1>데일리 노트</h1></header></main></body></html>');
    const r = applyBlogCategories(dir);
    assert.deepEqual([r.dictionary, r.weekly, r.daily], [1, 1, 1]);
    const html = fs.readFileSync(path.join(dir, 'blog/index.html'), 'utf8');
    assert.match(html, /<a href="\/blog\/encyclopedia\/">공시백과<\/a><a href="\/blog\/weekly\/">위클리 공시<\/a><a href="\/daily\/">데일리 시황<\/a>/);
    assert.match(html, /<b>공시백과<\/b><\/p>/); assert.doesNotMatch(html, /공시 해부|큰손 노트|시황 노트|no\.06/);
    assert.match(html, /<b>위클리 공시<\/b>/);
    assert.match(html, /<b>데일리 시황<\/b>/);
    assert.match(html, /rn-daily-list/); assert.match(html, /rn-editor-grid/);
    assert.doesNotMatch(html, /기초 노트|데일리 노트<\/h2>/);
    const dict = fs.readFileSync(path.join(dir, 'blog/encyclopedia/index.html'), 'utf8');
    assert.match(dict, /<h3 class="bc-sub">전체 글<small>1편/); assert.doesNotMatch(dict, /금리와 채권/);
    const dl = fs.readFileSync(path.join(dir, 'daily/index.html'), 'utf8');
    assert.match(dl, /<h1>데일리 시황<\/h1>/); assert.match(dl, /최근 글<small>1편/); assert.match(dl, /금리와 채권/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

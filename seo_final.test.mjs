import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {seoFor, stockNames, brandTitle, applyFinalSeo} from './seo_final.mjs';
import {pages} from './site_metadata.mjs';

const page = (h1, links) => `<html><head><title>x</title></head><body><main><h1>${h1}</h1>${links.map(n => `<a href="/stock/00${String(n.length).padStart(4, '0')}/">${n}</a>`).join('')}</main></body></html>`;

test('허브 페이지 타이틀·설명은 브랜드 포함 50자, 설명 140자 이내', () => {
  for (const [route, [title, desc]] of Object.entries(pages)) {
    assert.ok(title.length <= 50, route + ' title ' + title.length);
    assert.ok(desc.length >= 35 && desc.length <= 140, route + ' desc ' + desc.length);
    assert.match(title, /리앤노트/);
  }
  assert.equal(new Set(Object.values(pages).map(p => p[0])).size, Object.keys(pages).length);
});

test('옛 양식 데일리 노트는 종목명·날짜가 들어간 고유 제목을 만든다', () => {
  const [t, d] = seoFor('/blog/executives/2026-08-27/', page('임원보고공시 요약 노트', ['엠엑스로보틱스', '아바코', 'HLB이노베이션', '롯데리츠']));
  assert.equal(t, '엠엑스로보틱스·아바코 등 4종목 임원·주요주주 지분변동 · 2026.08.27 임원보고 | 리앤노트');
  assert.match(d, /^2026년 8월 27일 접수된 임원·주요주주 소유상황보고 공시 요약입니다\. 엠엑스로보틱스·아바코·HLB이노베이션 등 4개 종목의 /);
  const [t5] = seoFor('/blog/5percent/2026-07-08/', page('매드업·오가닉티코스메틱 5% 신규 보고', ['매드업', '매드업', '오가닉티코스메틱']));
  assert.equal(t5, '매드업·오가닉티코스메틱 5% 신규 보고 · 2026.07.08 5%보고 | 리앤노트');
  const [tm] = seoFor('/blog/major-events/2026-10-07/', page('한미사이언스 에페오토인젝터주(에페글레나타이드) 식품의약품안전처 품목허가 승인·한미약품 에페오토인젝터주 품목허가 승인', ['한미사이언스']));
  assert.ok(tm.length < 60, tm);
  assert.match(tm, /^한미사이언스 .*… 외 1건 · 2026\.10\.07 투자판단 \| 리앤노트$/);
});

test('새 양식 데일리 노트와 일반 글은 기존 제목을 유지한다', () => {
  assert.equal(seoFor('/blog/executives/2026-11-20/', page('11.20 임원보고 54건｜하나에어로 +8,203,900주·옵토닉스 외', ['하나에어로'])), null);
  assert.equal(seoFor('/blog/issues/etf-vs-individual-stocks/', page('ETF', [])), null);
  assert.match(seoFor('/blog/archive/2026-10/', '')[0], /^2026년 10월 공시 노트 아카이브/);
  assert.match(seoFor('/blog/page/3/', '')[0], /3페이지/);
});

test('종목명 추출은 중복과 안내 문구를 뺀다', () => {
  assert.deepEqual(stockNames('<main><a href="/stock/005930/">삼성전자</a><a href="/stock/005930/">삼성전자</a><a href="/stock/000660/">공시 보기 →</a><a href="https://leeandnote.com/stock/000660/">SK하이닉스</a></main>'), ['삼성전자', 'SK하이닉스']);
});

test('옛 브랜드 꼬리표를 리앤노트로 바꾼다', () => {
  assert.equal(brandTitle('개인정보처리방침 | DART 지분변동 이슈'), '개인정보처리방침 | 리앤노트');
  assert.equal(brandTitle('2026.07.08 A 5% 신규 보고 | 5%보고공시'), '2026.07.08 A 5% 신규 보고 | 리앤노트');
  assert.equal(brandTitle('삼성전자 공시 | 리앤노트'), '삼성전자 공시 | 리앤노트');
});

test('전체 적용: 허브 메타와 OG가 함께 바뀌고 홈에 WebSite 구조화 데이터가 들어간다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-'));
  try {
    fs.writeFileSync(path.join(dir, 'index.html'), '<html><head><title>old</title><meta name="description" content="old"><link rel="canonical" href="https://leeandnote.com/"></head><body><main><h1>x</h1></main></body></html>');
    fs.mkdirSync(path.join(dir, 'stocks'));
    fs.writeFileSync(path.join(dir, 'stocks/index.html'), '<html><head><title>차트 타임라인 | 리앤노트</title><link rel="canonical" href="https://leeandnote.com/stocks/"></head><body></body></html>');
    const r = applyFinalSeo(dir);
    assert.equal(r.changed, 2);
    const home = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.match(home, /<title>리앤노트 \| 주식 차트·공시·증시 일정을 한눈에 보는 주식 정보 사이트<\/title>/);
    assert.match(home, /property="og:title" content="리앤노트 \| 주식 차트/);
    assert.match(home, /"@type":"WebSite"/);
    const stocks = fs.readFileSync(path.join(dir, 'stocks/index.html'), 'utf8');
    assert.match(stocks, /<meta name="description" content="코스피·코스닥 시가총액·거래대금 상위/);
    assert.equal(applyFinalSeo(dir).changed, 0, '두 번 돌려도 바뀌지 않아야 한다');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('Organization sameAs에 공식 채널이 모두 들어간다', async () => {
  const {channelLinks} = await import('./channel_menu.mjs');
  for (const u of ['https://t.me/leeandnote', 'https://www.instagram.com/leeandnote/', 'https://www.threads.com/@leeandnote', 'https://blog.naver.com/leeandnote', 'https://open.kakao.com/me/leeandnote']) assert.ok(channelLinks.includes(u), u);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-'));
  try {
    fs.writeFileSync(path.join(dir, 'index.html'), '<html><head><title>x</title><link rel="canonical" href="https://leeandnote.com/"><script type="application/ld+json">{"@type":"Organization","sameAs":["https://t.me/leeandnote"]}</script></head><body></body></html>');
    applyFinalSeo(dir);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.ok(!html.includes('"sameAs":["https://t.me/leeandnote"]'));
    assert.match(html, /"sameAs":\["https:\/\/www\.instagram\.com\/leeandnote\/"/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

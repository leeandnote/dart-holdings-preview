import test from 'node:test';
import assert from 'node:assert/strict';
import {computeReaction, trendType, trendEvents, trendSection, trendGeometry, mergeNews, newsByDay, publisherName} from './stock_trend.mjs';

const prices = Array.from({length: 80}, (_, i) => ({date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), close: 100 + i}));
const exec = (no, reporter, role, delta) => ({title: '임원ㆍ주요주주특정증권등소유상황보고서', date: '20260115', receiptNo: '2026011500000' + no, reporter, reporterType: role, shareDelta: delta, shareDeltaText: (delta > 0 ? '+' : '') + delta.toLocaleString('ko-KR') + '주'});

test('reaction uses the last close before the event as the base', () => {
  const r = computeReaction(prices, '2026-01-11');
  assert.equal(prices[r.baseIdx].date, '2026-01-10');
  assert.equal(r.d1, 110 / 109 - 1);
  assert.equal(r.pre5, 109 / 104 - 1);
  assert.equal(computeReaction(prices, '2026-04-01').d1, null);
});

test('disclosure titles map to trend types', () => {
  assert.equal(trendType('주식등의대량보유상황보고서(일반)'), '지분보고');
  assert.equal(trendType('임원ㆍ주요주주특정증권등소유상황보고서'), '임원보고');
  assert.equal(trendType('단일판매ㆍ공급계약체결'), '수주');
  assert.equal(trendType('특수관계인과의보험거래'), '기타');
});

test('a day of executive reports says who moved the most, in plain words', () => {
  const ev = trendEvents([exec(1, '김상무', '상무 · 비등기임원', 300), exec(2, '이 재 용', '오너·특수관계', 11158000), exec(3, '박상무', '상무 · 비등기임원', -200)], prices)[0];
  assert.match(ev.summary, /임원·주요주주 3명 보유주식 변동/);
  assert.match(ev.summary, /최대 이재용 \+11,158,000주/);
  assert.equal(ev.lines[0], '이재용 오너 · +11,158,000주');
  const single = trendEvents([exec(4, '최정현', '상무 · 비등기임원', 362)], prices)[0];
  assert.equal(single.summary, '최정현 상무 보유주식 +362주');
});

test('5% reports show the stake change and reason', () => {
  const details = new Map([['20260115000009', {'직전지분율': 19.69, '이번지분율': 19.8, '보고사유': '- 보유주식수 변동\n- 계약 변경'}]]);
  const ev = trendEvents([{title: '주식등의대량보유상황보고서(일반)', date: '20260115', receiptNo: '20260115000009', reporter: '삼성물산'}], prices, {details})[0];
  assert.equal(ev.summary, '삼성물산 5% 지분 보고 · 19.69% → 19.8%');
  assert.equal(ev.lines[0], '삼성물산 · 지분율 19.69% → 19.8% · 보유주식수 변동');
});

test('news: merged across builds, deduped, recent only, company name required', () => {
  const now = Date.parse('2026-12-05T00:00:00Z');
  const a = {title: '삼성전자, HBM 공급 확대', url: 'https://a.example/1', date: '2026-12-04T01:00:00Z', publisher: 'A'};
  const dup = {title: '삼성전자, HBM 공급 확대…', url: 'https://b.example/2', date: '2026-12-04T02:00:00Z', publisher: 'B'};
  const old = {title: '삼성전자 옛 기사', url: 'https://a.example/old', date: '2024-01-01T00:00:00Z'};
  const other = {title: 'SK하이닉스 기사', url: 'https://a.example/x', date: '2026-12-04T00:00:00Z'};
  const merged = mergeNews([a], [a, dup, old, other], '삼성전자', now);
  assert.deepEqual(merged.map(n => n.url).length, 1);
  assert.equal(newsByDay(merged).get('2026-12-04').length, 1);
  assert.equal(publisherName('www.yna.co.kr'), '연합뉴스');
});

test('page shows related news and never includes membership or paid values', () => {
  const rows = [{title: '주식등의대량보유상황보고서(일반)', date: '20260201', receiptNo: '20260201000001', reporter: '삼성물산'}];
  const news = [{title: '삼성전자 관련 기사', url: 'https://n.example/1', date: '2026-02-01T03:00:00Z', publisher: '연합뉴스'}, {title: '삼성전자 다른 날 기사', url: 'https://n.example/2', date: '2026-02-20T03:00:00Z', publisher: '뉴스1'}];
  const html = trendSection({code: '005930', name: '삼성전자', rows}, prices, {news});
  const json = JSON.parse(html.match(/<script type="application\/json" id="trend-data">([\s\S]*?)<\/script>/)[1]);
  const ev = json.events.find(x => x.kind === 'disclosure');
  assert.equal(ev.news[0].title, '삼성전자 관련 기사');
  assert.ok(json.events.some(x => x.kind === 'news' && x.date === '2026-02-20'));
  assert.doesNotMatch(html, /멤버십|PRO|d5|d20/);
});

test('markers on the same day stack instead of overlapping', () => {
  const g = trendGeometry(prices.map(p => p.close), [70, 70, 71], 63);
  assert.deepEqual(g.marks.map(m => m.stack), [0, 1, 0]);
  assert.equal(trendGeometry(prices.map(p => p.close), [5], 63).marks[0], null);
});

test('report names read as plain Korean', async () => {
  const {plainTitle} = await import('./stock_trend.mjs');
  assert.equal(plainTitle('최대주주등소유주식변동신고서'), '최대주주 측 보유주식 변동 신고');
  assert.equal(plainTitle('기업설명회(IR)개최(안내공시)'), 'IR(기업설명회) 개최 안내');
  assert.equal(plainTitle('분기보고서 (2026.09)'), '2026년 09월 분기보고서 제출');
  assert.equal(plainTitle('[기재정정]특수관계인과의보험거래'), '[정정] 특수관계인과의 보험 거래');
  assert.equal(plainTitle('처음 보는 공시'), '처음 보는 공시');
});

test('news collection is incremental: one page when caught up, no repeated backfill searches', async () => {
  const {fetchTrendNews} = await import('./stock_trend.mjs');
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'news-'));
  try {
    const now = new Date().toISOString();
    const previous = {items: [{title: '삼성전자 어제 기사', url: 'https://x.example/old', date: new Date(Date.now() - 3600000).toISOString()}], tried: []};
    let naverCalls = 0;
    const request = async url => {
      if (url.startsWith('https://leeandnote.com/')) return {ok: true, json: async () => previous};
      naverCalls++;
      return {ok: true, json: async () => ({items: [{title: '삼성전자 새 기사', originallink: 'https://x.example/new' + naverCalls, pubDate: now}, {title: '삼성전자 이어지는 기사', originallink: 'https://x.example/older', pubDate: new Date(Date.now() - 7200000).toUTCString()}]})};
    };
    const r = await fetchTrendNews(dir, {codes: ['005930'], names: {'005930': '삼성전자'}, env: {NAVER_CLIENT_ID: 'i', NAVER_CLIENT_SECRET: 's'}, request});
    assert.equal(r.samsung.calls, 1);
    assert.equal(naverCalls, 1);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('universe: top trading value per market, no preferred shares or SPACs', async () => {
  const {trendUniverse} = await import('./stock_trend.mjs');
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uni-'));
  try {
    fs.mkdirSync(path.join(dir, 'data/prices'), {recursive: true});
    const px = (code, value) => fs.writeFileSync(path.join(dir, 'data/prices', code + '.js'), `window.__PRICE_CHUNKS__=window.__PRICE_CHUNKS__||{};window.__PRICE_CHUNKS__['${code}'] = ${JSON.stringify(Array.from({length: 130}, (_, i) => ({date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), close: 1000, volume: value})))};`);
    px('000010', 5); px('000020', 9); px('000025', 99); px('000030', 50); px('000040', 7);
    fs.writeFileSync(path.join(dir, 'data/latest.json'), JSON.stringify({rows: [
      {'종목코드': '000010', '시장': 'KOSPI', '종목명': '가'}, {'종목코드': '000020', '시장': 'KOSPI', '종목명': '나'}, {'종목코드': '000025', '시장': 'KOSPI', '종목명': '나우'},
      {'종목코드': '000030', '시장': 'KOSDAQ', '종목명': '다스팩1호'}, {'종목코드': '000040', '시장': 'KOSDAQ', '종목명': '라'}]}));
    const u = trendUniverse(dir);
    assert.deepEqual(u.filter(x => x.market === 'KOSPI').map(x => x.code), ['000020', '000010']);
    assert.deepEqual(u.filter(x => x.market === 'KOSDAQ').map(x => x.code), ['000040']);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('chart x-axis follows real dates and draws missing-price stretches as gaps', async () => {
  const {timePath} = await import('./stock_trend.mjs');
  const rows = [['2026-01-01', 100], ['2026-01-02', 101], ['2026-02-20', 120], ['2026-02-21', 119]];
  const g = timePath(rows, 92);
  assert.equal(g.start, 0);
  assert.ok(Math.abs(g.X(1) - (1 / 51) * 1000) < 1);  // 1월 2일은 기간의 1/51 지점
  assert.match(g.gaps, /^M/);                         // 48일 빈 구간은 점선
  assert.equal((g.solid.match(/M/g) || []).length, 2);  // 실선은 빈 구간에서 끊김
  assert.equal(timePath(rows, 10).start, 2);            // 최근 10일만
});

test('stock badge: first letter, stable color per code', async () => {
  const {badgeInitial, stockBadge} = await import('./stock_trend.mjs');
  assert.equal(badgeInitial('삼성전자'), '삼');
  assert.equal(badgeInitial('SK하이닉스'), 'SK');
  assert.equal(badgeInitial('NAVER'), 'NA');
  assert.equal(stockBadge('005930', '삼성전자'), stockBadge('005930', '삼성전자'));
});

test('stock badge uses the company logo when the build has one', async () => {
  const {useLogos, stockBadge} = await import('./stock_trend.mjs');
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logo-'));
  try {
    fs.mkdirSync(path.join(dir, 'logos')); fs.writeFileSync(path.join(dir, 'logos/005930.svg'), '<svg/>');
    assert.equal(useLogos(dir), 1);
    assert.match(stockBadge('005930', '삼성전자'), /has-logo"[^>]*><img src="\/logos\/005930\.svg"/);
    assert.match(stockBadge('000660', 'SK하이닉스'), />SK</);
  } finally { useLogos(path.join(dir, 'none')); fs.rmSync(dir, {recursive: true, force: true}); }
});

test('news older than 21 days is dropped (Naver API terms)', async () => {
  const {NEWS_KEEP_DAYS} = await import('./stock_trend.mjs');
  assert.equal(NEWS_KEEP_DAYS, 21);
  const now = Date.parse('2026-12-12T00:00:00Z');
  const items = mergeNews([{title: '고영 수주', url: 'https://a.kr/1', date: '2026-11-10T00:00:00Z'}, {title: '고영 실적', url: 'https://a.kr/2', date: '2026-12-01T00:00:00Z'}], [], '고영', now);
  assert.deepEqual(items.map(n => n.url), ['https://a.kr/2']);
});

test('memos stay on the timeline, big moves without disclosures get a marker, and days link to a news search', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const {loadMemos, newsSearchUrl} = await import('./stock_trend.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memo-'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data/notes.json'), JSON.stringify({'000001': [{date: '2026-02-10', text: '1분기 실적 발표, 영업이익 +209%', url: 'https://dart.fss.or.kr/x', source: 'DART'}, {date: 'bad', text: 'x'}, {date: '2026-02-11', text: ' '}]}));
  const memos = loadMemos(dir, '000001');
  assert.equal(memos.length, 1);
  const px = prices.map(p => ({...p}));
  px[50].close = px[49].close * 1.12; // 2026-02-20: +12%, no disclosure
  for (let i = 51; i < px.length; i++) px[i].close = px[50].close + (i - 50);
  const html = trendSection({code: '000001', name: '테스트', rows: []}, px, {memos});
  const data = JSON.parse(html.match(/<script type="application\/json" id="trend-data">(.*?)<\/script>/s)[1]);
  const memo = data.events.find(ev => ev.kind === 'memo');
  assert.equal(memo.summary, '1분기 실적 발표, 영업이익 +209%');
  assert.equal(memo.url, 'https://dart.fss.or.kr/x');
  const move = data.events.find(ev => ev.kind === 'move');
  assert.equal(move.date, px[50].date);
  assert.match(move.summary, /\+12\.0% · 공시 없음/);
  assert.equal(data.name, '테스트');
  assert.match(html, /메모 1건/);
  const url = newsSearchUrl('고영', '2026-04-17');
  assert.match(url, /search\.naver\.com/);
  assert.match(url, /ds=2026\.04\.17&de=2026\.04\.18/);
  assert.match(url, /from20260417to20260418/);
});

test('memo candidates: big moves with no disclosure or memo, nothing stored from news', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const {memoCandidates} = await import('./memo_candidates.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cand-'));
  for (const d of ['data/prices', 'data/trend-history', 'data/corp']) fs.mkdirSync(path.join(dir, d), {recursive: true});
  const px = [['2026-03-02', 100], ['2026-03-03', 110], ['2026-03-04', 111], ['2026-03-05', 95], ['2026-03-06', 96], ['2026-03-09', 108]].map(([date, close]) => ({date, open: close, high: close, low: close, close, volume: 1}));
  fs.writeFileSync(path.join(dir, 'data/prices/000001.js'), `window.__PRICE_CHUNKS__=window.__PRICE_CHUNKS__||{};window.__PRICE_CHUNKS__['000001'] = ${JSON.stringify(px)};`);
  fs.writeFileSync(path.join(dir, 'data/trend-history/000001.json'), JSON.stringify({rows: [{date: '20260304', title: '연결재무제표기준영업(잠정)실적(공정공시)'}]}));
  fs.writeFileSync(path.join(dir, 'data/corp/000001.json'), JSON.stringify({name: '테스트', disclosures: []}));
  fs.writeFileSync(path.join(dir, 'data/notes.json'), JSON.stringify({'000001': [{date: '2026-03-09', text: '직접 쓴 메모'}]}));
  const list = memoCandidates(dir, '000001', {days: 30});
  // 03-03 +10%: 공시 없음 → 후보, 03-05 −14%: 전날 공시 → 제외, 03-09 +12.5%: 메모 있음 → 제외
  assert.deepEqual(list.map(c => c.date), ['2026-03-03']);
  assert.match(list[0].search, /from20260303to20260304/);
});

test('big moves are explained by the market, co-moving stocks, or the stock alone', async () => {
  const {classifyMove, explainMove} = await import('./stock_trend.mjs');
  assert.equal(classifyMove(-0.095, -0.056, -0.096), '시장 전체 흐름');
  assert.equal(classifyMove(-0.131, -0.041, -0.119), '같이 움직이는 종목과 동반');
  assert.equal(classifyMove(0.115, 0.006, 0.001), '이 종목만 움직임');
  assert.equal(classifyMove(0.1, -0.06, null), '이 종목만 움직임');
  const moves = {market: new Map([['2026-02-20', 0.01]]), peers: new Map([['000001', [{code: 'A', name: '가', corr: 0.8}, {code: 'B', name: '나', corr: 0.7}]]]), ret: (c, d) => ({A: 0.09, B: 0.07})[c]};
  const w = explainMove(moves, '000001', '2026-02-20', 0.12);
  assert.equal(w.label, '같이 움직이는 종목과 동반');
  assert.equal(Math.round(w.peerAvg * 1000), 80);
  const px = prices.map(p => ({...p}));
  px[50].close = px[49].close * 1.12;
  for (let i = 51; i < px.length; i++) px[i].close = px[50].close + (i - 50);
  const html = trendSection({code: '000001', name: '테스트', rows: []}, px, {moves: {...moves, market: new Map([[px[50].date, 0.01]]), ret: (c, d) => (d === px[50].date ? {A: 0.09, B: 0.07}[c] : undefined)}});
  const data = JSON.parse(html.match(/id="trend-data">(.*?)<\/script>/s)[1]);
  const move = data.events.find(ev => ev.kind === 'move');
  assert.match(move.summary, /같이 움직이는 종목과 동반/);
  assert.match(move.lines[1], /가 \+9\.0%, 나 \+7\.0%/);
});

test('news: a stock searched within 4 hours is not searched again, even when builds pile up', async () => {
  const {fetchTrendNews} = await import('./stock_trend.mjs');
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'news-'));
  try {
    const previous = {items: [{title: '삼성전자 기사', url: 'https://x.example/a', date: new Date(Date.now() - 3600000).toISOString()}], tried: [], fetchedAt: new Date(Date.now() - 3600000).toISOString()};
    let naverCalls = 0;
    const request = async url => url.startsWith('https://leeandnote.com/') ? {ok: true, json: async () => previous} : (naverCalls++, {ok: true, json: async () => ({items: []})});
    const r = await fetchTrendNews(dir, {codes: ['005930'], names: {'005930': '삼성전자'}, env: {NAVER_CLIENT_ID: 'i', NAVER_CLIENT_SECRET: 's'}, request});
    assert.equal(naverCalls, 0);
    assert.equal(r.recent, 1);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'data/news/005930.json'), 'utf8'));
    assert.equal(saved.items.length, 1, '지난 기사는 그대로 둔다');
    assert.equal(saved.fetchedAt, previous.fetchedAt, '마지막 검색 시각은 바꾸지 않는다');
    previous.fetchedAt = new Date(Date.now() - 5 * 3600000).toISOString();
    await fetchTrendNews(dir, {codes: ['005930'], names: {'005930': '삼성전자'}, env: {NAVER_CLIENT_ID: 'i', NAVER_CLIENT_SECRET: 's'}, request});
    assert.equal(naverCalls, 1, '4시간이 지나면 다시 검색한다');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('universe: existing stocks stay, empty seats fill by market cap per market', async () => {
  const {selectUniverse} = await import('./stock_trend.mjs');
  const c = [
    {code: '000010', market: 'KOSPI', name: 'A', mcap: 5}, {code: '000020', market: 'KOSPI', name: 'B', mcap: 900},
    {code: '000030', market: 'KOSPI', name: 'C', mcap: 500}, {code: '000040', market: 'KOSPI', name: 'D', mcap: 700},
    {code: '000050', market: 'KOSDAQ', name: 'E', mcap: 0}, {code: '000060', market: 'KOSDAQ', name: 'F', mcap: 30}, {code: '000070', market: 'KOSDAQ', name: 'G', mcap: 10}, {code: '000080', market: 'KOSDAQ', name: '정지', mcap: 99, active: false}];
  const u = selectUniverse(c, ['000010', '000050'], {target: {KOSPI: 3, KOSDAQ: 2}});
  const k = u.filter(x => x.market === 'KOSPI');
  assert.deepEqual(k.map(x => x.code), ['000020', '000040', '000010'], '시가총액이 작아도 기존 종목은 남고, 시가총액 순으로 정렬');
  assert.deepEqual(k.map(x => x.source), ['mcap', 'mcap', 'base']);
  assert.deepEqual(k.map(x => x.rank), [1, 2, 3]);
  assert.deepEqual(u.filter(x => x.market === 'KOSDAQ').map(x => x.code), ['000060', '000050']);
  assert.equal(selectUniverse(c, ['000010', '000020', '000030', '000040'], {target: {KOSPI: 2, KOSDAQ: 0}}).length, 4, '기존 종목이 목표보다 많아도 빼지 않는다');
});

test('universe: a pinned list file is used as is; delisted stocks without prices drop out', async () => {
  const {trendUniverse} = await import('./stock_trend.mjs');
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uni-'));
  try {
    fs.mkdirSync(path.join(dir, 'data/prices'), {recursive: true});
    const px = code => fs.writeFileSync(path.join(dir, 'data/prices', code + '.js'), `window.__PRICE_CHUNKS__['${code}'] = ${JSON.stringify(Array.from({length: 80}, (_, i) => ({date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), close: 1000, volume: 1})))};`);
    px('005930'); px('000010');
    fs.writeFileSync(path.join(dir, 'data/trend-universe.json'), JSON.stringify({list: [
      {code: '005930', market: 'KOSPI', name: '삼성전자', rank: 1, mcap: 9}, {code: '000010', market: 'KOSDAQ', name: '가', rank: 1, mcap: 2}, {code: '000099', market: 'KOSDAQ', name: '폐지', rank: 2, mcap: 1}]}));
    assert.deepEqual(trendUniverse(dir).map(x => x.code), ['005930', '000010']);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('universe builder reads common shares from the DART share-count report', async () => {
  const {commonShares, reportOrder, fetchShares, plausibleCap} = await import('./build_trend_universe.mjs');
  assert.equal(plausibleCap({mcap: 151e12, value: 7e7}), false, '거래대금에 비해 터무니없이 큰 시가총액은 버린다');
  assert.equal(plausibleCap({mcap: 1.3e11, value: 7.3e6}), true, '거래가 적은 종목은 그대로');
  assert.equal(commonShares([{se: '보통주', istc_totqy: '68,603,950'}, {se: '우선주', istc_totqy: '100'}, {se: '합계', istc_totqy: '68,604,050'}]), 68603950);
  assert.deepEqual(reportOrder(new Date('2026-12-12'))[0], [2026, '11014']);
  assert.equal(commonShares([{se: '보통주', istc_totqy: '14,000,000,000', distb_stock_co: '139,000,000', tesstk_co: '1,000,000'}]), 140000000, '한도를 잘못 적은 보고서는 유통+자기주식으로');
  const seen = [];
  const request = async url => { seen.push(url.match(/reprt_code=(\d+)/)[1]); return {json: async () => seen.length < 2 ? {status: '013'} : {status: '000', list: [{se: '보통주', istc_totqy: '1,000'}]}}; };
  const r = await fetchShares('00000001', {key: 'k', request, now: new Date('2026-12-12'), pause: 0, wait: [0]});
  assert.deepEqual([r.shares, r.basis, r.calls], [1000, '2026-11012', 2], '3분기 보고서가 없으면 반기 보고서로');
});

test('DART requests retry after a dropped connection, and fresh history files are skipped', async () => {
  const {dartJson, backfillDisclosures} = await import('./backfill_trend_history.mjs');
  let n = 0;
  const flaky = async () => { if (++n < 3) throw new Error('fetch failed'); return {json: async () => ({status: '000'})}; };
  assert.deepEqual(await dartJson('u', {request: flaky, wait: [0]}), {status: '000'});
  assert.equal(n, 3);
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-'));
  try {
    fs.mkdirSync(path.join(root, 'data/trend-history'), {recursive: true}); fs.mkdirSync(path.join(root, 'data/corp'), {recursive: true});
    fs.writeFileSync(path.join(root, 'data/trend-history/000010.json'), JSON.stringify({fetchedAt: new Date().toISOString(), rows: []}));
    fs.writeFileSync(path.join(root, 'data/corp/000020.json'), JSON.stringify({corpCode: '00000020'}));
    let calls = 0;
    const request = async () => { calls++; return {json: async () => ({status: '013'})}; };
    const r = await backfillDisclosures([{code: '000010'}, {code: '000020', name: 'B'}], {root, key: 'k', request, pause: 0});
    assert.deepEqual([r.skipped, r.done, calls], [1, 1, 1]);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

test('price audit: Naver candles parse, flat placeholder days are caught and replaced', async () => {
  const {parseNaverSise, auditSeries, reconcile} = await import('./price_audit.mjs');
  const naver = parseNaverSise(` [['날짜', '시가', '고가', '저가', '종가', '거래량', '외국인소진율'],
["20261209", 58000, 59000, 57500, 58600, 116581, 3.1],
["20261210", 59000, 66500, 58800, 65200, 900000, 3.2],
["20261211", 66000, 84700, 65800, 84400, 1616828, 3.3]
]`);
  assert.equal(naver.length, 3);
  assert.deepEqual(naver[1], {date: '2026-12-10', open: 59000, high: 66500, low: 58800, close: 65200, volume: 900000});
  const ours = [{date: '2026-12-09', open: 58000, high: 59000, low: 57500, close: 58600, volume: 116581}, {date: '2026-12-10', open: 58600, high: 58600, low: 58600, close: 58600, volume: 0}, {date: '2026-12-11', open: 66000, high: 84700, low: 65800, close: 84400, volume: 1616828}];
  assert.deepEqual(auditSeries(ours).map(x => x.type).sort(), ['flat', 'limit']);
  const {items, diffs} = reconcile(ours, naver);
  assert.equal(items[1].close, 65200);
  assert.deepEqual(diffs.map(x => x.type), ['close']);
  assert.deepEqual(auditSeries(items), [], '고친 뒤에는 문제가 없다');
});

test('daily change uses the exchange base price (Naver/HTS figure), not the previous after-hours close', async () => {
  const {parseNaverDaily, attachBases, dayChange} = await import('./price_audit.mjs');
  // 실제 네이버 응답 형태 (한국피아이엠 12/10~12/11): 12/10 일봉 종가 69,800원, 12/11 기준가 70,800원
  const bases = parseNaverDaily([
    {localTradedAt: '2026-12-11', closePrice: '84,500', compareToPreviousClosePrice: '13,700', compareToPreviousPrice: {code: '2'}, fluctuationsRatio: '19.35'},
    {localTradedAt: '2026-12-10', closePrice: '69,800', compareToPreviousClosePrice: '11,200', compareToPreviousPrice: {code: '2'}, fluctuationsRatio: '19.11'},
    {localTradedAt: '2026-12-09', closePrice: '59,100', compareToPreviousClosePrice: '1,200', compareToPreviousPrice: {code: '2'}, fluctuationsRatio: '2.07'},
    {localTradedAt: '2026-12-08', closePrice: '179,500', compareToPreviousClosePrice: '-7,400', compareToPreviousPrice: {code: '5'}, fluctuationsRatio: '-3.96'},
  ]);
  assert.equal(bases.get('2026-12-11').base, 70800);
  assert.equal(bases.get('2026-12-08').base, 186900, '하락 부호 처리');
  const items = attachBases([{date: '2026-12-09', close: 59100}, {date: '2026-12-10', close: 69800}, {date: '2026-12-11', close: 84500}], bases);
  assert.equal(items[2].base, 70800);
  assert.equal(items[1].base, 58600, '12/10 기준가 58,600원(전날 일봉 59,100원과 다름)');
  assert.equal(+(dayChange(items[1], items[2]) * 100).toFixed(2), 19.35);
  assert.equal(+(dayChange(items[0], items[1]) * 100).toFixed(2), 19.11);
});

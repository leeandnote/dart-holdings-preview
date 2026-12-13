// 리포트 시안용 뉴스 제목 수집 (수동 실행 전용). 사이트·배포와 무관하며 결과는 실행 로그로만 남긴다.
// 제목·언론사·날짜·링크만 모으고 본문은 받지 않는다.
import zlib from 'node:zlib';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') && a.push([x.slice(2), all[i + 1]]), a), []));
const queries = String(args.queries || '').split('|').map(s => s.trim()).filter(Boolean);
const from = args.from || '2026-06-01';
let calls = 0;
const plain = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;|&#39;/g, "'");
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function page(query, start, sort) {
  calls++;
  const r = await fetch(`https://naverapihub.apigw.ntruss.com/search/v1/news?query=${encodeURIComponent(query)}&display=100&start=${start}&sort=${sort}&format=json`, {
    headers: {'X-NCP-APIGW-API-KEY-ID': process.env.NAVER_CLIENT_ID, 'X-NCP-APIGW-API-KEY': process.env.NAVER_CLIENT_SECRET}, signal: AbortSignal.timeout(15000)
  });
  if (!r.ok) throw Error(`naver news ${r.status} ${query} ${start}`);
  return (await r.json()).items || [];
}

const out = {from, queries: {}, calls: 0};
for (const q of queries) {
  const [sort, query] = q.startsWith('sim:') ? ['sim', q.slice(4)] : ['date', q];
  const rows = [];
  for (let start = 1; start <= 1000; start += 100) {
    let items;
    try { items = await page(query, start, sort); } catch (e) { console.log('ERR', e.message); break; }
    for (const it of items) { const t = Date.parse(it.pubDate); if (!Number.isFinite(t)) continue; const d = new Date(t + 9 * 3600e3).toISOString().slice(0, 16); rows.push([d, plain(it.title), it.originallink || it.link]); }
    const last = items.at(-1);
    if (items.length < 100 || (sort === 'date' && last && new Date(Date.parse(last.pubDate)).toISOString().slice(0, 10) < from)) break;
    await sleep(120);
  }
  out.queries[q] = rows.filter(r => r[0].slice(0, 10) >= from);
  console.log(`query ${q}: ${rows.length} fetched, ${out.queries[q].length} kept, oldest ${rows.at(-1)?.[0]}`);
}
out.calls = calls;
const b64 = zlib.gzipSync(Buffer.from(JSON.stringify(out))).toString('base64');
console.log(`NEWS_PULL_BEGIN calls=${calls} bytes=${b64.length}`);
for (let i = 0; i < b64.length; i += 4000) console.log('NP ' + b64.slice(i, i + 4000));
console.log('NEWS_PULL_END');

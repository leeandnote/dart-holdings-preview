// 시세 출처 비교(수동 진단용): 같은 종목·날짜의 종가를 여러 출처에서 받아 나란히 출력한다.
const codes = (process.argv[2] || '448900,005930').split(',');
const H = {'user-agent': 'Mozilla/5.0', referer: 'https://finance.naver.com/'};
const get = async (url, json = true) => { try { const r = await fetch(url, {headers: H, signal: AbortSignal.timeout(20000)}); const t = await r.text(); return json ? JSON.parse(t) : t; } catch (e) { return 'ERR ' + e.message; } };
for (const c of codes) {
  console.log('=====', c);
  const a = await get(`https://api.finance.naver.com/siseJson.naver?symbol=${c}&requestType=1&startTime=20261207&endTime=20261212&timeframe=day`, false);
  console.log('siseJson', String(a).replace(/\s+/g, ' ').slice(0, 600));
  const b = await get(`https://fchart.stock.naver.com/sise.nhn?symbol=${c}&timeframe=day&count=5&requestType=0`, false);
  console.log('fchart', (String(b).match(/data="[^"]+"/g) || [String(b).slice(0, 200)]).join(' '));
  const d = await get(`https://api.stock.naver.com/chart/domestic/item/${c}/day?startDateTime=202612070000&endDateTime=202612120000`);
  console.log('api.stock chart', JSON.stringify(d).slice(0, 700));
  const e = await get(`https://m.stock.naver.com/api/stock/${c}/price?pageSize=5&page=1`);
  console.log('m.stock price', JSON.stringify(e).slice(0, 900));
  const f = await get(`https://m.stock.naver.com/api/stock/${c}/basic`);
  console.log('m.stock basic', JSON.stringify(f).slice(0, 700));
}

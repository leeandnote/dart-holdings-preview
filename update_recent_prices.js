import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { completedCloseCutoff, allPriceTargets } from './price_refresh_policy.mjs';
import { fetchNaver } from './price_audit.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, "site", "data");
const latestPath = path.join(dataDir, "latest.json");
const priceDir = path.join(dataDir, "prices");
const currentPricesPath = path.join(dataDir, "current_prices.js");
const eventPricesPath = path.join(dataDir, "event_prices.js");
const pricesIndexPath = path.join(dataDir, "prices.js");
const range = process.argv.includes("--range") ? process.argv[process.argv.indexOf("--range") + 1] : "1mo";
const concurrency = Number(process.argv.includes("--concurrency") ? process.argv[process.argv.indexOf("--concurrency") + 1] : 24);
const maxStocks = Number(process.argv.includes("--max") ? process.argv[process.argv.indexOf("--max") + 1] : 0);
const timeoutMs = Number(process.argv.includes("--timeout-ms") ? process.argv[process.argv.indexOf("--timeout-ms") + 1] : 10000);
const cutoffKey = completedCloseCutoff();
const cutoff = new Date(`${cutoffKey}T00:00:00Z`);


function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

function readWindowObject(file) {
  if (!fs.existsSync(file)) return {};
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const match = text.match(/=\s*(\{.*\});?\s*$/s);
  if (!match) return {};
  try {
    return JSON.parse(match[1]);
  } catch {
    return {};
  }
}


function rowValue(row, key, fallback = "") {
  return row[key] ?? fallback;
}


function parseChunk(code) {
  const file = path.join(priceDir, `${code}.js`);
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const match = text.match(/=\s*(\[.*\]);?\s*$/s);
  if (!match) return [];
  try {
    return JSON.parse(match[1]);
  } catch {
    return [];
  }
}

function mergeCandles(oldItems, newItems) {
  const map = new Map();
  for (const item of oldItems || []) {
    if (item?.date) map.set(item.date, item);
  }
  for (const item of newItems || []) {
    if (item?.date) map.set(item.date, item);
  }
  return [...map.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

// 네이버 일봉이 기준이다(한국거래소 정규장 종가). 네이버가 실패할 때만 야후로 받는다.
// 야후는 종가에 넥스트레이드 애프터마켓 가격이 섞이거나, 받지 못한 날을 전날 종가·거래량 0으로 채워 두는 경우가 있다.
// 네이버가 실패하면 야후로 덮어쓰지 않는다. 기존 파일이 아예 없는 종목만 야후로 처음 채운다.
const sourceCount = { naver: 0, yahoo: 0, kept: 0 };
const naverFailures = [];
async function fetchCandles(stock, hasOld) {
  try {
    const from = new Date(Date.parse(`${cutoffKey}T00:00:00Z`) - 45 * 86400000).toISOString().slice(0, 10);
    const items = (await fetchNaver(stock.code, from, cutoffKey, { timeout: timeoutMs })).filter((x) => x.date <= cutoffKey);
    if (items.length) { sourceCount.naver++; return items; }
    throw new Error("empty");
  } catch (error) {
    if (naverFailures.length < 5) naverFailures.push(`${stock.code}:${error.message}`);
    if (hasOld) { sourceCount.kept++; return []; }
  }
  sourceCount.yahoo++;
  return fetchYahooCandles(stock);
}

async function fetchYahooCandles(stock) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${stock.symbol}?range=${range}&interval=1d&events=history&includeAdjustedClose=true`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let data;
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" }, signal: controller.signal });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    data = await res.json();
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`Yahoo timeout after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  const result = data?.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0];
  if (!timestamps.length || !quote) throw new Error("empty chart result");
  const items = [];
  // Yahoo는 장 마감 직후 몇 시간 동안 마지막 일봉의 close를 null로 두고 meta.regularMarketPrice에만 종가를 준다.
  // 마지막 일봉이 그 거래일(regularMarketTime)과 같은 날이면 meta 종가로 채운다.
  const meta = result?.meta || {};
  const kstDay = (seconds) => new Date((seconds + 9 * 60 * 60) * 1000).toISOString().slice(0, 10);
  const marketDay = Number.isFinite(meta.regularMarketTime) ? kstDay(meta.regularMarketTime) : null;
  for (let i = 0; i < timestamps.length; i += 1) {
    const open = quote.open?.[i];
    const high = quote.high?.[i] ?? (i === timestamps.length - 1 ? meta.regularMarketDayHigh : null);
    const low = quote.low?.[i] ?? (i === timestamps.length - 1 ? meta.regularMarketDayLow : null);
    let close = quote.close?.[i];
    if (close == null && i === timestamps.length - 1 && marketDay && kstDay(timestamps[i]) === marketDay && Number(meta.regularMarketPrice) > 0) {
      close = meta.regularMarketPrice;
    }
    if (open == null || high == null || low == null || close == null) continue;
    const date = new Date((timestamps[i] + 9 * 60 * 60) * 1000);
    const dateKey = date.toISOString().slice(0, 10);
    if (dateKey > cutoffKey) continue;
    items.push({
      date: dateKey,
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
      volume: Number(quote.volume?.[i] || 0),
    });
  }
  return items;
}

function round(value) {
  return Math.round(Number(value) * 100) / 100;
}

function writeChunk(code, items) {
  const json = JSON.stringify(items);
  const text = `window.__PRICE_CHUNKS__ = window.__PRICE_CHUNKS__ || {}; window.__PRICE_CHUNKS__['${code}'] = ${json};`;
  fs.writeFileSync(path.join(priceDir, `${code}.js`), text, "utf8");
}

async function runPool(targets, worker) {
  let index = 0;
  const workers = Array.from({ length: Math.min(concurrency, targets.length) }, async () => {
    while (index < targets.length) {
      const current = index++;
      await worker(targets[current], current);
    }
  });
  await Promise.all(workers);
}

function closestEventPrice(items, yyyymmdd) {
  if (!items?.length || !yyyymmdd || yyyymmdd.length !== 8) return null;
  const target = new Date(`${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}T00:00:00`);
  let best = null;
  let bestDiff = Infinity;
  for (const item of items) {
    const diff = Math.abs(new Date(`${item.date}T00:00:00`) - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = item;
    }
  }
  return best ? { date: best.date, close: best.close } : null;
}

async function main() {
  fs.mkdirSync(priceDir, { recursive: true });
  const latest = readJson(latestPath);
  const extraRows=[];
  for(const name of ['disclosure_signals.json','convex_price_targets.json']){
    const file=path.join(dataDir,name);
    if(fs.existsSync(file)){const data=readJson(file);extraRows.push(...(Array.isArray(data)?data:data.rows||data.items||[]));}
  }
  // 이미 가격 파일이 있는 종목(차트 타임라인 종목 등)도 함께 갱신한다. 시장 구분은 종목별 공시 스냅샷(corp_cls Y/K)에서 읽는다.
  const corpDir=path.join(dataDir,'corp');
  for(const file of fs.existsSync(priceDir)?fs.readdirSync(priceDir).filter(n=>/^\d{6}\.js$/.test(n)):[]){
    const code=file.slice(0,6),corpFile=path.join(corpDir,code+'.json');
    if(!fs.existsSync(corpFile))continue;
    try{
      const corp=readJson(corpFile),cls=(corp.disclosures||[]).find(d=>d.market)?.market;
      const market=cls==='Y'?'KOSPI':cls==='K'?'KOSDAQ':'';
      if(market)extraRows.push({code,market,name:corp.name||''});
    }catch{}
  }
  const allTargets=allPriceTargets([...(latest.rows||[]),...extraRows]);
  const targets=maxStocks>0?allTargets.slice(0,maxStocks):allTargets;
  const currentPrices = readWindowObject(currentPricesPath);
  const mergedPrices = new Map();
  const errors = [];

  await runPool(targets, async (stock, i) => {
    if ((i + 1) % 50 === 0 || i === 0) {
      console.log(`[${i + 1}/${targets.length}] ${stock.code} ${stock.name}`);
    }
    try {
      const oldItems = parseChunk(stock.code);
      const newItems = await fetchCandles(stock, oldItems.length > 0);
      const merged = mergeCandles(oldItems, newItems).filter(item=>item.date<=cutoffKey);
      if (!merged.length) throw new Error("no candles");
      writeChunk(stock.code, merged);
      mergedPrices.set(stock.code, merged);
      const latestClosed = merged.at(-1);
      if (latestClosed) currentPrices[stock.code] = { date: latestClosed.date, close: latestClosed.close };
    } catch (error) {
      errors.push({ code: stock.code, name: stock.name, symbol: stock.symbol, error: error.message });
      const oldItems = parseChunk(stock.code);
      const latestClosed = oldItems.filter((item) => item.date <= cutoffKey).at(-1);
      if (latestClosed) currentPrices[stock.code] = { date: latestClosed.date, close: latestClosed.close };
    }
  });

  const eventPrices = {};
  for (const row of latest.rows || []) {
    const code = rowValue(row, "종목코드");
    const obligationDate = rowValue(row, "보고의무발생일") || rowValue(row, "보고의무발생일자") || rowValue(row, "변동일") || rowValue(row, "접수일");
    if (!code || !obligationDate) continue;
    const key = `${code}_${obligationDate}`;
    if (eventPrices[key]) continue;
    const items = mergedPrices.get(code) || parseChunk(code);
    const eventPrice = closestEventPrice(items, String(obligationDate));
    if (eventPrice) eventPrices[key] = eventPrice;
  }

  const generatedAt = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).replace("T", " ");
  fs.writeFileSync(currentPricesPath, `window.__CURRENT_PRICES__ = ${JSON.stringify(currentPrices)};`, "utf8");
  fs.writeFileSync(eventPricesPath, `window.__EVENT_PRICES__ = ${JSON.stringify(eventPrices)};`, "utf8");
  fs.writeFileSync(
    pricesIndexPath,
    `window.__PRICE_DATA__ = ${JSON.stringify({
      generatedAt,
      source: "Yahoo Finance chart API recent merge",
      range,
      interval: "1d",
      completeCloseCutoff: cutoffKey,
      stockCount: Object.keys(currentPrices).length,
      targetCount: targets.length,
      latestDateDistribution: Object.values(currentPrices).reduce((counts,item)=>{counts[item.date]=(counts[item.date]||0)+1;return counts;},{}),
      staleCount: Object.values(currentPrices).filter(item=>item.date<cutoffKey).length,
      errorCount: errors.length,
      errors,
      prices: {},
    })}; window.__PRICE_CHUNKS__ = window.__PRICE_CHUNKS__ || {};`,
    "utf8"
  );
  console.log(`PRICE_SOURCES naver=${sourceCount.naver} kept=${sourceCount.kept} yahoo=${sourceCount.yahoo} naverFailSample=${naverFailures.join(',')}`);
  console.log(`Recent price cache done: ${targets.length} attempted / ${Object.keys(currentPrices).length} cached stocks, ${errors.length} errors, cutoff ${cutoffKey}`);
  if(targets.length&&errors.length===targets.length)throw new Error('All price requests failed; cache remains stale.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

// 공시 페이지(5%·임원·수주·투자판단)가 방문자마다 Convex에서 120일치를 읽던 것을 정적 파일(/data/live/*.json)로 바꾼다.
// 배포 때도 직전 스냅샷을 사이트에서 받아 최근 3일치만 Convex에서 더한다. 전체 120일 재조회는 7일에 한 번.
// (Convex Database I/O 무료 한도 1GB/월: 하루 10회 넘는 배포마다 전체를 읽으면 한도를 넘는다)
import fs from 'node:fs';
import path from 'node:path';
import { cachedConvexQuery } from './convex_read_cache.mjs';

const ENDPOINT = 'https://quiet-cardinal-118.convex.cloud', ORIGIN = 'https://leeandnote.com';
export const SNAPSHOTS = {
  holdings: ['dart:listDailyReportItemsRange', 3000],
  executive: ['dart:listExecutiveDailyReportItemsRange', 3000],
  contracts: ['dart:listContractDailyReportItemsRange', 3000],
  'major-events': ['dart:listMajorEventDailyReportItemsRange', 1000],
};
const ymd = d => d.toISOString().slice(0, 10).replaceAll('-', '');
const key = r => r.receiptNo || r.url || JSON.stringify(r);

async function previous(name, request) {
  try { const r = await request(`${ORIGIN}/data/live/${name}.json?v=${Date.now()}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return null; const j = await r.json(); return Array.isArray(j.rows) ? j : null; }
  catch { return null; }
}

export async function buildLiveSnapshots(distDir, { now = new Date(), query = cachedConvexQuery, request = fetch } = {}) {
  const kst = new Date(now.getTime() + 9 * 3600000), endDe = ymd(kst), bgnDe = ymd(new Date(kst.getTime() - 120 * 86400000));
  const recentDe = ymd(new Date(kst.getTime() - 3 * 86400000));
  const dir = path.join(distDir, 'data/live'); fs.mkdirSync(dir, { recursive: true });
  const out = {};
  for (const [name, [fn, limit]] of Object.entries(SNAPSHOTS)) {
    try {
      const prev = await previous(name, request);
      const full = !prev?.rows?.length || !prev.fullAt || now - new Date(prev.fullAt) > 7 * 86400000;
      const fresh = await query(ENDPOINT, fn, { bgnDe: full ? bgnDe : recentDe, endDe, limit });
      if (!Array.isArray(fresh)) throw new Error('bad response');
      const m = new Map(full ? [] : prev.rows.map(r => [key(r), r]));
      for (const r of fresh) m.set(key(r), r);
      const rows = [...m.values()].filter(r => !r.reportDate || r.reportDate >= bgnDe)
        .sort((a, b) => String(b.reportDate || '').localeCompare(String(a.reportDate || '')) || String(b.receiptNo || '').localeCompare(String(a.receiptNo || '')));
      if (!rows.length) { out[name] = 0; continue; }
      fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ generatedAt: now.toISOString(), fullAt: full ? now.toISOString() : prev.fullAt, bgnDe, endDe, rows }));
      out[name] = `${rows.length}${full ? ' full' : ` +${fresh.length}`}`;
    } catch (err) { out[name] = 'error: ' + String(err.message).slice(0, 80); } // 파일이 없으면 브라우저가 예전처럼 Convex에서 전부 읽는다
  }
  return out;
}

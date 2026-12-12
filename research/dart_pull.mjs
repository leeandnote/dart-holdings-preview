// 리포트 시안용 공시 원문 수집 (OpenDART 공식 API). 사이트 빌드와 무관하며 결과는 로그로만 출력한다.
// 사용: DART_API_KEY=... node research/dart_pull.mjs --corps 00579999,00244747 --from 20260608 --to 20261212
//   1) 회사별 전체 공시 목록(유형 제한 없음)  2) 지분·임원·자기주식·계약·주요사항 문서 원문의 표
//   3) 재무 주요계정  4) 5% 주주·최대주주·자기주식·배당 현황  5) 최근 3년 CB·BW 관련 공시 목록
import zlib from 'node:zlib';

const KEY = process.env.DART_API_KEY;
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CORPS = arg('--corps', '').split(',').filter(Boolean);
const FROM = arg('--from'), TO = arg('--to');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let calls = 0;

async function get(path, params, {binary = false} = {}) {
  const url = `https://opendart.fss.or.kr/api/${path}?` + new URLSearchParams({crtfc_key: KEY, ...params});
  for (let i = 0; ; i++) {
    try {
      calls++;
      const r = await fetch(url, {signal: AbortSignal.timeout(30000)});
      const out = binary ? Buffer.from(await r.arrayBuffer()) : await r.json();
      await sleep(700); // 분당 1,000회 한도보다 훨씬 느리게
      return out;
    } catch (e) { if (i >= 2) throw e; await sleep(5000); }
  }
}

// ── zip(문서 원문) 풀기 ──
export function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return [];
  const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16); const files = [];
  for (let k = 0; k < count; k++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString();
    const lnlen = buf.readUInt16LE(off + 26), lxlen = buf.readUInt16LE(off + 28);
    const data = buf.slice(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    files.push({name, data: method === 8 ? zlib.inflateRawSync(data) : data});
    p += 46 + nlen + xlen + clen;
  }
  return files;
}
export function decodeXml(b) {
  const head = b.slice(0, 200).toString('latin1');
  const enc = (head.match(/encoding="([^"]+)"/i) || [])[1] || 'utf-8';
  return new TextDecoder(/euc-kr|ks_c/i.test(enc) ? 'euc-kr' : 'utf-8').decode(b);
}
const clean = s => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
// 문서를 섹션 제목과 표 행으로 바꾼다
export function xmlTables(xml) {
  const out = []; let title = '';
  const re = /<TITLE[^>]*>([\s\S]*?)<\/TITLE>|<TABLE[^>]*>([\s\S]*?)<\/TABLE>/gi; let m;
  while ((m = re.exec(xml))) {
    if (m[1] != null) { title = clean(m[1]); continue; }
    const rows = [...m[2].matchAll(/<TR[^>]*>([\s\S]*?)<\/TR>/gi)].map(r => [...r[1].matchAll(/<T[DEHU][^>]*>([\s\S]*?)<\/T[DEHU]>/gi)].map(c => clean(c[1]))).filter(r => r.some(Boolean));
    if (rows.length) out.push({title, rows});
  }
  return out;
}
// 필요한 표만 남긴다
function pickTables(kind, tables) {
  if (kind === '5%') return tables.filter(t => /세부변동|변동\[변경\]사유|보유목적|보유주식등의 수|대량보유자에 관한/.test(t.title)).map(t => ({...t, rows: t.rows.slice(0, 80)}));
  if (kind === '임원') return tables.filter(t => /보고자에 관한|소유상황/.test(t.title) && !/보고서$/.test(t.title));
  return tables.map(t => ({...t, rows: t.rows.slice(0, 60)})).slice(0, 12);
}
const kindOf = nm => /대량보유/.test(nm) ? '5%' : /임원ㆍ주요주주/.test(nm) ? '임원' : /자기주식|단일판매|공급계약|전환사채|신주인수권|유상증자|무상증자|감자|합병|분할|타법인|최대주주|주요사항|영업실적|잠정|배당|조회공시|공정공시|투자판단|보호예수|의무보유/.test(nm) ? 'doc' : null;

async function main() {
  if (!KEY) throw new Error('DART_API_KEY is missing');
  // --docs: 지정한 문서만 표를 자르지 않고 전부 받는다
  const DOCS = arg('--docs', '').split(',').filter(Boolean);
  if (DOCS.length) {
    const docs = {};
    for (const no of DOCS) {
      try {
        const buf = await get('document.xml', {rcept_no: no}, {binary: true});
        if (buf.slice(0, 2).toString() !== 'PK') { docs[no] = {error: buf.slice(0, 120).toString()}; continue; }
        docs[no] = {tables: unzip(buf).filter(f => /\.xml$/i.test(f.name)).flatMap(f => xmlTables(decodeXml(f.data)))};
      } catch (e) { docs[no] = {error: e.message}; }
    }
    return emit({docs, calls});
  }
  const out = {from: FROM, to: TO, corps: {}};
  for (const corp of CORPS) {
    const c = out.corps[corp] = {list: [], docs: {}, fin: {}, status: {}, cb: []};
    // 1) 전체 공시 목록
    for (let page = 1; page <= 10; page++) {
      const j = await get('list.json', {corp_code: corp, bgn_de: FROM, end_de: TO, page_no: page, page_count: 100});
      if (j.status !== '000') break;
      c.list.push(...j.list.map(x => [x.rcept_dt, x.report_nm.trim(), x.flr_nm, x.rcept_no, x.rm || '']));
      if (page >= Number(j.total_page)) break;
    }
    // 2) 문서 원문
    for (const [, nm, , no] of c.list) {
      const kind = kindOf(nm); if (!kind) continue;
      try {
        const buf = await get('document.xml', {rcept_no: no}, {binary: true});
        if (buf.slice(0, 2).toString() !== 'PK') { c.docs[no] = {kind, error: buf.slice(0, 120).toString()}; continue; }
        const tables = unzip(buf).filter(f => /\.xml$/i.test(f.name)).flatMap(f => xmlTables(decodeXml(f.data)));
        c.docs[no] = {kind, nm, tables: pickTables(kind, tables)};
      } catch (e) { c.docs[no] = {kind, error: e.message}; }
    }
    // 3) 재무 주요계정 (연결 우선)
    for (const [y, rc] of [[2025, '11011'], [2026, '11013'], [2026, '11012'], [2026, '11014'], [2025, '11014'], [2025, '11012'], [2025, '11013']]) {
      const j = await get('fnlttSinglAcnt.json', {corp_code: corp, bsns_year: y, reprt_code: rc});
      if (j.status === '000') c.fin[`${y}-${rc}`] = j.list.filter(x => x.fs_div === 'CFS' || !j.list.some(z => z.fs_div === 'CFS')).map(x => [x.fs_div, x.sj_nm, x.account_nm, x.thstrm_amount, x.frmtrm_amount, x.thstrm_add_amount || '']);
    }
    // 4) 현황
    c.status.majorstock = ((await get('majorstock.json', {corp_code: corp})).list || []).map(x => [x.rcept_dt, x.repror, x.stkqy, x.stkrt, x.stkqy_irds, x.stkrt_irds, x.report_resn]);
    for (const [k, api] of [['hyslr', 'hyslrSttus.json'], ['tesstk', 'tesstkAcqsDspsSttus.json'], ['alot', 'alotMatter.json'], ['stock', 'stockTotqySttus.json']]) {
      for (const [y, rc] of [[2026, '11014'], [2026, '11012'], [2025, '11011']]) {
        const j = await get(api, {corp_code: corp, bsns_year: y, reprt_code: rc});
        if (j.status === '000') { c.status[k] = {basis: `${y}-${rc}`, list: j.list}; break; }
      }
    }
    // 5) 최근 3년 CB·BW·증자 관련 공시 목록
    for (let page = 1; page <= 5; page++) {
      const j = await get('list.json', {corp_code: corp, bgn_de: '20231201', end_de: TO, pblntf_ty: 'B', page_no: page, page_count: 100});
      if (j.status !== '000') break;
      c.cb.push(...j.list.filter(x => /전환사채|신주인수권|교환사채|유상증자|전환가액|행사가액|조정/.test(x.report_nm)).map(x => [x.rcept_dt, x.report_nm.trim(), x.rcept_no]));
      if (page >= Number(j.total_page)) break;
    }
    console.log(`corp ${corp}: list ${c.list.length}, docs ${Object.keys(c.docs).length}, fin ${Object.keys(c.fin).length}, cb ${c.cb.length}`);
  }
  out.calls = calls;
  emit(out);
}

function emit(out) {
  // 결과를 압축해 로그로 내보낸다 (아티팩트 없이 읽을 수 있게)
  const b64 = zlib.gzipSync(Buffer.from(JSON.stringify(out))).toString('base64');
  console.log(`DART_PULL_BEGIN calls=${calls} bytes=${b64.length}`);
  for (let i = 0; i < b64.length; i += 4000) console.log('DP ' + b64.slice(i, i + 4000));
  console.log('DART_PULL_END');
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });

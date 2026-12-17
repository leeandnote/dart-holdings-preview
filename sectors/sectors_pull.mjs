// 업종 전용 공개 소스 수집기(키 불필요). Convex를 쓰지 않고 data/sectors/ 아래 정적 JSON으로만 저장한다.
//
// 사용: node sectors/sectors_pull.mjs <usaspending|ted|ctgov|openfda...> [--days N]
//   usaspending  미국 연방 계약(방산·조선·전력): 한국 기업 미국 법인 + 미국 경쟁사 상위 계약
//   ted          유럽 공공입찰 낙찰(방산·변압기·선박): 큰 계약 + 한국 기업 낙찰
//   ctgov        ClinicalTrials.gov: 한국 바이오 기업 임상 단계·일정
//   openfda      openFDA: 한국 제약사 미국 허가·보완 이력
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'sectors');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'sectors', 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const modules = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const day = d => d.toISOString().slice(0, 10);
const today = () => day(new Date());
const daysAgo = n => day(new Date(Date.now() - n * 864e5));
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const statePath = path.join(OUT, 'state.json'), state = readJSON(statePath, { lastRun: {} });
let last = 0, calls = 0;
async function req(url, opt = {}) {
  let status = 0, body = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = Math.max(0, last + 700 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait));
    last = Date.now(); calls++;
    const r = await fetch(url, { ...opt, headers: { 'content-type': 'application/json', 'user-agent': 'leeandnote-research', ...(opt.headers || {}) }, signal: AbortSignal.timeout(120000) })
      .catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    body = await r.text(); status = r.status;
    if (r.ok) return JSON.parse(body);
    if (status === 404) return null;
    if (status === 400) break;
    await new Promise(res => setTimeout(res, 4000 * (attempt + 1)));
  }
  throw new Error(`HTTP ${status}: ${body.slice(0, 300)}`);
}
const first = o => (o && typeof o === 'object' && !Array.isArray(o) ? (o.eng || o.ENG || Object.values(o)[0]) : o);
const uniq = a => [...new Set((a || []).flat().filter(Boolean))];

// ---------- USAspending ----------
async function usaspending() {
  const c = cfg.usaspending, from = daysAgo(num('--days', c.lookbackDays));
  for (const [name, meta] of Object.entries(c.recipients)) {
    try {
      const j = await req('https://api.usaspending.gov/api/v2/search/spending_by_award/', { method: 'POST', body: JSON.stringify({
        filters: { recipient_search_text: [name], award_type_codes: ['A', 'B', 'C', 'D'], time_period: [{ start_date: from, end_date: today() }] },
        fields: ['Award ID', 'Recipient Name', 'Award Amount', 'Awarding Agency', 'Awarding Sub Agency', 'Start Date', 'End Date', 'Description', 'generated_internal_id'],
        sort: 'Award Amount', order: 'desc', limit: c.perRecipient, page: 1 }) });
      const awards = (j?.results || []).map(a => ({ id: a['Award ID'], recipient: a['Recipient Name'], usd: a['Award Amount'], agency: a['Awarding Agency'], subAgency: a['Awarding Sub Agency'],
        start: a['Start Date'], end: a['End Date'], description: a.Description, url: `https://www.usaspending.gov/award/${a.generated_internal_id}` }));
      writeJSON(path.join(OUT, 'usaspending', `${slug(name)}.json`), { query: name, ...meta, from, to: today(), note: `기간 내 시작된 계약 중 금액 상위 ${c.perRecipient}건`, updated: today(), awards });
      console.log('usaspending', name, awards.length, awards[0] ? `최대 $${Math.round(awards[0].usd / 1e6)}M ${awards[0].recipient}` : '');
    } catch (e) { console.error('usaspending', name, '실패', e.message); process.exitCode = 1; }
  }
}

// ---------- TED (유럽 공공입찰 낙찰) ----------
async function ted() {
  const c = cfg.ted, watch = new RegExp(c.watchWinners, 'i');
  for (const [key, q] of Object.entries(c.queries)) {
    const f = path.join(OUT, 'ted', `${key}.json`), doc = readJSON(f, { key, label: q.label, cpv: q.cpv, notices: [] });
    const from = (state.ted?.[key] && !flag('--days') ? daysAgo(10) : daysAgo(num('--days', c.lookbackDays))).replace(/-/g, '');
    const have = new Map(doc.notices.map(n => [n.id, n])); let page = 1, total = 0, kept = 0;
    try {
      do {
        const j = await req('https://api.ted.europa.eu/v3/notices/search', { method: 'POST', body: JSON.stringify({
          query: `classification-cpv IN (${q.cpv}) AND notice-type IN (can-standard can-modif can-social can-desg) AND publication-date >= ${from}`,
          fields: ['publication-number', 'notice-title', 'buyer-name', 'buyer-country', 'publication-date', 'notice-type', 'winner-name', 'total-value', 'total-value-cur', 'classification-cpv'],
          limit: 250, page, paginationMode: 'PAGE_NUMBER' }) });
        total = j.totalNoticeCount || 0;
        for (const n of j.notices || []) {
          const winners = uniq(Object.values(n['winner-name'] || {})), value = +n['total-value'] || null;
          const korean = winners.some(w => watch.test(w));
          if (!korean && !(value >= c.minValueEur)) continue;
          have.set(n['publication-number'], { id: n['publication-number'], date: String(n['publication-date']).slice(0, 10), type: n['notice-type'],
            title: first(n['notice-title']), buyer: uniq(Object.values(n['buyer-name'] || {}))[0] || null, country: uniq(n['buyer-country']).join(','),
            winners: winners.slice(0, 10), value, currency: uniq(n['total-value-cur'])[0] || null, cpv: uniq(n['classification-cpv']).slice(0, 5), korean,
            url: `https://ted.europa.eu/en/notice/-/detail/${n['publication-number']}` });
          kept++;
        }
        page++;
      } while ((page - 1) * 250 < total && page <= 60);
      const cutoff = daysAgo(730);
      doc.notices = [...have.values()].filter(n => n.date >= cutoff).sort((a, b) => b.date.localeCompare(a.date));
      doc.rule = `낙찰 공고 중 ${c.minValueEur.toLocaleString()} 이상 또는 한국 기업 낙찰`; doc.updated = today();
      writeJSON(f, doc); (state.ted ||= {})[key] = today();
      console.log('ted', key, q.label, '조회', total, '저장 +', kept, '총', doc.notices.length, '한국 기업', doc.notices.filter(n => n.korean).length);
    } catch (e) { console.error('ted', key, '실패', e.message); process.exitCode = 1; }
  }
}

// ---------- ClinicalTrials.gov ----------
async function ctgov() {
  const fields = 'NCTId,BriefTitle,OverallStatus,Phase,StartDate,PrimaryCompletionDate,CompletionDate,Condition,InterventionName,LeadSponsorName,CollaboratorName,LastUpdatePostDate,EnrollmentCount';
  for (const [sponsor, kr] of Object.entries(cfg.ctgov.sponsors)) {
    try {
      const studies = []; let token;
      do {
        const j = await req(`https://clinicaltrials.gov/api/v2/studies?query.spons=${encodeURIComponent(sponsor)}&pageSize=100&fields=${fields}${token ? `&pageToken=${token}` : ''}`);
        for (const s of j?.studies || []) {
          const p = s.protocolSection || {}, st = p.statusModule || {}, sp = p.sponsorCollaboratorsModule || {};
          studies.push({ nct: p.identificationModule?.nctId, title: p.identificationModule?.briefTitle, status: st.overallStatus, phases: p.designModule?.phases || [],
            enrollment: p.designModule?.enrollmentInfo?.count ?? null, start: st.startDateStruct?.date, primaryCompletion: st.primaryCompletionDateStruct?.date,
            completion: st.completionDateStruct?.date, lastUpdate: st.lastUpdatePostDateStruct?.date, conditions: (p.conditionsModule?.conditions || []).slice(0, 5),
            interventions: (p.armsInterventionsModule?.interventions || []).map(i => i.name).slice(0, 5), lead: sp.leadSponsor?.name,
            role: new RegExp(sponsor, 'i').test(sp.leadSponsor?.name || '') ? 'lead' : 'collaborator' });
        }
        token = j?.nextPageToken;
      } while (token && studies.length < 1000);
      studies.sort((a, b) => (b.lastUpdate || '').localeCompare(a.lastUpdate || ''));
      writeJSON(path.join(OUT, 'ctgov', `${slug(sponsor)}.json`), { sponsor, kr, updated: today(), studies });
      const active = studies.filter(s => /RECRUITING|ACTIVE|NOT_YET/.test(s.status || '')).length;
      console.log('ctgov', sponsor, kr, studies.length, '진행 중', active);
    } catch (e) { console.error('ctgov', sponsor, '실패', e.message); process.exitCode = 1; }
  }
}

// ---------- openFDA ----------
async function openfda() {
  for (const [sponsor, kr] of Object.entries(cfg.openfda.sponsors)) {
    try {
      const j = await req(`https://api.fda.gov/drug/drugsfda.json?search=sponsor_name:%22${encodeURIComponent(sponsor)}%22+openfda.manufacturer_name:%22${encodeURIComponent(sponsor)}%22&limit=100`);
      const apps = (j?.results || []).map(a => ({ application: a.application_number, sponsor: a.sponsor_name,
        products: uniq((a.products || []).map(p => p.brand_name)), ingredients: uniq((a.products || []).flatMap(p => (p.active_ingredients || []).map(i => i.name))),
        submissions: (a.submissions || []).map(s => ({ type: s.submission_type, number: s.submission_number, status: s.submission_status, date: s.submission_status_date, class: s.submission_class_code_description || null }))
          .sort((x, y) => (y.date || '').localeCompare(x.date || '')).slice(0, 15) }));
      writeJSON(path.join(OUT, 'openfda', `${slug(sponsor)}.json`), { sponsor, kr, updated: today(), applications: apps });
      console.log('openfda', sponsor, kr, apps.length);
    } catch (e) { console.error('openfda', sponsor, '실패', e.message); process.exitCode = 1; }
  }
}
function num(k, d) { return flag(k) !== undefined ? Number(flag(k)) : d; }

// ---------- 공공데이터포털(나라장터·식약처) ----------
const GOKR = process.env.DATA_GO_KR_KEY || '';
const hideKey = s => (GOKR ? String(s).split(GOKR).join('***').split(encodeURIComponent(GOKR)).join('***') : String(s));
async function gokr(url) {
  const wait = Math.max(0, last + 300 - Date.now()); if (wait) await new Promise(r => setTimeout(r, wait));
  last = Date.now(); calls++;
  const r = await fetch(url.replace('{KEY}', encodeURIComponent(GOKR)), { signal: AbortSignal.timeout(60000) }).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
  return { status: r.status, body: await r.text() };
}
async function krProbe() {
  if (!GOKR) throw new Error('DATA_GO_KR_KEY 필요');
  const d = daysAgo(7).replace(/-/g, ''), t = today().replace(/-/g, '');
  const urls = [
    `https://apis.data.go.kr/1230000/ao/CntrctInfoService/getCntrctInfoListThng?serviceKey={KEY}&pageNo=1&numOfRows=2&type=json&inqryDiv=1&inqryBgnDate=${d}&inqryEndDate=${t}`,
    `https://apis.data.go.kr/1230000/ao/CntrctInfoService/getCntrctInfoListThngPPSSrch?serviceKey={KEY}&pageNo=1&numOfRows=2&type=json&inqryDiv=1&inqryBgnDate=${d}&inqryEndDate=${t}&corpNm=${encodeURIComponent('한화')}`,
    `https://apis.data.go.kr/1230000/CntrctInfoService/getCntrctInfoListThng?serviceKey={KEY}&pageNo=1&numOfRows=2&type=json&inqryDiv=1&inqryBgnDate=${d}&inqryEndDate=${t}`,
    `https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService07/getDrugPrdtPrmsnInq07?serviceKey={KEY}&pageNo=1&numOfRows=2&type=json&entp_name=${encodeURIComponent('셀트리온')}`,
    `https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService06/getDrugPrdtPrmsnInq06?serviceKey={KEY}&pageNo=1&numOfRows=2&type=json&entp_name=${encodeURIComponent('셀트리온')}`,
    `https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService05/getDrugPrdtPrmsnInq05?serviceKey={KEY}&pageNo=1&numOfRows=2&type=json&entp_name=${encodeURIComponent('셀트리온')}`,
  ];
  for (const u of urls) { const r = await gokr(u); console.log('probe', r.status, u.split('?')[0].split('/').slice(-2).join('/'), hideKey(r.body.replace(/\s+/g, ' ').slice(0, 700))); }
}

const run = { usaspending, ted, ctgov, openfda, 'kr-probe': krProbe };
if (!modules.length) { console.error('모듈을 지정하세요:', Object.keys(run).join(' ')); process.exit(1); }
for (const m of modules) {
  try { if (!run[m]) throw new Error(`알 수 없는 모듈 ${m}`); await run[m](); state.lastRun[m] = today(); }
  catch (e) { console.error(m, e.stack || e); process.exitCode = 1; }
}
writeJSON(statePath, state);
writeJSON(path.join(OUT, 'index.json'), { updated: today(), lastRun: state.lastRun });
console.log('요청 수', calls);

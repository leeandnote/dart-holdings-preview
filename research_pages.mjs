// 리서치 라이브러리(/research/): 수집기(data/*)의 공개 데이터로 무료 리포트를 빌드 때마다 다시 만든다.
// 유료(기업 맞춤) 리포트는 여기서 만들지 않는다 — /research/enterprise/ 는 소개·문의 페이지일 뿐이다.
// 원칙: 종목 매수·매도 의견·목표가 없음, 모든 리포트에 한 줄 결론·데이터 기준·면책 문구.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const SITE = 'https://leeandnote.com';
const readJSON = (p, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')); } catch { return d; } };
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => d.toISOString().slice(0, 10);
const fmt = (n, d = 0) => n == null || !isFinite(n) ? '–' : n.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = n => n == null || !isFinite(n) ? '–' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
const sum = a => a.reduce((s, v) => s + (v || 0), 0);

export const SOURCES = ['DART', 'SEC EDGAR', 'EDINET', 'e-Stat', '관세청', 'KOSIS', '한국은행 ECOS', 'FRED', 'EIA', 'US Census', 'UN Comtrade', '대만 MOPS', 'EU TED', 'USAspending', 'ClinicalTrials.gov', 'openFDA', '조달청 나라장터', '식약처'];
export const SECTORS = ['전력기기', '방산', '반도체', '원전', '조선', '2차전지', '바이오', '화장품'];
// 문의는 사이트 안 폼(/research/enterprise/#inquiry)으로 받아 Convex에 저장한다(convex/inquiries.ts). 카카오톡은 보조 창구.
const CONVEX_URL = 'https://quiet-cardinal-118.convex.cloud', KAKAO_URL = 'https://open.kakao.com/me/leeandnote';
const ask = (slug = '') => `/research/enterprise/${slug ? `?report=${encodeURIComponent(slug)}` : ''}#inquiry`;
const kakao = `<a class="rs-kakao" href="${KAKAO_URL}" target="_blank" rel="noopener">카카오톡으로 문의</a>`;
const SECTOR_LIST = ['반도체', '전력기기', '조선', '방산', '원전', '2차전지', '바이오', '화장품'];
function inquiryForm(reports) {
  const opts = reports.filter(r => r.tier === 'paid').map(r => `<option value="${e(r.slug)}">${e(r.sector)} · ${e(r.title)}</option>`).join('');
  return `<section class="rs-form" id="inquiry" aria-labelledby="inqTitle"><h2 id="inqTitle">샘플·견적 문의</h2>
<p class="rs-note">남겨주신 이메일로 1영업일 안에 회신드립니다. 급하시면 ${kakao}도 이용하실 수 있습니다.</p>
<form id="inqForm" novalidate>
<div class="rs-f2"><label>회사명 <b>*</b><input name="company" required maxlength="80" autocomplete="organization"></label><label>담당자 이름·부서 <b>*</b><input name="name" required maxlength="60" autocomplete="name"></label></div>
<label>회신받을 이메일 <b>*</b><input name="email" type="email" required maxlength="120" autocomplete="email"></label>
<fieldset><legend>관심 업종</legend><div class="rs-checks">${SECTOR_LIST.map(s => `<label><input type="checkbox" name="sectors" value="${s}"> ${s}</label>`).join('')}</div></fieldset>
<label>관심 리포트<select name="report"><option value="">선택 안 함</option>${opts}</select></label>
<label>요청 내용 <b>*</b><textarea name="message" required maxlength="2000" rows="5" placeholder="예: 자사와 해외 경쟁사 3곳의 분기 실적·수주 비교를 월 1회 받고 싶습니다."></textarea></label>
<label>비교하고 싶은 경쟁사 (선택)<input name="rivals" maxlength="300"></label>
<label class="rs-hp" aria-hidden="true">웹사이트<input name="website" tabindex="-1" autocomplete="off"></label>
<details class="rs-privacy"><summary>개인정보 수집·이용 안내</summary><p>수집 항목: 회사명, 담당자 이름·부서, 이메일, 문의 내용. 목적: 문의 회신과 견적 안내. 보유 기간: 문의일로부터 1년 후 파기(계약 시 계약 종료 후 파기). 동의하지 않으실 수 있으나 이 경우 폼으로 문의하실 수 없습니다.</p></details>
<label class="rs-consent"><input type="checkbox" name="consent" required> 개인정보 수집·이용에 동의합니다. <b>*</b></label>
<button type="submit" class="rs-btn">문의 보내기</button><p class="rs-msg" id="inqMsg" role="status" aria-live="polite"></p>
</form></section>
<script>(()=>{const f=document.getElementById('inqForm'),m=document.getElementById('inqMsg'),P=new URLSearchParams(location.search),q=P.get('report'),t=P.get('topic');if(q&&f.report)f.report.value=q;if(t&&f.message&&!f.message.value)f.message.value=t.slice(0,60)+' 요청드립니다.\\n(필요한 기간·종목·형식:)';
f.addEventListener('submit',async ev=>{ev.preventDefault();const d=new FormData(f);const a={company:d.get('company')||'',name:d.get('name')||'',email:d.get('email')||'',sectors:d.getAll('sectors'),message:d.get('message')||'',rivals:d.get('rivals')||'',report:(f.report.value&&f.report.selectedOptions[0].text)||'',consent:!!d.get('consent'),website:d.get('website')||''};
if(!a.company.trim()||!a.name.trim()||!a.message.trim()||!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(a.email.trim())){m.textContent='회사명, 담당자, 이메일, 요청 내용을 확인해 주세요.';return}
if(!a.consent){m.textContent='개인정보 수집·이용에 동의해 주세요.';return}
const b=f.querySelector('button');b.disabled=true;m.textContent='보내는 중…';
try{const r=await fetch('${CONVEX_URL}/api/mutation',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({path:'inquiries:submit',args:a,format:'json'})});const j=await r.json();
if(j.status==='success'){f.reset();m.textContent='접수됐습니다. 입력하신 이메일로 회신드리겠습니다.'}else{m.textContent=(typeof j.errorData==='string'&&j.errorData)||'전송에 실패했습니다. 카카오톡으로 문의해 주세요.';b.disabled=false}}
catch(e){m.textContent='전송에 실패했습니다. 카카오톡으로 문의해 주세요.';b.disabled=false}})})();</script>`;
}
const GRADES = { deep: '심층 리포트', tracker: '트래커', brief: '데이터 브리프' };
const DISCLAIMER = '본 자료는 공개 데이터를 정리한 산업·데이터 자료이며 특정 종목의 매수·매도를 권유하지 않습니다. 투자 판단과 그 결과의 책임은 이용자 본인에게 있습니다.';

// ---------- 공통 조각 ----------
const STYLE = `<style>
.rs{max-width:1080px;margin:0 auto;padding:32px 20px 64px;color:#111827;font-feature-settings:"tnum"}
.rs a{color:inherit}.rs-eyebrow{font:700 12px/1 system-ui;letter-spacing:.12em;color:#D63F00;text-transform:uppercase}
.rs h1{font-size:clamp(26px,4vw,38px);line-height:1.25;margin:10px 0 12px;letter-spacing:-.02em}
.rs h2{font-size:21px;margin:44px 0 6px;letter-spacing:-.01em}.rs h2+p.rs-note{margin-top:0}
.rs-lead{font-size:17px;line-height:1.7;color:#374151;max-width:760px}
.rs-sowhat{margin:22px 0;padding:18px 20px;border-left:4px solid #D63F00;background:#FFF7F3;font-size:17px;line-height:1.65;font-weight:600}
.rs-sowhat small{display:block;font:700 11px/1 system-ui;letter-spacing:.1em;color:#D63F00;margin-bottom:8px}
.rs-meta{display:flex;flex-wrap:wrap;gap:8px 16px;font-size:13px;color:#6B7280;margin:6px 0 4px}
.rs-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:22px 0}
.rs-kpi{border:1px solid #E5E7EB;border-radius:12px;padding:16px}.rs-kpi b{display:block;font-size:26px;letter-spacing:-.02em;margin:6px 0 2px}
.rs-kpi span{font-size:13px;color:#6B7280}.rs-kpi small{font-size:12px;color:#9CA3AF}
.rs-sum p.rs-desc{font-size:16px;line-height:1.75;color:#262626;margin:8px 0 0}.rs-sum .rs-kpis{margin:18px 0;grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:640px){.rs-sum .rs-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.rs-sum .rs-kpi{padding:12px}.rs-sum .rs-kpi b{font-size:21px}}.rs-sum .rs-kpi{border-radius:0}
.rs-facts{display:grid;grid-template-columns:120px 1fr;gap:8px 16px;margin:0;padding:16px 0;border-top:1px solid #E0E0E0;border-bottom:1px solid #E0E0E0;font-size:14px}.rs-facts dt{color:#6F6F6F;font-weight:600}.rs-facts dd{margin:0;color:#161616}
.rs-rel{margin-top:44px}.rs-rel ul{list-style:none;margin:10px 0 0;padding:0;border-top:1px solid #E0E0E0}.rs-rel li{border-bottom:1px solid #E0E0E0}.rs-rel a{display:flex;gap:12px;align-items:baseline;padding:12px 2px;color:#161616;text-decoration:none;font-size:15px}.rs-rel a:hover b{text-decoration:underline}.rs-rel em{flex:none;min-width:92px;font-style:normal;font-size:12px;font-weight:600;color:#6F6F6F}.rs-rel em.p{color:#D63F00}
.rs-sum h3{font-size:16px;margin:22px 0 8px}.rs-toc{margin:0;padding-left:22px;columns:2;column-gap:32px;font-size:14px;line-height:1.9;color:#393939}@media(max-width:640px){.rs-toc{columns:1}.rs-facts{grid-template-columns:90px 1fr}}
.rs-note{font-size:13px;color:#6B7280;line-height:1.6}
.rs-bars{margin:14px 0;display:grid;gap:7px}.rs-bar{display:grid;grid-template-columns:minmax(120px,210px) 1fr minmax(84px,auto);gap:10px;align-items:center;font-size:14px}
.rs-bar i{display:block;height:14px;border-radius:3px;background:#1F5BFF}.rs-bar.kr i{background:#D63F00}.rs-bar em{font-style:normal;color:#374151;text-align:right;white-space:nowrap}
.rs-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rs-table{width:100%;border-collapse:collapse;font-size:13.5px;margin:12px 0}.rs-table th,.rs-table td{padding:9px 8px;border-bottom:1px solid #EEF0F3;text-align:left;vertical-align:top}
.rs-table th{font-size:12px;color:#6B7280;font-weight:600;background:#F9FAFB}.rs-table td.n,td.d{white-space:nowrap}td.n{text-align:right}tr{break-inside:avoid}
.rs-wrap{overflow-x:auto}.rs-kr{display:inline-block;font:700 10px/1 system-ui;padding:3px 5px;border-radius:4px;background:#FFE8DE;color:#C2410C;margin-right:4px}
.rs-spark{display:block;width:100%;height:120px;margin:8px 0}
.rs-basis{margin-top:44px;padding:18px 20px;border-radius:12px;background:#F3F4F6;font-size:13px;line-height:1.7;color:#374151}.rs-basis b{display:block;margin-bottom:6px}
.rs-cta{margin:36px 0 0;padding:22px;border-radius:14px;background:#0F172A;color:#fff;display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between}
.rs-cta p{margin:0;line-height:1.6}.rs-cta a{background:#D63F00;color:#fff;text-decoration:none;padding:11px 16px;border-radius:10px;font-weight:700;white-space:nowrap}
.rs-actions{display:flex;gap:8px;margin:14px 0}.rs-actions button,.rs-actions a{border:1px solid #D1D5DB;background:#fff;border-radius:9px;padding:8px 12px;font-size:13px;cursor:pointer;text-decoration:none}
.rs-disclaimer{margin-top:18px;font-size:12px;color:#9CA3AF;line-height:1.6}
.rs-chips{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0}.rs-chips button{border:1px solid #D1D5DB;background:#fff;border-radius:999px;padding:7px 13px;font-size:13px;cursor:pointer}
.rs-chips button[aria-pressed=true]{background:#111827;color:#fff;border-color:#111827}
.rs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.rs-card{display:flex;flex-direction:column;border:1px solid #E5E7EB;border-radius:14px;padding:18px;text-decoration:none;transition:border-color .15s}.rs-card:hover{border-color:#111827}
.rs-card h3{font-size:18px;line-height:1.4;margin:10px 0 8px}.rs-card p{font-size:14px;line-height:1.6;color:#4B5563;margin:0 0 12px;flex:1}
.rs-badges{display:flex;gap:6px;flex-wrap:wrap}.rs-badge{font:700 11px/1 system-ui;padding:5px 7px;border-radius:5px;background:#EEF2FF;color:#1F3FBF}.rs-badge.g{background:#F3F4F6;color:#374151}
.rs-card small{font-size:12px;color:#9CA3AF}
.rs-trust{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px;color:#374151;margin:10px 0}.rs-trust b{font-size:20px;margin-right:4px}
.rs-products{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:18px 0}
.rs-product{border:1px solid #E5E7EB;border-radius:14px;padding:20px}.rs-product h3{margin:8px 0;font-size:18px}.rs-product ul{padding-left:18px;margin:10px 0;line-height:1.7;font-size:14px;color:#374151}
.rs-steps{counter-reset:s;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:16px 0;padding:0;list-style:none}
.rs-steps li{counter-increment:s;border:1px solid #E5E7EB;border-radius:12px;padding:16px;font-size:14px;line-height:1.6}.rs-steps li:before{content:counter(s);display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#111827;color:#fff;font-size:12px;margin-bottom:8px}
.rs-thumb{display:block;border-radius:8px;overflow:hidden;border:1px solid #E5E7EB;margin-bottom:12px;aspect-ratio:210/297;background:#F6F1EA}.rs-thumb img{display:block;width:100%;height:100%;object-fit:cover}
.rs-cardfoot{display:flex;justify-content:space-between;align-items:center;gap:8px}.rs-cardfoot a{font-size:13px;font-weight:700;color:#D63F00;text-decoration:none}.rs-card h3 a{text-decoration:none}
.rs-pdfhead{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.rs-btn{background:#D63F00;color:#fff!important;text-decoration:none;padding:11px 16px;border-radius:10px;font-weight:700;font-size:14px}.rs-btn.g{background:#fff;color:#111827!important;border:1px solid #D1D5DB}
.rs-pdf{display:block;width:100%;height:1100px;border:1px solid #E5E7EB;border-radius:10px;margin:8px 0 24px}.rs-pdf img{max-width:397px;width:100%;height:auto}@media(max-width:760px){.rs-pdf{height:auto;border:0}}
.rs-badge.p{background:#161616;color:#fff}
.rs-preview{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:16px 0 8px}.rs-preview figure{margin:0}.rs-preview img{display:block;width:100%;height:auto;border:1px solid #E0E0E0}.rs-preview figcaption{font-size:12px;color:#6F6F6F;margin-top:6px}
.rs-form{margin:44px 0 0;padding:28px;border:1px solid #E0E0E0;border-left:2px solid #FF5000;background:#fff}.rs-form h2{margin-top:0}
.rs-form form{display:grid;gap:14px;max-width:720px;margin-top:16px}.rs-form label{display:block;font-size:14px;font-weight:600;color:#161616}.rs-form label b,.rs-consent b{color:#D63F00}
.rs-form input:not([type=checkbox]),.rs-form select,.rs-form textarea{font:inherit;font-size:15px;font-weight:400;padding:10px 12px;border:1px solid #8D8D8D;border-radius:0;background:#F4F4F4;width:100%;box-sizing:border-box;display:block;margin-top:6px}
.rs-form input:focus,.rs-form select:focus,.rs-form textarea:focus{outline:2px solid #D63F00;outline-offset:0}
.rs-f2{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:640px){.rs-f2{grid-template-columns:1fr}}
.rs-form fieldset{border:0;padding:0;margin:0}.rs-form legend{font-size:14px;font-weight:600;margin-bottom:6px}.rs-checks{display:flex;flex-wrap:wrap;gap:8px 16px}.rs-checks label,.rs-consent{display:flex!important;align-items:center;gap:6px;font-weight:400!important}
.rs-hp{position:absolute!important;left:-9999px;width:1px;height:1px;overflow:hidden}
.rs-privacy{font-size:13px;color:#525252}.rs-privacy p{line-height:1.6;margin:8px 0 0}
.rs-form button.rs-btn{justify-self:start;border:0;cursor:pointer;font:inherit;font-size:15px;font-weight:600;border-radius:0}.rs-form button:disabled{opacity:.6}
.rs-msg{margin:0;font-size:14px;color:#161616;min-height:1.4em}
.rs-kakao{color:#161616!important;font-weight:600;text-decoration:underline}
</style>`;

function page({ url, title, description, body, jsonld }) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)} | 리앤노트</title><meta name="description" content="${e(description)}"><link rel="canonical" href="${SITE}${url}">
<meta property="og:type" content="article"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:url" content="${SITE}${url}"><meta property="og:site_name" content="리앤노트">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}${STYLE}</head><body><main class="rs">${body}</main></body></html>`;
}
const cta = (text = '자사와 경쟁사만 따로 추린 월간 트래킹, 자사 vs 해외 경쟁사 비교가 필요하신가요?') => `<div class="rs-cta"><p><b>기업 맞춤 리포트</b><br>${e(text)}</p><a href="/research/enterprise/">기업 맞춤 리포트 안내 →</a></div>`;

// ---------- 리포트 1: 유럽 변압기·전력설비 낙찰 트래커 ----------
// TED 금액은 공고 통화 그대로라 대략적인 유로 환산(연평균 근사치)으로 묶는다.
const EUR_RATE = { EUR: 1, CZK: 0.040, HUF: 0.0025, DKK: 0.134, NOK: 0.085, SEK: 0.088, RON: 0.20, PLN: 0.234, CHF: 1.06, GBP: 1.17, ISK: 0.0066, BGN: 0.511, USD: 0.92 };
const FAMILIES = [
  ['Siemens Energy', /siemens\s*energy/i], ['Hitachi Energy', /hitachi\s*energy|abb\s*power\s*grids/i], ['GE Vernova', /ge\s*vernova|ge\s*grid|general\s*electric|grid\s*solutions/i],
  ['Schneider Electric', /schneider/i], ['ABB', /\babb\b/i], ['Siemens', /siemens/i], ['효성중공업', /hyosung/i], ['HD현대일렉트릭', /hyundai/i], ['LS ELECTRIC', /ls\s*electric/i],
  ['SGB-SMIT', /sgb|smit\b|starkstrom-ger/i], ['Končar', /kon[cč]ar/i], ['Eaton', /eaton/i], ['Elsewedy', /sewedy/i], ['Ormazabal', /ormazabal/i], ['Efacec', /efacec/i], ['Legrand', /legrand/i],
  ['Prysmian', /prysmian/i], ['NKT', /\bnkt\b/i], ['Nexans', /nexans/i], ['Trench', /trench/i], ['Elektrobudowa', /elektrobudowa/i]];
const family = w => (FAMILIES.find(([, re]) => re.test(w)) || [w.replace(/\s+(GmbH|AG|S\.A\.|SA|AB|AS|A\/S|Oy|s\.r\.o\.|sp\. z o\.o\.|Sp\. z o\.o\.|Ltd\.?|Limited|S\.p\.A\.|B\.V\.|N\.V\.)\b.*$/i, '').trim().slice(0, 40)])[0];
const KR = new Set(['효성중공업', 'HD현대일렉트릭', 'LS ELECTRIC']);
const COUNTRY = { AUT: '오스트리아', BEL: '벨기에', BGR: '불가리아', CHE: '스위스', CZE: '체코', DEU: '독일', DNK: '덴마크', ESP: '스페인', EST: '에스토니아', FIN: '핀란드', FRA: '프랑스', GBR: '영국', GRC: '그리스', HRV: '크로아티아', HUN: '헝가리', IRL: '아일랜드', ISL: '아이슬란드', ITA: '이탈리아', LTU: '리투아니아', LUX: '룩셈부르크', LVA: '라트비아', NLD: '네덜란드', NOR: '노르웨이', POL: '폴란드', PRT: '포르투갈', ROU: '루마니아', SVK: '슬로바키아', SVN: '슬로베니아', SWE: '스웨덴', CYP: '키프로스', MLT: '몰타' };

function transformerTracker() {
  const ted = readJSON('data/sectors/ted/transformers.json'); if (!ted) return null;
  const to = new Date(), from = day(new Date(to - 365 * 864e5)), prevFrom = day(new Date(to - 730 * 864e5));
  const conv = n => ({ ...n, eur: n.value && EUR_RATE[n.currency] ? n.value * EUR_RATE[n.currency] : null, fams: [...new Set((n.winners || []).map(family))] });
  // 전력설비 CPV에는 공사·케이블·유지보수가 섞여 있어, 변압기·변전 설비 관련 공고만 핵심 집계에 쓴다.
  const CORE = /transform|trafo|muuntaja|transzform|substation|umspann|switchgear|GIS\b|rozdzielni|stacj|sottostazion|subestaci|poste\s+source/i;
  const isCore = n => (n.cpv || []).some(c => c.startsWith('3117')) || CORE.test(n.title || '');
  const allRaw = ted.notices.map(conv), all = allRaw.filter(isCore);
  const recent = all.filter(n => n.date >= from), prev = all.filter(n => n.date >= prevFrom && n.date < from);
  // €5억 이상은 대부분 다년 프레임워크 상한액이라 합계를 왜곡 → 따로 표기
  const CAP = 5e8, outliers = recent.filter(n => n.eur >= CAP);
  const big = recent.filter(n => n.eur >= 5e6 && n.eur < CAP), bigPrev = prev.filter(n => n.eur >= 5e6 && n.eur < CAP);
  const oldest = allRaw.reduce((m, n) => n.date < m ? n.date : m, day(to)), hasPrev = oldest <= day(new Date(Date.parse(prevFrom) + 30 * 864e5));
  const krN = allRaw.filter(n => n.date >= from && n.fams.some(f => KR.has(f)));
  // 공동 낙찰은 금액을 낙찰사 수로 나눠 배분(과대계상 방지)
  const byFam = {}; for (const n of big) for (const f of n.fams) { const o = byFam[f] ||= { v: 0, c: 0 }; o.v += n.eur / n.fams.length; o.c++; }
  const famRows = Object.entries(byFam).sort((a, b) => b[1].v - a[1].v).slice(0, 15).map(([k, o]) => [k, o.v / 1e6, `${o.c}건`]);
  const byCty = {}; for (const n of big) for (const c of String(n.country || '').split(',').filter(Boolean)) { const o = byCty[c] ||= { v: 0, c: 0 }; o.v += n.eur; o.c++; }
  const ctyRows = Object.entries(byCty).sort((a, b) => b[1].v - a[1].v).slice(0, 12).map(([k, o]) => [COUNTRY[k] || k, o.v / 1e6, `${o.c}건`]);
  const totalEur = sum(big.map(n => n.eur)), prevEur = sum(bigPrev.map(n => n.eur));
  const krEur = sum(krN.map(n => n.eur)), topFam = famRows[0];
  // 수출 단가·물량
  const xpi = readJSON('data/indicators/ecos/kr_xpi_transformer.json'), xv = xpi?.values || [];
  const xLast = xv.at(-1), xYoy = xLast && xv.at(-13) ? (xLast.value / xv.at(-13).value - 1) * 100 : null;
  const trade = readJSON('data/trade/kr/8504.json'); let expRows = [], exp12 = null, expPrev12 = null, expLastYm = trade?.lastYm;
  if (trade) {
    const big8504 = trade.rows.filter(r => /^85042[23]/.test(r.hs)); // 액체유전체 변압기(대형 전력용)
    const yms = [...new Set(big8504.map(r => r.ym))].sort(), last12 = new Set(yms.slice(-12)), prev12 = new Set(yms.slice(-24, -12));
    exp12 = sum(big8504.filter(r => last12.has(r.ym)).map(r => r.expUsd)); expPrev12 = sum(big8504.filter(r => prev12.has(r.ym)).map(r => r.expUsd));
    const byC = {}; for (const r of big8504.filter(r => last12.has(r.ym))) byC[r.countryName] = (byC[r.countryName] || 0) + r.expUsd;
    expRows = Object.entries(byC).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => [k, v / 1e6]);
  }
  const eia = readJSON('data/indicators/eia/ELEC.SALES.US-ALL.M.json'), ev = (eia?.values || []).filter(v => v.value != null);
  const eia12 = sum(ev.slice(-12).map(v => v.value)), eiaPrev = sum(ev.slice(-24, -12).map(v => v.value)), eiaYoy = eiaPrev ? (eia12 / eiaPrev - 1) * 100 : null;
  const yoyBig = hasPrev && prevEur ? (totalEur / prevEur - 1) * 100 : null;

  const soWhat = `최근 12개월 유럽 공공부문 변압기·변전설비 대형 낙찰(약 €5백만 이상)은 ${fmt(big.length)}건, 약 €${fmt(totalEur / 1e6)}백만입니다${yoyBig != null ? `(직전 12개월 대비 ${pct(yoyBig)})` : ''}. `
    + (topFam ? `금액 기준 1위는 ${topFam[0]}(약 €${fmt(topFam[1])}백만)이며, ` : '')
    + `한국 기업 낙찰은 ${fmt(krN.length)}건(약 €${fmt(krEur / 1e6)}백만)입니다.`
    + (xYoy != null ? ` 한국 변압기 수출물가는 1년 전보다 ${pct(xYoy)} 움직였습니다.` : '');
  const famList = a => (a.length > 3 ? [...a.slice(0, 3), `외 ${a.length - 3}곳`] : a).map(f => KR.has(f) ? `<b class="krn">${e(f)}</b>` : e(f.slice(0, 26))).join(', ');
  const titleOf = n => String(n.title || '').replace(/^[^–]+–\s*/, '').slice(0, 44);
  const tableRow = n => `<tr${n.fams.some(f => KR.has(f)) ? ' class="me"' : ''}><td class="nw">${e(n.date.slice(2).replace(/-/g, '.'))}</td><td class="nw">${e(COUNTRY[n.country] || n.country)}</td><td>${e(String(n.buyer || '').slice(0, 28))}</td><td>${famList(n.fams)}</td><td class="r b nw">${n.eur >= 5e4 ? `€${fmt(n.eur / 1e6, 1)}M` : '비공개'}</td><td class="sm"><a href="${e(n.url)}">${e(titleOf(n))}</a></td></tr>`;
  const thead = '<thead><tr><th>공고일</th><th>국가</th><th>발주처</th><th>낙찰사</th><th class="r">금액(환산)</th><th>공고</th></tr></thead>';
  const updated = ted.updated || day(to);
  const totM = totalEur / 1e6, share = v => totM ? v / totM * 100 : 0;
  const top2 = famRows.slice(0, 2), top2Share = share(sum(top2.map(r => r[1])));
  const top3c = ctyRows.slice(0, 3), top3cShare = share(sum(top3c.map(r => r[1])));
  const krByCo = {}; for (const n of krN) for (const f of n.fams.filter(f => KR.has(f))) { const o = krByCo[f] ||= { c: 0, v: 0 }; o.c++; o.v += n.eur / n.fams.filter(f => KR.has(f)).length; }
  const krCty = [...new Set(krN.map(n => COUNTRY[n.country] || n.country))];
  const expYoy = expPrev12 ? (exp12 / expPrev12 - 1) * 100 : null, usShare = exp12 && expRows[0] ? expRows[0][1] * 1e6 / exp12 * 100 : null;
  const ymFmt = s => s ? `${String(s).slice(0, 4)}년 ${+String(s).replace(/\D/g, '').slice(4, 6)}월` : '';
  const kr = k => KR.has(k);

  const meta = { slug: 'eu-transformer-tracker', grade: 'tracker', sector: '전력기기', updated, kick: 'POWER EQUIPMENT TRACKER',
    title: '유럽 변압기·전력설비 낙찰 트래커', coverTitle: '유럽 변압기<br>낙찰 트래커',
    subtitle: '유럽 공공입찰(TED)에서 누가 변압기·변전설비를 따가는지, 한국 기업은 어디서 이겼는지를 한국 수출 통계·미국 전력 수요와 함께 정리했습니다.',
    summary: soWhat, description: '유럽 공공입찰(TED) 변압기·변전설비 낙찰을 낙찰사·국가별로 정리하고 한국 기업 낙찰, 변압기 수출물가·수출액, 미국 전력 수요를 함께 본 월간 트래커(PDF).',
    period: `${from.replace(/-/g, '.')} – ${day(to).replace(/-/g, '.')}`, target: 'EU·EEA 공공 발주 · 한국 변압기 3사', sources: 'EU TED · 한국은행 · 관세청 · EIA',
    footL: '무료 공개본 · 투자 권유 아님', footR: `데이터 기준 ${updated} · 출처 EU TED · 한국은행 ECOS · 관세청 · EIA` };
  const kpis = [
    ['대형 낙찰 (12개월)', `${fmt(big.length)}건`, hasPrev ? `직전 12개월 ${fmt(bigPrev.length)}건` : '건당 €5백만 이상'],
    ['낙찰 금액 (유로 환산)', `€${fmt(totM / 1e3, 1)}B`, `€${fmt(totM)}백만`],
    ['한국 기업 낙찰', `${fmt(krN.length)}건`, `약 €${fmt(krEur / 1e6)}백만 · ${krCty.join('·')}`],
    ['한국 변압기 수출', exp12 ? `$${fmt(exp12 / 1e9, 2)}B` : '–', expYoy != null ? `최근 12개월 · 전년 대비 ${pct(expYoy)}` : ''],
  ];
  const toc = ['한 장 요약', '누가 따가나', '어디서 나오나', '한국 기업 낙찰', '대형 낙찰 상위', '한국 수출', '미국 전력 수요', '작성 기준'];
  const pages = [
    { kick: 'SUMMARY', h1: `유럽 공공 변압기 시장 <em>€${fmt(totM / 1e3, 1)}B</em> — 한국 기업은 <em>${fmt(krN.length)}건</em>, 북유럽 송전망에서 이겼다`,
      body: `<p class="body">EU 공공조달 공고 시스템(TED)에 올라온 낙찰 공고 중 변압기·변전소·개폐장치 관련 공고만 모아, 지난 12개월 동안 누가 얼마를 따갔는지 정리했습니다. 금액은 공고 통화를 유로로 환산했고, 다년 계약의 상한액으로 보이는 €5억 이상 공고는 합계에서 뺐습니다.</p>
${[
  [`대형 낙찰 ${fmt(big.length)}건, €${fmt(totM)}백만`, `건당 €5백만 이상 낙찰만 셌습니다. ${hasPrev ? `직전 12개월은 ${fmt(bigPrev.length)}건입니다.` : `수집을 ${oldest}에 시작해 전년 비교는 데이터가 쌓이는 대로 더합니다.`}`],
  [`1위 ${e(top2[0]?.[0] || '')}, 2위 ${e(top2[1]?.[0] || '')} — 두 그룹이 ${fmt(top2Share)}%`, `${e(top2[0]?.[0] || '')} €${fmt(top2[0]?.[1])}백만(${e(top2[0]?.[2] || '')}), ${e(top2[1]?.[0] || '')} €${fmt(top2[1]?.[1])}백만(${e(top2[1]?.[2] || '')}). 공동 낙찰은 금액을 낙찰사 수로 나눴습니다.`],
  [`${top3c.map(r => e(r[0])).join('·')} 3개국이 ${fmt(top3cShare)}%`, `${e(top3c[0]?.[0] || '')} 한 나라가 €${fmt(top3c[0]?.[1])}백만(${e(top3c[0]?.[2] || '')})으로 가장 많이 발주했습니다.`],
  [`한국 기업 ${fmt(krN.length)}건 — ${Object.entries(krByCo).map(([k, o]) => `${e(k)} ${o.c}건`).join(', ')}`, `모두 ${krCty.map(e).join('·')} 송전망 운영사의 변압기 발주입니다. 금액을 밝힌 공고 기준 약 €${fmt(krEur / 1e6)}백만입니다.`],
  [`수출 단가는 ${pct(xYoy)}, 수출액은 ${pct(expYoy)}`, `한국 변압기 수출물가지수는 1년 전보다 내렸지만, 대형 변압기 수출액은 최근 12개월 $${fmt(exp12 / 1e6)}백만으로 늘었고 그중 미국이 ${fmt(usShare)}%입니다.`],
].map(([h, p], i) => `<div class="find"><span class="n">${String(i + 1).padStart(2, '0')}</span><h3>${h}</h3><p>${p}</p></div>`).join('')}
<p class="note" style="margin-top:5mm">${DISCLAIMER}</p>` },
    { kick: '01 · WHO WINS', h1: `1위 <em>${e(top2[0]?.[0] || '')}</em> — 상위 2개 그룹이 <em>${fmt(top2Share)}%</em>`,
      keys: [`${e(top2[0]?.[0] || '')} €${fmt(top2[0]?.[1])}백만 · ${e(top2[1]?.[0] || '')} €${fmt(top2[1]?.[1])}백만`, `${e(famRows[4]?.[0] || '')}(크로아티아)·Trench 등 유럽 중견사가 뒤를 이음`, `한국 1위 효성중공업 €${fmt(krByCo['효성중공업']?.v / 1e6)}백만 — 단일 공고 금액이 큰 덴마크 건`],
      body: `<p class="body">낙찰 공고에 적힌 낙찰사 이름을 그룹 단위로 묶어(예: 각국 현지 법인 → Siemens Energy) 금액을 더했습니다. 여러 회사가 함께 낙찰된 공고는 금액을 낙찰사 수로 나눠, 한 계약이 여러 번 더해지지 않게 했습니다.</p>
<div class="ex"><span class="tt">낙찰사 그룹별 금액 (12개월, 백만 유로)</span></div>${sbars(famRows.slice(0, 12), { color: k => kr(k) ? 'o' : (k === top2[0]?.[0] ? 'k' : ''), suffix: 'M' })}
<p class="src">출처: EU TED 낙찰 공고(Contract award notice). 대형 낙찰(환산 €5백만 이상, €5억 미만) 기준. 주황 = 한국 기업.</p>`,
      gloss: [['TED', '유럽연합 공공조달 공고 시스템. 일정 금액 이상 공공 발주는 여기에 공고해야 함'], ['공동 낙찰', '한 공고에 여러 회사가 함께 선정된 경우. 금액을 회사 수로 나눠 배분']] },
    { kick: '02 · WHERE', h1: `<em>${e(top3c[0]?.[0] || '')}</em>가 가장 많이 샀다 — 상위 3개국이 <em>${fmt(top3cShare)}%</em>`,
      keys: top3c.map(r => `${e(r[0])} €${fmt(r[1])}백만 · ${e(r[2])}`),
      body: `<p class="body">발주 국가별로 보면 송전망 확충과 재생에너지 연계 투자가 큰 동유럽·북유럽 국가가 상위에 있습니다. 한 나라에서 큰 공고 몇 건이 나오면 순위가 크게 바뀌므로, 매달 같은 표로 흐름을 확인합니다.</p>
<div class="ex"><span class="tt">발주 국가별 대형 낙찰 금액 (12개월, 백만 유로)</span></div>${sbars(ctyRows.slice(0, 12), { color: (k, i) => i === 0 ? 'o' : (krCty.includes(k) ? 't' : ''), suffix: 'M' })}
<p class="src">출처: EU TED. 청록 = 한국 기업이 낙찰받은 나라. 국가는 공고의 발주처 소재지 기준.</p>` },
    { kick: '03 · KOREA', h1: `한국 기업 낙찰 <em>${fmt(krN.length)}건</em> — ${krCty.map(e).join('·')} 송전망 변압기`,
      keys: Object.entries(krByCo).map(([k, o]) => `${e(k)}: ${o.c}건${o.v ? `, 약 €${fmt(o.v / 1e6, 1)}백만` : ''}`).concat(['초고압(400kV급) 단권변압기·위상변압기 등 대형 품목 중심']),
      body: `<p class="body">법인명에 Hyosung·Hyundai Electric·LS Electric이 들어간 낙찰 공고를 모두 찾았습니다(금액 기준 없이). 같은 공고에 한국 기업이 함께 선정된 경우도 있어, 발주처와 품목을 보면 어떤 경쟁에서 이겼는지 알 수 있습니다. 스웨덴 Ellevio 공고 2건은 금액을 공개하지 않았습니다.</p>
<table class="small">${thead}<tbody>${krN.length ? krN.sort((a, b) => b.date.localeCompare(a.date)).map(tableRow).join('') : '<tr><td colspan="6">최근 12개월 해당 공고 없음</td></tr>'}</tbody></table>
<p class="src">출처: EU TED 낙찰 공고. 금액은 공고 통화를 고정 환율 근사치로 환산. "비공개"는 공고에 금액이 없는 경우.</p>`,
      gloss: [['단권변압기', '한 권선을 1·2차가 함께 쓰는 변압기. 400kV↔150kV처럼 초고압 송전망끼리 잇는 데 씀'], ['위상변압기', '송전선 간 전력 흐름을 조절하는 특수 변압기']] },
    { kick: '04 · LARGEST AWARDS', h1: `가장 큰 낙찰 8건 — 1건이 <em>€${fmt(([...big].sort((a, b) => b.eur - a.eur)[0]?.eur || 0) / 1e6)}백만</em>`,
      body: `<p class="body">대형 낙찰 중 금액이 큰 순서입니다. 변압기 단품 계약뿐 아니라 변전소 신설·개폐장치 일괄 계약이 섞여 있고, 여러 해에 걸친 단가 계약은 최대 금액으로 공고되는 경우가 있어 실제 집행액과 다를 수 있습니다.</p>
<table class="small">${thead}<tbody>${[...big].sort((a, b) => b.eur - a.eur).slice(0, 8).map(tableRow).join('')}</tbody></table>
${outliers.length ? `<div class="card" style="margin-top:4mm;font-size:9pt"><b>합계에서 뺀 €5억 이상 공고 ${outliers.length}건</b><br>${outliers.sort((a, b) => b.eur - a.eur).map(n => `${e(COUNTRY[n.country] || n.country)} ${e(String(n.buyer || '').slice(0, 30))} · €${fmt(n.eur / 1e6)}백만`).join('<br>')}<br><span class="note">다년 프레임워크 계약의 최대 한도로 공고된 경우가 많아 위 합계와 순위에 넣지 않았습니다.</span></div>` : ''}
<p class="src">출처: EU TED 낙찰 공고. 공고 제목은 원문 일부.</p>` },
    { kick: '05 · KOREA EXPORTS', h1: `단가 <em>${pct(xYoy)}</em>, 수출액 <em>${pct(expYoy)}</em> — 미국이 <em>${fmt(usShare)}%</em>`,
      keys: [`변압기 수출물가지수 ${xLast ? fmt(xLast.value, 1) : '–'} (${e(xLast?.date || '')}, 2020=100) — 1년 전보다 ${pct(xYoy)}`, `대형 변압기 수출 최근 12개월 $${fmt(exp12 / 1e6)}백만, 직전 12개월 대비 ${pct(expYoy)}`, `미국 $${fmt(expRows[0]?.[1])}백만 · 영국 $${fmt(expRows.find(r => r[0] === '영국')?.[1])}백만`],
      body: `<p class="body">한국은행 수출물가지수는 같은 품목의 원화 기준 수출 단가 흐름을, 관세청 통계는 실제 수출 금액을 보여 줍니다. 단가가 내려도 물량이 늘면 수출액은 늘 수 있습니다. 유럽 낙찰은 아직 작지만, 한국 대형 변압기 수출의 대부분은 미국으로 갑니다.</p>
<div class="ex"><span class="tt">변압기 수출물가지수 (원화, 2020=100, 최근 36개월)</span></div>${lineChart(xv.slice(-36))}
<div class="ex"><span class="tt">대형 변압기 수출 상위 국가 (최근 12개월, 백만 달러)</span></div>${sbars(expRows.slice(0, 6), { color: (k, i) => i === 0 ? 'o' : '', digits: 1, suffix: 'M' })}
<p class="src">출처: 한국은행 ECOS 수출물가지수(품목 변압기), 관세청 품목별 국가별 수출입실적 HS 850422·850423(액체유전체 변압기, 650kVA 초과). ${e(ymFmt(expLastYm))} 기준.</p>` },
    { kick: '06 · DEMAND & WATCH', h1: `미국 전력 판매 <em>${pct(eiaYoy)}</em> — 다음 달에 확인할 것`,
      keys: [`미국 전력 판매량 최근 12개월 ${fmt(eia12 / 1e3)}TWh, 직전 12개월 대비 ${pct(eiaYoy)}`, '여름·겨울 냉난방 수요로 매년 같은 모양이 반복 — 연간 합계로 비교', '유럽 신규 낙찰 · 한국 수출 · 미국 수요를 매월 같은 표로 갱신'],
      body: `<div class="ex"><span class="tt">미국 전력 판매량 (월, 백만 kWh, 최근 36개월)</span></div>${lineChart(ev.slice(-36))}
<p class="src">출처: EIA(U.S. Energy Information Administration) Electricity Data Browser, 전 부문 판매량.</p>
<div class="ex" style="margin-top:5mm"><span class="tt">다음 호에서 확인할 것</span></div>
<table><thead><tr><th>시점</th><th>무엇</th><th>확인할 숫자</th></tr></thead><tbody>
<tr><td class="b">매일</td><td>EU TED 낙찰 공고</td><td>한국 3사·Siemens Energy·Hitachi Energy 신규 낙찰</td></tr>
<tr><td class="b">매월 중순</td><td>관세청 품목별 수출</td><td>HS 8504 대형 변압기 국가별 수출액</td></tr>
<tr><td class="b">매월 중순</td><td>한국은행 수출물가지수</td><td>변압기 단가 방향</td></tr>
<tr><td class="b">매월 말</td><td>EIA 전력 판매량</td><td>미국 수요 증가율</td></tr></tbody></table>
<div class="grid2" style="margin-top:5mm">${[['주가·목표가', '주가 데이터와 기업가치 평가는 넣지 않습니다.'], ['매수·매도 의견', '어느 회사가 투자에 더 낫다는 판단을 하지 않습니다.']].map(([h, p]) => `<div class="nb"><b>${h}</b><p>${p}</p></div>`).join('')}</div>` },
    { kick: '07 · METHOD', h1: '작성 기준과 출처',
      body: `<p class="body">모든 숫자는 누구나 확인할 수 있는 공개 자료에서 가져왔고, 차트와 표는 리앤노트가 숫자를 받아 새로 만들었습니다. 데이터는 매일 자동으로 모으고, 이 PDF는 사이트가 갱신될 때마다 다시 만들어집니다.</p>
<table><thead><tr><th>항목</th><th>출처</th><th>기준</th></tr></thead><tbody>
<tr><td class="b">유럽 낙찰</td><td>EU TED 낙찰 공고</td><td>CPV 31170000·31200000·31600000 중 변압기·변전소·개폐장치 공고. 수집 시작 ${e(oldest)}</td></tr>
<tr><td class="b">금액 환산</td><td>고정 환율 근사치</td><td>1 PLN≈€0.234, 1 CZK≈€0.040, 1 SEK≈€0.088 등</td></tr>
<tr><td class="b">수출물가</td><td>한국은행 ECOS</td><td>수출물가지수(품목별, 원화 기준, 2020=100)</td></tr>
<tr><td class="b">수출액</td><td>관세청 품목별 국가별 수출입실적</td><td>HS 850422·850423, 월별 통관 기준</td></tr>
<tr><td class="b">미국 수요</td><td>EIA</td><td>전 부문 전력 판매량, 월별</td></tr></tbody></table>
<div class="grid2" style="margin-top:5mm">${[['민간 발주는 빠짐', 'TED에는 공공 발주만 올라옵니다. 민간 발전사·데이터센터 계약은 포함되지 않습니다.'], ['공고일 ≠ 계약일', '공고일은 계약 체결일과 다를 수 있고, 단가 계약은 최대 금액으로 공고되기도 합니다.'], ['환산 오차', '고정 환율 근사치라 실제 환율과 몇 % 차이가 날 수 있습니다.'], ['투자 권유 아님', '정보 정리 자료이며 투자 판단의 책임은 이용자에게 있습니다.']].map(([h, p]) => `<div class="nb"><b>${h}</b><p>${p}</p></div>`).join('')}</div>
<div class="ad"><b>기업 맞춤 리포트</b><p>이 트래커를 귀사와 경쟁사 중심으로 추린 월간 PDF, 자사 vs 한·미·일 경쟁사 비교 리포트를 만들어 드립니다.</p><p>leeandnote.com/research/enterprise · 카카오톡 open.kakao.com/me/leeandnote</p></div>` },
  ];
  return { ...meta, kpis, toc, pages };
}

// ---------- A4 인쇄용 문서(크롬으로 PDF 변환) — 조선·고영 샘플과 같은 디자인 ----------
const PRINT_STYLE = `<style>
@import url("https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css");
@import url("https://fonts.googleapis.com/css2?family=Alata&display=swap");
:root{--o:#FF5000;--oa:#C8461B;--k:#161616;--iv:#F4F4F4;--g:#8D8D8D;--sub:#6F6F6F;--teal:#005D5D;--blue:#0F62FE;--line:#E0E0E0;--box:#F4F4F4}
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Pretendard,"Noto Sans CJK KR","Malgun Gothic",sans-serif;color:var(--k);-webkit-print-color-adjust:exact;print-color-adjust:exact;font-size:11pt;line-height:1.6;word-break:keep-all}
a{color:inherit;text-decoration:none}
.page{width:210mm;height:297mm;background:#fff;position:relative;padding:16mm 17mm 18mm;overflow:hidden;page-break-after:always}.page:last-child{page-break-after:auto}
.hd{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:3mm;margin-bottom:8mm;font-size:8.5pt;color:var(--sub)}
.logo{font-family:Alata,sans-serif;font-size:13pt;color:var(--k);letter-spacing:.2px}.logo i{color:var(--o);font-style:normal}
.ft{position:absolute;left:17mm;right:17mm;bottom:9mm;border-top:1px solid var(--line);padding-top:2.5mm;display:flex;justify-content:space-between;font-size:7.5pt;color:var(--sub)}
.kick{font-family:Alata,sans-serif;color:var(--o);font-size:9pt;letter-spacing:1.5px;margin-bottom:2mm}
h1{font-size:23pt;line-height:1.3;font-weight:600;border-left:5px solid var(--o);padding-left:4mm;margin-bottom:5mm;letter-spacing:-.5px}
h1 em{color:var(--o);font-style:normal}
.keys{background:var(--box);border-left:2px solid var(--o);border-radius:0;padding:4mm 6mm;margin-bottom:5mm;font-size:10pt}
.keys li{list-style:none;padding-left:5mm;position:relative;margin:1.2mm 0}.keys li:before{content:"";position:absolute;left:0;top:2.3mm;width:1.6mm;height:1.6mm;background:var(--k)}
p.body{font-size:10.5pt;color:#222;margin-bottom:4mm;line-height:1.8}
.ex{margin:5mm 0 2mm}.ex .tt{font-weight:600;font-size:11pt}
.src{font-size:7.8pt;color:var(--sub);margin-top:2mm;line-height:1.5}.note{font-size:8pt;color:var(--sub)}
table{width:100%;border-collapse:collapse;font-size:9pt;margin-top:2mm}
th{font-weight:400;color:var(--sub);text-align:left;padding:1.6mm 1.5mm;border-bottom:1px solid var(--k);font-size:8pt;background:var(--box)}
td{padding:1.6mm 1.5mm;border-bottom:1px solid var(--line);vertical-align:top}
td.r,th.r{text-align:right}td.b{font-weight:600;white-space:nowrap}td.nw{white-space:nowrap}td.sm{font-size:7.6pt;color:var(--sub)}tr.me td{background:#FFF2EB}tr{break-inside:avoid}
.small td,.small th{font-size:8pt;padding:1.3mm 1.2mm}.krn{color:var(--o)}
.bars{margin-top:2mm}.bar{display:grid;grid-template-columns:50mm 1fr;align-items:center;margin:1.5mm 0;font-size:9pt}
.bar .lb{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:3mm}.bar .tr{display:flex;align-items:center;gap:2mm;border-left:1px solid #C6C6C6;min-height:6mm}
.bar .fill{height:4.2mm;background:#525252;border-radius:0}.bar .fill.o{background:var(--o)}.bar .fill.k{background:var(--k)}.bar .fill.t{background:var(--teal)}
.bar .v{font-weight:600;white-space:nowrap}.bar .v small{font-weight:400;color:var(--sub)}
.gloss{border:1px solid var(--line);background:var(--box);border-radius:0;padding:3mm 4mm;font-size:8.5pt;position:absolute;left:17mm;right:17mm;bottom:17mm}
.gloss b.h{color:var(--o);display:block;margin-bottom:1mm}.gloss div{display:grid;grid-template-columns:28mm 1fr;margin:.5mm 0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:4mm 6mm}.card{background:var(--box);border-radius:0;padding:4mm;line-height:1.7}
.nb{border-top:1px solid var(--k);padding-top:2mm}.nb b{font-size:10.5pt;font-weight:600}.nb p{font-size:9pt;color:#333;margin-top:1mm}
.cover{background:var(--iv);padding:0}.cover .band{height:14mm;background:var(--o)}.cover .in{padding:20mm 17mm}
.cv-t{font-size:32pt;font-weight:600;line-height:1.22;letter-spacing:-.8px;margin-top:2mm}.cv-s{margin-top:5mm;font-size:12pt;color:#333;line-height:1.65;max-width:150mm}
.meta3{display:grid;grid-template-columns:1fr 1.3fr 1.3fr;gap:6mm;margin-top:7mm;font-size:9pt}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin-top:8mm}.kpi{background:#fff;border-top:2px solid var(--k);border-radius:0;padding:4mm}.kpi .l{font-size:8.5pt;color:var(--sub)}.kpi .n{font-size:22pt;font-weight:300;letter-spacing:-.5px;line-height:1.2;margin:1mm 0}.kpi .s{font-size:7.5pt;color:var(--sub);line-height:1.4}
.toc{display:grid;grid-template-columns:repeat(4,1fr);gap:0 4mm;margin-top:16mm}.toc div{border-top:1px solid var(--k);padding:2mm 0 5mm;font-size:9pt}.toc b{color:var(--o);font-family:Alata,sans-serif;display:block;font-weight:400}
.find{border-bottom:1px solid var(--line);padding:3.4mm 0 3.4mm 12mm;position:relative}.find .n{position:absolute;left:0;top:3mm;color:var(--o);font-family:Alata,sans-serif;font-size:14pt}.find h3{font-weight:600;font-size:11.5pt;margin-bottom:.8mm}.find p{font-size:9.5pt;color:#333;line-height:1.6}
.line{width:100%;height:44mm;display:block}
.ad{margin-top:6mm;border-radius:0;background:var(--k);color:#fff;padding:5mm 6mm}.ad b{font-size:12pt;font-weight:600}.ad p{margin-top:1.5mm;font-size:9pt;color:#C6C6C6}
</style>`;
// 가로 막대: rows = [[이름, 값, 보조문구]]
const sbars = (rows, { color = () => '', digits = 0, suffix = '' } = {}) => {
  const max = Math.max(...rows.map(r => r[1]), 1);
  return `<div class="bars">${rows.map(([k, v, note], i) => `<div class="bar"><span class="lb">${e(k)}</span><span class="tr"><span class="fill ${color(k, i)}" style="width:${Math.max(.6, v / max * 78).toFixed(1)}%"></span><span class="v">${fmt(v, digits)}${suffix}${note ? ` <small>· ${e(note)}</small>` : ''}</span></span></div>`).join('')}</div>`;
};
// 꺾은선: 회색 격자 3줄, 마지막 값에 주황 점
function lineChart(values) {
  const v = values.filter(x => x.value != null); if (v.length < 2) return '';
  const W = 640, H = 170, L = 46, R = 70, T = 10, B = 22, min = Math.min(...v.map(x => x.value)), max = Math.max(...v.map(x => x.value)), pad = (max - min) * .08 || 1;
  const lo = min - pad, hi = max + pad, X = i => L + i * (W - L - R) / (v.length - 1), Y = y => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
  const ticks = [0, 1, 2, 3].map(k => lo + (hi - lo) * k / 3), tf = n => Math.abs(n) >= 1e4 ? fmt(n / 1e3) + 'k' : fmt(n, Math.abs(n) < 1000 ? 1 : 0);
  const last = v.at(-1), yy = d => String(d).slice(0, 4), mm = d => +(String(d).match(/^\d{4}\D?(\d{1,2})/)?.[1] || 0);
  // 연도가 바뀌는 지점마다 연도 라벨(굵게), 끝점은 최신월
  let xl = v.map((x, i) => i > 0 && yy(x.date) !== yy(v[i - 1].date) ? i : -1).filter(i => i > 0);
  const land = xl.length >= 1 && xl.length <= 8;
  if (!land) xl = [0, Math.floor((v.length - 1) / 2)];
  return `<svg class="line" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" font-family="Pretendard,sans-serif">
${ticks.map((t, k) => `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="${k === 0 ? '#8D8D8D' : '#E0E0E0'}"/><text x="${L - 6}" y="${(Y(t) + 3).toFixed(1)}" font-size="9" fill="#6F6F6F" text-anchor="end">${tf(t)}</text>`).join('')}
${land ? xl.map(i => `<line x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${T}" y2="${H - B}" stroke="#E0E0E0" stroke-dasharray="2 3"/>`).join('') : ''}
<polyline fill="none" stroke="#161616" stroke-width="1.6" stroke-linejoin="round" points="${v.map((x, i) => `${X(i).toFixed(1)},${Y(x.value).toFixed(1)}`).join(' ')}"/>
<circle cx="${X(v.length - 1).toFixed(1)}" cy="${Y(last.value).toFixed(1)}" r="3.5" fill="#FF5000"/><text x="${(X(v.length - 1) + 7).toFixed(1)}" y="${(Y(last.value) + 4).toFixed(1)}" font-size="10" font-weight="600" fill="#C8461B">${tf(last.value)}</text>
${xl.map(i => `<text x="${X(i).toFixed(1)}" y="${H - 5}" font-size="9" ${land ? 'font-weight="600" fill="#161616"' : 'fill="#6F6F6F"'} text-anchor="${i === 0 ? 'start' : 'middle'}">${land ? yy(v[i].date) : e(v[i].date)}</text>`).join('')}
<text x="${W - R}" y="${H - 5}" font-size="9" fill="#6F6F6F" text-anchor="end">${e(last.date)}</text></svg>`;
}
function printDoc(r, { coverOnly = false } = {}) {
  const total = r.pages.length + 1, logo = 'LEE&amp;NOTE<i>.</i>';
  const ft = `<div class="ft"><span>${e(r.footL)}</span><span>${e(r.footR)}</span></div>`;
  const cover = `<section class="page cover"><div class="band"></div><div class="in">
<div class="logo" style="font-size:16pt">${logo}</div>
<div style="margin-top:30mm" class="kick">${e(r.kick)} · ${r.tier === "paid" ? "ENTERPRISE SAMPLE" : "FREE"}</div><div class="cv-t">${r.coverTitle}</div><p class="cv-s">${e(r.subtitle)}</p>
<div class="meta3"><div><span class="note">기간</span><br><b>${e(r.period)}</b></div><div><span class="note">대상</span><br><b>${e(r.target)}</b></div><div><span class="note">데이터</span><br><b>${e(r.sources)}</b></div></div>
<div class="kpis">${r.kpis.map(([l, n, s]) => `<div class="kpi"><div class="l">${e(l)}</div><div class="n">${e(n)}</div><div class="s">${e(s)}</div></div>`).join('')}</div>
<div class="toc">${r.toc.map((t, i) => `<div><b>${String(i + 1).padStart(2, '0')}</b>${e(t)}</div>`).join('')}</div></div>${ft}</section>`;
  const body = coverOnly ? '' : r.pages.map((p, i) => `<section class="page"><div class="hd"><span class="logo">${logo}</span><span>${e(r.title)} · ${e(r.updated)}</span><span>${String(i + 2).padStart(2, '0')}</span></div>
<div class="kick">${e(p.kick)}</div><h1>${p.h1}</h1>${p.keys ? `<ul class="keys">${p.keys.map(k => `<li>${k}</li>`).join('')}</ul>` : ''}${p.body}
${p.gloss ? `<div class="gloss"><b class="h">이 페이지의 말 풀이</b>${p.gloss.map(([a, b]) => `<div><b>${e(a)}</b><span>${e(b)}</span></div>`).join('')}</div>` : ''}${ft}</section>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${e(r.title)}</title>${PRINT_STYLE}</head><body>${cover}${body}</body></html>`;
}

// 크롬 헤드리스: GitHub 러너에는 google-chrome이 기본 설치돼 있다. 없으면 PDF 없이 진행한다.
function findChrome() {
  const c = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
  return c.find(p => p && fs.existsSync(p)) || null;
}
function renderPdf(chrome, html, pdfFile, pngFile) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-')), src = path.join(tmp, 'doc.html'), cov = path.join(tmp, 'cover.html');
  const base = ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--virtual-time-budget=15000', `--user-data-dir=${path.join(tmp, 'profile')}`];
  fs.writeFileSync(src, html.full); fs.writeFileSync(cov, html.cover);
  execFileSync(chrome, [...base, '--no-pdf-header-footer', `--print-to-pdf=${pdfFile}`, pathToFileURL(src).href], { stdio: 'ignore', timeout: 120000 });
  execFileSync(chrome, [...base, '--window-size=794,1123', `--screenshot=${pngFile}`, pathToFileURL(cov).href], { stdio: 'ignore', timeout: 120000 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return fs.existsSync(pdfFile) && fs.statSync(pdfFile).size > 1000;
}

function shotPage(chrome, html, n, pngFile) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-')), src = path.join(tmp, 'p.html');
  fs.writeFileSync(src, html.replace('</head>', `<style>section.page{display:none!important}section.page:nth-of-type(${n}){display:block!important}</style></head>`));
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--virtual-time-budget=15000', `--user-data-dir=${path.join(tmp, 'profile')}`, '--window-size=794,1123', `--screenshot=${pngFile}`, pathToFileURL(src).href], { stdio: 'ignore', timeout: 120000 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return fs.existsSync(pngFile);
}

// ---------- 사이트 페이지 ----------
const pdfUrl = r => `/research/${r.slug}/${r.slug}.pdf`, thumbUrl = r => `/research/${r.slug}/cover.png`;
const PREVIEW = [2, 3];
const shotUrl = (r, n) => `/research/${r.slug}/page-${n}.png`;
// 검색엔진이 읽을 수 있는 텍스트 요약(미리보기 이미지는 글자가 읽히지 않는다). 공개 수치는 표지에 이미 있는 핵심 4개만 쓴다.
function summaryBlock(r) {
  const kpis = Array.isArray(r.kpis) ? r.kpis : [], toc = Array.isArray(r.toc) ? r.toc : [];
  return `<section class="rs-sum" aria-labelledby="sumTitle"><h2 id="sumTitle">리포트 요약</h2>
${r.description ? `<p class="rs-desc">${e(r.description)}</p>` : ''}
${kpis.length ? `<div class="rs-kpis">${kpis.map(([l, n, sub]) => `<div class="rs-kpi"><span>${e(l)}</span><b>${e(n)}</b><small>${e(sub || '')}</small></div>`).join('')}</div>` : ''}
<dl class="rs-facts">${r.target ? `<dt>분석 대상</dt><dd>${e(r.target)}</dd>` : ''}${r.period ? `<dt>분석 기간</dt><dd>${e(r.period)}</dd>` : ''}<dt>데이터 기준</dt><dd>${e(r.updated)}</dd><dt>분량</dt><dd>${r.pages.length + 1}쪽 PDF</dd></dl>
${toc.length ? `<h3>목차</h3><ol class="rs-toc">${toc.map(t => `<li>${e(t)}</li>`).join('')}</ol>` : ''}</section>`;
}
const reportLd = (r, extra = {}) => ({ '@context': 'https://schema.org', '@type': 'Report', name: r.title, headline: r.title, description: r.description, abstract: r.summary,
  about: r.sector, inLanguage: 'ko', dateModified: r.updated, datePublished: r.updated, url: `${SITE}/research/${r.slug}/`, isAccessibleForFree: r.tier !== 'paid',
  publisher: { '@type': 'Organization', name: '리앤노트', url: SITE }, ...extra });
// 같은 업종 리포트를 먼저, 다른 업종은 업종당 1개씩(무료 우선) 보여준다. 검색 수집·체류를 위한 내부 링크.
function relatedBlock(r) {
  const all = r.all || [], same = all.filter(x => x !== r && x.sector === r.sector), seen = new Set([r.sector]), others = [];
  for (const x of [...all].sort((a, b) => (a.tier === 'paid') - (b.tier === 'paid'))) if (!seen.has(x.sector)) { seen.add(x.sector); others.push(x); }
  const li = x => `<li><a href="/research/${x.slug}/"><em class="${x.tier === 'paid' ? 'p' : ''}">${x.tier === 'paid' ? '기업용 샘플' : '무료 리포트'} · ${e(x.sector)}</em><b>${e(x.title)}</b></a></li>`;
  return (same.length ? `<section class="rs-rel"><h2>같은 업종 리포트</h2><ul>${same.map(li).join('')}</ul></section>` : '') +
    (others.length ? `<section class="rs-rel"><h2>다른 업종 리포트</h2><ul>${others.map(li).join('')}</ul><p class="rs-note"><a href="/research/">리포트 전체 보기 →</a></p></section>` : '');
}
function paidPage(r) {
  const imgs = [[thumbUrl(r), '표지·목차'], ...PREVIEW.filter(n => r.shots?.includes(n)).map(n => [shotUrl(r, n), `${n}쪽`])];
  const body = `<div class="rs-eyebrow">기업용 샘플 · ${e(r.sector)}</div><h1>${e(r.title)}</h1>
<div class="rs-meta"><span>데이터 기준 ${e(r.updated)}</span><span>전체 ${r.pages.length + 1}쪽</span><span>출처 ${e(r.sources || '')}</span></div>
<div class="rs-sowhat"><small>한 줄 결론</small>${e(r.summary)}</div>
${summaryBlock(r)}
<h2>미리보기</h2><p class="rs-note">표지·목차와 본문 ${imgs.length - 1}쪽을 공개합니다. 전체 샘플은 문의해 주시면 보내드립니다.</p>
<div class="rs-preview">${imgs.map(([src, cap]) => `<figure><img src="${src}" alt="${e(r.title)} ${cap}" loading="lazy" width="794" height="1123"><figcaption>${cap}</figcaption></figure>`).join('')}</div>
<div class="rs-cta"><p><b>전체 샘플 받기</b><br>회사명과 관심 주제를 남겨주시면 전체 샘플 PDF와 귀사 기준 맞춤 구성안을 보내드립니다.</p><a href="${ask(r.slug)}">전체 샘플 요청하기 →</a></div>
${relatedBlock(r)}
<p class="rs-disclaimer">${DISCLAIMER}</p>`;
  return page({ url: `/research/${r.slug}/`, title: r.title, description: r.description, body,
    jsonld: reportLd(r) });
}
function reportPage(r) {
  if (r.tier === 'paid') return paidPage(r);
  const body = `<div class="rs-eyebrow">${e(GRADES[r.grade])} · ${e(r.sector)}</div><h1>${e(r.title)}</h1>
<div class="rs-meta"><span>데이터 기준 ${e(r.updated)}</span><span>PDF ${r.pages.length + 1}쪽</span><span>출처 ${e(r.sources || '')}</span></div>
<div class="rs-sowhat"><small>한 줄 결론</small>${e(r.summary)}</div>
${summaryBlock(r)}
<h2>리포트 PDF</h2>
<div class="rs-pdfhead">${r.pdf ? `<a class="rs-btn" href="${pdfUrl(r)}" target="_blank" rel="noopener">PDF 보기</a><a class="rs-btn g" href="${pdfUrl(r)}" download>PDF 다운로드</a>` : '<span class="rs-note">PDF를 준비 중입니다.</span>'}<a class="rs-btn g" href="/research/">리포트 목록</a></div>
${r.pdf ? `<object class="rs-pdf" data="${pdfUrl(r)}#view=FitH" type="application/pdf"><a href="${pdfUrl(r)}"><img src="${thumbUrl(r)}" alt="${e(r.title)} 표지" width="397" height="562"></a></object>` : ''}
${cta()}
${relatedBlock(r)}
<p class="rs-disclaimer">${DISCLAIMER}</p>`;
  return page({ url: `/research/${r.slug}/`, title: r.title, description: r.description, body,
    jsonld: reportLd(r, { encoding: r.pdf ? { '@type': 'MediaObject', contentUrl: `${SITE}${pdfUrl(r)}`, encodingFormat: 'application/pdf' } : undefined, publisher: { '@type': 'Organization', name: '리앤노트', url: SITE }, url: `${SITE}/research/${r.slug}/` }) });
}

function listPage(reports) {
  const sectors = SECTORS.filter(s => reports.some(r => r.sector === s));
  const cards = reports.map(r => `<article class="rs-card" data-sector="${e(r.sector)}">
<a class="rs-thumb" href="/research/${r.slug}/">${r.pdf || r.cover ? `<img src="${thumbUrl(r)}" alt="${e(r.title)} 표지" loading="lazy" width="397" height="562">` : ''}</a>
<div class="rs-badges">${r.tier === 'paid' ? '<span class="rs-badge p">기업용 샘플</span>' : '<span class="rs-badge">무료</span>'}<span class="rs-badge g">${e(r.sector)}</span><span class="rs-badge g">${r.pages.length + 1}쪽</span></div>
<h3><a href="/research/${r.slug}/">${e(r.title)}</a></h3><p>${e(r.summary.slice(0, 120))}${r.summary.length > 120 ? '…' : ''}</p>
<div class="rs-cardfoot"><small>데이터 기준 ${e(r.updated)}</small>${r.pdf ? `<a href="${pdfUrl(r)}" target="_blank" rel="noopener">PDF 열기 ↗</a>` : r.tier === 'paid' ? `<a href="/research/${r.slug}/">미리보기 →</a>` : ''}</div></article>`).join('');
  const body = `<div class="rs-eyebrow">Research Library</div><h1>리앤노트 리서치</h1>
<p class="rs-lead">한국·미국·일본·대만·유럽의 공시, 무역, 입찰, 산업 통계를 직접 모아 업종 리포트(PDF)로 정리합니다. 업종마다 무료 리포트(PDF 전체 공개)와 기업용 샘플(미리보기 공개, 전체는 문의)을 둡니다. 데이터가 갱신되면 리포트도 함께 업데이트됩니다.</p>
<div class="rs-trust"><span><b>${reports.length}</b>개 리포트</span><span><b>${SOURCES.length}</b>개 데이터 소스</span><span><b>5</b>개 지역</span><span>매주 자동 갱신</span></div>
<div class="rs-chips" role="group" aria-label="업종 필터"><button type="button" aria-pressed="true" data-f="">전체</button>${sectors.map(s => `<button type="button" aria-pressed="false" data-f="${e(s)}">${e(s)}</button>`).join('')}</div>
<div class="rs-grid" id="rs-grid">${cards}</div>
${cta('리포트에 쓰인 데이터로 귀사와 경쟁사만 따로 추린 맞춤 리포트를 만들어 드립니다.')}
<div class="rs-basis"><b>데이터 소스</b>${SOURCES.map(e).join(' · ')}</div>
<p class="rs-disclaimer">${DISCLAIMER}</p>
<script>document.querySelectorAll('.rs-chips button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.rs-chips button').forEach(x=>x.setAttribute('aria-pressed',x===b));const f=b.dataset.f;document.querySelectorAll('#rs-grid .rs-card').forEach(c=>c.hidden=!!f&&c.dataset.sector!==f)}))</script>`;
  return page({ url: '/research/', title: '리서치 라이브러리 · 업종 리포트 PDF', description: '공시·무역·입찰·산업 통계로 만든 업종 리포트 PDF를 무료로 공개합니다. 전력기기, 방산, 반도체, 원전, 조선, 2차전지, 바이오.', body,
    jsonld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: '리앤노트 리서치', url: `${SITE}/research/`, hasPart: reports.map(r => ({ '@type': 'Report', name: r.title, url: `${SITE}/research/${r.slug}/`, dateModified: r.updated })) } });
}

function enterprisePage(reports) {
  const sample = reports.find(r => r.pdf) || reports[0];
  const body = `<div class="rs-eyebrow">For Companies</div><h1>기업 맞춤 리포트</h1>
<p class="rs-lead">공개 리포트에 쓰이는 데이터(한·미·일 공시, 해외 입찰, 무역 통계, 산업 지표)로 귀사와 경쟁사만 따로 분석합니다. IR·전략·영업 조직이 바로 쓸 수 있는 PDF로 드립니다.</p>
<div class="rs-products">
<div class="rs-product"><span class="rs-badge">건별</span><h3>자사 vs 글로벌 경쟁사 비교</h3><ul><li>한·미·일 경쟁사 5개년 재무 비교</li><li>경쟁사의 투자처·계약 상대·사업 방향(공시 본문 기반)</li><li>품목별 수출 시장 점유 변화</li></ul></div>
<div class="rs-product"><span class="rs-badge">건별</span><h3>주주·공시 분석 리포트</h3><ul><li>주요 주주·5% 보고·임원 지분 변동 정리</li><li>해외 펀드 보유 현황(미국 공시 기준)</li><li>동종 업계 공시 흐름 비교</li></ul></div>
<div class="rs-product"><span class="rs-badge">월 구독</span><h3>해외 수주·입찰 월간 트래킹</h3><ul><li>유럽·미국 공공입찰과 국내 조달 계약 중 자사·경쟁사 건</li><li>국가·발주처·금액별 정리, 월 1회 PDF</li>${sample?.pdf ? `<li>공개 샘플: <a href="${pdfUrl(sample)}" target="_blank" rel="noopener">${e(sample.title)} (PDF)</a></li>` : ''}</ul></div>
</div>
<h2>진행 방식</h2>
<ol class="rs-steps"><li>아래 문의폼이나 카카오톡으로 회사명·관심 주제·경쟁사를 알려주세요.</li><li>범위와 일정, 견적을 메일로 보내드립니다.</li><li>용역계약 후 착수합니다. 샘플 1~2쪽을 먼저 확인하실 수 있습니다.</li><li>PDF와 원본 데이터 표를 전달하고, 한 차례 수정을 반영합니다.</li></ol>
<h2>무엇이 다른가요</h2>
<p class="rs-lead">국내 자료만이 아니라 미국 SEC, 일본 EDINET, 대만 월매출, 유럽 TED 입찰처럼 직접 찾기 어려운 해외 원천 데이터를 함께 묶습니다. 모든 숫자에 출처와 기준일을 표기합니다.</p>
${inquiryForm(reports)}
<p class="rs-disclaimer">기업 맞춤 리포트는 해당 기업의 내부 의사결정(IR·전략·영업)을 위한 산업·데이터 분석 용역이며, 특정 종목에 대한 투자 자문이나 매수·매도 권유를 포함하지 않습니다.</p>`;
  return page({ url: '/research/enterprise/', title: '기업 맞춤 리포트 · 자사 vs 경쟁사, 해외 수주 트래킹', description: '한·미·일 공시와 해외 입찰, 무역 통계로 귀사와 경쟁사를 분석하는 기업 맞춤 리포트. 견적·샘플 문의.', body });
}

export async function buildResearchPages(distDir) {
  distDir = path.resolve(distDir);
  const { FREE } = await import('./sector_reports_free.mjs'), { PAID } = await import('./sector_reports_paid.mjs');
  const made = [transformerTracker, ...FREE, ...PAID].map(fn => { try { return fn(); } catch (err) { console.error('research', fn.name, '실패', err.message); return null; } });
  const reports = made.filter(Boolean).map(r => ({ tier: 'free', ...r }));
  const write = (url, html) => { const f = path.join(distDir, url, 'index.html'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
  const chrome = findChrome();
  for (const r of reports) r.all = reports;
  for (const r of reports) {
    const dir = path.join(distDir, 'research', r.slug); fs.mkdirSync(dir, { recursive: true });
    if (r.tier === 'paid') {
      // 유료 샘플은 PDF 원본을 사이트에 올리지 않고 표지와 샘플 쪽 이미지만 만든다.
      r.pdf = false; r.shots = [];
      if (chrome) { const html = printDoc(r); try { r.cover = shotPage(chrome, html, 1, path.join(dir, 'cover.png')); for (const n of PREVIEW) if (shotPage(chrome, html, n, path.join(dir, `page-${n}.png`))) r.shots.push(n); } catch (err) { console.error('research preview', r.slug, '실패', err.message); } }
      write(`/research/${r.slug}/`, reportPage(r)); continue;
    }
    try { r.pdf = chrome ? renderPdf(chrome, { full: printDoc(r), cover: printDoc(r, { coverOnly: true }) }, path.join(dir, `${r.slug}.pdf`), path.join(dir, 'cover.png')) : false; }
    catch (err) { console.error('research pdf', r.slug, '실패', err.message); r.pdf = false; }
    write(`/research/${r.slug}/`, reportPage(r));
  }
  write('/research/', listPage(reports));
  write('/research/enterprise/', enterprisePage(reports));
  const { applyHomeResearch } = await import('./home_research.mjs');
  const home = applyHomeResearch(distDir, reports, ask(), SOURCES.length);
  return { chrome: !!chrome, home, reports: reports.map(r => ({ slug: r.slug, tier: r.tier, pdf: r.pdf, shots: r.shots })) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(ROOT, 'research_pages.mjs')) {
  const out = process.argv[2] || 'research-preview';
  console.log(JSON.stringify(await buildResearchPages(path.resolve(out))));
}

// 업종 리포트(sector_reports.mjs)에서 같은 템플릿을 쓰기 위해 내보냄
export { PRINT_STYLE, sbars, lineChart, printDoc, findChrome, renderPdf, readJSON, e, fmt, pct, sum, day, EUR_RATE, COUNTRY, family, DISCLAIMER };

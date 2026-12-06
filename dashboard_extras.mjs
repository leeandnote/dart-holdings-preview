// 공시 대시보드 4곳(5%·임원·대형수주·투자판단): 맨 아래 글 링크 줄은 빼고,
// 제목 아래 DART 출처 한 줄 + 아래쪽에 텔레그램 알림 카드와 '데이터 출처와 기준' 카드를 둔다.
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';

export const DASHBOARDS = {
  '5percent.html': {report: '주식등의대량보유상황보고서(5% 보고)', alert: '5% 이상 지분을 새로 보유하거나 1%p 넘게 바뀐 공시'},
  'executives.html': {report: '임원ㆍ주요주주특정증권등소유상황보고서', alert: '임원·주요주주가 자기 회사 주식을 사고판 공시'},
  'contracts.html': {report: '단일판매ㆍ공급계약체결 공시', alert: '매출액 대비 비중이 큰 대형 수주 공시'},
  'major-events.html': {report: '주요사항보고서 · 투자판단 관련 주요경영사항', alert: '임상·기술수출 등 투자판단 관련 공시'},
};

const TELEGRAM = 'https://t.me/leeandnote';
export const MOBILE_VERSION = '20261206c';

export function sourceLine(meta) {
  return `<p class="dash-source"><span>출처</span><a href="https://dart.fss.or.kr" target="_blank" rel="noopener noreferrer">금융감독원 전자공시시스템(DART)</a> · ${meta.report} · 모든 행은 DART 원문으로 연결됩니다</p>`;
}

export function bottomHtml(meta) {
  return `<section class="dash-extras" aria-label="알림과 데이터 출처">
<div class="dash-alert"><span class="dash-alert__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path d="m9 13 8-6"/></svg></span><p><strong>이 공시, 올라오면 바로 받아보세요</strong><span>${meta.alert}를 텔레그램으로 실시간 알려드려요. 무료입니다.</span></p><a href="${TELEGRAM}" target="_blank" rel="noopener noreferrer">텔레그램 알림 받기 →</a></div>
<div class="dash-trust"><p class="dash-trust__label">DATA SOURCE</p><h2>데이터 출처와 기준</h2>
<ul>
<li><b>출처</b><span>금융감독원 전자공시시스템(DART)에 접수된 ${meta.report}. OpenDART API로 매일 수집합니다.</span></li>
<li><b>원문 확인</b><span>표의 모든 행은 DART 접수번호로 원문과 연결됩니다. 수치가 다르게 보이면 원문이 기준입니다.</span></li>
<li><b>가격</b><span>주가는 장 마감 후 종가 기준이며, 공시 시점과 가격 기준일은 표에 함께 적어 둡니다.</span></li>
</ul>
<p class="dash-trust__links"><a href="https://dart.fss.or.kr" target="_blank" rel="noopener noreferrer">DART에서 원문 검색 →</a><a href="/editorial-policy">데이터·편집 기준 →</a><a href="/contact">오류 제보 →</a></p></div>
</section>`;
}

const CSS = `<style id="dash-extras-css">
.dash-source{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0 0;font-size:13px;color:#5B6069}
.dash-source span{padding:2px 8px;border-radius:999px;background:#F1F2F4;color:#3F444C;font-size:11px;font-weight:700}
.dash-source a{color:#111418;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.dash-extras{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:16px;margin:28px 0 48px}
.dash-alert{display:flex;flex-direction:column;align-items:flex-start;gap:14px;padding:24px;border:1px solid #F4C7B3;border-radius:18px;background:#FFF7F2}
.dash-alert__icon{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:999px;background:#fff}
.dash-alert__icon svg{width:20px;height:20px;fill:none;stroke:#E8430A;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.dash-alert p{display:flex;flex-direction:column;gap:4px;margin:0}.dash-alert strong{font-size:17px;color:#111418}.dash-alert p span{font-size:14px;line-height:1.6;color:#5B6069}
.dash-alert a{margin-top:auto;padding:10px 16px;border-radius:10px;background:#E8430A;color:#fff;font-size:14px;font-weight:700;text-decoration:none}.dash-alert a:hover{background:#C2410C}
.dash-trust{padding:24px;border:1px solid #E6E8EC;border-radius:18px;background:#fff}
.dash-trust__label{margin:0 0 4px;color:#C2410C;font-family:Alata,sans-serif;font-size:12px;letter-spacing:.12em}
.dash-trust h2{margin:0 0 14px;font-size:18px;color:#111418}
.dash-trust ul{margin:0;padding:0;list-style:none}.dash-trust li{display:grid;grid-template-columns:72px 1fr;gap:12px;padding:10px 0;border-top:1px solid #ECEEF1;font-size:14px;line-height:1.6}
.dash-trust li b{color:#111418}.dash-trust li span{color:#3F444C}
.dash-trust__links{display:flex;flex-wrap:wrap;gap:16px;margin:14px 0 0}.dash-trust__links a{color:#C2410C;font-size:13px;font-weight:700;text-decoration:none}.dash-trust__links a:hover{text-decoration:underline}
@media (max-width:860px){.dash-extras{grid-template-columns:1fr}}
/* 하단 설명·출처 글씨 한 단계 작게 */
main .infoEssayCard h2{font-size:16px}main .infoEssayCard p{font-size:13px;line-height:1.7}main .infoEssayWide{font-size:13px;line-height:1.7}
.dash-alert,.dash-trust{padding:20px}.dash-alert strong{font-size:15px}.dash-alert p span{font-size:13px}.dash-alert a{font-size:13px}
.dash-trust h2{font-size:16px}.dash-trust li{grid-template-columns:64px 1fr;font-size:13px}.dash-trust__links a{font-size:12px}
@media (max-width:760px){main .infoEssayCard{padding:14px 16px}main .infoEssayCard h2{font-size:14px}main .infoEssayCard p{font-size:12.5px}main .infoEssayWide{padding:14px 16px;font-size:12px}
.dash-alert,.dash-trust{padding:16px 18px}.dash-alert strong{font-size:14px}.dash-alert p span{font-size:12.5px}.dash-trust h2{font-size:15px;margin-bottom:10px}.dash-trust li{grid-template-columns:58px 1fr;gap:10px;font-size:12.5px;padding:8px 0}}
</style>`;

export function applyDashboardExtras(dir) {
  let changed = 0;
  for (const [file, meta] of Object.entries(DASHBOARDS)) {
    const f = path.join(dir, file);
    if (!fs.existsSync(f)) continue;
    const {document: d} = parseHTML(fs.readFileSync(f, 'utf8'));
    d.querySelectorAll('nav.searchReadingLinks').forEach(n => n.remove());
    const main = d.querySelector('main');
    if (!main) continue;
    const h1 = d.querySelector('.pageHero h1');
    if (h1 && !d.querySelector('.dash-source')) (h1.parentElement.querySelector('.muted, p:last-child') || h1).insertAdjacentHTML('afterend', sourceLine(meta));
    if (!d.querySelector('.dash-extras')) main.insertAdjacentHTML('beforeend', bottomHtml(meta));
    if (!d.getElementById('dash-extras-css')) d.head.insertAdjacentHTML('beforeend', CSS);
    if (!d.querySelector('link[href^="/dashboard-mobile.css"]')) d.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="/dashboard-mobile.css?v=${MOBILE_VERSION}">`);
    if (!d.querySelector('script[src^="/dashboard-mobile.js"]')) d.body.insertAdjacentHTML('beforeend', `<script src="/dashboard-mobile.js?v=${MOBILE_VERSION}" defer></script>`);
    fs.writeFileSync(f, d.toString());
    changed++;
  }
  return changed;
}

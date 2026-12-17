// 업종별 기업용 샘플 리포트 8종 — 국내 기업 vs 해외 경쟁사. 업종 공통판(실제 납품본은 고객사 기준으로 재구성).
import { J, nucTed, nucName, trade, tw, twIndustry, ind, ted, tedTitle, usasp, secQ, secBacklog, secName, edinetHalf, findings, chart, table, notes, signed, methodPage, meta,
  sbars, lineChart, e, fmt, pct, sum, ymF, ymK, usdM, usdB, growth, DISCLAIMER } from './sector_reports.mjs';

const TRADE_SRC = '관세청 품목별 국가별 수출입실적';
const summaryPage = (h1, intro, list) => ({ kick: 'EXECUTIVE SUMMARY', h1, body: `<p class="body">${intro}</p>${findings(list)}<p class="note" style="margin-top:5mm">${DISCLAIMER}</p>` });
const secRows = list => list.map(([t, role]) => ({ t, role, n: secName(t), q: secQ(t), b: secBacklog(t), op: secQ(t, 'operatingIncome') })).filter(x => x.q);
const secTable = rows => table(['기업', '역할', '최근 분기', '매출', '전년 대비', '수주잔고'], rows.map(r => [`${r.t}<br><span class="note">${e(r.n.slice(0, 24))}</span>`, `<span class="note">${e(r.role)}</span>`, r.q.end.slice(2), usdM(r.q.val), signed(r.q.yoy), r.b ? `${usdB(r.b.val)}${r.b.yoy != null ? `<br><span class="note">${pct(r.b.yoy)}</span>` : ''}` : '–']), { cls: 'small', right: [3, 4, 5] }) + '<p class="src">출처: SEC EDGAR XBRL(10-Q/10-K). 수주잔고는 잔여이행의무(RPO) 또는 회사가 공시한 backlog, 2026년 이후 공시가 있는 경우만.</p>';
const jpRows = list => list.map(([c, role]) => ({ c, role, h: edinetHalf(c) })).filter(x => x.h && x.h.cur);
const jpTable = rows => table(['기업', '역할', '반기 매출', '전년 대비', '제출일'], rows.map(r => [e(r.h.short), `<span class="note">${e(r.role)}</span>`, `¥${fmt(r.h.cur / 1e9)}십억`, signed(r.h.yoy), r.h.submitted || '']), { cls: 'small', right: [2, 3] }) + '<p class="src">출처: 일본 EDINET 반기보고서 XBRL. 당 중간기 vs 전 중간기 연결 매출.</p>';
const twRows = list => list.map(c => ({ c, ...tw(c) })).filter(x => x.name);
const twTable = rows => table(['기업', '한국과의 연결', '최근월', '전년 대비', '3개월', '연초 누적'], rows.map(t => [e(t.name), `<span class="note">${e(t.role)}</span>`, t.last.replace('-', '.'), signed(t.yoy), signed(t.q3yoy), signed(t.ytdYoy)]), { cls: 'small', right: [3, 4, 5] }) + '<p class="src">출처: 대만 MOPS 월매출 공시.</p>';
const custom = (items) => ({ kick: 'CUSTOM SCOPE', h1: '귀사 맞춤 납품본에서 달라지는 것', keys: ['경쟁사·고객사·지역을 귀사 기준으로 다시 선정', '월간 또는 분기 갱신 · PDF + 원자료 엑셀', 'IR 미팅용 1장 요약과 차트 원본 제공'],
  body: table(['구분', '샘플(업종 공통)', '맞춤 납품본'], items) + notes([['납기', '첫 호 2~3주, 이후 월간 갱신은 매월 중순 데이터 확정 후 5영업일 이내'], ['다루지 않는 것', '주가 전망, 매수·매도 의견, 목표주가, 내부자 정보']]) });

// P1 반도체 장비 — 해외 장비사 vs 소부장
function semiEquip() {
  const S = secRows([['KLAC', '검사·계측 장비'], ['TER', '테스트 장비'], ['ONTO', '검사·계측'], ['CAMT', '후공정 검사'], ['COHU', '핸들러·테스트'], ['NDSN', '디스펜싱·검사'], ['AMKR', '후공정(고객)']]);
  const JP = jpRows([['6857', '테스트 장비'], ['6920', 'EUV 마스크 검사'], ['7729', '웨이퍼 프로버·다이싱']]);
  const TWR = twRows(['2360', '7769', '6223', '6515', '6510', '3131', '3583', '3680']).sort((a, b) => b.yoy - a.yoy);
  const eq = trade(['8486']), ins = trade(['903082', '903141', '903180']), ti = twIndustry('半導體業');
  const all = [...S.map(r => ['미국', r.t, r.q.yoy]), ...JP.map(r => ['일본', r.h.short, r.h.yoy]), ...TWR.map(t => ['대만', t.name.replace(/\s*[一-鿿].*$/, ''), t.q3yoy])].filter(r => r[2] != null).sort((a, b) => b[2] - a[2]);
  const sources = 'SEC · EDINET · 대만 MOPS · 관세청';
  return meta({ slug: 'semi-equipment-competition', tier: 'paid', sector: '반도체', kick: 'SEMI EQUIPMENT · COMPETITOR', sources,
    title: '해외 장비사 실적으로 본 소부장 경쟁 구도', coverTitle: '해외 장비사로 본<br>소부장 경쟁 구도',
    subtitle: '미국·일본·대만 반도체 장비·검사 기업의 매출과 수주잔고를 같은 표에 놓고, 한국 장비·검사기 수출과 비교했습니다. 국내 소부장 기업 IR팀이 "경쟁사는 어떤가요?"에 답할 수 있게 만든 업종 공통 샘플입니다.',
    summary: `해외 장비·검사 ${all.length}개사 중 ${all.filter(r => r[2] > 0).length}곳의 매출이 늘었고, 한국 반도체 장비 수출은 최근 12개월 ${usdB(eq.L12)}(${pct(eq.yoy12)})입니다.`,
    period: `최근 분기·반기·월 · ${ymF(eq.lastYm)}`, target: '미·일·대만 장비 17사 · 한국 장비·검사기 수출',
    kpis: [['해외 경쟁사 매출 증가', `${all.filter(r => r[2] > 0).length}/${all.length}곳`, '최근 공시 기준'], ['한국 장비 수출', usdB(eq.L12), `12개월 · ${pct(eq.yoy12)}`], ['한국 검사·측정기 수출', usdB(ins.L12), `12개월 · ${pct(ins.yoy12)}`], ['대만 반도체업 매출', pct(ti.cur.yoy), ymK(ti.last)]],
    toc: ['요약', '한눈에 비교', '미국 장비사', '일본 장비사', '대만 월매출', '한국 장비 수출', '검사·측정기', '맞춤 범위', '작성 기준'],
    hook: { kind: 'bars', title: '미·일·대만 장비사 매출 증가율', sub: '최근 분기·반기·3개월 · 전년 대비', rows: all.slice(0, 8).map(r => [`${r[1]}`, r[2]]), unit: '%', kpi: [['한국 장비 수출', pct(eq.yoy12)], ['경쟁사 증가', `${all.filter(r => r[2] > 0).length}/${all.length}곳`]], src: 'SEC · EDINET · MOPS' },
    pages: [
      summaryPage(`해외 경쟁사 <em>${all.filter(r => r[2] > 0).length}/${all.length}곳</em> 매출 증가 — 한국 장비 수출 <em>${pct(eq.yoy12)}</em>`, '같은 업황에서 해외 경쟁사가 얼마나 빨리 크고 있는지, 한국 장비 수출은 어느 나라로 가는지를 한 번에 봅니다.', [
        [`가장 빠른 곳: ${all.slice(0, 3).map(r => `${e(r[1])}(${r[0]}) ${pct(r[2])}`).join(', ')}`, '미국은 최근 분기, 일본은 반기, 대만은 최근 3개월 기준 전년 대비입니다.'],
        [`가장 약한 곳: ${all.slice(-2).map(r => `${e(r[1])} ${pct(r[2])}`).join(', ')}`, '같은 업종 안에서도 전공정·후공정, 메모리·비메모리 노출에 따라 차이가 큽니다.'],
        [`한국 반도체 장비 수출 ${usdB(eq.L12)} — ${eq.topCountries(eq.l12, 3).map(r => `${e(r[0])} ${r[2]}`).join(', ')}`, `직전 12개월 대비 ${pct(eq.yoy12)}.`],
        [`검사·측정기 수출 ${usdB(ins.L12)} (${pct(ins.yoy12)})`, 'HS 903082(웨이퍼 측정), 903141(광학 검사), 903180(기타 측정) 합계.'],
        [`대만 장비·부품사 ${TWR.filter(t => t.yoy > 0).length}/${TWR.length}곳 증가`, `대만 월매출은 매달 10일 공시돼 가장 빠른 경쟁 신호입니다.`]]),
      { kick: '01 · OVERVIEW', h1: '미·일·대만 장비사 한눈에', body: chart('매출 전년 대비 증가율 (%, 최근 공시)', sbars(all.map(r => [`${r[1]} (${r[0]})`, Math.max(0, r[2]), r[2] < 0 ? `감소 ${pct(r[2])}` : '']), { color: (k, i) => /대만/.test(k) ? 't' : /일본/.test(k) ? 'k' : 'o', digits: 1, suffix: '%' }), '주황 = 미국(분기), 검정 = 일본(반기), 청록 = 대만(최근 3개월). 감소는 0으로 그리고 옆에 표시.') },
      { kick: '02 · US', h1: '미국 장비·후공정 기업', body: secTable(S) },
      { kick: '03 · JAPAN', h1: '일본 장비 기업 — 반기 실적', body: jpTable(JP) + notes([['회계연도 차이', '일본 기업은 3월 결산이 많아 반기(4~9월)를 전년 같은 반기와 비교합니다.'], ['엔화 효과', '엔화 약세는 매출을 부풀립니다. 맞춤본에서는 달러 환산도 함께 제공합니다.']]) },
      { kick: '04 · TAIWAN', h1: '대만 장비·부품사 월매출', body: twTable(TWR) },
      { kick: '05 · KOREA EQUIPMENT', h1: `한국 반도체 장비 수출 <em>${usdB(eq.L12)}</em>`, body: chart('반도체·디스플레이 장비 수출 12개월 누적 (백만 달러)', lineChart(eq.roll12().slice(-36)), `출처: ${TRADE_SRC} HS 8486.`) + chart('수출 상위 국가 (최근 12개월, 백만 달러)', sbars(eq.topCountries(eq.l12, 8), { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' })) },
      { kick: '06 · INSPECTION', h1: `검사·측정기 수출 <em>${usdB(ins.L12)}</em> (${pct(ins.yoy12)})`, body: chart('검사·측정기 수출 상위 국가 (최근 12개월, 백만 달러)', sbars(ins.topCountries(ins.l12, 8), { color: (c, i) => i === 0 ? 'o' : '', digits: 1, suffix: 'M' }), '출처: 관세청 HS 903082·903141·903180.') + chart('HS 10단위별 (최근 12개월, 백만 달러)', sbars(Object.entries(ins.byHs(ins.l12)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h, v]) => [`HS ${h}`, v / 1e6]), { digits: 1, suffix: 'M' })) },
      custom([['비교 대상', '미·일·대만 17사 고정', '귀사 제품군의 직접 경쟁사·고객사 10~20곳'], ['지표', '매출 증가율·수주잔고', '+ 영업이익률, R&D, 설비투자, 지역별 매출'], ['수출', 'HS 4~6단위 업종 합계', '귀사 품목 HS 10단위·국가별'], ['이벤트', '–', '경쟁사 8-K·IR 자료 중 신규 계약·증설·M&A 요약'], ['주주', '–', '해외 기관 보유 변화(13F·N-PORT)']]),
      methodPage([['미국', 'SEC EDGAR', '10-Q/10-K XBRL 매출·수주잔고'], ['일본', 'EDINET', '반기보고서 XBRL'], ['대만', 'MOPS', '월매출'], ['한국', TRADE_SRC, 'HS 8486, 9030·9031 일부']], [['기간 불일치', '분기·반기·월 기준이 달라 방향 비교용입니다.'], ['사업 범위', '경쟁사 매출에는 반도체 외 사업이 포함될 수 있습니다.']], true)] });
}

// P2 전력기기 — 글로벌 vs 국내
function powerGlobal() {
  const S = secRows([['GEV', '가스터빈·전력망(변압기)'], ['ETN', '배전·전력관리'], ['HUBB', '송배전 부품']]);
  const JP = jpRows([['6501', 'Hitachi Energy 모회사'], ['6503', '변압기·개폐기']]);
  const CORE = /transform|trafo|muuntaja|transzform|substation|umspann|switchgear|GIS\b|rozdzielni|stacj|sottostazion|subestaci|poste\s+source/i;
  const T = ted('transformers', { filter: n => (n.cpv || []).some(c => c.startsWith('3117')) || CORE.test(n.title || '') }), fam = T.byWinner().filter(r => !/미기재/.test(r[0])).slice(0, 10), noName = T.byWinner().find(r => /미기재/.test(r[0]));
  const KRF = ['효성중공업', 'HD현대일렉트릭', 'LS ELECTRIC'];
  const U = ['hyosung', 'ls-electric-america'].map(usasp).filter(u => u && u.n), krEu = T.byWinner().filter(r => KRF.includes(r[0]));
  const k = trade(['8504'], { match: /^85042[23]/ }), us = k.share(k.l12, '미국'), x = ind('data/indicators/ecos/kr_xpi_transformer.json'), eia = ind('data/indicators/eia/ELEC.SALES.US-ALL.M.json');
  const gev = S.find(r => r.t === 'GEV');
  const sources = 'SEC · EDINET · EU TED · USAspending · 관세청';
  return meta({ slug: 'power-global-vs-korea', tier: 'paid', sector: '전력기기', kick: 'POWER EQUIPMENT · COMPETITOR', sources,
    title: '글로벌 전력기기 vs 국내 3사 비교', coverTitle: '글로벌 전력기기<br>vs 국내 3사',
    subtitle: 'GE Vernova·Eaton·Hitachi·Mitsubishi Electric의 실적과 수주잔고, 유럽 공공입찰 낙찰, 미국 연방 계약, 한국 변압기 수출을 한 문서로 비교했습니다.',
    summary: `GE Vernova 수주잔고는 ${gev?.b ? usdB(gev.b.val) : '–'}${gev?.b?.yoy != null ? `(${pct(gev.b.yoy)})` : ''}이며, 한국 대형 변압기 수출은 12개월 ${usdB(k.L12)} 중 미국이 ${fmt(us)}%입니다.`,
    period: `최근 분기·반기 · ${ymF(k.lastYm)}`, target: '글로벌 5사 · 국내 변압기 3사',
    kpis: [['GE Vernova 수주잔고', gev?.b ? usdB(gev.b.val) : '–', gev?.b?.yoy != null ? `전년 대비 ${pct(gev.b.yoy)}` : ''], ['유럽 대형 낙찰', `€${fmt(T.total / 1e9, 1)}B`, `${T.big.length}건 · 12개월`], ['한국 대형 변압기 수출', usdB(k.L12), `미국 ${fmt(us)}%`], ['변압기 수출물가', pct(x.yoy), x.last?.date]],
    toc: ['요약', '글로벌 실적', '일본 2사', '유럽 낙찰 점유', '미국 연방 계약', '한국 수출', '맞춤 범위', '작성 기준'],
    hook: { kind: 'bars', title: '유럽 변압기 낙찰, 누가 가져가나', sub: '최근 12개월 · 백만 유로 · 주황 = 국내 기업', rows: [...fam.filter(r => !/미기재/.test(r[0]) && !KRF.includes(r[0])).slice(0, 5), ...krEu].map(r => [r[0], r[1]]), unit: 'M', hl: KRF, kpi: [['유럽 대형 낙찰', `€${fmt(T.total / 1e9, 1)}B`], ['GE Vernova 수주잔고', gev?.b ? usdB(gev.b.val) : '–']], src: 'EU TED · SEC' },
    pages: [
      summaryPage(`수주잔고는 쌓이고, 한국 수출은 <em>미국 ${fmt(us)}%</em>`, '글로벌 전력기기 기업은 데이터센터·송전망 투자로 수주잔고가 늘고 있습니다. 국내 3사가 어디서 이들과 부딪히는지를 유럽 입찰과 미국 시장으로 나눠 봤습니다.', [
        [`GE Vernova 매출 ${pct(gev?.q.yoy)}, 수주잔고 ${gev?.b ? usdB(gev.b.val) : '–'}`, `최근 분기 ${gev?.q.end || ''} 기준. ${S.filter(r => r.t !== 'GEV').map(r => `${r.t} 매출 ${pct(r.q.yoy)}`).join(', ')}.`],
        [`일본: ${JP.map(r => `${e(r.h.short)} ${pct(r.h.yoy)}`).join(', ')}`, '반기 연결 매출 전년 대비. 히타치는 Hitachi Energy(구 ABB 전력망)를 보유합니다.'],
        [`유럽 낙찰 1위 ${e(fam[0][0])} €${fmt(fam[0][1])}M`, `국내 3사 합계 €${fmt(sum(krEu.map(r => r[1])), 1)}M(대형 낙찰 기준, ${krEu.map(r => `${e(r[0])} ${r[2]}`).join(', ') || '없음'}). 상위 2개 그룹이 ${fmt((fam[0][1] + fam[1][1]) / (T.total / 1e6) * 100)}%. 낙찰사가 공개되지 않은 공고(€${fmt(noName?.[1] || 0)}M)는 순위에서 뺐습니다.`],
        [U.length ? `미국 연방 계약: ${U.map(u => `${e(u.name)} ${usdM(u.total)}`).join(', ')}` : '미국 연방 직접 계약은 확인되지 않음', 'USAspending 최근 2년 집행 계약 기준. 변압기 수요 대부분은 민간 유틸리티·데이터센터라 연방 계약에 잘 나오지 않습니다.'],
        [`한국 대형 변압기 수출 ${usdB(k.L12)} (${pct(k.yoy12)})`, `미국 ${fmt(us)}%. 미국 전력 판매량 ${pct(eia.yoy)}(${eia.last?.date}, 전년 같은 달).`]]),
      { kick: '01 · GLOBAL', h1: '미국 상장 전력기기 기업', body: secTable(S) + notes([['Siemens Energy·Hitachi Energy', '미국 SEC 공시 대상이 아니어서 유럽 낙찰과 모회사 공시로 봅니다.'], ['수주잔고 정의', '회사마다 backlog와 RPO 기준이 달라 절대값보다 방향을 봅니다.']]) },
      { kick: '02 · JAPAN', h1: '히타치·미쓰비시전기 반기 실적', body: jpTable(JP) },
      { kick: '03 · EUROPE SHARE', h1: `유럽 공공 변압기 낙찰 — 1위 <em>${e(fam[0][0])}</em>`, body: chart('낙찰사 그룹별 금액 (12개월, 백만 유로)', sbars(fam, { color: k => KRF.includes(k) ? 'o' : '', suffix: 'M' }), `출처: EU TED. 주황 = 국내 3사. 공동 낙찰은 금액을 나눠 배분. 낙찰사 미공개 공고 €${fmt(noName?.[1] || 0)}M(${noName?.[2] || '0건'})는 제외.`) + table(['공고일', '국가', '발주처', '낙찰사', '금액'], T.all.filter(n => n.fams.some(f => KRF.includes(f))).slice(0, 6).map(n => [n.date.slice(2).replace(/-/g, '.'), e(n.country), e((n.buyer || '').slice(0, 24)), e(n.fams.join(', ').slice(0, 30)), n.eur >= 1e5 ? `€${fmt(n.eur / 1e6, 1)}M` : '금액 비공개']), { cls: 'small', right: [4] }) },
      { kick: '04 · US FEDERAL', h1: '미국 연방 계약 — 국내 기업 현지 법인', body: !U.length ? '<p class="body">USAspending에서 최근 2년간 효성·LS ELECTRIC 미국 법인이 연방정부와 직접 맺은 계약은 확인되지 않았습니다. 미국 변압기 수요는 대부분 민간 유틸리티·데이터센터 발주라 연방 조달 시스템에 나오지 않습니다. 맞춤본에서는 미국 유틸리티의 공개 조달·IRP(장기 전력계획) 자료로 대체합니다.</p>' + chart('한국 대형 변압기 미국 수출 (월, 백만 달러)', lineChart(k.yms.slice(-24).map(m => ({ date: ymF(m), value: k.rows.filter(r => r.ym === m && r.countryName === '미국').reduce((s, r) => s + r.expUsd, 0) / 1e6 }))), '출처: 관세청 HS 850422·850423.') : table(['그룹', '계약 수', '금액', '주요 발주처'], U.map(u => [e(u.name), u.n, usdM(u.total), e(u.agencies[0]?.[0] || '')]), { right: [1, 2] }) + table(['수주사', '금액', '발주처', '내용'], U.flatMap(u => u.top.slice(0, 4)).sort((a, b) => b.usd - a.usd).slice(0, 8).map(a => [e(a.recipient.slice(0, 26)), usdM(a.usd), e((a.subAgency || '').slice(0, 26)), `<span class="note">${e((a.description || '').slice(0, 40))}</span>`]), { cls: 'small', right: [1] }) + '<p class="src">출처: USAspending.gov.</p>' },
      { kick: '05 · KOREA EXPORTS', h1: `한국 대형 변압기 수출 <em>${usdB(k.L12)}</em>`, body: chart('대형 변압기 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36)), `출처: ${TRADE_SRC} HS 850422·850423.`) + chart('수출 상위 국가 (최근 12개월, 백만 달러)', sbars(k.topCountries(k.l12, 6), { color: c => c === '미국' ? 'o' : '', digits: 1, suffix: 'M' })) },
      custom([['비교 대상', '글로벌 5사 고정', '귀사 제품(변압기·차단기·케이블 등)별 경쟁사'], ['입찰', '유럽 TED', '+ 미국 유틸리티 IRP·중동 발주 공고 정리'], ['수출', 'HS 6단위', '귀사 품목 HS 10단위·국가별·단가'], ['이벤트', '–', '경쟁사 증설·가격 인상·M&A 공시 요약'], ['주주', '–', '해외 기관 보유 변화(13F·N-PORT)']]),
      methodPage([['미국', 'SEC EDGAR', 'GEV·ETN·HUBB 10-Q'], ['일본', 'EDINET', '히타치·미쓰비시전기 반기보고서'], ['유럽', 'EU TED', '변압기·변전 낙찰'], ['미국 연방', 'USAspending', '효성·LS 현지 법인'], ['수출', TRADE_SRC, 'HS 850422·850423']], [['사업부 혼재', '해외 기업 매출에는 전력기기 외 사업이 섞여 있습니다.'], ['공공 발주 한정', 'TED·USAspending은 공공 발주만 보여 줍니다.']], true)] });
}

// P3 조선 — 일본 조선사 비교
function japanShip() {
  const JP = jpRows([['7011', '상선·함정·LNG'], ['7012', '상선·함정·LNG 운반선'], ['7013', '선박용 엔진·터보']]);
  const so = J('data/estat/series/jp_ship_orders.json');
  const get = (tab, c1) => (so?.values || []).filter(v => v.tab.startsWith(tab) && v.cat01.startsWith(c1) && v.cat02.startsWith('11:') && v.value !== '-').map(v => ({ ym: v.time.slice(0, 4) + v.time.slice(8, 10), v: +v.value })).sort((a, b) => a.ym.localeCompare(b.ym));
  const gt = get('01010', '11:'), sh = get('01000', '11:');
  const y = s => { const o = {}; for (const x of s) o[x.ym.slice(0, 4)] = (o[x.ym.slice(0, 4)] || 0) + x.v; return o; };
  const h1 = s => s.filter(x => +x.ym.slice(4) <= 6), gy = y(h1(gt)), syy = y(h1(sh)), gyFull = y(gt), yrs = Object.keys(gy).sort().slice(-5), jy = yrs.at(-1), jg = growth(gy[jy], gy[yrs.at(-2)]), lastJ = gt.at(-1).ym;
  const HB = S0 => S0.filter(r => r.b);
  const k = trade(['8901', '8905', '8906']), csbc = tw('2208');
  const S = secRows([['HII', '미 해군 조선'], ['GD', '미 해군 잠수함·함정']]);
  const U = ['hanwha', 'hd-hyundai', 'samsung-heavy'].map(usasp).filter(u => u && u.n);
  const T = ted('ships');
  const sources = 'EDINET · e-Stat · 관세청 · SEC · USAspending · MOPS';
  return meta({ slug: 'japan-shipbuilders-compare', tier: 'paid', sector: '조선', kick: 'SHIPBUILDING · COMPETITOR', sources,
    title: '일본·미국 조선사와 한국 조선 비교', coverTitle: '일본·미국 조선사와<br>한국 조선 비교',
    subtitle: '일본 조선·중공업 3사의 반기 실적, 일본 수주 통계, 미국 해군 조선사의 수주잔고와 한국 조선사의 미 해군 MRO 계약, 한국 선박 인도 흐름을 한 문서에 담았습니다.',
    summary: `일본 강선 수주는 ${jy}년 1~6월 ${fmt(gy[jy] / 1e3)}천 G/T로 전년 같은 기간보다 ${pct(jg)}이며, 한국 선박 수출은 12개월 ${usdB(k.L12)}(${pct(k.yoy12)})입니다.`,
    period: `${yrs[0]} – ${ymF(k.lastYm)}`, target: '일본 3사 · 미 해군 조선 2사 · 한국 조선',
    kpis: [[`일본 수주 ${jy} 1~6월`, `${fmt(gy[jy] / 1e6, 1)}백만 G/T`, `전년 같은 기간 ${pct(jg)}`], ['한국 선박 수출', usdB(k.L12), `12개월 · ${pct(k.yoy12)}`], ['HII 수주잔고', usdB(sum(HB(S).map(r => r.b.val))), '미 해군 최대 조선사'], ['한국 조선사 미 연방 계약', usdM(sum(U.map(u => u.total))), 'MRO 중심 · 최근 2년']],
    toc: ['요약', '일본 수주 통계', '일본 3사 실적', '미국 해군 조선', '한국 조선사 미국 계약', '한국 인도·대만', '맞춤 범위', '작성 기준'],
    hook: { kind: 'col', title: '일본 강선 수주, 해마다 줄었다', sub: '연도별 1~6월 · 백만 G/T', rows: yrs.map(v => [v, gy[v] / 1e6]), kpi: [['한국 선박 수출 12개월', usdB(k.L12)], ['HII 수주잔고', usdB(sum(HB(S).map(r => r.b.val)))]], src: '일본 e-Stat · SEC' },
    pages: [
      summaryPage(`일본 수주 <em>${pct(jg)}</em>, 한국 인도 <em>${usdB(k.L12)}</em>`, '한국 조선의 직접 경쟁자는 중국이지만, 일본은 정부 지원으로 재건을 추진하고 미국은 해군 함정 정비(MRO)를 한국에 열고 있습니다. 공개 데이터로 볼 수 있는 일본·미국 쪽 숫자를 모았습니다.', [
        [`일본 강선 수주(1~6월) ${yrs.slice(-3).map(v => `${v} ${fmt(gy[v] / 1e6, 1)}M`).join(' → ')} G/T`, `일본 국토교통성 조선조사(e-Stat), 국내·수출선 합계. 공표가 늦어 최신이 ${ymK(lastJ)}이라 해마다 같은 1~6월끼리 비교했습니다.`],
        [`일본 3사 반기 매출: ${JP.map(r => `${e(r.h.short)} ${pct(r.h.yoy)}`).join(', ')}`, '조선 외 방산·에너지·항공 사업이 섞인 연결 기준입니다.'],
        [`미 해군 조선 수주잔고 ${HB(S).map(r => `${r.t} ${usdB(r.b.val)}${r.b.yoy != null ? `(${pct(r.b.yoy)})` : ''}`).join(', ')}`, '미국 해군 함정 건조 수요의 크기를 보여 줍니다. GD는 수주잔고를 XBRL로 따로 내지 않아 매출만 비교합니다.'],
        [`한국 조선사 미 연방 계약 ${usdM(sum(U.map(u => u.total)))}`, U.map(u => `${e(u.name.split('(')[0])} ${u.n}건`).join(', ') + '. 함정 정비(MRO) 중심, 최근 2년 집행 계약.'],
        [`한국 선박 수출 12개월 ${usdB(k.L12)}, 대만 CSBC ${pct(csbc?.yoy)}`, `한국은 인도 기준(${ymK(k.lastYm)}), 대만 CSBC는 월매출 전년 대비.`]]),
      { kick: '01 · JAPAN ORDERS', h1: `일본 강선 수주 — 1~6월 <em>${pct(jg)}</em>`, body: table(['연도', '1~6월 척수', '1~6월 총톤수(G/T)', '연간 총톤수(G/T)'], yrs.map(v => [v, fmt(syy[v]), fmt(gy[v]), v === jy ? '집계 중' : fmt(gyFull[v])]), { right: [1, 2, 3] }) + chart('일본 강선 수주 총톤수 (월, 천 G/T)', lineChart(gt.slice(-36).map(x => ({ date: ymF(x.ym), value: x.v / 1e3 }))), '출처: 일본 국토교통성 조선조사(e-Stat 0004013360).') },
      { kick: '02 · JAPAN MAJORS', h1: '일본 중공업 3사 반기 실적', body: jpTable(JP) + notes([['사업 혼재', '미쓰비시중공업·가와사키중공업은 조선 비중이 작고 방산·에너지 비중이 큽니다.'], ['이마바리조선', '비상장(EDINET 제출사)이라 맞춤본에서 유가증권보고서로 따로 정리합니다.']]) },
      { kick: '03 · US NAVY BUILDERS', h1: '미국 해군 조선사 — 수주잔고', body: secTable(S) },
      { kick: '04 · KOREA IN US', h1: `한국 조선사 미국 연방 계약 <em>${usdM(sum(U.map(u => u.total)))}</em>`, body: table(['그룹', '계약 수', '금액'], U.map(u => [e(u.name), u.n, usdM(u.total)]), { right: [1, 2] }) + table(['수주사', '금액', '발주처', '내용', '시작'], U.flatMap(u => u.top.slice(0, 4)).sort((a, b) => b.usd - a.usd).slice(0, 9).map(a => [e(a.recipient.slice(0, 24)), usdM(a.usd), e((a.subAgency || '').slice(0, 20)), `<span class="note">${e((a.description || '').slice(0, 34))}</span>`, a.start?.slice(2) || '']), { cls: 'small', right: [1] }) + '<p class="src">출처: USAspending.gov. 최근 2년간 집행이 있었던 계약의 누적 계약액, 정유·석유화학 계열사 제외.</p>' },
      { kick: '05 · KOREA & TAIWAN', h1: `한국 인도 <em>${usdB(k.L12)}</em> · 대만 CSBC`, body: chart('한국 선박 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36)), `출처: ${TRADE_SRC}.`) + (csbc ? chart('대만 CSBC 월매출 (십억 대만달러)', lineChart(csbc.series(24).map(v => ({ ...v, value: v.value / 1e3 }))), '출처: 대만 MOPS.') : '') },
      custom([['비교 대상', '일본 3사·미국 2사', '귀사 선종(LNG·컨테이너·함정·엔진) 기준 경쟁사'], ['수주', '일본 총량', '+ 클락슨 대체 공개 지표, 선주별 발주 공시 정리'], ['미국 MRO', '한국 조선사 계약', '+ 미 해군 예산·정비 일정 공개 자료'], ['기자재', '–', '엔진·보냉재·밸브 등 귀사 품목 수출·경쟁사']]),
      methodPage([['일본 수주', 'e-Stat', '조선조사 강선 수주'], ['일본 실적', 'EDINET', '반기보고서'], ['미국', 'SEC · USAspending', 'HII·GD 10-Q, 한국 조선사 연방 계약'], ['한국', TRADE_SRC, 'HS 8901·8905·8906']], [['수주 ≠ 매출', '수주는 2~3년 뒤 매출이 됩니다.'], ['연결 기준', '일본 3사는 조선 외 사업 비중이 큽니다.']], true)] });
}

// P4 방산 — 해외 방산사 수주잔고
function defenseGlobal() {
  const S = secRows([['LMT', '전투기·미사일'], ['RTX', '미사일·방공'], ['NOC', '우주·전략무기'], ['GD', '전차·잠수함'], ['LHX', '통신·전자전'], ['HII', '함정'], ['BA', '항공·방산']]);
  const JP = jpRows([['7011', '일본 방산 1위'], ['7012', '잠수함·항공'], ['7013', '항공 엔진']]);
  const KR = ['hanwha', 'hyundai-rotem', 'korea-aerospace', 'lig-nex1'].map(usasp).filter(u => u && u.n), EU = ['rheinmetall', 'bae-systems'].map(usasp).filter(u => u && u.n);
  const k = trade(['8710', '9301', '9306']);
  const bl = S.filter(r => r.b && r.t !== 'BA').sort((a, b) => b.b.val - a.b.val); // 보잉 잔고는 민항기 포함이라 제외
  const sources = 'SEC · EDINET · USAspending · 관세청';
  return meta({ slug: 'defense-global-backlog', tier: 'paid', sector: '방산', kick: 'DEFENSE · COMPETITOR', sources,
    title: '해외 방산사 수주잔고·실적 비교', coverTitle: '해외 방산사<br>수주잔고 비교',
    subtitle: '미국 방산 7사와 일본 중공업 3사의 매출·수주잔고, 유럽·한국 방산사의 미국 연방 계약, 한국 방산 수출을 한 문서로 비교했습니다.',
    summary: `미국 방산 ${bl.length}사 수주잔고 합계는 ${usdB(sum(bl.map(r => r.b.val)))}이며, 한국 방산 수출은 12개월 ${usdB(k.L12)}(${pct(k.yoy12)})입니다.`,
    period: '최근 분기·반기', target: '미국 7사 · 일본 3사 · 유럽 2사 · 한국 4사(미 연방)',
    kpis: [['미국 방산 수주잔고', usdB(sum(bl.map(r => r.b.val))), `${bl.length}사 합계`], ['최대 수주잔고', bl[0]?.t || '–', bl[0] ? usdB(bl[0].b.val) : ''], ['한국 방산 수출', usdB(k.L12), `12개월 · ${pct(k.yoy12)}`], ['한국 방산 미 연방 계약', usdM(sum(KR.map(u => u.total))), `${KR.map(u => u.name.split('(')[0]).join('·')} · 최근 2년`]],
    toc: ['요약', '미국 7사', '수주잔고 비교', '일본 3사', '미국 연방 계약 비교', '한국 수출', '맞춤 범위', '작성 기준'],
    hook: { kind: 'bars', title: '미국 방산사 수주잔고', sub: '최근 분기 · 십억 달러', rows: bl.slice(0, 7).map(r => [r.t, r.b.val / 1e9]), unit: 'B', kpi: [['합계', usdB(sum(bl.map(r => r.b.val)))], ['한국 방산 수출 12개월', usdB(k.L12)]], src: 'SEC 10-Q · 관세청' },
    pages: [
      summaryPage(`미국 방산 수주잔고 <em>${usdB(sum(bl.map(r => r.b.val)))}</em>`, '방산 기업 가치의 핵심은 수주잔고입니다. 해외 경쟁사의 잔고와 매출 증가 속도, 미국 연방 조달에서의 존재감을 한국 기업과 나란히 놓았습니다.', [
        [`수주잔고 1위 ${bl[0]?.t} ${bl[0] ? usdB(bl[0].b.val) : ''}`, bl.slice(1, 4).map(r => `${r.t} ${usdB(r.b.val)}`).join(', ') + '.'],
        [`매출 증가율: ${[...S].sort((a, b) => b.q.yoy - a.q.yoy).slice(0, 3).map(r => `${r.t} ${pct(r.q.yoy)}`).join(', ')}`, '최근 분기 전년 대비.'],
        [`일본: ${JP.map(r => `${e(r.h.short)} ${pct(r.h.yoy)}`).join(', ')}`, '방위비 증액에 따른 반기 실적 변화.'],
        [`미 연방 계약: 유럽 ${EU.map(u => `${e(u.name.split('(')[0])} ${usdM(u.total)}`).join(', ')}`, `한국은 ${KR.map(u => `${e(u.name.split('(')[0])} ${usdM(u.total)}`).join(', ') || '없음'}(현대로템·KAI·LIG넥스원은 직접 계약 없음). 최근 2년 집행이 있었던 계약의 누적 계약액이라 다년 계약이 큰 미국·유럽 기업일수록 크게 잡힙니다.`],
        [`한국 방산 수출 ${usdB(k.L12)}`, `폴란드 ${fmt(k.share(k.l12, '폴란드'))}%.`]]),
      { kick: '01 · US PRIMES', h1: '미국 방산 7사 — 매출과 수주잔고', body: secTable(S) },
      { kick: '02 · BACKLOG', h1: '수주잔고 크기 비교', body: chart('수주잔고 (최근 분기, 십억 달러)', sbars(bl.map(r => [r.t, r.b.val / 1e9, r.b.yoy != null ? `전년 대비 ${pct(r.b.yoy)}` : '']), { color: (c, i) => i === 0 ? 'o' : '', digits: 1, suffix: 'B' }), '출처: SEC XBRL. 보잉(BA)은 민항기 잔고가 대부분이라 비교에서 뺐습니다.') + chart('매출 증가율 (최근 분기 전년 대비, %)', sbars([...S].sort((a, b) => b.q.yoy - a.q.yoy).map(r => [r.t, Math.max(0, r.q.yoy), r.q.yoy < 0 ? pct(r.q.yoy) : '']), { digits: 1, suffix: '%' })) },
      { kick: '03 · JAPAN', h1: '일본 중공업 3사 반기 실적', body: jpTable(JP) },
      { kick: '04 · US FEDERAL', h1: '미국 연방 계약 — 유럽·한국 방산사', body: table(['그룹', '계약 수', '금액', '주요 발주처'], [...EU, ...KR].map(u => [e(u.name.slice(0, 30)), u.n, usdM(u.total), e((u.agencies[0]?.[0] || '').slice(0, 26))]), { right: [1, 2] }) + table(['수주사', '금액', '발주처', '내용'], KR.flatMap(u => u.top.slice(0, 3)).sort((a, b) => b.usd - a.usd).slice(0, 7).map(a => [e(a.recipient.slice(0, 24)), usdM(a.usd), e((a.subAgency || '').slice(0, 22)), `<span class="note">${e((a.description || '').slice(0, 36))}</span>`]), { cls: 'small', right: [1] }) + '<p class="src">출처: USAspending.gov, 최근 2년간 집행이 있었던 계약의 누적 계약액. 기업별 금액 상위 60건 기준.</p>' },
      { kick: '05 · KOREA EXPORTS', h1: `한국 방산 수출 <em>${usdB(k.L12)}</em>`, body: chart('방산 3품목 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36)), `출처: ${TRADE_SRC} HS 8710·9301·9306.`) + chart('수출 상위 국가 (최근 12개월, 백만 달러)', sbars(k.topCountries(k.l12, 8), { color: c => c === '폴란드' ? 'o' : '', suffix: 'M' })) },
      custom([['비교 대상', '미·일·유럽 고정', '귀사 무기체계(지상·해상·유도무기·항공) 경쟁사'], ['수주', '수주잔고', '+ 경쟁사 신규 계약 8-K·보도자료 요약, 국가별 조달 계획'], ['조달', '미국 연방', '+ NATO·EU EDIP·중동 조달 공고'], ['부품사', '–', '체계업체 수주와 연동되는 귀사 부품 수출']]),
      methodPage([['미국', 'SEC EDGAR', '10-Q 매출·수주잔고'], ['일본', 'EDINET', '반기보고서'], ['연방 조달', 'USAspending', '유럽·한국 방산사 계약'], ['한국 수출', TRADE_SRC, 'HS 8710·9301·9306']], [['잔고 정의', 'RPO·backlog 기준이 회사마다 다릅니다.'], ['비공개 계약', '기밀 계약은 공개 조달 시스템에 없습니다.']], true)] });
}

// P5 원전 — 기자재 공급망
function nuclearSupply() {
  const S = secRows([['BWXT', '원자로 부품·연료'], ['CCJ', '우라늄 채굴'], ['LEU', '우라늄 농축'], ['CEG', '원전 운영'], ['VST', '원전 운영'], ['SMR', 'SMR 설계'], ['OKLO', 'SMR 개발']]);
  const U = ['westinghouse-electric', 'bwx-technologies', 'centrus', 'doosan-enerbility'].map(usasp).filter(u => u && u.n);
  const NT = nucTed();
  const k = trade(['8401']), fi = trade(['2844'], { flow: 'imp' }), ura = ind('data/indicators/fred/PURANUSDM.json', 60);
  const sources = 'SEC · USAspending · EU TED · 관세청 · FRED';
  return meta({ slug: 'nuclear-supply-chain', tier: 'paid', sector: '원전', kick: 'NUCLEAR · COMPETITOR', sources,
    title: '원전 기자재·연료 공급망 경쟁사 동향', coverTitle: '원전 기자재·연료<br>공급망 경쟁사',
    subtitle: '미국 원전 공급망 7사(부품·우라늄·농축·운영·SMR)의 실적과 수주잔고, 웨스팅하우스·두산의 미국 연방 계약, 유럽 원전 낙찰, 한국 원전 수출입을 정리했습니다.',
    summary: `미국 원전 공급망 ${S.length}사 중 ${S.filter(r => r.q.yoy > 0).length}곳의 매출이 늘었고 우라늄 가격은 1년 전보다 ${pct(ura.yoy)}입니다. 한국 원자로·부품 수출은 12개월 ${usdM(k.L12)}입니다.`,
    period: '최근 분기 · 12개월', target: `미국 ${S.length}사 · 미 연방 계약 4사 · 유럽 낙찰`,
    kpis: [['미국 공급망 매출 증가', `${S.filter(r => r.q.yoy > 0).length}/${S.length}곳`, '최근 분기'], ['BWXT 수주잔고', S.find(r => r.t === 'BWXT')?.b ? usdB(S.find(r => r.t === 'BWXT').b.val) : '–', '원자로 부품'], ['우라늄 가격', pct(ura.yoy), ura.last?.date], ['핵연료 원료 수입', usdM(fi.L12), `12개월 · ${pct(fi.yoy12)}`]],
    toc: ['요약', '미국 공급망 7사', '미국 연방 계약', '유럽 원전 낙찰', '한국 수출입', '맞춤 범위', '작성 기준'],
    hook: { kind: 'line', title: '우라늄 국제가격', sub: '달러/파운드 · 월', series: ura.series.slice(-36), kpi: [['1년 전 대비', pct(ura.yoy)], ['미국 공급망 매출 증가', `${S.filter(r => r.q.yoy > 0).length}/${S.length}곳`]], src: 'FRED(IMF) · SEC' },
    pages: [
      summaryPage(`우라늄 <em>${pct(ura.yoy)}</em>, 미국 공급망 <em>${S.filter(r => r.q.yoy > 0).length}/${S.length}곳</em> 성장`, '원전 기자재 기업에게 경쟁사는 웨스팅하우스·BWXT 같은 미국 공급망과 유럽 현지 업체입니다. 공개 데이터로 볼 수 있는 실적·계약·낙찰을 모았습니다.', [
        [`매출 증가: ${[...S].filter(r => r.q.yoy != null).sort((a, b) => b.q.yoy - a.q.yoy).slice(0, 3).map(r => `${r.t} ${pct(r.q.yoy)}`).join(', ')}`, '최근 분기 전년 대비. SMR 개발사는 매출 규모가 작아 증감 폭이 큽니다.'],
        [`미국 연방 계약: ${U.map(u => `${e(u.name.split('(')[0])} ${usdM(u.total)}`).join(', ')}`, '에너지부(DOE)·해군 원자로 프로그램 계약이 중심입니다.'],
        [NT[0] ? `유럽 원전 본공사 낙찰: ${nucName(NT[0])} €${fmt(NT[0].eur / 1e9, 2)}B` : '유럽 원전 본공사 낙찰 없음', NT[0] ? `${e(NT[0].buyer)} 발주. 낙찰: ${e(NT[0].winners.join(', ').replace(/^ASOCIERE:\s*/i, '').slice(0, 110))}.${NT[0].korean ? ' 한국수력원자력이 컨소시엄에 참여했습니다.' : ''}` : ''],
        [`한국 원자로·부품 수출 ${usdM(k.L12)}`, `UAE ${fmt(k.share(k.l12, '아랍에미리트 연합'))}%. 핵연료 원료(2844) 수입 ${usdM(fi.L12)}.`],
        ['맞춤본에서는', '귀사 기자재(주기기·배관·밸브·계측 등)별 해외 경쟁사와 체코·폴란드·미국 프로젝트 일정을 함께 추적합니다.']]),
      { kick: '01 · US SUPPLY CHAIN', h1: `미국 원전 공급망 ${S.length}사`, body: secTable(S) },
      { kick: '02 · US FEDERAL', h1: '미국 연방 원전 계약', body: table(['기업', '계약 수', '금액', '주요 발주처'], U.map(u => [e(u.name.slice(0, 30)), u.n, usdM(u.total), e((u.agencies[0]?.[0] || '').slice(0, 28))]), { right: [1, 2] }) + table(['수주사', '금액', '발주처', '내용'], U.flatMap(u => u.top.slice(0, 3)).sort((a, b) => b.usd - a.usd).slice(0, 8).map(a => [e(a.recipient.slice(0, 26)), usdM(a.usd), e((a.subAgency || '').slice(0, 22)), `<span class="note">${e((a.description || '').slice(0, 36))}</span>`]), { cls: 'small', right: [1] }) + '<p class="src">출처: USAspending.gov.</p>' },
      { kick: '03 · EUROPE', h1: `유럽 원전 본공사 낙찰 <em>${NT.length}건</em>`, body: (NT.length ? table(['공고일', '국가', '발주처', '낙찰(컨소시엄)', '금액'], NT.slice(0, 6).map(n => [n.date.slice(2).replace(/-/g, '.'), e(n.country), e((n.buyer || '').slice(0, 20)), `<span class="note">${e(n.winners.join(', ').replace(/^ASOCIERE:\s*/i, '').slice(0, 90))}</span>`, n.eur ? `€${fmt(n.eur / 1e6)}M` : '–']), { cls: 'small', right: [4] }) : '<p class="body">최근 12개월 원전 본공사 낙찰이 없습니다.</p>') + (NT.some(n => n.korean) ? `<div class="keys"><li>한국수력원자력이 루마니아 체르나보다 1호기 수명연장 사업에 Candu Energy(캐나다)·Ansaldo Nucleare(이탈리아)와 컨소시엄으로 참여했습니다.</li><li>유럽 원전 발주는 건수가 적고 한 건이 수조 원 규모라, 프로젝트 단위로 추적합니다.</li></div>` : '') + '<p class="src">출처: EU TED 낙찰 공고. 원전 건설(CPV 45251110)·핵연료 공고와 원전 이름이 들어간 공고만 집계했고, 가스발전·보일러·의료용 동위원소는 제외했습니다.</p>' },
      { kick: '04 · KOREA TRADE', h1: '한국 원자로 수출과 핵연료 수입', body: chart('원자로·부품 수출 국가 (12개월, 백만 달러)', sbars(k.topCountries(k.l12, 5).filter(r => r[1] >= k.L12 / 1e6 * 0.005), { digits: 1, suffix: 'M' })) + chart('핵연료 원료(HS 2844) 수입처 (12개월, 백만 달러)', sbars(fi.topCountries(fi.l12, 6), { color: (c, i) => i === 0 ? 'o' : '', digits: 1, suffix: 'M' }), `출처: ${TRADE_SRC}.`) + chart('우라늄 가격 (달러/파운드)', lineChart(ura.series.slice(-36))) },
      custom([['비교 대상', '미국 7사 고정', '귀사 기자재 품목별 해외 경쟁사'], ['프로젝트', '–', '체코·폴란드·미국·중동 원전 일정과 발주 단계'], ['조달', '미국·유럽 공공', '+ 한수원·KEPCO E&C 국내 발주 정리'], ['연료', '우라늄 가격', '+ 농축·전환 공급망 기업 동향']]),
      methodPage([['미국', 'SEC EDGAR', '10-Q 매출·수주잔고'], ['연방 조달', 'USAspending', '원전 관련 기업 계약'], ['유럽', 'EU TED', '원전 건설(CPV 45251110)·핵연료 낙찰'], ['한국', TRADE_SRC, 'HS 8401·2844'], ['가격', 'FRED', 'IMF 우라늄 가격']], [['SMR 매출', '개발 단계 기업은 매출이 작아 증감률 해석에 주의.'], ['공공 한정', '민간 원전 운영사 계약은 대부분 공개되지 않습니다.']], true)] });
}

// P6 2차전지 — 해외 완성차·배터리 경쟁사
function batteryGlobal() {
  const S = secRows([['TSLA', '전기차·ESS'], ['GM', '완성차(얼티엄)'], ['F', '완성차'], ['STLA', '완성차'], ['ALB', '리튬']]);
  const JP = jpRows([['6752', '파나소닉(테슬라 셀)'], ['6674', 'GS유아사(배터리)']]);
  const k = trade(['8507']), usx = J('data/trade/us/exports_8507.json'), ni = ind('data/indicators/fred/PNICKUSDM.json', 36), cu = ind('data/indicators/fred/PCOPPUSDM.json', 36);
  const ev = trade(['870380']);
  const tsla = S.find(r => r.t === 'TSLA');
  const sources = 'SEC · EDINET · 관세청 · US Census · FRED';
  return meta({ slug: 'battery-global-competitors', tier: 'paid', sector: '2차전지', kick: 'BATTERY · COMPETITOR', sources,
    title: '해외 완성차·배터리 경쟁사 실적과 수요', coverTitle: '해외 완성차·배터리<br>경쟁사 비교',
    subtitle: '배터리 수요처인 미국 완성차·테슬라, 일본 배터리 경쟁사(파나소닉·GS유아사), 리튬 기업 실적과 한국 축전지·전기차 수출, 원자재 가격을 한 문서로 비교했습니다.',
    summary: `테슬라 최근 분기 매출은 ${pct(tsla?.q.yoy)}, 파나소닉 반기 매출은 ${pct(JP[0]?.h.yoy)}입니다. 한국 축전지 수출은 12개월 ${usdB(k.L12)}(${pct(k.yoy12)})입니다.`,
    period: '최근 분기·반기 · 12개월', target: '미국 완성차 4사 · 리튬 · 일본 배터리 2사',
    kpis: [['테슬라 매출', pct(tsla?.q.yoy), `${tsla?.q.end || ''} 분기`], ['한국 축전지 수출', usdB(k.L12), `12개월 · ${pct(k.yoy12)}`], ['한국 전기차 수출', usdB(ev.L12), `12개월 · ${pct(ev.yoy12)}`], ['니켈 가격', pct(ni.yoy), ni.last?.date]],
    toc: ['요약', '미국 수요처', '일본 경쟁사', '한국 수출', '원자재', '맞춤 범위', '작성 기준'],
    hook: { kind: 'bars', title: '배터리 수요처·경쟁사 매출 증가율', sub: '최근 분기·반기 · 전년 대비', rows: [...S.map(r => [r.t, r.q.yoy]), ...JP.map(r => [r.h.short, r.h.yoy])].filter(r => r[1] != null).sort((a, b) => b[1] - a[1]), unit: '%', kpi: [['한국 축전지 수출', pct(k.yoy12)], ['한국 전기차 수출', pct(ev.yoy12)]], src: 'SEC · EDINET · 관세청' },
    pages: [
      summaryPage(`수요처 실적 엇갈림 — 한국 축전지 수출 <em>${pct(k.yoy12)}</em>`, '배터리 기업 IR에서 가장 많이 받는 질문은 "고객사(완성차) 수요가 어떤가"입니다. 미국 완성차·테슬라 실적과 일본 경쟁사, 원자재 가격을 한 번에 봅니다.', [
        [`미국 수요처: ${S.filter(r => r.t !== 'ALB').map(r => `${r.t} ${pct(r.q.yoy)}`).join(', ')}`, '최근 분기 매출 전년 대비(전기차 외 사업 포함).'],
        [`일본 경쟁사: ${JP.map(r => `${e(r.h.short)} ${pct(r.h.yoy)}`).join(', ')}`, '반기 연결 매출 기준. 파나소닉은 가전 등 다른 사업 포함.'],
        [`리튬 ALB ${pct(S.find(r => r.t === 'ALB')?.q.yoy)}`, '리튬 가격이 판매 단가에 바로 반영됩니다.'],
        [`한국 축전지 ${usdB(k.L12)}, 전기차 ${usdB(ev.L12)}`, `축전지 미국 비중 ${fmt(k.share(k.l12, '미국'))}%. 전기차 1위 ${ev.topCountries(ev.l12, 1)[0]?.[0]}.`],
        [`니켈 ${pct(ni.yoy)}, 구리 ${pct(cu.yoy)}`, 'FRED(IMF) 월간 가격, 1년 전 대비.']]),
      { kick: '01 · US DEMAND', h1: '미국 완성차·리튬 기업', body: secTable(S) },
      { kick: '02 · JAPAN', h1: '일본 배터리 경쟁사 반기 실적', body: jpTable(JP) + notes([['CATL·BYD', '중국 기업은 SEC·EDINET 공시 대상이 아니어서 맞춤본에서 홍콩·선전 공시로 보완합니다.'], ['특허 비교', 'KIPRIS 특허 데이터는 2027년 1월 수집을 시작해 이후 호에 추가합니다.']]) },
      { kick: '03 · KOREA EXPORTS', h1: `한국 축전지·전기차 수출`, body: chart('축전지 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36)), `출처: ${TRADE_SRC} HS 8507.`) + chart('전기 승용차 수출 상위 국가 (12개월, 백만 달러)', sbars(ev.topCountries(ev.l12, 6), { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' }), 'HS 870380.') },
      { kick: '04 · MATERIALS', h1: `니켈 <em>${pct(ni.yoy)}</em> · 구리 <em>${pct(cu.yoy)}</em>`, body: chart('니켈 (달러/톤)', lineChart(ni.series)) + chart('구리 (달러/톤)', lineChart(cu.series), '출처: FRED(IMF Primary Commodity Prices).')  },
      custom([['비교 대상', '미국 완성차·일본 2사', '귀사 고객사·경쟁사(K-배터리 3사·CATL·소재사)'], ['수요', '완성차 매출', '+ 미국 EV 판매·IRA 세액공제 대상 차종'], ['소재', '니켈·구리', '+ 리튬·코발트·전구체 수입 단가'], ['특허', '–', 'KIPRIS·미국 특허 출원 추이(2027.1~)']]),
      methodPage([['미국', 'SEC EDGAR', '10-Q 매출'], ['일본', 'EDINET', '반기보고서'], ['한국', TRADE_SRC, 'HS 8507, 870380'], ['원자재', 'FRED', '니켈·구리 월 가격']], [['사업 혼재', '완성차·전자 기업 매출은 배터리 외 사업을 포함합니다.'], ['중국 공백', '중국 기업은 별도 공시 확인이 필요합니다.']], true)] });
}

const CONDS = [[/healthy/i, ''], [/type 2 diabetes|t2dm|diabetes mellitus, type 2/i, '2형 당뇨'], [/obes|overweight/i, '비만'], [/coronary|myocardial/i, '관상동맥질환'], [/hypertension/i, '고혈압'], [/dyslipid|hyperlipid|hypercholest/i, '이상지질혈증'], [/solid tumou?r/i, '진행성 고형암'], [/non-small cell lung|nsclc/i, '비소세포폐암'], [/breast/i, '유방암'], [/gastric|stomach/i, '위암'], [/crohn/i, '크론병'], [/colitis/i, '궤양성 대장염'], [/psoria/i, '건선'], [/rheumatoid/i, '류마티스관절염'], [/macular|retina/i, '황반변성'], [/myasthenia/i, '중증근무력증'], [/graves|thyroid eye/i, '갑상선안병증'], [/mash|nash|steatohep/i, 'MASH(지방간염)'], [/lymphoma/i, '림프종'], [/leukemia/i, '백혈병'], [/myeloma/i, '다발골수종'], [/epilep|seizure/i, '뇌전증'], [/gastroesophageal|gerd|reflux/i, '역류성 식도염']];
const condKo = c => { for (const [re, ko] of CONDS) if (re.test(c)) return ko; return c.replace(/\(.*?\)/g, '').trim().slice(0, 24) || '기타'; };

// P7 바이오 — 국내 vs 글로벌 파이프라인
function bioGlobal() {
  const S = secRows([['LLY', '비만·당뇨'], ['NVO', '비만·당뇨'], ['MRK', '항암(키트루다)'], ['AMGN', '바이오의약품'], ['JNJ', '면역·항암'], ['HALO', '피하주사 플랫폼'], ['TMO', 'CDMO·장비']]);
  const JP = jpRows([['4502', '다케다'], ['4519', '주가이(로슈 계열)'], ['4568', '다이이찌산쿄(ADC)']]);
  const act = st => ['RECRUITING', 'ACTIVE_NOT_RECRUITING', 'NOT_YET_RECRUITING', 'ENROLLING_BY_INVITATION'].includes(st);
  const CT = ['celltrion', 'samsung-bioepis', 'hanmi', 'yuhan', 'daewoong', 'alteogen', 'abl-bio', 'ligachem', 'hanall', 'sk-life-science', 'halozyme'].map(s => J(`data/sectors/ctgov/${s}.json`)).filter(Boolean);
  const cond = {}; for (const d of CT) for (const s of d.studies.filter(s => act(s.status))) for (const c of (s.conditions || []).slice(0, 1)) { const k = condKo(c); if (k) cond[k] = (cond[k] || 0) + 1; }
  const condRows = Object.entries(cond).filter(([c]) => c !== '기타').sort((a, b) => b[1] - a[1]).slice(0, 10);
  const ctRows = CT.map(d => ({ n: d.kr, all: d.studies.filter(s => act(s.status)).length, p3: d.studies.filter(s => act(s.status) && (s.phases || []).includes('PHASE3')).length, lead: d.studies.filter(s => act(s.status) && s.role !== 'collaborator').length })).filter(r => r.all > 0).sort((a, b) => b.all - a.all);
  const k = trade(['3002']), lly = S.find(r => r.t === 'LLY');
  const sources = 'SEC · EDINET · ClinicalTrials.gov · 관세청';
  return meta({ slug: 'bio-global-pipeline', tier: 'paid', sector: '바이오', kick: 'BIO · COMPETITOR', sources,
    title: '국내 바이오 vs 글로벌 제약사 파이프라인·실적', coverTitle: '국내 바이오 vs<br>글로벌 제약사',
    subtitle: '글로벌 제약사 10곳(미국 7·일본 3)의 실적과 국내 바이오 10사 + Halozyme의 진행 중 임상을 같은 틀로 비교했습니다. 기술이전·파트너링 IR 자료의 근거로 쓰도록 만든 업종 공통 샘플입니다.',
    summary: `일라이 릴리 최근 분기 매출은 ${pct(lly?.q.yoy)}이고, 국내 10사 + Halozyme의 진행 중 임상은 ${sum(ctRows.map(r => r.all))}건입니다.`,
    period: '최근 분기·반기 · 진행 중 임상', target: '글로벌 10사 · 국내 10사 · Halozyme',
    kpis: [['릴리 매출', pct(lly?.q.yoy), `${lly?.q.end || ''} 분기`], ['진행 중 임상', `${sum(ctRows.map(r => r.all))}건`, `3상 ${sum(ctRows.map(r => r.p3))}건`], ['최다 적응증', condRows[0]?.[0].slice(0, 20) || '–', `${condRows[0]?.[1] || 0}건`], ['바이오의약품 수출', usdB(k.L12), `12개월 · ${pct(k.yoy12)}`]],
    toc: ['요약', '글로벌 실적', '일본 제약', '임상 파이프라인', '적응증 분포', '맞춤 범위', '작성 기준'],
    hook: { kind: 'bars', title: '글로벌 제약사 분기 매출 증가율', sub: '최근 분기·반기 · 전년 대비', rows: [...S.map(r => [r.t, r.q.yoy]), ...JP.map(r => [r.h.short, r.h.yoy])].filter(r => r[1] != null).sort((a, b) => b[1] - a[1]).slice(0, 8), unit: '%', kpi: [['국내 진행 중 임상', `${sum(ctRows.map(r => r.all))}건`], ['바이오의약품 수출', pct(k.yoy12)]], src: 'SEC · EDINET · ClinicalTrials.gov' },
    pages: [
      summaryPage(`비만약이 끌고 간다 — <em>릴리 ${pct(lly?.q.yoy)}</em>`, '기술이전 상대가 될 글로벌 제약사가 어디서 성장하고 있는지, 국내 바이오의 임상이 어떤 적응증에 몰려 있는지를 한 번에 봅니다.', [
        [`매출 증가 상위: ${[...S].sort((a, b) => b.q.yoy - a.q.yoy).slice(0, 3).map(r => `${r.t} ${pct(r.q.yoy)}`).join(', ')}`, '비만·당뇨(GLP-1) 기업이 성장을 이끕니다.'],
        [`일본: ${JP.map(r => `${e(r.h.short)} ${pct(r.h.yoy)}`).join(', ')}`, '반기 연결 매출. 다이이찌산쿄는 ADC 파트너링의 대표 사례입니다.'],
        [`국내 임상 1위 ${e(ctRows[0].n)} ${ctRows[0].all}건`, ctRows.slice(1, 4).map(r => `${e(r.n)} ${r.all}건`).join(', ') + '.'],
        [`적응증 1위 ${e(condRows[0]?.[0] || '')}`, condRows.slice(1, 4).map(([c, n]) => `${e(c)} ${n}건`).join(', ') + '.'],
        [`Halozyme ${pct(S.find(r => r.t === 'HALO')?.q.yoy)}`, '피하주사(SC) 제형 플랫폼 경쟁사. 알테오젠과 비교 대상입니다.']]),
      { kick: '01 · GLOBAL PHARMA', h1: '미국 상장 제약·바이오 7사', body: secTable(S) },
      { kick: '02 · JAPAN PHARMA', h1: '일본 제약 3사 반기 실적', body: jpTable(JP) },
      { kick: '03 · PIPELINE', h1: `진행 중 임상 <em>${sum(ctRows.map(r => r.all))}건</em>`, body: table(['회사', '진행 중 전체', '자사 주관', '3상'], ctRows.map(r => [e(r.n), r.all, r.lead, r.p3]), { right: [1, 2, 3] }) + '<p class="src">출처: ClinicalTrials.gov(모집 중·진행 중·모집 예정). 전체 = 협력 연구 포함.</p>' },
      { kick: '04 · INDICATIONS', h1: '어떤 질환에 몰려 있나', body: chart('진행 중 임상 적응증 상위 10 (첫 번째 등록 적응증, 건강인 대상 시험 제외, 건)', sbars(condRows, { color: (c, i) => i === 0 ? 'o' : '' })) + chart('바이오의약품 수출 국가 (12개월, 백만 달러)', sbars(k.topCountries(k.l12, 6), { suffix: 'M' }), `출처: ${TRADE_SRC} HS 3002.`) },
      custom([['비교 대상', '글로벌 10사 고정', '귀사 기전·적응증의 경쟁 파이프라인(전 세계)'], ['임상', '국내 10사 집계', '경쟁 약물별 단계·환자 수·완료 예정일 표'], ['거래', '–', '동일 기전 기술이전 계약 규모(SEC 8-K·보도자료)'], ['허가', '–', 'FDA·EMA·식약처 허가·심사 일정']]),
      methodPage([['미국', 'SEC EDGAR', '10-Q 매출'], ['일본', 'EDINET', '반기보고서'], ['임상', 'ClinicalTrials.gov', '스폰서 검색, 진행 상태'], ['수출', TRADE_SRC, 'HS 3002']], [['적응증 분류', '첫 번째 등록 적응증만 셌고, 같은 질환의 다른 표기(T2DM 등)는 합쳤습니다.'], ['NVO 공시', '노보 노디스크는 20-F 제출사라 분기 자료가 제한됩니다.']], true)] });
}

// P8 화장품 — K-뷰티 vs 미국 화장품 국가별 경쟁
function kbeautyVsUs() {
  const k = trade(['3304']), u = J('data/trade/us/exports_3304.json');
  const uy = [...new Set(u.rows.map(r => r.ym))].sort(), ul12 = new Set(uy.slice(-12)), up12 = new Set(uy.slice(-24, -12));
  const ub = set => { const o = {}; for (const r of u.rows.filter(r => set.has(r.ym))) o[r.countryName] = (o[r.countryName] || 0) + r.usd; return o; };
  const U12 = ub(ul12), UP = ub(up12), uTot = sum(Object.values(U12)), uTotP = sum(Object.values(UP));
  const MAP = { CANADA: '캐나다', MEXICO: '멕시코', 'UNITED KINGDOM': '영국', JAPAN: '일본', CHINA: '중국', 'HONG KONG': '홍콩', 'KOREA, SOUTH': '한국', AUSTRALIA: '호주', NETHERLANDS: '네덜란드', FRANCE: '프랑스', GERMANY: '독일', TAIWAN: '대만', SINGAPORE: '싱가포르', 'UNITED ARAB EMIRATES': '아랍에미리트 연합', BRAZIL: '브라질', VIETNAM: '베트남', THAILAND: '태국', MALAYSIA: '말레이시아', PHILIPPINES: '필리핀', INDONESIA: '인도네시아', SPAIN: '스페인', ITALY: '이탈리아', POLAND: '폴란드', 'SAUDI ARABIA': '사우디아라비아', INDIA: '인도', CHILE: '칠레', COLOMBIA: '콜롬비아', ISRAEL: '이스라엘', RUSSIA: '러시아' };
  const K12 = k.byCountry(k.l12), KP = k.byCountry(k.p12);
  const rows = Object.entries(MAP).filter(([en, ko]) => ko !== '한국').map(([en, ko]) => { const kv = K12[ko] || 0, uv = U12[en] || 0; return { ko, kv, uv, share: kv + uv ? kv / (kv + uv) * 100 : 0, kg: growth(kv, KP[ko]), ug: growth(uv, UP[en]) }; }).filter(r => r.kv + r.uv > 50e6).sort((a, b) => (b.kv + b.uv) - (a.kv + a.uv));
  const kWin = rows.filter(r => r.share > 50).length;
  const sources = '관세청 · US Census';
  return meta({ slug: 'kbeauty-vs-us-exports', tier: 'paid', sector: '화장품', kick: 'K-BEAUTY · COMPETITOR', sources,
    title: 'K-뷰티 vs 미국 화장품, 국가별 수출 경쟁', coverTitle: 'K-뷰티 vs 미국<br>국가별 수출 경쟁',
    subtitle: '같은 HS 3304(화장품) 기준으로 한국과 미국의 국가별 수출을 나란히 놓고, 어느 시장에서 한국이 앞서고 어디서 따라잡히는지 정리했습니다.',
    summary: `최근 12개월 한국 화장품 수출은 ${usdB(k.L12)}(${pct(k.yoy12)}), 미국은 ${usdB(uTot)}(${pct(growth(uTot, uTotP))})입니다. 주요 ${rows.length}개 시장 중 ${kWin}곳에서 한국이 미국보다 많이 팔았습니다.`,
    period: `${ymF(uy.at(-12))} – ${ymF(k.lastYm)}`, target: `주요 ${rows.length}개 수입국 · 한·미 화장품 수출`,
    kpis: [['한국 화장품 수출', usdB(k.L12), `12개월 · ${pct(k.yoy12)}`], ['미국 화장품 수출', usdB(uTot), `12개월 · ${pct(growth(uTot, uTotP))}`], ['한국 우위 시장', `${kWin}/${rows.length}곳`, '두 나라 합계 중 한국 50% 초과'], ['한국 최고 점유', rows.sort((a, b) => b.share - a.share)[0]?.ko.replace(' 연합', '') || '–', `${fmt(rows[0]?.share)}%`]],
    toc: ['요약', '시장별 점유', '성장 속도 비교', '한국이 밀리는 곳', '맞춤 범위', '작성 기준'],
    hook: { kind: 'split', title: '한국 vs 미국 화장품, 시장별 점유', sub: '최근 12개월 · 두 나라 수출 합계 중 한국 비중', rows: [...rows].sort((a, b) => (b.kv + b.uv) - (a.kv + a.uv)).slice(0, 8).map(r => [r.ko.replace(' 연합', ''), r.share]), kpi: [['한국 12개월', usdB(k.L12)], ['미국 12개월', usdB(uTot)]], src: '관세청 · US Census' },
    pages: [
      summaryPage(`한국 <em>${usdB(k.L12)}</em> vs 미국 <em>${usdB(uTot)}</em> — 한국 우위 <em>${kWin}/${rows.length}곳</em>`, '미국은 세계 최대 화장품 시장이자 큰 수출국입니다. 제3국 시장에서 한국과 미국 화장품이 얼마나 팔리는지를 같은 HS코드로 비교했습니다.', (() => { const byS = [...rows].sort((a, b) => b.share - a.share); const fast = [...rows].filter(r => r.kg != null).sort((a, b) => b.kg - a.kg); return [
        [`한국 우위 상위: ${byS.slice(0, 3).map(r => `${e(r.ko.replace(' 연합', ''))} ${fmt(r.share)}%`).join(', ')}`, '두 나라 수출 합계 중 한국 비중.'],
        [`미국 우위 상위: ${byS.slice(-3).reverse().map(r => `${e(r.ko)} ${fmt(100 - r.share)}%`).join(', ')}`, '북미·중남미는 지리적 이점으로 미국이 강합니다.'],
        [`한국이 빨리 크는 시장: ${fast.slice(0, 3).map(r => `${e(r.ko.replace(' 연합', ''))} ${pct(r.kg)}`).join(', ')}`, '한국 수출 12개월 전년 대비.'],
        [`성장률: 한국 ${pct(k.yoy12)} vs 미국 ${pct(growth(uTot, uTotP))}`, '전체 수출 12개월 기준.'],
        ['한계', '미국 수출에는 다국적 브랜드의 미국 생산분이 포함되고, 한국 수출에는 OEM·ODM 납품이 포함됩니다.']]; })()),
      { kick: '01 · SHARE BY MARKET', h1: '시장별 한국 점유 (한국 + 미국 = 100)', body: table(['시장', '한국', '미국', '한국 비중'], [...rows].sort((a, b) => (b.kv + b.uv) - (a.kv + a.uv)).map(r => Object.assign([e(r.ko.replace(' 연합', '')), usdM(r.kv), usdM(r.uv), `<b style="color:${r.share > 50 ? '#C8461B' : '#2255FF'}">${fmt(r.share)}%</b>`], { me: r.share > 50 })), { cls: 'small', right: [1, 2, 3] }) + '<p class="src">출처: 관세청(한국, HS 3304), US Census 수출(미국, HS 3304). 최근 12개월, 두 나라 합계 5천만 달러 이상 시장.</p>' },
      { kick: '02 · GROWTH', h1: '성장 속도 비교 — 같은 시장, 다른 속도', body: table(['시장', '한국 전년 대비', '미국 전년 대비', '격차'], [...rows].filter(r => r.kg != null && r.ug != null).sort((a, b) => (b.kg - b.ug) - (a.kg - a.ug)).map(r => [e(r.ko.replace(' 연합', '')), signed(r.kg), signed(r.ug), `${fmt(r.kg - r.ug, 1)}%p`]), { cls: 'small', right: [1, 2, 3] }) },
      { kick: '03 · WHERE KOREA TRAILS', h1: '한국이 밀리는 시장', body: chart('미국 비중이 높은 시장 (한국 비중, %)', sbars([...rows].sort((a, b) => a.share - b.share).slice(0, 8).map(r => [r.ko, r.share, `한국 ${usdM(r.kv)} · 미국 ${usdM(r.uv)}`]), { color: () => 'k', digits: 1, suffix: '%' })) + notes([['진입 기회', '미국 비중이 높지만 한국 성장률이 더 빠른 시장이 다음 공략 후보입니다.'], ['유통 구조', '맞춤본에서는 시장별 주요 유통 채널과 규제(성분·라벨)를 함께 정리합니다.']]) },
      custom([['비교 대상', '한국 vs 미국', '+ 프랑스·일본·중국 화장품 수출(UN Comtrade)'], ['품목', 'HS 3304 전체', '귀사 품목(기초·색조·선케어) HS 6~10단위'], ['시장', `주요 ${rows.length}개국`, '귀사 진출·검토 국가 중심 + 현지 수입 통계'], ['경쟁', '국가 단위', '+ 경쟁 브랜드 상장사 실적·IR 자료 요약']]),
      methodPage([['한국', TRADE_SRC, 'HS 3304, 국가별'], ['미국', 'US Census', 'HS 3304 수출, 국가별(ALL_VAL_MO)']], [['기간 차이', `미국 자료는 ${ymF(uy.at(-1))}, 한국은 ${ymF(k.lastYm)}까지입니다.`], ['재수출', '허브 국가(네덜란드·싱가포르 등)는 재수출 물량이 섞입니다.']], true)] });
}

export const PAID = [semiEquip, powerGlobal, japanShip, defenseGlobal, nuclearSupply, batteryGlobal, bioGlobal, kbeautyVsUs];

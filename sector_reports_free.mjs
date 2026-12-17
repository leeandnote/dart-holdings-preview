import { COUNTRY } from './research_pages.mjs';
// 업종별 무료 리포트 7종. 각 함수는 printDoc 형식 + hook(메인 모션용 핵심 차트)을 돌려준다.
import { nucTed, nucName, J, trade, tw, twIndustry, ind, ted, tedTitle, usasp, secQ, secName, findings, chart, table, notes, signed, methodPage, meta,
  sbars, lineChart, e, fmt, pct, sum, ymF, ymK, usdM, usdB, growth, DISCLAIMER } from './sector_reports.mjs';

const TRADE_SRC = '관세청 품목별 국가별 수출입실적';
const summaryPage = (h1, intro, list) => ({ kick: 'SUMMARY', h1, body: `<p class="body">${intro}</p>${findings(list)}<p class="note" style="margin-top:5mm">${DISCLAIMER}</p>` });

// 1) 반도체 — 대만 월매출로 먼저 읽는 사이클
function semiTaiwan() {
  const TW = ['2330', '2303', '2454', '3711', '2449', '6239', '2360', '6223', '6515', '6510', '3131', '3583', '3680', '7769'].map(c => ({ code: c, ...tw(c) })).filter(x => x.name);
  const ti = twIndustry('半導體業'), tsmc = TW.find(x => x.code === '2330');
  const k = trade(['8542']), x = ind('data/indicators/ecos/kr_xpi_semis.json'), ip = J('data/indicators/kosis/series/kr_ip_semis.json');
  const ipv = (ip?.values || []).filter(v => v.c1 && /반도체/.test(v.c1) && /생산/.test(v.item)).slice(-36).map(v => ({ date: ymF(v.date), value: v.value }));
  const mem = k.byHs(k.l12), memShare = mem['854232'] / k.L12 * 100;
  const rows = [...TW].sort((a, b) => b.yoy - a.yoy);
  const up = TW.filter(t => t.yoy > 0).length;
  const sources = '대만 MOPS · 관세청 · 한국은행 · KOSIS';
  return meta({ slug: 'semi-taiwan-cycle', tier: 'free', sector: '반도체', kick: 'SEMICONDUCTOR TRACKER', sources,
    title: '대만 월매출로 먼저 읽는 반도체 사이클', coverTitle: '대만 월매출로<br>먼저 읽는 반도체',
    subtitle: '대만 상장사는 매달 10일까지 전월 매출을 공시합니다. 분기 실적보다 두 달 빨리 업황을 보여 주는 이 숫자를 한국 반도체 수출·단가와 나란히 놓았습니다.',
    summary: `${ymK(ti.last)} 대만 반도체업 월매출은 전년 대비 ${pct(ti.cur.yoy)}, TSMC는 ${pct(tsmc.yoy)}입니다. 같은 달 한국 집적회로 수출은 ${pct(k.lastYoy)}였습니다.`,
    period: `${ymF(k.yms.at(-36))} – ${ymF(k.lastYm)}`, target: '대만 반도체 14사 · 한국 집적회로 수출',
    kpis: [['대만 반도체업 월매출', pct(ti.cur.yoy), `${ymK(ti.last)} · ${ti.cur.n}개사 합계`], ['TSMC 월매출', pct(tsmc.yoy), `${ymK(tsmc.last)} 전년 대비`], ['한국 집적회로 수출', usdB(k.lastMon), `${ymK(k.lastYm)} · ${pct(k.lastYoy)}`], ['반도체 수출물가', pct(x.yoy), `${x.last?.date} · 원화 기준`]],
    toc: ['한 장 요약', '대만 반도체업 합계', '기업별 온도차', '한국 수출', '단가와 생산', '다음 달 체크', '작성 기준'],
    hook: { kind: 'bars', title: '대만 반도체 14사 월매출 증가율', sub: `${ymK(ti.last)} · 전년 같은 달 대비`, rows: rows.slice(0, 7).map(t => [t.name.replace(/\s*[\u4e00-\u9fff].*$/, ''), t.yoy]), unit: '%', kpi: [['대만 반도체업 합계', pct(ti.cur.yoy)], ['한국 집적회로 수출', pct(k.lastYoy)]], src: '대만 MOPS · 관세청' },
    pages: [
      summaryPage(`대만 반도체업 월매출 <em>${pct(ti.cur.yoy)}</em> — 한국 수출도 <em>${pct(k.lastYoy)}</em>`, '대만 증권거래소(MOPS)에 매달 올라오는 상장사 월매출 가운데 반도체업 합계와 대표 14개사를 골라, 한국 반도체 수출·수출물가·생산지수와 함께 봤습니다.', [
        [`대만 반도체업 ${ymK(ti.last)} 매출 ${pct(ti.cur.yoy)}`, `${ti.cur.n}개 상장사 합계 기준입니다. 1년 전 같은 달보다 크게 늘었습니다.`],
        [`TSMC ${pct(tsmc.yoy)}, 14개사 중 ${up}곳이 증가`, `${/先進製程/.test(tsmc.note || '') ? 'TSMC는 선단 공정 제품 수요 증가를 이유로 들었습니다. ' : ''}가장 빠른 곳은 ${e(rows[0].name.replace(/\s*[\u4e00-\u9fff].*$/, ''))} ${pct(rows[0].yoy)}, 가장 약한 곳은 ${e(rows.at(-1).name.replace(/\s*[\u4e00-\u9fff].*$/, ''))} ${pct(rows.at(-1).yoy)}입니다.`],
        [`한국 집적회로 수출 ${usdB(k.lastMon)} (${pct(k.lastYoy)})`, `최근 12개월 ${usdB(k.L12)}, 직전 12개월 대비 ${pct(k.yoy12)}. 메모리(HS 854232)가 ${fmt(memShare)}%를 차지합니다. 산업통상부 11월 잠정치(반도체 $63.0B, +264.9%)와 방향이 같고, 이 리포트는 HS 8542 집적회로만 세어 금액이 작습니다.`],
        [`수출물가 ${pct(x.yoy)}`, `한국은행 반도체 수출물가지수(원화) ${fmt(x.last?.value, 1)}. 수출액 증가에는 단가와 물량이 함께 작용합니다.`],
        ['대만 숫자가 먼저 나온다', '대만 월매출은 매달 10일 전후, 한국 수출은 다음 달 중순에 확정됩니다. 같은 방향인지 매달 확인합니다.']]),
      { kick: '01 · TAIWAN TOTAL', h1: `대만 반도체업 합계 <em>${pct(ti.cur.yoy)}</em>`, keys: [`${ymK(ti.last)} 합계 ${fmt(ti.cur.rev / 1e9, 2)}조 대만달러(전년 ${fmt(ti.cur.lastYear / 1e9, 2)}조)`, `집계 대상 ${ti.cur.n}개 상장사`, '월별 계절성이 있어 전년 같은 달과 비교'],
        body: chart('대만 반도체업 상장사 월매출 합계 (십억 대만달러, 최근 36개월)', lineChart(ti.series(36).map(v => ({ ...v, value: v.value / 1e3 }))), '출처: 대만 증권거래소 MOPS 산업별 월매출(半導體業). 단위 천 대만달러를 십억으로 환산.') + chart('TSMC 월매출 (십억 대만달러)', lineChart(tsmc.series(36).map(v => ({ ...v, value: v.value / 1e3 }))), '출처: MOPS 개별 기업 월매출 공시.') },
      { kick: '02 · BY COMPANY', h1: `14개사 중 <em>${up}곳</em> 증가 — 1위 ${e(rows[0].name.split(' ')[0])}`, keys: [`가장 빠름: ${rows.slice(0, 3).map(t => `${e(t.name)} ${pct(t.yoy)}`).join(', ')}`, `가장 약함: ${rows.slice(-2).map(t => `${e(t.name)} ${pct(t.yoy)}`).join(', ')}`],
        body: table(['회사', '한국과의 연결', `${ymF(ti.last)} 전년비`, '최근 3개월', '연초 누적'], rows.map(t => [e(t.name), `<span class="note">${e(t.role)}</span>`, signed(t.yoy), signed(t.q3yoy), signed(t.ytdYoy)]), { cls: 'small', right: [2, 3, 4] }) + '<p class="src">출처: 대만 MOPS 월매출 공시. "한국과의 연결"은 리앤노트가 정리한 공급망 관계(고객·경쟁).</p>',
        gloss: [['MOPS', '대만 공개정보관측소. 상장사가 매달 10일까지 전월 매출을 공시'], ['테스트 하우스', '칩 완성 후 성능 검사를 대신해 주는 회사(KYEC 등)']] },
      { kick: '03 · KOREA EXPORTS', h1: `한국 집적회로 수출 12개월 <em>${usdB(k.L12)}</em> (${pct(k.yoy12)})`, keys: k.topCountries(k.l12, 3).map(r => `${e(r[0])} ${usdB(r[1] * 1e6)} · ${r[2]}`),
        body: chart('집적회로 수출 (월, 백만 달러, 최근 36개월)', lineChart(k.monthly(36)), `출처: ${TRADE_SRC} HS 8542. ${ymK(k.lastYm)} 기준.`) + chart('수출 상위 국가 (최근 12개월, 백만 달러)', sbars(k.topCountries(k.l12, 8), { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' })) },
      { kick: '04 · PRICE & OUTPUT', h1: `수출물가 <em>${pct(x.yoy)}</em> — 단가가 수출액을 끌어올렸나`, keys: [`반도체 수출물가지수 ${fmt(x.last?.value, 1)} (${x.last?.date}, 2020=100)`, ipv.length ? `반도체 생산지수 ${fmt(ipv.at(-1).value, 1)} (${ipv.at(-1).date})` : '생산지수 자료 없음'],
        body: chart('반도체 수출물가지수 (원화, 2020=100)', lineChart(x.series), '출처: 한국은행 ECOS 수출물가지수(품목 반도체).') + (ipv.length ? chart('반도체 생산지수 (계절조정, 2020=100)', lineChart(ipv), '출처: KOSIS 광공업생산지수.') : '') },
      { kick: '05 · WATCH', h1: '다음 달에 확인할 것', body: table(['시점', '무엇', '확인할 숫자'], [['매월 10일', '대만 MOPS 월매출', 'TSMC·MediaTek·ASE 전년비, 합계 방향'], ['매월 1일', '산업부 수출 잠정', '반도체 수출 증감'], ['매월 중순', '관세청 확정치', 'HS 8542 국가별·메모리 비중'], ['매월 중순', '한국은행 수출물가', '반도체 단가 방향']]) + notes([['대만 ≠ 한국', '대만은 파운드리·후공정 중심, 한국은 메모리 중심이라 방향이 엇갈릴 수 있습니다.'], ['환율 효과', '대만달러·원화 기준 숫자는 환율 움직임이 섞여 있습니다.']]) },
      methodPage([['대만 월매출', '대만 MOPS', '산업별 합계(半導體業) 및 14개사 개별 공시'], ['한국 수출', TRADE_SRC, 'HS 8542 집적회로, 월별 통관 기준'], ['수출물가', '한국은행 ECOS', '수출물가지수 품목 반도체, 원화'], ['생산', 'KOSIS', '광공업생산지수 반도체, 계절조정']], [['월매출 ≠ 이익', '매출만 보며 수익성은 분기 실적에서 확인해야 합니다.'], ['통관 기준', '수출은 통관일 기준이라 실제 계약 시점과 다릅니다.']])] });
}

// 2) 조선 — 선박 수출·인도 트래커
function shipTracker() {
  const k = trade(['8901', '8905', '8906']), hs = k.byHs(k.l12);
  const grp = { 'LNG·가스선': /^890120|^890130/, '탱커': /^890120/, '컨테이너·화물선': /^890190/, '해양플랜트': /^8905/, '군함·기타': /^8906/ };
  const hsRows = Object.entries(hs).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, v]) => [`HS ${h}`, v / 1e6, `${fmt(v / k.L12 * 100)}%`]);
  const so = J('data/estat/series/jp_ship_orders.json'), jv = (so?.values || []).filter(v => v.tab.startsWith('01010') && v.cat01.startsWith('11:') && v.value !== '-').map(v => ({ ym: v.time.slice(0, 4) + v.time.slice(8, 10), v: +v.value })).sort((a, b) => a.ym.localeCompare(b.ym));
  const jl = jv.slice(-12), jp = jv.slice(-24, -12), jYoy = growth(sum(jl.map(x => x.v)), sum(jp.map(x => x.v)));
  const csbc = tw('2208'), T = ted('ships'), flags = ['마샬군도', '라이베리아', '파나마', '바하마', '몰타'];
  const top = k.topCountries(k.l12, 10), flagShare = sum(flags.map(f => k.share(k.l12, f)));
  const sources = '관세청 · 일본 e-Stat · 대만 MOPS · EU TED';
  return meta({ slug: 'ship-export-tracker', tier: 'free', sector: '조선', kick: 'SHIPBUILDING TRACKER', sources,
    title: '선박 수출·인도 트래커', coverTitle: '선박 수출·인도<br>트래커',
    subtitle: '선박은 인도될 때 수출로 잡힙니다. 관세청 선박 수출로 한국 조선소의 인도 흐름을 보고, 일본 수주 통계와 대만 조선사 월매출로 경쟁국 움직임을 함께 봅니다.',
    summary: `최근 12개월 한국 선박 수출(인도)은 ${usdB(k.L12)}로 직전 12개월 대비 ${pct(k.yoy12)}입니다. 일본 조선 수주(총톤수)는 같은 기간 ${pct(jYoy)}입니다.`,
    period: `${ymF(k.yms.at(-36))} – ${ymF(k.lastYm)}`, target: '한국 선박 수출 · 일본·대만 조선',
    kpis: [['선박 수출 12개월', usdB(k.L12), `직전 12개월 대비 ${pct(k.yoy12)}`], [`${ymK(k.lastYm)} 수출`, usdB(k.lastMon), `전년 같은 달 ${pct(k.lastYoy)}`], ['편의치적국 비중', `${fmt(flagShare)}%`, '마샬군도·라이베리아·파나마 등'], ['일본 수주 (G/T)', pct(jYoy), '최근 12개월 전년 대비']],
    toc: ['한 장 요약', '인도 흐름', '어디로 가나', '선종 구성', '일본·대만 비교', '작성 기준'],
    hook: { kind: 'line', title: '한국 선박 수출(인도) 12개월 누적', sub: `백만 달러 · ${ymF(k.lastYm)}`, series: k.roll12().slice(-36), kpi: [['12개월 누적', usdB(k.L12)], ['전년 대비', pct(k.yoy12)]], src: '관세청 HS 8901·8905·8906' },
    pages: [
      summaryPage(`선박 수출 12개월 <em>${usdB(k.L12)}</em> — 직전 대비 <em>${pct(k.yoy12)}</em>`, '선박은 계약 후 2~3년 뒤 인도되는 시점에 수출 통계에 잡힙니다. 그래서 선박 수출은 과거 수주가 매출로 바뀌는 속도를 보여 줍니다.', [
        [`12개월 ${usdB(k.L12)}, ${ymK(k.lastYm)} ${usdB(k.lastMon)}`, `한 달에 몇 척이 인도되느냐로 월별 금액이 크게 흔들려 12개월 누적으로 봅니다. 월 기준 전년 같은 달 대비 ${pct(k.lastYoy)}입니다.`],
        [`편의치적국이 ${fmt(flagShare)}%`, `${top.slice(0, 3).map(r => `${e(r[0])} ${r[2]}`).join(', ')}. 선박은 실제 선주 국적이 아니라 등록 국가로 잡힙니다.`],
        [`탱커(HS 890120)가 ${hsRows.find(r => /890120/.test(r[0]))?.[2] || '–'}`, `컨테이너선 등 기타 화물선(890190) ${hsRows.find(r => /890190/.test(r[0]))?.[2] || '–'}. HS 6단위로 선종을 가늠합니다.`],
        [`일본 수주 총톤수 ${pct(jYoy)}`, `일본 국토교통성 강선 수주 통계(e-Stat). 공표가 늦어 ${ymK(jv.at(-1).ym)}까지 12개월을 그 전 12개월과 비교했습니다. 대만 CSBC 월매출은 ${ymK(csbc?.last)} ${pct(csbc?.yoy)}.`],
        (() => { const kr = (T?.all || []).filter(n => n.korean && !/cancel|keskeyt|annul/i.test(n.title)); const n0 = kr[0]; return [`유럽 공공 선박 낙찰 ${(T?.big || []).filter(n => !/cancel|keskeyt|annul/i.test(n.title)).length}건${n0 ? ` — 한국 ${kr.length}건` : ''}`, n0 ? `${e(COUNTRY[n0.country] || n0.country)} ${e(n0.buyer || '')} 발주 특수선을 ${/hyundai heavy/i.test(n0.winners?.[0] || '') ? 'HD현대중공업' : e(n0.winners?.[0] || '')}이 수주(€${fmt(n0.eur / 1e6)}M). 유럽 해군·해경·항만 발주를 함께 모니터링합니다.` : '유럽 공공기관(해군·해경·항만)의 선박 낙찰 공고를 함께 모니터링합니다.']; })()]),
      { kick: '01 · DELIVERIES', h1: `12개월 누적 <em>${usdB(k.L12)}</em>`, keys: [`${ymK(k.lastYm)} ${usdB(k.lastMon)} (${pct(k.lastYoy)})`, `연초 누적 ${usdB(k.tot(k.ytd(k.lastYm.slice(0, 4))))}`],
        body: chart('선박 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36)), `출처: ${TRADE_SRC} HS 8901·8905·8906.`) + chart('월별 선박 수출 (백만 달러, 최근 24개월)', lineChart(k.monthly(24))) },
      { kick: '02 · DESTINATION', h1: `편의치적국 <em>${fmt(flagShare)}%</em> — 등록국 기준 상위 10`, keys: ['선주가 그리스·유럽·일본이어도 마샬군도·라이베리아로 등록하는 경우가 많음', '국가별 순위보다 선종과 금액 흐름이 더 중요'],
        body: chart('선박 수출 상위 등록 국가 (최근 12개월, 백만 달러)', sbars(top, { color: c => flags.includes(c) ? '' : 'o', suffix: 'M' }), '주황 = 편의치적국이 아닌 실제 국가 등록. 출처: 관세청.'), gloss: [['편의치적', '세금·규제 때문에 선주 국적과 다른 나라(마샬군도 등)에 배를 등록하는 관행']] },
      { kick: '03 · MIX', h1: '어떤 배가 나갔나 — HS 6단위 구성', body: chart('HS 6단위별 선박 수출 (최근 12개월, 백만 달러)', sbars(hsRows, { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' }), '출처: 관세청. 890110 여객선, 890120 탱커, 890130 냉동선·가스운반선, 890190 기타 화물선(컨테이너선 등), 8905 시추선·해양설비, 8906 군함 등.') + notes([['LNG선 구분 한계', 'HS코드만으로 LNG선과 다른 가스선을 완벽히 나눌 수 없습니다.'], ['인도 시점', '수주 강도는 수출보다 수주 통계로 봐야 합니다.']]) },
      { kick: '04 · JAPAN & TAIWAN', h1: `일본 수주 <em>${pct(jYoy)}</em>, 대만 CSBC <em>${pct(csbc?.yoy)}</em>`, keys: [`일본 강선 수주 ${ymK(jv.at(-1).ym)}까지 12개월 ${fmt(sum(jl.map(x => x.v)) / 1e3)}천 G/T`, `대만 CSBC ${ymK(csbc?.last)} 월매출 전년 대비 ${pct(csbc?.yoy)}`],
        body: chart('일본 강선 수주 총톤수 (월, 천 G/T, 최근 36개월)', lineChart(jv.slice(-36).map(x => ({ date: ymF(x.ym), value: x.v / 1e3 }))), '출처: 일본 국토교통성 조선조사(e-Stat), 국내·수출선 합계.') + (csbc ? chart('대만 CSBC 월매출 (백만 대만달러)', lineChart(csbc.series(24).map(v => ({ ...v, value: v.value * 1e3 / 1e6 }))), '출처: 대만 MOPS.') : '') },
      methodPage([['한국 인도', TRADE_SRC, 'HS 8901·8905·8906 수출, 통관 기준'], ['일본 수주', '일본 e-Stat(국토교통성)', '강선 수주 총톤수, 국내+수출'], ['대만', '대만 MOPS', 'CSBC 월매출'], ['유럽 공공 발주', 'EU TED', 'CPV 34500000 선박 낙찰']], [['수주 ≠ 수출', '수출은 인도 기준이라 수주 흐름은 2~3년 늦게 반영됩니다.'], ['척수 효과', '대형선 몇 척이 월 금액을 좌우합니다.']])] });
}

// 3) 방산 — 폴란드 이후 다음 시장
function defenseExport() {
  const k = trade(['8710', '9301', '9306']), ys = ['2021', '2022', '2023', '2024', '2025'], cur = k.lastYm.slice(0, 4);
  const yr = y => k.tot(k.year(y)), pol = y => k.byCountry(k.year(y))['폴란드'] || 0;
  const top = k.topCountries(k.l12, 10), polShare = k.share(k.l12, '폴란드');
  const ex = Object.entries(k.byCountry(k.l12)).filter(([c]) => c !== '폴란드').sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, v]) => [c, v / 1e6]);
  const gr = k.growers(8, 10e6).filter(r => r[0] !== '폴란드');
  const T = ted('defense', { filter: n => /defen|militar|armour|ammunit|weapon|vehicle|missile|army|armed|munition/i.test(n.title + ' ' + (n.buyer || '')) });
  const U = ['hanwha', 'hyundai-rotem', 'korea-aerospace', 'lig-nex1'].map(usasp).filter(u => u && u.n);
  const hs = k.byHs(k.l12), hsName = { 8710: '전차·장갑차', 9301: '군용 무기', 9306: '탄약·미사일' }, hsg = {}; for (const [h, v] of Object.entries(hs)) hsg[hsName[h.slice(0, 4)]] = (hsg[hsName[h.slice(0, 4)]] || 0) + v;
  const sources = '관세청 · EU TED · USAspending';
  return meta({ slug: 'defense-export-tracker', tier: 'free', sector: '방산', kick: 'DEFENSE TRACKER', sources,
    title: '방산 수출 트래커: 폴란드 이후 다음 시장', coverTitle: '방산 수출 트래커<br>폴란드 이후',
    subtitle: '전차·자주포·탄약 수출을 국가별로 쪼개 폴란드 의존도와 다음 시장 후보를 보고, 유럽 국방 조달과 미국 연방 계약까지 함께 정리했습니다.',
    summary: `최근 12개월 방산 3개 품목 수출은 ${usdB(k.L12)}(${pct(k.yoy12)})이며 폴란드 비중은 ${fmt(polShare)}%입니다.`,
    period: `${ys[0]} – ${ymF(k.lastYm)}`, target: 'HS 8710·9301·9306 · 유럽·미국 국방 조달',
    kpis: [['방산 수출 12개월', usdB(k.L12), `직전 12개월 대비 ${pct(k.yoy12)}`], ['폴란드 비중', `${fmt(polShare)}%`, '최근 12개월'], ['폴란드 외 1위', (ex[0]?.[0] || '–').replace(' 연합', ''), ex[0] ? usdM(ex[0][1] * 1e6) : ''], ['미 연방 계약(한국 4사)', usdM(sum(U.map(u => u.total))), '최근 2년 상위 계약']],
    toc: ['한 장 요약', '연도별 수출', '폴란드 의존도', '다음 시장 후보', '유럽 국방 조달', '미국 연방 계약', '작성 기준'],
    hook: { kind: 'stack', title: '방산 수출, 폴란드와 그 밖의 나라', sub: '연도별 · 백만 달러', rows: [...ys, cur + ' 누적'].map((y, i) => { const set = i < ys.length ? k.year(y) : k.ytd(cur); const t = k.tot(set), p = k.byCountry(set)['폴란드'] || 0; return [y.slice(2), p / 1e6, (t - p) / 1e6]; }), legend: ['폴란드', '그 밖의 나라'], kpi: [['폴란드 비중(12개월)', `${fmt(polShare)}%`], ['12개월 수출', usdB(k.L12)]], src: '관세청 HS 8710·9301·9306' },
    pages: [
      summaryPage(`방산 수출 <em>${usdB(k.L12)}</em> — 폴란드가 <em>${fmt(polShare)}%</em>`, '전차·장갑차(8710), 군용 무기(9301), 탄약·미사일(9306) 세 품목의 수출을 국가별로 모았습니다. 대형 계약은 인도 시점에 몰려 잡혀 월별 변동이 큽니다.', [
        [`12개월 ${usdB(k.L12)}, 직전 대비 ${pct(k.yoy12)}`, `${ymK(k.lastYm)} 한 달은 ${usdB(k.lastMon)}(${pct(k.lastYoy)}).`],
        [`폴란드 ${fmt(polShare)}%`, `2022년 대형 계약 이후 인도가 이어지며 폴란드가 압도적입니다. ${ys.map(y => `${y} ${fmt(pol(y) / Math.max(1, yr(y)) * 100)}%`).join(' → ')}.`],
        [`폴란드 외 상위: ${ex.slice(0, 3).map(r => e(r[0])).join('·')}`, ex.slice(0, 3).map(r => `${e(r[0])} ${usdM(r[1] * 1e6)}`).join(', ') + '.'],
        [`품목: ${Object.entries(hsg).sort((a, b) => b[1] - a[1]).map(([h, v]) => `${h} ${fmt(v / k.L12 * 100)}%`).join(', ')}`, '전차·자주포 인도가 몰리면 8710 비중이 커집니다.'],
        [`유럽 국방 관련 대형 낙찰 ${T?.big.length || 0}건`, `EU TED 공고 중 국방·군 관련 키워드가 있는 €5백만 이상 낙찰을 모았습니다. 한국 기업 낙찰 ${T?.kr.length || 0}건.`]]),
      { kick: '01 · BY YEAR', h1: '연도별 수출 — 2022년 이후 단계가 달라졌다', body: table(['연도', '전체', '폴란드', '폴란드 비중', '그 밖의 나라'], [...ys, cur].map((y, i) => { const set = i < ys.length ? k.year(y) : k.ytd(cur); const t = k.tot(set), p = k.byCountry(set)['폴란드'] || 0; return [i < ys.length ? y : `${y} (${+k.lastYm.slice(4)}월까지)`, usdM(t), usdM(p), `${fmt(p / Math.max(t, 1) * 100)}%`, usdM(t - p)]; }), { right: [1, 2, 3, 4] }) + `<p class="src">출처: ${TRADE_SRC} HS 8710·9301·9306.</p>` + chart('방산 3품목 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-48))) },
      { kick: '02 · DEPENDENCE', h1: `상위 10개국 — 폴란드 <em>${fmt(polShare)}%</em>`, body: chart('방산 수출 상위 국가 (최근 12개월, 백만 달러)', sbars(top, { color: c => c === '폴란드' ? 'o' : '', suffix: 'M' }), '출처: 관세청. 최종 사용국과 통관 국가가 다를 수 있습니다.') },
      { kick: '03 · NEXT MARKETS', h1: '폴란드 밖에서 커지는 나라', keys: gr.slice(0, 3).map(r => `${e(r[0])}: 최근 12개월 ${usdM(r[2])}, 직전 대비 ${pct(r[1])}`),
        body: chart('폴란드 외 수출 상위 (최근 12개월, 백만 달러)', sbars(ex, { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' })) + chart('직전 12개월 대비 증가율 상위 (1천만 달러 이상)', table(['국가', '최근 12개월', '증가율'], gr.map(r => [e(r[0]), usdM(r[2]), signed(r[1])]), { right: [1, 2] })) },
      { kick: '04 · EUROPE PROCUREMENT', h1: `유럽 국방 관련 대형 낙찰 <em>${T?.big.length || 0}건</em>`, body: T ? chart('발주 국가별 금액 (최근 12개월, 백만 유로)', sbars(T.byCountry().slice(0, 8), { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' })) + table(['공고일', '국가', '낙찰사', '금액', '공고'], [...T.big].sort((a, b) => b.eur - a.eur).slice(0, 7).map(n => [n.date.slice(2).replace(/-/g, '.'), e(n.country), e((n.fams[0] || '-').slice(0, 24)), `€${fmt(n.eur / 1e6, 1)}M`, `<span class="note">${e(tedTitle(n))}</span>`]), { cls: 'small', right: [3] }) + '<p class="src">출처: EU TED 낙찰 공고(CPV 35000000 중 국방 키워드). 많은 국방 조달은 안보 예외로 TED에 공고되지 않습니다.</p>' : '<p class="body">데이터 없음</p>' },
      { kick: '05 · US FEDERAL', h1: `미국 연방 계약 — ${U.map(u => e(u.name.split('(')[0])).join('·') || '한국 방산'} <em>${usdM(sum(U.map(u => u.total)))}</em>`, body: table(['그룹', '계약 수', '금액', '주요 발주처'], U.map(u => [e(u.name), fmt(u.n), usdM(u.total), e(u.agencies[0]?.[0] || '')]), { right: [1, 2] }) + table(['수주사', '금액', '발주처', '내용'], U.flatMap(u => u.top.slice(0, 2)).sort((a, b) => b.usd - a.usd).slice(0, 6).map(a => [e(a.recipient.slice(0, 28)), usdM(a.usd), e(a.subAgency || ''), `<span class="note">${e(a.description?.slice(0, 40) || '')}</span>`]), { cls: 'small', right: [1] }) + '<p class="src">출처: USAspending.gov, 최근 2년간 집행이 있었던 계약, 금액 상위. 현대로템·KAI·LIG넥스원은 미 연방 직접 계약이 확인되지 않았습니다.</p>' },
      methodPage([['한국 수출', TRADE_SRC, 'HS 8710 전차·장갑차, 9301 군용 무기, 9306 탄약·미사일'], ['유럽 조달', 'EU TED', 'CPV 35000000 낙찰 중 국방 키워드, €5백만 이상'], ['미국 조달', 'USAspending', '한화·현대로템·KAI·LIG넥스원 관련 계약']], [['통관 국가', '수출 신고 국가가 최종 사용국과 다를 수 있습니다.'], ['미공개 계약', '상당수 국방 계약은 공개 조달 시스템에 나오지 않습니다.']])] });
}

// 4) 원전 — 글로벌 원전 프로젝트 트래커
function nuclearTracker() {
  const k = trade(['8401']), f = trade(['2844']), NT = nucTed(), gen = ind('data/indicators/eia/ELEC.GEN.NUC-US-99.M.json', 36), ura = ind('data/indicators/fred/PURANUSDM.json', 60);
  const P = J('data/sectors/pps/원전.json'), pc = (P?.contracts || []).filter(c => /원자력|원전|핵연료|방사/.test(c.name + c.buyer) && !/원전지구|마이스터고|배수개선/.test(c.name)).filter((c, i, a) => a.findIndex(d => d.name === c.name && d.corp === c.corp) === i);
  const peers = ['CEG', 'VST', 'BWXT', 'CCJ', 'LEU', 'SMR', 'OKLO'].map(t => ({ t, n: secName(t), q: secQ(t) })).filter(x => x.q);
  const yrs = ['2021', '2022', '2023', '2024', '2025'];
  const sources = '관세청 · EU TED · EIA · FRED · SEC · 나라장터';
  return meta({ slug: 'nuclear-project-tracker', tier: 'free', sector: '원전', kick: 'NUCLEAR TRACKER', sources,
    title: '글로벌 원전 프로젝트 트래커', coverTitle: '글로벌 원전<br>프로젝트 트래커',
    subtitle: '한국 원자로·핵연료 수출, 유럽 원전 관련 공공 낙찰, 미국 원전 발전량과 원전 기업 실적, 국내 원전 조달 계약을 한 번에 봅니다.',
    summary: `최근 12개월 원자로·부품 수출은 ${usdM(k.L12)}이며 UAE 비중이 ${fmt(k.share(k.l12, '아랍에미리트 연합'))}%입니다. 우라늄 가격은 1년 전보다 ${pct(ura.yoy)}입니다.`,
    period: `${yrs[0]} – ${ymF(k.lastYm)}`, target: '원자로·핵연료 수출 · 유럽·미국·국내 원전',
    kpis: [['원자로·부품 수출 12개월', usdM(k.L12), `직전 대비 ${pct(k.yoy12)}`], ['UAE 비중', `${fmt(k.share(k.l12, '아랍에미리트 연합'))}%`, '바라카 원전'], ['미국 원전 발전', pct(gen.yoy), `${gen.last?.date} 전년 같은 달 대비`], ['우라늄 가격', pct(ura.yoy), `${ura.last?.date} · FRED`]],
    toc: ['한 장 요약', '한국 원전 수출', '유럽 원전 낙찰', '미국 원전 기업', '국내 원전 조달', '작성 기준'],
    hook: { kind: 'bars', title: '미국 원전 관련 기업 분기 매출 증가율', sub: '최근 분기 · 전년 같은 분기 대비', rows: peers.filter(p => p.q.yoy != null && Math.abs(p.q.yoy) < 90).sort((a, b) => b.q.yoy - a.q.yoy).map(p => [p.t, p.q.yoy]), unit: '%', kpi: [['우라늄 가격', pct(ura.yoy)], ['한국 원자로 수출 12개월', usdM(k.L12)]], src: 'SEC 10-Q · FRED' },
    pages: [
      summaryPage(`원자로 수출 <em>${usdM(k.L12)}</em>, 우라늄 <em>${pct(ura.yoy)}</em>`, '원전은 건설 기간이 길어 수출이 특정 프로젝트(UAE 바라카, 체코 두코바니 등)에 몰립니다. 그래서 수출 통계, 해외 발주, 미국 원전 기업 실적을 함께 봐야 흐름이 보입니다.', [
        [`원자로·부품(HS 8401) 12개월 ${usdM(k.L12)}`, `UAE가 ${fmt(k.share(k.l12, '아랍에미리트 연합'))}%. 연도별: ${yrs.map(y => `${y} ${usdM(k.tot(k.year(y)))}`).join(', ')}.`],
        [`핵연료·방사성 원소(HS 2844) 수출 ${usdM(f.L12)}, 수입 ${usdM(trade(['2844'], { flow: 'imp' }).L12)}`, '농축우라늄 등은 대부분 수입합니다. 수출입 차이가 연료 공급망 의존도를 보여 줍니다.'],
        [NT[0] ? `유럽 원전 본공사: ${nucName(NT[0])} €${fmt(NT[0].eur / 1e9, 2)}B` : '유럽 원전 본공사 낙찰 없음', NT[0] ? `${e(NT[0].buyer)} 발주.${NT[0].korean ? ' 한국수력원자력이 Candu Energy 등과 컨소시엄으로 참여했습니다.' : ''} 최근 12개월 원전 본공사·핵연료 낙찰 ${NT.length}건.` : ''],
        [`미국 원전 기업 ${peers.filter(p => p.q.yoy > 0).length}/${peers.length}곳 매출 증가`, peers.slice(0, 4).map(p => `${p.t} ${pct(p.q.yoy)}`).join(', ') + ' (최근 분기, 전년 대비).'],
        [`국내 나라장터 원전 관련 계약 ${pc.length}건`, '한수원·원자력연구원 등의 공사·용역·물품 계약을 키워드로 모았습니다.']]),
      { kick: '01 · KOREA EXPORTS', h1: `원자로·부품 수출 — UAE <em>${fmt(k.share(k.l12, '아랍에미리트 연합'))}%</em>`, body: table(['연도', '원자로·부품(8401)', '핵연료·방사성(2844) 수출', '2844 수입'], yrs.concat(k.lastYm.slice(0, 4)).map((y, i) => { const s = i < yrs.length ? 'year' : 'ytd'; return [i < yrs.length ? y : `${y} 누적`, usdM(k.tot(k[s](y))), usdM(f.tot(f[s](y))), usdM(trade(['2844'], { flow: 'imp' }).tot(f[s](y)))]; }), { right: [1, 2, 3] }) + chart('원자로·부품 수출 국가 (최근 12개월, 백만 달러)', sbars(k.topCountries(k.l12, 6).filter(r => r[1] >= k.L12 / 1e6 * 0.005), { color: (c, i) => i === 0 ? 'o' : '', digits: 1, suffix: 'M' }), `출처: ${TRADE_SRC}.`) },
      { kick: '02 · EUROPE', h1: `유럽 원전 본공사 낙찰 <em>${NT.length}건</em>`, body: (NT.length ? table(['공고일', '국가', '발주처', '낙찰(컨소시엄)', '금액'], NT.slice(0, 6).map(n => [n.date.slice(2).replace(/-/g, '.'), e(n.country), e((n.buyer || '').slice(0, 20)), `<span class="note">${e(n.winners.join(', ').replace(/^ASOCIERE:\s*/i, '').slice(0, 90))}</span>`, n.eur ? `€${fmt(n.eur / 1e6)}M` : '–']), { cls: 'small', right: [4] }) : '<p class="body">최근 12개월 원전 본공사 낙찰이 없습니다.</p>') + (NT.some(n => n.korean) ? `<div class="keys"><li>한국수력원자력이 루마니아 체르나보다 1호기 수명연장 사업에 Candu Energy(캐나다)·Ansaldo Nucleare(이탈리아)와 컨소시엄으로 참여했습니다.</li><li>유럽 원전 발주는 건수가 적고 한 건이 수조 원 규모라, 프로젝트 단위로 추적합니다.</li></div>` : '') + '<p class="src">출처: EU TED 낙찰 공고. 원전 건설(CPV 45251110)·핵연료 공고와 원전 이름이 들어간 공고만 집계했고, 가스발전·보일러·의료용 동위원소는 제외했습니다.</p>' },
      { kick: '03 · US', h1: `미국 원전 발전 <em>${pct(gen.yoy)}</em> · 기업 실적`, body: chart('미국 원전 발전량 (월, 천 MWh)', lineChart(gen.series), '출처: EIA.') + table(['기업', '최근 분기', '매출', '전년 대비'], peers.map(p => [`${p.t} <span class="note">${e(p.n.slice(0, 26))}</span>`, p.q.end, usdM(p.q.val), signed(p.q.yoy)]), { cls: 'small', right: [2, 3] }) + '<p class="src">출처: SEC 10-Q XBRL. CEG·VST 원전 운영, BWXT 원자로 부품, LEU 농축, SMR·OKLO 소형모듈원전.</p>' },
      { kick: '04 · KOREA PROCUREMENT', h1: `국내 원전 관련 조달 계약 <em>${pc.length}건</em>`, body: table(['계약일', '계약명', '발주처', '계약사', '금액'], [...pc].sort((a, b) => b.amount - a.amount).slice(0, 12).map(c => [c.date.slice(2).replace(/-/g, '.'), e(c.name.slice(0, 32)), e(c.buyer.slice(0, 16)), e((c.corps?.[0] || '').slice(0, 14)), `${fmt(c.amount / 1e8, 1)}억`]), { cls: 'small', right: [4] }) + `<p class="src">출처: 조달청 나라장터 계약정보(계약명에 원자력·원전 키워드). 수집 ${e(P?.scannedTo || '')}까지.</p>` + chart('우라늄 국제가격 (달러/파운드, 최근 60개월)', lineChart(ura.series), '출처: FRED(IMF Primary Commodity Prices).') },
      methodPage([['한국 수출', TRADE_SRC, 'HS 8401, 2844'], ['유럽', 'EU TED', '원전 건설(CPV 45251110)·원전 이름 포함 낙찰'], ['미국', 'EIA · SEC · FRED', '원전 발전량, 10-Q 매출, 우라늄 가격'], ['국내', '조달청 나라장터', '원전 키워드 계약']], [['프로젝트 집중', '수출이 소수 프로젝트에 몰려 연도별 변동이 큽니다.'], ['키워드 한계', '조달 계약은 키워드 기준이라 일부 누락·오분류가 있습니다.']])] });
}

// 5) 2차전지 — 배터리 수출, 미국 비중
function batteryExport() {
  const k = trade(['8507']), li = trade(['282520', '283691'], { flow: 'imp' }), x = ind('data/indicators/ecos/kr_xpi_battery.json'), ni = ind('data/indicators/fred/PNICKUSDM.json', 60);
  const us = k.share(k.l12, '미국'), usP = k.share(k.p12, '미국'), lion = k.byHs(k.l12)['850760'] || 0;
  const usM = k.yms.slice(-24).map(m => ({ date: ymF(m), value: (k.rows.filter(r => r.ym === m && r.countryName === '미국').reduce((s, r) => s + r.expUsd, 0)) / 1e6 }));
  const sources = '관세청 · 한국은행 · FRED';
  return meta({ slug: 'battery-export-us', tier: 'free', sector: '2차전지', kick: 'BATTERY TRACKER', sources,
    title: `배터리 수출, 미국 비중 ${fmt(us)}%의 의미`, coverTitle: `배터리 수출<br>미국 비중 ${fmt(us)}%`,
    subtitle: '한국 축전지 수출의 국가별 흐름과 단가, 니켈 가격, 리튬 원료 수입처를 함께 보고 미국 현지 생산 전환이 수출에 어떻게 나타나는지 정리했습니다.',
    summary: `최근 12개월 축전지 수출은 ${usdB(k.L12)}(${pct(k.yoy12)})이며 미국 비중은 ${fmt(us)}%(1년 전 ${fmt(usP)}%)입니다.`,
    period: `${ymF(k.yms.at(-36))} – ${ymF(k.lastYm)}`, target: 'HS 8507 축전지 · 리튬 원료 수입',
    kpis: [['축전지 수출 12개월', usdB(k.L12), `직전 대비 ${pct(k.yoy12)}`], ['미국 비중', `${fmt(us)}%`, `1년 전 ${fmt(usP)}%`], ['수출물가(원화)', pct(x.yoy), `${x.last?.date}`], ['리튬 원료 수입 12개월', usdB(li.L12), `직전 대비 ${pct(li.yoy12)}`]],
    toc: ['한 장 요약', '수출 흐름', '국가별', '단가와 원료', '리튬 수입처', '작성 기준'],
    hook: { kind: 'line', title: '미국행 축전지 수출', sub: '월 · 백만 달러', series: usM, kpi: [['미국 비중', `${fmt(us)}%`], ['12개월 수출', usdB(k.L12)]], src: '관세청 HS 8507' },
    pages: [
      summaryPage(`축전지 수출 <em>${usdB(k.L12)}</em>, 미국이 <em>${fmt(us)}%</em>`, '축전지(HS 8507)에는 전기차용 셀·팩과 ESS용 배터리가 함께 들어 있습니다. 한국 배터리 3사가 미국 현지 공장을 늘리면서 수출 구성도 바뀌고 있습니다.', [
        [`12개월 ${usdB(k.L12)} (${pct(k.yoy12)})`, `${ymK(k.lastYm)} ${usdB(k.lastMon)}, 전년 같은 달 대비 ${pct(k.lastYoy)}.`],
        [`미국 ${fmt(us)}% (1년 전 ${fmt(usP)}%)`, k.topCountries(k.l12, 4).map(r => `${e(r[0])} ${r[2]}`).join(', ') + '.'],
        [`리튬이온(850760)이 ${fmt(lion / k.L12 * 100)}%`, '나머지는 납축전지·니켈수소 등입니다.'],
        [`수출물가 ${pct(x.yoy)}, 니켈 ${pct(ni.yoy)}`, '원료 가격이 내리면 판가 연동으로 셀 가격도 따라 내려갑니다.'],
        [`리튬 원료 수입 ${usdB(li.L12)}`, li.topCountries(li.l12, 3).map(r => `${e(r[0])} ${r[2]}`).join(', ') + '. 수산화리튬·탄산리튬 합계.']]),
      { kick: '01 · TREND', h1: `12개월 누적 <em>${usdB(k.L12)}</em>`, body: chart('축전지 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36)), `출처: ${TRADE_SRC} HS 8507.`) + chart('미국행 축전지 수출 (월, 백만 달러)', lineChart(usM)) },
      { kick: '02 · BY COUNTRY', h1: `미국 <em>${fmt(us)}%</em> — 상위 10개국`, body: chart('축전지 수출 상위 국가 (최근 12개월, 백만 달러)', sbars(k.topCountries(k.l12, 10), { color: c => c === '미국' ? 'o' : '', suffix: 'M' })) + chart('직전 12개월 대비 증가율 상위', table(['국가', '최근 12개월', '증가율'], k.growers(8, 20e6).map(r => [e(r[0]), usdM(r[2]), signed(r[1])]), { right: [1, 2] })) },
      { kick: '03 · PRICE', h1: `수출물가 <em>${pct(x.yoy)}</em> · 니켈 <em>${pct(ni.yoy)}</em>`, body: chart('2차전지 수출물가지수 (원화, 2020=100)', lineChart(x.series), '출처: 한국은행 ECOS.') + chart('니켈 국제가격 (달러/톤, 최근 60개월)', lineChart(ni.series), '출처: FRED(IMF).') },
      { kick: '04 · LITHIUM', h1: `리튬 원료 수입 <em>${usdB(li.L12)}</em>`, keys: [`kg당 평균 수입단가 $${fmt(li.L12 / Math.max(1, li.kgOf(li.l12)), 1)} (최근 12개월)`, `직전 12개월 $${fmt(li.P12 / Math.max(1, li.kgOf(li.p12)), 1)}/kg`], body: chart('리튬 원료 수입처 (최근 12개월, 백만 달러)', sbars(li.topCountries(li.l12, 6), { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' }), '출처: 관세청 HS 282520 수산화리튬, 283691 탄산리튬 수입.') + chart('리튬 원료 수입 12개월 누적 (백만 달러)', lineChart(li.roll12().slice(-36))) },
      methodPage([['수출', TRADE_SRC, 'HS 8507 축전지(850760 리튬이온 포함)'], ['원료 수입', TRADE_SRC, 'HS 282520, 283691'], ['단가', '한국은행 ECOS · FRED', '2차전지 수출물가, 니켈 가격']], [['현지 생산', '미국 공장 생산분은 한국 수출에 잡히지 않습니다.'], ['품목 혼재', 'HS 8507에는 EV·ESS·소형전지가 섞여 있습니다.']])] });
}

// 6) 바이오 — 허가·임상 트래커
function bioTracker() {
  const MF = ['셀트리온', '삼성바이오에피스', '한미약품', '유한양행', '대웅제약', '종근당', '녹십자', '에스케이바이오팜', '휴젤', '삼성바이오로직스'].map(n => ({ n, d: J(`data/sectors/mfds/${n}.json`) })).filter(x => x.d);
  const yr = new Date().getFullYear(), y = String(yr), py = String(yr - 1);
  const mrows = MF.map(x => [x.n, x.d.byYear?.[y] || 0, x.d.byYear?.[py] || 0]).filter(r => r[1] + r[2] > 0).sort((a, b) => b[1] - a[1]);
  const recent = MF.flatMap(x => x.d.items.filter(i => i.date >= `${y}0101` && i.permit === '허가').map(i => ({ ...i, co: x.n }))).sort((a, b) => b.date.localeCompare(a.date));
  const CT = ['celltrion', 'samsung-bioepis', 'hanmi', 'yuhan', 'daewoong', 'alteogen', 'abl-bio', 'ligachem', 'hanall', 'sk-life-science'].map(s => ({ s, d: J(`data/sectors/ctgov/${s}.json`) })).filter(x => x.d);
  const act = st => ['RECRUITING', 'ACTIVE_NOT_RECRUITING', 'NOT_YET_RECRUITING', 'ENROLLING_BY_INVITATION'].includes(st);
  const ph = (d, p) => d.studies.filter(s => act(s.status) && s.role !== 'collaborator' && (s.phases || []).includes(p)).length;
  const ct = CT.map(x => ({ n: x.d.kr, p1: ph(x.d, 'PHASE1'), p2: ph(x.d, 'PHASE2'), p3: ph(x.d, 'PHASE3'), all: x.d.studies.filter(s => act(s.status) && s.role !== 'collaborator').length })).filter(c => c.all > 0).sort((a, b) => b.all - a.all);
  const FD = ['celltrion', 'samsung-bioepis', 'hanmi', 'yuhan', 'sk-life', 'hugel'].map(s => J(`data/sectors/openfda/${s}.json`)).filter(Boolean);
  const fda = FD.flatMap(d => d.applications.map(a => ({ co: d.kr, app: a.application, prod: a.products.join(', '), ing: a.ingredients.join(', '), orig: [...a.submissions].filter(s => s.type === 'ORIG').map(s => s.date).sort()[0] }))).filter(a => a.orig).sort((a, b) => b.orig.localeCompare(a.orig));
  const k = trade(['3002']);
  const sources = '식약처 · ClinicalTrials.gov · openFDA · 관세청';
  return meta({ slug: 'bio-approval-tracker', tier: 'free', sector: '바이오', kick: 'BIO TRACKER', sources,
    title: '국내 제약·바이오 허가·임상 트래커', coverTitle: '국내 제약·바이오<br>허가·임상 트래커',
    subtitle: '식약처 품목 허가, 진행 중인 임상(ClinicalTrials.gov), 미국 FDA 허가, 바이오의약품 수출을 주요 10여 개사 기준으로 한 번에 정리했습니다.',
    summary: `${y}년 주요 10사 식약처 허가는 ${sum(mrows.map(r => r[1]))}건, 진행 중 임상(자사 주도)은 ${sum(ct.map(c => c.all))}건입니다. 바이오의약품 수출은 최근 12개월 ${usdB(k.L12)}(${pct(k.yoy12)})입니다.`,
    period: `${py}.01 – ${ymF(k.lastYm)}`, target: '국내 제약·바이오 주요 10여 개사',
    kpis: [[`${y}년 식약처 허가`, `${sum(mrows.map(r => r[1]))}건`, `${py}년 ${sum(mrows.map(r => r[2]))}건 · 10개사`], ['진행 중 임상', `${sum(ct.map(c => c.all))}건`, `3상 ${sum(ct.map(c => c.p3))}건`], ['미국 FDA 허가 품목', `${fda.length}건`, '6개사 누적'], ['바이오의약품 수출', usdB(k.L12), `12개월 · ${pct(k.yoy12)}`]],
    toc: ['한 장 요약', '식약처 허가', '임상 파이프라인', '미국 FDA', '바이오의약품 수출', '작성 기준'],
    hook: { kind: 'stack', title: '국내 바이오 10사 진행 중 임상', sub: 'ClinicalTrials.gov · 자사 주도 · 1/2/3상', rows: ct.slice(0, 7).map(c => [c.n, c.p1, c.p2, c.p3]), legend: ['1상', '2상', '3상'], kpi: [['진행 중 임상', `${sum(ct.map(c => c.all))}건`], ['바이오의약품 수출', pct(k.yoy12)]], src: 'ClinicalTrials.gov · 관세청' },
    pages: [
      summaryPage(`${y}년 허가 <em>${sum(mrows.map(r => r[1]))}건</em>, 진행 중 임상 <em>${sum(ct.map(c => c.all))}건</em>`, '신약 개발 회사의 가치는 허가와 임상 단계로 바뀝니다. 공개 데이터베이스 세 곳(식약처, ClinicalTrials.gov, openFDA)을 매일 확인해 회사별로 정리했습니다.', [
        [`식약처 허가 1위 ${e(mrows[0][0])} ${mrows[0][1]}건`, mrows.slice(0, 4).map(r => `${e(r[0])} ${r[1]}건`).join(', ') + ` (${y}년, 계열사 포함 검색 기준).`],
        [`진행 중 임상 1위 ${e(ct[0].n)} ${ct[0].all}건`, ct.slice(0, 4).map(c => `${e(c.n)} ${c.all}건(3상 ${c.p3})`).join(', ') + '.'],
        [`최근 FDA 신규 허가: ${e(fda[0]?.prod || '-')} (${e(fda[0]?.co || '')})`, `${fda[0]?.orig?.slice(0, 4)}.${fda[0]?.orig?.slice(4, 6)} 최초 허가. 바이오시밀러가 대부분입니다.`],
        [`바이오의약품 수출 12개월 ${usdB(k.L12)}`, k.topCountries(k.l12, 3).map(r => `${e(r[0])} ${r[2]}`).join(', ') + '.'],
        ['다음 확인', '임상 단계 변경, 신규 3상 등록, 식약처·FDA 허가는 공시 전에 데이터베이스에 먼저 나오는 경우가 있습니다.']]),
      { kick: '01 · MFDS', h1: `식약처 허가 — ${y}년 <em>${sum(mrows.map(r => r[1]))}건</em>`, body: table(['회사', `${y}년`, `${py}년`], mrows.map(r => [e(r[0]), `${r[1]}건`, `${r[2]}건`]), { right: [1, 2] }) + table(['허가일', '회사', '제품', '분류'], recent.slice(0, 8).map(i => [`${i.date.slice(2, 4)}.${i.date.slice(4, 6)}.${i.date.slice(6)}`, e(i.co), e(i.name.slice(0, 34)), `<span class="note">${e((i.type || '').replace(/\[\d+\]/, '').slice(0, 14))}</span>`]), { cls: 'small' }) + '<p class="src">출처: 식품의약품안전처 의약품 제품 허가정보. 회사명 검색 기준이라 계열사가 포함됩니다.</p>' },
      { kick: '02 · PIPELINE', h1: `진행 중 임상 — 3상 <em>${sum(ct.map(c => c.p3))}건</em>`, body: table(['회사', '전체', '1상', '2상', '3상'], ct.map(c => [e(c.n), c.all, c.p1, c.p2, c.p3]), { right: [1, 2, 3, 4] }) + '<p class="src">출처: ClinicalTrials.gov. 모집 중·진행 중·모집 예정 상태, 자사가 주관(lead)인 임상만. 1/2상 동시 등록은 양쪽에 셉니다.</p>', gloss: [['3상', '허가 직전 대규모 임상. 통과 시 허가 신청'], ['자사 주관', '회사가 스폰서로 등록한 임상. 병원 주도 연구는 제외']] },
      { kick: '03 · US FDA', h1: `미국 FDA 허가 품목 <em>${fda.length}건</em>`, body: table(['최초 허가', '회사', '제품', '성분', '번호'], fda.slice(0, 14).map(a => [`${a.orig.slice(0, 4)}.${a.orig.slice(4, 6)}`, e(a.co), e(a.prod.slice(0, 22)), `<span class="note">${e(a.ing.slice(0, 28))}</span>`, e(a.app)]), { cls: 'small' }) + '<p class="src">출처: openFDA Drugs@FDA. BLA = 바이오의약품 허가, NDA = 합성의약품 허가.</p>' },
      { kick: '04 · EXPORTS', h1: `바이오의약품 수출 <em>${usdB(k.L12)}</em> (${pct(k.yoy12)})`, body: chart('바이오의약품 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36)), `출처: ${TRADE_SRC} HS 3002(항체·백신 등).`) + chart('수출 상위 국가 (최근 12개월, 백만 달러)', sbars(k.topCountries(k.l12, 8), { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' })) },
      methodPage([['국내 허가', '식약처 의약품 제품 허가정보', '회사명 검색, 허가 상태'], ['임상', 'ClinicalTrials.gov', '스폰서 검색, 진행 상태'], ['미국 허가', 'openFDA', 'Drugs@FDA 신청·보완 이력'], ['수출', TRADE_SRC, 'HS 3002']], [['검색 기준', '회사명 검색이라 기술이전 후 파트너 명의 임상은 빠질 수 있습니다.'], ['허가 ≠ 매출', '허가 품목 수는 매출 규모와 비례하지 않습니다.']])] });
}

// 7) 화장품 — K-뷰티 국가별 수출 지도
function kbeautyMap() {
  const k = trade(['3304']), x = ind('data/indicators/ecos/kr_xpi_cosmetics.json');
  const HS = { 330410: '입술 화장품', 330420: '눈 화장품', 330430: '매니큐어', 330491: '파우더', 330499: '기초·기타(스킨케어 등)' };
  const hs = Object.entries(k.byHs(k.l12)).map(([h, v]) => [HS[h] || h, v / 1e6, `${fmt(v / k.L12 * 100)}%`]).sort((a, b) => b[1] - a[1]);
  const gr = k.growers(10, 20e6), top = k.topCountries(k.l12, 15);
  const usd_kg = (k.L12 / Math.max(1, k.kgOf(k.l12))), usd_kgP = (k.P12 / Math.max(1, k.kgOf(k.p12)));
  const REG = { 미국: '북미', 캐나다: '북미', 중국: '중화권', 홍콩: '중화권', 대만: '중화권', 일본: '일본', 베트남: '동남아', 태국: '동남아', 싱가포르: '동남아', 말레이시아: '동남아', 인도네시아: '동남아', 필리핀: '동남아', 러시아: 'CIS', 카자흐스탄: 'CIS', 키르기스스탄: 'CIS', 영국: '유럽', 프랑스: '유럽', 독일: '유럽', 네덜란드: '유럽', 폴란드: '유럽', 스페인: '유럽', 이탈리아: '유럽', '아랍에미리트 연합': '중동', 사우디아라비아: '중동', 호주: '오세아니아' };
  const reg = {}; for (const [c, v] of Object.entries(k.byCountry(k.l12))) reg[REG[c] || '기타'] = (reg[REG[c] || '기타'] || 0) + v;
  const regP = {}; for (const [c, v] of Object.entries(k.byCountry(k.p12))) regP[REG[c] || '기타'] = (regP[REG[c] || '기타'] || 0) + v;
  const regRows = Object.entries(reg).sort((a, b) => b[1] - a[1]).map(([r, v]) => [r, v / 1e6, `${fmt(v / k.L12 * 100)}% · ${pct(growth(v, regP[r]))}`]);
  const sources = '관세청 · 한국은행';
  return meta({ slug: 'kbeauty-export-map', tier: 'free', sector: '화장품', kick: 'K-BEAUTY TRACKER', sources,
    title: 'K-뷰티 국가별 수출 지도', coverTitle: 'K-뷰티<br>국가별 수출 지도',
    subtitle: '화장품 수출을 국가·권역·품목으로 나눠 어디서 커지고 있는지, kg당 단가는 어떻게 움직이는지 매달 같은 틀로 정리합니다.',
    summary: `최근 12개월 화장품 수출은 ${usdB(k.L12)}(${pct(k.yoy12)})이며 1위는 ${top[0][0]}(${top[0][2]})입니다. 가장 빨리 큰 나라는 ${gr[0]?.[0]}(${pct(gr[0]?.[1])})입니다.`,
    period: `${ymF(k.yms.at(-36))} – ${ymF(k.lastYm)}`, target: 'HS 3304 화장품 · 180여 개국',
    kpis: [['화장품 수출 12개월', usdB(k.L12), `직전 대비 ${pct(k.yoy12)}`], [`1위 ${top[0][0]}`, top[0][2], usdM(top[0][1] * 1e6)], ['가장 빠른 성장', gr[0]?.[0] || '–', pct(gr[0]?.[1])], ['kg당 수출단가', `$${fmt(usd_kg, 1)}`, `1년 전 $${fmt(usd_kgP, 1)}`]],
    toc: ['한 장 요약', '권역별 지도', '국가 상위 15', '빨리 크는 나라', '품목과 단가', '작성 기준'],
    hook: { kind: 'bars', title: 'K-뷰티, 가장 빨리 크는 나라', sub: '최근 12개월 화장품 수출 · 직전 12개월 대비', rows: gr.slice(0, 7).map(r => [r[0].replace(' 연합', ''), r[1]]), unit: '%', kpi: [['12개월 수출', usdB(k.L12)], ['전년 대비', pct(k.yoy12)]], src: '관세청 HS 3304' },
    pages: [
      summaryPage(`화장품 수출 <em>${usdB(k.L12)}</em> — 1위 <em>${e(top[0][0])}</em>`, '관세청 품목별·국가별 수출입 실적에서 화장품(HS 3304)만 뽑아 국가·권역·품목별로 다시 묶었습니다.', [
        [`12개월 ${usdB(k.L12)} (${pct(k.yoy12)})`, `${ymK(k.lastYm)} ${usdB(k.lastMon)}, 전년 같은 달 대비 ${pct(k.lastYoy)}.`],
        [`상위 3개국 ${top.slice(0, 3).map(r => e(r[0])).join('·')}`, top.slice(0, 3).map(r => `${e(r[0])} ${r[2]}`).join(', ') + '.'],
        [`권역 1위 ${regRows[0][0]} ${regRows[0][2]}`, regRows.slice(1, 4).map(r => `${r[0]} ${r[2]}`).join(', ') + '.'],
        [`빨리 크는 나라: ${gr.slice(0, 3).map(r => e(r[0])).join('·')}`, gr.slice(0, 3).map(r => `${e(r[0])} ${pct(r[1])}(${usdM(r[2])})`).join(', ') + '. 12개월 2천만 달러 이상 국가 중.'],
        [`kg당 $${fmt(usd_kg, 1)} (1년 전 $${fmt(usd_kgP, 1)})`, `수출물가지수(원화)는 ${pct(x.yoy)}. 단가와 물량을 나눠 봅니다.`]]),
      { kick: '01 · BY REGION', h1: `권역별 — <em>${regRows[0][0]}</em>${/[가-힣]/.test(regRows[0][0].slice(-1)) && (regRows[0][0].slice(-1).charCodeAt(0) - 0xac00) % 28 ? '이' : '가'} 가장 크다`, body: chart('권역별 화장품 수출 (최근 12개월, 백만 달러 · 비중 · 전년 대비)', sbars(regRows, { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' }), '권역은 리앤노트 분류(중화권 = 중국·홍콩·대만, CIS = 러시아·중앙아시아). 출처: 관세청.') + chart('화장품 수출 12개월 누적 (백만 달러)', lineChart(k.roll12().slice(-36))) },
      { kick: '02 · TOP 15', h1: '국가 상위 15', body: chart('국가별 화장품 수출 (최근 12개월, 백만 달러)', sbars(top, { color: (c, i) => i < 3 ? 'o' : '', suffix: 'M' })) },
      { kick: '03 · GROWERS', h1: `빨리 크는 나라 — 1위 <em>${e(gr[0]?.[0] || '')}</em>`, body: table(['국가', '최근 12개월', '직전 12개월 대비'], gr.map(r => [e(r[0]), usdM(r[2]), signed(r[1])]), { right: [1, 2] }) + '<p class="src">최근 12개월 2천만 달러 이상 국가 중 증가율 순. 출처: 관세청.</p>' + notes([['네덜란드', '로테르담을 거치는 유럽 재수출 거점 효과가 큽니다. 관세청 1~9월 누계 보도치(+292.6%)와 같은 흐름입니다.'], ['작은 시장 착시', '규모가 작은 나라는 몇 건의 대형 선적으로 증가율이 크게 나옵니다.'], ['우회 수출', '일부는 제3국을 거쳐 최종 소비국으로 가므로 국가별 비중은 근사치입니다.']]) },
      { kick: '04 · MIX & PRICE', h1: `기초·스킨케어 중심 — kg당 <em>$${fmt(usd_kg, 1)}</em>`, body: chart('품목별 화장품 수출 (최근 12개월, 백만 달러)', sbars(hs, { color: (c, i) => i === 0 ? 'o' : '', suffix: 'M' }), '출처: 관세청 HS 6단위.') + chart('화장품 수출물가지수 (원화, 2020=100)', lineChart(x.series), '출처: 한국은행 ECOS.') },
      methodPage([['수출', TRADE_SRC, 'HS 3304, 6단위·국가별'], ['단가', '관세청 · 한국은행', 'kg당 수출액, 수출물가지수(원화)']], [['HS 3304 범위', '샴푸(3305)·향수(3303)·비누(3401)는 빠져 있습니다.'], ['통관 기준', '면세점·역직구 등 일부 채널은 통관 기준에 다르게 잡힙니다.']])] });
}

export const FREE = [semiTaiwan, shipTracker, defenseExport, nuclearTracker, batteryExport, bioTracker, kbeautyMap];

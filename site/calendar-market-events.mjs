import { koreanTime } from './calendar-macro.mjs';

export const marketSources = {
  obesity: ['ObesityWeek · 공식 주요 일정', 'https://obesityweek.org/key-dates/'],
  apec: ['중국 국무원 · APEC 정상회의 일정', 'https://english.www.gov.cn/news/202512/12/content_WS693c1432c6d00ca5f9a080e6.html'],
  gstar: ['지스타 · 공식 행사 안내', 'https://www.gstar.or.kr/part/gstar_part_info.do'],
  exam: ['교육부 · 2027학년도 수능 시행일', 'https://www.moe.go.kr/boardCnts/viewRenew.do?boardID=294&boardSeq=100526&lev=0&m=020402&opType=N&s=moe&statusYN=W'],
  sitc: ['SITC · 2026 연례 학회 공식 안내', 'https://www.sitcancer.org/2026/home'],
  samsung: ['삼성전자 IR · 실적 발표', 'https://www.samsung.com/global/ir/'],
  hynix: ['SK하이닉스 · 실적 설명회 공시 (SEC)', 'https://www.sec.gov/Archives/edgar/data/2120882/000119312526420934/d413172d6k.htm'],
  microsoft: ['Microsoft IR · 실적 일정', 'https://www.microsoft.com/en-us/investor/default'],
  meta: ['Meta IR · 실적 일정', 'https://investor.atmeta.com/home/default.aspx'],
  tesla: ['Tesla IR · 3분기 실적 설명회 안내', 'https://ir.tesla.com/press-release/tesla-third-quarter-2026-production-deliveries-and-deployments'],
  amazon: ['Amazon · 3분기 실적 설명회 안내', 'https://press.aboutamazon.com/2026/10/amazon-com-to-webcast-third-quarter-2026-financial-results-conference-call'],
  customsMonth: ['관세청 · 9월 수출입 잠정치', 'https://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?bbsId=1362&mi=2891&nttSn=10178304&nttSnUrl=9714bd0f6916ae89827b90b1f37f4b19'],
  customsTen: ['관세청 · 10월 1~10일 수출입', 'https://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?bbsId=1362&mi=2891&nttSn=10179143&nttSnUrl=2fbd97b6ed3711c34f4810ce485a72ce'],
  customsRule: ['관세청 · 수출입 통계 공표 주기', 'https://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?bbsId=2280&mi=10600&nttSn=10141577&nttSnUrl=862449616390be79d16b6d008088964d'],
  nbs: ['중국 국가통계국 · 2026 발표 일정', 'https://www.stats.gov.cn/english/PressRelease/ReleaseCalendar/202512/t20251226_1962154.html'],
  cboe: ['Cboe · 2026 옵션 만기 달력', 'https://cdn.cboe.com/resources/options/Cboe2026OPTIONSCalendar.pdf'],
  ndx: ['Nasdaq · 나스닥100 연례 재구성 결과 (2026.12.11 보도자료)', 'https://finance.yahoo.com/markets/world-indices/articles/nasdaq-announces-annual-reconstitution-nasdaq-010000347.html'],
  ndxFast: ['Nasdaq · Anthropic 나스닥100 편입 예고 (2026.12.03)', 'https://finviz.com/news/430081/anthropic-pbc-to-join-the-nasdaq-100-index-inclusion-to-coincide-with-annual-december-reconstitution'],
};
// 나스닥100 연례 재구성(편입·편출): 발표 12/11 장 마감 후 → 지수 추종 자금 매매 12/18 종가 → 효력 12/21 개장 전 (모두 미국 현지 날짜)
const NDX_IN = 'Anthropic(ANT)·제너럴모터스(GM)·힐튼(HLT)·킴벌리클라크(KMB)·메드라인(MDLN)';
const NDX_OUT = '앨나일람(ALNY)·코어위브(CRWV)·덱스콤(DXCM)·마이크로칩(MCHP)·올드도미니언(ODFL)';
const nasdaq100 = [
  {date:'2026-12-03',title:'나스닥100 · Anthropic 조기 편입 예고',status:'공식 발표',time:'미국 현지 날짜',source:'ndxFast',
    description:'나스닥이 Anthropic(ANT)을 신속 편입(Fast Entry) 규정에 따라 12월 연례 재구성 때 나스닥100에 넣겠다고 먼저 발표했다. 실제 편입 효력일은 12월 21일 개장 전이다.'},
  {date:'2026-12-11',title:'나스닥100 연례 편입·편출 발표',status:'공식 발표',time:'미국 현지 장 마감 후',source:'ndx',
    description:`편입 5종목: ${NDX_IN}. 편출 5종목: ${NDX_OUT}. 순위는 11월 30일 종가 기준 시가총액으로 매겼다. 한국시간으로는 12월 12일 오전에 공개됐다.`},
  {date:'2026-12-18',title:'나스닥100 편입·편출 반영 매매일 (미국 네 마녀의 날)',status:'규칙 기준',time:'미국 현지 장 마감 종가',source:'ndx',relatedSources:['ndx','cboe'],
    description:`효력일(12/21) 직전 거래일로, QQQ 등 나스닥100 추종 상품이 보통 이날 종가에 편입 종목(${NDX_IN})을 사고 편출 종목(${NDX_OUT})을 판다. 미국 분기 선물·옵션 동시만기와 겹쳐 거래량이 크게 늘 수 있다. 실제 매매 시점은 운용사마다 다를 수 있다.`},
  {date:'2026-12-21',title:'나스닥100 편입·편출 효력 발생',status:'공식 발표',time:'미국 현지 개장 전',source:'ndx',
    description:`이날 개장 전부터 새 구성이 적용된다. 편입: ${NDX_IN}. 편출: ${NDX_OUT}. 국내 상장 나스닥100 ETF도 기초지수 변경을 반영하며, 매매 일정은 운용사 공지를 따른다.`},
].map(event => ({...event,type:'index',category:'index',region:'US',zone:'America/New_York',importance:'high',relatedSectors:['미국 기술주','나스닥100 ETF'],checkedAt:'2026-12-13'}));

const earnings = [
  ['2026-10-29T10:00:00+09:00', '삼성전자 3분기 실적 컨퍼런스콜', 'KR', 'samsung', 'Asia/Seoul', '10:00 KST', '잠정실적과 구분되는 실적 설명회다. 사업부별 수익성과 메모리 사업 전망을 확인하는 일정이며, 특정 HBM 정보의 공개를 보장하지 않는다.'],
  ['2026-10-28T09:00:00+09:00', 'SK하이닉스 3분기 실적 컨퍼런스콜', 'KR', 'hynix', 'Asia/Seoul', '09:00 KST', '3분기 실적과 질의응답 예정. HBM·메모리 수익성과 투자계획을 확인할 수 있는 일정이며 실적 방향을 미리 단정하지 않는다.'],
  ['2026-10-21T13:30:00-07:00', '메타 3분기 실적 컨퍼런스콜', 'US', 'meta', 'America/Los_Angeles', '13:30 PDT', '미국 현지 10월 21일 설명회. 광고 매출과 AI 설비투자 계획은 국내 반도체·전력인프라 업종의 참고 지표다.'],
  ['2026-10-21T17:30:00-04:00', '테슬라 3분기 실적 설명회', 'US', 'tesla', 'America/New_York', '17:30 EDT', '실적 자료는 미국 현지 장 종료 후 공개 예정이며 표시 시각은 질의응답 웹캐스트 시작 시각이다. 자동차 수익성과 에너지 사업을 확인한다.'],
  ['2026-10-29T17:00:00-04:00', '아마존 3분기 실적 컨퍼런스콜', 'US', 'amazon', 'America/New_York', '17:00 EDT', '미국 현지 10월 29일 설명회. AWS 성장과 AI 설비투자 계획을 확인하는 일정이다.'],
].map(([instant,title,region,source,zone,localTime,description]) => ({
  ...koreanTime(instant), instant, localDate: instant.slice(0,10), localTime,
  title, region, source, zone, description, type: 'earnings', status: '공식 일정',
}));

const china = [
  ['2026-10-19', '중국 3분기 GDP · 9월 소매판매·산업생산'],
  ['2026-11-16', '중국 10월 소매판매·산업생산'],
  ['2026-12-15', '중국 11월 소매판매·산업생산'],
].map(([localDate,title]) => {
  const instant = `${localDate}T10:00:00+08:00`;
  return { ...koreanTime(instant), instant, localDate, localTime: '10:00 중국시간', title,
    region:'CN', source:'nbs', zone:'Asia/Shanghai', type:'growth', status:'공식 예정',
    description:'국가통계국 연간 발표 계획 기준으로 변경될 수 있다. 한국시간 오전 11시로 장중 발표에 해당한다. 중국 소비 및 생산 흐름을 확인하되 국내 화장품·화학·철강 등의 주가 방향을 단정하지 않는다.' };
});

const trade = [
  ['2026-10-01', '관세청 9월 수출입 잠정치', 'customsMonth', '공식 발표'],
  ['2026-10-12', '관세청 10월 1~10일 수출입', 'customsTen', '공식 발표'],
  ['2026-10-21', '관세청 10월 1~20일 수출입 (예정)', 'customsRule', '규칙 기준'],
].map(([date,title,source,status]) => ({date,title,source,status,type:'trade',region:'KR',zone:'Asia/Seoul',time:'시각 미확인',
  description: status === '규칙 기준'
    ? '관세청 공표 주기(11일·21일·익월 1일)에 따른 예상 날짜다. 개별 발표 공지로 확정한 날짜가 아니며 변경될 수 있다. 반도체 등 품목별 수출과 조업일수 차이를 함께 확인한다.'
    : '관세청 보도자료 등록일 기준이다. 월 전체와 1~10일·1~20일 잠정치는 집계 기간이 다르다. 전년 대비 증감률뿐 아니라 조업일수와 일평균 수출을 함께 확인한다.'}));

const expiries = ['2026-10-16','2026-11-20','2026-12-18'].map(date => ({
  date,title:'미국 표준 월물 옵션 만기',type:'expiry',region:'US',source:'cboe',status:'공식 일정',
  zone:'America/New_York',time:'미국 현지 날짜 · 상품별 시각 상이',
  description:'미국 개별주식·지수 옵션의 표준 월물 만기 일정. 주간·일일 만기는 제외한다. 상품에 따라 오전(AM)·오후(PM) 정산과 최종거래일이 다르므로 모든 옵션이 이날 장마감에 정산되는 것은 아니다. 다음 국내 거래일의 주가 방향을 예측하는 지표는 아니다.',
}));

const conferences = [4,5,6,7,8].map(day => ({
  date:`2026-11-${String(day).padStart(2,'0')}`,title:'SITC 면역항암학회',region:'US',source:'sitc',
  zone:'America/Phoenix',type:'industry',category:'industry',importance:'high',relatedSectors:['바이오','면역항암'],
  status:'공식 일정',time:'미국 피닉스 현지 날짜 · 세션별 시각 상이',checkedAt:'2026-11-07',
  description:'11월 4~8일 피닉스에서 열리는 연례 학회 및 사전 프로그램이다. 기간 중 각 날짜를 표시하며 특정 기업의 발표나 임상 성과를 보장하지 않는다. 기업별 발표 시각은 별도 공식 프로그램으로 확인해야 한다.',
}));

const november = [
  ...[14,15,16,17].map(day=>({day,title:'ObesityWeek 비만학회',source:'obesity',region:'US',zone:'America/New_York',category:'industry',relatedSectors:['바이오','비만치료제'],description:'11월 14~17일 미국 워싱턴 DC에서 개최한다. 현지 날짜 기준이며 기업별 발표·임상 결과는 별도 확인이 필요하다.'})),
  ...[18,19].map(day=>({day,title:'APEC 정상회의 · 중국 선전',source:'apec',region:'CN',zone:'Asia/Shanghai',category:'politics',relatedSectors:['수출주','반도체','소비재'],description:'11월 18~19일 중국 선전에서 개최하는 정상회의다. 특정 정상의 참석이나 미·중·러 별도 회담 성사는 이 일정으로 확인되지 않으므로 포함하지 않는다.'})),
  ...[19,20,21,22].map(day=>({day,title:'지스타 2026',source:'gstar',region:'KR',zone:'Asia/Seoul',category:'industry',relatedSectors:['게임'],description:'11월 19~22일 BTC 전시 일정이다. BTB 운영일과 다를 수 있다. 개별 신작 공개·출시일과 참가사 성과를 보장하지 않는다.'})),
  {day:19,title:'2027학년도 대학수학능력시험',source:'exam',region:'KR',zone:'Asia/Seoul',category:'industry',relatedSectors:['교육'],description:'교육부가 공표한 수능 시행일이다. 증시 10시 개장 여부와 상품별 거래시간은 해당 연도 한국거래소 공지 확인 전까지 확정 표기하지 않는다.'},
].map(({day,...event})=>({...event,date:`2026-11-${day}`,type:event.category,importance:'high',status:'공식 일정',checkedAt:'2026-11-07',time:event.region==='KR'?'한국 날짜 · 행사별 시각 상이':'현지 날짜 · 행사별 시각 상이'}));

export const marketEvents = [...november, ...conferences, ...earnings, ...china, ...trade, ...expiries, ...nasdaq100, {
  date:'2026-10-28',title:'마이크로소프트 FY27 1분기 실적',region:'US',source:'microsoft',zone:'America/Los_Angeles',
  type:'earnings',status:'공식 일정',time:'미국 현지 날짜 · 시각 미확인',
  description:'기업 IR에 공표된 현지 날짜다. 시각을 확인하지 못해 한국시간 날짜로 변환하지 않았다. 회계연도 2027년 1분기는 달력 기준 2026년 3분기에 해당한다. 클라우드와 AI 투자계획을 확인한다.',
}].map(event => ({checkedAt:'2026-10-19',...event}));

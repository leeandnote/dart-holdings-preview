// 한국 정책·경제지표 일정. 공식 기관 발표·공표 일정이나 법령 부칙으로 날짜를 확인한 항목만 넣는다.
// 공식 페이지에 아직 올라오지 않은 일정은 언론 보도 출처와 '언론 보도' 상태를 함께 표시한다.

export const koreaSources = {
  modsSchedule: ['국가데이터처 · 2026 통계 공표 일정', 'https://mods.go.kr/schdl.es?mid=a20301000000'],
  customsRuleKr: ['관세청 · 수출입 통계 공표 주기', 'https://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?bbsId=2280&mi=10600&nttSn=10141577&nttSnUrl=862449616390be79d16b6d008088964d'],
  fscNewYear2026: ['금융위원회 · 2026년 새해부터 달라지는 금융제도', 'https://www.fsc.go.kr/no010101/85970'],
  bok2027: ['SBS Biz · 한은 금통위, 2027년 정기회의 개최 예정일 의결 (2026.10.29)', 'https://biz.sbs.co.kr/amp/article/20000343023'],
  krxHoliday: ['한국거래소 · 증권시장 휴장일', 'https://open.krx.co.kr/contents/MKD/01/0110/01100305/MKD01100305.jsp'],
  stoLaw: ['국가법령정보센터 · 전자증권법(법률 제21318호, 2026.2.3. 공포) 부칙', 'https://www.law.go.kr/법령/주식ㆍ사채등의전자등록에관한법률/(21318,20260203)'],
};

const base = { region: 'KR', zone: 'Asia/Seoul', time: '시각 미확인', checkedAt: '2026-12-07' };

const stats = [
  ['2026-12-02', '11월 소비자물가동향', '국가데이터처 공표. 헤드라인 물가와 근원물가(식료품·에너지 제외)를 함께 본다.'],
  ['2026-12-16', '11월 고용동향', '국가데이터처 경제활동인구조사 공표. 취업자 증감, 고용률, 업종·연령별 흐름을 함께 확인한다.'],
  ['2026-12-30', '11월 산업활동동향', '국가데이터처 월간 산업 통계 공표. 생산·소비·투자 지표와 반도체 등 광공업 생산 흐름을 확인한다.'],
  ['2026-12-31', '12월 및 연간 소비자물가동향', '국가데이터처 공표. 12월 수치와 함께 2026년 연간 물가 상승률이 나온다.'],
].map(([date, title, note]) => ({
  ...base, date, title, source: 'modsSchedule', status: '공식 예정', type: title.includes('산업활동') ? 'growth' : 'macro', importance: 'high',
  description: `${note} 국가데이터처 공표 일정표 기준이며, 기관 사정에 따라 바뀔 수 있다.`,
}));

const trade = [
  ['2026-12-11', '관세청 12월 1~10일 수출입 (예정)'],
  ['2026-12-21', '관세청 12월 1~20일 수출입 (예정)'],
].map(([date, title]) => ({
  ...base, date, title, source: 'customsRuleKr', status: '규칙 기준', type: 'trade',
  description: '관세청 공표 주기(11일·21일·익월 1일)에 따른 예상 날짜다. 개별 발표 공지로 확정한 날짜가 아니며 변경될 수 있다. 반도체 등 품목별 수출과 조업일수 차이를 함께 확인한다.',
}));

const policy = [
  {
    date: '2027-01-01', title: '손익계산서 표시방식 개편 적용 (K-IFRS)', source: 'fscNewYear2026', status: '공식 발표', type: 'industry', category: 'industry', importance: 'high',
    description: '손익계산서 구분이 "영업/영업외손익"에서 "영업/투자/재무손익"으로 바뀌고, 영업손익 산정 방식도 달라진다. 금융위원회 발표 기준 2027년부터 적용(2026년 조기적용 가능)이며, 회계연도 시작일에 따라 실제 적용 시점은 회사마다 다를 수 있다. 2027년 실적 공시부터 영업이익 비교 시 기준 변경을 확인해야 한다.',
  },
  {
    date: '2027-01-14', title: '한국은행 기준금리 결정회의 (2027년 첫 회의)', source: 'bok2027', status: '언론 보도', type: 'policy', importance: 'high',
    description: '한은 금통위가 2026년 10월 29일 정기회의에서 의결한 2027년 정기회의 개최 예정일 중 첫 통화정책방향 결정회의다. 한국은행 일정 페이지에 2027년 일정이 게시되기 전이라 언론 보도를 출처로 표시했다. 금리 결정 결과는 사전에 확정하지 않는다.',
  },
  {
    date: '2027-02-04', title: '토큰증권(STO) 법제화 시행', source: 'stoLaw', status: '법령 부칙 기준', type: 'industry', category: 'industry', importance: 'medium',
    description: '2026년 2월 3일 공포된 개정 전자증권법·자본시장법이 공포 후 1년이 지난 날부터 시행된다. 분산원장(블록체인)을 증권 전자등록 장부로 인정하고, 투자계약증권도 증권사를 통한 유통이 가능해진다. 세부 기준은 시행령·감독규정 개정 내용을 함께 확인한다.',
  },
].map((event) => ({ ...base, ...event }));

// 국내 증시 휴장일: 법정 공휴일과 거래소 연말 휴장 관행. 연말 휴장·배당락일은 거래소 연말 공지로 최종 확인한다.
const holidays = [
  ['2026-12-25', '국내 증시 휴장 (성탄절)', '공식 일정', '법정 공휴일로 유가증권·코스닥 시장이 휴장한다.'],
  ['2026-12-31', '국내 증시 연말 휴장', '규칙 기준', '한국거래소는 매년 12월 31일을 연말 휴장일로 지정해 왔다. 2026년 최종 매매거래일은 12월 30일로 예상되며, 거래소 연말 공지로 확정한다.'],
  ['2027-01-01', '국내 증시 휴장 (신정)', '공식 일정', '법정 공휴일로 휴장한다. 새해 첫 거래일은 개장식으로 정규장 시작 시각이 늦춰질 수 있어 거래소 공지를 확인한다.'],
  ['2027-02-08', '국내 증시 휴장 (설날 연휴)', '공식 일정', '설날 연휴로 휴장한다.'],
  ['2027-02-09', '국내 증시 휴장 (설날 대체휴일)', '공식 일정', '설날 대체공휴일로 휴장한다.'],
].map(([date, title, status, description]) => ({...base, date, title, source: 'krxHoliday', status, type: 'holiday', category: 'holiday', time: undefined, description}));

export const koreaEvents = [...stats, ...trade, ...policy, ...holidays];

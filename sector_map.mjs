// 종목 업종(DART 기업개황 induty_code = 한국표준산업분류) → 리포트 업종. 긴 코드부터 맞춘다.
export const KSIC_SECTOR = [
  ['29271', '반도체'], ['2513', '원전'], ['2042', '화장품'],
  ['261', '반도체'], ['281', '전력기기'], ['283', '전력기기'], ['282', '2차전지'],
  ['252', '방산'], ['313', '방산'], ['311', '조선'], ['21', '바이오'],
];
// 업종별 리포트 페이지(무료 리포트, 기업용 샘플). research_pages.mjs의 slug와 같아야 한다.
export const SECTOR_REPORTS = {
  반도체: ['semi-taiwan-cycle', 'semi-equipment-competition'],
  전력기기: ['eu-transformer-tracker', 'power-global-vs-korea'],
  조선: ['ship-export-tracker', 'japan-shipbuilders-compare'],
  방산: ['defense-export-tracker', 'defense-global-backlog'],
  원전: ['nuclear-project-tracker', 'nuclear-supply-chain'],
  '2차전지': ['battery-export-us', 'battery-global-competitors'],
  바이오: ['bio-approval-tracker', 'bio-global-pipeline'],
  화장품: ['kbeauty-export-map', 'kbeauty-vs-us-exports'],
};
export function sectorOf(indutyCode) {
  const c = String(indutyCode || '').trim();
  if (!c) return null;
  for (const [p, s] of KSIC_SECTOR) if (c.startsWith(p)) return s;
  return null;
}

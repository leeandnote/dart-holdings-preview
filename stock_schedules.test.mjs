import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync, strToU8} from 'fflate';
import {scheduleKind, parseSchedules, documentText, collectStockSchedules, scheduleEvents} from './stock_schedules.mjs';

// DART 원문에서 태그를 걷어낸 실제 형태(2026년 11월 공시) 기준 샘플
const IR = '삼성전자/기업설명회(IR) 개최(안내공시)/(2026.11.13) 1. 일시 및 장소 일시 2026-11-18 13:00 장소 미국 캘리포니아 2. 개최목적 국내외 기관투자자';
const DIV = '1. 배당구분 분기배당 2. 배당종류 현금배당 3. 1주당 배당금(원) 보통주식 1,000 5. 배당금총액(원) 17,882,307,000 6. 배당기준일 2026-11-24 7. 배당금지급 예정일자 2026-12-09 8. 주주총회 개최여부 미개최 9. 주주총회 예정일자 - 10. 이사회결의일(결정일) 2026-11-09';
const AGM = '주주총회소집결의 정정신고(보고) 정정일자 2026-11-24 1. 정정관련 공시서류 주주총회소집 결의 2. 정정관련 공시서류제출일 2026-11-18 주주총회소집 결의 1. 구분 임시주주총회 2. 일시 2026-12-29 10 : 00 3. 장소 서울시 마포구 4. 의결권행사기준일 2026-12-03 5. 이사회결의일(결정일) 2026-11-18';
const RIGHTS = '8. 신주배정기준일 2026-12-03 9. 1주당 신주배정주식수(주) 0.0003690 11. 청약예정일 우리사주조합 시작일 - 종료일 - 구주주 시작일 2026-12-21 종료일 2026-12-21 12. 납입일 2026-12-23 13. 실권주 처리계획 - 14. 신주의 배당기산일 2026-01-01 15. 신주권교부예정일 - 16. 신주의 상장예정일 - 17. 대표주관회사 -';

test('공시 제목으로 일정 종류를 고르고 자회사 공시는 뺀다', () => {
  assert.equal(scheduleKind('기업설명회(IR)개최(안내공시)'), 'ir');
  assert.equal(scheduleKind('현금ㆍ현물배당결정'), 'dividend');
  assert.equal(scheduleKind('[기재정정]주주총회소집결의'), 'agm');
  assert.equal(scheduleKind('유상증자결정'), 'rights');
  assert.equal(scheduleKind('무상증자결정'), 'bonus');
  assert.equal(scheduleKind('유상증자결정(자회사의 주요경영사항)'), null);
  assert.equal(scheduleKind('[기재정정]유상증자결정(종속회사의주요경영사항)'), null);
  assert.equal(scheduleKind('현금ㆍ현물배당을위한주주명부폐쇄(기준일)결정'), null);
  assert.equal(scheduleKind('임원ㆍ주요주주특정증권등소유상황보고서'), null);
});

test('원문에서 일정 날짜를 읽고 "-" 항목은 건너뛴다', () => {
  assert.deepEqual(parseSchedules('ir', IR).map(e => [e.label, e.date, e.time]), [['기업설명회(IR)', '2026-11-18', '13:00']]);
  assert.deepEqual(parseSchedules('dividend', DIV).map(e => [e.label, e.date]), [['배당기준일', '2026-11-24'], ['배당금 지급 예정일', '2026-12-09']]);
  assert.deepEqual(parseSchedules('agm', AGM).map(e => [e.label, e.date]), [['임시주주총회', '2026-12-29']]);
  const rights = parseSchedules('rights', RIGHTS).map(e => [e.label, e.date]);
  assert.deepEqual(rights, [['유상증자 신주배정기준일', '2026-12-03'], ['유상증자 구주주 청약', '2026-12-21'], ['유상증자 납입일', '2026-12-23']]);
  assert.equal(parseSchedules('ir', '1. 일시 - 2. 장소 미정').length, 0);
});

test('실제 변형 양식: 시작/종료 칸이 있는 IR, 정정표가 앞에 붙은 주총·유상증자', () => {
  const ir2 = '네패스/기업설명회(IR) 개최 1. 일시 행사일 시간(현지시간) 시작일 종료일 시작시간 종료시간 2026-12-09 2026-12-09 10:00 11:00 2. 장소 서울 여의도 8. 개최확정일 2026-12-07 10. IR 자료게재 게재일시 2026-12-09';
  assert.deepEqual(parseSchedules('ir', ir2).map(e => [e.date, e.time]), [['2026-12-09', '10:00']]);
  const agm2 = '정정사유 소집일시 변경에 따른 정정 4. 정정사항 정정항목 정정전 정정후 1. 일시 2026-12-15 2027-02-02 - 주주총회소집 결의 1. 일시 날짜 2027-02-02 시간 9:30 2. 장소 대전광역시 3. 의결권행사기준일 2026-11-02 -주주총회 구분 임시주주총회';
  assert.deepEqual(parseSchedules('agm', agm2).map(e => [e.label, e.date]), [['임시주주총회', '2027-02-02']]);
  const rights2 = '3. 정정사항 항목 정정사유 정정전 정정후 9. 납입일 납입일 변경 2026년 11월 30일 2026년 12월 23일 12. 신주의 상장 예정일 납입일 변경에 따른 상장 예정일 변동 2026년 12월 17일 2027년 01월 12일 유상증자 결정 1. 신주의 종류와 수 보통주식 (주) 866,050 8. 신주배정기준일 - 9. 1주당 신주배정주식수 - 12. 납입일 2026년 12월 23일 16. 신주의 상장 예정일 2027년 01월 12일 20. 기타 투자판단 \'9. 납입일\'인 2026년 11월 16일은 변경될 수 있음';
  assert.deepEqual(parseSchedules('rights', rights2).map(e => [e.label, e.date]), [['유상증자 납입일', '2026-12-23'], ['유상증자 신주 상장예정일', '2027-01-12']]);
});

test('한글 날짜 표기도 읽는다', () => {
  assert.deepEqual(parseSchedules('agm', '1. 구분 정기주주총회 2. 일시 2027년 3월 18일(목) 오전 9시').map(e => e.date), ['2027-03-18']);
});

test('document.xml zip에서 텍스트를 꺼낸다', () => {
  const zip = zipSync({'20261113801115.xml': strToU8('<?xml version="1.0" encoding="utf-8"?><DOCUMENT><TD>일시</TD><TD>2026-11-18 13:00</TD></DOCUMENT>')});
  assert.match(documentText(zip), /일시 2026-11-18 13:00/);
});

test('처음 보는 접수번호만 호출하고 호출 한도를 지킨다', async () => {
  const zip = zipSync({'a.xml': strToU8('<?xml version="1.0" encoding="utf-8"?><X>1. 일시 및 장소 일시 2026-12-15 16:00</X>')});
  let calls = 0;
  const request = async () => { calls++; return new Response(zip); };
  const candidates = [1, 2, 3].map(i => ({code: '005930', name: '삼성전자', receiptNo: '2026120180000' + i, filed: '20261201', title: '기업설명회(IR)개최(안내공시)', kind: 'ir'}));
  const cache = {parsed: {[candidates[0].receiptNo]: {...candidates[0], events: []}}};
  const r = await collectStockSchedules({key: 'k', candidates, cache, maxCalls: 1, request});
  assert.equal(calls, 1);
  assert.equal(Object.keys(r.parsed).length, 2);
});

test('정정공시가 원공시 일정을 대체하고 지난 일정은 정리된다', () => {
  const base = {code: '352820', name: '하이브', kind: 'agm', filed: '20261118'};
  const parsed = {
    a: {...base, receiptNo: '20261118800277', title: '주주총회소집결의', events: [{label: '임시주주총회', date: '2026-12-28'}]},
    b: {...base, receiptNo: '20261124800807', title: '[기재정정]주주총회소집결의', events: [{label: '임시주주총회', date: '2026-12-29'}]},
    c: {...base, kind: 'dividend', receiptNo: '20261001800001', title: '현금ㆍ현물배당결정', events: [{label: '배당기준일', date: '2026-10-10'}]},
  };
  const events = scheduleEvents(parsed, {today: '2026-12-07'});
  assert.deepEqual(events.map(e => e.date), ['2026-12-29']);
  assert.match(events[0].url, /rcpNo=20261124800807/);
});

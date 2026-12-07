import test from 'node:test';
import assert from 'node:assert/strict';
import { koreaSources, koreaEvents } from './site/calendar-korea.mjs';
import { calendarData } from './site/calendar-events.mjs';

test('한국 일정은 모두 출처 링크와 상태를 가진다', () => {
  assert.ok(koreaEvents.length >= 8);
  for (const event of koreaEvents) {
    assert.equal(event.region, 'KR');
    assert.match(event.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(event.status, event.title);
    const source = koreaSources[event.source];
    assert.ok(source, `${event.title} 출처 누락`);
    assert.match(source[1], /^https:\/\//);
  }
});

test('한국 일정이 달력 데이터에 합쳐진다', () => {
  const { events, sources } = calendarData();
  const titles = events.filter((e) => e.region === 'KR').map((e) => e.title);
  assert.ok(titles.includes('11월 고용동향'));
  assert.ok(titles.includes('한국은행 기준금리 결정회의 (2027년 첫 회의)'));
  assert.ok(sources.modsSchedule);
});

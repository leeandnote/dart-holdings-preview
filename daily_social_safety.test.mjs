import test from 'node:test';
import assert from 'node:assert/strict';
import {assertDailySendWindow,ownershipMovement} from './daily_social_safety.mjs';
test('daily summary blocks morning and pre-schedule sends, allows 20:10 KST',()=>{
  for(const time of ['2026-12-08T01:16:00Z','2026-12-08T06:30:00Z','2026-12-08T11:09:59Z'])assert.throws(()=>assertDailySendWindow('20261208',new Date(time)),/blocked/);
  assert.doesNotThrow(()=>assertDailySendWindow('20261208',new Date('2026-12-08T11:10:00Z')));
  assert.throws(()=>assertDailySendWindow('20261209',new Date('2026-12-08T11:10:00Z')),/Future/);
  assert.throws(()=>assertDailySendWindow('20260230'),/Invalid/);
});
test('equal displayed holdings never say increased, including rounded changes',()=>{
  assert.equal(ownershipMovement(38.21,38.21),'표시 자릿수 기준 변동이 없습니다');
  assert.equal(ownershipMovement(38.211,38.214),'표시 자릿수 기준 변동이 없습니다');
  assert.equal(ownershipMovement(38.21,38.22),'높아졌습니다');
  assert.equal(ownershipMovement(38.21,38.20),'낮아졌습니다');
  assert.equal(ownershipMovement(null,38.21),'비교 수치가 확인되지 않았습니다');
});

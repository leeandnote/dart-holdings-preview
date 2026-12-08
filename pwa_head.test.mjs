import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pwaHead} from './pwa_head.mjs';

test('모든 페이지에 매니페스트·아이폰 아이콘·설치 스크립트를 한 번만 넣는다', () => {
  const once = pwaHead('<html><head><title>x</title><link rel="apple-touch-icon" href="assets/apple-touch-icon.png"></head><body></body></html>');
  assert.match(once, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(once, /apple-touch-icon" sizes="180x180" href="\/assets\/app\/icon-180\.png"/);
  assert.equal((once.match(/apple-touch-icon/g) || []).length, 1);
  assert.match(once, /pwa-install\.js/);
  assert.equal(pwaHead(once), once);
});

test('매니페스트가 설치 조건(이름·시작 주소·standalone·192/512 아이콘)을 갖춘다', () => {
  const m = JSON.parse(fs.readFileSync('site/manifest.webmanifest', 'utf8'));
  assert.ok(m.name && m.short_name && m.start_url && m.display === 'standalone');
  for (const size of ['192x192', '512x512']) assert.ok(m.icons.some(i => i.sizes === size && i.purpose === 'any'), size);
  assert.ok(m.icons.some(i => i.purpose === 'maskable'));
  for (const i of m.icons) assert.ok(fs.existsSync('site' + i.src), i.src);
});

// 홈 화면 설치(PWA) 태그를 모든 페이지 <head>에 넣는다: 매니페스트, 아이폰 아이콘·제목, 설치 안내 스크립트.
import fs from 'node:fs';
import path from 'node:path';

export const PWA_HEAD = [
  '<link rel="manifest" href="/manifest.webmanifest">',
  '<meta name="theme-color" content="#ffffff">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="리앤노트">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
  '<link rel="apple-touch-icon" sizes="180x180" href="/assets/app/icon-180.png">',
  '<script src="/pwa-install.js?v=20261208" defer></script>',
].join('');

export function pwaHead(html) {
  if (!/<\/head>/i.test(html) || html.includes('rel="manifest" href="/manifest.webmanifest"')) return html;
  html = html.replace(/<link\b[^>]*rel=["']apple-touch-icon["'][^>]*>/gi, '')
    .replace(/<meta\b[^>]*name=["'](theme-color|apple-mobile-web-app-[a-z-]+|mobile-web-app-capable)["'][^>]*>/gi, '')
    .replace(/<link\b[^>]*rel=["']manifest["'][^>]*>/gi, '');
  return html.replace(/<\/head>/i, PWA_HEAD + '</head>');
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out); else if (e.name.endsWith('.html')) out.push(f);
  }
  return out;
}

export function applyPwaHead(dist) {
  let changed = 0;
  for (const file of walk(dist)) {
    const html = fs.readFileSync(file, 'utf8'), next = pwaHead(html);
    if (next !== html) { fs.writeFileSync(file, next); changed++; }
  }
  return changed;
}

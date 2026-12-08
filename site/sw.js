// 홈 화면 설치(PWA)용 최소 서비스 워커.
// 페이지를 캐시하지 않는다: 공시·종가가 자주 바뀌므로 항상 네트워크에서 최신 페이지를 받는다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

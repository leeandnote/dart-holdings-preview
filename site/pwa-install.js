// 휴대폰 홈 화면에 리앤노트 바로가기를 추가하도록 안내한다.
// - 안드로이드(크롬·삼성 인터넷): 브라우저 설치 창을 띄운다.
// - 아이폰·아이패드 사파리: 설치 창이 없으므로 '공유 → 홈 화면에 추가' 순서를 보여준다.
// - 이미 설치해서 앱처럼 연 경우, 카카오톡·인스타그램 등 앱 안 브라우저, PC에서는 표시하지 않는다.
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return;

  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|Threads|; wv\)/i.test(ua);
  var iosSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|Whale/.test(ua) && !inApp;
  var mobile = window.matchMedia('(max-width: 820px)').matches && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var views = Number(store.get('ln-install-views') || 0) + 1;
  store.set('ln-install-views', String(views));
  var dismissedAt = Number(store.get('ln-install-dismissed') || 0);
  var snoozed = dismissedAt && Date.now() - dismissedAt < 14 * 864e5;

  var deferred = null;
  var css = '.lnInstall{position:fixed;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:950;display:flex;align-items:center;gap:10px;padding:10px 10px 10px 12px;background:#172033;color:#fff;border-radius:12px;box-shadow:0 8px 24px rgba(16,24,40,.25);font:500 14px/1.35 Pretendard,-apple-system,BlinkMacSystemFont,sans-serif;letter-spacing:0}'
    + '.lnInstall img{width:36px;height:36px;border-radius:9px;flex:none}.lnInstall p{margin:0;flex:1;min-width:0}.lnInstall strong{display:block;font-size:14px}.lnInstall span{font-size:12px;color:#cbd5e1}'
    + '.lnInstall button{font:inherit;border:0;cursor:pointer}.lnInstallAdd{background:#ff5000;color:#fff;border-radius:8px;padding:8px 12px;font-weight:700;white-space:nowrap}.lnInstallClose{background:transparent;color:#94a3b8;font-size:20px;line-height:1;padding:4px 6px}'
    + '.lnInstallSheet{position:fixed;inset:0;z-index:960;background:rgba(15,23,42,.45);display:flex;align-items:flex-end}.lnInstallSheet>div{background:#fff;color:#172033;width:100%;border-radius:16px 16px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom,0px));font:15px/1.6 Pretendard,-apple-system,sans-serif}'
    + '.lnInstallSheet h2{font-size:18px;margin:0 0 12px}.lnInstallSheet ol{margin:0 0 16px;padding-left:20px}.lnInstallSheet li{margin:6px 0}.lnInstallSheet b{color:#ff5000}.lnInstallSheet button{width:100%;border:1px solid #dce3ed;background:#fff;border-radius:10px;padding:12px;font:inherit;font-weight:600}';

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function dismiss(bar) { store.set('ln-install-dismissed', String(Date.now())); if (bar) bar.remove(); }

  function iosSheet() {
    var sheet = el('div', 'lnInstallSheet');
    sheet.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="lnInstallTitle"><h2 id="lnInstallTitle">홈 화면에 리앤노트 추가하기</h2><ol>'
      + '<li>화면 아래(아이패드는 위)의 <b>공유 버튼</b>(네모에 위쪽 화살표)을 누르세요.</li>'
      + '<li>목록을 내려 <b>‘홈 화면에 추가’</b>를 누르세요.</li>'
      + '<li>오른쪽 위 <b>‘추가’</b>를 누르면 바탕화면에 아이콘이 생깁니다.</li></ol><button type="button">확인</button></div>';
    sheet.addEventListener('click', function (e) { if (e.target === sheet || e.target.tagName === 'BUTTON') sheet.remove(); });
    document.body.appendChild(sheet);
  }

  function showBar() {
    if (document.querySelector('.lnInstall')) return;
    var style = el('style'); style.textContent = css; document.head.appendChild(style);
    var bar = el('div', 'lnInstall');
    bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '홈 화면에 추가');
    bar.innerHTML = '<img src="/assets/app/icon-192.png" alt=""><p><strong>리앤노트를 홈 화면에 추가</strong><span>앱처럼 바로 열어 공시·일정을 확인하세요</span></p>';
    var add = el('button', 'lnInstallAdd', '추가'); add.type = 'button';
    var close = el('button', 'lnInstallClose', '×'); close.type = 'button'; close.setAttribute('aria-label', '닫기');
    add.addEventListener('click', function () {
      if (deferred) {
        deferred.prompt();
        deferred.userChoice.then(function () { deferred = null; bar.remove(); store.set('ln-install-dismissed', String(Date.now())); });
      } else if (iosSafari) { iosSheet(); }
    });
    close.addEventListener('click', function () { dismiss(bar); });
    bar.appendChild(add); bar.appendChild(close);
    document.body.appendChild(bar);
  }

  // 다른 곳(메뉴 등)에서 직접 부를 수 있게 노출
  window.leeandnoteInstall = function () { if (deferred) { deferred.prompt(); } else if (iosSafari) { iosSheet(); } };

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    if (mobile && !snoozed && views >= 2) showBar();
  });
  window.addEventListener('appinstalled', function () { var b = document.querySelector('.lnInstall'); if (b) b.remove(); store.set('ln-install-dismissed', String(Date.now() + 365 * 864e5)); });

  if (iosSafari && mobile && !snoozed && views >= 2) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(showBar, 1500); });
    else setTimeout(showBar, 1500);
  }
})();

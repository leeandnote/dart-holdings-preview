// 휴대폰 홈 화면에 리앤노트 바로가기를 추가하도록 안내한다.
// - 안드로이드 크롬 등 설치 창을 지원하는 브라우저: 브라우저 설치 창을 띄운다.
// - 설치 창이 안 오는 브라우저(삼성 인터넷 일부, 아이폰 사파리·크롬 등): 메뉴에서 추가하는 순서를 보여준다.
// - 카카오톡·네이버·인스타그램 등 앱 안 브라우저: 홈 화면 추가가 불가하므로 '외부 브라우저로 열기'를 안내한다.
// - 이미 설치해서 앱처럼 연 경우, PC에서는 표시하지 않는다.
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return;

  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);
  var isKakao = /KAKAOTALK/i.test(ua);
  var inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|Threads|BAND\/|; wv\)/i.test(ua);
  var iosSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|Whale/.test(ua) && !inApp;
  var mobile = (isIOS || isAndroid) || (window.matchMedia('(max-width: 820px)').matches && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
  if (!mobile) return;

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

  function sheet(title, steps) {
    var s = el('div', 'lnInstallSheet');
    s.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="lnInstallTitle"><h2 id="lnInstallTitle">' + title + '</h2><ol>'
      + steps.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol><button type="button">확인</button></div>';
    s.addEventListener('click', function (e) { if (e.target === s || e.target.tagName === 'BUTTON') s.remove(); });
    document.body.appendChild(s);
  }

  function iosGuide() {
    sheet('홈 화면에 리앤노트 추가하기', [
      iosSafari ? '화면 아래(아이패드는 위)의 <b>공유 버튼</b>(네모에 위쪽 화살표)을 누르세요.'
                : '주소창 옆의 <b>공유 버튼</b>(네모에 위쪽 화살표)을 누르세요.',
      '목록을 내려 <b>‘홈 화면에 추가’</b>를 누르세요.',
      '오른쪽 위 <b>‘추가’</b>를 누르면 바탕화면에 아이콘이 생깁니다.'
    ]);
  }
  function androidGuide() {
    sheet('홈 화면에 리앤노트 추가하기', [
      '브라우저 오른쪽 위(삼성 인터넷은 아래)의 <b>메뉴(⋮ 또는 ≡)</b>를 누르세요.',
      '<b>‘홈 화면에 추가’</b> 또는 <b>‘앱 설치’</b>를 누르세요.',
      '<b>‘추가’</b>를 누르면 바탕화면에 아이콘이 생깁니다.'
    ]);
  }
  function openExternal() {
    var url = location.href;
    if (isKakao) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url); return; }
    if (isAndroid) {
      location.href = 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
      return;
    }
    sheet('사파리로 열어 주세요', [
      '화면 오른쪽 아래(또는 위)의 <b>⋯ 메뉴</b>나 <b>공유 버튼</b>을 누르세요.',
      '<b>‘Safari로 열기’</b> 또는 <b>‘기본 브라우저로 열기’</b>를 누르세요.',
      '열린 사파리에서 다시 <b>‘추가’</b>를 누르면 홈 화면에 넣을 수 있습니다.'
    ]);
  }

  function onAdd(bar) {
    if (deferred) {
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; bar.remove(); store.set('ln-install-dismissed', String(Date.now())); });
    } else if (inApp) { openExternal(); }
    else if (isIOS) { iosGuide(); }
    else { androidGuide(); }
  }

  function showBar() {
    if (snoozed || document.querySelector('.lnInstall')) return;
    var style = el('style'); style.textContent = css; document.head.appendChild(style);
    var bar = el('div', 'lnInstall');
    bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '홈 화면에 추가');
    var sub = inApp ? '외부 브라우저에서 열면 앱처럼 추가할 수 있어요' : '앱처럼 바로 열어 공시·일정을 확인하세요';
    bar.innerHTML = '<img src="/assets/app/icon-192.png" alt=""><p><strong>리앤노트를 홈 화면에 추가</strong><span>' + sub + '</span></p>';
    var add = el('button', 'lnInstallAdd', inApp ? '열기' : '추가'); add.type = 'button';
    var close = el('button', 'lnInstallClose', '×'); close.type = 'button'; close.setAttribute('aria-label', '닫기');
    add.addEventListener('click', function () { onAdd(bar); });
    close.addEventListener('click', function () { dismiss(bar); });
    bar.appendChild(add); bar.appendChild(close);
    document.body.appendChild(bar);
  }

  // 다른 곳(메뉴 등)에서 직접 부를 수 있게 노출
  window.leeandnoteInstall = function () { onAdd(document.querySelector('.lnInstall') || el('div')); };

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    showBar();
  });
  window.addEventListener('appinstalled', function () { var b = document.querySelector('.lnInstall'); if (b) b.remove(); store.set('ln-install-dismissed', String(Date.now() + 365 * 864e5)); });

  // 첫 방문부터 표시. 설치 창 이벤트가 오지 않는 브라우저도 3초 뒤 수동 안내 배너를 띄운다.
  function later() { setTimeout(showBar, 3000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later);
  else later();
})();

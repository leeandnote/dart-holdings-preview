// 공시 페이지 엑셀: 무료는 100건까지, 그 이상은 안내창에서 '100건만 받기' 또는 '전체 데이터 문의'를 고르게 한다.
// 데이터·파일 생성은 모두 브라우저에서 한다(서버·Convex 부담 없음).
(function () {
  var LIMIT = 100, FORM = '/research/enterprise/';
  var css = '.xg-back{position:fixed;inset:0;background:rgba(22,22,22,.5);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}'
    + '.xg{background:#fff;max-width:440px;width:100%;padding:28px 26px 22px;box-shadow:0 12px 40px rgba(0,0,0,.25);font-family:inherit;color:#161616}'
    + '.xg h2{margin:0 0 12px;font-size:19px;font-weight:700}.xg p{margin:0 0 6px;font-size:15px;line-height:1.6;color:#393939}.xg b{color:#161616}'
    + '.xg-acts{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 14px}.xg-acts button,.xg-acts a{flex:1 1 160px;font:inherit;font-size:14px;font-weight:600;padding:12px 14px;text-align:center;cursor:pointer;text-decoration:none;border:1px solid #161616}'
    + '.xg-free{background:#fff;color:#161616}.xg-ask{background:#D63F00;border-color:#D63F00!important;color:#fff!important}'
    + '.xg small{display:block;font-size:13px;line-height:1.6;color:#6F6F6F;border-top:1px solid #E0E0E0;padding-top:12px}'
    + '.xg-x{float:right;border:0;background:none;font-size:22px;line-height:1;cursor:pointer;color:#6F6F6F;margin:-10px -8px 0 0}'
    + '.xg-note{margin:18px 0 0;padding:12px 16px;border:1px solid #E0E0E0;background:#FAFAFA;font-size:14px;color:#393939;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:space-between}'
    + '.xg-note a{color:#D63F00;font-weight:600;text-decoration:none;white-space:nowrap}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function askUrl(topic) { return FORM + '?topic=' + encodeURIComponent(topic) + '#inquiry'; }
  function close(back) { back.remove(); document.removeEventListener('keydown', back._esc); }

  // rows: 지금 필터 결과(정렬 순서 그대로), topic: 문의폼에 채울 데이터 이름, save(rows): 실제 엑셀 저장
  window.exportGate = function (rows, topic, save) {
    if (!rows || rows.length <= LIMIT) return save(rows);
    var back = document.createElement('div'); back.className = 'xg-back';
    back.innerHTML = '<div class="xg" role="dialog" aria-modal="true" aria-labelledby="xgT"><button class="xg-x" type="button" aria-label="닫기">×</button>'
      + '<h2 id="xgT">엑셀 내려받기</h2><p>지금 필터 결과는 <b>' + rows.length.toLocaleString('ko-KR') + '건</b>이에요.</p>'
      + '<p>무료로는 지금 정렬 순서대로 <b>위에서 ' + LIMIT + '건</b>까지 받을 수 있어요.</p>'
      + '<div class="xg-acts"><button class="xg-free" type="button">' + LIMIT + '건 받기</button><a class="xg-ask" href="' + askUrl(topic) + '">전체 데이터 문의 →</a></div>'
      + '<small>기업용: 최근 120일 전체, 종목·경쟁사 맞춤 추출, 매월 정기 제공. 필터를 좁히면 100건 안에서 바로 받을 수 있어요.</small></div>';
    document.body.appendChild(back);
    back.querySelector('.xg-free').onclick = function () { close(back); save(rows.slice(0, LIMIT)); };
    back.querySelector('.xg-x').onclick = function () { close(back); };
    back.onclick = function (e) { if (e.target === back) close(back); };
    back._esc = function (e) { if (e.key === 'Escape') close(back); };
    document.addEventListener('keydown', back._esc);
    back.querySelector('.xg-free').focus();
  };

  // 표 아래 한 줄 안내
  window.exportNote = function (listId, topic) {
    var el = document.getElementById(listId); if (!el || document.querySelector('.xg-note')) return;
    var host = el.closest('section') || el, note = document.createElement('p'); note.className = 'xg-note';
    note.innerHTML = '<span>최근 120일 전체·맞춤 데이터가 필요하신가요? 엑셀은 무료로 ' + LIMIT + '건까지 받을 수 있어요.</span><a href="' + askUrl(topic) + '">기업용 문의 →</a>';
    host.insertAdjacentElement('afterend', note);
  };
})();

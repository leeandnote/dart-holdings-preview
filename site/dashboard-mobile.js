// 공시 대시보드 모바일: 카드 눌러 펼치기, 설명 글 접기, 페이지 크기 표시 맞추기
(() => {
  const mobile = () => matchMedia('(max-width: 760px)').matches;
  document.addEventListener('click', ev => {
    if (!mobile()) return;
    if (ev.target.closest('a, button, select, input, label')) return;
    const card = ev.target.closest('.holdingCard.holdingCardStack, .contractMobileCard');
    if (card) { card.classList.toggle('is-open'); return; }
    const head = ev.target.closest('.infoEssay .dm-fold > h2, .infoEssay .dm-fold > h3');
    if (head) head.parentElement.classList.toggle('is-open');
  });
  const ready = () => {
    document.querySelectorAll('.infoEssay .infoEssayCard, .infoEssay article').forEach(block => { if (block.querySelector(':scope > h2, :scope > h3')) block.classList.add('dm-fold'); });
    if (mobile()) document.querySelectorAll('select.pageSizeSelect').forEach(s => { if (s.value === '20' && !/pageSize=/.test(location.search)) s.value = '10'; });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();

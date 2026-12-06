// 메인 "사이트 둘러보기": 5초마다 다음 단계로, 화면에 보일 때만 재생, 움직임 줄이기 설정이면 자동 재생하지 않음
const tour = document.querySelector('#home-tour');
// 한 화면(차트 타임라인)만 있으면 점이 차례로 나타나는 애니메이션만 한 번
if (tour?.classList.contains('home-tour--single')) tour.querySelector('[data-panel]')?.classList.add('is-in');
else if (tour) {
  const views = [...tour.querySelectorAll('[data-step]')];
  const panels = [...tour.querySelectorAll('[data-panel]')];
  const captions = [...tour.querySelectorAll('[data-caption]')];
  const gos = [...tour.querySelectorAll('[data-go]')];
  const segs = [...tour.querySelectorAll('[data-seg] b')];
  const count = tour.querySelector('.home-tour__count b');
  const pauseBtn = tour.querySelector('.home-tour__pause');
  // 선 그리기(약 2초) 뒤 아래 목록을 한 줄씩 짚으며 차트의 그날 위치를 점선으로 표시
  const DRAW = 2000, FOCUS = 1700;
  const rowsOf = panels.map(p => [...p.querySelectorAll('.home-tour__row[data-x]')]);
  const guides = panels.map(p => p.querySelector('.home-tour__guide'));
  const durOf = k => Math.max(5000, DRAW + rowsOf[k].length * FOCUS + 300);
  const n = panels.length;
  let focused = -2;
  function focus(k, f) {
    if (f === focused) return; focused = f;
    rowsOf[k].forEach((r, j) => r.classList.toggle('is-focus', j === f));
    const g = guides[k]; if (!g) return;
    const r = rowsOf[k][f];
    if (!r) { g.classList.remove('is-on'); return; }
    g.style.left = r.dataset.x + '%'; g.style.setProperty('--y', r.dataset.y + '%'); g.classList.toggle('is-left', Number(r.dataset.x) > 60); const b = g.querySelector('b'); if (b) b.textContent = r.querySelector('b')?.textContent.slice(5) || ''; g.classList.add('is-on');
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let step = 0, elapsed = 0, paused = reduced, visible = false, last = performance.now();

  function show(i) {
    step = (i + n) % n; elapsed = 0;
    views.forEach((v, k) => v.setAttribute('aria-pressed', String(k === step)));
    [panels, captions, gos].forEach(list => list.forEach((el, k) => { el.hidden = k !== step; }));
    panels[step].classList.remove('is-in'); void panels[step].offsetWidth; panels[step].classList.add('is-in');
    segs.forEach((s, k) => { s.style.width = k < step ? '100%' : '0%'; });
    count.textContent = String(step + 1).padStart(2, '0');
    rowsOf.flat().forEach(r => r.classList.remove('is-focus')); guides.forEach(g => g?.classList.remove('is-on')); focused = -1;
  }
  function setPaused(p) {
    paused = p;
    pauseBtn.textContent = p ? '▶' : 'Ⅱ';
    pauseBtn.setAttribute('aria-label', p ? '재생' : '일시정지');
  }
  function tick(now) {
    const dt = now - last; last = now;
    if (!paused && visible) {
      elapsed += dt;
      const D = durOf(step);
      segs[step].style.width = Math.min(100, (elapsed / D) * 100) + '%';
      focus(step, elapsed < DRAW ? -1 : Math.min(rowsOf[step].length - 1, Math.floor((elapsed - DRAW) / FOCUS)));
      if (elapsed >= D) show(step + 1);
    }
    requestAnimationFrame(tick);
  }
  views.forEach((v, k) => v.addEventListener('click', () => show(k)));
  tour.querySelector('.home-tour__next').addEventListener('click', () => show(step + 1));
  pauseBtn.addEventListener('click', () => setPaused(!paused));
  // 키보드로 들어왔을 때만 멈춤 (마우스로 단계를 누르면 그 단계부터 계속 재생)
  tour.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) setPaused(true); });
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, {threshold: 0.35}).observe(tour);
  setPaused(paused);
  show(0);
  requestAnimationFrame(tick);
}

// 메인 검색: 차트 타임라인이 있는 종목은 바로 그 페이지로, 아니면 기존 검색으로
{
  const form = document.querySelector('.home-hero__search');
  const list = JSON.parse(document.querySelector('#home-hero-stocks')?.textContent || '[]');
  form?.addEventListener('submit', ev => {
    const v = form.q.value.trim().replace(/\s*\(\d{6}\)$/, '');
    const hit = list.find(([c, n]) => v === c || v === n) || list.find(([, n]) => n.replace(/\s/g, '') === v.replace(/\s/g, ''));
    if (hit) { ev.preventDefault(); location.href = `/stock/${hit[0]}/#trend`; }
  });
}

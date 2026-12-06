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
  const DURATION = 5000, n = panels.length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let step = 0, elapsed = 0, paused = reduced, visible = false, last = performance.now();

  function show(i) {
    step = (i + n) % n; elapsed = 0;
    views.forEach((v, k) => v.setAttribute('aria-pressed', String(k === step)));
    [panels, captions, gos].forEach(list => list.forEach((el, k) => { el.hidden = k !== step; }));
    panels[step].classList.remove('is-in'); void panels[step].offsetWidth; panels[step].classList.add('is-in');
    segs.forEach((s, k) => { s.style.width = k < step ? '100%' : '0%'; });
    count.textContent = String(step + 1).padStart(2, '0');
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
      segs[step].style.width = Math.min(100, (elapsed / DURATION) * 100) + '%';
      if (elapsed >= DURATION) show(step + 1);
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

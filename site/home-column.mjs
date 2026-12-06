// 메인: 띠의 날짜를 "오늘/어제/N일 전"으로, 점 내비는 지금 보고 있는 섹션을 표시
const KST = 9 * 3600000;
const today = Math.floor((Date.now() + KST) / 86400000);
for (const t of document.querySelectorAll('.home-ticker time[datetime]')) {
  const day = Math.floor(Date.parse(t.getAttribute('datetime') + 'T00:00:00Z') / 86400000);
  const diff = today - day;
  if (diff === 0) t.textContent = '오늘';
  else if (diff === 1) t.textContent = '어제';
  else if (diff > 1 && diff < 7) t.textContent = `${diff}일 전`;
}

// 띠 속도: 내용 길이와 상관없이 일정한 속도(초당 약 40px)
const track = document.querySelector('.home-ticker__track');
const group = document.querySelector('.home-ticker__group');
if (track && group) track.style.setProperty('--ticker-duration', `${Math.max(30, Math.round(group.scrollWidth / 40))}s`);

const links = [...document.querySelectorAll('.home-dots a[data-dot]')];
const sections = links.map(a => document.getElementById(a.dataset.dot)).filter(Boolean);
if (links.length && 'IntersectionObserver' in window) {
  const visible = new Map();
  const update = () => {
    let best = null, top = Infinity;
    for (const [id, y] of visible) if (y < top) { top = y; best = id; }
    if (!best) return;
    for (const a of links) a.toggleAttribute('aria-current', a.dataset.dot === best);
  };
  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (en.isIntersecting) visible.set(en.target.id, Math.abs(en.boundingClientRect.top));
      else visible.delete(en.target.id);
    }
    update();
  }, {rootMargin: '-35% 0px -55% 0px'});
  sections.forEach(s => io.observe(s));
  links[0].setAttribute('aria-current', '');
}

// 메인 탭(인사이트·등락 종목): 탭 묶음마다 따로
for (const list of document.querySelectorAll('.home-column [role="tablist"]')) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const select = t => {
    for (const x of tabs) {
      const on = x === t;
      x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls'))?.toggleAttribute('hidden', !on);
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', ev => {
      const k = {ArrowRight: 1, ArrowLeft: -1}[ev.key];
      if (!k) return;
      ev.preventDefault(); const n = tabs[(i + k + tabs.length) % tabs.length]; select(n); n.focus();
    });
  });
}

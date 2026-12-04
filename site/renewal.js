(() => {
  document.querySelectorAll('.rn-table-scroll').forEach(wrap => {
    const hint = document.createElement('span');
    hint.className = 'rn-table-hint';
    hint.textContent = '↔';
    hint.setAttribute('role', 'img');
    hint.setAttribute('aria-label', '표를 좌우로 스크롤할 수 있습니다');
    wrap.before(hint);
    const measure = () => { hint.hidden = wrap.scrollWidth <= wrap.clientWidth + 1; };
    measure();
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(wrap);
  });
  const banner = document.querySelector('#rn-announcement');
  try { if (Number(localStorage.getItem('rn.banner.until')) > Date.now()) banner.hidden = true; } catch {}
  const header = document.querySelector('#rn-header');
  document.querySelectorAll('#rn-navigation a').forEach(a => {
    const route = a.getAttribute('href').replace(/\/$/, '');
    if (location.pathname.replace(/\/$/, '') === route || (route === '/blog' && location.pathname.startsWith('/blog/'))) a.setAttribute('aria-current', 'page');
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-rn]');
    if (!button) return;
    switch (button.dataset.rn) {
      case 'dismiss-banner':
        banner.hidden = true;
        try { localStorage.setItem('rn.banner.until', Date.now() + 7 * 86400000); } catch {}
        break;
      case 'top': window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}); break;
      case 'menu': {
        const open = header.classList.toggle('rn-menu-open');
        button.setAttribute('aria-expanded', String(open)); break;
      }
      case 'search': document.querySelector('#rn-search').showModal(); break;
      case 'social': document.querySelector('#rn-social').showModal(); break;
      case 'close': button.closest('dialog').close(); break;
      case 'dismiss-cta': button.closest('.rn-scroll-cta').remove(); break;
    }
  });
  document.querySelectorAll('.rn-dialog').forEach(dialog => dialog.addEventListener('click', e => {
    if(e.target !== dialog) return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
  }));
  const tocLinks=[...document.querySelectorAll('.rn-toc a,.rn-mobile-toc a')];
  const sections=[...new Set(tocLinks.map(a=>document.getElementById(a.hash.slice(1))).filter(Boolean))];
  let queued=false;
  function updateReadingPosition(){
    queued=false;
    if(!sections.length)return;
    let active=sections[0];
    for(const section of sections)if(section.getBoundingClientRect().top<=120)active=section;
    for(const link of tocLinks){
      if(link.hash==='#'+active.id)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  }
  addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(updateReadingPosition);}},{passive:true});
  addEventListener('resize',updateReadingPosition);
  updateReadingPosition();
  let last=scrollY;
  addEventListener('scroll',()=>{
    const cta=document.querySelector('.rn-scroll-cta'),body=document.querySelector('[data-rn-article] .articleBody');
    if(cta&&body){const r=body.getBoundingClientRect();cta.hidden=(innerHeight-r.top)/r.height<0.7;}
    const bar=document.querySelector('.rn-mobile-bar');
    if(Math.abs(scrollY-last)<12) return;
    bar?.classList.toggle('rn-bar-hidden',scrollY>last && scrollY>180 && !bar.contains(document.activeElement));
    last=scrollY;
  },{passive:true});
})();

(() => {
  // 2026-12 리뉴얼: 공시 드롭다운 (마우스 올리면 열림, 키보드·터치는 클릭, Esc로 닫힘)
  document.querySelectorAll('.rn-nav-group').forEach(group => {
    const toggle = group.querySelector('.rn-nav-toggle');
    let timer;
    const set = open => { clearTimeout(timer); group.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', String(open)); };
    group.addEventListener('mouseenter', () => set(true));
    // 버튼에서 드롭다운으로 대각선으로 움직일 때 바로 닫히지 않게 잠깐 기다린다
    group.addEventListener('mouseleave', () => { clearTimeout(timer); timer = setTimeout(() => set(false), 300); });
    toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
    group.addEventListener('keydown', e => { if (e.key === 'Escape') { set(false); toggle.focus(); } });
    group.addEventListener('focusout', e => { if (!group.contains(e.relatedTarget)) set(false); });
    if (group.querySelector('.rn-subnav a[aria-current]')) group.classList.add('is-current');
  });
  if (location.pathname.startsWith('/stock/')) document.querySelector('#rn-navigation > a[href="/stocks/"]')?.setAttribute('aria-current', 'page');
})();

// 주가동향: 날짜마다 점 하나(여러 건이면 숫자), hover 요약, 클릭하면 그날의 공시·뉴스 전체, 3개월·1년 전환, 유형 필터
const root = document.querySelector('.trend');
if (root) {
  const data = JSON.parse(document.getElementById('trend-data').textContent);
  const {prices, ranges, events} = data;
  const priority = data.priority || [];
  const closes = prices.map(p => p[1]);
  const plot = root.querySelector('.trend-chart__plot');
  const layer = root.querySelector('.trend-marks');
  const tip = root.querySelector('.trend-tip');
  const guide = root.querySelector('.trend-chart__guide');
  const detail = root.querySelector('.trend-detail');
  const [area, line] = root.querySelectorAll('.trend-chart__area, .trend-chart__line');
  const yLabels = root.querySelectorAll('.trend-chart__y span');
  const xLabels = root.querySelector('.trend-chart__x');
  const rows = [...root.querySelectorAll('.trend-row[data-ev]')];
  const off = new Set();
  let range = data.range, selectedPi = null, marks = [];
  const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const tone = v => (v.startsWith('+') ? 'is-up' : v.startsWith('-') ? 'is-down' : '');
  const dot = d => d.replaceAll('-', '.');
  const won = v => Math.round(v).toLocaleString('ko-KR');
  const safeUrl = u => (/^https?:\/\//i.test(u) ? esc(u) : '#');
  const rank = t => { const i = priority.indexOf(t); return i < 0 ? 99 : i; };
  // 그날과 다음 날 기사로 네이버 뉴스 검색 (사이트에는 기사를 저장하지 않음)
  const newsSearch = (name, d) => { const d2 = new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10); const a = dot(d), b = dot(d2); return esc(`https://search.naver.com/search.naver?where=news&query=${encodeURIComponent('"' + name + '"')}&sort=0&pd=3&ds=${a}&de=${b}&nso=so%3Ar%2Cp%3Afrom${a.replaceAll('.', '')}to${b.replaceAll('.', '')}`); };
  guide.style.display = 'none';

  // 날짜(차트 위치)별로 묶기: 보이는 유형만
  const groupsNow = () => {
    const m = new Map();
    events.forEach((ev, j) => {
      if (ev.pi < 0 || off.has(ev.type)) return;
      if (!m.has(ev.pi)) m.set(ev.pi, []);
      m.get(ev.pi).push(j);
    });
    for (const list of m.values()) list.sort((a, b) => rank(events[a].type) - rank(events[b].type));
    return m;
  };

  const gapPath = root.querySelector('.trend-chart__gap');
  const DAY = 86400000, GAP_DAYS = 10;
  function render() {
    plot.classList.toggle('is-dense', ranges[range] > 120); // 1년: 점을 작게, 숫자는 숨김
    const days = ranges[range], end = Date.parse(prices.at(-1)[0]), from = end - days * DAY;
    let start = prices.findIndex(p => Date.parse(p[0]) >= from);
    if (start < 0) start = 0;
    const c = prices.slice(start), t0 = Date.parse(c[0][0]), span = end - t0 || 1;
    const W = 1000, H = 300, PAD = 12, vals = c.map(p => p[1]), min = Math.min(...vals), max = Math.max(...vals);
    const X = k => ((Date.parse(c[k][0]) - t0) / span) * W, Y = v => H - PAD - ((v - min) / (max - min || 1)) * (H - PAD * 2);
    let solid = '', gaps = '', full = '';
    c.forEach((p, k) => {
      const pt = `${X(k).toFixed(1)} ${Y(p[1]).toFixed(1)}`, gap = k > 0 && Date.parse(p[0]) - Date.parse(c[k - 1][0]) > GAP_DAYS * DAY;
      full += `${k ? 'L' : 'M'}${pt} `;
      solid += `${k && !gap ? 'L' : 'M'}${pt} `;
      if (gap) gaps += `M${X(k - 1).toFixed(1)} ${Y(c[k - 1][1]).toFixed(1)} L${pt} `;
    });
    line.setAttribute('d', solid.trim());
    area.setAttribute('d', full.trim() + ' L1000 300 L0 300 Z');
    if (gapPath) gapPath.setAttribute('d', gaps.trim());
    [max, (max + min) / 2, min].forEach((v, k) => { yLabels[k].textContent = won(v); });
    const label = days > 120 ? s => dot(s.slice(0, 7)) : s => dot(s.slice(5));
    xLabels.innerHTML = [0, 0.25, 0.5, 0.75, 1].map(t => `<span>${label(new Date(t0 + t * span + 9 * 3600000).toISOString().slice(0, 10))}</span>`).join('');
    const frag = document.createDocumentFragment();
    marks = [];
    for (const [pi, list] of groupsNow()) {
      const i = pi - start;
      if (i < 0 || i >= c.length) continue;
      const lead = events[list[0]], n = list.length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'trend-mark' + (n > 1 ? ' is-multi' : '') + (pi === selectedPi ? ' is-selected' : '');
      b.style.setProperty('--ev', lead.color);
      b.style.left = (X(i) / 10).toFixed(2) + '%';
      b.style.top = ((Y(c[i][1]) / H) * 100).toFixed(2) + '%';
      b.dataset.pi = pi;
      if (n > 1) b.textContent = n > 9 ? '9+' : String(n);
      b.setAttribute('aria-label', `${dot(lead.date)} ${n > 1 ? `이벤트 ${n}건: ` : ''}${lead.summary}`);
      b.addEventListener('mouseenter', () => highlight(pi, true));
      b.addEventListener('mouseleave', () => highlight(pi, false));
      b.addEventListener('focus', () => highlight(pi, true));
      b.addEventListener('blur', () => highlight(pi, false));
      b.addEventListener('click', () => select(pi));
      frag.append(b);
      marks.push(b);
    }
    layer.replaceChildren(frag);
    rows.forEach(r => { r.hidden = off.has(r.dataset.type); });
  }

  const listOf = pi => (groupsNow().get(pi) || []);
  const markOf = pi => marks.find(m => Number(m.dataset.pi) === pi);
  const newsList = list => `<ul class="trend-detail__news">${list.map(n => `<li><a href="${safeUrl(n.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(n.title)}</a>${n.publisher ? `<small>${esc(n.publisher)}</small>` : ''}</li>`).join('')}</ul>`;

  function highlight(pi, on) {
    const m = markOf(pi), ids = listOf(pi);
    m?.classList.toggle('is-hover', on);
    rows.forEach(r => { if (ids.includes(Number(r.dataset.ev))) r.classList.toggle('is-hover', on); });
    if (!on || !m) { tip.hidden = true; guide.style.display = 'none'; return; }
    const left = parseFloat(m.style.left), top = parseFloat(m.style.top), first = events[ids[0]];
    const items = ids.slice(0, 4).map(j => { const ev = events[j]; return `<li><span class="trend-tip__tag" style="--ev:${ev.color}">${esc(ev.type)}</span>${esc(ev.summary)}</li>`; }).join('');
    tip.innerHTML = `<div class="trend-tip__meta"><span>${dot(first.date)}</span>${ids.length > 1 ? `<span>이벤트 ${ids.length}건</span>` : ''}</div>
      <ul class="trend-tip__events">${items}</ul>${ids.length > 4 ? `<p class="trend-tip__news">외 ${ids.length - 4}건</p>` : ''}
      <small>다음 날 주가 <b class="${tone(first.d1)}">${esc(first.d1)}</b> · 클릭하면 자세히</small>`;
    tip.style.left = left + '%';
    tip.style.top = top + '%';
    tip.dataset.x = left > 72 ? 'end' : left < 22 ? 'start' : 'mid';
    tip.dataset.y = top < 50 ? 'below' : 'above';
    tip.hidden = false;
    guide.setAttribute('x1', left * 10);
    guide.setAttribute('x2', left * 10);
    guide.style.display = '';
  }

  function select(pi) {
    selectedPi = pi;
    marks.forEach(m => m.classList.toggle('is-selected', Number(m.dataset.pi) === pi));
    const ids = listOf(pi);
    rows.forEach(r => r.classList.toggle('is-selected', ids.includes(Number(r.dataset.ev))));
    const box = root.querySelector('.trend-list__rows'), on = rows.find(r => r.classList.contains('is-selected'));
    if (box && on && (on.offsetTop < box.scrollTop || on.offsetTop > box.scrollTop + box.clientHeight - 40)) box.scrollTop = on.offsetTop - 8;
    if (!ids.length) { detail.innerHTML = ''; return; }
    const first = events[ids[0]];
    const blocks = ids.map(j => {
      const ev = events[j];
      if (ev.kind === 'news') return `<div class="trend-detail__block"><h4><span class="trend-tip__tag" style="--ev:${ev.color}">뉴스</span> 이날 나온 기사</h4>${newsList(ev.news)}</div>`;
      if (ev.kind === 'memo') return `<div class="trend-detail__block trend-detail__memo"><h4><span class="trend-tip__tag" style="--ev:${ev.color}">메모</span> ${esc(ev.summary)}</h4>${ev.url ? `<a class="trend-detail__src" href="${safeUrl(ev.url)}" target="_blank" rel="noopener noreferrer nofollow">${ev.source ? esc(ev.source) + ' ' : ''}원문 보기 →</a>` : ''}</div>`;
      if (ev.kind === 'move') return `<div class="trend-detail__block"><h4><span class="trend-tip__tag" style="--ev:${ev.color}">급등락</span> ${esc(ev.summary)}</h4>${ev.lines.length ? `<ul class="trend-detail__lines">${ev.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}<p class="trend-detail__hint">이날은 공시가 없었어요. ${ev.why === '이 종목만 움직임' ? '시장과 비슷한 종목은 조용했던 날이라, 아래 링크에서 그날 기사를 확인해 보세요.' : '아래 링크에서 그날 기사를 확인할 수 있어요.'}</p></div>`;
      const lines = ev.lines.map(l => `<li>${esc(l)}</li>`).join('') + (ev.more ? `<li class="is-more">외 ${ev.more}건은 DART 원문에서 확인할 수 있어요</li>` : '');
      return `<div class="trend-detail__block"><h4><span class="trend-tip__tag" style="--ev:${ev.color}">${esc(ev.type)}</span> ${esc(ev.summary)}</h4>${lines ? `<ul class="trend-detail__lines">${lines}</ul>` : ''}<a class="trend-detail__src" href="${safeUrl(ev.url)}" target="_blank" rel="noopener noreferrer">DART 원문 보기 →</a></div>`;
    }).join('');
    detail.innerHTML = `<header><time>${dot(first.date)}</time><span>${ids.length > 1 ? `이날 이벤트 ${ids.length}건` : ''}</span></header>
      <h3>${esc(first.summary)}</h3>${blocks}
      <p class="trend-detail__price">주가 · 이벤트 전 5일 <b>${esc(first.pre5)}</b> · 다음 날 <b class="${tone(first.d1)}">${esc(first.d1)}</b></p>
      ${data.name ? `<a class="trend-detail__search" href="${newsSearch(data.name, first.date)}" target="_blank" rel="noopener noreferrer nofollow">이날 ${esc(data.name)} 뉴스 네이버에서 보기 →</a>` : ''}`;
  }

  rows.forEach(r => {
    const pi = events[Number(r.dataset.ev)].pi;
    r.addEventListener('mouseenter', () => highlight(pi, true));
    r.addEventListener('mouseleave', () => highlight(pi, false));
    r.addEventListener('click', () => { select(pi); plot.scrollIntoView({block: 'nearest', behavior: 'smooth'}); });
  });

  const latestPi = () => { const keys = [...groupsNow().keys()]; return keys.length ? Math.max(...keys) : null; };

  root.querySelectorAll('[data-filter]').forEach(chip => chip.addEventListener('click', () => {
    const on = chip.getAttribute('aria-pressed') !== 'true';
    chip.setAttribute('aria-pressed', String(on));
    if (on) off.delete(chip.dataset.filter); else off.add(chip.dataset.filter);
    render();
    if (selectedPi !== null) select(listOf(selectedPi).length ? selectedPi : latestPi());
  }));

  root.querySelectorAll('[data-range]').forEach(btn => btn.addEventListener('click', () => {
    range = btn.dataset.range;
    root.querySelectorAll('[data-range]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    render();
  }));

  render();
  // 주소가 #trend-2026-12-04 처럼 날짜로 끝나면 그날을 바로 선택 (메인·등락 종목 페이지에서 넘어올 때)
  const want = (location.hash.match(/^#trend-(\d{4}-\d{2}-\d{2})$/) || [])[1];
  const hit = want ? events.find(ev => ev.date === want && ev.pi >= 0) : null;
  const pi0 = hit ? hit.pi : latestPi();
  if (pi0 !== null) select(pi0);
  if (want) requestAnimationFrame(() => root.scrollIntoView({block: 'start'}));
}

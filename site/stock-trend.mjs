// 주가동향: 구간 전환(3개월·1년), 차트 점·뉴스 띠 hover 요약, 타임라인 연동 강조, 클릭하면 "그날 무슨 일이 있었나" 상세
// 좌표 계산은 stock_trend.mjs의 trendGeometry와 같은 규칙을 따른다.
const root = document.querySelector('.trend');
if (root) {
  const data = JSON.parse(document.getElementById('trend-data').textContent);
  const {prices, ranges, events} = data;
  const closes = prices.map(p => p[1]);
  const tip = root.querySelector('.trend-tip');
  const guide = root.querySelector('.trend-chart__guide');
  const detail = root.querySelector('.trend-detail');
  const [area, line] = root.querySelectorAll('.trend-chart__area, .trend-chart__line');
  const yLabels = root.querySelectorAll('.trend-chart__y span');
  const xLabels = root.querySelector('.trend-chart__x');
  const marks = [...root.querySelectorAll('.trend-mark')];
  const ticks = [...root.querySelectorAll('.trend-news-tick')];
  const rows = [...root.querySelectorAll('.trend-row[data-ev]')];
  const pins = [...marks, ...ticks];
  const off = new Set();
  let range = data.range;
  const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const tone = v => (v.startsWith('+') ? 'is-up' : v.startsWith('-') ? 'is-down' : '');
  const dot = d => d.replaceAll('-', '.');
  const won = v => Math.round(v).toLocaleString('ko-KR');
  const pinOf = j => pins.find(m => Number(m.dataset.ev) === j);
  const safeUrl = u => (/^https?:\/\//i.test(u) ? esc(u) : '#');
  guide.style.display = 'none';

  function render() {
    const days = ranges[range], start = Math.max(0, closes.length - days), c = closes.slice(start);
    const W = 1000, H = 300, PAD = 12, min = Math.min(...c), max = Math.max(...c);
    const X = i => (i / (c.length - 1)) * W, Y = v => H - PAD - ((v - min) / (max - min || 1)) * (H - PAD * 2);
    const d = c.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
    line.setAttribute('d', d);
    area.setAttribute('d', d + ' L1000 300 L0 300 Z');
    [max, (max + min) / 2, min].forEach((v, k) => { yLabels[k].textContent = won(v); });
    const label = days > 100 ? s => dot(s.slice(0, 7)) : s => dot(s.slice(5));
    xLabels.innerHTML = [0, 0.25, 0.5, 0.75, 1].map(t => `<span>${label(prices[start + Math.round(t * (c.length - 1))][0])}</span>`).join('');
    const seen = new Map();
    pins.forEach(m => {
      const ev = events[m.dataset.ev], i = ev.pi - start;
      const show = ev.pi >= 0 && i >= 0 && !off.has(ev.type);
      m.hidden = !show;
      if (!show) return;
      m.style.left = (X(i) / 10).toFixed(2) + '%';
      if (ev.kind === 'news') return;
      const stack = seen.get(i) || 0;
      seen.set(i, stack + 1);
      m.style.top = ((Y(c[i]) / H) * 100).toFixed(2) + '%';
      m.style.setProperty('--stack', stack);
    });
    rows.forEach(r => { r.hidden = off.has(r.dataset.type); });
  }

  const newsList = (list, cls) => (list.length ? `<ul class="${cls}">${list.map(n => `<li><a href="${safeUrl(n.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(n.title)}</a>${n.publisher ? `<small>${esc(n.publisher)}</small>` : ''}</li>`).join('')}</ul>` : '');

  function highlight(j, on) {
    const m = pinOf(j);
    m?.classList.toggle('is-hover', on);
    rows.forEach(r => { if (Number(r.dataset.ev) === j) r.classList.toggle('is-hover', on); });
    if (!on || !m || m.hidden) { tip.hidden = true; guide.style.display = 'none'; return; }
    const ev = events[j], left = parseFloat(m.style.left);
    const top = ev.kind === 'news' ? 100 : parseFloat(m.style.top) - Number(m.style.getPropertyValue('--stack') || 0) * 6;
    const lines = ev.lines.slice(0, 3).map(l => `<li>${esc(l)}</li>`).join('');
    tip.innerHTML = `<div class="trend-tip__meta"><span class="trend-tip__tag" style="--ev:${ev.color}">${esc(ev.type)}</span><span>${dot(ev.date)}</span></div>
      <strong>${esc(ev.summary)}</strong>${lines ? `<ul class="trend-tip__lines">${lines}</ul>` : ''}
      ${ev.kind === 'disclosure' && ev.news.length ? `<p class="trend-tip__news">뉴스 · ${esc(ev.news[0].title)}</p>` : ''}
      ${ev.kind === 'news' && ev.news.length > 1 ? `<p class="trend-tip__news">외 ${ev.news.length - 1}건</p>` : ''}
      <small>다음 날 주가 <b class="${tone(ev.d1)}">${esc(ev.d1)}</b> · 클릭하면 자세히</small>`;
    tip.style.left = left + '%';
    tip.style.top = top + '%';
    tip.dataset.x = left > 72 ? 'end' : left < 22 ? 'start' : 'mid';
    tip.dataset.y = top < 50 ? 'below' : 'above';
    tip.hidden = false;
    guide.setAttribute('x1', left * 10);
    guide.setAttribute('x2', left * 10);
    guide.style.display = '';
  }

  function select(j) {
    pins.forEach(m => m.classList.toggle('is-selected', Number(m.dataset.ev) === j));
    rows.forEach(r => r.classList.toggle('is-selected', Number(r.dataset.ev) === j));
    const ev = events[j];
    if (!ev) { detail.innerHTML = ''; return; }
    const lines = ev.lines.map(l => `<li>${esc(l)}</li>`).join('') + (ev.more ? `<li class="is-more">외 ${ev.more}건은 DART 원문에서 확인할 수 있어요</li>` : '');
    detail.innerHTML = `<header><span class="trend-tip__tag" style="--ev:${ev.color}">${esc(ev.type)}</span><time>${dot(ev.date)}</time></header>
      <h3>${esc(ev.summary)}</h3>
      ${lines && ev.kind === 'disclosure' ? `<div class="trend-detail__block"><h4>공시 내용</h4><ul class="trend-detail__lines">${lines}</ul><a class="trend-detail__src" href="${safeUrl(ev.url)}" target="_blank" rel="noopener noreferrer">DART 원문 보기 →</a></div>` : ''}
      ${ev.news.length ? `<div class="trend-detail__block"><h4>${ev.kind === 'news' ? '이날 나온 뉴스' : '같은 날·다음 날 뉴스'}</h4>${newsList(ev.news, 'trend-detail__news')}</div>` : (ev.kind === 'disclosure' ? '<p class="trend-detail__empty">이 무렵 모아 둔 뉴스가 아직 없어요.</p>' : '')}
      <p class="trend-detail__price">주가 · 이벤트 전 5일 <b>${esc(ev.pre5)}</b> · 다음 날 <b class="${tone(ev.d1)}">${esc(ev.d1)}</b></p>`;
  }

  [...pins, ...rows].forEach(el => {
    const j = Number(el.dataset.ev);
    el.addEventListener('mouseenter', () => highlight(j, true));
    el.addEventListener('mouseleave', () => highlight(j, false));
    el.addEventListener('focus', () => highlight(j, true));
    el.addEventListener('blur', () => highlight(j, false));
    el.addEventListener('click', () => select(j));
  });

  root.querySelectorAll('[data-filter]').forEach(chip => chip.addEventListener('click', () => {
    const on = chip.getAttribute('aria-pressed') !== 'true';
    chip.setAttribute('aria-pressed', String(on));
    if (on) off.delete(chip.dataset.filter); else off.add(chip.dataset.filter);
    render();
  }));

  root.querySelectorAll('[data-range]').forEach(btn => btn.addEventListener('click', () => {
    range = btn.dataset.range;
    root.querySelectorAll('[data-range]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    render();
  }));

  render();
  const latest = events.reduce((best, ev, j) => (ev.pi >= 0 && ev.kind === 'disclosure' ? j : best), -1);
  if (latest >= 0) select(latest);
}

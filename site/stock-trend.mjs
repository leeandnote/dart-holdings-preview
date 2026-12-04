// 주가동향: 구간 전환(3개월·1년), 차트 점 hover 요약 카드, 타임라인 연동 강조, 클릭 상세, 유형 필터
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
  const rows = [...root.querySelectorAll('.trend-row[data-ev]')];
  const off = new Set();
  let range = data.range;
  const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const tone = v => (v.startsWith('+') ? 'is-up' : v.startsWith('-') ? 'is-down' : '');
  const dot = d => d.replaceAll('-', '.');
  const won = v => Math.round(v).toLocaleString('ko-KR');
  const markOf = j => marks.find(m => Number(m.dataset.ev) === j);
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
    marks.forEach(m => {
      const ev = events[m.dataset.ev], i = ev.pi - start;
      const show = ev.pi >= 0 && i >= 0 && !off.has(ev.type);
      m.hidden = !show;
      if (!show) return;
      const stack = seen.get(i) || 0;
      seen.set(i, stack + 1);
      m.style.left = (X(i) / 10).toFixed(2) + '%';
      m.style.top = ((Y(c[i]) / H) * 100).toFixed(2) + '%';
      m.style.setProperty('--stack', stack);
    });
    rows.forEach(r => { r.hidden = off.has(r.dataset.type); });
  }

  function highlight(j, on) {
    const m = markOf(j);
    m?.classList.toggle('is-hover', on);
    rows.forEach(r => { if (Number(r.dataset.ev) === j) r.classList.toggle('is-hover', on); });
    if (!on || !m || m.hidden) { tip.hidden = true; guide.style.display = 'none'; return; }
    const ev = events[j], left = parseFloat(m.style.left), top = parseFloat(m.style.top) - Number(m.style.getPropertyValue('--stack') || 0) * 6;
    tip.innerHTML = `<div class="trend-tip__meta"><span class="trend-tip__tag" style="--ev:${ev.color}">${esc(ev.type)}</span><span>${dot(ev.date)}</span></div>
      <strong>${esc(ev.title)}</strong>${ev.note ? `<p>${esc(ev.note)}</p>` : ''}
      <div class="trend-tip__stats"><span>이벤트 전 5일 <b>${esc(ev.pre5)}</b></span><span>다음 날 <b class="${tone(ev.d1)}">${esc(ev.d1)}</b></span></div>
      <small>클릭하면 아래에서 자세히 볼 수 있어요</small>`;
    tip.style.left = left + '%';
    tip.style.top = top + '%';
    tip.dataset.x = left > 78 ? 'end' : left < 18 ? 'start' : 'mid';
    tip.dataset.y = top < 45 ? 'below' : 'above';
    tip.hidden = false;
    guide.setAttribute('x1', left * 10);
    guide.setAttribute('x2', left * 10);
    guide.style.display = '';
  }

  function select(j) {
    marks.forEach(m => m.classList.toggle('is-selected', Number(m.dataset.ev) === j));
    rows.forEach(r => r.classList.toggle('is-selected', Number(r.dataset.ev) === j));
    const ev = events[j];
    if (!ev) { detail.innerHTML = ''; return; }
    detail.innerHTML = `<header><span class="trend-tip__tag" style="--ev:${ev.color}">${esc(ev.type)}</span>
      <div><p>${dot(ev.date)} · DART</p><h3>${esc(ev.title)}</h3>${ev.note ? `<p>${esc(ev.note)}</p>` : ''}</div>
      <a href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer">원문 보기 →</a></header>
      <dl class="trend-stats">
        <div><dt>이벤트 전 5일</dt><dd>${esc(ev.pre5)}</dd></div>
        <div><dt>다음 날</dt><dd class="${tone(ev.d1)}">${esc(ev.d1)}</dd></div>
        <div class="is-locked"><dt>5일 후</dt><dd>멤버십</dd></div>
        <div class="is-locked"><dt>20일 후</dt><dd>멤버십</dd></div>
      </dl>
      <p class="trend-pro">5일·20일 뒤 변화와 같은 유형 공시의 시장 평균 비교는 멤버십으로 준비 중이에요.</p>`;
  }

  [...marks, ...rows].forEach(el => {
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
  const latest = events.reduce((best, ev, j) => (ev.pi >= 0 ? j : best), -1);
  if (latest >= 0) select(latest);
}

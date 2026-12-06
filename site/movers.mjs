// /movers/: 거래일 탭
const tabs = [...document.querySelectorAll('.mv-days [role="tab"]')];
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

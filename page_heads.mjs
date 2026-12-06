// 페이지 제목을 한 가지 모양(작은 영문 라벨 · 제목 · 설명)으로: 라벨이 없거나 제목이 맨몸인 페이지만 손본다
import fs from 'node:fs';
import path from 'node:path';
import {parseHTML} from 'linkedom';

const PAGES = [['stock-terms.html', 'ENCYCLOPEDIA'], ['daily/index.html', 'DAILY'], ['blog/weekly/index.html', 'WEEKLY'], ['blog/encyclopedia/index.html', 'ENCYCLOPEDIA']];

export function applyPageHeads(dir) {
  let changed = 0;
  for (const [file, label] of PAGES) {
    const f = path.join(dir, file);
    if (!fs.existsSync(f)) continue;
    const {document: d} = parseHTML(fs.readFileSync(f, 'utf8'));
    const h1 = d.querySelector('main h1');
    if (!h1) continue;
    let head = h1.parentElement;
    if (head.tagName === 'MAIN') { // 제목이 main 바로 아래 맨몸이면 header로 감싸고, 바로 뒤 설명 한 줄도 넣는다
      head = d.createElement('header');
      h1.before(head);
      const next = h1.nextElementSibling;
      head.append(h1);
      if (next?.tagName === 'P') head.append(next);
    }
    head.classList.add('rn-page-head');
    const first = head.firstElementChild;
    if (first === h1) h1.insertAdjacentHTML('beforebegin', `<p>${label}</p>`);
    else if (first?.tagName === 'P') first.textContent = label;
    fs.writeFileSync(f, d.toString());
    changed++;
  }
  return changed;
}

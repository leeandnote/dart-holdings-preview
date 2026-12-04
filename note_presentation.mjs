import {parseHTML} from 'linkedom';

export function tidyNotePresentation(html, meta) {
  const {document}=parseHTML(html);
  const article=document.querySelector('article[data-note-series]');
  if(!article)return html;
  article.querySelector('header')?.querySelectorAll('p').forEach(p=>p.remove());
  const body=article.querySelector('.articleBody');
  body.querySelectorAll('.rn-editorial-method').forEach(p=>p.remove());
  for(const p of body.querySelectorAll(':scope > p')){
    if(/^이 글은/.test(p.textContent.trim())&&/AI.*(?:작성|검증)/.test(p.textContent))p.remove();
  }
  body.querySelectorAll('figure:has(ol)').forEach(f=>f.classList.add('note-process'));
  body.querySelectorAll('table').forEach(t=>t.classList.add('note-comparison'));
  const footer=document.createElement('p');
  footer.className='note-production';
  const parts=[];
  if(meta.basis_date)parts.push(`자료 기준 ${meta.basis_date}`);
  if(meta.period_start)parts.push(`대상 기간 ${meta.period_start} ~ ${meta.period_end}`);
  if(meta.review?.status==='automated_verified')parts.push('AI 작성·자동 검증 · 개별 사람 검수 없음');
  footer.textContent=parts.join(' · ');
  if(parts.length)body.append(footer);
  const link=document.createElement('link');
  link.rel='stylesheet';link.href='/note-presentation.css';document.head.append(link);
  return document.toString();
}

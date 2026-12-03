import fs from 'node:fs';
import path from 'node:path';
import {Resvg} from '@resvg/resvg-js';
import {series,escape as e,safeSlug} from './note_series.mjs';

export function renderCover(dir,note){
  const cfg=series[note.series];if(!cfg||!safeSlug(note.slug))throw new Error('Invalid cover metadata');
  const gradient={disclosure:['#FF5000','#C23A00'],investor:['#1C64D1','#0B2E66'],basics:['#15803D','#0B4A24']}[note.series];
  const ink=gradient?'#ffffff':cfg.ink;
  const keyword=({'etf-vs-individual-stocks':'ETF와 개별주식','rights-offering-disclosure-guide':'유상증자','convertible-bond-disclosure-guide':'CB · 리픽싱','national-pension-holdings-guide':'국민연금'})[note.slug]||(note.keyword||note.title||cfg.name).split(/[?？:：]/)[0].slice(0,27);
  const lines=Array.from(keyword).reduce((a,c)=>{if(a.at(-1).length>=15)a.push('');a[a.length-1]+=c;return a;},['']).slice(0,3);
  const avatar='<path d="M70 102h120" stroke="#ff5500" stroke-width="5"/>'; // Brand accent only; no character artwork in covers.
  const grid=note.series==='calendar'?Array.from({length:7},(_,i)=>`<path d="M${80+i*110} 455v90 M80 ${455+i*15}h660" stroke="#ccd1d6"/>`).join(''):'';
  const bars=note.series==='weekly'?'<path d="M90 540v-70 M145 540v-110 M200 540v-50 M255 540v-140" stroke="#ff5500" stroke-width="28"/>':'';
  const sub=note.series==='policy'?note.basis_date?`기준일 ${note.basis_date}`:'':note.series==='investor'&&note.receiptCount?`공시 ${note.receiptCount}건`:note.series==='calendar'?note.period||'': '';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="${cfg.color}"/><text x="70" y="72" fill="${cfg.ink}" font-family="Alata" font-size="24">${e(cfg.badge)}${note.series_no?' no.'+String(note.series_no).padStart(2,'0'):''}</text><path d="M70 102h1060" stroke="${cfg.ink}" stroke-opacity=".3"/>${lines.map((line,i)=>`<text x="70" y="${210+i*78}" fill="${cfg.ink}" font-family="Noto Sans KR" font-weight="500" font-size="64">${e(line)}</text>`).join('')}${grid}${bars}${avatar}<text x="70" y="${note.series==='weekly'||note.series==='calendar'?420:490}" fill="${cfg.ink}" font-family="Noto Sans KR" font-size="26">${e(sub)}</text><text x="70" y="585" fill="${cfg.ink}" font-family="Alata" font-size="24">LEE&amp;NOTE.</text></svg>`;
  const target=path.join(dir,'assets/series');fs.mkdirSync(target,{recursive:true});
  const nameOut=`${note.slug}.png`;
  const fontFiles=['Alata-Regular.ttf','NotoSansKR-Medium.otf'].map(n=>path.join(dir,'assets/fonts',n));
  if(fontFiles.some(f=>!fs.existsSync(f)))throw new Error('Cover font missing');
  const unnumbered=svg.replace(/ no\.\d+/g,'');
  const colored=gradient?unnumbered.replace(`<rect width="1200" height="630" fill="${cfg.color}"/>`,`<defs><linearGradient id="series-bg" x2="1" y2="1"><stop stop-color="${gradient[0]}"/><stop offset="1" stop-color="${gradient[1]}"/></linearGradient></defs><rect width="1200" height="630" fill="url(#series-bg)"/>`).replaceAll(`fill="${cfg.ink}"`,`fill="${ink}"`).replaceAll(`stroke="${cfg.ink}"`,`stroke="${ink}"`):unnumbered;
  const png=new Resvg(colored.replaceAll('font-family="Noto Sans KR"','font-family="Noto Sans CJK KR"'),{font:{fontFiles,loadSystemFonts:false}}).render().asPng();
  fs.writeFileSync(path.join(target,nameOut),png);
  return `/assets/series/${nameOut}`;
}

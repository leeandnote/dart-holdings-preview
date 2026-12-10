import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Resvg} from '@resvg/resvg-js';
import {series,escape as e,safeSlug} from './note_series.mjs';
import {CATEGORIES,categoryOf} from './blog_categories.mjs';

// 썸네일 라벨은 옛 시리즈명(기초 노트·큰손 노트 등) 대신 현재 블로그 카테고리명을 쓴다.
export const coverLabels=key=>{const c=CATEGORIES[categoryOf(key)];return c?{badge:c.eyebrow,name:c.name}:{badge:series[key].badge,name:series[key].name};};

export const coverThemes={
  disclosure:{background:'#F6F1EA',ink:'#0D0D0D',accent:'#FF5000'},
  term:{background:'#FAF8F4',ink:'#0D0D0D',accent:'#92502C'},
  policy:{background:'#E7E7E3',ink:'#0D0D0D',accent:'#FF5000'},
  investor:{background:'#232727',ink:'#F6F1EA',accent:'#FF5000'},
  weekly:{background:'#0D0D0D',ink:'#F6F1EA',accent:'#FF5000'},
  basics:{background:'#FF5000',ink:'#FFFFFF',accent:'#0D0D0D'},
  calendar:{background:'#FAF8F4',ink:'#0D0D0D',accent:'#FF5000'},
};
const keywords={
  'how-to-read-dart-disclosures':'DART 공시 읽기',
  'ownership-rate-vs-share-count':'지분율과 주식 수',
  'contract-value-vs-revenue':'수주와 매출 비율',
  'biotech-clinical-trials':'바이오 임상 공시',
  'convertible-bond-refixing-guide':'CB와 리픽싱',
  'rights-offering-disclosure-guide':'유상증자 공시',
  'treasury-stock-buyback-disclosures':'자사주 취득과 소각',
  'national-pension-stock-holdings':'국민연금 지분 보고',
  'jpmorgan-five-percent-holdings':'JP모건 지분 보고',
  'samsung-electronics-executive-shareholdings':'삼성전자 임원 지분',
  'vip-asset-holdings':'VIP자산운용 지분',
};
const units=text=>Array.from(text).reduce((sum,c)=>sum+(/[\x00-\x7f]/.test(c)?0.62:1),0);
export function coverTitle(note){
  return String(keywords[note.slug]||note.keyword||note.title||series[note.series]?.name||'')
    .replace(/^\d{4}[.\-/]\d{2}[.\-/]\d{2}\s*/,'').replace(/\s*[|｜]\s*리앤노트.*$/,'')
    .replace(/[?？!！]+$/,'').replace(/\s+/g,' ').trim();
}
export function coverLayout(title){
  const chars=Array.from(title);
  let best={lines:[title],size:Math.min(76,Math.floor(1030/Math.max(1,units(title))))};
  for(let i=1;i<chars.length;i++){
    const lines=[chars.slice(0,i).join('').trim(),chars.slice(i).join('').trim()];
    if(lines.some(s=>!s))continue;
    const size=Math.min(76,Math.floor(1030/Math.max(...lines.map(units))));
    const space=chars[i-1]===' '||chars[i]===' ';
    if(size>best.size||(size===best.size&&space&&best.lines.length>1))best={lines,size};
  }
  return best;
}
export function coverSvg(note){
  const cfg=series[note.series],theme=coverThemes[note.series];
  if(!cfg||!theme||!safeSlug(note.slug))throw new Error('Invalid cover metadata');
  const label=coverLabels(note.series),{background,ink,accent}=theme,{lines,size}=coverLayout(coverTitle(note));
  const context=note.series==='calendar'||note.series==='weekly'?note.period||'':note.series==='policy'&&note.basis_date?`기준 ${note.basis_date}`:'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${background}"/><path d="M72 119h1056M72 519h1056" stroke="${ink}" stroke-opacity=".18"/><rect x="72" y="64" width="8" height="30" fill="${accent}"/><text x="98" y="88" fill="${ink}" font-family="Alata" font-size="25">${e(label.badge)}</text><text x="1128" y="88" text-anchor="end" fill="${ink}" font-family="Noto Sans CJK KR" font-size="25">${e(label.name)}</text>${lines.map((line,i)=>`<text x="72" y="${lines.length===1?323:277+i*100}" fill="${ink}" font-family="Noto Sans CJK KR" font-weight="500" font-size="${size}">${e(line)}</text>`).join('')}<path d="M72 447h72" stroke="${accent}" stroke-width="6"/><text x="72" y="488" fill="${ink}" font-family="Noto Sans CJK KR" font-size="22">${e(context)}</text><text x="72" y="579" fill="${ink}" font-family="Alata" font-size="30">LEE&amp;NOTE<tspan fill="#FF5000">.</tspan></text><text x="1128" y="578" text-anchor="end" fill="${ink}" font-family="Alata" font-size="21">leeandnote.com</text></svg>`;
}
export function renderCover(dir,note){
  const fontFiles=['Alata-Regular.ttf','NotoSansKR-Medium.otf'].map(n=>path.join(dir,'assets/fonts',n));
  if(fontFiles.some(f=>!fs.existsSync(f)))throw new Error('Cover font missing');
  const png=new Resvg(coverSvg(note),{font:{fontFiles,loadSystemFonts:false}}).render().asPng();
  const target=path.join(dir,'assets/series');fs.mkdirSync(target,{recursive:true});
  fs.writeFileSync(path.join(target,`${note.slug}.png`),png);
  const version=createHash('sha256').update(png).digest('hex').slice(0,12);
  const filename=`${note.slug}-${version}.png`;
  fs.writeFileSync(path.join(target,filename),png);
  return `/assets/series/${filename}`;
}

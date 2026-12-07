import fs from 'node:fs';
import path from 'node:path';
import { enhanceHome } from './home_search.mjs';

const origin = 'https://leeandnote.com';
// 허브·고정 페이지 검색 노출용 타이틀/설명 (네이버·구글 공통: 타이틀은 브랜드 포함 40자 안팎, 설명은 80~120자)
export const pages = {
  '/': ['리앤노트 | 주식 차트·공시·증시 일정을 한눈에 보는 주식 정보 사이트', '종목 주가 차트 위에 공시·뉴스를 올려 급등·급락 이유를 봅니다. 대주주 지분변동·수주 공시, 배당·휴장 등 증시 일정도 한곳에.'],
  '/stocks/': ['주식 차트 타임라인 · 종목별 급등·급락 이유 | 리앤노트', '코스피·코스닥 거래대금 상위 종목의 주가 차트 위에 공시와 뉴스를 날짜별로 표시합니다. 주가가 급등·급락한 날 무슨 일이 있었는지 DART 원문과 함께 확인하세요.'],
  '/5percent': ['5% 대량보유 공시 · 대주주·국민연금 지분변동 | 리앤노트', '주식 대량보유상황보고(5%룰) 공시를 모았습니다. 대주주와 국민연금·운용사 등 기관의 신규 5% 취득, 지분 증가·감소를 종목별로 비교하고 DART 원문으로 확인하세요.'],
  '/executives': ['임원·대주주 지분변동 공시 · 장내 매수·매도 내역 | 리앤노트', '임원·주요주주 특정증권등 소유상황보고서를 모았습니다. 임원과 10% 이상 주요주주의 장내 매수·매도, 보유주식수와 지분율 변동을 종목별로 확인하세요.'],
  '/contracts': ['수주 공시 · 단일판매·공급계약 체결 모음 | 리앤노트', '단일판매·공급계약 체결 공시를 계약금액, 최근 매출액 대비 비율, 계약상대방, 계약기간으로 비교합니다. 대형 수주 공시를 날짜·종목별로 확인하세요.'],
  '/major-events': ['투자판단 공시 · 임상·기술이전·품목허가 모음 | 리앤노트', '투자판단 관련 주요경영사항 공시를 모았습니다. 임상시험 계획 승인·결과, 기술이전 계약, 품목허가, 소송 등 핵심 내용과 수치를 DART 원문과 함께 확인하세요.'],
  '/calendar': ['증시 일정 캘린더 · 휴장일·배당기준일·FOMC·만기일 | 리앤노트', '국내·해외 증시 휴장일, 종목별 배당기준일·IR·주주총회·증자 일정, 금통위·FOMC·CPI 등 경제지표 발표일과 선물·옵션 만기일을 공식 출처와 함께 정리한 증시 캘린더입니다.'],
  '/blog/': ['주식 블로그 · 공시 분석·주식 공부·오늘의 시황 | 리앤노트', '공시 규정과 용어를 풀어 쓴 공시백과, 한 주의 지분 변화를 모은 위클리 공시, 그날의 시장을 읽는 데일리 시황까지. DART 원문과 데이터로 쓰는 주식 공시 블로그입니다.'],
  '/blog/encyclopedia/': ['공시백과 · 유상증자·전환사채 등 공시 용어 해설 | 리앤노트', '유상증자, 전환사채 리픽싱, 자사주 매입, 5% 지분보고처럼 헷갈리는 공시 규정과 용어, 제도 변화를 실제 공시 사례로 풀어 쓴 해설 모음입니다.'],
  '/blog/weekly/': ['위클리 공시 · 한 주의 지분변동·큰손 동향 | 리앤노트', '한 주 동안 나온 5%보고·임원 지분변동·대형수주 공시와 기관·외국계 등 큰손의 지분 변화를 데이터로 정리합니다.'],
  '/daily/': ['데일리 시황 · 오늘의 증시·주식 시황 정리 | 리앤노트', '오늘의 증시 이슈와 주식 시황, 그날 나온 5%보고·임원보고·수주·투자판단 공시 요약을 날짜순으로 모았습니다. 지난 날짜의 시장 흐름도 이어서 확인하세요.'],
  '/blog/5percent/': ['5%보고 데일리 노트 · 날짜별 대량보유 공시 | 리앤노트', 'DART 5% 대량보유상황보고 공시를 접수일별로 정리한 노트입니다. 그날 신규 5% 보고와 지분 증감이 나온 종목, 보고자, 보유비율 변동을 확인하세요.'],
  '/blog/executives/': ['임원보고 데일리 노트 · 날짜별 임원 지분변동 | 리앤노트', '임원·주요주주 소유상황보고 공시를 접수일별로 정리한 노트입니다. 그날 임원과 주요주주가 사고판 종목, 보유주식수와 지분율 변동을 확인하세요.'],
  '/blog/contracts/': ['대형수주 데일리 노트 · 날짜별 공급계약 공시 | 리앤노트', '단일판매·공급계약 공시를 접수일별로 정리한 노트입니다. 계약금액과 매출액 대비 비율, 계약상대방과 기간을 날짜별로 확인하세요.'],
  '/blog/major-events/': ['투자판단 데일리 노트 · 날짜별 주요경영사항 | 리앤노트', '투자판단 관련 주요경영사항 공시를 접수일별로 정리한 노트입니다. 임상시험, 기술이전, 품목허가 등 그날 나온 주요 사건을 DART 원문과 함께 확인하세요.'],
  '/series/': ['주제별 노트 · 공시 해부·큰손 노트·기초 노트 | 리앤노트', '공시 한 종류를 끝까지 읽는 공시 해부, 기관·펀드 지분을 따라가는 큰손 노트, 주식 제도의 기초를 다루는 기초 노트를 주제별로 모았습니다.'],
  '/series/basics/': ['기초 노트 · 주식 제도와 기초 개념 | 리앤노트', '주식 투자자가 알아둘 시장 제도와 기초 개념을 공시·뉴스 사례와 함께 정리한 시리즈입니다. 물가·금리·채권처럼 시장 뉴스의 바탕이 되는 개념을 다룹니다.'],
  '/series/disclosure/': ['공시 해부 · 공시 한 종류를 처음부터 끝까지 | 리앤노트', '5%보고, 임원보고, 공급계약, 유상증자 등 공시 한 종류를 양식 항목부터 숫자 해석까지 처음부터 끝까지 읽는 시리즈입니다.'],
  '/series/investor/': ['큰손 노트 · 기관·펀드 지분 추적 | 리앤노트', '국민연금, 외국계 금융사, 자산운용사 등 기관과 펀드의 지분 공시를 따라가며 큰손의 보유 변화를 살펴보는 시리즈입니다.'],
  '/stock-terms': ['주식 용어 사전 · 공시 읽는 기초 용어 Q&A | 리앤노트', '보유비율과 %포인트의 차이, 매출액 대비 계약금액, 정정공시의 의미 등 공시를 읽을 때 헷갈리는 주식 용어를 질문과 답으로 정리했습니다.'],
  '/about': ['리앤노트 소개 · 공시와 차트로 보는 주식 정보 사이트', '리앤노트는 DART 전자공시를 모아 5%보고·임원보고·공급계약·투자판단 공시를 비교 가능한 데이터로 정리하고, 주가 차트 위 타임라인으로 보여주는 주식 정보 사이트입니다.'],
  '/editorial-policy': ['데이터·편집 기준 · 공시 수집·검수 원칙 | 리앤노트', '리앤노트가 DART 공시를 어떻게 수집하고 계산·선별·검수하는지, 오류를 어떻게 정정하는지 원칙을 공개합니다.'],
  '/contact': ['문의 · 데이터 오류 제보·제휴 | 리앤노트', '리앤노트 데이터 오류 제보, 제휴·광고, 기능 개선 문의를 받습니다. 카카오톡 오픈프로필로 연락할 수 있습니다.'],
  '/privacy': ['개인정보처리방침 | 리앤노트', '리앤노트가 수집하는 개인정보 항목과 이용 목적, 보관 기간, 이용자 권리를 안내합니다.'],
  '/terms': ['이용약관 | 리앤노트', '리앤노트 서비스 이용 조건과 이용자·운영자의 권리와 의무를 안내합니다.'],
  '/disclaimer': ['투자유의사항 | 리앤노트', '리앤노트가 제공하는 공시·차트·일정 정보는 투자 참고용이며 특정 종목의 매수·매도 추천이 아닙니다. 투자 판단과 책임은 이용자에게 있습니다.'],
};
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const decode = value => value.replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>');

export function metadata(html, relative) {
  if (!/<head\b/i.test(html)) return html;
  // Restrict edits to generator-owned head tags; never rewrite article markup or JSON-LD.
  return html.replace(/(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i, (_, start, head, end) => {
    const meta = (key) => {
      const tag = [...head.matchAll(/<meta\b[^>]*>/gi)].map(m=>m[0]).find(tag=>new RegExp(`(?:name|property)=["']${key}["']`,'i').test(tag));
      return tag?.match(/content=["']([^"']*)["']/i)?.[1] || '';
    };
    let url = head.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
    let route = '/' + relative.replaceAll('\\','/').replace(/index\.html$/, '');
    if (route === '/blog.html') route = '/blog/';
    if (pages[route.replace(/\.html$/, '')]) route = route.replace(/\.html$/, '');
    url = url || origin + route;
    const pathname = new URL(decode(url), origin).pathname;
    const config = pages[pathname] || pages[pathname.replace(/\/$/, '')];
    const title = config?.[0] || decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '리앤노트');
    const description = config?.[1] || decode(meta('description'));
    const image = decode(meta('og:image') || meta('twitter:image')) || origin + '/assets/leeandnote-mark.png';
    const type = decode(meta('og:type')) || (/"@type"\s*:\s*"Article"/.test(head) ? 'article' : 'website');
    const card = meta('twitter:card') || 'summary';
    const names = new Set(['description','og:title','og:description','og:url','og:image','og:type','og:site_name','og:locale','twitter:title','twitter:description','twitter:image','twitter:card']);
    head = head.replace(/<title[^>]*>[\s\S]*?<\/title>/gi,'').replace(/<meta\b[^>]*>/gi, tag => {
      const name = tag.match(/(?:name|property)=["']([^"']+)["']/i)?.[1]?.toLowerCase();
      return names.has(name) ? '' : tag;
    }).replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi,'');
    const tags = [`<title>${escape(title)}</title>`, `<link rel="canonical" href="${escape(decode(url))}">`];
    const values = {'description':description,'og:title':title,'og:description':description,'og:url':decode(url),'og:image':new URL(image,origin).href,'og:type':type,'og:site_name':'리앤노트','og:locale':'ko_KR','twitter:title':title,'twitter:description':description,'twitter:image':new URL(image,origin).href,'twitter:card':card};
    for (const [key,value] of Object.entries(values)) if(value) tags.push(`<meta ${key.startsWith('og:')?'property':'name'}="${key}" content="${escape(value)}">`);
    return start + head + '\n' + tags.join('\n') + '\n' + end;
  });
}

export function applySiteMetadata(directory) {
  let count = 0;
  function visit(dir) {
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const file = path.join(dir,entry.name);
      if(entry.isDirectory()) visit(file);
      else if(entry.name.endsWith('.html') && entry.name !== '404.html') {
        const html = fs.readFileSync(file,'utf8');
        const relative = path.relative(directory,file);
        fs.writeFileSync(file,metadata(relative === 'index.html' ? enhanceHome(html) : html,relative),'utf8');
        count++;
      }
    }
  }
  visit(directory);
  console.log(`SEO_METADATA_PAGES=${count}`);
}

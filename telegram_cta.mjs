// 텔레그램 알림 안내: 홈·공시 대시보드·블로그 글·종목 페이지가 같은 카드 하나를 쓴다.
// 문구(sub)만 페이지 맥락에 맞게 바꾸고, 모양은 site/renewal.css의 .ln-tg 한 곳에서 정한다.
export const TELEGRAM_URL = 'https://t.me/leeandnote';
export const TELEGRAM_TITLE = '새 공시를 텔레그램으로 받아보세요';
export const TELEGRAM_SUB = '지분·임원·수주 공시가 올라오면 바로 알려드려요. 무료입니다.';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function telegramCtaHtml({title = TELEGRAM_TITLE, sub = TELEGRAM_SUB, href = TELEGRAM_URL, className = ''} = {}) {
  return `<aside class="ln-tg${className ? ' ' + className : ''}" aria-label="텔레그램 알림"><span class="ln-tg__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path d="m9 13 8-6"/></svg></span><p class="ln-tg__text"><strong>${esc(title)}</strong><span>${esc(sub)}</span></p><a class="ln-tg__btn" href="${esc(href)}" target="_blank" rel="noopener noreferrer">텔레그램 알림 받기 →</a></aside>`;
}

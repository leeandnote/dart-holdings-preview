import {parseHTML} from 'linkedom';

// Shared by scheduled articles and the existing editorial build pipeline.
export function applyBlogShell(document) {
  const article = document.querySelector('article');
  if (!article?.querySelector('.articleBody')) return;
  const main = article.closest('main');
  if (main) { main.classList.remove('rn-discovery'); main.classList.add('blogShell'); }
  const hero = article.querySelector('header');
  if (hero) { hero.classList.remove('titleArea'); hero.classList.add('blogHero'); }
  if (!document.querySelector('link[href="/blog-editorial.css"]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = '/blog-editorial.css'; document.head.prepend(css);
  }
}

export function renderBlogShell(html) {
  const {document} = parseHTML(html);
  applyBlogShell(document);
  return document.toString();
}

export function assertBlogShell(html, file) {
  const {document} = parseHTML(html);
  if (!document.querySelector('main.blogShell article') || !document.querySelector('link[href="/blog-editorial.css"]')) {
    throw new Error(`Insight editorial shell missing: ${file}`);
  }
}

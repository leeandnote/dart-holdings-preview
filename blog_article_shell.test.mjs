import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBlogShell, assertBlogShell} from './blog_article_shell.mjs';

test('scheduled and legacy article shells share an idempotent renderer', () => {
  const source = '<html><head></head><body><main class="rn-discovery"><article><header class="titleArea"><h1>ETF</h1></header><div class="articleBody">Original content</div></article></main></body></html>';
  const html = renderBlogShell(source);
  assertBlogShell(html, 'etf/index.html');
  assert.match(html, /class="blogHero"/);
  assert.match(html, /Original content/);
  assert.equal(renderBlogShell(html), html);
});

test('template guard fails even when malformed article lost articleBody', () => {
  assert.throws(() => assertBlogShell('<main>broken</main>', 'broken/index.html'), /broken\/index.html/);
  assert.throws(() => assertBlogShell('<main class="blogShell"><article></article></main>', 'missing-css'), /missing-css/);
});

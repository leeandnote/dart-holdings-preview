import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applySiteMetadata } from "./site_metadata.mjs";
import { applyBlogEditorial } from "./blog_editorial.mjs";
import { applySearchFoundation } from './search_foundation.mjs';
import { createTermPages } from './term_pages.mjs';
import { connectSearchPages } from './search_graph.mjs';
import { buildSearchSitemaps } from './search_sitemaps.mjs';
import { applyChannelMenus } from './channel_menu.mjs';
import { buildSearchFeed } from './search_feed.mjs';
import { applyRenewalLayouts } from './renewal_layout.mjs';
import { retireDisclosurepedia } from './retire_disclosurepedia.mjs';
import { connectRelatedArticles } from './related_articles.mjs';
import { applyInstitutionGates } from './institution_gate.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDaysArg = process.argv.find((arg) => arg.startsWith("--days="));
const publicDays = Number(publicDaysArg?.split("=")[1] || 90);
const siteDir = path.join(root, "site");
const distDir = path.join(root, "public_dist");
const deployDir = path.join(root, "deploy");
const {restorePrivateNotes}=await import('./private_notes.mjs');
restorePrivateNotes();

function firstValue(obj, names) {
  for (const name of names) {
    const value = obj?.[name];
    if (value !== undefined && value !== null && String(value) !== "") return String(value);
  }
  return "";
}

function removeDirSafe(target) {
  const resolvedRoot = path.resolve(root).toLowerCase();
  const resolvedTarget = path.resolve(target).toLowerCase();
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Refusing to delete outside project: ${target}`);
  }
  fs.rmSync(target, { recursive: true, force: true });
}

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

function makeCleanRoute(fileName, routeName) {
  const source = path.join(distDir, fileName);
  if (!fs.existsSync(source)) return;
  const routeDir = path.join(distDir, routeName);
  fs.mkdirSync(routeDir, { recursive: true });
  let html = fs.readFileSync(source, "utf8");
  html = html
    .replaceAll('href="assets/', 'href="/assets/')
    .replaceAll('src="assets/', 'src="/assets/')
    .replaceAll('href="styles.css"', 'href="/styles.css"')
    .replaceAll('src="data/', 'src="/data/')
    .replaceAll('src="app.js"', 'src="/app.js"')
    .replaceAll('href="disclaimer.html"', 'href="/disclaimer.html"')
    .replaceAll('href="privacy.html"', 'href="/privacy.html"')
    .replaceAll('href="terms.html"', 'href="/terms.html"')
    .replaceAll('href="contact.html"', 'href="/contact.html"');
  fs.writeFileSync(path.join(routeDir, "index.html"), html, "utf8");
}
if (!fs.existsSync(siteDir)) throw new Error(`site folder not found: ${siteDir}`);
removeDirSafe(distDir);
fs.mkdirSync(deployDir, { recursive: true });
fs.cpSync(siteDir, distDir, { recursive: true, filter:source=>{
  const relative=path.relative(siteDir,source).split(path.sep).join('/');
  return relative!=='disclosurepedia'&&!relative.startsWith('disclosurepedia/')&&relative!=='sitemap-disclosurepedia.xml';
} });
// Market-ranking drafts stay local until the provider integration is reviewed.
for (const draft of ['market-rankings.html','market-rankings.css','market-rankings.mjs','market-rankings-model.mjs','data/market-rankings.json']) {
  fs.rmSync(path.join(distDir, draft), { force: true });
}
const publicLogosDir = path.join(root, "public", "logos");
if (fs.existsSync(publicLogosDir)) {
  fs.cpSync(publicLogosDir, path.join(distDir, "logos"), { recursive: true });
}
makeCleanRoute("5percent.html", "5percent");
makeCleanRoute("executives.html", "executives");
makeCleanRoute("contracts.html", "contracts");
makeCleanRoute("major-events.html", "major-events");
makeCleanRoute("calendar.html", "calendar");

// Apply the shared navigation to generated blog and scanner pages at build time.
for (const file of walk(distDir).filter((file) => file.endsWith('.html'))) {
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes('href="/calendar"') && html.includes('class="siteNav"')) {
    const link = '<a class="navLink" href="/calendar"><span class="navIcon disclosureIcon"></span>주요 일정</a>';
    const anchor = /(<a\b[^>]*href="\/major-events\/?"[^>]*>[\s\S]*?<\/a>)/;
    const updated = anchor.test(html) ? html.replace(anchor, `$1${link}`) : html.replace(/(<nav class="siteNav"[^>]*>)/, `$1${link}`);
    fs.writeFileSync(file, updated, 'utf8');
  }
}

const sitemapPath = path.join(distDir, "sitemap.xml");
if (fs.existsSync(sitemapPath)) {
  const sitemap = fs.readFileSync(sitemapPath, "utf8");
  if (!sitemap.includes("https://leeandnote.com/calendar</loc>")) {
    fs.writeFileSync(sitemapPath, sitemap.replace("</urlset>", "<url><loc>https://leeandnote.com/calendar</loc></url>\n</urlset>"), "utf8");
  }
}

const latestJsonPath = path.join(siteDir, "data", "latest.json");
if (fs.existsSync(latestJsonPath)) {
  const data = JSON.parse(fs.readFileSync(latestJsonPath, "utf8").replace(/^\uFEFF/, ""));
  const rows = Array.isArray(data.rows) ? data.rows : [];
  const dateNames = ["\uC811\uC218\uC77C", "date", "reportDate", "\uC811\uC218\uC77C\uC790"];
  const codeNames = ["\uC885\uBAA9\uCF54\uB4DC", "stockCode", "code"];
  const maxDateText = rows
    .map((row) => firstValue(row, dateNames))
    .filter((value) => /^\d{8}$/.test(value))
    .sort()
    .at(-1);
  if (maxDateText) {
    const maxDate = new Date(`${maxDateText.slice(0, 4)}-${maxDateText.slice(4, 6)}-${maxDateText.slice(6, 8)}T00:00:00+09:00`);
    const cutoffDate = new Date(maxDate.getTime() - publicDays * 24 * 60 * 60 * 1000);
    const cutoff = `${cutoffDate.getFullYear()}${String(cutoffDate.getMonth() + 1).padStart(2, "0")}${String(cutoffDate.getDate()).padStart(2, "0")}`;
    const filteredRows = rows.filter((row) => {
      const date = firstValue(row, dateNames);
      return /^\d{8}$/.test(date) && date >= cutoff;
    });
    const usedCodes = new Set(filteredRows.map((row) => firstValue(row, codeNames)).filter(Boolean));
    const corps = Array.isArray(data.corps) ? data.corps : [];
    const filteredCorps = corps.filter((corp) => usedCodes.has(firstValue(corp, codeNames)));
    data.scope = `KOSPI/KOSDAQ recent ${publicDays} days public build`;
    data.bgnDe = cutoff;
    data.endDe = maxDateText;
    data.rows = filteredRows;
    data.corps = filteredCorps;
    console.log(`PUBLIC_DATA_ROWS=${filteredRows.length}`);
    console.log(`PUBLIC_DATA_RANGE=${cutoff}-${maxDateText}`);
  }
  const jsonText = JSON.stringify(data);
  const dataDir = path.join(distDir, "data");
  fs.writeFileSync(path.join(dataDir, "latest.json"), jsonText, "utf8");
  fs.writeFileSync(path.join(dataDir, "latest.js"), `window.__DART_DATA__ = ${jsonText};\n`, "utf8");
}

applySiteMetadata(distDir);
console.log(`BLOG_EDITORIAL_PAGES=${await applyBlogEditorial(distDir)}`);
createTermPages(distDir);
const {publishNotes}=await import('./note_series.mjs');
const publishedNotes=publishNotes(distDir);
console.log('SERIES_NOTES_PUBLISHED='+publishedNotes.length);
applySearchFoundation(distDir);
console.log('SEARCH_LINKS='+JSON.stringify(connectSearchPages(distDir,{companiesEnabled:false})));
const {createMonthlyArchives} = await import('./blog_discovery.mjs');
console.log('BLOG_MONTHS='+JSON.stringify(createMonthlyArchives(distDir)));
const { normalizeSearchRoutes } = await import('./canonical_routes.mjs');
normalizeSearchRoutes(distDir);
console.log('CHANNEL_MENU_PAGES='+applyChannelMenus(distDir));
console.log('RETIRED_CATEGORY='+JSON.stringify(retireDisclosurepedia(distDir)));
console.log('INSTITUTION_GATES='+JSON.stringify(applyInstitutionGates(distDir)));
const {buildDailyCharts} = await import('./renewal_charts.mjs');
console.log('DAILY_CHARTS='+buildDailyCharts(distDir));
const {buildUnifiedSearch} = await import('./renewal_search.mjs');
const {prerenderDataPages,signalRecords,refreshMajorSnapshot} = await import('./renewal_data.mjs');
console.log('MAJOR_EVENT_SNAPSHOT='+await refreshMajorSnapshot(distDir));
const {buildExtendedCharts} = await import('./renewal_extended_charts.mjs');
console.log('EXTENDED_CHARTS='+JSON.stringify(buildExtendedCharts(distDir)));
const {buildDailyContext}=await import('./daily_context.mjs');
console.log('DAILY_CONTEXT='+buildDailyContext(distDir));
const {rebuildDailyPresentation}=await import('./daily_presentation.mjs');
const dailyPresentation=rebuildDailyPresentation(distDir);
fs.mkdirSync('artifacts',{recursive:true});
fs.writeFileSync('artifacts/daily-title-comparison.json',JSON.stringify(dailyPresentation,null,2));
console.log('DAILY_PRESENTATION='+JSON.stringify({changed:dailyPresentation.changes.length,held:dailyPresentation.held}));
const {applyInsightThumbnails}=await import('./insight_thumbnails.mjs');
console.log('INSIGHT_THUMBNAILS='+applyInsightThumbnails(distDir));
const {buildEditorArchive}=await import('./renewal_editor.mjs');
console.log('EDITOR_ARCHIVE='+buildEditorArchive(distDir));
const {fetchTrendNews}=await import('./stock_trend.mjs');
console.log('TREND_NEWS='+JSON.stringify(await fetchTrendNews(distDir,{backfillBudget:0})));
const {buildStockPages,linkStockNames}=await import('./stock_pages.mjs');
const stockModels=buildStockPages(distDir);
console.log('STOCK_PAGES='+stockModels.length);
console.log('UNIFIED_SEARCH='+JSON.stringify(buildUnifiedSearch(distDir,signalRecords(distDir))));
const {buildDiscovery} = await import('./renewal_discovery.mjs');
console.log('RENEWAL_DISCOVERY='+JSON.stringify(buildDiscovery(distDir)));
const {buildSeries}=await import('./series_pages.mjs');
console.log('NOTE_SERIES='+JSON.stringify(buildSeries(distDir,{published:publishedNotes})));
const {buildHomeDashboard}=await import('./home_dashboard.mjs');
console.log('HOME_DASHBOARD='+JSON.stringify(buildHomeDashboard(distDir)));
const {upgradeHomeReport}=await import('./home_report_layout.mjs');
upgradeHomeReport(distDir,stockModels);
const {applyHomeTour}=await import('./home_tour.mjs');
console.log('HOME_TOUR_STEPS='+applyHomeTour(distDir));
const {buildMovers}=await import('./movers.mjs');
console.log('MOVERS='+JSON.stringify(buildMovers(distDir)));
const {applyBlogCategories}=await import('./blog_categories.mjs');
console.log('BLOG_CATEGORIES='+JSON.stringify(applyBlogCategories(distDir)));
const {applyHomeColumn}=await import('./home_column.mjs');
console.log('HOME_COLUMN='+JSON.stringify(applyHomeColumn(distDir)));
console.log('RELATED_ARTICLES='+connectRelatedArticles(distDir));
console.log('PRERENDERED_DATA='+prerenderDataPages(distDir));
const {buildLiveSnapshots}=await import('./live_snapshots.mjs');
console.log('LIVE_SNAPSHOTS='+JSON.stringify(await buildLiveSnapshots(distDir)));
console.log('STOCK_LINKS='+linkStockNames(distDir,stockModels));
const {buildResearchPages}=await import('./research_pages.mjs');
console.log('RESEARCH_PAGES='+JSON.stringify(await buildResearchPages(distDir)));
const {applyFinalSeo}=await import('./seo_final.mjs');
console.log('FINAL_SEO='+JSON.stringify(applyFinalSeo(distDir)));
console.log('SEARCH_SITEMAPS='+JSON.stringify(await buildSearchSitemaps(distDir)));
console.log('RSS_ITEMS='+buildSearchFeed(distDir));
const {applyPwaHead}=await import('./pwa_head.mjs');
console.log('PWA_HEAD='+applyPwaHead(distDir));
console.log('RENEWAL_LAYOUT_PAGES='+applyRenewalLayouts(distDir));
const {applyPageHeads}=await import('./page_heads.mjs');
console.log('PAGE_HEADS='+applyPageHeads(distDir));
const {applyDashboardExtras}=await import('./dashboard_extras.mjs');
console.log('DASHBOARD_EXTRAS='+applyDashboardExtras(distDir));
const {bundleHomeStyles}=await import('./home_styles.mjs');
console.log('HOME_STYLES='+bundleHomeStyles(distDir));
const {assertBlogShell}=await import('./blog_article_shell.mjs');
for(const file of walk(path.join(distDir,'blog/issues')).filter(f=>path.basename(f)==='index.html'&&path.dirname(f)!==path.join(distDir,'blog/issues'))){
  const html=fs.readFileSync(file,'utf8');
  assertBlogShell(html,file);
}
const {assertPrivateNotes}=await import('./note_series.mjs');
console.log('PRIVATE_NOTES_VERIFIED='+assertPrivateNotes(distDir));
const files = walk(distDir);
const tooLarge = files
  .map((file) => ({ file, size: fs.statSync(file).size }))
  .filter((entry) => entry.size > 25 * 1024 * 1024);
if (tooLarge.length) {
  console.error("ERROR: Cloudflare Pages single-file 25MiB limit exceeded.");
  for (const entry of tooLarge) console.error(`${entry.size}\t${entry.file}`);
  process.exit(1);
}
if (files.length > 20000) {
  console.error(`ERROR: Cloudflare Pages Free file-count limit exceeded: ${files.length}`);
  process.exit(1);
}
const size = files.reduce((sum, file) => sum + fs.statSync(file).size, 0);
console.log(`PUBLIC_DIST=${distDir}`);
console.log(`FILES=${files.length}`);
console.log(`SIZE_MB=${(size / 1024 / 1024).toFixed(2)}`);







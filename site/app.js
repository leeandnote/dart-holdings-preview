const state = {
  rows: [],
  mode: "day",
  selectedStock: "all",
  market: "all",
  direction: "all",
  from: "",
  to: "",
  search: "",
  page: 1,
  pageSize: (typeof matchMedia === "function" && matchMedia("(max-width: 760px)").matches ? 10 : 20),
  chartRange: "1y",
  columnFilters: {},
  sortKey: "",
  sortDir: "",
  visibleColumns: new Set(["obligationDate", "rcept", "reporter", "holderType", "shareChange", "trend3m", "reason", "eventClose", "currentClose", "priceGap", "tradeValue", "previous", "current", "delta"]),
  meta: null,
  priceData: {},
  eventPrices: {},
  disclosureRows: [],
  regularShareholders: {},
  logos: {},
  priceLoadStatus: {},
};

const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const canUseApi = window.location.protocol !== "file:";
const CONVEX_URL = "https://quiet-cardinal-118.convex.cloud";
const holdingsKind = document.body?.dataset?.holdingsKind || "major";
let columnFilterTimer = null;
let composingColumnFilter = false;
let convexRefreshTimer = null;
const listStateKey = "leeandnote.holdings.listState.v1";
const columns = [
  { key: "obligationDate", label: "보고의무발생일" },
  { key: "rcept", label: "접수일" },
  { key: "market", label: "시장구분" },
  { key: "reporter", label: "주주/제출인" },
  { key: "holderType", label: "제출인 성격" },
  { key: "shareChange", label: "직전 → 이번" },
  { key: "trend3m", label: "1년 추이" },
  { key: "reason", label: "보고사유" },
  { key: "eventClose", label: "보고의무발생일 종가" },
  { key: "currentClose", label: "최근일 종가" },
  { key: "priceGap", label: "종목 가격 괴리" },
  { key: "tradeValue", label: "지분변동금액" },
  { key: "previous", label: "직전보유" },
  { key: "current", label: "이번보유" },
  { key: "delta", label: "지분변동주식수" },
];

document.getElementById("csvBtn").addEventListener("click", downloadExcel);
document.getElementById("imageBtn").addEventListener("click", () => downloadTableImage("png"));
document.getElementById("jpgBtn")?.addEventListener("click", () => downloadTableImage("jpg"));
document.getElementById("filterBtn")?.addEventListener("click", () => openModal("filterModal"));
document.getElementById("columnsBtn")?.addEventListener("click", () => openModal("columnsModal"));
document.querySelectorAll("[data-close-modal]").forEach((button) => {
  button.addEventListener("click", () => closeModal(button.dataset.closeModal));
});
document.querySelectorAll(".modalOverlay").forEach((overlay) => {
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeModal(overlay.id);
  });
});
document.getElementById("title")?.addEventListener("click", goHome);
document.getElementById("title")?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    goHome();
  }
});
document.getElementById("searchInput").addEventListener("input", (event) => {
  state.search = event.target.value.trim();
  resetPage();
  saveListState();
  render();
});
document.getElementById("pageSize").addEventListener("change", (event) => {
  state.pageSize = Number(event.target.value) || 20;
  resetPage();
  saveListState();
  render();
});
document.getElementById("stockSelect").addEventListener("change", (event) => {
  if (event.target.value !== "all") saveListState();
  state.selectedStock = event.target.value;
  resetPage();
  commitRoute({ skipSave: event.target.value !== "all" });
});
document.getElementById("marketFilter").addEventListener("change", (event) => {
  state.market = event.target.value;
  resetPage();
  commitRoute();
});
document.getElementById("directionFilter").addEventListener("change", (event) => {
  state.direction = event.target.value;
  resetPage();
  commitRoute();
});
document.getElementById("fromDate").addEventListener("change", (event) => {
  state.from = event.target.value;
  resetPage();
  commitRoute();
});
document.getElementById("toDate").addEventListener("change", (event) => {
  state.to = event.target.value;
  resetPage();
  commitRoute();
});
document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    state.mode = button.dataset.mode;
    resetPage();
    commitRoute();
  });
});
window.addEventListener("popstate", () => {
  readRoute();
  if (state.selectedStock === "all") restoreListState();
  syncControls();
  render();
});

load();

async function load() {
  try {
    let payload = null;
    const convexPayload = await loadConvexHoldingsPayload();
    if (convexPayload?.rows?.length) {
      payload = convexPayload;
    }
    const bootstrap = payload ? null : await loadBootstrapFromApi();
    if (!payload && bootstrap?.latest) {
      payload = bootstrap.latest;
      window.__STOCK_LOGOS__ = { ...(bootstrap.logos || {}), ...(window.__STOCK_LOGOS__ || {}) };
      window.__EVENT_PRICES__ = { ...(bootstrap.eventPrices || {}), ...(window.__EVENT_PRICES__ || {}) };
      window.__CURRENT_PRICES__ = { ...(bootstrap.currentPrices || {}), ...(window.__CURRENT_PRICES__ || {}) };
      window.__REGULAR_SHAREHOLDERS__ = { ...(bootstrap.shareholders || {}), ...(window.__REGULAR_SHAREHOLDERS__ || {}) };
      window.__DISCLOSURE_SIGNALS__ = window.__DISCLOSURE_SIGNALS__?.rows?.length
        ? window.__DISCLOSURE_SIGNALS__
        : bootstrap.disclosureSignals || { rows: [] };
    }
    if (!payload) payload = window.__DART_DATA__;
    if (!payload) {
      const response = await fetch("/data/latest.json", { cache: "no-store" });
      if (!response.ok) throw new Error("latest.json not found");
      payload = await response.json();
    }
    state.meta = payload;
    state.rows = (payload.rows || []).map(normalizeRow);
    state.priceData = window.__PRICE_DATA__?.prices || {};
    state.eventPrices = window.__EVENT_PRICES__ || {};
    state.disclosureRows = (window.__DISCLOSURE_SIGNALS__?.rows || []).map(normalizeDisclosureRow);
    state.regularShareholders = window.__REGULAR_SHAREHOLDERS__ || {};
    state.logos = window.__STOCK_LOGOS__ || {};
    window.exportNote?.("list", holdingsKind === "executive" ? "임원·주요주주 공시 전체 데이터" : "5% 대량보유 공시 전체 데이터");
    state.from = defaultFromDate(payload);
    state.to = toDateInput(payload.endDe);
    readRoute();
    setupStocks();
    setupColumns();
    syncControls();
    render();
    startConvexAutoRefresh();
  } catch (error) {
    document.getElementById("title").textContent = "데이터가 없습니다";
    document.getElementById("period").textContent = "Convex DB와 로컬 데이터 파일을 모두 불러오지 못했습니다.";
  }
}

async function loadBootstrapFromApi() {
  if (!canUseApi) return null;
  try {
    const response = await fetch("/api/bootstrap", { cache: "no-store" });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) return null;
    return await response.json();
  } catch (error) {
    console.warn("bootstrap API unavailable; using static data files", error);
    return null;
  }
}

async function convexQuery(path, args = {}) {
  const response = await fetch(`${CONVEX_URL}/api/query`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ path, args, format: "json" }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.status !== "success") {
    throw new Error(payload?.errorMessage || `Convex query failed: ${path}`);
  }
  return payload.value;
}


// 배포 때 만든 공시 스냅샷(/data/live/*.json)을 먼저 읽고 Convex는 최근 3일치만 읽는다(Convex Database I/O 절약).
async function loadLiveSnapshot(name) {
  try { const r = await fetch(`/data/live/${name}.json`); if (!r.ok) return null; const j = await r.json(); return Array.isArray(j.rows) && j.rows.length ? j : null; } catch { return null; }
}
function mergeLiveRows(base, recent) {
  const key = (r) => r.receiptNo || r.url || JSON.stringify(r);
  const m = new Map(base.map((r) => [key(r), r]));
  for (const r of recent || []) m.set(key(r), r);
  return [...m.values()];
}
const snapshotFresh = (s) => s && Date.now() - Date.parse(s.generatedAt) < 20 * 60000;
async function loadConvexHoldingsPayload(days = 120) {
  if (!canUseApi || !CONVEX_URL) return null;
  try {
    const snapshot = days > 3 ? await loadLiveSnapshot(holdingsKind === "executive" ? "executive" : "holdings") : null;
    if (snapshot) days = 0;
    const skipLive = snapshotFresh(snapshot);
    const today = new Date();
    const endDe = compactDate(today);
    const start = new Date(today);
    start.setDate(start.getDate() - days);
    const bgnDe = compactDate(start);
    let rows = [];
    try {
      rows = skipLive ? [] : await convexQuery(holdingsKind === "executive" ? "dart:listExecutiveDailyReportItemsRange" : "dart:listDailyReportItemsRange", { bgnDe, endDe, limit: 3000 });
    } catch (rangeError) {
      console.warn("Convex range query unavailable; falling back to daily queries", rangeError);
      const dates = await convexQuery(holdingsKind === "executive" ? "dart:listExecutiveDailyReportDates" : "dart:listDailyReportDates");
      const scopedDates = (Array.isArray(dates) ? dates : []).filter((date) => date >= bgnDe && date <= endDe).slice(0, 30);
      const chunks = await Promise.all(scopedDates.map((reportDate) => convexQuery(holdingsKind === "executive" ? "dart:listExecutiveDailyReportItems" : "dart:listDailyReportItems", { reportDate, limit: 300 })));
      rows = chunks.flat();
    }
    if (snapshot) rows = mergeLiveRows(snapshot.rows, Array.isArray(rows) ? rows : []);
    if (!Array.isArray(rows) || !rows.length) return null;
    rows.sort((a, b) => String(b.reportDate || "").localeCompare(String(a.reportDate || "")) || String(b.receiptNo || "").localeCompare(String(a.receiptNo || "")));
    const mappedRows = rows.map(holdingsKind === "executive" ? mapConvexExecutiveItemToLegacyRow : mapConvexDailyItemToLegacyRow);
    const dates = mappedRows.map((row) => row["접수일"]).filter(Boolean).sort();
    return {
      generatedAt: formatGeneratedAt(new Date()),
      scope: holdingsKind === "executive" ? "KOSPI/KOSDAQ 임원보고 Convex 자동수집" : "KOSPI/KOSDAQ 5%보고 Convex 자동수집",
      query: [],
      bgnDe: dates[0] || bgnDe,
      endDe: dates[dates.length - 1] || endDe,
      corps: [],
      rows: mappedRows,
      source: "convex",
    };
  } catch (error) {
    console.warn("Convex holdings load failed; using static data files", error);
    return null;
  }
}

function mapConvexDailyItemToLegacyRow(row) {
  const previousRate = row.previousRate;
  const currentRate = row.currentRate;
  const rateDelta = row.rateDelta ?? (Number.isFinite(currentRate) && Number.isFinite(previousRate) ? currentRate - previousRate : null);
  const previousShares = row.previousShares ?? row.prevShares ?? row.previousStockCount ?? row.beforeShares;
  const currentShares = row.currentShares ?? row.curShares ?? row.currentStockCount ?? row.afterShares;
  const shareDelta = row.shareDelta ?? row.deltaShares ?? row.shareChange ?? row.changedShares ?? row.stockDelta;
  return {
    "접수일": String(row.reportDate || row.receiptDate || ""),
    "보고의무발생일": String(row.obligationDate || row.reportDate || ""),
    "시장": row.market || "",
    "보고구분": row.reportName || "대량보유 공시",
    "종목명": row.corpName || "",
    "종목코드": row.stockCode || "",
    "보고자": row.reporter || "",
    "직전지분율": numberOrBlank(previousRate),
    "이번지분율": numberOrBlank(currentRate),
    "증감률": numberOrBlank(rateDelta),
    "직전보유주식수": numberOrBlank(previousShares),
    "보유주식수": numberOrBlank(currentShares),
    "증감주식수": numberOrBlank(shareDelta),
    "보고사유": row.reason || "",
    "공시취득처분단가": numberOrBlank(row.buyUnitPrice),
    "공시단가기준금액": numberOrBlank(row.buyTradeValue),
    "보고의무발생일종가": numberOrBlank(row.eventClose),
    "보고의무발생일종가일자": row.eventCloseDate || "",
    "최근일종가": numberOrBlank(row.currentClose),
    "최근일종가일자": row.currentCloseDate || "",
    "단가출처": row.buyPriceLabel || row.priceSource || "Convex DB",
    "5퍼센트상향돌파": Number(previousRate) < 5 && Number(currentRate) >= 5 ? "Y" : "",
    DART_URL: row.url || (row.receiptNo ? `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${row.receiptNo}` : "#"),
  };
}


function mapConvexExecutiveItemToLegacyRow(row) {
  const previousRate = row.previousRate;
  const currentRate = row.currentRate;
  const rateDelta = row.rateDelta ?? (Number.isFinite(currentRate) && Number.isFinite(previousRate) ? currentRate - previousRate : null);
  const reporterBits = [row.reporter, row.executiveRole || row.mainShareholder].filter(Boolean).join(" · ");
  const previousShares = row.previousShares ?? row.prevShares ?? row.previousStockCount ?? row.beforeShares;
  const currentShares = row.currentShares ?? row.curShares ?? row.currentStockCount ?? row.afterShares;
  const shareDelta = row.shareDelta ?? row.deltaShares ?? row.shareChange ?? row.changedShares ?? row.stockDelta;
  return {
    "접수일": String(row.reportDate || row.receiptDate || ""),
    "보고의무발생일": String(row.obligationDate || row.reportDate || ""),
    "시장": row.market || "",
    "보고구분": row.reportName || "임원보고",
    "종목명": row.corpName || "",
    "종목코드": row.stockCode || "",
    "보고자": reporterBits || row.reporter || "",
    "직전지분율": numberOrBlank(previousRate),
    "이번지분율": numberOrBlank(currentRate),
    "증감률": numberOrBlank(rateDelta),
    "직전보유주식수": numberOrBlank(previousShares),
    "보유주식수": numberOrBlank(currentShares),
    "증감주식수": numberOrBlank(shareDelta),
    "보고사유": row.reason || row.tradeTypeLabel || "임원·주요주주 소유상황 변동",
    "공시취득처분단가": numberOrBlank(row.tradeUnitPrice),
    "공시단가기준금액": numberOrBlank(row.tradeValue),
    "보고의무발생일종가": numberOrBlank(row.eventClose),
    "보고의무발생일종가일자": row.eventCloseDate || "",
    "최근일종가": numberOrBlank(row.currentClose),
    "최근일종가일자": row.currentCloseDate || "",
    "단가출처": row.priceSource === "obligation-date-close" ? "보고의무발생일 종가" : "Convex DB",
    "5퍼센트상향돌파": "",
    DART_URL: row.url || (row.receiptNo ? `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${row.receiptNo}` : "#"),
  };
}
function numberOrBlank(value) {
  return Number.isFinite(value) ? value : "";
}

function compactDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
}

function formatGeneratedAt(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}`;
}

function startConvexAutoRefresh() {
  if (!canUseApi || convexRefreshTimer) return;
  // DART is collected every 10 minutes, so refresh every 5 minutes and only read
  // today; merging keeps the older rows already on the page (saves Convex DB I/O).
  convexRefreshTimer = window.setInterval(async () => {
    if (document.visibilityState === "hidden") return;
    const recent = await loadConvexHoldingsPayload(0);
    if (!recent?.rows?.length) return;
    const rowKey = (row) => row.DART_URL && row.DART_URL !== "#" ? row.DART_URL : JSON.stringify(row);
    const merged = new Map((state.meta?.rows || []).map((row) => [rowKey(row), row]));
    const before = merged.size;
    let changed = false;
    for (const row of recent.rows) {
      const key = rowKey(row);
      if (JSON.stringify(merged.get(key)) !== JSON.stringify(row)) changed = true;
      merged.set(key, row);
    }
    if (!changed && merged.size === before) return;
    const rows = [...merged.values()].sort((a, b) => String(b["접수일"] || "").localeCompare(String(a["접수일"] || "")));
    const dates = rows.map((row) => row["접수일"]).filter(Boolean).sort();
    state.meta = { ...state.meta, ...recent, bgnDe: dates[0] || state.meta?.bgnDe, rows };
    state.rows = rows.map(normalizeRow);
    setupStocks();
    syncControls();
    resetPage();
    render();
  }, 5 * 60 * 1000);
}
function normalizeDetailRows(value) {
  if (!value) return [];
  let rows = value;
  if (typeof rows === "string") {
    try {
      rows = JSON.parse(rows);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(rows)) rows = [rows];
  return rows
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const changeShares = toNumber(item.changeShares ?? item.change_shares ?? item["증감주식수"]);
      const unitPrice = toNumber(item.unitPrice ?? item.unit_price ?? item["취득처분단가"]);
      const amount = toNumber(item.amount ?? item["변동금액"]);
      return {
        date: String(item.date ?? item["변동일"] ?? ""),
        method: String(item.method ?? item["변동방법"] ?? ""),
        stockType: String(item.stockType ?? item.stock_type ?? item["주식종류"] ?? ""),
        beforeShares: toNumber(item.beforeShares ?? item.before_shares ?? item["변동전주식수"]),
        changeShares,
        afterShares: toNumber(item.afterShares ?? item.after_shares ?? item["변동후주식수"]),
        unitPrice,
        amount,
        remark: String(item.remark ?? item["비고"] ?? ""),
      };
    })
    .filter((item) => item && (item.date || item.method || Number.isFinite(item.changeShares) || Number.isFinite(item.unitPrice)));
}


function normalizeDateKey(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length < 8) return "";
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function normalizePricePoint(value) {
  if (!value || typeof value !== "object") return null;
  const close = toNumber(value.close);
  if (close === null) return null;
  return {
    close,
    date: normalizeDateKey(value.date) || String(value.date || ""),
  };
}

function latestPricePoint(...values) {
  return values
    .map(normalizePricePoint)
    .filter(Boolean)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0] || null;
}

function isNeutralOwnershipReason(reason) {
  const text = String(reason || "");
  return /담보|질권|계약변경|주식담보|대여|차입|반환|공동보유|특별관계/.test(text) && !/장내매수|장외매수|매수|취득|장내매도|장외매도|매도|처분/.test(text);
}

function isTradeLikeOwnershipReason(reason) {
  return /장내매수|장외매수|매수|취득|장내매도|장외매도|매도|처분/.test(String(reason || ""));
}

function resolveShareDelta({ rawShareDelta, previousShares, currentShares, currentRate }) {
  const invalidZeroCurrent = currentShares === 0 && Number.isFinite(currentRate) && currentRate > 0;
  if (invalidZeroCurrent) return null;
  if (previousShares !== null && currentShares !== null) return currentShares - previousShares;
  return rawShareDelta;
}

function normalizeRow(row) {
  const receiptDateRaw = String(row["접수일"] || "");
  const receiptDate = normalizeDateKey(receiptDateRaw) || receiptDateRaw;
  const obligationDateRaw = String(row["보고의무발생일"] || row["보고의무발생일자"] || row["변동일"] || receiptDate);
  const obligationDate = normalizeDateKey(obligationDateRaw) || obligationDateRaw;
  const stockCode = row["종목코드"] || "";
  const currentSharesText = row["보유주식수"] ?? row["이번보유주식등의수"] ?? "";
  const shareDeltaText = row["증감주식수"] ?? row["지분변동주식수"] ?? "";
  const previousSharesRaw = toNumber(row["직전보유주식수"] ?? row["직전보유주식등의수"] ?? row.previousShares);
  const currentShares = toNumber(currentSharesText);
  const rawShareDelta = toNumber(shareDeltaText);
  const previousRateValue = toNumber(row["직전지분율"]);
  const currentRateValue = toNumber(row["이번지분율"]);
  const rateDeltaValue = toNumber(row["증감률"]);
  const reasonText = row["보고사유"] || "";
  const neutralOwnership = isNeutralOwnershipReason(reasonText);
  const rateUnchanged =
    (rateDeltaValue !== null && Math.abs(rateDeltaValue) < 0.005) ||
    (previousRateValue !== null && currentRateValue !== null && Math.abs(currentRateValue - previousRateValue) < 0.005);
  const hasShareCountDiff = previousSharesRaw !== null && currentShares !== null && previousSharesRaw !== currentShares;
  let shareDelta = resolveShareDelta({ rawShareDelta, previousShares: previousSharesRaw, currentShares, currentRate: currentRateValue });
  const previousShares = previousSharesRaw ?? (currentShares !== null && shareDelta !== null ? currentShares - shareDelta : null);
  const rowEventClose = toNumber(row["보고의무발생일종가"] ?? row.eventClose);
  const rowEventCloseDate = String(row["보고의무발생일종가일자"] ?? row.eventCloseDate ?? "");
  const rowCurrentClose = toNumber(row["최근일종가"] ?? row.currentClose);
  const rowCurrentCloseDate = String(row["최근일종가일자"] ?? row.currentCloseDate ?? "");
  const eventPrice =
    window.__EVENT_PRICES__?.[`${stockCode}_${obligationDate}`] ||
    window.__EVENT_PRICES__?.[`${stockCode}_${receiptDate}`] ||
    (rowEventClose !== null ? { close: rowEventClose, date: rowEventCloseDate || obligationDate || receiptDate } : null);
  const currentPrice = latestPricePoint(
    window.__CURRENT_PRICES__?.[stockCode],
    rowCurrentClose !== null ? { close: rowCurrentClose, date: rowCurrentCloseDate || receiptDate } : null,
    eventPrice?.close ? { close: eventPrice.close, date: eventPrice.date } : null,
  );
  const disclosedTradeValue = toNumber(row["공시단가기준금액"]);
  const disclosedUnitPrice = toNumber(row["공시취득처분단가"]);
  const detailRows = normalizeDetailRows(row["세부변동내역"] || row.detailRows || row.details);
  const canEstimateTradeValue = shareDelta !== null && shareDelta !== 0 && !neutralOwnership && isTradeLikeOwnershipReason(reasonText);
  const tradeValue =
    disclosedTradeValue !== null
      ? disclosedTradeValue
      : eventPrice?.close && canEstimateTradeValue
        ? eventPrice.close * shareDelta
        : null;
  const priceGap =
    eventPrice?.close && currentPrice?.close
      ? currentPrice.close - eventPrice.close
      : null;
  const priceGapPct =
    eventPrice?.close && currentPrice?.close
      ? ((currentPrice.close - eventPrice.close) / eventPrice.close) * 100
      : null;
  return {
    date: receiptDate,
    obligationDate,
    market: row["시장"] || "",
    reportType: row["보고구분"] || "",
    corpName: row["종목명"] || "",
    stockCode,
    reporter: row["보고자"] || "",
    previous: previousRateValue,
    current: currentRateValue,
    delta: rateDeltaValue,
    previousShares,
    currentShares,
    shareDelta,
    close: eventPrice?.close ?? null,
    closeDate: eventPrice?.date || "",
    eventClose: eventPrice?.close ?? null,
    eventCloseDate: eventPrice?.date || "",
    disclosedUnitPrice,
    tradePriceSource: row["단가출처"] || (disclosedTradeValue !== null ? "공시 세부변동내역" : (tradeValue !== null ? "보고의무발생일 종가" : "해당 없음")),
    detailRows,
    tradeValue,
    currentClose: currentPrice?.close ?? null,
    currentCloseDate: currentPrice?.date || "",
    priceGap,
    priceGapPct,
    currentSharesText,
    shareDeltaText,
    crossed: row["5퍼센트상향돌파"] === "Y",
    reason: row["보고사유"] || "",
    holderType: classifyHolder(row["보고자"] || "", row["보고사유"] || ""),
    reasonType: classifyReason(row["보고사유"] || ""),
    url: row.DART_URL || "#",
  };
}

function normalizeDisclosureRow(row) {
  const typeLabel = row["공시유형"] || "";
  return {
    date: String(row["접수일"] || ""),
    market: row["시장"] || "",
    type: typeLabel === "단일판매·공급계약" ? "contract" : "earnings",
    typeLabel,
    corpName: row["종목명"] || "",
    stockCode: row["종목코드"] || "",
    reportName: String(row["보고서명"] || "").trim(),
    contractAmount: toNumber(row["계약금액"]),
    recentSales: toNumber(row["최근매출액"]),
    salesRatio: toNumber(row["매출대비비율"]),
    sales: toNumber(row["매출액"]),
    operatingProfit: toNumber(row["영업이익"]),
    netProfit: toNumber(row["당기순이익"]),
    turnaround: row["턴어라운드"] || "",
    url: row.DART_URL || "#",
  };
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replaceAll(",", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function classifyHolder(reporter, reason = "") {
  const text = `${reporter} ${reason}`.toLowerCase();
  const foreign = ["blackrock", "morgan", "jpmorgan", "jp morgan", "goldman", "dalton", "fidelity", "nomura", "ubs", "citigroup", "vanguard", "capital", "asset management", "investment", "inc.", "ltd.", "llc", "p.", "s.a.", "norges", "allianz", "macquarie"];
  if (foreign.some((word) => text.includes(word))) return "외국계/글로벌 금융";
  if (/국민연금|연기금|공무원연금|사학연금|교직원공제|군인공제/.test(reporter)) return "연기금·공제회";
  if (/자산운용|투자신탁|투자자문|증권|캐피탈|벤처|사모|펀드|조합|신기술|인베스트|파트너스|운용/.test(reporter)) return "국내 금융·투자";
  if (/홀딩스|지주|컨소시엄|컴퍼니|코퍼레이션|산업|상사|전자|화학|건설|테크|솔루션|시스템|바이오|엔터/.test(reporter)) return "전략적/관계사";
  if (/대표|회장|임원|최대주주|특별관계자|친인척|증여|상속/.test(`${reporter} ${reason}`)) return "오너·특수관계";
  if (/^[가-힣]{2,5}$/.test(reporter.trim())) return "개인";
  return "기타/확인필요";
}

function classifyReason(reason = "") {
  const text = String(reason);
  if (/장내매수|매수|취득|증가/.test(text) && !/매도|처분/.test(text)) return "매수·취득";
  if (/장내매도|매도|처분|감소/.test(text)) return "매도·처분";
  if (/신규보고|신규 보고|5%/.test(text)) return "신규보고";
  if (/담보|질권|근질권|대출|공탁/.test(text)) return "담보·계약변경";
  if (/양수도|매매계약|경영권|최대주주 변경/.test(text)) return "양수도·경영권";
  if (/전환사채|CB|신주인수권|BW|교환사채|EB/.test(text)) return "CB/BW/EB";
  if (/특별관계|공동보유|특수관계/.test(text)) return "특별관계 변경";
  if (/증여|상속/.test(text)) return "증여·상속";
  return text ? "기타 사유" : "사유 미기재";
}

function readRoute() {
  const params = new URLSearchParams(location.search);
  if (params.has("stock")) {
    params.delete("stock");
    const query = params.toString();
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash || ""}`);
  }
  state.selectedStock = "all";
  state.market = params.get("market") || state.market || "all";
  state.direction = params.get("direction") || state.direction || "all";
  state.mode = params.get("mode") || state.mode || "day";
  state.from = params.get("from") || state.from || defaultFromDate(state.meta);
  state.to = params.get("to") || state.to || toDateInput(state.meta?.endDe);
  state.search = params.get("q") || state.search || "";
  const page = Number(params.get("page"));
  if (Number.isFinite(page) && page > 0) state.page = page;
  const pageSize = Number(params.get("pageSize"));
  if (Number.isFinite(pageSize) && pageSize > 0) state.pageSize = pageSize;
  state.sortKey = params.get("sort") || state.sortKey || "";
  state.sortDir = params.get("dir") || state.sortDir || "";
}

function saveListState() {
  try {
    const snapshot = {
      market: state.market,
      direction: state.direction,
      mode: state.mode,
      from: state.from,
      to: state.to,
      search: state.search,
      page: state.page,
      pageSize: state.pageSize,
      sortKey: state.sortKey,
      sortDir: state.sortDir,
      columnFilters: state.columnFilters,
      visibleColumns: Array.from(state.visibleColumns || []),
    };
    sessionStorage.setItem(listStateKey, JSON.stringify(snapshot));
  } catch (error) {
    // Filter persistence is a convenience only.
  }
}

function restoreListState() {
  try {
    const raw = sessionStorage.getItem(listStateKey);
    if (!raw) return false;
    const snapshot = JSON.parse(raw);
    state.market = snapshot.market || "all";
    state.direction = snapshot.direction || "all";
    state.mode = snapshot.mode || "day";
    state.from = snapshot.from || state.from;
    state.to = snapshot.to || state.to;
    state.search = snapshot.search || "";
    state.page = Number(snapshot.page) || 1;
    state.pageSize = Number(snapshot.pageSize) || 20;
    state.sortKey = snapshot.sortKey || "";
    state.sortDir = snapshot.sortDir || "";
    state.columnFilters = snapshot.columnFilters && typeof snapshot.columnFilters === "object" ? snapshot.columnFilters : {};
    if (Array.isArray(snapshot.visibleColumns) && snapshot.visibleColumns.length) {
      state.visibleColumns = new Set(snapshot.visibleColumns);
    }
    return true;
  } catch (error) {
    return false;
  }
}

function commitRoute(options = {}) {
  if (!options.skipSave && state.selectedStock === "all") saveListState();
  const params = new URLSearchParams();
  if (state.selectedStock !== "all") params.set("stock", state.selectedStock);
  if (state.market !== "all") params.set("market", state.market);
  if (state.direction !== "all") params.set("direction", state.direction);
  if (state.mode !== "day") params.set("mode", state.mode);
  if (state.from && state.from !== defaultFromDate(state.meta)) params.set("from", state.from);
  if (state.to && state.to !== toDateInput(state.meta?.endDe)) params.set("to", state.to);
  if (state.search) params.set("q", state.search);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize && state.pageSize !== (typeof matchMedia === "function" && matchMedia("(max-width: 760px)").matches ? 10 : 20)) params.set("pageSize", String(state.pageSize));
  if (state.sortKey) params.set("sort", state.sortKey);
  if (state.sortDir) params.set("dir", state.sortDir);
  const next = `${location.pathname}${params.toString() ? `?${params}` : ""}`;
  const method = options.replace ? "replaceState" : "pushState";
  history[method]({}, "", next);
  syncControls();
  render();
}

function syncControls() {
  document.getElementById("stockSelect").value = state.selectedStock;
  document.getElementById("marketFilter").value = state.market;
  document.getElementById("directionFilter").value = state.direction;
  document.getElementById("fromDate").value = state.from;
  document.getElementById("toDate").value = state.to;
  document.getElementById("searchInput").value = state.search;
  document.getElementById("pageSize").value = String(state.pageSize);
  document.querySelectorAll("[data-mode]").forEach((item) => {
    item.classList.toggle("active", item.dataset.mode === state.mode);
  });
}

function setupColumns() {
  const panel = document.getElementById("columnsPanel");
  if (!panel) return;
  panel.innerHTML = columns.map((column) => `<label>
    <input type="checkbox" value="${column.key}" ${state.visibleColumns.has(column.key) ? "checked" : ""}>
    ${column.label}
  </label>`).join("");
  panel.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) {
        state.visibleColumns.add(input.value);
      } else {
        state.visibleColumns.delete(input.value);
      }
      resetPage();
      saveListState();
      render();
    });
  });
}

function setupStocks() {
  const select = document.getElementById("stockSelect");
  const stocks = stockSummaries(state.rows);
  select.innerHTML = `<option value="all">전체 종목</option>` + stocks.map((stock) =>
    `<option value="${stock.stockCode}">${escapeHtml(stock.corpName)} · ${stock.stockCode}</option>`
  ).join("");
}

function render() {
  const visibleRows = filteredRows();
  const scope = state.meta?.scope || "KOSPI/KOSDAQ";
  document.getElementById("title").textContent = holdingsKind === "executive" ? "임원·주요주주 공시" : "5%·대주주 공시";
  document.getElementById("period").textContent = `데이터 갱신일: ${state.meta?.generatedAt || "-"}`;

  document.getElementById("chartPanel").classList.add("hidden");
  document.getElementById("chart").innerHTML = "";
  drawEventRail([]);
  drawTopRankings(state.rows);

  const label = state.mode === "day" ? "일별" : state.mode === "week" ? "주별" : "월별";
  document.getElementById("listTitle").textContent = holdingsKind === "executive" ? `${label} 임원보고 테이블` : `${label} 5%보고 테이블`;
  document.getElementById("listHint").textContent = `${visibleRows.length.toLocaleString("ko-KR")}건 · ${state.pageSize}개씩 표시`;
  renderAdvancedFilters();
  drawTable(groupRows(visibleRows, state.mode));
}

function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

function goHome() {
  if (state.selectedStock === "all") return;
  restoreListState();
  state.selectedStock = "all";
  commitRoute({ replace: true, skipSave: true });
}

function openStockDetail(stockCode) {
  return;
}

function drawTopRankings(rows) {
  const box = document.getElementById("topRankings");
  if (!box) return;
  if (state.selectedStock !== "all") {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }
  box.classList.remove("hidden");
  const dateKey = latestDateKey(rows);
  if (!dateKey) {
    box.innerHTML = "";
    return;
  }
  const todayKey = todayDateKey();
  const dateRows = rows.filter((row) => row.date === dateKey);
  const dateLabel = dateKey === todayKey ? `랭킹 기준: 오늘 접수일 ${formatDate(dateKey)} 단일일자` : `랭킹 기준: 최근 접수일 ${formatDate(dateKey)} 단일일자`;
  const panels = [
    {
      title: "#자금유입 규모",
      caption: holdingsKind === "executive" ? "보유주식 증가 추정금액" : "지분변동금액 증가",
      tone: "up",
      metric: "money",
      rows: rankRowsBy(dateRows.filter((row) => row.tradeValue > 0), "tradeValue", "desc").slice(0, 5),
    },
    {
      title: "#자금이탈 규모",
      caption: holdingsKind === "executive" ? "보유주식 감소 추정금액" : "지분변동금액 감소",
      tone: "down",
      metric: "money",
      rows: rankRowsBy(dateRows.filter((row) => row.tradeValue < 0), "tradeValue", "asc").slice(0, 5),
    },
    {
      title: holdingsKind === "executive" ? "#보유비율 급증" : "#신규 5% 진입",
      caption: holdingsKind === "executive" ? "이번 보고에서 보유비율 증가폭 큰 순" : "직전 5% 미만 → 이번 5% 이상",
      tone: holdingsKind === "executive" ? "up" : "cross",
      metric: "stake",
      rows: holdingsKind === "executive"
        ? rankRowsBy(dateRows.filter((row) => row.delta > 0), "delta", "desc").slice(0, 5)
        : rankRowsBy(dateRows.filter((row) => row.crossed || (row.previous < 5 && row.current >= 5)), "current", "desc").slice(0, 5),
    },
    {
      title: "#지분율 급증",
      caption: holdingsKind === "executive" ? "1%p 이상 보유비율 증가 공시" : "이번 보고에서 지분율 증가폭 큰 순",
      tone: "up",
      metric: "stake",
      rows: rankRowsBy(dateRows.filter((row) => row.delta >= (holdingsKind === "executive" ? 1 : 3)), "delta", "desc").slice(0, 5),
    },
    {
      title: "#최근일 하락 괴리",
      caption: "보고의무발생일 종가 대비 최근일 종가가 낮은 순",
      tone: "gap",
      metric: "gap",
      rows: rankRowsBy(dateRows.filter((row) => row.priceGapPct < 0), "priceGapPct", "asc").slice(0, 5),
    },
  ];
  box.innerHTML = `<div class="topRankHead">
    <div>
      <h2>핵심 변동 큐레이션</h2>
      <p>${escapeHtml(dateLabel)} · 각 순위는 해당 접수일 공시만 반영 · 검색/테이블 필터와 별도 고정</p>
    </div>
  </div>
  <div class="rankGrid">${panels.map(renderRankPanel).join("")}</div>`;

}

function latestDateKey(rows) {
  return rows.map((row) => row.date).filter(Boolean).sort((a, b) => b.localeCompare(a))[0] || "";
}

function todayDateKey() {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
}

function rankRowsBy(rows, key, dir = "desc") {
  const byStock = new Map();
  rows.forEach((row) => {
    if (!byStock.has(row.stockCode)) {
      byStock.set(row.stockCode, {
        ...row,
        reporterSet: new Set(),
        tradeValue: 0,
        delta: 0,
        shareDelta: 0,
      });
    }
    const item = byStock.get(row.stockCode);
    item.reporterSet.add(row.reporter || "미상");
    item.tradeValue += Number.isFinite(row.tradeValue) ? row.tradeValue : 0;
    item.delta += Number.isFinite(row.delta) ? row.delta : 0;
    item.shareDelta += Number.isFinite(row.shareDelta) ? row.shareDelta : 0;
    if (!["tradeValue", "delta", "shareDelta"].includes(key) && Number.isFinite(row[key])) {
      if (!Number.isFinite(item[key])) {
        item[key] = row[key];
      } else if (dir === "asc" && row[key] < item[key]) {
        item[key] = row[key];
      } else if (dir !== "asc" && row[key] > item[key]) {
        item[key] = row[key];
      }
    }
  });
  const aggregated = Array.from(byStock.values()).map((row) => {
    const reporters = Array.from(row.reporterSet);
    return {
      ...row,
      reporter: reporters.length > 1 ? `${reporters[0]} 외 ${reporters.length - 1}` : reporters[0],
    };
  });
  return aggregated.sort((a, b) => {
    const av = Number.isFinite(a[key]) ? a[key] : 0;
    const bv = Number.isFinite(b[key]) ? b[key] : 0;
    if (av !== bv) return dir === "asc" ? av - bv : bv - av;
    const at = Math.abs(Number.isFinite(a.tradeValue) ? a.tradeValue : 0);
    const bt = Math.abs(Number.isFinite(b.tradeValue) ? b.tradeValue : 0);
    if (bt !== at) return bt - at;
    return Math.abs(b.delta || 0) - Math.abs(a.delta || 0);
  });
}

function renderRankPanel(panel) {
  const previewRows = panel.rows.slice(0, 5);
  const items = previewRows.length ? previewRows.map((row, index) => {
    const metric = rankMetric(row, panel.metric);
    const cls = metric.value < 0 ? "negative" : "positive";
    return `<div class="rankItem">
      <span class="rankNo">${index + 1}</span>
      <a class="rankName" href="/stock/${encodeURIComponent(row.stockCode)}/">${escapeHtml(row.corpName)}<em>${escapeHtml(row.reporter || "-")}</em></a>
      <span class="rankMetric ${cls}">${metric.main}<em>${metric.sub}</em></span>
    </div>`;
  }).join("") : `<p class="rankEmpty">해당 공시 없음</p>`;
  const more = panel.rows.length > previewRows.length
    ? `<p class="rankMore">외 ${panel.rows.length - previewRows.length}건은 테이블에서 확인</p>`
    : "";
  const tag = panel.tone === "down" ? "유출" : panel.tone === "gap" ? "괴리" : panel.tone === "cross" ? "신규" : "유입";
  return `<article class="rankPanel ${panel.tone}">
    <div class="rankPanelHead"><span>${escapeHtml(tag)}</span><h3>${escapeHtml(panel.title)}</h3></div>
    <p class="rankCaption">${escapeHtml(panel.caption || "")}</p>
    <div class="rankList">${items}</div>
    ${more}
  </article>`;
}

function rankMetric(row, metric) {
  if (metric === "gap") {
    return {
      value: row.priceGapPct || 0,
      main: formatSignedPctPlain(row.priceGapPct),
      sub: formatSignedPrice(row.priceGap),
    };
  }
  if (metric === "stake") {
    return {
      value: row.delta || 0,
      main: formatSignedPct(row.delta),
      sub: `${formatPct(row.previous)} → ${formatPct(row.current)}`,
    };
  }
  return {
    value: row.tradeValue || 0,
    main: formatSignedMoney(row.tradeValue),
    sub: formatSignedPct(row.delta),
  };
}

function filteredRows() {
  const from = fromDateInput(state.from) || "00000000";
  const to = fromDateInput(state.to) || "99999999";
  const rows = state.rows.filter((row) => {
    if (state.selectedStock !== "all" && row.stockCode !== state.selectedStock) return false;
    if (state.market !== "all" && row.market !== state.market) return false;
    const rowDateKey = fromDateInput(row.date);
    if (rowDateKey < from || rowDateKey > to) return false;
    if (state.direction === "up" && !(row.delta > 0)) return false;
    if (state.direction === "down" && !(row.delta < 0)) return false;
    if (state.direction === "cross" && !row.crossed) return false;
    if (state.search) {
      const haystack = `${row.corpName} ${row.stockCode} ${row.reporter} ${row.holderType} ${row.reasonType} ${row.reason} ${row.reportType} ${row.market}`.toLowerCase();
      if (!haystack.includes(state.search.toLowerCase())) return false;
    }
    if (!matchesColumnFilters(row)) return false;
    return true;
  });
  return sortRows(rows);
}

function sortRows(rows) {
  if (!state.sortKey || !state.sortDir) return rows;
  const sign = state.sortDir === "asc" ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const av = sortValue(a, state.sortKey);
    const bv = sortValue(b, state.sortKey);
    if (typeof av === "number" || typeof bv === "number") {
      return ((av || 0) - (bv || 0)) * sign;
    }
    return String(av || "").localeCompare(String(bv || ""), "ko") * sign;
  });
}

function sortValue(row, key) {
  if (key === "source") return row.date;
  if (key === "previous") return row.previousShares;
  if (key === "current") return row.currentShares;
  if (key === "shareChange") return row.delta;
  if (key === "delta") return row.shareDelta;
  if (key === "eventClose") return row.eventClose;
  if (key === "tradeValue") return row.tradeValue;
  if (key === "currentClose") return row.currentClose;
  if (key === "priceGap") return row.priceGapPct;
  if (key === "obligationDate") return row.obligationDate;
  if (key === "rcept") return row.date;
  if (key === "holderType") return row.holderType;
  if (key === "reason") return row.reasonType;
  return row[key];
}

function matchesColumnFilters(row) {
  return Object.entries(state.columnFilters).every(([key, value]) => {
    if (!value) return true;
    const needle = String(value).trim().toLowerCase();
    if (!needle) return true;
    if (key === "stock") {
      return `${row.corpName} ${row.stockCode}`.toLowerCase().includes(needle);
    }
    if (key === "market") {
      return row.market === value;
    }
    if (key === "obligationDate") {
      return fromDateInput(row.obligationDate) === fromDateInput(value);
    }
    if (key === "rcept") {
      return fromDateInput(row.date) === fromDateInput(value);
    }
    return filterValue(row, key).toLowerCase().includes(needle);
  });
}

function filterValue(row, key) {
  if (key === "obligationDate") return formatDate(row.obligationDate);
  if (key === "rcept") return formatDate(row.date);
  if (key === "reporter") return row.reporter || "";
  if (key === "holderType") return row.holderType || "";
  if (key === "reason") return `${row.reasonType || ""} ${row.reason || ""}`;
  if (key === "source") return row.url || "";
  if (key === "eventClose") return formatPrice(row.eventClose);
  if (key === "tradeValue") return formatSignedMoney(row.tradeValue);
  if (key === "currentClose") return formatPrice(row.currentClose);
  if (key === "priceGap") return `${formatSignedPrice(row.priceGap)} ${formatSignedPctPlain(row.priceGapPct)}`;
  if (key === "previous") return `${formatShares(row.previousShares)} ${formatPct(row.previous)}`;
  if (key === "current") return `${formatShares(row.currentShares)} ${formatPct(row.current)}`;
  if (key === "delta") return `${formatSignedShares(row.shareDelta)} ${formatSignedPct(row.delta)}`;
  return String(row[key] || "");
}

function stockSummaries(rows) {
  const map = new Map();
  rows.forEach((row) => {
    if (!map.has(row.stockCode)) {
      map.set(row.stockCode, {
        stockCode: row.stockCode,
        corpName: row.corpName,
        market: row.market,
        count: 0,
        crossed: 0,
        totalDelta: 0,
        latest: row.date,
      });
    }
    const item = map.get(row.stockCode);
    item.count += 1;
    item.crossed += row.crossed ? 1 : 0;
    item.totalDelta += row.delta || 0;
    item.latest = item.latest > row.date ? item.latest : row.date;
  });
  return Array.from(map.values()).sort((a, b) => b.latest.localeCompare(a.latest) || a.corpName.localeCompare(b.corpName, "ko"));
}

function drawPriceChart(row, visibleRows, shareholderRows = visibleRows) {
  const chart = document.getElementById("chart");
  if (!row) {
    chart.textContent = "선택한 조건에 해당하는 공시가 없습니다.";
    return;
  }
  const candles = getCachedPriceCandles(row.stockCode).filter((item) => item.open && item.high && item.low && item.close);
  if (!candles.length) {
    const eventRows = shareholderRows
      .filter((event) => event.stockCode === row.stockCode)
      .sort((a, b) => `${a.obligationDate || ""}${a.date || ""}`.localeCompare(`${b.obligationDate || ""}${b.date || ""}`));
    const scopedRows = eventRows.length ? eventRows : [row];
    const fallbackChart = renderFallbackPriceChart(row, scopedRows);
    const detailChangePanel = renderDetailChangePanel(scopedRows);
    const regularShareholderPanel = renderRegularShareholderPanel(row.stockCode);
    const shareholderPanel = renderShareholderSummary(eventRows.length ? eventRows : shareholderRows);
    const disclosurePanel = renderStockDisclosurePanel(row.stockCode);
    if (!state.priceLoadStatus[row.stockCode]) {
      state.priceLoadStatus[row.stockCode] = "loading";
      Promise.resolve()
        .then(() => loadPriceChunk(row.stockCode))
        .catch(() => {
          state.priceLoadStatus[row.stockCode] = "missing";
        });
    }
    chart.innerHTML = `<div class="chartActions">
      <button class="backButton" type="button" id="backToAll">전체 테이블</button>
      <span class="priceSource">${state.priceLoadStatus[row.stockCode] === "loading" ? "가격 캐시 로딩 중" : (fallbackChart ? "공시 가격 기반 간이 차트" : "가격 캐시 없음 · 공시 정보 우선 표시")}</span>
    </div>
    ${fallbackChart || `<div class="emptyChart">
      <strong>${escapeHtml(row.corpName)} ${row.stockCode}</strong>
      <p>아직 이 종목의 일봉 가격 캐시가 없습니다. 아래 지분율 변동과 공시 이력은 먼저 확인할 수 있습니다.</p>
    </div>`}
    ${detailChangePanel}
    ${regularShareholderPanel}
    ${shareholderPanel}
    ${disclosurePanel}`;
    document.getElementById("backToAll")?.addEventListener("click", goHome);
    return;
  }

  const chartCandles = candlesForRange(candles, state.chartRange);
  const chartStart = chartCandles[0]?.date.replaceAll("-", "") || "";
  const chartEnd = chartCandles.at(-1)?.date.replaceAll("-", "") || "";
  const eventRows = visibleRows
    .filter((event) => {
      const key = event.obligationDate || event.date;
      return !chartStart || !chartEnd || (key >= chartStart && key <= chartEnd);
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const svg = renderCandleSvg(chartCandles, eventRows);
  const latest = chartCandles.at(-1);
  const shareholderPanel = renderShareholderSummary(shareholderRows);
  const regularShareholderPanel = renderRegularShareholderPanel(row.stockCode);
  const detailChangePanel = renderDetailChangePanel(eventRows);
  const disclosurePanel = renderStockDisclosurePanel(row.stockCode);
  const earningsPanel = renderOperatingProfitPanel(row.stockCode);
  chart.innerHTML = `<div class="chartActions">
    <button class="backButton" type="button" id="backToAll">전체 테이블</button>
    <div class="chartRangeGroup" aria-label="차트 기간 선택">
      ${renderChartRangeButtons()}
    </div>
    <span class="priceSource">Yahoo Finance 캐시 · ${chartCandles[0].date} ~ ${latest.date}</span>
  </div>
  <div class="priceChartWrap">${svg}</div>
  <div id="chartTooltip" class="chartTooltip hidden"></div>
  ${detailChangePanel}
  ${regularShareholderPanel}
  ${shareholderPanel}
  ${earningsPanel}
  ${disclosurePanel}`;
  document.getElementById("backToAll").addEventListener("click", goHome);
  chart.querySelectorAll("[data-chart-range]").forEach((button) => {
    button.addEventListener("click", () => {
      state.chartRange = button.dataset.chartRange;
      render();
    });
  });
  bindChartTooltips(chart);
}

function renderFallbackPriceChart(row, rows) {
  const points = rows
    .map((item) => ({
      date: formatDate(item.obligationDate || item.date),
      close: Number.isFinite(item.eventClose) ? item.eventClose : null,
      delta: item.delta,
      reporter: item.reporter,
    }))
    .filter((item) => item.close !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!points.length) {
    const baseClose = Number.isFinite(row.eventClose) ? row.eventClose : (Number.isFinite(row.currentClose) ? row.currentClose : null);
    if (baseClose !== null) {
      points.push({
        date: formatDate(row.obligationDate || row.date),
        close: baseClose,
        delta: row.delta || 0,
        reporter: row.reporter || "",
      });
    }
  }
  if (Number.isFinite(row.currentClose)) {
    points.push({ date: row.currentCloseDate || "최근일", close: row.currentClose, delta: 0, reporter: "최근일 종가" });
  }
  if (points.length === 1) {
    const only = points[0];
    points.unshift({ date: "base", close: only.close, delta: only.delta || 0, reporter: only.reporter || "" });
  }
  if (points.length < 2) return "";
  const width = 1180;
  const height = 310;
  const pad = { top: 28, right: 54, bottom: 42, left: 58 };
  const prices = points.map((item) => item.close);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const span = Math.max(1, maxPrice - minPrice);
  const x = (index) => pad.left + (index / Math.max(1, points.length - 1)) * (width - pad.left - pad.right);
  const y = (price) => height - pad.bottom - ((price - minPrice) / span) * (height - pad.top - pad.bottom);
  const line = points.map((item, index) => `${x(index).toFixed(1)},${y(item.close).toFixed(1)}`).join(" ");
  const markers = points.map((item, index) => {
    const cls = item.delta < 0 ? "down" : "up";
    return `<g class="chartMarker ${cls}"><circle cx="${x(index).toFixed(1)}" cy="${y(item.close).toFixed(1)}" r="5"></circle></g>`;
  }).join("");
  const grid = [0, 0.5, 1].map((ratio) => {
    const gy = pad.top + ratio * (height - pad.top - pad.bottom);
    const price = maxPrice - ratio * span;
    return `<line class="chartGrid" x1="${pad.left}" y1="${gy.toFixed(1)}" x2="${width - pad.right}" y2="${gy.toFixed(1)}"></line>
      <text class="priceAxis" x="${width - pad.right + 8}" y="${(gy + 4).toFixed(1)}">${formatPrice(price)}</text>`;
  }).join("");
  const labels = [0, points.length - 1].map((index) => `<text class="dateAxis" x="${x(index).toFixed(1)}" y="${height - 16}">${escapeHtml(points[index].date)}</text>`).join("");
  return `<div class="priceChartWrap fallbackChartWrap">
    <svg class="priceChart fallbackPriceChart" viewBox="0 0 ${width} ${height}" role="img" aria-label="공시 가격 기반 간이 차트">
      ${grid}
      <polyline class="fallbackPriceLine" points="${line}"></polyline>
      ${markers}
      ${labels}
    </svg>
  </div>`;
}

function renderDetailChangePanel(eventRows) {
  const details = eventRows
    .flatMap((row) => (row.detailRows || []).map((detail) => ({ row, detail })))
    .filter((item) => item.detail);
  if (!details.length) return "";

  return `<section class="detailChangePanel">
    <div class="detailChangeHead">
      <div>
        <h3>공시 원문 세부변동내역</h3>
        <p>취득/처분단가가 공시된 경우 해당 단가를 지분변동금액 산정에 우선 적용합니다.</p>
      </div>
      <span>공시 원문 기준</span>
    </div>
    <div class="detailChangeTableWrap">
      <table class="detailChangeTable">
        <thead>
          <tr>
            <th>변동일</th>
            <th>제출인</th>
            <th>변동방법</th>
            <th>증감주식수</th>
            <th>취득/처분단가</th>
            <th>변동금액</th>
            <th>비고</th>
          </tr>
        </thead>
        <tbody>
          ${details.map(({ row, detail }) => {
            const amountClass = (detail.amount || 0) < 0 ? "negative" : (detail.amount || 0) > 0 ? "positive" : "";
            return `<tr>
              <td>${escapeHtml(formatDate(detail.date))}</td>
              <td><strong>${escapeHtml(row.reporter)}</strong><em>${escapeHtml(row.holderType || "")}</em></td>
              <td><span class="detailChangeBadge">${escapeHtml(detail.method || "-")}</span></td>
              <td>${formatSignedShareUnits(detail.changeShares)}</td>
              <td>${formatPrice(detail.unitPrice)}</td>
              <td class="${amountClass}">${formatSignedMoney(detail.amount)}</td>
              <td title="${escapeAttr(detail.remark || detail.stockType || "")}">${escapeHtml(detail.remark || detail.stockType || "-")}</td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
  </section>`;
}

function renderShareholderSummary(rows) {
  const byReporter = new Map();
  rows.forEach((row) => {
    if (!row.reporter) return;
    const item = byReporter.get(row.reporter) || { reporter: row.reporter, reports: [] };
    item.reports.push(row);
    byReporter.set(row.reporter, item);
  });
  const holders = Array.from(byReporter.values()).map((item) => {
    item.reports.sort((a, b) => {
      const aKey = `${a.obligationDate || ""}${a.date || ""}${a.current ?? ""}`;
      const bKey = `${b.obligationDate || ""}${b.date || ""}${b.current ?? ""}`;
      return bKey.localeCompare(aKey);
    });
    item.latest = item.reports[0];
    item.reportCount = item.reports.length;
    item.totalShareDelta = item.reports.reduce((sum, row) => sum + (Number.isFinite(row.shareDelta) ? row.shareDelta : 0), 0);
    item.totalPctDelta = item.reports.reduce((sum, row) => sum + (Number.isFinite(row.delta) ? row.delta : 0), 0);
    return item;
  }).filter((item) => Number.isFinite(item.latest?.current))
    .sort((a, b) => (b.latest.current || 0) - (a.latest.current || 0));

  if (!holders.length) {
    return `<section class="shareholderPanel">
      <div class="shareholderHead">
        <div>
          <h3>최근공시기준 지분율 변동현황</h3>
          <p>최근 대량보유 보고 제출인 기준</p>
        </div>
        <span class="shareholderNotice">표시할 최신 보유비율 데이터가 없습니다.</span>
      </div>
    </section>`;
  }
  const totalKnown = holders.reduce((sum, item) => sum + (item.latest.current || 0), 0);
  return `<section class="shareholderPanel">
    <div class="shareholderHead">
      <div>
        <h3>최근공시기준 지분율 변동현황</h3>
        <p>최근 대량보유 보고 제출인 기준 · ${holders.length}명 · 최신 보유비율 단순합 ${formatPct(totalKnown)}</p>
      </div>
      <span class="shareholderNotice">전체 주주명부가 아니라, DART 대량보유 보고서를 낸 제출인 기준입니다.</span>
    </div>
    <div class="shareholderTableWrap">
      <div class="shareholderTable" role="table" aria-label="최근 대량보유 보고 제출인별 지분율">
        <div class="shareholderRow shareholderRowHead" role="row">
          <span>제출인</span>
          <span>최신 지분율</span>
          <span>직전 → 이번</span>
          <span>지분율 변동</span>
          <span>지분변동주식수</span>
          <span>지분변동금액</span>
          <span>종목 가격 괴리</span>
          <span>공시/이력</span>
        </div>
        ${holders.map((item) => {
          const row = item.latest;
          const tone = row.delta < 0 ? "down" : row.delta > 0 ? "up" : "";
          const priceGapClass = row.priceGap < 0 ? "negative" : row.priceGap > 0 ? "positive" : "";
          const tradeClass = row.tradeValue < 0 ? "negative" : row.tradeValue > 0 ? "positive" : "";
          const history = item.reports.slice(0, 3).map((report) =>
            `<span class="historyChip">${formatDate(report.obligationDate || report.date)} ${formatPct(report.current)} ${formatSignedPct(report.delta)}</span>`
          ).join("");
          return `<div class="shareholderRow ${tone}" role="row">
            <span class="shareholderReporter">
              <strong>${escapeHtml(item.reporter)}</strong>
              <em>${formatDate(row.obligationDate || row.date)} 변동 · ${formatDate(row.date)} 접수</em>
            </span>
            <span class="shareholderCurrent">${formatPct(row.current)}</span>
            <span class="shareholderStack">${formatPct(row.previous)} <i aria-hidden="true">→</i> ${formatPct(row.current)}</span>
            <span class="shareholderDelta ${tone}">${formatSignedPct(row.delta)}</span>
            <span class="shareholderDelta ${tone}">${formatSignedShareUnits(row.shareDelta)}</span>
            <span class="shareholderMoney ${tradeClass}">${formatSignedMoney(row.tradeValue)}</span>
            <span class="shareholderGap ${priceGapClass}">${formatSignedPrice(row.priceGap)} ${formatSignedPctPlain(row.priceGapPct)}</span>
            <span class="shareholderHistory">
              <a href="${escapeHtml(row.url)}" target="_blank" rel="noreferrer">공시</a>
              <em>${item.reportCount}건</em>
              ${history}
            </span>
          </div>`;
        }).join("")}
      </div>
    </div>
  </section>`;
}

function renderStockDisclosurePanel(stockCode) {
  return "";
}

function renderStockDisclosureList(title, rows, type) {
  if (!rows.length) {
    return `<div class="stockDisclosureList">
      <h4>${title}</h4>
      <p class="muted">해당 공시 없음</p>
    </div>`;
  }
  return `<div class="stockDisclosureList">
    <h4>${title}</h4>
    ${rows.map((row) => {
      const metrics = type === "contract"
        ? [
            `계약금액 ${formatMoney(row.contractAmount)}`,
            Number.isFinite(row.salesRatio) ? `매출대비 ${number.format(row.salesRatio)}%` : "",
          ].filter(Boolean)
        : [
            `매출 ${formatMoney(row.sales)}`,
            `영업이익 ${formatMoney(row.operatingProfit)}`,
            row.turnaround ? `전환 ${escapeHtml(row.turnaround)}` : "",
          ].filter(Boolean);
      return `<a class="stockDisclosureItem" href="${escapeHtml(row.url)}" target="_blank" rel="noreferrer">
        <span>${formatDate(row.date)} · ${escapeHtml(row.typeLabel || title)}</span>
        <strong>${escapeHtml(row.reportName || row.corpName)}</strong>
        <em>${metrics.join(" · ") || "-"}</em>
      </a>`;
    }).join("")}
  </div>`;
}

function renderRegularShareholderPanel(stockCode) {
  const payload = state.regularShareholders?.[stockCode];
  const rows = (payload?.rows || [])
    .filter((row) => Number.isFinite(toNumber(row.ratio)) || Number.isFinite(toNumber(row.shares)))
    .slice(0, 8);
  if (!rows.length) return "";
  const total = rows.reduce((sum, row) => sum + (toNumber(row.ratio) || 0), 0);
  return `<section class="regularShareholderPanel">
    <div class="shareholderHead">
      <div>
        <h3>정기보고서 기준 주요 주주현황</h3>
        <p>${escapeHtml(payload.reportName || "정기보고서")} · ${escapeHtml(payload.settlementDate || "-")} 기준 · 상위 ${rows.length}명 단순합 ${formatPct(total)}</p>
      </div>
      <span class="shareholderNotice">분기·반기·사업보고서 기준이라 실제 현재 지분과 시차가 있을 수 있습니다.</span>
    </div>
    <div class="regularShareholderTable">
      <div class="regularShareholderRow head">
        <span>주주명</span>
        <span>관계</span>
        <span>주식수</span>
        <span>지분율</span>
      </div>
      ${rows.map((row) => `<div class="regularShareholderRow">
        <strong>${escapeHtml(row.name || "-")}</strong>
        <span>${escapeHtml(row.relation || "-")}</span>
        <span class="num">${formatShares(toNumber(row.shares))}</span>
        <span class="num">${formatPct(toNumber(row.ratio))}</span>
      </div>`).join("")}
    </div>
  </section>`;
}

function renderOperatingProfitPanel(stockCode) {
  const rows = state.disclosureRows
    .filter((row) => row.stockCode === stockCode && row.type === "earnings")
    .filter((row) => Number.isFinite(row.operatingProfit) || Number.isFinite(row.sales) || Number.isFinite(row.netProfit))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12);
  if (!rows.length) {
    return "";
  }
  const latest = rows.at(-1);
  const previous = rows.length > 1 ? rows.at(-2) : null;
  const growth = previous && Number.isFinite(previous.operatingProfit) && previous.operatingProfit !== 0 && Number.isFinite(latest.operatingProfit)
    ? ((latest.operatingProfit - previous.operatingProfit) / Math.abs(previous.operatingProfit)) * 100
    : null;
  return `<section class="earningsTrendPanel">
    <div class="shareholderHead">
      <div>
        <h3>영업이익 추이</h3>
        <p>${formatDate(latest.date)} 기준 영업이익 ${formatMoney(latest.operatingProfit)}${Number.isFinite(growth) ? ` · 직전 대비 ${formatSignedPctPlain(growth)}` : ""}</p>
      </div>
      <span class="shareholderNotice">DART 영업실적 공시 캐시 기준</span>
    </div>
    <div class="earningsChartBox">${renderOperatingProfitSvg(rows)}</div>
    <div class="earningsRawWrap">
      <table class="earningsRawTable">
        <thead><tr>${["접수일", "보고서", "매출액", "영업이익", "당기순이익", "전환/특이사항"].map((item) => `<th>${item}</th>`).join("")}</tr></thead>
        <tbody>${rows.slice().reverse().map((row) => `<tr>
          <td>${formatDate(row.date)}</td>
          <td><a href="${escapeHtml(row.url)}" target="_blank" rel="noreferrer">${escapeHtml(row.reportName || row.typeLabel || "영업실적")}</a></td>
          <td class="num">${formatMoney(row.sales)}</td>
          <td class="num ${row.operatingProfit < 0 ? "negative" : row.operatingProfit > 0 ? "positive" : ""}">${formatMoney(row.operatingProfit)}</td>
          <td class="num">${formatMoney(row.netProfit)}</td>
          <td>${escapeHtml(row.turnaround || "-")}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>
  </section>`;
}

function renderOperatingProfitSvg(rows) {
  const width = 980;
  const height = 260;
  const pad = { left: 44, right: 28, top: 24, bottom: 42 };
  const values = rows.map((row) => Number.isFinite(row.operatingProfit) ? row.operatingProfit : 0);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max === min ? 1 : max - min;
  const x = (index) => pad.left + (rows.length <= 1 ? 0 : (index / (rows.length - 1)) * (width - pad.left - pad.right));
  const y = (value) => pad.top + ((max - value) / span) * (height - pad.top - pad.bottom);
  const zeroY = y(0);
  const bars = rows.map((row, index) => {
    const value = Number.isFinite(row.operatingProfit) ? row.operatingProfit : 0;
    const barWidth = Math.max(18, Math.min(44, (width - pad.left - pad.right) / Math.max(rows.length, 1) * 0.46));
    const barX = x(index) - barWidth / 2;
    const barY = value >= 0 ? y(value) : zeroY;
    const barH = Math.max(2, Math.abs(zeroY - y(value)));
    const cls = value >= 0 ? "earningsBar positive" : "earningsBar negative";
    return `<rect class="${cls}" x="${barX.toFixed(1)}" y="${barY.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barH.toFixed(1)}" rx="5"><title>${formatDate(row.date)} 영업이익 ${formatMoney(value)}</title></rect>`;
  }).join("");
  const linePoints = rows.map((row, index) => {
    const value = Number.isFinite(row.operatingProfit) ? row.operatingProfit : 0;
    return `${x(index).toFixed(1)},${y(value).toFixed(1)}`;
  }).join(" ");
  const labels = rows.map((row, index) => `<text x="${x(index).toFixed(1)}" y="${height - 14}" text-anchor="middle">${formatShortDate(row.date)}</text>`).join("");
  const grid = [0.25, 0.5, 0.75].map((ratio) => {
    const gy = pad.top + ratio * (height - pad.top - pad.bottom);
    return `<line class="earningsGrid" x1="${pad.left}" x2="${width - pad.right}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}"/>`;
  }).join("");
  return `<svg class="earningsTrendSvg" viewBox="0 0 ${width} ${height}" role="img" aria-label="영업이익 추이 그래프">
    ${grid}
    <line class="earningsZero" x1="${pad.left}" x2="${width - pad.right}" y1="${zeroY.toFixed(1)}" y2="${zeroY.toFixed(1)}"/>
    ${bars}
    <polyline class="earningsLine" points="${linePoints}"/>
    ${labels}
  </svg>`;
}

function formatShortDate(value) {
  const text = String(value || "");
  if (text.length !== 8) return text || "-";
  return `${Number(text.slice(4, 6))}/${Number(text.slice(6, 8))}`;
}

function renderChartRangeButtons() {
  return [
    ["1y", "1년"],
    ["6m", "6개월"],
    ["3m", "3개월"],
    ["1m", "1개월"],
    ["all", "전체"],
  ].map(([value, label]) =>
    `<button class="${state.chartRange === value ? "active" : ""}" type="button" data-chart-range="${value}">${label}</button>`
  ).join("");
}

function candlesForRange(candles, range) {
  if (range === "all") return candles;
  const latest = candles.at(-1);
  if (!latest) return candles;
  const start = new Date(`${latest.date}T00:00:00`);
  const months = { "1m": 1, "3m": 3, "6m": 6, "1y": 12 }[range] || 12;
  start.setMonth(start.getMonth() - months);
  const startKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const sliced = candles.filter((item) => item.date >= startKey);
  return sliced.length ? sliced : candles.slice(-120);
}

function renderCandleSvg(candles, events) {
  const width = 1180;
  const height = 430;
  const pad = { top: 22, right: 58, bottom: 54, left: 58 };
  const volumeHeight = 64;
  const priceBottom = height - pad.bottom - volumeHeight;
  const highs = candles.map((item) => item.high);
  const lows = candles.map((item) => item.low);
  const maxPrice = Math.max(...highs);
  const minPrice = Math.min(...lows);
  const span = Math.max(1, maxPrice - minPrice);
  const maxVolume = Math.max(...candles.map((item) => item.volume || 0), 1);
  const xStep = (width - pad.left - pad.right) / Math.max(1, candles.length - 1);
  const bodyWidth = Math.max(3, Math.min(10, xStep * 0.58));
  const x = (index) => pad.left + index * xStep;
  const y = (price) => pad.top + ((maxPrice - price) / span) * (priceBottom - pad.top);
  const vY = (volume) => height - pad.bottom - (volume / maxVolume) * volumeHeight;
  const candleNodes = candles.map((item, index) => {
    const cx = x(index);
    const openY = y(item.open);
    const closeY = y(item.close);
    const highY = y(item.high);
    const lowY = y(item.low);
    const up = item.close >= item.open;
    const cls = up ? "up" : "down";
    const bodyY = Math.min(openY, closeY);
    const bodyH = Math.max(1.5, Math.abs(closeY - openY));
    const volH = height - pad.bottom - vY(item.volume || 0);
    return `<g class="candle ${cls}">
      <line x1="${cx.toFixed(1)}" y1="${highY.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${lowY.toFixed(1)}"></line>
      <rect x="${(cx - bodyWidth / 2).toFixed(1)}" y="${bodyY.toFixed(1)}" width="${bodyWidth.toFixed(1)}" height="${bodyH.toFixed(1)}"></rect>
      <rect class="volumeBar" x="${(cx - bodyWidth / 2).toFixed(1)}" y="${vY(item.volume || 0).toFixed(1)}" width="${bodyWidth.toFixed(1)}" height="${volH.toFixed(1)}"></rect>
    </g>`;
  }).join("");
  const dateToIndex = new Map(candles.map((item, index) => [item.date.replaceAll("-", ""), index]));
  const markerNodes = events.map((event) => {
    let index = dateToIndex.get(event.date);
    if (index === undefined) {
      index = nearestCandleIndex(candles, event.obligationDate || event.date);
    }
    const candle = candles[index];
    if (!candle) return "";
    const cx = x(index);
    const cy = y(candle.high) - 12;
    const cls = event.delta < 0 ? "down" : "up";
    const tooltip = [
      `${formatDate(event.obligationDate || event.date)} / 접수 ${formatDate(event.date)}`,
      event.reporter,
      `지분 ${formatPct(event.previous)} → ${formatPct(event.current)} (${formatSignedPct(event.delta)})`,
      `주식 ${formatSignedShares(event.shareDelta)}`,
      event.tradeValue ? `지분변동금액 ${formatSignedMoney(event.tradeValue)}` : "",
      event.close ? `종가 ${formatPrice(event.close)}` : "",
    ].filter(Boolean).join("\n");
    return `<a href="${event.url}" target="_blank" rel="noreferrer">
      <g class="chartMarker ${cls}" data-tooltip="${escapeHtml(tooltip)}">
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6"></circle>
      </g>
    </a>`;
  }).join("");
  const grid = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const gy = pad.top + ratio * (priceBottom - pad.top);
    const price = maxPrice - ratio * span;
    return `<line class="chartGrid" x1="${pad.left}" y1="${gy.toFixed(1)}" x2="${width - pad.right}" y2="${gy.toFixed(1)}"></line>
      <text class="priceAxis" x="${width - pad.right + 8}" y="${(gy + 4).toFixed(1)}">${formatPrice(price)}</text>`;
  }).join("");
  const labels = [0, Math.floor(candles.length / 2), candles.length - 1].map((index) => {
    const item = candles[index];
    return item ? `<text class="dateAxis" x="${x(index).toFixed(1)}" y="${height - 18}">${item.date}</text>` : "";
  }).join("");
  return `<svg class="priceChart" viewBox="0 0 ${width} ${height}" role="img" aria-label="가격 캔들차트와 지분변동 마커">
    ${grid}
    ${candleNodes}
    ${markerNodes}
    ${labels}
  </svg>`;
}

function bindChartTooltips(root) {
  const tooltip = root.querySelector("#chartTooltip");
  if (!tooltip) return;
  root.querySelectorAll("[data-tooltip]").forEach((marker) => {
    marker.addEventListener("mouseenter", (event) => {
      tooltip.innerHTML = escapeHtml(marker.dataset.tooltip || "").replaceAll("\n", "<br>");
      tooltip.classList.remove("hidden");
      moveChartTooltip(event, tooltip, root);
    });
    marker.addEventListener("mousemove", (event) => moveChartTooltip(event, tooltip, root));
    marker.addEventListener("mouseleave", () => tooltip.classList.add("hidden"));
  });
}

function moveChartTooltip(event, tooltip, root) {
  const rect = root.getBoundingClientRect();
  const left = Math.min(rect.width - 260, Math.max(10, event.clientX - rect.left + 14));
  const top = Math.max(10, event.clientY - rect.top - 18);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function nearestCandleIndex(candles, dartDate) {
  const target = `${dartDate.slice(0, 4)}-${dartDate.slice(4, 6)}-${dartDate.slice(6, 8)}`;
  let best = 0;
  let bestDiff = Infinity;
  candles.forEach((item, index) => {
    const diff = Math.abs(new Date(item.date) - new Date(target));
    if (diff < bestDiff) {
      best = index;
      bestDiff = diff;
    }
  });
  return best;
}

function loadPriceChunk(stockCode) {
  const existing = document.getElementById(`price_${stockCode}`);
  if (existing) {
    if (!finishPriceChunkLoad(stockCode, false) && state.priceLoadStatus[stockCode] === "loading") {
      window.setTimeout(() => finishPriceChunkLoad(stockCode, true), 900);
    }
    return;
  }
  if (canUseApi) {
    fetch(`/api/prices?stockCode=${encodeURIComponent(stockCode)}`, { cache: "force-cache" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        const candles = payload?.candles || [];
        if (candles.length) {
          state.priceData[stockCode] = candles;
          state.priceLoadStatus[stockCode] = "loaded";
          render();
          return;
        }
        loadPriceChunkScript(stockCode);
      })
      .catch(() => loadPriceChunkScript(stockCode));
    return;
  }
  loadPriceChunkScript(stockCode);
}

function finishPriceChunkLoad(stockCode, markMissing = true) {
  const cached = window.__PRICE_CHUNKS__?.[stockCode] || [];
  if (cached.length) {
    state.priceData[stockCode] = cached;
    state.priceLoadStatus[stockCode] = "loaded";
    render();
    return true;
  }
  if (markMissing) {
    state.priceLoadStatus[stockCode] = "missing";
    render();
  }
  return false;
}

function loadPriceChunkScript(stockCode) {
  const existing = document.getElementById(`price_${stockCode}`);
  if (existing) {
    if (!finishPriceChunkLoad(stockCode, false)) {
      window.setTimeout(() => {
        if (state.priceLoadStatus[stockCode] === "loading") finishPriceChunkLoad(stockCode, true);
      }, 500);
    }
    return;
  }
  const script = document.createElement("script");
  script.id = `price_${stockCode}`;
  script.src = `/data/prices/${stockCode}.js`;
  script.async = true;
  script.onload = () => {
    finishPriceChunkLoad(stockCode, true);
  };
  script.onerror = () => {
    state.priceLoadStatus[stockCode] = "missing";
    render();
  };
  document.body.appendChild(script);
  window.setTimeout(() => finishPriceChunkLoad(stockCode, false), 250);
  window.setTimeout(() => {
    if (state.priceLoadStatus[stockCode] === "loading") finishPriceChunkLoad(stockCode, true);
  }, 1200);
}

function getCachedPriceCandles(stockCode) {
  if (state.priceData[stockCode]?.length) return state.priceData[stockCode];
  const cached = window.__PRICE_CHUNKS__?.[stockCode];
  if (cached?.length) {
    state.priceData[stockCode] = cached;
    state.priceLoadStatus[stockCode] = "loaded";
    return cached;
  }
  return [];
}

function drawEventRail(rows) {
  const rail = document.getElementById("eventRail");
  if (!rows.length) {
    rail.className = "eventRail";
    rail.innerHTML = "";
    return;
  }
  const sorted = rows.slice().sort((a, b) => a.date.localeCompare(b.date));
  const min = dateMs(sorted[0].date);
  const max = dateMs(sorted.at(-1).date);
  const span = Math.max(1, max - min);
  rail.className = "eventRail active";
  rail.innerHTML = sorted.map((row, index) => {
    const pct = max === min ? 50 : Math.max(2, Math.min(98, ((dateMs(row.date) - min) / span) * 100));
    const cls = row.crossed ? "cross" : row.delta < 0 ? "down" : "";
    const labelTop = index % 2 === 0 ? 52 : 68;
    return `<a class="eventMarker ${cls}" href="${row.url}" target="_blank" rel="noreferrer" style="left:${pct}%" title="${escapeHtml(formatDate(row.date))} ${escapeHtml(row.reporter)} ${row.delta >= 0 ? "+" : ""}${number.format(row.delta || 0)}%p"></a>
      <span class="eventLabel" style="left:${pct}%; top:${labelTop}px">${formatDate(row.date).slice(5)}<br>${row.delta >= 0 ? "+" : ""}${number.format(row.delta || 0)}%p</span>`;
  }).join("");
}

function dateMs(value) {
  const text = String(value || "");
  if (text.length !== 8) return 0;
  return new Date(`${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}T00:00:00+09:00`).getTime();
}

function groupRows(rows, mode) {
  if (state.sortKey && state.sortDir) {
    return [{
      key: "sorted",
      title: "정렬 결과",
      rows,
      count: rows.length,
      totalDelta: rows.reduce((sum, row) => sum + (row.delta || 0), 0),
      crossed: rows.filter((row) => row.crossed).length,
    }];
  }
  const buckets = new Map();
  rows.forEach((row) => {
    const key = mode === "day" ? row.date : mode === "week" ? weekKey(row.date) : `${row.date.slice(0, 4)}-${row.date.slice(4, 6)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  });
  return Array.from(buckets.entries()).map(([key, items]) => {
    const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
    return {
      key,
      title: mode === "day" ? formatDate(key) : key,
      rows: sorted,
      count: sorted.length,
      totalDelta: sorted.reduce((sum, row) => sum + (row.delta || 0), 0),
      crossed: sorted.filter((row) => row.crossed).length,
    };
  }).sort((a, b) => b.key.localeCompare(a.key));
}

function weekKey(dateText) {
  const date = new Date(`${dateText.slice(0, 4)}-${dateText.slice(4, 6)}-${dateText.slice(6, 8)}T00:00:00`);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} 주`;
}

function drawTable(groups) {
  const list = document.getElementById("list");
  if (!groups.length) {
    list.innerHTML = `<p class="muted">조건에 맞는 공시가 없습니다.</p>`;
    return;
  }
  const rows = groups.flatMap((group) => group.rows.map((row) => ({ ...row, groupTitle: group.title })));
  const totalPages = Math.max(1, Math.ceil(rows.length / state.pageSize));
  state.page = Math.min(Math.max(1, state.page), totalPages);
  const start = (state.page - 1) * state.pageSize;
  const pageRows = rows.slice(start, start + state.pageSize);
  ensureTablePriceChunks(pageRows);
  list.innerHTML = `<div class="holdingsCards">${renderTableHeader()}${pageRows.map(renderTableRow).join("")}</div>
    ${renderPagination(rows.length, totalPages)}${renderHoldingsTrustNote()}`;
  bindColumnFilters(list);
  bindHeaderFilters(list);
  bindPagination(list);

}

function renderHoldingsTrustNote() {
  return `<p class="tableTrustNote">1년 추이 그래프의 회색 점선은 조회 구간 시작가 기준선이며, 선 색상은 시작가 대비 최근 가격의 상승/하락을 의미합니다. 검은 점은 보고의무발생일 또는 가장 가까운 거래일입니다. 지분변동금액은 공시원문 내 세부변동내역을 우선 반영하고, 산출이 어려운 경우 보고의무발생일 종가를 기준으로 추정합니다.</p>`;
}

function ensureTablePriceChunks(rows) {
  if (!state.visibleColumns.has("trend3m")) return;
  Array.from(new Set(rows.map((row) => row.stockCode).filter(Boolean))).forEach((stockCode) => {
    if (state.priceData[stockCode]?.length || state.priceLoadStatus[stockCode] === "loading" || state.priceLoadStatus[stockCode] === "missing") return;
    loadPriceChunk(stockCode);
  });
}

function renderPagination(totalRows, totalPages, options = {}) {
  const showSummary = options.showSummary !== false;
  const start = totalRows ? (state.page - 1) * state.pageSize + 1 : 0;
  const end = Math.min(totalRows, state.page * state.pageSize);
  const pages = pageWindow(state.page, totalPages).map((page) =>
    `<button class="pageButton ${page === state.page ? "active" : ""}" type="button" data-page="${page}">${page}</button>`
  ).join("");
  return `<nav class="pagination" aria-label="테이블 페이지 이동">
    ${showSummary ? `<span class="pageSummary">${start.toLocaleString("ko-KR")}-${end.toLocaleString("ko-KR")} / ${totalRows.toLocaleString("ko-KR")}건</span>` : ""}
    <div class="pageControls">
      <button class="pageButton" type="button" data-page="${state.page - 1}" ${state.page <= 1 ? "disabled" : ""}>이전</button>
      ${pages}
      <button class="pageButton" type="button" data-page="${state.page + 1}" ${state.page >= totalPages ? "disabled" : ""}>다음</button>
    </div>
  </nav>`;
}

function pageWindow(current, total) {
  const windowSize = 5;
  let start = Math.max(1, current - 2);
  const end = Math.min(total, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const pages = [];
  for (let page = start; page <= end; page += 1) pages.push(page);
  return pages;
}

function bindPagination(root) {
  root.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const next = Number(button.dataset.page);
      if (!Number.isFinite(next) || next < 1 || next === state.page) return;
      state.page = next;
      saveListState();
      render();
      document.querySelector(".issueList")?.scrollIntoView({ block: "start" });
    });
  });
}

function renderTableHeader() {
  const headerLabels = [
    { key: "stock", label: "종목" },
    { key: "obligationDate", label: "보고의무발생일" },
    { key: "rcept", label: "접수일" },
    { key: "reporter", label: "주주/제출인" },
    { key: "shareChange", label: "직전 → 이번|단위: %" },
    { key: "trend3m", label: "1년 추이", filterKey: "priceGap" },
    { key: "reason", label: "보고사유" },
    { key: "eventClose", label: "보고의무발생일 종가" },
    { key: "currentClose", label: "최근일 종가" },
    { key: "priceGap", label: "종목 가격 괴리" },
    { key: "tradeValue", label: "지분변동금액|단위: 억원" },
    { key: "delta", label: "지분변동주식수|단위: 주" },
  ];
  return `<div class="holdingHeader">
    ${headerLabels.map(({ key, label, filterKey }) => {
      const [main, unit] = label.split("|");
      return `<button class="tableHeadCell tableHeadButton" type="button" data-header-filter="${filterKey || key}" title="${escapeHtml(main)} 필터/정렬 변경"><span>${main}<i aria-hidden="true">↕</i></span>${unit ? `<small>${unit}</small>` : ""}</button>`;
    }).join("")}
  </div>`;
}

function renderAdvancedFilters() {
  const panel = document.getElementById("advancedFilterPanel");
  if (!panel) return;
  const filterKeys = ["stock", "obligationDate", "rcept", "reporter", "holderType", "shareChange", "reason", "eventClose", "currentClose", "priceGap", "tradeValue", "delta"];
  panel.innerHTML = filterKeys.map((key) => {
    const label = key === "stock" ? "종목" : columns.find((column) => column.key === key)?.label || key;
    return `<label class="holdingFilterCell"><span>${escapeHtml(label)}</span>${columnFilterControl(key)}</label>`;
  }).join("");
  bindColumnFilters(panel);
}

function columnFilterControl(key) {
  const value = state.columnFilters[key] || "";
  if (key === "source") return "";
  if (key === "obligationDate" || key === "rcept") {
    const options = uniqueDateOptions(key).map((date) =>
      `<option value="${date}" ${value === date ? "selected" : ""}>${date}</option>`
    ).join("");
    return `<select class="columnFilter" data-column-filter="${key}" aria-label="${key} 날짜 선택">
      <option value="">전체</option>
      ${options}
    </select>`;
  }
  if (key === "market") {
    return `<select class="columnFilter" data-column-filter="${key}" aria-label="시장구분 필터">
      <option value="">전체</option>
      <option value="KOSPI" ${value === "KOSPI" ? "selected" : ""}>KOSPI</option>
      <option value="KOSDAQ" ${value === "KOSDAQ" ? "selected" : ""}>KOSDAQ</option>
    </select>`;
  }
  if (key === "holderType") {
    const values = ["외국계/글로벌 금융", "연기금·공제회", "국내 금융·투자", "전략적/관계사", "오너·특수관계", "개인", "기타/확인필요"];
    return `<select class="columnFilter" data-column-filter="${key}" aria-label="제출인 성격 필터">
      <option value="">전체</option>
      ${values.map((item) => `<option value="${escapeHtml(item)}" ${value === item ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}
    </select>`;
  }
  if (key === "reason") {
    const values = ["매수·취득", "매도·처분", "신규보고", "담보·계약변경", "양수도·경영권", "CB/BW/EB", "특별관계 변경", "증여·상속", "기타 사유", "사유 미기재"];
    return `<select class="columnFilter" data-column-filter="${key}" aria-label="보고사유 필터">
      <option value="">전체</option>
      ${values.map((item) => `<option value="${escapeHtml(item)}" ${value === item ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}
    </select>`;
  }
  if (["eventClose", "tradeValue", "currentClose", "priceGap", "previous", "current", "shareChange", "delta"].includes(key)) {
    const active = state.sortKey === key ? state.sortDir : "";
    const label = key === "eventClose" ? "보고의무발생일 종가" : key === "currentClose" ? "최근일 종가" : key === "priceGap" ? "종목 가격 괴리" : key === "tradeValue" ? "지분변동금액" : key === "previous" ? "직전보유" : key === "current" ? "이번보유" : key === "shareChange" ? "직전 → 이번" : "지분변동주식수";
    const descLabel = key === "tradeValue" ? "자금유입 큰 순" : key === "priceGap" ? "최근일 종가 높은 순" : "큰 순서";
    const ascLabel = key === "tradeValue" ? "자금이탈 큰 순" : key === "priceGap" ? "최근일 종가 낮은 순" : "작은 순서";
    return `<select class="columnFilter" data-sort-filter="${key}" aria-label="${label} 정렬">
      <option value="">정렬 없음</option>
      <option value="desc" ${active === "desc" ? "selected" : ""}>${descLabel}</option>
      <option value="asc" ${active === "asc" ? "selected" : ""}>${ascLabel}</option>
    </select>`;
  }
  const placeholder = {
    stock: "종목명/코드",
    reporter: "제출인",
    holderType: "성격",
    reason: "사유",
  }[key] || "필터";
  return `<input class="columnFilter" data-column-filter="${key}" type="search" value="${escapeHtml(value)}" placeholder="${placeholder}" aria-label="${placeholder} 필터">`;
}

function bindColumnFilters(root) {
  root.querySelectorAll("[data-column-filter]").forEach((input) => {
    input.addEventListener("compositionstart", () => {
      composingColumnFilter = true;
      clearTimeout(columnFilterTimer);
    });
    input.addEventListener("compositionend", (event) => {
      composingColumnFilter = false;
      state.columnFilters[event.target.dataset.columnFilter] = event.target.value;
      resetPage();
      scheduleColumnFilterRender(event.target);
    });
    input.addEventListener("input", (event) => {
      state.columnFilters[event.target.dataset.columnFilter] = event.target.value;
      if (!composingColumnFilter) {
        resetPage();
        scheduleColumnFilterRender(event.target);
      }
    });
    input.addEventListener("change", (event) => {
      state.columnFilters[event.target.dataset.columnFilter] = event.target.value;
      if (!composingColumnFilter) {
        resetPage();
        scheduleColumnFilterRender(event.target, 0);
      }
    });
  });
  root.querySelectorAll("[data-sort-filter]").forEach((input) => {
    input.addEventListener("change", (event) => {
      state.sortKey = event.target.value ? event.target.dataset.sortFilter : "";
      state.sortDir = event.target.value;
      resetPage();
      saveListState();
      render();
    });
  });
}

function bindHeaderFilters(root) {
  root.querySelectorAll("[data-header-filter]").forEach((button) => {
    button.addEventListener("click", () => openHeaderFilter(button.dataset.headerFilter));
  });
}

function openHeaderFilter(key) {
  openModal("filterModal");
  requestAnimationFrame(() => {
    const target = key === "stock"
      ? document.getElementById("stockSelect")
      : document.querySelector(`[data-column-filter="${key}"], [data-sort-filter="${key}"]`);
    target?.scrollIntoView({ block: "center", inline: "nearest" });
    target?.focus();
    target?.closest(".holdingFilterCell")?.classList.add("isFocused");
    setTimeout(() => target?.closest(".holdingFilterCell")?.classList.remove("isFocused"), 900);
  });
}

function resetPage() {
  state.page = 1;
}

function scheduleColumnFilterRender(input, delay = 650) {
  const key = input.dataset.columnFilter;
  clearTimeout(columnFilterTimer);
  columnFilterTimer = setTimeout(() => {
    const value = state.columnFilters[key] || "";
    saveListState();
    render();
    requestAnimationFrame(() => {
      const nextInput = document.querySelector(`[data-column-filter="${key}"]`);
      if (!nextInput || nextInput.tagName === "SELECT") return;
      nextInput.focus();
      nextInput.value = value;
      const end = nextInput.value.length;
      if (typeof nextInput.setSelectionRange === "function") {
        nextInput.setSelectionRange(end, end);
      }
    });
  }, delay);
}

function uniqueDateOptions(key) {
  const values = state.rows.map((row) => key === "obligationDate" ? row.obligationDate : row.date)
    .filter(Boolean)
    .map(formatDate);
  return Array.from(new Set(values)).sort((a, b) => b.localeCompare(a));
}

function renderMiniTrend(row) {
  const candles = getCachedPriceCandles(row.stockCode)
    .filter((item) => item?.date && Number.isFinite(item.close))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (candles.length < 2) {
    const eventClose = Number(row.eventClose);
    const currentClose = Number(row.currentClose);
    const hasEventClose = Number.isFinite(eventClose) && eventClose > 0;
    const hasCurrentClose = Number.isFinite(currentClose) && currentClose > 0;
    if (!hasEventClose && !hasCurrentClose) {
      return `<span class="miniTrendPending" title="가격 데이터는 장 종료 후 순차 갱신됩니다.">가격 갱신 예정</span>`;
    }
    const startClose = hasEventClose ? eventClose : currentClose;
    const endClose = hasCurrentClose ? currentClose : startClose;
    const min = Math.min(startClose, endClose);
    const max = Math.max(startClose, endClose);
    const span = Math.max(1, max - min);
    const width = 220;
    const height = 34;
    const pad = 3;
    const yFor = (close) => height - pad - ((close - min) / span) * (height - pad * 2);
    const startY = yFor(startClose).toFixed(1);
    const endY = yFor(endClose).toFixed(1);
    const trendClass = endClose >= startClose ? "up" : "down";
    const title = "가격 전체 이력이 없어서 보고의무발생일 종가와 최근일 종가를 기준으로 보조 추이선을 표시합니다. 점은 보고의무발생일 기준입니다.";
    return `<span class="miniTrendWrap fallbackTrend" title="${escapeHtml(title)}"><svg class="miniTrendSvg ${trendClass}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(title)}"><line class="latestCloseGuide" x1="${pad}" y1="${startY}" x2="${width - pad}" y2="${startY}"></line><polyline points="${pad},${startY} ${width - pad},${endY}"></polyline><circle class="eventDot" cx="${pad}" cy="${startY}" r="3.9"></circle></svg></span>`;
  }

  const endText = row.currentCloseDate || candles[candles.length - 1].date;
  const endDate = parseDashedDate(endText) || parseDashedDate(candles[candles.length - 1].date);
  const startDate = endDate ? new Date(endDate) : null;
  if (startDate) startDate.setFullYear(startDate.getFullYear() - 1);
  const rangeCandles = startDate && endDate
    ? candles.filter((item) => {
      const date = parseDashedDate(item.date);
      return date && date >= startDate && date <= endDate;
    })
    : candles.slice(-64);
  const points = rangeCandles.length >= 2 ? rangeCandles : candles.slice(-64);
  const firstPointDate = parseDashedDate(points[0]?.date);
  const hasShortHistory = startDate && firstPointDate && firstPointDate > startDate;
  const closes = points.map((item) => item.close);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = Math.max(1, max - min);
  const width = 220;
  const height = 34;
  const pad = 3;
  const xFor = (index) => pad + (index / Math.max(1, points.length - 1)) * (width - pad * 2);
  const yFor = (close) => height - pad - ((close - min) / span) * (height - pad * 2);
  const line = points.map((item, index) => `${xFor(index).toFixed(1)},${yFor(item.close).toFixed(1)}`).join(" ");
  const eventDate = parseDashedDate(formatDate(row.obligationDate || row.date));
  const eventIndex = nearestTrendCandleIndex(points, eventDate);
  const eventPoint = points[eventIndex] || points[points.length - 1];
  const trendClass = closes[closes.length - 1] >= closes[0] ? "up" : "down";
  const baseY = yFor(closes[0]).toFixed(1);
  const dotX = xFor(eventIndex).toFixed(1);
  const dotY = yFor(eventPoint.close).toFixed(1);
  const title = hasShortHistory
    ? `가격 이력이 ${points[0].date}부터 있어 해당 구간만 표시합니다. 점은 보고의무발생일 기준입니다.`
    : "최근 1년 가격 추이입니다. 회색 점선은 시작가 기준선이고 점은 보고의무발생일 기준입니다.";
  return `<span class="miniTrendWrap ${hasShortHistory ? "shortHistory" : ""}" title="${escapeHtml(title)}"><svg class="miniTrendSvg ${trendClass}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(title)}"><line class="latestCloseGuide" x1="${pad}" y1="${baseY}" x2="${width - pad}" y2="${baseY}"></line><polyline points="${line}"></polyline><circle class="eventDot" cx="${dotX}" cy="${dotY}" r="3.9"></circle></svg></span>`;
}

function parseDashedDate(value) {
  const text = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(`${text}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function nearestTrendCandleIndex(points, targetDate) {
  if (!targetDate) return points.length - 1;
  let bestIndex = 0;
  let bestDistance = Infinity;
  points.forEach((item, index) => {
    const date = parseDashedDate(item.date);
    if (!date) return;
    const distance = Math.abs(date.getTime() - targetDate.getTime());
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });
  return bestIndex;
}


function priceDisplay(value, fallback = "업데이트 예정") {
  return value === null || value === undefined || !Number.isFinite(value) ? fallback : formatPrice(value);
}

function priceSubLabel(date, fallback = "장 종료 후 갱신") {
  return date ? `${escapeHtml(date)} 기준` : fallback;
}

function findCandleOnOrBefore(candles, dateText) {
  const target = parseDashedDate(formatDate(dateText));
  if (!target) return null;
  let best = null;
  for (const candle of candles) {
    const candleDate = parseDashedDate(candle?.date);
    if (!candleDate || candleDate > target || !Number.isFinite(candle.close)) continue;
    if (!best || String(candle.date).localeCompare(String(best.date)) > 0) best = candle;
  }
  return best;
}

function withCachedPriceFallback(row) {
  const candles = getCachedPriceCandles(row.stockCode)
    .filter((item) => item?.date && Number.isFinite(item.close))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const latestCachedPrice = latestPricePoint(window.__CURRENT_PRICES__?.[row.stockCode]);
  if (!candles.length && !latestCachedPrice) return row;

  const eventCandle = Number.isFinite(row.eventClose)
    ? null
    : findCandleOnOrBefore(candles, row.obligationDate || row.date);
  const latestCandle = candles[candles.length - 1];

  const eventClose = Number.isFinite(row.eventClose) ? row.eventClose : eventCandle?.close;
  const eventCloseDate = row.eventCloseDate || eventCandle?.date || "";
  const currentPrice = latestPricePoint(
    latestCachedPrice,
    latestCandle,
    Number.isFinite(row.currentClose) ? { close: row.currentClose, date: row.currentCloseDate } : null,
  );
  const currentClose = currentPrice?.close ?? row.currentClose;
  const currentCloseDate = currentPrice?.date || row.currentCloseDate || "";
  const priceGap = Number.isFinite(eventClose) && Number.isFinite(currentClose)
    ? currentClose - eventClose
    : row.priceGap;
  const priceGapPct = Number.isFinite(eventClose) && eventClose > 0 && Number.isFinite(priceGap)
    ? (priceGap / eventClose) * 100
    : row.priceGapPct;

  return {
    ...row,
    eventClose,
    eventCloseDate,
    currentClose,
    currentCloseDate,
    priceGap,
    priceGapPct,
  };
}

function renderTableRow(row) {
  row = withCachedPriceFallback(row);
  const rateDeltaClass = row.delta < 0 ? "negative" : row.delta > 0 ? "positive" : "";
  const shareDeltaClass = row.shareDelta < 0 ? "negative" : row.shareDelta > 0 ? "positive" : "";
  const moneyClass = row.tradeValue < 0 ? "negative" : row.tradeValue > 0 ? "positive" : "";
  const priceGapClass = row.priceGap < 0 ? "negative" : row.priceGap > 0 ? "positive" : "";
  const logo = window.StockLogo?.render({ stockCode: row.stockCode, stockName: row.corpName })
    || `<span class="stockLogoComponent"><span class="stockLogoFallback">${escapeHtml(Array.from(row.corpName || "?")[0] || "?")}</span></span>`;
  const field = (key, value, sub = "", extraClass = "", title = "") => state.visibleColumns.has(key)
    ? `<div class="scanField ${extraClass}" data-col="${key}"${title ? ` title="${escapeHtml(title)}"` : ""}><span class="fieldLabel">${columns.find((column) => column.key === key)?.label || key}</span><strong>${value}</strong>${sub ? `<em>${sub}</em>` : ""}</div>`
    : "";
  const detailTitle = [
    `보고의무발생일 종가: ${formatPrice(row.eventClose)}${row.eventCloseDate ? ` (${row.eventCloseDate} 기준)` : ""}`,
    `최근일 종가: ${formatPrice(row.currentClose)}${row.currentCloseDate ? ` (${row.currentCloseDate} 기준)` : ""}`,
    `종목 가격 괴리: ${formatSignedPrice(row.priceGap)} ${formatSignedPctPlain(row.priceGapPct)}`,
    `직전보유: ${formatShares(row.previousShares)} / ${formatPct(row.previous)}`,
    `이번보유: ${formatShares(row.currentShares)} / ${formatPct(row.current)}`,
    `보고사유: ${row.reason || row.reasonType || "-"}`,
  ].join("\n");
  return `<article class="holdingCard holdingCardStack" title="${escapeHtml(detailTitle)}">
    <div class="holdingMainLine">
      <div class="scanStock">
        ${logo}
        <a class="stockButton" href="/stock/${encodeURIComponent(row.stockCode)}/">
          ${escapeHtml(row.corpName)}
          <span class="subText">${row.stockCode}${row.market ? ` · ${escapeHtml(row.market)}` : ""}</span>
        </a>
      </div>
      ${field("obligationDate", escapeHtml(formatDate(row.obligationDate)))}
      ${field("rcept", escapeHtml(formatDate(row.date)), `<a class="receiptSourceLink" href="${escapeHtml(row.url)}" target="_blank" rel="noreferrer">원문보기</a>`)}
      ${field("reporter", `<span class="reporterBadge" title="${escapeHtml(row.reporter)}">${escapeHtml(row.reporter)}</span>`, `<span class="miniMeta">${escapeHtml(row.holderType || "-")}</span>`)}
      ${field("shareChange", `${formatPctBare(row.previous)} → ${formatPctBare(row.current)}`, formatShareRateDelta(row.delta), `shareChangeField ${rateDeltaClass}`)}
      ${field("trend3m", renderMiniTrend(row), "", "trendField")}
      ${field("reason", escapeHtml(row.reasonType || row.reason || "-"), row.reason ? escapeHtml(compactReasonText(row.reason)) : "", "clippedReason", row.reason || row.reasonType)}
      ${field("eventClose", priceDisplay(row.eventClose), priceSubLabel(row.eventCloseDate, "종가 수집 대기"), "num pendingPrice")}
      ${field("currentClose", priceDisplay(row.currentClose), priceSubLabel(row.currentCloseDate), "num pendingPrice")}
      ${field("priceGap", formatSignedPrice(row.priceGap), formatSignedPctPlain(row.priceGapPct), `num ${priceGapClass}`)}
      ${field("tradeValue", moneyBadge(row.tradeValue), "", `num moneyField ${moneyClass}`)}
      ${field("delta", formatSignedShareUnits(row.shareDelta), formatSignedPct(row.delta), `num ${shareDeltaClass}`)}
    </div>
    <div class="holdingDetailLine">
      ${field("eventClose", priceDisplay(row.eventClose), priceSubLabel(row.eventCloseDate, "종가 수집 대기"), "num pendingPrice")}
      ${field("currentClose", priceDisplay(row.currentClose), priceSubLabel(row.currentCloseDate), "num pendingPrice")}
      ${field("priceGap", formatSignedPrice(row.priceGap), formatSignedPctPlain(row.priceGapPct), `num ${priceGapClass}`)}
      ${field("previous", formatShares(row.previousShares), formatPct(row.previous), "num")}
      ${field("current", formatShares(row.currentShares), formatPct(row.current), "num")}
      ${field("reason", `<span class="reasonType">${escapeHtml(row.reasonType)}</span>`, escapeHtml(row.reason || ""), "reasonField compactReason", row.reason || row.reasonType)}
    </div>
  </article>`;
}

function compactReasonText(value) {
  return String(value || "")
    .replace(/[\r\n]+/g, " · ")
    .replace(/\s*-\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function drawInsight(rows, corpName) {
  const box = document.getElementById("insight");
  if (!rows.length) {
    box.innerHTML = `<h2>자동 해석</h2><p class="muted">해석할 공시 데이터가 없습니다.</p>`;
    return;
  }
  const negative = rows.filter((row) => (row.delta || 0) < 0);
  const byReporter = new Map();
  rows.forEach((row) => {
    const key = row.reporter || "미상";
    byReporter.set(key, (byReporter.get(key) || 0) + (row.delta || 0));
  });
  const leadReporter = Array.from(byReporter.entries()).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  const sumDelta = rows.reduce((sum, row) => sum + (row.delta || 0), 0);
  const title = corpName ? `${corpName} 자동 해석` : "시장 전체 자동 해석";
  const stance = sumDelta > 0
    ? "필터 구간에서 보유비율 순증이 우세합니다. 제출인 성격과 접수일 전후 가격 위치를 함께 확인할 만합니다."
    : "감소 공시가 섞여 있어 수급 지지 신호로 단정하기 어렵습니다.";
  const risk = negative.length > 0
    ? `동시에 감소 공시 ${negative.length}건이 있어 추격 매수보다 지지선 확인이 중요합니다.`
    : "감소 공시가 뚜렷하지 않아 수급 노이즈는 상대적으로 낮습니다.";
  box.innerHTML = `<h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(stance)}</p>
    <p>현재 필터 구간 합산 보유비율 변화는 <strong>${sumDelta >= 0 ? "+" : ""}${number.format(sumDelta)}%p</strong>입니다. 가장 영향이 큰 제출인은 <strong>${escapeHtml(leadReporter?.[0] || "-")}</strong>입니다.</p>
    <p>${escapeHtml(risk)} 이 해석은 공시 기반 수급 신호이며, 실제 진입은 일봉 추세, 거래량, 갭 발생 위치, 시장 주도 섹터 여부와 함께 판단해야 합니다.</p>`;
}

function downloadExcel(picked) {
  if (!Array.isArray(picked) && window.exportGate) return window.exportGate(filteredRows(), holdingsKind === "executive" ? "임원·주요주주 공시 전체 데이터" : "5% 대량보유 공시 전체 데이터", downloadExcel);
  const header = ["종목", "보고의무발생일", "접수일", "시장구분", "주주/제출인", "제출인성격", "보고사유구분", "보고사유", "보고의무발생일종가", "보고의무발생일종가기준일", "최근일종가", "최근일종가기준일", "종목가격괴리금액", "종목가격괴리율", "지분변동금액(원)", "직전보유주식등의수", "직전보유비율", "이번보유주식등의수", "이번보유비율", "지분변동주식수(주)", "지분변동비율(%p)", "DART_URL"];
  header.splice(header.length - 1, 0, "공시취득처분단가", "공시단가출처");
  const rows = Array.isArray(picked) ? picked : filteredRows();
  const body = rows.map((row) => [
    row.corpName,
    row.obligationDate,
    row.date,
    row.market,
    row.reporter,
    row.holderType,
    row.reasonType,
    row.reason,
    row.eventClose ?? "",
    row.eventCloseDate,
    row.currentClose ?? "",
    row.currentCloseDate,
    row.priceGap ?? "",
    row.priceGapPct ?? "",
    row.tradeValue ?? "",
    row.previousShares ?? "",
    row.previous ?? "",
    row.currentShares ?? "",
    row.current ?? "",
    row.shareDelta ?? "",
    row.delta ?? "",
    row.disclosedUnitPrice ?? "",
    row.tradePriceSource ?? "",
    row.url,
  ]);
  const html = `<html><head><meta charset="utf-8"></head><body><table><thead><tr>${header.map((item) => `<th>${escapeHtml(item)}</th>`).join("")}</tr></thead><tbody>${body.map((line) => `<tr>${line.map((item) => `<td>${escapeHtml(item)}</td>`).join("")}</tr>`).join("")}</tbody></table></body></html>`;
  const blob = new Blob(["\ufeff" + html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${downloadBaseName()}_${rows.length}건.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

async function downloadTableImage(format = "png") {
  const rows = filteredRows();
  if (!rows.length) return;
  const type = format === "jpg" ? "image/jpeg" : "image/png";
  const extension = format === "jpg" ? "jpg" : "png";
  setImageStatus(`${extension.toUpperCase()} 생성 중...`);
  try {
    const start = (state.page - 1) * state.pageSize;
    const pageRows = rows.slice(start, start + state.pageSize);
    const canvas = renderTableCanvas(pageRows, rows.length);
    const blob = await canvasToBlob(canvas, type);
    downloadBlob(blob, `${downloadBaseName()}_현재페이지.${extension}`);
    setImageStatus(`${extension.toUpperCase()} 저장 완료`);
  } catch (error) {
    console.error(error);
    setImageStatus("이미지 저장 실패. PDF 저장을 사용해 주세요.");
  }
}

function renderTableCanvas(rows, totalRows) {
  const cols = imageColumns();
  const margin = 32;
  const titleHeight = 86;
  const headerHeight = 46;
  const rowHeight = 74;
  const footerHeight = 34;
  const width = Math.max(1180, cols.reduce((sum, col) => sum + col.width, margin * 2));
  const height = titleHeight + headerHeight + rows.length * rowHeight + footerHeight + margin;
  const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  const from = state.from ? state.from : "전체";
  const to = state.to ? state.to : "전체";
  const filterText = [
    `기간 ${from} ~ ${to}`,
    state.market !== "all" ? state.market : "전체 시장",
    state.direction !== "all" ? directionLabel(state.direction) : "전체 지분변동",
    state.search ? `검색 ${state.search}` : "",
    `${state.page}페이지 · ${rows.length}/${totalRows.toLocaleString("ko-KR")}건`,
  ].filter(Boolean).join("  |  ");

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 25px Pretendard, Arial, sans-serif";
  ctx.fillText("대량보유 변동 테이블", margin, 42);
  ctx.fillStyle = "#64748b";
  ctx.font = "700 13px Pretendard, Arial, sans-serif";
  ctx.fillText(filterText, margin, 68);

  let x = margin;
  const headerY = titleHeight;
  ctx.fillStyle = "#fff5f0";
  roundRect(ctx, margin, headerY, width - margin * 2, headerHeight, 8);
  ctx.fill();
  ctx.fillStyle = "#fa4905";
  ctx.fillRect(margin, headerY + headerHeight - 3, width - margin * 2, 3);
  cols.forEach((col) => {
    ctx.fillStyle = "#334155";
    ctx.font = "800 12px Pretendard, Arial, sans-serif";
    drawClippedText(ctx, col.label, x + 10, headerY + 28, col.width - 20);
    x += col.width;
  });

  rows.forEach((row, rowIndex) => {
    const y = titleHeight + headerHeight + rowIndex * rowHeight;
    ctx.fillStyle = rowIndex % 2 ? "#ffffff" : "#fbfcfe";
    ctx.fillRect(margin, y, width - margin * 2, rowHeight);
    ctx.strokeStyle = "#e6ebf1";
    ctx.beginPath();
    ctx.moveTo(margin, y + rowHeight);
    ctx.lineTo(width - margin, y + rowHeight);
    ctx.stroke();

    let cellX = margin;
    cols.forEach((col) => {
      drawImageCell(ctx, row, col, cellX, y, col.width, rowHeight);
      cellX += col.width;
    });
  });

  ctx.fillStyle = "#94a3b8";
  ctx.font = "700 11px Pretendard, Arial, sans-serif";
  ctx.fillText("DART 공시와 공개 가격 데이터 기반 정보 제공용 이미지입니다. 투자 판단은 가격·거래량·시장 상황을 함께 확인하세요.", margin, height - 18);
  return canvas;
}

function imageColumns() {
  const exportColumns = [
    { key: "obligationDate", label: "보고의무발생일" },
    { key: "rcept", label: "접수일" },
    { key: "reporter", label: "주주/제출인" },
    { key: "shareChange", label: "직전 → 이번" },
    { key: "trend3m", label: "1년 추이" },
    { key: "reason", label: "보고사유" },
    { key: "eventClose", label: "보고의무발생일 종가" },
    { key: "currentClose", label: "최근일 종가" },
    { key: "priceGap", label: "종목 가격 괴리" },
    { key: "tradeValue", label: "지분변동금액" },
    { key: "delta", label: "지분변동주식수" },
  ];
  const widths = {
    obligationDate: 112,
    rcept: 112,
    reporter: 160,
    shareChange: 124,
    trend3m: 150,
    reason: 210,
    eventClose: 124,
    currentClose: 124,
    priceGap: 126,
    tradeValue: 142,
    delta: 160,
  };
  return [{ key: "stock", label: "종목", width: 170 }].concat(exportColumns
    .filter((column) => state.visibleColumns.has(column.key))
    .map((column) => ({ ...column, width: widths[column.key] || 120 })));
}

function drawImageCell(ctx, row, col, x, y, width, height) {
  const pad = 10;
  const lines = imageCellLines(row, col.key);
  const tone = imageCellTone(row, col.key);
  const mainColor = tone === "positive" ? "#dc2626" : tone === "negative" ? "#2563eb" : "#111827";
  ctx.fillStyle = mainColor;
  ctx.font = col.key === "stock" ? "800 13px Pretendard, Arial, sans-serif" : "700 12px Pretendard, Arial, sans-serif";
  drawWrappedLine(ctx, lines[0] || "-", x + pad, y + 25, width - pad * 2, col.key === "reporter" ? 2 : 1);
  if (lines[1]) {
    ctx.fillStyle = "#64748b";
    ctx.font = "600 11px Pretendard, Arial, sans-serif";
    drawWrappedLine(ctx, lines[1], x + pad, y + 48, width - pad * 2, 1);
  }
  if (lines[2]) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 10px Pretendard, Arial, sans-serif";
    drawClippedText(ctx, lines[2], x + pad, y + 64, width - pad * 2);
  }
  ctx.strokeStyle = "#eef2f6";
  ctx.beginPath();
  ctx.moveTo(x + width, y + 12);
  ctx.lineTo(x + width, y + height - 12);
  ctx.stroke();
}

function imageCellLines(row, key) {
  if (key === "stock") return [row.corpName, row.stockCode];
  if (key === "source") return ["DART 원문"];
  if (key === "obligationDate") return [formatDate(row.obligationDate)];
  if (key === "rcept") return [formatDate(row.date)];
  if (key === "market") return [row.market];
  if (key === "reporter") return [row.reporter || "-"];
  if (key === "holderType") return [row.holderType || "-"];
  if (key === "shareChange") return [`${formatPctBare(row.previous)} → ${formatPctBare(row.current)}`, formatShareRateDelta(row.delta)];
  if (key === "trend3m") return ["1년 추이", "화면에서 확인"];
  if (key === "reason") return [row.reasonType || "-", row.reason || ""];
  if (key === "eventClose") return [formatPrice(row.eventClose), row.eventCloseDate ? `${row.eventCloseDate} 기준` : ""];
  if (key === "currentClose") return [formatPrice(row.currentClose), row.currentCloseDate ? `${row.currentCloseDate} 기준` : ""];
  if (key === "priceGap") return [formatSignedPrice(row.priceGap), formatSignedPctPlain(row.priceGapPct)];
  if (key === "tradeValue") return [formatSignedMoney(row.tradeValue)];
  if (key === "previous") return [formatShares(row.previousShares), formatPct(row.previous)];
  if (key === "current") return [formatShares(row.currentShares), formatPct(row.current)];
  if (key === "delta") return [formatSignedShares(row.shareDelta), formatSignedPct(row.delta)];
  return [String(row[key] || "-")];
}

function imageCellTone(row, key) {
  if (key === "tradeValue") return row.tradeValue > 0 ? "positive" : row.tradeValue < 0 ? "negative" : "";
  if (key === "delta") return row.shareDelta > 0 ? "positive" : row.shareDelta < 0 ? "negative" : "";
  if (key === "priceGap") return row.priceGap > 0 ? "positive" : row.priceGap < 0 ? "negative" : "";
  return "";
}

function directionLabel(value) {
  if (value === "up") return "지분 증가";
  if (value === "down") return "지분 감소";
  if (value === "cross") return "5% 상향돌파";
  return "전체 지분변동";
}

function drawWrappedLine(ctx, text, x, y, maxWidth, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return;
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  });
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((item, index) => {
    const suffix = index === maxLines - 1 && lines.length > maxLines ? "..." : "";
    drawClippedText(ctx, item + suffix, x, y + index * 16, maxWidth);
  });
}

function drawClippedText(ctx, text, x, y, maxWidth) {
  let output = String(text || "");
  if (ctx.measureText(output).width <= maxWidth) {
    ctx.fillText(output, x, y);
    return;
  }
  while (output.length > 1 && ctx.measureText(`${output}...`).width > maxWidth) {
    output = output.slice(0, -1);
  }
  ctx.fillText(`${output}...`, x, y);
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function canvasToBlob(canvas, type) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("이미지 파일 생성에 실패했습니다."));
    }, type, 0.95);
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  downloadUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadUrl(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function setImageStatus(message) {
  const target = document.getElementById("imageStatus");
  if (!target) return;
  target.textContent = message;
  if (message.includes("완료")) {
    setTimeout(() => {
      if (target.textContent === message) target.textContent = "";
    }, 2500);
  }
}

function collectSameOriginCss() {
  return Array.from(document.styleSheets).map((sheet) => {
    try {
      return Array.from(sheet.cssRules || [])
        .map((rule) => rule.cssText)
        .filter((text) => !text.trim().startsWith("@import"))
        .join("\n");
    } catch (error) {
      return "";
    }
  }).join("\n");
}

function downloadBaseName() {
  const parts = [
    "대량보유스캐너",
    compactDateInput(state.from) || "전체",
    compactDateInput(state.to) || "전체",
    state.market !== "all" ? state.market : "",
    state.direction !== "all" ? state.direction : "",
    state.selectedStock !== "all" ? state.selectedStock : "",
  ].filter(Boolean);
  return parts.join("_");
}

function compactDateInput(value) {
  return String(value || "").replaceAll("-", "");
}

function formatShares(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  return `${Math.round(value).toLocaleString("ko-KR")}주`;
}

function formatSignedShares(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const rounded = Math.round(value);
  return `${directionSymbol(rounded)}${Math.abs(rounded).toLocaleString("ko-KR")}주`;
}

function formatSignedShareUnits(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const rounded = Math.round(value);
  return `${directionSymbol(rounded)}${Math.abs(rounded).toLocaleString("ko-KR")}주`;
}

function formatPct(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  return `${number.format(value)}%`;
}

function formatPrice(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  return `${Math.round(value).toLocaleString("ko-KR")}원`;
}

function formatSignedPrice(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const rounded = Math.round(value);
  return `${directionSymbol(rounded)}${Math.abs(rounded).toLocaleString("ko-KR")}원`;
}

function formatSignedMoney(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const sign = directionSymbol(value);
  const abs = Math.abs(value);
  if (abs >= 100000000) {
    return `${sign}${Math.round(abs / 100000000).toLocaleString("ko-KR")}억원`;
  }
  if (abs >= 10000) {
    return `${sign}${Math.round(abs / 10000).toLocaleString("ko-KR")}만원`;
  }
  return `${sign}${Math.round(abs).toLocaleString("ko-KR")}원`;
}

function formatMoney(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 100000000) {
    return `${sign}${Math.round(abs / 100000000).toLocaleString("ko-KR")}억원`;
  }
  if (abs >= 10000) {
    return `${sign}${Math.round(abs / 10000).toLocaleString("ko-KR")}만원`;
  }
  return `${sign}${Math.round(abs).toLocaleString("ko-KR")}원`;
}

function formatSignedPct(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  return `${directionSymbol(value)}${number.format(Math.abs(value))}%p`;
}

function formatShareRateDelta(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  if (value === 0) return "0.00%p";
  return formatSignedPct(value);
}

function formatSignedPctPlain(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  return `${directionSymbol(value)}${number.format(Math.abs(value))}%`;
}

function directionSymbol(value) {
  if (value > 0) return "▲";
  if (value < 0) return "▼";
  return "";
}

function moneyBadge(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const cls = value < 0 ? "negative" : value > 0 ? "positive" : "neutral";
  return `<span class="moneyBadge ${cls}">${formatSignedMoneyEok(value)}</span>`;
}

function formatSignedMoneyEok(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const sign = directionSymbol(value);
  const eok = Math.abs(value) / 100000000;
  if (eok > 0 && eok < 1) return `${sign}<1억원`;
  return `${sign}${Math.round(eok).toLocaleString("ko-KR")}억원`;
}

function toDateInput(value) {
  const text = String(value || "");
  if (text.length !== 8) return "";
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
}

function defaultFromDate(meta) {
  const end = String(meta?.endDe || "");
  if (end.length !== 8) return toDateInput(meta?.bgnDe);
  const date = new Date(`${end.slice(0, 4)}-${end.slice(4, 6)}-${end.slice(6, 8)}T00:00:00`);
  date.setDate(date.getDate() - 6);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function fromDateInput(value) {
  return String(value || "").replaceAll("-", "");
}

function formatPctBare(value) {
  if (!Number.isFinite(value)) return "-";
  const fixed = Number(value).toFixed(2);
  return fixed.replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

function formatDate(value) {
  const normalized = normalizeDateKey(value);
  return normalized || String(value || "-");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}



























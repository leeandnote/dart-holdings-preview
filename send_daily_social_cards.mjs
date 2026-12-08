import { copyFile, mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { renderYouTubeShort, uploadYouTubeShort } from "./youtube_short.mjs";
import { dailyLedger } from './daily_publish_ledger.mjs';
import {assertDailySendWindow,ownershipMovement} from './daily_social_safety.mjs';

const ROOT = process.cwd();
const CONVEX_URL = "https://quiet-cardinal-118.convex.cloud";
const ymd = (process.argv[2] || kstYmd()).replace(/\D/g, "").slice(0, 8);
const iso = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
const dotted = `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}`;
const dryRun = process.argv.includes("--dry-run");
const keep = process.argv.includes("--keep");
const skipTelegram = process.argv.includes("--skip-telegram");
const channelOnly = process.argv.includes("--channel") || process.argv.includes("--channel-only");
const xOnly = process.argv.includes("--x-only");
const threadsOnly = process.argv.includes("--threads-only");
const instagramOnly = process.argv.includes("--instagram-only");
const youtubeOnly = process.argv.includes("--youtube-only");
const postX = process.argv.includes("--x") || process.argv.includes("--post-x") || xOnly;
const postThreads = process.argv.includes("--threads") || process.argv.includes("--post-threads") || threadsOnly;
const postInstagram = process.argv.includes("--instagram") || process.argv.includes("--post-instagram") || instagramOnly;
const postYouTube = process.argv.includes("--youtube") || process.argv.includes("--post-youtube") || youtubeOnly;
const showXCaptions = process.argv.includes("--show-x-captions");
const allowPartial = process.argv.includes("--allow-partial");
const contractDataArg = process.argv.find((arg) => arg.startsWith("--contract-data="));
const executiveDataArg = process.argv.find((arg) => arg.startsWith("--executive-data="));
const onlyArg = process.argv.find((arg) => arg.startsWith("--only="));
const onlyKinds = onlyArg ? new Set(onlyArg.slice("--only=".length).split(",").map((kind) => kind.trim()).filter(Boolean)) : null;
const replyToArg = process.argv.find((arg) => arg.startsWith("--reply-to="));
const initialReplyTo = replyToArg ? replyToArg.slice("--reply-to=".length).trim() : "";
const xThread = process.argv.includes("--x-thread") || Boolean(initialReplyTo);
const xSeparate = process.argv.includes("--x-separate") || xThread;
const X_CONFIG_PATH = path.join(ROOT, "x_config.local.ps1");
const META_CONFIG_PATH = path.join(ROOT, "meta_config.local.ps1");
let xConfigCache = null;

function kstYmd() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}${get("month")}${get("day")}`;
}

async function convexQuery(queryPath, args = {}) {
  const response = await fetch(`${CONVEX_URL}/api/query`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ path: queryPath, args, format: "json" }),
  });
  const payload = await response.json();
  if (!response.ok || payload.status !== "success") throw new Error(payload.errorMessage || `Convex query failed: ${queryPath}`);
  return payload.value || [];
}

function n(value) {
  if (value === null || value === undefined) return null;
  const num = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(num) ? num : null;
}

function firstNumber(...values) {
  for (const value of values) {
    const num = n(value);
    if (num !== null) return num;
  }
  return null;
}

function pct(value) {
  const num = n(value);
  if (num === null) return "-";
  const rounded = Math.round(num * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function sharesText(value) {
  const num = n(value);
  if (num === null) return "-";
  if (num === 0) return "0주";
  return `${num > 0 ? "+" : "-"}${Math.abs(Math.round(num)).toLocaleString("ko-KR")}주`;
}

function isNeutralOwnershipReason(reason) {
  const text = String(reason || "");
  return /담보|질권|계약변경|주식담보|대여|차입|반환|공동보유|특별관계/.test(text) && !/장내매수|장외매수|매수|취득|장내매도|장외매도|매도|처분/.test(text);
}

function isTradeLikeOwnershipReason(reason) {
  return /장내매수|장외매수|매수|취득|장내매도|장외매도|매도|처분/.test(String(reason || ""));
}

function moneyEok(value) {
  const num = n(value);
  if (num === null || num === 0) return "-";
  const eok = Math.round(Math.abs(num) / 100000000);
  return `${num > 0 ? "+" : "-"}${eok.toLocaleString("ko-KR")}억`;
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function cleanReason(value) {
  return String(value || "기타 사유").replace(/\s+/g, " ").replace(/^- /, "").slice(0, 34);
}

function compactPoint(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (/전환사채|CB|BW/i.test(text)) return "CB/BW";
  if (/장내매수|매수/.test(text)) return "매수";
  if (/장내매도|매도/.test(text)) return "매도";
  if (/담보|질권/.test(text)) return "담보";
  if (/신규/.test(text)) return "신규";
  if (/상속|증여/.test(text)) return "상속/증여";
  if (/특별관계|특수관계/.test(text)) return "특관계";
  if (/보유비율/.test(text)) return "비율변동";
  return text.length > 12 ? `${text.slice(0, 11)}…` : text;
}

function reporterMeta(row, kind) {
  if (kind === "executive") {
    if (row.plannedTrade) return `거래계획 · ${sharesText(row.shareDelta)}`;
    return row.reporterType || "";
  }
  return [row.reporterType, compactPoint(row.reason)].filter(Boolean).join(" · ");
}

function saneAmount(value) {
  const num = n(value);
  return num !== null && Math.abs(num) >= 1000000 ? num : null;
}

function saneRatio(value) {
  const num = n(value);
  return num !== null && num >= 0 && num <= 10000 ? num : null;
}

function contractMoneyEok(value) {
  const num = saneAmount(value);
  if (num === null) return "-";
  return `${Math.round(num / 100000000).toLocaleString("ko-KR")}억원`;
}

function contractRatioText(value) {
  const num = saneRatio(value);
  if (num === null) return "-";
  const rounded = Math.round(num * 10) / 10;
  return `${rounded.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}%`;
}

function cleanContractText(value, max = 44) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function rowModel(row) {
  const prev = n(row.previousRate);
  const cur = n(row.currentRate);
  const delta = n(row.rateDelta);
  const reason = cleanReason(row.reason);
  const previousShares = firstNumber(row.previousShares, row.prevShares, row.previousStockCount, row.beforeShares);
  const currentShares = firstNumber(row.currentShares, row.curShares, row.currentStockCount, row.afterShares);
  let shareDelta = firstNumber(row.shareDelta, row.deltaShares, row.shareChange, row.changedShares, row.stockDelta);
  if (currentShares === 0 && cur !== null && cur > 0) {
    shareDelta = null;
  } else if (previousShares !== null && currentShares !== null) {
    shareDelta = currentShares - previousShares;
  }
  const value = n(row.buyTradeValue) ?? (isTradeLikeOwnershipReason(reason) && !isNeutralOwnershipReason(reason) ? n(row.tradeValue) : null) ?? 0;
  return {
    name: row.corpName || "-",
    code: row.stockCode || "-",
    market: row.market || "-",
    reporter: row.reporter || "-",
    reporterType: /국민연금|연금공단/.test(row.reporter || "") ? "연기금" : row.reporterType || "확인필요",
    prev,
    cur,
    delta,
    rateText: `${pct(prev)} → ${pct(cur)}`,
    deltaText: delta === null ? "-" : `${delta > 0 ? "▲" : delta < 0 ? "▼" : ""}${pct(Math.abs(delta))}%p`,
    deltaClass: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
    shareDelta,
    shareDeltaText: sharesText(shareDelta),
    value,
    reason,
    reportName: row.reportName || "",
    plannedTrade: Boolean(row.plannedTrade) || /거래계획보고서/.test(String(row.reportName || "")),
    receiptNo: row.receiptNo || "",
  };
}

function uniqueRows(rows, limit = 5) {
  const seen = new Set();
  const picked = [];
  for (const row of rows) {
    const key = `${row.code}:${row.reporter}`;
    if (seen.has(key) || row.name === "-") continue;
    seen.add(key);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}

function scoreAbsShares(row) {
  return Math.abs(row.shareDelta ?? 0) + Math.abs(row.value ?? 0) / 10000 + Math.abs(row.delta ?? 0) * 1000;
}

function hasUsefulSignal(row) {
  return Math.abs(row.shareDelta ?? 0) > 0 || Math.abs(row.value ?? 0) > 0 || Math.abs(row.delta ?? 0) >= 0.05;
}

function isPriorityGlobalInstitution(row) {
  return /블랙록|blackrock|모건스탠리|morgan\s*stanley|jp\s*모건|제이피\s*모건|j\.?p\.?\s*morgan/i.test(`${row.reporter} ${row.reporterType}`);
}

function isVerifiedOwnership(row) {
  return Number.isFinite(row.prev) && Number.isFinite(row.cur)
    && row.prev >= 0 && row.prev <= 100 && row.cur >= 0 && row.cur <= 100
    && Boolean(row.reporter) && !/확인중|확인필요|^-$/u.test(row.reporter);
}

function pickFive(rows) {
  rows = rows.filter(isVerifiedOwnership);
  const newEntries = rows.filter((r) => (r.prev ?? 0) < 5 && (r.cur ?? 0) >= 5).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const priorityInstitutions = rows.filter((r) => isPriorityGlobalInstitution(r) && hasUsefulSignal(r)).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const institutions = rows.filter((r) => /JP|J\.P|제이피|모건|블랙록|국민연금|연기금|자산운용|투자신탁|투자자문|Vanguard|BlackRock|Morgan|Capital|Fidelity|트러스톤|VIP|브이아이피/i.test(`${r.reporter} ${r.reporterType}`)).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const increases = rows.filter((r) => (r.delta ?? 0) > 0 || (r.shareDelta ?? 0) > 0).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const decreases = rows.filter((r) => (r.delta ?? 0) < 0 || (r.shareDelta ?? 0) < 0).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const flow = rows.filter((r) => Math.abs(r.value || 0) > 0).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const priorityRows = [...priorityInstitutions.slice(0, 2), ...newEntries, ...institutions, ...increases, ...decreases, ...flow].filter(hasUsefulSignal);
  return uniqueRows(priorityRows.length ? priorityRows : rows, 5).map((row) => ({ ...row, topic: topicForFive(row) }));
}

function topicForFive(row) {
  if ((row.prev ?? 0) < 5 && (row.cur ?? 0) >= 5) return "신규 5%";
  if (/JP|J\.P|제이피|모건|블랙록|국민연금|연기금|자산운용|투자신탁|투자자문/i.test(`${row.reporter} ${row.reporterType}`)) return "기관";
  if ((row.delta ?? 0) > 0 || (row.shareDelta ?? 0) > 0) return "확대";
  if ((row.delta ?? 0) < 0 || (row.shareDelta ?? 0) < 0) return "축소";
  return "주요";
}

function pickExecutive(rows) {
  rows = rows.filter(isVerifiedOwnership);
  const plannedTrades = rows.filter((r) => r.plannedTrade).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const increases = rows.filter((r) => (r.delta ?? 0) > 0 || (r.shareDelta ?? 0) > 0).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const decreases = rows.filter((r) => (r.delta ?? 0) < 0 || (r.shareDelta ?? 0) < 0).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const insiders = rows.filter((r) => /오너|특수관계|대표|이사|상무|전무|사장|회장|주요주주|개인/i.test(`${r.reporter} ${r.reporterType}`)).sort((a, b) => scoreAbsShares(b) - scoreAbsShares(a));
  const flow = rows.filter((r) => Math.abs(r.value || 0) > 0).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const priorityRows = [...plannedTrades, ...increases, ...decreases, ...insiders, ...flow].filter(hasUsefulSignal);
  return uniqueRows(priorityRows.length ? priorityRows : rows, 5).map((row) => ({ ...row, topic: topicForExecutive(row) }));
}

function topicForExecutive(row) {
  if (row.plannedTrade) return "거래계획";
  if ((row.delta ?? 0) > 0 || (row.shareDelta ?? 0) > 0) return "증가";
  if ((row.delta ?? 0) < 0 || (row.shareDelta ?? 0) < 0) return "감소";
  if (/주요주주/i.test(`${row.reporter} ${row.reporterType}`)) return "주요주주";
  return "임원";
}

async function loadExtraExecutiveRows() {
  const filePath = executiveDataArg
    ? path.resolve(executiveDataArg.slice("--executive-data=".length))
    : path.join(ROOT, "site", "data", "executive_overrides", `${ymd}.json`);
  if (!existsSync(filePath)) return [];
  const payload = JSON.parse(await readFile(filePath, "utf8"));
  return Array.isArray(payload) ? payload : (payload.rows || []);
}

async function loadContractRows() {
  try {
    const rows = await convexQuery("dart:listContractDailyReportItems", { reportDate: ymd, limit: 500 });
    if (Array.isArray(rows) && rows.length) {
      return rows.map((row) => ({
        "공시유형": "단일판매·공급계약",
        "접수일": row.reportDate,
        "종목명": row.corpName,
        "종목코드": row.stockCode,
        "시장": row.market,
        "계약금액": row.amount,
        "매출대비비율": row.salesRatio,
        "계약상대방": row.counterparty,
        "계약내용": row.content,
        "보고서명": row.reportName,
      }));
    }
  } catch (error) {
    console.warn("Convex contract rows unavailable; using static disclosure signals", error);
  }
  const filePath = contractDataArg ? path.resolve(contractDataArg.slice("--contract-data=".length)) : path.join(ROOT, "site", "data", "disclosure_signals.json");
  if (!existsSync(filePath)) return [];
  const payload = JSON.parse(await readFile(filePath, "utf8"));
  return (payload.rows || []).filter((row) => {
    const type = String(row["공시유형"] || "");
    const date = String(row["접수일"] || "").replace(/\D/g, "").slice(0, 8);
    return type === "단일판매·공급계약" && date === ymd;
  });
}

async function loadMajorEventRows() {
  try {
    const rows = await convexQuery("dart:listMajorEventDailyReportItemsRange", {
      bgnDe: ymd,
      endDe: ymd,
      limit: 500,
    });
    if (Array.isArray(rows) && rows.length > 0) return rows;
  } catch (error) {
    console.warn("Convex major-event rows unavailable; using static disclosure signals", error);
  }
  const filePath = path.join(ROOT, "site", "data", "disclosure_signals.json");
  if (!existsSync(filePath)) return [];
  const payload = JSON.parse(await readFile(filePath, "utf8"));
  return (payload.rows || []).filter((row) => {
    const type = String(row["공시유형"] || "");
    const date = String(row["접수일"] || "").replace(/\D/g, "").slice(0, 8);
    return type === "투자판단관련주요경영사항" && date === ymd;
  });
}

function majorEventKind(text) {
  if (/임상|IND|시험계획|품목허가/i.test(text)) return "임상/IND";
  if (/기술수출|라이선스|마일스톤|기술료/i.test(text)) return "기술수출";
  if (/소송|중재|가처분|판결|청구/i.test(text)) return "소송";
  if (/단일판매|공급계약|수주|낙찰|계약체결/i.test(text)) return "단일판매·수주";
  return "주요경영사항";
}

function cleanMajorEventTitle(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  const parenthetical = [...text.matchAll(/\(([^()]*)\)/g)].map((match) => match[1]).filter((part) => !/정정/.test(part)).at(-1);
  return cleanContractText(parenthetical || text.replace(/^\[?기재정정\]?\s*/, "").replace(/투자판단\s*관련\s*주요경영사항/gi, "").replace(/^[:：\-\/()\s]+/, ""), 38) || "주요경영사항 공시";
}

function majorEventMetric(text, kind) {
  const source = String(text || "").replace(/\s+/g, " ");
  if (/임상|IND/i.test(kind)) {
    const outcome = source.match(/(?:승인\s*)?신청\s*(?:반려|철회)|승인\s*(?:취소|거절)/)?.[0];
    if (outcome) return outcome;
    const stage = source.match(/(?:미국|국내|한국|유럽|글로벌)?\s*(?:제\s*)?\d(?:\/\d[a-z]?)?\s*상/i)?.[0]?.replace(/\s+/g, " ");
    const result = source.match(/(?:top\s*line(?:\s*data)?|CSR|결과보고서)\s*수령/i)?.[0];
    if (result) return [stage?.trim(), /top\s*line/i.test(result) ? "탑라인 결과 수령" : "결과보고서 수령"].filter(Boolean).join(" · ");
    const status = source.match(/IND\s*(?:승인\s*신청|신청|승인)|임상시험(?:계획)?\s*(?:변경승인신청|승인신청|변경승인|신청|승인|결과)|CSR\s*수령/i)?.[0]?.replace(/\s+/g, " ");
    return [stage, status].filter(Boolean).join(" · ").trim() || "임상 단계 원문 확인";
  }
  if (/기술이전|파트너십/i.test(kind) && /Teva Pharmaceuticals/i.test(source)) {
    return "Teva Pharmaceuticals 파트너십";
  }
  const eok = source.match(/(?:약\s*)?[\d,.]+\s*억\s*원?/i)?.[0]?.replace(/\s+/g, "");
  const foreign = source.match(/(?:USD|US\$|\$|EUR|€)\s*[\d,.]+\s*(?:M|million|백만)?/i)?.[0];
  const won = source.match(/(?:낙찰금액|계약금액)\s*\(원\)\s*[:：]\s*([\d,]+)/)?.[1];
  if (!eok && won) return `${(Number(won.replaceAll(",", "")) / 1e8).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억원`;
  return [eok, foreign].filter(Boolean).join(" · ") || (kind === "소송" ? "소송 진행상황" : "핵심 수치 원문 확인");
}

function pickMajorEvents(rows) {
  const seen = new Set();
  return rows.map((row) => {
    const detail = row.detail || row["주요내용"] || "";
    const source = `${row.reportName || row["보고서명"] || ""} ${row.eventTitle || ""} ${detail}`;
    let kind = row.eventType || majorEventKind(source);
    let title = row.eventTitle
      ? cleanContractText(row.eventTitle, 48)
      : cleanMajorEventTitle(row.reportName || row["보고서명"] || detail);
    title = title
      .replace(/^임상시험결과\)?\s*\(?/i, "")
      .replace(/^임상시험계획승인신청등결정\)?\s*\(?/i, "")
      .replace(/^임상시험계획변경승인(?:신청)?\)?\s*\(?/i, "")
      .replace(/^자회사의 주요경영사항\)?\s*\(?/i, "")
      .replace(/\)+$/, "")
      .trim();
    if (/HY209겔/.test(`${title} ${detail}`) && /제\s*2상/.test(`${title} ${detail}`)) {
      title = "HY209겔 아토피 피부염 제2상 결과보고서 수령";
    }
    if (/SB41/.test(source) && /SB44/.test(source) && /파트너십/.test(source)) {
      title = "SB41·SB44 바이오시밀러 파트너십 계약 체결";
    }
    if (/^(?:자회사의 )?주요경영사항(?: 공시)?$/.test(title)) {
      const licensedAsset = detail.match(/(?:표적항암제\s*)?([^\s,]+)에 대한 기술이전계약.*?계약 해지 및 권리 반환/);
      title = licensedAsset
        ? `${licensedAsset[1]} 기술이전 계약 해지 및 권리 반환`
        : cleanContractText(String(detail).split(/[.。]/)[0], 38) || title;
    }
    if (/기술이전.*(?:해지|반환)|라이선스.*(?:해지|반환)/.test(`${title} ${detail}`)) kind = "기술이전";
    else if (/기술이전|기술도입|라이선스|공동연구|파트너십|독점판매권/.test(title)) kind = "기술이전";
    if (/주식양수도|최대주주\s*변경/.test(title)) kind = "지배구조";
    const storedMetric = String(row.metric || "").trim();
    const fullTitle = String(row.eventTitle || row.reportName || row["보고서명"] || title);
    const explicitClinicalOutcome = /임상|IND/i.test(kind) && /승인신청(?!등)|신청\s*(?:반려|철회)|승인\s*(?:취소|거절)|(?:top\s*line(?:\s*data)?|CSR|결과보고서)\s*수령/i.test(fullTitle);
    const metric = explicitClinicalOutcome ? majorEventMetric(fullTitle, kind) : storedMetric && !/^(?:원문|핵심 수치|임상 진행단계)/.test(storedMetric)
      ? storedMetric
      : majorEventMetric(source, kind);
    return {
      name: row.corpName || row["종목명"] || "-",
      code: row.stockCode || row["종목코드"] || "-",
      market: row.market || row["시장"] || "-",
      kind,
      title,
      detail: cleanContractText(detail, 90),
      metric: /^(?:원문|핵심 수치)/.test(metric) ? title : metric,
    };
  }).filter((row) => {
    const key = `${row.code}:${row.title}`;
    if (row.name === "-" || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 5);
}

function majorEventCardHtml({ rows, total }) {
  const tableRows = rows.map((row) => `<tr><td><strong class="stock">${esc(row.name)}</strong><span>${esc(row.code)} · ${esc(row.market)}</span></td><td><b class="pill">${esc(row.kind)}</b><span class="event-title">${esc(row.title)}</span></td><td><strong class="metric">${esc(row.metric)}</strong></td></tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;width:1080px;height:1920px;font-family:"Noto Sans CJK KR",Pretendard,sans-serif;color:#111c30}.card{position:relative;width:1080px;height:1920px;padding:214px 72px 168px;overflow:hidden;background:linear-gradient(180deg,#f8faff,#fff 56%,#f8fafc)}.orb{position:absolute;right:-116px;top:250px;width:520px;height:520px;border-radius:50%;background:radial-gradient(circle at 35% 32%,#f5f8ff,#c7d7fa 55%,#a9c0f2 82%);opacity:.74}.orbit{position:absolute;right:28px;top:394px;width:610px;height:178px;border:2px solid #3266d533;border-radius:50%;transform:rotate(-12deg)}header{position:relative;z-index:2;margin-bottom:54px}.meta{display:flex;justify-content:space-between;margin-bottom:34px}.date{font-size:35px;font-weight:900;color:#3266d5}.brand{font-size:30px;font-weight:900;color:#424b5b}.kicker{display:inline-flex;padding:11px 17px;border:1px solid #3266d555;border-radius:999px;background:#f1f5ff;color:#3266d5;font-size:23px;font-weight:900}.title{margin:23px 0 0;font-size:56px;font-weight:950}.subtitle{margin-top:18px;font-size:23px;color:#647085;font-weight:780}.panel{position:relative;z-index:2;border:1px solid #dbe2ec;border-radius:28px;background:#fff;overflow:hidden;box-shadow:0 28px 90px #0f172a14}.panelHead{display:flex;justify-content:space-between;padding:25px 30px;border-bottom:1px solid #e7ebf1}.panelHead strong{font-size:28px}.panelHead span{font-size:20px;color:#647085;font-weight:800}table{width:100%;border-collapse:collapse;table-layout:fixed}th{height:64px;background:#f6f8fb;color:#68758a;font-size:20px}td{height:172px;padding:20px 18px;text-align:center;border-bottom:1px solid #eef2f6;overflow:hidden}.stock{display:block;color:#3266d5;font-size:30px;font-weight:950}td span{display:block;margin-top:8px;color:#738096;font-size:18px;font-weight:740}td:nth-child(2){text-align:left}.pill{display:inline-block;padding:7px 14px;border:1px solid #b9c9ed;border-radius:999px;background:#f1f5ff;color:#3f5f9f;font-size:17px}.pill+strong{display:block;margin-top:13px;font-size:22px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.metric{font-size:25px;font-weight:900}.note{position:absolute;left:72px;bottom:236px;color:#8b95a1;font-size:18px;font-weight:700}.source{position:absolute;right:72px;bottom:186px;color:#a5adb8;font-size:16px;font-weight:800}col:nth-child(1){width:31%}col:nth-child(2){width:42%}col:nth-child(3){width:27%}
  .event-title{display:block;margin-top:13px;color:#263449;font-size:22px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  </style></head><body><main class="card"><div class="orb"></div><div class="orbit"></div><header><div class="meta"><div class="date">${dotted}</div><div class="brand">LEE &amp; NOTE</div></div><span class="kicker">MAJOR EVENT REPORT</span><h1 class="title">${dotted} 주요 투자판단공시</h1><p class="subtitle">임상·수주·기술수출 등 투자판단 핵심 사건을 정리했습니다.</p></header><section class="panel"><div class="panelHead"><strong>Daily DART 요약표</strong><span>총 ${total.toLocaleString("ko-KR")}건 중 핵심 ${rows.length}건</span></div><table><colgroup><col><col><col></colgroup><thead><tr><th>종목</th><th>유형 / 핵심 사건</th><th>핵심지표</th></tr></thead><tbody>${tableRows}</tbody></table></section><p class="note">공시 원문에서 핵심 사건과 수치를 추출한 요약 자료입니다. 특정 종목의 매수·매도 추천이 아닙니다.</p><div class="source">출처: DART 전자공시</div></main></body></html>`;
}

function pickContracts(rows) {
  const valid = rows
    .map((row) => ({
      name: row["종목명"],
      code: row["종목코드"],
      market: row["시장"],
      amount: saneAmount(row["계약금액"]),
      ratio: saneRatio(row["매출대비비율"]),
      party: cleanContractText(row["계약상대방"] || "영업비밀 보호 비공개", 24),
      content: cleanContractText(row["계약내용"] || row["보고서명"], 42),
    }))
    .filter((row) => row.name && row.code && (row.amount !== null || row.ratio !== null));

  const seen = new Set();
  const unique = [];
  for (const row of valid.sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))) {
    const key = `${row.code}:${row.party}:${row.content}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
    if (unique.length >= 5) break;
  }
  return unique;
}

function cardHtml({ kind, title, subtitle, rows, total }) {
  const accent = kind === "executive" ? "#8c7bd8" : "#ff6b35";
  const soft = kind === "executive" ? "#f4f2ff" : "#fff2ed";
  const label = kind === "executive" ? "EXECUTIVE REPORT" : "5% REPORT";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:1080px;height:1920px;background:#f7f5f2;font-family:"Noto Sans CJK KR",Pretendard,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#111827}
    .card{position:relative;width:1080px;height:1920px;padding:214px 74px 168px;overflow:hidden;background:linear-gradient(180deg,#faf8f5 0%,#ffffff 54%,#f8fafc 100%)}
    .orb{position:absolute;right:-126px;top:252px;width:500px;height:500px;border-radius:50%;background:radial-gradient(circle at 38% 36%,${soft},${accent}66 52%,transparent 70%);opacity:.78}
    .orbit{position:absolute;right:26px;top:392px;width:600px;height:174px;border:2px solid ${accent}33;border-radius:50%;transform:rotate(-13deg)}
    .dots{position:absolute;inset:0;background-image:radial-gradient(#cbd5e1 1.2px,transparent 1.2px);background-size:34px 34px;opacity:.30}
    header{position:relative;z-index:2;margin-bottom:54px}.meta{display:flex;align-items:center;justify-content:space-between;margin-bottom:34px}.date{font-size:35px;font-weight:900;color:${accent}}.brand{font-size:30px;font-weight:900;color:#57534e;letter-spacing:0}.kicker{display:inline-flex;padding:11px 17px;border:1px solid ${accent}55;border-radius:999px;background:${soft};color:${accent};font-size:23px;font-weight:900}.title{margin:23px 0 0;font-size:56px;line-height:1.12;letter-spacing:0;font-weight:950;color:#0f172a}.subtitle{margin-top:18px;font-size:23px;line-height:1.35;color:#647085;font-weight:780;max-width:none;white-space:nowrap}
    .panel{position:relative;z-index:2;border:1px solid #d8dee8;border-radius:28px;background:rgba(255,255,255,.95);overflow:hidden;box-shadow:0 28px 80px rgba(15,23,42,.09)}
    .panelHead{display:flex;align-items:center;justify-content:space-between;padding:25px 30px;border-bottom:1px solid #e5eaf0}.panelHead strong{font-size:28px}.panelHead span{font-size:20px;color:#64748b;font-weight:800}
    table{width:100%;border-collapse:collapse;table-layout:fixed}th{height:64px;background:#f8fafc;color:#64748b;font-size:20px;font-weight:900;border-bottom:1px solid #e5eaf0}td{height:172px;padding:20px 18px;border-bottom:1px solid #edf1f5;text-align:center;vertical-align:middle;font-size:24px;line-height:1.28;font-weight:620;color:#172033;overflow:hidden}tr:last-child td{border-bottom:0}.name{display:block;font-size:31px;font-weight:950;color:${accent}}.sub{display:block;margin:8px auto 0;font-size:18px;font-weight:740;color:#738096}.reporter{display:block;max-width:100%;margin:0 auto;font-size:24px;font-weight:860;color:#111827}.reporter,.sub{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rateMain{font-size:31px;font-weight:940}.up{display:inline-block;margin-top:8px;color:#ef3b2d;font-size:22px;font-weight:920}.down{display:inline-block;margin-top:8px;color:#2563eb;font-size:22px;font-weight:920}.flat{display:inline-block;margin-top:8px;color:#64748b;font-size:22px;font-weight:900}.note{position:relative;z-index:2;margin:22px 0 0;color:#8b95a1;font-size:19px;line-height:1.55;font-weight:700}.source{position:relative;z-index:2;margin-top:18px;text-align:right;color:#a6adb8;font-size:17px;font-weight:800}
    col:nth-child(1){width:31%}col:nth-child(2){width:29%}col:nth-child(3){width:40%}
  </style></head><body><main class="card"><div class="dots"></div><div class="orb"></div><div class="orbit"></div><header><div class="meta"><div class="date">${dotted}</div><div class="brand">LEE &amp; NOTE</div></div><span class="kicker">${label}</span><h1 class="title">${esc(title)}</h1><p class="subtitle">${esc(subtitle)}</p></header><section class="panel"><div class="panelHead"><strong>Daily DART 요약표</strong><span>총 ${total.toLocaleString("ko-KR")}건 중 핵심 ${rows.length}건</span></div><table><colgroup><col/><col/><col/></colgroup><thead><tr><th>종목</th><th>지분 변화</th><th>제출인</th></tr></thead><tbody>${rows.map((r)=>`<tr><td><span class="name">${esc(r.name)}</span><span class="sub">${esc(r.code)} · ${esc(r.market)}</span></td><td><strong class="rateMain">${esc(r.rateText)}</strong><br><span class="${r.deltaClass}">${esc(r.deltaText)}</span></td><td><span class="reporter">${esc(r.reporter)}</span><span class="sub">${esc(reporterMeta(r, kind))}</span></td></tr>`).join("")}</tbody></table></section><p class="note">공시 원문과 제출인 성격을 빠르게 비교하기 위한 요약 자료입니다. 특정 종목의 매수·매도 추천이 아닙니다.</p><div class="source">출처: DART 전자공시</div></main></body></html>`;
}

function contractCardHtml({ rows, total }) {
  const tableRows = rows.map((row) => `
    <tr>
      <td><strong class="stock">${esc(row.name)}</strong><span>${esc(row.code)} · ${esc(row.market)}</span></td>
      <td class="amount"><b>${esc(contractMoneyEok(row.amount))}</b><span>매출액 대비 ${esc(contractRatioText(row.ratio))}</span><i><em style="width:${Math.min(100, row.ratio || 0)}%"></em></i></td>
      <td><strong>${esc(row.party)}</strong><span>${esc(row.content)}</span></td>
    </tr>
  `).join("");

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:1080px;height:1920px;background:#f8f6f3;font-family:"Noto Sans CJK KR",Pretendard,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#101827}
    .card{position:relative;width:1080px;height:1920px;overflow:hidden;padding:214px 72px 168px;background:linear-gradient(180deg,#fbfaf8 0%,#fff 55%,#f7fafc 100%)}
    .dots{position:absolute;inset:0;background-image:radial-gradient(#d5dbe4 1.15px,transparent 1.15px);background-size:34px 34px;opacity:.24}
    .planet{position:absolute;right:-116px;top:250px;width:520px;height:520px;border-radius:50%;background:radial-gradient(circle at 35% 32%,#fff4ed 0%,#8fd8cc 48%,#5f9d97 82%);opacity:.72;box-shadow:0 36px 120px rgba(15,23,42,.10), inset -40px -50px 70px rgba(93,54,46,.14)}
    .orbit{position:absolute;right:28px;top:394px;width:610px;height:178px;border:2px solid rgba(15,159,143,.22);border-radius:50%;transform:rotate(-12deg)}
    header{position:relative;z-index:2;margin-bottom:54px}.meta{display:flex;align-items:center;justify-content:space-between;margin-bottom:34px}.date{color:#0f9f8f;font-size:35px;font-weight:900}.brand{color:#5b5f67;font-size:30px;font-weight:900}
    .kicker{display:inline-flex;padding:11px 17px;border:1px solid rgba(15,159,143,.30);border-radius:999px;background:#e9fbf7;color:#0f9f8f;font-size:23px;font-weight:900}.title{margin:23px 0 0;font-size:56px;line-height:1.12;font-weight:950;letter-spacing:0;color:#0f172a}.subtitle{width:930px;margin:18px 0 0;color:#647085;font-size:23px;line-height:1.35;font-weight:780;white-space:nowrap}
    .panel{position:relative;z-index:2;border:1px solid #dbe2ec;border-radius:28px;background:rgba(255,255,255,.96);overflow:hidden;box-shadow:0 28px 90px rgba(15,23,42,.08)}.panelHead{display:flex;justify-content:space-between;align-items:center;padding:25px 30px;border-bottom:1px solid #e7ebf1}.panelHead strong{font-size:24px}.panelHead span{color:#647085;font-size:17px;font-weight:800}
    .panelHead strong{font-size:28px}.panelHead span{font-size:20px}
    table{width:100%;border-collapse:collapse;table-layout:fixed}th{height:64px;background:#f8fafc;color:#6b7688;font-size:20px;font-weight:900;border-bottom:1px solid #e5eaf0}td{height:172px;padding:20px 18px;text-align:center;vertical-align:middle;border-bottom:1px solid #eef2f6;font-size:24px;line-height:1.28;font-weight:640;overflow:hidden}tr:last-child td{border-bottom:0}.stock{display:block;color:#0f9f8f;font-size:31px;font-weight:950}td span{display:block;margin-top:8px;color:#778397;font-size:18px;font-weight:740;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}td b{font-size:29px;font-weight:930}.amount span{font-size:20px;color:#64748b}.panel td:nth-child(3){text-align:left}.panel td:nth-child(3) strong{display:block;color:#172033;font-size:24px;font-weight:880;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.panel td:nth-child(3) span{font-size:18px;line-height:1.38}i{display:block;width:150px;height:10px;margin:11px auto 0;border-radius:999px;background:#edf1f6;overflow:hidden}i em{display:block;height:100%;border-radius:999px;background:#0f9f8f}
    .note{position:absolute;left:72px;right:72px;bottom:236px;color:#8b95a1;font-size:17px;line-height:1.55;font-weight:700}.source{position:absolute;right:72px;bottom:186px;color:#a5adb8;font-size:15px;font-weight:800}
    col:nth-child(1){width:31%}col:nth-child(2){width:29%}col:nth-child(3){width:40%}
  </style></head><body><main class="card"><div class="dots"></div><div class="planet"></div><div class="orbit"></div><header><div class="meta"><div class="date">${dotted}</div><div class="brand">LEE &amp; NOTE</div></div><span class="kicker">CONTRACT REPORT</span><h1 class="title">${dotted} 주요 대형수주보고</h1><p class="subtitle">계약금액과 매출 대비 비중이 눈에 띄는 수주 공시를 정리했습니다.</p></header><section class="panel"><div class="panelHead"><strong>Daily DART 요약표</strong><span>총 ${total.toLocaleString("ko-KR")}건 중 핵심 ${rows.length}건</span></div><table><colgroup><col><col><col></colgroup><thead><tr><th>종목</th><th>계약금액<br>(매출액 대비)</th><th>계약상대방 / 내용</th></tr></thead><tbody>${tableRows}</tbody></table></section><p class="note">공시 원문과 제출인 성격을 빠르게 비교하기 위한 요약 자료입니다. 특정 종목의 매수·매도 추천이 아닙니다.</p><div class="source">출처: DART 전자공시</div></main></body></html>`;
}
function chromePath() {
  const candidates = [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error("Chrome or Edge was not found for PNG rendering.");
  return found;
}

async function renderPng(html, outDir, name) {
  const htmlPath = path.join(outDir, `${name}.html`);
  const pngPath = path.join(outDir, `${name}.png`);
  await writeFile(htmlPath, html, "utf8");
  const result = spawnSync(chromePath(), [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1080,1920",
    `--screenshot=${pngPath}`,
    `file:///${htmlPath.replace(/\\/g, "/")}`,
  ], { encoding: "utf8" });
  if (result.status !== 0 || !existsSync(pngPath)) throw new Error(`PNG render failed: ${result.stderr || result.stdout}`);
  return pngPath;
}

function convertToJpeg(sourcePath, targetPath) {
  const result = spawnSync("ffmpeg", [
    "-y",
    "-i", sourcePath,
    "-frames:v", "1",
    "-q:v", "2",
    targetPath,
  ], { encoding: "utf8" });
  if (result.status !== 0 || !existsSync(targetPath)) {
    throw new Error(`Instagram JPEG conversion failed: ${result.stderr || result.stdout}`);
  }
}

async function loadTelegramConfig() {
  const configPath = path.join(ROOT, "telegram_config.local.ps1");
  const text = existsSync(configPath) ? await readFile(configPath, "utf8") : "";
  const value = (key) => process.env[key] || text.match(new RegExp(`${key}\\s*=\\s*["']([^"']+)`))?.[1] || "";
  const token = value("TELEGRAM_BOT_TOKEN").replace(/^bot/, "");
  const channelId = value("TELEGRAM_CHANNEL_ID");
  const chatId = channelOnly ? channelId : (channelId || value("TELEGRAM_CHAT_ID"));
  if (!token || !chatId) throw new Error(channelOnly ? "Telegram channel config is missing. Add TELEGRAM_CHANNEL_ID." : "Telegram config is missing.");
  return { token, chatId };
}

async function loadXConfig() {
  if (xConfigCache) return xConfigCache;
  const text = existsSync(X_CONFIG_PATH) ? await readFile(X_CONFIG_PATH, "utf8") : "";
  const value = (key) => process.env[key] || text.match(new RegExp(`${key}\\s*=\\s*["']([^"']+)`))?.[1] || "";
  const accessToken = value("X_ACCESS_TOKEN") || value("X_BEARER_TOKEN");
  const refreshToken = value("X_REFRESH_TOKEN");
  const clientId = value("X_CLIENT_ID");
  const clientSecret = value("X_CLIENT_SECRET");
  const oauth1 = {
    consumerKey: value("X_API_KEY") || value("X_CONSUMER_KEY"),
    consumerSecret: value("X_API_KEY_SECRET") || value("X_CONSUMER_SECRET"),
    accessToken: value("X_OAUTH1_ACCESS_TOKEN"),
    accessTokenSecret: value("X_OAUTH1_ACCESS_TOKEN_SECRET"),
  };
  const hasOAuth1 = Object.values(oauth1).every(Boolean);
  if (!accessToken && !hasOAuth1) {
    throw new Error("X config is missing. Add OAuth 1.0a keys or an OAuth 2.0 user access token.");
  }
  xConfigCache = { accessToken, refreshToken, clientId, clientSecret, oauth1: hasOAuth1 ? oauth1 : null };
  return xConfigCache;
}

async function loadMetaConfig() {
  const text = existsSync(META_CONFIG_PATH) ? await readFile(META_CONFIG_PATH, "utf8") : "";
  const value = (key) => process.env[key] || text.match(new RegExp(`${key}\\s*=\\s*["']([^"']+)["']`))?.[1] || "";
  const accessToken = value("THREADS_ACCESS_TOKEN");
  const userId = value("THREADS_USER_ID") || "me";
  if (!accessToken) throw new Error("Threads config is missing. Add THREADS_ACCESS_TOKEN.");
  return { accessToken, userId };
}

async function loadInstagramConfig() {
  const text = existsSync(META_CONFIG_PATH) ? await readFile(META_CONFIG_PATH, "utf8") : "";
  const value = (key) => process.env[key] || text.match(new RegExp(`${key}\\s*=\\s*["']([^"']+)["']`))?.[1] || "";
  const accessToken = value("INSTAGRAM_ACCESS_TOKEN");
  const userId = value("INSTAGRAM_USER_ID");
  if (!accessToken || !userId) throw new Error("Instagram config is missing. Add INSTAGRAM_ACCESS_TOKEN and INSTAGRAM_USER_ID.");
  return { accessToken, userId };
}

function psQuote(value) {
  return String(value || "").replaceAll("`", "``").replaceAll('"', '`"');
}

async function saveXConfig(config) {
  const lines = [
    "# X API OAuth 2.0 tokens for Lee&Note social cards.",
    "# Keep this file local. It is ignored by git.",
    config.clientId ? `$env:X_CLIENT_ID = "${psQuote(config.clientId)}"` : "",
    config.clientSecret ? `$env:X_CLIENT_SECRET = "${psQuote(config.clientSecret)}"` : "",
    `$env:X_ACCESS_TOKEN = "${psQuote(config.accessToken)}"`,
    config.refreshToken ? `$env:X_REFRESH_TOKEN = "${psQuote(config.refreshToken)}"` : "",
    config.oauth1?.consumerKey ? `$env:X_API_KEY = "${psQuote(config.oauth1.consumerKey)}"` : "",
    config.oauth1?.consumerSecret ? `$env:X_API_KEY_SECRET = "${psQuote(config.oauth1.consumerSecret)}"` : "",
    config.oauth1?.accessToken ? `$env:X_OAUTH1_ACCESS_TOKEN = "${psQuote(config.oauth1.accessToken)}"` : "",
    config.oauth1?.accessTokenSecret ? `$env:X_OAUTH1_ACCESS_TOKEN_SECRET = "${psQuote(config.oauth1.accessTokenSecret)}"` : "",
  ].filter(Boolean);
  await writeFile(X_CONFIG_PATH, `${lines.join("\n")}\n`, "utf8");
}

async function refreshXConfig(config) {
  if (!config.refreshToken || !config.clientId) {
    throw new Error("X access token expired. Add X_CLIENT_ID to x_config.local.ps1 so the refresh token can be used automatically.");
  }
  const headers = { "content-type": "application/x-www-form-urlencoded" };
  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: config.refreshToken,
  });
  if (config.clientSecret) {
    const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
    headers.authorization = `Basic ${basic}`;
  } else {
    params.set("client_id", config.clientId);
  }
  const response = await fetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers,
    body: params,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    const detail = body.error_description || body.detail || body.error || body.title || `HTTP ${response.status}`;
    throw new Error(`X token refresh failed: ${detail}`);
  }
  xConfigCache = {
    ...config,
    accessToken: body.access_token,
    refreshToken: body.refresh_token || config.refreshToken,
  };
  await saveXConfig(xConfigCache);
  return xConfigCache;
}

function telegramTitleFirst(caption) {
  const lines = String(caption).split("\n");
  const titleIndex = lines.findIndex((line) => /^\[\d{4}-\d{2}-\d{2} DART전자공시 주요 이슈\]$/.test(line.trim()));
  if (titleIndex <= 0) return caption;
  const [title] = lines.splice(titleIndex, 1);
  return `${title.trim()}\n\n${lines.join("\n").trim().replace(/\n{3,}/g, "\n\n")}`;
}

async function sendMediaGroup(cards, caption) {
  caption = telegramTitleFirst(caption);
  const { token, chatId } = await loadTelegramConfig();
  const selected = cards.slice(0, 10);
  if (!selected.length) return;
  const form = new FormData();
  form.set("chat_id", chatId);
  const media = [];
  for (const [index, card] of selected.entries()) {
    const field = `photo${index}`;
    form.set(field, new Blob([await readFile(card.file)], { type: "image/png" }), path.basename(card.file));
    media.push({
      type: "photo",
      media: `attach://${field}`,
      ...(index === 0 ? { caption: caption.slice(0, 1024) } : {}),
    });
  }
  form.set("media", JSON.stringify(media));
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMediaGroup`, { method: "POST", body: form });
  const body = await response.json();
  if (!response.ok || !body.ok) throw new Error(body.description || `Telegram sendMediaGroup HTTP ${response.status}`);
  return body.result.map(({ message_id: messageId }) => messageId);
}

async function xFetch(pathname, options = {}, retry = true) {
  let config = await loadXConfig();
  const response = await fetch(`https://api.x.com${pathname}`, {
    ...options,
    headers: {
      authorization: `Bearer ${config.accessToken}`,
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 && retry) {
    config = await refreshXConfig(config);
    return xFetch(pathname, options, false);
  }
  if (!response.ok || body.errors?.length) {
    const detail = body.errors?.map((error) => error.detail || error.title || JSON.stringify(error)).join("; ") || body.detail || body.title || body.reason || `HTTP ${response.status}`;
    throw new Error(`X API failed ${pathname}: ${detail}`);
  }
  return body;
}

function oauthPercent(value) {
  return encodeURIComponent(String(value))
    .replaceAll("!", "%21")
    .replaceAll("'", "%27")
    .replaceAll("(", "%28")
    .replaceAll(")", "%29")
    .replaceAll("*", "%2A");
}

function oauth1Header(method, url, extraParams = {}) {
  const config = xConfigCache?.oauth1;
  if (!config) throw new Error("X OAuth 1.0a keys are missing.");
  const oauthParams = {
    oauth_consumer_key: config.consumerKey,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000),
    oauth_token: config.accessToken,
    oauth_version: "1.0",
  };
  const parsed = new URL(url);
  const signatureParams = [
    ...Object.entries(oauthParams),
    ...[...parsed.searchParams.entries()],
    ...Object.entries(extraParams),
  ]
    .sort(([aKey, aValue], [bKey, bValue]) => aKey === bKey ? String(aValue).localeCompare(String(bValue)) : aKey.localeCompare(bKey))
    .map(([key, value]) => `${oauthPercent(key)}=${oauthPercent(value)}`)
    .join("&");
  const baseUrl = `${parsed.origin}${parsed.pathname}`;
  const signatureBase = [method.toUpperCase(), oauthPercent(baseUrl), oauthPercent(signatureParams)].join("&");
  const signingKey = `${oauthPercent(config.consumerSecret)}&${oauthPercent(config.accessTokenSecret)}`;
  oauthParams.oauth_signature = crypto.createHmac("sha1", signingKey).update(signatureBase).digest("base64");
  return `OAuth ${Object.entries(oauthParams)
    .sort(([aKey], [bKey]) => aKey.localeCompare(bKey))
    .map(([key, value]) => `${oauthPercent(key)}="${oauthPercent(value)}"`)
    .join(", ")}`;
}

async function xOAuth1Fetch(url, options = {}) {
  const method = options.method || "GET";
  const response = await fetch(url, {
    ...options,
    headers: {
      authorization: oauth1Header(method, url, options.oauthParams || {}),
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.errors?.length) {
    const detail = body.errors?.map((error) => error.message || error.detail || error.title || JSON.stringify(error)).join("; ") || body.detail || body.title || body.error || body.reason || `HTTP ${response.status}`;
    throw new Error(`X OAuth 1.0a API failed ${url}: ${detail}`);
  }
  return body;
}

async function uploadXImage(filePath) {
  await loadXConfig();
  if (xConfigCache?.oauth1) return uploadXImageOAuth1(filePath);
  const bytes = await readFile(filePath);
  if (bytes.length > 5 * 1024 * 1024) {
    throw new Error(`X image is larger than 5MB: ${path.basename(filePath)} ${(bytes.length / 1024 / 1024).toFixed(2)}MB`);
  }
  const payload = {
    media: bytes.toString("base64"),
    media_category: "tweet_image",
  };
  const body = await xFetch("/2/media/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const id = body.data?.id || body.data?.media_id_string || body.data?.media_key;
  if (!id) throw new Error(`X media upload did not return an id for ${path.basename(filePath)}`);
  return String(id);
}

async function uploadXImageOAuth1(filePath) {
  const bytes = await readFile(filePath);
  if (bytes.length > 5 * 1024 * 1024) {
    throw new Error(`X image is larger than 5MB: ${path.basename(filePath)} ${(bytes.length / 1024 / 1024).toFixed(2)}MB`);
  }
  const form = new FormData();
  form.set("media_category", "tweet_image");
  form.set("media", new Blob([bytes], { type: "image/png" }), path.basename(filePath));
  const body = await xOAuth1Fetch("https://upload.twitter.com/1.1/media/upload.json", {
    method: "POST",
    body: form,
  });
  const id = body.media_id_string || body.media_id || body.data?.id;
  if (!id) throw new Error(`X OAuth 1.0a media upload did not return an id for ${path.basename(filePath)}`);
  return String(id);
}

async function createXPost({ text, mediaId, mediaIds, replyTo }) {
  const ids = (mediaIds || [mediaId]).filter(Boolean).map(String);
  await loadXConfig();
  if (xConfigCache?.oauth1) {
    const payload = {
      text,
      media: { media_ids: ids },
    };
    if (replyTo) payload.reply = { in_reply_to_tweet_id: replyTo };
    const body = await xOAuth1Fetch("https://api.x.com/2/tweets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const id = body.data?.id;
    if (!id) throw new Error("X OAuth 1.0a post creation did not return a post id.");
    return String(id);
  }
  const payload = {
    text,
    media: { media_ids: ids },
  };
  if (replyTo) payload.reply = { in_reply_to_tweet_id: replyTo };
  const body = await xFetch("/2/tweets", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const id = body.data?.id;
  if (!id) throw new Error("X post creation did not return a post id.");
  return String(id);
}

function namesPhrase(rows, limit = 3) {
  const names = [...new Set(rows.map((row) => row.name).filter(Boolean))].slice(0, limit);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")}, ${names.at(-1)}`;
}

function xCaption(kind, rows = []) {
  const title = kind === "five"
    ? "주요 5%보고공시"
    : kind === "executive"
      ? "주요 임원보고공시"
      : kind === "major-events"
        ? "주요 투자판단공시"
        : "주요 대형수주보고";
  const names = namesPhrase(rows);
  return `${dotted} ${title}\n${names ? `${names} 등` : "주요 공시 종목"}`;
}

function shortLabel(kind) {
  if (kind === "five") return "5%보고";
  if (kind === "executive") return "임원보고";
  if (kind === "major-events") return "투자판단";
  return "대형수주";
}

function xBundleCaption(cards = []) {
  const lines = cards.map((card) => {
    const names = namesPhrase(card.rows);
    return `${shortLabel(card.kind)} · ${names ? `${names} 등` : "주요 공시 종목"}`;
  });
  return [`${dotted} 주요 DART 공시 요약`, "", ...lines].join("\n");
}

function hashtagName(value) {
  return String(value || "").replace(/[^0-9A-Za-z가-힣]/g, "");
}

function signedShares(value) {
  const amount = Math.round(Number(value) || 0);
  return `${amount >= 0 ? "+" : "-"}${Math.abs(amount).toLocaleString("ko-KR")}주`;
}

function koreanParticle(value, consonantForm, vowelForm) {
  const text = String(value || "");
  const code = text.charCodeAt(text.length - 1);
  const hasFinal = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 !== 0 : false;
  return `${text}${hasFinal ? consonantForm : vowelForm}`;
}

function buildDailyCommentary({ fiveRows, executiveRows, contractRows, majorEventRows }) {
  const paragraphs = [`[${iso} DART전자공시 주요 이슈]`];
  const tags = new Set(["dart전자공시", "리앤노트", "leeandnote", "주식", "주식공시"]);
  const executiveGroups = new Map();
  for (const row of executiveRows) {
    if (!row.name || row.name === "-" || !isVerifiedOwnership(row) || !Number.isFinite(row.shareDelta) || row.plannedTrade) continue;
    const group = executiveGroups.get(row.name) || { count: 0, shares: 0, rows: [] };
    group.count += 1;
    group.shares += Number(row.shareDelta) || 0;
    group.rows.push(row);
    executiveGroups.set(row.name, group);
  }
  const [executiveName, executiveGroup] = [...executiveGroups.entries()]
    .sort((a, b) => b[1].count - a[1].count || Math.abs(b[1].shares) - Math.abs(a[1].shares))[0] || [];
  if (executiveName && executiveGroup) {
    const leader = [...executiveGroup.rows].sort((a, b) => Math.abs(b.shareDelta || 0) - Math.abs(a.shareDelta || 0))[0];
    const leaderLabel = [leader?.reporter, leader?.reporterType].filter(Boolean).join(" ") || "최대 변동 보고자";
    paragraphs.push(`${executiveName}에서 임원·주요주주 보유주식 변동 공시 ${executiveGroup.count}건이 집중됐습니다. 합산 변동은 ${signedShares(executiveGroup.shares)}이며, ${leaderLabel}의 변동폭이 ${signedShares(leader?.shareDelta)}로 가장 큽니다.`);
    tags.add(hashtagName(executiveName));
  }
  const ownership = [...fiveRows].sort((a, b) => Math.abs(b.delta || 0) - Math.abs(a.delta || 0)).slice(0, 2);
  if (ownership.length) {
    paragraphs.push(ownership.map((row) => `${koreanParticle(row.name, "은", "는")} ${row.reporter}의 보유비율은 ${pct(row.prev)}% → ${pct(row.cur)}%이며, ${ownershipMovement(row.prev,row.cur)}`).join(". ") + ".");
    ownership.forEach((row) => tags.add(hashtagName(row.name)));
  }
  const topAmount = [...contractRows].sort((a, b) => (b.amount || 0) - (a.amount || 0))[0];
  const topRatio = [...contractRows].filter((row) => row !== topAmount).sort((a, b) => (b.ratio || 0) - (a.ratio || 0))[0];
  const contracts = [topAmount, topRatio].filter(Boolean);
  if (contracts.length) {
    paragraphs.push(`대형수주에서는 ${contracts.map((row) => `${koreanParticle(row.name, "이", "가")} ${contractMoneyEok(row.amount)} 규모(매출액 대비 ${contractRatioText(row.ratio)})`).join(", ")}의 계약을 공시했습니다.`);
    contracts.forEach((row) => tags.add(hashtagName(row.name)));
  }
  const majorEvents = [];
  const majorEventKeys = new Set();
  for (const row of majorEventRows) {
    if (!row.title || /^(?:자회사의 )?주요경영사항(?: 공시)?$/.test(row.title)) continue;
    const key = row.title.replace(/\([^)]*\)/g, "").replace(/\s+/g, "").replace(/^자회사/, "");
    if (majorEventKeys.has(key)) continue;
    majorEventKeys.add(key);
    majorEvents.push(row);
    if (majorEvents.length >= 2) break;
  }
  if (majorEvents.length) {
    const summary = majorEvents.map((row) => {
      const metric = row.metric && row.metric !== row.title ? `(${row.metric.trim()})` : "";
      return `${row.name}의 ${row.title}${metric}`;
    }).join(", ");
    paragraphs.push(`투자판단 공시에서는 ${summary} 등 주요 사건이 확인됐습니다.`);
    majorEvents.forEach((row) => tags.add(hashtagName(row.name)));
  }
  const tagList = [...tags].filter(Boolean).slice(0, 14);
  const full = `${paragraphs.join("\n\n")}\n\n${tagList.map((tag) => `#${tag}`).join(" ")}`;
  const compactParts = [
    `[${iso} DART 주요 이슈]`,
    executiveName ? `${executiveName} 공시 ${executiveGroup.count}건·합산 ${signedShares(executiveGroup.shares)}` : "",
    ownership[0] ? `${ownership[0].name} ${pct(ownership[0].prev)}%→${pct(ownership[0].cur)}%` : "",
    contracts[0] ? `${contracts[0].name} ${contractMoneyEok(contracts[0].amount)}·매출대비 ${contractRatioText(contracts[0].ratio)}` : "",
    majorEvents[0] ? `투자판단: ${majorEvents[0].name} ${majorEvents[0].title}` : "",
  ].filter(Boolean);
  const compactTags = tagList.slice(0, 6).map((tag) => `#${tag}`).join(" ");
  return { full, compact: `${compactParts.join("\n")}\n${compactTags}`.slice(0, 280), tags: tagList };
}

function validateCompleteBundle(cards) {
  const required = ["five", "executive", "contracts"];
  const present = new Set(cards.map((card) => card.kind));
  const missing = required.filter((kind) => !present.has(kind));
  if (!allowPartial && ((cards.length !== 3 && cards.length !== 4) || missing.length)) {
    throw new Error(`Social publishing blocked: complete base bundle required; missing=${missing.join(",") || "none"}, cards=${cards.length}`);
  }
}

async function postXThread(cards, caption) {
  if (!cards.length) return [];
  if (!xSeparate) {
    // These generated captions contain no URLs; non-ASCII weighting is conservative.
    const lines = [];
    let weight = 0;
    for (const line of caption.split("\n")) {
      const lineWeight = [...line].reduce((sum, char) => sum + (char.codePointAt(0) < 128 ? 1 : 2), 0) + 1;
      if (weight + lineWeight > 280) break;
      lines.push(line);
      weight += lineWeight;
    }
    caption = lines.join("\n");
    const mediaIds = [];
    for (const card of cards.slice(0, 4)) {
      mediaIds.push(await uploadXImage(card.file));
    }
    const postId = await createXPost({ text: caption, mediaIds });
    return [{ kind: "bundle", postId, mediaIds }];
  }
  const posted = [];
  let replyTo = initialReplyTo;
  for (const card of cards) {
    const mediaId = await uploadXImage(card.file);
    const postId = await createXPost({ text: xCaption(card.kind, card.rows), mediaId, replyTo: xThread ? replyTo : "" });
    posted.push({ kind: card.kind, postId, mediaId });
    if (xThread) replyTo = postId;
  }
  return posted;
}

async function threadsFetch(pathname, params = {}) {
  const { accessToken } = await loadMetaConfig();
  const response = await fetch(`https://graph.threads.net/v1.0${pathname}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) {
    const detail = [
      body.error?.message,
      body.error?.error_user_msg,
      body.error?.error_data ? JSON.stringify(body.error.error_data) : "",
      body.error?.code ? `code=${body.error.code}` : "",
      body.error?.error_subcode ? `subcode=${body.error.error_subcode}` : "",
    ].filter(Boolean).join("; ") || body.error_message || `HTTP ${response.status}`;
    throw new Error(`Threads API failed ${pathname}: ${detail}`);
  }
  return String(body.id);
}

function deployPublicDist() {
  const pnpmCommand = process.env.LEEANDNOTE_PNPM || "pnpm";
  const result = spawnSync(pnpmCommand, ["dlx", "wrangler", "pages", "deploy", "public_dist", "--project-name", "leeandnote", "--branch", "main"], {
    cwd: ROOT,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) throw new Error(`Temporary social image deploy failed: ${result.stderr || result.stdout}`);
  const output = `${result.stdout || ""}\n${result.stderr || ""}`;
  return output.match(/https:\/\/[a-z0-9-]+\.leeandnote\.pages\.dev/i)?.[0] || "https://leeandnote.com";
}

async function waitForPublicFile(url, file, label) {
  const expectedHash = crypto.createHash("sha256").update(await readFile(file)).digest("hex");
  let lastStatus = "not fetched";
  for (let attempt = 1; attempt <= 12; attempt += 1) {
    const response = await fetch(url, { cache: "no-store" });
    lastStatus = `HTTP ${response.status}`;
    if (response.ok) {
      const actualHash = crypto.createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
      if (actualHash === expectedHash) return;
      lastStatus = "content mismatch";
    }
    if (attempt === 12) throw new Error(`Temporary ${label} image is unavailable: ${lastStatus}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
  }
}

async function postThreadsCarousel(cards) {
  if (cards.length < 2) throw new Error("Threads carousel requires at least two cards.");
  const publicDist = path.join(ROOT, "public_dist");
  if (!existsSync(publicDist)) throw new Error("public_dist is missing. Build the site before Threads publishing.");
  const publicKey = `${ymd}-${crypto.randomBytes(8).toString("hex")}`;
  const publicDir = path.join(publicDist, "social-temp", publicKey);
  await mkdir(publicDir, { recursive: true });
  const fileNames = [];
  try {
    for (const [index, card] of cards.slice(0, 3).entries()) {
      const fileName = `${index + 1}-${card.kind}.png`;
      await copyFile(card.file, path.join(publicDir, fileName));
      fileNames.push(fileName);
    }
    deployPublicDist();
    const urls = fileNames.map((fileName) => `https://leeandnote.com/social-temp/${publicKey}/${fileName}?v=${publicKey}`);
    for (const [index, url] of urls.entries()) {
      await waitForPublicFile(url, path.join(publicDir, fileNames[index]), "Threads");
    }
    const children = [];
    for (const [index, imageUrl] of urls.entries()) {
      const childId = await threadsFetch("/me/threads", {
        media_type: "IMAGE",
        image_url: imageUrl,
        is_carousel_item: "true",
        alt_text: `${dotted} 리앤노트 DART 공시 요약 ${index + 1}`,
      });
      await waitForThreadsContainer(childId);
      children.push(childId);
    }
    const containerId = await threadsFetch("/me/threads", {
      media_type: "CAROUSEL",
      children: children.join(","),
      text: xBundleCaption(cards.slice(0, 3)),
    });
    await waitForThreadsContainer(containerId);
    const postId = await publishThreadsContainer(containerId);
    return { postId, cards: urls.length };
  } finally {
    await rm(publicDir, { recursive: true, force: true });
    deployPublicDist();
  }
}

async function waitForThreadsContainer(containerId) {
  const { accessToken } = await loadMetaConfig();
  for (let attempt = 1; attempt <= 60; attempt += 1) {
    const url = new URL(`https://graph.threads.net/v1.0/${containerId}`);
    url.searchParams.set("fields", "status,error_message");
    url.searchParams.set("access_token", accessToken);
    const response = await fetch(url);
    const body = await response.json().catch(() => ({}));
    if (response.ok && ["FINISHED", "PUBLISHED"].includes(body.status)) return;
    if (body.status === "ERROR" || body.status === "EXPIRED") {
      throw new Error(`Threads media processing failed: ${body.error_message || body.status}`);
    }
    if (attempt === 60) throw new Error(`Threads media processing timed out: ${body.status || response.status}`);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

async function postThreadsVideo(videoUrl, cards, caption) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const containerId = await threadsFetch("/me/threads", {
        media_type: "VIDEO",
        video_url: videoUrl,
        text: caption.slice(0, 500),
      });
      await waitForThreadsContainer(containerId);
      const postId = await publishThreadsContainer(containerId);
      return { postId, mediaType: "VIDEO" };
    } catch (error) {
      const message = String(error?.message || error);
      if (!message.includes("Threads media processing failed: UNKNOWN") || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 15000));
    }
  }
  throw new Error("Threads video retry loop ended unexpectedly.");
}

async function publishThreadsContainer(containerId) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      return await threadsFetch("/me/threads_publish", { creation_id: containerId });
    } catch (error) {
      const message = String(error?.message || error);
      const retryable = message.includes("code=24") || message.includes("subcode=4279009");
      if (!retryable || attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 10000));
    }
  }
  throw new Error("Threads publish retry loop ended unexpectedly.");
}

async function instagramFetch(pathname, params = {}) {
  const { accessToken } = await loadInstagramConfig();
  const response = await fetch(`https://graph.instagram.com/v24.0${pathname}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, access_token: accessToken }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) {
    const detail = body.error?.message || `HTTP ${response.status}`;
    throw new Error(`Instagram API failed ${pathname}: ${detail}`);
  }
  return String(body.id);
}

async function waitForInstagramContainer(containerId) {
  const { accessToken } = await loadInstagramConfig();
  for (let attempt = 1; attempt <= 120; attempt += 1) {
    const query = new URLSearchParams({ fields: "status_code,status", access_token: accessToken });
    const response = await fetch(`https://graph.instagram.com/v24.0/${containerId}?${query}`);
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.status_code === "FINISHED") return;
    if (["ERROR", "EXPIRED"].includes(body.status_code)) {
      throw new Error(`Instagram media processing failed: ${body.status || body.status_code}`);
    }
    if (attempt === 120) throw new Error(`Instagram media processing timed out: ${body.status_code || response.status}`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

async function postInstagramCarousel(cards) {
  if (cards.length < 2) throw new Error("Instagram carousel requires at least two cards.");
  const { userId } = await loadInstagramConfig();
  const publicDist = path.join(ROOT, "public_dist");
  if (!existsSync(publicDist)) throw new Error("public_dist is missing. Build the site before Instagram publishing.");
  const publicKey = `${ymd}-instagram-${crypto.randomBytes(8).toString("hex")}`;
  const publicDir = path.join(publicDist, "social-temp", publicKey);
  await mkdir(publicDir, { recursive: true });
  const fileNames = [];
  try {
    for (const [index, card] of cards.slice(0, 3).entries()) {
      const fileName = `${index + 1}-${card.kind}.jpg`;
      convertToJpeg(card.file, path.join(publicDir, fileName));
      fileNames.push(fileName);
    }
    deployPublicDist();
    const urls = fileNames.map((fileName) => `https://leeandnote.com/social-temp/${publicKey}/${fileName}?v=${publicKey}`);
    for (const [index, url] of urls.entries()) {
      await waitForPublicFile(url, path.join(publicDir, fileNames[index]), "Instagram");
    }
    const children = [];
    for (const imageUrl of urls) {
      const childId = await instagramFetch(`/${userId}/media`, {
        image_url: imageUrl,
        is_carousel_item: "true",
      });
      await waitForInstagramContainer(childId);
      children.push(childId);
    }
    const containerId = await instagramFetch(`/${userId}/media`, {
      media_type: "CAROUSEL",
      children: children.join(","),
      caption: xBundleCaption(cards.slice(0, 3)),
    });
    await waitForInstagramContainer(containerId);
    const postId = await instagramFetch(`/${userId}/media_publish`, { creation_id: containerId });
    return { postId, cards: urls.length };
  } finally {
    await rm(publicDir, { recursive: true, force: true });
    deployPublicDist();
  }
}

async function postInstagramReel(videoUrl, cards, caption) {
  const { userId } = await loadInstagramConfig();
  const containerId = await instagramFetch(`/${userId}/media`, {
    media_type: "REELS",
    video_url: videoUrl,
    // Instagram defaults to frame zero; select a fully visible first-card frame.
    thumb_offset: "1000",
    caption: caption.slice(0, 2200),
    share_to_feed: "true",
  });
  await waitForInstagramContainer(containerId);
  let postId;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      postId = await instagramFetch(`/${userId}/media_publish`, { creation_id: containerId });
      break;
    } catch (error) {
      if (!String(error?.message || error).includes("Media ID is not available") || attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 10000));
    }
  }
  return { postId, mediaType: "REELS" };
}

async function withPublicSocialVideo(videoFile, action) {
  const publicDist = path.join(ROOT, "public_dist");
  if (!existsSync(publicDist)) throw new Error("public_dist is missing. Build the site before video publishing.");
  const publicKey = `${ymd}-video-${crypto.randomBytes(8).toString("hex")}`;
  const publicDir = path.join(publicDist, "social-temp", publicKey);
  const fileName = `leeandnote-dart-${iso}.mp4`;
  await mkdir(publicDir, { recursive: true });
  try {
    await copyFile(videoFile, path.join(publicDir, fileName));
    deployPublicDist();
    const videoUrl = `https://leeandnote.com/social-temp/${publicKey}/${fileName}?v=${publicKey}`;
    await waitForPublicFile(videoUrl, path.join(publicDir, fileName), "social video");
    return await action(videoUrl);
  } finally {
    await rm(publicDir, { recursive: true, force: true });
    deployPublicDist();
  }
}

async function main() {
  if(!dryRun)assertDailySendWindow(ymd);
  const [fiveRaw, execRaw, extraExecRaw, contractRaw, majorEventRaw] = await Promise.all([
    convexQuery("dart:listDailyReportItems", { reportDate: ymd, limit: 500 }),
    convexQuery("dart:listExecutiveDailyReportItems", { reportDate: ymd, limit: 500 }),
    loadExtraExecutiveRows(),
    loadContractRows(),
    loadMajorEventRows(),
  ]);
  const fiveModels = fiveRaw.map(rowModel).filter(isVerifiedOwnership);
  const fiveRows = pickFive(fiveModels);
  const mergedExecRaw = [...extraExecRaw, ...execRaw];
  const executiveModels = mergedExecRaw.map(rowModel).filter(isVerifiedOwnership);
  const excludedOwnership = fiveRaw.length - fiveModels.length + mergedExecRaw.length - executiveModels.length;
  const execRows = pickExecutive(executiveModels);
  const contractRows = pickContracts(contractRaw);
  const majorEventRows = pickMajorEvents(majorEventRaw);
  if (contractRaw.length > 0 && contractRows.length === 0) {
    throw new Error(`${iso} contract disclosures exist, but every row is missing contract amount/ratio. Social publishing stopped.`);
  }
  if (fiveRows.length === 0 && execRows.length === 0 && contractRows.length === 0) throw new Error(`${iso} card source rows are empty.`);

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "leeandnote-social-"));
  const sent = [];
  const cards = [];
  try {
    if (fiveRows.length) {
      const png = await renderPng(cardHtml({ kind: "five", title: `${dotted} 주요 5%보고공시`, subtitle: "신규 5% 진입, 기관성 제출인, 지분 확대·축소 흐름을 압축 정리했습니다.", rows: fiveRows, total: fiveRaw.length }), tempDir, `leeandnote-5percent-${iso}`);
      sent.push(png);
      cards.push({ kind: "five", file: png, rows: fiveRows });
    }
    if (execRows.length) {
      const png = await renderPng(cardHtml({ kind: "executive", title: `${dotted} 주요 임원보고공시`, subtitle: "임원·주요주주의 보유비율과 보유주식수 변동 중 눈에 띄는 흐름을 정리했습니다.", rows: execRows, total: mergedExecRaw.length }), tempDir, `leeandnote-executive-${iso}`);
      sent.push(png);
      cards.push({ kind: "executive", file: png, rows: execRows });
    }
    if (contractRows.length) {
      const png = await renderPng(contractCardHtml({ rows: contractRows, total: contractRaw.length }), tempDir, `leeandnote-contract-${iso}`);
      sent.push(png);
      cards.push({ kind: "contracts", file: png, rows: contractRows });
    }
    if (majorEventRows.length) {
      const png = await renderPng(majorEventCardHtml({ rows: majorEventRows, total: majorEventRaw.length }), tempDir, `leeandnote-major-events-${iso}`);
      sent.push(png);
      cards.push({ kind: "major-events", file: png, rows: majorEventRows });
    }
    const targetCards = onlyKinds ? cards.filter((card) => onlyKinds.has(card.kind)) : cards;
    validateCompleteBundle(targetCards);
    const commentary = buildDailyCommentary({ fiveRows, executiveRows: executiveModels, contractRows, majorEventRows });
    if (excludedOwnership > 0) {
      commentary.full = `확인된 공시 기준 요약 · 보유비율·보고자 미확인 ${excludedOwnership}건 제외\n\n${commentary.full}`;
      commentary.compact = `[확인된 공시 기준 · 미확인 ${excludedOwnership}건 제외]\n${commentary.compact}`;
    }
    const ledger=dryRun?null:await dailyLedger(ymd);
    if (!dryRun && !skipTelegram && !xOnly && !threadsOnly && !instagramOnly && !youtubeOnly) {
      const messageIds = await ledger.run('telegram',()=>sendMediaGroup(targetCards, commentary.full));
      console.log(JSON.stringify({ channel: "telegram", messageIds }));
    }
    const xPosts = postX && !dryRun ? await ledger.run('x',()=>postXThread(targetCards, commentary.compact)) : [];
    if (xPosts.length) console.log(JSON.stringify({ channel: "x", posts: xPosts }));
    const needsVideo = postThreads || postInstagram || postYouTube;
    let youtubePost = null;
    let socialVideo = null;
    let threadsPost = null;
    let instagramPost = null;
    if (needsVideo) {
      socialVideo = path.join(tempDir, `leeandnote-dart-${iso}.mp4`);
      renderYouTubeShort(targetCards, socialVideo);
    }
    if (!dryRun && (postThreads || postInstagram)) {
      await withPublicSocialVideo(socialVideo, async (videoUrl) => {
        if (postThreads) {
          threadsPost = await ledger.run('threads',()=>postThreadsVideo(videoUrl, targetCards, commentary.full));
          console.log(JSON.stringify({ channel: "threads", post: threadsPost }));
        }
        if (postInstagram) {
          instagramPost = await ledger.run('instagram',()=>postInstagramReel(videoUrl, targetCards, commentary.full));
          console.log(JSON.stringify({ channel: "instagram", post: instagramPost }));
        }
      });
    }
    if (postYouTube) {
      if (postYouTube && !dryRun) {
        youtubePost = await ledger.run('youtube',()=>uploadYouTubeShort({
          file: socialVideo,
          title: `${dotted} 주요 DART 공시 요약 #Shorts`,
          description: [
            commentary.full,
            "공시 원문과 상세 데이터: https://leeandnote.com",
            "본 영상은 정보 제공 목적이며 투자 권유가 아닙니다.",
          ].join("\n\n"),
          tags: [...commentary.tags, "5%보고", "임원보고", "대형수주", "투자판단공시", "Shorts"],
        }));
        console.log(JSON.stringify({ channel: "youtube", post: youtubePost }));
      }
    }
    console.log(JSON.stringify({
      reportDate: ymd,
      dryRun,
      telegramSent: dryRun || skipTelegram || xOnly || threadsOnly || instagramOnly || youtubeOnly ? 0 : sent.length,
      xRequested: postX,
      xPosts,
      threadsRequested: postThreads,
      threadsPost,
      instagramRequested: postInstagram,
      instagramPost,
      youtubeRequested: postYouTube,
      youtubePost,
      socialVideo: keep ? socialVideo : undefined,
      youtubeVideo: keep && postYouTube ? socialVideo : undefined,
      xCaptions: showXCaptions
        ? (xSeparate
          ? targetCards.map((card) => ({ kind: card.kind, text: xCaption(card.kind, card.rows) }))
          : [{ kind: "bundle", text: commentary.compact }])
        : undefined,
      commentary: showXCaptions ? commentary : undefined,
      files: keep ? sent : [],
    }, null, 2));
  } finally {
    if (!keep) await rm(tempDir, { recursive: true, force: true });
  }
}

export { loadTelegramConfig, loadMetaConfig, loadXConfig, oauth1Header, uploadXImage, createXPost, threadsFetch, waitForThreadsContainer, publishThreadsContainer, instagramFetch, waitForInstagramContainer, loadInstagramConfig };

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});








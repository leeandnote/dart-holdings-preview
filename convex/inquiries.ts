// 기업 맞춤 리포트 문의: 사이트 폼(/research/enterprise/)에서 저장하고, 운영자 개인 텔레그램으로 알린다.
// 알림 대상은 TELEGRAM_ADMIN_CHAT_ID(개인 채팅)만 쓴다. 공개 채널(TELEGRAM_CHAT_ID)로는 절대 보내지 않는다.
import { v, ConvexError } from "convex/values";
import { makeFunctionReference } from "convex/server";
import { mutation, internalAction, internalMutation } from "./_generated/server";

declare const process: { env: Record<string, string | undefined> };
const notifyRef = makeFunctionReference<"action">("inquiries:notify") as any;
const markNotifiedRef = makeFunctionReference<"mutation">("inquiries:markNotified") as any;

const SECTORS = ["반도체", "전력기기", "조선", "방산", "원전", "2차전지", "바이오", "화장품"];
const DAILY_LIMIT = 30; // 스팸이 몰려도 무료 한도를 넘지 않도록 하루 저장 건수를 막는다.
const clip = (s: string, n: number) => s.trim().slice(0, n);

export const submit = mutation({
  args: {
    company: v.string(),
    name: v.string(),
    email: v.string(),
    sectors: v.array(v.string()),
    message: v.string(),
    rivals: v.optional(v.string()),
    report: v.optional(v.string()),
    consent: v.boolean(),
    website: v.optional(v.string()), // 사람에게는 보이지 않는 칸. 채워져 있으면 봇으로 본다.
  },
  handler: async (ctx, a) => {
    if (a.website) return { ok: true };
    const company = clip(a.company, 80), name = clip(a.name, 60), email = clip(a.email, 120).toLowerCase(), message = clip(a.message, 2000);
    if (!a.consent) throw new ConvexError("개인정보 수집·이용에 동의해 주세요.");
    if (!company || !name || !message) throw new ConvexError("회사명, 담당자, 요청 내용을 입력해 주세요.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("이메일 주소를 확인해 주세요.");
    const now = Date.now();
    const today = await ctx.db.query("researchInquiries").withIndex("by_createdAt", (q) => q.gt("createdAt", now - 86400000)).take(DAILY_LIMIT);
    if (today.length >= DAILY_LIMIT) throw new ConvexError("오늘 접수가 많아 잠시 후 다시 시도해 주세요.");
    const recent = await ctx.db.query("researchInquiries").withIndex("by_email", (q) => q.eq("email", email)).order("desc").first();
    if (recent && now - recent.createdAt < 10 * 60000) return { ok: true };
    const id = await ctx.db.insert("researchInquiries", {
      company, name, email, message,
      sectors: a.sectors.filter((s) => SECTORS.includes(s)).slice(0, 8),
      rivals: a.rivals ? clip(a.rivals, 300) : undefined,
      report: a.report ? clip(a.report, 80) : undefined,
      createdAt: now, notified: false,
    });
    await ctx.scheduler.runAfter(0, notifyRef, { id, company, name, email, message, sectors: a.sectors.join(", "), rivals: a.rivals ?? "", report: a.report ?? "" });
    return { ok: true };
  },
});

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));

export const notify = internalAction({
  args: { id: v.id("researchInquiries"), company: v.string(), name: v.string(), email: v.string(), message: v.string(), sectors: v.string(), rivals: v.string(), report: v.string() },
  handler: async (ctx, a) => {
    const token = process.env.TELEGRAM_BOT_TOKEN, chatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
    if (!token || !chatId) { console.error("inquiry notify skipped: missing", !token ? "TELEGRAM_BOT_TOKEN" : "TELEGRAM_ADMIN_CHAT_ID"); return { sent: false, reason: "not configured" }; }
    const text = [`<b>[리포트 문의]</b> ${esc(a.company)}`, `담당: ${esc(a.name)} · ${esc(a.email)}`, a.sectors && `업종: ${esc(a.sectors)}`, a.report && `리포트: ${esc(a.report)}`, a.rivals && `경쟁사: ${esc(a.rivals)}`, "", esc(a.message.slice(0, 1500))].filter((x) => x !== "" && x !== undefined && x !== false).join("\n");
    const res = await fetch(`https://api.telegram.org/bot${token.replace(/^bot/, "")}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
    if (res.ok) { await ctx.runMutation(markNotifiedRef, { id: a.id }); return { sent: true }; }
    const detail = await res.text().catch(() => "");
    console.error("inquiry notify failed", res.status, detail.slice(0, 300));
    return { sent: false, status: res.status, detail: detail.slice(0, 300) };
  },
});

export const markNotified = internalMutation({
  args: { id: v.id("researchInquiries") },
  handler: async (ctx, a) => { await ctx.db.patch(a.id, { notified: true }); },
});

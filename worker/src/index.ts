/**
 * wedding-line: รับ webhook จาก LINE แทน Apps Script
 *
 * - ตรวจลายเซ็น X-Line-Signature (กันคำขอปลอม) ด้วย LINE_CHANNEL_SECRET
 * - การ์ดที่เนื้อหาตายตัว ตอบเองทันที: เพิ่มเพื่อน (ต้อนรับ) / แผนที่ / ใส่ซอง / เมนูงานเลี้ยง
 * - ทุกเหตุการณ์ส่งต่อให้ Apps Script เบื้องหลัง (แขกไม่ต้องรอ):
 *     ที่ Worker ตอบแล้ว → Apps Script แค่บันทึก log
 *     ที่เหลือ (เช่น "โต๊ะของฉัน") → Apps Script ตอบบัตรที่นั่งเอง (ใช้ข้อมูลแขกจากชีต)
 * - เมนูอาหารอ่านจากแท็บ menu ผ่าน Apps Script แล้วเก็บใน KV (cron รีเฟรชทุก 10 นาที)
 *
 * ทางสำรอง: เปลี่ยน Webhook URL ใน LINE กลับเป็น URL ของ Apps Script ระบบเดิมยังตอบได้ครบ
 */
import { welcomeFlex, mapsFlex, giftFlex, menuFlex } from "./flex.js";

interface Env {
	LINE_CHANNEL_SECRET: string;
	LINE_CHANNEL_TOKEN: string;
	APPS_SCRIPT_URL: string;
	MENU: KVNamespace;
}

type Kind = "follow" | "map" | "gift" | "menu";
type MenuItem = { no?: number; dish: string; note?: string };

// คำที่แขกพิมพ์แล้วได้การ์ด (ให้ตรงกับ MAP_WORDS / GIFT_WORDS / MENU_WORDS ใน code.gs)
const MAP_WORDS = new Set(["แผนที่", "แผนที่งาน", "ดูแผนที่", "นำทาง", "ไปงานยังไง"]);
const GIFT_WORDS = new Set(["ใส่ซอง", "เลขบัญชี", "โอนเงิน", "ซอง"]);
const MENU_WORDS = new Set(["เมนู", "เมนูอาหาร", "เมนูงานเลี้ยง", "อาหาร", "รายการอาหาร"]);
const POSTBACK: Record<string, Kind> = { "action=map": "map", "action=gift": "gift", "action=info": "menu" };

const MENU_KEY = "menu";
const MENU_STALE_MS = 15 * 60 * 1000; // เก่ากว่านี้ รีเฟรชเบื้องหลัง (cron ทำทุก 10 นาทีอยู่แล้ว)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LineEvent = any;

// เหตุการณ์นี้ Worker ตอบเองได้ไหม (คืน null = ส่งให้ Apps Script ตอบ)
function classify(ev: LineEvent): { kind: Kind; via: string } | null {
	if (!ev || !ev.replyToken || !ev.source || ev.source.type !== "user") return null;
	if (ev.type === "follow") return { kind: "follow", via: "" };
	if (ev.type === "postback" && ev.postback && POSTBACK[ev.postback.data]) {
		return { kind: POSTBACK[ev.postback.data], via: "richmenu" };
	}
	if (ev.type === "message" && ev.message && ev.message.type === "text") {
		const t = String(ev.message.text || "").replace(/\s+/g, "");
		if (MAP_WORDS.has(t)) return { kind: "map", via: "text" };
		if (GIFT_WORDS.has(t)) return { kind: "gift", via: "text" };
		if (MENU_WORDS.has(t)) return { kind: "menu", via: "text" };
	}
	return null;
}

/* ---------- ลายเซ็น LINE: base64(HMAC-SHA256(channel secret, raw body)) ---------- */
async function verifySignature(raw: string, signature: string, secret: string): Promise<boolean> {
	if (!signature || !secret) return false;
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(raw)));
	let bin = "";
	for (const b of mac) bin += String.fromCharCode(b);
	const expected = btoa(bin);
	if (expected.length !== signature.length) return false;
	let diff = 0;
	for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
	return diff === 0;
}

/* ---------- เมนูอาหาร (KV) ---------- */
async function fetchMenu(env: Env): Promise<MenuItem[] | null> {
	try {
		const res = await fetch(env.APPS_SCRIPT_URL + "?action=menu", { redirect: "follow", signal: AbortSignal.timeout(15000) });
		const j = (await res.json()) as { ok?: boolean; items?: MenuItem[] };
		if (!j || !j.ok || !Array.isArray(j.items)) return null;
		await env.MENU.put(MENU_KEY, JSON.stringify({ at: Date.now(), items: j.items }));
		return j.items;
	} catch {
		return null;
	}
}

async function getMenu(env: Env, ctx: ExecutionContext): Promise<MenuItem[]> {
	const hit = (await env.MENU.get(MENU_KEY, "json")) as { at: number; items: MenuItem[] } | null;
	if (hit && Array.isArray(hit.items)) {
		if (Date.now() - hit.at > MENU_STALE_MS) ctx.waitUntil(fetchMenu(env));
		return hit.items;
	}
	return (await fetchMenu(env)) || []; // ครั้งแรกหลัง deploy ยังไม่มีใน KV
}

/* ---------- LINE API ---------- */
// ปุ่มลอย (Quick Reply) "โต๊ะของฉัน" ติดไปกับทุกการ์ดที่ตอบ (ให้ตรงกับ QUICK_REPLY ใน apps-script/code.gs)
const QUICK_REPLY = { items: [{ type: "action", action: { type: "message", label: "โต๊ะของฉัน", text: "โต๊ะของฉัน" } }] };

async function reply(env: Env, replyToken: string, messages: unknown[]): Promise<void> {
	const withQr = messages.map((m, i) => (i === messages.length - 1 ? Object.assign({}, m, { quickReply: QUICK_REPLY }) : m));
	const res = await fetch("https://api.line.me/v2/bot/message/reply", {
		method: "POST",
		headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.LINE_CHANNEL_TOKEN },
		body: JSON.stringify({ replyToken, messages: withQr }),
	});
	if (!res.ok) console.error("reply failed", res.status, (await res.text()).slice(0, 300));
}

async function card(kind: Kind, env: Env, ctx: ExecutionContext): Promise<unknown> {
	if (kind === "follow") return welcomeFlex();
	if (kind === "map") return mapsFlex();
	if (kind === "gift") return giftFlex();
	return menuFlex(await getMenu(env, ctx));
}

// ส่งเหตุการณ์ทั้งชุด (พร้อมลายเซ็นเดิม) ให้ Apps Script: ตรวจลายเซ็นซ้ำ แล้วบันทึก log / ตอบบัตรที่นั่ง
async function forward(env: Env, raw: string, sig: string, handled: Record<string, string>): Promise<void> {
	try {
		const res = await fetch(env.APPS_SCRIPT_URL, {
			method: "POST",
			redirect: "follow",
			headers: { "Content-Type": "text/plain;charset=utf-8" },
			body: JSON.stringify({ raw, sig, handled }),
		});
		if (!res.ok) console.error("forward failed", res.status);
	} catch (e) {
		console.error("forward error", String(e));
	}
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		if (request.method === "GET") return new Response("wedding-line ok", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
		if (request.method !== "POST") return new Response("method not allowed", { status: 405 });

		const raw = await request.text();
		const sig = request.headers.get("x-line-signature") || "";
		if (!(await verifySignature(raw, sig, env.LINE_CHANNEL_SECRET))) return new Response("bad signature", { status: 401 });

		let body: { events?: LineEvent[] };
		try {
			body = JSON.parse(raw);
		} catch {
			return new Response("bad request", { status: 400 });
		}
		const events: LineEvent[] = Array.isArray(body.events) ? body.events.slice(0, 20) : [];

		const handled: Record<string, string> = {};
		const jobs: Promise<unknown>[] = [];
		for (const ev of events) {
			const c = classify(ev);
			if (!c) continue;
			handled[String(ev.webhookEventId || "")] = c.kind + "|" + c.via;
			jobs.push(card(c.kind, env, ctx).then((m) => reply(env, ev.replyToken, [m])));
		}
		// ตอบการ์ดก่อน แล้วค่อยส่งต่อให้ Apps Script (ทำหลังตอบ LINE 200 แล้ว ด้วย waitUntil)
		if (events.length) jobs.push(forward(env, raw, sig, handled));
		ctx.waitUntil(Promise.allSettled(jobs));
		return new Response("ok"); // LINE "Verify" (events ว่าง) ได้ 200 ตรงนี้
	},

	// cron: ดึงเมนูจากชีตมาเก็บใน KV ล่วงหน้า แขกกดปุ่มเมนูจะได้ทันที
	async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
		ctx.waitUntil(fetchMenu(env));
	},
} satisfies ExportedHandler<Env>;

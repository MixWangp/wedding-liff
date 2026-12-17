// ทดสอบ Worker ที่ build แล้ว (.cloudflare/output/...) ด้วยคำขอแบบที่ LINE ส่งจริง (เซ็นด้วย secret ทดสอบ)
import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
const bundle = new URL("../.cloudflare/output/v1/workers/default/bundle/index.js", import.meta.url);
if (!fs.existsSync(bundle)) throw new Error("run `npx cf build` first");
const worker = (await import(bundle)).default;

const SECRET = "test-secret-ไม่ใช่ของจริง";
const sign = (raw) => crypto.createHmac("sha256", SECRET).update(raw, "utf8").digest("base64");
const kvStore = new Map();
const env = {
	LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_TOKEN: "tok", APPS_SCRIPT_URL: "https://script.example/exec",
	MENU: { get: async (k, t) => (kvStore.has(k) ? (t === "json" ? JSON.parse(kvStore.get(k)) : kvStore.get(k)) : null), put: async (k, v) => void kvStore.set(k, v) },
};
let calls = [];
globalThis.fetch = async (url, opt = {}) => {
	url = String(url);
	calls.push({ url, body: opt.body ? JSON.parse(opt.body) : null, auth: opt.headers && opt.headers.Authorization });
	if (url.endsWith("?action=menu")) return new Response(JSON.stringify({ ok: true, items: [{ no: 1, dish: "ซุปเนื้อปู", note: "" }] }));
	return new Response("{}", { status: 200 });
};
async function send(body, { sig, method = "POST" } = {}) {
	const raw = typeof body === "string" ? body : JSON.stringify(body);
	const waits = [];
	const req = new Request("https://w.example/", { method, body: method === "POST" ? raw : undefined, headers: method === "POST" ? { "x-line-signature": sig ?? sign(raw) } : {} });
	calls = [];
	const res = await worker.fetch(req, env, { waitUntil: (p) => waits.push(p) });
	while (waits.length) await waits.shift();
	return { status: res.status, text: await res.text() };
}
const ev = (e) => Object.assign({ replyToken: "rt-" + Math.random(), webhookEventId: "id" + Math.random(), source: { type: "user", userId: "U1" } }, e);
const replies = () => calls.filter((c) => c.url.includes("/message/reply"));
const forwards = () => calls.filter((c) => c.url === env.APPS_SCRIPT_URL);

let r = await send({ events: [] }, { sig: "wrong" });
assert.equal(r.status, 401); console.log("PASS bad signature -> 401, nothing sent", calls.length === 0);
r = await send({ destination: "U", events: [] });
assert.equal(r.status, 200); assert.equal(calls.length, 0); console.log("PASS LINE Verify (empty events) -> 200");
r = await send("", { method: "GET" }); assert.equal(r.status, 200); console.log("PASS GET health ->", r.text);

const e1 = ev({ type: "postback", postback: { data: "action=map" } });
r = await send({ events: [e1] });
assert.equal(replies().length, 1); assert.equal(replies()[0].body.messages[0].altText.startsWith("แผนที่"), true);
assert.equal(replies()[0].body.replyToken, e1.replyToken); assert.equal(replies()[0].auth, "Bearer tok");
const qr = replies()[0].body.messages[0].quickReply.items.map((i) => i.action.label);
assert.deepEqual(qr, ["โต๊ะของฉัน", "เมนูงานเลี้ยง", "แผนที่"]); console.log("PASS quick reply 3 buttons attached:", qr.join(" | "));
assert.deepEqual(forwards()[0].body.handled, { [e1.webhookEventId]: "map|richmenu" });
assert.equal(forwards()[0].body.sig, sign(forwards()[0].body.raw)); console.log("PASS map postback -> map card + forwarded (signed raw) for log");

const qmap = ev({ type: "postback", postback: { data: "action=map&src=qr" } });
r = await send({ events: [qmap] });
assert.equal(replies()[0].body.messages[0].altText.startsWith("แผนที่"), true);
assert.deepEqual(forwards()[0].body.handled, { [qmap.webhookEventId]: "map|quickreply" }); console.log("PASS quick reply 'แผนที่' (postback src=qr) -> map card, logged as quickreply");
r = await send({ events: [ev({ type: "postback", postback: { data: "action=nope&src=qr" } })] });
assert.equal(replies().length, 0); console.log("PASS unknown postback -> no Worker reply");

r = await send({ events: [ev({ type: "message", message: { type: "text", text: "ใส่ ซอง" } })] });
assert.equal(replies()[0].body.messages[0].altText.startsWith("ใส่ซอง"), true); console.log("PASS text 'ใส่ ซอง' -> gift card");

r = await send({ events: [ev({ type: "postback", postback: { data: "action=info" } })] });
assert.ok(calls.some((c) => c.url.endsWith("?action=menu"))); assert.ok(JSON.stringify(replies()[0].body).includes("ซุปเนื้อปู")); assert.ok(kvStore.has("menu"));
console.log("PASS menu (empty KV) -> fetched from Apps Script, stored in KV, menu card");
r = await send({ events: [ev({ type: "message", message: { type: "text", text: "เมนู" } })] });
assert.ok(!calls.some((c) => c.url.endsWith("?action=menu"))); console.log("PASS menu (KV warm) -> no Apps Script call");

r = await send({ events: [ev({ type: "follow" })] });
assert.equal(replies()[0].body.messages[0].contents.type, "carousel"); console.log("PASS follow -> welcome carousel");

const seat = ev({ type: "message", message: { type: "text", text: "โต๊ะของฉัน" } });
r = await send({ events: [seat] });
assert.equal(replies().length, 0); assert.deepEqual(forwards()[0].body.handled, {}); console.log("PASS 'โต๊ะของฉัน' -> no Worker reply, forwarded to Apps Script to answer");

await worker.scheduled({}, env, { waitUntil: async (p) => await p }); console.log("PASS cron refresh runs");
console.log("worker.test: OK");

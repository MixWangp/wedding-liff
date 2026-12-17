# wedding-line (Cloudflare Worker)

รับ webhook จาก LINE แทน Apps Script เพื่อให้การ์ดตอบเร็ว

| เหตุการณ์ | ใครตอบ |
|---|---|
| เพิ่มเพื่อน (follow) | Worker → การ์ดต้อนรับ |
| ปุ่ม/พิมพ์ แผนที่ · ใส่ซอง · เมนู | Worker → การ์ด (เมนูอ่านจาก KV ที่ดึงจากแท็บ menu ทุก 10 นาที) |
| "โต๊ะ" / "โต๊ะของฉัน" และอื่นๆ | Apps Script (Worker ส่งต่อพร้อมลายเซ็น LINE เดิม) |

ทุกเหตุการณ์ถูกส่งต่อให้ Apps Script บันทึก log ลง wedding_activity เบื้องหลัง

- Deploy: push โฟลเดอร์ `worker/` เข้า main → `.github/workflows/deploy-worker.yml`
- GitHub Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_TOKEN`
- Apps Script Script Property: `LINE_CHANNEL_SECRET` (ใช้ตรวจลายเซ็นเหตุการณ์ที่ Worker ส่งต่อ)
- การ์ดใน `src/flex.js` คัดลอกจาก `apps-script/code.gs` ต้องเหมือนกัน (`node test/flex-same.mjs` ตรวจให้ตอน deploy)
- ทางสำรอง: เปลี่ยน Webhook URL ใน LINE กลับเป็น URL ของ Apps Script

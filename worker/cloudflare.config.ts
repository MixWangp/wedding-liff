// ตั้งค่า Worker "wedding-line" (deploy ผ่าน GitHub Actions: .github/workflows/deploy-worker.yml)
import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "wedding-line",
		compatibilityDate: "2026-12-08",
		entrypoint,
		// cron (UTC): ดึงเมนูอาหารจากชีตมาเก็บใน KV ทุก 10 นาที
		triggers: [triggers.scheduled({ schedule: "*/10 * * * *" })],
		env: {
			// URL ของ Apps Script Web App (ตัวเดียวกับ WL.API_URL ในหน้าเว็บ)
			APPS_SCRIPT_URL: bindings.text(
				"https://script.google.com/macros/s/AKfycbyihZyWcZLBP_5KdRpL8wYXEgQaDzC27GWpaPQVZNJZ3PA-dTkdlg6E869aOTpodiBt/exec",
			),
			// KV "wedding-line-menu" เก็บรายการอาหาร
			MENU: bindings.kv({ id: "92eb6239a15845d69294658d20fbb2d1" }),
			// ค่าลับ ส่งขึ้นตอน deploy จาก GitHub Secrets (ดู deploy-secrets.env)
			LINE_CHANNEL_SECRET: bindings.secret(),
			LINE_CHANNEL_TOKEN: bindings.secret(),
		},
	},
});

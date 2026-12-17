// ตรวจว่าการ์ดใน Worker (src/flex.js) เหมือนกับใน apps-script/code.gs ทุกตัวอักษร
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";
import * as W from "../src/flex.js";
const code = fs.readFileSync(new URL("../../apps-script/code.gs", import.meta.url), "utf8");
const menu = [{ no: 1, dish: "ซุป", note: "" }, { no: 2, dish: "ปลา", note: "นึ่ง" }];
const ctx = { CacheService: { getScriptCache: () => ({ get: () => JSON.stringify(menu), put() {} }) }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => "1" }) } };
vm.createContext(ctx);
vm.runInContext(code, ctx);
const same = (name, a, b) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), name); console.log("same:", name); };
same("welcome", W.welcomeFlex(), vm.runInContext("welcomeFlex_()", ctx));
same("map", W.mapsFlex(), vm.runInContext("mapsFlex_()", ctx));
same("gift", W.giftFlex(), vm.runInContext("giftFlex_()", ctx));
same("menu", W.menuFlex(menu), vm.runInContext("menuFlex_()", ctx));
same("menu-empty", W.menuFlex([]), (ctx.CacheService.getScriptCache = () => ({ get: () => "[]", put() {} }), vm.runInContext("menuFlex_()", ctx)));
same("quickReply", W.QUICK_REPLY, vm.runInContext("QUICK_REPLY", ctx));
console.log("flex-same: OK");

/**
 * Wedding LINE OA - API (Apps Script Web App)
 * v6: init / register / register_new / unregister / log / gift_add / gift_list / photo_add / photographer_link / wish_add / wish_list
 * v9: + LINE webhook (เพิ่มเพื่อน → Flex การ์ดต้อนรับ, ข้อความ "โต๊ะของฉัน" → Flex บัตรที่นั่ง)
 * v10 (QA ความเร็ว): ลดเวลาที่ถือ lock / อ่านชีตครั้งเดียวต่อคำขอ / log เข้าคิวแล้ว warm_ เขียนรวด
 *      lock ไม่ว่างเกิน 20 วิ → ตอบ error 'busy' (ไม่ได้บันทึกอะไร หน้าเว็บลองใหม่เองได้) / รองรับ LIFF แยกหน้า (LIFF_PAGE)
 * v11: ล้างแคชทั้งระบบด้วยเลขเวอร์ชัน (resetAllCaches / resetTestRegistrations / admin_tasks reset_cache, reset_registrations)
 * v12: ชื่อที่มีคนยืนยันแล้วไม่ขึ้นในหน้าลงทะเบียน (init ส่ง taken) / ยืนยันชื่อซ้ำกับบัญชีอื่นไม่ได้ (error 'taken')
 *      บันทึกชื่อใหม่ที่ตรงกับชื่อที่มีคนยืนยันแล้ว → who_is บอกว่าอาจเป็นคนเดียวกับ guest_id ไหน
 * v15: ปุ่ม Rich Menu แรกเป็น "ค้นหาโต๊ะ" / ทุกการ์ดมีปุ่มลอย (Quick Reply) "โต๊ะของฉัน" / บัตรที่นั่งเหลือโต๊ะ + ปุ่มดูเมนู
 * v14: รับ webhook ผ่าน Cloudflare Worker (worker/) — Worker ตอบการ์ดตายตัวเอง แล้วส่งต่อเหตุการณ์มาพร้อมลายเซ็นเดิมของ LINE
 *      Apps Script ตรวจลายเซ็นด้วย Script Property LINE_CHANNEL_SECRET → บันทึก log / ตอบบัตรที่นั่ง · doGet?action=menu ส่งเมนูให้ Worker
 * v13 (QA รอบ 2): วันที่จากชีตส่งเป็น 'yyyy-MM-dd HH:mm' / init แบบเบา (lite) สำหรับหน้าที่ไม่ต้องใช้รายชื่อ
 *      จำการลงทะเบียน (lnk) 1 ชม. / ปุ่มเมนูในบัตรที่นั่งเป็นการ์ด Flex / gifts.channel = bank_transfer
 * (Rich Menu 6 ปุ่มชุดเดียว สร้างด้วย setupRichMenus; สลิปเก็บในโฟลเดอร์ 04_slips ที่มีอยู่แล้ว รัน checkSlipFolder ครั้งเดียวเพื่ออนุญาตสิทธิ์ Drive)
 *
 * ข้อมูลหลักอยู่ในแท็บ guests (แถวละ 1 คน) คอลัมน์ที่ใช้:
 *   guest_id, full_name, nickname, card_no, table_no, side
 * การค้นหาทำฝั่งมือถือ (ดึงรายชื่อมาครั้งเดียวตอนเปิดหน้า) จึงไม่มี action search
 *
 * ตั้งค่า 2 ค่านี้ให้ตรงก่อน deploy
 */
const SHEET_ID = '1PWnqNpXjSZ4lx76TVyxUwTmtnuRRw-Y55t_9nHCkr2E'; // wedding_db
const LOGIN_CHANNEL_ID = '2013217105'; // Channel ID ของ LINE Login channel
const ACTIVITY_SHEET_ID = '1-K4EifGFWXsUkabWNNatMMYCtOV4ZS-JbAmNRLEGXmQ'; // wedding_activity (ไฟล์แยก เก็บว่าแขกทำอะไรบ้าง)
const LIFF_BASE = 'https://liff.line.me/2013217105-DXIidXlj'; // LIFF ID
const SITE_BASE = 'https://mixwangp.github.io/wedding-liff'; // GitHub Pages (ที่เก็บภาพ Rich Menu)
const TZ = 'Asia/Bangkok';
const LOG_EVENTS = { open: 1, search: 1, side: 1, edit_start: 1 }; // event ที่หน้าเว็บส่งมาบันทึกได้
const DIRECTORY_CACHE_SEC = 600; // แก้ชีตแล้วรายชื่อใหม่จะขึ้นภายในเวลานี้ (ตัวอุ่นเครื่องรีเฟรชทุก 5 นาที)
const SLIP_FOLDER_ID = '1a7PUwGbZYp9rWg2EtnO-8YLXyrTvIDxW'; // โฟลเดอร์ 04_slips ใน Drive (ที่เก็บรูปสลิป ที่มีอยู่แล้ว)
const PHOTO_FOLDER_ID = '14Ob76RhFV_IDDHNtkxOCXsqQYCRfcTMZ'; // 03_guest_photos (รูปที่แขกอัปโหลด)
const PHOTOGRAPHER_FOLDER_ID = '1zFa3FefR0XhaXySlLqqIXdUkLZ_O4Rci'; // 02_photographer (รูปจากช่างภาพ ต้องแชร์เป็น Anyone with the link = Viewer)
const PHOTO_MAX_BYTES = 6 * 1024 * 1024; // รูปแขกไม่เกิน 6 MB ต่อรูป (หน้าเว็บย่อให้อยู่แล้ว)
const GIFT_MAX_BYTES = 3 * 1024 * 1024; // สลิปไม่เกิน 3 MB (หน้าเว็บย่อรูปให้อยู่แล้ว)
const GIFT_MAX_AMOUNT = 10000000;
const PHOTO_LIMIT_PER_USER = 30; // รูปที่แขก 1 บัญชีไลน์อัปโหลดได้ทั้งหมด
const QR_STATUS = { found: 1, not_found: 1, not_slip: 1 }; // ผลอ่าน QR สลิปจากหน้า gift
const LINK_CACHE_SEC = 3600; // จำว่าบัญชีไลน์ไหนผูกกับแขกคนไหน 1 ชม. (ลงทะเบียน/ยกเลิก/reset ล้างให้เอง ถ้าแก้ line_links ในชีตเอง สั่ง reset_cache)
const TAKEN_CACHE_SEC = 300; // ชื่อที่มีคนยืนยันแล้ว (แก้ status ใน line_links เองแล้วอัปเดตภายในเวลานี้)
const TOKEN_CACHE_SEC = 21600; // จำผลตรวจ ID token ได้นานสุด 6 ชม. (เพดานของ CacheService) และไม่เกินเวลาหมดอายุจริงของ token
const LOCK_WAIT_MS = 20000; // รอคิว lock ได้นานสุดเท่านี้ ถ้าไม่ได้ตอบ 'busy'
const LOG_Q = 'lq_'; // คีย์คิว log ใน Script Properties (warm_ จะเขียนลง wedding_activity ทุก 5 นาที)
const LOG_FLUSH_MAX = 400; // จำนวนชุด log สูงสุดต่อรอบของ warm_
// คอลัมน์สูตรในแท็บ guests (โค้ดไม่อ่าน/ไม่เขียนคอลัมน์เหล่านี้ เพื่อไม่ต้องรอชีตคำนวณ)
const GUEST_FORMULA_COLS = { line_name: 1, gift_card_total: 1, gift_self_total: 1 };
// LIFF แยกหน้า: ใส่ LIFF ID ของแต่ละหน้าหลังสร้างใน LINE Developers (ว่าง = ใช้ LIFF ตัวหลัก + path แบบเดิม)
// ต้องตรงกับ LIFF ใน config.js ของหน้าเว็บ แล้วสั่ง admin_tasks action = richmenu เพื่ออัปเดต Rich Menu
// LIFF แยกหน้า (สร้าง 17 ธ.ค. 2569): info / map ว่างไว้ เพราะปุ่มใน Rich Menu ตอบเป็นการ์ด Flex แทนหน้า LIFF
const LIFF_PAGE = { seat: '2013217105-RcZ20wO3', info: '', photo: '2013217105-ONAZZRmW', wish: '2013217105-tuDQNGNs', gift: '2013217105-Klormx6p', map: '' };

/* ---------- entry points ---------- */

function doGet(e) {
  // Cloudflare Worker ดึงรายการอาหาร (แท็บ menu) ไปเก็บไว้ตอบการ์ดเมนู (ข้อมูลไม่ลับ เปิดได้)
  const action = e && e.parameter ? String(e.parameter.action || '') : '';
  if (action === 'menu') return json_({ ok: true, items: readMenu_() });
  return json_({ ok: true, service: 'wedding-api', time: now_() });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }

  // เหตุการณ์ที่ Cloudflare Worker ส่งต่อมา (raw = body เดิมจาก LINE, sig = ลายเซ็นเดิม, handled = ที่ Worker ตอบแล้ว)
  if (req && typeof req.raw === 'string' && req.sig) return json_(webhookFromWorker_(req));

  // คำขอจาก LINE โดยตรง (ทางสำรอง: ตอนชี้ Webhook URL กลับมาที่ Apps Script) → ตอบกลับด้วย Flex เองทั้งหมด
  if (req && Array.isArray(req.events)) return json_(webhook_(req));

  const user = verifyIdToken_(req.idToken);
  if (!user) return json_({ ok: false, error: 'auth' });

  try {
    switch (req.action) {
      case 'init':
        if (!rateLimit_(user.sub, 'init', 60, 600)) return json_({ ok: false, error: 'rate_limit' });
        // lite = หน้าที่ใช้แค่ข้อมูลของฉัน (wish / photo / gift / info) ไม่ต้องส่งรายชื่อทั้งหมด ~28 KB
        if (req.lite) return json_({ ok: true, me: meView_(user.sub), ver: cacheVer_() });
        return json_({ ok: true, me: meView_(user.sub), list: directory_(), taken: takenIds_(), ver: cacheVer_() });
      case 'register':
        return json_(register_(user, req.guest_id, req.nickname));
      case 'register_new':
        return json_(registerNew_(user, req.name, req.dup_of));
      case 'unregister':
        return json_(unregister_(user));
      case 'log':
        return json_(log_(user, req.events));
      case 'gift_add':
        return json_(giftAdd_(user, req));
      case 'gift_list':
        return json_(giftList_(user));
      case 'wish_add':
        return json_(wishAdd_(user, req));
      case 'wish_list':
        return json_(wishList_(user));
      case 'photo_add':
        return json_(photoAdd_(user, req));
      case 'photographer_link':
        return json_(photographerLink_(user));
      default:
        return json_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    audit_(user.sub, String(req.action), 'error: ' + err);
    return json_({ ok: false, error: 'server_error' });
  }
}

/* ---------- auth ---------- */

// ตรวจ ID token กับ LINE แล้วคืน { sub, name } ถ้า token ถูกต้อง
// จำผลไว้ในแคช เพื่อไม่ต้องเรียก LINE ซ้ำทุกครั้ง (ช่วยให้เร็วขึ้น)
function verifyIdToken_(idToken) {
  if (!idToken) return null;
  const cache = CacheService.getScriptCache();
  const key = 'tok:' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken)
  );
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);

  const res = UrlFetchApp.fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'post',
    payload: { id_token: idToken, client_id: LOGIN_CHANNEL_ID },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) return null;
  const data = JSON.parse(res.getContentText());
  if (!data.sub) return null;

  const user = { sub: String(data.sub), name: String(data.name || '') };
  const left = Number(data.exp || 0) - Math.floor(Date.now() / 1000);
  const ttl = Math.min(TOKEN_CACHE_SEC, left - 30);
  if (ttl > 0) {
    try {
      cache.put(key, JSON.stringify(user), ttl);
    } catch (e) {}
  }
  return user;
}

/* ---------- actions ---------- */

// guest_id ที่บัญชีไลน์นี้ยืนยันตัวตนไว้ ('-' = ยังไม่ได้ยืนยัน) จำไว้ในแคชเพื่อความเร็ว
function linkedGuestId_(userId) {
  const cache = CacheService.getScriptCache();
  const key = ck_('lnk:' + userId);
  const hit = cache.get(key);
  if (hit) return hit;
  // ข้ามลิงก์ที่ชี้ไปหา guest_id ที่ไม่มีในรายชื่อแล้ว (เช่น เปลี่ยนรหัสแขก G### เป็น I###) ให้ถือว่ายังไม่ลงทะเบียน
  const ids = {};
  directory_().forEach((g) => { ids[g.id] = 1; });
  const link = readTable_('line_links').filter(
    (l) => l.line_user_id === userId && l.status === 'active' && ids[String(l.guest_id)]
  )[0];
  const gid = link ? String(link.guest_id) : '-';
  cache.put(key, gid, LINK_CACHE_SEC);
  return gid;
}

// guest_id ที่มีบัญชีไลน์ยืนยันตัวตนอยู่ (line_links status = active) หน้าลงทะเบียนจะซ่อนชื่อเหล่านี้
// ส่วนหน้าค้นหาโต๊ะญาติยังแสดงทุกชื่อ / ลงทะเบียนหรือกด "ไม่ใช่ฉัน" แล้วลบแคชทันที, warm_ รีเฟรชทุก 5 นาที
function takenIds_(fresh) {
  const cache = CacheService.getScriptCache();
  const key = ck_('taken');
  if (!fresh) {
    const hit = cache.get(key);
    if (hit) return JSON.parse(hit);
  }
  const seen = {};
  readTable_('line_links').forEach((l) => {
    if (l.status === 'active' && String(l.guest_id) !== '') seen[String(l.guest_id)] = 1;
  });
  const ids = Object.keys(seen);
  try {
    cache.put(key, JSON.stringify(ids), TAKEN_CACHE_SEC);
  } catch (e) {}
  return ids;
}

// ข้อมูลของ "ฉัน" ถ้ายืนยันตัวตนแล้ว (ไม่เช่นนั้นคืน null)
function meView_(userId) {
  const gid = linkedGuestId_(userId);
  if (gid === '-') return null;
  const list = directory_();
  const g = list.filter((x) => x.id === gid)[0];
  if (!g) return null;
  return {
    guest_id: g.id,
    name: g.n,
    side: g.s,
    table_no: g.t,
    card_no: g.c,
    added: g.x ? 1 : 0,
    // คนอื่นในการ์ดใบเดียวกัน
    card_members: g.c ? list.filter((x) => x.c === g.c && x.id !== g.id) : [],
  };
}

// รายชื่อแขกทั้งหมดแบบย่อ ให้มือถือค้นหาเอง (ไม่ส่งเบอร์ ครอบครัว หมายเหตุ ฯลฯ)
function directory_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(ck_('dir'));
  if (hit) return JSON.parse(hit);
  const list = readGuests_().map(compact_);
  try {
    cache.put(ck_('dir'), JSON.stringify(list), DIRECTORY_CACHE_SEC);
  } catch (e) {}
  return list;
}

function compact_(g) {
  // n = ชื่อที่เจ้าของงานใช้เรียกแขก (คอลัมน์ display) ถ้าไม่ได้ใส่จะใช้ชื่อจริง (full_name)
  // f = ชื่อจริง (ใช้ค้นหาเท่านั้น) / a = คำค้นหาเพิ่ม (คอลัมน์ search_key คั่นด้วย , )
  const real = String(g.full_name || '');
  const call = String(g.display || '').trim();
  return {
    id: String(g.guest_id),
    n: call || real,
    f: call && call !== real ? real : '',
    a: String(g.search_key || ''),
    s: String(g.side),
    t: String(g.table_no),
    c: String(g.card_no),
    x: String(g.source) === 'self_added' ? 1 : 0, // 1 = แขกที่เพิ่มชื่อเอง (ไม่แสดงในผลค้นหาของคนอื่น)
  };
}

// ชื่อเล่น: ภาษาไทยเท่านั้น (ตัวอักษรไทย + เว้นวรรค) ยาว 1-20 ตัว ต้องมีพยัญชนะไทยอย่างน้อย 1 ตัว
function cleanNickname_(v) {
  const t = String(v || '').replace(/\s+/g, ' ').trim();
  if (t.length < 1 || t.length > 20) return null;
  if (!/^[\u0E00-\u0E7F ]+$/.test(t)) return null;
  if (!/[\u0E01-\u0E2E]/.test(t)) return null;
  return t;
}

// ทำงานใน lock ของสคริปต์ ถ้ารอคิวเกิน LOCK_WAIT_MS คืน { ok:false, error:'busy' } (ยังไม่ได้บันทึกอะไร ลองใหม่ได้)
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) return { ok: false, error: 'busy' };
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// หัวตาราง + guest_id ทั้งคอลัมน์ A ของแท็บ guests (อ่าน 2 ครั้ง ไม่แตะคอลัมน์สูตร)
function guestSheetInfo_() {
  const sh = sheet_('guests');
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const ids = sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 1).getValues().map((r) => String(r[0]));
  let n = ids.length;
  while (n > 0 && ids[n - 1] === '') n--;
  return { sh: sh, head: head, ids: ids.slice(0, n), n: n };
}

// แถวว่างสำหรับต่อท้ายแขกใหม่ = ใต้แถวสุดท้ายที่มีข้อมูลในคอลัมน์ใดก็ได้ (ไม่นับคอลัมน์สูตร)
// ไม่ใช้แถวกลางตารางที่ guest_id ว่าง → แถวที่เจ้าของงานพิมพ์ชื่อไว้แต่ยังไม่ใส่ id จะไม่ถูกเขียนทับ
function freeGuestRow_(info) {
  const head = info.head;
  const rows = Math.max(info.sh.getMaxRows() - 1, 1);
  const vals = info.sh.getRange(2, 1, rows, head.length).getValues();
  let last = -1;
  for (let r = 0; r < vals.length; r++) {
    for (let c = 0; c < head.length; c++) {
      if (head[c] && !GUEST_FORMULA_COLS[head[c]] && String(vals[r][c]) !== '') { last = r; break; }
    }
  }
  const row = last + 3; // แถวชีต = index + 2 และต่อท้ายอีก 1
  if (row > info.sh.getMaxRows()) info.sh.insertRowsAfter(info.sh.getMaxRows(), 20);
  return row;
}

// อ่านแท็บ guests เฉพาะคอลัมน์ข้อมูล (ข้ามคอลัมน์สูตร) เป็นช่วงคอลัมน์ที่ติดกัน
function readGuests_() {
  const info = guestSheetInfo_();
  if (!info.n) return [];
  const rows = info.ids.map(() => ({}));
  const head = info.head;
  const usable = (i) => head[i] && !GUEST_FORMULA_COLS[head[i]];
  let i = 0;
  while (i < head.length) {
    if (!usable(i)) { i++; continue; }
    let j = i;
    while (j + 1 < head.length && usable(j + 1)) j++;
    const vals = info.sh.getRange(2, i + 1, info.n, j - i + 1).getValues();
    for (let r = 0; r < info.n; r++) for (let c = i; c <= j; c++) rows[r][head[c]] = vals[r][c - i];
    i = j + 1;
  }
  return rows.filter((g) => String(g.guest_id) !== '');
}

// เขียนแถวใหม่ใน guests เฉพาะช่วงคอลัมน์ข้อมูลที่มีค่าที่ต้องเขียน (ไม่แตะคอลัมน์สูตร)
function writeGuestRow_(info, row, obj) {
  const head = info.head;
  const usable = (i) => head[i] && !GUEST_FORMULA_COLS[head[i]];
  let i = 0;
  while (i < head.length) {
    if (!usable(i)) { i++; continue; }
    let j = i;
    while (j + 1 < head.length && usable(j + 1)) j++;
    const part = head.slice(i, j + 1);
    if (part.some((h) => obj[h] !== undefined)) {
      info.sh.getRange(row, i + 1, 1, part.length).setValues([part.map((h) => (obj[h] === undefined ? '' : obj[h]))]);
    }
    i = j + 1;
  }
}

// อ่าน line_links ครั้งเดียว: คืนลิงก์ active ของบัญชีนี้ และเปลี่ยนลิงก์ที่ชี้ไปหา guest_id ที่ไม่มีแล้วเป็น stale
// (เช่น เปลี่ยนรหัสแขก G### เป็น I### แถวยังอยู่เป็น log) เรียกภายใน lock เท่านั้น
function myLinks_(userId, validIds) {
  const sh = sheet_('line_links');
  const values = sh.getDataRange().getValues();
  const head = values[0].map(String);
  const iUser = head.indexOf('line_user_id');
  const iGid = head.indexOf('guest_id');
  const iStatus = head.indexOf('status');
  const active = [];
  let stale = 0;
  for (let r = 1; r < values.length; r++) {
    if (values[r][iUser] !== userId || values[r][iStatus] !== 'active') continue;
    const gid = String(values[r][iGid]);
    if (!validIds || validIds[gid]) {
      active.push({ row: r + 1, guest_id: gid });
    } else {
      sh.getRange(r + 1, iStatus + 1).setValue('stale');
      values[r][iStatus] = 'stale';
      stale++;
    }
  }
  return { sh: sh, values: values, head: head, iStatus: iStatus, active: active, stale: stale };
}

// เพิ่มแถวจากข้อมูลที่อ่านมาแล้ว (ไม่ต้องอ่านชีตซ้ำ) ใช้แถวแรกที่คอลัมน์ A ว่าง เขียนเฉพาะคอลัมน์ข้อมูล
function appendToValues_(sh, values, obj) {
  const head = values[0].map(String);
  let lastIdx = -1;
  head.forEach((h, i) => { if (obj[h] !== undefined) lastIdx = i; });
  const width = lastIdx + 1;
  let row = values.length + 1;
  for (let r = 1; r < values.length; r++) {
    if (values[r][0] === '') { row = r + 1; break; }
  }
  const out = head.slice(0, width).map((h) => (obj[h] === undefined ? '' : obj[h]));
  sh.getRange(row, 1, 1, width).setValues([out]);
  if (row - 1 < values.length) values[row - 1] = out; else values.push(out);
}

function idSet_(ids) {
  const o = {};
  ids.forEach((id) => { o[id] = 1; });
  return o;
}

// ยืนยันตัวตน: บัญชีไลน์นี้ = แขกคนนี้ (1 บัญชีไลน์ ต่อ 1 คน) พร้อมบันทึกชื่อเล่นที่พิมพ์
// ใน lock: อ่าน guests (หัว+คอลัมน์ A) 1 รอบ, line_links 1 รอบ, เขียน 2 ครั้ง / audit + log ทำนอก lock
function register_(user, guestId, nickname) {
  guestId = String(guestId || '');
  const nick = cleanNickname_(nickname);
  if (!nick) return { ok: false, error: 'bad_nickname' };
  if (!rateLimit_(user.sub, 'register', 10, 600)) return { ok: false, error: 'rate_limit' };

  let g = directory_().filter((x) => x.id === guestId)[0];
  if (!g) {
    CacheService.getScriptCache().remove(ck_('dir')); // เผื่อเจ้าของงานเพิ่งเพิ่มชื่อในชีต
    g = directory_().filter((x) => x.id === guestId)[0];
  }
  if (!g) return { ok: false, error: 'guest_not_found' };

  const out = withLock_(() => {
    const info = guestSheetInfo_();
    const rowIdx = info.ids.indexOf(guestId);
    if (rowIdx < 0) return { ok: false, error: 'guest_not_found' };
    const L = myLinks_(user.sub, idSet_(info.ids));
    if (L.active.length) {
      if (L.active[0].guest_id === guestId) return { ok: true, already: true, stale: L.stale };
      return { ok: false, error: 'already_registered', stale: L.stale };
    }
    // ชื่อนี้มีบัญชีไลน์อื่นยืนยันไว้แล้ว → ไม่ให้ยืนยันซ้ำ (กันกรณีมือถือยังจำรายชื่อเก่า หรือกดพร้อมกัน 2 คน)
    const iUser = L.head.indexOf('line_user_id');
    const iGid = L.head.indexOf('guest_id');
    for (let r = 1; r < L.values.length; r++) {
      const v = L.values[r];
      if (v[L.iStatus] === 'active' && String(v[iGid]) === guestId && v[iUser] !== user.sub) {
        return { ok: false, error: 'taken', stale: L.stale };
      }
    }
    const iNick = info.head.indexOf('nickname');
    if (iNick >= 0) {
      // กันกรณีเจ้าของงานเพิ่ง sort / แทรกแถวในชีต: ตรวจว่าแถวนี้ยังเป็นแขกคนเดิมก่อนเขียน ไม่ใช่ก็หาแถวใหม่
      let row = rowIdx + 2;
      if (String(info.sh.getRange(row, 1).getValue()) !== guestId) {
        const again = guestSheetInfo_().ids.indexOf(guestId);
        row = again >= 0 ? again + 2 : 0;
      }
      if (row) info.sh.getRange(row, iNick + 1).setValue(nick);
    }
    appendToValues_(L.sh, L.values, {
      link_id: 'L' + Utilities.getUuid().slice(0, 8),
      line_user_id: user.sub,
      card_no: g.c,
      guest_id: guestId,
      linked_at: now_(),
      status: 'active',
      display_name: user.name,
      guest_name: g.n,
    });
    return { ok: true, stale: L.stale };
  });

  if (out.stale) audit_(user.sub, 'revoke_stale', out.stale + ' link');
  if (!out.ok) {
    if (out.stale) CacheService.getScriptCache().remove(ck_('lnk:' + user.sub));
    if (out.error === 'taken') CacheService.getScriptCache().remove(ck_('taken'));
    return { ok: false, error: out.error };
  }
  CacheService.getScriptCache().put(ck_('lnk:' + user.sub), guestId, LINK_CACHE_SEC); // ไม่ต้องลบรายชื่อในแคช (ชื่อเล่นไม่ได้อยู่ในรายชื่อ)
  if (!out.already) CacheService.getScriptCache().remove(ck_('taken'));
  if (!out.already) {
    audit_(user.sub, 'register', guestId);
    logRows_(user, [['seat', 'register', guestId + ' | ' + nick]]);
  }
  return { ok: true, me: meView_(user.sub) };
}

// แขกหาชื่อตัวเองไม่เจอ → เพิ่มชื่อที่พิมพ์เข้า guests (source = self_added) แล้วผูกกับบัญชีไลน์นี้เลย
// ให้ใช้งานหน้าอื่นได้ ส่วนโต๊ะให้แขกติดต่อทีมงาน และเจ้าของงานค่อยตรวจสอบทีหลังว่าเป็นใคร
// dupOf = guest_id ที่ชื่อตรงกับที่พิมพ์แต่มีคนยืนยันไปแล้ว (หน้าเว็บส่งมา) เขียนไว้ใน who_is ให้ทีมงานตรวจ
function registerNew_(user, name, dupOf) {
  const nm = cleanNickname_(name);
  if (!nm) return { ok: false, error: 'bad_nickname' };
  if (!rateLimit_(user.sub, 'regnew', 3, 600)) return { ok: false, error: 'rate_limit' };

  const out = withLock_(() => {
    const info = guestSheetInfo_();
    const L = myLinks_(user.sub, idSet_(info.ids));
    if (L.active.length) return { ok: false, error: 'already_registered', stale: L.stale };
    let n = 0;
    info.ids.forEach((id) => {
      const m = /^X(\d+)$/.exec(id);
      if (m) n = Math.max(n, Number(m[1]));
    });
    const gid = 'X' + ('000' + (n + 1)).slice(-3);
    // ต่อท้ายใต้แถวสุดท้ายที่มีข้อมูล (ไม่ใช้แถวกลางตารางที่ guest_id ว่าง เพราะอาจเป็นแถวที่เจ้าของงานพิมพ์ชื่อไว้แต่ยังไม่ใส่ id)
    const row = freeGuestRow_(info);
    const dup = (Array.isArray(dupOf) ? dupOf : [])
      .map(String)
      .filter((id, i, a) => info.ids.indexOf(id) >= 0 && a.indexOf(id) === i)
      .slice(0, 3);
    const whoIs = dup.length
      ? 'แขกเพิ่ม (อาจเป็นคนเดียวกับ ' + dup.join(', ') + ' ที่มีผู้ยืนยันแล้ว)'
      : 'แขกเพิ่ม (ไม่พบในรายชื่อ)';
    const rec = { guest_id: gid, full_name: nm, nickname: nm, who_is: whoIs, card_no: gid, source: 'self_added' };
    writeGuestRow_(info, row, rec);
    appendToValues_(L.sh, L.values, {
      link_id: 'L' + Utilities.getUuid().slice(0, 8),
      line_user_id: user.sub,
      card_no: gid,
      guest_id: gid,
      linked_at: now_(),
      status: 'active',
      display_name: user.name,
      guest_name: nm,
    });
    return { ok: true, gid: gid, rec: rec, stale: L.stale };
  });

  if (out.stale) audit_(user.sub, 'revoke_stale', out.stale + ' link');
  if (!out.ok) return { ok: false, error: out.error };
  const cache = CacheService.getScriptCache();
  // เติมแขกใหม่เข้ารายชื่อในแคชเลย ไม่ต้องอ่านชีตใหม่ทั้งแท็บ
  try {
    const list = directory_();
    if (!list.some((x) => x.id === out.gid)) list.push(compact_(Object.assign({ display: '', search_key: '', side: '', table_no: '' }, out.rec)));
    cache.put(ck_('dir'), JSON.stringify(list), DIRECTORY_CACHE_SEC);
  } catch (e) {
    cache.remove(ck_('dir'));
  }
  cache.put(ck_('lnk:' + user.sub), out.gid, LINK_CACHE_SEC);
  audit_(user.sub, 'register_new', out.gid + ' ' + nm);
  logRows_(user, [['seat', 'register_new', out.gid + ' | ' + nm]]);
  return { ok: true, me: meView_(user.sub) };
}

// ยกเลิกการยืนยันตัวตน (เลือกผิดคน) แล้วกลับไปเลือกใหม่ได้
function unregister_(user) {
  const out = withLock_(() => {
    const L = myLinks_(user.sub, null);
    L.active.forEach((a) => L.sh.getRange(a.row, L.iStatus + 1).setValue('revoked'));
    return { ok: true, n: L.active.length };
  });
  if (!out.ok) return out;
  CacheService.getScriptCache().put(ck_('lnk:' + user.sub), '-', LINK_CACHE_SEC);
  CacheService.getScriptCache().remove(ck_('taken')); // ชื่อเดิมกลับมาให้คนอื่นค้นหาเจอ
  audit_(user.sub, 'unregister', out.n + ' link');
  logRows_(user, [['seat', 'unregister', '']]);
  return { ok: true };
}

/* ---------- Rich Menu (สร้างผ่าน LINE Messaging API) ---------- */
// ตั้งค่า Script Properties: LINE_CHANNEL_TOKEN = Channel access token (long-lived) ของ Messaging API
// รัน setupRichMenus() ครั้งเดียวจาก editor เพื่อสร้างเมนูและตั้ง "ลงทะเบียน" เป็นเมนูเริ่มต้นของทุกคน
// เมนูของแต่ละคนจะถูกสลับเป็น 'main' (6 ปุ่ม) หลังลงทะเบียน และกลับเป็นเมนูเริ่มต้นถ้ายกเลิก

const LINE_API = 'https://api.line.me/v2/bot';

// ลิงก์เปิดหน้า LIFF: ถ้าตั้ง LIFF แยกหน้าไว้ใช้ตัวนั้น (เปิดเร็วกว่า ไม่ต้องโหลด 2 รอบ) ไม่งั้นใช้ตัวหลัก + path
function liffUrl_(page) {
  return LIFF_PAGE[page] ? 'https://liff.line.me/' + LIFF_PAGE[page] : LIFF_BASE + '/' + page;
}
const LINE_DATA_API = 'https://api-data.line.me/v2/bot';

function props_() {
  return PropertiesService.getScriptProperties();
}

function lineFetch_(method, url, opt) {
  const token = props_().getProperty('LINE_CHANNEL_TOKEN');
  if (!token) throw new Error('LINE_CHANNEL_TOKEN not set');
  const o = Object.assign({ method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token } }, opt || {});
  return UrlFetchApp.fetch(url, o);
}

function createMenu_(def, imageUrl) {
  const res = lineFetch_('post', LINE_API + '/richmenu', {
    contentType: 'application/json',
    payload: JSON.stringify(def),
  });
  if (res.getResponseCode() !== 200) throw new Error('create menu failed: ' + res.getContentText());
  const id = JSON.parse(res.getContentText()).richMenuId;
  const img = UrlFetchApp.fetch(imageUrl).getBlob();
  const up = lineFetch_('post', LINE_DATA_API + '/richmenu/' + id + '/content', {
    contentType: 'image/png',
    payload: img.getBytes(),
  });
  if (up.getResponseCode() !== 200) throw new Error('upload image failed: ' + up.getContentText());
  return id;
}

// รันครั้งเดียว (หรือรันซ้ำเพื่อสร้างใหม่ — เมนูเก่าที่เคยสร้างจะถูกลบให้)
// สร้างเมนู 6 ปุ่มชุดเดียว แล้วตั้งเป็นเมนูเริ่มต้นของทุกคน (ไม่สลับรายคนอีกต่อไป)
const RICHMENU_H = 440; // ต้องตรงกับความสูงของ richmenu/main.png
function setupRichMenus() {
  const list = JSON.parse(lineFetch_('get', LINE_API + '/richmenu/list').getContentText());
  (list.richmenus || []).forEach((m) => lineFetch_('delete', LINE_API + '/richmenu/' + m.richMenuId));

  // แถวเดียว 4 ปุ่ม 2500×RICHMENU_H (เมนูงานเลี้ยง / แผนที่ ย้ายไปเป็นปุ่มลอย Quick Reply แล้ว)
  // รูปแบบเก่า 6 ปุ่ม 2 แถว เก็บไว้ที่ richmenu/main-6.png
  const pages = ['seat', 'photo', 'wish', 'gift'];
  const labels = ['ค้นหาโต๊ะ', 'อัลบั้มรูป', 'คำอวยพร', 'ใส่ซอง'];
  // ปุ่มใน CARD_BUTTONS (ใส่ซอง, แผนที่) ส่ง postback ให้ webhook ตอบเป็น Flex การ์ด (เร็วกว่าเปิด LIFF และไม่เสียโควตา) ปุ่มอื่นเปิดหน้า LIFF
  // displayText = ขึ้นคำนั้นในแชทฝั่งแขกทันทีที่กด (webhook ได้แค่ postback ไม่มีข้อความซ้ำ จึงตอบครั้งเดียว)
  const areas = pages.map((p, i) => ({
    bounds: { x: i * 625, y: 0, width: 625, height: RICHMENU_H },
    action: CARD_BUTTONS[p] ? { type: 'postback', label: labels[i], data: 'action=' + p, displayText: CARD_BUTTONS[p] } : { type: 'uri', label: labels[i], uri: liffUrl_(p) },
  }));
  const main = createMenu_(
    { size: { width: 2500, height: RICHMENU_H }, selected: true, name: 'wedding-main', chatBarText: 'เมนูงานแต่ง', areas: areas },
    SITE_BASE + '/richmenu/main.png?v=' + Date.now() // ?v= กันได้รูปเก่าจากแคชของ GitHub Pages
  );
  props_().setProperty('RICHMENU_MAIN', main);

  const def = lineFetch_('post', LINE_API + '/user/all/richmenu/' + main);
  if (def.getResponseCode() !== 200) throw new Error('set default failed: ' + def.getContentText());
  Logger.log('OK main=' + main);
}

/* ---------- Webhook + Flex Message ---------- */
// ตั้งค่าใน LINE Developers: Messaging API > Webhook URL = URL ของ Web App นี้ และเปิด Use webhook
// - แขกเพิ่มเพื่อน (follow)            → การ์ดต้อนรับ (Flex 1)
// - แขกส่งข้อความ "โต๊ะ" / "โต๊ะของฉัน" → บัตรที่นั่ง (Flex 2) ถ้ายังไม่ลงทะเบียนจะได้การ์ดต้อนรับแทน
//   (หน้า seat ส่ง "โต๊ะของฉัน" ให้เองหลังลงทะเบียนเสร็จ ด้วย liff.sendMessages)
// ทุกอย่างเป็นการ reply จึงไม่เสียโควตาข้อความของ LINE OA
// หมายเหตุ: Apps Script อ่าน header X-Line-Signature ไม่ได้ จึงตรวจลายเซ็นไม่ได้
// แต่ reply token ปลอมไม่ได้ คำขอปลอมจึงตอบใครไม่ได้ และบัตรที่นั่งส่งถึงเจ้าของบัญชีไลน์นั้นเท่านั้น

const SEAT_WORDS = { 'โต๊ะ': 1, 'โต๊ะของฉัน': 1, 'ดูโต๊ะ': 1, 'โต๊ะไหน': 1, 'นั่งโต๊ะไหน': 1 };
const MAP_WORDS = { 'แผนที่': 1, 'แผนที่งาน': 1, 'ดูแผนที่': 1, 'นำทาง': 1, 'ไปงานยังไง': 1 };
const GIFT_WORDS = { 'ใส่ซอง': 1, 'เลขบัญชี': 1, 'โอนเงิน': 1, 'ซอง': 1 };
const MENU_WORDS = { 'เมนู': 1, 'เมนูอาหาร': 1, 'เมนูงานเลี้ยง': 1, 'อาหาร': 1, 'รายการอาหาร': 1 };
const PARTY_START = '17:00 น.'; // เวลางานเลี้ยงเริ่ม (แสดงบนการ์ดเมนู)
const MENU_CACHE_SEC = 600; // แก้แท็บ menu แล้วการ์ดอัปเดตภายในเวลานี้ (warm_ รีเฟรชทุก 5 นาที)
// ปุ่ม Rich Menu ที่ตอบเป็นการ์ด Flex แทนการเปิดหน้า LIFF: หน้า → คำที่ขึ้นในแชทตอนกด (info = เมนูงานเลี้ยง)
const CARD_BUTTONS = { info: 'เมนูงานเลี้ยง', gift: 'ใส่ซอง', map: 'แผนที่' };
// บัญชีรับซอง (ให้ตรงกับหน้า gift)
const BANK = { name: 'ธนาคารกสิกรไทย', accName: 'นาย ชนวิชญ์ หวังภุชเคนทร์', accNo: '6622132832', accShow: '662-2-13283-2', logo: SITE_BASE + '/gift/kbank-icon.png' };

const WEDDING = {
  couple: 'Vi & Mix',
  date: 'เสาร์ที่ 10 กรกฎาคม 2570',
  church: { start: '13:00', time: '13:00 - 14:00 น.', label: 'พิธีที่โบสถ์', name: 'อาสนวิหารอัสสัมชัญ บางรัก', lat: '13.7230874', lng: '100.5151042' },
  hotel: { start: '17:00', time: '17:00 - 22:00 น.', label: 'งานเลี้ยงฉลองมงคลสมรส', name: 'โรงแรมเดอะ โฟร์วิงส์ กรุงเทพ', lat: '13.7247581', lng: '100.5689468' },
};

// สีของการ์ด (C) อยู่ในบล็อก "การ์ด Flex ธีม Ivory & Champagne" ด้านล่าง

function webhook_(body) {
  (body.events || []).slice(0, 20).forEach((ev) => {
    try {
      handleEvent_(ev);
    } catch (err) {
      audit_(ev && ev.source ? String(ev.source.userId || '-') : '-', 'webhook', 'error: ' + err);
    }
  });
  return { ok: true };
}

// ลายเซ็น LINE = base64(HMAC-SHA256(channel secret, body เดิม)) ตั้ง Script Property LINE_CHANNEL_SECRET ไว้ก่อน
function lineSignatureOk_(raw, sig) {
  const secret = String(props_().getProperty('LINE_CHANNEL_SECRET') || '').trim(); // ตัดเว้นวรรค/ขึ้นบรรทัดที่ติดมาตอนวาง
  if (!secret || !sig) return false;
  const mac = Utilities.computeHmacSha256Signature(raw, secret, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(mac) === String(sig);
}

// การ์ดที่ Worker ตอบแล้ว → ชื่อ event ใน wedding_activity (ให้ตรงกับตอน Apps Script ตอบเอง)
const WORKER_LOG = { follow: 'follow', map: 'map_card', gift: 'gift_card', menu: 'menu_card' };

// Worker ส่งต่อมา: ตรวจลายเซ็นซ้ำ แล้ว (1) ที่ Worker ตอบแล้ว → บันทึก log อย่างเดียว (2) ที่เหลือ → ตอบเอง (บัตรที่นั่ง)
function webhookFromWorker_(req) {
  if (!lineSignatureOk_(req.raw, req.sig)) {
    // บอกแค่ความยาวของ secret (ไม่บันทึกตัวค่า) ช่วยดูว่าวางค่าผิดไหม: Channel secret ของ LINE ยาว 32 ตัว
    audit_('-', 'webhook', 'bad_signature (worker) secret_len=' + String(props_().getProperty('LINE_CHANNEL_SECRET') || '').trim().length);
    return { ok: false, error: 'bad_signature' };
  }
  let body;
  try {
    body = JSON.parse(req.raw);
  } catch (e) {
    return { ok: false, error: 'bad_request' };
  }
  const handled = req.handled && typeof req.handled === 'object' ? req.handled : {};
  (body.events || []).slice(0, 20).forEach((ev) => {
    const uid = ev && ev.source ? String(ev.source.userId || '') : '';
    try {
      const h = String(handled[String((ev && ev.webhookEventId) || '')] || '');
      if (!h) {
        handleEvent_(ev);
        return;
      }
      if (!uid) return;
      const parts = h.split('|');
      logRows_({ sub: uid, name: '' }, [['oa', WORKER_LOG[parts[0]] || String(parts[0]).slice(0, 20), parts[1] || '']]);
    } catch (err) {
      audit_(uid || '-', 'webhook', 'error: ' + err);
    }
  });
  return { ok: true };
}

function handleEvent_(ev) {
  if (!ev || !ev.replyToken || !ev.source || ev.source.type !== 'user') return;
  const uid = String(ev.source.userId || '');
  if (!uid) return;
  const who = { sub: uid, name: '' };

  if (ev.type === 'follow') {
    if (!rateLimit_(uid, 'follow', 5, 600)) return; // กันคำขอปลอมยิงซ้ำ (webhook ตรวจลายเซ็นไม่ได้)
    reply_(ev.replyToken, [welcomeFlex_()]);
    logRows_(who, [['oa', 'follow', '']]);
    return;
  }

  // postback จากปุ่ม: data = 'action=xxx' (Rich Menu / ปุ่มในการ์ด) หรือ 'action=xxx&src=qr' (ปุ่มลอย Quick Reply)
  const pb = postback_(ev);
  const pbVia = pb.src === 'qr' ? 'quickreply' : 'richmenu';

  // ปุ่ม "แผนที่" (ปุ่มลอย postback) หรือพิมพ์ "แผนที่" → การ์ดแผนที่ (Flex)
  const isMapPostback = pb.act === 'map';
  const isMapText = ev.type === 'message' && ev.message && ev.message.type === 'text' &&
    MAP_WORDS[String(ev.message.text || '').replace(/\s+/g, '')];
  if (isMapPostback || isMapText) {
    if (!rateLimit_(uid, 'mapcard', 20, 600)) return;
    reply_(ev.replyToken, [mapsFlex_()]);
    logRows_(who, [['oa', 'map_card', isMapPostback ? pbVia : 'text']]);
    return;
  }

  // ปุ่ม "เมนูงานเลี้ยง" (ปุ่มลอย / ปุ่มในบัตรที่นั่ง) หรือพิมพ์ "เมนู" → การ์ดเมนูอาหาร (Flex) เปิดดูได้โดยไม่ต้องลงทะเบียน
  const isMenuPostback = pb.act === 'info';
  const isMenuText = ev.type === 'message' && ev.message && ev.message.type === 'text' &&
    MENU_WORDS[String(ev.message.text || '').replace(/\s+/g, '')];
  if (isMenuPostback || isMenuText) {
    if (!rateLimit_(uid, 'menucard', 20, 600)) return;
    reply_(ev.replyToken, [menuFlex_()]);
    logRows_(who, [['oa', 'menu_card', isMenuPostback ? pbVia : 'text']]);
    return;
  }

  // ปุ่ม "ใส่ซอง" ใน Rich Menu (postback) หรือพิมพ์ "ใส่ซอง" / "เลขบัญชี" → การ์ดใส่ซอง (Flex)
  const isGiftPostback = pb.act === 'gift';
  const isGiftText = ev.type === 'message' && ev.message && ev.message.type === 'text' &&
    GIFT_WORDS[String(ev.message.text || '').replace(/\s+/g, '')];
  if (isGiftPostback || isGiftText) {
    if (!rateLimit_(uid, 'giftcard', 20, 600)) return;
    reply_(ev.replyToken, [giftFlex_()]);
    logRows_(who, [['oa', 'gift_card', isGiftPostback ? pbVia : 'text']]);
    return;
  }

  if (ev.type === 'message' && ev.message && ev.message.type === 'text') {
    const t = String(ev.message.text || '').replace(/\s+/g, '');
    if (!SEAT_WORDS[t]) return; // ข้อความอื่นไม่ตอบอัตโนมัติ (บ่าวสาวตอบแชทเองได้)
    if (!rateLimit_(uid, 'seatcard', 20, 600)) return;
    const me = meView_(uid);
    reply_(ev.replyToken, [me ? seatFlex_(me) : welcomeFlex_()]);
    logRows_(who, [['oa', 'seat_card', me ? me.guest_id : 'not_registered']]);
  }
}

// 'action=map&src=qr' → { act: 'map', src: 'qr' }
function postback_(ev) {
  if (!ev || ev.type !== 'postback' || !ev.postback) return { act: '', src: '' };
  const q = {};
  String(ev.postback.data || '').split('&').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) q[kv.slice(0, i)] = kv.slice(i + 1); });
  return { act: q.action || '', src: q.src || '' };
}

// ปุ่มลอย (Quick Reply) เหนือแป้นพิมพ์ ติดไปกับทุกข้อความที่ OA ตอบ
// โต๊ะของฉัน = ส่งข้อความ → Apps Script ตอบบัตรที่นั่ง / เมนูงานเลี้ยง, แผนที่ = postback → Cloudflare Worker ตอบการ์ดทันที
// (ต้องตรงกับ QUICK_REPLY ใน worker/src/index.ts — test/flex-same.mjs ตรวจให้)
// ไอคอนเส้นบางสีทองบนวงกลมงาช้าง (เก้าอี้ / โดมอาหาร / หมุดแผนที่) สร้างด้วย tools/icons/make_qr_icons.py
const QR_ICON = SITE_BASE + '/flex/qr/';
const QUICK_REPLY = {
  items: [
    { type: 'action', imageUrl: QR_ICON + 'table.png?v=2', action: { type: 'message', label: 'โต๊ะของฉัน', text: 'โต๊ะของฉัน' } },
    { type: 'action', imageUrl: QR_ICON + 'menu.png?v=2', action: { type: 'postback', label: 'เมนูงานเลี้ยง', data: 'action=info&src=qr', displayText: 'เมนูงานเลี้ยง' } },
    { type: 'action', imageUrl: QR_ICON + 'map.png?v=2', action: { type: 'postback', label: 'แผนที่', data: 'action=map&src=qr', displayText: 'แผนที่' } },
  ],
};
function withQuickReply_(messages) {
  if (!messages.length) return messages;
  const out = messages.slice();
  out[out.length - 1] = Object.assign({}, out[out.length - 1], { quickReply: QUICK_REPLY });
  return out;
}

function reply_(replyToken, messages) {
  const res = lineFetch_('post', LINE_API + '/message/reply', {
    contentType: 'application/json',
    payload: JSON.stringify({ replyToken: replyToken, messages: withQuickReply_(messages) }),
  });
  if (res.getResponseCode() !== 200) {
    audit_('-', 'reply', 'error ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 300));
  }
}

// ===== การ์ด Flex ธีม Ivory & Champagne (minimal + แสงเงาบางๆ) =====
// แสง/มิติ: Flex ไม่มีเงา จึงใช้ไล่สี (linearGradient) แทน — หัวการ์ดสว่างมุมซ้ายบนไล่ลงโทนทองอ่อน, เส้นทองบนสุด,
// แถบเงาจางใต้หัวการ์ด และปุ่มเอสเปรสโซไล่สีให้ดูนูนเล็กน้อย
const C = {
  ink: '#2B2622', muted: '#75695D', gold: '#B89A66', goldText: '#86693A', goldSoft: '#D9C49A',
  apricot: '#D4956A', apricotText: '#9E5A34', ivory: '#FBF8F2', ivoryDeep: '#F3EBDD', line: '#EFE7D8', pearl: '#FFFFFF',
  btnTop: '#3E3630', btnBottom: '#221D1A', btn2Top: '#F7F1E6', btn2Bottom: '#ECE0C9', btn2Text: '#6F5630',
};
const IMG = {
  hero: SITE_BASE + '/flex/welcome-hero-lite.png?v=1', // ภาพนิ่งคมชัด PNG 152KB (JPEG ถูก LINE บีบซ้ำจนไม่คม)
  heroSparkle: SITE_BASE + '/flex/welcome-sparkle.png?v=1', // ชั้นประกายโปร่งใส APNG 37KB วางทับภาพนิ่ง (tools/apng/make_hero_overlay.py)
  ornament: SITE_BASE + '/flex/ornament.png?v=1',
  ornamentAnim: SITE_BASE + '/flex/ornament-anim.png?v=2', // APNG: เพชรวิบ 1 ครั้งทุก ~4 วิ (ใช้เฉพาะการ์ดเมนู)
};

// ลิงก์นำทาง Google Maps (openExternalBrowser=1 ให้ไลน์เปิดนอกเบราว์เซอร์ของไลน์ → แอปแผนที่ของเครื่อง)
function mapUrl_(p) {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng + '&travelmode=driving&openExternalBrowser=1';
}

function txt_(text, opt) {
  return Object.assign({ type: 'text', text: String(text || ' ') }, opt || {});
}

// คำอังกฤษตัวใหญ่เว้นช่อง (ลายเล็กๆ เหนือหัวข้อ) เช่น 'WEDDING GIFT' → 'W E D D I N G · G I F T'
function kicker_(en, opt) {
  const spaced = String(en).split(' ').map((w) => w.split('').join(' ')).join(' · ');
  return txt_(spaced, Object.assign({ size: 'xxs', color: C.goldText, align: 'center', weight: 'bold' }, opt || {}));
}

function grad_(angle, start, end, center) {
  const g = { type: 'linearGradient', angle: angle, startColor: start, endColor: end };
  if (center) g.centerColor = center;
  return g;
}

// เส้นทองบนสุดของการ์ด (ไล่สีทอง → สว่างตรงกลาง เหมือนแสงตกกระทบ)
function goldTop_() {
  return { type: 'box', layout: 'vertical', height: '3px', background: grad_('90deg', C.goldSoft, C.goldSoft, '#E9D9B4'), contents: [] };
}

// เส้นคั่นเพชรเล็ก (รูป) / anim = แบบเพชรวิบ (APNG) ใช้เฉพาะการ์ดเมนู ไม่ใส่ทุกการ์ดให้ดูไม่เยอะ
function ornament_(margin, anim) {
  const o = { type: 'image', url: anim ? IMG.ornamentAnim : IMG.ornament, size: '150px', aspectRatio: '15:1', aspectMode: 'fit', margin: margin || 'md' };
  if (anim) o.animated = true;
  return o;
}

// หัวการ์ด: เส้นทอง + พื้นไล่แสง + เงาจางใต้หัว
function head_(contents) {
  return {
    type: 'box',
    layout: 'vertical',
    paddingAll: '0px',
    contents: [
      goldTop_(),
      { type: 'box', layout: 'vertical', paddingTop: '20px', paddingBottom: '16px', paddingStart: '20px', paddingEnd: '20px', background: grad_('160deg', '#FFFFFF', C.ivoryDeep, C.ivory), contents: contents },
      { type: 'box', layout: 'vertical', height: '7px', background: grad_('180deg', '#EADFCB', '#FFFFFF'), contents: [] },
    ],
  };
}

// ปุ่มแบบกล่อง (กำหนดสีตัวอักษร/ขอบเองได้) — ระบบปุ่มเดียวกับหน้า LIFF (theme.css)
// primary = เข้ม เอสเปรสโซไล่สี (ปุ่มทำรายการหลัก) / ไม่ใช่ = แชมเปญอ่อน ขอบทอง (ปุ่มเปิดดู/พาไปที่อื่น)
function btn_(label, action, primary, opt) {
  const box = primary
    ? { background: grad_('180deg', C.btnTop, C.btnBottom) }
    : { background: grad_('180deg', C.btn2Top, C.btn2Bottom), borderWidth: '1px', borderColor: C.goldSoft };
  return Object.assign(
    {
      type: 'box',
      layout: 'vertical',
      cornerRadius: '10px',
      paddingTop: '12px',
      paddingBottom: '12px',
      action: action,
      contents: [txt_(action.label, { size: 'sm', weight: 'bold', align: 'center', color: primary ? C.ivory : C.btn2Text })],
    },
    box,
    opt || {}
  );
}
function uriAct_(label, uri) {
  return { type: 'uri', label: label, uri: uri };
}

function footer_(buttons) {
  return { type: 'box', layout: 'vertical', spacing: 'sm', paddingTop: '4px', paddingBottom: '18px', paddingStart: '18px', paddingEnd: '18px', contents: buttons };
}

function bubble_(header, body, footer, hero) {
  const b = { type: 'bubble', size: 'mega', styles: { header: { backgroundColor: C.pearl }, body: { backgroundColor: C.pearl }, footer: { backgroundColor: C.pearl } } };
  if (hero) b.hero = hero;
  if (header) b.header = header;
  b.body = body;
  if (footer) b.footer = footer;
  return b;
}

// แถวเวลา + สถานที่ (โบสถ์ใช้สีพีช งานเลี้ยงใช้สีทอง)
function placeRow_(p, color) {
  return {
    type: 'box',
    layout: 'horizontal',
    spacing: 'md',
    contents: [
      txt_(p.start, { size: 'md', weight: 'bold', color: color, flex: 2 }),
      {
        type: 'box',
        layout: 'vertical',
        flex: 6,
        contents: [
          txt_(p.label, { size: 'sm', weight: 'bold', color: C.ink, wrap: true }),
          txt_(p.name, { size: 'xs', color: C.muted, wrap: true }),
          txt_(p.time, { size: 'xs', color: C.muted }),
        ],
      },
    ],
  };
}

// Flex 1: การ์ดต้อนรับแบบเลื่อนได้ (carousel)
// ใบแรก = การ์ดต้อนรับ + ปุ่มลงทะเบียน / เลื่อนไปทางขวา = การ์ดแผนที่ (โบสถ์ + งานเลี้ยงในใบเดียว) พร้อมปุ่มเปิด Google Maps แยกแต่ละที่
function welcomeFlex_() {
  return {
    type: 'flex',
    altText: 'ยินดีต้อนรับสู่งานแต่ง ' + WEDDING.couple + ' ' + WEDDING.date,
    contents: { type: 'carousel', contents: [welcomeBubble_(), mapsBubble_()] },
  };
}

function welcomeBubble_() {
  return bubble_(
    null,
    {
      type: 'box',
      layout: 'vertical',
      spacing: 'lg',
      paddingAll: '20px',
      contents: [
        txt_('ขอบคุณที่มาร่วมเป็นส่วนหนึ่งในวันสำคัญของเรา', { size: 'sm', color: C.ink, wrap: true, align: 'center' }),
        { type: 'separator', color: C.line },
        placeRow_(WEDDING.church, C.apricotText),
        placeRow_(WEDDING.hotel, C.goldText),
        ornament_('md'),
        txt_('ลงทะเบียนชื่อของคุณก่อน เพื่อดูโต๊ะ อัลบั้มรูป และส่งคำอวยพร (เมนูงานเลี้ยงและแผนที่ กดดูจากเมนูด้านล่างได้เลย)', { size: 'xs', color: C.muted, wrap: true, align: 'center' }),
      ],
    },
    footer_([btn_('ลงทะเบียน / ดูโต๊ะ', uriAct_('ลงทะเบียน / ดูโต๊ะ', liffUrl_('seat')), true)]),
    {
      // ภาพนิ่งขึ้นก่อนทันที + ชั้นประกายวิบ (& → เพชร → x) วางทับ ตำแหน่งเป็น % ของภาพ จึงตรงกันทุกขนาดจอ
      type: 'box',
      layout: 'vertical',
      paddingAll: '0px',
      contents: [
        { type: 'image', url: IMG.hero, size: 'full', aspectRatio: '26:15', aspectMode: 'cover' },
        { type: 'image', url: IMG.heroSparkle, position: 'absolute', offsetStart: '38.46%', offsetTop: '23.33%', size: '48.08%', aspectRatio: '25:16', aspectMode: 'fit', animated: true },
      ],
    }
  );
}

// การ์ดเมนูงานเลี้ยง: เวลาเริ่มงานด้านบน + รายการอาหารเรียงเลข (เลขในวงกลมขอบทอง)
function menuCard_(menu) {
  menu = Array.isArray(menu) ? menu : [];
  const items = menu.length
    ? menu.map((m, i) => ({
        type: 'box',
        layout: 'horizontal',
        spacing: 'md',
        contents: [
          {
            type: 'box',
            layout: 'vertical',
            width: '26px',
            height: '26px',
            cornerRadius: '13px',
            borderWidth: '1px',
            borderColor: C.goldSoft,
            background: grad_('160deg', '#FFFFFF', C.ivoryDeep),
            justifyContent: 'center',
            contents: [txt_(String(i + 1), { size: 'xs', weight: 'bold', color: C.goldText, align: 'center' })],
          },
          {
            type: 'box',
            layout: 'vertical',
            flex: 1,
            justifyContent: 'center',
            contents: [txt_(m.dish, { size: 'sm', weight: 'bold', color: C.ink, wrap: true })].concat(m.note ? [txt_(m.note, { size: 'xs', color: C.muted, wrap: true })] : []),
          },
        ],
      }))
    : [txt_('เมนูจะประกาศเร็วๆ นี้', { size: 'sm', color: C.muted, align: 'center' })];
  return {
    type: 'flex',
    altText: 'เมนูงานเลี้ยง ' + WEDDING.couple + ' · งานเลี้ยงเริ่ม ' + PARTY_START,
    contents: bubble_(
      head_([
        kicker_('DINNER MENU'),
        txt_('เมนูงานเลี้ยง', { size: 'xl', weight: 'bold', color: C.ink, align: 'center', margin: 'sm' }),
        txt_('งานเลี้ยงเริ่ม ' + PARTY_START, { size: 'sm', weight: 'bold', color: C.goldText, align: 'center', margin: 'sm' }),
      ]),
      { type: 'box', layout: 'vertical', spacing: 'md', paddingAll: '20px', contents: items.concat([ornament_('lg', true)]) }
    ),
  };
}

// การ์ดใส่ซอง (ตอบเมื่อกดปุ่ม "ใส่ซอง" ใน Rich Menu หรือพิมพ์ "ใส่ซอง")
// แสดงเลขบัญชีตัวใหญ่ในกรอบงาช้าง + ปุ่มคัดลอก (clipboard action) + ปุ่มแนบสลิปที่เปิดหน้า LIFF gift
// ไม่แสดง QR พร้อมเพย์ เพราะแขกสแกน QR บนจอมือถือตัวเองไม่ได้
function giftFlex_() {
  const row = (label, value) => ({
    type: 'box',
    layout: 'vertical',
    contents: [txt_(label, { size: 'xs', color: C.muted }), txt_(value, { size: 'md', color: C.ink, weight: 'bold', wrap: true })],
  });
  return {
    type: 'flex',
    altText: 'ใส่ซอง ' + WEDDING.couple + ' · ' + BANK.name + ' ' + BANK.accShow,
    contents: bubble_(
      head_([kicker_('WEDDING GIFT'), txt_('ใส่ซองออนไลน์', { size: 'xl', weight: 'bold', color: C.ink, align: 'center', margin: 'sm' })]),
      {
        type: 'box',
        layout: 'vertical',
        spacing: 'lg',
        paddingAll: '20px',
        contents: [
          {
            // แถวธนาคาร + โลโก้ธนาคารขนาดเล็กชิดขวา
            type: 'box',
            layout: 'horizontal',
            spacing: 'md',
            contents: [
              Object.assign(row('ธนาคาร', BANK.name), { flex: 1 }),
              { type: 'image', url: BANK.logo, size: '44px', aspectRatio: '1:1', aspectMode: 'fit', flex: 0, gravity: 'center' },
            ],
          },
          row('ชื่อบัญชี', BANK.accName),
          {
            // เลขบัญชีในกรอบงาช้าง ไล่แสงอ่อนๆ
            type: 'box',
            layout: 'vertical',
            cornerRadius: '12px',
            borderWidth: '1px',
            borderColor: C.line,
            paddingAll: '14px',
            background: grad_('160deg', '#FFFFFF', C.ivoryDeep, C.ivory),
            contents: [
              txt_('เลขที่บัญชี', { size: 'xs', color: C.muted, align: 'center' }),
              txt_(BANK.accShow, { size: 'xxl', weight: 'bold', color: C.ink, align: 'center', margin: 'xs' }),
            ],
          },
          txt_('โอนเสร็จแล้ว กด "แนบสลิป / แจ้งยอด" เพื่อแจ้งบ่าวสาว (ถ้าให้เป็นเงินสดในวันงาน ไม่ต้องแจ้ง)', { size: 'xs', color: C.muted, wrap: true, align: 'center' }),
        ],
      },
      footer_([
        btn_('คัดลอกเลขบัญชี', { type: 'clipboard', label: 'คัดลอกเลขบัญชี', clipboardText: BANK.accNo }, true),
        btn_('แนบสลิป / แจ้งยอด', uriAct_('แนบสลิป / แจ้งยอด', liffUrl_('gift')), false),
      ])
    ),
  };
}

// การ์ดแผนที่ใบเดียว (ตอบเมื่อกดปุ่ม "แผนที่" ใน Rich Menu หรือพิมพ์ "แผนที่")
function mapsFlex_() {
  return { type: 'flex', altText: 'แผนที่การเดินทาง งานแต่ง ' + WEDDING.couple, contents: mapsBubble_() };
}

// การ์ดแผนที่: โบสถ์และงานเลี้ยงอยู่ในใบเดียว แต่ละที่มีปุ่มนำทางด้วย Google Maps (เปิดแอปแผนที่ของเครื่อง)
function mapsBubble_() {
  const place = (p, color, primary) => ({
    type: 'box',
    layout: 'vertical',
    spacing: 'sm',
    contents: [
      txt_(p.start + ' · ' + p.label, { size: 'sm', weight: 'bold', color: color }),
      txt_(p.name, { size: 'lg', weight: 'bold', color: C.ink, wrap: true }),
      txt_(p.time, { size: 'xs', color: C.muted }),
      btn_('เปิด Google Maps', uriAct_('เปิด Google Maps', mapUrl_(p)), primary, { margin: 'md' }),
    ],
  });
  return bubble_(
    head_([
      kicker_('DIRECTIONS'),
      txt_('แผนที่การเดินทาง', { size: 'xl', weight: 'bold', color: C.ink, align: 'center', margin: 'sm' }),
      txt_(WEDDING.date, { size: 'sm', color: C.muted, align: 'center', margin: 'sm' }),
    ]),
    {
      type: 'box',
      layout: 'vertical',
      spacing: 'lg',
      paddingAll: '20px',
      contents: [place(WEDDING.church, C.apricotText, false), ornament_('md'), place(WEDDING.hotel, C.goldText, false)],
    }
  );
}
// ===== จบการ์ดธีม =====

// รายการอาหารจากแท็บ menu (คอลัมน์ no, dish, note, show) เรียงตาม no ซ่อนแถวที่ show = FALSE
// จำไว้ในแคช MENU_CACHE_SEC วินาที (warm_ รีเฟรชให้ทุก 5 นาที)
function readMenu_(fresh) {
  const cache = CacheService.getScriptCache();
  if (!fresh) {
    const hit = cache.get(ck_('menu'));
    if (hit) return JSON.parse(hit);
  }
  let list = [];
  try {
    list = readTable_('menu')
      .filter((r) => String(r.dish || '').trim() && String(r.show).toUpperCase() !== 'FALSE')
      .map((r) => ({ no: Number(r.no) || 999, dish: String(r.dish).trim(), note: String(r.note || '').trim() }))
      .sort((a, b) => a.no - b.no)
      .slice(0, 20);
  } catch (e) {} // ไม่มีแท็บ menu → การ์ดแจ้งว่าเมนูจะประกาศเร็วๆ นี้
  try {
    cache.put(ck_('menu'), JSON.stringify(list), MENU_CACHE_SEC);
  } catch (e) {}
  return list;
}

// การ์ดเมนูงานเลี้ยง (หน้าตาอยู่ใน menuCard_ ด้านบน ใช้ร่วมกับ Worker)
function menuFlex_() {
  return menuCard_(readMenu_());
}

// Flex 2: บัตรที่นั่งส่วนตัว (หลังลงทะเบียน หรือพิมพ์ "โต๊ะ") — เลขโต๊ะอยู่ในวงแหวนทอง
// วงแหวนเลขโต๊ะเคลื่อนไหว (APNG ทำไว้ล่วงหน้า T01–T30 ใน flex/table/ สร้างด้วย tools/apng/make_tables.py)
// เลขโต๊ะรูปแบบอื่น (เช่น 999) หรือเกิน 30 ใช้วงแหวนแบบตัวอักษรเดิม
const TABLE_IMG_MAX = 30;
function tableImg_(t) {
  const m = /^T(\d{2})$/.exec(t);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > TABLE_IMG_MAX) return '';
  return SITE_BASE + '/flex/table/' + t + '.png?v=2';
}

function seatFlex_(me) {
  const selfAdded = me.added === 1;
  const table = String(me.table_no || '').trim();
  let big, note;
  if (selfAdded) {
    big = 'ติดต่อโต๊ะดูแล';
    note = 'ทีมงานจะช่วยหาโต๊ะให้ที่หน้างาน';
  } else if (table) {
    big = table;
    note = '';
  } else {
    big = 'ยังไม่จัดโต๊ะ';
    note = 'บ่าวสาวกำลังจัดโต๊ะ ลองดูอีกครั้งใกล้วันงาน';
  }

  const header = [
    kicker_('YOUR TABLE'),
    txt_('สวัสดี', { size: 'xs', color: C.muted, align: 'center', margin: 'md' }),
    txt_(me.name || 'แขกของเรา', { size: 'xl', weight: 'bold', color: C.ink, wrap: true, align: 'center' }),
  ];
  if (me.side) {
    header.push({
      type: 'box',
      layout: 'horizontal',
      margin: 'sm',
      justifyContent: 'center',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          flex: 0,
          backgroundColor: C.pearl,
          borderWidth: '1px',
          borderColor: C.goldSoft,
          cornerRadius: '12px',
          paddingStart: '12px',
          paddingEnd: '12px',
          paddingTop: '2px',
          paddingBottom: '2px',
          contents: [txt_('ฝั่ง' + me.side, { size: 'xxs', color: C.goldText, weight: 'bold' })],
        },
      ],
    });
  }

  const body = [];
  const tImg = table && !selfAdded ? tableImg_(table) : '';
  if (tImg) {
    // แสงทองวิ่งรอบวงแหวน 1 รอบ แล้วประกายวิบ (เฟรมแรก = วงแหวนนิ่งที่สมบูรณ์ สำหรับเครื่องที่ปิดเล่นภาพเคลื่อนไหว)
    body.push({ type: 'image', url: tImg, size: '136px', aspectRatio: '1:1', aspectMode: 'fit', animated: true });
  } else if (table && !selfAdded) {
    // วงแหวนทอง 2 ชั้น พื้นไล่แสง + เลขโต๊ะตรงกลาง
    body.push({
      type: 'box',
      layout: 'horizontal',
      justifyContent: 'center',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          width: '136px',
          height: '136px',
          cornerRadius: '68px',
          borderWidth: '1px',
          borderColor: C.gold,
          paddingAll: '6px',
          background: grad_('150deg', '#FFFFFF', C.ivoryDeep, C.ivory),
          contents: [
            {
              type: 'box',
              layout: 'vertical',
              flex: 1,
              cornerRadius: '62px',
              borderWidth: '1px',
              borderColor: C.line,
              justifyContent: 'center',
              contents: [
                txt_('โต๊ะ', { size: 'xs', color: C.muted, align: 'center' }),
                txt_(big, { size: big.length <= 3 ? '4xl' : 'xl', weight: 'bold', color: C.ink, align: 'center', wrap: true }),
              ],
            },
          ],
        },
      ],
    });
  } else {
    body.push(txt_('โต๊ะของคุณ', { size: 'sm', color: C.muted, align: 'center' }));
    body.push(txt_(big, { size: 'xl', weight: 'bold', color: C.goldText, align: 'center', margin: 'sm', wrap: true }));
  }
  if (note) body.push(txt_(note, { size: 'xs', color: C.muted, align: 'center', wrap: true, margin: 'md' }));

  const mates = (me.card_members || []).filter((m) => m && m.n);
  if (mates.length) {
    body.push(ornament_('xl'));
    body.push(txt_('มาด้วยกันในบัตรเชิญเดียวกัน', { size: 'xs', color: C.muted, margin: 'md', align: 'center' }));
    mates.slice(0, 8).forEach((m) => {
      const t = String(m.t || '').trim();
      body.push({
        type: 'box',
        layout: 'horizontal',
        margin: 'md',
        contents: [
          txt_(m.n, { size: 'sm', color: C.ink, flex: 5, wrap: true }),
          txt_(t ? 'โต๊ะ ' + t : '-', { size: 'sm', weight: 'bold', color: t && t !== table ? C.apricotText : C.goldText, flex: 3, align: 'end' }),
        ],
      });
    });
    if (mates.length > 8) body.push(txt_('และอีก ' + (mates.length - 8) + ' ท่าน', { size: 'xs', color: C.muted, margin: 'sm' }));
  }

  return {
    type: 'flex',
    altText: 'โต๊ะของคุณ: ' + big,
    contents: bubble_(
      head_(header),
      { type: 'box', layout: 'vertical', paddingAll: '20px', contents: body },
      // บัตรที่นั่งเหลือแค่โต๊ะ + ปุ่มดูเมนู (แผนที่ดูได้จากปุ่มลอย "แผนที่")
      footer_([btn_('ดูเมนูงานเลี้ยง', { type: 'postback', label: 'ดูเมนูงานเลี้ยง', data: 'action=info', displayText: CARD_BUTTONS.info }, false)])
    ),
  };
}

/* ---------- ใส่ซอง (gift) ---------- */

// รับจำนวนเงิน + รูปสลิป (JPEG base64) → เก็บรูปใน Drive โฟลเดอร์ slips + เพิ่มแถวในแท็บ gifts
function giftAdd_(user, req) {
  if (!rateLimit_(user.sub, 'gift', 10, 600)) return { ok: false, error: 'rate_limit' };
  const gid = linkedGuestId_(user.sub);
  if (gid === '-') return { ok: false, error: 'not_registered' };
  const amount = parseAmount_(req.amount);
  if (amount === null) return { ok: false, error: 'bad_amount' };
  const bytes = decodeSlip_(req.slip);
  if (!bytes) return { ok: false, error: 'bad_slip' };
  // เลขอ้างอิงจาก QR บนสลิป (หน้าเว็บอ่านให้) ใช้กันส่งสลิปใบเดิมซ้ำ
  const slipRef = String(req.slip_ref || '').replace(/[^\x21-\x7E]/g, '').slice(0, 300);
  const qrStatus = QR_STATUS[req.qr_status] ? String(req.qr_status) : (slipRef ? 'found' : 'not_found');
  if (slipRef && slipUsed_(slipRef)) {
    audit_(user.sub, 'gift_duplicate', slipRef.slice(0, 60));
    return { ok: false, error: 'duplicate_slip' };
  }
  const g = directory_().filter((x) => x.id === gid)[0];
  const giftId = 'GF' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(100 + Math.random() * 900);
  // สร้างไฟล์สลิปนอก lock (ช้าที่สุดในขั้นนี้) ถ้าบันทึกไม่สำเร็จค่อยย้ายไฟล์ไปถังขยะ
  const file = DriveApp.getFolderById(SLIP_FOLDER_ID).createFile(Utilities.newBlob(bytes, 'image/jpeg', giftId + '.jpg'));
  const out = withLock_(() => {
    if (slipRef && slipUsed_(slipRef)) return { ok: false, error: 'duplicate_slip' }; // เช็กซ้ำอีกครั้งตอนถือ lock
    appendRow_('gifts', {
      gift_id: giftId,
      card_no: g ? g.c : '',
      line_user_id: user.sub,
      payer_name: g ? safe_(g.n) : '',
      amount: amount,
      slip_file_id: file.getId(),
      channel: 'bank_transfer', // โอนเข้าบัญชี (เทียบกับ statement หลังงาน)
      status: 'pending',
      note: '',
      created_at: now_(),
      slip_ref: slipRef ? "'" + slipRef : '', // ' นำหน้า กันชีตแปลงเลขยาวเป็นตัวเลข
      qr_status: qrStatus,
    });
    return { ok: true };
  });
  if (!out.ok) {
    try { file.setTrashed(true); } catch (e) {}
    return out;
  }
  audit_(user.sub, 'gift_add', giftId + ' ' + amount + ' ' + qrStatus);
  logRows_(user, [['gift', 'gift_add', giftId + ' | ' + amount]]);
  return { ok: true, gift_id: giftId };
}

// สลิปที่มีเลขอ้างอิงนี้เคยถูกส่งแล้วหรือยัง (ไม่นับรายการที่ถูก rejected)
function slipUsed_(slipRef) {
  return readTable_('gifts').some(
    (r) => String(r.slip_ref || '').replace(/^'/, '') === slipRef && String(r.status) !== 'rejected'
  );
}

// รายการที่บัญชีนี้ส่งแล้ว (ใหม่สุดก่อน)
function giftList_(user) {
  const items = readTable_('gifts')
    .filter((r) => String(r.line_user_id) === user.sub)
    .map((r) => ({ amount: Number(r.amount) || 0, created_at: String(r.created_at || ''), status: String(r.status || 'pending') }))
    .reverse()
    .slice(0, 20);
  return { ok: true, items: items };
}

// ตัวเลขเท่านั้น (ใส่ , ได้) 1-8 หลัก ทศนิยมไม่เกิน 2 ตำแหน่ง และมากกว่า 0
function parseAmount_(v) {
  const t = String(v === undefined || v === null ? '' : v).replace(/[,\s]/g, '');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(t)) return null;
  const n = Math.round(Number(t) * 100) / 100;
  if (!(n > 0) || n > GIFT_MAX_AMOUNT) return null;
  return n;
}

// base64 → bytes ต้องเป็น JPEG จริง (ตรวจ 3 ไบต์แรก) และขนาดไม่เกินกำหนด
function decodeSlip_(b64) {
  return decodeJpeg_(b64, GIFT_MAX_BYTES);
}
function decodeJpeg_(b64, maxBytes) {
  const s = String(b64 || '');
  if (s.length < 1000 || s.length > maxBytes * 1.4) return null;
  let bytes;
  try {
    bytes = Utilities.base64Decode(s);
  } catch (e) {
    return null;
  }
  if (bytes.length < 700 || bytes.length > maxBytes) return null;
  if ((bytes[0] & 255) !== 0xff || (bytes[1] & 255) !== 0xd8 || (bytes[2] & 255) !== 0xff) return null;
  return bytes;
}

// รันครั้งเดียวจากตัวแก้ไข Apps Script: ตรวจว่าเข้าถึงโฟลเดอร์ 04_slips / 03_guest_photos / 02_photographer ได้ (ครั้งแรกจะขอสิทธิ์ Drive)
function checkSlipFolder() {
  [SLIP_FOLDER_ID, PHOTO_FOLDER_ID, PHOTOGRAPHER_FOLDER_ID].forEach((id) => {
    const f = DriveApp.getFolderById(id);
    Logger.log('OK folder: ' + f.getName() + ' ' + f.getUrl());
  });
}

/* ---------- คำอวยพร ---------- */

function wishAdd_(user, req) {
  if (!rateLimit_(user.sub, 'wish', 8, 600)) return { ok: false, error: 'rate_limit' };
  const gid = linkedGuestId_(user.sub);
  if (gid === '-') return { ok: false, error: 'not_registered' };
  const msg = String(req.message || '').replace(/\r/g, '').trim().slice(0, 300);
  if (msg.length < 2) return { ok: false, error: 'bad_message' };
  const g = directory_().filter((x) => x.id === gid)[0];
  const out = withLock_(() => {
    appendRow_('wishes', {
      wish_id: 'W' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(100 + Math.random() * 900),
      card_no: g ? g.c : '',
      line_user_id: user.sub,
      display_name: g ? safe_(g.n) : safe_(user.name),
      message: /^[=+\-@]/.test(msg) ? "'" + msg : msg, // กันสูตรในชีต (safe_ ตัดที่ 100 ตัว จึงไม่ใช้)
      created_at: now_(),
      show_public: req.show_public === false ? 'FALSE' : 'TRUE',
    });
    return { ok: true };
  });
  if (!out.ok) return out;
  logRows_(user, [['wish', 'wish_add', msg.length + ' chars']]);
  return { ok: true };
}

// คำอวยพรของตัวเองเท่านั้น (ไม่เปิดให้เห็นของคนอื่น)
function wishList_(user) {
  if (linkedGuestId_(user.sub) === '-') return { ok: false, error: 'not_registered' };
  const items = readTable_('wishes')
    .filter((w) => w.line_user_id === user.sub)
    .map((w) => ({ message: String(w.message), created_at: String(w.created_at) }))
    .reverse()
    .slice(0, 30);
  return { ok: true, items: items };
}

/* ---------- อัลบั้มรูป ---------- */

// แขกอัปโหลดรูป (JPEG base64 ทีละรูป) → เก็บใน 03_guest_photos + บันทึกแถวในแท็บ uploads
// หน้าเว็บส่งพร้อมกันได้หลายรูป จึงนับโควตาใน lock ตอนบันทึก (เกินโควตา → ย้ายไฟล์ที่เพิ่งสร้างไปถังขยะ)
function photoAdd_(user, req) {
  if (!rateLimit_(user.sub, 'photo', 80, 600)) return { ok: false, error: 'rate_limit' };
  const gid = linkedGuestId_(user.sub);
  if (gid === '-') return { ok: false, error: 'not_registered' };
  const bytes = decodeJpeg_(req.photo, PHOTO_MAX_BYTES);
  if (!bytes) return { ok: false, error: 'bad_photo' };
  const g = directory_().filter((x) => x.id === gid)[0];
  const upId = 'UP' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(100 + Math.random() * 900);
  const file = DriveApp.getFolderById(PHOTO_FOLDER_ID).createFile(Utilities.newBlob(bytes, 'image/jpeg', upId + '.jpg'));
  const out = withLock_(() => {
    const used = readTable_('uploads').filter((u) => String(u.line_user_id) === user.sub).length;
    if (used >= PHOTO_LIMIT_PER_USER) return { ok: false, error: 'photo_limit', limit: PHOTO_LIMIT_PER_USER };
    appendRow_('uploads', {
      upload_id: upId,
      card_no: g ? g.c : '',
      line_user_id: user.sub,
      drive_file_id: file.getId(),
      created_at: now_(),
      approved: '',
    });
    return { ok: true, upload_id: upId, left: Math.max(0, PHOTO_LIMIT_PER_USER - used - 1) };
  });
  if (!out.ok) {
    try { file.setTrashed(true); } catch (e) {}
  }
  return out;
}

// ลิงก์โฟลเดอร์รูปช่างภาพ (ให้เฉพาะแขกที่ลงทะเบียนแล้ว)
function photographerLink_(user) {
  if (linkedGuestId_(user.sub) === '-') return { ok: false, error: 'not_registered' };
  logRows_(user, [['photo', 'photographer_open', '']]);
  return { ok: true, url: 'https://drive.google.com/drive/folders/' + PHOTOGRAPHER_FOLDER_ID };
}

/* ---------- activity log (ไฟล์แยก wedding_activity) ---------- */

// หน้าเว็บส่ง event มาเป็นชุด (ไม่เกิน 20 รายการ) เพื่อลดจำนวนครั้งที่เรียกเซิร์ฟเวอร์
function log_(user, events) {
  if (!Array.isArray(events)) return { ok: false, error: 'bad_request' };
  if (!rateLimit_(user.sub, 'log', 40, 600)) return { ok: false, error: 'rate_limit' };
  const rows = events
    .slice(0, 20)
    .filter((ev) => ev && LOG_EVENTS[ev.event])
    .map((ev) => [String(ev.page || 'seat').slice(0, 20), String(ev.event), String(ev.detail || '')]);
  logRows_(user, rows);
  return { ok: true };
}

// rows = [[page, event, detail], ...] เติม เวลา/บัญชีไลน์/แขก/การ์ด ให้เอง
// ไม่เขียนชีตทันที: ใส่คิวใน Script Properties (เร็ว ไม่ต้องรอ lock) แล้ว warm_ เขียนลง wedding_activity ทุก 5 นาที
function logRows_(user, rows) {
  if (!ACTIVITY_SHEET_ID || !rows || !rows.length) return;
  try {
    const gid = linkedGuestId_(user.sub);
    const g = gid === '-' ? null : directory_().filter((x) => x.id === gid)[0];
    const ts = now_();
    const out = rows.map((r) => [
      ts, user.sub, safe_(user.name), g ? g.id : '', g ? g.n : '', g ? g.c : '', r[0], r[1], safe_(r[2]),
    ]);
    try {
      props_().setProperty(LOG_Q + Date.now() + '_' + Utilities.getUuid().slice(0, 6), JSON.stringify(out));
    } catch (e) {
      writeActivity_(out, 3000); // คิวเต็ม/โควตาหมด → เขียนตรง
    }
  } catch (e) {} // บันทึกกิจกรรมพลาด ต้องไม่ทำให้การใช้งานหลักพัง
}

function writeActivity_(rows, waitMs) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(waitMs)) return false;
  try {
    const sh = SpreadsheetApp.openById(ACTIVITY_SHEET_ID).getSheetByName('activity');
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  } finally {
    lock.releaseLock();
  }
  return true;
}

// เขียนคิว log ลงแท็บ activity ทีเดียว (warm_ เรียกทุก 5 นาที) คืนจำนวนแถวที่เขียน
function flushLogQueue_() {
  const p = props_();
  const all = p.getProperties();
  const keys = Object.keys(all).filter((k) => k.indexOf(LOG_Q) === 0).sort().slice(0, LOG_FLUSH_MAX);
  if (!keys.length) return 0;
  let rows = [];
  keys.forEach((k) => {
    try {
      rows = rows.concat(JSON.parse(all[k]).filter((r) => Array.isArray(r) && r.length === 9));
    } catch (e) {}
  });
  if (rows.length && !writeActivity_(rows, 15000)) return 0;
  keys.forEach((k) => p.deleteProperty(k));
  return rows.length;
}

// รันเองจาก editor ได้ ถ้าอยากเห็น log ทันทีไม่รอ 5 นาที
function flushLogsNow() {
  Logger.log('flushed rows: ' + flushLogQueue_());
}

// ตัดความยาว และกันข้อความที่ขึ้นต้นด้วย = + - @ ถูกชีตตีความเป็นสูตร
function safe_(v) {
  let t = String(v || '').slice(0, 100);
  if (/^[=+\-@]/.test(t)) t = "'" + t;
  return t;
}

/* ---------- sheet helpers ---------- */

function sheet_(name) {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(name);
  if (!sh) throw new Error('missing sheet ' + name);
  return sh;
}

function readTable_(name) {
  const values = sheet_(name).getDataRange().getValues();
  const head = values.shift().map(String);
  return values
    .filter((r) => r.some((c) => c !== ''))
    .map((r) => {
      const o = {};
      head.forEach((h, i) => (o[h] = Object.prototype.toString.call(r[i]) === '[object Date]' ? fmtDate_(r[i]) : r[i]));
      return o;
    });
}

// เพิ่มแถวใหม่ที่ "แถวแรกที่คอลัมน์ A ว่าง" และเขียนเฉพาะคอลัมน์ข้อมูล
// (ไม่แตะคอลัมน์สูตรที่เจ้าของงานเพิ่มไว้ท้ายตาราง เช่น ลิงก์เปิดสลิป/รูป)
function appendRow_(name, obj) {
  const sh = sheet_(name);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  let lastIdx = -1;
  head.forEach((h, i) => { if (obj[h] !== undefined) lastIdx = i; });
  const width = lastIdx + 1;
  const rows = Math.max(sh.getLastRow(), 1);
  const colA = sh.getRange(1, 1, rows, 1).getValues();
  let row = rows + 1;
  for (let r = 1; r < colA.length; r++) {
    if (colA[r][0] === '') { row = r + 1; break; }
  }
  sh.getRange(row, 1, 1, width).setValues([head.slice(0, width).map((h) => (obj[h] === undefined ? '' : obj[h]))]);
}

// appendRow ของ Apps Script ต่อท้ายแบบไม่ชนกัน จึงเรียกนอก lock ได้
function audit_(userId, action, result) {
  try {
    let t = String(result === undefined || result === null ? '' : result).slice(0, 500);
    if (/^[=+\-@]/.test(t)) t = "'" + t;
    sheet_('audit_log').appendRow([now_(), String(userId), String(action), t]);
  } catch (e) {}
}

/* ---------- misc ---------- */

function now_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
}

// ชีตแปลงข้อความเวลา (now_) เป็นค่าวันที่ตอนบันทึก → อ่านกลับมาเป็น Date ต้องแปลงเป็นข้อความก่อนส่งให้หน้าเว็บ
// (ไม่งั้นแขกจะเห็น "Thu Dec 17 2026 03:00:00 GMT+0700 ...")
function fmtDate_(d) {
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd HH:mm');
}

// จำกัดจำนวนครั้งต่อผู้ใช้ ภายใน sec วินาที
function rateLimit_(userId, name, max, sec) {
  const cache = CacheService.getScriptCache();
  const key = ck_('rl:' + name + ':' + userId);
  const n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), sec);
  return n <= max;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}


/* ---------- ล้างแคชทั้งระบบ (ไม่ต้องให้แขก block / unblock) ---------- */
// แคชฝั่งเซิร์ฟเวอร์ (รายชื่อ 'dir', ใครผูกกับแขกคนไหน 'lnk:', ตัวนับ rate limit 'rl:') ใส่เลขเวอร์ชันนำหน้าชื่อ key
// เปลี่ยนเลขเวอร์ชัน = key เก่าทั้งหมดไม่ถูกอ่านอีก (CacheService ไม่มีคำสั่งล้างทั้งหมด จึงใช้วิธีนี้)
// หน้าเว็บได้เลขนี้ไปกับ init ถ้าไม่ตรงกับที่จำไว้ในเครื่อง จะล้างข้อมูลในเครื่องแล้วโหลดใหม่เอง
// วิธีใช้: รัน resetAllCaches หรือ resetTestRegistrations จาก editor
//         หรือเพิ่มแถวในแท็บ admin_tasks: action = reset_cache / reset_registrations, status = pending (ทำให้ภายใน 5 นาที)
// แคชผลตรวจ token ('tok:') ไม่ต้องล้าง เพราะเป็นแค่การยืนยันว่าใครเป็นใคร
let CACHE_VER_ = '';
function cacheVer_() {
  if (CACHE_VER_) return CACHE_VER_;
  const cache = CacheService.getScriptCache();
  let v = cache.get('cver');
  if (!v) {
    v = props_().getProperty('CACHE_VER') || '1';
    cache.put('cver', v, 21600);
  }
  CACHE_VER_ = v;
  return v;
}

function ck_(key) {
  return 'v' + cacheVer_() + ':' + key;
}

// ล้างแคชทั้งหมด (ข้อมูลในชีตไม่เปลี่ยน) แขกทุกคนจะได้ข้อมูลล่าสุดตอนเปิดหน้าครั้งถัดไป
function resetAllCaches() {
  const p = props_();
  const v = String(Number(p.getProperty('CACHE_VER') || '1') + 1);
  p.setProperty('CACHE_VER', v);
  CacheService.getScriptCache().put('cver', v, 21600);
  CACHE_VER_ = v;
  try { directory_(); } catch (e) {} // อุ่นรายชื่อเข้าแคชใหม่เลย แขกคนแรกไม่ต้องรอ
  audit_('-', 'reset_cache', 'v' + v);
  Logger.log('ล้างแคชแล้ว CACHE_VER = ' + v);
  return v;
}

// ยกเลิกการลงทะเบียนทุกคน (line_links ที่ active → revoked) แล้วล้างแคช
// ไม่ลบแถว ไม่แตะ wishes / gifts / uploads / guests ถ้ากดผิดแก้ status กลับเป็น active ได้
function resetTestRegistrations() {
  const n = withLock_(() => {
    const sh = sheet_('line_links');
    const last = sh.getLastRow();
    if (last < 2) return 0;
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const iStatus = head.indexOf('status');
    if (iStatus < 0) throw new Error('line_links ไม่มีคอลัมน์ status');
    const rg = sh.getRange(2, iStatus + 1, last - 1, 1);
    let c = 0;
    const vals = rg.getValues().map((r) => {
      if (r[0] === 'active') { c++; return ['revoked']; }
      return [r[0]];
    });
    rg.setValues(vals);
    return c;
  });
  if (typeof n !== 'number') throw new Error('ระบบไม่ว่าง ลองใหม่อีกครั้ง');
  const v = resetAllCaches();
  audit_('-', 'reset_registrations', n + ' link');
  Logger.log('ยกเลิกการลงทะเบียน ' + n + ' รายการ และล้างแคชแล้ว (v' + v + ')');
  return n;
}

/* ---------- ทำให้เร็ว: อุ่นเครื่อง ---------- */

// ถูกเรียกโดย trigger ทุก 5 นาที: ทำให้เซิร์ฟเวอร์ไม่ "หลับ" และรายชื่ออยู่ในแคชเสมอ
// แขกที่เปิดหน้าจึงไม่ต้องรอโหลดชีต
function warm_() {
  try {
    flushLogQueue_();
  } catch (e) {}
  const cache = CacheService.getScriptCache();
  const list = readGuests_().map(compact_);
  try {
    cache.put(ck_('dir'), JSON.stringify(list), DIRECTORY_CACHE_SEC);
  } catch (e) {}
  try {
    takenIds_(true); // ทีมงานแก้ status ใน line_links เอง → ชื่อกลับมาในหน้าลงทะเบียนภายใน ~5 นาที
  } catch (e) {}
  try {
    readMenu_(true); // รีเฟรชเมนูในแคช (แก้แท็บ menu แล้วการ์ดอัปเดตภายใน ~5 นาที)
  } catch (e) {}
  try {
    runAdminTasks_();
  } catch (e) {}
}

/* ---------- งานดูแลไฟล์ใน Drive ผ่านแท็บ admin_tasks ---------- */
// ไฟล์และโฟลเดอร์ที่ Apps Script สร้าง (สลิป รูปแขก ฯลฯ) ตัวเชื่อม Drive ภายนอกแก้หรือลบไม่ได้
// จึงให้เขียนงานลงแท็บ admin_tasks แล้ว warm_ (ทุก 5 นาที) จะทำให้ด้วยสิทธิ์ของเจ้าของ
// action: trash = ย้ายไปถังขยะ (กู้คืนได้ 30 วัน, โฟลเดอร์ต้องว่างเท่านั้น) / move_backup = ย้ายไปไว้ใน 99_backup
// ทำได้เฉพาะไฟล์ในโฟลเดอร์โปรเจกต์ และห้ามแตะโฟลเดอร์/ไฟล์หลักของระบบ
const ROOT_FOLDER_ID = '1-SvchpKI0CnkoEUlp7LIdlWaSd9nEYXi'; // โฟลเดอร์โปรเจกต์งานแต่ง
const BACKUP_FOLDER_ID = '1JEtwuPBQ80onKQRbO9kQNpn_sex_2JA0'; // 99_backup
const PROTECTED_IDS = {
  '1-SvchpKI0CnkoEUlp7LIdlWaSd9nEYXi': 1, // โฟลเดอร์โปรเจกต์
  '1cNjerwkRbnqqcY1N0jGygwTrQBA2xAsr': 1, // 00_database
  '1zNOMaxFvVV7nXXJr7mzEdKTBZvCk1Hkq': 1, // 01_assets
  '1zFa3FefR0XhaXySlLqqIXdUkLZ_O4Rci': 1, // 02_photographer
  '14Ob76RhFV_IDDHNtkxOCXsqQYCRfcTMZ': 1, // 03_guest_photos
  '1a7PUwGbZYp9rWg2EtnO-8YLXyrTvIDxW': 1, // 04_slips
  '1JEtwuPBQ80onKQRbO9kQNpn_sex_2JA0': 1, // 99_backup
  '1PWnqNpXjSZ4lx76TVyxUwTmtnuRRw-Y55t_9nHCkr2E': 1, // wedding_db
  '1-K4EifGFWXsUkabWNNatMMYCtOV4ZS-JbAmNRLEGXmQ': 1, // wedding_activity
};

function runAdminTasks_() {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName('admin_tasks');
  if (!sh) return 0;
  const values = sh.getDataRange().getValues();
  const head = values[0].map(String);
  const iA = head.indexOf('action'), iF = head.indexOf('file_id'), iS = head.indexOf('status');
  const iR = head.indexOf('result'), iT = head.indexOf('done_at');
  if (iA < 0 || iF < 0 || iS < 0 || iR < 0 || iT < 0) return 0;
  let n = 0;
  for (let r = 1; r < values.length && n < 20; r++) {
    if (String(values[r][iS]).trim() !== 'pending') continue;
    let status = 'done', result;
    try {
      result = doAdminTask_(String(values[r][iA]).trim(), String(values[r][iF]).trim());
    } catch (e) {
      status = 'error';
      result = String((e && e.message) || e).slice(0, 200);
    }
    sh.getRange(r + 1, iS + 1).setValue(status);
    sh.getRange(r + 1, iR + 1).setValue(result);
    sh.getRange(r + 1, iT + 1).setValue(now_());
    audit_('-', 'admin_task', status + ' ' + values[r][iA] + ' ' + values[r][iF]);
    n++;
  }
  return n;
}

function doAdminTask_(action, id) {
  // richmenu = สร้าง Rich Menu ใหม่ตามลิงก์ใน LIFF_PAGE (ไม่ต้องใส่ file_id)
  if (action === 'richmenu') {
    setupRichMenus();
    return 'สร้าง Rich Menu ใหม่แล้ว: ' + props_().getProperty('RICHMENU_MAIN');
  }
  // reset_cache = ล้างแคชทั้งระบบ / reset_registrations = ยกเลิกการลงทะเบียนทุกคน + ล้างแคช (ไม่ต้องใส่ file_id)
  if (action === 'reset_cache') return 'ล้างแคชแล้ว เวอร์ชัน ' + resetAllCaches();
  if (action === 'reset_registrations') return 'ยกเลิกการลงทะเบียน ' + resetTestRegistrations() + ' รายการ และล้างแคชแล้ว';
  if (!id) throw new Error('ไม่มี file_id');
  if (PROTECTED_IDS[id]) throw new Error('เป็นไฟล์/โฟลเดอร์หลักของระบบ ห้ามแตะ');
  let item, isFolder = false;
  try {
    item = DriveApp.getFileById(id);
    if (item.getMimeType() === MimeType.FOLDER) { item = DriveApp.getFolderById(id); isFolder = true; }
  } catch (e) {
    item = DriveApp.getFolderById(id);
    isFolder = true;
  }
  if (!insideProject_(item)) throw new Error('ไม่ได้อยู่ในโฟลเดอร์โปรเจกต์งานแต่ง');
  const name = item.getName();
  if (action === 'trash') {
    if (isFolder && (item.getFiles().hasNext() || item.getFolders().hasNext())) throw new Error('โฟลเดอร์ไม่ว่าง ลบไม่ได้');
    item.setTrashed(true);
    return 'ย้ายไปถังขยะแล้ว: ' + name;
  }
  if (action === 'move_backup') {
    item.moveTo(DriveApp.getFolderById(BACKUP_FOLDER_ID));
    return 'ย้ายไป 99_backup แล้ว: ' + name;
  }
  throw new Error('ไม่รู้จัก action: ' + action);
}

// อยู่ใต้โฟลเดอร์โปรเจกต์ไหม (ไล่ขึ้นไปไม่เกิน 6 ชั้น)
function insideProject_(item) {
  let level = [item];
  for (let d = 0; d < 6 && level.length; d++) {
    const next = [];
    for (let i = 0; i < level.length; i++) {
      const it = level[i].getParents();
      while (it.hasNext()) {
        const p = it.next();
        if (p.getId() === ROOT_FOLDER_ID) return true;
        next.push(p);
      }
    }
    level = next;
  }
  return false;
}

// รันครั้งเดียวจากตัวแก้ไข Apps Script เพื่อสร้าง trigger (รันซ้ำได้ ไม่สร้างซ้อน)
function installWarmTrigger() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'warm_') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('warm_').timeBased().everyMinutes(5).create();
  warm_();
  Logger.log('OK warm trigger installed');
}

// ลบ trigger หลังงานแต่งเสร็จ
function removeWarmTrigger() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'warm_') ScriptApp.deleteTrigger(t);
  });
}
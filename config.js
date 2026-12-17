/* ค่ากลางของทุกหน้า (โหลดเป็นสคริปต์แรกใน <head>)
   - API_URL ของ Apps Script, LIFF ID ของแต่ละหน้า
   - WL.post(): เรียก API พร้อมลองใหม่อัตโนมัติเมื่อเซิร์ฟเวอร์ตอบ busy (คนใช้พร้อมกันเยอะ)
   - WL.go(): ไปหน้าอื่น (ถ้าตั้ง LIFF แยกหน้าไว้ จะเปิดผ่าน liff.line.me ของหน้านั้น)
   ใส่ data-api ที่แท็กสคริปต์ ถ้าหน้านั้นเรียก API (จะเตรียมการเชื่อมต่อไว้ล่วงหน้าให้) */
(function () {
  var WL = (window.WL = {});
  WL.API_URL = 'https://script.google.com/macros/s/AKfycbyihZyWcZLBP_5KdRpL8wYXEgQaDzC27GWpaPQVZNJZ3PA-dTkdlg6E869aOTpodiBt/exec';
  WL.LIFF_DEFAULT = '2013217105-DXIidXlj';

  // LIFF แยกหน้า: สร้าง LIFF app ใน LINE Developers หน้าละ 1 ตัว (Endpoint URL = หน้านั้นตรงๆ) แล้วใส่ LIFF ID ที่นี่
  // ว่างไว้ = ใช้ LIFF ตัวหลักแบบเดิม (เปิดหน้าผ่าน index.html 2 รอบ) / ต้องตรงกับ LIFF_PAGE ใน apps-script/code.gs
  // LIFF แยกหน้า (สร้าง 17 ธ.ค. 2569): info / map ว่างไว้ เพราะปุ่มใน Rich Menu ตอบเป็นการ์ด Flex แทนหน้า LIFF
  WL.LIFF = { seat: '2013217105-RcZ20wO3', info: '', photo: '2013217105-ONAZZRmW', wish: '2013217105-tuDQNGNs', gift: '2013217105-Klormx6p', map: '' };

  WL.liffId = function (page) {
    return WL.LIFF[page] || WL.LIFF_DEFAULT;
  };

  // ---------- ไปหน้าอื่น + ส่งต่อ "หน้าที่ต้องกลับไปหลังลงทะเบียน" ----------
  var NEXT_KEY = 'wl_next';
  WL.go = function (page, next) {
    var id = WL.LIFF[page];
    if (id) {
      try {
        if (next) localStorage.setItem(NEXT_KEY, JSON.stringify({ p: next, t: Date.now() }));
      } catch (e) {}
      location.href = 'https://liff.line.me/' + id; // เปลี่ยน LIFF app ในหน้าต่างเดิม (LIFF-to-LIFF)
    } else {
      location.replace('/wedding-liff/' + page + '/' + (next ? '?next=' + encodeURIComponent(next) : ''));
    }
  };
  // ใช้ในหน้า seat: อ่านหน้าที่ต้องกลับไป (จาก ?next= หรือที่จำไว้ไม่เกิน 10 นาที) แล้วลบทิ้ง
  WL.takeNext = function () {
    var q = '';
    try {
      q = new URLSearchParams(location.search).get('next') || '';
    } catch (e) {}
    try {
      var c = JSON.parse(localStorage.getItem(NEXT_KEY) || 'null');
      localStorage.removeItem(NEXT_KEY);
      if (!q && c && Date.now() - c.t < 600000) q = c.p;
    } catch (e) {}
    return q;
  };
  // หน้านี้เป็นรอบแรกของการเปิดผ่าน LIFF ที่มี path/query (LIFF จะพาไปหน้าจริงเองหลัง liff.init)
  WL.isLiffPrimary = function () {
    try {
      return new URLSearchParams(location.search).has('liff.state');
    } catch (e) {
      return false;
    }
  };

  // ---------- ข้อมูลที่จำไว้ในเครื่อง (รายชื่อ + ฉัน) ใช้ร่วมกันทุกหน้า ----------
  // ver = เลขเวอร์ชันแคชที่มากับ init ถ้าไม่ตรงกับที่จำไว้ แปลว่าเจ้าของงานสั่งล้างแคช → ล้างข้อมูลเก่าในเครื่องทิ้งก่อน
  var CK = 'wl_cache_v1';
  WL.loadCache = function () {
    try {
      return JSON.parse(localStorage.getItem(CK) || 'null');
    } catch (e) {
      return null;
    }
  };
  WL.clearLocal = function () {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('wl_') === 0) localStorage.removeItem(k);
      });
    } catch (e) {}
  };
  // patch = { me, list?, ver? } (ไม่ใส่ list/ver = คงค่าเดิมไว้)
  WL.saveCache = function (patch) {
    try {
      var c = WL.loadCache() || {};
      if (patch.ver && c.ver !== patch.ver) {
        WL.clearLocal();
        c = {};
      }
      if (patch.ver) c.ver = patch.ver;
      if ('me' in patch) c.me = patch.me || null;
      if (patch.list) c.list = patch.list;
      localStorage.setItem(CK, JSON.stringify(c));
    } catch (e) {}
  };

  // ---------- เรียก API ----------
  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }
  // opt.retryNet = ลองใหม่ 1 ครั้งถ้าเน็ตหลุด (ใช้เฉพาะคำขอที่ส่งซ้ำได้ไม่เกิดข้อมูลซ้ำ)
  // error 'busy' = เซิร์ฟเวอร์ยังไม่ได้บันทึกอะไร จึงลองใหม่ได้เสมอ (สูงสุด 2 ครั้ง)
  WL.post = async function (payload, opt) {
    opt = opt || {};
    var netTries = 0;
    for (var i = 0; i < 3; i++) {
      var j;
      try {
        var res = await fetch(WL.API_URL, {
          method: 'POST',
          keepalive: !!opt.keepalive,
          headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // text/plain เพื่อไม่ให้เกิด CORS preflight
          body: JSON.stringify(payload),
        });
        j = await res.json();
      } catch (e) {
        if (opt.retryNet && netTries++ < 1) { await sleep(1200); continue; }
        throw e;
      }
      if (j && j.error === 'busy' && i < 2) {
        if (opt.onBusy) try { opt.onBusy(i + 1); } catch (e) {}
        await sleep(1500 + Math.random() * 1500);
        continue;
      }
      return j;
    }
    return j;
  };
  WL.BUSY_TEXT = 'ตอนนี้มีแขกใช้งานพร้อมกันเยอะ รอสักครู่แล้วลองใหม่อีกครั้ง';

  // ---------- เตรียมการเชื่อมต่อไป Apps Script ล่วงหน้า (ลดเวลาเรียก API ครั้งแรก) ----------
  var me = document.currentScript;
  if (me && me.hasAttribute('data-api')) {
    ['https://script.google.com', 'https://script.googleusercontent.com'].forEach(function (h) {
      var l = document.createElement('link');
      l.rel = 'preconnect';
      l.href = h;
      l.crossOrigin = '';
      document.head.appendChild(l);
    });
  }
})();

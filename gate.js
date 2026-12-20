/* ด่านตรวจตัวตน: ใช้ในหน้าที่ต้องรู้ว่าแขกคือใคร (info, wish, photo, gift)
   ถ้ายังไม่ลงทะเบียน จะพาไปหน้าลงทะเบียนก่อน แล้วเด้งกลับมาหน้านี้เอง
   ระหว่างรอตรวจ (ครั้งแรกบนเครื่องนี้) จะแสดง "กำลังโหลด…" แทนหน้าว่าง
   ใช้: <script src="/wedding-liff/config.js" data-api></script>
        <script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script>
        <script src="/wedding-liff/gate.js" data-page="gift"></script> */
(function () {
  var WL = window.WL;
  var script = document.currentScript;
  var PAGE = (script && script.getAttribute('data-page')) || '';
  var LIFF_ID = WL.liffId(PAGE);

  /* ---------- ข้อความระหว่างโหลด ---------- */
  var loader = null;
  function showLoader(text) {
    if (!loader) {
      var st = document.createElement('style');
      st.textContent =
        '#wl-loader{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;' +
        'background:radial-gradient(120% 55% at 0% 0%,#fff 0%,rgba(255,255,255,0) 60%),linear-gradient(180deg,#fcfaf6,#f6f0e6);color:#75695d;font:16px -apple-system,"Sukhumvit Set","Noto Sans Thai",sans-serif;z-index:9000;text-align:center;padding:24px}' +
        '#wl-loader b{font:italic 500 30px "WL Display","Cormorant Garamond",Georgia,serif;color:#2b2622;letter-spacing:.01em}' +
        '#wl-loader i{width:30px;height:30px;border-radius:50%;border:2px solid #efe7d8;border-top-color:#b89a66;animation:wlspin .9s linear infinite}' +
        '#wl-loader small{font-size:13px;opacity:.8}@keyframes wlspin{to{transform:rotate(360deg)}}';
      document.head.appendChild(st);
      loader = document.createElement('div');
      loader.id = 'wl-loader';
      loader.innerHTML = '<b>Vi &amp; Mix</b><i></i><div id="wl-loader-t"></div><small>ครั้งแรกอาจใช้เวลาสักครู่</small>';
      document.body.appendChild(loader);
    }
    document.getElementById('wl-loader-t').textContent = text || 'กำลังโหลด…';
  }
  function hideLoader() {
    if (loader) { loader.remove(); loader = null; }
  }

  var toRegister = function () {
    if (document.body) showLoader('กำลังพาไปหน้าลงทะเบียน…');
    WL.go('seat', PAGE);
  };

  // ทางสำรอง: ถ้าเครื่องยังจำ config.js ตัวเก่าไว้ (ไม่มี WL.loadCache / saveCache) ก็ยังทำงานได้ ไม่ค้าง
  function cachedMe() {
    try {
      var c = WL.loadCache ? WL.loadCache() : JSON.parse(localStorage.getItem('wl_cache_v1') || 'null');
      return c && c.me ? c.me : null;
    } catch (e) {
      return null;
    }
  }
  function saveMe(r) {
    try {
      if (WL.saveCache) { WL.saveCache({ list: r.list, me: r.me, ver: r.ver }); return; }
      var c = JSON.parse(localStorage.getItem('wl_cache_v1') || 'null') || {};
      c.me = r.me || null;
      if (r.list) c.list = r.list;
      localStorage.setItem('wl_cache_v1', JSON.stringify(c));
    } catch (e) {}
  }

  var resolveLiff;
  window.liffReady = new Promise(function (r) { resolveLiff = r; }); // พร้อมเรียก liff.getIDToken() แล้ว
  var resolveReady;
  window.gateReady = new Promise(function (r) { resolveReady = r; });
  var passed = false;
  // แถบ "ลงทะเบียนเรียบร้อย ✓ โต๊ะของคุณ …" (หน้า seat ทิ้งไว้ให้ เมื่อส่งบัตรที่นั่งเข้าแชทไม่สำเร็จ) แสดงครั้งเดียว
  function seatNotice() {
    var n = null;
    try {
      n = JSON.parse(localStorage.getItem('wl_seat_notice') || 'null');
      localStorage.removeItem('wl_seat_notice');
    } catch (e) {}
    if (!n || !n.t || Date.now() - n.at > 600000) return;
    var show = function () {
      var st = document.createElement('style');
      st.textContent =
        '#wl-seat{max-width:480px;margin:0 auto 4px;padding:0 16px}' +
        '#wl-seat div{position:relative;background:linear-gradient(165deg,#fff,#faf5ec);border:1px solid #e6dcc8;border-radius:16px;padding:12px 44px 12px 14px;color:#2b2622;box-shadow:inset 0 1px 0 #fff,0 10px 24px -18px rgba(90,64,28,.35);' +
        'font:15px -apple-system,"Sukhumvit Set","Noto Sans Thai",sans-serif;line-height:1.5}' +
        '#wl-seat b{color:#86693a;font-size:18px}#wl-seat small{display:block;color:#75695d;font-size:13px;margin-top:2px}' +
        '#wl-seat button{position:absolute;top:6px;right:6px;width:32px;height:32px;border:0;background:transparent;color:#75695d;font-size:20px;margin:0;padding:0;box-shadow:none}';
      document.head.appendChild(st);
      var box = document.createElement('section');
      box.id = 'wl-seat';
      var card = document.createElement('div');
      var line = document.createElement('div');
      line.style.cssText = 'all:unset;display:block';
      line.appendChild(document.createTextNode('ลงทะเบียนเรียบร้อย ✓ '));
      var b = document.createElement('b');
      b.textContent = n.t;
      line.appendChild(b);
      var sm = document.createElement('small');
      sm.textContent = 'ดูอีกครั้งได้ที่ปุ่ม "โต๊ะของฉัน" ในเมนูด้านล่าง';
      var x = document.createElement('button');
      x.type = 'button';
      x.setAttribute('aria-label', 'ปิด');
      x.textContent = '×';
      x.addEventListener('click', function () { box.remove(); });
      card.appendChild(line);
      card.appendChild(sm);
      card.appendChild(x);
      box.appendChild(card);
      var main = document.getElementById('content') || document.querySelector('main');
      if (main && main.parentNode) main.parentNode.insertBefore(box, main); else document.body.insertBefore(box, document.body.firstChild);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }

  function pass(me) {
    if (passed) return;
    passed = true;
    window.GATE_ME = me;
    hideLoader();
    seatNotice();
    resolveReady(me);
    document.dispatchEvent(new CustomEvent('gate-ok', { detail: me }));
  }

  // มีข้อมูลในเครื่องว่าลงทะเบียนแล้ว -> ผ่านทันที (ไม่ต้องแสดงตัวโหลด) แล้วค่อยตรวจกับเซิร์ฟเวอร์เบื้องหลัง
  var cm = cachedMe();
  if (cm) pass(cm);
  else document.addEventListener('DOMContentLoaded', function () { if (!passed) showLoader('กำลังโหลด…'); });

  (async function () {
    try {
      await liff.init({ liffId: LIFF_ID });
      if (WL.isLiffPrimary()) return; // LIFF กำลังพาไปหน้าจริง
      if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return; }
      resolveLiff();
      // lite = ขอแค่ข้อมูลของฉัน (หน้านี้ไม่ใช้รายชื่อแขกทั้งหมด ~28 KB)
      var r = await WL.post({ action: 'init', lite: true, idToken: liff.getIDToken() }, { retryNet: true });
      if (!r || !r.ok) {
        if (r && r.error === 'auth') { liff.logout(); liff.login({ redirectUri: location.href }); return; }
        if (!passed) showLoader(r && r.error === 'busy' ? WL.BUSY_TEXT : 'เปิดหน้านี้ไม่สำเร็จ ลองปิดแล้วเปิดใหม่อีกครั้ง');
        return;
      }
      saveMe(r);
      if (!r.me) { toRegister(); return; }
      pass(r.me);
    } catch (e) {
      // เน็ตมีปัญหา: ถ้ามีข้อมูลในเครื่องก็ให้ใช้ต่อได้ ไม่งั้นพาไปลงทะเบียน
      if (!passed) toRegister();
    }
  })();
})();

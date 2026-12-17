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
        'background:#fdfbf7;color:#8c8173;font:16px -apple-system,"Sukhumvit Set","Noto Sans Thai",sans-serif;z-index:9000;text-align:center;padding:24px}' +
        '#wl-loader i{width:34px;height:34px;border-radius:50%;border:3px solid #eee4d2;border-top-color:#b8924a;animation:wlspin .8s linear infinite}' +
        '#wl-loader small{font-size:13px;opacity:.8}@keyframes wlspin{to{transform:rotate(360deg)}}';
      document.head.appendChild(st);
      loader = document.createElement('div');
      loader.id = 'wl-loader';
      loader.innerHTML = '<i></i><div id="wl-loader-t"></div><small>ครั้งแรกอาจใช้เวลาสักครู่</small>';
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
  function pass(me) {
    if (passed) return;
    passed = true;
    window.GATE_ME = me;
    hideLoader();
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

/* ด่านตรวจตัวตน: ใช้ในหน้าที่ต้องรู้ว่าแขกคือใคร (wish, photo, gift)
   ถ้ายังไม่ลงทะเบียน จะพาไปหน้าลงทะเบียนก่อน แล้วเด้งกลับมาหน้านี้เอง
   ใช้: <script src="/wedding-liff/gate.js" data-page="gift"></script> (ต้องโหลด LIFF SDK ก่อน) */
(function () {
  var LIFF_ID = '2013217105-DXIidXlj';
  var API_URL = 'https://script.google.com/macros/s/AKfycbyihZyWcZLBP_5KdRpL8wYXEgQaDzC27GWpaPQVZNJZ3PA-dTkdlg6E869aOTpodiBt/exec';
  var CK = 'wl_cache_v1';
  var script = document.currentScript;
  var PAGE = (script && script.getAttribute('data-page')) || '';
  var toRegister = function () { location.replace('/wedding-liff/seat/?next=' + encodeURIComponent(PAGE)); };

  function cachedMe() {
    try { var c = JSON.parse(localStorage.getItem(CK) || 'null'); return c && c.me ? c.me : null; } catch (e) { return null; }
  }
  function saveMe(list, me) {
    try {
      var c = JSON.parse(localStorage.getItem(CK) || 'null') || {};
      c.me = me || null;
      if (list) c.list = list;
      localStorage.setItem(CK, JSON.stringify(c));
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
    resolveReady(me);
    document.dispatchEvent(new CustomEvent('gate-ok', { detail: me }));
  }

  (async function () {
    // มีข้อมูลในเครื่องว่าลงทะเบียนแล้ว -> ผ่านทันที แล้วค่อยตรวจกับเซิร์ฟเวอร์เบื้องหลัง
    var cm = cachedMe();
    if (cm) pass(cm);
    try {
      await liff.init({ liffId: LIFF_ID });
      if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return; }
      resolveLiff();
      var res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'init', idToken: liff.getIDToken() }),
      });
      var r = await res.json();
      if (!r.ok) {
        if (r.error === 'auth') { liff.logout(); liff.login({ redirectUri: location.href }); }
        return;
      }
      saveMe(r.list, r.me);
      if (!r.me) { toRegister(); return; }
      pass(r.me);
    } catch (e) {
      // เน็ตมีปัญหา: ถ้ามีข้อมูลในเครื่องก็ให้ใช้ต่อได้ ไม่งั้นพาไปลงทะเบียน
      if (!passed) toRegister();
    }
  })();
})();

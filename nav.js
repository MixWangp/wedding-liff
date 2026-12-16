/* แถบบนสุดของทุกหน้า: ซ้าย "‹ กลับ" ขวา "✕ ปิด"
   หน้าไหนมีหลายขั้นตอน ให้กำหนด window.NAV_BACK = function () { ...; return true; } (คืน true = จัดการย้อนเองแล้ว)
   ถ้าไม่กำหนด/คืนค่าอื่น ปุ่มกลับจะทำงานเหมือนปุ่มปิด */
(function () {
  var st = document.createElement('style');
  st.textContent =
    '#navbar{position:fixed;top:0;left:0;right:0;height:52px;z-index:9999;display:flex;align-items:center;justify-content:space-between;padding:0 8px;background:rgba(250,246,241,.96);border-bottom:1px solid #eadfd3;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}' +
    '#navbar button{font:inherit;font-size:16px;font-weight:700;border:0;border-radius:12px;min-height:44px;min-width:44px;padding:0 16px;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#navbar .nb-back{background:transparent;color:#8a6a4d}' +
    '#navbar .nb-close{background:#b08968;color:#fff}' +
    '#navbar button:active{opacity:.7}' +
    'body{padding-top:52px!important}';
  document.head.appendChild(st);

  function closeIt() {
    try {
      if (window.liff && liff.isInClient && liff.isInClient()) { liff.closeWindow(); return; }
    } catch (e) {}
    if (history.length > 1) { history.back(); return; }
    window.close();
  }
  var bar = document.createElement('div');
  bar.id = 'navbar';
  var b = document.createElement('button');
  b.className = 'nb-back'; b.type = 'button'; b.textContent = '‹ กลับ';
  b.addEventListener('click', function () {
    try { if (typeof window.NAV_BACK === 'function' && window.NAV_BACK() === true) return; } catch (e) {}
    closeIt();
  });
  var c = document.createElement('button');
  c.className = 'nb-close'; c.type = 'button'; c.textContent = '✕ ปิด';
  c.addEventListener('click', closeIt);
  bar.appendChild(b); bar.appendChild(c);
  document.body.insertBefore(bar, document.body.firstChild);
})();

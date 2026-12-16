/* ปุ่ม "‹ กลับ" ลอยมุมซ้ายบนของทุกหน้า (ไม่มีปุ่มปิด ใช้ X ของไลน์ที่มุมขวาบนแทน)
   หน้าไหนมีหลายขั้นตอน ให้กำหนด window.NAV_BACK = function () { ...; return true; } (คืน true = จัดการย้อนเองแล้ว)
   ถ้าไม่กำหนด/คืนค่าอื่น จะปิดหน้ากลับไปแชตไลน์ (ถ้าเปิดนอกไลน์จะย้อนหน้าเดิม) */
(function () {
  var st = document.createElement('style');
  st.textContent =
    '#navback{position:fixed;top:10px;left:10px;z-index:9999;height:38px;padding:0 16px 0 12px;display:flex;align-items:center;gap:2px;' +
    'font:inherit;font-size:15px;font-weight:700;color:#8a6a2e;background:rgba(253,251,247,.93);border:1px solid #eee4d2;border-radius:999px;' +
    'box-shadow:0 2px 10px rgba(120,90,30,.14);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#navback:active{opacity:.7}' +
    'body{padding-top:56px!important}';
  document.head.appendChild(st);

  function closeIt() {
    try {
      if (window.liff && liff.isInClient && liff.isInClient()) { liff.closeWindow(); return; }
    } catch (e) {}
    if (history.length > 1) { history.back(); return; }
    window.close();
  }
  var b = document.createElement('button');
  b.id = 'navback'; b.type = 'button'; b.setAttribute('aria-label', 'กลับ');
  b.innerHTML = '<span style="font-size:20px;line-height:1;margin-top:-2px">‹</span> กลับ';
  b.addEventListener('click', function () {
    try { if (typeof window.NAV_BACK === 'function' && window.NAV_BACK() === true) return; } catch (e) {}
    closeIt();
  });
  document.body.insertBefore(b, document.body.firstChild);
})();

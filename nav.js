/* ปุ่ม "‹ กลับ" ลอยมุมซ้ายบนของทุกหน้า (ไม่มีปุ่มปิด ใช้ X ของไลน์ที่มุมขวาบนแทน)
   หน้าไหนมีหลายขั้นตอน ให้กำหนด window.NAV_BACK = function () { ...; return true; } (คืน true = จัดการย้อนเองแล้ว)
   ถ้าไม่กำหนด/คืนค่าอื่น จะปิดหน้ากลับไปแชตไลน์ (ถ้าเปิดนอกไลน์จะย้อนหน้าเดิม) */
(function () {
  var st = document.createElement('style');
  st.textContent =
    '#navback{position:fixed;top:10px;left:10px;z-index:9999;width:auto;margin:0;height:38px;padding:0 16px 0 12px;display:flex;align-items:center;gap:2px;' +
    'font:inherit;font-size:15px;font-weight:600;color:#86693a;background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(251,247,240,.9));border:1px solid #e6dcc8;border-radius:999px;' +
    'box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(90,64,28,.06),0 8px 18px -10px rgba(90,64,28,.35);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#navback:active{transform:translateY(1px)}' +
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

/* การ์ด Flex ที่เนื้อหาตายตัว (แผนที่ / ใส่ซอง / เมนู / ต้อนรับ) — คัดลอกมาจาก apps-script/code.gs ให้หน้าตาเหมือนกันทุกอย่าง
 * ถ้าแก้ข้อความหรือหน้าตาการ์ดเหล่านี้ ให้แก้ทั้ง 2 ที่ (code.gs ใช้เป็นทางสำรองตอนชี้ webhook กลับไป Apps Script)
 * ไฟล์นี้เป็น JavaScript ธรรมดา ทดสอบเทียบกับ code.gs ได้ด้วย node worker/test/flex-same.mjs */

const LIFF_BASE = 'https://liff.line.me/2013217105-DXIidXlj'; // LIFF ID

const SITE_BASE = 'https://mixwangp.github.io/wedding-liff'; // GitHub Pages (ที่เก็บภาพ Rich Menu)

const PARTY_START = '17:00 น.'; // เวลางานเลี้ยงเริ่ม (แสดงบนการ์ดเมนู)

const LIFF_PAGE = { seat: '2013217105-RcZ20wO3', info: '', photo: '2013217105-ONAZZRmW', wish: '2013217105-tuDQNGNs', gift: '2013217105-Klormx6p', map: '' };

const BANK = { name: 'ธนาคารกสิกรไทย', accName: 'นาย ชนวิชญ์ หวังภุชเคนทร์', accNo: '6622132832', accShow: '662-2-13283-2', logo: SITE_BASE + '/gift/kbank-icon.png' };

const WEDDING = {
  couple: 'Vi & Mix',
  date: 'เสาร์ที่ 10 กรกฎาคม 2570',
  church: { start: '13:00', time: '13:00 - 14:00 น.', label: 'พิธีที่โบสถ์', name: 'อาสนวิหารอัสสัมชัญ บางรัก', lat: '13.7230874', lng: '100.5151042' },
  hotel: { start: '17:00', time: '17:00 - 22:00 น.', label: 'งานเลี้ยงฉลองมงคลสมรส', name: 'โรงแรมเดอะ โฟร์วิงส์ กรุงเทพ', lat: '13.7247581', lng: '100.5689468' },
};

const C = { ink: '#2f2a26', muted: '#8c8173', gold: '#b8924a', goldDark: '#8a6a2e', goldBg: '#fbf3e2', church: '#c9753d', churchBg: '#fbeadb', line: '#eee4d2', soft: '#f6efe2' };

// ลิงก์เปิดหน้า LIFF: ถ้าตั้ง LIFF แยกหน้าไว้ใช้ตัวนั้น (เปิดเร็วกว่า ไม่ต้องโหลด 2 รอบ) ไม่งั้นใช้ตัวหลัก + path
function liffUrl_(page) {
  return LIFF_PAGE[page] ? 'https://liff.line.me/' + LIFF_PAGE[page] : LIFF_BASE + '/' + page;
}

// ลิงก์นำทาง Google Maps (openExternalBrowser=1 ให้ไลน์เปิดนอกเบราว์เซอร์ของไลน์ → แอปแผนที่ของเครื่อง)
function mapUrl_(p) {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng + '&travelmode=driving&openExternalBrowser=1';
}

function txt_(text, opt) {
  return Object.assign({ type: 'text', text: String(text || ' ') }, opt || {});
}

function btn_(label, uri, primary) {
  return {
    type: 'button',
    style: primary ? 'primary' : 'secondary',
    color: primary ? C.gold : C.soft,
    height: 'sm',
    action: { type: 'uri', label: label, uri: uri },
  };
}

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

// Flex 1: การ์ดต้อนรับ (หลังเพิ่มเพื่อน)
// Flex 1: การ์ดต้อนรับแบบเลื่อนได้ (carousel)
// ใบแรก = การ์ดต้อนรับ + ปุ่มลงทะเบียน / เลื่อนไปทางขวา = การ์ดแผนที่ (โบสถ์ + งานเลี้ยงในใบเดียว) พร้อมปุ่มเปิด Google Maps แยกแต่ละที่
function welcomeFlex_() {
  return {
    type: 'flex',
    altText: 'ยินดีต้อนรับสู่งานแต่ง ' + WEDDING.couple + ' ' + WEDDING.date,
    contents: {
      type: 'carousel',
      contents: [welcomeBubble_(), mapsBubble_()],
    },
  };
}

function welcomeBubble_() {
  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: C.goldBg,
      paddingAll: '20px',
      contents: [
        txt_('WELCOME', { size: 'xs', weight: 'bold', color: C.gold, align: 'center' }),
        txt_(WEDDING.couple, { size: 'xxl', weight: 'bold', color: C.ink, align: 'center', margin: 'sm' }),
        txt_(WEDDING.date, { size: 'sm', color: C.muted, align: 'center', margin: 'sm' }),
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'lg',
      paddingAll: '20px',
      contents: [
        txt_('ขอบคุณที่มาร่วมเป็นส่วนหนึ่งในวันสำคัญของเรา', { size: 'sm', color: C.ink, wrap: true, align: 'center' }),
        { type: 'separator', color: C.line },
        placeRow_(WEDDING.church, C.church),
        placeRow_(WEDDING.hotel, C.gold),
        { type: 'separator', color: C.line },
        txt_('กดลงทะเบียนชื่อของคุณก่อน เพื่อดูโต๊ะ อัลบั้มรูป และส่งคำอวยพร (เมนูงานเลี้ยงและแผนที่ กดดูจากเมนูด้านล่างได้เลย)', { size: 'xs', color: C.muted, wrap: true, align: 'center' }),
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '16px',
      contents: [
        btn_('ลงทะเบียน / ดูโต๊ะ', liffUrl_('seat'), true),
      ],
    },
  };
}

// การ์ดใส่ซอง (ตอบเมื่อกดปุ่ม "ใส่ซอง" ใน Rich Menu หรือพิมพ์ "ใส่ซอง")
// แสดงเลขบัญชีตัวใหญ่ + ปุ่มคัดลอก (clipboard action) + ปุ่มแนบสลิปที่เปิดหน้า LIFF gift
// ไม่แสดง QR พร้อมเพย์ เพราะแขกสแกน QR บนจอมือถือตัวเองไม่ได้
function giftFlex_() {
  const row = (label, value, opt) => ({
    type: 'box',
    layout: 'vertical',
    contents: [txt_(label, { size: 'xs', color: C.muted }), txt_(value, Object.assign({ size: 'md', color: C.ink, weight: 'bold', wrap: true }, opt || {}))],
  });
  return {
    type: 'flex',
    altText: 'ใส่ซอง ' + WEDDING.couple + ' · ' + BANK.name + ' ' + BANK.accShow,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: C.goldBg,
        paddingAll: '20px',
        contents: [
          txt_('ใส่ซองออนไลน์', { size: 'sm', weight: 'bold', color: C.gold, align: 'center' }),
          txt_(WEDDING.couple, { size: 'xl', weight: 'bold', color: C.ink, align: 'center', margin: 'sm' }),
        ],
      },
      body: {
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
              { type: 'image', url: BANK.logo, size: '48px', aspectRatio: '1:1', aspectMode: 'fit', flex: 0, gravity: 'center' },
            ],
          },
          row('ชื่อบัญชี', BANK.accName),
          row('เลขที่บัญชี', BANK.accShow, { size: 'xxl', color: C.gold }),
          { type: 'separator', color: C.line },
          txt_('โอนเสร็จแล้ว กด "แนบสลิป / แจ้งยอด" เพื่อแจ้งบ่าวสาว (ถ้าให้เป็นเงินสดในวันงาน ไม่ต้องแจ้ง)', { size: 'xs', color: C.muted, wrap: true }),
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '16px',
        contents: [
          { type: 'button', style: 'primary', color: C.church, height: 'sm', action: { type: 'clipboard', label: 'คัดลอกเลขบัญชี', clipboardText: BANK.accNo } },
          btn_('แนบสลิป / แจ้งยอด', liffUrl_('gift'), true),
        ],
      },
    },
  };
}

// การ์ดแผนที่ใบเดียว (ตอบเมื่อกดปุ่ม "แผนที่" ใน Rich Menu หรือพิมพ์ "แผนที่")
function mapsFlex_() {
  return { type: 'flex', altText: 'แผนที่การเดินทาง งานแต่ง ' + WEDDING.couple, contents: mapsBubble_() };
}

// การ์ดแผนที่: โบสถ์และงานเลี้ยงอยู่ในใบเดียว แต่ละที่มีปุ่มนำทางด้วย Google Maps (เปิดแอปแผนที่ของเครื่อง)
function mapsBubble_() {
  const place = (p, color) => ({
    type: 'box',
    layout: 'vertical',
    spacing: 'sm',
    contents: [
      txt_(p.start + ' · ' + p.label, { size: 'sm', weight: 'bold', color: color }),
      txt_(p.name, { size: 'lg', weight: 'bold', color: C.ink, wrap: true }),
      txt_(p.time, { size: 'xs', color: C.muted }),
      Object.assign(btn_('เปิด Google Maps', mapUrl_(p), true), { color: color, margin: 'md' }),
    ],
  });
  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: C.goldBg,
      paddingAll: '20px',
      contents: [
        txt_('แผนที่การเดินทาง', { size: 'xl', weight: 'bold', color: C.ink, align: 'center' }),
        txt_(WEDDING.date, { size: 'sm', color: C.muted, align: 'center', margin: 'sm' }),
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'lg',
      paddingAll: '20px',
      contents: [place(WEDDING.church, C.church), { type: 'separator', color: C.line }, place(WEDDING.hotel, C.gold)],
    },
  };
}

// การ์ดเมนูงานเลี้ยง: เวลาเริ่มงานด้านบน + รายการอาหารเรียงเลข
function menuFlex_(menu) {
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
            backgroundColor: C.goldBg,
            justifyContent: 'center',
            contents: [txt_(String(i + 1), { size: 'xs', weight: 'bold', color: C.gold, align: 'center' })],
          },
          {
            type: 'box',
            layout: 'vertical',
            flex: 1,
            contents: [txt_(m.dish, { size: 'sm', weight: 'bold', color: C.ink, wrap: true })].concat(
              m.note ? [txt_(m.note, { size: 'xs', color: C.muted, wrap: true })] : []
            ),
          },
        ],
      }))
    : [txt_('เมนูจะประกาศเร็วๆ นี้', { size: 'sm', color: C.muted, align: 'center' })];
  return {
    type: 'flex',
    altText: 'เมนูงานเลี้ยง ' + WEDDING.couple + ' · งานเลี้ยงเริ่ม ' + PARTY_START,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: C.goldBg,
        paddingAll: '20px',
        contents: [
          txt_('งานเลี้ยงเริ่ม ' + PARTY_START, { size: 'md', weight: 'bold', color: C.gold, align: 'center' }),
          txt_('เมนูงานเลี้ยง', { size: 'xl', weight: 'bold', color: C.ink, align: 'center', margin: 'sm' }),
        ],
      },
      body: { type: 'box', layout: 'vertical', spacing: 'md', paddingAll: '20px', contents: items },
    },
  };
}

export { welcomeFlex_ as welcomeFlex, mapsFlex_ as mapsFlex, giftFlex_ as giftFlex, menuFlex_ as menuFlex, liffUrl_ as liffUrl };

// ปุ่มลอย (Quick Reply) ติดไปกับทุกการ์ดที่ตอบ (ต้องตรงกับ QUICK_REPLY ใน apps-script/code.gs — test/flex-same.mjs ตรวจให้)
// โต๊ะของฉัน = ข้อความ → Apps Script ตอบบัตรที่นั่ง / เมนูงานเลี้ยง, แผนที่ = postback → Worker ตอบเอง
export const QUICK_REPLY = {
  items: [
    { type: "action", action: { type: "message", label: "โต๊ะของฉัน", text: "โต๊ะของฉัน" } },
    { type: "action", action: { type: "postback", label: "เมนูงานเลี้ยง", data: "action=info&src=qr", displayText: "เมนูงานเลี้ยง" } },
    { type: "action", action: { type: "postback", label: "แผนที่", data: "action=map&src=qr", displayText: "แผนที่" } },
  ],
};


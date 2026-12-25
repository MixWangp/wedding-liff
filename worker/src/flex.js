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

// ลิงก์เปิดหน้า LIFF: ถ้าตั้ง LIFF แยกหน้าไว้ใช้ตัวนั้น (เปิดเร็วกว่า ไม่ต้องโหลด 2 รอบ) ไม่งั้นใช้ตัวหลัก + path
function liffUrl_(page) {
  return LIFF_PAGE[page] ? 'https://liff.line.me/' + LIFF_PAGE[page] : LIFF_BASE + '/' + page;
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

// เมนู: Worker ได้รายการอาหารจาก KV (Apps Script อ่านจากชีตเอง)
function menuFlex_(menu) {
  return menuCard_(menu);
}

export { welcomeFlex_ as welcomeFlex, mapsFlex_ as mapsFlex, giftFlex_ as giftFlex, menuFlex_ as menuFlex, liffUrl_ as liffUrl };

// ปุ่มลอย (Quick Reply) ติดไปกับทุกการ์ดที่ตอบ (ต้องตรงกับ QUICK_REPLY ใน apps-script/code.gs — test/flex-same.mjs ตรวจให้)
// โต๊ะของฉัน = ข้อความ → Apps Script ตอบบัตรที่นั่ง / เมนูงานเลี้ยง, แผนที่ = postback → Worker ตอบเอง
// ไอคอนเส้นบางสีทองบนวงกลมงาช้าง (เก้าอี้ / โดมอาหาร / หมุดแผนที่) สร้างด้วย tools/icons/make_qr_icons.py
const QR_ICON = SITE_BASE + "/flex/qr/";
export const QUICK_REPLY = {
  items: [
    { type: "action", imageUrl: QR_ICON + "table.png?v=1", action: { type: "message", label: "โต๊ะของฉัน", text: "โต๊ะของฉัน" } },
    { type: "action", imageUrl: QR_ICON + "menu.png?v=1", action: { type: "postback", label: "เมนูงานเลี้ยง", data: "action=info&src=qr", displayText: "เมนูงานเลี้ยง" } },
    { type: "action", imageUrl: QR_ICON + "map.png?v=1", action: { type: "postback", label: "แผนที่", data: "action=map&src=qr", displayText: "แผนที่" } },
  ],
};


# ไอคอนปุ่มลอย (Quick Reply) แบบเส้นบาง minimal สีทองแชมเปญ บนวงกลมงาช้าง → flex/qr/*.png
# ใช้: python3 tools/icons/make_qr_icons.py   (ต้องมี: pip install cairocffi)
import os, math, cairocffi as cairo
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'flex', 'qr'); os.makedirs(OUT, exist_ok=True)
S = 240                                   # ขนาดไฟล์ (LINE ย่อเหลือ ~24pt บนปุ่ม)
BG = (0.973, 0.949, 0.902)                # #F8F2E6 งาช้างอมแชมเปญ
RIM = (0.902, 0.863, 0.784)               # #E6DCC8 เส้นขอบบาง
INK = (0.588, 0.467, 0.275)               # #967746 ทองเข้มพออ่านได้บนปุ่มเล็ก
APR = (0.831, 0.584, 0.416)               # #D4956A แอปริคอต แตะจุดเดียวต่อไอคอน
LW = 11

def hx(h): return tuple(int(h[i:i+2], 16) / 255 for i in (1, 3, 5))
# ชุดสีพาสเทลอ่อน แต่ละปุ่มคนละสี (เลือกชุดด้วยอาร์กิวเมนต์: soft = พาสเทลคนละโทน [ใช้อยู่] / warm = โทนอุ่น / gold = สีทองเรียบแบบแรก)
PALETTES = {
    'warm': {'table': ('#FBE7DC', '#F2D3C1', '#A9724F', '#E0896A'),   # พีช
             'menu':  ('#FAF0D7', '#EEDFB8', '#9C7D3E', '#D9A441'),   # ครีมเนย
             'map':   ('#F7E3E3', '#EBCBCB', '#A2676A', '#D98584')},  # ชมพูกุหลาบ
    'soft': {'table': ('#F9E5E0', '#EFD0C8', '#A56D62', '#DE8C7C'),   # ชมพูอมส้ม
             'menu':  ('#E6EFE3', '#D0DECB', '#6A8764', '#C9A24E'),   # เขียวเซจ
             'map':   ('#E2ECF5', '#CBDBEA', '#5D7E9C', '#DE8C7C')},  # ฟ้าหม่น
    'gold': {k: ('#F8F2E6', '#E6DCC8', '#967746', '#D4956A') for k in ('table', 'menu', 'map')},
}
import sys
PAL = PALETTES[sys.argv[1] if len(sys.argv) > 1 else 'soft']   # ใช้จริง: soft (ชุด B)
CUR = {}
def use(name):
    global BG, RIM, INK, APR
    BG, RIM, INK, APR = (hx(h) for h in PAL[name])

def canvas():
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S); c = cairo.Context(surf)
    c.arc(S/2, S/2, S/2 - 3, 0, 2*math.pi); c.set_source_rgb(*BG); c.fill_preserve()
    c.set_source_rgb(*RIM); c.set_line_width(4); c.stroke()
    c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_width(LW)
    return surf, c

def heart(c, x, y, s):
    # หัวใจเล็ก (s = ความกว้างครึ่งหนึ่ง)
    c.move_to(x, y + s*0.95)
    c.curve_to(x - s*1.25, y + s*0.1, x - s*0.95, y - s*1.0, x, y - s*0.35)
    c.curve_to(x + s*0.95, y - s*1.0, x + s*1.25, y + s*0.1, x, y + s*0.95)
    c.close_path(); c.set_source_rgb(*APR); c.fill()

def sparkle(c, x, y, r, rgb):
    c.move_to(x, y - r)
    for a, b in ((x + r*0.22, y - r*0.22), (x + r, y), (x + r*0.22, y + r*0.22), (x, y + r), (x - r*0.22, y + r*0.22), (x - r, y), (x - r*0.22, y - r*0.22)):
        c.line_to(a, b)
    c.close_path(); c.set_source_rgb(*rgb); c.fill()

def table():
    # เก้าอี้งานแต่ง (มองด้านหน้า) หัวใจบนพนักพิง = "ที่นั่งของฉัน"
    surf, c = canvas(); cx = S/2
    c.set_source_rgb(*INK)
    x0, x1, y0, y1, r = cx - 36, cx + 36, 56, 128, 26                 # พนักพิงทรงโค้งบน
    c.move_to(x0, y1); c.line_to(x0, y0 + r)
    c.arc(x0 + r, y0 + r, r, math.pi, 1.5*math.pi); c.line_to(x1 - r, y0)
    c.arc(x1 - r, y0 + r, r, 1.5*math.pi, 2*math.pi); c.line_to(x1, y1); c.stroke()
    c.move_to(cx - 52, 136); c.line_to(cx + 52, 136); c.stroke()      # ที่นั่ง
    c.move_to(cx - 42, 136); c.line_to(cx - 48, 190); c.stroke()      # ขาซ้าย (กางนิดๆ)
    c.move_to(cx + 42, 136); c.line_to(cx + 48, 190); c.stroke()      # ขาขวา
    heart(c, cx, 96, 15)
    surf.write_to_png(os.path.join(OUT, 'table.png'))

def cloche():
    # ฝาครอบอาหาร (cloche) + ประกายเล็ก
    surf, c = canvas(); cx = S/2; base = 150
    c.set_source_rgb(*INK)
    c.move_to(cx - 66, base); c.curve_to(cx - 66, 82, cx + 66, 82, cx + 66, base); c.stroke()   # ฝา
    c.move_to(cx - 82, base + 4); c.line_to(cx + 82, base + 4); c.stroke()                     # ถาด
    c.arc(cx, 82, 9, 0, 2*math.pi); c.fill()                                                     # จุก
    c.move_to(cx - 34, 128); c.curve_to(cx - 30, 112, cx - 18, 104, cx - 6, 102); c.set_line_width(7); c.stroke()  # แสงสะท้อน
    sparkle(c, cx + 62, 70, 17, APR)
    surf.write_to_png(os.path.join(OUT, 'menu.png'))

def pin():
    # หมุดแผนที่ทรงหยดน้ำ (วงกลม + เส้นสัมผัสลงไปที่ปลาย) + หัวใจข้างใน
    surf, c = canvas(); cx = S/2; cy = 100; r = 44; tip = cy + r*2.05
    c.set_source_rgb(*INK)
    b = math.acos(r / (tip - cy))                                    # มุมจุดสัมผัสจากแนวดิ่ง
    c.arc(cx, cy, r, math.pi/2 + b, math.pi/2 - b + 2*math.pi)       # โค้งจากซ้ายล่าง ผ่านด้านบน ไปขวาล่าง
    c.line_to(cx, tip); c.close_path(); c.stroke()
    heart(c, cx, cy + 2, 17)
    c.set_source_rgb(*INK); c.set_line_width(7)
    c.move_to(cx - 34, 206); c.line_to(cx + 34, 206); c.stroke()     # เงาพื้น
    surf.write_to_png(os.path.join(OUT, 'map.png'))

OUT = os.environ.get('QR_OUT', OUT); os.makedirs(OUT, exist_ok=True)
use('table'); table(); use('menu'); cloche(); use('map'); pin()
for n in ('table', 'menu', 'map'):
    print(n, os.path.getsize(os.path.join(OUT, n + '.png')) // 1024, 'KB')

# การ์ดต้อนรับแบบ B: ภาพนิ่งคมชัด (PNG จานสี) + ชั้นประกายโปร่งใสวางทับ (APNG เล็ก ไม่เกิน ~25 เฟรม)
# ใช้: python3 tools/apng/make_hero_overlay.py → flex/welcome-hero-lite.png + flex/welcome-sparkle.png
# ตำแหน่งชั้นประกายบนภาพ (ใช้ใน Flex: offsetStart/offsetTop/size เป็น %) พิมพ์ออกมาตอนรัน
import os, sys, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_apng import encode, encode_rgba, bell
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

# 1) ภาพนิ่ง 1040x600 แบบจานสี (คมเท่าต้นฉบับ ไฟล์เล็กลง ~3 เท่า)
src = Image.open(os.path.join(ROOT, 'flex', 'welcome-hero.png')).convert('RGB')
a = np.asarray(src).astype(np.float32)
gold = np.clip(((a[..., 0] - a[..., 2]) - 38) / 28, 0, 1)
tmp = os.path.join(ROOT, 'flex', '.tmp-hero.png')
encode([(np.asarray(src), 1000)], tmp, weight=gold)
Image.open(tmp).save(os.path.join(ROOT, 'flex', 'welcome-hero-lite.png'))  # บันทึกเป็น PNG ธรรมดา (ตัดส่วน APNG)
os.remove(tmp)

# 2) ชั้นประกาย: กรอบ x 400–900, y 140–460 ของภาพ 1040x600
X0, Y0, W, H = 400, 140, 500, 320
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
PTS = [(486, 214), (520, 385), (806, 262)]          # บนตัว & / เพชรกลาง / ปลายตัว x
RAY = np.array([196, 160, 98], np.float32); CORE = np.array([255, 252, 240], np.float32)

def layer(stars):
    rgb = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32)
    for (cx, cy), s in stars:
        if s <= 0: continue
        dx = xx - (cx - X0); dy = yy - (cy - Y0)
        L = 52 * s; w = 1.6
        rays = np.exp(-(dy / w) ** 2) * np.exp(-np.abs(dx) / L * 3) + np.exp(-(dx / w) ** 2) * np.exp(-np.abs(dy) / L * 3)
        core = np.exp(-(dx ** 2 + dy ** 2) / (2 * (3.2 * s) ** 2))
        for col, A in ((RAY, np.clip(rays * s, 0, 1) * 0.95), (CORE, np.clip(core * s, 0, 1) * 0.9)):
            na = A + al * (1 - A)                                         # วางทับแบบ over
            rgb = np.where(na[..., None] > 0, (col * A[..., None] + rgb * (al * (1 - A))[..., None]) / np.maximum(na, 1e-6)[..., None], rgb)
            al = na
    out = np.dstack([np.clip(rgb + 0.5, 0, 255), np.clip(al * 255 + 0.5, 0, 255)]).astype(np.uint8)
    out[out[..., 3] < 3] = 0                          # ค่าที่จางจนมองไม่เห็น = โปร่งใสสนิท (ไฟล์เล็กลงมาก)
    return out

m, step = 10, 6                                       # ประกายละ 10 เฟรม (0.5 วิ) จุดถัดไปเริ่มก่อนจุดเดิมจางหมด
frames = [(layer([]), 1200)]                          # เฟรมแรกโปร่งใสทั้งภาพ (เครื่องที่ปิดเล่นอัตโนมัติ = เห็นภาพนิ่งปกติ)
# ช่วงนิ่งระหว่างรอบ = 1200 (เฟรมแรก) + 300 (เฟรมสุดท้าย) = 1.5 วิ แล้ววิบวนไปเรื่อยๆ (plays=0)
for i in range(1, step * (len(PTS) - 1) + m):
    frames.append((layer([(p, 0.88 * bell((i - k * step) / m)) for k, p in enumerate(PTS) if 0 < i - k * step < m]), 50))
frames.append((layer([]), 300))
n = encode_rgba(frames, os.path.join(ROOT, 'flex', 'welcome-sparkle.png'))
print('lite', os.path.getsize(os.path.join(ROOT, 'flex', 'welcome-hero-lite.png')) // 1024, 'KB | sparkle', n // 1024, 'KB,', len(frames), 'frames')
print('Flex: offsetStart %.4f%% offsetTop %.4f%% size %.4f%% aspectRatio %d:%d' % (X0 / 10.4, Y0 / 6.0, W / 10.4, W, H))

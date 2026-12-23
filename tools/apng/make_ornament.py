# ใช้: python3 tools/apng/make_ornament.py → flex/ornament-anim.png
# เส้นเพชรในการ์ดเมนู: นิ่ง 3.5 วิ → ประกายวิบที่ขอบขวาบนของเพชร 1 ครั้ง
import numpy as np, sys
import os, io
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))  # โฟลเดอร์ repo
from PIL import Image
from lib_apng import star, encode
o=Image.open(os.path.join(ROOT,'flex','ornament.png')).convert('RGBA')
W,H=o.size
bg=Image.new('RGBA',(W,H),(255,255,255,255)); bg.alpha_composite(o)
b=np.asarray(bg.convert('RGB')).astype(np.float32)
alpha=np.asarray(o)[...,3].astype(np.float32)/255
col=(alpha>0.2).sum(0); cx=float(np.argmax(col)); cy=(H-1)/2
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
fr=[(b,3500)]
from lib_apng import bell
m=18
for j in range(1,m):
    fr.append((star(b,xx,yy,cx+10,cy-9,0.95*bell(j/m),scale=0.75,L0=40),40))
fr=[(np.clip(f+0.5,0,255).astype(np.uint8),d) for f,d in fr]
print('ornament',round(encode(fr,os.path.join(ROOT,'flex','ornament-anim.png'),weight=alpha)/1024,1),'KB')

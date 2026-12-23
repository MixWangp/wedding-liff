# สร้างวงแหวนเลขโต๊ะเคลื่อนไหว (APNG) ลง flex/table/
# ใช้: python3 tools/apng/make_tables.py            → T01–T30
#      python3 tools/apng/make_tables.py T31 T32     → เฉพาะโต๊ะที่ระบุ (แล้วแก้ TABLE_IMG_MAX ใน code.gs ถ้าเกิน 30)
# ต้องมี: pip install numpy pillow fonttools brotli
# วงแหวนเลขโต๊ะเคลื่อนไหว (บัตรที่นั่ง): แสงทองวิ่งรอบวงแหวน 1 รอบ แล้วประกายวิบที่มุมขวาบน
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFont
import os, io
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))  # โฟลเดอร์ repo
from fontTools.ttLib import TTFont
def font_(name, size):
    f = TTFont(os.path.join(ROOT, 'fonts', name + '.woff2')); f.flavor = None
    b = io.BytesIO(); f.save(b); b.seek(0)
    return ImageFont.truetype(b, size)
K=3; N=136*K                      # แสดงที่ 136px ในการ์ด → ภาพ 408px คมบนจอ 3x
SS=4; M=N*SS
PEARL=(255,255,255); GOLD=(184,154,102); LINE=(239,231,216); INK=(43,38,34); MUTED=(117,105,93)
FN=font_('cormorant-600',58*K*SS)
FT=font_('serif-thai-600',13*K*SS)

def base_img(label):
    im=Image.new('RGB',(M,M),PEARL)
    # พื้นวงในไล่แสง ขาว → งาช้างเข้ม (150°)
    yy,xx=np.mgrid[0:M,0:M].astype(np.float32)/M
    t=np.clip((xx*0.5+yy*0.87-0.1)/1.1,0,1)
    a=np.array([255,255,255],np.float32); c=np.array([251,248,242],np.float32); b=np.array([243,235,221],np.float32)
    g=np.where(t[...,None]<0.5,a+(c-a)*(t[...,None]*2),c+(b-c)*((t[...,None]-0.5)*2))
    grad=Image.fromarray(g.astype(np.uint8))
    mask=Image.new('L',(M,M),0); ImageDraw.Draw(mask).ellipse([1.5*K*SS,1.5*K*SS,M-1.5*K*SS,M-1.5*K*SS],fill=255)
    im.paste(grad,(0,0),mask)
    d=ImageDraw.Draw(im)
    r_out=1.5*K*SS/2+0.5
    d.ellipse([r_out,r_out,M-r_out,M-r_out],outline=GOLD,width=int(1.5*K*SS))          # วงทองนอก (หนาขึ้นนิดให้แสงวิ่งเห็นชัด)
    o=6*K*SS; d.ellipse([o,o,M-o,M-o],outline=LINE,width=int(1*K*SS))                   # วงเส้นผมด้านใน
    cx=M/2
    d.text((cx,M*0.36),'โต๊ะ',font=FT,fill=MUTED,anchor='ms')
    d.text((cx,M*0.70),label,font=FN,fill=INK,anchor='ms',features=['lnum'])
    return np.asarray(im.resize((N,N),Image.LANCZOS)).astype(np.float32)

yy,xx=np.mgrid[0:N,0:N].astype(np.float32)
R=np.hypot(xx-N/2+0.5,yy-N/2+0.5); ANG=np.arctan2(yy-N/2,xx-N/2)
ring=np.exp(-((R-(N/2-1.5*K))/(1.4*K))**2)          # ตำแหน่งวงทองนอก
HL=np.array([255,244,214],np.float32)

from lib_apng import star, encode

def frames_for(label):
    b=base_img(label); fr=[(b,2600)]
    from lib_apng import ease, bell
    n=34                                                   # 34 เฟรม x 40ms ≈ 1.4 วิ ต่อรอบ
    sx=N/2+np.cos(-np.pi/4)*(N/2-1.5*K); sy=N/2+np.sin(-np.pi/4)*(N/2-1.5*K)
    m=16; st0=n-6                                          # ประกายเริ่มก่อนแสงวิ่งจบเล็กน้อย ให้ต่อเนื่อง
    for i in range(1,st0+m):
        img=b
        if i<=n:
            t=i/n
            a0=-np.pi/2+2*np.pi*ease(t)                    # เริ่มบนสุด วนตามเข็ม เร่ง-ผ่อน
            d=np.angle(np.exp(1j*(ANG-a0)))
            w=(ring*np.exp(-(d/0.5)**2)*0.8*bell(t)**0.6)[...,None]
            img=img+(HL-img)*w
        j=i-st0
        if 0<j<m: img=star(img,xx,yy,sx,sy,0.85*bell(j/m),scale=K/2.2,L0=52)
        fr.append((img,40))
    return [(np.clip(f+0.5,0,255).astype(np.uint8),d) for f,d in fr], ring

OUT=os.path.join(ROOT,'flex','table'); os.makedirs(OUT,exist_ok=True)
labels=sys.argv[1:] or ['T%02d'%i for i in range(1,31)]
tot=0
for lb in labels:
    fr,w=frames_for(lb); n=encode(fr,os.path.join(OUT,lb+'.png'),weight=w); tot+=n
print(len(labels),'files',round(tot/1024),'KB total, max',max(os.path.getsize(os.path.join(OUT,l+'.png')) for l in labels)//1024,'KB')

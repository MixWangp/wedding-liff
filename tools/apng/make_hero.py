# ใช้: python3 tools/apng/make_hero.py → flex/welcome-hero-anim.png (แสงแชมเปญพาด + ประกายวิบ & / เพชร / x)
import numpy as np, zlib, struct, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import os, io
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))  # โฟลเดอร์ repo
from PIL import Image

SRC=os.path.join(ROOT,'flex','welcome-hero.png')
W,H=910,525
S=W/1040.0
base=np.asarray(Image.open(SRC).convert('RGB').resize((W,H),Image.LANCZOS)).astype(np.float32)
R,G,B=base[...,0],base[...,1],base[...,2]
gold=np.clip(((R-B)-38)/28,0,1)              # ทอง: แดงมากกว่าน้ำเงินชัด (พื้นงาช้างไม่ถึง)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
HL=np.array([255,246,222],np.float32)        # แสงแชมเปญ

def shimmer(img,t,width=95,amp=0.62):
    # แถบแสงทแยงวิ่งซ้าย→ขวา เฉพาะส่วนสีทอง (กว้างขึ้น แรงน้อยลง = นุ่มกว่า)
    pos=-250+t*(W+500)
    d=(xx+0.45*yy)-pos
    band=np.exp(-(d/width)**2)
    a=(gold*band*amp)[...,None]
    return img+(HL-img)*a

def star(img,cx,cy,s):
    # ประกายเพชร 4 แฉก (ไล่แสงนุ่ม ไม่มีขอบแตก)
    if s<=0: return img
    dx=(xx-cx)/S; dy=(yy-cy)/S
    L=52*s; w=1.6
    rays=np.exp(-(dy/w)**2)*np.exp(-np.abs(dx)/L*3)+np.exp(-(dx/w)**2)*np.exp(-np.abs(dy)/L*3)
    core=np.exp(-(dx**2+dy**2)/(2*(3.2*s)**2))
    Ir=np.clip(rays*s,0,1)[...,None]; Ic=np.clip(core*s,0,1)[...,None]
    img=img+(np.array([196,160,98],np.float32)-img)*Ir*0.95   # แฉกสีทองแชมเปญ (เห็นบนพื้นงาช้าง)
    return img+(np.array([255,252,240],np.float32)-img)*Ic*0.9  # แกนกลางสว่าง

def build(kind):
    frames=[]  # (rgb array, delay ms)
    frames.append((base,3000))
    if kind=='A':
        n=14
        for i in range(1,n+1):
            frames.append((shimmer(base,i/n),80))
        sp=[0.35,0.7,1.0,0.85,0.6,0.35,0.15]
        for s in sp:
            frames.append((star(base,520*S,385*S,s),70))
    elif kind=='AB':
        # v2 (ลื่นขึ้น): 25 fps / แสงพาดเร่ง-ผ่อน + ความแรงค่อยๆ ขึ้นแล้วจาง / ประกายขึ้นลงเป็นโค้ง ทับกันเล็กน้อยให้ต่อเนื่อง
        from lib_apng import ease, bell
        n=36
        for i in range(1,n+1):
            t=i/n
            frames.append((shimmer(base,ease(t),amp=0.62*bell(0.08+0.84*t)**0.5),40))
        pts=[(486*S,214*S),(520*S,385*S),(806*S,262*S)]
        m=16; step=11                      # ประกายละ 16 เฟรม (0.64 วิ) จุดถัดไปเริ่มก่อนจุดเดิมจบ
        total=step*(len(pts)-1)+m
        for i in range(1,total+1):
            img=base
            for k,(cx,cy) in enumerate(pts):
                j=i-k*step
                if 0<j<m: img=star(img,cx,cy,0.88*bell(j/m))
            frames.append((img,40))
    elif kind=='B':
        pts=[(486*S,214*S),(520*S,385*S),(806*S,262*S)]   # บนตัว & / เพชรกลาง / ปลาย x
        seq=[0.3,0.7,1.0,0.7,0.35]
        for k,(cx,cy) in enumerate(pts):
            for s in seq:
                frames.append((star(base,cx,cy,s*0.85),75))
            frames.append((base,250))
        frames.pop()
    frames.append((base,500))
    return [(np.clip(f+0.5,0,255).astype(np.uint8),d) for f,d in frames]

def palette_for(frames):
    # จานสีร่วม 255 สี + 1 สีโปร่งใส (ทุกเฟรมใช้จานเดียวกัน)
    # ให้น้ำหนักส่วนสีทองมากขึ้น จานสีจะมีเฉดทองละเอียด ตัว & ไม่เป็นเม็ด
    g=(gold>0.05).reshape(-1)
    parts=[]
    for f,_ in frames:
        px=f.reshape(-1,3); parts.append(px[::9]); parts.append(np.repeat(px[g][::2],3,axis=0))
    sample=np.concatenate(parts)
    side=int(np.ceil(np.sqrt(len(sample))))
    pad=np.zeros((side*side,3),np.uint8); pad[:len(sample)]=sample
    q=Image.fromarray(pad.reshape(side,side,3)).quantize(255,method=Image.Quantize.MEDIANCUT)
    pal=np.array(q.getpalette()[:255*3],np.uint8).reshape(-1,3)
    return pal,q

def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
def idat(ind):
    raw=b''.join(b'\x00'+r.tobytes() for r in ind)
    return zlib.compress(raw,9)

def encode(frames,out):
    pal,qimg=palette_for(frames)
    palf=pal.astype(np.int32)
    # เฟรมแรก: dither ทั้งรูป (ไล่สีพื้นไม่เป็นขั้น)
    first=np.asarray(Image.fromarray(frames[0][0]).quantize(palette=qimg,dither=Image.Dither.FLOYDSTEINBERG),np.uint8)
    T=255  # index โปร่งใส
    def nearest(px):
        d=((px[:,None,:].astype(np.int32)-palf[None])**2).sum(-1); return d.argmin(1).astype(np.uint8)
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',W,H,8,3,0,0,0))
    png+=chunk(b'acTL',struct.pack('>II',len(frames),0))
    plte=np.vstack([pal,[[0,0,0]]]).astype(np.uint8)
    png+=chunk(b'PLTE',plte.tobytes())+chunk(b'tRNS',bytes([255]*255+[0]))
    seq=0; cur=first.copy(); curRGB=frames[0][0]
    base_rgb=frames[0][0]
    for i,(f,delay) in enumerate(frames):
        if i==0:
            png+=chunk(b'fcTL',struct.pack('>IIIIIHHBB',seq,W,H,0,0,delay,1000,0,0)); seq+=1
            png+=chunk(b'IDAT',idat(first)); continue
        # index ที่ควรเป็น: เหมือนเฟรมแรกตรงที่ภาพเท่าพื้นฐาน ที่เหลือใช้สีใกล้สุด
        target=first.copy()
        ch=np.any(f!=base_rgb,axis=-1)
        if ch.any(): target[ch]=nearest(f[ch])
        diff=target!=cur
        if not diff.any():
            ys,xs=np.array([0]),np.array([0])
        else:
            ys,xs=np.where(diff)
        y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
        sub=target[y0:y1,x0:x1].copy()
        sub[~diff[y0:y1,x0:x1]]=T      # จุดที่ไม่เปลี่ยน = โปร่งใส (blend OVER)
        png+=chunk(b'fcTL',struct.pack('>IIIIIHHBB',seq,x1-x0,y1-y0,x0,y0,delay,1000,0,1)); seq+=1
        png+=chunk(b'fdAT',struct.pack('>I',seq)+idat(sub)); seq+=1
        cur=target
    png+=chunk(b'IEND',b'')
    open(out,'wb').write(png)
    return len(png)

for k in (sys.argv[1:] or ['AB']):
    fr=build(k)
    from lib_apng import encode as encode_v2   # จานสีร่วม + dither แบบตาราง (ไม่กระพริบ)
    n=encode_v2(fr,os.path.join(ROOT,'flex','welcome-hero-anim.png') if k=='AB' else f'hero-{k}.png',weight=gold)
    print(k,len(fr),'frames',round(n/1024,1),'KB', 'loop', sum(d for _,d in fr),'ms')

# ตัวเข้ารหัส APNG แบบจานสีร่วม + เฟรมย่อยเฉพาะส่วนที่เปลี่ยน (ไฟล์เล็ก) ใช้ร่วมกันทุกภาพเคลื่อนไหว
import numpy as np, zlib, struct
DITHER=4.0   # ความแรงของ dither แบบตาราง (หน่วยสี 0-255) กันเป็นขั้นบนพื้นไล่สี

def ease(t):  # เร่ง-ผ่อนนุ่มๆ (smoothstep)
    t=min(max(t,0.0),1.0); return t*t*(3-2*t)

def bell(t):  # ขึ้น-ลงนุ่มๆ 0→1→0 สำหรับประกาย/แสง
    t=min(max(t,0.0),1.0); return float(np.sin(np.pi*t))**2
from PIL import Image

def star(img, xx, yy, cx, cy, s, scale=1.0, L0=52, ray=(196,160,98), core=(255,252,240)):
    if s <= 0: return img
    dx=(xx-cx)/scale; dy=(yy-cy)/scale
    L=L0*s; w=1.6
    rays=np.exp(-(dy/w)**2)*np.exp(-np.abs(dx)/L*3)+np.exp(-(dx/w)**2)*np.exp(-np.abs(dy)/L*3)
    c=np.exp(-(dx**2+dy**2)/(2*(3.2*s)**2))
    Ir=np.clip(rays*s,0,1)[...,None]; Ic=np.clip(c*s,0,1)[...,None]
    img=img+(np.array(ray,np.float32)-img)*Ir*0.95
    return img+(np.array(core,np.float32)-img)*Ic*0.9

def _chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
def _idat(ind): return zlib.compress(b''.join(b'\x00'+r.tobytes() for r in ind),9)

def encode(frames, out, weight=None, plays=0):
    """frames = [(uint8 HxWx3, delay_ms)], เฟรมแรก = ภาพนิ่งที่สมบูรณ์ / weight = mask ส่วนที่ควรได้สีละเอียด"""
    H,W=frames[0][0].shape[:2]
    parts=[]
    for f,_ in frames:
        px=f.reshape(-1,3); parts.append(px[::9])
        if weight is not None:
            g=(weight>0.05).reshape(-1)
            if g.any(): parts.append(np.repeat(px[g][::2],3,axis=0))
    sample=np.concatenate(parts); side=int(np.ceil(np.sqrt(len(sample))))
    pad=np.zeros((side*side,3),np.uint8); pad[:len(sample)]=sample
    q=Image.fromarray(pad.reshape(side,side,3)).quantize(255,method=Image.Quantize.MEDIANCUT)
    pal=np.array(q.getpalette()[:255*3],np.uint8).reshape(-1,3); palf=pal.astype(np.int32)
    B8=np.array([[0,32,8,40,2,34,10,42],[48,16,56,24,50,18,58,26],[12,44,4,36,14,46,6,38],[60,28,52,20,62,30,54,22],
                 [3,35,11,43,1,33,9,41],[51,19,59,27,49,17,57,25],[15,47,7,39,13,45,5,37],[63,31,55,23,61,29,53,21]],np.float32)/64-0.5
    TH=np.tile(B8,(H//8+1,W//8+1))[:H,:W]*DITHER
    def nearest(p):
        out=np.empty(len(p),np.uint8)
        for i in range(0,len(p),8192):
            d=((p[i:i+8192,None,:].astype(np.int32)-palf[None])**2).sum(-1); out[i:i+8192]=d.argmin(1)
        return out
    def quant(img, mask=None):
        # สี + ค่าเกณฑ์ตามตำแหน่งพิกเซล แล้วหาสีใกล้สุด (ผลเหมือนเดิมทุกเฟรมถ้าสีที่จุดนั้นไม่เปลี่ยน)
        f=img.astype(np.float32)+TH[...,None]
        if mask is None: return nearest(np.clip(np.rint(f),0,255).reshape(-1,3)).reshape(H,W)
        return nearest(np.clip(np.rint(f[mask]),0,255))
    # ภาพนิ่ง (เฟรมแรก) ใช้ dither แบบกระจาย บีบอัดได้ดี / ส่วนที่ขยับใช้ dither แบบตาราง (นิ่ง ไม่วิบวับระหว่างเฟรม)
    first=np.asarray(Image.fromarray(frames[0][0]).quantize(palette=q,dither=Image.Dither.FLOYDSTEINBERG),np.uint8)
    png=b'\x89PNG\r\n\x1a\n'+_chunk(b'IHDR',struct.pack('>IIBBBBB',W,H,8,3,0,0,0))
    png+=_chunk(b'acTL',struct.pack('>II',len(frames),plays))
    png+=_chunk(b'PLTE',np.vstack([pal,[[0,0,0]]]).astype(np.uint8).tobytes())+_chunk(b'tRNS',bytes([255]*255+[0]))
    seq=0; cur=first.copy(); base=frames[0][0]
    for i,(f,delay) in enumerate(frames):
        if i==0:
            png+=_chunk(b'fcTL',struct.pack('>IIIIIHHBB',seq,W,H,0,0,delay,1000,0,0)); seq+=1
            png+=_chunk(b'IDAT',_idat(first)); continue
        target=first.copy(); ch=np.any(f!=base,axis=-1)
        if ch.any(): target[ch]=quant(f,ch)
        diff=target!=cur
        ys,xs=np.where(diff) if diff.any() else (np.array([0]),np.array([0]))
        y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
        sub=target[y0:y1,x0:x1].copy(); sub[~diff[y0:y1,x0:x1]]=255
        png+=_chunk(b'fcTL',struct.pack('>IIIIIHHBB',seq,x1-x0,y1-y0,x0,y0,delay,1000,0,1)); seq+=1
        png+=_chunk(b'fdAT',struct.pack('>I',seq)+_idat(sub)); seq+=1
        cur=target
    png+=_chunk(b'IEND',b'')
    open(out,'wb').write(png); return len(png)

def encode_rgba(frames, out, plays=0):
    """APNG แบบโปร่งใส (RGBA) สำหรับชั้นประกายที่วางทับภาพนิ่ง: frames = [(uint8 HxWx4, delay_ms)]
    ทุกเฟรมเต็มภาพ แทนที่ของเดิม (blend SOURCE) พื้นที่โปร่งใสบีบอัดได้เล็กมาก"""
    H,W=frames[0][0].shape[:2]
    png=b'\x89PNG\r\n\x1a\n'+_chunk(b'IHDR',struct.pack('>IIBBBBB',W,H,8,6,0,0,0))
    png+=_chunk(b'acTL',struct.pack('>II',len(frames),plays))
    seq=0
    for i,(f,delay) in enumerate(frames):
        png+=_chunk(b'fcTL',struct.pack('>IIIIIHHBB',seq,W,H,0,0,delay,1000,0,0)); seq+=1
        data=_idat(f)
        if i==0: png+=_chunk(b'IDAT',data)
        else: png+=_chunk(b'fdAT',struct.pack('>I',seq)+data); seq+=1
    png+=_chunk(b'IEND',b'')
    open(out,'wb').write(png); return len(png)

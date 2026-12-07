# Estima de novo o molde da marca (opacidade por pixel) a partir das fotos 3:2 baixadas em 07/12/2026.
import glob, cv2, numpy as np, sys, concurrent.futures as cf
sys.path.insert(0,'/home/claude/aplperegrina/live-and-learn-brazil/scripts/oportunidades')
import fotos_vitrine as F
Y0,Y1=420,620
_a0=np.load("molde_2026_12.npz")["a"]
M=cv2.dilate(cv2.morphologyEx((_a0>0.08).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((31,31),np.uint8)),np.ones((11,11),np.uint8))
def um(p):
    I=cv2.imread(p)
    if I is None: return None
    h,w=I.shape[:2]
    if abs(w/h-1.5)>0.01 or w<1500: return None
    g=cv2.cvtColor(cv2.resize(I,(1600,1067),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY)[Y0:Y1]
    B=cv2.inpaint(g,M,7,cv2.INPAINT_TELEA).astype(np.float32); gf=g.astype(np.float32)
    al=(gf-B)/np.maximum(255-B,1)
    tex=cv2.blur(np.abs(cv2.Laplacian(B,cv2.CV_32F)),(15,15))
    ok=(B<200)&(B>15)&(tex<4)
    al[~ok]=np.nan
    return al.astype(np.float32)
if __name__=="__main__":
    ps=sorted(glob.glob("orig/*/*.jpg"))
    with cf.ProcessPoolExecutor(4) as ex: R=[r for r in ex.map(um,ps,chunksize=8) if r is not None]
    S=np.stack(R); print(S.shape)
    n=np.isfinite(S).sum(0); a=np.nanmedian(S,0); a[n<25]=0; a=np.clip(a,0,1); a[M==0]=0
    np.savez_compressed("molde_2026_12b.npz",a=a.astype(np.float32),y0=Y0)
    print(a.max(), np.percentile(a[a>0.05],[10,50,90]), n[M>0].min(), np.median(n[M>0]))
    cv2.imwrite("molde_novo.png",cv2.resize((np.clip(a/0.6,0,1)*255).astype(np.uint8),(1200,150)))

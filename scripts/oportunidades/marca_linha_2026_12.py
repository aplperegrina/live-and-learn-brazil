# Remoção da marca "COELHO DA FONSECA" (linha única) com o molde reestimado em 07/12/2026 (molde_2026_12.npz):
# posição conferida foto a foto, opacidade ajustada por mínimos quadrados e anel das letras reconstruído.
import cv2, numpy as np, os
_d=np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)),"molde_2026_12b.npz")); _a=_d["a"]; Y0=int(_d["y0"])
_pl=float(np.median(_a[_a>0.27]))
A=np.minimum(cv2.medianBlur(_a,3),_pl*1.03)
HB=A.shape[0]; MT=cv2.dilate((A>0.01).astype(np.uint8),np.ones((11,11),np.uint8))
def _hp(x): return x-cv2.GaussianBlur(x,(0,0),6)
_HA=_hp(A)
def limpar(I):
    """I (BGR) com 1600 px de largura. Devolve (imagem, opacidade relativa usada; 0 = marca não encontrada)."""
    h,w=I.shape[:2]; g=cv2.cvtColor(I,cv2.COLOR_BGR2GRAY).astype(np.float32); hg=_hp(g)
    yc=round(Y0*h/1067) if abs(w/h-1.5)<0.02 else round(h/2-HB/2-18)
    rng=4 if abs(w/h-1.5)<0.02 else 45
    best=(-1e18,yc,0)
    for y in range(max(0,yc-rng),min(h-HB,yc+rng)+1):
        for dx in (-3,-2,-1,0,1,2,3):
            c=float((hg[y:y+HB]*np.roll(_HA,dx,1)).sum())
            if c>best[0]: best=(c,y,dx)
    _,y,dx=best; a=np.roll(A,dx,1); m=np.roll(MT,dx,1); crop=I[y:y+HB]; gc=g[y:y+HB]
    B=cv2.inpaint(gc.astype(np.uint8),m,7,cv2.INPAINT_TELEA).astype(np.float32)
    T=_hp(a*(255-B)); G=_hp(gc); mm=m>0
    s=float((G[mm]*T[mm]).sum()/((T[mm]**2).sum()+1e-6))
    if s<0.45: return I.copy(),0.0
    s=min(max(s,0.7),1.5); k=np.clip(1-s*a,0.25,1)[...,None]
    Cf=crop.astype(np.float32); R=(Cf-(255*s*a)[...,None])/k
    Bc=cv2.inpaint(crop,m,7,cv2.INPAINT_TELEA).astype(np.float32)
    R=np.where((a>0.03)[...,None],np.clip(R,np.minimum(Bc,Cf)-18,np.maximum(Bc,Cf)+18),R)
    R=np.clip(R,0,255).astype(np.uint8)
    anel=((a>0.015)&(a<_pl*0.93)).astype(np.uint8); anel=cv2.dilate(anel,np.ones((3,3),np.uint8))
    R=cv2.inpaint(R,anel,3,cv2.INPAINT_TELEA)
    J=I.copy(); J[y:y+HB]=R; return J,round(s,2)

import sys, json, os, cv2, numpy as np, concurrent.futures as cf
sys.path.insert(0,'/home/claude/aplperegrina/live-and-learn-brazil/scripts/oportunidades')
import fotos_vitrine as F, marca_linha as ML
import marca4 as M3
from residuo import lisa_clara
from escolha import ESC
idx=json.load(open("idx.json"))
def tratar(I):
    lab=cv2.cvtColor(I,cv2.COLOR_BGR2LAB).astype(np.float32); L=lab[...,0]
    lo,hi=np.percentile(L,0.5),np.percentile(L,99.5)
    lo=min(lo,20); hi=max(hi,235)
    L2=np.clip((L-lo)/(hi-lo)*255,0,255)
    cl=cv2.createCLAHE(1.4,(8,8)).apply(L2.astype(np.uint8)).astype(np.float32)
    L3=0.8*L2+0.2*cl
    med=np.median(L3)                       # clareia fotos escuras, sem estourar
    if med<120: L3=255*(L3/255)**(np.log(120/255)/np.log(max(med,40)/255)*0.5+0.5)
    lab[...,0]=np.clip(L3,0,255)
    for c in (1,2):                          # equilíbrio de cor suave + saturação
        m=lab[...,c].mean(); lab[...,c]=128+(lab[...,c]-m+ (m-128)*0.7)*1.08
    return cv2.cvtColor(np.clip(lab,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR)
def um(cod):
    out=[]
    os.makedirs(f"fotos/{cod}",exist_ok=True)
    for k,tag in enumerate(ESC[cod],1):
        p=idx[f"{cod}:{tag}"]; I=cv2.imread(p); h,w=I.shape[:2]
        if w>1600: I=cv2.resize(I,(1600,round(h*1600/w)),interpolation=cv2.INTER_AREA); h,w=I.shape[:2]
        if w!=1600: I=cv2.resize(I,(1600,round(h*1600/w)),interpolation=cv2.INTER_CUBIC); h,w=I.shape[:2]
        J,esc=M3.limpar(I); ok=esc>0; pad="molde novo" if ok else "sem marca reconhecida"; pL=esc; pA=0
        if abs(w/h-1.5)>0.02 and esc<=0.72:
            J,ok2=ML.limpar_1600(I); ok=bool(ok2); pad="molde linha antigo" if ok else "sem marca reconhecida"
        fora=True; lc=None
        J=tratar(J)
        cv2.imwrite(f"fotos/{cod}/{k}_cheia.jpg",J,[cv2.IMWRITE_JPEG_QUALITY,90])
        J2=cv2.resize(J,(960,round(h*960/w)),interpolation=cv2.INTER_AREA)
        cv2.imwrite(f"fotos/{cod}/{k}.webp",J2,[cv2.IMWRITE_WEBP_QUALITY,76])
        out.append(dict(tag=tag,arq=p,w=w,h=h,padrao=pad,ok=bool(ok),pL=round(pL,2),pA=round(pA,2)))
    return cod,out
if __name__=="__main__":
    with cf.ProcessPoolExecutor(4) as ex: res=dict(ex.map(um,sorted(ESC,key=int)))
    json.dump(res,open("tratadas.json","w"),indent=0)
    import collections
    print(collections.Counter((x["padrao"],x["ok"]) for v in res.values() for x in v))
    print(collections.Counter(x["padrao"] for v in res.values() for x in v))
    print(sorted(collections.Counter(x["pL"] for v in res.values() for x in v).items()))

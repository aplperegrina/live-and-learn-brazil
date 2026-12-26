# Camadas do mapa em papel: altura, cor e identificação de cada folha, em grade métrica
import warnings; warnings.filterwarnings('ignore')
import numpy as np, cairocffi as cairo, json, math, random, sys
from shapely.geometry import LineString,MultiLineString,Point,Polygon,box
from shapely.ops import unary_union,linemerge,substring
from geo import D,REP,CID,junta
PXKM=44; ESC=PXKM/1000
M=9000
x0,y0,x1,y1=CID.bounds; X0,Y0,X1,Y1=x0-M,y0-M,x1+M,y1+M
W=int((X1-X0)*ESC); Hh=int((Y1-Y0)*ESC)
def polis(g):
    if g.is_empty: return []
    return [p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon']
def redondo(g,r): return g.buffer(-r).buffer(2*r).buffer(-r)
# ---- rios
def linha(As,Bs,tol=14):
    g=junta(As,Bs,tol); g=[l for l in (g.geoms if hasattr(g,'geoms') else [g]) if l.geom_type=='LineString']
    return g
def costura(partes,inicio):
    """emenda os trechos na ordem, do ponto inicial em diante"""
    partes=[list(l.coords) for l in partes if l.length>120]; p=inicio; out=[]
    while partes:
        k,rev,d=min(((i,r,math.dist(p,(c[-1] if r else c[0]))) for i,c in enumerate(partes) for r in(0,1)),key=lambda t:t[2])
        if out and d>2600: break
        c=partes.pop(k); c=c[::-1] if rev else c; out+=c; p=c[-1]
    return out
def suave(pts,passo=60,sig=5):
    l=LineString(pts).simplify(25); n=int(l.length/passo); a=np.array([l.interpolate(i*passo).coords[0] for i in range(n+1)])
    k=np.exp(-.5*(np.arange(-4*sig,4*sig+1)/sig)**2); k/=k.sum(); m=4*sig
    # extremos espelhados, para a ponta não encolher
    e=np.vstack([2*a[0]-a[m:0:-1],a,2*a[-1]-a[-2:-m-2:-1]])
    return LineString(np.stack([np.convolve(e[:,i],k,'valid') for i in(0,1)],1))
N=['Jaguara','São Domingos','Pirituba','Freguesia do Ó','Limão','Casa Verde','Santana','Vila Guilherme','Vila Maria']
S=['Vila Leopoldina','Lapa','Barra Funda','Bom Retiro','Pari','Belém','Tatuapé','Penha']
tie=costura(linha(N,S),(320000,7398500))
# trecho leste: divisa com Guarulhos
leste=unary_union([D[k] for k in['Penha','Cangaíba','Ermelino Matarazzo','São Miguel','Vila Jacuí','Jardim Helena']])
fora=CID.exterior.intersection(leste.boundary.buffer(12))
fl=[l for l in (fora.geoms if hasattr(fora,'geoms') else [fora]) if l.geom_type=='LineString']
W_=['Jaguaré','Butantã','Morumbi','Vila Andrade','Jardim São Luís','Socorro','Cidade Dutra']
E_=['Vila Leopoldina','Alto de Pinheiros','Pinheiros','Itaim Bibi','Santo Amaro','Campo Grande','Pedreira']
pin=costura(linha(W_,E_),(322000,7396500))
A_=['Bom Retiro','Sé','Cambuci','Ipiranga','Sacomã']; C_=['Pari','Brás','Mooca','Vila Prudente','São Lucas']
tam=costura(linha(A_,C_),(334000,7397500))
gua=costura(linha(['Socorro'],['Jardim São Luís','Jardim Ângela']),(326500,7384500))

lc=list(fl[0].coords); tie=[(320300,7397500)]+tie+lc[2:]
# a ponta leste fica no alto do Jardim Helena e segue um pouco para fora
ic=next((i for i,p in enumerate(tie) if p[0]>357000),len(tie)); tie=tie[:ic]+[(358700,7402300)]
tam=[p for p in tam if not(334300<p[0]<335600 and p[1]<7394650)]
RIO={'tie':(suave(tie,60,7),430),'pin':(suave([(321400,7397900)]+pin,60,7),380),'tam':(suave([(334050,7398500)]+tam,60,9),260),'gua':(suave([(325000,7383050)]+[p for p in gua if 7381500<p[1]<7382650]+[(324600,7381300)],60,5),260)}
AGUA=unary_union([l.buffer(w/2,cap_style='round') for l,w in RIO.values()])
def liso(g,r): return g.buffer(r).buffer(-2*r).buffer(r)
RP=REP.intersection(CID.buffer(300)).buffer(190).buffer(-330).buffer(230).simplify(60).buffer(90).buffer(-90)
RP=unary_union([p for p in polis(RP) if p.area>4e5])
CX,CY=331800,7394300
def dist(p): return math.hypot(p.x-CX,(p.y-CY)*.86)
def hexa(h): return tuple(int(h[i:i+2],16)/255 for i in(1,3,5))
PAL=[(0,'#DCE8FA'),(.14,'#C8DAF5'),(.33,'#A3BFE8'),(.55,'#7796C8'),(.78,'#566F9E'),(1,'#435A85')]
def cor(t):
    t=min(max(t,0),1)
    for (a,ca),(b,cb) in zip(PAL,PAL[1:]):
        if t<=b: f=(t-a)/(b-a); ca,cb=hexa(ca),hexa(cb); return tuple(u+(v-u)*f for u,v in zip(ca,cb))
    return hexa(PAL[-1][1])
def camada():
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,Hh); c=cairo.Context(s); return s,c
def traca(c,g):
    for p in polis(g):
        for r in [p.exterior]+list(p.interiors):
            for i,q in enumerate(r.coords): (c.move_to if i==0 else c.line_to)((q[0]-X0)*ESC,(Y1-q[1])*ESC)
            c.close_path()
def arr(s): return np.frombuffer(s.get_data(),np.uint8).reshape(Hh,W,4)
FOLHA=150.
H=np.zeros((Hh,W),np.float32); A=np.zeros((Hh,W,3),np.float32); ID=np.zeros((Hh,W),np.uint8)
def poe(g,alt,rgb,ident,soma=False):
    """assenta uma folha; alt pode ser número ou a grade de alturas de apoio (soma=True: por cima do que já está)"""
    if g.is_empty: return
    a,b,c_,d=g.bounds; i0=max(0,int((a-X0)*ESC)-2); i1=min(W,int((c_-X0)*ESC)+3); j0=max(0,int((Y1-d)*ESC)-2); j1=min(Hh,int((Y1-b)*ESC)+3)
    w,h=i1-i0,j1-j0; s=cairo.ImageSurface(cairo.FORMAT_ARGB32,w,h); c=cairo.Context(s); c.translate(-i0,-j0); traca(c,g); c.set_source_rgb(1,1,1); c.fill()
    m=np.frombuffer(s.get_data(),np.uint8).reshape(h,s.get_stride()//4,4)[:,:w,0]>127; sl=(slice(j0,j1),slice(i0,i1))
    if soma: H[sl][m]=H[sl][m]+alt if np.isscalar(alt) else alt[sl][m]
    else: H[sl][m]=alt
    A[sl][m]=rgb; ID[sl][m]=ident
random.seed(7)
# folhas de fundo, em degraus que saem da cidade para fora
for k,(r,h,al) in enumerate([(3300,'#3D4A65',150),(2050,'#4A5B7C',300),(900,'#5B7099',450)]):
    poe(redondo(CID.simplify(150),900).buffer(r).simplify(40),al,hexa(h),1+k)
BASE=450.
# água: rios e represas, folha clara no fundo do recorte
def mexe(rgb,k):
    """k>0 clareia rumo à prata, k<0 escurece rumo à ardósia"""
    alvo=(.80,.88,.985) if k>0 else (.19,.27,.45); k=abs(k); return tuple(a+(b-a)*k for a,b in zip(rgb,alvo))
def borrao(cx,cy,r,al=1.,rot=0,nl=5):
    fs=[(random.uniform(.05,.16)/(k**.7),random.uniform(0,6.28),k) for k in range(2,2+nl)]; pts=[]
    for i in range(90):
        a=i/90*2*math.pi; q=r*(1+sum(m*math.sin(k*a+f) for m,f,k in fs)); x,y=q*math.cos(a)*al,q*math.sin(a); pts.append((cx+x*math.cos(rot)-y*math.sin(rot),cy+x*math.sin(rot)+y*math.cos(rot)))
    return Polygon(pts).buffer(0)
def rosa(x,y,r,rot,lob=6,am=.12): return Polygon([(x+r*(1+am*math.cos(lob*a+rot))*math.cos(a),y+r*(1+am*math.cos(lob*a+rot))*math.sin(a)) for a in np.linspace(0,2*math.pi,64,endpoint=False)])
CONTA=[0]; CORAIS={3,9,18,27,36,43,58,66}
def main():
    from scipy.ndimage import gaussian_filter
    vala=unary_union([l.buffer(w/2+110) for l,w in RIO.values()]+[RP.buffer(80)])
    n=0; pecas={}
    for nome,d in sorted(D.items()):
        t=dist(d.representative_point())/41000
        g=d.simplify(110).buffer(-70).difference(vala); r=170 if d.area>6e6 else 100; g=g.buffer(-r).buffer(2*r).buffer(-r)
        g=unary_union([p for p in polis(g) if p.area>2.5e5])
        fol=max(1,round(1.4+4.2*(1-min(t,1))**1.3+random.uniform(-.8,.8)))
        v=random.uniform(-.07,.07); co=mexe(cor(t),v); g=g.intersection(CID.buffer(50)); poe(g,BASE+fol*FOLHA,co,10+n%200); n+=1; pecas[nome]=(g,co,t)
    # serras e matas: curvas de nível recortadas, uma folha menor sobre a outra
    def morro(nomes,cx,cy,r,al,rot,passos,k=.13):
        area=unary_union([pecas[q][0] for q in nomes]).buffer(-260); co=pecas[nomes[0]][1]; b=borrao(cx,cy,r,al,rot)
        for i in range(passos):
            g=b.buffer(-r*.27*i).intersection(area)
            g=unary_union([p.buffer(-90).buffer(90) for p in polis(g) if p.area>2e5]); poe(g,FOLHA*.9,mexe(co,k*(i+1)),211+i,True)
    morro(['Tremembé'],340800,7411200,3000,1.5,.95,4); morro(['Tremembé'],337300,7406800,2300,1.2,.3,3)
    morro(['Jaraguá'],319600,7404600,1900,1.15,.2,3); morro(['Anhanguera'],315700,7407300,2300,.85,.2,3); morro(['Perus'],320700,7410300,1700,1.5,-.2,2)
    morro(['Marsilac'],322000,7350200,4300,1.45,-.25,4); morro(['Marsilac'],330000,7352600,2500,1.1,.5,3); morro(['Parelheiros'],323200,7362300,3000,.9,.3,3); morro(['Grajaú'],330600,7366300,1900,.7,.1,2)
    morro(['Iguatemi'],355800,7387400,1500,1,.4,2); morro(['Parque do Carmo'],351700,7392600,1300,1.4,0,2)
    # matas em rosetas de papel
    def mata(nomes,cx,cy,rx,ry,q,rmin=420,rmax=640,k=.3):
        area=unary_union([pecas[z][0] for z in nomes]).buffer(-520); feitos=[]; co=pecas[nomes[0]][1]; tent=0
        while len(feitos)<q and tent<900:
            tent+=1; a=random.uniform(0,6.28); u=math.sqrt(random.random()); x,y=cx+rx*u*math.cos(a),cy+ry*u*math.sin(a); r=random.uniform(rmin,rmax)
            if not area.contains(Point(x,y)) or any(math.dist((x,y),(p[0],p[1]))<(r+p[2])*.98 for p in feitos): continue
            feitos.append((x,y,r))
        for x,y,r in sorted(feitos,key=lambda p:-p[1]):
            CONTA[0]+=1; c0=hexa('#F08F75') if CONTA[0] in CORAIS else mexe(co,random.choice([-.3,.28,.42,.55])); f=random.uniform(0,6.28)
            poe(rosa(x,y,r,f),FOLHA*1.5,c0,220+random.randrange(6),True); poe(rosa(x,y,r*.62,f+1),FOLHA*1.2,mexe(c0,.18),226+random.randrange(6),True); poe(rosa(x,y,r*.28,f,5,.1),FOLHA,mexe(c0,.36),232,True)
    mata(['Tremembé'],341200,7411600,3800,4300,15); mata(['Tremembé','Mandaqui'],335600,7405600,2600,2200,6); mata(['Brasilândia','Cachoeirinha'],328200,7406600,2600,1800,5)
    mata(['Anhanguera'],315600,7406200,2300,2600,6); mata(['Marsilac'],324500,7350000,7600,4300,24); mata(['Parelheiros'],323600,7361600,4300,4000,9); mata(['Grajaú'],331200,7366200,2200,3200,4)
    mata(['Parque do Carmo','Iguatemi','Cidade Tiradentes'],354000,7390000,4200,3200,6); mata(['Moema'],329600,7390700,700,700,2,300,360)
    # água
    poe(RP,BASE+60,hexa('#CFE0F9'),4); poe(RP.buffer(-380).buffer(60),BASE+170,hexa('#F1F6FE'),5)
    # rios: fita clara apoiada na altura média das folhas vizinhas
    q=4; h2=H[::q,::q]; m2=(ID[::q,::q]>=10).astype(np.float32); sg=22; ap=gaussian_filter(h2*m2,sg)/np.maximum(gaussian_filter(m2,sg),.02); ap=np.where(gaussian_filter(m2,sg)<.02,BASE,ap); ap=gaussian_filter(ap,6)
    ap=np.kron(ap,np.ones((q,q),np.float32)); ap=np.pad(ap,((0,max(0,Hh-ap.shape[0])),(0,max(0,W-ap.shape[1]))),mode='edge')[:Hh,:W]+70
    for k in('gua','tam','pin','tie'):
        l,w=RIO[k]; poe(l.buffer(w/2),ap+(20 if k=='tie' else 0),hexa('#FAFCFF'),6,True)
main()
for a,n_ in((H,'H'),(A,'A'),(ID,'ID')): a.tofile(n_+'.bin')
json.dump({'W':W,'H':Hh,'X0':X0,'Y1':Y1,'ESC':ESC,'cid':CID.bounds},open('meta.json','w')); print(W,Hh,H.max())

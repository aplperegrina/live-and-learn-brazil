#!/usr/bin/env python3
"""Cartões de compartilhamento (1200 × 630): a imagem que aparece quando o link é enviado no WhatsApp, no LinkedIn etc.

Portal imobiliário: logo "Negócios Imobiliários com Estratégia" em Forum (romana fina), branco com azul prateado, véu
ardósia e um traço coral #EE7658 (pedido de Andrea em 26/12/2026), sobre a maquete de papel da cidade (cidade.jpg) ou sobre o mapa
dos bairros (mapa.svg, copiado de realestate/bairros/). Live & Learn: logo oficial sobre a foto da home.
Os textos ficam em CARTOES. Qual página usa qual cartão: scripts/seo-boletins.json (português e Seu condomínio),
scripts/idiomas/en/*.json (inglês) e index.html / scripts/gerar-zh.py (Live & Learn).

    pip install playwright pillow
    python3 scripts/cartoes/gerar.py                todos
    python3 scripts/cartoes/gerar.py portal-pt      só um

A maquete usa a mesma cidade 3D da home (quadras, prédios e árvores nos mesmos lugares), refeita em papel dobrado e
recortado com a skill papercraft (github.com/xikhar/papercraft, licença MIT). A cena está em cidade-papel/.

Ao trocar um cartão já publicado, aumente VERSAO e troque o nome do arquivo em scripts/seo-boletins.json, em
scripts/idiomas/en/*.json e nas páginas: os aplicativos guardam a imagem antiga pelo endereço.
"""
import base64, io, os, re, sys
from playwright.sync_api import sync_playwright
from PIL import Image
A=os.path.dirname(os.path.abspath(__file__)); RAIZ=os.path.dirname(os.path.dirname(A))
VERSAO="-2"
def achar(f): return next(p for p in (os.path.join(b,f) for b in (A,os.path.join(RAIZ,"realestate/assets/fonts"),os.path.join(RAIZ,"fonts"),os.path.join(RAIZ,"img"))) if os.path.exists(p))
def d(f,m): return f"data:{m};base64,"+base64.b64encode(open(achar(f),"rb").read()).decode()
FONT="".join(f"@font-face{{font-family:'{n}';font-weight:{w};src:url({d(f,'font/'+t)}) format('{fm}'){u}}}" for n,w,f,t,fm,u in [
 ("Forum","400","forum-latin-ext-400-normal.woff2","woff2","woff2",";unicode-range:U+0100-02BA"),
 ("Forum","400","forum-latin-400-normal.woff2","woff2","woff2",";unicode-range:U+0000-00FF,U+2000-206F,U+20AC"),
 ("Open","600","open-sans-600.woff2","woff2","woff2",""),("Open","400","open-sans-400.woff2","woff2","woff2",""),
 ("Lib","400","libertinus-sans-400.woff2","woff2","woff2","")])
CSS=FONT+"""
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden}
.c{position:relative;width:1200px;height:630px;background:#2A3345;color:#fff;overflow:hidden}
.bg{position:absolute;inset:0;background-size:cover}
.v{position:absolute;inset:0}
.p{background:linear-gradient(100deg,#AFD2FF 0,#F4FAFF 26%,#B8D7FF 50%,#FFFFFF 74%,#B4D4FF 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 12px rgba(160,203,255,.5))}
.logo{position:relative;display:inline-block;font:400 35px/1.12 Forum;letter-spacing:.07em;color:#fff;padding:15px 0 13px;white-space:nowrap}
.logo::before,.logo::after{content:"";position:absolute;left:0;right:0;height:2px;background:linear-gradient(90deg,#AFD2FF,#FFFFFF 45%,#AFD2FF);box-shadow:0 0 14px rgba(160,203,255,.55)}
.logo::before{top:0}.logo::after{bottom:0;background:linear-gradient(90deg,#EE7658 0 64px,transparent 64px 72px,#FFFFFF 72px,#AFD2FF)}
.g .logo{font-size:93px;line-height:1.06;letter-spacing:.04em;padding:28px 0 22px}.g .logo::before,.g .logo::after{height:3px}.g .logo::after{height:4px;background:linear-gradient(90deg,#EE7658 0 120px,transparent 120px 134px,#FFFFFF 134px,#AFD2FF)}.n i{font-style:normal;color:#F48B6A}
.t{position:absolute;left:72px}
h1{font:400 100px/1.02 Forum;letter-spacing:.002em;color:#fff}
.n{font:600 34px/1.3 Open;margin-top:32px;color:#fff}
.s{font:400 31px/1.35 Open;margin-top:20px;color:#DCE7F6}
"""
CID=d("cidade.jpg","image/jpeg"); SKY=d("hero-skyline.jpg","image/jpeg")
LL=open(achar("live-and-learn-brazil-horizontal-dark-bronze.svg"),encoding="utf8").read(); LL=LL[LL.index("<svg"):]
LOGO={"pt":'NEGÓCIOS IMOBILIÁRIOS<br><span class="p">COM ESTRATÉGIA</span>',"en":'REAL ESTATE<br><span class="p">WITH STRATEGY</span>'}
VEU='<div class="v" style="background:linear-gradient(90deg,rgba(36,45,62,.97) 0,rgba(38,48,66,.94) 42%,rgba(46,57,78,.55) 63%,rgba(62,73,95,.04) 82%)"></div>'
def cidade(pos="0 -90px",tam="1290px auto"):
    x=max(0,int(float(pos.split("px")[0]))); m=f"linear-gradient(90deg,transparent {x}px,#000 {x+220}px)" if x else "none"   # a borda esquerda da foto some no véu
    return f'<div class="bg" style="background:url({CID}) {pos}/{tam} no-repeat;-webkit-mask-image:{m};mask-image:{m}"></div>'
GRANDE={"pt":LOGO["pt"].replace("NEGÓCIOS IMOBILIÁRIOS","NEGÓCIOS<br>IMOBILIÁRIOS"),"en":LOGO["en"]}
def home(l): return cidade("205px -110px","1330px auto")+'<div class="v" style="background:linear-gradient(90deg,rgba(36,45,62,.97) 0,rgba(38,48,66,.95) 42%,rgba(46,57,78,.6) 62%,rgba(62,73,95,.05) 78%)"></div>'+f'<div class="t g" style="top:0;height:630px;display:grid;align-content:center;justify-items:start"><div class="logo">{GRANDE[l]}</div><div class="n">Andrea Longobardi <i>·</i> CRECI-SP 338018-F</div></div>'
def titulo(l,t,s,bg): return bg+VEU+f'<div class="t" style="top:64px"><div class="logo">{LOGO[l]}</div></div><div class="t" style="bottom:60px;width:800px"><h1>{t}</h1><div class="s">{s}</div></div>'
def mapa():
    s=open(os.path.join(A,"mapa.svg"),encoding="utf8").read()
    s=re.sub(r'<title.*?</desc>','',s,flags=re.S); s=re.sub(r'<g class="m-rotulos".*?</g>\s*(?=</svg>)','',s,flags=re.S)
    s=s.replace('viewBox="35 302 415 332"','viewBox="120 300 260 336"')
    return '<style>.m{position:absolute;right:-40px;top:-24px;width:560px;height:690px}.m svg{width:100%;height:100%}.m path{fill:none;stroke:#8E98B4;stroke-width:.35;vector-effect:none}.m .m-boletins path{fill:#C3D9F8;fill-opacity:.95;stroke:#2A3345;stroke-width:.55}.m .m-cidade{stroke:#B9C0D4;stroke-width:.5}.m .m-nucleo{stroke:none}</style><div class="v" style="background:linear-gradient(160deg,#263043,#34415A 60%,#465674)"></div><div class="m">'+s+'</div>'
def ll(frase,extra=""): return f'<div class="bg" style="background-image:url({SKY});background-position:60% 60%"></div><div class="v" style="background:linear-gradient(180deg,rgba(47,56,73,.86),rgba(47,56,73,.93) 60%,rgba(47,56,73,.97))"></div><style>.l svg{{width:760px;height:auto;display:block}}</style><div class="v" style="display:grid;place-content:center;justify-items:center;text-align:center;gap:44px"><div class="l">{LL}</div><div style="font:400 45px/1.3 Lib,\'Noto Sans CJK SC\';color:#fff;{extra}">{frase}</div></div>'
c2=cidade("90px -190px","1500px auto"); c3=cidade("262px -60px","1180px auto")
CARTOES={
 "portal-pt":home("pt"),"portal-en":home("en"),
 "condominio-pt":titulo("pt","Veja cada venda do seu condomínio","Valores registrados na Prefeitura de São Paulo",c2),
 "condominio-en":titulo("en","See every sale in your building","From City of São Paulo property records",c2),
 "bairros-pt":titulo("pt","Boletins<br>imobiliários<br>por bairro","12 regiões de São Paulo, com preço do m²",mapa()),
 "bairros-en":titulo("en","Real estate<br>bulletins by<br>neighborhood","12 areas of São Paulo, with price per m²",mapa()),
 "radar-pt":titulo("pt","Radar de empreendimentos novos","Alvarás, lançamentos e entregas em São Paulo",c3),
 "radar-en":titulo("en","New developments radar","Permits, launches and handovers in São Paulo",c3),
 "oportunidades-pt":titulo("pt","Oportunidades","Brooklin, Itaim Bibi e Vila Olímpia",cidade("-120px -150px","1640px auto")),
 "oportunidades-en":titulo("en","Opportunities","Brooklin, Itaim Bibi and Vila Olímpia",cidade("-120px -150px","1640px auto")),
 "live-learn-en":ll("Real estate and business Portuguese<br>for foreign companies in São Paulo"),
 "live-learn-zh":ll("圣保罗房地产选址 · 企业葡萄牙语培训","font-weight:500;font-size:46px;letter-spacing:.04em"),
}
if __name__=="__main__":
    so=sys.argv[1:]
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get("CHROME","/usr/bin/google-chrome"),args=["--no-sandbox"]); pg=b.new_page(viewport={"width":1200,"height":630})
        for k,h in CARTOES.items():
            if so and k not in so: continue
            pg.set_content(f"<!doctype html><meta charset=utf-8><style>{CSS}</style><div class=c>{h}</div>"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(250)
            img=Image.open(io.BytesIO(pg.screenshot())).convert("RGB")
            out=os.path.join(RAIZ,"img",k.replace("live-learn","compartilhar")+".jpg") if k.startswith("live-learn") else os.path.join(RAIZ,"realestate/assets/img/compartilhar",k+VERSAO+".jpg")
            img.save(out,quality=86,subsampling=0); print(os.path.relpath(out,RAIZ),os.path.getsize(out)//1024,"KB")
        b.close()

import json, pandas as pd, shutil, os
REPO='/home/claude/live-and-learn-brazil/realestate/oportunidades'
d=pd.read_csv('/home/claude/aval/resultado.csv'); a=d[(d.status=='avaliado')&d.desvio.between(-.2,.15)&d.url.notna()].sort_values('desvio')
F={f['codigo']:f for f in json.load(open('/home/claude/portal/fichas.json'))}
BAI={'Brooklin Novo':'brooklin','Brooklin Paulista':'brooklin','Brooklin':'brooklin','Itaim Bibi':'itaim-bibi','Vila Olímpia':'vila-olimpia'}
PREF={'brooklin':'BK','itaim-bibi':'IT','vila-olimpia':'VO'}; cont={'brooklin':23,'itaim-bibi':61,'vila-olimpia':0}
TIPO={'Apartamento':'apartamento','Cobertura':'cobertura','Garden':'garden','Loft':'loft'}
CAR={'ar condicionado':'ar','dep':'dependencia','terraço':'terraco','depósito':'deposito','escritório':'escritorio','churrasqueira':'churrasqueira','reformado (a)':'reformado','piscina':'piscina','mobiliado (a)':'mobiliado','lavanderia':'lavanderia','varanda gourmet':'varanda_gourmet','duplex':'duplex','pé direito duplo':'pe_direito_duplo'}
NO={'brooklin':'no Brooklin','itaim-bibi':'no Itaim Bibi','vila-olimpia':'na Vila Olímpia'}; IN={'brooklin':'in Brooklin','itaim-bibi':'in Itaim Bibi','vila-olimpia':'in Vila Olímpia'}
DEST=[('varanda_gourmet','varanda gourmet','a gourmet balcony'),('terraco','terraço','a terrace'),('pe_direito_duplo','pé-direito duplo','double-height ceilings'),('piscina','piscina','a pool'),('reformado','reforma feita','a completed renovation'),('churrasqueira','churrasqueira','a barbecue grill'),('escritorio','escritório','a study')]
itens=[]; mapa=[]
for ordem,r in enumerate(a.itertuples(),1):
    c=str(r.codigo); f=F[c]; b=BAI[r.bairro]; cont[b]+=1; ref=f"{PREF[b]}-{cont[b]:02d}"
    car=list(dict.fromkeys(CAR[x] for x in f['caracs'] if x in CAR))
    dorm=int(float(r.dorm)) if pd.notna(r.dorm) else None; su=int(float(r.suites)) if pd.notna(r.suites) and float(r.suites)>0 else None; vg=int(float(r.vagas)) if pd.notna(r.vagas) and float(r.vagas)>0 else None
    area=round(r.area_util)
    so_su=su and (not dorm or su>=dorm)
    q_pt=(f"{su} suíte{'s' if su>1 else ''}" if so_su else f"{dorm} dormitório{'s' if dorm>1 else ''}"); q_en=(f"{su} suite{'s' if su>1 else ''}" if so_su else f"{dorm} bedroom{'s' if dorm>1 else ''}")
    ds=[x for x in DEST if x[0] in car][:1]
    pt=f"{area} m² com {q_pt}"+(f" e {ds[0][1]}" if ds else "")+f", {NO[b]}."
    en=f"{area} m² with {q_en}"+(f" and {ds[0][2]}" if ds else "")+f", {IN[b]}."
    dst=f"{REPO}/fotos/{ref.lower()}"; os.makedirs(dst,exist_ok=True)
    for k in (1,2,3): shutil.copy(f"/home/claude/portal/fotos/{c}/{k}.webp",f"{dst}/{k}.webp")
    itens.append({'ref':ref,'bairro':b,'tipo':TIPO[r.tipo],'area':area,'area_tipo':'util','terreno':None,'dorm':dorm,'suites':su,'vagas':vg,'banheiros':f.get('banheiros'),
        'preco':int(r.preco),'condominio':int(f['condominio']) if f.get('condominio') else None,'caracs':car,'chamada':{'pt':pt,'en':en},
        'fotos':[f"fotos/{ref.lower()}/{k}.webp" for k in (1,2,3)],'imobiliaria':'Coelho da Fonseca','avaliacao':'motor','ordem':ordem})
    mapa.append({'Ref. vitrine':ref,'Código Coelho':int(c),'Link Coelho':r.url,'Endereço':r.endereco,'Unidade':r.unidade,'Empreendimento':r.empreendimento,'Bairro':r.bairro,'Preço pedido':r.preco,'Diferença para a mediana':r.desvio,'Base da mediana':r.base})
json.dump({'atualizado':'2026-12-07','imoveis':itens},open(f"{REPO}/dados/oportunidades.json",'w'),ensure_ascii=False,separators=(',',':'))
pd.DataFrame(mapa).to_excel('/home/claude/portal/referencias_oportunidades_2026-12-07.xlsx',index=False)
print(len(itens),cont); print(itens[0]['chamada'],itens[30]['chamada'])

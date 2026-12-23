#!/usr/bin/env python3
"""Gera o mapa de bairros da página realestate/bairros/ (10/12/2026).

O mapa é a cidade de São Paulo inteira em linhas de 1px:
  - no centro expandido e na zona sudoeste, os bairros dos Correios
    (pedaços menores que MIN_KM2 juntam-se ao vizinho com quem têm a maior fronteira);
  - no resto da cidade, os 96 distritos oficiais;
  - os bairros que têm boletim ficam coloridos (cores em BOLETINS).

Fontes:
  - bairros e distritos: repositório github.com/vmvaz1935/bairros-sp (pasta dados/),
    bairros dos Correios traçados a partir do CNEFE 2022 (IBGE), limites do
    OpenStreetMap (licença ODbL — a página traz a atribuição);
  - perímetros dos boletins: realestate/radar/perimetros.json e, desde 22/12/2026,
    realestate/dados/perimetros-novos-boletins.json (que vale sobre o primeiro).

Saída: o trecho entre <!-- MAPA:INICIO --> e <!-- MAPA:FIM --> em realestate/bairros/index.html.

Para pôr um boletim novo no mapa: acrescente o perímetro em radar/perimetros.json,
uma entrada em BOLETINS abaixo e rode de novo:
    pip install shapely
    python3 scripts/gerar-mapa-bairros.py CAMINHO/bairros-sp/dados
"""
import json, math, os, re, sys, unicodedata
from shapely.geometry import shape, Polygon, MultiPolygon
from shapely.ops import unary_union

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DADOS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, '..', 'bairros-sp', 'dados')
PAGINA = os.path.join(RAIZ, 'realestate', 'bairros', 'index.html')

# Distritos desenhados bairro a bairro (centro expandido e zona sudoeste)
NUCLEO = {
    'Pinheiros', 'Alto de Pinheiros', 'Butantã', 'Morumbi', 'Vila Sônia', 'Vila Andrade',
    'Itaim Bibi', 'Jardim Paulista', 'Moema', 'Campo Belo', 'Santo Amaro', 'Vila Mariana',
    'Saúde', 'Perdizes', 'Lapa', 'Barra Funda', 'Consolação', 'Bela Vista', 'República', 'Sé',
    'Liberdade', 'Santa Cecília', 'Bom Retiro', 'Cambuci', 'Vila Leopoldina',
}
MIN_KM2 = 0.22

# Boletins: slug (pasta e chave em perimetros.json), nome, cor da paleta, bairro onde vai o rótulo
BOLETINS = [
    {'k': 'brooklin', 'n': 'Brooklin', 'cor': '#93132D', 'rot': 'Brooklin Paulista'},
    {'k': 'cidadejardim', 'n': 'Cidade Jardim', 'cor': '#8AB4B5', 'rot': 'Cidade Jardim'},
    {'k': 'morumbi', 'n': 'Morumbi', 'cor': '#DAAC92', 'rot': 'Jardim Guedala'},
    # boletins de 12/12/2026: no mapa, rótulo curto ('txt') e, se preciso, deslocado ('dy', em unidades do SVG),
    # para não cobrir os rótulos vizinhos (Cidade Jardim e Brooklin); o nome inteiro fica na lista ao lado
    {'k': 'itaimbibi', 'n': 'Itaim Bibi e Vila Olímpia', 'cor': '#023537', 'rot': 'Itaim Bibi', 'txt': 'Itaim', 'dy': -5},
    {'k': 'vilanovaconceicao', 'n': 'Vila Nova Conceição e Moema', 'cor': '#B97E5E', 'rot': 'Moema', 'txt': 'Moema'},
    {'k': 'pinheiros', 'n': 'Pinheiros e Vila Madalena', 'cor': '#4F8586', 'rot': 'Pinheiros', 'txt': 'Pinheiros'},
    # boletins de 22/12/2026 (eixo sudoeste e entorno do Parque Villa-Lobos)
    {'k': 'jardins', 'n': 'Jardins', 'cor': '#C7A0AE', 'rot': 'Jardim Paulista'},
    {'k': 'altodepinheiros', 'n': 'Alto de Pinheiros', 'cor': '#B9C7A0', 'rot': 'Alto de Pinheiros'},
    {'k': 'vilaleopoldina', 'n': 'Vila Leopoldina e Alto da Lapa', 'cor': '#3E495F', 'rot': 'Vila Leopoldina', 'txt': 'Leopoldina'},
    {'k': 'campobelo', 'n': 'Campo Belo', 'cor': '#9FB3CC', 'rot': 'Campo Belo'},
    {'k': 'altodaboavista', 'n': 'Alto da Boa Vista e Chácara Flora', 'cor': '#3E5F4E', 'rot': 'Alto da Boa Vista', 'txt': 'Alto da Boa Vista'},
    {'k': 'vilaandrade', 'n': 'Vila Andrade e Panamby', 'cor': '#6A4A63', 'rot': 'Vila Andrade', 'txt': 'Vila Andrade'},
]

# Bairros dos Correios que passam do limite do boletim: só o trecho de dentro do perímetro fica colorido
RECORTAR = [('brooklin', 'Santo Amaro')]

# Lista ao lado do mapa: os bairros de cada boletim. O m² sai do próprio boletim (D.kpi.m2 em <boletim>/index.html).
CHAMADA = {
    'brooklin': 'Brooklin Paulista, Cidade Monções, Vila Cordeiro, Chácara Santo Antônio e Granja Julieta',
    'cidadejardim': 'Cidade Jardim, Real Parque, Jardim Panorama e Paineiras do Morumbi',
    'itaimbibi': 'Itaim Bibi, Vila Olímpia e Chácara Itaim',
    'morumbi': 'Morumbi, Jardim Leonor, Jardim Morumbi, Jardim Guedala, Vila Progredior, Caxingui e Instituto de Previdência',
    'pinheiros': 'Pinheiros, Vila Madalena, Jardim das Bandeiras, Sumarezinho e Jardim Paulistano',
    'vilanovaconceicao': 'Vila Nova Conceição, Jardim Luzitânia, Moema, Indianópolis e Vila Uberabinha',
    'jardins': 'Jardim Paulista, Cerqueira César, Jardim América e Jardim Europa',
    'altodepinheiros': 'Alto de Pinheiros, Boaçava, Jardim Universidade Pinheiros e Vila Ida',
    'vilaleopoldina': 'Vila Leopoldina, Vila Hamburguesa, Alto da Lapa e Bela Aliança',
    'campobelo': 'Campo Belo e Vila Congonhas',
    'altodaboavista': 'Alto da Boa Vista, Chácara Flora, Jardim dos Estados, Jardim Petrópolis, Jardim Cordeiro, Chácara Monte Alegre e Jardim Santo Amaro',
    'vilaandrade': 'Vila Andrade, Panamby, Parque do Morumbi, Fazenda Morumbi, Retiro Morumbi e Jardim Dom Bosco',
}


def lista():
    itens = []
    for b in sorted(BOLETINS, key=lambda b: unicodedata.normalize('NFKD', b['n'])):
        arq = os.path.join(RAIZ, 'realestate', b['k'], 'index.html')
        if not os.path.exists(arq):
            print('lista: sem a página', b['k'])
            continue
        D = json.loads(re.search(r'<script id="D" type="application/json">(.*?)</script>', open(arq, encoding='utf-8').read(), re.S).group(1))
        m2 = f"{D['kpi']['m2']:,}".replace(',', '.')
        itens.append(f'          <li class="bol-item" data-k="{b["k"]}" style="--cor:{b["cor"]}"><i class="bol-cor" aria-hidden="true"></i>'
                     f'<h3><a href="../{b["k"]}/">{b["n"]}</a></h3><p class="bol-valor">R$ {m2}</p><p class="bol-chamada">{CHAMADA[b["k"]]}</p></li>')
    return '<ul class="bol-lista">\n' + '\n'.join(itens) + '\n        </ul>'


# Projeção: equiretangular centrada na cidade, 1 unidade ≈ 50 m
LAT0, LNG0 = -23.55, -46.63
K = 2000.0   # unidades por grau de latitude/... 111 km/grau → ~55 m por unidade
COS = math.cos(math.radians(LAT0))


def xy(lng, lat):
    return ((lng - LNG0) * COS * K, (LAT0 - lat) * K)


def km2(g):
    # área em km² aproximada (graus → km)
    return g.area * 111.32 * 111.32 * COS


def aneis(g):
    if isinstance(g, Polygon):
        yield g
    elif isinstance(g, MultiPolygon):
        yield from g.geoms
    elif hasattr(g, 'geoms'):
        for h in g.geoms:
            yield from aneis(h)


def caminho(g, ox, oy, tol):
    g = g.simplify(tol, preserve_topology=True)
    partes = []
    for p in aneis(g):
        if km2(p) < 0.015:          # lascas que sobram do recorte
            continue
        for anel in [p.exterior, *[i for i in p.interiors if km2(Polygon(i)) >= 0.02]]:
            pts = [xy(*c) for c in anel.coords]
            if len(pts) < 4:
                continue
            s = 'M' + 'L'.join(f'{x - ox:.1f},{y - oy:.1f}' for x, y in pts[:-1]) + 'Z'
            partes.append(s)
    return ''.join(partes)


def main():
    bairros = json.load(open(os.path.join(DADOS, 'bairros_sp.geojson'), encoding='utf-8'))['features']
    distritos = json.load(open(os.path.join(DADOS, 'distritos_sp.geojson'), encoding='utf-8'))['features']
    perims = json.load(open(os.path.join(RAIZ, 'realestate', 'radar', 'perimetros.json'), encoding='utf-8'))
    # boletins de 22/12/2026 e áreas ampliadas (fora do arquivo do radar, que só desenha o que foi pesquisado)
    novos = json.load(open(os.path.join(RAIZ, 'realestate', 'dados', 'perimetros-novos-boletins.json'), encoding='utf-8'))
    perims.update({k: v for k, v in novos.items() if not k.startswith('_')})

    D = {f['properties']['distrito']: shape(f['geometry']).buffer(0) for f in distritos}
    cidade = unary_union(list(D.values())).buffer(0.00005).buffer(-0.00005)
    nucleo = unary_union([D[n] for n in NUCLEO]).buffer(0.00003).buffer(-0.00003)

    # 1. bairros recortados ao núcleo
    pecas = []
    for f in bairros:
        g = shape(f['geometry']).buffer(0).intersection(nucleo)
        if g.is_empty or km2(g) < 0.01:
            continue
        pecas.append({'n': f['properties']['bairro'], 'g': g})

    # 2. pedaços pequenos juntam-se ao vizinho de maior fronteira
    while True:
        pecas.sort(key=lambda p: km2(p['g']))
        menor = pecas[0]
        if km2(menor['g']) >= MIN_KM2:
            break
        borda = menor['g'].buffer(0.0002)
        melhor, mx = None, 0
        for p in pecas[1:]:
            if not p['g'].intersects(borda):
                continue
            c = p['g'].intersection(borda).area
            if c > mx:
                melhor, mx = p, c
        pecas.pop(0)
        if melhor is not None:
            melhor['g'] = unary_union([melhor['g'], menor['g']]).buffer(0)

    # nomes repetidos ("Jardim Sílvia (Zona Oeste)") ficam sem o qualificador entre parênteses
    for p in pecas:
        p['n'] = re.sub(r'\s*\((Zona [^)]*|[^)]*)\)$', '', p['n'])
        p['d'] = max(D, key=lambda n: D[n].intersection(p['g']).area if D[n].intersects(p['g']) else 0)

    # 3. boletins: perímetro em lat/lng → polígono
    #    (os perímetros se sobrepõem: Cidade Jardim fica dentro do de Morumbi; o menor, mais específico, vence)
    for b in BOLETINS:
        b['g'] = unary_union([Polygon([(lng, lat) for lat, lng in anel]).buffer(0) for anel in perims[b['k']] if len(anel) > 3])
    # nos Correios, o Alto da Boa Vista faz parte de "Santo Amaro": o trecho dentro do boletim vira um bairro próprio no mapa
    abv = next(b['g'] for b in BOLETINS if b['k'] == 'altodaboavista')
    for p in [p for p in pecas if p['n'] == 'Santo Amaro']:
        dentro = max(aneis(p['g'].intersection(abv)), key=lambda q: q.area)
        p['g'] = p['g'].difference(dentro)
        pecas.append({'n': 'Alto da Boa Vista', 'g': dentro, 'd': p['d']})
    # parte por parte (22/12/2026): um bairro dividido em pedaços separados pode ter só um deles dentro do boletim
    def boletim_de(g):
        achado = None
        for b in sorted(BOLETINS, key=lambda b: -b['g'].area):
            if g.intersection(b['g']).area / g.area >= 0.5:
                achado = b['k']
        return achado
    divididas = []
    for p in pecas:
        grupos = {}
        for parte in aneis(p['g']):
            grupos.setdefault(boletim_de(parte), []).append(parte)
        divididas += [{**p, 'g': unary_union(gs), 'b': k} for k, gs in grupos.items()]
    pecas = divididas
    # bairro grande que só entra em parte no boletim (22/12/2026): nos Correios, o miolo entre a Vila Cordeiro, a Chácara
    # Santo Antônio e a Av. Ver. José Diniz é "Santo Amaro"; fica quase todo fora do Brooklin e o trecho de dentro saía em branco
    for slug, nome in RECORTAR:
        area = next(b['g'] for b in BOLETINS if b['k'] == slug)
        for p in [p for p in pecas if p['n'] == nome and p['b'] is None]:
            dentro = p['g'].intersection(area)
            if km2(dentro) < 0.05:
                continue
            p['g'] = p['g'].difference(area)
            pecas.append({**p, 'g': dentro, 'b': slug})

    for b in BOLETINS if os.environ.get('CONFERIR') else []:
        for p in pecas:
            if p['b'] is None and km2(p['g'].intersection(b['g'])) >= 0.03:
                print('em branco dentro de', b['k'], '|', p['n'], round(km2(p['g'].intersection(b['g'])), 3), 'km²')

    # 4. caixa da cidade
    minx, miny, maxx, maxy = cidade.bounds
    x0, y1 = xy(minx, miny)
    x1, y0 = xy(maxx, maxy)
    pad = 6
    ox, oy = x0 - pad, y0 - pad
    W, H = x1 - x0 + 2 * pad, y1 - y0 + 2 * pad

    # recorte "Bairros com boletim" (enquadramento de abertura): os boletins com pouca folga, em proporção 5:4
    bb = unary_union([b['g'] for b in BOLETINS]).bounds
    nx0, ny1 = xy(bb[0], bb[1])
    nx1, ny0 = xy(bb[2], bb[3])
    cx, cy = (nx0 + nx1) / 2 - ox, (ny0 + ny1) / 2 - oy
    zh = (ny1 - ny0) * 1.22
    zw = max((nx1 - nx0) * 1.22, zh * 1.25)
    zh = zw / 1.25
    zoom = (cx - zw / 2, cy - zh / 2, zw, zh)

    out = []
    out.append(f'<svg class="mapa-svg" id="mapa-svg" viewBox="{zoom[0]:.0f} {zoom[1]:.0f} {zoom[2]:.0f} {zoom[3]:.0f}" data-cidade="0 0 {W:.0f} {H:.0f}" '
               f'data-zoom="{zoom[0]:.0f} {zoom[1]:.0f} {zoom[2]:.0f} {zoom[3]:.0f}" role="img" '
               f'aria-labelledby="mapa-tit mapa-desc" preserveAspectRatio="xMidYMid meet">')
    out.append('<title id="mapa-tit">Mapa de São Paulo por bairros e distritos</title>')
    out.append('<desc id="mapa-desc">A cidade inteira desenhada em linhas finas. No centro expandido e na zona sudoeste '
               'aparecem os bairros; no resto da cidade, os distritos. Os bairros que têm boletim ('
               + ', '.join(b['n'] for b in BOLETINS[:-1]) + ' e ' + BOLETINS[-1]['n'] + ') '
               'estão coloridos e levam ao boletim.</desc>')
    out.append(f'<path class="m-cidade" d="{caminho(cidade, ox, oy, 0.0004)}"/>')

    # distritos fora do núcleo
    out.append('<g class="m-distritos">')
    for nome, g in sorted(D.items()):
        if nome in NUCLEO:
            continue
        out.append(f'<path data-n="{nome}" data-t="distrito" d="{caminho(g, ox, oy, 0.0004)}"/>')
    out.append('</g>')

    # bairros do núcleo
    out.append('<g class="m-bairros">')
    for p in sorted(pecas, key=lambda p: (p['b'] is not None, p['n'])):
        if p['b']:
            continue
        out.append(f'<path data-n="{p["n"]}" data-d="{p["d"]}" d="{caminho(p["g"], ox, oy, 0.00012)}"/>')
    out.append('</g>')

    # bairros com boletim: um link por boletim, com os bairros dentro
    out.append('<g class="m-boletins">')
    rotulos = []
    for b in BOLETINS:
        meus = [p for p in pecas if p['b'] == b['k']]
        uni = unary_union([p['g'] for p in meus])
        out.append(f'<a href="../{b["k"]}/" class="m-boletim" data-k="{b["k"]}" style="--cor:{b["cor"]}" '
                   f'aria-label="Boletim {b["n"]}: {", ".join(p["n"] for p in meus)}">')
        for p in meus:
            out.append(f'<path data-n="{p["n"]}" data-d="{p["d"]}" data-b="{b["n"]}" d="{caminho(p["g"], ox, oy, 0.00012)}"/>')
        out.append(f'<path class="m-contorno" d="{caminho(uni.buffer(0.00002), ox, oy, 0.00012)}"/>')
        out.append('</a>')
        # o rótulo vai no bairro de mesmo nome do boletim, se houver ("Brooklin Paulista" para Brooklin)
        xar = [p for p in meus if p['n'] == b['rot']] or meus
        alvo = max(xar, key=lambda p: p['g'].area)['g']
        alvo = max(aneis(alvo), key=lambda q: q.area)
        c = alvo.centroid if alvo.centroid.within(alvo) else alvo.representative_point()
        cx, cy = xy(c.x, c.y)
        rotulos.append((b.get('txt', b['n']), cx - ox, cy - oy + b.get('dy', 0)))
        print(b['n'], '→', [p['n'] for p in meus])
    out.append('</g>')

    # contorno do núcleo (linha um pouco mais forte, separa bairros de distritos)
    out.append(f'<path class="m-nucleo" d="{caminho(nucleo, ox, oy, 0.0002)}"/>')

    out.append('<g class="m-rotulos" aria-hidden="true">')
    for n, x, y in rotulos:
        out.append(f'<text x="{x:.1f}" y="{y:.1f}">{n}</text>')
    out.append('</g>')
    out.append('</svg>')
    svg = '\n'.join(out)

    # minimapa da home: contorno da cidade e boletins, sem interação
    mini = [f'<svg class="bol-mini" viewBox="0 0 {W:.0f} {H:.0f}" aria-hidden="true" focusable="false">',
            f'<path class="bol-mini-cidade" d="{caminho(cidade, ox, oy, 0.002)}"/>',
            f'<path class="bol-mini-nucleo" d="{caminho(nucleo, ox, oy, 0.0015)}"/>']
    for b in BOLETINS:
        uni = unary_union([p['g'] for p in pecas if p['b'] == b['k']])
        mini.append(f'<path fill="{b["cor"]}" d="{caminho(uni, ox, oy, 0.0005)}"/>')
    mini.append('</svg>')
    for home in (os.path.join(RAIZ, 'realestate', 'index.html'), os.path.join(RAIZ, 'realestate', 'en', 'index.html')):
        h = open(home, encoding='utf-8').read()
        h = re.sub(r'(<!-- MINIMAPA:INICIO -->).*?(<!-- MINIMAPA:FIM -->)', lambda m: m.group(1) + ''.join(mini) + m.group(2), h, flags=re.S)
        open(home, 'w', encoding='utf-8').write(h)

    pag = open(PAGINA, encoding='utf-8').read()
    pag = re.sub(r'(<!-- MAPA:INICIO -->).*?(<!-- MAPA:FIM -->)', lambda m: m.group(1) + '\n' + svg + '\n' + m.group(2), pag, flags=re.S)
    pag = re.sub(r'<ul class="bol-lista">.*?</ul>', lambda _: lista(), pag, count=1, flags=re.S)
    open(PAGINA, 'w', encoding='utf-8').write(pag)
    print(f'{len(pecas)} bairros no núcleo, {96 - len(NUCLEO)} distritos fora; SVG {len(svg) // 1024} KB')


if __name__ == '__main__':
    main()

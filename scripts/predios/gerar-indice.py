#!/usr/bin/env python3
"""Índice de prédios da página "Seu prédio" (realestate/predio/).

Lê as vendas registradas nas guias de ITBI dos perímetros dos boletins (o mesmo arquivo que
alimenta os boletins, gerado pelo motor no computador da Andrea) e grava
realestate/dados/predios.json: para cada prédio, as vendas de apartamentos, flats e salas
comerciais desde 2024, agrupadas pela área da guia (mesma área = mesma planta).

Uso:
    python3 scripts/predios/gerar-indice.py CAMINHO/vendas_perimetros.csv

No computador da Andrea o arquivo fica em
C:\\Users\\aplpe\\matchmaking\\motor_sites_imobiliarios\\dados_itbi\\vendas_perimetros.csv.
Rodar de novo sempre que o motor atualizar as vendas (a cada atualização dos boletins) e publicar.

Privacidade: o índice não leva SQL, complemento, apartamento, andar nem data exata (só mês e ano).
Casas e terrenos ficam de fora (o endereço de uma casa identifica a unidade).
Mesmos filtros dos boletins: compra e venda inteira, valor a partir de R$ 150 mil e não abaixo do
valor venal de referência. Vendas em lote (3 ou mais unidades do mesmo prédio no mesmo dia, como a
venda de um prédio inteiro) entram marcadas e ficam fora das contas.
Microrregião (21/12/2026): cada prédio leva a subárea do boletim em que fica (Brooklin Paulista e Novo,
Lado Berrini, Chácara Santo Antônio, Panorama e Real Parque etc.). O ponto do lote é projetado no mapa
do próprio boletim (D.mapa no index.html) e testado contra os contornos das subáreas (D.mapa.rc, na
ordem de D.sub). A projeção sai de um ajuste afim entre o centro de cada quadra no mapa e a média das
coordenadas das guias daquela quadra; conferido com os 97 prédios que os boletins já classificam.
Só a biblioteca padrão do Python.
"""
import csv
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SAIDA = os.path.join(RAIZ, 'realestate', 'dados', 'predios.json')
PERIMETROS = os.path.join(RAIZ, 'realestate', 'radar', 'perimetros.json')
PERIMETROS_NOVOS = os.path.join(RAIZ, 'realestate', 'dados', 'perimetros-novos-boletins.json')
DESDE = '2024-01-01'
TIPOS = {'apartamento': 'a', 'flat': 'f', 'comercial': 'c'}
USOS_COMERCIAIS = ('ESCRITÓRIO/CONSULTÓRIO EM CONDOMÍNIO',)   # sala em prédio; loja e prédio inteiro ficam fora


def no_poligono(lat, lng, aneis):
    for an in aneis:
        dentro = False
        j = len(an) - 1
        for i in range(len(an)):
            yi, xi = an[i]
            yj, xj = an[j]
            if (yi > lat) != (yj > lat) and lng < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi:
                dentro = not dentro
            j = i
        if dentro:
            return True
    return False


def _pontos(d):
    return [tuple(map(float, p.split(','))) for p in re.findall(r'-?[\d.]+,-?[\d.]+', d)]


def _aneis(d):
    return [pts for pts in (_pontos(t) for t in re.split(r'[Mm]', d)) if len(pts) >= 3]


def _dentro_xy(x, y, aneis):
    dentro = False
    for an in aneis:
        j = len(an) - 1
        for i in range(len(an)):
            xi, yi = an[i]
            xj, yj = an[j]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
                dentro = not dentro
            j = i
    return dentro


def _resolver3(m, v):
    """Resolve o sistema 3×3 m·x = v (eliminação de Gauss)."""
    a = [row[:] + [v[i]] for i, row in enumerate(m)]
    for c in range(3):
        p = max(range(c, 3), key=lambda r: abs(a[r][c]))
        a[c], a[p] = a[p], a[c]
        for r in range(3):
            if r != c:
                f = a[r][c] / a[c][c]
                a[r] = [x - f * y for x, y in zip(a[r], a[c])]
    return [a[i][3] / a[i][i] for i in range(3)]


def mapas_dos_boletins(coords_quadra):
    """Para cada boletim: a projeção (lng, lat) → mapa e os contornos das subáreas."""
    mapas = {}
    for slug in ('brooklin', 'morumbi', 'cidadejardim', 'itaimbibi', 'vilanovaconceicao', 'pinheiros',
                 'jardins', 'altodepinheiros', 'vilaleopoldina', 'campobelo', 'altodaboavista', 'vilaandrade'):
        html = os.path.join(RAIZ, 'realestate', slug, 'index.html')
        if not os.path.exists(html):
            continue
        m = re.search(r'<script id="D" type="application/json">(.*?)</script>', open(html, encoding='utf-8').read(), re.S)
        D = json.loads(m.group(1))
        subs = list(D.get('sub', {}))
        rc = D['mapa'].get('rc') or []
        if not subs or len(subs) != len(rc):
            continue
        pares = []
        for q in D['mapa']['q']:
            ll = coords_quadra.get(q['k'])
            if ll and len(ll) >= 3:
                pts = _pontos(q['d'])
                cx = sum(p[0] for p in pts) / len(pts)
                cy = sum(p[1] for p in pts) / len(pts)
                lat = sum(a for a, _ in ll) / len(ll)
                lng = sum(b for _, b in ll) / len(ll)
                pares.append(((lng, lat, 1.0), (cx, cy)))
        if len(pares) < 30:
            continue
        ata = [[sum(x[i] * x[j] for x, _ in pares) for j in range(3)] for i in range(3)]
        ax = _resolver3(ata, [sum(x[i] * y[0] for x, y in pares) for i in range(3)])
        ay = _resolver3(ata, [sum(x[i] * y[1] for x, y in pares) for i in range(3)])
        mapas[slug] = {'ax': ax, 'ay': ay, 'subs': subs, 'rc': [_aneis(d) for d in rc]}
    return mapas


def subarea(mapas, slug, lat, lng):
    m = mapas.get(slug)
    if not m:
        return ''
    x = m['ax'][0] * lng + m['ax'][1] * lat + m['ax'][2]
    y = m['ay'][0] * lng + m['ay'][1] * lat + m['ay'][2]
    for s, an in zip(m['subs'], m['rc']):
        if _dentro_xy(x, y, an):
            return s
    # fora dos contornos (beira do perímetro): o contorno mais próximo
    return min(zip(m['subs'], m['rc']), key=lambda sa: min((px - x) ** 2 + (py - y) ** 2 for an in sa[1] for px, py in an))[0]


def chave_rua(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().upper()
    return ' '.join(s.split())


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    perim = json.load(open(PERIMETROS, encoding='utf-8'))
    # boletins de 22/12/2026 e as áreas ampliadas do Morumbi e da Vila Nova Conceição (o radar segue com o perímetro antigo)
    perim.update({k: v for k, v in json.load(open(PERIMETROS_NOVOS, encoding='utf-8')).items() if not k.startswith('_')})
    # ordem: o perímetro mais específico primeiro (Cidade Jardim fica dentro do Morumbi)
    ordem = ['cidadejardim', 'morumbi', 'brooklin', 'itaimbibi', 'vilanovaconceicao', 'pinheiros',
             'jardins', 'altodepinheiros', 'vilaleopoldina', 'campobelo', 'altodaboavista', 'vilaandrade']

    vendas = []
    coords_quadra = defaultdict(list)
    with open(sys.argv[1], encoding='utf-8-sig', newline='') as f:
        for r in csv.DictReader(f, delimiter=';'):
            try:
                coords_quadra[r['chave_sq']].append((float(r['latitude']), float(r['longitude'])))
            except ValueError:
                pass
            tipo = r['tipo_imovel']
            if tipo not in TIPOS:
                continue
            if tipo == 'comercial' and not r['uso'].startswith(USOS_COMERCIAIS):
                continue
            if r['data'] < DESDE:
                continue
            try:
                valor = float(r['valor']); vvr = float(r['vvr'] or 0); area = int(float(r['area_construida']))
            except ValueError:
                continue
            if valor < 150000 or (vvr > 0 and valor < vvr) or area <= 0:
                continue
            vendas.append({'chave': (r['chave_sq'], chave_rua(r['logradouro']), r['numero']), 'rua': chave_rua(r['logradouro']),
                           'numero': r['numero'], 'lat': float(r['latitude']), 'lng': float(r['longitude']),
                           'pagina': r['pagina'], 'tipo': TIPOS[tipo], 'ano': r['ano_construcao'], 'data': r['data'],
                           'valor': valor, 'area': area})

    mapas = mapas_dos_boletins(coords_quadra)

    # vendas em lote: 3 ou mais do mesmo prédio no mesmo dia
    no_dia = defaultdict(int)
    for v in vendas:
        no_dia[(v['chave'], v['data'])] += 1

    predios = defaultdict(list)
    for v in vendas:
        predios[v['chave']].append(v)

    ruas = sorted({p[1] for p in predios})
    idx_rua = {r: i for i, r in enumerate(ruas)}
    saida = []
    ultima = max(v['data'] for v in vendas)
    for chave, vs in predios.items():
        v0 = vs[0]
        bairro = next((k for k in ordem if no_poligono(v0['lat'], v0['lng'], perim.get(k, []))), v0['pagina'])
        anos = [int(v['ano']) for v in vs if v['ano'].isdigit()]
        ano = max(set(anos), key=anos.count) if anos else None
        plantas = defaultdict(list)
        for v in sorted(vs, key=lambda x: x['data']):
            lote = 1 if no_dia[(chave, v['data'])] >= 3 else 0
            # mês e ano, valor em milhares de reais, tipo, lote
            plantas[v['area']].append([v['data'][:7].replace('-', ''), round(v['valor'] / 1000), v['tipo'], lote])
        try:
            num = int(v0['numero'])
        except ValueError:
            continue
        saida.append([idx_rua[chave[1]], num, bairro, round(v0['lat'], 5), round(v0['lng'], 5), ano,
                      sorted([[a, ps] for a, ps in plantas.items()], key=lambda x: -len(x[1])),
                      subarea(mapas, bairro, v0['lat'], v0['lng'])])
    saida.sort(key=lambda p: (ruas[p[0]], p[1]))
    dados = {
        'atualizado': date.today().isoformat(),
        'periodo': [DESDE[:7], ultima[:7]],
        'fonte': 'Guias de ITBI pagas, Prefeitura de São Paulo',
        'campos': 'predios: [rua, numero, boletim, lat, lng, ano de construção, plantas, subárea do boletim]; planta: [área da guia em m², vendas]; venda: [AAAAMM, valor em R$ mil, tipo a/f/c, lote 1/0]',
        'ruas': ruas,
        'predios': saida,
    }
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    with open(SAIDA, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
    n_v = sum(len(ps) for p in saida for _, ps in p[6])
    print(f'{len(saida)} prédios, {len(ruas)} ruas, {n_v} vendas de {DESDE[:7]} a {ultima[:7]} → {SAIDA} ({os.path.getsize(SAIDA)//1024} KB)')


if __name__ == '__main__':
    main()

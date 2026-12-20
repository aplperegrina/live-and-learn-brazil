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
Só a biblioteca padrão do Python.
"""
import csv
import json
import os
import sys
import unicodedata
from collections import defaultdict
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SAIDA = os.path.join(RAIZ, 'realestate', 'dados', 'predios.json')
PERIMETROS = os.path.join(RAIZ, 'realestate', 'radar', 'perimetros.json')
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


def chave_rua(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().upper()
    return ' '.join(s.split())


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    perim = json.load(open(PERIMETROS, encoding='utf-8'))
    # ordem: o perímetro mais específico primeiro (Cidade Jardim fica dentro do Morumbi)
    ordem = ['cidadejardim', 'morumbi', 'brooklin', 'itaimbibi', 'vilanovaconceicao', 'pinheiros']

    vendas = []
    with open(sys.argv[1], encoding='utf-8-sig', newline='') as f:
        for r in csv.DictReader(f, delimiter=';'):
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
                      sorted([[a, ps] for a, ps in plantas.items()], key=lambda x: -len(x[1]))])
    saida.sort(key=lambda p: (ruas[p[0]], p[1]))
    dados = {
        'atualizado': date.today().isoformat(),
        'periodo': [DESDE[:7], ultima[:7]],
        'fonte': 'Guias de ITBI pagas, Prefeitura de São Paulo',
        'campos': 'predios: [rua, numero, boletim, lat, lng, ano de construção, plantas]; planta: [área da guia em m², vendas]; venda: [AAAAMM, valor em R$ mil, tipo a/f/c, lote 1/0]',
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

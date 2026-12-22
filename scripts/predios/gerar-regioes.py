#!/usr/bin/env python3
"""Valorização e liquidez por microrregião, para a página "Seu condomínio" (realestate/predio/).

Lê os dados já publicados em cada boletim de bairro (o JSON "D" dentro de realestate/<boletim>/index.html,
gerado pelo motor no computador da Andrea) e grava realestate/dados/regioes.json com, para cada boletim e
para cada subárea dele (Brooklin Paulista e Novo, Lado Berrini, Panorama e Real Parque etc.):
  - a série anual de vendas de apartamentos (liquidez) e do m² da área privativa estimada (valorização),
    de 2021 até o último mês da base;
  - as vendas dos últimos 12 meses e a variação sobre os 12 meses anteriores.
Os números são os mesmos dos boletins: a página não recalcula nada.

O aluguel não entra aqui: a página lê dados/dados-alugueis.json (FipeZap da cidade, 5 anos) e
dados/alugueis-bairros.json (bairros que a Fipe publica no mês).

Uso:
    python3 scripts/predios/gerar-regioes.py
Rodar de novo sempre que os boletins forem atualizados, junto com gerar-indice.py.
Só a biblioteca padrão do Python.
"""
import json
import os
import re
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SAIDA = os.path.join(RAIZ, 'realestate', 'dados', 'regioes.json')
BOLETINS = ['brooklin', 'morumbi', 'cidadejardim', 'itaimbibi', 'vilanovaconceicao', 'pinheiros',
            'jardins', 'altodepinheiros', 'vilaleopoldina', 'campobelo', 'altodaboavista', 'vilaandrade']
MINIMO_VALORIZACAO = 40   # vendas por ano: abaixo disso, a valorização mostrada é a do boletim inteiro


def serie(s):
    return [[r['ano'], r['apto_n'], r['apto_m2']] for r in s]


def kpi(k):
    return {'n': k['n'], 'n_var': k['n_var'], 'm2': k['m2'], 'm2_var': k['m2_var']}


def main():
    saida = {
        'atualizado': date.today().isoformat(),
        'fonte': 'Guias de ITBI pagas, Prefeitura de São Paulo, nos perímetros dos boletins de bairro',
        'campos': 'serie: [ano, vendas de apartamentos, R$/m² da área privativa estimada]; kpi: últimos 12 meses',
        'minimo_valorizacao': MINIMO_VALORIZACAO,
        'boletins': {},
    }
    for slug in BOLETINS:
        html = open(os.path.join(RAIZ, 'realestate', slug, 'index.html'), encoding='utf-8').read()
        D = json.loads(re.search(r'<script id="D" type="application/json">(.*?)</script>', html, re.S).group(1))
        C = json.loads(re.search(r'<script id="C" type="application/json">(.*?)</script>', html, re.S).group(1))
        nomes = C.get('subareas', {})
        fim = D['periodo']['fim']
        b = {
            'nome': D['nome'],
            'periodo': [D['periodo']['inicio'], fim],
            'meses_ultimo_ano': fim % 100,
            'todos': {'nome': nomes.get('todos', {'pt': 'Região toda', 'en': 'Whole area'}), 'serie': serie(D['serie']), 'kpi': kpi(D['kpi'])},
            'subs': {},
        }
        for k, v in D['sub'].items():
            s = serie(v['serie'])
            anos_inteiros = [n for a, n, _ in s if a < fim // 100]
            b['subs'][k] = {
                'nome': nomes.get(k, {'pt': k, 'en': k}),
                'serie': s,
                'kpi': kpi(v['kpi']),
                'valorizacao_da_regiao': bool(anos_inteiros) and min(anos_inteiros) < MINIMO_VALORIZACAO,
            }
            obs = (C.get('sub_obs') or {}).get(k)
            if obs:
                b['subs'][k]['obs'] = obs
        saida['boletins'][slug] = b
    with open(SAIDA, 'w', encoding='utf-8') as f:
        json.dump(saida, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(saida["boletins"])} boletins → {SAIDA} ({os.path.getsize(SAIDA) // 1024} KB)')
    for slug, b in saida['boletins'].items():
        print(' ', slug, b['periodo'], {k: ('região' if s['valorizacao_da_regiao'] else 'própria') for k, s in b['subs'].items()})


if __name__ == '__main__':
    main()

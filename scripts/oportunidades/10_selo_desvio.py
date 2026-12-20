#!/usr/bin/env python3
"""Selo de preço das Oportunidades (20/12/2026).

Grava em realestate/oportunidades/dados/oportunidades.json o campo "desvio" de cada imóvel
(preço pedido ÷ mediana das vendas comparáveis − 1), lido da planilha de referências da triagem
(coluna "Diferença para a mediana", a mesma que o 9_montar_json_faixa_mediana.py grava).
A página mostra o selo "Abaixo do preço de mercado" (até −10%) ou "No preço de mercado" (até +15%);
sem desvio, mostra "Preço conferido com vendas reais". A mediana não aparece na página.

Uso (a planilha fica no computador da Andrea, em Downloads):
    python3 scripts/oportunidades/10_selo_desvio.py "C:/Users/aplpe/Downloads/referencias_oportunidades_2026-12-07.xlsx"
Depois, publicar o JSON e rodar scripts/idiomas (node gerar.mjs --so oportunidades) se a página mudou.
"""
import json
import os
import sys

import pandas as pd

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ARQ = os.path.join(RAIZ, 'realestate', 'oportunidades', 'dados', 'oportunidades.json')


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    t = pd.read_excel(sys.argv[1])
    col_ref = next(c for c in t.columns if 'Ref' in str(c))
    col_d = next(c for c in t.columns if 'mediana' in str(c).lower())
    desvio = {str(r).strip().upper(): float(d) for r, d in zip(t[col_ref], t[col_d]) if pd.notna(d)}
    d = json.load(open(ARQ, encoding='utf-8'))
    n = 0
    for i in d['imoveis']:
        v = desvio.get(i['ref'].upper())
        if v is not None and i.get('avaliacao') == 'motor':
            i['desvio'] = round(v, 3)
            n += 1
    json.dump(d, open(ARQ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    abaixo = sum(1 for i in d['imoveis'] if i.get('desvio', 1) <= -0.10)
    print(f'{n} de {len(d["imoveis"])} imóveis com desvio; {abaixo} com o selo "Abaixo do preço de mercado"')


if __name__ == '__main__':
    main()

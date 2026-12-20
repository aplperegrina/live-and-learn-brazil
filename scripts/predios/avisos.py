#!/usr/bin/env python3
"""Avisos de venda nova no prédio (página "Seu prédio", 20/12/2026).

Depois de atualizar o índice de prédios com as guias de ITBI novas, este script compara o índice
antigo com o novo e monta as mensagens para quem pediu o aviso na página. Ele não envia nada:
grava um CSV com o contato, o idioma e o texto pronto, para a Andrea mandar pelo WhatsApp ou
por e-mail (ou para uma automação, com a aprovação dela).

Uso:
    1. Antes de regravar o índice, guarde uma cópia: cp realestate/dados/predios.json predios-antes.json
    2. Rode scripts/predios/gerar-indice.py com o vendas_perimetros.csv novo.
    3. Baixe o alertas.csv da pasta privada da hospedagem (_dados_boletins/alertas.csv, gerenciador de arquivos).
    4. python3 scripts/predios/avisos.py alertas.csv predios-antes.json realestate/dados/predios.json avisos.csv

Quem pediu para sair: apague a linha dele no alertas.csv da hospedagem.
Só a biblioteca padrão do Python.
"""
import csv
import json
import sys
from collections import Counter

MESES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
MESES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
SITE = 'https://realestate.liveandlearnbrazil.com'


def vendas_por_predio(arq):
    d = json.load(open(arq, encoding='utf-8'))
    out = {}
    for p in d['predios']:
        chave = f"{d['ruas'][p[0]]}|{p[1]}"
        out[chave] = Counter((area, v[0], v[1]) for area, vs in p[6] for v in vs if not v[3])
    return out


def reais(mil, en):
    if mil >= 1000:
        x = f'{mil / 1000:.2f}'
        return f'R$ {x}M' if en else f"R$ {x.replace('.', ',')} mi"
    return f'R$ {mil}k' if en else f'R$ {mil} mil'


def main():
    if len(sys.argv) < 5:
        sys.exit(__doc__)
    alertas, antes, depois, saida = sys.argv[1:5]
    A, B = vendas_por_predio(antes), vendas_por_predio(depois)
    linhas = []
    for r in csv.DictReader(open(alertas, encoding='utf-8')):
        novas = B.get(r['predio'], Counter()) - A.get(r['predio'], Counter())
        if not novas:
            continue
        en = r.get('idioma') == 'en'
        M = MESES_EN if en else MESES_PT
        itens = sorted(novas.elements(), key=lambda x: x[1])
        lista = '\n'.join(
            (f'· {M[int(m[4:]) - 1]} {m[:4]}: {reais(v, True)}, {a} m² plan' if en else f'· {M[int(m[4:]) - 1]}/{m[:4]}: {reais(v, False)}, planta de {a} m²')
            for a, m, v in itens)
        busca = SITE + ('/en/predio/?q=' if en else '/predio/?q=') + r['endereco'].replace(' ', '%20').replace(',', '%2C')
        nome = r.get('nome') or ''
        if en:
            msg = (f"Hi{(' ' + nome) if nome else ''}, this is Andrea Longobardi. New sales were recorded at {r['endereco']} "
                   f"in the City of São Paulo ITBI records:\n{lista}\nAll sales of the building: {busca}\n"
                   "Reply STOP if you no longer want these alerts.")
        else:
            msg = (f"Olá{(', ' + nome) if nome else ''}. Aqui é a Andrea Longobardi. Saíram vendas novas no prédio da {r['endereco']} "
                   f"nas guias de ITBI da Prefeitura:\n{lista}\nTodas as vendas do prédio: {busca}\n"
                   "Se não quiser mais estes avisos, é só responder SAIR.")
        linhas.append({'contato': r['contato'], 'nome': nome, 'idioma': r.get('idioma', 'pt'), 'endereco': r['endereco'],
                       'proprietario': r.get('proprietario', ''), 'vendas_novas': sum(novas.values()), 'mensagem': msg})
    with open(saida, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['contato', 'nome', 'idioma', 'endereco', 'proprietario', 'vendas_novas', 'mensagem'])
        w.writeheader()
        w.writerows(linhas)
    print(f'{len(linhas)} avisos em {saida}')


if __name__ == '__main__':
    main()

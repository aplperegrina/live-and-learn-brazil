#!/usr/bin/env python3
"""SEO e GEO de realestate.liveandlearnbrazil.com (roda todo dia útil, depois da busca de dados).

Boletins de bairro (lista em scripts/idiomas/paginas.json, tipo "boletim"): o gerador dos boletins já
grava título, descrição, canonical, JSON-LD e o texto principal no HTML. Este script completa, em blocos
marcados que ele mesmo troca a cada rodada:
  - na versão em português: imagem de compartilhamento (og:image) e cartão do X/Twitter
    (<!-- seo:cartao -->) e um resumo de abertura com os números do boletim (<!-- seo:resumo -->),
    a resposta direta que buscadores e assistentes de IA citam;
  - nas duas línguas: títulos das telas internas (lugares e enquete) como h2, para haver um só h1.

Página inicial (português na raiz, inglês em /en/): cabeçalho completo entre <!-- seo:inicio --> e
<!-- seo:fim -->, com os textos de scripts/seo-boletins.json ("home").

Seu condomínio (predio/ e en/predio/, desde 21/12/2026): a linha do JSON-LD e a frase da cobertura, com o
período de realestate/dados/predios.json (textos em scripts/seo-boletins.json, "predio").

Páginas feitas à mão (Seu condomínio nas duas línguas, bairros, radar, Oportunidades, o anúncio e Osasco, desde
26/12/2026): título, descrição e cartão de compartilhamento, com os textos de "paginas" do mesmo JSON. Os
boletins em português também recebem título e descrição curtos daqui. Os cartões (1200 x 630) saem de
scripts/cartoes/gerar.py e ficam em realestate/assets/img/compartilhar/.

Na pasta realestate/: robots.txt. O sitemap.xml e o llms.txt saem de scripts/idiomas/gerar.mjs; daqui só sai o
lastmod da home e do Seu condomínio (/, /en/, /predio/, /en/predio/), igual ao dateModified do JSON-LD.

    python3 scripts/seo-boletins.py

O script é idempotente: rodar duas vezes seguidas não muda nada na segunda.
Só usa a biblioteca padrão do Python.
"""
import html
import json
import os
import re
import sys
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA = os.path.join(RAIZ, 'realestate')
CFG = json.load(open(os.path.join(RAIZ, 'scripts', 'seo-boletins.json'), encoding='utf-8'))
BASE = CFG['base'].rstrip('/')
P = CFG['pessoa']

MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto',
         'setembro', 'outubro', 'novembro', 'dezembro']
MESES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']


# ---------- formatação ----------
def nf(v, d=0):
    s = f'{v:,.{d}f}'
    return s.replace(',', '§').replace('.', ',').replace('§', '.')


def reais(v, d=0):
    return 'R$ ' + nf(v, d)


def mil(v):
    if v >= 1e6:
        x = v / 1e6
        return f'R$ {nf(x, 2)} ' + ('milhão' if x < 2 else 'milhões')
    return f'R$ {nf(round(v / 1000))} mil'


def data_pt(iso):
    d = date.fromisoformat(iso[:10])
    return f'{d.day} de {MESES[d.month - 1]} de {d.year}'


def esc(s):
    return html.escape(s, quote=True)


def sem_tags(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s))


def json_ld(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')


# ---------- leitura dos boletins ----------
def bloco_json(h, id_):
    m = re.search(r'<script id="%s" type="application/json">(.*?)</script>' % id_, h, re.S)
    return json.loads(m.group(1))


def tx(o):
    return o if isinstance(o, str) else o.get('pt', '')


# ---------- dados estruturados ----------
# Pessoa, corretora e site saem daqui para a home e para o Seu condomínio, nas duas línguas (21/12/2026).
# identifier, alumniOf e sameAs repetem o que os boletins já publicam no mesmo @id. Em inglês, cargo, nome da
# corretora e biografia são os de /en/brooklin/ (biografia: scripts/idiomas/en/comum.json, agente.bio).
# Vínculo com a imobiliária (worksFor/employee), bairros atendidos (areaServed) e a descrição da corretora
# ficam como estavam até a decisão dela.
def _bio_en():
    try:
        return json.load(open(os.path.join(RAIZ, 'scripts', 'idiomas', 'en', 'comum.json'), encoding='utf-8'))['agente']['bio']
    except Exception:
        return P['bio']


PEN = CFG.get('pessoa_en', {})


def _creci():
    i = P.get('identificador') or {'propertyID': 'CRECI-SP', 'value': P['creci'].replace('CRECI-SP', '').strip()}
    return {'@type': 'PropertyValue', 'propertyID': i['propertyID'], 'value': i['value']}


def pessoa(lg='pt'):
    en = lg == 'en'
    n = {
        '@type': 'Person', '@id': BASE + '/#andrea', 'name': P['nome'], 'jobTitle': PEN.get('cargo', P['cargo']) if en else P['cargo'],
        'description': _bio_en() if en else P['bio'], 'image': BASE + P['foto'], 'telephone': P['telefone'], 'email': P['email'],
        'url': BASE + '/', 'knowsLanguage': P['idiomas'], 'identifier': _creci(),
        'worksFor': {'@type': 'Organization', 'name': P['imobiliaria']},
        'hasCredential': [
            {'@type': 'EducationalOccupationalCredential', 'credentialCategory': 'Registro profissional de corretor de imóveis',
             'name': P['creci'], 'recognizedBy': {'@type': 'Organization', 'name': 'Conselho Regional de Corretores de Imóveis do Estado de São Paulo (CRECI-SP)'}},
            {'@type': 'EducationalOccupationalCredential', 'credentialCategory': 'degree', 'name': P['formacao']},
        ],
    }
    if P.get('especializacao'):
        n['hasCredential'].append({'@type': 'EducationalOccupationalCredential', 'credentialCategory': 'Especialização',
                                   'name': P['especializacao']['nome'],
                                   'recognizedBy': {'@type': 'CollegeOrUniversity', 'name': P['especializacao']['instituicao']}})
    if P.get('alumni'):
        n['alumniOf'] = [{'@type': 'CollegeOrUniversity', 'name': u} for u in P['alumni']]
    if P.get('sameAs'):
        n['sameAs'] = P['sameAs']
    return n


def corretora(lg='pt'):
    n = {
        # RealEstateAgent já é um tipo de LocalBusiness; os dois nomes ficam para os leitores que procuram o nome exato
        '@type': ['RealEstateAgent', 'LocalBusiness'], '@id': BASE + '/#corretora',
        'name': PEN.get('nome_corretora', f"{P['nome']} · {P['cargo']}") if lg == 'en' else f"{P['nome']} · {P['cargo']}",
        'description': P['bio'], 'url': BASE + '/', 'image': BASE + P['foto'],
        'telephone': P['telefone'], 'email': P['email'], 'knowsLanguage': P['idiomas'], 'identifier': _creci(),
        'address': {'@type': 'PostalAddress', 'addressLocality': 'São Paulo', 'addressRegion': 'SP', 'addressCountry': 'BR'},
        'areaServed': [{'@type': 'Place', 'name': f'{a}, São Paulo'} for a in P['areas']],
        'employee': {'@id': BASE + '/#andrea'},
    }
    if P.get('sameAs_corretora'):
        n['sameAs'] = P['sameAs_corretora']
    return n


def empresa():
    """Live & Learn Brazil (29/12/2026): o mesmo nó, com o mesmo @id, do JSON-LD publicado em liveandlearnbrazil.com."""
    return {'@type': 'Organization', '@id': 'https://liveandlearnbrazil.com/#organization', 'name': 'Live & Learn Brazil',
            'url': 'https://liveandlearnbrazil.com/', 'logo': 'https://liveandlearnbrazil.com/img/live-and-learn-brazil-horizontal-light-bronze.svg',
            'email': P['email'], 'telephone': P['telefone'], 'founder': {'@id': BASE + '/#andrea'}}


def site(lg='pt'):
    # o nome do site por língua espera a aprovação dela (S4); até lá, um nome só
    return {'@type': 'WebSite', '@id': BASE + '/#site', 'url': BASE + '/', 'name': 'Boletins imobiliários de São Paulo · Andrea Longobardi',
            'inLanguage': ['pt-BR', 'en'], 'publisher': {'@id': BASE + '/#corretora'}}


# ---------- datas: JSON-LD, meta de data e sitemap com a mesma data (21/12/2026) ----------
SITEMAP = os.path.join(PASTA, 'sitemap.xml')


def lastmod(url):
    """lastmod da entrada `url` no sitemap.xml, ou None."""
    if not os.path.exists(SITEMAP):
        return None
    m = re.search(r'<loc>%s</loc><lastmod>(\d{4}-\d{2}-\d{2})</lastmod>' % re.escape(url), open(SITEMAP, encoding='utf-8').read())
    return m.group(1) if m else None


def gravar_lastmod(datas):
    """Troca só o lastmod das entradas dadas ({url: data}); o resto do sitemap é do scripts/idiomas/gerar.mjs."""
    if not os.path.exists(SITEMAP):
        return
    s = open(SITEMAP, encoding='utf-8').read()
    novo = s
    for url, d in datas.items():
        novo = re.sub(r'(<loc>%s</loc><lastmod>)\d{4}-\d{2}-\d{2}(</lastmod>)' % re.escape(url), r'\g<1>%s\g<2>' % d, novo)
    if novo != s:
        open(SITEMAP, 'w', encoding='utf-8').write(novo)
        print('sitemap.xml: lastmod de ' + ', '.join(u.replace(BASE, '') for u in datas) + ' atualizado')


# ---------- cabeçalho ----------
LIXO_HEAD = [r'<title>.*?</title>', r'<meta name="description"[^>]*>', r'<meta property="og:[^"]*"[^>]*>',
             r'<meta name="twitter:[^"]*"[^>]*>', r'<meta name="author"[^>]*>', r'<meta property="article:[^"]*"[^>]*>']

def trocar_head(h, bloco):
    fim_head = h.index('</head>')
    head, corpo = h[:fim_head], h[fim_head:]
    head = re.sub(r'\n?[ \t]*<!-- seo:inicio.*?<!-- seo:fim -->', '', head, flags=re.S)
    for p in LIXO_HEAD:
        head = re.sub(r'[ \t]*' + p + r'\n?', '', head, flags=re.S)
    m = re.search(r'<meta name="viewport"[^>]*>', head)
    head = head[:m.end()] + '\n' + bloco + head[m.end():]
    return head + corpo


def meta_tags(t):
    linhas = [f'<title>{esc(t["titulo"])}</title>', f'<meta name="description" content="{esc(t["descricao"])}">',
              f'<meta name="author" content="{esc(P["nome"])}">']
    for k, v in t['og']:
        linhas.append(f'<meta property="{k}" content="{esc(v)}">')
    for k, v in t['tw']:
        linhas.append(f'<meta name="{k}" content="{esc(v)}">')
    return linhas


# ---------- título, descrição e cartão de compartilhamento (26/12/2026) ----------
CARTOES = os.path.join(PASTA, 'assets', 'img', 'compartilhar')


def cartao(nome):
    """Endereço, largura e altura de um cartão de realestate/assets/img/compartilhar/."""
    w, a = tamanho_jpg(os.path.join(CARTOES, nome))
    return f'{BASE}/assets/img/compartilhar/{nome}', str(w), str(a)


def cabe(limite, *opcoes):
    """A primeira opção que cabe no limite de caracteres; se nenhuma couber, a última."""
    return next((o for o in opcoes if len(o) <= limite), opcoes[-1])


def titulo_descricao_boletim(D, C):
    """Título (até 60) e descrição (até 160) do boletim em português, com os números do próprio boletim."""
    k, nome, prep = D['kpi'], D['nome'], C.get('prep') or 'no'
    var = ('alta' if k['m2_var'] >= 0 else 'queda') + f" de {nf(abs(k['m2_var']), 1)}%"
    # 29/12/2026, pedido da Andrea: as palavras que compradores e vendedores digitam
    # (sugestões do Google): valor do metro quadrado, quanto vale, comprar, vender
    abre = f'Quanto vale um apartamento {prep} {nome}? {reais(k["m2"])} por m² na mediana, {var} em 12 meses.'
    return (cabe(60, f'Valor do metro quadrado {prep} {nome}: como comprar e vender', f'Valor do metro quadrado {prep} {nome}: compare',
                 f'Valor do metro quadrado {prep} {nome}', f'Valor do m² {prep} {nome}'),
            cabe(160, f'{abre} Veja o preço por quadra e como avaliar o seu imóvel.', f'{abre} Veja o preço por quadra.', abre))


def paginas_a_mao():
    for t in CFG.get('paginas', []):
        arq = os.path.join(PASTA, t['arquivo'])
        if not os.path.exists(arq):
            continue
        h = open(arq, encoding='utf-8', newline='').read()
        fim = h.index('</head>')
        head, corpo = h[:fim], h[fim:]
        head = re.sub(r'[ \t]*<!-- seo:pagina:inicio.*?<!-- seo:pagina:fim -->\n?', '', head, flags=re.S)
        for p in (r'<title>.*?</title>', r'<meta name="description"[^>]*>', r'<meta property="og:[^"]*"[^>]*>', r'<meta name="twitter:[^"]*"[^>]*>'):
            head = re.sub(r'[ \t]*' + p + r'\n?', '', head, flags=re.S)
        en = t['lang'] == 'en'
        if t.get('imagem'):
            img, w, a = cartao(t['imagem'])
        else:
            img, (w, a) = t['imagem_url'], map(str, tamanho_jpg(os.path.join(PASTA, t['imagem_url'].replace(BASE + '/', ''))))
        ot, od = t.get('og_titulo', t['titulo']), t.get('og_descricao', t['descricao'])
        linhas = ['<!-- seo:pagina:inicio · scripts/seo-boletins.py; os textos ficam em scripts/seo-boletins.json, "paginas" -->',
                  f'<title>{esc(t["titulo"])}</title>', f'<meta name="description" content="{esc(t["descricao"])}">']
        linhas += [f'<meta property="{k}" content="{esc(v)}">' for k, v in [
            ('og:type', 'website'), ('og:site_name', t['site']), ('og:locale', 'en_US' if en else 'pt_BR'),
            ('og:locale:alternate', 'pt_BR' if en else 'en_US'), ('og:url', t['url']), ('og:title', ot), ('og:description', od),
            ('og:image', img), ('og:image:width', w), ('og:image:height', a), ('og:image:alt', t['imagem_alt'])] if not (k == 'og:locale:alternate' and t.get('so_pt'))]
        linhas += [f'<meta name="{k}" content="{esc(v)}">' for k, v in [
            ('twitter:card', 'summary_large_image'), ('twitter:title', ot), ('twitter:description', od), ('twitter:image', img)]]
        linhas.append('<!-- seo:pagina:fim -->')
        m = re.search(r'<meta name="viewport"[^>]*>\n', head)
        novo = head[:m.end()] + '\n'.join(linhas) + '\n' + head[m.end():] + corpo
        if novo != h:
            open(arq, 'w', encoding='utf-8', newline='').write(novo)
            print(f"{t['arquivo']}: título e cartão atualizados")
        else:
            print(f"{t['arquivo']}: sem mudança")


# ---------- boletins (modelo de nov/2026) ----------
# Os boletins de hoje já saem do gerador com título, descrição, canonical, JSON-LD (página, dados, FAQ,
# autora e corretora) e o texto principal no HTML. Este script só completa o que falta para buscadores,
# redes e assistentes de IA, em blocos marcados que ele mesmo troca a cada rodada:
#   - imagem de compartilhamento (og:image) e cartão do X/Twitter, na versão em português;
#   - um resumo de abertura em português com os números do boletim (a versão em inglês já tem o dela);
#   - títulos das telas internas (lugares e enquete) como h2, para a página ter um só h1 (pt e en).
REGIAO_VERBO = re.compile(r'\b(ocupa|ocupam|fica|ficam|é|são|reúne|reúnem)\b')


def boletins():
    reg = json.load(open(os.path.join(RAIZ, 'scripts', 'idiomas', 'paginas.json'), encoding='utf-8'))
    return [p['id'] for p in reg['paginas'] if p.get('tipo') == 'boletim']


def foto_cartao(slug):
    reg = json.load(open(os.path.join(RAIZ, 'scripts', 'idiomas', 'paginas.json'), encoding='utf-8'))
    return next((p.get('foto_cartao') for p in reg['paginas'] if p['id'] == slug), None)


def resumo_pt(D, C):
    k, fim = D['kpi'], D['periodo']['fim']
    mes = f'{MESES[fim % 100 - 1]} de {fim // 100}'
    prep = C.get('prep') or 'no'
    nome = D['nome']
    var = ('alta' if k['m2_var'] >= 0 else 'queda') + f" de {nf(abs(k['m2_var']), 1)}%"
    area = tx(C.get('area_desc') or '').strip().rstrip('.')
    if area.startswith('Reúne '):
        area = 'A região deste boletim reúne ' + area[len('Reúne '):]
    elif area and not REGIAO_VERBO.search(area):
        area = 'A região deste boletim reúne ' + area
    lib = re.search(r'\d{2}/\d{2}/\d{4}', tx(C.get('dados_ate') or ''))
    return (
        '<!-- seo:resumo:inicio · scripts/seo-boletins.py -->\n'
        f'<section class="geo-resumo" id="resumo" lang="pt-BR" aria-label="Resumo"><p>'
        f'Nos 12 meses até {mes}, os apartamentos {prep} <b>{esc(nome)}</b>, em São Paulo, foram vendidos pela mediana de '
        f'<b>{reais(k["m2"])} por m²</b> de área privativa estimada, {var} sobre os 12 meses anteriores. '
        f'A Prefeitura registrou cerca de {nf(round(k["por_mes"]))} vendas de apartamentos por mês, com preço mediano de '
        f'{mil(k["ticket"])}.' + (f' {esc(area)}.' if area else '') +
        f'<small>Fonte: guias de ITBI pagas na Prefeitura de São Paulo'
        + (f', dados divulgados em {lib.group(0)}' if lib else '') +
        '. Os números descrevem a região como um todo e não avaliam nenhum imóvel específico.</small></p></section>\n'
        '<!-- seo:resumo:fim -->\n')


def tamanho_jpg(arq):
    """Largura e altura de um JPEG, lidas do cabeçalho (sem bibliotecas de fora)."""
    with open(arq, 'rb') as f:
        if f.read(2) != b'\xff\xd8':
            return None
        while True:
            m = f.read(2)
            if len(m) < 2 or m[0] != 0xFF:
                return None
            n = int.from_bytes(f.read(2), 'big')
            if 0xC0 <= m[1] <= 0xCF and m[1] not in (0xC4, 0xC8, 0xCC):
                f.read(1)
                a, w = int.from_bytes(f.read(2), 'big'), int.from_bytes(f.read(2), 'big')
                return w, a
            f.seek(n - 2, 1)


def cartao_pt(slug, h, D):
    """Imagem de compartilhamento: a primeira foto do bairro com proporção de cartão (entre 1,2:1 e 2:1)."""
    pasta = os.path.join(PASTA, 'assets', 'img', 'bairros')
    fotos = []
    for n in range(1, 10):
        arq = os.path.join(pasta, f'{slug}-{n}.jpg')
        if os.path.exists(arq):
            fotos.append((f'{slug}-{n}.jpg', tamanho_jpg(arq)))
    if not fotos:
        return ''
    escolhida = foto_cartao(slug)   # paginas.json, "foto_cartao" (26/12/2026); sem ela, a regra da proporção
    nome, dim = next((x for x in fotos if x[0] == escolhida),
                     next(((f, d) for f, d in fotos if d and d[0] >= 1000 and 1.2 <= d[0] / d[1] <= 2.0), fotos[0]))
    alt = f"{D['nome']}, São Paulo"
    cred = os.path.join(pasta, f'creditos-{slug}.json')
    if os.path.exists(cred):
        alt = (json.load(open(cred, encoding='utf-8')).get(nome) or {}).get('alt_pt') or alt
    og = lambda k: (re.search(r'<meta property="og:%s" content="([^"]*)"' % k, h) or [None, ''])[1]
    u = f'{BASE}/assets/img/bairros/{nome}'
    linhas = [('property', 'og:site_name', 'Andrea Longobardi · Mercado imobiliário de São Paulo'),
              ('property', 'og:image', u)] + ([('property', 'og:image:width', str(dim[0])),
                                               ('property', 'og:image:height', str(dim[1]))] if dim else []) + [
              ('property', 'og:image:alt', alt),
              ('name', 'twitter:card', 'summary_large_image'), ('name', 'twitter:title', html.unescape(og('title'))),
              ('name', 'twitter:description', html.unescape(og('description'))), ('name', 'twitter:image', u)]
    return ('<!-- seo:cartao:inicio · scripts/seo-boletins.py -->\n' +
            ''.join(f'<meta {a}="{k}" content="{esc(v)}">\n' for a, k, v in linhas) +
            '<!-- seo:cartao:fim -->\n')


def escolas_da_pessoa(h):
    """alumniOf da pessoa do boletim (/#andrea) igual ao da home e do Seu condomínio (seo-boletins.json, "alumni").
    O gerador dos boletins, de fora deste repositório, ainda publica só duas das três escolas (31/12/2026).
    Troca só a lista, no mesmo estilo de JSON do boletim; lista já igual ou ausente: nada muda."""
    if not P.get('alumni'):
        return h
    def trocar(m):
        try:
            if [u.get('name') for u in json.loads(m.group(2))] == P['alumni']:
                return m.group(0)
        except (ValueError, AttributeError):
            return m.group(0)
        return m.group(1) + json.dumps([{'@type': 'CollegeOrUniversity', 'name': u} for u in P['alumni']], ensure_ascii=False)
    if len(re.findall(r'"alumniOf": \[', h)) != 1:
        return h
    return re.sub(r'("alumniOf": )(\[[^\]]*\])', trocar, h, count=1)


def completar_boletim(slug):
    feitos = []
    for pre in ('', 'en/'):
        arq = os.path.join(PASTA, pre, slug, 'index.html')
        if not os.path.exists(arq):
            continue
        h = open(arq, encoding='utf-8').read()
        orig = h
        h = re.sub(r'<h1 (id="(?:t-lg-h|t-pl-h)"[^>]*)>(.*?)</h1>', r'<h2 \1>\2</h2>', h, flags=re.S)
        if not pre:
            h = escolas_da_pessoa(h)   # o inglês copia a lista do português (scripts/idiomas/gerar.mjs)
            D, C = bloco_json(h, 'D'), bloco_json(h, 'C')
            h = re.sub(r'<!-- seo:cartao:inicio.*?<!-- seo:cartao:fim -->\n?', '', h, flags=re.S)
            h = re.sub(r'<!-- seo:resumo:inicio.*?<!-- seo:resumo:fim -->\n?', '', h, flags=re.S)
            for k in ('og:site_name', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt'):
                h = re.sub(r'<meta property="%s" [^>]*>\n?' % re.escape(k), '', h)
            h = re.sub(r'<meta name="twitter:[^"]*" [^>]*>\n?', '', h)
            tit, desc = titulo_descricao_boletim(D, C)
            for p, v in ((r'(<title>).*?(</title>)', tit), (r'(<meta name="description" content=")[^"]*(">)', desc),
                         (r'(<meta property="og:title" content=")[^"]*(">)', tit), (r'(<meta property="og:description" content=")[^"]*(">)', desc)):
                h, n = re.subn(p, lambda m: m.group(1) + esc(v) + m.group(2), h, count=1, flags=re.S)
                if n != 1:
                    raise ValueError(f'cabeçalho sem {p}')
            m = re.search(r'<meta property="og:url"[^>]*>\n?', h)
            if not m:
                raise ValueError('sem og:url no cabeçalho')
            h = h[:m.end()] + cartao_pt(slug, h, D) + h[m.end():]
            alvo = '<main id="boletim-view">'
            if h.count(alvo) != 1:
                raise ValueError(f'"{alvo}" aparece {h.count(alvo)} vezes')
            h = h.replace(alvo, resumo_pt(D, C) + alvo)
        if h != orig:
            open(arq, 'w', encoding='utf-8').write(h)
            feitos.append(pre + slug)
    print(f'{slug}: ' + ('atualizado (' + ', '.join(feitos) + ')' if feitos else 'sem mudança'))


def home(atu_dados):
    """Home do painel: português na raiz (desde 20/12/2026) e inglês em /en/."""
    LINGUAS = {
        'pt': {'arq': os.path.join(PASTA, 'index.html'), 'url': BASE + '/', 'lang': 'pt-BR', 'locale': 'pt_BR',
               'site': 'Andrea Longobardi · Mercado imobiliário de São Paulo'},
        'en': {'arq': os.path.join(PASTA, 'en', 'index.html'), 'url': BASE + '/en/', 'lang': 'en', 'locale': 'en_US',
               'site': 'Live & Learn Brazil · São Paulo Real Estate'},
    }
    # uma data só para a home nas duas línguas: a maior entre a dos dados e o lastmod do sitemap, gravada no
    # JSON-LD, na meta de data e no sitemap (21/12/2026)
    data = max([atu_dados] + [d for d in (lastmod(L['url']) for L in LINGUAS.values()) if d])
    for lg, L in LINGUAS.items():
        if not os.path.exists(L['arq']):
            continue
        h = open(L['arq'], encoding='utf-8').read()
        orig = h
        t = CFG['home'][lg]
        url = L['url']
        img, larg, alt_px = cartao(t['imagem'])
        # trava (21/12/2026): se alguém mudou a descrição direto no HTML, o JSON vale; o aviso aparece no resumo da execução
        m = re.search(r'<meta name="description" content="([^"]*)"', h)
        if m and html.unescape(m.group(1)) != t['descricao']:
            print(f'::warning::home ({lg}): a descrição do HTML difere do JSON; vale o JSON (scripts/seo-boletins.json)')
        grafo = [pessoa(lg), corretora(lg), empresa(), site(lg), {
            '@type': 'WebPage', '@id': url + '#painel', 'url': url, 'name': t['titulo'], 'description': t['descricao'],
            'inLanguage': L['lang'], 'isPartOf': {'@id': BASE + '/#site'}, 'author': {'@id': BASE + '/#andrea'},
            'dateModified': data, 'about': {'@type': 'City', 'name': 'São Paulo'},
        }]
        bloco = '\n'.join(['<!-- seo:inicio · gerado por scripts/seo-boletins.py; os textos ficam em scripts/seo-boletins.json -->'] + meta_tags({
            'titulo': t['titulo'], 'descricao': t['descricao'],
            'og': [('og:type', 'website'), ('og:site_name', L['site']), ('og:locale', L['locale']),
                   ('og:locale:alternate', 'en_US' if lg == 'pt' else 'pt_BR'),
                   ('og:title', t['titulo']), ('og:description', t['descricao']), ('og:url', url), ('og:image', img),
                   ('og:image:width', larg), ('og:image:height', alt_px), ('og:image:alt', t['imagem_alt']),
                   ('og:updated_time', data)],
            'tw': [('twitter:card', 'summary_large_image'), ('twitter:title', t['titulo']), ('twitter:description', t['descricao']), ('twitter:image', img)],
        }) + [f'<script type="application/ld+json">{json_ld({"@context": "https://schema.org", "@graph": grafo})}</script>', '<!-- seo:fim -->'])
        h = trocar_head(h, '  ' + bloco.replace('\n', '\n  '))
        if h != orig:
            open(L['arq'], 'w', encoding='utf-8').write(h)
            print(f'home ({lg}): atualizada')
        else:
            print(f'home ({lg}): sem mudança')
    gravar_lastmod({L['url']: data for L in LINGUAS.values()})


# ---------- Seu condomínio (predio/ e en/predio/), 21/12/2026 ----------
# Regrava só duas coisas das páginas, feitas à mão no resto:
#   - a linha do <script type="application/ld+json">: página e conjunto de dados (textos em
#     scripts/seo-boletins.json, "predio"), mais pessoa, corretora e site, das mesmas funções da home;
#   - na home (index.html e en/index.html), a frase curta dos números sob a busca ("resumo_home"), entre as
#     mesmas marcas;
#   - a frase da cobertura (#cobertura), entre <!-- base:inicio --> e <!-- base:fim -->, com o período da
#     base, os totais de vendas e de condomínios e, em "Ver os bairros", um link para cada boletim. É a frase que o predio.js escrevia depois de carregar.
# O período e a data saem de realestate/dados/predios.json: quando a base muda, a página acompanha.
def predio():
    cfg = CFG.get('predio')
    try:
        base = json.load(open(os.path.join(PASTA, 'dados', 'predios.json'), encoding='utf-8'))
        ini, fim = base['periodo']
        atu = str(base['atualizado'])[:10]
    except Exception as e:
        print(f'predio: sem dados/predios.json legível ({e}); páginas sem mudança')
        return
    if not cfg:
        return
    meses_en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    mes = {'pt': lambda a: f'{MESES_C[int(a[5:7]) - 1]}/{a[:4]}', 'en': lambda a: f'{meses_en[int(a[5:7]) - 1]} {a[:4]}'}
    # uma data só nas duas línguas: a maior entre a da base e o lastmod do sitemap, gravada no JSON-LD e no sitemap
    atu = max([atu] + [d for d in (lastmod(f'{BASE}/{p}predio/') for p in ('', 'en/')) if d])
    datas = {}
    for lg, pre, lang in (('pt', '', 'pt-BR'), ('en', 'en/', 'en')):
        arq = os.path.join(PASTA, pre, 'predio', 'index.html')
        if not os.path.exists(arq):
            continue
        t = cfg[lg]
        url = f'{BASE}/{pre}predio/'
        h = open(arq, encoding='utf-8', newline='').read()   # mantém o fim de linha do arquivo
        orig = h
        pagina = {'@type': 'WebPage', '@id': url + '#pagina', 'url': url, 'name': t['pagina_nome'], 'description': t['pagina_descricao'],
                  'inLanguage': lang, 'isPartOf': {'@id': BASE + '/#site'}, 'author': {'@id': BASE + '/#andrea'},
                  'publisher': {'@id': BASE + '/#corretora'}, 'mainEntity': {'@id': url + '#dados'}, 'dateModified': atu}
        dados = {'@type': 'Dataset', '@id': url + '#dados', 'url': url, 'name': t['dados_nome'], 'description': t['dados_descricao'],
                 'creator': {'@id': BASE + '/#andrea'}, 'publisher': {'@id': BASE + '/#corretora'}, 'isAccessibleForFree': True,
                 'isBasedOn': cfg['fonte'], 'spatialCoverage': {'@type': 'Place', 'name': t['lugar']},
                 'temporalCoverage': f'{ini}/{fim}', 'dateModified': atu, 'inLanguage': lang}
        grafo = [pagina, dados, pessoa(lg), corretora(lg), site(lg)]
        linha = f'<script type="application/ld+json">{json_ld({"@context": "https://schema.org", "@graph": grafo})}</script>'
        if len(re.findall(r'<script type="application/ld\+json">.*?</script>', h, flags=re.S)) != 1:
            print(f'predio ({lg}): NÃO atualizado (esperava um bloco ld+json)')
            continue
        h = re.sub(r'<script type="application/ld\+json">.*?</script>', lambda _: linha, h, flags=re.S)
        nomes = cfg['bairros']
        sep = ' e ' if lg == 'pt' else ' and '
        links = [f'<a href="../{slug}/">{esc(nome)}</a>' for nome, slug in nomes]
        lista = ', '.join(links[:-1]) + sep + links[-1]
        milhar = lambda n: f'{n:,}'.replace(',', '.') if lg == 'pt' else f'{n:,}'
        vendas = sum(len(pl[1]) for p in base['predios'] for pl in p[6])
        frase = t['cobertura'].format(de=mes[lg](ini), ate=mes[lg](fim), bairros=lista, vendas=milhar(vendas),
                                      predios=milhar(len(base['predios'])), n=len(nomes))
        h, n = re.subn(r'(<!-- base:inicio[^>]*-->).*?(<!-- base:fim -->)', lambda m: m.group(1) + frase + m.group(2), h, flags=re.S)
        if n != 1:
            print(f'predio ({lg}): sem as marcas <!-- base:inicio --> e <!-- base:fim --> na cobertura')
        if h != orig:
            open(arq, 'w', encoding='utf-8', newline='').write(h)
            print(f'predio ({lg}): atualizado')
        else:
            print(f'predio ({lg}): sem mudança')
        datas[url] = atu
        # A mesma contagem, sem a lista de bairros, sob a busca que abre a home (31/12/2026): entre as mesmas
        # marcas <!-- base:inicio --> e <!-- base:fim -->. O resto da home não é tocado aqui.
        if t.get('resumo_home'):
            arq_home = os.path.join(PASTA, pre, 'index.html')
            hh = open(arq_home, encoding='utf-8', newline='').read()
            curta = t['resumo_home'].format(ate=mes[lg](fim), vendas=milhar(vendas), predios=milhar(len(base['predios'])), n=len(nomes))
            novo, k = re.subn(r'(<!-- base:inicio[^>]*-->).*?(<!-- base:fim -->)', lambda m: m.group(1) + curta + m.group(2), hh, flags=re.S)
            if k != 1:
                print(f'home ({lg}): sem as marcas <!-- base:inicio --> e <!-- base:fim --> na frase da busca')
            elif novo != hh:
                open(arq_home, 'w', encoding='utf-8', newline='').write(novo)
                print(f'home ({lg}): frase dos números atualizada')
    gravar_lastmod(datas)


MEDICAO = '<script src="/assets/js/medicao.js?v=20261226c" defer></script>'
PAGINAS_MEDICAO = ['', 'bairros/', 'oportunidades/', 'oportunidades/vila-nova-conceicao-330m2/', 'radar/', 'predio/', 'privacidade/',
                   'about/', 'contact/', 'terms/',
                   'brooklin/', 'morumbi/', 'cidadejardim/', 'itaimbibi/', 'vilanovaconceicao/', 'pinheiros/',
                   'jardins/', 'altodepinheiros/', 'vilaleopoldina/', 'campobelo/', 'altodaboavista/', 'vilaandrade/', 'osasco/']


def medicao():
    """Aviso de cookies e pixel da Meta (assets/js/medicao.js, 20/12/2026) em todas as páginas públicas, em
    português e em inglês. A vitrine privada e o matchmaking ficam de fora. Roda sempre, porque um boletim
    regravado pelo modelo volta sem a linha."""
    for lg in ('', 'en/'):
        for c in PAGINAS_MEDICAO:
            arq = os.path.join(PASTA, lg + c, 'index.html')
            if not os.path.exists(arq):
                continue
            h = open(arq, encoding='utf-8').read()
            if 'assets/js/medicao.js' in h or '</head>' not in h:
                continue
            h = h.replace('</head>', '  ' + MEDICAO + '\n</head>', 1)
            open(arq, 'w', encoding='utf-8').write(h)
            print(f'{lg + c or "home"}: medição incluída')


WEBMCP = '<script src="/assets/js/webmcp.js?v=20261229a" defer></script>'


def ferramentas():
    """Ferramentas para assistentes de IA (29/12/2026): api/ferramentas.json é a fonte única. Copia a lista para
    assets/js/webmcp.js e para .well-known/mcp/server-card.json, e põe o webmcp.js nas páginas públicas."""
    lista = json.load(open(os.path.join(PASTA, 'api', 'ferramentas.json'), encoding='utf-8'))['ferramentas']
    arq = os.path.join(PASTA, 'assets', 'js', 'webmcp.js')
    js = open(arq, encoding='utf-8').read()
    novo = re.sub(r'/\* ferramentas:inicio \*/.*?/\* ferramentas:fim \*/',
                  lambda m: '/* ferramentas:inicio */' + json.dumps(lista, ensure_ascii=False, indent=2) + '/* ferramentas:fim */', js, count=1, flags=re.S)
    if novo != js:
        open(arq, 'w', encoding='utf-8', newline='\n').write(novo)
        print('webmcp.js: ferramentas atualizadas')
    arq = os.path.join(PASTA, '.well-known', 'mcp', 'server-card.json')
    texto = open(arq, encoding='utf-8').read()
    cartao_mcp = json.loads(texto)
    cartao_mcp['tools'] = lista
    novo = json.dumps(cartao_mcp, ensure_ascii=False, indent=2) + '\n'
    if novo != texto:
        open(arq, 'w', encoding='utf-8', newline='\n').write(novo)
        print('server-card.json: ferramentas atualizadas')
    for lg in ('', 'en/'):
        for c in PAGINAS_MEDICAO:
            arq = os.path.join(PASTA, lg + c, 'index.html')
            if not os.path.exists(arq):
                continue
            h = open(arq, encoding='utf-8').read()
            if 'assets/js/webmcp.js' in h or '</head>' not in h:
                continue
            open(arq, 'w', encoding='utf-8', newline='\n').write(h.replace('</head>', '  ' + WEBMCP + '\n</head>', 1))
            print(f'{lg + c or "home"}: webmcp incluído')


DATA_INSTITUCIONAL = '2026-12-31'   # mude quando mudar o texto de Sobre ou Contato


def institucionais():
    """Cartão de compartilhamento e JSON-LD de Sobre e Contato (29/12/2026). O texto é escrito à mão no próprio HTML."""
    larg, alt_px = tamanho_jpg(os.path.join(PASTA, P['foto'].lstrip('/')))
    for lg, pre in (('pt', ''), ('en', 'en/')):
        for c, tipo in (('about/', 'AboutPage'), ('contact/', 'ContactPage')):
            arq = os.path.join(PASTA, pre + c, 'index.html')
            h = open(arq, encoding='utf-8').read()
            url = f'{BASE}/{pre}{c}'
            grafo = [pessoa(lg), corretora(lg), empresa(), site(lg), {
                '@type': tipo, '@id': url + '#pagina', 'url': url, 'name': html.unescape(re.search(r'<title>(.*?)</title>', h).group(1)),
                'inLanguage': 'en' if lg == 'en' else 'pt-BR', 'dateModified': DATA_INSTITUCIONAL, 'isPartOf': {'@id': BASE + '/#site'}, 'mainEntity': {'@id': BASE + '/#andrea'}}]
            titulo = grafo[-1]['name']
            desc = html.unescape(re.search(r'<meta name="description" content="([^"]*)"', h).group(1))
            tags = [('property', k, v) for k, v in [
                ('og:type', 'website'), ('og:site_name', 'Andrea Longobardi'), ('og:locale', 'en_US' if lg == 'en' else 'pt_BR'),
                ('og:locale:alternate', 'pt_BR' if lg == 'en' else 'en_US'), ('og:url', url), ('og:title', titulo), ('og:description', desc),
                ('og:image', BASE + P['foto']), ('og:image:width', str(larg)), ('og:image:height', str(alt_px)), ('og:image:alt', P['nome'])]]
            tags += [('name', k, v) for k, v in [('twitter:card', 'summary'), ('twitter:title', titulo), ('twitter:description', desc), ('twitter:image', BASE + P['foto'])]]
            bloco = '\n  '.join(['<!-- seo:inst:inicio · scripts/seo-boletins.py -->'] + [f'<meta {a}="{k}" content="{esc(v)}">' for a, k, v in tags]
                                + [f'<script type="application/ld+json">{json_ld({"@context": "https://schema.org", "@graph": grafo})}</script>', '<!-- seo:inst:fim -->'])
            novo = re.sub(r'<!-- seo:inst:inicio.*?<!-- seo:inst:fim -->', lambda m: bloco, h, count=1, flags=re.S)
            if novo != h:
                open(arq, 'w', encoding='utf-8', newline='\n').write(novo)
                print(f'{pre}{c}: JSON-LD atualizado')


def escrever(nome, texto):
    arq = os.path.join(PASTA, nome)
    antigo = open(arq, encoding='utf-8').read() if os.path.exists(arq) else None
    if antigo != texto:
        open(arq, 'w', encoding='utf-8').write(texto)
        print(f'{nome}: atualizado')


def main():
    try:
        atu_dados = json.load(open(os.path.join(PASTA, 'dados', 'dados-sgs.json'), encoding='utf-8'))['atualizadoEm'][:10]
    except Exception:
        atu_dados = date.today().isoformat()
    # um boletim com HTML diferente do esperado não pode impedir os outros nem a home (20/12/2026)
    falhas = []
    for slug in boletins():
        try:
            completar_boletim(slug)
        except (AssertionError, ValueError, KeyError) as e:
            falhas.append(f'{slug}: {e}')
            print(f'{slug}: NÃO atualizado ({e})')
    home(atu_dados)
    paginas_a_mao()
    predio()
    institucionais()
    medicao()
    ferramentas()

    escrever('robots.txt', '\n'.join([
        '# realestate.liveandlearnbrazil.com',
        '# Boletins imobiliários abertos a buscadores e assistentes de IA.',
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /matchmaking/',
        'Content-Signal: search=yes, ai-input=yes, ai-train=no',
        '',
        f'Sitemap: {BASE}/sitemap.xml',
        '']))

    # sitemap.xml e llms.txt passaram (19/12/2026) para scripts/idiomas/gerar.mjs, que conhece as versões em
    # inglês (/en/) e grava os pares de idioma no sitemap. Rode aquele script depois deste.
    print('sitemap.xml e llms.txt: rode scripts/idiomas/gerar.mjs (node gerar.mjs) para regravar.')
    if falhas:
        sys.exit('boletins não atualizados: ' + '; '.join(falhas))



if __name__ == '__main__':
    main()

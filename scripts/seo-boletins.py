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

Na pasta realestate/: robots.txt. O sitemap.xml e o llms.txt saem de scripts/idiomas/gerar.mjs.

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
def pessoa():
    return {
        '@type': 'Person', '@id': BASE + '/#andrea', 'name': P['nome'], 'jobTitle': P['cargo'],
        'description': P['bio'], 'image': BASE + P['foto'], 'telephone': P['telefone'], 'email': P['email'],
        'url': BASE + '/', 'knowsLanguage': P['idiomas'],
        'worksFor': {'@type': 'Organization', 'name': P['imobiliaria']},
        'hasCredential': [
            {'@type': 'EducationalOccupationalCredential', 'credentialCategory': 'Registro profissional de corretor de imóveis',
             'name': P['creci'], 'recognizedBy': {'@type': 'Organization', 'name': 'Conselho Regional de Corretores de Imóveis do Estado de São Paulo (CRECI-SP)'}},
            {'@type': 'EducationalOccupationalCredential', 'credentialCategory': 'degree', 'name': P['formacao']},
        ],
    }


def corretora():
    return {
        '@type': 'RealEstateAgent', '@id': BASE + '/#corretora', 'name': f"{P['nome']} · {P['cargo']}",
        'description': P['bio'], 'url': BASE + '/', 'image': BASE + P['foto'],
        'telephone': P['telefone'], 'email': P['email'], 'knowsLanguage': P['idiomas'],
        'address': {'@type': 'PostalAddress', 'addressLocality': 'São Paulo', 'addressRegion': 'SP', 'addressCountry': 'BR'},
        'areaServed': [{'@type': 'Place', 'name': f'{a}, São Paulo'} for a in P['areas']],
        'employee': {'@id': BASE + '/#andrea'},
    }


def site():
    return {'@type': 'WebSite', '@id': BASE + '/#site', 'url': BASE + '/', 'name': 'Boletins imobiliários de São Paulo · Andrea Longobardi',
            'inLanguage': ['pt-BR', 'en'], 'publisher': {'@id': BASE + '/#corretora'}}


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
    nome, dim = next(((f, d) for f, d in fotos if d and d[0] >= 1000 and 1.2 <= d[0] / d[1] <= 2.0), fotos[0])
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
            D, C = bloco_json(h, 'D'), bloco_json(h, 'C')
            h = re.sub(r'<!-- seo:cartao:inicio.*?<!-- seo:cartao:fim -->\n?', '', h, flags=re.S)
            h = re.sub(r'<!-- seo:resumo:inicio.*?<!-- seo:resumo:fim -->\n?', '', h, flags=re.S)
            for k in ('og:site_name', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt'):
                h = re.sub(r'<meta property="%s" [^>]*>\n?' % re.escape(k), '', h)
            h = re.sub(r'<meta name="twitter:[^"]*" [^>]*>\n?', '', h)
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
               'site': 'Andrea Longobardi · Mercado imobiliário de São Paulo', 'alt': 'Andrea Longobardi, corretora de imóveis'},
        'en': {'arq': os.path.join(PASTA, 'en', 'index.html'), 'url': BASE + '/en/', 'lang': 'en', 'locale': 'en_US',
               'site': 'Live & Learn Brazil · São Paulo Real Estate', 'alt': 'Andrea Longobardi, real estate broker'},
    }
    foto = BASE + P['foto']
    for lg, L in LINGUAS.items():
        if not os.path.exists(L['arq']):
            continue
        h = open(L['arq'], encoding='utf-8').read()
        orig = h
        t = CFG['home'][lg]
        url = L['url']
        grafo = [pessoa(), corretora(), site(), {
            '@type': 'WebPage', '@id': url + '#painel', 'url': url, 'name': t['titulo'], 'description': t['descricao'],
            'inLanguage': L['lang'], 'isPartOf': {'@id': BASE + '/#site'}, 'author': {'@id': BASE + '/#andrea'},
            'dateModified': atu_dados, 'about': {'@type': 'City', 'name': 'São Paulo'},
        }]
        bloco = '\n'.join(['<!-- seo:inicio · gerado por scripts/seo-boletins.py; os textos ficam em scripts/seo-boletins.json -->'] + meta_tags({
            'titulo': t['titulo'], 'descricao': t['descricao'],
            'og': [('og:type', 'website'), ('og:site_name', L['site']), ('og:locale', L['locale']),
                   ('og:title', t['titulo']), ('og:description', t['descricao']), ('og:url', url), ('og:image', foto),
                   ('og:image:width', '560'), ('og:image:height', '560'), ('og:image:alt', L['alt']),
                   ('article:modified_time', atu_dados)],
            'tw': [('twitter:card', 'summary'), ('twitter:title', t['titulo']), ('twitter:description', t['descricao']), ('twitter:image', foto)],
        }) + [f'<script type="application/ld+json">{json_ld({"@context": "https://schema.org", "@graph": grafo})}</script>', '<!-- seo:fim -->'])
        h = trocar_head(h, '  ' + bloco.replace('\n', '\n  '))
        if h != orig:
            open(L['arq'], 'w', encoding='utf-8').write(h)
            print(f'home ({lg}): atualizada')
        else:
            print(f'home ({lg}): sem mudança')


MEDICAO = '<script src="/assets/js/medicao.js?v=20261221a" defer></script>'
PAGINAS_MEDICAO = ['', 'bairros/', 'oportunidades/', 'oportunidades/vila-nova-conceicao-330m2/', 'radar/', 'predio/', 'privacidade/',
                   'brooklin/', 'morumbi/', 'cidadejardim/', 'itaimbibi/', 'vilanovaconceicao/', 'pinheiros/', 'osasco/']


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
    medicao()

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

#!/usr/bin/env python3
"""Avisa Bing, Yandex, Seznam, Naver e Yep (protocolo IndexNow) das páginas que mudaram.

O índice do Bing alimenta a busca do ChatGPT e o Copilot, então avisar o Bing logo depois de publicar
faz as páginas novas aparecerem mais cedo nesses assistentes. O Google não usa IndexNow: para ele
valem o sitemap.xml e o Search Console.

Uso (o GitHub Actions roda sozinho a cada push em main, em .github/workflows/avisar-buscadores.yml):
    python3 scripts/indexnow.py realestate/brooklin/index.html realestate/index.html ...
    python3 scripts/indexnow.py --todas          # todas as páginas do sitemap

A chave fica no arquivo realestate/c791f4c1cf8429405949bd3ded41bb86.txt (publicado em /c791f4c1cf8429405949bd3ded41bb86.txt).
Só manda páginas que estão no sitemap. Só usa a biblioteca padrão do Python.
"""
import json
import os
import re
import sys
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = 'realestate.liveandlearnbrazil.com'
CHAVE = 'c791f4c1cf8429405949bd3ded41bb86'


def urls_do_sitemap():
    s = open(os.path.join(RAIZ, 'realestate', 'sitemap.xml'), encoding='utf-8').read()
    return re.findall(r'<loc>([^<]+)</loc>', s)


def url_do_arquivo(arq):
    arq = arq.replace('\\', '/')
    if not arq.startswith('realestate/') or not arq.endswith('index.html'):
        return None
    caminho = arq[len('realestate/'):-len('index.html')]
    return f'https://{HOST}/{caminho}'


def main():
    validas = urls_do_sitemap()
    if '--todas' in sys.argv:
        urls = validas
    else:
        urls = sorted({u for u in map(url_do_arquivo, sys.argv[1:]) if u in validas})
    if not urls:
        print('IndexNow: nenhuma página do sitemap mudou; nada a avisar.')
        return
    corpo = json.dumps({'host': HOST, 'key': CHAVE, 'keyLocation': f'https://{HOST}/{CHAVE}.txt',
                        'urlList': urls}).encode()
    req = urllib.request.Request('https://api.indexnow.org/indexnow', data=corpo, method='POST',
                                 headers={'Content-Type': 'application/json; charset=utf-8'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print(f'IndexNow: {len(urls)} páginas avisadas (HTTP {r.status})')
    except urllib.error.HTTPError as e:
        # 202 = recebido; 403 = chave ainda não publicada no site; 422 = página fora do host; 429 = avisos demais
        print(f'IndexNow: HTTP {e.code} {e.reason}')
        sys.exit(1 if e.code not in (202, 429) else 0)
    for u in urls:
        print('  ' + u)


if __name__ == '__main__':
    main()

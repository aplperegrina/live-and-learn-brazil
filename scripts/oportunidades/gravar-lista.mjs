// Imóveis da página Oportunidades gravados no HTML (29/12/2026).
//
//   node scripts/oportunidades/gravar-lista.mjs     → realestate/oportunidades/ e realestate/en/oportunidades/
//
// A lista é montada no navegador a partir de dados/oportunidades.json. Buscadores e assistentes de IA que
// leem o HTML sem executar scripts recebiam "Carregando os imóveis…" na página em português e só os 12
// primeiros na página em inglês. Este script grava os cartões de todos os imóveis, a contagem, os filtros,
// a data e a lista nos dados estruturados, nas duas línguas.
// Os cartões depois do 12º levam a classe op-resto: ficam atrás do botão "Mostrar mais", como sempre.
//
// Não há texto próprio aqui: os cartões saem das funções da própria página (cartao, lista, T, BAIRROS...).
// O JavaScript da página remonta tudo por cima ao carregar, igual a antes.
//
// Rodar SEMPRE que o oportunidades.json ou a página mudar; o scripts/idiomas/gerar.mjs já o chama no fim.
// Rodar duas vezes seguidas não muda nada na segunda. Node 20, sem dependências.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'realestate');
const BASE = 'https://realestate.liveandlearnbrazil.com';
const PESSOA = BASE + '/#andrea';
const DADOS = JSON.parse(readFileSync(path.join(SITE, 'oportunidades', 'dados', 'oportunidades.json'), 'utf8'));
const parar = msg => { console.error('PARADO: ' + msg); process.exit(1); };

/** As funções da página, sem a parte que mexe no documento. */
function funcoesDaPagina(html, lang) {
  const ini = html.indexOf('(() => {\nconst WA = '), fim = html.indexOf('\n// título, descrição e endereço canônico');
  if (ini < 0 || fim < ini) parar(`${lang}: não achei o começo ou o fim das funções da lista no <script> da página`);
  const codigo = html.slice(ini, fim) + `
    DADOS = JSON.parse(ENTRADA);
    return {POR_PAGINA, BAIRROS, TIPOF, FAIXAS, T, tx, esc, lista, cartao, bairrosComImoveis,
      primeiros: n => { DADOS._primeiros = n; }};
  })()`;
  return vm.runInNewContext(codigo, {
    ENTRADA: JSON.stringify(DADOS), URLSearchParams,
    location: { search: '' }, document: { documentElement: { lang } },
  }, { filename: `oportunidades (${lang})` });
}

function trocar(html, re, novo, oque) {
  const n = [...html.matchAll(new RegExp(re.source, re.flags.replace('g', '') + 'g'))].length;
  if (n !== 1) parar(`${oque}: esperava achar 1 vez, achei ${n}`);
  return html.replace(re, (...m) => novo(...m));
}

function gravar(rel, lang) {
  const arq = path.join(SITE, rel, 'index.html');
  const cru = readFileSync(arq, 'utf8'), crlf = cru.includes('\r\n');
  let s = cru.replace(/\r\n/g, '\n');
  const en = lang === 'en', p = funcoesDaPagina(s, lang), { tx, esc, T } = p;
  const { l } = p.lista(), bairros = p.bairrosComImoveis();
  for (const i of l) if (!p.BAIRROS[i.bairro]) parar(`${i.ref}: bairro "${i.bairro}" sem nome em BAIRROS`);

  p.primeiros(3);
  const cartoes = l.map((i, k) => k < p.POR_PAGINA ? p.cartao(i) : p.cartao(i).replace('class="vt-card op-card"', 'class="vt-card op-card op-resto"'));
  s = trocar(s, /(<div class="op-grid" id="op-grid">)[\s\S]*?(<\/div>\n  <div class="op-mais">)/, (_, a, z) => a + cartoes.join('') + z, 'op-grid');
  s = trocar(s, /(<p class="op-conta" id="op-conta"[^>]*>).*?(<\/p>)/, (_, a, z) => a + tx(T.conta)(l.length, '') + z, 'op-conta');
  const resto = l.length - p.POR_PAGINA;
  s = trocar(s, /(<button type="button" class="btn alt" id="op-mais")[^>]*>.*?<\/button>/, (_, a) =>
    resto > 0 ? `${a}>${esc(tx(T.mais)(Math.min(resto, p.POR_PAGINA)))}</button>` : `${a} hidden=""></button>`, 'op-mais');

  const op = (v, t, n) => `<option value="${v}"${v ? '' : ' selected'}>${esc(t)}${n == null ? '' : ` (${n})`}</option>`;
  const selects = {
    'f-bairro': ['', ...bairros].map(b => op(b, b ? p.BAIRROS[b] : en ? 'All neighborhoods' : 'Todos os bairros', l.filter(i => !b || i.bairro === b).length)),
    'f-tipo': p.TIPOF.map(t => op(t.k, tx(t.t))),
    'f-preco': p.FAIXAS.filter(x => !x.f || l.some(i => x.f(i.preco))).map(x => op(x.k, tx(x.t), l.filter(i => !x.f || x.f(i.preco)).length)),
  };
  for (const [id, ops] of Object.entries(selects)) s = trocar(s, new RegExp(`(<select id="${id}">)[\\s\\S]*?(</select>)`), (_, a, z) => a + ops.join('') + z, id);

  // data da seleção; bairro sem imóvel sai do menu, como a página já faz ao carregar
  const [y, m, d] = DADOS.atualizado.split('-').map(Number), quando = lg => new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(lg, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  // a data sai na língua do trecho em que está: a página em português traz também o texto em inglês (so-en),
  // e nele a data saía em português (31/12/2026). Fora de so-pt e so-en vale a língua da página.
  s = s.replace(/(<span class="so-(pt|en)"[^>]*>[^<]*)?(<span data-atualizado(?:="")?>)[^<]*(<\/span>)/g, (_, antes = '', trecho, a, z) =>
    antes + a + quando((trecho ? trecho === 'en' : en) ? 'en-US' : 'pt-BR') + z);
  s = s.replace(/<a class="g"[^>]*? data-menu-bairro="([^"]+)"[^>]*>/g, (a, b) => a.replace(/ hidden(?:="")?(?=[ >])/g, '').replace(/>$/, bairros.includes(b) ? '>' : ' hidden="">'));

  // a lista e a data nos dados estruturados, iguais nas duas línguas
  const u = `${BASE}/${rel}/`, tipo = { casa: 'House', casa_condominio: 'House', casa_vila: 'House', casa_rua_fechada: 'House' };
  s = trocar(s, /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (_, a, json, z) => {
    const ld = JSON.parse(json), pag = (ld['@graph'] || []).find(n => n['@type'] === 'CollectionPage');
    if (!pag) parar(lang + ': não achei a CollectionPage nos dados estruturados');
    pag.dateModified = DADOS.atualizado;
    pag.mainEntity = { '@type': 'ItemList', numberOfItems: l.length, itemListElement: l.map((i, k) => ({
      '@type': 'ListItem', position: k + 1, url: `${u}?ref=${i.ref}`,
      item: { '@type': 'Offer', name: (i.chamada && i.chamada[en ? 'en' : 'pt']) || i.ref, sku: i.ref, price: i.preco, priceCurrency: 'BRL', availability: 'https://schema.org/InStock', seller: { '@id': PESSOA },
        itemOffered: { '@type': tipo[i.tipo] || 'Apartment', floorSize: { '@type': 'QuantitativeValue', value: i.area, unitCode: 'MTK' }, ...(i.dorm ? { numberOfBedrooms: i.dorm } : {}),
          address: { '@type': 'PostalAddress', addressLocality: 'São Paulo', addressRegion: 'SP', addressCountry: 'BR' }, containedInPlace: { '@type': 'Place', name: p.BAIRROS[i.bairro] } } } })) };
    return a + JSON.stringify(ld).replace(/</g, '\\u003c') + z;
  }, 'dados estruturados');

  const novo = crlf ? s.replace(/\n/g, '\r\n') : s;
  if (novo !== cru) writeFileSync(arq, novo);
  console.log(`${lang.padEnd(5)} ${rel.padEnd(18)} ${l.length} imóveis, ${Math.round(Buffer.byteLength(novo) / 1024)} KB${novo === cru ? ' (sem mudança)' : ''}`);
}

gravar('oportunidades', 'pt-BR');
gravar('en/oportunidades', 'en');

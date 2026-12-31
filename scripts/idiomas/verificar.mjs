#!/usr/bin/env node
/*
  Confere as páginas de cada língua, o sitemap e os redirecionamentos.

      node verificar.mjs             no computador: serve realestate/ imitando o .htaccess
      node verificar.mjs --ao-vivo   no site publicado (https://realestate.liveandlearnbrazil.com)

  Para cada URL de paginas.json, em cada língua: responde 200; <html lang> certo; título na língua certa;
  canonical aponta para a própria URL; hreflang com o conjunto completo (pt-BR, en, x-default), igual em todas as
  versões, e cada destino é canônico e responde 200; JSON-LD válido, com inLanguage e dateModified nas páginas
  traduzidas. Confere também o sitemap.xml (XML válido, URLs 200, sem parâmetros, pares de hreflang), o robots.txt
  os redirecionamentos (?lang=en, /en sem a barra) e os arquivos compartilhados em /en/.
  Cada página é conferida no endereço da própria língua, também as que têm um arquivo por língua (/en/, /en/predio/).
  Desde 21/12/2026, na home e no Seu condomínio (/, /en/, /predio/, /en/predio/): números, listas e tabelas do
  painel no HTML, a tabela do dólar completa, a description igual à de scripts/seo-boletins.json, nenhum @id solto
  no JSON-LD, a mesma pessoa (/#andrea) que nos boletins, dateModified igual ao lastmod do sitemap, o mês final e os
  dezesseis links da cobertura (o período inteiro é conferido no temporalCoverage do Dataset), e links para predio/ na home; nas páginas em inglês, nenhum link para a versão em
  português fora do link de idioma. CRECI no corpo e tamanho do título e da descrição saem como aviso.
  Desde 31/12/2026, nenhuma página pode trazer o endereço do servidor local da montagem (127.0.0.1).
  Grava a tabela em .cache/verificacao.md. Sai com erro se algo falhar.
*/
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(AQUI, '..', '..', 'realestate');
const REG = JSON.parse(fs.readFileSync(path.join(AQUI, 'paginas.json'), 'utf8'));
const AO_VIVO = process.argv.includes('--ao-vivo');
const PORTA = 8767;
const BASE_REAL = REG.base.replace(/\/$/, '');
const BASE = AO_VIVO ? BASE_REAL : `http://127.0.0.1:${PORTA}`;
const PREFIXOS = Object.values(REG.idiomas).map(i => i.prefixo).filter(Boolean);
const EN_PAGINAS = REG.paginas.filter(p => !p.fixa && p.idiomas.length > 1).map(p => p.caminho);

// ---------- servidor local que imita o .htaccess de realestate/
const TIPOS = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
function servidor() {
  return http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    const lang = u.searchParams.get('lang');
    if (rel === 'en') { r.writeHead(301, { location: '/en/' }); return r.end(); }   // RewriteRule ^en$ /en/ (a home em inglês mora em /en/ desde 20/12/2026)
    if (lang === 'en' && EN_PAGINAS.includes(rel)) { r.writeHead(301, { location: '/en/' + rel + ([...u.searchParams].length > 1 ? u.search : '') }); return r.end(); }
    if (lang === 'pt' && [...u.searchParams].length === 1) { r.writeHead(301, { location: '/' + rel }); return r.end(); }
    let f = path.join(SITE, rel);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { const pre = PREFIXOS.find(p => rel.startsWith(p)); if (pre && /\.[a-z0-9]+$/i.test(rel)) f = path.join(SITE, rel.slice(pre.length)); }
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
}

// ---------- leitura das páginas
const cache = new Map();
async function busca(u, { seguir = true } = {}) {
  const k = u + seguir;
  if (cache.has(k)) return cache.get(k);
  const sep = u.includes('?') ? '&' : '?';
  const r = await fetch(AO_VIVO && seguir ? u + sep + 'nocache=' + Date.now() : u, { redirect: seguir ? 'follow' : 'manual', headers: { 'user-agent': 'verificar-idiomas/1.0' } });
  const v = { status: r.status, location: r.headers.get('location'), texto: seguir && r.status === 200 ? await r.text() : '' };
  cache.set(k, v);
  return v;
}
const local = u => u.replace(BASE_REAL, BASE);
const real = u => u.replace(BASE, BASE_REAL);
const attr = (tag, a) => { const m = tag.match(new RegExp(`\\b${a}="([^"]*)"`)); return m ? m[1] : null; };
function cabeca(html) {
  const head = html.slice(0, html.indexOf('</head>') + 7);
  const canon = [...head.matchAll(/<link rel="canonical"[^>]*>/g)].map(m => attr(m[0], 'href'));
  const alts = [...head.matchAll(/<link rel="alternate" hreflang="[^"]*"[^>]*>/g)].map(m => [attr(m[0], 'hreflang'), attr(m[0], 'href')]);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]);
  return {
    lang: (html.match(/<html[^>]*\slang="([^"]*)"/) || [])[1],
    titulo: ((head.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim(),
    desc: attr((head.match(/<meta name="description"[^>]*>/) || [''])[0], 'content') || '',
    canon, alts, ld,
    og: /<meta property="og:locale"/.test(head), tw: /<meta name="twitter:card"/.test(head),
  };
}
// língua do título: palavras frequentes de cada língua
const PT_W = /\b(de|do|da|dos|das|no|na|em|e|preço|imóveis|imobiliário|boletim|bairro|bairros|lançamentos|oportunidades|apartamento|empreendimentos|novos|valor|quanto|vale|venda|casa|casas)\b/gi;
const EN_W = /\b(the|of|and|in|by|price|per|market|data|homes|bulletin|bulletins|neighborhood|apartment|new|developments|radar|opportunities|for|to|how|choose|prices|sale|estate|compare|before|you|block)\b/gi;
const linguaDe = t => { const p = (t.match(PT_W) || []).length, e = (t.match(EN_W) || []).length; return p > e ? 'pt' : e > p ? 'en' : '?'; };

// ---------- conferência
const linhas = [], falhas = [];
const falha = (onde, msg) => falhas.push(`${onde}: ${msg}`);
async function conferePagina(pag, lang) {
  // Páginas fixas (home, Seu condomínio, Sobre, Contato) também têm um arquivo por língua: / e /en/ (31/12/2026).
  // Antes a versão em inglês de uma página fixa era conferida no endereço da portuguesa, e falhava sempre.
  const url = BASE_REAL + '/' + REG.idiomas[lang].prefixo + pag.caminho;
  const r = await busca(local(url));
  const c = r.status === 200 ? cabeca(r.texto) : null;
  const res = { url: url.replace(BASE_REAL, ''), status: r.status, ok: {} };
  if (!c) { falha(res.url, `status ${r.status}`); linhas.push(res); return; }
  const esperado = REG.idiomas[lang].html_lang;
  res.ok.lang = c.lang === esperado; if (!res.ok.lang) falha(res.url, `<html lang="${c.lang}">, esperado ${esperado}`);
  res.titulo = c.titulo;
  res.ok.titulo = linguaDe(c.titulo) === lang; if (!res.ok.titulo) falha(res.url, `título não parece ${lang}: ${c.titulo}`);
  res.ok.canon = c.canon.length === 1 && c.canon[0] === url; if (!res.ok.canon) falha(res.url, `canonical ${JSON.stringify(c.canon)}`);
  // hreflang: conjunto esperado e reciprocidade
  const esperadoAlt = [...pag.idiomas.map(l => [REG.idiomas[l].hreflang, BASE_REAL + '/' + REG.idiomas[l].prefixo + pag.caminho]), ['x-default', BASE_REAL + '/' + REG.idiomas[REG.x_default].prefixo + pag.caminho]];
  const norm = a => a.map(x => x.join(' ')).sort().join('|');
  res.ok.hreflang = pag.idiomas.length < 2 ? c.alts.length === 0 : norm(c.alts) === norm(esperadoAlt);
  if (!res.ok.hreflang) falha(res.url, `hreflang ${JSON.stringify(c.alts)}`);
  if (/\?lang=/.test(c.alts.map(a => a[1]).join(' '))) { res.ok.hreflang = false; falha(res.url, 'hreflang aponta para ?lang='); }
  let alvosOk = true;
  for (const [, alvo] of c.alts) {
    const ra = await busca(local(alvo));
    if (ra.status !== 200) { alvosOk = false; falha(res.url, `hreflang ${alvo} responde ${ra.status}`); continue; }
    const ca = cabeca(ra.texto);
    if (ca.canon[0] !== alvo) { alvosOk = false; falha(res.url, `hreflang ${alvo} não é canônica (canonical ${ca.canon[0]})`); }
    if (norm(ca.alts) !== norm(c.alts)) { alvosOk = false; falha(res.url, `hreflang de ${alvo} não é recíproco`); }
  }
  res.ok.alvos = alvosOk;
  // JSON-LD
  let ldOk = true, inLang = false, mod = false;
  for (const b of c.ld) {
    try {
      const j = JSON.parse(b);
      const nos = j['@graph'] || [j];
      if (nos.some(n => n.inLanguage === REG.idiomas[lang].hreflang || (Array.isArray(n.inLanguage) && n.inLanguage.includes(REG.idiomas[lang].hreflang)))) inLang = true;
      if (nos.some(n => n.dateModified)) mod = true;
    } catch (e) { ldOk = false; falha(res.url, 'JSON-LD inválido: ' + e.message); }
  }
  if (lang !== 'pt') {
    if (!inLang) { ldOk = false; falha(res.url, `JSON-LD sem inLanguage "${REG.idiomas[lang].hreflang}"`); }
    if (!mod) { ldOk = false; falha(res.url, 'JSON-LD sem dateModified'); }
    if (!c.og || !c.tw) falha(res.url, 'sem Open Graph ou Twitter Card');
    if (/class="so-pt"/.test(r.texto)) falha(res.url, 'sobrou texto em português (so-pt)');
  }
  res.ok.jsonld = ldOk; res.nld = c.ld.length;
  linhas.push(res);
}

async function confereSitemap() {
  const r = await busca(local(BASE_REAL + '/sitemap.xml'));
  const xml = r.texto;
  const out = { status: r.status, urls: 0, problemas: [] };
  // XML bem formado: abre e fecha as mesmas tags
  const pilha = []; let bem = true;
  for (const m of xml.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([\w:.-]+)[^>]*?(\/?)>/g)) {
    if (m[3]) continue; if (!m[1]) pilha.push(m[2]); else if (pilha.pop() !== m[2]) { bem = false; break; }
  }
  if (!bem || pilha.length) out.problemas.push('XML mal formado');
  if (!/xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/.test(xml)) out.problemas.push('sem xmlns:xhtml');
  const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => ({ loc: (m[1].match(/<loc>([^<]*)<\/loc>/) || [])[1], alts: [...m[1].matchAll(/<xhtml:link rel="alternate" hreflang="([^"]*)" href="([^"]*)"\/>/g)].map(a => [a[1], a[2]]) }));
  out.urls = urls.length;
  for (const u of urls) {
    if (u.loc.includes('?')) out.problemas.push('URL com parâmetro: ' + u.loc);
    const s = await busca(local(u.loc)); if (s.status !== 200) out.problemas.push(`${u.loc} responde ${s.status}`);
    if (u.alts.length && !u.alts.some(a => a[1] === u.loc)) out.problemas.push(`${u.loc} sem hreflang para si mesma`);
  }
  for (const p of out.problemas) falha('sitemap.xml', p);
  return out;
}

async function confereRobots() {
  const r = await busca(local(BASE_REAL + '/robots.txt'));
  const t = r.texto;
  const bloqueados = [];
  for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
    const bloco = t.split(/\n(?=User-agent:)/i).find(b => new RegExp(`User-agent:\\s*${bot}\\b`, 'i').test(b));
    if (bloco && /\nDisallow:\s*\/\s*(\n|$)/i.test(bloco)) bloqueados.push(bot);
  }
  const geral = t.split(/\n(?=User-agent:)/i).find(b => /User-agent:\s*\*/i.test(b)) || '';
  if (/\nDisallow:\s*\/\s*(\n|$)/i.test(geral)) bloqueados.push('* (todos)');
  if (bloqueados.length) falha('robots.txt', 'bloqueia ' + bloqueados.join(', '));
  return { status: r.status, bloqueados, sitemap: /Sitemap:\s*\S+sitemap\.xml/i.test(t) };
}

async function confereRedirecionamentos() {
  const casos = [
    ['/brooklin/?lang=en', 301, '/en/brooklin/'],
    ['/oportunidades/?lang=en', 301, '/en/oportunidades/'],
    ['/oportunidades/vila-nova-conceicao-330m2/?lang=en', 301, '/en/oportunidades/vila-nova-conceicao-330m2/'],
    ['/oportunidades/?bairro=brooklin&lang=en', 301, '/en/oportunidades/?bairro=brooklin&lang=en'],
    ['/brooklin/?lang=pt', 301, '/brooklin/'],
    ['/en', 301, '/en/'],
    ['/en/oportunidades/dados/oportunidades.json', 200, null],
    ['/en/assets/css/boletim.css', 200, null],
    ['/en/radar/perimetros.json', 200, null],
  ];
  const res = [];
  for (const [p, st, dest] of casos) {
    const r = await busca(BASE + p, { seguir: false });
    const loc = r.location ? r.location.replace(BASE_REAL, '').replace(BASE, '') : null;
    const ok = r.status === st && (dest === null || loc === dest);
    if (!ok) falha(p, `esperado ${st}${dest ? ' → ' + dest : ''}, veio ${r.status}${loc ? ' → ' + loc : ''}`);
    res.push({ p, status: r.status, loc, ok });
  }
  return res;
}

// ---------- SEO e GEO da home e do Seu condomínio (21/12/2026)
// As quatro páginas feitas à mão (/, /en/, /predio/, /en/predio/), lidas do disco na cópia local e do site
// publicado com --ao-vivo. Falha: o que já foi aplicado e não pode voltar. Aviso: o que ainda espera a aprovação
// de um texto (CRECI no corpo da página, tamanho do título e da descrição).
const avisos = [];
const aviso = (onde, msg) => avisos.push(`${onde}: ${msg}`);
const QUATRO = [['/', 'pt', 'index.html'], ['/en/', 'en', 'en/index.html'], ['/predio/', 'pt', 'predio/index.html'], ['/en/predio/', 'en', 'en/predio/index.html']];
async function lerArquivo(caminho, arq) {
  if (AO_VIVO) { const r = await busca(BASE_REAL + caminho); return r.status === 200 ? r.texto : null; }
  const f = path.join(SITE, arq);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
}
const desfazer = s => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const corpoSemScripts = h => h.slice(h.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
function nosDe(html) {
  const nos = [];
  for (const b of cabeca(html).ld) { try { const j = JSON.parse(b); nos.push(...(j['@graph'] || [j])); } catch (e) { /* JSON inválido já é falha em conferePagina */ } }
  return nos;
}
/** {'@id'} soltos: referências (objeto só com @id) sem nó com o mesmo @id na página. */
function idsSoltos(nos) {
  const definidos = new Set(), refs = new Set();
  const andar = (v, raiz) => {
    if (Array.isArray(v)) return v.forEach(x => andar(x, false));
    if (!v || typeof v !== 'object') return;
    const chaves = Object.keys(v);
    if (v['@id'] && chaves.length === 1 && !raiz) refs.add(v['@id']);
    else if (v['@id']) definidos.add(v['@id']);
    for (const k of chaves) if (k !== '@id') andar(v[k], false);
  };
  nos.forEach(n => andar(n, true));
  return [...refs].filter(r => !definidos.has(r));
}
const MES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const rotMes = (aaaamm, lang) => lang === 'pt' ? `${MES_PT[+aaaamm.slice(5, 7) - 1]}/${aaaamm.slice(0, 4)}` : `${MES_EN[+aaaamm.slice(5, 7) - 1]} ${aaaamm.slice(0, 4)}`;

async function confereSeoGeo() {
  const cfg = JSON.parse(fs.readFileSync(path.resolve(AQUI, '..', 'seo-boletins.json'), 'utf8'));
  const predios = JSON.parse(AO_VIVO ? (await busca(BASE_REAL + '/dados/predios.json')).texto || '{}' : fs.readFileSync(path.join(SITE, 'dados', 'predios.json'), 'utf8'));
  const sitemap = (await lerArquivo('/sitemap.xml', 'sitemap.xml')) || '';
  const lastmod = u => (sitemap.match(new RegExp(`<loc>${(BASE_REAL + u).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc><lastmod>([\\d-]+)</lastmod>`)) || [])[1];
  const andrea = {};
  for (const [cam, lang, arq] of QUATRO) {
    const h = await lerArquivo(cam, arq);
    if (!h) { falha(cam, 'página não lida'); continue; }
    const c = cabeca(h), nos = nosDe(h), corpo = corpoSemScripts(h), home = !cam.includes('predio');
    // (c) nenhuma referência {'@id'} sem nó na própria página
    const soltos = idsSoltos(nos);
    if (soltos.length) falha(cam, `JSON-LD com @id sem nó na página: ${soltos.join(', ')}`);
    const a = nos.find(n => n['@id'] === BASE_REAL + '/#andrea');
    if (!a) falha(cam, 'JSON-LD sem a pessoa (/#andrea)'); else andrea[cam] = a;
    const datas = [...new Set(nos.filter(n => n.dateModified).map(n => n.dateModified))];
    if (home) {
      // (a) números, tabelas e dólar no HTML entregue
      const vazios = (h.match(/data-valor><\/b>/g) || []).length;
      if (vazios) falha(cam, `${vazios} valor(es) do painel vazio(s) no HTML`);
      const corpos = (h.match(/<tbody/g) || []).length;
      if (corpos < 9) falha(cam, `${corpos} tabela(s) com dados no HTML, esperado 9 ou mais`);
      const dolar = ((h.match(/<article[^>]*aria-labelledby="t-cambio"[\s\S]*?<\/article>/) || [''])[0].match(/<tbody>[\s\S]*?<\/tbody>/) || [''])[0];
      if (!dolar || /<td>—<\/td>/.test(dolar)) falha(cam, 'tabela do dólar sem dados ou com célula —');
      // (b) description igual à do JSON; frase antiga fora
      const d = cfg.home[lang].descricao;
      if (desfazer(c.desc) !== d) falha(cam, 'description diferente de scripts/seo-boletins.json');
      if (h.includes('Quanto o seu prédio vendeu')) falha(cam, "frase antiga 'Quanto o seu prédio vendeu' no HTML");
      // (e) registro profissional no corpo, sem scripts (espera o S3)
      if (!corpo.includes('CRECI-SP 338018-F')) aviso(cam, "'CRECI-SP 338018-F' ainda não aparece no corpo da página (texto à espera de aprovação)");
      // (f) links para o Seu condomínio
      const np = (corpo.match(/href="predio\/"/g) || []).length;
      if (np < 2) falha(cam, `${np} link(s) para predio/ no corpo, esperado 2 ou mais`);
    } else {
      // (d) período do #cobertura igual ao de dados/predios.json; (f) dezesseis links nele
      // O bloco é o que scripts/seo-boletins.py grava entre <!-- base:inicio --> e <!-- base:fim --> dentro de
      // #cobertura (um <div> desde 26/12/2026; antes, um <p>). A frase diz até que mês vai a base ("até out/2026");
      // o mês inicial saiu do texto ("desde 2024" está no título da busca) e continua conferido no Dataset.
      const cob = (h.match(/id="cobertura"[^>]*>\s*<!-- base:inicio[^>]*-->([\s\S]*?)<!-- base:fim -->/) || [])[1] || '';
      const [ini, fim] = predios.periodo || [];
      if (!fim || !cob.includes(rotMes(fim, lang))) falha(cam, `#cobertura sem o mês final de dados/predios.json (${fim})`);
      const nl = (cob.match(/<a href="\.\.\/[a-z]+\/">/g) || []).length;
      if (nl !== 16) falha(cam, `#cobertura com ${nl} link(s) para os boletins, esperado 16`);
      const t = nos.find(n => n['@type'] === 'Dataset');
      if (!t || /\.\./.test(t.temporalCoverage || '..')) falha(cam, 'Dataset sem temporalCoverage fechado');
      else if (ini && t.temporalCoverage !== `${ini}/${fim}`) falha(cam, `Dataset com temporalCoverage ${t.temporalCoverage}, diferente de dados/predios.json (${ini}/${fim})`);
    }
    // (d) dateModified do JSON-LD igual ao lastmod do sitemap
    const lm = lastmod(cam);
    if (datas.length !== 1 || datas[0] !== lm) falha(cam, `dateModified ${JSON.stringify(datas)} diferente do lastmod do sitemap (${lm})`);
    // (g) tamanho do título e da descrição (espera o S9)
    if (c.titulo.length > 65) aviso(cam, `título com ${c.titulo.length} caracteres (até 65)`);
    if (desfazer(c.desc).length > 165) aviso(cam, `description com ${desfazer(c.desc).length} caracteres (até 165)`);
  }
  // (c) a mesma pessoa em todas: identifier, alumniOf e sameAs iguais na home, no Seu condomínio e num boletim
  for (const [cam, arq] of [['/brooklin/', 'brooklin/index.html'], ['/en/brooklin/', 'en/brooklin/index.html']]) {
    const h = await lerArquivo(cam, arq);
    const a = h && nosDe(h).find(n => n['@id'] === BASE_REAL + '/#andrea');
    if (a) andrea[cam] = a; else falha(cam, 'JSON-LD sem a pessoa (/#andrea)');
  }
  const assinatura = a => JSON.stringify(['identifier', 'alumniOf', 'sameAs'].map(k => a[k] ?? null));
  const ref = andrea['/brooklin/'] && assinatura(andrea['/brooklin/']);
  for (const [cam, a] of Object.entries(andrea)) if (ref && assinatura(a) !== ref) falha(cam, 'identifier, alumniOf ou sameAs de /#andrea diferente do boletim do Brooklin');
}

// Nenhuma página em inglês aponta para a raiz (páginas em português que têm versão em inglês), fora do link
// de idioma, que leva hreflang (21/12/2026).
async function confereLinksEn() {
  const comEn = new Set(REG.paginas.filter(p => p.idiomas.includes('en')).map(p => '/' + p.caminho));
  const paginas = [...REG.paginas.filter(p => p.idiomas.includes('en')).map(p => '/en/' + p.caminho), '/en/privacidade/'];
  for (const cam of [...new Set(paginas)]) {
    const h = await lerArquivo(cam, cam.slice(1) + 'index.html');
    if (!h) continue;
    for (const [tag] of corpoSemScripts(h).matchAll(/<a\b[^>]*>/g)) {
      const href = attr(tag, 'href');
      if (!href || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/en/') || /hreflang=/.test(tag)) continue;
      const alvo = href.replace(/[?#].*$/, '');
      if (comEn.has(alvo)) falha(cam, `link para a versão em português (${href}) fora do link de idioma`);
    }
  }
}

// Nenhuma página gravada leva o endereço do servidor local (31/12/2026). O gerar.mjs monta as páginas em
// http://127.0.0.1:8765, e o anúncio punha esse endereço na mensagem dos botões de WhatsApp.
async function confereEnderecoLocal() {
  for (const pag of REG.paginas) for (const l of pag.idiomas) {
    const cam = '/' + REG.idiomas[l].prefixo + pag.caminho;
    const h = await lerArquivo(cam, cam.slice(1) + 'index.html');
    const n = h ? (h.match(/127\.0\.0\.1/g) || []).length : 0;
    if (n) falha(cam, `endereço do servidor local (127.0.0.1) na página, ${n} vez(es)`);
  }
}

// ---------- principal
let srv;
if (!AO_VIVO) { srv = servidor(); await new Promise(r => srv.listen(PORTA, '127.0.0.1', r)); }
try {
  for (const pag of REG.paginas) for (const l of pag.idiomas) await conferePagina(pag, l);
  const sm = await confereSitemap();
  const rb = await confereRobots();
  const rd = await confereRedirecionamentos();
  await confereSeoGeo();
  await confereLinksEn();
  await confereEnderecoLocal();
  const s = v => v === undefined ? '–' : v ? 'ok' : 'FALHA';
  const md = [`# Verificação das línguas · ${AO_VIVO ? 'site publicado' : 'cópia local (servidor que imita o .htaccess)'} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, '',
    '| URL | HTTP | html lang | título na língua | canonical próprio | hreflang recíproco | destinos 200 e canônicos | JSON-LD | Título |',
    '|---|---|---|---|---|---|---|---|---|',
    ...linhas.map(l => `| ${l.url} | ${l.status} | ${s(l.ok.lang)} | ${s(l.ok.titulo)} | ${s(l.ok.canon)} | ${s(l.ok.hreflang)} | ${s(l.ok.alvos)} | ${s(l.ok.jsonld)} (${l.nld ?? 0}) | ${(l.titulo || '').replace(/\|/g, '/').slice(0, 90)} |`),
    '', `**sitemap.xml**: HTTP ${sm.status}, ${sm.urls} URLs, ${sm.problemas.length ? sm.problemas.join('; ') : 'XML válido, todas as URLs 200, sem parâmetros, hreflang em pares'}`,
    `**robots.txt**: HTTP ${rb.status}, ${rb.bloqueados.length ? 'bloqueia ' + rb.bloqueados.join(', ') : 'não bloqueia GPTBot, ClaudeBot, PerplexityBot nem Google-Extended'}${rb.sitemap ? ', aponta o sitemap' : ''}`,
    '', '| Redirecionamento / arquivo | HTTP | Destino | |', '|---|---|---|---|',
    ...rd.map(r => `| ${r.p} | ${r.status} | ${r.loc || ''} | ${r.ok ? 'ok' : 'FALHA'} |`),
    '', falhas.length ? '## Falhas\n\n' + falhas.map(f => '- ' + f).join('\n') : 'Nenhuma falha.', '',
    ...(avisos.length ? ['## Avisos (não contam como falha)', '', ...avisos.map(a => '- ' + a), ''] : [])];
  fs.mkdirSync(path.join(AQUI, '.cache'), { recursive: true });
  fs.writeFileSync(path.join(AQUI, '.cache', 'verificacao.md'), md.join('\n'));
  console.log(md.join('\n'));
  if (falhas.length) process.exitCode = 1;
} finally { if (srv) srv.close(); }

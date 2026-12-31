#!/usr/bin/env node
/*
  Gera as versões traduzidas das páginas de realestate.liveandlearnbrazil.com (hoje só /en/)
  a partir das páginas em português, e acerta o que as duas línguas têm em comum.

  Uso, a partir de SITE 2/scripts/idiomas (na primeira vez: npm install):
      node gerar.mjs                 todas as páginas e línguas de paginas.json
      node gerar.mjs --so brooklin   só as páginas indicadas (ids separados por vírgula)
      node gerar.mjs --sem-render    só normaliza as páginas em português, o sitemap e o llms.txt

  Rodar de novo SEMPRE que uma página em português mudar (boletim novo ou atualizado, triagem das
  Oportunidades, mudança no anúncio, no mapa de bairros ou no radar). O script é idempotente.

  O que ele faz, para cada página de paginas.json:
    1. Na página em português (realestate/<caminho>index.html): fixa o idioma pela própria página
       (sem ?lang= nem localStorage), troca o seletor de idioma por links normais, acerta canonical e
       hreflang (pt-BR, en, x-default) e tira do JavaScript os "?lang=en" que ele punha nos links.
    2. Monta a fonte em inglês: a mesma página com <html lang="en"> e as trocas de texto de
       en/comum.json e en/<id>.json (correções de tradução e textos que só existiam em português).
       Cada troca precisa achar o trecho exato o número de vezes previsto; se o português mudou,
       o script PARA e diz qual tradução atualizar (como o gerar-zh.py da home).
    3. Abre a fonte no Edge sem janela, num servidor local que imita o .htaccess do site, espera o
       JavaScript montar a página em inglês e grava o HTML já montado em realestate/en/<caminho>.
       Assim o servidor entrega o texto em inglês sem depender de JavaScript; o JavaScript continua
       funcionando por cima (mapa, calculadoras, filtros).
    4. Refaz o <head> em inglês: title, description, Open Graph, Twitter Card, canonical, hreflang e
       dados estruturados (JSON-LD) com inLanguage "en".
    5. Regrava realestate/sitemap.xml (com xhtml:link de cada par) e realestate/llms.txt.

  Arquivos de dados (fotos, JSON, CSS, JS, PHP) não são copiados para /en/: o .htaccess de realestate/
  serve /en/<arquivo> a partir de /<arquivo>. O servidor local daqui faz o mesmo.
*/
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const SITE = path.join(RAIZ, 'realestate');
const CACHE = path.join(AQUI, '.cache');
const REG = JSON.parse(fs.readFileSync(path.join(AQUI, 'paginas.json'), 'utf8'));
const BASE = REG.base.replace(/\/$/, '');
const PORTA = 8765;
const LOCAL = `http://127.0.0.1:${PORTA}`;   // servidor local da montagem; na página gravada vira BASE

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] || '') : null; };
const SO = opt('--so') ? opt('--so').split(',').map(s => s.trim()).filter(Boolean) : null;
const SEM_RENDER = args.includes('--sem-render');
const LINGUAS = (opt('--lang') ? opt('--lang').split(',') : Object.keys(REG.idiomas).filter(l => l !== 'pt'));

const erros = [];
const parar = msg => { console.error('\nPARADO: ' + msg); process.exit(1); };
const ler = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const gravar = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const url = (lang, pag) => BASE + '/' + REG.idiomas[lang].prefixo + pag.caminho;
const arquivo = (lang, pag) => path.join(SITE, REG.idiomas[lang].prefixo, pag.caminho, 'index.html');
const geradas = REG.paginas.filter(p => !p.fixa);
const alvo = geradas.filter(p => !SO || SO.includes(p.id));
if (SO) for (const id of SO) if (!geradas.some(p => p.id === id)) parar(`página "${id}" não está em paginas.json`);

// ------------------------------------------------------------------ textos de cada língua
function textos(lang, pag) {
  const pasta = path.join(AQUI, lang);
  const comum = fs.existsSync(path.join(pasta, 'comum.json')) ? JSON.parse(ler(path.join(pasta, 'comum.json'))) : {};
  const prop = fs.existsSync(path.join(pasta, pag.id + '.json')) ? JSON.parse(ler(path.join(pasta, pag.id + '.json'))) : {};
  const trocas = [];
  for (const g of comum.grupos || []) if (!g.tipos || g.tipos.includes(pag.tipo)) trocas.push(...(g.trocas || []).map(t => ({ ...t, origem: `${lang}/comum.json (${g.nome})` })));
  trocas.push(...(prop.trocas || []).map(t => ({ ...t, origem: `${lang}/${pag.id}.json` })));
  return { trocas, cabeca: prop.cabeca || {}, extra: prop, comum };
}

// Aplica as trocas. Cada troca é {de, para, n}: n = número exato de ocorrências (padrão 1) ou "*" (1 ou mais).
// A troca vale para a fonte em inglês; o português fica intacto.
function aplicarTrocas(s, trocas, pag) {
  for (const t of trocas) {
    if (t.re) {
      const re = new RegExp(t.re, (t.flags || '') + 'g');
      const c = (s.match(re) || []).length;
      const n = t.n ?? '*';
      if (n === '*' ? c < 1 : c !== n) { erros.push(`${pag.id}: a expressão não achou o trecho (${c}x, esperado ${n}) em ${t.origem}:\n    ${t.re.slice(0, 160)}`); continue; }
      s = s.replace(re, t.para).replace(/\{\{mes:([a-zç]+)\}\}/g, (_, m) => MESES_EN[MESES_PT.indexOf(m)] || m);
      continue;
    }
    const c = s.split(t.de).length - 1;
    if (c === 0 && t.opcional) continue;   // trecho que só algumas páginas do grupo têm
    const n = t.n ?? 1;
    if (n === '*' ? c < 1 : c !== n) {
      erros.push(`${pag.id}: o trecho mudou ou se repete (${c}x, esperado ${n}) em ${t.origem}:\n    ${t.de.slice(0, 160)}`);
      continue;
    }
    s = s.split(t.de).join(t.para);
  }
  return s;
}

// ------------------------------------------------------------------ normalização (português e fonte das outras línguas)
// Cada regra: [padrão, substituição]. Padrões que não existem são ignorados (a página já pode estar normalizada).
const REGRAS_JS = [
  // boletins: idioma vinha do localStorage e de ?lang=
  [/let L = 'pt';\s*try \{ const s = localStorage\.getItem\('lang'\); if \(s === 'en' \|\| s === 'pt'\) L = s; \} catch \(e\) \{\}\s*\{ const q = new URLSearchParams\(location\.search\)\.get\('lang'\); if \(q === 'en' \|\| q === 'pt'\) L = q; \}/,
    "let L = document.documentElement.lang === 'en' ? 'en' : 'pt'; // idioma fixo pela página (scripts/idiomas)"],
  [/try \{ localStorage\.setItem\('lang', L\); \} catch \(e\) \{\} /g, ''],
  // Oportunidades
  [/let L = Q\.get\('lang'\) === 'en' \? 'en' : 'pt';/, "let L = document.documentElement.lang === 'en' ? 'en' : 'pt'; // idioma fixo pela página (scripts/idiomas)"],
  [/ if \(en\) q\.set\('lang', 'en'\);/g, ''],
  [/ if \(L === 'en'\) q\.set\('lang', 'en'\);/g, ''],
  [/\$\{en \? '&lang=en' : ''\}/g, ''],
  [/canon\.href = 'https:\/\/realestate\.liveandlearnbrazil\.com\/oportunidades\/' \+ \(q\.toString\(\) \? '\?' \+ q : ''\);/,
    "canon.href = 'https://realestate.liveandlearnbrazil.com' + location.pathname; // página com ?bairro= tem canonical na página base (scripts/idiomas)"],
  // anúncio
  [/let L = new URLSearchParams\(location\.search\)\.get\('lang'\) === 'en' \? 'en' : 'pt';/, "let L = document.documentElement.lang === 'en' ? 'en' : 'pt'; // idioma fixo pela página (scripts/idiomas)"],
  [/const link = BASE \+ \(L === 'en' \? '\?lang=en' : ''\);/, 'const link = BASE;'],
  [/if \(L === 'en'\) u\.searchParams\.set\('lang', 'en'\); else u\.searchParams\.delete\('lang'\);/, "u.searchParams.delete('lang');"],
];

const CSS_SELETOR = `<style id="idiomas-css">
.lang a{display:inline-flex;align-items:center;background:transparent;color:#fff;font:700 15px/1 var(--narrow);padding:8px 14px;min-height:44px;letter-spacing:.12em;text-decoration:none}
.lang a[aria-current]{background:var(--champ);color:var(--slate)}
.lang a:focus-visible{outline:2px solid #C3D9F8;outline-offset:-2px}.lang a[aria-current]:focus-visible{outline-color:var(--slate)}
.idioma .seg a{display:inline-flex;align-items:center;font:700 16px/1 var(--texto);color:#fff;border-radius:22px;min-height:44px;padding:0 18px;letter-spacing:.02em;text-decoration:none}
.idioma .seg a[aria-current]{background:var(--rose);color:var(--petroleo)}
.idioma .seg a .sig{font-size:12px;letter-spacing:.14em;margin-right:6px;opacity:.85}
@media (max-width:560px){.idioma .seg a{padding:0 14px;font-size:15px}}
.idioma-links{display:inline-flex;gap:10px;align-items:center}
.idioma-link{font:700 13px/1 var(--fonte-menu,inherit);letter-spacing:.08em;text-transform:uppercase;text-decoration:underline;text-underline-offset:3px;color:inherit;padding:10px 4px;min-height:40px;display:inline-flex;align-items:center}
.geo-resumo{max-width:62rem;margin:0 auto;padding:18px max(20px,env(safe-area-inset-left,0px)) 4px;font:400 17px/1.6 var(--sans,inherit);color:var(--ink2,inherit)}
.geo-resumo b{font-weight:700;color:var(--ink,inherit)}
.geo-resumo small{display:block;margin-top:6px;font-size:13.5px;color:var(--muted,inherit)}
</style>`;

function seletor(lang, pag, estilo) {
  const ls = pag.idiomas;
  if (estilo === 'seg') {
    return `<span class="seg">` + ls.map(l => `<a href="/${REG.idiomas[l].prefixo}${pag.caminho}" hreflang="${REG.idiomas[l].hreflang}" lang="${REG.idiomas[l].html_lang}" data-l="${l}"${l === lang ? ' aria-current="page"' : ''}><span class="sig">${REG.idiomas[l].sig}</span>${REG.idiomas[l].nome}</a>`).join('') + `</span>`;
  }
  return `<span class="lang" role="group" aria-label="Idioma / Language">` + ls.map(l => `<a href="/${REG.idiomas[l].prefixo}${pag.caminho}" hreflang="${REG.idiomas[l].hreflang}" lang="${REG.idiomas[l].html_lang}" data-l="${l}"${l === lang ? ' aria-current="page"' : ''}>${REG.idiomas[l].seletor}</a>`).join('') + `</span>`;
}

// Páginas sem seletor de idioma próprio (mapa de bairros, radar): um link para cada outra língua,
// posto antes do marcador definido em paginas.json ("seletor_antes").
function seletorSimples(lang, pag) {
  return `<span class="idioma-links">` + (pag.seletor_prefixo || '') + pag.idiomas.filter(l => l !== lang).map(l => `<a class="idioma-link" href="/${REG.idiomas[l].prefixo}${pag.caminho}" hreflang="${REG.idiomas[l].hreflang}" lang="${REG.idiomas[l].html_lang}">${REG.idiomas[l].nome}</a>`).join('') + `</span><!--/idioma-links-->`;
}

function blocoHreflang(pag) {
  const ls = pag.idiomas;
  return '<!-- idiomas:inicio (scripts/idiomas/gerar.mjs) -->\n' +
    ls.map(l => `<link rel="alternate" hreflang="${REG.idiomas[l].hreflang}" href="${url(l, pag)}">`).join('\n') +
    `\n<link rel="alternate" hreflang="x-default" href="${url(REG.x_default, pag)}">\n<!-- idiomas:fim -->`;
}

function normalizar(s, lang, pag) {
  for (const [p, r] of REGRAS_JS) s = s.replace(p, r);
  // <html lang>
  s = s.replace(/<html lang="[^"]*"/, `<html lang="${REG.idiomas[lang].html_lang}"`);
  // seletor de idioma: botões (ou links de uma geração anterior) viram links
  s = s.replace(/<span class="lang" role="group" aria-label="Idioma \/ Language">.*?<\/span>/s, () => seletor(lang, pag));
  s = s.replace(/<span class="seg">(?:<button type="button" data-l=.*?<\/button>|<a href=.*?<\/a>)+<\/span>/s, () => seletor(lang, pag, 'seg'));
  if (pag.seletor_antes) {
    s = s.replace(/<span class="idioma-links">[\s\S]*?<!--\/idioma-links-->|<span class="idioma-links">(?:<a [^>]*>[^<]*<\/a>)*<\/span>/, '');
    if (!s.includes(pag.seletor_antes)) erros.push(`${pag.id}: não achei o lugar do seletor de idioma (${pag.seletor_antes})`);
    else s = s.replace(pag.seletor_antes, seletorSimples(lang, pag) + pag.seletor_antes);
  }
  // CSS do seletor e do resumo
  s = s.replace(/<style id="idiomas-css">.*?<\/style>\n?/s, '');
  s = s.replace('</head>', CSS_SELETOR + '\n</head>');
  // canonical e hreflang
  s = s.replace(/<!-- idiomas:inicio.*?<!-- idiomas:fim -->\n?/s, '');
  s = s.replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">\n?/g, '');
  if (/<link rel="canonical"[^>]*>/.test(s)) s = s.replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url(lang, pag)}">\n` + blocoHreflang(pag));
  else s = s.replace('</title>', `</title>\n<link rel="canonical" href="${url(lang, pag)}">\n` + blocoHreflang(pag));
  return s;
}

// ------------------------------------------------------------------ servidor local (imita o .htaccess de realestate/)
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const PREFIXOS = Object.values(REG.idiomas).map(i => i.prefixo).filter(Boolean);
async function doSite(rel) {
  // Arquivo que só existe no servidor (fora do repositório: radar/empreendimentos.json, quadras.json, ícones do mapa).
  const f = path.join(CACHE, 'site', rel);
  if (fs.existsSync(f)) return f;
  try {
    const r = await fetch(BASE + '/' + rel);
    if (!r.ok) return null;
    gravar(f, '');
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    return f;
  } catch { return null; }
}
function servidor() {
  return http.createServer(async (q, r) => {
    let rel = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/+/, '');
    let f = path.join(SITE, rel);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) {
      // /en/<arquivo com extensão> → /<arquivo> (regra do .htaccess)
      const pre = PREFIXOS.find(p => rel.startsWith(p));
      if (pre && /\.[a-z0-9]+$/i.test(rel) && !rel.endsWith('.html')) { rel = rel.slice(pre.length); f = path.join(SITE, rel); }
    }
    if (!fs.existsSync(f) && /\.[a-z0-9]+$/i.test(rel) && !rel.endsWith('.html')) f = await doSite(rel) || f;
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    if (f.endsWith('.php')) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
}

// ------------------------------------------------------------------ montagem no navegador
// Conteúdo desenhado pelo JavaScript que não serve como texto (mapa de quadras, lista de ruas).
// Fica vazio no HTML gravado; o JavaScript da página desenha de novo ao abrir.
const LIMPAR = {
  boletim: ['#quadras', '#stl', '#streets', '#lug', '#pois', '#bound', '#g-grad', '#v4-mapa'],
  bairros: [],
  oportunidades: [],
  anuncio: [],
  radar: ['#map', '#cardBody', '#listBody'],
};

// Arquivos que faltam também no site em português (não são problema da tradução): ícones do Leaflet no
// radar e as fontes Open Sans do anúncio.
const IGNORAR_404 = [/\/radar\/marker-(icon|shadow)\.png$/, /\/assets\/open-sans-\d+\.woff2$/];

const DESVIO_RADAR = "if(!BAIRRO&&!EMBED){location.replace('../bairros/');}";

async function montar(browser, lang, pag) {
  const pg = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: lang === 'en' ? 'en-US' : 'pt-BR' });
  const falhas = [];
  pg.on('pageerror', e => falhas.push('erro de JavaScript: ' + e.message));
  pg.on('response', rp => { if (rp.status() >= 400 && !IGNORAR_404.some(r => r.test(rp.url())) && rp.url().startsWith(`http://127.0.0.1:${PORTA}`) && !rp.url().includes('/api/')) falhas.push(`${rp.status()} ${rp.url()}`); });
  await pg.route('**/*', rt => {
    const u = rt.request().url();
    if (/analytics\.js|analises\.liveandlearnbrazil|googletagmanager|google-analytics/.test(u)) return rt.abort();
    return rt.continue();
  });
  // O radar sem ?bairro= vai para Bairros (21/12/2026): aqui a página é montada sem esse desvio, que volta no HTML gravado.
  const endereco = `http://127.0.0.1:${PORTA}/${REG.idiomas[lang].prefixo}${pag.caminho}`;
  if (pag.tipo === 'radar') await pg.route(endereco, async rt => {
    const rp = await rt.fetch(), s = await rp.text();
    if (!s.includes(DESVIO_RADAR)) throw new Error('radar: a linha do desvio para Bairros mudou; atualizar DESVIO_RADAR em gerar.mjs');
    return rt.fulfill({ response: rp, body: s.replace(DESVIO_RADAR, '/*desvio*/') });
  });
  await pg.goto(`http://127.0.0.1:${PORTA}/${REG.idiomas[lang].prefixo}${pag.caminho}`, { waitUntil: 'networkidle', timeout: 90000 });
  await pg.waitForTimeout(1200);
  const comVersao = REG.paginas.filter(p => p.idiomas.includes(lang)).map(p => '/' + REG.idiomas[lang].prefixo + p.caminho);
  for (const p of ['privacidade/', 'terms/']) comVersao.push('/' + REG.idiomas[lang].prefixo + p);   // têm versão em inglês e ficam fora do paginas.json
  const info = await pg.evaluate(({ lang, limpar, prefixo, comVersao }) => {
    // tira o português que ficou escondido
    if (lang !== 'pt') document.querySelectorAll('.so-pt').forEach(e => e.remove());
    // o aviso de cookies é posto pelo medicao.js a cada visita: gravado no HTML, ficava em dobro e a cópia não fechava (29/12/2026)
    document.querySelectorAll('.ll-cookies, #ll-cookies-css').forEach(e => e.remove());
    document.body.style.removeProperty('padding-bottom'); if (!document.body.getAttribute('style')) document.body.removeAttribute('style');
    // o medicao.js passou a deixar também a folga de rolagem no <html> (31/12/2026): sai junto com a faixa, senão ficava gravada na página
    document.documentElement.style.removeProperty('scroll-padding-bottom'); if (!document.documentElement.getAttribute('style')) document.documentElement.removeAttribute('style');
    // links relativos que caem em /en/<página sem versão em inglês> passam a apontar para a página original
    if (prefixo) for (const [sel, at] of [['a[href]', 'href'], ['iframe[src]', 'src'], ['link[rel=alternate][href]', 'href']]) document.querySelectorAll(sel).forEach(e => {
      const v = e.getAttribute(at); if (!v || /^(#|mailto:|tel:|https?:|javascript:|data:)/.test(v)) return;
      const u = new URL(v, location.href); if (u.origin !== location.origin) return;
      if (!u.pathname.startsWith('/' + prefixo)) return;
      const base = u.pathname.endsWith('/') ? u.pathname : null;
      if (base && comVersao.includes(base)) return;
      if (!base && /\.[a-z0-9]+$/i.test(u.pathname)) return;   // arquivo: o .htaccess serve de /
      e.setAttribute(at, u.pathname.slice(prefixo.length) + u.search + u.hash);
    });
    for (const sel of limpar) document.querySelectorAll(sel).forEach(e => { e.replaceChildren(); });
    const t = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const faq = [...document.querySelectorAll('#faq-lista details, .faq details')].map(d => ({ q: t(d.querySelector('summary')), a: t(d.querySelector('.resp') || d) })).filter(x => x.q && x.a);
    const grandes = [...document.querySelectorAll('[id]')].filter(e => e.tagName !== 'SCRIPT' && e.innerHTML.length > 60000 && ![...e.querySelectorAll('[id]')].some(f => f.innerHTML.length > 60000)).map(e => `${e.tagName.toLowerCase()}#${e.id} ${Math.round(e.innerHTML.length / 1000)} KB`);
    return {
      titulo: document.title,
      descricao: (document.querySelector('meta[name=description]') || {}).content || '',
      h1: t(document.querySelector('h1')),
      faq,
      grandes,
      html: '<!doctype html>\n' + document.documentElement.outerHTML,
    };
  }, { lang, limpar: LIMPAR[pag.tipo] || [], prefixo: REG.idiomas[lang].prefixo, comVersao });
  if (pg.url() !== endereco) falhas.push(`a página foi para ${pg.url()} antes de ser gravada`);
  await pg.close();
  if (pag.tipo === 'radar') info.html = info.html.replace('/*desvio*/', DESVIO_RADAR);
  info.falhas = falhas;
  return info;
}

// ------------------------------------------------------------------ dados das páginas
const MESES_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nfEn = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const jsonBloco = (s, id) => { const m = s.match(new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`)); return m ? JSON.parse(m[1]) : null; };
const ldPt = s => [...s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { try { const j = JSON.parse(m[1]); return j['@graph'] || [j]; } catch { return []; } });
function dataGit(rel) {
  try { return execFileSync('git', ['log', '-1', '--format=%cs', '--', rel], { cwd: RAIZ, encoding: 'utf8' }).trim() || null; } catch { return null; }
}
const hoje = () => new Date().toISOString().slice(0, 10);

function dataModificada(pag, srcPt) {
  const ld = ldPt(srcPt);
  const datas = ld.map(n => n.dateModified).filter(Boolean);
  if (pag.tipo === 'oportunidades') {
    const j = JSON.parse(ler(path.join(SITE, pag.caminho, 'dados', 'oportunidades.json')));
    if (j.atualizado) datas.push(String(j.atualizado).slice(0, 10));
  }
  const g = dataGit(path.join('realestate', pag.caminho, 'index.html'));
  if (g) datas.push(g);
  return datas.sort().pop() || hoje();
}

// ------------------------------------------------------------------ JSON-LD em inglês
const PESSOA = 'https://realestate.liveandlearnbrazil.com/#andrea';
const CORRETORA = 'https://realestate.liveandlearnbrazil.com/#corretora';
const COELHO = { '@type': 'Organization', '@id': 'https://www.coelhodafonseca.com.br/#organizacao', name: 'Coelho da Fonseca', url: 'https://www.coelhodafonseca.com.br/' };
function entidadesEn(T, srcPt) {
  const pt = ldPt(srcPt);
  const p = pt.find(n => n['@type'] === 'Person') || {};
  const a = pt.find(n => n['@type'] === 'RealEstateAgent') || {};
  const idiomas = ['pt-BR', 'en', 'zh', 'it'];
  return [
    {
      '@type': 'RealEstateAgent', '@id': CORRETORA,
      name: 'Andrea Longobardi · Real Estate Consultancy',
      description: T.comum.agente.descricao,
      url: BASE + '/',
      telephone: '+55 11 95439-5027', email: 'reception@liveandlearnbrazil.com',
      image: BASE + '/assets/img/andrea-longobardi.jpg',
      priceRange: a.priceRange || '$$$',
      knowsLanguage: idiomas,
      identifier: { '@type': 'PropertyValue', propertyID: 'CRECI-SP', value: '338018-F' },
      address: { '@type': 'PostalAddress', addressLocality: 'São Paulo', addressRegion: 'SP', addressCountry: 'BR' },
      areaServed: (a.areaServed && a.areaServed.length ? a.areaServed : T.comum.agente.areas.map(n => ({ '@type': 'Place', name: n + ', São Paulo' }))),
      memberOf: COELHO,
      founder: { '@id': PESSOA },
      sameAs: a.sameAs || p.sameAs || ['https://www.instagram.com/andrealongobardicorretora/'],
      contactPoint: { '@type': 'ContactPoint', telephone: '+55 11 95439-5027', email: 'reception@liveandlearnbrazil.com', contactType: 'sales', availableLanguage: ['Portuguese', 'English', 'Chinese', 'Italian'] },
    },
    {
      '@type': 'Person', '@id': PESSOA,
      name: 'Andrea Longobardi',
      jobTitle: 'Real estate broker',
      description: T.comum.agente.bio,
      knowsLanguage: idiomas,
      identifier: { '@type': 'PropertyValue', propertyID: 'CRECI-SP', value: '338018-F' },
      worksFor: { '@id': CORRETORA },
      memberOf: COELHO,
      telephone: '+55 11 95439-5027', email: 'reception@liveandlearnbrazil.com',
      image: BASE + '/assets/img/andrea-longobardi.jpg',
      ...(p.alumniOf ? { alumniOf: p.alumniOf } : {}),
      sameAs: p.sameAs || ['https://www.instagram.com/andrealongobardicorretora/'],
    },
  ];
}
const trilha = itens => ({ '@type': 'BreadcrumbList', itemListElement: itens.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })) });

// Título até 60 e descrição até 160 caracteres (26/12/2026): a primeira opção que cabe; senão, a última.
const cabe = (limite, ...op) => op.find(o => o.length <= limite) ?? op[op.length - 1];
// Largura e altura de um JPEG do próprio site, lidas do cabeçalho, para og:image:width e og:image:height.
function tamanhoJpg(u) {
  const f = path.join(SITE, u.replace(BASE + '/', ''));
  if (!u.startsWith(BASE) || !/\.jpe?g$/.test(f) || !fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xFF) return null;
    const m = b[i + 1];
    if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
function altBairro(id, ogImg) {
  const f = path.join(SITE, 'assets/img/bairros', `creditos-${id}.json`);
  return fs.existsSync(f) ? (JSON.parse(ler(f))[path.basename(ogImg)] || {}).alt_en : null;
}

function cabecaEn(pag, T, info, srcPt, dados) {
  const lang = 'en', u = url(lang, pag), mod = dataModificada(pag, srcPt);
  const c = T.cabeca;
  let titulo = c.titulo, desc = c.descricao, ogImg = c.imagem, ogAlt = c.imagem_alt;
  const ogPt = (srcPt.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
  const grafo = [];
  const pagina = { '@id': u, url: u, inLanguage: 'en', isPartOf: { '@type': 'WebSite', '@id': BASE + '/#site', name: 'São Paulo Real Estate · Andrea Longobardi', url: BASE + '/' }, author: { '@id': PESSOA }, publisher: { '@id': CORRETORA }, dateModified: mod };
  const casa = ['São Paulo Real Estate', BASE + '/'];

  if (pag.tipo === 'boletim') {
    const { D, C, nome } = dados, k = D.kpi, fim = D.periodo.fim, mes = MESES_EN[fim % 100 - 1] + ' ' + Math.floor(fim / 100);
    const dir = k.m2_var >= 0 ? 'up' : 'down';
    titulo = titulo || cabe(60, `${nome}, São Paulo real estate: prices block by block`, `${nome} real estate: prices block by block`, `${nome} real estate prices`);
    // 29/12/2026, pedido da Andrea: as palavras que compradores e vendedores digitam ("São Paulo real estate prices")
    const abre = `How much is an apartment in ${nome}, São Paulo? Median: R$ ${nfEn(k.m2)} per m², ${dir} ${nfEn(Math.abs(k.m2_var), 1)}% in 12 months.`;
    desc = desc || cabe(160, `${abre} See prices by block before you buy or sell.`, `${abre} See prices by block.`, abre);
    const longa = `Apartments in ${nome}, São Paulo: R$ ${nfEn(k.m2)} per m² (median, 12 months to ${mes}), ${dir} ${nfEn(Math.abs(k.m2_var), 1)}% year on year, about ${nfEn(k.por_mes)} sales a month, from City of São Paulo ITBI transfer records. Block-by-block price map and FAQ. By Andrea Longobardi, CRECI-SP 338018-F.`;
    ogImg = ogImg || (pag.foto_cartao ? `${BASE}/assets/img/bairros/${pag.foto_cartao}` : null) || (fs.existsSync(path.join(SITE, 'assets/img/bairros', pag.id + '-1.jpg')) ? `${BASE}/assets/img/bairros/${pag.id}-1.jpg` : null);
    ogAlt = ogAlt || altBairro(pag.id, ogImg || '') || `${nome}, São Paulo`;
    const dsPt = ldPt(srcPt).find(n => n['@type'] === 'Dataset') || {};
    const lugar = {
      '@type': 'Place', '@id': u + '#bairro', name: nome + ', São Paulo',
      additionalType: 'https://www.wikidata.org/wiki/Q123705',
      description: C.area_desc && C.area_desc.en,
      containedInPlace: { '@type': 'City', name: 'São Paulo', address: { '@type': 'PostalAddress', addressRegion: 'SP', addressCountry: 'BR' } },
      ...(dsPt.spatialCoverage && dsPt.spatialCoverage.geo ? { geo: dsPt.spatialCoverage.geo } : {}),
    };
    grafo.push({ '@type': 'WebPage', ...pagina, name: titulo, description: longa, about: { '@id': u + '#bairro' }, mainEntity: { '@id': u + '#dados' }, breadcrumb: trilha([casa, ['Neighborhoods', url(lang, REG.paginas.find(p => p.id === 'bairros'))], [nome, u]]) });
    grafo.push(lugar);
    grafo.push({
      '@type': 'Dataset', '@id': u + '#dados', inLanguage: 'en', isAccessibleForFree: true,
      name: `Price per m² and home sales in ${nome}, São Paulo (ITBI transfer records)`,
      description: `Median price per m² of estimated private area for apartments in ${nome}: R$ ${nfEn(k.m2)} over the 12 months to ${mes} (${dir} ${nfEn(Math.abs(k.m2_var), 1)}% on the previous 12 months), ${nfEn(k.n)} recorded sales (about ${nfEn(k.por_mes)} a month). Source: paid ITBI property-transfer records, City of São Paulo; fiscal blocks from GeoSampa. Figures describe the area as a whole and do not value any specific property.`,
      creator: { '@id': PESSOA }, dateModified: mod,
      temporalCoverage: dsPt.temporalCoverage, spatialCoverage: { '@id': u + '#bairro' },
      isBasedOn: dsPt.isBasedOn,
      variableMeasured: [
        { '@type': 'PropertyValue', name: 'Median price per m² of estimated private area (apartments, 12 months)', value: k.m2, unitText: 'BRL/m²' },
        { '@type': 'PropertyValue', name: 'Median price per m² of tax-record built area (apartments, 12 months)', value: k.m2_iptu, unitText: 'BRL/m²' },
        { '@type': 'PropertyValue', name: 'Recorded apartment sales in 12 months', value: k.n },
        { '@type': 'PropertyValue', name: 'Sales per month', value: k.por_mes },
        { '@type': 'PropertyValue', name: 'Change in price per m² over 12 months', value: k.m2_var, unitText: '%' },
        { '@type': 'PropertyValue', name: 'Median apartment price', value: k.ticket, unitText: 'BRL' },
      ],
    });
    if (info.faq.length) grafo.push({ '@type': 'FAQPage', '@id': u + '#faq', inLanguage: 'en', mainEntity: info.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  } else if (pag.tipo === 'bairros') {
    if (!titulo || !desc) parar(`${pag.id}: falta "cabeca" (titulo e descricao) em en/${pag.id}.json`);
    const bols = REG.paginas.filter(p => p.tipo === 'boletim');
    grafo.push({ '@type': 'CollectionPage', ...pagina, name: titulo, description: desc, breadcrumb: trilha([casa, ['Neighborhoods', u]]),
      mainEntity: { '@type': 'ItemList', itemListElement: bols.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: url(lang, b), name: (dados.nomes || {})[b.id] || b.id })) } });
  } else if (pag.tipo === 'oportunidades') {
    titulo = titulo || info.titulo; desc = desc || info.descricao; ogImg = ogImg || ogPt;
    // a lista de imóveis e a data entram depois, por scripts/oportunidades/gravar-lista.mjs, iguais nas duas línguas
    grafo.push({ '@type': 'CollectionPage', ...pagina, name: titulo, description: desc, breadcrumb: trilha([casa, ['Opportunities', u]]) });
  } else if (pag.tipo === 'anuncio') {
    titulo = titulo || info.titulo; desc = desc || info.descricao; ogImg = ogImg || ogPt;
    const l = ldPt(srcPt).find(n => n['@type'] === 'RealEstateListing') || {};
    const ap = l.mainEntity || {};
    const e = T.extra.listagem || {};
    grafo.push({ '@type': ['WebPage', 'RealEstateListing'], ...pagina, name: e.nome || titulo, description: desc, image: l.image,
      breadcrumb: trilha([casa, ['Opportunities', url(lang, REG.paginas.find(p => p.id === 'oportunidades'))], [e.nome_curto || titulo, u]]),
      offers: { '@type': 'Offer', price: l.offers && l.offers.price, priceCurrency: 'BRL', availability: 'https://schema.org/InStock', seller: { '@id': PESSOA },
        itemOffered: { '@id': u + '#imovel' } },
      mainEntity: { '@id': u + '#imovel' } });
    grafo.push({ '@type': 'Apartment', '@id': u + '#imovel', name: e.nome_curto || titulo, floorSize: ap.floorSize, numberOfBedrooms: ap.numberOfBedrooms, numberOfBathroomsTotal: ap.numberOfBathroomsTotal,
      ...(e.vagas ? { amenityFeature: [{ '@type': 'LocationFeatureSpecification', name: 'Parking spaces', value: e.vagas }] } : {}),
      address: ap.address, containedInPlace: { '@type': 'ApartmentComplex', name: e.predio || 'Residential building', address: ap.address, containedInPlace: { '@type': 'Place', name: (ap.containedInPlace || {}).name || 'São Paulo' } } });
  } else if (pag.tipo === 'radar') {
    if (!titulo || !desc) parar(`${pag.id}: falta "cabeca" (titulo e descricao) em en/${pag.id}.json`);
    grafo.push({ '@type': 'WebPage', ...pagina, name: titulo, description: desc, breadcrumb: trilha([casa, ['New developments radar', u]]) });
  }
  grafo.push(...entidadesEn(T, srcPt));
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': grafo }).replace(/</g, '\\u003c');
  const og = c.og_titulo || titulo, ogd = c.og_descricao || desc, dim = ogImg ? tamanhoJpg(ogImg) : null;
  return {
    titulo, desc,
    html: `<!-- idiomas:cabeca (gerada por scripts/idiomas/gerar.mjs; não editar à mão) -->
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${u}">
${blocoHreflang(pag)}
<meta property="og:type" content="${pag.tipo === 'anuncio' ? 'product' : 'website'}">
<meta property="og:site_name" content="São Paulo Real Estate · Andrea Longobardi">
<meta property="og:locale" content="${REG.idiomas[lang].og_locale}">
${pag.idiomas.filter(l => l !== lang).map(l => `<meta property="og:locale:alternate" content="${REG.idiomas[l].og_locale}">`).join('\n')}
<meta property="og:url" content="${u}">
<meta property="og:title" content="${esc(og)}">
<meta property="og:description" content="${esc(ogd)}">
${ogImg ? `<meta property="og:image" content="${ogImg}">\n` : ''}${dim ? `<meta property="og:image:width" content="${dim[0]}">\n<meta property="og:image:height" content="${dim[1]}">\n` : ''}${ogImg && ogAlt ? `<meta property="og:image:alt" content="${esc(ogAlt)}">\n` : ''}<meta name="twitter:card" content="${ogImg ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${esc(og)}">
<meta name="twitter:description" content="${esc(ogd)}">
${ogImg ? `<meta name="twitter:image" content="${ogImg}">\n` : ''}<meta name="dcterms.modified" content="${mod}">
<script type="application/ld+json">${ld}</script>
<!-- /idiomas:cabeca -->`,
  };
}

function trocarCabeca(s, bloco) {
  s = s.replace(/<!-- idiomas:cabeca[\s\S]*?<!-- \/idiomas:cabeca -->\n?/, '');
  s = s.replace(/<title>[\s\S]*?<\/title>\n?/, '');
  s = s.replace(/<meta name="description"[^>]*>\n?/g, '');
  s = s.replace(/<meta property="og:[^"]*"[^>]*>\n?/g, '');
  s = s.replace(/<meta name="twitter:[^"]*"[^>]*>\n?/g, '');
  s = s.replace(/<meta name="dcterms\.modified"[^>]*>\n?/g, '');
  s = s.replace(/<link rel="canonical"[^>]*>\n?/g, '');
  s = s.replace(/<!-- idiomas:inicio[\s\S]*?<!-- idiomas:fim -->\n?/g, '');
  s = s.replace(/<link rel="alternate" hreflang[^>]*>\n?/g, '');
  s = s.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/g, '');
  return s.replace(/(<meta name="viewport"[^>]*>\n?)/, `$1${bloco}\n`);
}

// Resumo de abertura (GEO) dos boletins: resposta direta com os números do próprio boletim.
function resumoBoletim(pag, dados, T) {
  const { D, C, nome } = dados, k = D.kpi, fim = D.periodo.fim, mes = MESES_EN[fim % 100 - 1] + ' ' + Math.floor(fim / 100);
  const dir = k.m2_var >= 0 ? 'up' : 'down';
  const area = C.area_desc && C.area_desc.en ? C.area_desc.en.replace(/\.$/, '').replace(/^It covers /, '').replace(/^[^.]{0,80}? cover the /, 'the ') : '';
  const forte = C.forte && C.forte.frase && C.forte.frase.en ? ' ' + C.forte.frase.en.replace(/\.?$/, '.') : '';
  const extra = (T.extra.resumo || '').trim();
  const lib = ((C.dados_ate && C.dados_ate.en) || '').match(/released (.+)$/);
  const ticket = k.ticket >= 1e6 ? 'R$ ' + nfEn(k.ticket / 1e6, 2) + ' million' : 'R$ ' + nfEn(Math.round(k.ticket / 1000) * 1000);
  return `<section class="geo-resumo" id="resumo" aria-label="Summary"><p><b>${esc(nome)}</b> is a part of São Paulo that covers ${esc(area)}.${esc(forte)}${extra ? ' ' + esc(extra) : ''} In the 12 months to ${mes}, apartments here sold for a median <b>R$ ${nfEn(k.m2)} per m²</b> of private area, ${dir} ${nfEn(Math.abs(k.m2_var), 1)}% on the previous 12 months. The city recorded about ${nfEn(k.por_mes)} apartment sales a month, at a median price of ${ticket}.<small>Source: ITBI property-transfer tax records, City of São Paulo${lib ? ' (release of ' + esc(lib[1]) + ')' : ''}. These figures describe the area as a whole and do not value any specific property.</small></p></section>`;
}

// ------------------------------------------------------------------ sitemap e llms.txt
function sitemap() {
  const linhas = ['<?xml version="1.0" encoding="UTF-8"?>', '<!-- Gerado por scripts/idiomas/gerar.mjs a partir de scripts/idiomas/paginas.json; não editar à mão. -->', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'];
  for (const p of REG.paginas) {
    if (p.sitemap === false) continue;   // radar: só a vista por bairro, dentro dos boletins (21/12/2026)
    for (const l of p.idiomas) {
      // páginas fixas (a home e a busca do prédio, desde 20/12/2026) também têm as duas línguas, cada uma no seu arquivo
      const f = arquivo(l, p);
      if (!fs.existsSync(f)) continue;
      const loc = url(l, p);
      const mod = dataModificada(p, ler(p.fixa ? f : arquivo('pt', p)));
      linhas.push(`  <url><loc>${loc}</loc><lastmod>${mod}</lastmod><changefreq>${p.frequencia}</changefreq><priority>${p.prioridade.toFixed(1)}</priority>`);
      if (p.idiomas.length > 1) {
        for (const l2 of p.idiomas) linhas.push(`    <xhtml:link rel="alternate" hreflang="${REG.idiomas[l2].hreflang}" href="${url(l2, p)}"/>`);
        linhas.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${url(REG.x_default, p)}"/>`);
      }
      linhas.push('  </url>');
    }
  }
  linhas.push('</urlset>', '');
  gravar(path.join(SITE, 'sitemap.xml'), linhas.join('\n'));
}

function llms(resumos) {
  const L = JSON.parse(ler(path.join(AQUI, 'llms.json')));
  const linha = (u, t, d) => `- [${t}](${u}): ${d}`;
  const out = [`# ${L.titulo}`, '', `> ${L.resumo}`, ''];
  for (const sec of L.secoes) {
    out.push(`## ${sec.titulo}`, '');
    for (const it of sec.itens) {
      const p = REG.paginas.find(x => x.id === it.id);
      const r = resumos[it.id] || {};
      const desc = (it.descricao || '').replace(/\{(\w+)\}/g, (_, k) => r[k] ?? `{${k}}`);
      out.push(linha(url(it.lang, p), it.titulo, desc));
    }
    out.push('');
  }
  out.push(...L.rodape, '');
  const txt = out.join('\n');
  if (/\{\w+\}/.test(txt)) erros.push('llms.txt: ficou um campo sem valor: ' + txt.match(/\{\w+\}/)[0]);
  gravar(path.join(SITE, 'llms.txt'), txt);
}

// números de cada boletim para o llms.txt (lidos do próprio boletim)
function numerosBoletim(pag) {
  const s = ler(arquivo('pt', pag));
  const D = jsonBloco(s, 'D'); if (!D) return {};
  const k = D.kpi, fim = D.periodo.fim;
  const MPT = MESES_PT;
  const br = (v, d = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  return {
    m2_pt: br(k.m2), m2_en: nfEn(k.m2),
    var_pt: (k.m2_var >= 0 ? 'alta' : 'queda') + ' de ' + br(Math.abs(k.m2_var), 1) + '%',
    var_en: (k.m2_var >= 0 ? 'up ' : 'down ') + nfEn(Math.abs(k.m2_var), 1) + '%',
    mes_pt: MPT[fim % 100 - 1] + ' de ' + Math.floor(fim / 100), mes_en: MESES_EN[fim % 100 - 1] + ' ' + Math.floor(fim / 100),
    vendas: nfEn(k.por_mes),
    ticket_pt: k.ticket >= 1e6 ? br(k.ticket / 1e6, 2) + ' milhões' : br(Math.round(k.ticket / 1000)) + ' mil',
    ticket_en: k.ticket >= 1e6 ? nfEn(k.ticket / 1e6, 2) + ' million' : nfEn(Math.round(k.ticket / 1000)) + 'k',
  };
}

// ------------------------------------------------------------------ principal
async function principal() {
  // 0. faixa do portal, rodapé comum e acessibilidade nas páginas em português (os boletins chegam do gerador
  //    de fora sem esses blocos); o inglês sai delas, com os rótulos de en/comum.json, grupo "portal"
  try { process.stdout.write(execFileSync(process.execPath, [path.join(RAIZ, 'scripts', 'portal', 'aplicar.mjs')], { encoding: 'utf8' })); }
  catch (e) { parar('scripts/portal/aplicar.mjs falhou\n' + (e.stderr || e.message)); }
  const fontes = {};
  // 1. português
  for (const pag of alvo) {
    const f = arquivo('pt', pag);
    if (!fs.existsSync(f)) parar(`falta ${f}`);
    const s0 = ler(f), s1 = normalizar(s0, 'pt', pag);
    if (s1 !== s0) { gravar(f, s1); console.log(`pt  ${pag.caminho.padEnd(42)} normalizada`); }
    fontes[pag.id] = s1;
  }
  // 2. fontes das outras línguas
  const tarefas = [];
  for (const lang of LINGUAS) for (const pag of alvo) {
    if (!pag.idiomas.includes(lang)) continue;
    const T = textos(lang, pag);
    let s = normalizar(fontes[pag.id], lang, pag);
    s = aplicarTrocas(s, T.trocas, pag);
    tarefas.push({ lang, pag, T, fonte: s });
  }
  if (erros.length) parar('traduções a atualizar:\n  ' + erros.join('\n  '));
  const resumos = {};
  for (const p of REG.paginas.filter(p => p.tipo === 'boletim')) resumos[p.id] = numerosBoletim(p);
  resumos.oportunidades = { n: JSON.parse(ler(path.join(SITE, 'oportunidades', 'dados', 'oportunidades.json'))).imoveis.length };
  const relatorio = [];
  if (!SEM_RENDER && tarefas.length) {
    const { chromium } = await import('playwright-core');
    fs.mkdirSync(CACHE, { recursive: true });
    for (const t of tarefas) gravar(arquivo(t.lang, t.pag), t.fonte);
    const srv = servidor(); await new Promise(r => srv.listen(PORTA, '127.0.0.1', r));
    const browser = await chromium.launch({ channel: 'msedge' });
    try {
      for (const t of tarefas) {
        const { lang, pag, T } = t;
        const info = await montar(browser, lang, pag);
        const srcPt = fontes[pag.id];
        const dados = {};
        if (pag.tipo === 'boletim') {
          dados.D = jsonBloco(srcPt, 'D'); dados.C = jsonBloco(srcPt, 'C');
          dados.nome = T.extra.nome || info.h1.replace(/^(Real estate bulletin:|Real estate prices in)\s*/i, '').trim() || dados.D.nome;
        }
        if (pag.tipo === 'bairros') dados.nomes = Object.fromEntries(REG.paginas.filter(p => p.tipo === 'boletim').map(p => [p.id, (JSON.parse(fs.existsSync(path.join(AQUI, lang, p.id + '.json')) ? ler(path.join(AQUI, lang, p.id + '.json')) : '{}').nome) || p.id]));
        const cab = cabecaEn(pag, T, info, srcPt, dados);
        let s = trocarCabeca(info.html, cab.html);
        // O endereço do servidor local desta montagem não pode ficar na página gravada (31/12/2026): o anúncio
        // põe o endereço da própria página na mensagem dos botões de WhatsApp, e ele saía como 127.0.0.1.
        s = s.split(LOCAL).join(BASE).split(encodeURIComponent(LOCAL)).join(encodeURIComponent(BASE));
        s = s.replace(/<section class="geo-resumo" id="resumo" lang="pt-BR"[\s\S]*?<\/section>\n?/, '');   // resumo em português (seo-boletins.py)
        if (pag.tipo === 'boletim' && !/id="resumo"/.test(s)) {
          const resumo = resumoBoletim(pag, dados, T);
          // logo depois da faixa da capa (nome do bairro e edição)
          const m = s.match(/<div class="capa4-nome">[\s\S]*?<\/div>/);
          if (m) s = s.replace(/(<main[^>]*>)/, `$1\n${resumo}`); else erros.push(`${pag.id}: não achei onde pôr o resumo de abertura`);
        }
        s = s.replace(/<meta name="idiomas:fonte"[^>]*>\n?/, '');
        s = s.replace('</title>', `</title>\n<meta name="idiomas:fonte" content="/${pag.caminho} ${hashCurto(srcPt)} ${hoje()}">`);
        // marcas de português que não podem sobrar
        const sobras = [...s.matchAll(/class="so-pt"/g)].length;
        if (sobras) erros.push(`${pag.id} (${lang}): sobraram ${sobras} trechos so-pt`);
        gravar(arquivo(lang, pag), s);
        const kb = Math.round(Buffer.byteLength(s) / 1024), kbPt = Math.round(Buffer.byteLength(srcPt) / 1024);
        console.log(`${lang}  ${(REG.idiomas[lang].prefixo + pag.caminho).padEnd(42)} ${kb} KB (pt ${kbPt} KB)${info.falhas.length ? '  ⚠ ' + info.falhas.length + ' falhas' : ''}`);
        for (const f of info.falhas) console.log('      ' + f);
        for (const g of info.grandes) console.log('      grande: ' + g);
        relatorio.push({ lang, id: pag.id, titulo: cab.titulo, h1: info.h1, faq: info.faq.length, falhas: info.falhas, kb });
      }
    } finally { await browser.close(); srv.close(); }
    gravar(path.join(CACHE, 'relatorio.json'), JSON.stringify(relatorio, null, 1));
  }
  // Oportunidades: os cartões de todos os imóveis no HTML das duas línguas (29/12/2026). A montagem acima só
  // grava os 12 primeiros, que são os que a página mostra ao abrir.
  if (alvo.some(p => p.tipo === 'oportunidades')) {
    try { process.stdout.write(execFileSync(process.execPath, [path.join(RAIZ, 'scripts', 'oportunidades', 'gravar-lista.mjs')], { encoding: 'utf8' })); }
    catch (e) { erros.push('oportunidades: gravar-lista.mjs falhou\n' + (e.stderr || e.message)); }
  }
  if (!SO) { sitemap(); llms(resumos); console.log('sitemap.xml e llms.txt regravados'); }
  if (erros.length) parar(erros.join('\n'));
}
function hashCurto(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }

principal().catch(e => { console.error(e); process.exit(1); });

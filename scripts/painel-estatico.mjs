// Números do painel gravados no HTML da home (21/12/2026).
//
//   node scripts/painel-estatico.mjs pt-BR     → realestate/index.html
//   node scripts/painel-estatico.mjs en        → realestate/en/index.html
//
// Os gráficos continuam desenhados no navegador. Este script grava na página só o que é texto: a última
// leitura e a data de cada série (chave de cada quadro), o mês e a média do aluguel por bairro, as listas
// dos medidores e do aluguel por dormitórios, e as tabelas para leitor de tela (nove quadros mensais, o
// aluguel por bairro e os dois mapas). Assim buscadores e assistentes que leem o HTML sem executar
// scripts recebem os números, e quem visita vê os números antes de os gráficos chegarem.
//
// Não há texto próprio aqui: tudo sai de realestate/assets/js/marketData.js e painel-html.js, os mesmos
// módulos que o navegador usa. Se um rótulo mudar lá, a página gravada acompanha.
//
// Regras: roda todo dia útil depois de scripts/seo-boletins.py (.github/workflows/atualizar-dados.yml);
// rodar duas vezes seguidas não muda nada na segunda; só troca o conteúdo dos alvos (achados pelos
// atributos data-*), mantendo o fim de linha do arquivo; se um alvo não for achado, grava o resto, avisa
// com ::warning:: e sai com erro. Um processo por língua, porque idioma.js fixa a língua ao carregar.
// Node 20, sem dependências.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const LANG = process.argv[2];
if (!['pt-BR', 'en'].includes(LANG)) {
  console.error('uso: node scripts/painel-estatico.mjs pt-BR|en');
  process.exit(2);
}
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'realestate');
const ARQ = path.join(RAIZ, LANG === 'en' ? 'en' : '', 'index.html');

/* idioma.js lê a língua de document.documentElement.lang ao carregar: basta isto */
globalThis.document = { documentElement: { lang: LANG } };
const js = arq => pathToFileURL(path.join(RAIZ, 'assets', 'js', arq)).href;
const m = await import(js('marketData.js'));
/* mesma versão que os módulos usam entre si, para haver uma cópia só de idioma.js */
const versao = (readFileSync(path.join(RAIZ, 'assets', 'js', 'marketData.js'), 'utf8').match(/idioma\.js\?v=(\w+)/) || [])[1];
const h = await import(js('painel-html.js') + (versao ? `?v=${versao}` : ''));
const { tx } = await import(js('idioma.js') + (versao ? `?v=${versao}` : ''));

const ler = arq => JSON.parse(readFileSync(path.join(RAIZ, 'dados', arq), 'utf8'));
const dados = { sgs: ler('dados-sgs.json'), alugueis: ler('dados-alugueis.json'), bairros: ler('alugueis-bairros.json'), mapa: ler('mapa-sp.json') };

/* o mesmo que painel.js (GRAFICOS) para os quadros que são séries no tempo */
const GRAFICOS = {
  juros: [m.montarCustoDoDinheiro, m.fmtPct, 'sgs'],
  variacao: [m.montarVariacaoMensal, m.fmtPct1, 'sgs'],
  gauges: [m.montarGauges, null, 'sgs'],
  valores: [m.montarValoresIndexados, m.fmtIndice, 'sgs'],
  cambio: [m.montarCambio, m.fmtCambio, 'sgs'],
  atividade: [m.montarAtividade, m.fmtIndice, 'sgs'],
  indexadores: [m.montarIndexadores, m.fmtPct, 'sgs'],
  aluguel: [m.montarAluguel, null, 'alugueis'],
  ivar: [m.montarIvar, m.fmtPct1, 'alugueis'],
  construcao: [m.montarCustoDeConstrucao, m.fmtPct, 'sgs'],
};

const esc = h.escHtml;
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const falhas = [];
const conta = { chaves: 0, listas: 0, tabelas: 0 };

/** Troca o conteúdo do primeiro elemento <tag ... atributo ...>…</tag> do quadro. */
function trocarConteudo(art, tag, atributo, conteudo, manterCaption = false) {
  const re = new RegExp(`(<${tag}\\b[^>]*\\s${atributo}(?=[\\s>=])[^>]*>${manterCaption ? '\\s*<caption>[^<]*</caption>' : ''})[\\s\\S]*?(</${tag}>)`);
  if (!re.test(art)) return null;
  return art.replace(re, (_, a, z) => a + conteudo + z);
}

/** Valor e data de um item da chave (<li data-serie="id">). */
function escreverChave(art, id, valor, rotulo, datetime) {
  const re = new RegExp(`(<li data-serie="${reEsc(id)}"[^>]*>[\\s\\S]*?<b data-valor[^>]*>)[^<]*(</b>\\s*<time data-data)(?: datetime="[^"]*")?([^>]*>)[^<]*(</time>)`);
  if (!re.test(art)) return null;
  conta.chaves++;
  return art.replace(re, (_, a, b, c, z) => a + esc(valor) + b + (datetime ? ` datetime="${datetime}"` : '') + c + esc(rotulo) + z);
}

function quadroSerie(art, id) {
  const [montar, fmt, origem] = GRAFICOS[id];
  const cfg = montar(dados[origem]);
  if (!cfg) { falhas.push(`${id}: sem leitura no arquivo de dados`); return art; }
  const formato = fmt || cfg.formato || m.fmtPct;

  if (cfg.itens) {   /* medidores: só a lista */
    const novo = trocarConteudo(art, 'ul', 'data-gauges', h.htmlLista(cfg.itens));
    if (novo == null) { falhas.push(`${id}: lista data-gauges não achada`); return art; }
    conta.listas++;
    return novo;
  }

  /* chave: cada série e cada leitura avulsa; o item sem leitura hoje fica com '—', como no navegador */
  const escritos = [];
  for (const s of cfg.series || []) {
    if (s.ultimo && s.ultimo.valor != null) escritos.push([s.id, formato(s.ultimo.valor), s.ultimo.rotulo, h.dataIso(s.ultimo.data, s.ultimo.rotulo)]);
  }
  for (const c of cfg.chaves || []) if (c.valor != null) escritos.push([c.id, c.valor, c.rotulo, null]);
  const lidos = new Set();
  for (const [sid, valor, rotulo, dt] of escritos) {
    const novo = escreverChave(art, sid, valor, rotulo, dt);
    if (novo == null) { if (art.includes(`data-serie="${sid}"`)) falhas.push(`${id}/${sid}: chave sem <b data-valor> ou <time data-data>`); continue; }
    art = novo; lidos.add(sid);
  }
  for (const [, sid] of art.matchAll(/<li data-serie="([\w-]+)"/g)) {
    if (lidos.has(sid)) continue;
    const novo = escreverChave(art, sid, '—', tx('no data', 'sem dado'), null);
    if (novo != null) art = novo;
  }

  if (cfg.categorias) {   /* aluguel por dormitórios: lista */
    const novo = trocarConteudo(art, 'ul', 'data-lista', h.htmlLista(cfg.categorias));
    if (novo == null) falhas.push(`${id}: lista data-lista não achada`); else { art = novo; conta.listas++; }
    return art;
  }
  const novo = trocarConteudo(art, 'table', 'data-tabela', h.htmlTabela(cfg.meses, cfg.series, m.rotuloMes, formato), true);
  if (novo == null) falhas.push(`${id}: tabela data-tabela não achada`); else { art = novo; conta.tabelas++; }
  return art;
}

function quadroProprio(art, id) {
  if (id === 'blocos') {
    const b = h.htmlBairros(dados.bairros);
    let novo = art.replace(/(<span data-mes[^>]*>)[^<]*(<\/span>)/, `$1${esc(b.mes)}$2`)
      .replace(/(<b data-cidade[^>]*>)[^<]*(<\/b>)/, `$1${esc(b.cidade)}$2`);
    if (!/<span data-mes/.test(art) || !/<b data-cidade/.test(art)) falhas.push('blocos: mês ou média da cidade não achados');
    const t = trocarConteudo(novo, 'table', 'data-tabela-propria', b.tabela);
    if (t == null) falhas.push('blocos: tabela não achada'); else { novo = t; conta.tabelas++; }
    return novo;
  }
  const html = id === 'renda' ? h.htmlTabelaRenda(dados.mapa, 'dens') : h.htmlTabelaEmpresas(dados.mapa);
  const t = trocarConteudo(art, 'table', 'data-tabela-propria', html);
  if (t == null) { falhas.push(`${id}: tabela não achada`); return art; }
  conta.tabelas++;
  return t;
}

const antes = readFileSync(ARQ, 'utf8');
const vistos = new Set();
let depois = antes.replace(/<article class="tile[\s\S]*?<\/article>/g, art => {
  const id = (art.match(/data-grafico="([\w-]+)"/) || [])[1];
  if (!id) return art;
  vistos.add(id);
  try {
    if (GRAFICOS[id]) return quadroSerie(art, id);
    if (['blocos', 'renda', 'empresas'].includes(id)) return quadroProprio(art, id);
  } catch (e) {
    falhas.push(`${id}: ${e.message}`);
  }
  return art;
});
for (const id of [...Object.keys(GRAFICOS), 'blocos', 'renda', 'empresas']) if (!vistos.has(id)) falhas.push(`${id}: quadro não achado na página`);

if (depois !== antes) writeFileSync(ARQ, depois, 'utf8');
const vazios = (depois.match(/data-valor><\/b>/g) || []).length;
console.log(`${path.relative(path.dirname(RAIZ), ARQ)}: ${depois === antes ? 'sem mudança' : 'atualizado'} (${conta.chaves} leituras, ${conta.listas} listas, ${conta.tabelas} tabelas, ${vazios} valores vazios)`);
if (falhas.length) {
  console.log(`::warning title=Painel no HTML (${LANG})::${falhas.join('; ')}`);
  process.exit(1);
}

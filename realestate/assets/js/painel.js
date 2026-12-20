/* ==========================================================================
   Painel do dashboard: carrega cada JSON uma vez (séries do Banco Central,
   aluguéis, aluguel por bairro e mapa da cidade), monta a configuração de cada
   gráfico (js/marketData.js) e chama o componente certo para cada tile marcado
   com data-grafico.

   Em cada tile, a chave de séries também mostra a última leitura com a data
   da própria observação; nada de número sem data ao lado.

   Versão dos módulos (20261220a: língua do painel em idioma.js): o servidor guarda .js por 7 dias no navegador. Por isso
   todo import leva ?v=AAAAMMDD, o mesmo valor em todos os arquivos desta
   pasta e, no index.html, nas tags <script> e nas <link rel="modulepreload">. Ao mudar qualquer módulo, troque o
   valor em todos de uma vez; senão quem já visitou a página mistura módulo
   novo com módulo velho.
   ========================================================================== */

import {
  carregarDados, carregarAlugueis, carregarBairros, carregarMapa, rotuloBusca, rotuloMes, fmtPct, fmtPct1, fmtIndice, fmtCambio,
  montarCustoDoDinheiro, montarVariacaoMensal, montarGauges, montarValoresIndexados, montarCambio, montarAtividade,
  montarIndexadores, montarAluguel, montarIvar, montarCustoDeConstrucao,
} from './marketData.js?v=20261220a';
import { preencherTabela } from './animacao.js?v=20261220a';
import { tx } from './idioma.js?v=20261220a';
import { desenharLinhas } from './linhas.js?v=20261220a';
import { desenharBarras } from './barras-divergentes.js?v=20261220a';
import { desenharGauges } from './gauges.js?v=20261220a';
import { desenharColunas } from './colunas.js?v=20261220a';
import { desenharBarrasH } from './barras-horizontais.js?v=20261220a';
import { desenharBlocos } from './blocos.js?v=20261220a';
import { desenharMapaRenda, desenharMapaEmpresas } from './mapas.js?v=20261220a';

/* origem: de que arquivo o gráfico lê. Sem origem, é o do Banco Central (sgs).
   proprio: o quadro não é série no tempo; recebe o arquivo como veio e cuida ele mesmo
   da chave, da tabela para leitor de tela e da dica (blocos de aluguel e os dois mapas). */
const GRAFICOS = {
  blocos:      { desenhar: desenharBlocos,        origem: 'bairros', proprio: true },
  renda:       { desenhar: desenharMapaRenda,     origem: 'mapa',    proprio: true },
  empresas:    { desenhar: desenharMapaEmpresas,  origem: 'mapa',    proprio: true },
  juros:       { montar: montarCustoDoDinheiro,   desenhar: desenharLinhas,  formatoChave: fmtPct },
  variacao:    { montar: montarVariacaoMensal,    desenhar: desenharBarras,  formatoChave: fmtPct1 },
  gauges:      { montar: montarGauges,            desenhar: desenharGauges },
  valores:     { montar: montarValoresIndexados,  desenhar: desenharLinhas,  formatoChave: fmtIndice },
  cambio:      { montar: montarCambio,            desenhar: desenharLinhas,  formatoChave: fmtCambio },
  atividade:   { montar: montarAtividade,         desenhar: desenharLinhas,  formatoChave: fmtIndice },
  indexadores: { montar: montarIndexadores,       desenhar: desenharLinhas,  formatoChave: fmtPct },
  aluguel:     { montar: montarAluguel,           desenhar: desenharBarrasH, origem: 'alugueis' },
  ivar:        { montar: montarIvar,              desenhar: desenharBarras,  formatoChave: fmtPct1, origem: 'alugueis' },
  construcao:  { montar: montarCustoDeConstrucao, desenhar: desenharColunas, formatoChave: fmtPct },
};

const AVISOS = {
  sgs: tx('The Central Bank data could not be loaded right now. Try again in a few minutes.', 'Os dados do Banco Central não carregaram agora. Tente de novo em alguns minutos.'),
  alugueis: tx('This reading could not be loaded right now. Try again in a few minutes.', 'Esta leitura não carregou agora. Tente de novo em alguns minutos.'),
  bairros: tx('The neighborhood rents could not be loaded right now. Try again in a few minutes.', 'Os aluguéis por bairro não carregaram agora. Tente de novo em alguns minutos.'),
  mapa: tx('The map could not be loaded right now. Try again in a few minutes.', 'O mapa não carregou agora. Tente de novo em alguns minutos.'),
};

function indisponivel(card, raiz, origem) {
  raiz.innerHTML = `<p class="grafico-indisponivel">${AVISOS[origem] || AVISOS.sgs}</p>`;
  card.querySelectorAll('[data-valor]').forEach(e => { e.textContent = '—'; });
  card.querySelectorAll('[data-data]').forEach(e => { e.textContent = tx('no data', 'sem dado'); });
}

/** Chave de séries: preenche valor e data da última observação de cada série,
    e das leituras avulsas (cfg.chaves), que já chegam formatadas. */
function preencherChave(card, cfg, formato) {
  const escrever = (id, valor, rotulo) => {
    const item = card.querySelector(`[data-serie="${id}"]`);
    if (!item) return;
    const elValor = item.querySelector('[data-valor]'), elData = item.querySelector('[data-data]');
    if (elValor && valor != null) elValor.textContent = valor;
    if (elData && rotulo) elData.textContent = rotulo;
  };
  for (const s of cfg.series || []) {
    if (s.ultimo) escrever(s.id, s.ultimo.valor != null ? formato(s.ultimo.valor) : null, s.ultimo.rotulo);
  }
  for (const c of cfg.chaves || []) escrever(c.id, c.valor, c.rotulo);
  /* item da chave que ficou sem leitura: diz isso, em vez de mostrar um rótulo sozinho */
  card.querySelectorAll('[data-serie]').forEach(item => {
    const elValor = item.querySelector('[data-valor]'), elData = item.querySelector('[data-data]');
    if (!elValor || elValor.textContent) return;
    elValor.textContent = '—';
    if (elData) elData.textContent = tx('no data', 'sem dado');
  });
}

/** Descrição do gráfico para leitor de tela, com as últimas leituras e datas. */
function rotuloAcessivel(cfg, formato) {
  if (cfg.itens) return `${cfg.descricao}. ${cfg.itens.map(g => `${g.rotulo}: ${g.valor}. ${g.detalhe}`).join(' ')}`;
  const periodo = cfg.meses ? `${rotuloMes(cfg.meses[0] + '-01')} ${tx('to', 'a')} ${rotuloMes(cfg.meses[cfg.meses.length - 1] + '-01')}` : '';
  const leituras = cfg.series.map(s => `${s.nomeCurto} ${formato(s.ultimo.valor)} ${tx('on', 'em')} ${s.ultimo.rotulo}`).join('; ');
  return `${cfg.descricao}, ${periodo}. ${tx('Latest', 'Últimas leituras')}: ${leituras}${cfg.complemento ? `; ${cfg.complemento}` : ''}.`;
}

/** Um tile: espera o arquivo de que ele depende, monta e desenha. Qualquer falha vira aviso no próprio tile. */
async function montarTile(raiz, pedidos) {
  const card = raiz.closest('.tile') || document;
  const def = GRAFICOS[raiz.dataset.grafico];
  const origem = (def && def.origem) || 'sgs';
  try {
    const dados = def ? await pedidos[origem] : null;
    if (def && def.proprio) {
      if (!dados) { indisponivel(card, raiz, origem); return; }
      def.desenhar(raiz, dados, card);
      return;
    }
    const cfg = dados ? def.montar(dados) : null;
    if (!cfg) { indisponivel(card, raiz, origem); return; }

    const formato = def.formatoChave || cfg.formato || fmtPct;
    if (!cfg.rotuloAcessivel) cfg.rotuloAcessivel = rotuloAcessivel(cfg, formato);
    if (cfg.itens) {
      /* gauges: lista com o detalhe de cada leitura */
      for (const g of cfg.itens) g.detalheCurto = g.curto || g.detalhe.split('. ')[0];
      const lista = card.querySelector('[data-gauges]');
      if (lista) lista.innerHTML = cfg.itens.map(g => `<li><b>${g.rotulo}</b>: ${g.detalhe}</li>`).join('');
    } else if (cfg.categorias) {
      /* barras por categoria: lista com o valor de cada uma */
      const lista = card.querySelector('[data-lista]');
      if (lista) lista.innerHTML = cfg.categorias.map(g => `<li><b>${g.rotulo}</b>: ${g.detalhe}</li>`).join('');
      preencherChave(card, cfg, formato);
    } else {
      preencherChave(card, cfg, formato);
      preencherTabela(card.querySelector('[data-tabela]'), cfg.meses, cfg.series, rotuloMes, formato);
    }
    def.desenhar(raiz, cfg);
  } catch (erro) {
    console.error(erro);
    indisponivel(card, raiz, origem);
  }
}

function montarPainel() {
  /* cada arquivo é pedido uma vez; se falhar, os tiles que dependem dele mostram o aviso */
  const pedir = carregar => carregar().catch(erro => { console.error(erro); return null; });
  const pedidos = { sgs: pedir(carregarDados), alugueis: pedir(carregarAlugueis), bairros: pedir(carregarBairros), mapa: pedir(carregarMapa) };

  const carimbo = document.querySelector('[data-atualizado]');
  if (carimbo) pedidos.sgs.then(dados => { carimbo.textContent = dados ? tx(`Data fetched ${rotuloBusca(dados.atualizadoEm)}`, `Dados buscados em ${rotuloBusca(dados.atualizadoEm)}`) : tx('Data unavailable', 'Dados indisponíveis'); });

  for (const raiz of document.querySelectorAll('[data-grafico]')) montarTile(raiz, pedidos);
}

montarPainel();

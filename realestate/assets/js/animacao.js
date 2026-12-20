/* ==========================================================================
   Utilidades comuns aos gráficos: SVG, tokens de movimento, observador de
   viewport e escala de eixo. Sem biblioteca.

   Movimento: desde 29/11/2026 todos os gráficos começam a animar assim que são
   desenhados, sem esperar entrar na tela, e terminam em até 5 segundos a
   partir da abertura da página (pedido da Andrea). O mais longo é o de linhas:
   3,6 s quando nada atrasa. Quem cuida do prazo é compasso(), mais abaixo.
   Com prefers-reduced-motion nascem no estado final.
   ========================================================================== */

export const NS = 'http://www.w3.org/2000/svg';
export const reduzMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function svgEl(tag, atributos = {}, pai) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'style') n.style.cssText = v;
    else n.setAttribute(k, v);
  }
  if (pai) pai.appendChild(n);
  return n;
}

/** Lê um token de tempo do :root ("20s" ou "400ms") em milissegundos. */
export function tempo(token, padraoMs) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  if (!v) return padraoMs;
  return v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000;
}
export function curva(token, padrao) {
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim() || padrao;
}

/* Prazo da página: todo gráfico completo 5 segundos depois de aberta. O relógio é o da
   navegação, não o do desenho: performance.now() conta desde que a página começou a abrir.
   Se os dados demoraram a chegar, o que sobra do prazo é repartido e os gráficos andam mais
   depressa. Abaixo de 30% do tempo nominal o movimento deixa de ser lido como movimento;
   aí o piso vale mais que o prazo.
   NOMINAL é a sequência mais longa quando nada atrasa (linhas: 3 s de traço e 0,6 s de ponta);
   nenhum gráfico pode passar dela. */
const PRAZO = 4700, PISO = 0.3;
export const NOMINAL = 3600;

/**
 * Compasso de quem anima agora. `f` (0,3 a 1) multiplica as durações. `atraso(ms)` devolve um
 * atraso escalonado já multiplicado por `f` e, se preciso, apertado para que o último elemento
 * (o de maior atraso nominal, `maiorAtraso`) ainda termine dentro de NOMINAL.
 */
export function compasso(duracao = 0, maiorAtraso = 0) {
  const f = Math.max(PISO, Math.min(1, (PRAZO - performance.now()) / NOMINAL));
  const aperto = maiorAtraso > 0 ? Math.min(1, Math.max(0, NOMINAL - duracao) / maiorAtraso) : 1;
  return { f, atraso: ms => ms * aperto * f };
}

/**
 * Chama `fn(estadoFinal)` uma única vez, de imediato: com `true` se o usuário
 * prefere menos movimento, senão com `false`, e o gráfico anima.
 * O nome ficou de quando cada gráfico esperava entrar na tela (até 29/11/2026);
 * agora todos partem juntos, para estarem completos em 5 segundos.
 */
export function quandoVisivel(el, fn) {
  fn(reduzMovimento);
}

/** Redesenha quando a largura do contêiner muda de verdade (rotação, janela). */
export function aoRedimensionar(el, fn) {
  if (!('ResizeObserver' in window)) return;
  let largura = el.clientWidth;
  new ResizeObserver(() => {
    if (Math.abs(el.clientWidth - largura) > 40) { largura = el.clientWidth; fn(); }
  }).observe(el);
}

/** Escala "redonda" para um eixo: início, fim e marcas com no máximo 5 intervalos. */
export function escala(min, max, desdeZero = false) {
  if (desdeZero) min = Math.min(0, min);
  const passos = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 4, 5, 10, 20, 25, 50, 100, 200, 500];
  const amplitude = Math.max(max - min, 1e-9);
  const passo = passos.find(p => amplitude / p <= 5) ?? passos[passos.length - 1];
  const inicio = desdeZero ? 0 : Math.floor(min / passo) * passo;
  const fim = Math.ceil(max / passo) * passo;
  const marcas = [];
  for (let v = inicio; v <= fim + 1e-9; v += passo) marcas.push(+v.toFixed(6));
  return { inicio, fim: marcas[marcas.length - 1], passo, marcas };
}

/** O ano do primeiro mês do eixo cabe ao lado do ano do janeiro seguinte?
    Quando a janela começa em novembro ou dezembro, os dois rótulos ficam a um ou dois meses
    de distância e se sobrepõem; nesse caso o do primeiro mês não é desenhado.
    `distancia`: px entre os dois pontos do eixo. `ancoradoNoInicio`: o primeiro rótulo começa
    no ponto (true) ou é centrado nele (false); o de janeiro é sempre centrado. */
export function cabeAnoNoInicio(distancia, ancoradoNoInicio) {
  const LARGURA = 26;   /* "2026" no rótulo de ano: PT Sans Narrow 11px, negrito, com espaçamento */
  const FOLGA = 6;      /* respiro mínimo entre dois anos */
  return distancia >= LARGURA * (ancoradoNoInicio ? 1.5 : 1) + FOLGA;
}

/** Preenche uma tabela (para leitor de tela) com meses × séries. */
import { tx } from './idioma.js?v=20261220a';
export function preencherTabela(tabela, meses, series, rotuloMes, formato) {
  if (!tabela) return;
  tabela.querySelectorAll('thead, tbody, tfoot').forEach(e => e.remove());
  const thead = `<thead><tr><th scope="col">${tx('Month', 'Mês')}</th>${series.map(s => `<th scope="col">${s.nomeCurto}</th>`).join('')}</tr></thead>`;
  const linhas = meses.map((ym, i) =>
    `<tr><th scope="row">${rotuloMes(ym + '-01')}</th>${series.map(s => {
      const v = s.valores ? s.valores[i] : null;
      return `<td>${v == null ? '—' : formato(v)}</td>`;
    }).join('')}</tr>`).join('');
  const fontes = `<tfoot><tr><td colspan="${series.length + 1}">${series.map(s => `${s.nomeCurto}: ${s.fonte}, ${tx('last observation', 'última observação')} ${s.ultimo.rotulo}.`).join(' ')}</td></tr></tfoot>`;
  tabela.insertAdjacentHTML('beforeend', thead + `<tbody>${linhas}</tbody>` + fontes);
}

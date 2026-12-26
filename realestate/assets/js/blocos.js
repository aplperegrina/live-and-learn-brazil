/* ==========================================================================
   Blocos proporcionais: aluguel pedido por bairro (FipeZap).
   Três fileiras; a altura de cada fileira segue a soma dos valores dela e a
   largura de cada bloco segue o valor, de modo que a ÁREA do bloco acompanha o
   aluguel por m². A cor repete a ordem, do ardósia frio (menor) ao levemente
   quente (maior), em cinco passos de dois bairros.

   dados (dados/alugueis-bairros.json): { mes:'AAAA-MM', cidade, bairros:[{ nome, valor, var12m }] }

   Movimento: cada bloco entra em --mov-bloco, escalonados 80ms, do maior
   aluguel para o menor.
   ========================================================================== */

import { tempo, curva, compasso, reduzMovimento } from './animacao.js?v=20261221s';
import { ligarDica, nf } from './dica.js?v=20261221s';

const RAMPA = ['#B4CBE0', '#8FA9CE', '#7086B8', '#4F6FA6', '#34425E'];   /* nos três primeiros a letra é escura */
import { tx } from './idioma.js?v=20261221s';
import { htmlBairros } from './painel-html.js?v=20261221s';

export function desenharBlocos(raiz, dados, card) {
  /* ordem, mês, média e tabela saem de painel-html.js, os mesmos que scripts/painel-estatico.mjs grava na página */
  const { itens, mes, cidade, tabela: htmlTabela, sinal } = htmlBairros(dados);

  raiz.innerHTML = '';
  const caixa = document.createElement('div');
  caixa.className = 'blocos';
  caixa.setAttribute('role', 'img');
  caixa.setAttribute('aria-label', tx(`Asking rent by neighborhood, ${mes}. Highest: ${itens[0].nome}, R$ ${nf(itens[0].valor, 1)} per m². Lowest: ${itens[itens.length - 1].nome}, R$ ${nf(itens[itens.length - 1].valor, 1)}. City average R$ ${nf(dados.cidade, 2)}.`, `Aluguel pedido por bairro, ${mes}. Mais alto: ${itens[0].nome}, R$ ${nf(itens[0].valor, 1)} por m². Mais baixo: ${itens[itens.length - 1].nome}, R$ ${nf(itens[itens.length - 1].valor, 1)}. Média da cidade: R$ ${nf(dados.cidade, 2)}.`));
  const blocos = [];
  const terco = Math.ceil(itens.length / 3.34);   /* 10 bairros: fileiras de 3, 3 e 4 */
  [itens.slice(0, terco), itens.slice(terco, 2 * terco), itens.slice(2 * terco)].forEach(fila => {
    if (!fila.length) return;
    const linha = document.createElement('div');
    linha.className = 'bl-fila';
    linha.style.flex = `${fila.reduce((s, i) => s + i.valor, 0)} 1 0`;
    for (const i of fila) {
      const passo = Math.max(0, RAMPA.length - 1 - Math.floor(itens.indexOf(i) / 2));
      const b = document.createElement('div');
      b.className = 'bl' + (passo < 3 ? ' bl--claro' : '');
      b.tabIndex = 0;
      b.style.flex = `${i.valor} 1 0`;
      b.style.background = RAMPA[passo];
      b.innerHTML = `<span class="bl-n">${i.nome}</span><span class="bl-v">R$ ${nf(i.valor, 1)}</span><span class="bl-a">${sinal(i.var12m)}</span>`;
      const dif = 100 * i.valor / dados.cidade - 100;
      const texto = tx(`<b>${i.nome}</b><i>R$ ${nf(i.valor, 1)}</i> per m² a month<br><i>${sinal(i.var12m)}</i> in twelve months<br><i>${nf(Math.abs(dif))}%</i> ${dif >= 0 ? 'above' : 'below'} the city average`,
        `<b>${i.nome}</b><i>R$ ${nf(i.valor, 1)}</i> por m² ao mês<br><i>${sinal(i.var12m)}</i> em doze meses<br><i>${nf(Math.abs(dif))}%</i> ${dif >= 0 ? 'acima' : 'abaixo'} da média da cidade`);
      ligarDica(b, texto, true);
      linha.appendChild(b);
      blocos.push(b);
    }
    caixa.appendChild(linha);
  });
  raiz.appendChild(caixa);

  /* textos do quadro que dependem do arquivo: mês da edição, média da cidade e a tabela para leitor de tela */
  card.querySelectorAll('[data-mes]').forEach(e => { e.textContent = mes; if (e.tagName === 'TIME') e.dateTime = dados.mes; });
  card.querySelectorAll('[data-cidade]').forEach(e => { e.textContent = cidade; });
  const tabela = card.querySelector('[data-tabela-propria]');
  if (tabela) tabela.innerHTML = htmlTabela;

  if (reduzMovimento) return;
  const d = tempo('--mov-bloco', 900), ease = curva('--curva', 'cubic-bezier(.33,0,.15,1)');
  const { f, atraso } = compasso(d, (blocos.length - 1) * 80);
  blocos.forEach((b, k) => b.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)' }], { duration: d * f, delay: atraso(k * 80), easing: ease, fill: 'backwards' }));
}

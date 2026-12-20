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

import { tempo, curva, compasso, reduzMovimento } from './animacao.js?v=20261220a';
import { ligarDica, nf } from './dica.js?v=20261220a';

const RAMPA = ['#B4CBE0', '#8FA9CE', '#7086B8', '#7A4F86', '#A8505A'];   /* nos três primeiros a letra é escura */
import { MESES, tx } from './idioma.js?v=20261220a';

export function desenharBlocos(raiz, dados, card) {
  const itens = [...dados.bairros].sort((a, b) => b.valor - a.valor);
  const mes = `${MESES[+dados.mes.slice(5, 7) - 1]} ${dados.mes.slice(0, 4)}`;
  const sinal = v => (v > 0 ? '+' : '') + nf(v, 1) + '%';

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
  card.querySelectorAll('[data-mes]').forEach(e => { e.textContent = mes; });
  card.querySelectorAll('[data-cidade]').forEach(e => { e.textContent = `R$ ${nf(dados.cidade, 2)}`; });
  const tabela = card.querySelector('[data-tabela-propria]');
  if (tabela) {
    tabela.innerHTML = tx(`<caption>Asking rent by neighborhood, ${mes}</caption><thead><tr><th scope="col">Neighborhood</th><th scope="col">R$ per m² a month</th><th scope="col">Change in 12 months</th></tr></thead><tbody>`, `<caption>Aluguel pedido por bairro, ${mes}</caption><thead><tr><th scope="col">Bairro</th><th scope="col">R$ por m² ao mês</th><th scope="col">Variação em 12 meses</th></tr></thead><tbody>`) +
      itens.map(i => `<tr><th scope="row">${i.nome}</th><td>${nf(i.valor, 1)}</td><td>${sinal(i.var12m)}</td></tr>`).join('') + '</tbody>';
  }

  if (reduzMovimento) return;
  const d = tempo('--mov-bloco', 900), ease = curva('--curva', 'cubic-bezier(.33,0,.15,1)');
  const { f, atraso } = compasso(d, (blocos.length - 1) * 80);
  blocos.forEach((b, k) => b.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)' }], { duration: d * f, delay: atraso(k * 80), easing: ease, fill: 'backwards' }));
}

/* ==========================================================================
   HTML do painel que não é desenho (21/12/2026): tabelas e listas para leitor
   de tela, iguais para pessoas e robôs. Funções puras, sem document: o
   navegador as usa (animacao.js, painel.js, blocos.js, mapas.js) e
   scripts/painel-estatico.mjs as usa para gravar o mesmo HTML na página, todo
   dia útil, para quem lê o HTML sem executar scripts. Uma fonte só: se um
   rótulo mudar aqui ou em marketData.js, a página gravada acompanha.
   ========================================================================== */

import { tx, MESES, num } from './idioma.js?v=20261221s';

export const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Tabela meses × séries (thead, tbody e tfoot com as fontes). */
export function htmlTabela(meses, series, rotuloMes, formato) {
  const thead = `<thead><tr><th scope="col">${tx('Month', 'Mês')}</th>${series.map(s => `<th scope="col">${s.nomeCurto}</th>`).join('')}</tr></thead>`;
  const linhas = meses.map((ym, i) =>
    `<tr><th scope="row">${rotuloMes(ym + '-01')}</th>${series.map(s => {
      const v = s.valores ? s.valores[i] : null;
      return `<td>${v == null ? '—' : formato(v)}</td>`;
    }).join('')}</tr>`).join('');
  const fontes = `<tfoot><tr><td colspan="${series.length + 1}">${series.map(s => `${s.nomeCurto}: ${s.fonte}, ${tx('last observation', 'última observação')} ${s.ultimo.rotulo}.`).join(' ')}</td></tr></tfoot>`;
  return thead + `<tbody>${linhas}</tbody>` + fontes;
}

/** Data da leitura para o atributo datetime: dia nas séries diárias (rótulo "18 dez 2026"), AAAA-MM nas mensais. */
export const dataIso = (iso, rotulo) => (/^\d/.test(rotulo) ? iso.slice(0, 10) : iso.slice(0, 7));

/** Itens de lista "<b>rótulo</b>: detalhe" (medidores e barras por categoria). */
export const htmlLista = itens => itens.map(g => `<li><b>${g.rotulo}</b>: ${g.detalhe}</li>`).join('');

/** Aluguel pedido por bairro (dados/alugueis-bairros.json): mês da edição, média da cidade e a tabela. */
export function htmlBairros(dados) {
  const itens = [...dados.bairros].sort((a, b) => b.valor - a.valor);
  const mes = `${MESES[+dados.mes.slice(5, 7) - 1]} ${dados.mes.slice(0, 4)}`;
  const sinal = v => (v > 0 ? '+' : '') + num(v, 1) + '%';
  const tabela = tx(`<caption>Asking rent by neighborhood, ${mes}</caption><thead><tr><th scope="col">Neighborhood</th><th scope="col">R$ per m² a month</th><th scope="col">Change in 12 months</th></tr></thead><tbody>`, `<caption>Aluguel pedido por bairro, ${mes}</caption><thead><tr><th scope="col">Bairro</th><th scope="col">R$ por m² ao mês</th><th scope="col">Variação em 12 meses</th></tr></thead><tbody>`) +
    itens.map(i => `<tr><th scope="row">${escHtml(i.nome)}</th><td>${num(i.valor, 1)}</td><td>${sinal(i.var12m)}</td></tr>`).join('') + '</tbody>';
  return { itens, mes, cidade: `R$ ${num(dados.cidade, 2)}`, tabela, sinal };
}

/* Os dois mapas (dados/mapa-sp.json): os doze distritos mais altos de cada medida. */
const UNIDADE_RENDA = {
  dens: tx('Income of household heads per km², R$ million a month', 'Renda dos responsáveis por domicílio por km², em R$ milhões ao mês'),
  rm: tx('Average income per household head, R$ a month', 'Renda média por responsável pelo domicílio, em R$ ao mês'),
};
export const unidadeRenda = medida => UNIDADE_RENDA[medida];

export function htmlTabelaRenda(d, medida) {
  const ordem = [...d.distritos].sort((a, b) => b[medida] - a[medida]).slice(0, 12);
  const u = UNIDADE_RENDA[medida];
  return tx(`<caption>${u}: the twelve highest districts (district averages, 2022 Census)</caption><thead><tr><th scope="col">District</th><th scope="col">Per km², R$ million a month</th><th scope="col">Per household head, R$ a month</th></tr></thead><tbody>`, `<caption>${u}: os doze distritos mais altos (médias dos distritos, Censo 2022)</caption><thead><tr><th scope="col">Distrito</th><th scope="col">Por km², R$ milhões ao mês</th><th scope="col">Por responsável, R$ ao mês</th></tr></thead><tbody>`) +
    ordem.map(x => `<tr><th scope="row">${escHtml(x.n)}</th><td>${num(x.dens, 1)}</td><td>${num(x.rm)}</td></tr>`).join('') + '</tbody>';
}

export function htmlTabelaEmpresas(d) {
  const ordem = [...d.distritos].sort((a, b) => b.est - a.est).slice(0, 12);
  return tx(`<caption>Formal businesses by district, ${d.rais.ano}: the twelve highest</caption><thead><tr><th scope="col">District</th><th scope="col">Businesses</th><th scope="col">Share of the city</th></tr></thead><tbody>`, `<caption>Empresas formais por distrito, ${d.rais.ano}: as doze maiores</caption><thead><tr><th scope="col">Distrito</th><th scope="col">Empresas</th><th scope="col">Parte da cidade</th></tr></thead><tbody>`) +
    ordem.map(x => `<tr><th scope="row">${escHtml(x.n)}</th><td>${num(x.est)}</td><td>${num(100 * x.est / d.rais.cidade, 1)}%</td></tr>`).join('') + '</tbody>';
}

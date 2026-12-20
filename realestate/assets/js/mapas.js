/* ==========================================================================
   Dois mapas da cidade, no mesmo enquadramento: 15 km em volta da Av. Paulista,
   com o contorno fino do município, o anel do raio e o resto esmaecido.

   1. desenharMapaRenda: renda do responsável pelo domicílio por setor censitário
      (IBGE, Censo 2022; não é a renda do domicílio inteiro), em células de cerca
      de 250 m. Sete faixas de mesmo tamanho dentro do
      anel, do frio (menor) ao quente (maior); cinza claro onde não mora ninguém
      ou o dado não foi publicado. Um botão troca renda por km² e por domicílio.
      Os perímetros dos três boletins aparecem como pontos de referência.
   2. desenharMapaEmpresas: estabelecimentos formais por distrito (RAIS 2024),
      um círculo por distrito com a área proporcional ao número.

   dados (dados/mapa-sp.json): { W, H, cx, cy, anel, kmUn, CEL, NX, NY, contorno,
     divisas, mini, distritos:[{ n, dens, rm, resp, est, estkm, x, y, km }],
     visiveis, grade:{ dens, rm }, quebras:{ dens, rm }, corridas, bairros, rais }
   As coordenadas vêm prontas, em unidades do quadro (1 unidade = 124 m).

   Movimento: a imagem da renda se abre a partir da Av. Paulista, num círculo
   que cresce até cobrir o quadro, e depois entram os perímetros dos boletins;
   os círculos das empresas crescem do centro, do maior para o menor,
   escalonados em --mov-ponto.
   ========================================================================== */

import { svgEl, tempo, curva, compasso, reduzMovimento } from './animacao.js?v=20261220a';
import { mostrarDica, esconderDica, ligarDica, nf } from './dica.js?v=20261220a';
import { tx } from './idioma.js?v=20261220a';

const CALOR = ['#3A5788', '#6F92C2', '#A9C0E0', '#F5E6AE', '#F0AC5C', '#E26A4B', '#A8332A'];   /* do frio ao quente */
const NEUTRO = '#E2E6EE';                                                                     /* sem moradores ou sem dado */

function base(raiz, d, comDivisas, descricao) {
  raiz.innerHTML = '';
  const svg = svgEl('svg', { viewBox: `0 0 ${d.W} ${d.H}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': descricao, class: 'mapa' }, raiz);
  if (comDivisas) svgEl('path', { d: d.divisas, class: 'm-divisa' }, svg);
  return svg;
}

/** Por cima das marcas: contorno da cidade, anel do raio, centro e a miniatura do município inteiro. */
function enfeites(svg, d) {
  const km = d.anel / d.kmUn;
  svgEl('path', { d: d.contorno, class: 'm-contorno' }, svg);
  svgEl('circle', { cx: d.cx, cy: d.cy, r: d.anel, class: 'm-anel-fundo' }, svg);
  svgEl('circle', { cx: d.cx, cy: d.cy, r: d.anel, class: 'm-anel' }, svg);
  svgEl('path', { d: `M${d.cx - 3.5},${d.cy}h7M${d.cx},${d.cy - 3.5}v7`, class: 'm-centro' }, svg);
  svgEl('text', { x: d.cx + 6, y: d.cy - 5, class: 'm-rot' }, svg).textContent = 'Av. Paulista';
  const diagonal = d.anel * Math.SQRT1_2;
  svgEl('text', { x: d.cx + diagonal + 3, y: d.cy - diagonal - 2, class: 'm-rot m-rot--leve' }, svg).textContent = `${nf(km)} km`;
  const g = svgEl('g', { transform: `translate(6 ${d.H - d.mini.h - 6})`, 'aria-hidden': 'true' }, svg);
  svgEl('rect', { x: -4, y: -4, width: d.mini.w + 8, height: d.mini.h + 8, class: 'm-mini-fundo' }, g);
  svgEl('path', { d: d.mini.d, class: 'm-mini' }, g);
  svgEl('rect', { x: d.mini.q[0], y: d.mini.q[1], width: d.mini.q[2], height: d.mini.q[3], class: 'm-mini-q' }, g);
  return km;
}

/* ---------- 1. renda em cores ---------- */
const MEDIDAS = {
  dens: { unidade: tx('Income of household heads per km², R$ million a month', 'Renda dos responsáveis por domicílio por km², em R$ milhões ao mês'), rot: v => nf(v, v < 10 ? 1 : 0), botao: tx('Per km²', 'Por km²'),
          faixa: (a, b) => a === undefined ? tx(`under R$ ${nf(b, 1)} million per km²`, `menos de R$ ${nf(b, 1)} milhão por km²`) : b === undefined ? tx(`over R$ ${nf(a)} million per km²`, `mais de R$ ${nf(a)} milhões por km²`) : tx(`R$ ${nf(a, a < 10 ? 1 : 0)} to ${nf(b)} million per km²`, `de R$ ${nf(a, a < 10 ? 1 : 0)} a ${nf(b)} milhões por km²`) },
  rm: { unidade: tx('Average income per household head, R$ a month', 'Renda média por responsável pelo domicílio, em R$ ao mês'), rot: v => `${nf(v / 1000, v < 10000 ? 1 : 0)}${tx('k', ' mil')}`, botao: tx('Per household', 'Por domicílio'),
        faixa: (a, b) => a === undefined ? tx(`under R$ ${nf(b)} per household head`, `menos de R$ ${nf(b)} por responsável`) : b === undefined ? tx(`over R$ ${nf(a)} per household head`, `mais de R$ ${nf(a)} por responsável`) : tx(`R$ ${nf(a)} to ${nf(b)} per household head`, `de R$ ${nf(a)} a ${nf(b)} por responsável`) },
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

export function desenharMapaRenda(raiz, d, card) {
  let medida = 'dens';
  const svg = base(raiz, d, false, tx('Map of the income of household heads by census tract, 15 km around Av. Paulista', 'Mapa da renda dos responsáveis por domicílio por setor censitário, 15 km em volta da Av. Paulista'));
  const imagem = svgEl('image', { x: 0, y: 0, width: d.W, height: d.H, preserveAspectRatio: 'none', class: 'm-raster' }, svg);
  const camada = svgEl('g', { class: 'm-referencias' }, svg);
  for (const b of d.bairros) { svgEl('path', { d: b.d, class: 'm-bairro-fundo' }, camada); svgEl('path', { d: b.d, class: 'm-bairro' }, camada); }
  const marca = svgEl('rect', { width: d.CEL, height: d.CEL, class: 'm-marca', visibility: 'hidden' }, svg);
  const km = enfeites(svg, d);
  /* os três boletins como pontos de referência: o nome fica fora do contorno */
  const onde = {
    morumbi: b => [b.bb[0] - 3, (b.bb[1] + b.bb[3]) / 2 + 3, 'end'],
    cidadejardim: b => [(b.bb[0] + b.bb[2]) / 2, b.bb[1] - 4, 'middle'],
    brooklin: b => [(b.bb[0] + b.bb[2]) / 2, b.bb[3] + 11, 'middle'],
  };
  for (const b of d.bairros) {
    const [x, y, ancora] = (onde[b.k] || (z => [z.x, z.y, 'middle']))(b);
    svgEl('text', { x, y, class: 'm-rot', 'text-anchor': ancora }, camada).textContent = b.n;
  }

  /* distrito de cada célula, desfeito das corridas [índice, quantas, ...] */
  const distritoDaCelula = new Int16Array(d.NX * d.NY);
  for (let i = 0, k = 0; i < d.corridas.length; i += 2) { distritoDaCelula.fill(d.corridas[i], k, k + d.corridas[i + 1]); k += d.corridas[i + 1]; }

  const sair = () => { marca.setAttribute('visibility', 'hidden'); esconderDica(); };
  const apontar = ev => {
    const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
    const u = p.matrixTransform(svg.getScreenCTM().inverse());
    const i = Math.floor(u.x / d.CEL), j = Math.floor(u.y / d.CEL);
    if (i < 0 || j < 0 || i >= d.NX || j >= d.NY) return sair();
    const k = j * d.NX + i, c = d.grade[medida][k], di = distritoDaCelula[k];
    if (c === ' ' || di < 0) return sair();
    marca.setAttribute('x', i * d.CEL); marca.setAttribute('y', j * d.CEL); marca.setAttribute('visibility', 'visible');
    const dist = d.distritos[di], q = d.quebras[medida];
    const aqui = c === 'n' || c === 'u' ? tx('No residents or no published data here', 'Sem moradores ou sem dado publicado aqui') : `${tx('Here', 'Aqui')}: <i>${MEDIDAS[medida].faixa(q[+c - 1], q[+c])}</i>`;
    mostrarDica(tx(`<b>${dist.n}</b>${aqui}<br>District average: <i>R$ ${nf(dist.dens, 1)} million</i> per km², <i>R$ ${nf(dist.rm)}</i> per household head`, `<b>${dist.n}</b>${aqui}<br>Média do distrito: <i>R$ ${nf(dist.dens, 1)} milhões</i> por km², <i>R$ ${nf(dist.rm)}</i> por responsável`), ev.clientX, ev.clientY);
  };
  svg.addEventListener('pointermove', apontar);
  svg.addEventListener('pointerdown', apontar);
  /* no toque, a marca e a dica ficam até rolar a página ou tocar fora do mapa */
  svg.addEventListener('pointerleave', ev => { if (ev.pointerType !== 'touch') sair(); });
  addEventListener('scroll', sair, { passive: true });
  addEventListener('pointerdown', ev => { if (!svg.contains(ev.target)) sair(); }, { capture: true, passive: true });

  const unidade = card.querySelector('[data-unidade]'), chave = card.querySelector('[data-chave]'), tabela = card.querySelector('[data-tabela-propria]');
  function pintar() {
    const m = MEDIDAS[medida], grade = d.grade[medida], quebras = d.quebras[medida];
    const tela = document.createElement('canvas'); tela.width = d.NX; tela.height = d.NY;
    const ctx = tela.getContext('2d'), pixels = ctx.createImageData(d.NX, d.NY), cores = CALOR.map(rgb), neutro = rgb(NEUTRO);
    for (let k = 0; k < grade.length; k++) {
      const c = grade[k]; if (c === ' ') continue;
      const i = k % d.NX, j = (k - i) / d.NX;
      const longe = Math.hypot((i + .5) * d.CEL - d.cx, (j + .5) * d.CEL - d.cy) / d.kmUn - km;   /* fora do anel a cor esmaece */
      const [r, g, b] = c === 'n' || c === 'u' ? neutro : cores[+c];
      pixels.data.set([r, g, b, longe <= 0 ? 255 : Math.round(255 * Math.max(.3, 1 - longe * .2))], k * 4);
    }
    ctx.putImageData(pixels, 0, 0);
    imagem.setAttribute('href', tela.toDataURL());
    if (unidade) unidade.textContent = `${m.unidade} · ${tx('2022 Census', 'Censo 2022')}`;
    if (chave) {
      chave.innerHTML = `<li class="escala" aria-hidden="true"><span class="esc-faixas">${CALOR.map(c => `<i style="background:${c}"></i>`).join('')}</span><span class="esc-rot">${quebras.map(v => `<b>${m.rot(v)}</b>`).join('')}</span></li>` +
        `<li aria-hidden="true"><span class="amostra-neutra"></span>${tx('no data', 'sem dado')}</li>` +
        `<li class="chave-botoes"><span class="seg" role="group" aria-label="${tx('Measure', 'Medida')}">${Object.entries(MEDIDAS).map(([k, x]) => `<button type="button" data-medida="${k}" aria-pressed="${k === medida}">${x.botao}</button>`).join('')}</span></li>`;
      chave.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { medida = b.dataset.medida; pintar(); chave.querySelector(`button[data-medida="${medida}"]`).focus(); }));
    }
    if (tabela) {
      const ordem = [...d.distritos].sort((a, b) => b[medida] - a[medida]).slice(0, 12);
      tabela.innerHTML = tx(`<caption>${m.unidade}: the twelve highest districts (district averages, 2022 Census)</caption><thead><tr><th scope="col">District</th><th scope="col">Per km², R$ million a month</th><th scope="col">Per household head, R$ a month</th></tr></thead><tbody>`, `<caption>${m.unidade}: os doze distritos mais altos (médias dos distritos, Censo 2022)</caption><thead><tr><th scope="col">Distrito</th><th scope="col">Por km², R$ milhões ao mês</th><th scope="col">Por responsável, R$ ao mês</th></tr></thead><tbody>`) +
        ordem.map(x => `<tr><th scope="row">${x.n}</th><td>${nf(x.dens, 1)}</td><td>${nf(x.rm)}</td></tr>`).join('') + '</tbody>';
    }
  }
  pintar();

  if (reduzMovimento) return;
  const dur = tempo('--mov-bloco', 900), ease = curva('--curva', 'cubic-bezier(.33,0,.15,1)');
  const { f } = compasso();
  /* o círculo de recorte parte da Av. Paulista e chega ao canto mais distante do quadro; onde o
     navegador não anima o recorte, sobra a entrada por opacidade */
  const alcance = Math.ceil(Math.hypot(Math.max(d.cx, d.W - d.cx), Math.max(d.cy, d.H - d.cy)));
  imagem.animate([
    { opacity: 0, clipPath: `circle(0px at ${d.cx}px ${d.cy}px)` },
    { opacity: 1, offset: 0.3 },
    { opacity: 1, clipPath: `circle(${alcance}px at ${d.cx}px ${d.cy}px)` },
  ], { duration: dur * 2 * f, easing: ease, fill: 'backwards' });
  camada.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * f, delay: dur * 1.5 * f, easing: ease, fill: 'backwards' });
}

/* ---------- 2. empresas em círculos ---------- */
const RAIO = 15;   /* raio do maior círculo, em unidades do quadro */

export function desenharMapaEmpresas(raiz, d, card) {
  const svg = base(raiz, d, true, tx('Map of formal businesses by district, 15 km around Av. Paulista', 'Mapa das empresas formais por distrito, 15 km em volta da Av. Paulista'));
  const g = svgEl('g', {}, svg);
  const visiveis = d.visiveis.map(i => d.distritos[i]);
  const max = Math.max(...visiveis.map(x => x.est));
  const lista = visiveis.filter(x => x.x > -6 && x.x < d.W + 6 && x.y > -6 && x.y < d.H + 6).sort((a, b) => b.est - a.est);
  const km = d.anel / d.kmUn;
  const circulos = [];
  for (const x of lista) {
    const c = svgEl('circle', { cx: x.x, cy: x.y, r: (RAIO * Math.sqrt(x.est / max)).toFixed(2), class: 'm-bolha', 'fill-opacity': x.km <= km ? .68 : .3 }, g);
    const texto = tx(`<b>${x.n}</b><i>${nf(x.est)}</i> formal businesses<br><i>${nf(100 * x.est / d.rais.cidade, 1)}%</i> of the city · ${nf(x.estkm)} per km²<br>${nf(x.km, 1)} km from Av. Paulista`, `<b>${x.n}</b><i>${nf(x.est)}</i> empresas formais<br><i>${nf(100 * x.est / d.rais.cidade, 1)}%</i> da cidade · ${nf(x.estkm)} por km²<br>${nf(x.km, 1)} km da Av. Paulista`);
    ligarDica(c, texto);
    circulos.push(c);
  }
  enfeites(svg, d);
  const lado = { 'Itaim Bibi': [0, 1], 'Jardim Paulista': [-1, 0], 'Santo Amaro': [0, 1], 'Tatuapé': [0, -1] };   /* para onde vai o rótulo: [x, y] */
  for (const x of lista.filter(z => lado[z.n])) {
    const r = RAIO * Math.sqrt(x.est / max), [dx, dy] = lado[x.n];
    svgEl('text', { x: x.x + dx * (r + 3), y: x.y + dy * (r + 10) + (dy === 0 ? 3.5 : 0) - (dy < 0 ? 6 : 0), class: 'm-rot', 'text-anchor': dx < 0 ? 'end' : dx > 0 ? 'start' : 'middle' }, svg).textContent = x.n;
  }

  const chave = card.querySelector('[data-chave]'), tabela = card.querySelector('[data-tabela-propria]');
  const legenda = () => {   /* as amostras têm o tamanho real dos círculos na tela */
    if (!chave) return;
    const escala = svg.getBoundingClientRect().width / d.W;
    chave.innerHTML = [2000, 8000, 20000].map(v => { const t = (2 * RAIO * Math.sqrt(v / max) * escala).toFixed(1); return `<li aria-hidden="true"><span class="amostra-bolha" style="width:${t}px;height:${t}px"></span><b>${nf(v)}</b></li>`; }).join('') + `<li aria-hidden="true">${tx('businesses', 'empresas')}</li>`;
  };
  legenda();
  if ('ResizeObserver' in window) new ResizeObserver(legenda).observe(raiz);
  if (tabela) {
    const ordem = [...d.distritos].sort((a, b) => b.est - a.est).slice(0, 12);
    tabela.innerHTML = tx(`<caption>Formal businesses by district, ${d.rais.ano}: the twelve highest</caption><thead><tr><th scope="col">District</th><th scope="col">Businesses</th><th scope="col">Share of the city</th></tr></thead><tbody>`, `<caption>Empresas formais por distrito, ${d.rais.ano}: as doze maiores</caption><thead><tr><th scope="col">Distrito</th><th scope="col">Empresas</th><th scope="col">Parte da cidade</th></tr></thead><tbody>`) +
      ordem.map(x => `<tr><th scope="row">${x.n}</th><td>${nf(x.est)}</td><td>${nf(100 * x.est / d.rais.cidade, 1)}%</td></tr>`).join('') + '</tbody>';
  }

  if (reduzMovimento) return;
  const dur = tempo('--mov-bloco', 900), passo = tempo('--mov-ponto', 12), ease = curva('--curva', 'cubic-bezier(.33,0,.15,1)');
  const { f, atraso } = compasso(dur, (circulos.length - 1) * passo);
  circulos.forEach((c, k) => c.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: dur * f, delay: atraso(k * passo), easing: ease, fill: 'backwards' }));
}

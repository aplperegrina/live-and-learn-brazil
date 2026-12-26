/* ==========================================================================
   Cidade 3D do topo da home (desenho Entardecer, 22/12/2026; em 26/12/2026 virou maquete de papel
   em ardósia e azul prateado, com pontos de coral, como nas imagens de compartilhamento)
   Pinheiros e Vila Madalena com os prédios reais do arquivo de vendas (dados/predios-pinheiros.js,
   gerado por scripts/predios/gerar-predios-3d.mjs). Passar o mouse acende o prédio e mostra rua,
   vendas e R$/m²; a lista "Prédios com mais vendas", as setas e a tabela dão os mesmos dados pelo teclado.
   Só carrega em telas a partir de 1101px: o Three.js (assets/js/vendor) e os dados vêm depois da página,
   e no celular nada disso é baixado. Sem WebGL, a lista e a tabela continuam funcionando.
   ========================================================================== */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const PARADO = matchMedia('(prefers-reduced-motion: reduce)');
const LARGO = matchMedia('(min-width: 1101px)');
const EN = (document.documentElement.lang || '').startsWith('en');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const palcoEl = $('#palco');
if (!palcoEl) return;
const V_ = document.currentScript ? new URL(document.currentScript.src).search : '';
const raiz = document.currentScript ? new URL('../../', document.currentScript.src).href : '/';

function carrega(src) { return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = erro; document.head.appendChild(s); }); }

function inicia() {
  if (inicia.feito || !LARGO.matches) return;
  inicia.feito = true;
  Promise.all([carrega(raiz + 'assets/js/vendor/three-r128.min.js'), carrega(raiz + 'dados/predios-pinheiros.js' + V_)])
    .then(monta, () => { document.documentElement.classList.add('sem-cidade'); });
}
LARGO.addEventListener('change', inicia);
if (document.readyState === 'complete') setTimeout(inicia, 300); else addEventListener('load', () => setTimeout(inicia, 300));

function monta() {

/* onde termina a coluna do título, em px do palco: a cena e o cartão ficam à direita dela */
const titulo = $('.abertura-titulo');
function margemTexto() { const t = titulo.getBoundingClientRect(), p = palcoEl.getBoundingClientRect(); return Math.max(0, t.right - p.left + 32); }
function marcaCorte() { palcoEl.style.setProperty('--corte', margemTexto() + 'px'); }
marcaCorte(); addEventListener('resize', marcaCorte);
const P = window.PREDIOS || [];
const INFO = window.PREDIOS_INFO || { periodo: ['', ''], vendas: 0 };
const nf = new Intl.NumberFormat(EN ? 'en-US' : 'pt-BR');
const MESES = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesAno = s => MESES[+s.slice(5, 7) - 1] + (EN ? ' ' : '/') + s.slice(0, 4);
const PERIODO = P.length ? (EN ? 'ITBI records, ' : 'ITBI, ') + mesAno(INFO.periodo[0]) + (EN ? ' to ' : ' a ') + mesAno(INFO.periodo[1]) : '';
const TIPO = EN ? { a: 'apartments', f: 'serviced flats', c: 'office units' } : { a: 'apartamentos', f: 'flats', c: 'salas comerciais' };
const baseM2 = p => p[10] === 'i' ? (EN ? 'm² by tax-record (IPTU) area' : 'm² pela área do IPTU') : (EN ? 'm² of estimated private area, as in the bulletin' : 'm² de área privativa estimada, como no boletim');
const tiposDe = p => [...p[8]].map(c => TIPO[c]).join(EN ? ' and ' : ' e ');
const endereco = p => p[0] + ', ' + p[1];
const vendasTxt = n => nf.format(n) + (EN ? (n === 1 ? ' sale' : ' sales') : (n === 1 ? ' venda' : ' vendas'));

/* =====================================================================
   4. Da tabela à cidade: projeção, quadras, volumes, árvores e postes
      Unidade: metro. x cresce para leste, z para sul.
   ===================================================================== */
const RAIO_Q = 100;   // raio máximo de uma quadra
const MEIA_RUA = 7;   // metade da largura da rua entre duas quadras
const MOD_L = 3.2;    // largura de um módulo de janela
const PE = 3;         // pé-direito: um andar a cada 3 m

function sorteio(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const areaPol = pol => { let s = 0; for (let i = 0; i < pol.length; i++) { const a = pol[i], b = pol[(i + 1) % pol.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/* corta o polígono convexo e fica com o lado em que nx*x + nz*z <= c */
function recorta(pol, nx, nz, c) {
  const out = [];
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length], da = nx * a[0] + nz * a[1] - c, db = nx * b[0] + nz * b[1] - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
/* recua todas as arestas para dentro (abre a rua) */
function encolhe(pol, f) {
  if (pol.length < 3) return pol;
  const s = Math.sign(areaPol(pol)) || 1;
  let out = pol;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez);
    if (L < .01) continue;
    const nx = s * ez / L, nz = -s * ex / L;   // normal para fora
    out = recorta(out, nx, nz, nx * a[0] + nz * a[1] - f);
    if (out.length < 3) return out;
  }
  return out;
}
/* distância de um ponto até a borda do polígono (positiva dentro) */
function folga(pol, x, z, s) {
  let m = Infinity;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez);
    if (L < .01) continue;
    const d = s * (ex * (z - a[1]) - ez * (x - a[0])) / L;
    if (d < m) m = d;
  }
  return m;
}
/* forma do prédio conforme a época; a altura h já vem das vendas */
function volumes(estilo, w, h, d, r) {
  const v = [];
  if (estilo === 0) {            // até 1979: lâmina simples e caixa-d'água
    v.push({ dx: 0, dz: 0, y: 0, w, h, d });
    v.push({ dx: (r() - .5) * w * .4, dz: (r() - .5) * d * .4, y: h, w: w * .36, h: 3.6, d: d * .36, liso: 1 });
  } else if (estilo === 1) {     // 1980 a 1999: embasamento, corpo e últimos andares recuados
    v.push({ dx: 0, dz: 0, y: 0, w: w * 1.16, h: 6, d: d * 1.16 });
    v.push({ dx: 0, dz: 0, y: 6, w, h: h - 12, d });
    v.push({ dx: 0, dz: 0, y: h - 6, w: w * .74, h: 6, d: d * .74 });
    v.push({ dx: 0, dz: 0, y: h, w: w * .3, h: 3, d: d * .3, liso: 1 });
  } else if (estilo === 2) {     // 2000 a 2014: embasamento largo, torre com varandas e coroamento em laje
    v.push({ dx: 0, dz: 0, y: 0, w: w * 1.24, h: 6, d: d * 1.24 });
    v.push({ dx: 0, dz: 0, y: 6, w, h: h - 6, d });
    v.push({ dx: 0, dz: 0, y: h, w: w * 1.08, h: 1.2, d: d * 1.08, liso: 1 });
    v.push({ dx: 0, dz: 0, y: h + 1.2, w: w * .46, h: 4.2, d: d * .46, liso: 1 });
  } else {                       // 2015 em diante e comerciais: torre de vidro com recuo no terço de cima
    const corte = Math.round(h * .66 / PE) * PE, lado = r() < .5 ? -1 : 1;
    v.push({ dx: 0, dz: 0, y: 0, w: w * 1.28, h: 6, d: d * 1.28 });
    v.push({ dx: 0, dz: 0, y: 6, w, h: corte - 6, d });
    v.push({ dx: lado * w * .1, dz: 0, y: corte, w: w * .8, h: h - corte, d: d * .86 });
    v.push({ dx: lado * w * .1, dz: 0, y: h, w: w * .8, h: 1.5, d: d * .1, liso: 1 });
  }
  return v;
}

function modelo() {
  if (modelo.pronto) return modelo.pronto;
  /* projeção: lat/lng em metros a partir do centro do bairro */
  let la = [90, -90], ln = [180, -180];
  for (const p of P) { la = [Math.min(la[0], p[2]), Math.max(la[1], p[2])]; ln = [Math.min(ln[0], p[3]), Math.max(ln[1], p[3])]; }
  const la0 = (la[0] + la[1]) / 2, ln0 = (ln[0] + ln[1]) / 2;
  const kLa = 110574, kLn = 111320 * Math.cos(la0 * Math.PI / 180);
  const maxV = P.reduce((m, p) => Math.max(m, p[5]), 1);

  /* no arquivo, o ponto de cada prédio é o centro da quadra: prédios da mesma quadra chegam empilhados */
  const mapa = new Map();
  P.forEach((p, i) => {
    const k = p[2] + ',' + p[3];
    if (!mapa.has(k)) mapa.set(k, { x: (p[3] - ln0) * kLn, z: -(p[2] - la0) * kLa, ids: [] });
    mapa.get(k).ids.push(i);
  });
  const quadras = [...mapa.values()], predios = new Array(P.length), arvores = [], postes = [];
  const r = sorteio(2026);
  let andMin = 999, andMax = 0;

  for (const q of quadras) {
    /* a quadra é a região mais perto deste ponto do que dos pontos vizinhos, menos a rua */
    let pol = [];
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; pol.push([q.x + Math.cos(a) * RAIO_Q, q.z + Math.sin(a) * RAIO_Q]); }
    for (const o of quadras) {
      if (o === q) continue;
      const dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz);
      if (d > RAIO_Q * 2 || d < 1) continue;
      pol = recorta(pol, dx / d, dz / d, (dx / d) * (q.x + dx / 2) + (dz / d) * (q.z + dz / 2));
      if (pol.length < 3) break;
    }
    pol = encolhe(pol, MEIA_RUA);
    if (pol.length < 3 || Math.abs(areaPol(pol)) < 150) { pol = []; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; pol.push([q.x + Math.cos(a) * 14, q.z + Math.sin(a) * 14]); } }
    q.pol = pol; q.s = Math.sign(areaPol(pol)) || 1;

    /* centro e direção da quadra (a da aresta mais comprida) */
    let cx = 0, cz = 0; for (const v of pol) { cx += v[0]; cz += v[1]; } cx /= pol.length; cz /= pol.length;
    let ang = 0, maior = 0;
    pol.forEach((a, i) => { const b = pol[(i + 1) % pol.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > maior) { maior = L; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } });
    const co = Math.cos(ang), si = Math.sin(ang), n = q.ids.length;

    /* vagas em grade dentro da quadra; a grade aperta até caberem todos os prédios */
    let passo = 30, vagas = [];
    for (; ; passo *= .9) {
      vagas = [];
      const k = Math.ceil(RAIO_Q / passo);
      for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) {
        const x = cx + (i * co - j * si) * passo, z = cz + (i * si + j * co) * passo, f = folga(pol, x, z, q.s);
        if (f >= passo * .45) vagas.push({ x, z, f });
      }
      if (vagas.length >= n || passo < 8) break;
    }
    vagas.sort((a, b) => n >= 3 ? a.f - b.f : b.f - a.f);   // muitos prédios: primeiro junto à rua; poucos: no meio
    vagas = vagas.slice(0, n);
    while (vagas.length < n) vagas.push({ x: cx + (r() - .5) * 30, z: cz + (r() - .5) * 30, f: 0 });
    for (let i = vagas.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [vagas[i], vagas[j]] = [vagas[j], vagas[i]]; }

    q.ids.forEach((id, k) => {
      const p = P[id], v = vagas[k];
      const andares = Math.round(5 + 30 * Math.sqrt(p[5] / maxV)), h = andares * PE;   // a altura vem do número de vendas
      andMin = Math.min(andMin, andares); andMax = Math.max(andMax, andares);
      const base = Math.min(Math.max(Math.sqrt(p[7]) * 1.6, 12), 26), lim = passo * .78;   // a largura vem da área da planta
      const w = Math.min(base * (.85 + r() * .3), lim), d = Math.min(base * (.85 + r() * .3), lim);
      const ano = p[4];
      const estilo = p[8] === 'c' ? 3 : ano >= 2015 ? 3 : ano >= 2000 ? 2 : ano >= 1980 ? 1 : ano ? 0 : (r() * 3) | 0;
      const partes = volumes(estilo, w, h, d, r);
      predios[id] = { i: id, x: v.x, z: v.z, co, si, w, d, h, andares, estilo, partes, topo: Math.max(...partes.map(t => t.y + t.h)), tom: (r() * 4) | 0, u0: (r() * 16) | 0, v0: (r() * 32) | 0 };
    });

    /* postes e árvores na calçada; algumas árvores no miolo da quadra */
    const ocupado = (x, z, m) => q.ids.some(id => { const b = predios[id], dx = x - b.x, dz = z - b.z, lx = dx * b.co + dz * b.si, lz = -dx * b.si + dz * b.co; return Math.abs(lx) < b.w * .64 + m && Math.abs(lz) < b.d * .64 + m; });
    pol.forEach((a, i) => {
      const b = pol[(i + 1) % pol.length], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez);
      if (L < 12) return;
      const ux = ex / L, uz = ez / L, nx = -q.s * uz, nz = q.s * ux;   // normal para dentro
      const np = Math.max(1, Math.round(L / 44));
      for (let k = 0; k < np; k++) { const t = (k + .5) / np * L; postes.push([a[0] + ux * t + nx * 1.5, a[1] + uz * t + nz * 1.5]); }
      const na = Math.floor(L / 20);
      for (let k = 0; k < na; k++) { const t = (k + .3 + r() * .4) / na * L, x = a[0] + ux * t + nx * 5, z = a[1] + uz * t + nz * 5; if (!ocupado(x, z, 3)) arvores.push([x, z, 3 + r() * 2.2]); }
    });
    const miolo = Math.min(7, 1 + Math.floor(Math.abs(areaPol(pol)) / 1800));
    for (let k = 0, t = 0; k < miolo && t < 24; t++) { const x = cx + (r() - .5) * 150, z = cz + (r() - .5) * 150; if (folga(pol, x, z, q.s) > 9 && !ocupado(x, z, 4)) { arvores.push([x, z, 3.4 + r() * 2.6]); k++; } }
  }

  /* para onde a câmera olha ao abrir: dos cinco prédios da lista, o que tem mais vizinhos */
  const vizinhos = (b, raio) => predios.reduce((n, o) => n + (Math.hypot(o.x - b.x, o.z - b.z) < raio ? 1 : 0), 0);
  let focoHero = 0, melhor = -1;
  for (let i = 0; i < Math.min(5, P.length); i++) { const n = vizinhos(predios[i], 350); if (n > melhor) { melhor = n; focoHero = i; } }
  const focoMadalena = Math.max(0, P.findIndex(p => p[9] === 1));

  return modelo.pronto = { predios, quadras, arvores, postes, andMin, andMax, focoHero, focoMadalena };
}

/* ---------- malhas: todos os prédios de um mesmo tipo de janela viram uma malha só ---------- */
const LISO_U = .5 / 256, LISO_V = 1 - .5 / 512;   // ponto da textura sem janela (para lajes e coberturas)
const lote = () => ({ pos: [], nor: [], uv: [], cor: [], idx: [] });
function fecha(L) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(L.nor, 3));
  if (L.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(L.uv, 2));
  if (L.cor) g.setAttribute('color', new THREE.Float32BufferAttribute(L.cor, 3));
  g.setIndex(L.idx);
  g.computeBoundingSphere();
  return g;
}
/* acrescenta ao lote um volume do prédio b: quatro fachadas com janelas, quatro cantos chanfrados e a cobertura.
   O canto leva a normal das duas fachadas vizinhas, uma em cada aresta: com a luz, ele parece arredondado. */
function caixa(L, b, pt, cor, corTopo, infla) {
  const f = infla || 1, hw = pt.w / 2 * f, hd = pt.d / 2 * f, y0 = pt.y, y1 = pt.y + pt.h + (infla ? .5 : 0);
  const c = .12;   // dobra de papel: canto vivo, sem arredondar
  const gira = (lx, lz) => [b.x + (pt.dx + lx) * b.co - (pt.dz + lz) * b.si, b.z + (pt.dx + lx) * b.si + (pt.dz + lz) * b.co];
  const nor = (nx, nz) => [nx * b.co - nz * b.si, nx * b.si + nz * b.co];
  const cr = () => { for (let i = 0; i < 4; i++) L.cor.push(cor[0], cor[1], cor[2]); };
  /* uma face vertical de e (esquerda, vista de fora) até d, com a normal ne em e e nd em d */
  const face = (e, d, ne, nd, uv) => {
    const k = L.pos.length / 3, E = gira(e[0], e[1]), D = gira(d[0], d[1]), NE = nor(ne[0], ne[1]), ND = nor(nd[0], nd[1]);
    L.pos.push(E[0], y0, E[1], D[0], y0, D[1], D[0], y1, D[1], E[0], y1, E[1]);
    L.nor.push(NE[0], 0, NE[1], ND[0], 0, ND[1], ND[0], 0, ND[1], NE[0], 0, NE[1]);
    L.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    L.uv.push(...uv); cr();
  };
  const rows = Math.max(1, Math.round(pt.h / PE)), liso = [LISO_U, LISO_V, LISO_U, LISO_V, LISO_U, LISO_V, LISO_U, LISO_V];
  const meia = (nx, nz) => nx ? [hw, hd] : [hd, hw];   // [metade na direção da normal, metade ao longo da fachada]
  for (const [nx, nz] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) {
    const rx = nz, rz = -nx, [a, m] = meia(nx, nz), larg = 2 * (m - c);
    const e = [nx * a - rx * (m - c), nz * a - rz * (m - c)], d = [nx * a + rx * (m - c), nz * a + rz * (m - c)];
    let uv = liso;
    if (!pt.liso) { const cols = Math.max(1, Math.round(larg / MOD_L)), u0 = b.u0 / 16, u1 = (b.u0 + cols) / 16, v0 = b.v0 / 32, v1 = (b.v0 + rows) / 32; uv = [u0, v0, u1, v0, u1, v1, u0, v1]; }
    face(e, d, [nx, nz], [nx, nz], uv);
    /* o canto à direita desta fachada vai até o começo da fachada vizinha, cuja normal é (rx, rz) */
    const [a2, m2] = meia(rx, rz), r2x = rz, r2z = -rx;
    face(d, [rx * a2 - r2x * (m2 - c), rz * a2 - r2z * (m2 - c)], [nx, nz], [rx, rz], liso);
  }
  /* cobertura: um octógono em leque */
  const oct = [[-hw, -(hd - c)], [-hw, hd - c], [-(hw - c), hd], [hw - c, hd], [hw, hd - c], [hw, -(hd - c)], [hw - c, -hd], [-(hw - c), -hd]];
  const k0 = L.pos.length / 3, C = gira(0, 0);
  L.pos.push(C[0], y1, C[1]);
  for (const [x, z] of oct) { const P2 = gira(x, z); L.pos.push(P2[0], y1, P2[1]); }
  for (let i = 0; i < 9; i++) { L.nor.push(0, 1, 0); L.uv.push(LISO_U, LISO_V); L.cor.push(corTopo[0], corTopo[1], corTopo[2]); }
  for (let i = 0; i < 8; i++) L.idx.push(k0, k0 + 1 + i, k0 + 1 + (i + 1) % 8);
}
/* cartões da maquete, por tipo de prédio */
const TONS = [
  ['#E4EBF5', '#AAB6C9', '#F3F7FC', '#8D9AB0'],
  ['#CCD5E3', '#9AA8C0', '#EDF2F9', '#66738A'],
  ['#EDF2F9', '#B9CDEC', '#CCD5E3', '#AAB6C9'],
  ['#A9C6F0', '#7F93B3', '#CCD5E3', '#56627A']
];
const CORAL = '#E9552C';   // um telhado a cada TELHADO prédios
const TELHADO = 12;
/* o corte claro do papel nas arestas de cada volume: quatro dobras e o contorno da cobertura */
function dobras(predios) {
  const v = [];
  for (const b of predios) for (const pt of b.partes) {
    const hw = pt.w / 2 + .1, hd = pt.d / 2 + .1, y1 = pt.y + pt.h + .1;
    const q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [b.x + (pt.dx + lx) * b.co - (pt.dz + lz) * b.si, b.z + (pt.dx + lx) * b.si + (pt.dz + lz) * b.co]);
    for (let i = 0; i < 4; i++) { const a = q[i], c = q[(i + 1) % 4]; v.push(a[0], y1, a[1], c[0], y1, c[1], a[0], pt.y, a[1], a[0], y1, a[1]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return g;
}
/* árvore de encaixe: duas silhuetas de papel em cruz, com 2 unidades de altura e a base em y = -1 */
function recorteArvore() {
  const pos = [], nor = [], idx = [], pts = [[-.1, -1], [.1, -1], [.1, -.45]];
  for (let k = 0; k <= 16; k++) { const a = -Math.PI * .42 + k / 16 * Math.PI * 1.84, o = 1 + .09 * Math.cos(k * 2.1); pts.push([Math.cos(a) * .78 * o, .22 + Math.sin(a) * .8 * o]); }
  pts.push([-.1, -.45]);
  for (const [cx, cz] of [[1, 0], [0, 1]]) for (const lado of [1, -1]) {
    const k0 = pos.length / 3; pos.push(0, .1, 0); nor.push(-cz * lado * .5, .85, cx * lado * .5);
    for (const [x, y] of pts) { pos.push(x * cx, y, x * cz); nor.push(-cz * lado * .5, .85, cx * lado * .5); }
    for (let i = 0; i < pts.length; i++) { const a = k0 + 1 + i, b = k0 + 1 + (i + 1) % pts.length; if (lado > 0) idx.push(k0, a, b); else idx.push(k0, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
function geometrias() {
  if (geometrias.pronto) return geometrias.pronto;
  const M = modelo(), lotes = [lote(), lote(), lote(), lote()];
  const linear = hex => { const c = new THREE.Color(hex).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
  const tons = TONS.map(l => l.map(linear));
  for (const b of M.predios) { const c = tons[b.estilo][b.tom], topo = b.i % TELHADO === 7 ? linear(CORAL) : c.map(v => Math.min(1, v * 1.12 + .02)); for (const pt of b.partes) caixa(lotes[b.estilo], b, pt, c, topo); }
  const cortes = dobras(M.predios);
  /* quadras: um leque de triângulos por quadra; a calçada é a quadra inteira, um pouco acima do asfalto,
     e o miolo (a quadra recuada 3,5 m) fica por cima dela, mais escuro */
  const leque = (Q, pol, s, y) => {
    const k0 = Q.pos.length / 3, n = pol.length;
    let cx = 0, cz = 0; for (const v of pol) { cx += v[0]; cz += v[1]; }
    Q.pos.push(cx / n, y, cz / n); Q.nor.push(0, 1, 0);
    for (const v of pol) { Q.pos.push(v[0], y, v[1]); Q.nor.push(0, 1, 0); }
    for (let i = 0; i < n; i++) { const a = k0 + 1 + i, b = k0 + 1 + (i + 1) % n; if (s > 0) Q.idx.push(k0, b, a); else Q.idx.push(k0, a, b); }
  };
  const Q = { pos: [], nor: [], idx: [] }, Mi = { pos: [], nor: [], idx: [] }, faixa = [];
  for (const q of M.quadras) {
    leque(Q, q.pol, q.s, .35);
    const dentro = encolhe(q.pol, 3.5);
    if (dentro.length >= 3) leque(Mi, dentro, q.s, .5);
    /* o meio da rua: a borda da quadra empurrada para fora meia rua (cada aresta anda MEIA_RUA e os cantos se reencontram) */
    const n = q.pol.length, lin = [];
    for (let i = 0; i < n; i++) {
      const a = q.pol[i], b = q.pol[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], Lg = Math.hypot(ex, ez) || 1;
      lin.push({ a, nx: q.s * ez / Lg, nz: -q.s * ex / Lg, ex: ex / Lg, ez: ez / Lg });
    }
    const pts = lin.map((l, i) => {
      const o = lin[(i + n - 1) % n], px = l.a[0] + l.nx * MEIA_RUA, pz = l.a[1] + l.nz * MEIA_RUA, qx = l.a[0] + o.nx * MEIA_RUA, qz = l.a[1] + o.nz * MEIA_RUA;
      const den = l.ex * o.ez - l.ez * o.ex;
      if (Math.abs(den) < 1e-3) return [px, pz];
      const t = ((qx - px) * o.ez - (qz - pz) * o.ex) / den;
      return Math.abs(t) > 40 ? [px, pz] : [px + l.ex * t, pz + l.ez * t];
    });
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 10) faixa.push(a[0], .45, a[1], b[0], .45, b[1]); }
  }
  const linhas = new THREE.BufferGeometry();
  linhas.setAttribute('position', new THREE.Float32BufferAttribute(faixa, 3));
  const postes = new THREE.BufferGeometry();
  postes.setAttribute('position', new THREE.Float32BufferAttribute(M.postes.flatMap(p => [p[0], 7.5, p[1]]), 3));
  return geometrias.pronto = {
    cortes, estilos: lotes.map(fecha), quadras: fecha(Q), miolos: fecha(Mi), linhas, postes,
    arvore: recorteArvore(),
    poca: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    anel: new THREE.RingGeometry(.86, 1, 72).rotateX(-Math.PI / 2)
  };
}

/* ---------- texturas desenhadas em canvas: quatro tipos de janela, luz de poste ---------- */
function texturas() {
  if (texturas.pronto) return texturas.pronto;
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const tex = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  const frias = ['#EAF3FF', '#D6E6FC', '#C3D9F8', '#F6FAFF', '#B4D1F7'], quente = '#FF9272';   // uma janela coral a cada 30 acesas, mais ou menos
  /* cada textura tem 16 módulos de largura por 32 andares; as 3 primeiras linhas de cada módulo ficam sem janela */
  const JANELA = [
    { x: 4, y: 5, w: 8, h: 8, vidro: '#5C6A85', parede: '#ffffff', acesas: .36 },    // 0 grade de janelas soltas
    { x: 0, y: 6, w: 16, h: 7, vidro: '#56647F', parede: '#ffffff', acesas: .34 },  // 1 faixa contínua
    { x: 2, y: 4, w: 12, h: 9, vidro: '#5C6A85', parede: '#ffffff', acesas: .36 },   // 2 varanda com laje clara
    { x: 1, y: 3, w: 14, h: 13, vidro: '#6E86AE', parede: '#E3EBF7', acesas: .34 }   // 3 pele de vidro
  ];
  const jan = JANELA.map((j, e) => {
    const base = tela(256, 512), luz = tela(256, 512), b = base.getContext('2d'), l = luz.getContext('2d'), r = sorteio(11 + e * 7);
    b.fillStyle = j.parede; b.fillRect(0, 0, 256, 512);
    l.fillStyle = '#000'; l.fillRect(0, 0, 256, 512);
    for (let lin = 0; lin < 32; lin++) for (let col = 0; col < 16; col++) {
      const x = col * 16, y = lin * 16;
      b.fillStyle = j.vidro; b.fillRect(x + j.x, y + j.y, j.w, j.h);
      if (e === 2) { b.fillStyle = '#F6F9FE'; b.fillRect(x + 1, y + 13, 14, 2); }
      if (r() < j.acesas) { l.globalAlpha = .5 + r() * .5; l.fillStyle = r() < .045 ? quente : frias[(r() * frias.length) | 0]; l.fillRect(x + j.x, y + j.y, j.w, j.h); }
    }
    /* fibra do cartão: manchas bem fracas, claras e escuras */
    for (let k = 0; k < 2600; k++) { b.globalAlpha = .05 + r() * .05; b.fillStyle = r() < .5 ? '#ffffff' : '#3E495F'; b.fillRect(r() * 256, r() * 512, 1 + r() * 5, 1); }
    b.globalAlpha = 1;
    return { map: tex(base), luz: tex(luz) };
  });
  const halo = tela(64, 64), h = halo.getContext('2d'), g = h.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  h.fillStyle = g; h.fillRect(0, 0, 64, 64);
  return texturas.pronto = { jan, halo: new THREE.CanvasTexture(halo) };
}

/* ---------- qual prédio um raio atinge (teste direto contra os volumes, sem percorrer triângulos) ---------- */
function apanha(M, o, d) {
  let melhor = -1, tMin = Infinity;
  for (const b of M.predios) {
    const ox = o.x - b.x, oz = o.z - b.z;
    const lox = ox * b.co + oz * b.si, loz = -ox * b.si + oz * b.co, ldx = d.x * b.co + d.z * b.si, ldz = -d.x * b.si + d.z * b.co;
    for (const pt of b.partes) {
      const min = [pt.dx - pt.w / 2 - 1, pt.y, pt.dz - pt.d / 2 - 1], max = [pt.dx + pt.w / 2 + 1, pt.y + pt.h, pt.dz + pt.d / 2 + 1];
      const O = [lox, o.y, loz], D = [ldx, d.y, ldz];
      let t0 = 0, t1 = Infinity, fora = false;
      for (let k = 0; k < 3 && !fora; k++) {
        if (Math.abs(D[k]) < 1e-9) { if (O[k] < min[k] || O[k] > max[k]) fora = true; continue; }
        let a = (min[k] - O[k]) / D[k], c = (max[k] - O[k]) / D[k];
        if (a > c) { const s = a; a = c; c = s; }
        if (a > t0) t0 = a; if (c < t1) t1 = c;
        if (t0 > t1) fora = true;
      }
      if (!fora && t0 < tMin) { tMin = t0; melhor = b.i; }
    }
  }
  return melhor;
}

/* =====================================================================
   5. A cena: luz de entardecer, névoa, sombra longa e câmera
   ===================================================================== */
const VISTAS = {
  /* home: vista alta sobre o trecho mais denso, vai e volta devagar */
  hero: { fov: 30, raio: 560, alt: 330, ang: -65, vai: .22, mira: 30, nevoa: .00085, sombra: 1100, poste: 4.5, desl: [-.135, -.04], toque: true },
  /* boletim: um giro lento e mais próximo, só ilustração */
  quadra: { fov: 34, raio: 250, alt: 175, ang: 40, gira: .035, mira: 18, nevoa: .0016, sombra: 520, poste: 3.5, fundo: true },
  /* seu condomínio: o bairro visto de longe, como horizonte */
  skyline: { fov: 6.5, raio: 1500, alt: 110, ang: -90, vai: .03, mira: 40, nevoa: .00042, sombra: 1500, poste: 7, fixo: [1100, -300] }
};
const NEVOA = 0x4B576C;                                          // a mesma cor do céu na altura do horizonte
const SOL = [-.74, .52, -.36];                                   // luz fria de lado, cerca de 32° acima do horizonte: sombra curta, como a de uma maquete sobre a mesa
const CENAS = {};
/* no three r128 a cor de luz e de material entra na conta como está; aqui ela é escrita como se vê na tela e convertida para linear */
const COR = hex => new THREE.Color(hex).convertSRGBToLinear();

function cidade(el, tipo) {
  const V = VISTAS[tipo], M = modelo(), G = geometrias(), T = texturas(), cv = $('canvas', el);
  let ren;
  try { ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: !V.fundo }); } catch (e) { el.classList.add('sem-3d'); return null; }
  ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  ren.outputEncoding = THREE.sRGBEncoding;
  ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1;
  ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  ren.shadowMap.autoUpdate = false;   // a cidade não se mexe: a sombra só é refeita quando a câmera muda de lugar

  const cena = new THREE.Scene();
  cena.fog = new THREE.FogExp2(NEVOA, V.nevoa);
  if (V.fundo) cena.background = new THREE.Color(NEVOA);
  const cam = new THREE.PerspectiveCamera(V.fov, 1, 10, 14000);

  /* luz: um refletor branco frio manda; o céu ardósia enche as sombras de azul */
  cena.add(new THREE.HemisphereLight(COR(0xAEBBD0), COR(0x3E4858), .72));
  cena.add(new THREE.AmbientLight(COR(0x6E7A8E), .4));
  const frio = new THREE.DirectionalLight(COR(0xA9C2E8), .3); frio.position.set(.7, .6, .4); cena.add(frio);
  const sol = new THREE.DirectionalLight(COR(0xFFFFFF), 2.5);
  sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
  const sc = sol.shadow.camera; sc.left = sc.bottom = -V.sombra; sc.right = sc.top = V.sombra; sc.near = 200; sc.far = 5600; sc.updateProjectionMatrix();
  sol.shadow.bias = -.0006; sol.shadow.normalBias = 1.2;
  cena.add(sol, sol.target);
  const dirSol = new THREE.Vector3(...SOL).normalize();

  /* asfalto, quadras, prédios, árvores e postes */
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: COR(0x4A525F), roughness: 1 }));
  chao.receiveShadow = true; cena.add(chao);
  const quadras = new THREE.Mesh(G.quadras, new THREE.MeshStandardMaterial({ color: COR(0xE3EBF6), roughness: 1 }));   // calçada
  quadras.receiveShadow = true; cena.add(quadras);
  const miolos = new THREE.Mesh(G.miolos, new THREE.MeshStandardMaterial({ color: COR(0x8E99AB), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
  miolos.receiveShadow = true; cena.add(miolos);
  const faixas = new THREE.LineSegments(G.linhas, new THREE.LineDashedMaterial({ color: COR(0xD6E4F7), dashSize: 5, gapSize: 6, transparent: true, opacity: .55 }));
  faixas.computeLineDistances(); cena.add(faixas);
  G.estilos.forEach((g, e) => {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: T.jan[e].map, emissiveMap: T.jan[e].luz, emissive: 0xffffff, emissiveIntensity: .95, vertexColors: true, roughness: 1, metalness: 0 }));
    m.castShadow = m.receiveShadow = true; cena.add(m);
  });
  cena.add(new THREE.LineSegments(G.cortes, new THREE.LineBasicMaterial({ color: COR(0xF6FAFF), transparent: true, opacity: .5 })));   // o corte do papel
  const mtx = new THREE.Matrix4(), pos = new THREE.Vector3(), esc3 = new THREE.Vector3(), giro = new THREE.Quaternion(), EIXO = new THREE.Vector3(0, 1, 0);
  [0x9DB0CB, 0xC4D3E8].forEach((cor, k) => {
    const lista = M.arvores.filter((a, i) => i % 2 === k);
    const im = new THREE.InstancedMesh(G.arvore, new THREE.MeshStandardMaterial({ color: COR(cor), roughness: 1 }), lista.length);
    lista.forEach((a, i) => { mtx.compose(pos.set(a[0], a[2] * 1.35 + .4, a[1]), giro.setFromAxisAngle(EIXO, i * 1.7), esc3.set(a[2] * 1.25, a[2] * 1.35, a[2] * 1.25)); im.setMatrixAt(i, mtx); });
    im.castShadow = true; im.frustumCulled = false; cena.add(im);
  });
  giro.identity();
  const pocas = new THREE.InstancedMesh(G.poca, new THREE.MeshBasicMaterial({ map: T.halo, color: COR(0xBBD5FF), transparent: true, opacity: .16, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }), M.postes.length);
  M.postes.forEach((p, i) => { mtx.compose(pos.set(p[0], 1, p[1]), giro, esc3.set(26, 1, 26)); pocas.setMatrixAt(i, mtx); });
  pocas.frustumCulled = false; cena.add(pocas);
  const lampadas = new THREE.Points(G.postes, new THREE.PointsMaterial({ map: T.halo, color: COR(0xE6F1FF), opacity: .85, fog: false, size: V.poste / Math.tan(V.fov * Math.PI / 360), sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  lampadas.frustumCulled = false; cena.add(lampadas);

  /* prédio aceso: brilha em azul prateado por conta própria (aparece nas faces em sombra e através da névoa), com anel coral no chão e uma luz que clareia os vizinhos */
  const matsAceso = T.jan.map(j => new THREE.MeshStandardMaterial({ map: j.map, color: COR(0x8FB8F5), emissive: COR(0xC3DDFF), emissiveMap: j.map, emissiveIntensity: 1, roughness: 1, fog: false }));
  const anel = new THREE.Mesh(G.anel, new THREE.MeshBasicMaterial({ color: COR(0xFF8E6E), transparent: true, opacity: .9, depthWrite: false }));
  anel.visible = false; cena.add(anel);
  const luz = new THREE.PointLight(COR(0xA9CCFF), 0, 220, 1.4); cena.add(luz);
  let meshAceso = null, aceso = -1, brilho = 0;
  function acende(i) {
    if (i === aceso) return;
    aceso = i;
    if (meshAceso) { cena.remove(meshAceso); meshAceso.geometry.dispose(); meshAceso = null; }
    if (i < 0) { anel.visible = false; return; }
    const b = M.predios[i], L = lote();
    b.partes.forEach(pt => caixa(L, b, pt, [1, 1, 1], [.8, .8, .8], 1.045));
    meshAceso = new THREE.Mesh(fecha(L), matsAceso[b.estilo]); cena.add(meshAceso);
    anel.scale.setScalar(Math.max(b.w, b.d) * 1.05 + 6); anel.position.set(b.x, 1.3, b.z); anel.visible = true;
    luz.position.set(b.x, b.topo * .55, b.z);
    brilho = PARADO.matches ? 1 : 0;
  }

  /* câmera */
  const alvo = new THREE.Vector3(), quer = new THREE.Vector3();
  const inicio = V.fixo ? { x: V.fixo[0], z: V.fixo[1] } : M.predios[tipo === 'hero' ? M.focoHero : M.focoMadalena];
  alvo.set(inicio.x, 0, inicio.z); quer.copy(alvo);
  let t = 0, mx = 0, my = 0, pmx = 0, pmy = 0, sel = tipo === 'hero' ? M.focoHero : -1, hov = -1, quadros = 0;
  function posiciona() {
    const a = V.ang * Math.PI / 180 + (V.gira ? t * V.gira : Math.sin(t * .09) * (V.vai || 0)) + pmx * .05;
    cam.position.set(alvo.x + Math.cos(a) * V.raio, V.alt - pmy * 22, alvo.z + Math.sin(a) * V.raio);
    cam.lookAt(alvo.x, V.mira, alvo.z);
    cam.updateMatrixWorld();
  }
  const centroSombra = new THREE.Vector3(1e9, 0, 0);
  function sombra() {
    if (Math.hypot(alvo.x - centroSombra.x, alvo.z - centroSombra.z) < 220) return;
    centroSombra.copy(alvo);
    sol.target.position.set(alvo.x, 0, alvo.z); sol.target.updateMatrixWorld();
    sol.position.copy(sol.target.position).addScaledVector(dirSol, 2600);
    ren.shadowMap.needsUpdate = true;
  }
  function tamanho() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    ren.setSize(w, h, false);
    cam.aspect = w / h;
    if (V.desl && innerWidth > 1000) cam.setViewOffset(w, h, V.desl[0] * w, V.desl[1] * h, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    pede();
  }

  /* laço: só roda com a cena na tela, a aba visível e o movimento permitido */
  let raf = 0, ult = 0, visivel = false, economia = false, soma = 0, cont = 0, degrau = 0;
  const ouvintes = [];
  const anima = () => visivel && !document.hidden && !PARADO.matches && !economia;
  function quadro(agora) {
    raf = 0;
    const parado = PARADO.matches, dt = Math.min(Math.max((agora - ult) / 1000, 0), .1) || 0;
    ult = agora;
    if (!parado && !economia) t += dt;
    const ease = v => parado ? 1 : 1 - Math.exp(-dt * v);
    alvo.lerp(quer, ease(3.2));
    pmx += (mx - pmx) * ease(4); pmy += (my - pmy) * ease(4);
    brilho += ((aceso >= 0 ? 1 : 0) - brilho) * ease(9);
    if (meshAceso) meshAceso.material.emissiveIntensity = .25 + .75 * brilho;
    luz.intensity = .9 * brilho;
    if (anel.visible) anel.material.opacity = parado ? .9 : .72 + .18 * Math.sin(t * 2.4);
    posiciona(); sombra();
    ren.render(cena, cam); quadros++;
    ouvintes.forEach(f => f());
    /* máquina lenta: primeiro cai a resolução, depois para o vai e vem (a cena só redesenha quando alguém interage) */
    if (dt > 0 && !parado) {
      soma += dt; cont++;
      if (cont === 50) {
        const m = soma / cont; soma = cont = 0;
        if (m > .034 && degrau === 0) { degrau = 1; ren.setPixelRatio(1); tamanho(); }
        else if (m > .05 && degrau === 1) { degrau = 2; economia = true; }
      }
    }
    const longe = alvo.distanceToSquared(quer) > 1 || Math.abs(mx - pmx) > .002 || Math.abs(my - pmy) > .002 || Math.abs((aceso >= 0 ? 1 : 0) - brilho) > .01;
    if (anima() || (visivel && !parado && longe)) raf = requestAnimationFrame(quadro);
  }
  function pede() { if (!raf) { if (!anima()) ult = performance.now(); raf = requestAnimationFrame(quadro); } }

  /* mouse: o prédio sob o ponteiro acende; a câmera acompanha de leve */
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function apanhaEm(cx, cy) {
    const r = cv.getBoundingClientRect();
    if (cx - r.left < margemTexto()) return -1;   // trecho escondido atrás do texto
    ndc.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2);
    rc.setFromCamera(ndc, cam);
    return apanha(M, rc.ray.origin, rc.ray.direction);
  }
  const mostra = () => { acende(hov >= 0 ? hov : sel); ouvintes.forEach(f => f(true)); pede(); };
  if (V.toque) {
    cv.addEventListener('pointermove', e => { const i = apanhaEm(e.clientX, e.clientY); cv.style.cursor = i >= 0 ? 'pointer' : ''; if (i !== hov) { hov = i; mostra(); } });
    cv.addEventListener('pointerleave', () => { if (hov !== -1) { hov = -1; mostra(); } });
    cv.addEventListener('click', e => { const i = apanhaEm(e.clientX, e.clientY); if (i >= 0) { sel = i; hov = -1; mostra(); } });
    const topo = el.closest('.abertura');
    topo.addEventListener('pointermove', e => { if (PARADO.matches || e.pointerType === 'touch') return; const r = topo.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width * 2 - 1; my = (e.clientY - r.top) / r.height * 2 - 1; pede(); });
    topo.addEventListener('pointerleave', () => { mx = my = 0; pede(); });
  }

  new ResizeObserver(tamanho).observe(el);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pede(); });
  PARADO.addEventListener('change', pede);
  acende(sel); posiciona(); sombra(); tamanho();

  const v3 = new THREE.Vector3();
  return {
    M, cv, tipo,
    visivel(v) { visivel = v; if (v) pede(); },
    aoQuadro(f) { ouvintes.push(f); },
    atual: () => aceso,
    estado: () => ({ sel, hov, aceso, quadros, economia, degrau }),
    /* só para a medição: posição da câmera e um quadro com o relógio adiantado em ms */
    camera: () => cam.position.toArray().map(v => +v.toFixed(1)),
    quadroDeTeste(ms) { ult = performance.now() - ms; quadro(performance.now()); },
    /* só para a medição: cor média do desenho em volta de cada ponto [x, y] (px do canvas), lida logo depois de um quadro */
    amostra(pontos) {
      quadro(performance.now());
      const c = document.createElement('canvas'), W = cv.clientWidth, H = cv.clientHeight;
      c.width = W; c.height = H;
      const g = c.getContext('2d'); g.drawImage(cv, 0, 0, W, H);
      return pontos.map(([x, y]) => {
        const d = g.getImageData(Math.round(x) - 2, Math.round(y) - 2, 5, 5).data, soma = [0, 0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 4; k++) soma[k] += d[i + k];
        return soma.map(v => Math.round(v / 25));
      });
    },
    /* escolhe um prédio pela lista, pelas setas ou pela tabela; a câmera vai até ele */
    seleciona(i) { sel = i; if (i >= 0) quer.set(M.predios[i].x, 0, M.predios[i].z); mostra(); },
    passa(i) { if (i !== hov) { hov = i; mostra(); } },
    /* ponto da tela (em px do canvas) onde está o prédio i, na altura k (0 = chão, 1 = topo) */
    projeta(i, k) {
      const b = M.predios[i];
      v3.set(b.x, k === undefined ? b.topo + 4 : b.topo * k, b.z).project(cam);
      return { x: (v3.x + 1) / 2 * cv.clientWidth, y: (1 - v3.y) / 2 * cv.clientHeight, frente: v3.z < 1 };
    },
    apanhaEm
  };
}

/* =====================================================================
   6. Lista, setas, cartão e tabela: os mesmos dados do 3D, sem depender do mouse
   ===================================================================== */
function painel(api) {
  /* desde 22/12/2026 a home não tem mais o quadro "Prédios com mais vendas": o teclado chega aos prédios pela tabela */
  const cartao = $('#cartao'), palco = $('#palco');
  const largo = () => innerWidth > 1000;
  $('#legenda3d').textContent = EN ? `Height grows with the number of sales (${api.M.andMin} to ${api.M.andMax} floors of 3 m) and is not the real height. The block is the one on the record; the position inside it is schematic.` : `A altura cresce com o número de vendas (de ${api.M.andMin} a ${api.M.andMax} andares de 3 m) e não é a altura real. A quadra é a da guia; a posição dentro dela é esquemática.`;
  const indice = e => { const b = e.target.closest('button[data-i]'); return b ? +b.dataset.i : -1; };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#tabela').open && document.activeElement === document.body) api.seleciona(-1); });

  /* cartão: rua e número, vendas, R$/m² mediano e período, tudo lido do arquivo */
  let noCartao = -2, cw = 0, ch = 0, limite = null;
  function escreve(i) {
    if (i === noCartao) return;
    noCartao = i;
    if (i < 0) { cartao.hidden = true; return; }
    const p = P[i];
    cartao.innerHTML = `<strong class="end">${esc(endereco(p))}</strong><dl><dt>${EN ? 'Sales' : 'Vendas'}</dt><dd>${nf.format(p[5])}</dd><dt>${EN ? 'Median R$/m²' : 'R$/m² mediano'}</dt><dd>R$ ${nf.format(p[6])}</dd></dl><p class="per">${PERIODO}<br>${esc(tiposDe(p))} · ${baseM2(p)}</p>`;
    cartao.hidden = false; cw = cartao.offsetWidth; ch = cartao.offsetHeight;
  }
  /* o cartão não passa por baixo da legenda da cena */
  const rotulo = $('#rotulo3d');
  const mede = () => { const b = palco.getBoundingClientRect(), r = rotulo.getBoundingClientRect(); limite = { W: b.width, H: Math.min(b.height, r.top - b.top - 8) }; };
  addEventListener('resize', mede); mede();
  function segue(mudou) {
    const i = api.atual();
    if (mudou || i !== noCartao) { noCartao = mudou ? -2 : noCartao; escreve(i); }
    if (i < 0) return;
    const pt = api.projeta ? api.projeta(i) : null;
    if (!pt) { cartao.hidden = false; cartao.style.transform = `translate(${margemTexto() + 20}px,120px)`; return; }
    const fora = !pt.frente || pt.x < margemTexto() || pt.x > limite.W || pt.y < 0 || pt.y > limite.H;
    cartao.hidden = fora;
    if (fora) return;
    if (!cw) { cw = cartao.offsetWidth; ch = cartao.offsetHeight; }
    let min = 8, max = limite.W - cw - 8, y = pt.y - ch - 18, embaixo = false;
    if (largo()) min = margemTexto();
    const x = Math.min(Math.max(pt.x - cw / 2, min), Math.max(min, max));
    if (y < 8) { y = pt.y + 30; embaixo = true; }
    cartao.classList.toggle('embaixo', embaixo);
    cartao.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    cartao.style.setProperty('--seta', Math.min(Math.max(pt.x - x, 20), cw - 20).toFixed(1) + 'px');
  }
  api.aoQuadro(segue);
  segue(true);

  /* tabela com todos os prédios */
  const dlg = $('#tabela'), corpo = $('#tb-corpo'), busca = $('#tb-busca'), conta = $('#tb-conta');
  const limpa = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const CHAVES = P.map(p => limpa(endereco(p)));
  $('#tb-nota').textContent = EN ? `${nf.format(P.length)} buildings and ${nf.format(INFO.vendas)} sales. ${PERIODO}. R$/m² is per m² of estimated private area, as in the bulletin: the tax-record (IPTU) area of apartments and serviced flats divided by a factor of 1.45 to 1.90, depending on unit size. Buildings named in the bulletin carry its figures. Buildings with office units only use the IPTU area.` : `${nf.format(P.length)} prédios e ${nf.format(INFO.vendas)} vendas. ${PERIODO}. O R$/m² é o da área privativa estimada, como no boletim: a área do IPTU de apartamentos e flats dividida por um fator de 1,45 a 1,90, conforme o tamanho da unidade. Os prédios citados no boletim levam os números dele. Prédios só com salas comerciais usam a área do IPTU.`;
  function linhas() {
    const q = limpa(busca.value.trim());
    let n = 0, html = '';
    P.forEach((p, i) => {
      if (q && !CHAVES[i].includes(q)) return;
      n++;
      html += `<tr><th scope="row"><button type="button" data-i="${i}">${esc(endereco(p))}</button></th><td>${nf.format(p[5])}</td><td>R$ ${nf.format(p[6])}</td><td>${p[4] || (EN ? '<span aria-label="not recorded">–</span>' : '<span aria-label="sem registro">–</span>')}</td></tr>`;
    });
    corpo.innerHTML = html;
    conta.textContent = EN ? (q ? `${nf.format(n)} of ${nf.format(P.length)} buildings` : `${nf.format(n)} buildings, from most to fewest sales`) : (q ? `${nf.format(n)} de ${nf.format(P.length)} prédios` : `${nf.format(n)} prédios, do que mais vendeu ao que menos vendeu`);
  }
  $('#abre-tabela').addEventListener('click', () => { linhas(); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); });
  $('#fecha-tabela').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  busca.addEventListener('input', linhas);
  corpo.addEventListener('click', e => {
    const i = indice(e);
    if (i < 0) return;
    dlg.close(); api.seleciona(i);
    $('.abertura').scrollIntoView({ behavior: PARADO.matches ? 'auto' : 'smooth' });
  });
}

/* sem WebGL, a lista e a tabela continuam funcionando; só não há desenho */
function semCena() {
  let sel = 0;
  const M = modelo(), fs = [];
  return { M, atual: () => sel, estado: () => ({ sel, hov: -1, aceso: sel, quadros: 0 }), seleciona(i) { sel = i; fs.forEach(f => f(true)); }, passa() {}, aoQuadro(f) { fs.push(f); }, visivel() {} };
}

if (!P.length) { document.documentElement.classList.add('sem-cidade'); return; }
const el = $('[data-cena]', palcoEl);
let api = null;
new IntersectionObserver(es => {
  const v = es[0].isIntersecting;
  if (v && !api) {
    api = cidade(el, 'hero') || semCena();
    document.documentElement.classList.add('com-cidade');
    painel(api);
  }
  if (api) api.visivel(v);
}, { rootMargin: '120px' }).observe(el);
}
})();

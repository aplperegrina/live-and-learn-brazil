/* PAPER SPEC
BRIEF    imagem de link do portal imobiliário: São Paulo à noite, em ardósia; os prédios e quadras da cidade 3D do portal
         (Pinheiros e Vila Madalena), refeitos em papel. Sem amarelo, sem ameixa. Um prédio em azul prateado brilhante.
SUBJECT  bairro de prédios altos com caixa-d'água na cobertura, varandas em faixa, heliponto, quadras de papel rasgado
STOCK    cartão frio (#eef1f6), fibra discreta
PALETTE  rua #4c535f, quadra #aab4c4, prédios #8d9ab0 #aab6c9 #ccd5e3 #edf2f9 e grafite #56627a; janela acesa #dbe8fa;
         torre #9cc2fb a #d6e6ff; árvores #9db0cb #8497b4 #c4d3e8; tinta #1d2635; névoa #4b525e
LIGHT    lua fria da esquerda, 48 graus; sombra ardósia #26344f; postes frios
LENS     fov 26, inclinação 39, faixa nítida ~46 %, desfoque 11
TYPES    prismas dobrados (corpo, embasamento, recuo, caixa-d'água), árvores em cruz, arbustos em leque, chão impresso
BANNED   brilho plástico, janelinhas finas, contorno branco, dourado, ameixa
RODAR    precisa da pasta lib/ e do harness da skill papercraft 0.8.1 (github.com/xikhar/papercraft, MIT) e do three 0.187.
         Na cópia de lib/, os tons quentes de fábrica (borda, verso kraft, tinta, sombra) foram trocados por tons frios.
         Render: 1800 x 1080 com ss=2, salvo como scripts/cartoes/cidade.jpg. modelo.json saiu da cidade 3D da home. */
import * as THREE from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { prismFold, boxFold, fanCard } from 'papercraft/lib/paperkit-3d.js';
import { createHarness, MOODS } from './harness.js';
const Q = new URLSearchParams(location.search);
const M = await (await fetch('modelo.json')).json();
const S = 1 / 8.6;                                   // metros -> unidades de papel
const ang = (-65 + 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
const gira = (x, z) => [(x * sa - z * ca) * S, (x * ca + z * sa) * S];   // a câmera fica em +z, com a mesma vista da home
const ardosia = { ...MOODS.night, key: '#f6f6f6', ki: 3.15, dir: [-0.8, 0.9, 0.6], fill: '#b4b9c2', fi: 1.0, sky: '#959aa4', skyG: '#3a3d43', si: 0.95, leak: '#3f444d', wrap: 0.34, glow: 0.42, lamp: 1.7,
  post: { exposure: 1.12, tint: [1, 1, 1], saturation: 0.9, greenDesat: 0, contrast: 1.08, haze: '#4b525e', hazeStart: 30, hazeEnd: 92, hazeAmount: 0.5, vignette: 0.06, vignetteColor: '#1b202a', shadowTint: '#2c313a', shadowLift: 0.06 } };
const TX = Number(Q.get('tx') ?? -7.2), TZ = Number(Q.get('tz') ?? -3);
const H = createHarness({ bounds: { x0: -70, x1: 70, z0: -80, z1: 46 }, ground: '#4c535f', stock: '#f1f4f9', moods: { ...MOODS, ardosia }, mood: 'ardosia', roam: true,
  view: { pitch: Number(Q.get('pitch') ?? 39), dist: Number(Q.get('dist') ?? 66), fov: 26, target: [TX, 3, TZ] }, focus: [0, 4, -1], play: false,
  lens: { focusBand: 0.46, ramp: 0.36, maxBlur: 11, greenDesat: 0 }, light: { leak: '#3f444d', shadowExtent: 56 } });
const r = P2.rng(11), pick = (a) => a[Math.floor(r() * a.length)];
const CORAL = '#f39c88', INK = '#1d2635', LIT = '#dbe8fa', FRIO = { shadowColor: 'rgba(16,24,42,0.5)', lipColor: '#f2f7ff', shadeColor: '#141c2c', rimColor: '#e6eefa' };

/* ---------- fachadas: poucas janelas, grandes, em camadas de papel ---------- */
function fachada(cor, { cols = 3, andares = 8, tipo = 'janela', aceso = 0.35, luz = LIT, torre = false }) {
  return (P) => {
    const { box: b } = P, w = b.w, h = b.h, x0 = b.x0, y0 = b.y0;
    P.gradient(P2.shade(cor, 0.07), P2.shade(cor, -0.1), 0); P.felt(0.16);
    const m = w * 0.1, fh = (h * 0.95) / andares, cw = (w - 2 * m) / cols, moldura = P2.shade(cor, torre ? 0.5 : 0.26), escuro = torre ? '#6f9ad6' : P2.shade(cor, -0.5);
    const on = [], off = [];
    for (let j = 0; j < andares; j++) for (let i = 0; i < cols; i++) (r() < aceso ? on : off).push([x0 + m + i * cw, y0 + h * 0.02 + j * fh]);
    const pane = tipo === 'vidro' ? [0.06, 0.12, 0.88, 0.76] : tipo === 'faixa' ? [0.02, 0.36, 0.96, 0.5] : [0.16, 0.22, 0.68, 0.58];
    const ret = (g, l, e = 0) => { for (const [x, y] of l) g.fillRect(x + cw * pane[0] - e, y + fh * pane[1] - e, cw * pane[2] + 2 * e, fh * pane[3] + 2 * e); };
    if (tipo === 'janela') P.layer((g) => ret(g, [...on, ...off], Math.min(cw, fh) * 0.09), moldura, { depth: 0.55, ...FRIO });
    if (tipo === 'vidro') for (let i = 0; i <= cols; i++) P.layer((g) => g.fillRect(x0 + m + i * cw - w * 0.022, y0, w * 0.044, h), moldura, { depth: 0.5, ...FRIO });
    P.layer((g) => ret(g, off), escuro, { depth: 0.35, lip: 0.25, ...FRIO });
    /* uma ou outra janela em coral, sem luz própria (a luz da cena é azul e viraria lilás) */
    const coral = torre ? [] : on.filter((v, i) => i % 9 === 4), frias = on.filter((v) => !coral.includes(v)); if (coral.length > 1) coral.length = 1;
    P.layer((g) => ret(g, on), luz, { depth: 0.3, lip: 0, shade: 0.25, ...FRIO });
    if (coral.length) P.layer((g) => ret(g, coral), CORAL, { depth: 0.25, lip: 0.2, ...FRIO });
    P.draw((g) => { for (const [x, y] of [...on, ...off]) { const px = x + cw * pane[0], py = y + fh * pane[1], pw = cw * pane[2], ph = fh * pane[3]; g.fillStyle = 'rgba(18,28,48,0.34)'; g.fillRect(px, py + ph * 0.86, pw, ph * 0.14); g.fillRect(px + pw - Math.min(pw, ph) * 0.1, py, Math.min(pw, ph) * 0.1, ph * 0.86); g.fillStyle = 'rgba(250,253,255,0.75)'; g.fillRect(px - pw * 0.03, py - ph * 0.07, pw * 1.06, ph * 0.07); } });
    P.glow((g) => { ret(g, frias); if (torre) { g.globalAlpha = 0.2; g.fillRect(x0, y0, w, h); } });
    if (tipo === 'faixa') P.layer((g) => { for (let j = 0; j < andares; j++) g.fillRect(x0 + w * 0.03, y0 + h * 0.02 + j * fh + fh * 0.02, w * 0.94, fh * 0.3); }, moldura, { depth: 0.8, ...FRIO });
    if (tipo === 'brise') P.layer((g) => { for (let i = 0; i <= cols; i++) g.fillRect(x0 + m + i * cw - w * 0.03, y0, w * 0.06, h); }, moldura, { depth: 0.8, ...FRIO });
    P.layer((g) => g.fillRect(x0, y0 + h - Math.min(0.34, h * 0.06), w, Math.min(0.34, h * 0.06)), P2.shade(cor, 0.3), { depth: 0.7, ...FRIO });
  };
}
const laje = (cor, extra = null) => (P) => {
  const { box: b } = P, k = Math.min(b.w, b.h) * 0.13;
  P.fill(P2.shade(cor, 0.16)); P.felt(0.16);
  P.layer((g) => g.fillRect(b.x0 + k, b.y0 + k, b.w - 2 * k, b.h - 2 * k), P2.shade(cor, -0.14), { depth: 0.8, ...FRIO });
  if (extra) extra(P, b, k);
};
const heliponto = (P, b) => { const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, R = Math.min(b.w, b.h) * 0.3;
  P.layer((g) => { g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); }, '#dfe8f5', { depth: 0.4, ...FRIO });
  P.draw((g) => { g.fillStyle = '#4a5972'; const s = R * 0.24; g.fillRect(cx - R * .5, cy - R * .6, s, R * 1.2); g.fillRect(cx + R * .5 - s, cy - R * .6, s, R * 1.2); g.fillRect(cx - R * .5, cy - s / 2, R, s); }); };

/* ---------- um volume dobrado ---------- */
let sem = 100;
function caixa(w, d, h, cor, o = {}) {
  const fp = [[-w / 2, 0], [w / 2, 0], [w / 2, -d], [-w / 2, -d]], larg = o.passo ?? 0.95;
  const and = o.andares ?? Math.max(1, Math.round(h / 1.02));
  const wall = [w, d, w, d].map((L, i) => fachada(P2.shade(cor, i % 2 ? -0.07 : 0), { ...o, cols: Math.max(1, Math.round(L / larg)), andares: and }));
  return prismFold(fp, { h, roof: 'flat', center: true, paper: H.paper, seed: (sem += 13), thickness: 0.09, edgeWidth: 0.07, paints: { wall, roof: laje(cor, o.topo) }, print: { pxPerUnit: o.ppu ?? 46, effects: 1 } });
}
const liso = (cor) => (P) => { P.gradient(P2.shade(cor, 0.1), P2.shade(cor, -0.1), 0); P.felt(0.16); const { box: b } = P; P.layer((g) => g.fillRect(b.x0, b.y1 - b.h * 0.24, b.w, b.h * 0.24), P2.shade(cor, 0.25), { depth: 0.6, ...FRIO }); };
const bloco = (w, d, h, cor) => prismFold([[-w / 2, 0], [w / 2, 0], [w / 2, -d], [-w / 2, -d]], { h, roof: 'flat', center: true, paper: H.paper, seed: (sem += 13), thickness: 0.08, edgeWidth: 0.06, paints: { wall: liso(cor), roof: laje(cor) }, print: { pxPerUnit: 40, effects: 1 } });

const CORES = ['#8d9ab0', '#aab6c9', '#ccd5e3', '#edf2f9', '#9aa8c0', '#66738a', '#56627a', '#a9c6f0', '#e4ebf5', '#f3f7fc'];
function predio(b, torre) {
  const g = new THREE.Group(), filhos = [];
  const poe = (n, y, x = 0, z = 0) => { n.position.set(x, y, z); g.add(n); filhos.push(n); };
  const w = Math.max(1.75, Math.min(3.3, b.w * 1.18 * S)), d = Math.max(1.6, Math.min(3.0, b.d * 1.18 * S)), h = torre ? 13.2 : Math.max(2.4, b.h * 0.86 * S);
  const cor = torre ? '#9cc2fb' : pick(CORES), o = { aceso: torre ? 0.62 : 0.14 + r() * 0.3, luz: torre ? '#d9e9ff' : LIT, torre, passo: 0.8 + r() * 0.25 };
  const tipo = torre ? 'vidro' : [['janela', 'brise'], ['janela', 'faixa'], ['faixa', 'faixa'], ['vidro', 'brise']][b.e % 4][r() < 0.6 ? 0 : 1];
  if (torre) {
    poe(caixa(w * 1.5, d * 1.5, 1.1, '#86b0ee', { ...o, tipo: 'vidro', andares: 1 }), 0);
    poe(caixa(w * 1.12, d * 1.12, 7.2, cor, { ...o, tipo }), 1.1);
    poe(caixa(w * 0.88, d * 0.88, 3.6, '#a9cbff', { ...o, tipo }), 8.3);
    poe(caixa(w * 0.56, d * 0.56, 1.3, '#bcd7ff', { ...o, tipo, andares: 1 }), 11.9);
  } else if (h > 5.4 && b.e >= 1) {
    const base = 0.95, topo = b.e === 3 ? h * 0.3 : 1.2;
    poe(caixa(w * 1.22, d * 1.22, base, P2.shade(cor, -0.12), { ...o, tipo: 'vidro', andares: 1, aceso: 0.6 }), 0);
    poe(caixa(w, d, h - base - topo, cor, { ...o, tipo }), base);
    poe(caixa(w * (b.e === 3 ? 0.82 : 0.74), d * (b.e === 3 ? 0.86 : 0.74), topo, P2.shade(cor, 0.08), { ...o, tipo: b.e === 3 ? tipo : 'janela', topo: r() < 0.3 ? heliponto : null }), h - topo, b.e === 3 ? w * 0.08 : 0);
    if (r() < 0.75) poe(bloco(w * 0.32, d * 0.32, 0.55, P2.shade(cor, 0.12)), h, w * 0.08);
  } else {
    poe(caixa(w, d, h, cor, { ...o, tipo, topo: h > 4 && r() < 0.18 ? heliponto : null }), 0);
    poe(bloco(w * 0.4, d * 0.4, 0.62, P2.shade(cor, 0.14)), h, (r() - 0.5) * w * 0.3, (r() - 0.5) * d * 0.3);
  }
  if (torre) for (const [y, k] of [[1.1, 1.6], [8.3, 1.24], [11.9, 0.98]]) poe(bloco(w * k, d * k, 0.16, '#d6e6ff'), y);
  else if (h > 3.3 && r() < 0.6) for (let y = (h > 5.4 && b.e >= 1 ? 2.1 : 1.3); y < h - 1.5; y += 1.35) poe(bloco(w * 1.13, d * 1.13, 0.13, P2.shade(cor, 0.34)), y);
  g.userData.follow = (p) => filhos.forEach((n) => n.userData.follow?.(p));
  g.userData.alto = h;
  return g;
}

/* ---------- escolhe os prédios que cabem sem um entrar no outro ---------- */
const lista = M.predios.map((b) => { const [x, z] = gira(b.x, b.z), a = Math.atan2(b.si, b.co); return { ...b, X: x, Z: z, foco: b.i === M.foco, raio: 0.52 * Math.max(1.75, Math.min(3.3, Math.max(b.w, b.d) * 1.18 * S)) * 1.22, yaw: -(a + (Math.PI / 2 - ang) - Math.PI) }; })
  .sort((a, b) => (b.foco - a.foco) || (b.h - a.h));
const fica = [];
for (const b of lista) { if (b.X < -40 || b.X > 34 || b.Z > 24 || b.Z < -58) continue; const R = b.foco ? 2.3 : b.raio; if (fica.some((o) => Math.hypot(o.X - b.X, o.Z - b.Z) < R + (o.foco ? 2.3 : o.raio) + 0.12)) continue; fica.push(b); }

/* ---------- chão impresso: ruas em ardósia, quadras em papel mais claro ---------- */
H.printGround(({ g, ppu, X, Z, washes, torn }) => {
  washes(['#4c535f', '#454c57', '#555d69']);
  const enc = (pol, k) => { const cx = pol.reduce((s, v) => s + v[0], 0) / pol.length, cz = pol.reduce((s, v) => s + v[1], 0) / pol.length; return pol.map(([x, z]) => { const L = Math.hypot(x - cx, z - cz) || 1; return [x + (cx - x) / L * k, z + (cz - z) / L * k]; }); };
  const curva = (p) => { for (let k = 0; k < 3; k++) p = p.flatMap(([x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return [[x * .8 + a * .2, z * .8 + b * .2], [x * .2 + a * .8, z * .2 + b * .8]]; }); return p; };
  for (const q of M.quadras) {
    const pol = q.map(([x, z]) => gira(x, z));
    g.save(); g.setLineDash([0.9 * ppu, 0.8 * ppu]); g.strokeStyle = 'rgba(210,224,244,0.42)'; g.lineWidth = 0.1 * ppu; g.beginPath(); curva(enc(pol, -0.85)).forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.lineJoin = 'round'; g.stroke(); g.restore();
    g.save(); g.filter = `blur(${0.22 * ppu}px)`; g.fillStyle = 'rgba(12,19,34,0.6)'; g.beginPath(); pol.forEach(([x, z], i) => (i ? g.lineTo(X(x + 0.26), Z(z + 0.2)) : g.moveTo(X(x + 0.26), Z(z + 0.2)))); g.closePath(); g.fill(); g.restore();
    torn(pol, '#aab4c4', 'rgba(238,243,250,0.9)'); torn(enc(pol, 0.8), '#7f8a9d', 'rgba(220,229,242,0.45)'); torn(enc(pol, 3.0), '#737e92', 'rgba(220,229,242,0.2)');
  }
}, { ppu: 24 });

/* ---------- prédios ---------- */
const nos = [];
for (const b of fica) { const n = predio(b, b.foco); H.popup(null, null, { node: n, x: b.X, z: b.Z, yaw: b.foco ? 0.5 : b.yaw, height: n.userData.alto, level: true }); nos.push(n); H.glowing(n); if (b.foco) window.__torre = n; }

/* ---------- casas baixas e arbustos no miolo das quadras ---------- */
const casaCor = ['#e9eef5', '#ccd4e0', '#a7b1c2', '#b9cdec'], telha = ['#59647a', '#7c8aa2', '#454e5e', '#8fb0df'];
const frente = (c, porta) => (P) => { P.gradient(P2.shade(c, 0.06), P2.shade(c, -0.1), 0); P.felt(0.16); const { box: b } = P, w = b.w, h = b.h, x = b.x0, y = b.y0, on = r() < 0.55;
  const js = porta ? [[.1, .34, .26, .4], [.64, .34, .26, .4]] : [[.24, .34, .5, .36]];
  P.layer((g) => js.forEach(([a, t, l, k]) => g.fillRect(x + w * (a - .035), y + h * (t - .05), w * (l + .07), h * (k + .1))), P2.shade(c, 0.4), { depth: 0.5, ...FRIO });
  P.layer((g) => js.forEach(([a, t, l, k]) => g.fillRect(x + w * a, y + h * t, w * l, h * k)), on ? LIT : '#55617a', { depth: 0.3, ...FRIO });
  if (on) P.glow((g) => js.forEach(([a, t, l, k]) => g.fillRect(x + w * a, y + h * t, w * l, h * k)));
  if (porta) P.layer((g) => g.fillRect(x + w * .42, y, w * .17, h * .66), '#4a5468', { depth: 0.5, ...FRIO }); };
const telhado = (c) => (P) => { const { box: b } = P, n = 4, rh = b.h / n; P.fill(c); for (let j = 0; j < n; j++) P.layer((g) => { const m = Math.max(4, Math.round(b.w / 0.42)), cw = b.w / m; for (let i = 0; i <= m; i++) { g.beginPath(); g.ellipse(b.x0 + (i + (j % 2) * .5) * cw, b.y0 + (j + .55) * rh, cw * .52, rh * .62, 0, 0, 7); g.fill(); } g.fillRect(b.x0, b.y0 + (j + .55) * rh, b.w, b.h); }, P2.shade(c, j % 2 ? 0.1 : -0.04), { depth: 0.45, ...FRIO }); };
const dentro = (pol, x, z) => { let c = false; for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) if ((pol[i][1] > z) !== (pol[j][1] > z) && x < (pol[j][0] - pol[i][0]) * (z - pol[i][1]) / (pol[j][1] - pol[i][1]) + pol[i][0]) c = !c; return c; };
const borda = (pol, x, z) => { let m = 1e9, a = 0; pol.forEach(([x0, z0], i) => { const [x1, z1] = pol[(i + 1) % pol.length], L = Math.hypot(x1 - x0, z1 - z0) || 1, t = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / L / L)), d = Math.hypot(x - x0 - t * (x1 - x0), z - z0 - t * (z1 - z0)); if (d < m) { m = d; a = Math.atan2(-(z1 - z0), x1 - x0); } }); return [m, a]; };
const casas = [];
for (const q of M.quadras) { const pol = q.map(([x, z]) => gira(x, z)), xs = pol.map((v) => v[0]), zs = pol.map((v) => v[1]); if (Math.max(...xs) < -38 || Math.min(...xs) > 32 || Math.max(...zs) < -48 || Math.min(...zs) > 20) continue;
  for (let t = 0, n = 0; t < 420 && n < 24; t++) { const x = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs)); if (!dentro(pol, x, z)) continue; const [m, a] = borda(pol, x, z); if (m < 1.55 || m > 11) continue;
    if (fica.some((o) => Math.hypot(o.X - x, o.Z - z) < (o.foco ? 2.5 : o.raio) + 1.02) || casas.some((o) => Math.hypot(o[0] - x, o[1] - z) < 2.15)) continue;
    casas.push([x, z]); n++; let yaw = a; while (yaw > Math.PI / 2) yaw -= Math.PI; while (yaw < -Math.PI / 2) yaw += Math.PI; const c = pick(casaCor), w = 1.5 + r() * .35, d = 1.25 + r() * .25, wallH = r() < .45 ? 1.5 : 0.95;
    const casa = boxFold({ w, d, wallH, roofH: .62 + r() * .2, overhang: .14, paper: H.paper, seed: (sem += 9), thickness: .07, edgeWidth: .05, paints: { front: frente(c, true), gable: frente(P2.shade(c, -.06), false), roof: telhado(((tc) => casas.length % 9 === 2 ? CORAL : tc)(pick(telha))) }, print: { pxPerUnit: 44, effects: 1 } });
    H.popup(null, null, { node: casa, x, z, yaw, height: wallH + .7, level: true }); H.glowing(casa); } }
const moita = P2.shape.mound(P2.rng(8), { w: 1.5, h: .85, lobes: 5, depth: .16 });
const moitaP = H.printed(moita, (P) => { P.gradient('#b9c8de', '#8ea0bb', 0); P.felt(0.16); const q = P2.rng(3); P.layer((g) => { for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(-.6 + q() * 1.2, .15 + q() * .5, .15, .09, q() * 3, 0, 7); g.fill(); } }, '#e0e9f6', { depth: .35, ...FRIO }); });
let nm = 0;
for (const q of M.quadras) { const pol = q.map(([x, z]) => gira(x, z)), cx = pol.reduce((s2, v) => s2 + v[0], 0) / pol.length, cz = pol.reduce((s2, v) => s2 + v[1], 0) / pol.length; if (Math.abs(cx + 4) > 36 || cz > 20 || cz < -46) continue;
  for (let t = 0, n = 0; t < 120 && n < 14; t++) { const x = cx + (r() - .5) * 22, z = cz + (r() - .5) * 22; if (!dentro(pol, x, z) || borda(pol, x, z)[0] < 1) continue; if (fica.some((o) => Math.hypot(o.X - x, o.Z - z) < (o.foco ? 2.4 : o.raio) + .5) || casas.some((o) => Math.hypot(o[0] - x, o[1] - z) < 1.35)) continue; H.popup(moita, null, { materials: moitaP, x, z, scale: .7 + r() * .5, edge: .05 }); n++; nm++; } }
console.log('casas', casas.length, 'moitas', nm);

/* ---------- árvores em cruz, arbustos e postes ---------- */
const copa = (k) => P2.fromDrawing((g) => { P2.draw2.rect(g, -0.17, 0, 0.34, 1.2); for (const [x, y, a] of k ? [[0, 1.8, .85], [-.6, 1.45, .6], [.6, 1.45, .6], [0, 2.4, .58]] : [[0, 1.7, .95], [0, 2.4, .7], [0, 2.95, .42]]) P2.draw2.ell(g, x, y, a, a * .94); }, { w: 2.7, h: 3.5 });
const arvPrint = (c) => (P) => { P.gradient(P2.shade(c, 0.14), P2.shade(c, -0.12), 0); P.felt(0.16); const q = P2.rng(4);
  P.layer((g) => g.fillRect(-0.18, 0, 0.36, 1.0), '#6b7a92', { depth: 0.4, ...FRIO });
  for (const [k, n] of [[-0.2, 6], [0.34, 9]]) P.layer((g) => { for (let i = 0; i < n; i++) { const a = i / n * 6.28 + k, x = Math.cos(a) * (.35 + q() * .45), y = 1.85 + Math.sin(a) * (.45 + q() * .4); g.beginPath(); g.ellipse(x, y, .27, .16, a + .6, 0, 7); g.fill(); } }, P2.shade(c, k), { depth: 0.45, ...FRIO }); };
const PTS = [copa(1), copa(0)], TIPOS = ['#9db0cb', '#8497b4', '#c4d3e8'].map((c, i) => H.printed(PTS[i % 2], arvPrint(c), { cross: true }));
let na = 0;
for (const [ax, az, t] of M.arvores) { const [x, z] = gira(ax, az); if (x < -40 || x > 34 || z > 22 || z < -46) continue; if (fica.some((o) => Math.hypot(o.X - x, o.Z - z) < (o.foco ? 2.5 : o.raio) + 0.55) || casas.some((o) => Math.hypot(o[0] - x, o[1] - z) < 1.3)) continue;
  const i = na++ % 3; H.popup(PTS[i % 2], null, { materials: TIPOS[i], x, z, cross: true, scale: 0.46 + t * 0.085, edge: 0.05 }); }
const poste = P2.fromDrawing((g) => { P2.draw2.rect(g, -0.07, 0, 0.14, 1.7); P2.draw2.ell(g, 0, 1.85, 0.26, 0.26); }, { w: 0.8, h: 2.3 });
const postePrint = H.printed(poste, (P) => { P.fill('#c9d6ea'); P.layer((g) => { g.beginPath(); g.arc(0, 1.85, 0.2, 0, 7); g.fill(); }, '#ffffff', { depth: 0.2, ...FRIO }); P.glow((g) => { g.beginPath(); g.arc(0, 1.85, 0.24, 0, 7); g.fill(); }); }, { cross: true });
let np = 0;
for (const q of M.quadras) for (let i = 0; i < q.length; i++) { const [x0, z0] = gira(...q[i]), [x1, z1] = gira(...q[(i + 1) % q.length]), L = Math.hypot(x1 - x0, z1 - z0); if (L < 2.4) continue; const x = (x0 + x1) / 2, z = (z0 + z1) / 2; if (x < -34 || x > 30 || z > 18 || z < -40) continue; if (fica.some((o) => Math.hypot(o.X - x, o.Z - z) < (o.foco ? 2.4 : o.raio) + 0.3)) continue; H.popup(poste, null, { materials: postePrint, x, z, cross: true, scale: 0.62 }); np++; }
H.lamp(1.6, 2.2, 2.4, 1.5, 11); H.lamp(-2.0, 2.2, 1.6, 1.2, 10);
console.log('predios', fica.length, 'arvores', na, 'postes', np);
H.start();
H.lampLights?.forEach?.((l) => l.color.set('#a9cdfa'));
window.__luz = () => { H.scene.traverse((o) => { if (o.isPointLight) o.color.set('#b9d6fb'); for (const m of [].concat(o.material || [])) if (m.emissiveMap) m.emissive.set('#b4d2ff'); }); window.__torre.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.emissiveMap) { m.emissive.set('#a9ccff'); m.emissiveIntensity = 0.8; } }); };
window.__luz(); document.title = 'pronto';

/* ==========================================================================
   Página "Seu prédio" (predio/, 20/12/2026)

   Lê dados/predios.json (gerado por scripts/predios/gerar-indice.py a partir
   das guias de ITBI dos perímetros dos boletins) e mostra as vendas do prédio
   digitado, planta por planta, com a faixa de preço em pontos. Perto do
   prédio, os lançamentos do radar (radar/empreendimentos.json). No fim, o
   aviso de venda nova (api/alerta.php).

   A mesma página existe em português (/predio/) e em inglês (/en/predio/):
   os textos saem de tx(), em idioma.js.
   ========================================================================== */

import { PT, tx, MESES, num } from './idioma.js?v=20261220a';

const URL_PREDIOS = new URL('../../dados/predios.json', import.meta.url);
const URL_RADAR = new URL('../../radar/empreendimentos.json', import.meta.url);
const URL_ALERTA = new URL('../../api/alerta.php', import.meta.url);
const WHATS = '5511954395027';

const BOLETINS = {
  brooklin: { pt: 'Brooklin', en: 'Brooklin' },
  morumbi: { pt: 'Morumbi', en: 'Morumbi' },
  cidadejardim: { pt: 'Cidade Jardim', en: 'Cidade Jardim' },
  itaimbibi: { pt: 'Itaim Bibi e Vila Olímpia', en: 'Itaim Bibi and Vila Olímpia' },
  vilanovaconceicao: { pt: 'Vila Nova Conceição e Moema', en: 'Vila Nova Conceição and Moema' },
  pinheiros: { pt: 'Pinheiros e Vila Madalena', en: 'Pinheiros and Vila Madalena' },
};
const nomeBoletim = k => (BOLETINS[k] ? BOLETINS[k][PT ? 'pt' : 'en'] : k);
const TIPO = { a: tx('apartment', 'apartamento'), f: tx('flat', 'flat'), c: tx('office unit', 'sala comercial') };
const TIPOS = { a: tx('apartments', 'apartamentos'), f: tx('flats', 'flats'), c: tx('office units', 'salas comerciais') };

/* ---------------------------------------------------------------- endereços */
/* tipo de logradouro: como a guia escreve → como mostrar */
const TIPOS_RUA = { R: 'Rua', AV: 'Av.', AL: 'Alameda', PC: 'Praça', PCA: 'Praça', TV: 'Travessa', LG: 'Largo', VL: 'Vila', EST: 'Estrada', VD: 'Viaduto', PQ: 'Parque', PSG: 'Passagem', PTE: 'Ponte', AC: 'Acesso', PSP: 'Passagem' };
/* abreviações da guia → palavra inteira (para comparar com o que a pessoa digita) */
const ABREV = {
  DR: 'DOUTOR', DRA: 'DOUTORA', PROF: 'PROFESSOR', PROFA: 'PROFESSORA', CEL: 'CORONEL', BR: 'BARAO', STO: 'SANTO', STA: 'SANTA', S: 'SAO',
  GAL: 'GENERAL', GEN: 'GENERAL', COM: 'COMENDADOR', COMEN: 'COMENDADOR', ENG: 'ENGENHEIRO', PRES: 'PRESIDENTE', PRSA: 'PRINCESA', MIN: 'MINISTRO',
  CAP: 'CAPITAO', PDE: 'PADRE', PE: 'PADRE', DES: 'DESEMBARGADOR', DESEM: 'DESEMBARGADOR', BRIG: 'BRIGADEIRO', MAL: 'MARECHAL', ALM: 'ALMIRANTE',
  SEN: 'SENADOR', DEP: 'DEPUTADO', VER: 'VEREADOR', MAJ: 'MAJOR', TEN: 'TENENTE', SGT: 'SARGENTO', SARG: 'SARGENTO', CONS: 'CONSELHEIRO',
  CON: 'CONSELHEIRO', JORN: 'JORNALISTA', MAEST: 'MAESTRO', VISC: 'VISCONDE', CDE: 'CONDE', MQS: 'MARQUES', MARQ: 'MARQUES', GOV: 'GOVERNADOR',
  COMTE: 'COMANDANTE', CMTE: 'COMANDANTE', JR: 'JUNIOR', FCO: 'FRANCISCO', BAND: 'BANDEIRANTE', ARQ: 'ARQUITETO', IRM: 'IRMAO', FR: 'FREI',
  DQ: 'DUQUE', N: 'NOSSA', SRA: 'SENHORA', VIG: 'VIGARIO', MONS: 'MONSENHOR', EMB: 'EMBAIXADOR', ARCEB: 'ARCEBISPO', CARD: 'CARDEAL',
};
const PONTO = new Set(['DR', 'DRA', 'PROF', 'PROFA', 'CEL', 'BR', 'STO', 'STA', 'S', 'GAL', 'GEN', 'COM', 'COMEN', 'ENG', 'PRES', 'PRSA', 'MIN', 'CAP', 'PDE', 'PE', 'DES', 'DESEM', 'BRIG', 'MAL', 'ALM', 'SEN', 'DEP', 'VER', 'MAJ', 'TEN', 'SGT', 'SARG', 'CONS', 'CON', 'JORN', 'MAEST', 'VISC', 'CDE', 'MQS', 'MARQ', 'GOV', 'COMTE', 'CMTE', 'JR', 'FCO', 'BAND', 'ARQ', 'IRM', 'FR', 'DQ', 'D', 'SRA', 'VIG', 'MONS', 'EMB']);
const PALAVRAS_TIPO = new Set(['RUA', 'R', 'AVENIDA', 'AV', 'AVN', 'ALAMEDA', 'AL', 'PRACA', 'PC', 'PCA', 'TRAVESSA', 'TV', 'LARGO', 'LG', 'VILA', 'ESTRADA', 'EST', 'VIADUTO', 'VD', 'PARQUE', 'PQ', 'PASSAGEM', 'PSG', 'PSP', 'ACESSO', 'AC']);
const EXTENSO = { S: 'São', STO: 'Santo', STA: 'Santa', SRA: 'Senhora', N: 'Nossa' };
const MIUDAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'D', 'DI', 'DEL', 'DU', 'LA', 'LE']);

const limpar = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Palavras que contam para comparar uma rua: sem o tipo, sem "de/da/do", abreviações por extenso. */
function palavras(rua, ehGuia) {
  const t = limpar(rua).split(' ').filter(Boolean);
  const out = [];
  t.forEach((w, i) => {
    if (i === 0 && PALAVRAS_TIPO.has(w)) return;
    if (MIUDAS.has(w)) return;
    if (/^\d+$/.test(w) && !ehGuia) return;
    out.push(ABREV[w] && w.length < ABREV[w].length ? ABREV[w] : w);
  });
  return out;
}

/** Nome da rua para mostrar: "R DR RUBENS GOMES BUENO" → "Rua Dr. Rubens Gomes Bueno". */
function ruaBonita(rua) {
  const t = rua.split(' ');
  const out = t.map((w, i) => {
    if (i === 0 && TIPOS_RUA[w]) return TIPOS_RUA[w];
    if (MIUDAS.has(w) && i > 0) return w.toLowerCase();
    if (EXTENSO[w]) return EXTENSO[w];
    if (PONTO.has(w)) return w.charAt(0) + w.slice(1).toLowerCase() + '.';
    if (/^[IVX]+$/.test(w) && w.length <= 4) return w;
    return w.charAt(0) + w.slice(1).toLowerCase();
  });
  return out.join(' ').replace(/\s+\./g, '.');
}

/** Separa "Rua Tal, 123 apto 4" em rua e número. O número é o primeiro grupo de dígitos depois do nome. */
function lerBusca(q) {
  const s = limpar(q).replace(/\b(N|NO|NUM|NUMERO)\b\s*(?=\d)/g, ' ');
  const m = s.match(/^(.*?[A-Z].*?)\s+(\d{1,5})\b/);
  if (m) return { rua: m[1], numero: +m[2] };
  return { rua: s, numero: null };
}

/** Nota de 0 a 1: quanto das palavras digitadas aparece na rua da guia (prefixo vale). */
function nota(digitadas, daRua) {
  if (!digitadas.length) return 0;
  let acertos = 0;
  for (const w of digitadas) {
    if (daRua.some(r => r === w || (w.length >= 3 && r.startsWith(w)) || (r.length >= 3 && w.startsWith(r)))) acertos++;
  }
  if (acertos < digitadas.length) return acertos / digitadas.length * 0.5;
  /* todas as digitadas acharam: desempata pela parte da rua que foi coberta */
  return 0.5 + 0.5 * Math.min(1, digitadas.length / daRua.length);
}

/* ---------------------------------------------------------------- formatos */
const reais = mil => (mil >= 1000 ? `R$ ${num(mil / 1000, mil >= 10000 ? 1 : 2)} ${tx('M', 'mi')}` : `R$ ${num(mil)} ${tx('k', 'mil')}`);
const mes = aaaamm => (PT ? `${MESES[+aaaamm.slice(4) - 1]}/${aaaamm.slice(0, 4)}` : `${MESES[+aaaamm.slice(4) - 1]} ${aaaamm.slice(0, 4)}`);
const mediana = v => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const distancia = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };

/* ---------------------------------------------------------------- estado */
const campo = document.getElementById('busca-campo');
const form = document.getElementById('busca');
const lista = document.getElementById('sugestoes');
const saida = document.getElementById('resultado-in');
const alerta = document.getElementById('alerta');
let D = null, RUAS = [], RADAR = null;

const pedirDados = fetch(URL_PREDIOS).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  D = d;
  RUAS = d.ruas.map((r, i) => ({ i, r, w: palavras(r, true), bonita: ruaBonita(r), predios: [] }));
  d.predios.forEach((p, k) => RUAS[p[0]].predios.push(k));
  const cob = document.getElementById('cobertura');
  if (cob) cob.textContent = tx(`Sales from ${mes(d.periodo[0].replace('-', ''))} to ${mes(d.periodo[1].replace('-', ''))} in Brooklin, Morumbi, Cidade Jardim, Itaim Bibi, Vila Olímpia, Vila Nova Conceição, Moema, Pinheiros and Vila Madalena.`,
    `Vendas de ${mes(d.periodo[0].replace('-', ''))} a ${mes(d.periodo[1].replace('-', ''))} no Brooklin, Morumbi, Cidade Jardim, Itaim Bibi, Vila Olímpia, Vila Nova Conceição, Moema, Pinheiros e Vila Madalena.`);
  return d;
});
const pedirRadar = () => RADAR || (RADAR = fetch(URL_RADAR).then(r => (r.ok ? r.json() : null)).catch(() => null));

function ruasParecidas(texto, max = 8) {
  const dig = palavras(texto, false);
  if (!dig.length) return [];
  return RUAS.map(r => ({ ...r, n: nota(dig, r.w) })).filter(r => r.n >= 0.5).sort((a, b) => b.n - a.n || a.r.length - b.r.length).slice(0, max);
}

/* ---------------------------------------------------------------- sugestões enquanto digita */
let marcada = -1, atuais = [];
function fecharSugestoes() { lista.hidden = true; campo.setAttribute('aria-expanded', 'false'); marcada = -1; campo.removeAttribute('aria-activedescendant'); }
function mostrarSugestoes() {
  if (!D) return;
  const { rua } = lerBusca(campo.value);
  if (rua.replace(/\s/g, '').length < 3) return fecharSugestoes();
  atuais = ruasParecidas(rua, 7);
  if (!atuais.length) return fecharSugestoes();
  lista.innerHTML = atuais.map((r, k) => {
    const n = r.predios.length;
    const bairros = [...new Set(r.predios.map(p => D.predios[p][2]))].map(nomeBoletim).join(' · ');
    return `<li id="sug-${k}" role="option" aria-selected="false" data-k="${k}">${esc(r.bonita)}<small>${n} ${n === 1 ? tx('building with sales', 'prédio com vendas') : tx('buildings with sales', 'prédios com vendas')} · ${esc(bairros)}</small></li>`;
  }).join('');
  lista.hidden = false; campo.setAttribute('aria-expanded', 'true');
}
function escolherSugestao(k) {
  const r = atuais[k]; if (!r) return;
  const { numero } = lerBusca(campo.value);
  campo.value = r.bonita + (numero ? ', ' + numero : ', ');
  fecharSugestoes();
  campo.focus();
  if (numero) buscar(campo.value);
}
campo.addEventListener('input', mostrarSugestoes);
campo.addEventListener('keydown', ev => {
  if (lista.hidden) return;
  const itens = lista.querySelectorAll('li');
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    marcada = (marcada + (ev.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length;
    itens.forEach((li, k) => li.setAttribute('aria-selected', String(k === marcada)));
    campo.setAttribute('aria-activedescendant', 'sug-' + marcada);
  } else if (ev.key === 'Enter' && marcada >= 0) { ev.preventDefault(); escolherSugestao(marcada); }
  else if (ev.key === 'Escape') fecharSugestoes();
});
lista.addEventListener('pointerdown', ev => { const li = ev.target.closest('li'); if (li) { ev.preventDefault(); escolherSugestao(+li.dataset.k); } });
campo.addEventListener('blur', () => setTimeout(fecharSugestoes, 120));

form.addEventListener('submit', ev => { ev.preventDefault(); fecharSugestoes(); buscar(campo.value, true); });

/* ---------------------------------------------------------------- busca */
async function buscar(q, gravar) {
  q = (q || '').trim();
  if (!q) return;
  if (gravar !== false) { const u = new URL(location.href); u.searchParams.set('q', q); history.replaceState(null, '', u); }
  await pedirDados.catch(() => null);
  if (!D) { saida.innerHTML = `<p class="predio-aviso">${tx('The sales data could not be loaded right now. Try again in a few minutes.', 'Os dados de vendas não carregaram agora. Tente de novo em alguns minutos.')}</p>`; return; }
  alerta.hidden = true;
  const { rua, numero } = lerBusca(q);
  const ruas = ruasParecidas(rua, 6);
  if (!ruas.length) return nadaAchado(q);
  /* número digitado e rua certa: o prédio */
  if (numero != null) {
    const iguais = ruas.filter(r => r.n >= 0.5 + 1e-9 && r.n === ruas[0].n);
    const achados = iguais.flatMap(r => r.predios).filter(k => D.predios[k][1] === numero);
    if (achados.length === 1) return mostrarPredio(achados[0]);
    if (achados.length > 1) return escolher(achados, tx('More than one street matches. Which building?', 'Mais de uma rua combina com o que você digitou. Qual é o prédio?'));
    /* a rua existe, o número não: os prédios com vendas mais perto do número digitado */
    const naRua = ruas[0].predios.slice().sort((a, b) => Math.abs(D.predios[a][1] - numero) - Math.abs(D.predios[b][1] - numero)).slice(0, 8);
    return escolher(naRua, tx(`No sales recorded at number ${numero} since ${mes(D.periodo[0].replace('-', ''))}. These are the buildings with sales closest to it on ${ruas[0].bonita}:`,
      `Não há venda registrada no número ${numero} desde ${mes(D.periodo[0].replace('-', ''))}. Estes são os prédios com vendas mais perto dele, na ${ruas[0].bonita}:`));
  }
  /* sem número: os prédios da rua */
  const todos = ruas.filter(r => r.n === ruas[0].n).flatMap(r => r.predios);
  if (todos.length === 1) return mostrarPredio(todos[0]);
  escolher(todos.slice(0, 40), tx('Type the number too, or pick the building:', 'Digite também o número ou escolha o prédio:'));
}

function nadaAchado(q) {
  const txt = encodeURIComponent(tx(`Hi Andrea, I searched for my building (${q}) on your site and found no sales. Could you look it up?`, `Olá, Andrea. Procurei o meu prédio (${q}) no site e não achei vendas. Você pode pesquisar?`));
  saida.innerHTML = `<p class="predio-aviso">${tx(
    `We found no recorded sales for <b>${esc(q)}</b>. The search covers the bulletin neighborhoods (Brooklin, Morumbi, Cidade Jardim, Itaim Bibi, Vila Olímpia, Vila Nova Conceição, Moema, Pinheiros and Vila Madalena). Check the spelling, or <a href="https://wa.me/${WHATS}?text=${txt}">ask me to look it up</a>.`,
    `Não achamos vendas registradas para <b>${esc(q)}</b>. A busca cobre os bairros dos boletins (Brooklin, Morumbi, Cidade Jardim, Itaim Bibi, Vila Olímpia, Vila Nova Conceição, Moema, Pinheiros e Vila Madalena). Confira o nome da rua ou <a href="https://wa.me/${WHATS}?text=${txt}">peça a pesquisa para mim</a>.`)}</p>`;
}

function rotuloPredio(k) {
  const p = D.predios[k];
  const n = p[6].reduce((s, pl) => s + pl[1].length, 0);
  return { titulo: `${ruaBonita(D.ruas[p[0]])}, ${p[1]}`, sub: `${nomeBoletim(p[2])} · ${n} ${n === 1 ? tx('sale', 'venda') : tx('sales', 'vendas')}${p[5] ? ' · ' + tx('built', 'prédio de') + ' ' + p[5] : ''}` };
}

function escolher(ks, frase) {
  saida.innerHTML = `<p class="predio-aviso">${frase}</p><ul class="predio-lista">${ks.map(k => { const r = rotuloPredio(k); return `<li><button type="button" data-k="${k}"><b>${esc(r.titulo)}</b><small>${esc(r.sub)}</small></button></li>`; }).join('')}</ul>`;
  saida.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => {
    const r = rotuloPredio(+b.dataset.k);
    campo.value = r.titulo;
    const u = new URL(location.href); u.searchParams.set('q', r.titulo); history.replaceState(null, '', u);
    mostrarPredio(+b.dataset.k);
  }));
}

/* ---------------------------------------------------------------- o prédio */
function mostrarPredio(k) {
  const p = D.predios[k];
  const [iRua, numero, bairro, lat, lng, ano, plantas] = p;
  const nomeRua = ruaBonita(D.ruas[iRua]);
  const endereco = `${nomeRua}, ${numero}`;
  const vendas = plantas.flatMap(([, vs]) => vs);
  const validas = vendas.filter(v => !v[3]);
  const ultima = vendas.map(v => v[0]).sort().pop();
  const tipos = [...new Set(vendas.map(v => v[2]))].map(t => TIPOS[t]).join(tx(' and ', ' e '));
  const ano26 = validas.filter(v => v[0] >= String(D.periodo[1]).slice(0, 4) + '01').length;

  const html = [];
  html.push(`<header class="predio-cab"><h2>${esc(endereco)}</h2><p class="predio-meta">${tx('Bulletin', 'Boletim')}: <a href="../${bairro}/">${esc(nomeBoletim(bairro))}</a>${ano ? ' · ' + tx('built in', 'prédio de') + ' ' + ano : ''} · ${esc(tipos)}</p></header>`);
  html.push(`<ul class="predio-kpis">
    <li><b>${validas.length}</b><span>${tx('sales since', 'vendas desde')} ${mes(D.periodo[0].replace('-', ''))}</span></li>
    <li><b>${ano26}</b><span>${tx('in', 'em')} ${String(D.periodo[1]).slice(0, 4)}</span></li>
    <li><b>${mes(ultima)}</b><span>${tx('latest recorded sale', 'última venda registrada')}</span></li>
    <li><b>${plantas.length}</b><span>${plantas.length === 1 ? tx('floor plan', 'planta') : tx('floor plans', 'plantas')}</span></li>
  </ul>`);

  const blocos = plantas.map(([area, vs], i) => blocoPlanta(area, vs, i));
  html.push(...blocos.slice(0, 4));
  if (blocos.length > 4) html.push(`<details class="outras"><summary>${tx('Other floor plans', 'Outras plantas')} (${blocos.length - 4})</summary>${blocos.slice(4).join('')}</details>`);

  const msg = encodeURIComponent(tx(`Hi Andrea, I saw the sales of ${endereco} on your site and would like a technical reading of my apartment.`, `Olá, Andrea. Vi as vendas do prédio da ${endereco} no site e quero a leitura técnica do meu apartamento.`));
  html.push(`<aside class="leitura"><div><h3>${tx('Where does your apartment sit in this range?', 'Onde o seu apartamento fica nessa faixa?')}</h3><p>${tx(
    'The tax record shows the price; the difference comes from what it does not record: floor, view, renovation, parking and condition. I read your apartment on site, with the sales of the building, and show where it fits.',
    'A guia mostra o preço; a diferença vem do que ela não registra: andar, vista, reforma, vaga e conservação. Eu faço a leitura técnica do seu apartamento, com as vendas do prédio, e mostro onde ele se encaixa.')}</p></div>
    <a class="leitura-btn" href="https://wa.me/${WHATS}?text=${msg}">${tx('Ask for the reading', 'Pedir a leitura')}</a></aside>`);
  html.push(`<section class="perto" id="perto" hidden></section>`);
  saida.innerHTML = html.join('');
  desenharFaixas();
  lancamentosPerto(lat, lng);

  /* aviso de venda nova */
  alerta.hidden = false;
  alerta.querySelector('[data-alerta-predio]').textContent = endereco;
  const f = document.getElementById('alerta-form');
  f.predio.value = `${D.ruas[iRua]}|${numero}`;
  f.bairro.value = bairro;
  document.getElementById('alerta-retorno').textContent = '';
  document.getElementById('alerta-retorno').className = 'alerta-retorno';
  saida.closest('section').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

function blocoPlanta(area, vs, i) {
  const validas = vs.filter(v => !v[3]);
  const lote = vs.length - validas.length;
  const tipo = TIPO[vs[0][2]];
  const vals = validas.map(v => v[1]);
  let faixa = '';
  if (vals.length >= 2) {
    const min = Math.min(...vals), max = Math.max(...vals), med = mediana(vals);
    faixa = `<p class="planta-faixa-txt">${tx('From', 'De')} <b>${reais(min)}</b> ${tx('to', 'a')} <b>${reais(max)}</b> · ${tx('median', 'mediana')} <b>${reais(med)}</b></p>`;
  } else if (vals.length === 1) {
    faixa = `<p class="planta-faixa-txt">${tx('One sale', 'Uma venda')}: <b>${reais(vals[0])}</b></p>`;
  }
  const anos = [...new Set(validas.map(v => v[0].slice(0, 4)))].sort();
  return `<article class="planta">
    <div class="planta-cab"><h3>${tx(`${area} m² on the record`, `Planta de ${area} m² na guia`)} · ${vs.length} ${vs.length === 1 ? tx('sale', 'venda') : tx('sales', 'vendas')}${vs[0][2] !== 'a' ? ' · ' + tipo : ''}</h3>${faixa}</div>
    ${vals.length >= 1 ? `<svg class="fx" data-vendas='${JSON.stringify(validas.map(v => [v[0], v[1]]))}' role="img" aria-label="${esc(tx(`Sales of the ${area} m² plan, ${vals.length} points`, `Vendas da planta de ${area} m², ${vals.length} pontos`))}"></svg>
    <ul class="fx-legenda">${anos.map(a => `<li><i class="fx-ano" data-ano="${a}"></i>${a}</li>`).join('')}<li><i style="background:transparent;border:1px dashed var(--amora);border-radius:0;width:0;height:12px;margin-right:8px"></i>${tx('median', 'mediana')}</li></ul>` : ''}
    <details><summary>${tx('See each sale', 'Ver cada venda')}</summary>
      <ul class="planta-vendas">${vs.slice().sort((a, b) => b[0].localeCompare(a[0])).map(v => `<li${v[3] ? ' class="lote"' : ''}>${mes(v[0])} · ${reais(v[1])}${v[3] ? ' · ' + tx('bulk sale', 'venda em lote') : ''}</li>`).join('')}</ul>
    </details>
    ${lote ? `<p class="planta-nota">${tx(`${lote} bulk ${lote === 1 ? 'sale' : 'sales'} (several units on the same day) left out of the range.`, `${lote} ${lote === 1 ? 'venda em lote' : 'vendas em lote'} (várias unidades no mesmo dia) fora da faixa.`)}</p>` : ''}
  </article>`;
}

/* faixa em pontos: cada venda é um ponto na régua do menor ao maior valor; pontos próximos sobem em camadas */
const COR_ANO = { 2024: '#8FA9CE', 2025: '#3E495F', 2026: '#A8505A' };
function desenharFaixas() {
  document.querySelectorAll('svg.fx').forEach(svg => {
    const vendas = JSON.parse(svg.dataset.vendas);
    const W = Math.max(280, svg.clientWidth || svg.parentNode.clientWidth - 40), H = 100, base = 68, r = 6.5, pad = 18;
    const vals = vendas.map(v => v[1]);
    let min = Math.min(...vals), max = Math.max(...vals);
    if (min === max) { min *= 0.95; max *= 1.05; }
    const x = v => pad + (W - 2 * pad) * (v - min) / (max - min);
    const ns = 'http://www.w3.org/2000/svg';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = '';
    const el = (t, a, txt) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
    el('line', { x1: pad, x2: W - pad, y1: base, y2: base, class: 'fx-trilho' });
    if (vals.length >= 4) {   /* metade do meio das vendas, em bronze */
      const s = [...vals].sort((a, b) => a - b), q1 = s[Math.floor((s.length - 1) * 0.25)], q3 = s[Math.ceil((s.length - 1) * 0.75)];
      el('line', { x1: x(q1), x2: x(q3), y1: base, y2: base, class: 'fx-banda' });
    }
    const med = mediana(vals);
    if (vals.length >= 2) {
      el('line', { x1: x(med), x2: x(med), y1: 8, y2: base + 10, class: 'fx-mediana' });
      el('text', { x: x(med), y: 6, 'text-anchor': x(med) < 60 ? 'start' : x(med) > W - 60 ? 'end' : 'middle', class: 'fx-rot fx-rot--forte' }, reais(med));
    }
    /* empilha pontos que se tocam */
    const camadas = [];
    vendas.slice().sort((a, b) => a[1] - b[1]).forEach(([m, v]) => {
      const cx = x(v); let c = 0;
      while ((camadas[c] || []).some(px => Math.abs(px - cx) < 2 * r)) c++;
      (camadas[c] = camadas[c] || []).push(cx);
      const cy = base - c * (2 * r - 2) * (c % 2 ? 1 : 1);
      const p = el('circle', { cx, cy: Math.max(r + 10, cy), r, class: 'fx-ponto', fill: COR_ANO[m.slice(0, 4)] || '#3E495F' });
      const t = document.createElementNS(ns, 'title'); t.textContent = `${mes(m)} · ${reais(v)}`; p.appendChild(t);
    });
    if (vals.length >= 2) {
      el('text', { x: pad, y: H - 6, 'text-anchor': 'start', class: 'fx-rot' }, reais(Math.min(...vals)));
      el('text', { x: W - pad, y: H - 6, 'text-anchor': 'end', class: 'fx-rot' }, reais(Math.max(...vals)));
    }
  });
  document.querySelectorAll('.fx-legenda i[data-ano]').forEach(i => { i.style.background = COR_ANO[i.dataset.ano] || '#3E495F'; });
}
let redim = 0;
addEventListener('resize', () => { clearTimeout(redim); redim = setTimeout(desenharFaixas, 150); });

/* ---------------------------------------------------------------- lançamentos perto (radar) */
const FASES = { 1: { pt: 'Fase 1 · alvará', en: 'Phase 1 · permit', cor: '#7086B8' }, 2: { pt: 'Lançamento', en: 'Launch', cor: '#C9843F' }, 3: { pt: 'Entrega', en: 'Handover', cor: '#A2516F' } };
async function lancamentosPerto(lat, lng) {
  const j = await pedirRadar();
  const caixa = document.getElementById('perto');
  if (!j || !caixa) return;
  const perto = (j.empreendimentos || []).filter(e => e.status === 'aprovado' && e.lat && e.lng)
    .map(e => ({ e, d: distancia(lat, lng, e.lat, e.lng) })).filter(x => x.d <= 1000).sort((a, b) => a.d - b.d).slice(0, 6);
  if (!perto.length) return;
  const radar = '../radar/';   /* em /en/predio/ vira /en/radar/ */
  caixa.innerHTML = `<h3>${tx('New developments within 1 km', 'Lançamentos a até 1 km')}</h3><p>${tx('From the new developments radar: what will compete with resale apartments here.', 'Do radar de lançamentos: o que vai disputar o comprador com os apartamentos prontos daqui.')}</p>
    <ul>${perto.map(({ e, d }) => { const f = FASES[e.fase] || FASES[1]; return `<li><a href="${radar}#${encodeURIComponent(e.id)}" style="--fase:${f.cor}"><b>${esc(e.titulo || e.endereco?.logradouro || '')}</b><small>${f[PT ? 'pt' : 'en']} · ${num(Math.round(d / 10) * 10)} m${e.projeto && e.projeto.tipologias ? ' · ' + esc(e.projeto.tipologias) : ''}</small></a></li>`; }).join('')}</ul>`;
  caixa.hidden = false;
}

/* ---------------------------------------------------------------- aviso de venda nova */
const fa = document.getElementById('alerta-form');
fa.addEventListener('submit', async ev => {
  ev.preventDefault();
  const ret = document.getElementById('alerta-retorno');
  const contato = fa.contato.value.trim();
  const digitos = contato.replace(/\D/g, '');
  if (!(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contato) || digitos.length >= 10)) {
    ret.className = 'alerta-retorno erro'; ret.textContent = tx('Type a WhatsApp number with area code or an e-mail.', 'Digite um WhatsApp com DDD ou um e-mail.'); fa.contato.focus(); return;
  }
  if (!fa.consentimento.checked) { ret.className = 'alerta-retorno erro'; ret.textContent = tx('Tick the authorization box to receive the alerts.', 'Marque a autorização para receber os avisos.'); return; }
  const botao = fa.querySelector('button'); botao.disabled = true;
  try {
    const r = await fetch(URL_ALERTA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      predio: fa.predio.value, bairro: fa.bairro.value, nome: fa.nome.value.trim(), contato, proprietario: fa.proprietario.checked, consentimento: true,
      idioma: PT ? 'pt' : 'en', site: fa.site.value, endereco: document.querySelector('[data-alerta-predio]').textContent,
    }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.erro || r.status);
    ret.className = 'alerta-retorno ok';
    ret.textContent = tx('Done. You will get a message whenever a new sale is recorded in this building.', 'Pronto. Você recebe uma mensagem sempre que houver venda nova registrada neste prédio.');
    fa.reset();
  } catch (e) {
    ret.className = 'alerta-retorno erro';
    ret.innerHTML = tx(`It did not go through. Try again, or <a href="https://wa.me/${WHATS}">send me a WhatsApp</a>.`, `Não foi possível registrar. Tente de novo ou <a href="https://wa.me/${WHATS}">me chame no WhatsApp</a>.`);
  } finally { botao.disabled = false; }
});

/* ---------------------------------------------------------------- começo: ?q= no endereço */
const q0 = new URLSearchParams(location.search).get('q');
if (q0) { campo.value = q0; buscar(q0, false); }
pedirDados.catch(() => {});

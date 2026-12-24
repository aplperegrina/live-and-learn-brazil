/* ==========================================================================
   Página "Seu condomínio" (predio/, 20/12/2026; "condomínio" no lugar de "prédio" e a
   região do condomínio desde 21/12/2026)

   Lê dados/predios.json (gerado por scripts/predios/gerar-indice.py a partir
   das guias de ITBI dos perímetros dos boletins) e mostra as vendas do prédio
   digitado, planta por planta, com a faixa de preço em pontos. Perto do
   prédio, os lançamentos do radar (radar/empreendimentos.json). Ao lado das
   vendas, a região do condomínio: liquidez e valorização da microrregião do
   boletim (dados/regioes.json, scripts/predios/gerar-regioes.py) e o aluguel
   da cidade em 5 anos (dados/dados-alugueis.json, FipeZap). No fim, o aviso
   de venda nova (api/alerta.php).

   A mesma página existe em português (/predio/) e em inglês (/en/predio/):
   os textos saem de tx(), em idioma.js.
   ========================================================================== */

import { PT, tx, MESES, num } from './idioma.js?v=20261220a';
import { URL_LEITURA, pintarVagas, contextoLeitura, abrirLeitura, marcarFalta, limparFaltas } from './leitura.js?v=20261224g';

const URL_PREDIOS = new URL('../../dados/predios.json', import.meta.url);
const URL_RADAR = new URL('../../radar/empreendimentos.json', import.meta.url);
const URL_REGIOES = new URL('../../dados/regioes.json', import.meta.url);
const URL_ALUGUEIS = new URL('../../dados/dados-alugueis.json', import.meta.url);
const URL_ALUGUEL_BAIRROS = new URL('../../dados/alugueis-bairros.json', import.meta.url);
const URL_ALERTA = new URL('../../api/alerta.php', import.meta.url);
const WHATS = '5511954395027';

const BOLETINS = {
  brooklin: { pt: 'Brooklin', en: 'Brooklin' },
  morumbi: { pt: 'Morumbi', en: 'Morumbi' },
  cidadejardim: { pt: 'Cidade Jardim', en: 'Cidade Jardim' },
  itaimbibi: { pt: 'Itaim Bibi e Vila Olímpia', en: 'Itaim Bibi and Vila Olímpia' },
  vilanovaconceicao: { pt: 'Vila Nova Conceição e Moema', en: 'Vila Nova Conceição and Moema' },
  pinheiros: { pt: 'Pinheiros e Vila Madalena', en: 'Pinheiros and Vila Madalena' },
  jardins: { pt: 'Jardins', en: 'Jardins' },
  altodepinheiros: { pt: 'Alto de Pinheiros', en: 'Alto de Pinheiros' },
  vilaleopoldina: { pt: 'Vila Leopoldina e Alto da Lapa', en: 'Vila Leopoldina and Alto da Lapa' },
  campobelo: { pt: 'Campo Belo', en: 'Campo Belo' },
  altodaboavista: { pt: 'Alto da Boa Vista e Chácara Flora', en: 'Alto da Boa Vista and Chácara Flora' },
  vilaandrade: { pt: 'Vila Andrade e Panamby', en: 'Vila Andrade and Panamby' },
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
  const s = limpar(String(q).replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')).replace(/\b(N|NO|NUM|NUMERO)\b\s*(?=\d)/g, ' ');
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
const reais = mil => (mil >= 1000 ? `R$\u00a0${num(mil / 1000, mil >= 10000 ? 1 : 2)}\u00a0${tx('M', 'mi')}` : `R$\u00a0${num(mil)}\u00a0${tx('k', 'mil')}`);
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

/* Medição (assets/js/medicao.js): com o pixel da Meta aceito, o endereço pesquisado não fica na barra
   de endereço (?q=), para não seguir junto com a página; a busca fica só no navegador, até fechar a aba. */
const medir = (evento, dados) => { try { if (window.llMedir) window.llMedir(evento, dados); } catch (e) {} };
/* Matomo, sem o endereço: a busca que achou um condomínio (com o bairro do boletim), a que pediu escolha e a que não achou nada */
const matomo = (...ev) => { try { (window._paq = window._paq || []).push(['trackEvent', ...ev]); } catch (e) {} };
function gravarBusca(q) {
  try { sessionStorage.setItem('ll-predio-q', q); } catch (e) {}
  if (window.llSemEnderecoNaUrl) return;
  const u = new URL(location.href); u.searchParams.set('q', q); history.replaceState(null, '', u);
}

const pedirDados = fetch(URL_PREDIOS).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  D = d;
  RUAS = d.ruas.map((r, i) => ({ i, r, w: palavras(r, true), bonita: ruaBonita(r), predios: [] }));
  d.predios.forEach((p, k) => RUAS[p[0]].predios.push(k));
  /* a frase da cobertura (#cobertura) vem pronta no HTML desde 21/12/2026, com o período e um link para cada
     boletim: scripts/seo-boletins.py a grava a partir de dados/predios.json */
  return d;
});
const pedirRadar = () => RADAR || (RADAR = fetch(URL_RADAR).then(r => (r.ok ? r.json() : null)).catch(() => null));

function ruasParecidas(texto, max = 8) {
  const dig = palavras(texto, false);
  if (!dig.length) return [];
  return RUAS.map(r => ({ ...r, n: nota(dig, r.w) })).filter(r => r.n >= 0.5).sort((a, b) => b.n - a.n || a.r.length - b.r.length).slice(0, max);
}

/* distância de edição entre duas palavras, para achar "Palo" em "Paulo" */
function erros(a, b) {
  let l = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    l = n;
  }
  return l[b.length];
}
/** Ruas em que todas as palavras digitadas batem, com um erro de digitação por palavra (dois nas longas). */
function ruasQuase(texto, max = 4) {
  const dig = palavras(texto, false);
  if (!dig.length || !dig.some(w => w.length >= 4)) return [];
  return RUAS.map(r => {
    let soma = 0;
    for (const w of dig) {
      const e = Math.min(...r.w.map(x => (Math.abs(x.length - w.length) > 2 ? 9 : erros(w, x))));
      if (e > (w.length >= 8 ? 2 : w.length >= 4 ? 1 : 0)) return null;
      soma += e;
    }
    return { ...r, e: soma + Math.abs(r.w.length - dig.length) * .5 };
  }).filter(Boolean).sort((a, b) => a.e - b.e || b.predios.length - a.predios.length).slice(0, max);
}

/* ---------------------------------------------------------------- sugestões enquanto digita */
let marcada = -1, atuais = [];
function fecharSugestoes() { lista.hidden = true; campo.setAttribute('aria-expanded', 'false'); marcada = -1; campo.removeAttribute('aria-activedescendant'); }
function mostrarSugestoes() {
  if (!D) return;
  const { rua, numero } = lerBusca(campo.value);
  if (rua.replace(/\s/g, '').length < 3) return fecharSugestoes();
  atuais = ruasParecidas(rua, 7);
  if (!atuais.length) return fecharSugestoes();
  lista.innerHTML = atuais.map((r, k) => {
    const n = r.predios.length;
    const bairros = [...new Set(r.predios.map(p => D.predios[p][2]))].map(nomeBoletim).join(' · ');
    return `<li id="sug-${k}" role="option" aria-selected="false" data-k="${k}">${esc(r.bonita)}${numero && r.predios.some(p => D.predios[p][1] === numero) ? ', ' + numero : ''}<small>${n} ${n === 1 ? tx('building with sales', 'condomínio com vendas') : tx('buildings with sales', 'condomínios com vendas')} · ${esc(bairros)}</small></li>`;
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

form.addEventListener('submit', ev => { ev.preventDefault(); fecharSugestoes(); campo.blur(); buscar(campo.value, true); });

/* ---------------------------------------------------------------- busca */
async function buscar(q, gravar) {
  q = (q || '').trim();
  if (!q) return;
  if (gravar !== false) gravarBusca(q);
  await pedirDados.catch(() => null);
  if (!D) { saida.innerHTML = `<p class="predio-aviso">${tx('The sales data could not be loaded right now. Try again in a few minutes.', 'Os dados de vendas não carregaram agora. Tente de novo em alguns minutos.')}</p>`; return; }
  alerta.hidden = true;
  esconderBarra();
  esconderExemplo();
  if (ondeFica(q) === 'fora') return nadaAchado(q);   /* rua de mesmo nome em outra cidade */
  const { rua, numero } = lerBusca(q);
  const ruas = ruasParecidas(rua, 6);
  if (!ruas.length) return nadaAchado(q);
  /* número digitado e rua certa: o prédio */
  if (numero != null) {
    const iguais = ruas.filter(r => r.n >= 0.5 + 1e-9 && r.n === ruas[0].n);
    const achados = iguais.flatMap(r => r.predios).filter(k => D.predios[k][1] === numero);
    if (achados.length === 1) return mostrarPredio(achados[0]);
    if (achados.length > 1) return escolher(achados, tx('More than one street matches. Which building?', 'Mais de uma rua combina com o que você digitou. Qual é o condomínio?'));
    /* a rua existe, o número não: os prédios com vendas mais perto do número digitado */
    const naRua = ruas[0].predios.slice().sort((a, b) => Math.abs(D.predios[a][1] - numero) - Math.abs(D.predios[b][1] - numero)).slice(0, 8);
    return escolher(naRua, tx(`No sales recorded at number ${numero} since ${mes(D.periodo[0].replace('-', ''))}. These are the buildings with sales closest to it on ${ruas[0].bonita}:`,
      `Não há venda registrada no número ${numero} desde ${mes(D.periodo[0].replace('-', ''))}. Estes são os condomínios com vendas mais perto dele, na ${ruas[0].bonita}:`));
  }
  /* sem número: os prédios da rua */
  const todos = ruas.filter(r => r.n === ruas[0].n).flatMap(r => r.predios);
  if (todos.length === 1) return mostrarPredio(todos[0]);
  escolher(todos.slice(0, 40), tx('Type the number too, or pick the building:', 'Digite também o número ou escolha o condomínio:'));
}

/* ---------------------------------------------------------------- endereço sem vendas na base (22/12/2026)
   Na cidade de São Paulo, ainda não coberto: a pessoa deixa o e-mail e recebe a leitura das vendas de lá.
   Fora da cidade: WhatsApp. A página lê o que dá na própria busca (CEP, UF ou o nome da cidade no fim do
   endereço) e, na dúvida, pergunta; o endereço não é mandado a nenhum serviço de mapas. */
const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SE TO'.split(' '));
const CIDADES_FORA = new Set(['GUARULHOS', 'OSASCO', 'BARUERI', 'ALPHAVILLE', 'SANTANA DE PARNAIBA', 'COTIA', 'GRANJA VIANA', 'TABOAO DA SERRA', 'EMBU DAS ARTES', 'EMBU', 'ITAPECERICA DA SERRA', 'CARAPICUIBA', 'JANDIRA', 'ITAPEVI', 'SANTO ANDRE', 'SAO BERNARDO DO CAMPO', 'SAO BERNARDO', 'SAO CAETANO DO SUL', 'SAO CAETANO', 'DIADEMA', 'MAUA', 'RIBEIRAO PIRES', 'MOGI DAS CRUZES', 'SUZANO', 'ARUJA', 'MAIRIPORA', 'CAIEIRAS', 'CAJAMAR', 'JUNDIAI', 'CAMPINAS', 'VALINHOS', 'VINHEDO', 'INDAIATUBA', 'ITU', 'SOROCABA', 'ATIBAIA', 'BRAGANCA PAULISTA', 'SAO JOSE DOS CAMPOS', 'CAMPOS DO JORDAO', 'RIBEIRAO PRETO', 'SANTOS', 'SAO VICENTE', 'GUARUJA', 'PRAIA GRANDE', 'BERTIOGA', 'SAO SEBASTIAO', 'ILHABELA', 'UBATUBA', 'RIO DE JANEIRO', 'NITEROI', 'BELO HORIZONTE', 'CURITIBA', 'FLORIANOPOLIS', 'PORTO ALEGRE', 'BRASILIA', 'GOIANIA', 'SALVADOR', 'RECIFE', 'FORTALEZA', 'VITORIA']);
/** 'sp' (na cidade), 'fora' ou '' (não dá para saber pelo texto). Rua com nome de cidade não conta: só o que vem depois da vírgula, do traço ou da barra. */
function ondeFica(q) {
  const cep = String(q).match(/\b(\d{5})-?\d{3}\b/);
  if (cep) { const n = +cep[1]; return (n >= 1000 && n <= 5999) || (n >= 8000 && n <= 8499) ? 'sp' : 'fora'; }
  const fim = String(q).split(/[,/]|\s[-–]\s?/).slice(1).map(limpar).filter(Boolean);
  if (fim.some(t => UFS.has(t) || CIDADES_FORA.has(t.replace(/ SP$/, '')))) return 'fora';
  return fim.some(t => /^SAO PAULO( SP)?$/.test(t)) ? 'sp' : '';
}

function nadaAchado(q) {
  matomo('Busca', 'Não achou', PT ? 'pt' : 'en');
  const { rua, numero } = lerBusca(q), quase = ondeFica(q) === 'fora' ? [] : ruasQuase(rua);
  saida.innerHTML = `<div class="predio-aviso" id="nada"><p>${tx(`I did not find <b>${esc(q)}</b>. Search by street and number, as they appear on the property tax bill (IPTU).`, `Não encontrei <b>${esc(q)}</b>. Busque pela rua e pelo número, como aparecem no IPTU.`)}</p>${quase.length ? `<p class="nada-quase-rot">${tx('Did you mean:', 'Você quis dizer:')}</p><ul class="predio-lista nada-quase">${quase.map(r => { const t = r.bonita + (numero ? ', ' + numero : ''); return `<li><button type="button" data-q="${esc(t)}"><b>${esc(t)}</b></button></li>`; }).join('')}</ul>` : ''}<div id="nada-onde"></div></div>`;
  mostrarSaida();
  saida.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => { campo.value = b.dataset.q; buscar(b.dataset.q, true); }));
  const caixa = document.getElementById('nada-onde'), onde = ondeFica(q);
  if (onde) return onde === 'sp' ? naoCoberto(caixa, q) : foraDaCidade(caixa, q);
  caixa.innerHTML = `<fieldset class="nada-pergunta"><legend>${tx('Is the property in the city of São Paulo?', 'O imóvel fica na cidade de São Paulo?')}</legend>
    <button type="button" class="leitura-bt" data-onde="sp">${tx('Yes, in the city', 'Sim, na cidade')}</button>
    <button type="button" class="leitura-bt leitura-bt--2" data-onde="fora">${tx('No, elsewhere', 'Não, em outra cidade')}</button></fieldset>`;
  caixa.querySelectorAll('[data-onde]').forEach(b => b.addEventListener('click', () => (b.dataset.onde === 'sp' ? naoCoberto(caixa, q) : foraDaCidade(caixa, q))));
}
const botaoWhats = (q, medida) => `<a class="leitura-bt leitura-bt--2" data-medir="${medida}" href="https://wa.me/${WHATS}?text=${encodeURIComponent(tx(`Hi Andrea, I searched for my property (${q}) on your site and would like a valuation.`, `Olá, Andrea. Procurei o meu imóvel (${q}) no site e quero uma avaliação.`))}">${tx('Ask on WhatsApp', 'Pedir por WhatsApp')}</a>`;
function foraDaCidade(caixa, q) {
  caixa.innerHTML = `<p class="nada-leitura" tabindex="-1">${tx('This address is outside the area this site covers. If you would like a valuation, write to me on WhatsApp: I do the study in person or refer you to a specialist partner in your region.',
    'Este endereço fica fora da área que o site cobre. Se quiser uma avaliação, escreva por WhatsApp: faço o estudo pessoalmente ou indico um parceiro especialista na sua região.')}</p><p class="nada-acao">${botaoWhats(q, 'fora-da-area')}</p>`;
  caixa.firstElementChild.focus({ preventScroll: true });
}
function naoCoberto(caixa, q) {
  caixa.innerHTML = `<p class="nada-leitura" tabindex="-1">${tx('This address is not on the site yet. Leave your e-mail and I will send you a reading of the sales in your building and in your neighborhood.',
    'Este endereço ainda não está no site. Deixe o seu e-mail e eu envio uma leitura das vendas no seu condomínio e no seu bairro.')}</p>
    <form class="nada-form" novalidate>
      <label class="alerta-campo"><span>${tx('Your e-mail', 'Seu e-mail')}</span><input name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required></label>
      <input class="alerta-isca" name="site" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="leitura-bt" type="submit">${tx('Send me the reading', 'Quero receber')}</button>${botaoWhats(q, 'nao-coberto')}
      <p class="nada-nota">${tx('I use the address and the e-mail only to send this reading.', 'Uso o endereço e o e-mail só para enviar esta leitura.')}</p>
      <p class="alerta-retorno" role="status"></p>
    </form>`;
  caixa.firstElementChild.focus({ preventScroll: true });
  const fb = caixa.querySelector('form'), ret = fb.querySelector('.alerta-retorno'), bt = fb.querySelector('button');
  fb.addEventListener('submit', async ev => {
    ev.preventDefault();
    const email = fb.email.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { ret.className = 'alerta-retorno erro'; ret.textContent = tx('Type your e-mail address.', 'Escreva o seu e-mail.'); fb.email.focus(); return; }
    bt.disabled = true;
    try {
      const d = new FormData();
      for (const [k, v] of Object.entries({ tipo: 'bairro', email, endereco: q, idioma: PT ? 'pt' : 'en', site: fb.site.value })) d.append(k, v);
      const r = await fetch(URL_LEITURA, { method: 'POST', body: d }), j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.erro || r.status);
      const p = document.createElement('p'); p.className = 'alerta-retorno ok'; p.setAttribute('role', 'status'); p.tabIndex = -1;
      p.textContent = tx('Received. The reading of the sales goes to your e-mail.', 'Recebido. A leitura das vendas vai para o seu e-mail.');
      fb.replaceWith(p); p.focus({ preventScroll: true });
      medir('Lead', { content_name: 'endereco-nao-coberto' });   /* sem endereço nem e-mail */
      matomo('Estudo', 'Endereço não coberto', PT ? 'pt' : 'en');
    } catch (e) {
      ret.className = 'alerta-retorno erro';
      ret.innerHTML = tx(`It did not go through. Try again, or <a href="https://wa.me/${WHATS}">send me a WhatsApp</a>.`, `Não foi possível enviar. Tente de novo ou <a href="https://wa.me/${WHATS}">fale comigo pelo WhatsApp</a>.`);
    } finally { bt.disabled = false; }
  });
}

/* o resultado, seja qual for, sobe para o alto da tela */
function mostrarSaida() { saida.closest('section').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }

function rotuloPredio(k) {
  const p = D.predios[k];
  const n = p[6].reduce((s, pl) => s + pl[1].length, 0);
  return { titulo: `${ruaBonita(D.ruas[p[0]])}, ${p[1]}`, sub: `${nomeBoletim(p[2])} · ${n} ${n === 1 ? tx('sale', 'venda') : tx('sales', 'vendas')}${p[5] ? ' · ' + tx('built', 'construído em') + ' ' + p[5] : ''}` };
}

function escolher(ks, frase) {
  matomo('Busca', 'Pediu escolha', PT ? 'pt' : 'en');
  saida.innerHTML = `<p class="predio-aviso">${frase}</p><ul class="predio-lista">${ks.map(k => { const r = rotuloPredio(k); return `<li><button type="button" data-k="${k}"><b>${esc(r.titulo)}</b><small>${esc(r.sub)}</small></button></li>`; }).join('')}</ul>`;
  mostrarSaida();
  saida.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => {
    const r = rotuloPredio(+b.dataset.k);
    campo.value = r.titulo;
    gravarBusca(r.titulo);
    mostrarPredio(+b.dataset.k);
  }));
}

/* ---------------------------------------------------------------- o convite para a leitura (24/12/2026)
   Curto e logo depois das plantas: uma pergunta, uma frase, um botão. "Eu sou" virou campo opcional do formulário. */
const linkVenda = endereco => `https://wa.me/${WHATS}?text=${encodeURIComponent(tx(`Hi Andrea, I saw the sales of ${endereco} on your site and would like to talk about selling my property.`,
  `Olá, Andrea. Vi as vendas do condomínio da ${endereco} no site e quero falar sobre a venda do meu imóvel.`))}`;
const FOTO = new URL('../img/andrea-longobardi.jpg', import.meta.url);
/* modelo da leitura: desenho ilustrativo, sem valores, só com o que a página enviada traz */
const MODELO = `<figure class="modelo"><div class="modelo-folha" aria-hidden="true">
      <p><b>${tx('In the building', 'No condomínio')}</b></p>
      <svg viewBox="0 0 240 30"><path d="M8 20H232" stroke="#E4E7EE" stroke-width="8" stroke-linecap="round"/><g fill="#7890BA"><circle cx="14" cy="20" r="5"/><circle cx="48" cy="20" r="5"/><circle cx="82" cy="20" r="5"/><circle cx="104" cy="20" r="5"/><circle cx="136" cy="20" r="5"/><circle cx="196" cy="20" r="5"/><circle cx="226" cy="20" r="5"/></g><circle cx="166" cy="20" r="7.5" fill="#fff" stroke="#4A1D35" stroke-width="3"/><text x="166" y="8" text-anchor="middle">${tx('yours', 'o seu')}</text></svg>
      <p><b>${tx('In the neighborhood', 'No bairro')}</b></p>
      <svg viewBox="0 0 240 30"><path d="M8 20H232" stroke="#E4E7EE" stroke-width="8" stroke-linecap="round"/><path d="M70 20H176" stroke="#E3C6A6" stroke-width="8" stroke-linecap="round"/><circle cx="142" cy="20" r="7.5" fill="#fff" stroke="#4A1D35" stroke-width="3"/><text x="142" y="8" text-anchor="middle">${tx('yours', 'o seu')}</text></svg>
    </div><figcaption>${tx('Illustrative model of the page you receive', 'Modelo ilustrativo da página que você recebe')}</figcaption></figure>`;
const convite = endereco => `<section class="estudo" id="estudo" aria-labelledby="t-estudo">
    <h3 id="t-estudo">${tx('Where does your property sit in this range?', 'Onde o seu imóvel fica nessa faixa?')}</h3>
    <p class="estudo-txt">${tx('Tell me the address, the area and the condition of the property. Within 24 hours, you get one page by e-mail on where it sits in the building and in the neighborhood.', 'Informe o endereço, a área e a conservação do imóvel. Em até 24 horas, você recebe por e-mail uma página com a posição dele no condomínio e no bairro.')}</p>
    <a class="estudo-btn" id="estudo-btn" href="#leitura">${tx('Ask for the free reading', 'Pedir a leitura gratuita')}</a>
    <p class="estudo-linha">${tx('For owners only · 5 a week', 'Só para proprietários · 5 por semana')}<span data-vagas></span></p>
    ${MODELO}
    <a class="estudo-venda" id="estudo-aviso" href="#alerta">${tx('Get an alert of new sales in this building', 'Receber aviso de venda nova neste condomínio')}</a>
    <div class="estudo-quem"><img src="${FOTO}" alt="" width="88" height="88" loading="lazy">
      <p><b>Andrea Longobardi</b> · Coelho da Fonseca<br>${tx('PhD in Education and History and specialist in Art History, trained in building construction', 'Doutora em Educação e História e especialista em História da Arte, com formação em construção civil')}</p></div>
    <a class="estudo-venda" id="estudo-cv" data-medir="compra-venda" href="${esc(linkVenda(endereco))}">${tx('Talk to Andrea about selling my property', 'Falar com Andrea sobre a venda do meu imóvel')}</a>
  </section>`;
function ligarConvite(endereco) {
  contextoLeitura({ endereco });
  pintarVagas();
  document.getElementById('estudo-cv').addEventListener('click', () => matomo('Estudo', 'Compra e venda', PT ? 'pt' : 'en'));
}
/* barra de baixo no celular: aparece depois da busca e some com o convite ou um formulário na tela */
const barra = document.getElementById('barra');
let olho = null;
function ligarBarra() {
  if (olho) olho.disconnect();
  if (!window.IntersectionObserver) return;
  const naTela = new Set();
  olho = new IntersectionObserver(es => {
    es.forEach(e => (e.isIntersecting ? naTela.add(e.target) : naTela.delete(e.target)));
    barra.hidden = naTela.size > 0;
  });
  [document.querySelector('.predio-abertura'), document.getElementById('estudo'), document.getElementById('leitura'), alerta, document.querySelector('.footer')].forEach(e => e && olho.observe(e));
}
function esconderBarra() { if (olho) { olho.disconnect(); olho = null; } barra.hidden = true; }
/* os dois formulários (leitura e aviso) ficam fechados até a pessoa pedir: qualquer link que leve a eles os abre */
document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('a[href="#leitura"]');
  if (a) { abrirLeitura(); matomo('Estudo', 'Abriu o formulário', PT ? 'pt' : 'en'); }
  if (ev.target.closest && ev.target.closest('a[href="#alerta"]')) alerta.hidden = false;
  const c = ev.target.closest && ev.target.closest('a[href="#estudo-como"]');
  if (c) document.getElementById('estudo-como').open = true;
});
if (location.hash === '#leitura') { abrirLeitura(); document.getElementById('leitura').scrollIntoView(); }
if (location.hash === '#estudo-como') document.getElementById('estudo-como').open = true;

/* ---------------------------------------------------------------- o prédio */
function mostrarPredio(k) {
  const p = D.predios[k];
  const [iRua, numero, bairro, lat, lng, ano, plantas, sub] = p;
  const nomeRua = ruaBonita(D.ruas[iRua]);
  const endereco = `${nomeRua}, ${numero}`;
  const vendas = plantas.flatMap(([, vs]) => vs);
  const validas = vendas.filter(v => !v[3]);
  const ultima = vendas.map(v => v[0]).sort().pop();
  const tipos = [...new Set(vendas.map(v => v[2]))].map(t => TIPOS[t]).join(tx(' and ', ' e '));

  const html = [];
  html.push(`<header class="predio-cab"><h2>${esc(endereco)}</h2><p class="predio-meta">${tx('Area', 'Região')}: <span id="predio-regiao"></span><a href="../${bairro}/">${esc(nomeBoletim(bairro))}</a>${ano ? ' · ' + tx('built in', 'construído em') + ' ' + ano : ''} · ${esc(tipos)}</p></header>`);
  html.push(`<ul class="predio-kpis">
    <li><b>${validas.length}</b><span>${validas.length === 1 ? tx('sale since', 'venda desde') : tx('sales since', 'vendas desde')} ${mes(D.periodo[0].replace('-', ''))}</span></li>
    <li><b>${mes(ultima)}</b><span>${tx('latest recorded sale', 'última venda registrada')}</span></li>
  </ul>`);

  const blocos = plantas.map(([area, vs], i) => blocoPlanta(area, vs, i));
  html.push('<div class="predio-grade"><div class="predio-plantas">');
  html.push(...blocos.slice(0, 3));
  if (blocos.length > 3) html.push(`<details class="outras"><summary>${tx('Other floor plans', 'Outras plantas')} (${blocos.length - 3})</summary>${blocos.slice(3).join('')}</details>`);
  html.push(`<details class="nota-area"><summary>${tx('About the areas', 'Sobre as áreas')}</summary><p>${tx('The ITBI record uses the built area on the property tax roll (IPTU), which adds a share of the common areas and parking. The private area is an estimate: the recorded area divided by a factor from 1.35, in studios, to 1.95, in large units, the same as in the bulletins. The exact figure is in the matrícula.', 'A guia de ITBI usa a área construída do IPTU, que soma uma parte das áreas comuns e das vagas. A área privativa é uma estimativa: a área da guia dividida por um fator que vai de 1,35, nos studios, a 1,95, nas unidades grandes, o mesmo dos boletins. A medida exata está na matrícula.')}</p></details>`);
  /* ordem (24/12/2026): plantas, convite, região. No computador a região ocupa a coluna da direita nas duas
     linhas (predio.css, .predio-grade) */
  html.push(`</div>${convite(endereco)}<aside class="regiao" id="regiao" aria-labelledby="t-regiao" hidden></aside></div>`);
  html.push(`<section class="perto" id="perto" hidden></section>`);
  saida.innerHTML = html.join('');
  const fim = document.getElementById('predio-fim');           /* lançamentos no fim, depois do aviso de venda nova */
  if (fim) { const dentro = fim.querySelector('.predio-in'); dentro.replaceChildren(document.getElementById('perto')); }
  desenharFaixas();
  mostrarRegiao(bairro, sub);
  lancamentosPerto(lat, lng, endereco, plantas[0][0]);
  ligarConvite(endereco);
  ligarBarra();
  matomo('Busca', 'Achou', nomeBoletim(bairro));
  medir('Search', { content_category: bairro });   /* só o bairro do boletim; o endereço não sai do site */

  /* aviso de venda nova: o formulário só abre pelo link do convite */
  alerta.querySelector('[data-alerta-predio]').textContent = endereco;
  const f = document.getElementById('alerta-form');
  f.predio.value = `${D.ruas[iRua]}|${numero}`;
  f.bairro.value = bairro;
  document.getElementById('alerta-retorno').textContent = '';
  document.getElementById('alerta-retorno').className = 'alerta-retorno';
  mostrarSaida();
}

/* área privativa estimada, pelo fator dos boletins, que cresce com o tamanho; arredondada para não parecer medida */
const privativa = a => { const v = a / (a <= 45 ? 1.35 : a <= 90 ? 1.6 : a <= 180 ? 1.8 : 1.95), p = v < 50 ? 1 : 5; return num(Math.round(v / p) * p); };
function blocoPlanta(area, vs, i) {
  const validas = vs.filter(v => !v[3]);
  const lote = vs.length - validas.length;
  const tipo = TIPO[vs[0][2]];
  const vals = validas.map(v => v[1]);
  let faixa = '', frase = '';
  if (vals.length >= 2) {
    const min = Math.min(...vals), max = Math.max(...vals);
    const dist = Math.round((max / min - 1) * 100);
    const ano = String(D.periodo[1]).slice(0, 4), doAno = validas.filter(v => v[0].startsWith(ano)).map(v => v[1]);
    /* com 5 vendas ou mais no ano corrente, ele vem na frente: é o recorte do anúncio e o preço de agora */
    const desde = mes(D.periodo[0].replace('-', '')), a0 = Math.min(...doAno), a1 = Math.max(...doAno), distAno = Math.round((a1 / a0 - 1) * 100);
    const doPeriodo = `${tx('From', 'De')} <b>${reais(min)}</b> ${tx('to', 'a')} <b>${reais(max)}</b>`;
    if (doAno.length >= 5 && doAno.length < vals.length && distAno >= 1) {
      frase = `<p class="planta-dist planta-dist--ano">${tx(`In ${ano}, the highest sale was <b class="planta-pct">${distAno}%</b> above the lowest: from <b>${reais(a0)}</b> to <b>${reais(a1)}</b> (${doAno.length} sales).`, `Em ${ano}, a maior venda ficou <b class="planta-pct">${distAno}%</b> acima da menor: de <b>${reais(a0)}</b> a <b>${reais(a1)}</b> (${doAno.length} vendas).`)}</p>
      <p class="planta-dist">${tx(`Since ${desde}, the difference is ${dist}%: from ${reais(min)} to ${reais(max)} (${vals.length} sales).`, `Desde ${desde}, a diferença é de ${dist}%: de ${reais(min)} a ${reais(max)} (${vals.length} vendas).`)}</p>`;
    } else {
      frase = `<p class="planta-dist planta-dist--ano">${dist >= 1 ? tx(`Since ${desde}, the highest sale was <b class="planta-pct">${dist}%</b> above the lowest: from <b>${reais(min)}</b> to <b>${reais(max)}</b>.`, `Desde ${desde}, a maior venda ficou <b class="planta-pct">${dist}%</b> acima da menor: de <b>${reais(min)}</b> a <b>${reais(max)}</b>.`) : `${doPeriodo}.`}</p>`;
    }
  } else if (vals.length === 1) {
    faixa = `<p class="planta-faixa-txt">${tx('One sale', 'Uma venda')}: <b>${reais(vals[0])}</b></p>`;
  }
  const anos = [...new Set(validas.map(v => v[0].slice(0, 4)))].sort();
  return `<article class="planta">
    <div class="planta-cab"><div><h3>${vs[0][2] !== 'c' ? tx(`About ${privativa(area)} m² of private area`, `Planta de cerca de ${privativa(area)} m² privativos`) : tx(`${area} m² on the ITBI record`, `Planta de ${area} m² na guia de ITBI`)}</h3><p class="planta-priv">${vs[0][2] !== 'c' ? tx(`${area} m² on the ITBI record · `, `${area} m² na guia de ITBI · `) : ''}${vs.length} ${vs.length === 1 ? tx('sale', 'venda') : tx('sales', 'vendas')}${vs[0][2] !== 'a' ? ' · ' + tipo : ''}</p></div>${faixa}</div>${frase}
    ${vals.length >= 2 ? `<svg class="fx" data-vendas='${JSON.stringify(validas.map(v => [v[0], v[1]]))}' role="img" aria-label="${esc(tx(`Sales of the ${area} m² plan, ${vals.length} points`, `Vendas da planta de ${area} m², ${vals.length} pontos`))}"></svg>
    <ul class="fx-legenda">${legendaAnos(anos)}${vals.length >= BANDA_DE ? `<li><i class="fx-ano fx-ano--banda"></i>${tx('middle half of the sales', 'metade central das vendas')}</li>` : ''}</ul>${i === 0 ? `<p class="fx-ler">${tx('Each dot is a sale of the same floor plan. Median: half of the sales were below this price, half above. Floor, view, renovation, parking and condition usually weigh on the difference; the ITBI record does not show them.', 'Cada ponto é uma venda da mesma planta. Mediana: metade das vendas ficou abaixo desse valor, metade acima. Andar, vista, reforma, vaga e conservação costumam pesar na diferença; a guia não registra esses itens.')}</p><a class="fx-seu" href="#estudo">${tx('Where does yours sit?', 'Onde fica o seu?')}</a>` : ''}` : ''}
    <details><summary>${tx('See each sale', 'Ver cada venda')}</summary>
      <ul class="planta-vendas">${vs.slice().sort((a, b) => b[0].localeCompare(a[0])).map(v => `<li${v[3] ? ' class="lote"' : ''}>${mes(v[0])} · ${reais(v[1])}${v[3] ? ' · ' + tx('bulk sale', 'venda em lote') : ''}</li>`).join('')}</ul>
    </details>
    ${lote ? `<p class="planta-nota">${tx(`${lote} bulk ${lote === 1 ? 'sale' : 'sales'} (several units on the same day) left out of the range.`, `${lote} ${lote === 1 ? 'venda em lote' : 'vendas em lote'} (várias unidades no mesmo dia) fora da faixa.`)}</p>` : ''}
  </article>`;
}

/* faixa em pontos: cada venda é um ponto na régua do menor ao maior valor; pontos próximos sobem em camadas e a
   altura acompanha as camadas. A régua só tem vendas: "onde fica o seu?" é um botão embaixo do gráfico.
   Dois azuis: o ano corrente em escuro, os anteriores juntos em claro (3,2:1 sobre branco). */
const corAno = a => (D && String(a) !== String(D.periodo[1]).slice(0, 4) ? '#7890BA' : '#1B2540');
function legendaAnos(anos) {
  const atual = String(D.periodo[1]).slice(0, 4), antes = anos.filter(a => a !== atual);
  const item = (a, t) => `<li><i class="fx-ano" data-ano="${a}"></i>${t}</li>`;
  return (antes.length ? item(antes[0], antes.length > 1 ? `${antes[0]}–${antes[antes.length - 1]}` : antes[0]) : '') + (anos.includes(atual) ? item(atual, atual) : '');
}
const BANDA_DE = 8;   /* com menos vendas, a "metade central" são dois ou três pontos e não diz nada */
function desenharFaixas(raiz = document) {
  raiz.querySelectorAll('svg.fx').forEach(svg => {
    const vendas = JSON.parse(svg.dataset.vendas).sort((a, b) => a[1] - b[1]);
    if (!svg.getClientRects().length) return;
    const W = Math.max(240, svg.clientWidth || svg.parentNode.clientWidth - 40), r = 6.5, pad = 12;
    const vals = vendas.map(v => v[1]);
    let min = vals[0], max = vals[vals.length - 1];
    if (min === max) { min *= 0.95; max *= 1.05; }
    const x = v => pad + (W - 2 * pad) * (v - min) / (max - min);
    const camadas = [], pontos = vendas.map(([m, v]) => {
      const cx = x(v); let c = 0;
      while ((camadas[c] || []).some(px => Math.abs(px - cx) < 2 * r)) c++;
      (camadas[c] = camadas[c] || []).push(cx);
      return { m, v, cx, c };
    });
    const base = 26 + r + (camadas.length - 1) * (2 * r - 2) + 6, H = base + 36;
    const ns = 'http://www.w3.org/2000/svg';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
    svg.innerHTML = '';
    const el = (t, a, txt, em = svg) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; em.appendChild(e); return e; };
    el('line', { x1: pad, x2: W - pad, y1: base, y2: base, class: 'fx-trilho' });
    if (vals.length >= BANDA_DE && !('simples' in svg.dataset)) {   /* metade central das vendas, em bronze, explicada na legenda */
      const q1 = vals[Math.floor((vals.length - 1) * 0.25)], q3 = vals[Math.ceil((vals.length - 1) * 0.75)];
      el('line', { x1: x(q1), x2: x(q3), y1: base, y2: base, class: 'fx-banda' });
    }
    const med = mediana(vals);
    el('line', { x1: x(med), x2: x(med), y1: 18, y2: base + 10, class: 'fx-mediana' });
    el('text', { x: x(med), y: 12, 'text-anchor': x(med) < 90 ? 'start' : x(med) > W - 90 ? 'end' : 'middle', class: 'fx-rot fx-rot--forte' }, `${tx('median', 'mediana')} ${reais(med)}`);
    const anima = 'anima' in svg.dataset && !svg.dataset.feito && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    pontos.forEach((q, i) => {
      const p = el('circle', { cx: q.cx, cy: base - q.c * (2 * r - 2), r, class: 'fx-ponto' + (anima ? ' fx-ponto--entra' : ''), fill: corAno(q.m.slice(0, 4)) });
      if (anima) p.style.animationDelay = `${0.25 + i * 0.09}s`;
      el('title', {}, `${mes(q.m)} · ${reais(q.v)}`, p);
    });
    if (anima) svg.dataset.feito = '1';
    el('text', { x: 0, y: base + 28, 'text-anchor': 'start', class: 'fx-rot' }, reais(vals[0]));
    el('text', { x: W, y: base + 28, 'text-anchor': 'end', class: 'fx-rot' }, reais(vals[vals.length - 1]));
  });
  raiz.querySelectorAll('.fx-legenda i[data-ano]').forEach(i => { i.style.background = corAno(i.dataset.ano); });
}
/* exemplo da primeira tela: some quando há busca; um botão abre o condomínio inteiro, o outro leva ao campo */
const exemplo = document.getElementById('exemplo');
function esconderExemplo() { exemplo.hidden = true; document.querySelector('.page--condominio').classList.add('tem-resultado'); }
desenharFaixas(exemplo);
document.getElementById('exemplo-seu').addEventListener('click', ev => { ev.preventDefault(); campo.focus(); });
document.getElementById('exemplo-bt').addEventListener('click', () => {
  matomo('Busca', 'Abriu o exemplo', PT ? 'pt' : 'en');
  campo.value = exemplo.dataset.q; buscar(campo.value, true);
});
/* plantas dentro de "Outras plantas" só têm largura depois de abertas */
saida.addEventListener('toggle', ev => { if (ev.target.classList.contains('outras')) desenharFaixas(ev.target); }, true);
let redim = 0;
addEventListener('resize', () => { clearTimeout(redim); redim = setTimeout(() => desenharFaixas(), 150); });

/* ---------------------------------------------------------------- a região do condomínio (21/12/2026)
   Ao lado das vendas: liquidez e valorização da microrregião do boletim (os mesmos números do boletim,
   dados/regioes.json) e o aluguel da cidade em 5 anos (FipeZap). A Fipe não publica série por bairro;
   quando o bairro aparece no informe do mês, entra o valor dele. */
let REGIOES = null;
const pedirRegioes = () => REGIOES || (REGIOES = Promise.all([URL_REGIOES, URL_ALUGUEIS, URL_ALUGUEL_BAIRROS]
  .map(u => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null))));
const BAIRRO_FIPE = { 'vilanovaconceicao/moema': 'Moema', 'itaimbibi/itaim': 'Itaim Bibi', 'pinheiros/pinheiros': 'Pinheiros' };
const sinal = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}%`;
const m2 = v => `R$\u00a0${num(v)}/m²`;
const mesIso = d => mes(d.slice(0, 4) + d.slice(5, 7));

let LG = 320;   /* largura dos gráficos da região: a da caixa, para a letra sair no tamanho certo */
/* barras por ano (liquidez): o último ano, incompleto, vai hachurado */
function svgBarras(serie, parcial) {
  const W = LG, H = 128, base = 104, topo = 22, n = serie.length, gap = 10, bw = (W - gap * (n - 1)) / n;
  const mx = Math.max(...serie.map(r => r[1])) || 1;
  const out = [`<svg class="rg-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tx('Apartment sales per year', 'Vendas de apartamentos por ano'))}: ${serie.map(r => `${r[0]} ${r[1]}`).join(', ')}">`,
    `<defs><pattern id="rg-hach" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#B9C2D3"/><line x1="0" y1="0" x2="0" y2="6" stroke="#3E495F" stroke-width="2.4"/></pattern></defs>`];
  serie.forEach(([ano, v], i) => {
    const h = (base - topo) * v / mx, x = i * (bw + gap), ult = i === n - 1 && parcial;
    out.push(`<rect class="rg-barra" x="${x}" y="${base - h}" width="${bw}" height="${h}" fill="${ult ? 'url(#rg-hach)' : '#3E495F'}"><title>${ano}: ${num(v)}</title></rect>`);
    out.push(`<text class="rg-val" x="${x + bw / 2}" y="${base - h - 6}" text-anchor="middle">${num(v)}</text>`);
    out.push(`<text class="rg-eixo" x="${x + bw / 2}" y="${base + 16}" text-anchor="middle">${ult ? parcial : ano}</text>`);
  });
  out.push(`<line class="rg-base" x1="0" x2="${W}" y1="${base}" y2="${base}"/></svg>`);
  return out.join('');
}

/* linha (valorização por ano ou aluguel por mês), com o primeiro e o último valor escritos */
function svgLinha(pontos, rotX, rotY, aria, marcasX) {
  const W = LG, H = 128, esq = marcasX ? 6 : 20, dir = esq, topo = 24, base = 100;
  const ys = pontos.map(p => p[1]);
  const lo = 0, hi = Math.max(...ys);   /* do zero: a subida aparece no tamanho dela */
  const x = i => esq + (W - esq - dir) * i / (pontos.length - 1), y = v => base - (base - topo) * (v - lo) / (hi - lo);
  const d = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  const area = `${d}L${x(pontos.length - 1).toFixed(1)},${base}L${x(0).toFixed(1)},${base}Z`;
  const ult = pontos.length - 1;
  /* o primeiro rótulo ocupa uns 80 px: fica acima do ponto mais alto da linha nesse trecho */
  const passo = (W - esq - dir) / ult, k80 = Math.min(ult, 80 / passo), j = Math.min(ult - 1, Math.floor(k80));
  const altoRotulo = Math.min(...pontos.slice(0, j + 1).map(p => y(p[1])), y(pontos[j][1] + (pontos[j + 1][1] - pontos[j][1]) * (k80 - j)));
  const out = [`<svg class="rg-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">`,
    `<path class="rg-area" d="${area}"/><path class="rg-linha" d="${d}"/>`,
    `<line class="rg-base" x1="0" x2="${W}" y1="${base}" y2="${base}"/>`,
    `<circle class="rg-ponto" cx="${x(0)}" cy="${y(pontos[0][1])}" r="4"/><circle class="rg-ponto rg-ponto--fim" cx="${x(ult)}" cy="${y(pontos[ult][1])}" r="5"/>`,
    `<text class="rg-val" x="${x(0)}" y="${altoRotulo - 10}" text-anchor="start">${rotY(pontos[0][1])}</text>`,
    `<text class="rg-val rg-val--forte" x="${x(ult)}" y="${y(pontos[ult][1]) - 10}" text-anchor="end">${rotY(pontos[ult][1])}</text>`];
  (marcasX || pontos.map((p, i) => [i, rotX(p[0], i)])).forEach(([i, t], k, arr) => {
    const anc = !marcasX ? 'middle' : k === 0 ? 'start' : k === arr.length - 1 ? 'end' : 'middle';
    out.push(`<text class="rg-eixo" x="${x(i)}" y="${base + 16}" text-anchor="${anc}">${t}</text>`);
  });
  out.push('</svg>');
  return out.join('');
}

async function mostrarRegiao(bol, sub) {
  const caixa = document.getElementById('regiao');
  const [R, A, AB] = await pedirRegioes();
  if (!caixa || !R || !R.boletins || !R.boletins[bol]) return;
  caixa.hidden = false;
  LG = Math.max(260, Math.min(620, caixa.clientWidth - (innerWidth <= 560 ? 36 : 48)));
  const B = R.boletins[bol], S = (sub && B.subs[sub]) || B.todos, L = PT ? 'pt' : 'en';
  const fimAno = Math.floor(B.periodo[1] / 100), mUlt = B.meses_ultimo_ano;
  const parcial = mUlt < 12 ? `${MESES[0]}–${MESES[mUlt - 1]}` : '';
  const anoIni = Math.floor(B.periodo[0] / 100);

  /* liquidez */
  const k = S.kpi;
  const liq = `<article class="rg">
    <h4>${tx('Liquidity', 'Liquidez')}</h4>
    <p class="rg-def">${tx('Apartments sold here each year.', 'Apartamentos vendidos aqui por ano.')}</p>
    <p class="rg-dado"><b>${num(k.n)}</b> ${tx('apartment sales in the last 12 months', 'vendas de apartamentos nos últimos 12 meses')}${k.n_var != null ? ` · <span class="${k.n_var >= 0 ? 'rg-sobe' : 'rg-desce'}">${sinal(k.n_var)}</span> ${tx('on the 12 months before', 'sobre os 12 meses anteriores')}` : ''}</p>
    ${svgBarras(S.serie, parcial)}
  </article>`;

  /* valorização */
  const V = S.valorizacao_da_regiao ? B.todos : S;
  const sv = V.serie.filter(r => r[2]);
  const v0 = sv[0], v1 = sv[sv.length - 1], varV = (v1[2] / v0[2] - 1) * 100;
  const ns = S.serie.filter(r => r[0] < fimAno).map(r => r[1]);
  const notaV = S.valorizacao_da_regiao
    ? tx(`Few sales a year in this micro-area (${Math.min(...ns)} to ${Math.max(...ns)}): the trend shown is for the whole area covered by the ${B.nome} bulletin.`,
      `Poucas vendas por ano nesta microrregião (de ${Math.min(...ns)} a ${Math.max(...ns)}): a valorização mostrada é a da região toda do boletim ${B.nome}.`)
    : (S.obs ? S.obs[L] : '');
  const val = `<article class="rg">
    <h4>${tx('Price trend', 'Valorização')}</h4>
    <p class="rg-def">${tx('Median price per m² of private area, estimated.', 'Mediana do m² de área privativa, estimada.')}</p>
    <p class="rg-dado"><b>${sinal(varV)}</b> ${tx(`from ${v0[0]} to ${v1[0]}${parcial ? ' (' + parcial + ')' : ''}, <b>before inflation</b>`, `de ${v0[0]} a ${v1[0]}${parcial ? ' (' + parcial + ')' : ''}, <b>sem descontar a inflação</b>`)} · ${m2(v1[2])}</p>
    ${svgLinha(sv.map(r => [r[0], r[2]]), (a, i) => (i === sv.length - 1 && parcial ? `${a}*` : a), v => `R$ ${num(v / 1000, 1)} ${tx('k', 'mil')}`, tx('Price per m² per year', 'm² por ano'))}
    ${notaV ? `<p class="rg-nota">${esc(notaV)}</p>` : ''}
  </article>`;

  /* aluguel */
  let alu = '';
  const sa = A && A.series && (A.series.aluguelSp5a || A.series.aluguelSp), sr = A && A.series && (A.series.rentabilidadeSp5a || A.series.rentabilidadeSp);
  if (sa && sa.historico && sa.historico.length > 12) {
    const h = sa.historico, a0 = h[0], a1 = h[h.length - 1], varA = (a1[1] / a0[1] - 1) * 100;
    const r1 = sr && sr.ultimo, r0 = sr && sr.historico && sr.historico[0];
    const marcas = []; h.forEach((p, i) => { if (p[0].slice(5, 7) === '01') marcas.push([i, p[0].slice(0, 4)]); });
    const fb = BAIRRO_FIPE[`${bol}/${sub}`], bf = fb && AB && (AB.bairros || []).find(b => b.nome === fb);
    const notaA = tx('Average for the city of São Paulo: Fipe does not publish a series by neighborhood.', 'Média da cidade de São Paulo: a Fipe não publica a série por bairro.')
      + (bf ? ' ' + tx(`In ${mesIso(AB.mes + '-01')}, ${fb}: R$ ${num(bf.valor, 2)}/m² a month (${sinal(bf.var12m)} in 12 months).`, `Em ${mesIso(AB.mes + '-01')}, ${fb}: R$ ${num(bf.valor, 2)}/m² por mês (${sinal(bf.var12m)} em 12 meses).`) : '');
    alu = `<details class="rg rg--abre">
      <summary>${tx('Rent in the city of São Paulo', 'Aluguel na cidade de São Paulo')}</summary>
      <p class="rg-def">${tx('Asking rent per m² per month, and the gross yield: a year of rent over the sale price.', 'Aluguel pedido por m² ao mês e o rendimento bruto: um ano de aluguel sobre o preço de venda.')}</p>
      <p class="rg-dado"><b>R$ ${num(a1[1], 2)}</b>/m² ${tx('a month', 'por mês')} · <b>${sinal(varA)}</b> ${tx('in 5 years', 'em 5 anos')}${r1 ? ` · ${tx('yields', 'rende')} <b>${num(r1.valor, 1)}%</b> ${tx('a year, gross', 'ao ano, bruto')}${r0 ? ` (${num(r0[1], 1)}% ${tx('in', 'em')} ${mesIso(r0[0])})` : ''}` : ''}</p>
      ${svgLinha(h, () => '', v => `R$ ${num(v, 2)}`, tx('Average rent per m² in São Paulo, monthly', 'Aluguel médio por m² em São Paulo, mês a mês'), marcas)}
      <p class="rg-nota">${esc(notaA)}</p>
    </details>`;
  }

  caixa.innerHTML = `<p class="regiao-olho">${tx('The area around the building', 'A região do condomínio')}</p>
    <h3 id="t-regiao">${esc(S.nome[L])}</h3>
    <p class="regiao-meta">${tx('Micro-area of the', 'Microrregião do boletim')} <a href="../${bol}/">${esc(tx(B.nome + ' bulletin', B.nome))}</a> · ${tx('ITBI records', 'guias de ITBI')} ${anoIni}–${mes(String(B.periodo[1]))}</p>
    ${liq}${val}${alu}
    <p class="rg-fonte">${tx('Sales and m²: São Paulo City ITBI records, the same figures as the bulletin; m² over the estimated private area.', 'Vendas e m²: guias de ITBI da Prefeitura de São Paulo, os mesmos números do boletim; m² pela área privativa estimada.')}${parcial ? ` *${fimAno}: ${parcial}.` : ''}${String(B.periodo[1]) !== D.periodo[1].replace('-', '') ? ' ' + tx(`The area's figures run to ${mes(String(B.periodo[1]))}; the building's sales, to ${mes(D.periodo[1].replace('-', ''))}.`, `Os números da região vão até ${mes(String(B.periodo[1]))}; as vendas do condomínio, até ${mes(D.periodo[1].replace('-', ''))}.`) : ''} ${tx('Rent: FipeZap Residential Rent Index (Fipe).', 'Aluguel: Índice FipeZap de Locação Residencial (Fipe).')}</p>`;
  caixa.hidden = false;
  /* o convite ocupa o lugar que sobra: embaixo das plantas, embaixo da região ou, com as duas do mesmo tamanho, na largura toda */
  const grade = caixa.parentNode, folga = grade.querySelector('.predio-plantas').offsetHeight - caixa.offsetHeight;
  grade.classList.toggle('convite-lado', folga > 380);
  grade.classList.toggle('convite-largo', folga > -260 && folga <= 380);
  const reg = document.getElementById('predio-regiao');   /* "Região: Chácara Santo Antônio (boletim Brooklin)" */
  if (reg && sub && B.subs[sub] && S.nome[L] !== B.nome) {
    const link = reg.nextElementSibling;
    reg.textContent = S.nome[L] + ' (';
    link.textContent = tx(`${nomeBoletim(bol)} bulletin`, `boletim ${nomeBoletim(bol)}`);
    link.after(')');
  }
}

/* ---------------------------------------------------------------- lançamentos perto (radar) */
const FASES = { 1: { pt: 'Fase 1 · alvará', en: 'Phase 1 · permit', cor: '#7086B8' }, 2: { pt: 'Lançamento', en: 'Launch', cor: '#C9843F' }, 3: { pt: 'Entrega', en: 'Handover', cor: '#A2516F' } };
/* área privativa de um lançamento ("144 a 284 m²", "30 a 40 m²"): o maior número; null se não houver */
/* tipologias do radar: anotação interna depois do travessão fica de fora; em inglês, traduz termo a termo e, se sobrar
   palavra que não conhece, mostra só a área */
const TIPO_EN = [[/\s*\(site oficial[^)]*\)/g, ''], [/dormit[óo]rio\(s\)|dormit[óo]rios?|quartos?|dorms?\b\.?/gi, 'bedrooms'], [/su[íi]tes?/gi, 'suites'], [/sem vagas?/gi, 'no parking'],
  [/vagas?/gi, 'parking spaces'], [/torres/gi, 'towers'], [/torre/gi, 'tower'], [/coberturas/gi, 'penthouses'], [/cobertura/gi, 'penthouse'], [/plantas/gi, 'floor plans'],
  [/casas/gi, 'houses'], [/banheiros/gi, 'bathrooms'], [/banheiro/gi, 'bathroom'], [/unidades/gi, 'units'], [/apartamentos|aptos/gi, 'apartments'], [/\binclui\b/gi, 'includes'],
  [/\bat[ée](?=\s)/gi, 'up to'], [/(\d+º?)\s+pav\b/gi, '$1 floors'], [/(\d) a (?=\d)/g, '$1 to '], [/ ou /g, ' or '], [/ e /g, ' and '], [/ com /g, ' with '], [/(\w) de (?=\d)/g, '$1 of '],
  [/(^|[^\d.,-])1 (bedroom|suite|parking space|tower|unit|bathroom)s/g, '$11 $2'], [/(\d) (?=bedrooms? \d)/g, '$1 ']];
const EN_OK = new Set('m bedroom bedrooms suite suites no parking space spaces tower towers penthouse penthouses floor floors plans houses bathroom bathrooms units apartments includes up to or and with of studio studios duplex garden gardens'.split(' '));
function tipologia(e) {
  const pt = String((e.projeto && e.projeto.tipologias) || '').split(' — ')[0].trim();
  if (PT || !pt) return pt;
  const en = TIPO_EN.reduce((t, [de, para]) => t.replace(de, para), pt).trim();
  if ((en.match(/[A-Za-zÀ-ÿ]+/g) || []).every(w => EN_OK.has(w.toLowerCase()))) return en;
  const a = String(e.projeto.area_privativa || '').replace(/(\d) a (?=\d)/g, '$1 to ');
  return /^[\d\s.,to–-]+m²$/.test(a) ? a : '';
}
const areaMaxLanc = e => { const t = (e.projeto && (e.projeto.area_privativa || e.projeto.tipologias)) || ''; const ns = [...String(t).matchAll(/(\d{2,4})(?=[^\d]*m²)|(\d{2,4})\s*(?:a|-|–)\s*(\d{2,4})\s*m²/g)].flatMap(m => m.slice(1).filter(Boolean).map(Number)); return ns.length ? Math.max(...ns) : null; };
async function lancamentosPerto(lat, lng, endereco, areaGuia) {
  const j = await pedirRadar();
  const caixa = document.getElementById('perto');
  if (!j || !caixa) return;
  /* porte parecido: a área privativa do lançamento chega a 60% da privativa estimada da planta mais vendida (área da guia ÷ 1,8) */
  const minimo = areaGuia ? areaGuia / 1.8 * .6 : 0;
  const perto = (j.empreendimentos || []).filter(e => e.status === 'aprovado' && e.lat && e.lng)
    .map(e => ({ e, d: distancia(lat, lng, e.lat, e.lng), a: areaMaxLanc(e) })).filter(x => x.d <= 1000 && x.a != null && x.a >= minimo).sort((a, b) => a.d - b.d).slice(0, 6);
  if (!perto.length) return;
  const radar = '../radar/';   /* em /en/predio/ vira /en/radar/ */
  /* o radar abre por bairro: sem ?bairro= ele leva ao mapa de boletins */
  const VISTA = { 'Morumbi': 'morumbi', 'Itaim Bibi': 'itaimbibi', 'Vila Nova Conceição': 'vilanovaconceicao', 'Pinheiros': 'pinheiros', 'Jardins': 'jardins', 'Alto de Pinheiros': 'altodepinheiros', 'Vila Leopoldina': 'vilaleopoldina', 'Campo Belo': 'campobelo', 'Alto da Boa Vista': 'altodaboavista', 'Vila Andrade': 'vilaandrade' };
  caixa.innerHTML = `<h3>${tx('New developments within 1\u00a0km, of a similar size', 'Lançamentos a até 1\u00a0km, de porte parecido')}</h3><p>${tx('From the new developments radar: units of a size close to the ones in this building, competing for the same buyer.', 'Do radar de lançamentos: unidades de tamanho próximo às deste condomínio, que disputam o mesmo comprador.')}</p>
    <ul>${perto.map(({ e, d }) => {
      const f = FASES[e.fase] || FASES[1], nome = e.titulo || e.endereco?.logradouro || '';
      const msg = tx(`Hi Andrea, I saw the new development ${nome} near ${endereco} on your site and would like to know more.`, `Olá, Andrea. Vi o lançamento ${nome}, perto da ${endereco}, no site e quero conhecer.`);
      return `<li style="--fase:${f.cor}"><a href="${radar}?bairro=${VISTA[e.bairro] || 'brooklin'}#${encodeURIComponent(e.id)}"><b>${esc(nome)}</b><small>${f[PT ? 'pt' : 'en']} · ${num(Math.round(d / 10) * 10)} m${tipologia(e) ? ' · ' + esc(tipologia(e)) : ''}</small></a><a class="perto-whats" data-medir="lancamento" href="https://wa.me/${WHATS}?text=${encodeURIComponent(msg)}">${tx('Ask about this project', 'Quero conhecer')}</a></li>`;
    }).join('')}</ul>`;
  caixa.hidden = false;
}

/* ---------------------------------------------------------------- aviso de venda nova */
const fa = document.getElementById('alerta-form');
const faltaAviso = (campoFalta, texto) => { marcarFalta(campoFalta, texto); campoFalta.focus(); };
fa.addEventListener('submit', async ev => {
  ev.preventDefault();
  const ret = document.getElementById('alerta-retorno');
  limparFaltas(fa);
  const contato = fa.contato.value.trim();
  const digitos = contato.replace(/\D/g, '');
  if (!(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contato) || digitos.length >= 10)) {
    faltaAviso(fa.contato, tx('Type a WhatsApp number with area code or an e-mail.', 'Digite um WhatsApp com DDD ou um e-mail.')); return;
  }
  if (!fa.consentimento.checked) { faltaAviso(fa.consentimento, tx('Tick the authorization box to receive the alerts.', 'Marque a autorização para receber os avisos.')); return; }
  const botao = fa.querySelector('button'); botao.disabled = true;
  try {
    const r = await fetch(URL_ALERTA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      predio: fa.predio.value, bairro: fa.bairro.value, contato, consentimento: true,
      idioma: PT ? 'pt' : 'en', site: fa.site.value, endereco: document.querySelector('[data-alerta-predio]').textContent,
    }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.erro || r.status);
    ret.className = 'alerta-retorno ok';
    ret.textContent = tx('Done. You will get a message whenever a new sale is recorded in this building.', 'Pronto. Você recebe uma mensagem sempre que houver venda nova registrada neste condomínio.');
    matomo('Estudo', 'Aviso de venda nova', nomeBoletim(fa.bairro.value));
    medir('Lead', { content_name: 'aviso-predio', content_category: fa.bairro.value });   /* sem nome nem contato */
    const predioAviso = fa.predio.value, bairroAviso = fa.bairro.value;
    fa.reset(); fa.predio.value = predioAviso; fa.bairro.value = bairroAviso;
  } catch (e) {
    ret.className = 'alerta-retorno erro';
    ret.innerHTML = tx(`It did not go through. Try again, or <a href="https://wa.me/${WHATS}">send me a WhatsApp</a>.`, `Não foi possível registrar. Tente de novo ou <a href="https://wa.me/${WHATS}">fale comigo pelo WhatsApp</a>.`);
  } finally { botao.disabled = false; }
});

/* ---------------------------------------------------------------- começo: ?q= no endereço */
let q0 = window.llQ0 || new URLSearchParams(location.search).get('q');
if (!q0 && window.llSemEnderecoNaUrl) {   /* recarregou a página com a busca fora da URL */
  try { if ((performance.getEntriesByType('navigation')[0] || {}).type === 'reload') q0 = sessionStorage.getItem('ll-predio-q'); } catch (e) {}
}
if (q0) { campo.value = q0; buscar(q0, false); }
pedirDados.catch(() => {});

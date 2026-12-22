/* Gera realestate/dados/predios-pinheiros.js (a cidade 3D do topo da home) a partir de realestate/dados/predios.json.
   Uso, na raiz do repositório:  node scripts/predios/gerar-predios-3d.mjs
   Rodar de novo quando predios.json ou o boletim de Pinheiros mudarem.
   Só copia e resume o que está no JSON: nenhuma venda, valor ou endereço é criado aqui.

   Saída: window.PREDIOS_INFO = {...} e window.PREDIOS = [[rua, numero, lat, lng, ano, vendas, m2, area, tipos, sub], ...]
     rua     nome da rua como a guia escreve, só com o tipo por extenso e as iniciais maiúsculas (mesma regra do site)
     numero  número do prédio
     lat,lng ponto do prédio no JSON (é o centro da quadra: prédios da mesma quadra têm o mesmo ponto)
     ano     ano de construção (0 quando o JSON não traz)
     vendas  quantas vendas o prédio tem no período, de todos os tipos, com as vendas em lote
     m2      mediana de valor × 1000 ÷ área da guia, em R$/m², sem as vendas em lote
             (se o prédio só tem vendas em lote, a mediana usa essas vendas)
     area    área da guia, em m², da planta com mais vendas
     tipos   letras dos tipos vendidos: a apartamento, f flat, c sala comercial
     sub     0 Pinheiros, 1 Vila Madalena (subárea do boletim) */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const aqui = dirname(fileURLToPath(import.meta.url));
const origem = resolve(aqui, '../../realestate/dados/predios.json');
const destino = resolve(aqui, '../../realestate/dados/predios-pinheiros.js');
const D = JSON.parse(readFileSync(origem, 'utf8'));

/* mesma regra de realestate/assets/js/predio.js (ruaBonita) */
const TIPOS_RUA = { R: 'Rua', AV: 'Av.', AL: 'Alameda', PC: 'Praça', PCA: 'Praça', TV: 'Travessa', LG: 'Largo', VL: 'Vila', EST: 'Estrada', VD: 'Viaduto', PQ: 'Parque', PSG: 'Passagem', PTE: 'Ponte', AC: 'Acesso', PSP: 'Passagem' };
const PONTO = new Set(['DR', 'DRA', 'PROF', 'PROFA', 'CEL', 'BR', 'STO', 'STA', 'S', 'GAL', 'GEN', 'COM', 'COMEN', 'ENG', 'PRES', 'PRSA', 'MIN', 'CAP', 'PDE', 'PE', 'DES', 'DESEM', 'BRIG', 'MAL', 'ALM', 'SEN', 'DEP', 'VER', 'MAJ', 'TEN', 'SGT', 'SARG', 'CONS', 'CON', 'JORN', 'MAEST', 'VISC', 'CDE', 'MQS', 'MARQ', 'GOV', 'COMTE', 'CMTE', 'JR', 'FCO', 'BAND', 'ARQ', 'IRM', 'FR', 'DQ', 'D', 'SRA', 'VIG', 'MONS', 'EMB']);
const EXTENSO = { S: 'São', STO: 'Santo', STA: 'Santa', SRA: 'Senhora', N: 'Nossa' };
const MIUDAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'D', 'DI', 'DEL', 'DU', 'LA', 'LE']);
function ruaBonita(rua) {
  return rua.split(' ').map((w, i) => {
    if (i === 0 && TIPOS_RUA[w]) return TIPOS_RUA[w];
    if (MIUDAS.has(w) && i > 0) return w.toLowerCase();
    if (EXTENSO[w]) return EXTENSO[w];
    if (PONTO.has(w)) return w.charAt(0) + w.slice(1).toLowerCase() + '.';
    if (/^[IVX]+$/.test(w) && w.length <= 4) return w;
    return w.charAt(0) + w.slice(1).toLowerCase();
  }).join(' ').replace(/\s+\./g, '.');
}
/* mesma regra da nota do boletim: área do IPTU de apartamentos e flats ÷ fator que cresce com a unidade
   (1,45 até 60 m², 1,80 em 120 m², 1,90 a partir de 200 m²); só unidades de 30 a 1.000 m² de IPTU */
const fator = a => a <= 60 ? 1.45 : a <= 120 ? 1.45 + (a - 60) / 60 * 0.35 : a < 200 ? 1.80 + (a - 120) / 80 * 0.10 : 1.90;
/* os prédios que o boletim publica em "Nos prédios com mais vendas" levam os números do próprio boletim */
const htmlBol = readFileSync(resolve(aqui, '../../realestate/pinheiros/index.html'), 'utf8');
const DB = JSON.parse(htmlBol.match(/<script id="D" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const doBol = new Map(DB.predios.map(b => [semAcento(b.end), b]));
const mediana = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const BOLETIM = 'pinheiros';               // chave do boletim de Pinheiros e Vila Madalena no JSON
const doBoletim = D.predios.filter(p => p[2] === BOLETIM);
let totalVendas = 0, soLote = 0, casados = 0;
const linhas = doBoletim.map(p => {
  const [iRua, numero, , lat, lng, ano, plantas, sub] = p;
  let vendas = 0, validas = [], todas = [], priv = [], tipos = new Set(), maior = [0, 0];
  for (const [area, vs] of plantas) {
    vendas += vs.length;
    if (vs.length > maior[1]) maior = [area, vs.length];
    for (const [, valor, tipo, lote] of vs) {
      tipos.add(tipo);
      const m2 = valor * 1000 / area;
      todas.push(m2);
      if (!lote) validas.push(m2);
      if (!lote && 'af'.includes(tipo) && area >= 30 && area <= 1000) priv.push(valor * 1000 / (area / fator(area)));
    }
  }
  if (!validas.length) soLote++;
  totalVendas += vendas;
  const end = ruaBonita(D.ruas[iRua]) + ', ' + numero, b = doBol.get(semAcento(end));
  if (b) { casados++; return [ruaBonita(D.ruas[iRua]), numero, lat, lng, ano || 0, b.n, b.m2, maior[0], [...tipos].sort().join(''), sub === 'madalena' ? 1 : 0, 'b']; }
  if (priv.length) return [ruaBonita(D.ruas[iRua]), numero, lat, lng, ano || 0, vendas, Math.round(mediana(priv)), maior[0], [...tipos].sort().join(''), sub === 'madalena' ? 1 : 0, 'p'];
  return [ruaBonita(D.ruas[iRua]), numero, lat, lng, ano || 0, vendas, Math.round(mediana(validas.length ? validas : todas)), maior[0], [...tipos].sort().join(''), sub === 'madalena' ? 1 : 0, 'i'];
});
linhas.sort((a, b) => b[5] - a[5] || a[0].localeCompare(b[0]) || a[1] - b[1]);

const info = { boletim: 'Pinheiros e Vila Madalena', periodo: D.periodo, atualizado: D.atualizado, fonte: D.fonte, predios: linhas.length, vendas: totalVendas };
const js = '/* Gerado por scripts/predios/gerar-predios-3d.mjs a partir de realestate/dados/predios.json (' + D.atualizado + ').\n'
  + '   Cada linha: [rua, numero, lat, lng, ano de construção, vendas, R$/m² mediano, área da planta mais vendida, tipos, subárea, base do m²: b números do boletim, p área privativa estimada pela regra do boletim, i área do IPTU (só salas comerciais)]. */\n'
  + 'window.PREDIOS_INFO=' + JSON.stringify(info) + ';\n'
  + 'window.PREDIOS=[\n' + linhas.map(l => JSON.stringify(l)).join(',\n') + '\n];\n';
writeFileSync(destino, js);
console.log(`${casados} de ${doBol.size} prédios do boletim casados; ${linhas.filter(l => l[10] === 'i').length} só pela área do IPTU`);
console.log(`${linhas.length} prédios, ${totalVendas} vendas, ${soLote} prédios só com venda em lote, ${(js.length / 1024).toFixed(1)} KB`);

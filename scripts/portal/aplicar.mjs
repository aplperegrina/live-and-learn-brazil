// Faixa do portal, rodapé comum e ajustes de acessibilidade nas páginas do site de imóveis (31/12/2026).
//
//   node scripts/portal/aplicar.mjs            aplica em todas as páginas da lista abaixo
//   node scripts/portal/aplicar.mjs --conferir não grava nada; sai com erro se alguma página estiver sem os blocos
//
// QUANDO RODAR
//   Depois de cada geração dos boletins (os 12 bairros, osasco/ e chacara/ vêm de um gerador de fora deste
//   repositório, que não conhece estes blocos) e antes de scripts/idiomas/gerar.mjs. O gerar.mjs já chama
//   este script sozinho no começo; rodar à mão só é preciso para chacara/ e osasco/, que não passam por ele,
//   ou para conferir. Pode rodar quantas vezes quiser: a segunda vez seguida não muda nada.
//
// O QUE FAZ, em cada página
//   1. Faixa do portal: primeira linha da página, logo depois do link "Pular para o conteúdo", entre
//      <!-- portal:faixa --> e <!-- /portal:faixa -->. Liga os três sites: portal, imóveis, curso.
//   2. Rodapé comum: uma linha depois do rodapé da página, entre <!-- portal:rodape --> e <!-- /portal:rodape -->,
//      com os links do portal, do curso e da privacidade e a assinatura com o CRECI.
//   3. CSS dos dois blocos em <style id="portal-css">, uma vez por página, antes de </head>. A largura e a
//      margem acompanham a coluna de cada tipo de página (--llb-largura, --llb-margem).
//   4. Tira as linhas "Business Portuguese / Destination Services" (nav.servicos e nav.servicos-fim).
//      Onde a página tem botão flutuante do WhatsApp, a linha do rodapé comum ganha espaço embaixo para o botão
//      não cobrir os links, e a folga antiga da página (créditos das fotos, rodapé do anúncio) é reduzida.
//   5. Acessibilidade dos boletins e de chacara/ (nomes dos gráficos e dos botões do mapa, contraste do texto
//      vermelho, foco visível): ver ACESSIBILIDADE mais abaixo.
//   6. Nos boletins, a formação da autora na redação aprovada em 31/12/2026 (ver AUTORA mais abaixo).
//
// PÁGINAS EM INGLÊS
//   As que o gerar.mjs monta (boletins, bairros, oportunidades, anúncio) recebem os blocos pela página em
//   português; os rótulos em inglês estão em scripts/idiomas/en/comum.json, grupo "portal". As que são
//   arquivos próprios (home, predio, about, contact, terms, privacidade) recebem os blocos aqui, já em inglês.
//
// O radar (realestate/radar/) fica de fora: é um mapa de tela inteira, também usado dentro dos boletins.
//
// Node 20, sem dependências.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFERIR = process.argv.includes('--conferir');
const SITE = 'https://realestate.liveandlearnbrazil.com';
const PORTAL = 'https://liveandlearnbrazil.com/';
const CURSO = 'https://communication.liveandlearnbrazil.com/';

// ------------------------------------------------------------------ textos (aprovados; não reescrever)
const TX = {
  pt: { sites: 'Sites da Live &amp; Learn Brazil', imoveis: 'Imóveis em São Paulo', curto: 'Imóveis', curso: 'Curso de português', priv: 'Privacidade', casa: SITE + '/', privUrl: SITE + '/privacidade/' },
  en: { sites: 'Live &amp; Learn Brazil sites', imoveis: 'São Paulo real estate', curto: 'Real estate', curso: 'Portuguese course', priv: 'Privacy', casa: SITE + '/en/', privUrl: SITE + '/en/privacidade/' },
};
const ASSINATURA = 'Andrea Longobardi · CRECI-SP 338018-F · São Paulo';

const faixa = l => `<!-- portal:faixa -->
<div class="llb-faixa">
  <div class="llb-faixa-cx">
    <nav aria-label="${TX[l].sites}">
      <a href="${PORTAL}">Live &amp; Learn Brazil</a>
      <a href="${TX[l].casa}" aria-current="true"><span class="llb-longo">${TX[l].imoveis}</span><span class="llb-curto">${TX[l].curto}</span></a>
      <a href="${CURSO}">${TX[l].curso}</a>
    </nav>
  </div>
</div>
<!-- /portal:faixa -->`;

const rodape = l => `<!-- portal:rodape -->
<div class="llb-rodape">
  <div class="llb-rodape-cx">
    <nav aria-label="Live &amp; Learn Brazil">
      <a href="${PORTAL}">Live &amp; Learn Brazil</a>
      <a href="${CURSO}">${TX[l].curso}</a>
      <a href="${TX[l].privUrl}">${TX[l].priv}</a>
    </nav>
    <p>${ASSINATURA}</p>
  </div>
</div>
<!-- /portal:rodape -->`;

// ------------------------------------------------------------------ CSS
// A primeira parte é a especificação da faixa, igual nos três sites. Não mexer aqui sem mexer nos outros.
const CSS_FAIXA = `.llb-faixa{background:#2F3849;color:#C3CAD6;font-family:'PT Sans Narrow','Arial Narrow',Arial,sans-serif;font-size:14px;font-weight:700;letter-spacing:.02em;line-height:1;position:relative;z-index:5}
.llb-faixa-cx{max-width:var(--llb-largura,1184px);margin:0 auto;padding:0 var(--llb-margem,24px);display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:44px;box-sizing:border-box}
.llb-faixa nav,.llb-faixa .llb-idiomas{display:flex;align-items:center;gap:28px}
.llb-faixa .llb-idiomas{gap:16px}
.llb-faixa a{color:#C3CAD6;text-decoration:none;display:inline-flex;align-items:center;min-height:44px;box-sizing:border-box;border-top:2px solid transparent;border-bottom:2px solid transparent;white-space:nowrap}
.llb-faixa a:hover{color:#F6F9FF;text-decoration:underline;text-underline-offset:4px}
.llb-faixa a[aria-current]{color:#F6F9FF;border-bottom-color:#D9B99C}
.llb-faixa a:focus-visible{outline:2px solid #D9B99C;outline-offset:2px}
.llb-faixa .llb-curto{display:none}
@media (max-width:640px){.llb-faixa-cx{padding:0 16px}.llb-faixa nav{gap:20px}.llb-faixa nav a[aria-current]{display:none}.llb-faixa .llb-longo{display:none}.llb-faixa .llb-curto{display:inline}}
@media print{.llb-faixa{display:none}}`;
// Rodapé comum: mesmo fundo e mesma letra da faixa; links sublinhados no foco e ao passar o mouse.
const CSS_RODAPE = `.llb-rodape{background:#2F3849;color:#C3CAD6;font-family:'PT Sans Narrow','Arial Narrow',Arial,sans-serif;font-size:14px;font-weight:700;letter-spacing:.02em;line-height:1.4;position:relative;text-align:left}
.llb-rodape-cx{max-width:var(--llb-largura,1184px);margin:0 auto;padding:6px var(--llb-margem,24px);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0 28px;box-sizing:border-box}
.llb-rodape nav{display:flex;flex-wrap:wrap;align-items:center;gap:0 28px}
.llb-rodape a{color:#C3CAD6;text-decoration:none;display:inline-flex;align-items:center;min-height:44px;white-space:nowrap}
.llb-rodape a:hover,.llb-rodape a:focus-visible{color:#F6F9FF;text-decoration:underline;text-underline-offset:4px}
.llb-rodape a:focus-visible{outline:2px solid #D9B99C;outline-offset:2px}
.llb-rodape p{margin:0;padding:6px 0;color:#C3CAD6;font:inherit;max-width:none}
@media (max-width:640px){.llb-rodape-cx{padding:6px var(--llb-margem-cel,16px) 10px}.llb-rodape nav{gap:0 20px}}
@media print{.llb-rodape{display:none}}`;

// ------------------------------------------------------------------ tipos de página
// largura/margem: a coluna do tipo. margemCel: a margem até 640px (a especificação usa 16px quando não há outra).
// fonte: endereço de PT Sans Narrow para as páginas que não a carregam; entra com outro nome de família
//        ("LLB Faixa") para não mudar a letra do resto da página.
// rodapeDepois: o rodapé da página; a linha comum entra logo depois dele (nos boletins, depois dos créditos das
//        fotos, que vêm em seguida ao rodapé), para ser a última linha da página.
// reserva: páginas com o botão flutuante do WhatsApp guardavam no fim um espaço para ele não cobrir o texto.
//        Com a linha comum depois, esse espaço passa para dentro dela (FLUTUANTE) e a regra da página encolhe.
const FONTE_SITE = '/assets/fonts/pt-sans-narrow-700.woff2';
const TIPOS = {
  // home, Seu condomínio, bairros, Sobre, Contato, Termos, Privacidade: styles.css já traz PT Sans Narrow e --margem
  pagina:  { largura: '1440px', margem: 'var(--margem)', margemCel: 'var(--margem)', rodapeDepois: /<footer class="footer">[\s\S]*?<\/footer>/ },
  boletim: { largura: '1200px', margem: '18px', margemCel: '18px', fonte: FONTE_SITE, rodapeDepois: /<footer class="wrap foot" id="foot"><\/footer>(?:\s*<details class="wrap creditos4">[\s\S]*?<\/details>)?/, a11y: 'boletim', reserva: 'details.creditos4{padding-bottom:20px}' },
  vitrine: { largura: '1200px', margem: '18px', margemCel: '18px', fonte: FONTE_SITE, rodapeDepois: /<footer class="wrap foot">[\s\S]*?<\/footer>/ },
  anuncio: { largura: '1180px', margem: '20px', margemCel: '20px', fonte: FONTE_SITE, rodapeDepois: /<footer class="wrap rodape">[\s\S]*?<\/footer>/, reserva: 'footer.rodape{padding-bottom:22px}' },
  guia:    { largura: '1080px', margem: '20px', margemCel: '20px', fonte: FONTE_SITE, rodapeDepois: /<footer class="pe">[\s\S]*?<\/footer>/ },
  // vitrines de um empreendimento (fora da busca): sem rodapé próprio, a linha comum fecha a página
  vitrine2: { largura: '1240px', margem: '22px', margemCel: '22px', fonte: FONTE_SITE, rodapeDepois: /<\/main>/ },
  chacara: { largura: '1180px', margem: '16px', margemCel: '16px', fonte: '/fonts/pt-sans-narrow-700.woff2', rodapeDepois: /<footer class="wrap foot">[\s\S]*?<\/footer>/, a11y: 'chacara' },
};

// Botão flutuante do WhatsApp (a.wa-float nos boletins e nas oportunidades, a.wa nos anúncios): fica fixo no canto
// de baixo e, no fim da página, cobriria a assinatura e o link de privacidade da linha comum. A linha ganha por
// baixo a altura do botão (56px + 16px de afastamento) e o botão passa a pousar nesse espaço.
const TEM_FLUTUANTE = /class="wa-float"|<a class="wa"[ >]/;
const FLUTUANTE = '.llb-rodape{padding-bottom:calc(76px + env(safe-area-inset-bottom,0px))}';

const REG = JSON.parse(fs.readFileSync(path.join(RAIZ, 'scripts', 'idiomas', 'paginas.json'), 'utf8'));
const boletins = REG.paginas.filter(p => p.tipo === 'boletim').map(p => [`realestate/${p.caminho}index.html`, 'boletim', 'pt']);
const duas = (caminho, tipo) => [[`realestate/${caminho}index.html`, tipo, 'pt'], [`realestate/en/${caminho}index.html`, tipo, 'en']];
const ALVOS = [
  ...duas('', 'pagina'), ...duas('predio/', 'pagina'), ...duas('about/', 'pagina'), ...duas('contact/', 'pagina'),
  ...duas('terms/', 'pagina'), ...duas('privacidade/', 'pagina'),
  ['realestate/bairros/index.html', 'pagina', 'pt'],
  ['realestate/404.html', 'pagina', 'pt'],   // página de erro, nas duas línguas numa só
  ...boletins,
  ['realestate/osasco/index.html', 'boletim', 'pt'],
  ['realestate/oportunidades/index.html', 'vitrine', 'pt'],
  ['realestate/vitrine/casas-de-vila-brooklin/index.html', 'vitrine', 'pt'],
  ['realestate/oportunidades/vila-nova-conceicao-330m2/index.html', 'anuncio', 'pt'],
  ['realestate/vitrine/clube-paulistano/index.html', 'anuncio', 'pt'],
  ['realestate/vitrine/eden-west/index.html', 'vitrine2', 'pt'],
  ['realestate/vitrine/legacy-campo-belo/index.html', 'vitrine2', 'pt'],
  ['realestate/guia-vilas-brooklin/index.html', 'guia', 'pt'],
  ['chacara/index.html', 'chacara', 'pt'],
];

// ------------------------------------------------------------------ acessibilidade (boletins e chacara/)
// Só o que se resolve por cima do que o gerador entrega, sem redesenhar: CSS depois do CSS da página e
// atributos em elementos que já existem. Cada troca é [de, para]; se "de" não existir e "para" também não,
// a página mudou no gerador: o script avisa e segue.
const A11Y = {
  boletim: {
    css: `/* contraste do texto vermelho e dourado sobre fundo claro (4,5:1); pontos e preenchimentos ficam como estão */
.cm-g h3,.cm-pen,.ast{color:var(--redtx,#B8432F)}
/* guia do bairro: o texto na cor da categoria usa um tom mais escuro; a barra e os pontos seguem com a cor original */
[style*="--c-padaria"]{--cct:var(--redtx,#B8432F)}[style*="--c-cultura"]{--cct:#8A6A10}[style*="--c-marco"]{--cct:#2F6FA8}[style*="--c-evento"]{--cct:#7A6532}
.gcat .n,.lcard .cat{color:var(--cct,var(--cc))}
/* foco visível no campo do palpite, na régua e nas notas */
.cm-in:focus-within{box-shadow:0 0 0 2px #3B5580}
.cm-range:focus-visible{outline:3px solid #3B5580;outline-offset:4px}
.ast{padding:6px 8px;margin:-6px -8px}`,
    trocas: [
      ['<svg id="c1" viewBox="0 0 600 300" role="img">', '<svg id="c1" viewBox="0 0 600 300" role="img" aria-labelledby="c1-h c1-s">'],
      ['<svg id="c2" viewBox="0 0 600 300" role="img">', '<svg id="c2" viewBox="0 0 600 300" role="img" aria-labelledby="c2-h c2-s">'],
      ['<svg id="c3" viewBox="0 0 600 300" role="img">', '<svg id="c3" viewBox="0 0 600 300" role="img" aria-labelledby="c3-h c3-s">'],
      ['<svg id="c4" viewBox="0 0 600 380" role="img">', '<svg id="c4" viewBox="0 0 600 380" role="img" aria-labelledby="c4-h c4-s">'],
      // botões do mapa com nome (em inglês: scripts/idiomas/en/comum.json, grupo "boletins")
      ['id="zin" aria-label="+"', 'id="zin" aria-label="Aproximar o mapa"'],
      ['id="zout" aria-label="−"', 'id="zout" aria-label="Afastar o mapa"'],
      ['id="zreset" aria-label="reset"', 'id="zreset" aria-label="Voltar ao enquadramento inicial"'],
      // a tabela do relatório rola no celular: alcançável pelo teclado, com o nome do título da seção
      ['<div class="tablewrap rise"><table class="mov" id="mov">', '<div class="tablewrap rise" tabindex="0" role="region" aria-labelledby="t-r-h"><table class="mov" id="mov">'],
    ],
    // cabeçalhos da tabela do relatório (montada por script): cada <th> diz que é de coluna
    regex: [[/(\$\('mov'\)\.innerHTML = `<thead><tr>)(.*?)(<\/tr><\/thead>)/g, (_, a, meio, z) => a + meio.replace(/<th>/g, '<th scope="col">') + z]],
  },
  // chacara/: borda dos campos com 3:1 e texto de exemplo com 4,5:1 (no tema escuro, a cor de apoio da própria página).
  // O link "#lugares" fica como está: é a rota que abre a página de lugares (location.hash === '#lugares').
  chacara: {
    css: `.field input{border-color:#7F8898}
.field input::placeholder{color:#6B6B6B;opacity:1}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .field input::placeholder{color:var(--muted)}}
:root[data-theme="dark"] .field input::placeholder{color:var(--muted)}`,
    trocas: [],
  },
};

// ------------------------------------------------------------------ texto sobre a autora (boletins)
// O gerador dos boletins ainda escreve a formação antiga. Redação aprovada em 31/12/2026: doutorado em História
// Econômica, em cotutela entre a USP e a Universidade de Bolonha. Vale para a caixa da autora, a pergunta
// "Quem é Andrea Longobardi?" e a descrição no JSON-LD, nos dois idiomas que a página em português traz.
// As outras páginas tiram o texto de scripts/seo-boletins.json e de scripts/idiomas/en/comum.json.
// A redação antiga está partida em dois pedaços de propósito: assim a busca por ela no repositório volta vazia
// e qualquer resultado novo é uma página que ficou para trás.
const AUTORA = [
  ['É doutora em Educação e ' + 'História pela USP e pela Università di Bologna, com dupla ' + 'titulação, e tem formação técnica',
   'É doutora em História Econômica, em cotutela entre a USP e a Università di Bologna, com tese que também trata de educação, e tem formação técnica'],
  ['She holds a joint ' + 'PhD in Education and ' + 'History from the University of São Paulo and the University of Bologna, and technical training',
   'She holds a PhD in Economic History, jointly supervised by the University of São Paulo and the University of Bologna, with a thesis that also deals with education, and technical training'],
  ['She holds a joint ' + 'PhD from the University of São Paulo and the University of Bologna, with technical training',
   'She holds a PhD in Economic History, jointly supervised by the University of São Paulo and the University of Bologna, with technical training'],
  // resposta curta de "Quem é Andrea Longobardi?" em português, que citava as universidades sem a área
  ['Doutora pela USP e pela Università di Bologna, com formação técnica',
   'Doutora em História Econômica pela USP e pela Università di Bologna, com formação técnica'],
];
const FORMACAO_ANTIGA = new RegExp(['Educação e ' + 'História', 'Education and ' + 'History', 'joint ' + 'PhD', 'dupla ' + 'titulação'].join('|'));

// ------------------------------------------------------------------ passos
const avisos = [];
function css(tipo, pagina) {
  const t = TIPOS[tipo];
  const partes = [CSS_FAIXA, CSS_RODAPE,
    `.llb-faixa,.llb-rodape{--llb-largura:${t.largura};--llb-margem:${t.margem};--llb-margem-cel:${t.margemCel}}`,
    `@media (max-width:640px){.llb-faixa-cx{padding:0 var(--llb-margem-cel,16px)}}`];
  if (t.fonte) partes.push(`@font-face{font-family:'LLB Faixa';font-style:normal;font-weight:700;font-display:swap;src:url(${t.fonte}) format('woff2')}`,
    `.llb-faixa,.llb-rodape{font-family:'PT Sans Narrow','LLB Faixa','Arial Narrow',Arial,sans-serif}`);
  if (TEM_FLUTUANTE.test(pagina)) partes.push('/* espaço do botão flutuante do WhatsApp, dentro da linha comum */', FLUTUANTE, ...(t.reserva ? [t.reserva] : []));
  if (t.a11y && A11Y[t.a11y].css) partes.push(A11Y[t.a11y].css);
  return `<style id="portal-css">\n${partes.join('\n')}\n</style>`;
}

function aplicar(s, tipo, lang, rel) {
  const t = TIPOS[tipo], nl = s.includes('\r\n') ? '\r\n' : '\n';
  const fim = x => x.replace(/\n/g, nl);
  // 4. linhas de serviços (antes dos blocos, para não deixar linhas em branco a mais)
  s = s.replace(/[ \t]*<!-- =+ SERVIÇOS DA CASA[\s\S]*?-->\r?\n(?=[ \t]*<nav class="servicos-fim")/, '');
  s = s.replace(/[ \t]*<nav class="servicos(?:-fim)?" [^>]*>[\s\S]*?<\/nav>\r?\n(?:[ \t]*\r?\n)?/g, '');
  // 3. CSS
  // (se o bloco já existe, troca no lugar: o gerar.mjs também põe um <style> antes de </head>, e tirar e pôr
  //  de novo faria os dois trocarem de ordem a cada rodada)
  if (/<style id="portal-css">[\s\S]*?<\/style>/.test(s)) s = s.replace(/<style id="portal-css">[\s\S]*?<\/style>/, () => fim(css(tipo, s)));
  else if (s.includes('</head>')) s = s.replace('</head>', () => fim(css(tipo, s)) + nl + '</head>');
  else throw new Error(`${rel}: sem </head>`);
  // 1. faixa
  s = s.replace(/[ \t]*<!-- portal:faixa -->[\s\S]*?<!-- \/portal:faixa -->\r?\n?/, '');
  const m = s.match(/<body[^>]*>(\s*<div class="page[^"]*">)?(\s*<a class="pular"[^>]*>[\s\S]*?<\/a>)?/);
  if (!m) throw new Error(`${rel}: sem <body>`);
  const recuo = m[1] ? '  ' : '';
  const ponto = m.index + m[0].length;
  s = s.slice(0, ponto) + nl + fim(faixa(lang).replace(/^/gm, recuo)) + s.slice(ponto).replace(/^(?![\r\n])/, nl);
  // 2. rodapé comum
  s = s.replace(/[ \t]*<!-- portal:rodape -->[\s\S]*?<!-- \/portal:rodape -->\r?\n?/, '');
  const r = s.match(t.rodapeDepois);
  if (!r) throw new Error(`${rel}: não achei o rodapé da página (${t.rodapeDepois})`);
  const pr = r.index + r[0].length;
  s = s.slice(0, pr) + nl + fim(rodape(lang).replace(/^/gm, recuo)) + s.slice(pr).replace(/^(?![\r\n])/, nl);
  // 5. acessibilidade
  for (const [de, para] of (t.a11y ? A11Y[t.a11y].trocas : [])) {
    if (s.includes(para)) continue;
    if (!s.includes(de)) { avisos.push(`${rel}: não achei ${de.slice(0, 70)}`); continue; }
    s = s.split(de).join(para);
  }
  for (const [re, por] of (t.a11y && A11Y[t.a11y].regex) || []) s = s.replace(re, por);
  // 6. texto sobre a autora
  if (tipo === 'boletim') {
    for (const [de, para] of AUTORA) s = s.split(de).join(para);
    if (FORMACAO_ANTIGA.test(s)) avisos.push(`${rel}: ainda traz a formação antiga da autora, com outra redação`);
  }
  return s;
}

let mudou = 0, faltam = 0;
for (const [rel, tipo, lang] of ALVOS) {
  const f = path.join(RAIZ, rel);
  if (!fs.existsSync(f)) { avisos.push(`${rel}: arquivo não existe`); continue; }
  const antes = fs.readFileSync(f, 'utf8');
  const depois = aplicar(antes, tipo, lang, rel);
  if (aplicar(depois, tipo, lang, rel) !== depois) throw new Error(`${rel}: a segunda passada mudou a página (o script deixou de ser idempotente)`);
  if (depois === antes) continue;
  if (CONFERIR) { faltam++; console.log(`falta aplicar: ${rel}`); continue; }
  fs.writeFileSync(f, depois);
  mudou++; console.log(`aplicado: ${rel}`);
}
for (const a of avisos) console.log(`::warning::${a}`);
if (CONFERIR) { console.log(faltam ? `${faltam} página(s) sem os blocos do portal` : `portal: ${ALVOS.length} páginas conferidas, nada a aplicar`); process.exit(faltam ? 1 : 0); }
console.log(`portal: ${ALVOS.length} páginas, ${mudou} alterada(s)`);

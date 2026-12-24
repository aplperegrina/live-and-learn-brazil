/* ==========================================================================
   Leitura gratuita do imóvel (22/12/2026)

   Formulário da página "Seu condomínio" (#leitura): foto do IPTU, foto da
   matrícula, observações em texto ou áudio, nome e e-mail. São 5 vagas por
   semana, contadas no servidor (api/leitura.php); com a semana cheia, a página
   mostra a data da próxima segunda-feira no lugar do formulário.

   As fotos são reduzidas no navegador antes de sair (menos espera no celular;
   a posição gravada pela câmera na foto não segue junto). Textos em tx(), idioma.js.
   ========================================================================== */

import { PT, tx } from './idioma.js?v=20261220a';

export const URL_LEITURA = new URL('../../api/leitura.php', import.meta.url);
const WHATS = '5511954395027';
const LIMITE = 16 * 1048576;      /* o mesmo de api/leitura.php */
const MAX_AUDIO = 300;            /* segundos */
const medir = (ev, d) => { try { if (window.llMedir) window.llMedir(ev, d); } catch (e) {} };
const matomo = (...ev) => { try { (window._paq = window._paq || []).push(['trackEvent', ...ev]); } catch (e) {} };

const sec = document.getElementById('leitura');
const f = document.getElementById('leitura-form');
const ret = document.getElementById('leitura-retorno');
const cheia = document.getElementById('leitura-cheia');

/* ---------------------------------------------------------------- vagas da semana */
let vagas = null;
const segunda = () => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
/** Escreve quantas vagas restam junto de cada botão (os botões do resultado nascem depois; predio.js chama de novo). */
export function pintarVagas() {
  if (!vagas) return;
  const r = vagas.restam;
  document.querySelectorAll('[data-vagas]').forEach(e => {
    e.textContent = r > 0 ? tx(` · ${r} left this week`, ` · ${r === 1 ? 'resta 1' : `restam ${r}`} nesta semana`)
      : tx(' · this week is full', ' · semana completa');
  });
}
function receberVagas(j) {
  vagas = { restam: j.restam, volta: /^\d\d\/\d\d$/.test(j.volta || '') ? j.volta : segunda() };
  const dia = PT ? vagas.volta : (([d, m]) => `${+d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]}`)(vagas.volta.split('/'));
  const acabou = vagas.restam <= 0;
  if (!sec.classList.contains('leitura--enviada')) { f.hidden = acabou; cheia.hidden = !acabou; }
  cheia.textContent = tx(`This week's 5 slots have been filled. Next week I open 5 more. Come back from Monday, ${dia}, and send your request: within 24 hours you get the reading by e-mail.`,
    `As 5 vagas desta semana já foram preenchidas. Na semana que vem abro mais 5. Volte a partir de segunda-feira, ${dia}, e faça a sua solicitação: em 24 horas você recebe a leitura por e-mail.`);
  pintarVagas();
}
fetch(URL_LEITURA, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (j && j.ok) receberVagas(j); }).catch(() => {});

/** O condomínio que a pessoa pesquisou segue com o pedido. */
export function contextoLeitura({ endereco }) { if (endereco != null) f.endereco.value = endereco; }
/** O formulário começa fechado: aparece depois de um resultado ou quando a pessoa pede (24/12/2026). */
export function abrirLeitura() { sec.hidden = false; }

/* ---------------------------------------------------------------- arquivos */
const tamanho = b => (b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', PT ? ',' : '.') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
function mostrarArquivo(input) {
  const cx = input.closest('.leitura-arq'), a = input.files[0], nome = cx.querySelector('.leitura-arq-nome');
  cx.classList.toggle('leitura-arq--ok', !!a);
  cx.classList.remove('leitura-arq--erro');
  nome.textContent = a ? `${a.name} · ${tamanho(a.size)}` : nome.dataset.vazio;
  const velha = cx.querySelector('img'); if (velha) { URL.revokeObjectURL(velha.src); velha.remove(); }
  if (a && /^image\//.test(a.type)) {
    const i = new Image(); i.alt = ''; i.src = URL.createObjectURL(a); i.onerror = () => i.remove(); cx.prepend(i);
  }
}
for (const n of ['iptu', 'matricula']) f[n].addEventListener('change', () => mostrarArquivo(f[n]));

/** Foto grande vira JPEG de até 2.400 px, legível e leve. PDF e formato que o navegador não abre seguem como estão. */
async function reduzir(a) {
  if (!/^image\//.test(a.type) || (a.size < 700 * 1024 && a.type === 'image/jpeg')) return a;
  try {
    const bmp = await createImageBitmap(a, { imageOrientation: 'from-image' });
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .86));
    return b && b.size < a.size ? new File([b], 'foto.jpg', { type: 'image/jpeg' }) : a;
  } catch (e) { return a; }
}

/* ---------------------------------------------------------------- áudio: gravar aqui ou enviar um arquivo */
const gravar = document.getElementById('leitura-gravar'), ouvir = document.getElementById('leitura-ouvir'), somArq = f.audioArquivo;
const rotGravar = gravar.querySelector('span');
let som = null, gravador = null, relogio = 0;
function guardarSom(b) {
  som = b;
  ouvir.replaceChildren();
  ouvir.hidden = !b;
  if (!b) return;
  const p = document.createElement('audio'); p.controls = true; p.src = URL.createObjectURL(b);
  const x = document.createElement('button'); x.type = 'button'; x.className = 'leitura-apagar'; x.textContent = tx('Delete audio', 'Apagar áudio');
  x.addEventListener('click', () => { URL.revokeObjectURL(p.src); somArq.value = ''; guardarSom(null); gravar.focus(); });
  ouvir.append(p, x);
}
function parar() { if (gravador && gravador.state !== 'inactive') gravador.stop(); }
if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) gravar.hidden = true;
gravar.addEventListener('click', async () => {
  if (gravador) return parar();
  dizer('');
  let fluxo;
  gravar.disabled = true;
  try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { return dizer(tx('The microphone was not allowed. You can send an audio file or write below.', 'O microfone não foi liberado. Você pode enviar um arquivo de áudio ou escrever.'), 'erro'); }
  finally { gravar.disabled = false; }
  const tipo = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t));
  const partes = [];
  gravador = new MediaRecorder(fluxo, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 64000 });
  gravador.ondataavailable = ev => { if (ev.data.size) partes.push(ev.data); };
  gravador.onstop = () => {
    clearInterval(relogio); fluxo.getTracks().forEach(t => t.stop());
    const t = (gravador.mimeType || tipo || 'audio/webm').split(';')[0];
    gravador = null; gravar.classList.remove('gravando'); rotGravar.textContent = tx('Record again', 'Gravar de novo');
    if (partes.length) { somArq.value = ''; guardarSom(new Blob(partes, { type: t })); }
  };
  gravador.start();
  const t0 = Date.now();
  const bate = () => { const s = Math.floor((Date.now() - t0) / 1000); rotGravar.textContent = `${tx('Stop', 'Parar')} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= MAX_AUDIO) parar(); };
  gravar.classList.add('gravando'); bate(); relogio = setInterval(bate, 500);
});
somArq.addEventListener('change', () => { if (somArq.files[0]) { parar(); guardarSom(somArq.files[0]); } });

/* ---------------------------------------------------------------- envio */
function dizer(t, tipo) { ret.className = 'alerta-retorno' + (tipo ? ' ' + tipo : ''); ret.textContent = t; }
const ERROS = {
  iptu: tx('Add the photo or PDF of the IPTU cover page.', 'Falta a foto ou o PDF da folha de rosto do IPTU.'),
  matricula: tx('Add the photo or PDF of the first page of the matrícula.', 'Falta a foto ou o PDF da folha de rosto da matrícula.'),
  nome: tx('Type your name.', 'Escreva o seu nome.'),
  email: tx('Type the e-mail address that should receive the reading.', 'Escreva o e-mail que vai receber a leitura.'),
  consentimento: tx('Tick the authorization box so I can use the documents for the reading.', 'Marque a autorização para eu usar os documentos na leitura.'),
  tamanho: tx('One of the files is over 16 MB. Send a smaller photo or PDF.', 'Um dos arquivos passa de 16 MB. Envie uma foto ou um PDF menor.'),
  formato: tx('One of the files is in a format I cannot open. Send a photo (JPG, PNG) or a PDF; for audio, MP3, M4A or OGG.', 'Um dos arquivos veio em um formato que não abre. Envie foto (JPG, PNG) ou PDF; para o áudio, MP3, M4A ou OGG.'),
  limite: tx('You have already sent requests this week.', 'Já recebi pedidos seus nesta semana.'),
};
const aviso = Object.assign(document.createElement('p'), { id: 'leitura-falta', className: 'alerta-retorno erro leitura-falta' }); aviso.setAttribute('role', 'alert');
function faltou(campo) {
  /* a mensagem fica logo abaixo do campo que falta, à vista */
  const e = f[campo], cx = e.closest('.leitura-arq'); if (cx) cx.classList.add('leitura-arq--erro');
  aviso.textContent = ERROS[campo]; e.closest('label').after(aviso);
  e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', aviso.id);
  e.focus({ preventScroll: true }); (cx || e).scrollIntoView({ block: 'center' });
}
f.addEventListener('submit', async ev => {
  ev.preventDefault();
  aviso.remove(); dizer('');
  f.querySelectorAll('[aria-invalid]').forEach(e => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); });
  if (!f.nome.value.trim()) return faltou('nome');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) return faltou('email');
  for (const n of ['iptu', 'matricula']) if (!f[n].files[0]) return faltou(n);
  if (!f.consentimento.checked) return faltou('consentimento');
  if (gravador) { const g = gravador; await new Promise(r => { g.addEventListener('stop', () => setTimeout(r)); g.stop(); }); }
  const botao = f.querySelector('.alerta-botao'); botao.disabled = true;
  dizer(tx('Sending the documents. Keep this page open.', 'Enviando os documentos. Não feche a página.'));
  try {
    const d = new FormData();
    d.append('tipo', 'leitura');
    const [iptu, matricula] = await Promise.all([reduzir(f.iptu.files[0]), reduzir(f.matricula.files[0])]);
    if ([iptu, matricula, som].some(a => a && a.size > LIMITE)) { dizer(ERROS.tamanho, 'erro'); return; }
    d.append('iptu', iptu); d.append('matricula', matricula);
    if (som) d.append('audio', som, som.name || 'audio');
    for (const n of ['obs', 'nome', 'email', 'whatsapp', 'endereco', 'papel', 'site']) d.append(n, f[n].value.trim());
    d.append('consentimento', '1'); d.append('idioma', PT ? 'pt' : 'en');
    const r = await fetch(URL_LEITURA, { method: 'POST', body: d });
    const j = await r.json().catch(() => ({}));
    if (j.erro === 'cheia') { dizer(''); receberVagas(j); sec.scrollIntoView({ block: 'start' }); return; }
    if (!r.ok || !j.ok) { if (ERROS[j.erro]) { dizer(ERROS[j.erro], 'erro'); return; } throw new Error(j.erro || r.status); }
    sec.classList.add('leitura--enviada');
    f.reset(); guardarSom(null); f.hidden = true;
    const ok = document.getElementById('leitura-ok'); ok.hidden = false; ok.focus({ preventScroll: true });
    sec.scrollIntoView({ block: 'start' });
    if (j.restam != null) receberVagas(j);
    medir('Lead', { content_name: 'leitura-gratuita' });        /* sem nome, contato, endereço nem documento */
    matomo('Estudo', 'Leitura gratuita enviada', PT ? 'pt' : 'en');
  } catch (e) {
    ret.className = 'alerta-retorno erro';
    ret.innerHTML = tx(`It did not go through. Try again, or <a href="https://wa.me/${WHATS}">send me a WhatsApp</a>.`, `Não foi possível enviar. Tente de novo ou <a href="https://wa.me/${WHATS}">fale comigo pelo WhatsApp</a>.`);
  } finally { botao.disabled = false; }
});

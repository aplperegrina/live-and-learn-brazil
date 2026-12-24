/* ==========================================================================
   Leitura gratuita do imóvel (22/12/2026)

   Formulário da página "Seu condomínio" (#leitura): nome, e-mail, endereço
   completo, área (se a pessoa souber), conservação e reformas, em texto ou áudio.
   Desde 24/12/2026 não pede mais IPTU nem matrícula. São 5 vagas por
   semana, contadas no servidor (api/leitura.php); com a semana cheia, a página
   mostra a data da próxima segunda-feira no lugar do formulário.

   Textos em tx(), idioma.js.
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
    /* o saldo só aparece quando está acabando */
    e.textContent = r > 3 ? '' : r > 0 ? tx(` · ${r} left this week`, ` · ${r === 1 ? 'resta 1' : `restam ${r}`} nesta semana`)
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

let posto = '';
/** O condomínio que a pessoa pesquisou já vem escrito no endereço. */
export function contextoLeitura({ endereco }) {
  /* não apaga o que a pessoa escreveu: só troca o endereço que a própria página tinha posto */
  if (endereco != null && (!f.endereco.value.trim() || f.endereco.value === posto)) f.endereco.value = posto = endereco;
}
/** O formulário começa fechado: aparece depois de um resultado ou quando a pessoa pede (24/12/2026). */
export function abrirLeitura() { sec.hidden = false; }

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
  nome: tx('Type your name.', 'Escreva o seu nome.'),
  email: tx('Type the e-mail address that should receive the reading.', 'Escreva o e-mail que vai receber a leitura.'),
  endereco: tx('Type the street and the number.', 'Escreva a rua e o número.'),
  consentimento: tx('Tick the authorization box so I can prepare the reading.', 'Marque a autorização para eu fazer a leitura.'),
  tamanho: tx('The audio is over 16 MB. Send a shorter one or write.', 'O áudio passa de 16 MB. Envie um mais curto ou escreva.'),
  formato: tx('I cannot open this audio format. Send MP3, M4A or OGG, or write.', 'Este formato de áudio não abre. Envie MP3, M4A ou OGG, ou escreva.'),
  limite: tx('You have already sent requests this week.', 'Já recebi pedidos seus nesta semana.'),
};
/** Mensagem logo abaixo do campo que falta, ligada a ele para quem usa leitor de tela. */
export function marcarFalta(e, texto) {
  const p = document.createElement('p'); p.id = `falta-${e.form.id}-${e.name}`; p.className = 'campo-falta'; p.textContent = texto; p.setAttribute('role', 'alert');
  e.closest('label').after(p);
  e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', p.id);
}
export function limparFaltas(form) {
  form.querySelectorAll('.campo-falta').forEach(p => p.remove());
  form.querySelectorAll('[aria-invalid]').forEach(e => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); });
}
f.addEventListener('submit', async ev => {
  ev.preventDefault();
  limparFaltas(f); dizer('');
  const faltam = [!f.nome.value.trim() && 'nome', !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim()) && 'email',
    !/[a-zà-ú]{3}.*\d/i.test(f.endereco.value) && 'endereco', !f.consentimento.checked && 'consentimento'].filter(Boolean);
  if (faltam.length) {
    faltam.forEach(n => marcarFalta(f[n], ERROS[n]));
    f[faltam[0]].focus({ preventScroll: true }); f[faltam[0]].scrollIntoView({ block: 'center' });
    return;
  }
  if (gravador) { const g = gravador; await new Promise(r => { g.addEventListener('stop', () => setTimeout(r)); g.stop(); }); }
  const botao = f.querySelector('.alerta-botao'); botao.disabled = true;
  dizer(tx('Sending. Keep this page open.', 'Enviando. Não feche a página.'));
  try {
    const d = new FormData();
    d.append('tipo', 'leitura');
    if (som && som.size > LIMITE) { dizer(ERROS.tamanho, 'erro'); return; }
    if (som) d.append('audio', som, som.name || 'audio');
    for (const n of ['obs', 'nome', 'email', 'whatsapp', 'endereco', 'unidade', 'area', 'ano', 'papel', 'site']) d.append(n, f[n].value.trim());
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
    medir('Lead', { content_name: 'leitura-gratuita' });        /* sem nome, contato nem endereço */
    matomo('Estudo', 'Leitura gratuita enviada', PT ? 'pt' : 'en');
  } catch (e) {
    ret.className = 'alerta-retorno erro';
    ret.innerHTML = tx(`It did not go through. Try again, or <a href="https://wa.me/${WHATS}">send me a WhatsApp</a>.`, `Não foi possível enviar. Tente de novo ou <a href="https://wa.me/${WHATS}">fale comigo pelo WhatsApp</a>.`);
  } finally { botao.disabled = false; }
});

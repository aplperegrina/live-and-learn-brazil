/* ==========================================================================
   Dica flutuante dos gráficos que se leem ponto a ponto (blocos de aluguel e
   os dois mapas). Uma caixa só para a página, criada no primeiro uso.
   É ajuda para quem usa o ponteiro ou o toque; leitor de tela tem a tabela
   escondida de cada quadro.
   ========================================================================== */

let caixa;

function criar() {
  caixa = document.createElement('div');
  caixa.className = 'dica';
  caixa.hidden = true;
  caixa.setAttribute('aria-hidden', 'true');
  document.body.appendChild(caixa);
  addEventListener('scroll', esconderDica, { passive: true });
  /* toque ou clique em qualquer lugar fecha a dica; o elemento tocado, se tiver dica, reabre em seguida */
  addEventListener('pointerdown', esconderDica, { capture: true, passive: true });
}

/**
 * Liga a dica a um elemento. Com mouse, acompanha o ponteiro e some ao sair; com toque, abre
 * no ponto tocado e fica até rolar a página ou tocar fora (no toque, "sair" acontece ao
 * levantar o dedo, e a dica piscaria). `comFoco`: abre também pelo teclado.
 */
export function ligarDica(el, html, comFoco = false) {
  const apontar = ev => mostrarDica(html, ev.clientX, ev.clientY);
  el.addEventListener('pointermove', apontar);
  el.addEventListener('pointerdown', apontar);
  el.addEventListener('pointerleave', ev => { if (ev.pointerType !== 'touch') esconderDica(); });
  if (!comFoco) return;
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) { const r = el.getBoundingClientRect(); mostrarDica(html, r.left + 8, r.top + 8); } });
  el.addEventListener('blur', esconderDica);
}

/** Mostra a dica perto do ponto (x, y) da janela, sem sair da tela. */
export function mostrarDica(html, x, y) {
  if (!caixa) criar();
  caixa.innerHTML = html;
  caixa.hidden = false;
  const r = caixa.getBoundingClientRect();
  let esquerda = x + 14, topo = y + 16;
  if (esquerda + r.width > innerWidth - 8) esquerda = Math.max(8, x - r.width - 14);
  if (topo + r.height > innerHeight - 8) topo = Math.max(8, y - r.height - 12);
  caixa.style.left = `${esquerda}px`;
  caixa.style.top = `${topo}px`;
}

export function esconderDica() {
  if (caixa) caixa.hidden = true;
}

/** Número no formato da página (inglês): 12,345.6 */
export const nf = (v, casas = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: casas, maximumFractionDigits: casas });

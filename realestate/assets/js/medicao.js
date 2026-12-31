/* ==========================================================================
   Medição dos anúncios da Meta, só com o aceite do visitante (20/12/2026)

   O site já conta as visitas com o Matomo próprio, sem cookies (src/analytics.js).
   Este arquivo cuida do que precisa de aceite: o pixel da Meta (Facebook e
   Instagram), que mede os anúncios e permite mostrar um segundo anúncio a quem
   visitou o site.

   Regras:
   - Nada da Meta é carregado antes do "Aceitar". "Recusar" tem o mesmo destaque.
   - O endereço pesquisado em "Seu prédio" nunca vai para a Meta: com o pixel
     ligado, a busca sai da barra de endereço (?q=) e a página guarda a busca
     só no navegador. Se a página anterior tinha o endereço na URL, o pixel
     espera a próxima página.
   - Sem coleta automática de botões e campos (autoConfig desligado) e sem
     correspondência avançada: nome e contato dos formulários não são enviados.
   - Eventos: PageView; Search (achou um prédio, só com o bairro); Lead (enviou
     o pedido da leitura gratuita, pediu o aviso de venda nova ou a leitura de um endereço
     ainda não coberto); Contact (clicou no WhatsApp).

   A escolha fica no navegador (localStorage) e pode ser mudada em
   /privacidade/ ("Mudar minha escolha"). Outras páginas chamam
   window.llMedir(evento, dados).
   ========================================================================== */
(function () {
  'use strict';
  var PIXEL = '1155583167464363';            /* conjunto de dados "Andrea Longobardi Leads CRM" */
  var CHAVE = 'll-cookies-meta';
  var DIAS_SIM = 365, DIAS_NAO = 180;         /* depois disso, a pergunta volta */
  var EN = /^en/i.test(document.documentElement.lang || '');
  var PRIV = EN ? '/en/privacidade/' : '/privacidade/';
  var T = EN ? {
    titulo: 'Advertising cookies.',
    curto: 'Meta cookies measure and show ads.',
    texto: 'With your consent, the site uses Meta cookies to measure and show Andrea Longobardi\u2019s ads. The address you search is not sent to Meta.',
    sim: 'Accept', nao: 'Decline', mais: 'Privacy', rotulo: 'Cookie choice'
  } : {
    titulo: 'Cookies de publicidade.',
    curto: 'Cookies da Meta medem e mostram anúncios.',
    texto: 'Com o seu aceite, o site usa cookies da Meta para medir e mostrar os anúncios de Andrea Longobardi. O endereço pesquisado não vai para a Meta.',
    sim: 'Aceitar', nao: 'Recusar', mais: 'Privacidade', rotulo: 'Escolha de cookies'
  };

  /* ---------------------------------------------------------------- escolha guardada */
  function ler() {
    try {
      var j = JSON.parse(localStorage.getItem(CHAVE) || 'null');
      if (!j || !j.v || !j.d) return null;
      var dias = (Date.now() - new Date(j.d).getTime()) / 864e5;
      if (dias > (j.v === 'sim' ? DIAS_SIM : DIAS_NAO)) return null;
      return j.v;
    } catch (e) { return null; }
  }
  function gravar(v) { try { localStorage.setItem(CHAVE, JSON.stringify({ v: v, d: new Date().toISOString() })); } catch (e) {} }

  /* ---------------------------------------------------------------- endereço fora da URL */
  var refComEndereco = false;
  try {
    var ref = document.referrer ? new URL(document.referrer) : null;
    refComEndereco = !!(ref && ref.host === location.host && ref.searchParams.has('q'));
  } catch (e) {}
  function tirarEndereco() {
    window.llSemEnderecoNaUrl = true;
    try {
      var u = new URL(location.href);
      if (u.searchParams.has('q')) {
        if (window.llQ0 == null) window.llQ0 = u.searchParams.get('q');
        u.searchParams.delete('q');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      }
    } catch (e) {}
  }

  /* ---------------------------------------------------------------- pixel */
  var ligado = false;
  function ligar() {
    if (ligado) return;
    tirarEndereco();                                  /* vale também quando o pixel espera a próxima página */
    if (refComEndereco) return;
    ligado = true;
    /* trecho padrão da Meta, sem alterações de lógica */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq.disablePushState = true;               /* não manda PageView a cada mudança de URL */
    window.fbq('set', 'autoConfig', false, PIXEL);    /* não coleta botões, campos nem metadados da página */
    window.fbq('init', PIXEL);
    window.fbq('track', 'PageView');
  }
  window.llMedir = function (evento, dados) {
    if (!ligado || !window.fbq) return;
    try { window.fbq('track', evento, dados || {}); } catch (e) {}
  };

  /* cliques em WhatsApp, em qualquer página (o Matomo conta os mesmos cliques em analytics.js) */
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a || !/wa\.me|api\.whatsapp\.com|whatsapp:/i.test(a.getAttribute('href') || '')) return;
    window.llMedir('Contact', { content_name: a.getAttribute('data-medir') || 'whatsapp' });
  }, true);

  /* ---------------------------------------------------------------- aviso */
  var caixa = null;
  function estilo() {
    if (document.getElementById('ll-cookies-css')) return;
    var s = document.createElement('style'); s.id = 'll-cookies-css';
    /* faixa baixa (21/12/2026): não cobre o botão da busca; a página ganha folga embaixo enquanto ela está aberta.
       Na mesma margem da página (--margem de styles.css; nas páginas sem o token, os 20px e 14px de antes),
       texto a 13px e botões de 44px, como os botões pequenos do site */
    s.textContent =
      '.ll-cookies{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#3E495F;color:#FBFCF8;border-top:2px solid #C3D9F8;box-shadow:0 -6px 18px rgba(20,24,33,.24);font:14px/1.45 "Open Sans","Segoe UI",Arial,sans-serif}' +
      '.ll-cookies-in{max-width:var(--largura-max,1100px);margin:0 auto;padding:10px var(--margem,20px);display:flex;align-items:center;gap:8px 24px}' +
      '.ll-cookies p{flex:1 1 auto;margin:0;font-size:13px;line-height:1.45;color:#FBFCF8}' +
      '.ll-cookies b{font-weight:700;color:#C3D9F8}' +
      '.ll-cookies a{color:#C3D9F8;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}' +
      '.ll-cookies-btns{flex:none;display:flex;gap:8px}' +
      '.ll-cookies button{min-height:44px;min-width:96px;padding:0 14px;border:1px solid #C3D9F8;cursor:pointer;font:700 16px "PT Sans Narrow","Arial Narrow",sans-serif;letter-spacing:.08em;text-transform:uppercase}' +
      '.ll-cookies button[data-v="sim"]{background:#C3D9F8;color:#3E495F}' +
      '.ll-cookies button[data-v="nao"]{background:transparent;color:#FBFCF8}' +
      '.ll-cookies button:focus-visible,.ll-cookies a:focus-visible{outline:2px solid #FBFCF8;outline-offset:2px}' +
      '.ll-priv{display:inline-block;margin-top:10px;font-size:13px;text-decoration:underline;text-underline-offset:3px;color:inherit}' +
      '.ll-curto{display:none}.ll-cookies--espera{visibility:hidden}' +
      '@media (max-width:720px){.ll-longo{display:none}.ll-curto{display:inline}.ll-cookies-in{flex-wrap:wrap;padding:8px var(--margem,14px) 10px;gap:6px 10px}.ll-cookies p{flex-basis:100%;font-size:12.5px;line-height:1.35}.ll-cookies b{display:none}.ll-cookies-btns{flex:1}.ll-cookies-btns button{flex:1;min-height:44px}}';
    /* nas páginas do desenho "Entardecer": botões arredondados, na letra do texto */
    if (document.querySelector('.page--entardecer')) s.textContent +=
      '.ll-cookies{background:#2E384C;border-top:0;border-radius:22px 22px 0 0}.ll-cookies button{border-radius:999px;border-color:#C3D9F8;font:600 15px "Open Sans","Segoe UI",Arial,sans-serif;letter-spacing:0;text-transform:none}' +
      '.ll-cookies button[data-v="sim"]{background:#C3D9F8;color:#26304A}.ll-cookies a,.ll-cookies b{color:#E6F0FF}';
    document.head.appendChild(s);
  }
  /* a folga vale também para a rolagem até o item em foco (31/12/2026): a faixa não cobre quem navega pelo teclado */
  function folga(px) { try { document.body.style.paddingBottom = px ? px + 'px' : ''; document.documentElement.style.scrollPaddingBottom = px ? (px + 12) + 'px' : ''; } catch (e) {} }
  /* no celular, o aviso espera enquanto estiver em cima do campo e do botão da busca (22/12/2026): some a sobreposição
     na primeira rolagem, ou quando o resultado aparece, e ele entra */
  function desviar() {
    if (!caixa) return;
    var b = window.innerWidth <= 720 && document.querySelector('.busca-linha'), r = b && b.getBoundingClientRect();
    caixa.classList.toggle('ll-cookies--espera', !!r && r.height > 0 && r.bottom + 12 > window.innerHeight - caixa.offsetHeight && r.top < window.innerHeight);
  }
  window.addEventListener('scroll', desviar, { passive: true });
  /* a altura da faixa muda quando a fonte carrega e quando a janela muda: a folga acompanha (31/12/2026) */
  window.addEventListener('resize', function () { if (caixa) folga(caixa.offsetHeight); desviar(); });
  function fechar() { if (caixa) { caixa.remove(); caixa = null; folga(0); } }
  function escolher(v) {
    var antes = ler();
    gravar(v); fechar();
    if (v === 'sim') ligar();
    else if (antes === 'sim' || ligado) {              /* voltou atrás: apaga o cookie da Meta e recarrega sem o pixel */
      ['', '; domain=' + location.hostname, '; domain=.' + location.hostname.split('.').slice(-2).join('.'), '; domain=.liveandlearnbrazil.com'].forEach(function (d) {
        document.cookie = '_fbp=; Max-Age=0; path=/' + d; document.cookie = '_fbc=; Max-Age=0; path=/' + d;
      });
      location.reload();
    }
  }
  function abrir() {
    if (caixa) return;
    estilo();
    caixa = document.createElement('div');
    caixa.className = 'll-cookies'; caixa.setAttribute('role', 'region'); caixa.setAttribute('aria-label', T.rotulo);
    caixa.innerHTML = '<div class="ll-cookies-in"><p><b>' + T.titulo + '</b> <span class="ll-longo">' + T.texto + '</span><span class="ll-curto">' + T.curto + '</span> <a href="' + PRIV + '">' + T.mais + '</a></p>' +
      '<div class="ll-cookies-btns"><button type="button" data-v="nao">' + T.nao + '</button><button type="button" data-v="sim">' + T.sim + '</button></div></div>';
    caixa.addEventListener('click', function (ev) { var b = ev.target.closest('button[data-v]'); if (b) escolher(b.getAttribute('data-v')); });
    document.body.insertBefore(caixa, document.body.firstChild);   /* primeira parada do Tab, e não a última */
    folga(caixa.offsetHeight);
    desviar();
    window.addEventListener('load', function () { if (caixa) folga(caixa.offsetHeight); desviar(); });
  }
  window.llCookies = { abrir: abrir, estado: ler };

  /* ---------------------------------------------------------------- começo */
  var v = ler();
  if (v === 'sim') ligar();                            /* antes de a página ler ?q= */
  function pronto() {
    estilo();
    var rod = document.querySelector('footer');
    if (rod && !rod.querySelector('.ll-priv') && location.pathname.indexOf('/privacidade/') < 0) {
      var a = document.createElement('a'); a.className = 'll-priv'; a.href = PRIV; a.textContent = T.mais; rod.appendChild(a);
    }
    if (!v) abrir();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pronto); else pronto();
})();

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
   - Eventos: PageView; Search (achou um prédio, só com o bairro); Lead (pediu
     o aviso de venda nova); Contact (clicou no WhatsApp ou pediu o estudo).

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
    titulo: 'Advertising cookies',
    texto: 'This site counts visits without cookies. If you accept, it uses Meta (Facebook and Instagram) cookies to measure and show Andrea Longobardi\u2019s ads. The address you search is not sent to Meta.',
    sim: 'Accept', nao: 'Decline', mais: 'Privacy and cookies', rotulo: 'Cookie choice'
  } : {
    titulo: 'Cookies de publicidade',
    texto: 'Este site conta as visitas sem cookies. Com o seu aceite, usa cookies da Meta (Facebook e Instagram) para medir e mostrar anúncios de Andrea Longobardi. O endereço que você pesquisa não é enviado à Meta.',
    sim: 'Aceitar', nao: 'Recusar', mais: 'Privacidade e cookies', rotulo: 'Escolha de cookies'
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
    s.textContent =
      '.ll-cookies{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#3E495F;color:#FBFCF8;border-top:3px solid #DCC792;box-shadow:0 -8px 24px rgba(20,24,33,.28);font:15px/1.55 "Open Sans","Segoe UI",Arial,sans-serif}' +
      '.ll-cookies-in{max-width:1100px;margin:0 auto;padding:16px 20px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px 28px;align-items:center}' +
      '.ll-cookies b{display:block;font-family:"Libertinus Sans","Segoe UI",Arial,sans-serif;font-weight:400;font-size:19px;color:#DCC792;margin-bottom:2px}' +
      '.ll-cookies p{margin:0;font-size:14px;line-height:1.5;color:#FBFCF8}' +
      '.ll-cookies a{color:#DCC792;text-decoration:underline;text-underline-offset:3px}' +
      '.ll-cookies-btns{display:flex;gap:10px}' +
      '.ll-cookies button{min-height:46px;min-width:120px;padding:0 18px;border:1px solid #DCC792;cursor:pointer;font:700 15px "PT Sans Narrow","Arial Narrow",sans-serif;letter-spacing:.1em;text-transform:uppercase}' +
      '.ll-cookies button[data-v="sim"]{background:#DCC792;color:#3E495F}' +
      '.ll-cookies button[data-v="nao"]{background:#FBFCF8;color:#3E495F}' +
      '.ll-cookies button:focus-visible{outline:2px solid #FBFCF8;outline-offset:2px}' +
      '.ll-priv{display:inline-block;margin-top:10px;font-size:13px;text-decoration:underline;text-underline-offset:3px;color:inherit}' +
      '@media (max-width:720px){.ll-cookies-in{grid-template-columns:1fr;padding:12px 16px 14px;gap:10px}.ll-cookies b{font-size:17px}.ll-cookies p{font-size:13.5px;line-height:1.45}.ll-cookies-btns button{flex:1;min-height:44px}}';
    document.head.appendChild(s);
  }
  function fechar() { if (caixa) { caixa.remove(); caixa = null; } }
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
    caixa.innerHTML = '<div class="ll-cookies-in"><div><b>' + T.titulo + '</b><p>' + T.texto + ' <a href="' + PRIV + '">' + T.mais + '</a></p></div>' +
      '<div class="ll-cookies-btns"><button type="button" data-v="nao">' + T.nao + '</button><button type="button" data-v="sim">' + T.sim + '</button></div></div>';
    caixa.addEventListener('click', function (ev) { var b = ev.target.closest('button[data-v]'); if (b) escolher(b.getAttribute('data-v')); });
    document.body.appendChild(caixa);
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

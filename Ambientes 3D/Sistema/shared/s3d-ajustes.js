/**
 * Ajustes comuns a todos os apps. Carregar como primeiro script do <head>.
 * É a camada compartilhada de refino das cenas: como entra antes do código
 * de cada cena, padroniza qualidade e menu sem reescrever cena por cena.
 * - qualidade (auto/alta/equilibrada/leve): teto de pixel ratio, antialias,
 *   anisotropia de texturas e escala de partículas conforme o aparelho
 * - menu padrão da cena (qualidade, tela cheia, ajuda, voltar ao Launcher)
 * - toque no celular: canvas sem rolagem conflitante, alvos de toque maiores
 * - suspende áudio e mídia quando a aba fica oculta (o requestAnimationFrame o navegador já pausa)
 * - avisa se o WebGL faltar ou o contexto 3D for perdido
 * - dá rótulo acessível ao canvas 3D
 * Cenas novas: basta incluir este script; window.SANGI3D expõe o perfil e
 * particleCount(n) para contagens adaptativas. data-sangi-sem-menu no <html>
 * desliga o menu padrão.
 */
(function () {
  'use strict';
  if (window.__S3D_AJUSTES__) return;
  window.__S3D_AJUSTES__ = true;

  // ---- Qualidade -------------------------------------------------------
  // Preferência: ?qualidade= na URL > escolha salva > detecção do aparelho.
  var QUALITY_KEY = 'sangi3d.qualidade';
  var PROFILES = {
    alta:        { dprCap: 2,    particleScale: 1,    anisotropy: 8, antialias: true },
    equilibrada: { dprCap: 1.75, particleScale: 0.6,  anisotropy: 4, antialias: true },
    leve:        { dprCap: 1,    particleScale: 0.3,  anisotropy: 2, antialias: false }
  };
  function storedQuality() {
    try { return localStorage.getItem(QUALITY_KEY) || ''; } catch (_) { return ''; }
  }
  function detectQuality() {
    var nav = navigator;
    var weak = (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory && nav.deviceMemory <= 2) || (nav.connection && nav.connection.saveData);
    if (weak) return 'leve';
    var mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) <= 480;
    return mobile ? 'equilibrada' : 'alta';
  }
  var requested = new URLSearchParams(location.search).get('qualidade') || storedQuality();
  var quality = PROFILES[requested] ? requested : detectQuality();
  var profile = PROFILES[quality];

  // Cenas pesadas renderizam em resolução menor: perde um pouco de nitidez e ganha quadros.
  var heavy = /laboratorio-da-chama|02-folhagem|45-cartografia|43-engrenagem|colmeia-transparente\/(index\.html)?$/.test(decodeURIComponent(location.pathname));
  var native = window.devicePixelRatio || 1;
  var dpr = Math.min(native, profile.dprCap) * (heavy ? (quality === 'alta' ? 0.85 : 0.75) : 1);
  dpr = Math.max(1, Math.round(dpr * 100) / 100);
  if (dpr !== native) Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: function () { return dpr; } });

  window.SANGI3D = {
    qualidade: quality,
    perfil: profile,
    pixelRatio: dpr,
    particleCount: function (base) { return Math.max(1, Math.round(base * profile.particleScale)); },
    setQuality: function (value) {
      try {
        if (PROFILES[value]) localStorage.setItem(QUALITY_KEY, value);
        else localStorage.removeItem(QUALITY_KEY);
      } catch (_) {}
      location.reload();
    }
  };

  // ---- Contexto WebGL: definição ---------------------------------------
  // Antialias e GPU dedicada nos perfis altos (a cena pode pedir o contrário
  // explicitamente só no perfil leve, onde desempenho manda).
  var nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (/^webgl2?$/.test(type)) {
      attrs = Object.assign({}, attrs);
      // Só quando a cena não decidiu: quem usa MSAA de composer pede
      // antialias:false de propósito e não deve pagar os dois.
      if (profile.antialias && attrs.antialias === undefined) attrs.antialias = true;
      if (!attrs.powerPreference) attrs.powerPreference = quality === 'leve' ? 'low-power' : 'high-performance';
    }
    return nativeGetContext.call(this, type, attrs);
  };

  // Anisotropia: texturas vistas de viés (chão, folhas, água) ficam nítidas.
  // Aplicada à textura recém-enviada à GPU, sem a cena precisar saber.
  [window.WebGLRenderingContext, window.WebGL2RenderingContext].forEach(function (Ctor) {
    if (!Ctor || !Ctor.prototype.texImage2D) return;
    var extCache = new WeakMap();
    ['texImage2D', 'texStorage2D'].forEach(function (method) {
      var original = Ctor.prototype[method];
      if (!original) return;
      Ctor.prototype[method] = function () {
        var result = original.apply(this, arguments);
        try {
          var ext = extCache.get(this);
          if (ext === undefined) {
            ext = this.getExtension('EXT_texture_filter_anisotropic') || null;
            extCache.set(this, ext);
          }
          if (ext) {
            var max = this.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
            this.texParameterf(arguments[0], ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(profile.anisotropy, max));
          }
        } catch (_) {}
        return result;
      };
    });
  });

  var contexts = [];
  ['AudioContext', 'webkitAudioContext'].forEach(function (name) {
    var Native = window[name];
    if (!Native) return;
    window[name] = class extends Native { constructor(options) { super(options); contexts.push(this); } };
  });
  var paused = [];
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      contexts.forEach(function (c) { if (c.state === 'running') { c.suspend(); paused.push(c); } });
      document.querySelectorAll('audio,video').forEach(function (m) { if (!m.paused) { m.pause(); paused.push(m); } });
    } else {
      paused.splice(0).forEach(function (p) {
        var r = p.resume ? p.resume() : p.play();
        if (r && r.catch) r.catch(function () {});
      });
    }
  });

  var notice;
  function show(text) {
    if (notice || !document.body) return;
    notice = document.createElement('div');
    notice.setAttribute('role', 'alert');
    notice.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483647;max-width:min(360px,90vw);padding:20px;border-radius:14px;background:#14121c;color:#f4f2fa;font:15px/1.5 system-ui,sans-serif;text-align:center;box-shadow:0 12px 40px #0008';
    var p = document.createElement('p');
    p.textContent = text;
    p.style.margin = '0 0 14px';
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Recarregar';
    button.style.cssText = 'padding:10px 20px;border:0;border-radius:999px;background:#f4f2fa;color:#14121c;font:600 14px system-ui,sans-serif;cursor:pointer';
    button.onclick = function () { location.reload(); };
    notice.append(p, button);
    document.body.append(notice);
  }
  function hide() { if (notice) { notice.remove(); notice = null; } }

  // Só o canvas principal interessa: miniaturas e testes de suporte perdem o contexto de propósito.
  function main(canvas) {
    var r = canvas.getBoundingClientRect();
    return canvas.isConnected && r.width * r.height > innerWidth * innerHeight * 0.4;
  }
  var leaving = false;
  window.addEventListener('pagehide', function () { leaving = true; });
  window.addEventListener('webglcontextlost', function (e) {
    var canvas = e.target;
    if (!main(canvas)) return;
    setTimeout(function () {
      var gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!leaving && main(canvas) && gl && gl.isContextLost()) show('A cena 3D foi interrompida pelo sistema gráfico.');
    }, 2500);
  }, true);
  window.addEventListener('webglcontextrestored', hide, true);

  function label() {
    var title = document.title.split(/\s+[—|·]\s+/)[0].trim();
    document.querySelectorAll('canvas:not([aria-label]):not([aria-hidden]):not([role])').forEach(function (c) {
      if (c.width < 100 || c.height < 100) return;
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', 'Cena 3D: ' + (title || 'ambiente interativo'));
    });
  }

  // Ajustes por app, escolhidos por um trecho do endereço.
  var path = decodeURIComponent(location.pathname);
  function pick(table) {
    for (var key in table) if (path.indexOf(key) >= 0) return table[key];
    return null;
  }
  var orbit = 'Arraste para girar. Use a roda do mouse ou dois dedos para aproximar.';
  var help = pick({
    'casa-de-barro': orbit + ' Os botões do painel trocam a vista, a etapa de construção e a luz.',
    'laboratorio-da-chama': orbit + ' Os botões de baixo mudam a visão da chama, sopram, apagam e reacendem.',
    '52-vitoria-regia': orbit + ' Teclas: setas giram, + e − aproximam, 1 a 5 trocam a vista, R reinicia.',
    'jardim-de-areia': orbit + ' Escolha Rastelo, Pedra ou Câmera na barra de baixo. Z desfaz.',
    '14-passarela': orbit + ' Os botões de baixo trocam o modo de passeio e a luz.',
    '55-germinacao': orbit + ' Espaço pausa o crescimento; o controle de dias avança ou volta.',
    '33-arvore-fractal': orbit + ' Ajuste a semente e a espécie no painel. R reinicia o crescimento.',
    '37-atelie-de-aquarela': 'Escolha pincel e pigmento e arraste sobre o papel para pintar. O modo Orbitar gira a folha.',
    '38-deserto': orbit + ' Teclas 1 a 4 trocam o clima.'
  });
  var panel = pick({
    '34-lago-das-vitorias': { click: '#btn-panel-toggle' },
    '35-universo-dentro': { click: '#btn-toggle-panel' },
    '37-atelie-de-aquarela': { hide: 'aside.panel-left, aside.panel-right' }
  });
  var smallButtons = pick({ 'chuva-na-janela': true, 'lago-3d-interativo': true, 'a-prensa-de-gravuras': true });

  function floating(text, label, top) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-label', label);
    b.style.cssText = 'position:fixed;right:10px;top:' + top + ';z-index:2147483646;min-width:40px;height:40px;padding:0 12px;border:1px solid #ffffff44;border-radius:999px;background:#14121ccc;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer';
    document.body.append(b);
    return b;
  }


  // No celular, começa com o painel recolhido para a cena aparecer.
  function collapsePanel(tries) {
    if (!matchMedia('(max-width: 600px)').matches) return;
    if (panel.click) {
      // o app pode montar o painel depois: tenta de novo por até 15 s
      var button = document.querySelector(panel.click);
      if (button && button.getBoundingClientRect().width) button.click();
      else if (tries > 0) setTimeout(function () { collapsePanel(tries - 1); }, 1000);
      return;
    }
    var items = document.querySelectorAll(panel.hide);
    if (!items.length) return;
    var b = floating('Painel', 'Mostrar ou ocultar painel', '52%');
    var open = true;
    function set(value) {
      open = value;
      items.forEach(function (el) { el.style.visibility = open ? '' : 'hidden'; });
      b.setAttribute('aria-expanded', String(open));
    }
    b.onclick = function () { set(!open); };
    set(false);
  }

  // ---- Celular: toque e áreas seguras ----------------------------------
  var style = document.createElement('style');
  style.textContent =
    // O gesto sobre a cena gira a câmera; não rola a página junto.
    'canvas{touch-action:none}' +
    '@media (max-width:700px),(pointer:coarse){' +
      'button,[role=button],select{min-height:40px}' +
      (smallButtons ? 'button,[role=button],select{min-width:40px}' : '') +
      'input[type=range]{min-height:36px}' +
      // Painéis fixos não ficam sob o notch nem sob a barra do sistema.
      'body{padding-bottom:env(safe-area-inset-bottom,0px)}' +
    '}';
  document.head.append(style);
  // Garante viewport-fit=cover para a cena usar a tela inteira do celular.
  var viewport = document.querySelector('meta[name=viewport]');
  if (viewport && viewport.content.indexOf('viewport-fit') < 0) viewport.content += ', viewport-fit=cover';

  // ---- Menu padrão da cena ---------------------------------------------
  // Mesmo botão e mesmo painel em todas as cenas: qualidade, tela cheia,
  // ajuda e voltar. Fica recolhido no canto inferior direito, acima da
  // área segura, sem cobrir os controles próprios de cada cena.
  function addMenu() {
    if (document.documentElement.hasAttribute('data-sangi-sem-menu')) return;
    var title = document.title.split(/\s+[—|·]\s+/)[0].trim() || 'Cena 3D';
    var wrap = document.createElement('div');
    wrap.id = 's3d-menu';
    wrap.style.cssText = 'position:fixed;right:calc(10px + env(safe-area-inset-right,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:2147483646;font:14px/1.45 system-ui,sans-serif;color:#f4f2fa';
    var panelEl = document.createElement('div');
    panelEl.hidden = true;
    panelEl.style.cssText = 'position:absolute;right:0;bottom:56px;width:min(280px,calc(100vw - 20px));padding:14px;border-radius:16px;background:#14121cf2;border:1px solid #ffffff2a;box-shadow:0 12px 40px #0009;backdrop-filter:blur(10px)';
    var qualityButtons = [['auto', 'Auto'], ['alta', 'Alta'], ['equilibrada', 'Equilibrada'], ['leve', 'Leve']].map(function (item) {
      var active = item[0] === 'auto' ? !PROFILES[storedQuality()] : storedQuality() === item[0];
      return '<button type="button" data-s3d-qualidade="' + item[0] + '" aria-pressed="' + active + '" style="flex:1;min-height:40px;padding:0 4px;border-radius:999px;border:1px solid #ffffff33;background:' + (active ? '#70dfb7' : '#ffffff14') + ';color:' + (active ? '#08170f' : '#f4f2fa') + ';font:600 12px system-ui,sans-serif;cursor:pointer">' + item[1] + '</button>';
    }).join('');
    panelEl.innerHTML =
      '<strong style="display:block;font-size:15px;margin-bottom:2px"></strong>' +
      '<span style="display:block;color:#b9b4cc;font-size:12px;margin-bottom:10px">Qualidade atual: ' + quality + ' · resolução ' + dpr + 'x</span>' +
      '<div style="display:flex;gap:6px;margin-bottom:10px" role="group" aria-label="Qualidade gráfica">' + qualityButtons + '</div>' +
      (help ? '<p style="margin:0 0 10px;color:#e8e4f5"></p>' : '') +
      '<div style="display:flex;gap:6px">' +
        '<button type="button" data-s3d-tela-cheia style="flex:1;min-height:44px;border-radius:999px;border:1px solid #ffffff33;background:#ffffff14;color:#f4f2fa;font:600 13px system-ui,sans-serif;cursor:pointer">⛶ Tela cheia</button>' +
        '<a href="/" target="_top" style="flex:1;display:inline-flex;align-items:center;justify-content:center;min-height:44px;border-radius:999px;border:1px solid #ffffff33;background:#ffffff14;color:#f4f2fa;font:600 13px system-ui,sans-serif;text-decoration:none">⌂ Launcher</a>' +
      '</div>';
    panelEl.querySelector('strong').textContent = title;
    if (help) panelEl.querySelector('p').textContent = help;
    var fab = document.createElement('button');
    fab.type = 'button';
    fab.textContent = '☰';
    fab.setAttribute('aria-label', 'Menu da cena: qualidade, tela cheia e ajuda');
    fab.setAttribute('aria-expanded', 'false');
    fab.style.cssText = 'width:48px;height:48px;border-radius:50%;border:1px solid #ffffff44;background:#14121cd9;color:#fff;font-size:20px;cursor:pointer;box-shadow:0 6px 24px #0008;backdrop-filter:blur(8px)';
    function toggle(open) { panelEl.hidden = !open; fab.setAttribute('aria-expanded', String(open)); }
    fab.onclick = function () { toggle(panelEl.hidden); };
    panelEl.addEventListener('click', function (e) {
      var q = e.target.closest('[data-s3d-qualidade]');
      if (q) { window.SANGI3D.setQuality(q.dataset.s3dQualidade); return; }
      if (e.target.closest('[data-s3d-tela-cheia]')) {
        var root = document.documentElement;
        if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
        else if (root.requestFullscreen) root.requestFullscreen().catch(function () {});
        toggle(false);
      }
    });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
    wrap.append(panelEl, fab);
    document.body.append(wrap);
  }

  addEventListener('load', function () {
    addMenu();
    if (panel) setTimeout(function () { collapsePanel(14); }, 1500);
  });

  function ready() {
    var probe = document.createElement('canvas');
    var gl = window.WebGLRenderingContext && (probe.getContext('webgl2') || probe.getContext('webgl'));
    if (!gl) show('Este navegador não conseguiu iniciar o WebGL, necessário para a cena 3D. Ative a aceleração de hardware ou use outro navegador.');
    else { var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    label();
    [1500, 5000, 10000].forEach(function (ms) { setTimeout(label, ms); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();

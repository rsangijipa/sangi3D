/* Sangi3D Kids Kit — base comum dos brinquedos 3D infantis (Three.js r128 global).
 * Fornece: cena + luzes + sombras, câmera orbital (mouse/toque), sistema de arraste por objeto,
 * áudio sintetizado suave, interface infantil (HUD, barra de ferramentas, avisos, ajuda), confete e utilidades.
 * Uso: const kit = KidsKit.create({ title, subtitle, help, bg:[topo, base], target:[x,y,z], radius, ... }); */
(function (global) {
  'use strict';
  const T = global.THREE;
  const K = {};

  /* ------------------------------------------------------------------ estilo */
  const CSS = `
  :root{--kk-ink:#3b2a4a;--kk-card:#fffaf0f2;--kk-pink:#ff6f9c;--kk-sun:#ffc23d;--kk-mint:#43d1a8;--kk-sky:#5fb3ff;--kk-lilac:#9d86ff}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  html,body{margin:0;height:100%;overflow:hidden;font-family:'Fredoka','Nunito','Segoe UI',system-ui,sans-serif;color:var(--kk-ink);user-select:none;touch-action:none}
  canvas.kk-cv{position:fixed;inset:0;width:100%;height:100%;display:block;outline:0}
  .kk-ui{position:fixed;pointer-events:none;z-index:5}
  .kk-ui>*{pointer-events:auto}
  .kk-hud{left:14px;top:14px;display:flex;gap:10px;align-items:center;background:var(--kk-card);border-radius:22px;padding:8px 16px 8px 10px;box-shadow:0 5px 0 #3b2a4a22,0 12px 26px #1f2a3322}
  .kk-hud b{font-size:18px;display:block;line-height:1.1}.kk-hud small{font-size:12px;opacity:.7;display:block}
  .kk-back{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--kk-ink);color:#fff;text-decoration:none;font-size:18px}
  .kk-top{right:14px;top:14px;display:flex;gap:8px}
  .kk-btn{border:0;border-radius:999px;min-height:42px;padding:0 18px;font:600 15px/1 inherit;font-family:inherit;color:var(--kk-ink);background:var(--kk-card);box-shadow:0 4px 0 #3b2a4a26,0 10px 20px #1f2a3320;cursor:pointer;transition:transform .12s}
  .kk-btn:hover{transform:translateY(-2px)}.kk-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #3b2a4a26}
  .kk-btn.on{background:var(--kk-sun)}.kk-btn.round{width:42px;padding:0;font-size:18px}
  .kk-tools{left:50%;bottom:14px;transform:translateX(-50%);display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 20px)}
  .kk-side{left:14px;top:84px;display:flex;flex-direction:column;gap:8px;max-width:210px}
  .kk-card{background:var(--kk-card);border-radius:20px;padding:12px 14px;box-shadow:0 5px 0 #3b2a4a1f,0 12px 26px #1f2a3322;font-size:14px;line-height:1.35}
  .kk-card h3{margin:0 0 6px;font-size:15px}
  .kk-toast{left:50%;top:78px;transform:translateX(-50%);background:var(--kk-ink);color:#fff;border-radius:999px;padding:10px 20px;font-size:15px;opacity:0;transition:opacity .25s,transform .25s;pointer-events:none!important}
  .kk-toast.show{opacity:1;transform:translateX(-50%) translateY(6px)}
  .kk-help{position:fixed;inset:0;display:none;place-items:center;background:#1f2a3355;z-index:20}
  .kk-help.show{display:grid}.kk-help .kk-card{max-width:440px;font-size:16px}
  .kk-prog{height:10px;border-radius:99px;background:#3b2a4a18;overflow:hidden;margin-top:6px}.kk-prog i{display:block;height:100%;background:linear-gradient(90deg,var(--kk-sun),var(--kk-mint));width:0;transition:width .4s}
  .kk-vig{position:fixed;inset:0;pointer-events:none;z-index:2;background:radial-gradient(ellipse at center,transparent 60%,#1f2a3328 100%)}
  .kk-conf{position:fixed;top:-20px;width:10px;height:14px;z-index:30;pointer-events:none;animation:kkfall 2.6s ease-in forwards}
  @keyframes kkfall{to{transform:translate(var(--dx),105vh) rotate(var(--rot));opacity:.9}}
  .kk-swatch{width:34px;height:34px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 0 #3b2a4a30;cursor:pointer;padding:0}
  .kk-swatch.on{outline:3px solid var(--kk-ink)}
  .kk-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .kk-sl{display:flex;align-items:center;gap:8px;font-size:13px}.kk-sl input{flex:1;accent-color:var(--kk-pink)}
  @media (max-width:700px){.kk-hud small{display:none}.kk-btn{padding:0 13px;min-height:40px;font-size:14px}.kk-side{max-width:150px}}
  @media (prefers-reduced-motion:reduce){*{transition:none!important;animation-duration:.01s!important}}`;

  /* ------------------------------------------------------------------ utilidades */
  K.rand = (a, b) => a + Math.random() * (b - a);
  K.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  K.lerp = (a, b, t) => a + (b - a) * t;
  /* cores em sRGB (como no CSS) → linear, para o r128 com outputEncoding sRGB */
  K.col = (c) => new T.Color(c).convertSRGBToLinear();
  K.mat = (color, o) => {
    o = Object.assign({ roughness: 0.6, metalness: 0 }, o || {});
    if (typeof o.emissive === 'string') o.emissive = K.col(o.emissive);
    const m = new T.MeshStandardMaterial(o); m.color = K.col(color); if (o.map) m.color.set(0xffffff); return m;
  };
  K.basic = (color, o) => { const m = new T.MeshBasicMaterial(Object.assign({}, o || {})); m.color = K.col(color); return m; };
  K.canvasTex = (w, h, draw, repeat) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  };
  K.woodTex = (base = '#c98f56', repeat = [2, 2]) => K.canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(90,50,20,${0.05 + Math.random() * 0.1})`; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); const y = Math.random() * h; x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + K.rand(-8, 8), w * 0.7, y + K.rand(-8, 8), w, y + K.rand(-5, 5)); x.stroke(); }
    for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(80,45,20,.15)'; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 6, 3, 0, 0, 7); x.fill(); }
  }, repeat);
  K.fabricTex = (base, weave = 'rgba(255,255,255,.14)', repeat = [3, 3]) => K.canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 4) { x.fillStyle = weave; x.fillRect(i, 0, 1.5, h); x.fillRect(0, i, w, 1.5); }
    x.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 300; i++) x.fillRect(Math.random() * w, Math.random() * h, 1, 1);
  }, repeat);
  /* caixa com cantos arredondados (extrusão com chanfro) */
  K.roundedBox = (w, h, d, r = 0.05, seg = 3) => {
    r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
    const s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const b = Math.min(r * 0.6, d / 2 - 0.001);
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 6 });
    g.translate(0, 0, -(d - 2 * b) / 2); g.computeVertexNormals(); return g;
  };
  K.shadowAll = (obj, cast = true, recv = true) => { obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = recv; } }); return obj; };
  K.store = (key) => ({
    get(d) { try { const v = localStorage.getItem(key); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
  });

  /* ------------------------------------------------------------------ áudio suave */
  function makeAudio() {
    const A = { ctx: null, muted: false, vol: 0.5 };
    const ensure = () => {
      if (!A.ctx) { try { A.ctx = new (global.AudioContext || global.webkitAudioContext)(); } catch (e) { return null; } }
      if (A.ctx.state === 'suspended') A.ctx.resume();
      return A.ctx;
    };
    A.unlock = ensure;
    A.tone = (f, dur = 0.18, type = 'sine', vol = 0.12, slide = 1, delay = 0) => {
      const c = ensure(); if (!c || A.muted) return;
      const t0 = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol * A.vol * 2, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05);
    };
    A.noise = (dur = 0.15, vol = 0.08, freq = 1800, q = 1, delay = 0) => {
      const c = ensure(); if (!c || A.muted) return;
      const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol * A.vol * 2;
      s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + delay);
    };
    A.pop = () => A.tone(520, 0.1, 'sine', 0.12, 1.5);
    A.click = () => A.tone(700, 0.05, 'triangle', 0.08, 0.8);
    A.soft = () => A.tone(330, 0.2, 'sine', 0.09, 0.9);
    A.bump = () => A.tone(150, 0.14, 'sine', 0.14, 0.6);
    A.chime = (n = 0) => { const s = [523, 659, 784, 1047, 1319]; A.tone(s[n % 5], 0.35, 'triangle', 0.12); A.tone(s[n % 5] * 2, 0.25, 'sine', 0.05, 1, 0.03); };
    A.success = () => [523, 659, 784, 1047].forEach((f, i) => A.tone(f, 0.28, 'triangle', 0.12, 1, i * 0.09));
    A.sad = () => A.tone(260, 0.25, 'sine', 0.08, 0.8);
    A.toggle = () => { A.muted = !A.muted; return A.muted; };
    return A;
  }

  /* ------------------------------------------------------------------ criação */
  K.create = function (o) {
    o = Object.assign({ bg: ['#bfe3f5', '#fff2d9'], target: [0, 0.5, 0], radius: 9, theta: 0.6, phi: 1.0, fov: 40, minR: 3, maxR: 22, minPhi: 0.25, maxPhi: 1.5, shadow: 9, sun: [4, 9, 5], title: 'Brinquedo 3D', subtitle: '', help: '', back: true, hemi: ['#ffffff', '#c9b99a', 0.5], sunI: 0.85, pan: false, exposure: 0.92 }, o || {});
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    document.body.style.background = `linear-gradient(${o.bg[0]},${o.bg[1]})`;
    const kit = { T, THREE: T, o, frameFns: [], downFns: [], moveFns: [], upFns: [], audio: makeAudio(), time: 0, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches };

    /* renderer / cena */
    const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = o.exposure;
    r.domElement.className = 'kk-cv'; r.domElement.setAttribute('role', 'img'); r.domElement.setAttribute('aria-label', o.title);
    document.body.appendChild(r.domElement);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(o.fov, innerWidth / innerHeight, 0.1, 200);
    kit.renderer = r; kit.scene = scene; kit.camera = camera;

    kit.hemi = new T.HemisphereLight(o.hemi[0], o.hemi[1], o.hemi[2]); scene.add(kit.hemi);
    const sun = new T.DirectionalLight('#fff3dd', o.sunI); sun.position.set(...o.sun); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); const sh = o.shadow; Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 1, far: 40 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun); kit.sun = sun;
    const fill = new T.DirectionalLight('#cfe4ff', 0.22); fill.position.set(-6, 4, -5); scene.add(fill);

    /* câmera orbital */
    const ob = kit.orbit = { theta: o.theta, phi: o.phi, radius: o.radius, target: new T.Vector3(...o.target), enabled: true, dT: o.theta, dP: o.phi, dR: o.radius, dTarget: new T.Vector3(...o.target) };
    const applyCam = () => {
      const sp = Math.sin(ob.phi);
      camera.position.set(ob.target.x + ob.radius * sp * Math.sin(ob.theta), ob.target.y + ob.radius * Math.cos(ob.phi), ob.target.z + ob.radius * sp * Math.cos(ob.theta));
      camera.lookAt(ob.target);
    };
    kit.setView = (theta, phi, radius, target, snap) => {
      if (theta != null) ob.dT = theta; if (phi != null) ob.dP = phi; if (radius != null) ob.dR = radius; if (target) ob.dTarget.set(...target);
      if (snap) { ob.theta = ob.dT; ob.phi = ob.dP; ob.radius = ob.dR; ob.target.copy(ob.dTarget); }
    };
    applyCam();

    /* ponteiro */
    const ray = new T.Raycaster(), ndc = new T.Vector2(), pointers = new Map();
    kit.pointer = { x: 0, y: 0, down: false, px: 0, py: 0 };
    const setNdc = (e) => { const b = r.domElement.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); kit.pointer.x = ndc.x; kit.pointer.y = ndc.y; kit.pointer.px = e.clientX; kit.pointer.py = e.clientY; };
    kit.ray = (e) => { if (e) setNdc(e); ray.setFromCamera(ndc, camera); return ray; };
    kit.pick = (objs, e, rec = true) => { kit.ray(e); return ray.intersectObjects(objs, rec); };
    const _p = new T.Vector3();
    kit.hitPlane = (y, e) => { kit.ray(e); const t = (y - ray.ray.origin.y) / ray.ray.direction.y; if (!isFinite(t) || t < 0) return null; return _p.copy(ray.ray.origin).addScaledVector(ray.ray.direction, t).clone(); };
    kit.hitPlaneZ = (z, e) => { kit.ray(e); const t = (z - ray.ray.origin.z) / ray.ray.direction.z; if (!isFinite(t) || t < 0) return null; return _p.copy(ray.ray.origin).addScaledVector(ray.ray.direction, t).clone(); };
    kit.onDown = (f) => kit.downFns.push(f); kit.onMove = (f) => kit.moveFns.push(f); kit.onUp = (f) => kit.upFns.push(f);
    let captured = false, lastPinch = 0, panMode = false;
    const dom = r.domElement;
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('pointerdown', (e) => {
      kit.audio.unlock(); dom.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      setNdc(e); kit.pointer.down = true;
      if (pointers.size === 1) {
        captured = false;
        for (const f of kit.downFns) { if (f(e) === true) { captured = true; break; } }
        panMode = e.button === 2 || e.shiftKey;
      } else { captured = false; lastPinch = 0; }
    });
    dom.addEventListener('pointermove', (e) => {
      setNdc(e); const p = pointers.get(e.pointerId);
      if (captured) { for (const f of kit.moveFns) f(e); if (p) { p.x = e.clientX; p.y = e.clientY; } return; }
      if (!p) { for (const f of kit.moveFns) f(e); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (!ob.enabled) return;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastPinch) ob.dR = K.clamp(ob.dR * (lastPinch / d), o.minR, o.maxR); lastPinch = d; return;
      }
      if (panMode && o.pan) {
        const s = ob.radius * 0.0016, fw = new T.Vector3(); camera.getWorldDirection(fw); fw.y = 0; fw.normalize();
        const rt = new T.Vector3().crossVectors(fw, new T.Vector3(0, 1, 0)); ob.dTarget.addScaledVector(rt, -dx * s); ob.dTarget.addScaledVector(fw, dy * s);
      } else { ob.dT -= dx * 0.0075; ob.dP = K.clamp(ob.dP - dy * 0.0065, o.minPhi, o.maxPhi); }
    });
    const up = (e) => {
      pointers.delete(e.pointerId); if (pointers.size === 0) { kit.pointer.down = false; lastPinch = 0; }
      if (captured) { for (const f of kit.upFns) f(e); if (pointers.size === 0) captured = false; }
    };
    dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
    dom.addEventListener('wheel', (e) => { e.preventDefault(); if (ob.enabled) ob.dR = K.clamp(ob.dR * (1 + e.deltaY * 0.0011), o.minR, o.maxR); }, { passive: false });
    addEventListener('resize', () => { r.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

    /* interface */
    const mk = (cls, html) => { const d = document.createElement('div'); d.className = 'kk-ui ' + cls; if (html) d.innerHTML = html; document.body.appendChild(d); return d; };
    const hud = mk('kk-hud', `${o.back ? '<a class="kk-back" href="/" target="_top" aria-label="Voltar ao início">←</a>' : ''}<div><b>${o.title}</b><small>${o.subtitle}</small></div>`);
    kit.hud = hud;
    const top = mk('kk-top'); kit.topBar = top;
    kit.button = (label, fn, parent, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'kk-btn ' + cls; b.innerHTML = label; b.addEventListener('click', (e) => { kit.audio.unlock(); fn && fn(e, b); }); (parent || tools).appendChild(b); return b; };
    const tools = mk('kk-tools'); kit.tools = tools;
    kit.side = mk('kk-side');
    kit.card = (html, parent) => { const c = document.createElement('div'); c.className = 'kk-card'; c.innerHTML = html; (parent || kit.side).appendChild(c); return c; };
    const sb = kit.button('🔊', () => { const m = kit.audio.toggle(); sb.textContent = m ? '🔇' : '🔊'; }, top, 'round'); sb.setAttribute('aria-label', 'Som');
    const hb = kit.button('?', () => help.classList.toggle('show'), top, 'round'); hb.setAttribute('aria-label', 'Ajuda');
    const fb = kit.button('⛶', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }, top, 'round'); fb.setAttribute('aria-label', 'Tela cheia');
    const rb = kit.button('⟲', () => kit.setView(o.theta, o.phi, o.radius, o.target), top, 'round'); rb.setAttribute('aria-label', 'Recentralizar câmera'); rb.title = 'Recentralizar câmera';
    const help = document.createElement('div'); help.className = 'kk-help';
    help.innerHTML = `<div class="kk-card"><h3>${o.title}</h3><div>${o.help}</div><p style="margin:10px 0 0"><b>Câmera:</b> arraste o fundo para girar · roda do mouse ou pinça para aproximar.</p><button class="kk-btn" type="button" style="margin-top:12px">Entendi!</button></div>`;
    help.addEventListener('click', (e) => { if (e.target === help || e.target.tagName === 'BUTTON') help.classList.remove('show'); });
    document.body.appendChild(help);
    const toast = mk('kk-toast'); let tt = 0;
    kit.toast = (msg, ms = 2200) => { toast.textContent = msg; toast.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('show'), ms); };
    const vig = document.createElement('div'); vig.className = 'kk-vig'; document.body.appendChild(vig);
    kit.progress = (parent, label) => { const c = kit.card(`<b>${label}</b><div class="kk-prog"><i></i></div><small></small>`, parent); const bar = c.querySelector('i'), sm = c.querySelector('small'); return (v, text) => { bar.style.width = Math.round(K.clamp(v, 0, 1) * 100) + '%'; if (text != null) sm.textContent = text; }; };
    kit.confetti = (n = 46) => { const cols = ['#ff6f9c', '#ffc23d', '#43d1a8', '#5fb3ff', '#9d86ff', '#ff8f4d']; for (let i = 0; i < n; i++) { const d = document.createElement('i'); d.className = 'kk-conf'; d.style.left = Math.random() * 100 + 'vw'; d.style.background = cols[i % 6]; d.style.setProperty('--dx', K.rand(-120, 120) + 'px'); d.style.setProperty('--rot', K.rand(200, 900) + 'deg'); d.style.animationDelay = Math.random() * 0.5 + 's'; d.style.borderRadius = i % 3 ? '2px' : '50%'; document.body.appendChild(d); setTimeout(() => d.remove(), 3400); } };
    kit.swatches = (colors, cb, parent) => { const row = document.createElement('div'); row.className = 'kk-row'; colors.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'kk-swatch' + (i === 0 ? ' on' : ''); b.style.background = c; b.setAttribute('aria-label', 'Cor ' + (i + 1)); b.addEventListener('click', () => { row.querySelectorAll('.kk-swatch').forEach((x) => x.classList.remove('on')); b.classList.add('on'); kit.audio.click(); cb(c, i); }); row.appendChild(b); }); (parent || kit.side).appendChild(row); return row; };
    kit.slider = (label, min, max, val, cb, parent) => { const d = document.createElement('label'); d.className = 'kk-sl kk-card'; d.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="any" value="${val}">`; d.querySelector('input').addEventListener('input', (e) => cb(parseFloat(e.target.value))); (parent || kit.side).appendChild(d); return d; };

    /* loop */
    kit.onFrame = (f) => kit.frameFns.push(f);
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      if (document.hidden) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now; kit.time += dt;
      const k = kit.reduced ? 1 : Math.min(1, dt * 8);
      ob.theta += (ob.dT - ob.theta) * k; ob.phi += (ob.dP - ob.phi) * k; ob.radius += (ob.dR - ob.radius) * k; ob.target.lerp(ob.dTarget, k);
      applyCam();
      for (const f of kit.frameFns) f(dt, kit.time);
      r.render(scene, camera);
    };
    requestAnimationFrame(loop);
    if (o.help && !K.store('kk.help.' + o.title).get(false)) { setTimeout(() => help.classList.add('show'), 600); K.store('kk.help.' + o.title).set(true); }
    kit.release = () => { captured = false; }; // permite encerrar um arraste por código
    return kit;
  };

  global.KidsKit = K;
})(window);

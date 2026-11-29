/* Cidade das Conexões — Edição Infantil
 * Camada de melhorias sobre o jogo original (three r128, sem arquivos externos):
 *  - céu em degradê com sol/lua, estrelas, nuvens e iluminação por imagem (PMREM)
 *  - vida na cidade: pássaros, borboletas, balão, barquinhos, vaga-lumes
 *  - clima (chuva, neve, confete) e ciclo automático dia/entardecer/noite
 *  - 6 novos itens de construção (árvore, fonte, parquinho, escolinha, canteiro, sorvete)
 *  - missões com estrelas, modo "seguir passageiro", buzina nos veículos e foto da cidade
 */
(function () {
  'use strict';
  const T = window.THREE;
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const std = (color, o = {}) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, o));

  /* ---------------------------------------------------------------- novos itens */
  const NEW_ITEMS = {
    tree_oak: { icon: '🌳', label: 'Árvore Frondosa', name: 'Árvore Frondosa' },
    fountain: { icon: '⛲', label: 'Fonte de Água', name: 'Fonte da Praça' },
    playground: { icon: '🛝', label: 'Parquinho', name: 'Parquinho Alegre' },
    school: { icon: '🏫', label: 'Escolinha', name: 'Escolinha das Cores' },
    flower_bed: { icon: '🌷', label: 'Canteiro de Flores', name: 'Canteiro de Flores' },
    ice_cream: { icon: '🍦', label: 'Carrinho de Sorvete', name: 'Carrinho de Sorvete' },
  };

  function buildNewItem(type, spec, f) {
    const g = new T.Group();
    const seed = hash(spec.id || type);
    const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
    const cyl = (rt, rb, h, mat, seg = 16) => new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), mat);
    const box = (w, h, d, mat) => new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    const ball = (r, mat, seg = 14) => new T.Mesh(new T.SphereGeometry(r, seg, seg), mat);

    if (type === 'tree_oak') {
      const greens = ['#5f9a46', '#74ad4e', '#4d8a3f', '#86b956'];
      const leaf = std(greens[seed % 4], { roughness: 0.78, flatShading: true });
      add(cyl(0.1, 0.16, 0.9, f.woodMat, 8), 0, 0.45, 0);
      [[0, 1.25, 0, 0.62], [0.32, 1.0, 0.1, 0.42], [-0.3, 1.05, -0.1, 0.45], [0.05, 1.7, 0.05, 0.4]].forEach(([x, y, z, r]) =>
        add(new T.Mesh(new T.IcosahedronGeometry(r, 1), leaf), x, y, z));
      if (seed % 3 === 0) { // frutinhas
        const fr = std('#e8453c', { roughness: 0.4 });
        [[0.4, 1.2, 0.3], [-0.35, 1.0, 0.35], [0.1, 1.5, -0.4]].forEach(([x, y, z]) => add(ball(0.07, fr, 8), x, y, z));
      }
      g.userData.tick = (t) => { g.rotation.z = Math.sin(t * 1.3 + seed) * 0.018; };
    } else if (type === 'fountain') {
      add(cyl(0.78, 0.86, 0.26, f.stoneMat, 28), 0, 0.13, 0);
      const water = add(cyl(0.68, 0.68, 0.04, std('#6fd0e8', { roughness: 0.1, metalness: 0.2, emissive: new T.Color('#2a8ca8'), emissiveIntensity: 0.25 }), 28), 0, 0.26, 0);
      add(cyl(0.1, 0.14, 0.7, f.stoneMat, 12), 0, 0.6, 0);
      add(cyl(0.34, 0.2, 0.12, f.stoneMat, 20), 0, 0.98, 0);
      const drops = [];
      const dropMat = std('#bfeeff', { roughness: 0.1, transparent: true, opacity: 0.85, emissive: new T.Color('#5db8d8'), emissiveIntensity: 0.3 });
      for (let i = 0; i < 14; i++) { const d = ball(0.04, dropMat, 6); g.add(d); drops.push({ d, a: (i / 14) * Math.PI * 2, p: Math.random() }); }
      g.userData.tick = (t) => {
        water.rotation.y = t * 0.3;
        drops.forEach((o) => {
          const p = (t * 0.9 + o.p) % 1;
          const r = 0.12 + p * 0.5;
          o.d.position.set(Math.cos(o.a) * r, 1.02 + Math.sin(p * Math.PI) * 0.62 - p * 0.45, Math.sin(o.a) * r);
        });
      };
    } else if (type === 'playground') {
      add(cyl(0.88, 0.9, 0.05, std('#e6cf93', { roughness: 0.95 }), 28), 0, 0.03, 0);
      const red = std('#e5533d'), yel = std('#f5b82e'), blu = std('#3f8fd8');
      // escorregador
      add(box(0.06, 0.8, 0.06, blu), -0.55, 0.42, -0.2); add(box(0.06, 0.8, 0.06, blu), -0.55, 0.42, 0.2);
      add(box(0.34, 0.05, 0.5, yel), -0.55, 0.82, 0);
      const slide = add(box(0.36, 0.04, 0.95, red), -0.2, 0.42, 0); slide.rotation.z = -0.62;
      for (let i = 0; i < 4; i++) add(box(0.4, 0.03, 0.03, yel), -0.78, 0.15 + i * 0.2, 0.18);
      // balanço
      add(box(0.05, 0.85, 0.05, blu), 0.35, 0.45, -0.45); add(box(0.05, 0.85, 0.05, blu), 0.85, 0.45, -0.45);
      add(box(0.6, 0.05, 0.05, blu), 0.6, 0.87, -0.45);
      const swing = new T.Group(); swing.position.set(0.6, 0.87, -0.45); g.add(swing);
      const seat = box(0.22, 0.03, 0.12, red); seat.position.set(0, -0.62, 0); swing.add(seat);
      [-0.09, 0.09].forEach((x) => { const s = box(0.01, 0.62, 0.01, f.ironMat); s.position.set(x, -0.31, 0); swing.add(s); });
      // caixa de areia
      add(box(0.5, 0.08, 0.5, f.woodMat), 0.4, 0.07, 0.45);
      add(box(0.42, 0.02, 0.42, std('#f0dba2')), 0.4, 0.1, 0.45);
      g.userData.tick = (t) => { swing.rotation.z = Math.sin(t * 1.8) * 0.5; };
    } else if (type === 'school') {
      const body = box(1.5, 1.05, 1.1, std('#f6cf6b', { roughness: 0.8 })); add(body, 0, 0.53, 0);
      const roof = new T.Mesh(new T.ConeGeometry(1.15, 0.6, 4), std('#d95b43', { roughness: 0.7 })); roof.rotation.y = Math.PI / 4; add(roof, 0, 1.35, 0);
      add(box(0.3, 0.55, 0.05, f.woodMat), 0, 0.28, 0.56);
      [-0.5, 0.5].forEach((x) => add(box(0.28, 0.3, 0.04, f.glassMat), x, 0.62, 0.56));
      add(box(0.9, 0.18, 0.04, std('#2f7a5e')), 0, 0.98, 0.57); // placa
      add(cyl(0.03, 0.03, 0.9, f.ironMat, 6), 0.85, 1.5, 0.3);
      const flag = box(0.34, 0.2, 0.01, std('#e5533d')); flag.position.set(1.03, 1.85, 0.3); g.add(flag);
      const bell = new T.Mesh(new T.ConeGeometry(0.1, 0.14, 10), std('#d9a23a', { metalness: 0.5, roughness: 0.4 })); bell.position.set(0, 1.78, 0); g.add(bell);
      g.userData.tick = (t) => { flag.position.x = 1.03 + Math.sin(t * 4) * 0.02; flag.rotation.y = Math.sin(t * 5) * 0.25; bell.rotation.z = Math.sin(t * 2) * 0.12; };
    } else if (type === 'flower_bed') {
      add(box(1.2, 0.14, 0.7, f.woodMat), 0, 0.07, 0);
      add(box(1.1, 0.05, 0.6, std('#5b3d2a', { roughness: 1 })), 0, 0.15, 0);
      const cols = ['#ff6f9c', '#ffc23d', '#ffffff', '#b58cff', '#ff8f4d'];
      const stems = [];
      for (let i = 0; i < 16; i++) {
        const fl = new T.Group();
        const stem = cyl(0.012, 0.012, 0.28, std('#4d8a3f'), 5); stem.position.y = 0.14; fl.add(stem);
        const head = ball(0.07, std(cols[(i + seed) % cols.length], { roughness: 0.5 }), 8); head.position.y = 0.3; fl.add(head);
        const mid = ball(0.03, std('#ffe27a'), 6); mid.position.set(0, 0.31, 0.055); fl.add(mid);
        fl.position.set(-0.5 + (i % 8) * 0.14, 0.16, -0.17 + Math.floor(i / 8) * 0.34 + rand(-0.04, 0.04));
        g.add(fl); stems.push(fl);
      }
      g.userData.tick = (t) => stems.forEach((s, i) => { s.rotation.z = Math.sin(t * 1.6 + i) * 0.1; });
    } else if (type === 'ice_cream') {
      add(box(0.8, 0.42, 0.5, std('#7fd3e8', { roughness: 0.5 })), 0, 0.42, 0);
      add(box(0.84, 0.06, 0.54, std('#ffffff')), 0, 0.66, 0);
      [-0.28, 0.28].forEach((x) => { const w = cyl(0.14, 0.14, 0.05, f.ironMat, 14); w.rotation.x = Math.PI / 2; add(w, x, 0.16, 0.28); });
      add(cyl(0.02, 0.02, 0.9, f.ironMat, 6), 0, 1.1, 0);
      const um = new T.Mesh(new T.ConeGeometry(0.62, 0.3, 12, 1, true), f.awningMat); um.material.side = T.DoubleSide; add(um, 0, 1.55, 0);
      const cone = new T.Mesh(new T.ConeGeometry(0.09, 0.22, 10), std('#d9a05b')); cone.rotation.x = Math.PI; add(cone, 0.18, 0.82, 0.1);
      add(ball(0.1, std('#ff9ebf', { roughness: 0.4 }), 10), 0.18, 0.97, 0.1);
      add(ball(0.08, std('#fff0b8', { roughness: 0.4 }), 10), 0.18, 1.07, 0.1);
      g.userData.tick = (t) => { um.rotation.y = t * 0.6; };
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  /* ---------------------------------------------------------------- aplicação */
  class Enhancer {
    constructor(app) {
      this.app = app;
      this.scene = app.scene;
      this.t = 0;
      this.weather = 'none';
      this.autoCycle = false;
      this.cycleTimer = 0;
      this.follow = -1;
      this.stars = store.get('cidade.estrelas', {});
      this._baseIds = new Set(app.items.map((i) => i.id));
      this._baseConn = app.connectivity.connectedPlaces || 0;
      this._patchApp();
      this._buildSky();
      this._buildLife();
      this._buildWeather();
      this._buildUI();
      this._tuneRenderer();
      this.applyTime(app.timeOfDay || 'day', true);
      this._hookClicks();
      this.last = performance.now();
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);
    }

    /* ---- integra novos tipos ---- */
    _patchApp() {
      const app = this.app, orig = app.objFactory.createElement.bind(app.objFactory);
      app.objFactory.createElement = (spec) => (NEW_ITEMS[spec.type] ? buildNewItem(spec.type, spec, app.objFactory) : orig(spec));
      const origName = app._defaultName.bind(app);
      app._defaultName = (type) => (NEW_ITEMS[type] ? NEW_ITEMS[type].name : origName(type));
      const origRefresh = app._refreshAll.bind(app);
      app._refreshAll = () => { origRefresh(); this._checkMissions && this._checkMissions(); };
      const origTime = app.setTimeOfDay.bind(app);
      app.setTimeOfDay = (mode) => { origTime(mode); this.applyTime(mode); };
      const bar = document.getElementById('build-palette');
      if (bar) {
        Object.entries(NEW_ITEMS).forEach(([type, d]) => {
          const b = document.createElement('button');
          b.className = 'build-item'; b.dataset.type = type; b.textContent = d.icon + ' ' + d.label;
          b.addEventListener('click', () => {
            app.buildType = type;
            bar.querySelectorAll('.build-item').forEach((x) => x.classList.toggle('active', x === b));
            if (app._setTool && app.tool !== 'build') app._setTool('build');
          });
          bar.appendChild(b);
        });
      }
    }

    _tuneRenderer() {
      const r = this.app.renderer;
      r.toneMappingExposure = 1.02;
      if (r.shadowMap.enabled && this.app.sunLight) {
        this.app.sunLight.shadow.mapSize.set(4096, 4096);
        this.app.sunLight.shadow.radius = 3;
        this.app.sunLight.shadow.normalBias = 0.02;
      }
      // rim light suave para separar os prédios do fundo
      this.rim = new T.DirectionalLight('#ffd9b0', 0.25);
      this.rim.position.set(26, 9, 22);
      this.scene.add(this.rim);
      r.domElement.style.filter = 'saturate(1.12) contrast(1.04)';
    }

    /* ---- céu ---- */
    _buildSky() {
      this.skyU = {
        top: { value: new T.Color('#5b9bd5') }, mid: { value: new T.Color('#a9d3ec') }, bot: { value: new T.Color('#d5e8f2') },
        sunDir: { value: new T.Vector3(-0.5, 0.7, 0.4).normalize() }, sunCol: { value: new T.Color('#fff2cc') }, sunSize: { value: 0.9 },
      };
      const mat = new T.ShaderMaterial({
        side: T.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunSize;
          void main(){ float h = clamp(vP.y,0.0,1.0);
            vec3 c = mix(bot, mid, smoothstep(0.0,0.28,h)); c = mix(c, top, smoothstep(0.22,0.9,h));
            float s = max(dot(normalize(vP), normalize(sunDir)),0.0);
            c += sunCol * (pow(s,900.0)*2.2*sunSize + pow(s,40.0)*0.35 + pow(s,6.0)*0.12);
            gl_FragColor = vec4(c,1.0);} `,
      });
      this.sky = new T.Mesh(new T.SphereGeometry(125, 32, 20), mat);
      this.sky.renderOrder = -10; this.scene.add(this.sky);

      // estrelas
      const n = 520, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const u = Math.random() * Math.PI * 2, v = Math.acos(rand(0.05, 1));
        pos[i * 3] = Math.cos(u) * Math.sin(v) * 118; pos[i * 3 + 1] = Math.cos(v) * 118; pos[i * 3 + 2] = Math.sin(u) * Math.sin(v) * 118;
      }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3));
      this.starMat = new T.PointsMaterial({ color: '#ffffff', size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
      this.starPts = new T.Points(sg, this.starMat); this.scene.add(this.starPts);

      // nuvens
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d');
      [[64, 70, 40], [38, 78, 28], [92, 76, 30], [64, 56, 28]].forEach(([cx, cy, r]) => {
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
      });
      const tex = new T.CanvasTexture(c);
      this.clouds = [];
      for (let i = 0; i < 11; i++) {
        const m = new T.SpriteMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
        const s = new T.Sprite(m); const w = rand(16, 30);
        s.scale.set(w, w * 0.5, 1); s.position.set(rand(-90, 90), rand(26, 46), rand(-90, 40));
        s.userData.v = rand(0.4, 1.1); this.scene.add(s); this.clouds.push(s);
      }
    }

    applyTime(mode, silent) {
      const P = {
        day: { top: '#4f93d6', mid: '#9fd0ee', bot: '#d4e8f3', sun: '#fff2cc', stars: 0, cloud: '#ffffff', co: 0.92, env: 1.0 },
        sunset: { top: '#4b5f9e', mid: '#e8a07c', bot: '#f6c9a2', sun: '#ffb070', stars: 0.1, cloud: '#ffc9a8', co: 0.85, env: 0.75 },
        night: { top: '#050c1c', mid: '#0f1d36', bot: '#1c2c44', sun: '#cfe0ff', stars: 1, cloud: '#46587a', co: 0.5, env: 0.35 },
      }[mode] || null;
      if (!P) return;
      this.mode = mode;
      this.skyU.top.value.set(P.top); this.skyU.mid.value.set(P.mid); this.skyU.bot.value.set(P.bot);
      this.skyU.sunCol.value.set(P.sun); this.skyU.sunDir.value.copy(this.app.sunLight.position).normalize();
      this.skyU.sunSize.value = mode === 'night' ? 0.55 : 1.0;
      this.targetStars = P.stars;
      this.clouds.forEach((s) => { s.material.color.set(P.cloud); s.material.opacity = P.co; });
      this.scene.background.set(P.bot); this.scene.fog.color.set(P.bot);
      this.rim.intensity = mode === 'night' ? 0.05 : mode === 'sunset' ? 0.35 : 0.22;
      this._updateEnv(P.env);
      this.app.renderer.toneMappingExposure = mode === 'night' ? 0.62 : mode === 'sunset' ? 0.92 : 1.02;
      if (this.fireflies) this.fireflies.visible = mode === 'night';
      if (this.birds) this.birds.visible = mode !== 'night';
      if (this.butterflies) this.butterflies.visible = mode !== 'night';
      this.root && this.root.classList.toggle('night', mode === 'night');
    }

    _updateEnv(intensity) {
      // Mantém a iluminação original (hemisfério + sol): a luz por imagem (PMREM) escurecia os materiais do r128.
      this._envIntensity = intensity;
    }

    /* ---- vida na cidade ---- */
    _wing(color) {
      const sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0.5, 0.18); sh.lineTo(0.38, -0.16); sh.lineTo(0, 0);
      const m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
      m.rotation.x = -Math.PI / 2; return m;
    }

    _buildLife() {
      // pássaros
      this.birds = new T.Group(); this.scene.add(this.birds); this.birdList = [];
      for (let i = 0; i < 12; i++) {
        const b = new T.Group(), l = this._wing('#2d3a46'), r = this._wing('#2d3a46');
        r.scale.x = -1; b.add(l); b.add(r); b.scale.setScalar(0.55);
        this.birds.add(b);
        this.birdList.push({ b, l, r, a: rand(0, 6.28), rad: rand(10, 30), h: rand(8, 15), sp: rand(0.18, 0.4) * (Math.random() < 0.5 ? -1 : 1), ph: rand(0, 6) });
      }
      // borboletas
      this.butterflies = new T.Group(); this.scene.add(this.butterflies); this.flyList = [];
      const cols = ['#ff8fb1', '#ffc23d', '#8fd3ff', '#b58cff', '#ffffff', '#ff9d5c'];
      for (let i = 0; i < 8; i++) {
        const b = new T.Group(), c = cols[i % cols.length], l = this._wing(c), r = this._wing(c);
        r.scale.x = -1; b.add(l); b.add(r); b.scale.setScalar(0.32); this.butterflies.add(b);
        this.flyList.push({ b, l, r, cx: rand(-5, 5), cz: rand(-5, 5), a: rand(0, 6), ph: rand(0, 6), rad: rand(1.2, 3.2) });
      }
      // balão de ar quente
      const bal = new T.Group();
      const stripes = ['#ff6f9c', '#ffc23d', '#43d1a8', '#5fb3ff'];
      for (let i = 0; i < 8; i++) {
        const seg = new T.Mesh(new T.SphereGeometry(1.5, 12, 14, (i / 8) * Math.PI * 2, Math.PI / 4), std(stripes[i % 4], { side: T.DoubleSide, roughness: 0.6 }));
        seg.scale.y = 1.2; bal.add(seg);
      }
      const bas = new T.Mesh(new T.BoxGeometry(0.5, 0.4, 0.5), std('#8d6242')); bas.position.y = -2.2; bal.add(bas);
      [[-0.2, -0.2], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2]].forEach(([x, z]) => { const rp = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 1.7, 4), std('#444')); rp.position.set(x * 2, -1.4, z * 2); bal.add(rp); });
      bal.scale.setScalar(1.3); this.balloon = bal; this.scene.add(bal);
      // barquinhos nos canais
      this.boats = [];
      const canal = []; this.app.baseGrid.forEach((v, k) => { if (v === 'canal') canal.push(k.split(',').map(Number)); });
      this.canalSet = new Set(canal.map(([x, z]) => x + ',' + z));
      for (let i = 0; i < Math.min(3, canal.length ? 3 : 0); i++) {
        const [gx, gz] = canal[Math.floor(Math.random() * canal.length)];
        const g = new T.Group();
        const hull = new T.Mesh(new T.BoxGeometry(0.36, 0.14, 0.8), std(['#e5533d', '#3f8fd8', '#f5b82e'][i], { roughness: 0.5 })); hull.position.y = 0.07; g.add(hull);
        const mast = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.7, 5), std('#8d6242')); mast.position.y = 0.45; g.add(mast);
        const sail = new T.Mesh(new T.PlaneGeometry(0.4, 0.5), std('#ffffff', { side: T.DoubleSide })); sail.position.set(0.2, 0.5, 0); sail.rotation.y = Math.PI / 2; g.add(sail);
        g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        this.scene.add(g);
        this.boats.push({ g, gx, gz, tx: gx, tz: gz, p: 1, sp: rand(0.25, 0.4), ph: rand(0, 6) });
      }
      // vaga-lumes
      const n = 70, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = rand(-13, 13); pos[i * 3 + 1] = rand(0.4, 3.2); pos[i * 3 + 2] = rand(-13, 13); }
      const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(pos, 3));
      this.fireflies = new T.Points(fg, new T.PointsMaterial({ color: '#d8ff7a', size: 0.16, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false }));
      this.fireflies.visible = false; this.scene.add(this.fireflies);
      this.fireBase = pos.slice();
    }

    _gw(gx, gz) { const G = 18, C = 2; return { x: (gx - G / 2 + 0.5) * C, z: (gz - G / 2 + 0.5) * C }; }

    _updateLife(dt, t) {
      const calm = this.app.reducedMotion || this.app.paused;
      if (calm) return;
      this.birdList.forEach((o) => {
        o.a += o.sp * dt;
        o.b.position.set(Math.cos(o.a) * o.rad, o.h + Math.sin(t * 0.7 + o.ph) * 0.6, Math.sin(o.a) * o.rad);
        o.b.rotation.y = -o.a + (o.sp > 0 ? 0 : Math.PI);
        const f = Math.sin(t * 9 + o.ph) * 0.6; o.l.rotation.z = f; o.r.rotation.z = -f;
      });
      this.flyList.forEach((o) => {
        o.a += dt * 0.7;
        o.b.position.set(o.cx + Math.cos(o.a) * o.rad, 1.0 + Math.sin(t * 2 + o.ph) * 0.35 + 0.5, o.cz + Math.sin(o.a * 1.3) * o.rad);
        o.b.rotation.y = -o.a;
        const f = Math.sin(t * 18 + o.ph) * 0.8; o.l.rotation.z = f; o.r.rotation.z = -f;
      });
      const bt = t * 0.05; this.balloon.position.set(Math.cos(bt) * 30, 17 + Math.sin(t * 0.4) * 0.8, Math.sin(bt) * 24 - 6);
      this.balloon.rotation.y = t * 0.1;
      this.boats.forEach((b) => {
        b.p += dt * b.sp;
        if (b.p >= 1) {
          b.gx = b.tx; b.gz = b.tz; b.p = 0;
          const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [b.gx + dx, b.gz + dz]).filter(([x, z]) => this.canalSet.has(x + ',' + z));
          if (n.length) { const [x, z] = n[Math.floor(Math.random() * n.length)]; b.tx = x; b.tz = z; }
        }
        const p0 = this._gw(b.gx, b.gz), p1 = this._gw(b.tx, b.tz);
        b.g.position.set(p0.x + (p1.x - p0.x) * b.p, 0.1 + Math.sin(t * 2 + b.ph) * 0.02, p0.z + (p1.z - p0.z) * b.p);
        if (Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.1) b.g.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z) + Math.PI / 2 * 0;
        b.g.rotation.z = Math.sin(t * 1.5 + b.ph) * 0.05;
      });
      if (this.fireflies.visible) {
        const p = this.fireflies.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          p.setXYZ(i, this.fireBase[i * 3] + Math.sin(t * 0.6 + i) * 0.6, this.fireBase[i * 3 + 1] + Math.sin(t * 0.9 + i * 2) * 0.4, this.fireBase[i * 3 + 2] + Math.cos(t * 0.5 + i) * 0.6);
        }
        p.needsUpdate = true; this.fireflies.material.opacity = 0.6 + Math.sin(t * 3) * 0.3;
      }
      this.clouds.forEach((s) => { s.position.x += dt * s.userData.v; if (s.position.x > 100) s.position.x = -100; });
    }

    /* ---- clima ---- */
    _buildWeather() {
      const N = 900, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { pos[i * 3] = rand(-22, 22); pos[i * 3 + 1] = rand(0, 22); pos[i * 3 + 2] = rand(-22, 22); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      this.wMat = new T.PointsMaterial({ color: '#cfe6ff', size: 0.12, transparent: true, opacity: 0.8, depthWrite: false });
      this.wPts = new T.Points(geo, this.wMat); this.wPts.visible = false; this.wPts.frustumCulled = false; this.scene.add(this.wPts);
      // confete
      const M = 260, cp = new Float32Array(M * 3), cc = new Float32Array(M * 3), pal = ['#ff6f9c', '#ffc23d', '#43d1a8', '#5fb3ff', '#b58cff'].map((c) => new T.Color(c));
      for (let i = 0; i < M; i++) { cp[i * 3 + 1] = -50; const c = pal[i % 5]; cc.set([c.r, c.g, c.b], i * 3); }
      const cg = new T.BufferGeometry(); cg.setAttribute('position', new T.BufferAttribute(cp, 3)); cg.setAttribute('color', new T.BufferAttribute(cc, 3));
      this.confetti = new T.Points(cg, new T.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, depthWrite: false }));
      this.confetti.frustumCulled = false; this.scene.add(this.confetti); this.confVel = new Float32Array(M * 3); this.confLife = 0;
    }

    setWeather(w) {
      this.weather = w; this.wPts.visible = w !== 'none';
      if (w === 'rain') { this.wMat.size = 0.09; this.wMat.color.set('#a9cdf0'); } else if (w === 'snow') { this.wMat.size = 0.2; this.wMat.color.set('#ffffff'); }
      const label = { none: 'Tempo aberto', rain: 'Chuvinha gostosa', snow: 'Neve macia' }[w];
      this.app.audio.caption && this.app.audio.caption('Clima: ' + label + '.');
      this.app.audio.playTone && this.app.audio.playTone(w === 'rain' ? 300 : 520, 0.2, 'sine', '');
    }

    burst() {
      const p = this.confetti.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(i, rand(-2, 2), rand(4, 6), rand(-2, 2));
        this.confVel[i * 3] = rand(-4, 4); this.confVel[i * 3 + 1] = rand(2, 8); this.confVel[i * 3 + 2] = rand(-4, 4);
      }
      this.confLife = 4;
    }

    _updateWeather(dt) {
      if (this.wPts.visible) {
        const p = this.wPts.geometry.attributes.position, rain = this.weather === 'rain', tg = this.app.cameraRig.target;
        for (let i = 0; i < p.count; i++) {
          let y = p.getY(i) - dt * (rain ? 16 : 2.2);
          let x = p.getX(i) + (rain ? 0 : Math.sin(this.t + i) * dt * 0.6);
          if (y < 0) { y = 22; x = tg.x + rand(-22, 22); p.setZ(i, tg.z + rand(-22, 22)); }
          p.setXYZ(i, x, y, p.getZ(i));
        }
        p.needsUpdate = true;
      }
      if (this.confLife > 0) {
        this.confLife -= dt; const p = this.confetti.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          this.confVel[i * 3 + 1] -= dt * 9;
          p.setXYZ(i, p.getX(i) + this.confVel[i * 3] * dt, p.getY(i) + this.confVel[i * 3 + 1] * dt, p.getZ(i) + this.confVel[i * 3 + 2] * dt);
        }
        p.needsUpdate = true;
        if (this.confLife <= 0) { for (let i = 0; i < p.count; i++) p.setY(i, -50); p.needsUpdate = true; }
      }
    }

    /* ---- interação ---- */
    _hookClicks() {
      const dom = this.app.renderer.domElement, ray = new T.Raycaster(), v = new T.Vector2();
      let down = null;
      dom.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
      dom.addEventListener('pointerup', (e) => {
        if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
        const r = dom.getBoundingClientRect();
        v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(v, this.app.camera);
        const meshes = this.app.traffic.agents.map((a) => a.mesh);
        const hit = ray.intersectObjects(meshes, true)[0];
        if (hit) {
          const a = this.app.traffic.agents.find((ag) => { let o = hit.object; while (o) { if (o === ag.mesh) return true; o = o.parent; } return false; });
          if (a) { this._honk(a); }
        }
      });
    }

    _honk(a) {
      const au = this.app.audio; au.playTone && au.playTone(392, 0.12, 'square', 'Pi-pi! Olá!');
      setTimeout(() => au.playTone && au.playTone(523, 0.18, 'square', ''), 130);
      a.mesh.userData.hop = 0.6;
    }

    /* ---- missões ---- */
    _missions() {
      const it = this.app.items.filter((i) => !this._baseIds.has(i.id)), count = (f) => it.filter(f).length;
      const homes = (i) => /^house_|landmark_dome/.test(i.type);
      return [
        { id: 'casas', t: 'Construa 3 casas', n: count(homes), g: 3 },
        { id: 'verde', t: 'Plante 3 árvores ou canteiros', n: count((i) => i.type === 'tree_oak' || i.type === 'flower_bed'), g: 3 },
        { id: 'ponte', t: 'Construa uma ponte sobre o canal', n: count((i) => i.type === 'bridge_stone'), g: 1 },
        { id: 'parque', t: 'Coloque um parquinho', n: count((i) => i.type === 'playground'), g: 1 },
        { id: 'escola', t: 'Coloque uma escolinha e uma fonte', n: Math.min(1, count((i) => i.type === 'school')) + Math.min(1, count((i) => i.type === 'fountain')), g: 2 },
        { id: 'rede', t: 'Conecte 6 lugares novos à rede', n: Math.max(0, (this.app.connectivity.connectedPlaces || 0) - this._baseConn), g: 6 },
      ];
    }

    _checkMissions() {
      if (!this.panel) return;
      let newly = 0;
      const list = this._missions();
      list.forEach((m) => { if (m.n >= m.g && !this.stars[m.id]) { this.stars[m.id] = 1; newly++; } });
      if (newly) {
        store.set('cidade.estrelas', this.stars); this.burst();
        const au = this.app.audio; [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => au.playTone && au.playTone(f, 0.22, 'triangle', i === 0 ? 'Missão cumprida! Você ganhou uma estrela!' : ''), i * 110));
      }
      this._renderMissions(list);
    }

    _renderMissions(list) {
      const done = Object.keys(this.stars).length;
      this.starBadge.textContent = '⭐ ' + done + '/' + list.length;
      this.panelBody.innerHTML = list.map((m) => {
        const ok = !!this.stars[m.id];
        return '<div class="kx-m' + (ok ? ' ok' : '') + '"><span class="kx-s">' + (ok ? '⭐' : '☆') + '</span><div><b>' + m.t + '</b><div class="kx-bar"><i style="width:' +
          Math.min(100, (m.n / m.g) * 100) + '%"></i></div></div><em>' + Math.min(m.n, m.g) + '/' + m.g + '</em></div>';
      }).join('') + (done === list.length ? '<p class="kx-win">🎉 Parabéns, prefeito(a)! A cidade está maravilhosa!</p>' : '') +
        '<button type="button" class="kx-reset">Recomeçar missões</button>';
      const rb = this.panelBody.querySelector('.kx-reset'); if (rb) rb.onclick = () => { this.stars = {}; store.set('cidade.estrelas', this.stars); this._checkMissions(); };
    }

    /* ---- interface ---- */
    _buildUI() {
      const root = document.createElement('div'); root.className = 'kx'; this.root = root;
      root.innerHTML = `
        <button type="button" class="kx-b" data-a="missions" title="Missões"><span class="kx-i">⭐</span><span class="kx-l" id="kx-stars">⭐ 0/6</span></button>
        <button type="button" class="kx-b" data-a="photo" title="Tirar foto da cidade"><span class="kx-i">📸</span><span class="kx-l">Foto</span></button>
        <button type="button" class="kx-b" data-a="weather" title="Mudar o clima"><span class="kx-i">🌦</span><span class="kx-l" id="kx-w">Clima</span></button>
        <button type="button" class="kx-b" data-a="cycle" title="Ciclo automático dia e noite"><span class="kx-i">🔄</span><span class="kx-l" id="kx-c">Ciclo</span></button>
        <button type="button" class="kx-b" data-a="follow" title="Seguir um passageiro"><span class="kx-i">🚌</span><span class="kx-l" id="kx-f">Seguir</span></button>
        <button type="button" class="kx-b" data-a="party" title="Festa!"><span class="kx-i">🎉</span><span class="kx-l">Festa</span></button>
        <aside class="kx-panel" id="kx-panel" hidden><header><b>⭐ Missões da Cidade</b><button type="button" class="kx-x" aria-label="Fechar">✕</button></header><div id="kx-body"></div></aside>
        <div class="kx-vig" aria-hidden="true"></div>`;
      document.body.appendChild(root);
      this.panel = root.querySelector('#kx-panel'); this.panelBody = root.querySelector('#kx-body'); this.starBadge = root.querySelector('#kx-stars');
      const modes = ['none', 'rain', 'snow'], names = { none: 'Clima', rain: '☔ Chuva', snow: '❄ Neve' };
      root.addEventListener('click', (e) => {
        const b = e.target.closest('.kx-b'); if (b) {
          const a = b.dataset.a;
          if (a === 'missions') { this.panel.hidden = !this.panel.hidden; this._checkMissions(); }
          else if (a === 'photo') this.photo();
          else if (a === 'weather') { const n = modes[(modes.indexOf(this.weather) + 1) % 3]; this.setWeather(n); root.querySelector('#kx-w').textContent = names[n]; }
          else if (a === 'cycle') { this.autoCycle = !this.autoCycle; this.cycleTimer = 0; b.classList.toggle('on', this.autoCycle); root.querySelector('#kx-c').textContent = this.autoCycle ? 'Ciclo ✓' : 'Ciclo'; }
          else if (a === 'follow') this.toggleFollow(b);
          else if (a === 'party') { this.burst(); this.app.audio.playTone && [523, 659, 784].forEach((f, i) => setTimeout(() => this.app.audio.playTone(f, 0.2, 'triangle', i ? '' : 'Festa na cidade!'), i * 120)); }
        }
        if (e.target.closest('.kx-x')) this.panel.hidden = true;
      });
      this._checkMissions();
    }

    toggleFollow(btn) {
      const ags = this.app.traffic.agents;
      if (!ags.length) return;
      this.follow = this.follow >= ags.length - 1 && this.following ? -1 : this.follow + 1;
      this.following = this.follow >= 0;
      btn.classList.toggle('on', this.following);
      this.root.querySelector('#kx-f').textContent = this.following ? 'Passageiro ' + (this.follow + 1) : 'Seguir';
      if (this.following) this.app.cameraRig.desiredRadius = 11;
    }

    photo() {
      const app = this.app; app.renderer.render(app.scene, app.camera);
      const a = document.createElement('a'); a.download = 'minha-cidade.png'; a.href = app.renderer.domElement.toDataURL('image/png');
      document.body.appendChild(a); a.click(); a.remove();
      app.audio.playTone && app.audio.playTone(880, 0.1, 'square', 'Foto salva!');
    }

    /* ---- loop ---- */
    _loop(now) {
      requestAnimationFrame(this._loop);
      if (document.hidden) { this.last = now; return; }
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
      const t = this.t;
      this.starMat.opacity += ((this.targetStars ?? 0) - this.starMat.opacity) * Math.min(1, dt * 1.5);
      this._updateLife(dt, t); this._updateWeather(dt);
      this.app.itemMeshes.forEach((m) => { if (m.userData.tick && !this.app.reducedMotion) m.userData.tick(t); });
      this.app.traffic.agents.forEach((a) => { if (a.mesh.userData.hop > 0) { a.mesh.userData.hop -= dt * 2; a.mesh.position.y = 0.12 + Math.sin(Math.max(0, a.mesh.userData.hop) * Math.PI) * 0.35; } });
      if (this.following) { const a = this.app.traffic.agents[this.follow]; if (a) this.app.cameraRig.desiredTarget.set(a.mesh.position.x, 0.6, a.mesh.position.z); }
      if (this.autoCycle) {
        this.cycleTimer += dt;
        if (this.cycleTimer > 22) { this.cycleTimer = 0; const o = ['day', 'sunset', 'night'], n = o[(o.indexOf(this.mode) + 1) % 3]; this.app.setTimeOfDay(n); }
      }
      this.sky.position.copy(this.app.camera.position);
      this.starPts.position.copy(this.app.camera.position);
    }
  }

  window.addEventListener('load', () => {
    const wait = (n) => {
      const app = window._cidadeApp;
      if (app && app.scene && app.traffic && app.itemMeshes) {
        try { window._kidsEnhancer = new Enhancer(app); } catch (e) { console.error('Melhorias infantis falharam:', e); }
      } else if (n > 0) setTimeout(() => wait(n - 1), 100);
    };
    wait(50);
  });
})();

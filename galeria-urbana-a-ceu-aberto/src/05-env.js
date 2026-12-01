/* ===== LightingSystem + WeatherSystem + movimento ambiental ===== */
const Env = {
  hour: 15.4, wind: 0.45, rain: 0, rainTarget: 0, wet: 0, motion: reducedMotion ? 0.25 : 1, shadowDirty: true,
  init(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.sun = new THREE.DirectionalLight(0xffe2b8, 3.5); this.sun.castShadow = true;
    const sc = this.sun.shadow; sc.camera.left = -15; sc.camera.right = 15; sc.camera.top = 15; sc.camera.bottom = -15; sc.camera.near = 1; sc.camera.far = 60;
    sc.mapSize.set(2048, 2048); sc.bias = -0.0003; sc.normalBias = 0.028; sc.autoUpdate = false;
    this.sun.target.position.set(0, 1, -4); scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcd4ee, 0x7a5236, 0.9); scene.add(this.hemi);
    this.bounce = new THREE.DirectionalLight(0xffc99a, 0.35); this.bounce.position.set(-4, 1.5, 3); scene.add(this.bounce);
    scene.fog = new THREE.FogExp2(0xc9b9a2, 0.012);
    const skyCanvas = canvasOf(4, 256); this.skyCtx = skyCanvas.getContext('2d'); this.skyTex = new THREE.CanvasTexture(skyCanvas); this.skyTex.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), new THREE.MeshBasicMaterial({ map: this.skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    scene.add(dome); this.dome = dome;
    this.initParticles(scene); this.setHour(this.hour);
  },
  async buildEnvironment() {
    try {
      const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene();
      const c = canvasOf(512, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#7fa9d6'); gr.addColorStop(0.46, '#e9dcc4'); gr.addColorStop(0.54, '#6e5a49'); gr.addColorStop(1, '#2c231c'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 40; i++) { g.fillStyle = i % 3 ? '#8a6a54' : '#c9a877'; g.fillRect(i * 13, 100 + rnd() * 20, 10, 50); }
      const t = canvasTex(c); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
      const rt = pm.fromScene(s, 0.02); this.scene.environment = rt.texture; this.setHour(this.hour);
    } catch (e) { console.warn('Mapa de ambiente indisponível', e); }
  },
  setHour(h) {
    this.hour = h;
    const day = smooth(5.6, 7.2, h) * (1 - smooth(17.6, 19.0, h)), t = clamp((h - 6) / 12, 0, 1);
    const low = 1 - Math.sin(t * Math.PI);                     // 0 ao meio-dia, 1 no horizonte
    const elev = lerp(0.62, 1.22, Math.sin(t * Math.PI));
    const side = h < 11 ? -1 : 1;                                // manhã vem de um lado, tarde do outro
    const dir = V3(side * Math.cos(elev), Math.sin(elev), lerp(0.55, -0.35, t) * Math.cos(elev) + 0.18).normalize();
    this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 28);
    const warm = new THREE.Color(0xff9a4d), noon = new THREE.Color(0xfff1dc);
    this.sun.color.copy(noon).lerp(warm, smooth(0.25, 0.9, low));
    const cloud = 1 - this.rain * 0.82;
    this.sun.intensity = 4.1 * day * cloud;
    this.hemi.intensity = lerp(0.28, 1.15, day) * (1 - this.rain * 0.15);
    this.hemi.color.set(0x38507e).lerp(new THREE.Color(0xc2d8ee), day);
    this.hemi.groundColor.set(0x1c1612).lerp(new THREE.Color(0x8a5c3c), day);
    this.bounce.intensity = 0.55 * day * cloud;
    const night = 1 - day, dusk = smooth(0.55, 0.95, low) * day;
    const top = new THREE.Color(0x0b1226).lerp(new THREE.Color(0x5e93c9), day).lerp(new THREE.Color(0x68707a), this.rain * day);
    const hor = new THREE.Color(0x1d2540).lerp(new THREE.Color(0xe8dcc2), day).lerp(new THREE.Color(0xeb9a62), dusk * 0.8).lerp(new THREE.Color(0x9aa0a2), this.rain * day);
    const gr = this.skyCtx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.5, '#' + hor.getHexString()); gr.addColorStop(1, '#' + hor.getHexString());
    this.skyCtx.fillStyle = gr; this.skyCtx.fillRect(0, 0, 4, 256); this.skyTex.needsUpdate = true;
    this.scene.fog.color.copy(hor).multiplyScalar(0.82); this.scene.fog.density = 0.009 + this.rain * 0.018;
    this.scene.environmentIntensity = lerp(0.12, 0.42, day);
    const lampOn = clamp(night + this.rain * 0.45 + dusk * 0.5, 0, 1);
    for (const L of Motion.pointLights) L.intensity = L.userData.base * lampOn * 1.6;
    if (M.lampGlow) { M.lampGlow.emissiveIntensity = 0.08 + lampOn * 3.2; M.windowGlow.emissiveIntensity = night * 1.1; }
    this.shadowDirty = true; this.night = night;
  },
  initParticles(scene) {
    const n = 1100, pos = new Float32Array(n * 6); this.drops = [];
    for (let i = 0; i < n; i++) this.drops.push({ x: R(-4.2, 4.2), y: R(0, 9), z: R(-16, 10), v: R(7, 10) });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfdde6, transparent: true, opacity: 0.34, depthWrite: false }));
    this.rainMesh.frustumCulled = false; this.rainMesh.visible = false; scene.add(this.rainMesh);
    this.motes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.006), new THREE.MeshBasicMaterial({ color: 0xffe9c4, transparent: true, opacity: 0.55, depthWrite: false }), 220);
    this.moteData = Array.from({ length: 220 }, () => ({ x: R(-2.4, 2.4), y: R(0.2, 4), z: R(-14, 8), p: R(0, 6) }));
    this.motes.frustumCulled = false; scene.add(this.motes);
    const lg = leafGeometry('broad'); lg.translate(0, -0.5, 0);
    this.falling = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({ color: 0xb07a2c, roughness: 0.9, side: THREE.DoubleSide }), 26);
    this.fallData = Array.from({ length: 26 }, () => ({ x: R(-2.2, 2.2), y: R(0.2, 6), z: R(-14, 8), p: R(0, 6), s: R(0.05, 0.1) }));
    this.falling.frustumCulled = false; scene.add(this.falling);
    this.splashes = [];
    // poças: reflexo por mapa de ambiente (não é reflexão planar)
    const pc = canvasOf(256, 256), pg = pc.getContext('2d');
    for (let i = 0; i < 70; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 70, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.7, gr = pg.createRadialGradient(x, y, 2, x, y, R(18, 46)); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); pg.fillStyle = gr; pg.fillRect(0, 0, 256, 256); }
    const pt = new THREE.CanvasTexture(pc);
    this.puddleMat = new THREE.MeshStandardMaterial({ color: 0x1d1a15, roughness: 0.03, metalness: 0.75, alphaMap: pt, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 2.2 });
    for (const [x, z, s] of [[-1.25, 3.2, 1.6], [1.15, -2.3, 1.25], [-0.9, -7.4, 1.0], [1.7, -11.6, 2.1], [-1.6, -13.9, 1.4], [0.9, 6.8, 1.1]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 1.5), this.puddleMat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.004, z); scene.add(m); }
  },
  setRain(on) { this.rainTarget = on ? 1 : 0; Bus.emit('weather:rain', on); },
  update(dt, t, frame) {
    if (Math.abs(this.rain - this.rainTarget) > 0.001) {
      this.rain = this.rainTarget > this.rain ? Math.min(1, this.rain + dt * 0.45) : Math.max(0, this.rain - dt * 0.45);
      this.setHour(this.hour);
    }
    // piso molha rápido e seca devagar
    this.wet = this.rain > this.wet ? Math.min(this.rain, this.wet + dt * 0.18) : Math.max(this.rain, this.wet - dt * 0.025);
    if (M.floor) { M.floor.roughness = lerp(1, 0.34, this.wet); M.floor.color.setScalar(lerp(1, 0.56, this.wet)); M.concreteOld.roughness = lerp(1, 0.55, this.wet); }
    this.puddleMat.opacity = 0.18 + this.wet * 0.72;
    const wind = this.wind * this.motion;
    const gust = 0.65 + 0.35 * Math.sin(t * 0.73) * Math.sin(t * 0.29 + 1.4);
    for (const p of Motion.plants) { p.grp.rotation.z = Math.sin(t * 1.6 + p.phase) * p.amp * wind * gust * 2; p.grp.rotation.x = Math.sin(t * 2.1 + p.phase * 1.7) * p.amp * wind * gust; }
    for (const c of Motion.cloths) {
      const a = c.m.geometry.attributes.position, b = c.base;
      for (let i = 0; i < a.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], k = Math.pow(-y / c.h, 1.4); a.setZ(i, (Math.sin(t * 3.1 + x * 5 + y * 3 + c.phase) * 0.065 + 0.16 * gust) * k * wind * 1.7); a.setY(i, y + k * wind * 0.05 * gust); }
      a.needsUpdate = true; if (frame % 3 === 0) c.m.geometry.computeVertexNormals();
    }
    const d = this._d ||= new THREE.Object3D();
    this.motes.visible = this.rain < 0.2 && this.sun.intensity > 0.5 && this.motion > 0.3;
    if (this.motes.visible) { this.moteData.forEach((m, i) => { d.position.set(m.x + Math.sin(t * 0.22 + m.p) * 0.3, m.y + Math.sin(t * 0.35 + m.p * 2) * 0.18, m.z + Math.cos(t * 0.18 + m.p) * 0.3); d.rotation.set(0, 0, 0); d.scale.setScalar(0.5 + 0.5 * Math.abs(Math.sin(t * 0.9 + m.p))); d.updateMatrix(); this.motes.setMatrixAt(i, d.matrix); }); this.motes.instanceMatrix.needsUpdate = true; }
    this.fallData.forEach((f, i) => {
      f.y -= dt * (0.22 + 0.15 * Math.abs(Math.sin(t + f.p))) * this.motion; f.x += Math.sin(t * 1.3 + f.p) * dt * 0.35 * wind; f.z -= dt * wind * 0.45 * gust;
      if (f.y < 0.02 || f.z < -15.8) { f.y = R(3.8, 6.5); f.x = R(-2.2, 2.2); f.z = R(-12, 9); }
      d.position.set(f.x, f.y, f.z); d.rotation.set(t * 1.2 + f.p, f.p, Math.sin(t * 2 + f.p)); d.scale.setScalar(f.s); d.updateMatrix(); this.falling.setMatrixAt(i, d.matrix);
    });
    this.falling.instanceMatrix.needsUpdate = true;
    this.rainMesh.visible = this.rain > 0.02;
    if (this.rainMesh.visible) {
      const a = this.rainMesh.geometry.attributes.position, count = Math.floor(this.drops.length * this.rain * (this.particleScale || 1));
      this.rainMesh.geometry.setDrawRange(0, count * 2);
      for (let i = 0; i < count; i++) { const r = this.drops[i]; r.y -= r.v * dt; r.z -= wind * dt * 2; if (r.y < 0) { r.y = R(7, 9); r.z = R(-16, 10); r.x = R(-4.2, 4.2); } a.setXYZ(i * 2, r.x, r.y, r.z); a.setXYZ(i * 2 + 1, r.x, r.y + 0.24, r.z + wind * 0.06); }
      a.needsUpdate = true;
    }
  },
};

/* ===== AudioManager: síntese procedural original (Web Audio), ligada só após gesto ===== */
const Sound = {
  ctx: null, on: false, buses: {}, levels: store.get('audio', { ambiente: 0.45, passaros: 0.5, chuva: 0.6, ferramentas: 0.55 }),
  start() {
    if (this.ctx) { this.ctx.resume(); this.on = true; return true; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    const ctx = this.ctx = new AC(); this.master = ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(ctx.destination);
    for (const k of Object.keys(this.levels)) { const g = ctx.createGain(); g.gain.value = this.levels[k]; g.connect(this.master); this.buses[k] = g; }
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noise = buf;
    const loop = (type, freq, q, vol, bus) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(this.buses[bus]); s.start(0, Math.random() * 2); return { f, g }; };
    this.windN = loop('bandpass', 380, 0.6, 0.07, 'ambiente');
    this.trafficN = loop('lowpass', 140, 0.7, 0.2, 'ambiente');
    this.rainN = loop('highpass', 1700, 0.3, 0, 'chuva'); this.rainLow = loop('bandpass', 520, 0.8, 0, 'chuva');
    this.sprayN = loop('highpass', 3600, 0.5, 0, 'ferramentas'); this.brushN = loop('bandpass', 900, 1.2, 0, 'ferramentas');
    this.on = true; return true;
  },
  stop() { this.on = false; this.ctx?.suspend(); },
  setLevel(k, v) { this.levels[k] = v; store.set('audio', this.levels); if (this.buses[k]) this.buses[k].gain.value = v; },
  tool(kind, active) { if (!this.on) return; const t = this.ctx.currentTime; this.sprayN.g.gain.setTargetAtTime(active && (kind === 'spray' || kind === 'stencil') ? 0.13 : 0, t, 0.03); this.brushN.g.gain.setTargetAtTime(active && (kind === 'brush' || kind === 'roller' || kind === 'erase') ? 0.11 : 0, t, 0.04); },
  tone(freq, to, dur, vol, bus, type = 'sine', delay = 0) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay; o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(this.buses[bus]); o.start(t); o.stop(t + dur + 0.02); },
  rattle() { if (!this.on) return; for (let i = 0; i < 5; i++) this.tone(1900 + Math.random() * 900, 900, 0.035, 0.07, 'ferramentas', 'triangle', i * 0.065); },
  update(dt) {
    if (!this.on) return; const t = this.ctx.currentTime;
    this.windN.g.gain.setTargetAtTime(0.03 + Env.wind * 0.12, t, 0.5); this.windN.f.frequency.setTargetAtTime(300 + Math.sin(t * 0.4) * 120 + Env.wind * 200, t, 0.5);
    this.rainN.g.gain.setTargetAtTime(Env.rain * 0.16, t, 0.3); this.rainLow.g.gain.setTargetAtTime(Env.rain * 0.12, t, 0.3);
    this.nextBird = (this.nextBird ?? 2) - dt;
    if (this.nextBird < 0) { this.nextBird = 2 + Math.random() * 7; if (Env.rain < 0.3 && Env.night < 0.5) { const f = 2100 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) this.tone(f, f * (Math.random() < 0.5 ? 1.45 : 0.7), 0.09, 0.05, 'passaros', 'sine', i * 0.13); } else if (Env.night > 0.5) for (let i = 0; i < 9; i++) this.tone(4300, 4200, 0.03, 0.018, 'passaros', 'sine', i * 0.055); }
  },
};

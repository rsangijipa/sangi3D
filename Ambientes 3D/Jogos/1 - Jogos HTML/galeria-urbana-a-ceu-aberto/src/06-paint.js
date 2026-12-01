/* ===== PaintSystem: camadas de pigmento por parede, ferramentas, escorrimento, desfazer e histórico ===== */
const LAYERS = [{ id: 0, name: 'Fundo', visible: true, opacity: 1 }, { id: 1, name: 'Traço', visible: true, opacity: 1 }, { id: 2, name: 'Detalhe', visible: true, opacity: 1 }];
const TOOL_NAMES = { spray: 'Spray', brush: 'Pincel', roller: 'Rolo', stencil: 'Estêncil', erase: 'Solvente', pick: 'Conta-gotas', look: 'Navegar', clear: 'Limpar parede' };

const STENCILS = {
  vitoria: { name: 'Vitória-régia', draw(g) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 0.47, -1.3, 4.38); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 0.022; for (let i = 0; i < 11; i++) { const a = -1.1 + i * 0.52; g.beginPath(); g.moveTo(Math.cos(a) * 0.09, Math.sin(a) * 0.09); g.lineTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4); g.stroke(); } g.beginPath(); g.arc(0, 0, 0.06, 0, 7); g.fill(); } },
  peixe: { name: 'Peixe do rio', draw(g) { g.beginPath(); g.moveTo(-0.34, 0); g.bezierCurveTo(-0.15, -0.33, 0.26, -0.28, 0.46, 0); g.bezierCurveTo(0.26, 0.28, -0.15, 0.33, -0.34, 0); g.fill(); g.beginPath(); g.moveTo(-0.3, 0); g.lineTo(-0.49, -0.22); g.lineTo(-0.43, 0); g.lineTo(-0.49, 0.22); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0.3, -0.05, 0.035, 0, 7); g.fill(); g.lineWidth = 0.025; for (const x of [-0.14, -0.02, 0.1]) { g.beginPath(); g.arc(x - 0.08, 0, 0.15, -0.9, 0.9); g.stroke(); } } },
  locomotiva: { name: 'Locomotiva', draw(g) { g.fillRect(-0.4, -0.08, 0.5, 0.24); g.fillRect(0.12, -0.3, 0.28, 0.46); g.fillRect(0.08, -0.36, 0.36, 0.05); g.fillRect(-0.31, -0.28, 0.09, 0.18); g.fillRect(-0.34, -0.32, 0.15, 0.04); g.beginPath(); g.arc(-0.07, -0.09, 0.07, Math.PI, 0); g.fill(); g.beginPath(); g.moveTo(-0.4, 0.04); g.lineTo(-0.49, 0.23); g.lineTo(-0.38, 0.23); g.fill(); g.fillRect(-0.49, 0.37, 0.98, 0.025); for (const [x, r] of [[-0.27, 0.085], [-0.06, 0.085], [0.25, 0.12]]) { g.beginPath(); g.arc(x, 0.36 - r, r, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, 0.36 - r, r * 0.38, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; } g.globalCompositeOperation = 'destination-out'; g.fillRect(0.18, -0.23, 0.16, 0.14); } },
  samambaia: { name: 'Samambaia', draw(g) { g.lineWidth = 0.022; g.beginPath(); g.moveTo(-0.1, 0.48); g.quadraticCurveTo(-0.08, 0, 0.18, -0.45); g.stroke(); for (let i = 0; i < 11; i++) { const t = i / 11, x = (1 - t) * (1 - t) * -0.1 + 2 * t * (1 - t) * -0.08 + t * t * 0.18, y = (1 - t) * (1 - t) * 0.48 - t * t * 0.45, s = (1 - t) * 0.17 + 0.04; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(x + k * s * 0.8, y - 0.02, s, s * 0.24, k * -0.55 + 0.15, 0, 7); g.fill(); } } } },
  sol: { name: 'Sol de raios', draw(g) { g.beginPath(); g.arc(0, 0, 0.23, 0, 7); g.fill(); for (let i = 0; i < 16; i++) { g.save(); g.rotate(i * Math.PI / 8); g.beginPath(); g.moveTo(-0.032, -0.28); g.lineTo(0, i % 2 ? -0.39 : -0.49); g.lineTo(0.032, -0.28); g.fill(); g.restore(); } } },
  arara: { name: 'Arara em voo', draw(g) { g.beginPath(); g.moveTo(0.3, -0.06); g.bezierCurveTo(0.42, -0.13, 0.5, -0.02, 0.43, 0.08); g.quadraticCurveTo(0.42, 0.01, 0.34, 0.04); g.lineTo(0.12, 0.1); g.lineTo(-0.5, 0.3); g.lineTo(-0.14, 0.03); g.bezierCurveTo(-0.3, -0.2, -0.28, -0.36, -0.22, -0.48); g.lineTo(-0.15, -0.31); g.lineTo(-0.08, -0.42); g.lineTo(-0.03, -0.25); g.lineTo(0.05, -0.34); g.bezierCurveTo(0.08, -0.16, 0.18, -0.1, 0.3, -0.06); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0.36, -0.035, 0.018, 0, 7); g.fill(); } },
  texto: { name: 'Texto livre', draw(g, text) { g.save(); g.scale(0.01, 0.01); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 30px "Big Shoulders Stencil Display","Arial Narrow",Impact,sans-serif'; const w = g.measureText(text || 'RESISTIR').width; const k = Math.min(1.5, 96 / Math.max(w, 1)); g.scale(k, k); g.fillText(text || 'RESISTIR', 0, 0); g.restore(); } },
};

const Paint = {
  surfaces: [], tool: 'spray', color: '#e8462f', size: 0.14, flow: 0.7, layer: 1, drip: true, dripAmount: 0.55,
  stencil: 'vitoria', stencilText: 'FLORESTA', angle: 0, stencilScale: 0.8,
  undoStack: [], redoStack: [], action: null, drips: [], ppm: isTouch ? 150 : 210, maxHistory: 60, bytes: 0, maxBytes: (isTouch ? 90 : 260) * 1048576, seq: 0, revision: 0,

  init(root) {
    for (const w of WALLS) {
      const W = Math.round(w.w * this.ppm), H = Math.round(w.h * this.ppm);
      const layers = LAYERS.map(() => { const c = canvasOf(W, H); return { c, g: c.getContext('2d', { willReadFrequently: true }) }; });
      const comp = canvasOf(W, H), cg = comp.getContext('2d');
      const map = new THREE.CanvasTexture(comp); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true;
      const geo = new THREE.PlaneGeometry(w.w, w.h);
      const base = M[w.mat], normalMap = base.normalMap.clone(); normalMap.channel = 1; normalMap.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, 1), roughness: 0.66, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(w.origin).addScaledVector(w.right, w.w / 2).add(V3(0, w.h / 2, 0)).addScaledVector(w.normal, 0.014);
      mesh.rotation.y = Math.atan2(w.normal.x, w.normal.z); mesh.receiveShadow = true; mesh.renderOrder = 3; mesh.updateMatrixWorld();
      // uv1 em metros do mundo: o relevo da tinta coincide com o relevo da parede
      const p = geo.attributes.position, uv1 = new Float32Array(p.count * 2), v = V3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); const n = w.normal; uv1[i * 2] = Math.abs(n.x) > 0.5 ? -v.z * Math.sign(n.x) : v.x * Math.sign(n.z); uv1[i * 2 + 1] = v.y; }
      geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
      root.add(mesh);
      const s = { ...w, W, H, layers, comp, cg, map, mesh, dirty: false, wet: new Float32Array(Math.ceil(W / 12) * Math.ceil(H / 12)), strokes: 0 };
      mesh.userData.surface = s; this.surfaces.push(s);
    }
  },
  composite(s) {
    s.cg.clearRect(0, 0, s.W, s.H);
    s.layers.forEach((l, i) => { if (!LAYERS[i].visible) return; s.cg.globalAlpha = LAYERS[i].opacity * 0.97; s.cg.drawImage(l.c, 0, 0); });
    s.cg.globalAlpha = 1; s.map.needsUpdate = true; s.dirty = false;
  },
  compositeAll() { this.surfaces.forEach((s) => this.composite(s)); },
  rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; },

  /* --- ciclo de uma ação (um gesto = um item do histórico) --- */
  begin(s, tool = this.tool) {
    this.settle();
    const li = this.layer, l = s.layers[li];
    const before = canvasOf(s.W, s.H); before.getContext('2d').drawImage(l.c, 0, 0);
    this.action = { s, li, tool, color: this.color, before, box: [Infinity, Infinity, -Infinity, -Infinity], open: true, last: null };
    s.wet.fill(0);
  },
  grow(x, y, r) { const b = this.action.box; b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); },
  end() { if (this.action) { this.action.open = false; if (!this.drips.length) this.commit(); else Bus.emit('paint:pending'); } },
  settle() { if (!this.action) return; this.action.open = false; let guard = 4000; while (this.drips.length && guard--) this.stepDrips(0.05); this.drips.length = 0; this.commit(); },
  commit() {
    const a = this.action; if (!a) return; this.action = null;
    const s = a.s, x = Math.max(0, Math.floor(a.box[0])), y = Math.max(0, Math.floor(a.box[1])), x1 = Math.min(s.W, Math.ceil(a.box[2])), y1 = Math.min(s.H, Math.ceil(a.box[3]));
    if (!(x1 > x && y1 > y)) return;
    const prev = a.before.getContext('2d').getImageData(x, y, x1 - x, y1 - y), next = s.layers[a.li].g.getImageData(x, y, x1 - x, y1 - y);
    let same = true; for (let i = 0; i < prev.data.length; i++) if (prev.data[i] !== next.data[i]) { same = false; break; }
    if (same) return;
    this.redoStack.forEach((e) => (this.bytes -= e.size)); this.redoStack.length = 0;
    const entry = { id: ++this.seq, wall: s.id, li: a.li, tool: a.tool, color: a.color, x, y, prev, next, size: prev.data.length * 2, time: new Date() };
    this.undoStack.push(entry); this.bytes += entry.size; s.strokes++;
    while (this.undoStack.length > 1 && (this.undoStack.length > this.maxHistory || this.bytes > this.maxBytes)) this.bytes -= this.undoStack.shift().size;
    this.revision++; Bus.emit('paint:layer', entry); Bus.emit('paint:history'); Bus.emit('paint:commit', { wall: s.id, tool: entry.tool });
  },
  apply(e, data) { const s = this.surfaces.find((q) => q.id === e.wall); s.layers[e.li].g.putImageData(data, e.x, e.y); this.composite(s); Bus.emit('paint:layer', e); },
  undo(silent) { this.settle(); const e = this.undoStack.pop(); if (!e) return false; this.apply(e, e.prev); this.redoStack.push(e); this.revision++; if (!silent) Bus.emit('paint:history'); return true; },
  redo(silent) { this.settle(); const e = this.redoStack.pop(); if (!e) return false; this.apply(e, e.next); this.undoStack.push(e); this.revision++; if (!silent) Bus.emit('paint:history'); return true; },
  jumpTo(count) { while (this.undoStack.length > count && this.undo(true)); while (this.undoStack.length < count && this.redo(true)); Bus.emit('paint:history'); },
  clearWall(s) { this.begin(s, 'clear'); this.layer = this.action.li; const l = s.layers[this.action.li]; l.g.clearRect(0, 0, s.W, s.H); this.action.box = [0, 0, s.W, s.H]; this.composite(s); this.end(); },

  /* --- ferramentas: coordenadas em pixels da parede --- */
  stroke(x, y, dt, pressure = 1) {
    const a = this.action; if (!a) return;
    const s = a.s, g = s.layers[a.li].g, ppm = this.ppm, from = a.last || { x, y };
    const dist = Math.hypot(x - from.x, y - from.y), r = Math.max(2, this.size * ppm / 2);
    if (a.tool === 'spray') {
      const steps = Math.max(1, Math.ceil(dist / (r * 0.22)));
      const budget = this.flow * pressure * (clamp(dt, 0.008, 0.05) * 60);
      for (let i = 1; i <= steps; i++) {
        const px = lerp(from.x, x, i / steps), py = lerp(from.y, y, i / steps);
        const per = budget / Math.max(1, steps * 0.55);
        const gr = g.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, this.rgba(this.color, clamp(0.17 * per, 0, 1))); gr.addColorStop(0.55, this.rgba(this.color, clamp(0.09 * per, 0, 1))); gr.addColorStop(1, this.rgba(this.color, 0));
        g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
        g.fillStyle = this.rgba(this.color, 0.55);
        const dots = Math.ceil(clamp(r * 0.55 * per, 2, 90));
        for (let k = 0; k < dots; k++) { const an = Math.random() * Math.PI * 2, rr = Math.abs((Math.random() + Math.random() + Math.random()) / 1.5 - 1) * r * 1.35; const sz = Math.random() < 0.02 ? 1.4 + Math.random() * 1.6 : 0.5 + Math.random() * 0.8; g.beginPath(); g.arc(px + Math.cos(an) * rr, py + Math.sin(an) * rr, sz, 0, 7); g.fill(); }
        this.soak(px, py, r, budget / steps);
      }
      this.grow(x, y, r * 1.5 + 4); this.grow(from.x, from.y, r * 1.5 + 4);
    } else if (a.tool === 'brush') {
      if (!a.bristles) { const n = Math.round(clamp(r * 2.6, 18, 130)); a.bristles = Array.from({ length: n }, () => { const an = Math.random() * 6.3, q = Math.sqrt(Math.random()); return { dx: Math.cos(an) * q, dy: Math.sin(an) * q, w: 0.8 + Math.random() * 2.4, a: 0.35 + Math.random() * 0.6 }; }); a.load = 1; }
      a.load = Math.max(0.28, a.load - dist / (ppm * 14));
      g.lineCap = 'round';
      for (const b of a.bristles) {
        if (b.a > a.load + 0.35 && Math.random() < 0.5) continue;           // pincel seco falha nas fibras
        g.strokeStyle = this.rgba(this.color, clamp(b.a * (0.35 + this.flow * 0.75), 0, 1)); g.lineWidth = Math.max(1, b.w * r / 14);
        g.beginPath(); g.moveTo(from.x + b.dx * r, from.y + b.dy * r); g.lineTo(x + b.dx * r + 0.01, y + b.dy * r); g.stroke();
      }
      if (dist < r * 0.3) this.soak(x, y, r, this.flow * dt * 28);
      this.grow(x, y, r * 1.3 + 4); this.grow(from.x, from.y, r * 1.3 + 4);
    } else if (a.tool === 'roller') {
      const half = r * 1.9, steps = Math.max(1, Math.ceil(dist / 3));
      const ang = dist > 1.5 ? Math.atan2(y - from.y, x - from.x) : (a.ang ?? Math.PI / 2);
      a.ang = ang;
      for (let i = 1; i <= steps; i++) {
        const px = lerp(from.x, x, i / steps), py = lerp(from.y, y, i / steps);
        g.save(); g.translate(px, py); g.rotate(ang);
        g.fillStyle = this.rgba(this.color, 0.1 + this.flow * 0.2); g.fillRect(-2, -half * 0.94, 4, half * 1.88);
        for (let k = 0; k < half * 0.8; k++) { const off = (Math.random() * 2 - 1) * half, edge = 1 - Math.pow(Math.abs(off) / half, 6); g.fillStyle = this.rgba(this.color, clamp(this.flow * edge * (0.28 + Math.random() * 0.5), 0, 1)); g.fillRect(Math.random() * 4 - 2, off, 2 + Math.random() * 3, 1 + Math.random() * 2.6); }
        g.restore();
      }
      this.grow(x, y, half + 8); this.grow(from.x, from.y, half + 8);
    } else if (a.tool === 'erase') {
      g.save(); g.globalCompositeOperation = 'destination-out';
      const steps = Math.max(1, Math.ceil(dist / (r * 0.2)));
      for (let i = 1; i <= steps; i++) { const px = lerp(from.x, x, i / steps), py = lerp(from.y, y, i / steps); const gr = g.createRadialGradient(px, py, 0, px, py, r); const al = clamp(0.2 + this.flow * 0.6, 0, 1); gr.addColorStop(0, `rgba(0,0,0,${al})`); gr.addColorStop(0.65, `rgba(0,0,0,${al * 0.75})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); }
      g.restore(); this.grow(x, y, r + 3); this.grow(from.x, from.y, r + 3);
    }
    a.last = { x, y }; s.dirty = true;
  },
  /* acúmulo de tinta: acima do limiar a película escorre */
  soak(x, y, r, amount) {
    if (!this.drip) return;
    const s = this.action.s, cols = Math.ceil(s.W / 12), cx = Math.floor(x / 12), cy = Math.floor(y / 12);
    if (cx < 0 || cy < 0 || cx >= cols || x >= s.W || y >= s.H) return;
    const i = cy * cols + cx;
    s.wet[i] += amount * (1 + Env.rain * 0.8) * (0.7 + Math.random() * 0.6);
    const limit = lerp(34, 7, this.dripAmount);
    if (s.wet[i] > limit && this.drips.length < 60) {
      s.wet[i] = -limit * 0.8;
      const w = 1.6 + Math.random() * 3.2 + r * 0.025;
      this.drips.push({ x: x + (Math.random() - 0.5) * r * 0.7, y: y + r * 0.2, w, v: 30 + Math.random() * 55, left: (25 + Math.random() * 170) * (0.5 + this.dripAmount) * this.ppm / 210, total: 0 });
      this.drips[this.drips.length - 1].total = this.drips[this.drips.length - 1].left;
    }
  },
  stepDrips(dt) {
    const a = this.action; if (!a) { this.drips.length = 0; return; }
    const s = a.s, g = s.layers[a.li].g;
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i], k = d.left / d.total, step = Math.min(d.left, d.v * (0.25 + k * 0.75) * dt);
      const nx = d.x + (Math.random() - 0.5) * 0.7, ny = d.y + step, w = d.w * (0.55 + k * 0.45);
      g.strokeStyle = this.rgba(a.color, 0.9); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(nx, ny); g.stroke();
      this.grow(d.x, d.y, d.w * 2); this.grow(nx, ny, d.w * 2);
      d.x = nx; d.y = ny; d.left -= Math.max(step, 0.2); s.dirty = true;
      if (d.left <= 0.5 || ny > s.H - 2) { g.fillStyle = this.rgba(a.color, 0.95); g.beginPath(); g.ellipse(nx, ny, w * 0.72, w * 0.95, 0, 0, 7); g.fill(); this.drips.splice(i, 1); }
    }
  },
  update(dt) {
    if (this.drips.length) { this.stepDrips(dt); if (!this.drips.length && this.action && !this.action.open) this.commit(); }
    for (const s of this.surfaces) if (s.dirty) this.composite(s);
  },
  stencilMask(sizePx) {
    const pad = Math.ceil(sizePx * 0.22), n = Math.ceil(sizePx * 1.42) + pad * 2, c = canvasOf(n, n), g = c.getContext('2d');
    g.translate(n / 2, n / 2); g.rotate(this.angle); g.scale(sizePx, sizePx); g.fillStyle = g.strokeStyle = this.color;
    STENCILS[this.stencil].draw(g, this.stencilText); return c;
  },
  stamp(s, x, y) {
    this.begin(s, 'stencil');
    const size = this.stencilScale * this.ppm, mask = this.stencilMask(size), n = mask.width;
    const out = canvasOf(n, n), o = out.getContext('2d');
    // névoa de overspray ao redor da máscara
    o.filter = `blur(${Math.max(2, size * 0.018)}px)`; o.globalAlpha = 0.28; o.drawImage(mask, 0, 0); o.filter = 'none'; o.globalAlpha = 0.76 + this.flow * 0.24; o.drawImage(mask, 0, 0); o.globalAlpha = 1;
    o.globalCompositeOperation = 'destination-out';
    const specks = Math.floor(n * n / (44 + this.flow * 110));
    for (let i = 0; i < specks; i++) { o.fillStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.6})`; o.fillRect(Math.random() * n, Math.random() * n, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); }
    s.layers[this.action.li].g.drawImage(out, x - n / 2, y - n / 2); this.grow(x, y, n / 2 + 2); s.dirty = true; this.end();
  },
  sample(s, x, y) {
    const px = clamp(Math.round(x) - 4, 0, s.W - 9), py = clamp(Math.round(y) - 4, 0, s.H - 9), d = s.comp.getContext('2d').getImageData(px, py, 9, 9).data;
    let best = 0; for (let i = 4; i < d.length; i += 4) if (d[i + 3] > d[best + 3]) best = i; // ponto mais coberto da vizinhança
    if (d[best + 3] < 60) return null;
    return '#' + [d[best], d[best + 1], d[best + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  },
  /* obra plana: textura real da parede + pigmento, ou só o pigmento com transparência */
  flatten(s, withWall) {
    this.settle(); this.composite(s);
    const c = canvasOf(s.W, s.H), g = c.getContext('2d');
    if (withWall) {
      const src = M[s.mat].userData.colorCanvas, tile = M[s.mat].userData.tile, tw = tile[0] * this.ppm, th = tile[1] * this.ppm;
      const n = s.normal, u0 = Math.abs(n.x) > 0.5 ? -s.origin.z * Math.sign(n.x) : s.origin.x * Math.sign(n.z);
      const ox = -(((u0 * this.ppm) % tw) + tw) % tw, topV = (s.origin.y + s.h) * this.ppm, oy = (((topV % th) + th) % th) - th;
      for (let y = oy; y < s.H; y += th) for (let x = ox; x < s.W; x += tw) g.drawImage(src, x, y, tw + 0.5, th + 0.5);
      const patina = WALLS.find((w) => w.id === s.id).patina; if (patina) g.drawImage(patina, 0, 0, s.W, s.H);
    }
    g.drawImage(s.comp, 0, 0); return c;
  },
};

/* ===== SaveManager: salva as camadas no navegador (IndexedDB), se disponível ===== */
const Save = {
  db: null, timer: 0, ok: true, dirty: new Set(), writing: null,
  get pending() { return this.dirty.size > 0 || !!this.writing; },
  open() { return new Promise((res) => { try { const r = indexedDB.open('galeria-do-beco', 1); r.onupgradeneeded = () => r.result.createObjectStore('layers'); r.onsuccess = () => res(this.db = r.result); r.onerror = () => res(null); r.onblocked = () => res(null); setTimeout(() => res(this.db), 2500); } catch { res(null); } }); },
  async restore() {
    await this.open(); if (!this.db) { this.ok = false; return 0; }
    let count = 0;
    for (const s of Paint.surfaces) for (let i = 0; i < s.layers.length; i++) {
      const blob = await new Promise((res) => { try { const r = this.db.transaction('layers').objectStore('layers').get(`${s.id}:${i}`); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
      if (!blob) continue;
      try { const bmp = await createImageBitmap(blob); s.layers[i].g.drawImage(bmp, 0, 0, s.W, s.H); count++; } catch { /* camada ilegível */ }
    }
    Paint.compositeAll(); return count;
  },
  /* grava somente as camadas alteradas, numa única transação */
  mark(wall, li) { this.dirty.add(`${wall}:${li}`); Bus.emit('save:pending'); clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 250); },
  flush() {
    clearTimeout(this.timer);
    if (!this.db) { if (this.dirty.size) { this.dirty.clear(); this.ok = false; Bus.emit('save:fail'); } return Promise.resolve(); }
    if (this.writing) return this.writing.then(() => (this.dirty.size ? this.flush() : undefined));
    if (!this.dirty.size) return Promise.resolve();
    const keys = [...this.dirty]; this.dirty.clear();
    this.writing = (async () => {
      try {
        const blobs = await Promise.all(keys.map((key) => { const [id, li] = key.split(':'); const s = Paint.surfaces.find((q) => q.id === id); return new Promise((res, rej) => s.layers[+li].c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png')); }));
        await new Promise((res, rej) => { const tx = this.db.transaction('layers', 'readwrite'); keys.forEach((key, n) => tx.objectStore('layers').put(blobs[n], key)); tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
        this.ok = true;
      } catch { this.ok = false; }
      this.writing = null;
      if (!this.ok) Bus.emit('save:fail'); else if (!this.dirty.size) Bus.emit('save:ok');
    })();
    return this.writing;
  },
};
Bus.on('paint:layer', (e) => Save.mark(e.wall, e.li));


/* ===== CameraManager ===== */
const Cam = {
  mode: 'walk', yaw: 0.06, pitch: 0.0, pos: V3(0.15, 1.65, 8.3), fov: 68, wall: null, pan: { x: 0, y: 0 }, zoom: 1,
  orbit: { az: 0.52, el: 0.92, dist: 27, zoom: 1 }, cineT: 0, keys: new Set(), joy: { x: 0, y: 0 },
  init(aspect) { this.persp = new THREE.PerspectiveCamera(this.fov, aspect, 0.08, 140); this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 140); this.active = this.persp; },
  setMode(mode, wallId) {
    this.mode = mode; this.pan.x = this.pan.y = 0; this.zoom = 1; this.orbit.zoom = 1;
    if (mode === 'wall') this.wall = WALLS.find((w) => w.id === wallId);
    if (mode === 'cine') this.cineT = 0;
    this.persp.near = 0.08; this.active = mode === 'maquete' ? this.ortho : this.persp;
    this.update(0); Env.shadowDirty = true; Bus.emit('camera:mode', { mode, wall: wallId });
  },
  look(dx, dy, h) {
    if (this.mode === 'walk') { const k = (this.persp.fov / h) * 0.0215; this.yaw += dx * k; this.pitch = clamp(this.pitch + dy * k, -1.15, 1.2); }
    else if (this.mode === 'wall') { const k = this.viewH / h; this.pan.x = clamp(this.pan.x - dx * k, -this.wall.w / 2, this.wall.w / 2); this.pan.y = clamp(this.pan.y + dy * k, -this.wall.h / 2, this.wall.h / 2); }
    else if (this.mode !== 'cine') { this.orbit.az -= dx * 0.006; this.orbit.el = clamp(this.orbit.el + dy * 0.005, 0.35, 1.45); }
  },
  zoomBy(f) {
    if (this.mode === 'wall') this.zoom = clamp(this.zoom * f, 0.8, 5);
    else if (this.mode === 'walk') this.fov = clamp(this.fov / f, 30, 85);
    else this.orbit.zoom = clamp(this.orbit.zoom * f, 0.6, 3);
    Bus.emit('camera:zoom');
  },
  walkable(x, z) {
    const inCorr = Math.abs(x) <= 2.0 && z <= 11 && z >= -9.4, inYard = Math.abs(x) <= 3.75 && z <= -9.4 && z >= -15.45;
    if (!inCorr && !inYard) return false;
    const blocks = [[-2.6, -1.3, -9.1, -3.8], [-4.2, -2.9, -13.4, -11.4], [2.65, 4.2, -14.2, -12.2], [-3.6, -2.4, -15.5, -14.3], [-4.2, -2.9, -10.1, -9.4], [2.75, 3.35, 5.6, 6.2]];
    return !blocks.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
  },
  update(dt) {
    const c = this.persp, aspect = c.aspect;
    if (this.mode === 'walk') {
      const k = this.keys; let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.joy.y, r = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.joy.x;
      const len = Math.hypot(f, r); if (len > 1) { f /= len; r /= len; }
      const speed = (k.has('ShiftLeft') ? 3.8 : 2.1) * dt, nx = this.pos.x + (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * r) * speed, nz = this.pos.z + (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * r) * speed;
      if (this.walkable(nx, this.pos.z)) this.pos.x = nx; if (this.walkable(this.pos.x, nz)) this.pos.z = nz;
      c.position.copy(this.pos); c.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      if (c.fov !== this.fov) { c.fov = this.fov; c.updateProjectionMatrix(); }
    } else if (this.mode === 'wall') {
      // corte frontal: o plano próximo esconde o que está entre a câmera e a parede escolhida
      const w = this.wall, fov = 38, th = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const wide = innerWidth > 900, uiW = wide ? 0.72 : 0.97, uiH = wide ? 0.74 : 0.6;
      const needH = Math.max(w.h / uiH, w.w / uiW / aspect), dist = needH / 2 / th / this.zoom;
      this.viewH = 2 * dist * th;
      const center = w.origin.clone().addScaledVector(w.right, w.w / 2 + this.pan.x).add(V3(0, w.h / 2 + this.pan.y - (wide ? 0 : this.viewH * 0.1), 0));
      if (wide) center.addScaledVector(w.right, this.panelOpen ? this.viewH * aspect * 0.09 : 0);
      c.position.copy(center).addScaledVector(w.normal, dist); c.up.set(0, 1, 0); c.lookAt(center);
      c.fov = fov; c.near = Math.max(0.08, dist - 0.62); c.updateProjectionMatrix();
    } else if (this.mode === 'aerial' || this.mode === 'maquete') {
      const o = this.orbit, tgt = V3(0, 1.2, -4), d = o.dist;
      const p = V3(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el)).multiplyScalar(this.mode === 'aerial' ? d / o.zoom * Math.max(1, 0.85 / aspect) : 40).add(tgt);
      if (this.mode === 'aerial') { c.position.copy(p); c.lookAt(tgt); c.fov = 46; c.updateProjectionMatrix(); }
      else { const half = 13 / o.zoom * Math.max(1, 0.9 / aspect), q = this.ortho; q.left = -half * aspect; q.right = half * aspect; q.top = half; q.bottom = -half; q.position.copy(p); q.lookAt(tgt); q.updateProjectionMatrix(); }
    } else if (this.mode === 'cine') {
      this.cineT += dt * (reducedMotion ? 0.35 : 1);
      this.path ||= new THREE.CatmullRomCurve3([V3(0.6, 1.7, 9.5), V3(-0.9, 1.5, 4), V3(0.8, 2.0, -1), V3(-0.3, 2.9, -6), V3(0.5, 1.7, -10.2), V3(-1.4, 1.5, -12)], false, 'catmullrom', 0.4);
      this.aim ||= new THREE.CatmullRomCurve3([V3(-0.5, 2, 0), V3(1.8, 1.5, -1), V3(-2, 1.6, -4), V3(1, 1.4, -12), V3(0, 1.8, -16), V3(-3.6, 1.9, -13)]);
      const u = (this.cineT / 38) % 1; c.position.copy(this.path.getPointAt(u)); c.lookAt(this.aim.getPointAt(u)); c.fov = 52; c.updateProjectionMatrix();
    }
  },
};

/* ===== InteractionManager: pintar, olhar, ampliar ===== */
const Input = {
  pointers: new Map(), stroke: null, gesture: null, hover: null, ray: new THREE.Raycaster(), spaceDown: false,
  init(canvas, scene) {
    this.canvas = canvas;
    this.targets = [...Paint.surfaces.map((s) => s.mesh), ...Arch.occluders];
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false })); this.ring.renderOrder = 10;
    this.ghost = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false, depthTest: false })); this.ghost.renderOrder = 9;
    this.ring.visible = this.ghost.visible = false; scene.add(this.ring, this.ghost);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, (e) => this.up(e, n === 'pointercancel'));
    canvas.addEventListener('pointerleave', () => { if (!this.stroke) { this.hover = null; this.updateCursor(); } });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.cancelStroke(); Cam.zoomBy(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
    addEventListener('blur', () => { Cam.keys.clear(); this.finishStroke(); this.pointers.clear(); this.spaceDown = false; });
  },
  pick(x, y) {
    const r = this.canvas.getBoundingClientRect(), cam = Cam.active;
    this.ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1), cam);
    // no corte frontal, ignora o que o plano próximo removeu
    this.ray.near = Cam.mode === 'wall' ? cam.near : 0; this.ray.far = 140;
    const hits = this.ray.intersectObjects(this.targets, false);
    if (!hits.length) return null;
    const first = hits[0], paintHit = hits.find((h) => h.object.userData.surface && h.distance <= first.distance + 0.05);
    if (!paintHit) return { blocked: true };
    const s = paintHit.object.userData.surface;
    return { s, x: paintHit.uv.x * s.W, y: (1 - paintHit.uv.y) * s.H, point: paintHit.point };
  },
  down(e) {
    this.canvas.focus({ preventScroll: true });
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    if (this.pointers.size === 2) { this.cancelStroke(e.timeStamp); this.gesture = this.pinchState(); return; }
    if (this.pointers.size > 2) return;
    if (Cam.mode === 'cine') return;
    const wantsLook = e.button === 1 || e.button === 2 || this.spaceDown || Paint.tool === 'look';
    const hit = wantsLook ? null : this.pick(e.clientX, e.clientY);
    if (!hit || !hit.s) return;
    if (!LAYERS[Paint.layer].visible && Paint.tool !== 'pick') { Bus.emit('ui:toast', 'A camada ativa está oculta. Mostre-a em Camadas para pintar.'); return; }
    if (Paint.tool === 'pick') { const c = Paint.sample(hit.s, hit.x, hit.y); c ? Bus.emit('ui:color', c) : Bus.emit('ui:toast', 'Não há tinta neste ponto.'); this.stroke = { id: e.pointerId, none: true }; return; }
    Bus.emit('paint:wall', hit.s.id);
    if (Paint.tool === 'stencil') { this.stroke = { id: e.pointerId, stencil: hit }; this.hover = hit; this.updateCursor(); return; }
    Paint.begin(hit.s);
    this.stroke = { id: e.pointerId, s: hit.s, x: hit.x, y: hit.y, started: e.timeStamp, sx: e.clientX, sy: e.clientY, travel: 0, pressure: e.pointerType === 'pen' ? clamp(e.pressure * 1.6, 0.2, 1.4) : 1 };
    Paint.stroke(hit.x, hit.y, 1 / 60, this.stroke.pressure); Sound.tool(Paint.tool, true);
  },
  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) { if (e.pointerType !== 'touch') { this.hover = this.pick(e.clientX, e.clientY); this.updateCursor(); } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (this.pointers.size >= 2 && this.gesture) {
      const g = this.pinchState();
      if (this.gesture.d > 10) Cam.zoomBy(g.d / this.gesture.d);
      Cam.look(g.cx - this.gesture.cx, g.cy - this.gesture.cy, this.canvas.clientHeight); this.gesture = g; return;
    }
    const st = this.stroke;
    if (st && st.id === e.pointerId) {
      if (st.none) return;
      st.travel = Math.max(st.travel || 0, Math.hypot(e.clientX - st.sx, e.clientY - st.sy) || 0);
      const events = e.getCoalescedEvents?.() || [];
      for (const ev of events.length ? events : [e]) {
        const hit = this.pick(ev.clientX, ev.clientY);
        if (st.stencil) { if (hit?.s) st.stencil = hit; this.hover = st.stencil; continue; }
        if (!hit || hit.s !== st.s) { Paint.action && (Paint.action.last = null); st.off = true; continue; }
        if (st.off) { Paint.action && (Paint.action.last = null); st.off = false; }
        st.x = hit.x; st.y = hit.y; this.hover = hit;
        if (Paint.tool !== 'spray') Paint.stroke(hit.x, hit.y, 1 / 90, st.pressure);
      }
      this.updateCursor();
    } else if (!this.gesture) Cam.look(dx, dy, this.canvas.clientHeight);
  },
  up(e, cancelled) {
    const p = this.pointers.get(e.pointerId); if (!p) return;
    this.pointers.delete(e.pointerId);
    const st = this.stroke;
    if (st && st.id === e.pointerId) {
      if (st.stencil && !cancelled) { Paint.stamp(st.stencil.s, st.stencil.x, st.stencil.y); Sound.rattle(); }
      this.finishStroke();
    } else if (!this.gesture && !cancelled && Paint.tool !== 'look' && e.button === 0 && Math.hypot(p.x - p.sx, p.y - p.sy) < 6 && Cam.mode !== 'cine') {
      const hit = this.pick(e.clientX, e.clientY);
      if (hit?.blocked) Bus.emit('ui:toast', 'Superfície não autorizada. Pinte nos Murais A, B, C ou D (cantos amarelos).');
    }
    if (this.pointers.size === 0) this.gesture = null;
  },
  pinchState() { const [a, b] = [...this.pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; },
  finishStroke() { if (!this.stroke) return; if (!this.stroke.none && !this.stroke.stencil) Paint.end(); this.stroke = null; Sound.tool(Paint.tool, false); },
  cancelStroke(now = performance.now()) { // segundo dedo ou rolagem: o toque que iniciou o gesto é desfeito, um traço de verdade é mantido
    const st = this.stroke; if (!st) return; const age = now - st.started, recent = !!st.started && (age < 300 || (st.travel < 10 && age < 900));
    if (st.stencil) { this.stroke = null; return; }
    this.finishStroke();
    if (recent) { Paint.settle(); if (Paint.undoStack.at(-1)?.wall === st.s.id) { Paint.undo(true); Paint.redoStack.pop(); Bus.emit('paint:history'); } }
  },
  update(dt) { if (this.stroke?.s && !this.stroke.off && Paint.tool === 'spray' && Paint.action) Paint.stroke(this.stroke.x, this.stroke.y, dt, this.stroke.pressure); },
  updateCursor() {
    const h = this.hover, painting = !['look'].includes(Paint.tool) && Cam.mode !== 'cine' && !document.body.classList.contains('photo');
    this.ring.visible = this.ghost.visible = false;
    this.canvas.style.cursor = Paint.tool === 'look' ? 'grab' : h?.s ? 'crosshair' : 'default';
    if (!h?.s || !painting) return;
    const n = h.s.normal, mesh = Paint.tool === 'stencil' ? this.ghost : this.ring;
    mesh.visible = true; mesh.position.copy(h.point).addScaledVector(n, 0.012); mesh.rotation.set(0, Math.atan2(n.x, n.z), 0);
    if (mesh === this.ghost) {
      const key = [Paint.stencil, Paint.stencilText, Paint.angle, Paint.color].join();
      if (key !== this.ghostKey) { this.ghostKey = key; this.ghost.material.map?.dispose(); const size = 256, m = Paint.stencilMask(size); this.ghostRatio = m.width / size; this.ghost.material.map = canvasTex(m); this.ghost.material.needsUpdate = true; }
      mesh.scale.setScalar(Paint.stencilScale * this.ghostRatio);
    } else mesh.scale.setScalar(Paint.tool === 'pick' ? 0.03 : Paint.tool === 'roller' ? Paint.size * 0.95 : Paint.size / 2);
  },
};

/* ===== ArchitectureLibrary: módulos reutilizáveis, fundidos por material (poucos draw calls) ===== */
const Arch = {
  batches: new Map(), occluders: [], root: new THREE.Group(),
  push(geo, mat, cast = true) {
    const key = mat.uuid + (cast ? 'c' : 'n');
    if (!this.batches.has(key)) this.batches.set(key, { mat, cast, list: [] });
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    this.batches.get(key).list.push(g);
  },
  worldUV(g) {
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ax >= ay && ax >= az) { u = -p.getZ(i) * Math.sign(n.getX(i) || 1); v = p.getY(i); }
      else if (az >= ay) { u = p.getX(i) * Math.sign(n.getZ(i) || 1); v = p.getY(i); }
      else { u = p.getX(i); v = p.getZ(i); }
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  },
  place(g, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
    return g;
  },
  box(mat, w, h, d, x, y, z, o = {}) {
    const g = this.place(new THREE.BoxGeometry(w, h, d), x, y, z, o.rx, o.ry, o.rz);
    this.worldUV(g); this.push(g, mat, o.cast !== false);
  },
  span(mat, x0, x1, y0, y1, z0, z1, o) { this.box(mat, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o); },
  cyl(mat, r, h, x, y, z, o = {}) {
    const g = this.place(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg || 12, 1, !!o.open), x, y, z, o.rx, o.ry, o.rz);
    this.worldUV(g); this.push(g, mat, o.cast !== false);
  },
  beam(mat, a, b, r, seg = 6) {
    const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize()));
    const c = a.clone().add(b).multiplyScalar(0.5); g.translate(c.x, c.y, c.z);
    this.worldUV(g); this.push(g, mat, r > 0.012);
  },
  /* tubulação: trechos, curvas, flanges nas emendas e abraçadeiras presas à parede */
  pipe(mat, pts, r, { clamp: cl = true, wall = null } = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = a.distanceTo(b);
      this.beam(mat, a, b, r, r > 0.05 ? 14 : 9);
      const dir = b.clone().sub(a).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir);
      const n = Math.floor(len / 1.1);
      for (let k = 1; k <= n && cl; k++) {
        const p = a.clone().lerp(b, k / (n + 1));
        const ring = new THREE.CylinderGeometry(r * 1.3, r * 1.3, r * 0.7, 12); ring.applyQuaternion(q); ring.translate(p.x, p.y, p.z);
        this.worldUV(ring); this.push(ring, M.rust, false);
        if (wall !== null) this.beam(M.rust, p, V3(wall, p.y, p.z), 0.008);
      }
      if (i > 0) { const j = new THREE.SphereGeometry(r * 1.14, 12, 8); j.translate(a.x, a.y, a.z); this.worldUV(j); this.push(j, mat); }
    }
  },
  cable(a, b, sag, r = 0.006) {
    const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= sag;
    const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 28, r, 4);
    this.worldUV(g); this.push(g, M.rubber, false);
  },
  /* parede com vãos reais. face: plano interno; axis 'x' = parede lateral (corre em Z), 'z' = parede de fundo (corre em X) */
  wall(mat, axis, face, out, a0, a1, y0, y1, openings = [], thick = 0.28) {
    const seg = (s0, s1, h0, h1) => {
      if (s1 - s0 < 0.01 || h1 - h0 < 0.01) return;
      const f0 = Math.min(face, face + out * thick), f1 = Math.max(face, face + out * thick);
      const args = axis === 'x' ? [f0, f1, h0, h1, s0, s1] : [s0, s1, h0, h1, f0, f1];
      this.span(mat, ...args);
      const m = new THREE.Mesh(new THREE.BoxGeometry(args[1] - args[0], h1 - h0, args[5] - args[4]));
      m.position.set((args[0] + args[1]) / 2, (h0 + h1) / 2, (args[4] + args[5]) / 2); m.updateMatrixWorld();
      this.occluders.push(m);
    };
    let cur = a0;
    for (const o of [...openings].sort((p, q) => p.a0 - q.a0)) {
      seg(cur, o.a0, y0, y1); seg(o.a0, o.a1, y0, o.y0); seg(o.a0, o.a1, o.y1, y1); cur = o.a1;
    }
    seg(cur, a1, y0, y1);
  },
  /* janela de madeira com veneziana, vidro, peitoril e grade — lado: x do plano, s = +1 se olha para +X */
  window(face, s, zc, yc, w, h, { grill = true, shutter = M.woodBlue, glow = false, open = 0.0 } = {}) {
    const x = face - s * 0.12, bx = (dx, ww, hh, dd, y, z, mat, o) => this.box(mat, dd, hh, ww, x + s * dx, y, z, o);
    bx(-0.04, w, h, 0.02, yc, zc, glow ? M.windowGlow : M.glass, { cast: false });
    for (const k of [-1, 0, 1]) bx(0.03, 0.05, h, 0.07, yc, zc + k * (w / 2 - 0.025), M.wood);
    for (const k of [-1, 1, 0.2]) bx(0.03, w, 0.05, 0.08, yc + k * (h / 2 - 0.025), zc, M.wood);
    this.box(M.stone, 0.24, 0.07, w + 0.18, face + s * 0.03, yc - h / 2 - 0.035, zc);
    this.box(M.concreteOld, 0.2, 0.09, w + 0.24, face + s * 0.02, yc + h / 2 + 0.05, zc);
    if (shutter) for (const k of [-1, 1]) {
      const sw = w / 2, hinge = zc + k * (w / 2 + 0.02), zz = hinge + k * sw / 2;
      this.box(shutter, 0.035, h, sw - 0.02, face + s * 0.04, yc, zz);
      for (let j = 0; j < 11; j++) this.box(shutter, 0.022, 0.045, sw - 0.1, face + s * 0.065, yc - h / 2 + 0.12 + j * (h - 0.24) / 10, zz, { rz: s * 0.45, cast: false });
    }
    if (grill) {
      for (let j = 0; j <= 7; j++) this.cyl(M.rust, 0.009, h + 0.04, face + s * 0.085, yc, zc - w / 2 + j * w / 7, { seg: 6 });
      for (const k of [-0.32, 0.32]) this.box(M.rust, 0.014, 0.03, w + 0.06, face + s * 0.085, yc + k * h, zc);
    }
  },
  door(face, s, zc, w, h, mat = M.wood, ajar = false) {
    const x = face - s * 0.14;
    this.box(mat, 0.05, h, w, x, h / 2 + 0.12, zc);
    for (const [yy, hh] of [[h * 0.72, h * 0.34], [h * 0.28, h * 0.36]]) for (const k of [-0.24, 0.24]) {
      this.box(mat, 0.03, hh, w * 0.34, x + s * 0.035, yy + 0.12, zc + k * w);
    }
    for (const k of [-1, 1]) this.box(M.wood, 0.14, h + 0.1, 0.07, face - s * 0.06, h / 2 + 0.14, zc + k * (w / 2 + 0.035));
    this.box(M.wood, 0.14, 0.08, w + 0.14, face - s * 0.06, h + 0.2, zc);
    this.cyl(M.steel, 0.022, 0.07, x + s * 0.06, 1.12, zc + w * 0.36, { rz: Math.PI / 2 });
    this.box(M.iron, 0.012, 0.18, 0.05, x + s * 0.032, 1.12, zc + w * 0.36);
    for (const yy of [0.5, 1.9]) this.cyl(M.rust, 0.018, 0.14, x + s * 0.04, yy, zc - w / 2 + 0.03, { seg: 8 });
    this.box(M.stone, 0.42, 0.12, w + 0.2, face + s * 0.04, 0.06, zc);
    this.box(M.concreteOld, 0.2, 0.025, w * 0.6, face + s * 0.15, 0.131, zc, { cast: false }); // degrau polido pelo uso
  },
  flush() {
    for (const { mat, cast, list } of this.batches.values()) {
      const g = mergeGeometries(list, false); if (!g) continue;
      const mesh = new THREE.Mesh(g, mat); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      this.root.add(mesh); list.forEach((x) => x.dispose());
    }
    this.batches.clear();
  },
};

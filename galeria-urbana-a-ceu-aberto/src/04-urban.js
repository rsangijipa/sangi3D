/* ===== UrbanGenerator: beco amazônico (largura 5 m, corredor z 9→-9, átrio de composição z -9→-16) ===== */
const Motion = { cloths: [], plants: [], leaves: null, lamps: [], pointLights: [] };
/* Paredes autorizadas. origin = canto inferior esquerdo visto de frente; right = eixo horizontal; normal = para fora */
const WALLS = [
  { id: 'cal', name: 'Parede A · Reboco caiado', short: 'A · Reboco', w: 6.2, h: 2.95, origin: V3(-2.5, 0.2, 4.6), right: V3(0, 0, -1), normal: V3(1, 0, 0), mat: 'plasterWhite' },
  { id: 'tijolo', name: 'Parede B · Tijolo aparente', short: 'B · Tijolo', w: 7.4, h: 2.95, origin: V3(2.5, 0.2, -3.7), right: V3(0, 0, 1), normal: V3(-1, 0, 0), mat: 'brick' },
  { id: 'concreto', name: 'Parede C · Concreto', short: 'C · Concreto', w: 2.6, h: 2.95, origin: V3(2.5, 0.2, -8.82), right: V3(0, 0, 1), normal: V3(-1, 0, 0), mat: 'concrete' },
  { id: 'atrio', name: 'Parede D · Área de composição', short: 'D · Composição', w: 7.8, h: 3.7, origin: V3(-3.9, 0.22, -16), right: V3(1, 0, 0), normal: V3(0, 0, 1), mat: 'plasterWhite' },
];

function signTexture(lines, { w = 512, h = 160, bg = '#e9dfc4', fg = '#1d2a26', font = 54, border = true } = {}) {
  const c = canvasOf(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => { g.font = `800 ${i ? font * 0.5 : font}px "Big Shoulders Stencil Display", "Arial Narrow", sans-serif`; g.fillText(l, w / 2, h * (lines.length === 1 ? 0.52 : i ? 0.72 : 0.38), w - 40); });
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(90,52,28,${rnd() * 0.18})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, rnd() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function decal(texture, w, h, pos, ry, { rough = 0.85, opacity = 1 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture, transparent: true, opacity, roughness: rough, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.copy(pos); m.rotation.y = ry; m.receiveShadow = true; Arch.root.add(m); return m;
}
/* desgaste: escorrimentos de umidade, respingo de barro e remendos */
function grimeTexture(kind) {
  const c = canvasOf(1024, 256), g = c.getContext('2d');
  if (kind === 'base') {
    for (let i = 0; i < 2600; i++) { const y = 256 - Math.pow(rnd(), 2.4) * 230; g.fillStyle = `rgba(${128 + R(-20, 20)},${62 + R(-10, 10)},32,${R(0.03, 0.16)})`; g.beginPath(); g.arc(rnd() * 1024, y, R(1, 9), 0, 7); g.fill(); }
    for (let i = 0; i < 60; i++) { const x = rnd() * 1024, gr = g.createRadialGradient(x, 256, 2, x, 256, R(40, 110)); gr.addColorStop(0, 'rgba(36,44,24,.35)'); gr.addColorStop(1, 'rgba(36,44,24,0)'); g.fillStyle = gr; g.fillRect(x - 120, 120, 240, 136); }
  } else {
    for (let i = 0; i < 90; i++) { const x = rnd() * 1024, len = R(40, 240), gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, `rgba(30,28,20,${R(0.15, 0.4)})`); gr.addColorStop(1, 'rgba(30,28,20,0)'); g.fillStyle = gr; g.fillRect(x, 0, R(2, 16), len); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* Mural original 1: "O rio lembra" — arara geométrica, rio em faixas e vitórias-régias */
function muralArara() {
  const c = canvasOf(1024, 640), g = c.getContext('2d');
  const poly = (pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); };
  g.fillStyle = '#1f4e5a'; g.fillRect(0, 0, 1024, 640);
  g.fillStyle = '#e8a23a'; g.beginPath(); g.arc(760, 210, 150, 0, 7); g.fill();
  ['#2e7d7a', '#3f9c8f', '#d9c58a', '#1b6270', '#12424f'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, 640); for (let x = 0; x <= 1024; x += 16) g.lineTo(x, 430 + i * 42 + Math.sin(x / 90 + i * 1.7) * 22); g.lineTo(1024, 640); g.fill(); });
  poly([[250, 190], [430, 120], [520, 210], [470, 330], [330, 360]], '#1565b0');
  poly([[430, 120], [520, 210], [610, 170], [545, 90]], '#1d86d1');
  poly([[250, 190], [330, 360], [150, 520], [205, 330]], '#0f4a86');
  poly([[330, 360], [470, 330], [300, 590], [190, 600]], '#f0b429');
  poly([[545, 90], [610, 170], [690, 150], [650, 85]], '#f4efe0');
  poly([[650, 85], [760, 140], [705, 232], [690, 150]], '#1b1d22');
  poly([[610, 170], [690, 150], [668, 205]], '#f0b429');
  g.fillStyle = '#12151a'; g.beginPath(); g.arc(606, 124, 13, 0, 7); g.fill();
  for (let i = 0; i < 7; i++) poly([[300 + i * 18, 210 + i * 14], [455 + i * 4, 235 + i * 20], [160 + i * 30, 430 + i * 22]], i % 2 ? '#2aa0e0aa' : '#0c3563aa');
  for (const [x, y, r] of [[700, 520, 80], [865, 575, 62], [560, 590, 54]]) { g.fillStyle = '#5c8f3a'; g.beginPath(); g.moveTo(x, y); g.ellipse(x, y, r, r * 0.42, 0, 0.35, Math.PI * 2 - 0.05); g.fill(); g.strokeStyle = '#a8c468'; g.lineWidth = 5; g.stroke(); }
  for (let i = 0; i < 8; i++) { g.save(); g.translate(722, 502); g.rotate(-1.4 + i * 0.4); poly([[0, 0], [-9, -26], [0, -48], [9, -26]], i % 2 ? '#f6d9d0' : '#e98aa0'); g.restore(); }
  g.font = '900 66px "Big Shoulders Stencil Display","Arial Narrow",sans-serif'; g.fillStyle = '#f4efe0'; g.fillText('O RIO LEMBRA', 575, 380, 420);
  wearCanvas(g, 1024, 640, 2200); return c;
}
/* Mural original 2: samambaias e módulos em azulejo, parcialmente coberto por demãos novas */
function muralFolhas() {
  const c = canvasOf(768, 640), g = c.getContext('2d');
  for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const X = x * 128, Y = y * 128; g.fillStyle = (x + y) % 2 ? '#d9c9a0' : '#b5543a'; g.fillRect(X, Y, 128, 128); g.fillStyle = (x + y) % 2 ? '#2d6a62' : '#e7b04b'; g.beginPath(); g.arc(X + ((x % 2) * 128), Y + ((y % 2) * 128), 104, 0, 7); g.save(); g.clip(); g.fillRect(X, Y, 128, 128); g.restore(); }
  const frond = (x, y, a, len, col) => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -len * 0.18, len, 0); g.stroke(); for (let i = 1; i < 16; i++) { const t = i / 16, px = t * len, py = -2 * t * (1 - t) * len * 0.18, s = (1 - t) * len * 0.16 + 8; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(px + 8, py + k * s * 0.55, s * 0.62, s * 0.17, k * 0.95, 0, 7); g.fill(); } } g.restore(); };
  frond(60, 620, -1.15, 520, '#16352c'); frond(120, 640, -0.7, 560, '#2f5d3a'); frond(740, 630, -2.2, 470, '#16352c'); frond(700, 650, -2.65, 400, '#4c7a3f');
  g.fillStyle = 'rgba(196,190,174,.93)'; g.beginPath(); g.moveTo(470, 0); g.lineTo(768, 0); g.lineTo(768, 250); for (let i = 0; i <= 12; i++) g.lineTo(768 - i * 25, 250 - i * 18 + R(-22, 22)); g.fill();
  wearCanvas(g, 768, 640, 2600); return c;
}
function wearCanvas(g, w, h, n) {
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${R(0.15, 0.85)})`; const x = rnd() * w, y = h - Math.pow(rnd(), 1.4) * h; g.beginPath(); g.ellipse(x, y, R(0.6, 4.5), R(0.6, 2.8), rnd() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 14; i++) { const x = rnd() * w, y = rnd() * h; for (let k = 0; k < 90; k++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x + R(-30, 30), y + R(-18, 18), R(1, 6), 0, 7); g.fill(); } }
  g.globalCompositeOperation = 'source-over';
}
/* reboco caído em manchas únicas, revelando o tijolo por baixo (canvas 1024×448 = mural inteiro) */
function peelPatches(g, count) {
  const brick = M.brick.userData.colorCanvas;
  for (let i = 0; i < count; i++) {
    const cx = ((i + R(0.2, 0.8)) / count) * 1024, cy = R(60, 400), rx = R(18, 58), ry = rx * R(0.4, 0.8);
    const blob = (k) => { g.beginPath(); const n = 22; for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, q = k * R(0.68, 1.18); const x = cx + Math.cos(a) * rx * q, y = cy + Math.sin(a) * ry * q; j ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
    g.save(); blob(1.22); g.fillStyle = 'rgba(176,160,128,.92)'; g.fill(); blob(0.9); g.clip();
    g.drawImage(brick, R(0, brick.width * 0.4), R(0, brick.height * 0.4), brick.width * 0.45, brick.height * 0.45, cx - rx * 1.2, cy - rx * 1.2, rx * 2.4, rx * 2.4);
    g.fillStyle = 'rgba(70,52,36,.18)'; g.fillRect(cx - rx * 1.3, cy - rx * 1.3, rx * 2.6, rx * 2.6); g.restore();
  }
}
const canvasTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function roofTiles(rows) { /* telha capa-e-canal em geometria real instanciada */
  const geo = new THREE.CylinderGeometry(0.085, 0.07, 0.42, 7, 1, true, Math.PI / 2, Math.PI);
  geo.rotateX(Math.PI / 2);
  const items = [];
  for (const { x, dir, z0, z1, y } of rows) for (let z = z0; z < z1; z += 0.17) for (let k = 0; k < 4; k++) {
    items.push({ x: x - dir * (k * 0.32) + dir * 0.28, y: y + k * 0.13, z: z + R(-0.008, 0.008), dir, k });
  }
  const mesh = new THREE.InstancedMesh(geo, M.tile, items.length), d = new THREE.Object3D(), col = new THREE.Color();
  items.forEach((t, i) => { d.position.set(t.x, t.y + R(-0.006, 0.006), t.z); d.rotation.set(0, t.dir * Math.PI / 2, 0); d.rotateX(0.38 + R(-0.025, 0.025)); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); col.setHSL(R(0.025, 0.065), R(0.45, 0.62), R(0.24, 0.42)); mesh.setColorAt(i, col); });
  mesh.castShadow = mesh.receiveShadow = true; mesh.material.side = THREE.DoubleSide; Arch.root.add(mesh);
}

function leafGeometry(kind) {
  const s = new THREE.Shape();
  if (kind === 'broad') { s.moveTo(0, 0); s.bezierCurveTo(0.32, 0.15, 0.38, 0.62, 0, 1); s.bezierCurveTo(-0.38, 0.62, -0.32, 0.15, 0, 0); }
  else { s.moveTo(0, 0); for (let i = 1; i <= 6; i++) { s.lineTo(0.17 * (1 - i / 7), i / 7 - 0.05); s.lineTo(0.04, i / 7); } s.lineTo(0, 1); for (let i = 6; i >= 1; i--) { s.lineTo(-0.04, i / 7); s.lineTo(-0.17 * (1 - i / 7), i / 7 - 0.05); } }
  const g = new THREE.ShapeGeometry(s, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); p.setZ(i, -y * y * 0.35 + Math.abs(x) * 0.25); }
  g.computeVertexNormals(); return g;
}
const LEAF = {};
function plant(x, y, z, { n = 14, len = 0.45, kind = 'fern', spread = 1.1, tint = 0.28, face = null, stiff = 1 } = {}) {
  LEAF[kind] ||= leafGeometry(kind);
  const mat = LEAF['m' + kind] ||= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(LEAF[kind], mat, n), d = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = face === null ? rnd() * Math.PI * 2 : face + R(-1.2, 1.2), s = len * R(0.6, 1.15);
    d.position.set(R(-0.04, 0.04), R(-0.03, 0.03), R(-0.04, 0.04)); d.rotation.set(0, a, 0); d.rotateX(R(0.15, spread)); d.rotateZ(R(-0.3, 0.3)); d.scale.setScalar(s); d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix); c.setHSL(tint + R(-0.045, 0.035), R(0.42, 0.66), R(0.17, 0.34)); mesh.setColorAt(i, c);
  }
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.add(mesh); mesh.castShadow = true; mesh.receiveShadow = true;
  Arch.root.add(grp); Motion.plants.push({ grp, phase: rnd() * 6, amp: 0.04 / stiff });
  return grp;
}
function pot(x, z, r = 0.19, y = 0) { Arch.cyl(M.terracotta, r * 0.72, r * 1.7, x, y + r * 0.85, z, { r2: r, seg: 18 }); Arch.cyl(M.terracotta, r * 1.08, 0.035, x, y + r * 1.7, z, { seg: 18 }); Arch.cyl(M.soil, r * 0.9, 0.02, x, y + r * 1.72, z, { seg: 14 }); }
function paintCan(x, y, z, color, tipped = false) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2 });
  Arch.cyl(M.aluminium, 0.035, 0.2, x, y + (tipped ? 0.036 : 0.1), z, tipped ? { rz: Math.PI / 2, ry: R(0, 3) } : {});
  if (!tipped) { Arch.cyl(mat, 0.0365, 0.12, x, y + 0.095, z); Arch.cyl(M.aluminium, 0.02, 0.02, x, y + 0.208, z); Arch.cyl(mat, 0.008, 0.025, x, y + 0.228, z, { seg: 8 }); }
}
function wallLamp(pos, out, power = 1) {
  const p = pos, tip = p.clone().addScaledVector(out, 0.32);
  Arch.beam(M.iron, p, tip, 0.016); Arch.box(M.iron, 0.09, 0.16, 0.09, p.x + out.x * 0.01, p.y, p.z + out.z * 0.01);
  Arch.cyl(M.iron, 0.13, 0.1, tip.x, tip.y - 0.02, tip.z, { r2: 0.03, seg: 14 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), M.lampGlow); bulb.position.set(tip.x, tip.y - 0.085, tip.z); Arch.root.add(bulb);
  const L = new THREE.PointLight(0xffb866, 0, 7, 2); L.position.set(tip.x + out.x * 0.05, tip.y - 0.16, tip.z + out.z * 0.05); L.userData.base = 9 * power; Arch.root.add(L); Motion.pointLights.push(L);
}
function cloth(x0, x1, y, z, color, h) {
  const w = x1 - x0, g = new THREE.PlaneGeometry(w, h, 8, 10); g.translate(0, -h / 2, 0);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.96, side: THREE.DoubleSide }));
  m.position.set((x0 + x1) / 2, y, z); m.castShadow = true; m.receiveShadow = true; Arch.root.add(m);
  Motion.cloths.push({ m, base: g.attributes.position.array.slice(), h, phase: rnd() * 6 });
  for (const k of [-0.42, 0.42]) Arch.box(M.wood, 0.025, 0.09, 0.02, m.position.x + k * w, y + 0.005, z);
}

function buildAlley() {
  const A = Arch, L = -2.5, Rr = 2.5;
  /* piso, canaleta central com grelhas e calçadas */
  A.span(M.floor, -4.4, -0.17, -0.3, 0, -16.1, 12, { cast: false }); A.span(M.floor, 0.17, 4.4, -0.3, 0, -16.1, 12, { cast: false });
  A.span(M.dark, -0.17, 0.17, -0.3, -0.09, -16, 12, { cast: false });
  for (let z = -15.2; z < 11.6; z += 0.075) A.box(M.rust, 0.34, 0.016, 0.028, 0, -0.011, z, { cast: false });
  for (const k of [-0.175, 0.175]) A.box(M.stone, 0.05, 0.03, 27.6, k, 0.001, -1.8, { cast: false });
  for (const s of [-1, 1]) for (let z = -8.8; z < 9; z += 0.62) A.box(M.concreteOld, 0.3, R(0.07, 0.085), 0.6, s * 2.36, 0.035, z + 0.3, { ry: R(-0.012, 0.012) });

  /* ---- lado esquerdo ---- */
  // A1: sobrado ocre com janelas, ar-condicionado e condutor de águas
  A.wall(M.plasterOchre, 'x', L, -1, 4.75, 10, 0, 5.4, [{ a0: 6.2, a1: 7.6, y0: 1.15, y1: 2.45 }, { a0: 6.2, a1: 7.4, y0: 3.4, y1: 4.7 }]);
  A.window(L, 1, 6.9, 1.8, 1.4, 1.3); A.window(L, 1, 6.8, 4.05, 1.2, 1.3, { grill: false, glow: true });
  A.box(M.acBody, 0.34, 0.46, 0.72, L + 0.18, 3.55, 8.6); for (let i = 0; i < 9; i++) A.box(M.iron, 0.012, 0.014, 0.6, L + 0.356, 3.39 + i * 0.04, 8.6, { cast: false });
  for (const k of [-0.28, 0.28]) A.beam(M.rust, V3(L, 3.1, 8.6 + k), V3(L + 0.3, 3.31, 8.6 + k), 0.012);
  A.cable(V3(L + 0.2, 3.32, 8.4), V3(L + 0.06, 0.35, 8.2), -0.05, 0.012);
  A.pipe(M.pvc, [V3(L + 0.11, 5.4, 4.92), V3(L + 0.11, 0.42, 4.92), V3(L + 0.3, 0.14, 4.92)], 0.055, { wall: L });
  A.box(M.concreteOld, 0.34, 0.12, 5.3, L - 0.04, 5.45, 7.35);
  // A (autorizada): muro de reboco com cimalha, tubulações acima da área de pintura
  A.wall(M.plasterWhite, 'x', L, -1, -1.65, 4.75, 0, 3.45);
  A.box(M.concreteOld, 0.4, 0.1, 6.45, L - 0.1, 3.5, 1.55);
  A.pipe(M.ironRed, [V3(L + 0.13, 3.34, 4.8), V3(L + 0.13, 3.34, -1.4), V3(L + 0.13, 3.9, -1.4), V3(L - 0.1, 3.9, -1.4)], 0.045, { wall: L });
  A.pipe(M.pvcWhite, [V3(L + 0.07, 3.22, 4.8), V3(L + 0.07, 3.22, -1.62)], 0.02, { wall: L });
  A.wall(M.brick, 'x', L - 0.9, -1, -1.65, 4.75, 3.4, 4.7, [{ a0: 0.4, a1: 1.5, y0: 3.7, y1: 4.5 }]); A.window(L - 0.9, 1, 0.95, 4.1, 1.1, 0.8, { glow: true, shutter: M.wood });
  A.span(M.concreteOld, L - 1.0, L - 0.05, 3.35, 3.45, -1.65, 4.75);
  // Entrada lateral 1: portão de ferro sob cobogó, passagem real
  A.wall(M.plasterBlue, 'x', L, -1, -3.75, -1.65, 0, 4.3, [{ a0: -3.45, a1: -1.95, y0: 0, y1: 2.35 }, { a0: -3.45, a1: -1.95, y0: 2.6, y1: 3.8 }]);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    const z = -3.45 + 0.125 + i * 0.25, y = 2.72 + j * 0.24;
    for (const k of [-0.115, 0.115]) { A.box(M.cobogo, 0.1, 0.235, 0.02, L - 0.06, y, z + k); A.box(M.cobogo, 0.1, 0.02, 0.23, L - 0.06, y + k * 0.96, z); }
    const t = new THREE.TorusGeometry(0.07, 0.015, 6, 16); A.place(t, L - 0.06, y, z, 0, Math.PI / 2, 0); A.worldUV(t); A.push(t, M.cobogo);
  }
  for (let z = -3.4; z <= -1.99; z += 0.12) { A.cyl(M.ironGreen, 0.012, 2.15, L - 0.1, 1.13, z, { seg: 8 }); A.cyl(M.ironGreen, 0.028, 0.09, L - 0.1, 2.25, z, { r2: 0, seg: 8 }); }
  for (const y of [0.16, 0.95, 2.08]) A.box(M.ironGreen, 0.035, 0.055, 1.5, L - 0.1, y, -2.7);
  A.box(M.ironGreen, 0.02, 0.7, 1.46, L - 0.1, 0.55, -2.7);
  A.box(M.rust, 0.07, 0.15, 0.1, L - 0.07, 1.05, -2.62);
  for (const [y, z] of [[0.16, -2.7], [0.95, -3.35], [0.95, -2.05], [2.08, -2.7]]) A.cyl(M.steel, 0.022, 0.03, L - 0.075, y, z, { rz: Math.PI / 2, seg: 6 });
  A.span(M.tileFloor, L - 1.7, L, -0.02, 0.025, -3.45, -1.95, { cast: false }); A.span(M.dark, L - 1.8, L - 1.7, 0, 2.5, -3.6, -1.8);
  A.span(M.concreteOld, L - 1.7, L - 0.28, 0, 2.5, -3.62, -3.46); A.span(M.concreteOld, L - 1.7, L - 0.28, 0, 2.5, -1.94, -1.78); A.span(M.concreteOld, L - 1.7, L - 0.28, 2.4, 2.5, -3.5, -1.9);
  // Bloco B: tijolo aparente com porta no pavimento superior e escada metálica
  A.wall(M.brick, 'x', L, -1, -9.15, -3.75, 0, 6.2, [{ a0: -8.45, a1: -7.45, y0: 3.15, y1: 5.35 }, { a0: -5.7, a1: -4.5, y0: 3.9, y1: 5.1 }]);
  A.window(L, 1, -5.1, 4.5, 1.2, 1.2, { shutter: null, glow: true });
  A.box(M.woodBlue, 0.05, 2.2, 1.0, L - 0.14, 4.25, -7.95); A.cyl(M.steel, 0.022, 0.07, L - 0.08, 4.2, -7.62, { rz: Math.PI / 2 });
  A.box(M.concrete, 0.36, 0.16, 5.5, L - 0.05, 6.27, -6.45);
  const sx0 = L + 0.08, sx1 = L + 0.98, steps = 15, rise = 3.15 / steps, run = 0.23;
  for (let i = 0; i < steps; i++) {
    const z = -3.95 - i * run, y = (i + 1) * rise;
    A.box(M.rust, 0.9, 0.028, 0.24, (sx0 + sx1) / 2, y, z - run / 2);
    for (let k = 0; k < 6; k++) A.box(M.steel, 0.82, 0.007, 0.008, (sx0 + sx1) / 2, y + 0.018, z - run / 2 - 0.08 + k * 0.032, { cast: false });
  }
  const zTop = -3.95 - steps * run;
  for (const x of [sx0, sx1]) A.beam(M.ironRed, V3(x, 0.05, -3.9), V3(x, 3.1, zTop), 0.045, 8);
  A.span(M.rust, sx0, sx1, 3.11, 3.17, -8.95, zTop);
  for (let i = 0; i <= steps; i += 2) { const z = -3.95 - i * run, y = i * rise + 0.1; A.cyl(M.ironRed, 0.018, 0.95, sx1, y + 0.47, z, { seg: 8 }); A.cyl(M.steel, 0.026, 0.012, sx1, y + 0.02, z, { seg: 6 }); }
  A.beam(M.ironRed, V3(sx1, 1.05, -3.95), V3(sx1, 4.2, zTop), 0.027, 10); A.beam(M.ironRed, V3(sx1, 4.2, zTop), V3(sx1, 4.2, -8.9), 0.027, 10);
  for (const z of [-7.6, -8.2, -8.9]) A.cyl(M.ironRed, 0.018, 1.03, sx1, 3.67, z, { seg: 8 });
  for (const z of [zTop, -8.85]) { A.cyl(M.ironRed, 0.04, 3.12, sx1, 1.56, z, { seg: 10 }); A.box(M.steel, 0.16, 0.02, 0.16, sx1, 0.015, z); A.beam(M.ironRed, V3(L, 2.5, z), V3(sx1, 3.1, z), 0.022); }
  A.pipe(M.rust, [V3(L + 0.1, 6.2, -3.95), V3(L + 0.1, 3.7, -3.95), V3(L + 0.1, 3.7, -6.3), V3(L + 0.1, 0.1, -6.3)], 0.05, { wall: L });

  /* ---- lado direito (de onde vem o sol: muros mais baixos para a luz lateral entrar) ---- */
  A.wall(M.plasterPink, 'x', Rr, 1, 3.85, 10, 0, 2.7, [{ a0: 7.4, a1: 8.6, y0: 0, y1: 2.2 }]);
  A.door(Rr, -1, 8.0, 1.2, 2.05, M.woodBlue);
  for (let z = 3.95; z < 10; z += 0.19) A.box(M.terracotta, 0.34, 0.06, 0.17, Rr + 0.14, 2.74, z, { rz: R(-0.02, 0.02) });
  // padrão de energia e hidrômetro
  A.box(M.acBody, 0.14, 0.52, 0.38, Rr - 0.07, 1.65, 5.2); A.box(M.glass, 0.012, 0.18, 0.2, Rr - 0.146, 1.72, 5.2);
  for (const z of [5.06, 5.34]) A.cyl(M.steel, 0.012, 0.012, Rr - 0.148, 1.48, z, { rz: Math.PI / 2, seg: 6 });
  A.pipe(M.pvcWhite, [V3(Rr - 0.06, 1.92, 5.2), V3(Rr - 0.06, 3.35, 5.2), V3(Rr - 0.06, 3.35, 4.2)], 0.022, { wall: Rr });
  A.box(M.concreteOld, 0.09, 0.34, 0.46, Rr - 0.045, 0.42, 6.35); A.pipe(M.pvc, [V3(Rr - 0.07, 0.05, 6.0), V3(Rr - 0.07, 0.4, 6.0), V3(Rr - 0.07, 0.4, 6.7), V3(Rr - 0.07, 0.05, 6.7)], 0.022, { clamp: false }); A.cyl(M.waterTank, 0.025, 0.05, Rr - 0.09, 0.5, 6.35);
  // B (autorizada)
  A.wall(M.brick, 'x', Rr, 1, -3.85, 3.85, 0, 3.4);
  for (let z = -3.8; z < 3.85; z += 0.125) A.box(M.terracotta, 0.34, 0.11, 0.11, Rr + 0.12, 3.46, z, { ry: R(-0.04, 0.04) });
  A.pipe(M.ironGreen, [V3(Rr - 0.11, 3.28, 3.8), V3(Rr - 0.11, 3.28, -3.76), V3(Rr - 0.11, 0.1, -3.76)], 0.038, { wall: Rr });
  A.wall(M.plasterBlue, 'x', Rr + 1.2, 1, -1.5, 3.5, 0, 5.0, [{ a0: 0.3, a1: 1.7, y0: 3.55, y1: 4.65 }]); A.window(Rr + 1.2, -1, 1.0, 4.1, 1.4, 1.1, { glow: true });
  // Entrada lateral 2: porta de madeira sob marquise de telha
  A.wall(M.plasterOchre, 'x', Rr, 1, -6.2, -3.85, 0, 3.9, [{ a0: -5.65, a1: -4.45, y0: 0, y1: 2.28 }]);
  A.door(Rr, -1, -5.05, 1.2, 2.13, M.wood);
  for (const z of [-5.85, -4.25]) { A.beam(M.wood, V3(Rr, 2.45, z), V3(Rr - 0.62, 2.74, z), 0.032); A.beam(M.wood, V3(Rr, 2.78, z), V3(Rr - 0.66, 2.74, z), 0.032); }
  for (let z = -5.92; z < -4.18; z += 0.1) { A.box(M.wood, 0.015, 0.1, 0.075, Rr - 0.69, 2.7, z); A.cyl(M.wood, 0.036, 0.015, Rr - 0.69, 2.645, z, { rz: Math.PI / 2, seg: 3 }); } // lambrequim
  wallLamp(V3(Rr, 3.2, -5.05), V3(-1, 0, 0), 0.8);
  // C (autorizada)
  A.wall(M.concrete, 'x', Rr, 1, -9.15, -6.2, 0, 3.55);
  A.box(M.concreteOld, 0.42, 0.12, 3.0, Rr + 0.07, 3.61, -7.68);
  for (let z = -9.0; z <= -6.3; z += 0.45) A.beam(M.rust, V3(Rr + 0.1, 3.67, z), V3(Rr + 0.1, 3.98, z + R(-0.04, 0.04)), 0.009);

  /* ---- átrio de composição ---- */
  A.wall(M.concreteOld, 'z', -9.15, 1, -4.4, -2.78, 0, 5.0); A.wall(M.plasterPink, 'z', -9.15, 1, 2.78, 4.4, 0, 3.55);
  A.wall(M.concrete, 'x', -4.2, -1, -16.2, -9.15, 0, 4.7);
  A.wall(M.plasterOchre, 'x', 4.2, 1, -16.2, -9.15, 0, 3.2, [{ a0: -11.1, a1: -10.0, y0: 0, y1: 2.28 }]);
  A.door(4.2, -1, -10.55, 1.1, 2.13, M.ironGreen);
  A.wall(M.plasterWhite, 'z', -16, -1, -4.4, 4.4, 0, 4.35);
  A.box(M.concreteOld, 8.9, 0.14, 0.44, 0, 4.42, -16.1);
  for (const x of [-4.04, 4.04]) A.box(M.concreteOld, 0.28, 4.35, 0.26, x, 2.17, -15.9);
  A.pipe(M.pvc, [V3(-3.97, 4.4, -15.72), V3(-3.97, 0.35, -15.72), V3(-3.7, 0.1, -15.6)], 0.05);
  for (const x of [-2.4, 0, 2.4]) wallLamp(V3(x, 4.17, -16), V3(0, 0, 1), 0.9);
  wallLamp(V3(-2.5, 3.0, -2.7), V3(1, 0, 0), 0.7);
  // mesa de trabalho, latas, lona, banco e cavalete
  A.box(M.wood, 1.5, 0.06, 0.62, 3.25, 0.82, -13.2, { ry: -1.45 });
  for (const [dx, dz] of [[-0.22, -0.65], [0.22, -0.65], [-0.22, 0.65], [0.22, 0.65]]) A.box(M.wood, 0.07, 0.8, 0.07, 3.25 + dx, 0.4, -13.2 + dz);
  const cans = [0xd9442f, 0xf2b632, 0x1f6fb2, 0x2f8f5b, 0xf1ede0, 0x161616, 0xc23c7a, 0x24a7a0];
  cans.forEach((c, i) => paintCan(3.2 + R(-0.14, 0.14), 0.85, -13.75 + i * 0.15, c));
  paintCan(2.6, 0, -12.5, cans[1], true); paintCan(-1.9, 0.0, -8.7, cans[2], true);
  for (let i = 0; i < 4; i++) paintCan(-2.05 + i * 0.1, 0, -4.9 - i * 0.28, cans[i + 2]);
  for (const x of [-3.75, -3.35]) for (let k = 0; k < 3; k++) A.box(M.wood, 0.09, 0.045, 1.7, x + (k - 1) * 0.1, 0.45, -12.4);
  for (const z of [-13.1, -11.7]) A.box(M.concreteOld, 0.52, 0.42, 0.16, -3.55, 0.21, z);
  for (const k of [-0.34, 0.34]) A.beam(M.wood, V3(-3.0 + k, 0, -14.5), V3(-3.05 + k * 0.4, 1.9, -14.85), 0.025);
  A.beam(M.wood, V3(-3.05, 0, -15.35), V3(-3.05, 1.85, -14.88), 0.025); A.box(M.wood, 0.8, 0.05, 0.09, -3.02, 0.82, -14.62);
  const canvasArt = decal(canvasTex(muralFolhas()), 0.74, 0.62, V3(-3.02, 1.2, -14.65), 0.12); canvasArt.material.depthWrite = true; canvasArt.rotation.x = -0.18;
  // caixotes e pneu esquecido
  for (const [x, y, z, ry] of [[-3.7, 0.2, -9.7, 0.2], [-3.25, 0.2, -9.55, -0.3], [-3.55, 0.6, -9.65, 0.5]]) for (let k = 0; k < 3; k++) { for (const s of [-1, 1]) { A.box(M.wood, 0.4, 0.09, 0.025, x + Math.sin(ry) * s * 0.19, y - 0.13 + k * 0.13, z + Math.cos(ry) * s * 0.19, { ry }); A.box(M.wood, 0.025, 0.09, 0.4, x + Math.cos(ry) * s * 0.19, y - 0.13 + k * 0.13, z - Math.sin(ry) * s * 0.19, { ry }); } }
  const tyre = new THREE.TorusGeometry(0.3, 0.095, 12, 28); A.place(tyre, 3.86, 0.38, -15.4, 0, -0.9, 0.1); A.worldUV(tyre); A.push(tyre, M.rubber);

  /* ---- cobertura, caixa-d'água, poste, fios e varal ---- */
  roofTiles([{ x: L - 0.02, dir: 1, z0: -1.55, z1: 4.65, y: 3.52 }, { x: 4.2, dir: -1, z0: -16, z1: -9.3, y: 3.24 }, { x: L - 0.05, dir: 1, z0: -3.7, z1: -1.7, y: 4.34 }]);
  A.pipe(M.aluminium, [V3(3.86, 3.2, -16), V3(3.86, 3.2, -9.3)], 0.065, { clamp: false });
  A.cyl(M.waterTank, 0.56, 0.78, -3.4, 6.65, -5.4, { r2: 0.68, seg: 28 }); A.cyl(M.waterTank, 0.72, 0.08, -3.4, 7.08, -5.4, { seg: 28 }); A.cyl(M.waterTank, 0.7, 0.18, -3.4, 7.2, -5.4, { r2: 0.12, seg: 28 }); A.span(M.concrete, -4.4, -2.6, 6.1, 6.26, -6.4, -4.4);
  const px = 3.05, pz = 5.9;
  A.box(M.concreteOld, 0.17, 7.4, 0.27, px, 3.7, pz); for (let y = 1.2; y < 6; y += 0.55) A.box(M.dark, 0.174, 0.26, 0.12, px, y, pz, { cast: false });
  for (const y of [6.85, 7.25]) { A.box(M.wood, 1.3, 0.09, 0.09, px - 0.1, y, pz); for (const k of [-0.65, -0.3, 0.25, 0.45]) A.cyl(M.glass, 0.03, 0.08, px + k, y + 0.08, pz, { seg: 8 }); }
  A.box(M.steel, 0.36, 0.5, 0.3, px - 0.28, 6.2, pz);
  const hooks = [V3(-2.55, 5.2, 8.9), V3(-2.55, 5.8, -4.2), V3(-2.55, 4.7, 0.2), V3(2.6, 3.5, -6.0), V3(-4.1, 4.65, -11)];
  hooks.forEach((h, i) => { for (let k = 0; k < 3; k++) A.cable(V3(px - 0.7 + k * 0.28, i % 2 ? 6.93 : 7.33, pz), h.clone().add(V3(0, k * 0.07, k * 0.1)), R(0.2, 0.75)); });
  for (let i = 0; i < 7; i++) A.cable(V3(px - 0.2, R(5.7, 6.5), pz), V3(2.55, R(3.2, 3.5), R(3.5, 5)), R(0.1, 0.6), 0.005);
  A.cable(V3(-2.5, 4.55, 2.6), V3(3.7, 4.35, 2.6), 0.1, 0.008);
  cloth(-1.95, -1.35, 4.47, 2.6, 0xd8d3c4, 0.72); cloth(-1.2, -0.45, 4.44, 2.6, 0xb64a34, 0.55); cloth(-0.25, 0.8, 4.43, 2.6, 0x2f7f86, 0.95); cloth(1.0, 1.45, 4.42, 2.6, 0xe0a83c, 0.5);

  /* ---- natureza: bananeira atrás do muro, samambaias, ervas nas juntas e folhas caídas ---- */
  for (const [x, z, y] of [[3.55, 5.0, 2.75], [3.9, 6.9, 3.2], [3.7, -2.6, 3.1], [4.8, -12.8, 3.0]]) { A.beam(M.soil, V3(x, 0, z), V3(x, y, z), 0.085, 9); plant(x, y, z, { n: 13, len: 1.5, kind: 'broad', spread: 1.35, tint: 0.25, stiff: 2.2 }); }
  for (const [x, z, r] of [[-2.15, 5.55, 0.22], [2.18, -6.0, 0.2], [2.16, 4.2, 0.17], [-3.75, -15.35, 0.26], [3.7, -9.7, 0.2]]) { pot(x, z, r); plant(x, r * 1.7, z, { n: 26, len: r * 2.8, spread: 1.25 }); }
  plant(L + 0.06, 3.47, -1.35, { n: 18, len: 0.55, spread: 2.4, face: Math.PI / 2 }); plant(Rr - 0.04, 3.5, 2.9, { n: 20, len: 0.6, spread: 2.5, face: -Math.PI / 2 }); plant(-4.12, 4.7, -13.5, { n: 30, len: 0.75, spread: 2.6, face: Math.PI / 2 }); plant(2.3, 4.45, -15.9, { n: 16, len: 0.5, spread: 2.5, face: 0 });
  for (let i = 0; i < 150; i++) { // ervas espontâneas nas juntas parede–piso
    const s = rnd() < 0.5 ? -1 : 1, yard = i > 110, z = yard ? R(-15.9, -9.4) : R(-8.9, 8.8), x = yard ? s * R(4.02, 4.17) : s * R(2.19, 2.23);
    if (!yard && s < 0 && z < -1.8 && z > -3.6) continue;
    if (i % 2) plant(x, 0.015, z, { n: 5, len: R(0.05, 0.17), kind: rnd() < 0.5 ? 'broad' : 'fern', spread: 1.0, tint: R(0.2, 0.31) });
  }
  const litterGeo = leafGeometry('broad'); litterGeo.rotateX(-Math.PI / 2);
  const litter = new THREE.InstancedMesh(litterGeo, new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), 520), d = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < 520; i++) { const s = rnd() < 0.5 ? -1 : 1, heap = i < 360; d.position.set(heap ? s * (2.2 - Math.pow(rnd(), 2) * 0.7) : R(-3, 3), R(0.006, 0.022), R(-15.5, 9)); if (Math.abs(d.position.x) > 2.05 && d.position.z > -9) d.position.y += 0.075; d.rotation.set(R(-0.12, 0.12), rnd() * 6.3, R(-0.1, 0.1)); d.scale.set(R(0.04, 0.1), 0.06, R(0.05, 0.12)); d.updateMatrix(); litter.setMatrixAt(i, d.matrix); c.setHSL(R(0.05, 0.14), R(0.35, 0.65), R(0.18, 0.38)); litter.setColorAt(i, c); }
  litter.receiveShadow = true; Arch.root.add(litter);
  for (let i = 0; i < 260; i++) A.box(i % 9 ? M.stone : M.terracotta, R(0.012, 0.05), R(0.008, 0.025), R(0.012, 0.05), (rnd() < 0.5 ? -1 : 1) * R(1.6, 2.18), 0.008, R(-8.9, 9), { ry: rnd() * 3, cast: false });

  /* ---- marcas do tempo ---- */
  const gb = grimeTexture('base'), gt = grimeTexture('drip');
  const side = (x, z, len, ry) => { decal(gb, len, 0.85, V3(x, 0.43, z), ry, { opacity: 0.85 }); };
  side(L + 0.008, 7.4, 5.1, Math.PI / 2); side(L + 0.008, -6.45, 5.3, Math.PI / 2); side(Rr - 0.008, 5.6, 3.4, -Math.PI / 2); side(Rr - 0.008, -7.7, 2.9, -Math.PI / 2); side(-4.19, -12.6, 6.8, Math.PI / 2); side(4.19, -13.4, 4.6, -Math.PI / 2);
  decal(gt, 6.3, 1.3, V3(L + 0.006, 2.76, 1.55), Math.PI / 2, { opacity: 0.55 }); decal(gt, 7.6, 1.4, V3(Rr - 0.006, 2.68, 0), -Math.PI / 2, { opacity: 0.6 }); decal(gt, 8.4, 1.5, V3(0, 3.6, -15.993), 0, { opacity: 0.5 }); decal(gt, 6.8, 1.8, V3(-4.19, 3.75, -12.6), Math.PI / 2, { opacity: 0.8 });
  for (const w of WALLS) { // variação única por mural: quebra a repetição da textura
    const c = canvasOf(1024, 448), g = c.getContext('2d');
    for (let i = 0; i < 70; i++) { const x = rnd() * 1024, y = rnd() * 448, r = R(30, 150), dark = rnd() < 0.7, gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, dark ? `rgba(34,28,20,${R(0.04, 0.17)})` : `rgba(226,214,190,${R(0.03, 0.11)})`); gr.addColorStop(1, dark ? 'rgba(34,28,20,0)' : 'rgba(226,214,190,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    if (w.mat === 'plasterWhite') peelPatches(g, w.id === 'cal' ? 4 : 5);
    w.patina = c; // a exportação da obra usa a mesma variação vista na cena
    const m = decal(canvasTex(c), w.w, w.h, w.origin.clone().addScaledVector(w.right, w.w / 2).add(V3(0, w.h / 2, 0)).addScaledVector(w.normal, 0.003), Math.atan2(w.normal.x, w.normal.z));
    m.renderOrder = 1;
  }
  // murais originais permanentes
  decal(canvasTex(muralArara()), 4.2, 2.62, V3(-4.188, 2.05, -12.55), Math.PI / 2, { opacity: 0.96 });
  decal(canvasTex(muralFolhas()), 1.15, 0.96, V3(L + 0.011, 1.4, 9.1), Math.PI / 2, { opacity: 0.8 });
  // sinalização
  const title = decal(signTexture(['GALERIA DO BECO', 'arte urbana a céu aberto · Rondônia'], { w: 768, h: 192, bg: '#173a38', fg: '#f0dfae', font: 78 }), 1.85, 0.46, V3(Rr - 0.02, 2.2, 4.72), -Math.PI / 2); title.material.depthWrite = true;
  decal(signTexture(['PAREDE PRIVADA', 'não pintar'], { w: 384, h: 160, bg: '#d8cdb0', fg: '#8a2d1e', font: 44 }), 0.52, 0.22, V3(L + 0.014, 2.0, 5.55), Math.PI / 2);
  for (const wall of WALLS) {
    const letter = wall.short[0], t = signTexture([`MURAL ${letter}`, 'parede autorizada'], { w: 384, h: 150, bg: '#f2b632', fg: '#1b211f', font: 62 });
    const p = wall.origin.clone().addScaledVector(wall.right, 0.32).add(V3(0, wall.h + (wall.id === 'atrio' ? 0.16 : -0.0), 0)).addScaledVector(wall.normal, wall.id === 'atrio' ? 0.03 : 0.19);
    p.y = wall.id === 'atrio' ? 4.1 : 3.09;
    decal(t, 0.46, 0.18, p, Math.atan2(wall.normal.x, wall.normal.z));
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { // cantoneiras pintadas delimitam a área livre
      const c0 = wall.origin.clone().addScaledVector(wall.right, u * wall.w).add(V3(0, v * wall.h, 0)).addScaledVector(wall.normal, 0.006);
      const along = wall.right.clone().multiplyScalar(u ? -0.16 : 0.16);
      A.beam(markMat, c0, c0.clone().add(along), 0.006, 4); A.beam(markMat, c0, c0.clone().add(V3(0, v ? -0.16 : 0.16, 0)), 0.006, 4);
    }
  }
  // fundo distante: telhados e fachada além da entrada, para o beco não terminar no vazio
  A.wall(M.concreteOld, 'z', 13.5, 1, -9, 9, 0, 4.2); for (const x of [-4, -1.2, 2, 4.8]) { A.box(M.glass, 1.2, 1.1, 0.05, x, 2.4, 13.47); A.box(M.ironGreen, 1.35, 0.07, 0.09, x, 1.8, 13.45); }
  A.span(M.floor, -9, 9, -0.35, -0.02, 11.9, 13.6, { cast: false });
  A.span(M.soil, -14, 14, -0.6, -0.31, -22, 18, { cast: false });
}
const markMat = new THREE.MeshStandardMaterial({ color: 0xf2b632, roughness: 0.7 });

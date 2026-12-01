// Olho fictício (macro), íris dinâmica, fibras, cosmos derivado do mesmo campo polar e conjunto óptico.
import * as THREE from '../vendor/three.module.js';

export const IRIS_OUT = 0.54; // raio externo da íris (unidades da cena)
export const R_MIN = 0.09, R_MAX = 0.25; // raio pupilar
export const irisZ = (r) => 0.79 + 0.05 * (r / IRIS_OUT);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash2 = (x, y) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 3) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.05; a *= 0.5; } return s / (1 - Math.pow(0.5, o)) * 0.5 + 0; }

/** Campo polar compartilhado: textura da íris, fibras e densidade do cosmos usam esta mesma função. */
export function irisField(theta, v) {
  const cx = Math.cos(theta), sy = Math.sin(theta);
  const streak = fbm(cx * 34 + v * 0.35, sy * 34 + v * 0.15, 3);
  return clamp((streak - 0.12) * 3.4, 0, 1);
}

export const PIGMENTS = {
  castanho: { label: 'Castanho esverdeado', inner: [150, 104, 52], mid: [132, 112, 52], outer: [78, 92, 50], fleck: [186, 134, 64], cosmic: [[1, 0.55, 0.25], [0.3, 0.85, 0.7]] },
  ambar: { label: 'Âmbar', inner: [176, 112, 40], mid: [160, 96, 34], outer: [102, 62, 28], fleck: [214, 150, 60], cosmic: [[1, 0.7, 0.2], [0.9, 0.35, 0.3]] },
  azul: { label: 'Azul acinzentado', inner: [150, 150, 140], mid: [96, 124, 150], outer: [58, 78, 110], fleck: [180, 170, 150], cosmic: [[0.45, 0.7, 1], [0.8, 0.5, 1]] },
};

function paintIris(canvas, pig) {
  const W = canvas.width, H = canvas.height;
  const g = canvas.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    const t1 = sstep(0, 0.32, v), t2 = sstep(0.45, 1, v);
    for (let x = 0; x < W; x++) {
      const th = (x / W) * Math.PI * 2, cx = Math.cos(th), sy = Math.sin(th);
      const streak = fbm(cx * 34 + v * 0.35, sy * 34 + v * 0.15, 3);
      const broad = fbm(cx * 3 + 10 + v * 2, sy * 3 + v * 1.3, 3);
      let b = 0.55 + 0.95 * streak;
      const n3 = fbm(cx * 9 + v * 5, sy * 9 + 3, 2);
      if (v > 0.28 && v < 0.8 && n3 > 0.62) b *= 0.4;
      b *= 1 + 0.25 * Math.exp(-Math.pow((v - 0.3) / 0.03, 2));
      if (v > 0.92) b *= 0.65;
      const fl = sstep(0.55, 0.7, broad) * 0.65;
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        let col = lerp(lerp(pig.inner[c], pig.mid[c], t1), pig.outer[c], t2);
        col = lerp(col, pig.fleck[c], fl);
        d[i + c] = clamp(col * b, 0, 255);
      }
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

function makeSclera(size = 512) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size / 2;
  const g = c.getContext('2d');
  g.fillStyle = '#e9e1d3'; g.fillRect(0, 0, c.width, c.height);
  const r = rngFrom(11);
  const im = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < im.data.length; i += 4) { const n = (r() - 0.5) * 10; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n * 1.2; }
  g.putImageData(im, 0, 0);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(${150 + r() * 40},${40 + r() * 30},${40 + r() * 30},${0.12 + r() * 0.3})`;
    g.lineWidth = 0.6 + r() * 1.6;
    let x = r() * c.width, y = r() * c.height;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { const cx2 = x + (r() - 0.35) * 40, cy2 = y + (r() - 0.5) * 22; x = cx2 + (r() - 0.35) * 30; y = cy2 + (r() - 0.5) * 16; g.quadraticCurveTo(cx2, cy2, x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function spriteTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function disposeObject(root) {
  const mats = new Set();
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
  });
  mats.forEach((m) => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); });
}

/* ===================================================================== */
export function createEyeWorld(renderer, q, seed = 7) {
  const root = new THREE.Group();
  const eye = new THREE.Group(); // tudo que desvanece na transição
  const cosmos = new THREE.Group();
  root.add(eye, cosmos);
  const rnd = rngFrom(seed);
  const fadeMats = []; // {m, base}
  const reg = (m, base = 1) => { fadeMats.push({ m, base }); return m; };

  // esclera com abertura frontal (P01)
  const alpha = Math.asin(IRIS_OUT);
  const sg = new THREE.SphereGeometry(1, 72, 48, 0, Math.PI * 2, alpha, Math.PI - alpha);
  sg.rotateX(Math.PI / 2);
  const scl = new THREE.Mesh(sg, reg(new THREE.MeshPhysicalMaterial({ map: makeSclera(), roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.DoubleSide, envMapIntensity: 0.9 })));
  eye.add(scl);
  // córnea: calota curva fina, reflexo e Fresnel do material físico
  const a = IRIS_OUT, h = 0.22, Rc = (a * a + h * h) / (2 * h);
  const cg = new THREE.SphereGeometry(Rc, 64, 28, 0, Math.PI * 2, 0, Math.asin(a / Rc));
  cg.rotateX(Math.PI / 2);
  const cornea = new THREE.Mesh(cg, reg(new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.02, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, opacity: 1, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.376, specularIntensity: 1, envMapIntensity: 1.6, depthWrite: false }), 1));
  cornea.position.z = 1.06 - Rc;
  cornea.renderOrder = 3;
  eye.add(cornea);

  // íris anular dinâmica (P02): raio interno acompanha a pupila; UV (θ, v)
  const A = q.irisA, Rr = q.irisR;
  const ig = new THREE.BufferGeometry();
  const pos = new Float32Array((A + 1) * (Rr + 1) * 3);
  const uv = new Float32Array((A + 1) * (Rr + 1) * 2);
  const relief = new Float32Array((A + 1) * (Rr + 1));
  const idx = [];
  for (let j = 0; j <= Rr; j++) for (let i = 0; i <= A; i++) {
    const k = j * (A + 1) + i, th = (i / A) * Math.PI * 2, v = j / Rr;
    uv[k * 2] = i / A; uv[k * 2 + 1] = 1 - v;
    const f = irisField(th, v);
    relief[k] = 0.011 * f + 0.014 * Math.exp(-Math.pow((v - 0.3) / 0.04, 2)) - 0.012 * (fbm(Math.cos(th) * 9 + v * 5, Math.sin(th) * 9 + 3, 2) > 0.62 && v > 0.28 && v < 0.8 ? 1 : 0);
  }
  for (let j = 0; j < Rr; j++) for (let i = 0; i < A; i++) {
    const a0 = j * (A + 1) + i, b0 = a0 + 1, c0 = a0 + A + 1, d0 = c0 + 1;
    idx.push(a0, b0, c0, b0, d0, c0);
  }
  ig.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  ig.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  ig.setIndex(idx);
  const tw = q.irisTex;
  const irisCanvas = document.createElement('canvas'); irisCanvas.width = tw; irisCanvas.height = tw / 4;
  const irisTex = new THREE.CanvasTexture(irisCanvas);
  irisTex.colorSpace = THREE.SRGBColorSpace; irisTex.wrapS = THREE.RepeatWrapping; irisTex.anisotropy = 4;
  const irisMat = reg(new THREE.MeshStandardMaterial({ map: irisTex, bumpMap: irisTex, bumpScale: 2.2, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 }));
  const iris = new THREE.Mesh(ig, irisMat);
  eye.add(iris);

  // fibras maiores (P03): fitas agrupadas em uma única geometria
  const NF = q.fibers, SEG = 5;
  const fibData = [];
  for (let i = 0; i < NF; i++) fibData.push({ th: rnd() * Math.PI * 2, v0: rnd() * 0.55, len: 0.25 + rnd() * 0.35, w: 0.0009 + rnd() * 0.0016, wig: (rnd() - 0.5) * 0.05, ph: rnd() * 6.28, jade: rnd() });
  const fpos = new Float32Array(NF * (SEG + 1) * 2 * 3);
  const fcol = new Float32Array(NF * (SEG + 1) * 2 * 3);
  const fidx = [];
  const cu = new THREE.Color(0xb87333), cj = new THREE.Color(0x3f8f6f), cc = new THREE.Color();
  for (let i = 0; i < NF; i++) {
    cc.copy(cu).lerp(cj, fibData[i].jade);
    for (let s = 0; s <= SEG; s++) for (let e = 0; e < 2; e++) {
      const k = (i * (SEG + 1) + s) * 2 + e;
      const shade = 0.6 + 0.5 * Math.sin((s / SEG) * Math.PI);
      fcol[k * 3] = cc.r * shade; fcol[k * 3 + 1] = cc.g * shade; fcol[k * 3 + 2] = cc.b * shade;
    }
    for (let s = 0; s < SEG; s++) { const k = (i * (SEG + 1) + s) * 2; fidx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  fg.setAttribute('color', new THREE.BufferAttribute(fcol, 3));
  fg.setIndex(fidx);
  const fibers = new THREE.Mesh(fg, reg(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }), 0.38));
  fibers.renderOrder = 1; fibers.frustumCulled = false;
  eye.add(fibers);

  // pupila: abertura escura com campo profundo (estrelas surgem com a ampliação)
  const pupilMat = reg(new THREE.MeshBasicMaterial({ color: 0x050304 }));
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.3, 48), pupilMat);
  pupil.position.z = 0.7;
  eye.add(pupil);
  const sp = new Float32Array(q.deepStars * 3);
  for (let i = 0; i < q.deepStars; i++) { const r = Math.sqrt(rnd()) * 0.27, t = rnd() * 6.283; sp[i * 3] = Math.cos(t) * r; sp[i * 3 + 1] = Math.sin(t) * r; sp[i * 3 + 2] = 0.6 + rnd() * 0.09; }
  const sgm = new THREE.BufferGeometry(); sgm.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sprite = spriteTexture();
  const starMat = reg(new THREE.PointsMaterial({ color: 0xbfd4ff, size: 0.006, map: sprite, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), 1);
  eye.add(new THREE.Points(sgm, starMat));

  // conjunto óptico (P05): base em anel, anel de luz e régua graduada
  const stand = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 14, 64), reg(new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.5, metalness: 0.6 })));
  stand.rotation.x = Math.PI / 2 + 0.2; stand.position.set(0, -0.95, 0.15);
  eye.add(stand);
  const ringLight = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.025, 10, 96), reg(new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 0.8 }), 0.8));
  ringLight.position.z = 1.7;
  eye.add(ringLight);
  const rulerG = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 0.02), reg(new THREE.MeshStandardMaterial({ color: 0x8f949a, roughness: 0.5, metalness: 0.5 })));
  rulerG.add(bar);
  const tickGeo = new THREE.BoxGeometry(0.008, 0.05, 0.015);
  const ticks = new THREE.InstancedMesh(tickGeo, reg(new THREE.MeshStandardMaterial({ color: 0x15171a })), 21);
  const dm = new THREE.Object3D();
  for (let i = 0; i < 21; i++) { dm.position.set(-1 + i * 0.1, 0.03 + (i % 5 === 0 ? 0.01 : 0), 0.015); dm.scale.set(1, i % 5 === 0 ? 1.5 : 1, 1); dm.updateMatrix(); ticks.setMatrixAt(i, dm.matrix); }
  rulerG.add(ticks);
  rulerG.position.set(0, -1.28, 0.9);
  eye.add(rulerG);

  /* ---- cosmos (P06): derivado do campo polar, com origem local própria ---- */
  let cosmosBuilt = '';
  const cosmicMats = [];
  function buildCosmos(theta, v, pigKey) {
    const key = `${theta.toFixed(3)}|${v.toFixed(3)}|${pigKey}`;
    if (key === cosmosBuilt) return;
    cosmosBuilt = key;
    while (cosmos.children.length) { const c = cosmos.children.pop(); disposeObject(c); }
    cosmicMats.length = 0;
    const pig = PIGMENTS[pigKey], pr = rngFrom(seed + 99);
    const rF = lerp(R_MIN, IRIS_OUT, v);
    const N = q.particles;
    const pos3 = new Float32Array(N * 3), col3 = new Float32Array(N * 3);
    const cA = new THREE.Color(...pig.cosmic[0]), cB = new THREE.Color(...pig.cosmic[1]), c = new THREE.Color();
    let n = 0, tries = 0;
    while (n < N && tries++ < N * 30) {
      const s = (pr() - 0.5) * 0.7, t = (pr() - 0.5) * 0.7;
      const rw = Math.max(0.05, rF + s);
      const dens = irisField(theta + t / rw, clamp((rw - R_MIN) / (IRIS_OUT - R_MIN), 0, 1));
      if (pr() > Math.pow(dens, 1.4) * (1 - 0.6 * Math.abs(t) / 0.35)) continue;
      const z = -0.95 + Math.pow(pr(), 0.8) * 1.05 + (pr() - 0.5) * 0.04;
      pos3[n * 3] = s; pos3[n * 3 + 1] = t; pos3[n * 3 + 2] = z;
      c.copy(dens + (pr() - 0.5) * 0.5 > 0.45 ? cA : cB).multiplyScalar(0.35 + 0.55 * pr());
      col3[n * 3] = c.r; col3[n * 3 + 1] = c.g; col3[n * 3 + 2] = c.b;
      n++;
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos3.subarray(0, n * 3), 3));
    pg.setAttribute('color', new THREE.BufferAttribute(col3.subarray(0, n * 3), 3));
    const pm = new THREE.PointsMaterial({ size: q.pointSize, map: sprite, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    cosmos.add(new THREE.Points(pg, pm)); cosmicMats.push(pm);
    // filamentos: curvas que seguem a direção radial do setor e descem em profundidade
    const lp = [], lc = [];
    for (let f = 0; f < q.filaments; f++) {
      let s = (pr() - 0.5) * 0.7, t = (pr() - 0.5) * 0.7, z = -0.05 - pr() * 0.8;
      const rw = Math.max(0.05, rF + s);
      if (pr() > Math.pow(irisField(theta + t / rw, clamp((rw - R_MIN) / (IRIS_OUT - R_MIN), 0, 1)), 1.2)) { f--; if (pr() < 0.7) continue; }
      c.copy(pr() < 0.5 ? cA : cB);
      for (let k = 0; k < 8; k++) {
        const s2 = s + (pr() - 0.4) * 0.05, t2 = t + (pr() - 0.5) * 0.02, z2 = z - 0.035 - pr() * 0.02;
        lp.push(s, t, z, s2, t2, z2); lc.push(c.r, c.g, c.b, c.r, c.g, c.b);
        s = s2; t = t2; z = z2;
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    const lm = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    cosmos.add(new THREE.LineSegments(lg, lm)); cosmicMats.push(lm);
    // névoa limitada: sprites grandes, poucos
    for (let i = 0; i < q.dust; i++) {
      const s = (pr() - 0.5) * 0.6, t = (pr() - 0.5) * 0.6;
      const rw = Math.max(0.05, rF + s);
      const dens = irisField(theta + t / rw, clamp((rw - R_MIN) / (IRIS_OUT - R_MIN), 0, 1));
      const sm = new THREE.SpriteMaterial({ map: sprite, color: new THREE.Color().copy(dens > 0.4 ? cA : cB), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const spr = new THREE.Sprite(sm);
      spr.position.set(s, t, -0.55 - pr() * 0.4);
      const sc = 0.25 + pr() * 0.4;
      spr.scale.set(sc, sc, 1);
      cosmos.add(spr); cosmicMats.push(sm);
      sm.userData = { k: 0.1 + 0.16 * dens };
    }
    // posiciona o referencial local: origem no ponto do setor, eixo x radial
    const rr = lerp(R_MIN, IRIS_OUT, v);
    cosmos.position.set(rr * Math.cos(theta), rr * Math.sin(theta), irisZ(rr));
    cosmos.rotation.set(0, 0, theta);
  }

  /* ---- atualização ---- */
  let pupilR = -1;
  const tmp = new THREE.Vector3();
  function setPupil(r) {
    if (Math.abs(r - pupilR) < 0.0012) return;
    pupilR = r;
    let k = 0;
    for (let j = 0; j <= Rr; j++) {
      const v = j / Rr, rad = lerp(r, IRIS_OUT, v), z0 = irisZ(rad);
      for (let i = 0; i <= A; i++, k++) {
        const th = (i / A) * Math.PI * 2;
        pos[k * 3] = rad * Math.cos(th); pos[k * 3 + 1] = rad * Math.sin(th); pos[k * 3 + 2] = z0 + relief[k];
      }
    }
    ig.attributes.position.needsUpdate = true;
    ig.computeVertexNormals();
    // fibras acompanham a pupila
    let m = 0;
    for (let i = 0; i < NF; i++) {
      const f = fibData[i];
      for (let s = 0; s <= SEG; s++) {
        const v = Math.min(1, f.v0 + (s / SEG) * f.len);
        const rad = lerp(r, IRIS_OUT, v), th = f.th + f.wig * Math.sin(v * 12 + f.ph);
        const cx = Math.cos(th), sy = Math.sin(th), z = irisZ(rad) + 0.013 + relief[Math.min(relief.length - 1, Math.floor(v * Rr) * (A + 1) + Math.floor((th / (Math.PI * 2) % 1 + 1) % 1 * A))];
        const w = f.w * (0.5 + Math.sin((s / SEG) * Math.PI));
        for (let e = -1; e <= 1; e += 2) {
          fpos[m++] = rad * cx - sy * w * e; fpos[m++] = rad * sy + cx * w * e; fpos[m++] = z;
        }
      }
    }
    fg.attributes.position.needsUpdate = true;
  }

  const fadeState = { eyeT: false };
  function setStage(t, sector, pigKey) {
    const eyeFade = 1 - sstep(0.7, 0.92, t);
    const cos = sstep(0.55, 0.82, t);
    const needT = eyeFade < 0.999;
    for (const { m, base } of fadeMats) {
      if (needT !== fadeState.eyeT) { m.transparent = needT || base < 1; m.needsUpdate = true; }
      m.opacity = base * eyeFade;
    }
    fadeState.eyeT = needT;
    eye.visible = eyeFade > 0.01;
    cosmos.visible = cos > 0.01;
    if (cosmos.visible) {
      buildCosmos(sector.theta, sector.v, pigKey);
      for (const m of cosmicMats) m.opacity = m.userData && m.userData.k ? m.userData.k * cos : (m.isLineBasicMaterial ? 0.16 : 0.7) * cos;
    }
    starMat.opacity = sstep(0.25, 0.7, t) * eyeFade;
    pupilMat.color.setRGB(0.008 + 0.01 * t, 0.006 + 0.014 * t, 0.01 + 0.05 * t);
    api.deep = sstep(0.55, 0.92, t);
    ringLight.visible = t < 0.4;
    stand.visible = t < 0.4;
    rulerG.visible = t < 0.4;
  }

  const api = {
    root, eye, cosmos, iris, cornea, fibers,
    setPigment(key) { paintIris(irisCanvas, PIGMENTS[key]); irisTex.needsUpdate = true; cosmosBuilt = ''; },
    setPupil, setStage,
    update(time) {
      cosmos.rotation.z += 0; // origem local independente; deriva visual suave abaixo
      if (cosmos.visible) cosmos.children.forEach((c, i) => { if (c.isPoints) c.rotation.z = Math.sin(time * 0.05) * 0.02; });
    },
    dispose() { disposeObject(root); sprite.dispose(); },
  };
  api.setPupil(0.16);
  return api;
}

/** Ambiente procedural: janela retangular emissiva + penumbra grafite (refletido pela córnea). */
export function buildEnvScene() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x14161a);
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: 0x1b1e23, side: THREE.BackSide }));
  s.add(room);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  s.add(win);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.0), new THREE.MeshBasicMaterial({ color: 0x08090a, side: THREE.DoubleSide }));
  frame.position.z = -0.01; win.add(frame);
  return { scene: s, win };
}

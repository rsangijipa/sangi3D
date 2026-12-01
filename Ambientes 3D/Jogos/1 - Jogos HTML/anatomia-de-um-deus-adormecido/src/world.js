// Construção procedural das três regiões. Cada região é construída ao entrar e descartada ao sair.
import * as THREE from '../vendor/three.module.js';
import { EDGES } from './sim.js';

/* ---------- utilidades ---------- */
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
const sstep = (t) => t * t * (3 - 2 * t);
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = sstep(x - xi), yf = sstep(y - yi);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return (a + (b - a) * xf) + ((c + (d - c) * xf) - (a + (b - a) * xf)) * yf;
}
function fbm(x, y, oct = 4) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f); f *= 2.03; amp *= 0.5; }
  return s;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, v) => sstep(clamp((v - a) / (b - a), 0, 1));

export function disposeObject(root) {
  const mats = new Set();
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    if (o.isInstancedMesh && o.instanceMatrix) o.dispose?.();
  });
  mats.forEach((m) => {
    for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose();
    m.dispose();
  });
}

/** Deslocamento respiratório no vertex shader (mesma fórmula de breathDisp em JS). */
export function addBreath(mat, uniforms, { instanced = false, amp = 1.6, radius = 90 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPhase = uniforms.uPhase;
    sh.vertexShader = 'uniform float uPhase;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      vec2 bp = ${instanced ? 'instanceMatrix[3].xz' : 'position.xz'};
      float bm = exp(-dot(bp, bp) / ${(radius * radius).toFixed(1)});
      float bd = ${amp.toFixed(3)} * sin(uPhase - dot(bp, vec2(0.01, 0.006))) * bm;
      transformed.y += bd${instanced ? ' / length(instanceMatrix[1].xyz)' : ''};
    `);
  };
  mat.customProgramCacheKey = () => 'breath' + instanced + amp + radius;
}
const SURF_AMP = 1.6, SURF_R = 90;
export const breathDisp = (x, z, phase) => SURF_AMP * Math.sin(phase - (x * 0.01 + z * 0.006)) * Math.exp(-(x * x + z * z) / (SURF_R * SURF_R));

function detailTexture(size = 256, seed = 3, repeat = 40) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const r = rngFrom(seed);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = 0.82 + 0.22 * fbm(x * 0.05 + seed, y * 0.05, 3) + 0.1 * (r() - 0.5);
    const v = Math.max(0, Math.min(255, n * 255)) | 0;
    const i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function radialTube(curve, segs, radialSeg, radiusFn) {
  const g = new THREE.TubeGeometry(curve, segs, 1, radialSeg, false);
  const pos = g.attributes.position;
  const ring = radialSeg + 1;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const f = radiusFn(i / segs);
    for (let j = 0; j < ring; j++) {
      const idx = i * ring + j;
      v.fromBufferAttribute(pos, idx).sub(c);
      v.multiplyScalar(f);
      pos.setXYZ(idx, c.x + v.x, c.y + v.y, c.z + v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/* =====================================================================
   REGIÃO 1 — SUPERFÍCIE (unidade: metro)
   ===================================================================== */
const PORE = { x: 30, z: -16 };
export const SURFACE_SPAWN = { x: -58, z: 56 };

function ribCurveZ(k, x) { return -84 + k * 28 + 10 * Math.sin(x * 0.022 + k * 1.3); }
function ribTaper(x) { return Math.pow(Math.max(0, Math.sin(Math.PI * clamp((x + 115) / 230, 0, 1))), 0.6); }

function ribSum(x, z) {
  const pr = Math.hypot(x - PORE.x, z - PORE.z);
  const ribMask = 1 - Math.exp(-(pr * pr) / 400);
  const tp = ribTaper(x);
  let s = 0;
  for (let k = 0; k < 7; k++) {
    const d = z - ribCurveZ(k, x);
    const A = 7.5 * (0.75 + 0.25 * Math.sin(k * 2.1)) * tp;
    const w = 6.5 + 3 * tp;
    s += A * Math.exp(-(d * d) / (w * w)) * ribMask;
  }
  return s;
}
export function surfaceHeight(x, z) {
  let h = (fbm(x * 0.008 + 11, z * 0.008 + 4, 4) - 0.5) * 24 + (fbm(x * 0.05, z * 0.05, 3) - 0.5) * 3;
  const pr = Math.hypot(x - PORE.x, z - PORE.z);
  h += ribSum(x, z);
  h -= 9 * Math.exp(-(pr * pr) / 144);
  h -= 46 * smoothstep(96, 122, Math.max(Math.abs(x), Math.abs(z))); // a borda do tile mergulha na névoa
  return h;
}
export function surfaceGround(x, z, phase) { return surfaceHeight(x, z) + breathDisp(x, z, phase); }

export function buildSurface(q, ctx) {
  const group = new THREE.Group();
  const U = ctx.uniforms;
  const rnd = rngFrom(ctx.seed);
  const N = q.terrainSeg;
  const S = 240;
  // terreno
  const tg = new THREE.PlaneGeometry(S, S, N, N);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const slate = new THREE.Color(0x77808a), moss = new THREE.Color(0x6e8f3c), amber = new THREE.Color(0xc79a48), wet = new THREE.Color(0x3a3f44), bone = new THREE.Color(0xc9bda4);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = surfaceHeight(x, z);
    pos.setY(i, h);
    const e = 1.2;
    const sx = (surfaceHeight(x + e, z) - surfaceHeight(x - e, z)) / (2 * e);
    const sz = (surfaceHeight(x, z + e) - surfaceHeight(x, z - e)) / (2 * e);
    const slope = Math.hypot(sx, sz);
    const nm = fbm(x * 0.06 + 40, z * 0.06, 3);
    const rib = ribSum(x, z);
    const mossAmt = clamp(1.1 - slope * 1.8, 0, 1) * smoothstep(0.4, 0.66, nm) * 0.8 * (1 - clamp(rib / 6, 0, 1));
    const strat = 0.88 + 0.24 * (0.5 + 0.5 * Math.sin(h * 1.15 + fbm(x * 0.03, z * 0.03, 2) * 7));
    c.copy(slate).multiplyScalar(strat).lerp(moss, mossAmt);
    c.lerp(bone, Math.pow(clamp(rib / 5.5, 0, 1), 1.5) * 0.9);
    const li = smoothstep(0.62, 0.72, fbm(x * 0.12, z * 0.12 + 9, 3)) * 0.65;
    c.lerp(amber, li * (0.4 + 0.6 * clamp(slope * 2, 0, 1)));
    const pr = Math.hypot(x - PORE.x, z - PORE.z);
    c.lerp(wet, Math.exp(-(pr * pr) / 260));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.computeVertexNormals();
  const detail = detailTexture(256, 5, 48);
  const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughness: 0.93, metalness: 0 });
  addBreath(tmat, U, { amp: SURF_AMP, radius: SURF_R });
  const terrain = new THREE.Mesh(tg, tmat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // rochas / musgo / líquen (instanciados)
  const place = (count, accept) => {
    const out = [];
    let tries = 0;
    while (out.length < count && tries++ < count * 12) {
      const x = (rnd() - 0.5) * (S - 12), z = (rnd() - 0.5) * (S - 12);
      const e = 1.0;
      const slope = Math.hypot(surfaceHeight(x + e, z) - surfaceHeight(x - e, z), surfaceHeight(x, z + e) - surfaceHeight(x, z - e)) / (2 * e);
      if (accept(x, z, slope)) out.push([x, surfaceHeight(x, z), z, slope]);
    }
    return out;
  };
  const dummy = new THREE.Object3D();
  const farPore = (x, z) => Math.hypot(x - PORE.x, z - PORE.z) > 13;

  const rg = new THREE.IcosahedronGeometry(1, 1);
  const rp = rg.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const f = 0.75 + 0.5 * hash2(Math.round(rp.getX(i) * 40), Math.round(rp.getZ(i) * 40) + Math.round(rp.getY(i) * 40));
    rp.setXYZ(i, rp.getX(i) * f * 1.25, rp.getY(i) * f * 0.8, rp.getZ(i) * f);
  }
  rg.computeVertexNormals();
  const rmat = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.9, metalness: 0.02 });
  addBreath(rmat, U, { instanced: true, amp: SURF_AMP, radius: SURF_R });
  const rocks = new THREE.InstancedMesh(rg, rmat, q.rocks);
  place(q.rocks, (x, z, s) => farPore(x, z) && s > 0.12).forEach((p, i) => {
    const sc = 0.5 + rnd() * rnd() * 3.2;
    dummy.position.set(p[0], p[1] + sc * 0.15, p[2]);
    dummy.rotation.set(0, rnd() * 6.28, 0);
    dummy.scale.set(sc, sc * (0.7 + rnd() * 0.5), sc);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    c.setHSL(0.58, 0.06, 0.4 + rnd() * 0.2);
    rocks.setColorAt(i, c);
  });
  rocks.castShadow = true; rocks.receiveShadow = true;
  rocks.count = Math.min(rocks.count, q.rocks);
  group.add(rocks);

  const mg = new THREE.SphereGeometry(1, 7, 4);
  mg.scale(1, 0.4, 1);
  const mmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  addBreath(mmat, U, { instanced: true, amp: SURF_AMP, radius: SURF_R });
  const tufts = new THREE.InstancedMesh(mg, mmat, q.tufts);
  place(q.tufts, (x, z, s) => farPore(x, z) && s < 0.5 && ribSum(x, z) < 3).forEach((p, i) => {
    const sc = 0.35 + rnd() * 0.7;
    dummy.position.set(p[0], p[1] + 0.03, p[2]);
    dummy.rotation.set(0, rnd() * 6.28, 0);
    dummy.scale.set(sc, sc * (0.8 + rnd()), sc);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
    c.setHSL(0.2 + rnd() * 0.06, 0.42, 0.2 + rnd() * 0.1);
    tufts.setColorAt(i, c);
  });
  group.add(tufts);

  const lg = new THREE.CylinderGeometry(1, 1, 0.08, 9);
  const lmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  addBreath(lmat, U, { instanced: true, amp: SURF_AMP, radius: SURF_R });
  const lichen = new THREE.InstancedMesh(lg, lmat, q.lichen);
  place(q.lichen, (x, z, s) => farPore(x, z) && s > 0.1).forEach((p, i) => {
    const sc = 0.25 + rnd() * 0.6;
    dummy.position.set(p[0], p[1] + 0.1, p[2]);
    dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    lichen.setMatrixAt(i, dummy.matrix);
    c.setHSL(0.085 + rnd() * 0.04, 0.7, 0.34 + rnd() * 0.1);
    lichen.setColorAt(i, c);
  });
  group.add(lichen);

  // abertura respiratória (A02): pétalas articuladas + garganta escura
  const poreG = new THREE.Group();
  let ry = 0;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ry += surfaceHeight(PORE.x + Math.cos(a) * 7, PORE.z + Math.sin(a) * 7); }
  ry /= 12;
  poreG.position.set(PORE.x, ry, PORE.z);
  const petalGeo = (() => {
    const L = 6.5, sx = 6, sy = 4;
    const p = [], idx = [];
    for (let i = 0; i <= sx; i++) {
      const t = i / sx;
      const w = 1.7 * Math.pow(Math.sin(Math.PI * (0.18 + 0.82 * (1 - t) * 0.999)), 0.9) + 0.15;
      for (let j = 0; j <= sy; j++) {
        const v = j / sy * 2 - 1;
        p.push(-L * t, 0.45 * v * v * (1 - t * 0.6) + 0.4 * t * t, v * w);
      }
    }
    for (let i = 0; i < sx; i++) for (let j = 0; j < sy; j++) {
      const a = i * (sy + 1) + j, b = a + 1, c2 = a + sy + 1, d = c2 + 1;
      idx.push(a, c2, b, b, c2, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xcdbfb4, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, emissive: 0x2a1410 });
  const petals = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const piv = new THREE.Object3D();
    piv.position.set(Math.cos(a) * 7, 0, Math.sin(a) * 7);
    piv.rotation.y = -a;
    const m = new THREE.Mesh(petalGeo, petalMat);
    piv.add(m);
    poreG.add(piv);
    petals.push(m);
  }
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 3.2, 44, 18, 6, true), new THREE.MeshStandardMaterial({ color: 0x3a1210, emissive: 0x3a0a06, roughness: 0.6, side: THREE.BackSide }));
  throat.position.y = -22;
  poreG.add(throat);
  const poreLight = new THREE.PointLight(0xff5a30, 0, 40, 2);
  poreLight.position.y = -8;
  poreG.add(poreLight);
  group.add(poreG);

  // céu procedural (gradiente) + luzes
  const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x6f7f8e) }, hor: { value: new THREE.Color(0xd2b184) }, bot: { value: new THREE.Color(0x4a3f33) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'varying vec3 vP; uniform vec3 top,hor,bot; void main(){ float h = normalize(vP).y; vec3 c = h>0.0 ? mix(hor, top, pow(h,0.55)) : mix(hor, bot, pow(-h,0.6)); gl_FragColor = vec4(c,1.0); }',
  }));
  sky.renderOrder = -10;
  group.add(sky);
  const hemi = new THREE.HemisphereLight(0xc4d0dc, 0x6a5742, 1.7);
  const sun = new THREE.DirectionalLight(0xffdcae, 3.2);
  sun.position.set(-80, 90, 60);
  sun.castShadow = q.shadows;
  if (q.shadows) {
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 10, far: 260 });
    sun.shadow.bias = -0.0006;
  }
  group.add(hemi, sun, sun.target);

  const markY = (x, z) => surfaceHeight(x, z) + 4;
  const ribX = -42, ribZ = ribCurveZ(3, ribX);
  const pois = [
    { id: 'relevo', obs: 'relevo', label: 'Crista de costela', x: ribX, z: ribZ, r: 14, y: markY(ribX, ribZ) },
    { id: 'poro', obs: 'poro', label: 'Abertura respiratória', x: PORE.x, z: PORE.z, r: 18, y: ry + 6 },
    { id: 'entrada', portal: 'organ', label: 'Entrar no poro', x: PORE.x, z: PORE.z, r: 11, y: ry + 3 },
  ];
  const markers = makeMarkers(pois, group);

  const fog = new THREE.FogExp2(0xc9b08a, q.fogSurface);
  return {
    name: 'surface', group, pois, markers, fog, bg: new THREE.Color(0xc9b08a), near: 0.2, far: 700, exposure: 1.2,
    poreCenter: new THREE.Vector3(PORE.x, ry, PORE.z),
    update(sim, dt, time, cam) {
      const open = 0.1 + 1.15 * sim.insp;
      for (const m of petals) m.parent.rotation.z = -open;
      poreG.position.y = ry + breathDisp(PORE.x, PORE.z, sim.bph);
      poreLight.intensity = 6 + 14 * sim.pulse;
      throat.material.emissiveIntensity = 0.7 + 0.8 * sim.pulse;
      if (sun.castShadow) {
        sun.target.position.set(cam.position.x, 0, cam.position.z);
        sun.position.set(cam.position.x - 80, 90, cam.position.z + 60);
        sun.target.updateMatrixWorld();
      }
      animateMarkers(markers, time);
    },
    dispose() { disposeObject(group); },
  };
}

function makeMarkers(pois, group) {
  const geo = new THREE.TorusGeometry(1, 0.06, 6, 28);
  const mats = {
    obs: new THREE.MeshBasicMaterial({ color: 0xe0a455, transparent: true, opacity: 0.85, fog: false }),
    portal: new THREE.MeshBasicMaterial({ color: 0x7fd6c4, transparent: true, opacity: 0.85, fog: false }),
  };
  const out = [];
  for (const p of pois) {
    const m = new THREE.Mesh(geo, p.portal ? mats.portal : mats.obs);
    m.position.set(p.x, p.y, p.z);
    m.userData.poi = p;
    m.scale.setScalar(p.portal ? 3.2 : 2.4);
    group.add(m);
    out.push(m);
  }
  return out;
}
function animateMarkers(markers, time) {
  for (const m of markers) {
    m.rotation.y = time * 0.8;
    m.rotation.x = Math.PI / 2 + Math.sin(time * 0.9 + m.position.x) * 0.15;
    const s = (m.userData.poi.portal ? 3.2 : 2.4) * (1 + 0.08 * Math.sin(time * 2 + m.position.z));
    m.scale.setScalar(s);
    m.visible = !m.userData.done;
  }
}

/* =====================================================================
   REGIÃO 2 — CAVIDADE DE UM ÓRGÃO (unidade: metro; elipsoide 34×22×44)
   ===================================================================== */
export const ORGAN_R = new THREE.Vector3(34, 22, 44);
export const ORGAN_SPAWN = new THREE.Vector3(0, -3, 36);
const NODE_POS = [
  [0, -10, -34], [-6, -6, -24], [-10, 2, -8], [8, -2, -10], [-12, 6, 8], [-4, 10, 14], [12, 4, 10], [2, -8, 24], [5, -11, -32],
].map((a) => new THREE.Vector3(...a));
const VESSEL_RADIUS = [1.0, 0.8, 0.8, 0.45, 0.45, 0.45, 0.6, 0.6, 0.6, 1.1];

export function buildOrgan(q, ctx) {
  const group = new THREE.Group();
  const U = ctx.uniforms;
  const rnd = rngFrom(ctx.seed + 7);
  const body = new THREE.Group(); // escala respira
  group.add(body);

  // casca do órgão (face interna) com relevo de baixa frequência
  const sg = new THREE.SphereGeometry(1, q.shellSeg, Math.round(q.shellSeg * 0.75));
  const sp = sg.attributes.position;
  const sc = new Float32Array(sp.count * 3);
  const cc = new THREE.Color();
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
    const n = fbm(x * 2.2 + 3, z * 2.2 + y * 2, 4);
    const f = 1 + (n - 0.5) * 0.16 + 0.03 * Math.sin(y * 9 + x * 5);
    sp.setXYZ(i, x * ORGAN_R.x * f, y * ORGAN_R.y * f, z * ORGAN_R.z * f);
    cc.setHSL(0.02 + n * 0.03, 0.4, 0.14 + n * 0.14);
    sc[i * 3] = cc.r; sc[i * 3 + 1] = cc.g; sc[i * 3 + 2] = cc.b;
  }
  sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  sg.computeVertexNormals();
  const shell = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.BackSide, roughness: 0.38, metalness: 0, map: detailTexture(256, 9, 10), emissive: 0x2a0c08 }));
  body.add(shell);

  // arcos de tecido mineralizado: seção variável
  const archMat = new THREE.MeshStandardMaterial({ color: 0xcfc3ad, roughness: 0.55, metalness: 0.05, emissive: 0x201008 });
  const archN = q.arches;
  for (let i = 0; i < archN; i++) {
    const z = -34 + (i / (archN - 1)) * 68;
    const rz = Math.sqrt(Math.max(0.02, 1 - (z * z) / (ORGAN_R.z * ORGAN_R.z)));
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const a = Math.PI * (k / 12);
      pts.push(new THREE.Vector3(Math.cos(a) * ORGAN_R.x * rz * 0.97, -4 + Math.sin(a) * ORGAN_R.y * rz * 0.95, z + Math.sin(a * 3 + i) * 0.8));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = radialTube(curve, 36, q.tubeRadial, (u) => (0.55 + 0.9 * Math.sin(Math.PI * u) ** 0.6) * (1.4 - 0.5 * Math.abs(z) / 34));
    body.add(new THREE.Mesh(g, archMat));
  }

  // membranas perladas (finas): vértices deslocados por fase regional
  const membranes = [];
  const memPos = [[-17, -2, -16], [15, 0, -4], [-14, 4, 12], [17, -2, 14], [0, 8, -26]];
  for (let i = 0; i < memPos.length; i++) {
    const g = new THREE.PlaneGeometry(14, 18, q.memSeg, q.memSeg);
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xe8dcd0, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false,
      sheen: 0.6, sheenColor: new THREE.Color(0xffb7a0), emissive: 0x2a0d0a, transmission: q.transmission ? 0.5 : 0, thickness: 0.4,
    });
    const lag = new THREE.Vector2(i * 0.9, 0);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uPhase = U.uPhase;
      sh.uniforms.uLag = { value: lag.x };
      sh.fragmentShader = 'varying vec2 vMu;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
        float mr = length(vMu - 0.5) * 2.0;
        diffuseColor.a *= (1.0 - smoothstep(0.35, 0.98, mr)) * (0.75 + 0.25 * sin(vMu.y * 40.0));`);
      sh.vertexShader = 'uniform float uPhase; uniform float uLag; varying vec2 vMu;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
        vMu = uv;
        vec3 transformed = vec3(position);
        float wv = sin(uPhase - uLag - position.y * 0.18) * (0.5 + 0.5 * (position.y * 0.055 + 0.5)) * 0.9;
        wv += sin(uPhase * 2.3 + position.x * 0.9 + uLag) * 0.12;
        transformed.z += wv;
      `);
    };
    m.customProgramCacheKey = () => 'membrane';
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...memPos[i]);
    mesh.rotation.y = rnd() * 1.2 + 0.5 * i;
    body.add(mesh);
    membranes.push(mesh);
  }

  // rede vascular (A04)
  const vessels = [];
  const vmat = [];
  const vesselGroup = new THREE.Group();
  body.add(vesselGroup);
  EDGES.forEach((e, i) => {
    const a = NODE_POS[e.a], b = NODE_POS[e.b];
    const pts = [a.clone()];
    const n = 3 + (i === 9 ? 3 : 0);
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      const p = a.clone().lerp(b, t);
      p.x += (rnd() - 0.5) * 6; p.y += (rnd() - 0.5) * 4 + (i === 9 ? -2 : 0); p.z += (rnd() - 0.5) * 4;
      pts.push(p);
    }
    pts.push(b.clone());
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const rr = VESSEL_RADIUS[i];
    const g = radialTube(curve, q.tubeSegs, q.tubeRadial, (u) => rr * (0.9 + 0.2 * Math.sin(u * 9 + i)));
    const mat = new THREE.MeshStandardMaterial({ color: e.kind === 'veia' || e.kind === 'vênula' ? 0x6a2a55 : 0xb02a1e, roughness: 0.3, metalness: 0, emissive: 0x120202, transparent: true, opacity: 0.42, depthWrite: false });
    const mesh = new THREE.Mesh(g, mat);
    mesh.userData.edge = i;
    vesselGroup.add(mesh);
    vmat.push(mat);
    vessels.push({ curve, length: curve.getLength(), mesh, edge: i, radius: rr });
  });

  // células / partículas (A05): três variantes instanciadas
  const mkCell = (geo, color, count) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: new THREE.Color(color).multiplyScalar(0.18) }), count);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    body.add(m);
    return m;
  };
  const disc = new THREE.SphereGeometry(0.42, 10, 6); disc.scale(1, 0.45, 1);
  const bead = new THREE.SphereGeometry(0.3, 8, 6);
  const spike = new THREE.IcosahedronGeometry(0.26, 0);
  const counts = [Math.round(q.particles * 0.6), Math.round(q.particles * 0.28), Math.round(q.particles * 0.12)];
  const cells = [mkCell(disc, 0xb21d1d, counts[0]), mkCell(bead, 0xe8d6bd, counts[1]), mkCell(spike, 0xe3a23f, counts[2])];
  const parts = [];
  cells.forEach((im, vi) => {
    for (let i = 0; i < counts[vi]; i++) parts.push({ im, vi, i, edge: i % EDGES.length, u: rnd(), off: (rnd() - 0.5) * 0.7, off2: (rnd() - 0.5) * 0.7, spin: rnd() * 6 });
  });

  // luzes internas e névoa
  const hemi = new THREE.HemisphereLight(0xe0b09a, 0x3a1410, 1.3);
  const lights = [
    new THREE.PointLight(0xffa066, 420, 70, 2), new THREE.PointLight(0xff6a4a, 320, 65, 2), new THREE.PointLight(0xffd9a8, 280, 60, 2),
  ];
  lights[0].position.set(-6, 8, -10); lights[1].position.set(8, -4, 14); lights[2].position.set(0, 14, 24);
  group.add(hemi, ...lights);

  const pois = [
    { id: 'membrana', obs: 'membrana', label: 'Membrana perlada', x: memPos[1][0], y: memPos[1][1], z: memPos[1][2], r: 12 },
    { id: 'ostio', portal: 'cap', label: 'Seguir o leito B até os capilares', x: NODE_POS[5].x, y: NODE_POS[5].y, z: NODE_POS[5].z, r: 6 },
  ];
  const markers = makeMarkers(pois, group);

  const tmp = new THREE.Object3D();
  const pt = new THREE.Vector3();
  const tg = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let selected = -1;

  return {
    name: 'organ', group, pois, markers, fog: new THREE.FogExp2(0x2a0a08, q.fogOrgan), bg: new THREE.Color(0x2a0a08), near: 0.15, far: 160, exposure: 1.4,
    vessels, vesselMeshes: vessels.map((v) => v.mesh),
    select(i) {
      selected = i;
      vmat.forEach((m, k) => { m.emissive.setHex(k === i ? 0xb06a2a : 0x120202); });
    },
    update(sim, dt, time) {
      const b = Math.sin(sim.bph);
      body.scale.set(1 + 0.025 * b, 1 + 0.035 * b, 1 + 0.02 * b);
      vmat.forEach((m, k) => { if (k !== selected) m.emissive.setRGB(0.07 + 0.2 * sim.pulse, 0.01, 0.01); });
      lights.forEach((l, k) => { l.intensity = [420, 320, 280][k] * (0.85 + 0.25 * sim.pulse); });
      for (const p of parts) {
        const e = p.edge;
        const v = vessels[e];
        const fl = sim.flowAvg[e];
        const speed = (fl * 0.16 * (0.6 + 0.8 * sim.pulse)) / v.length;
        p.u = (((p.u + speed * dt) % 1) + 1) % 1;
        v.curve.getPointAt(p.u, pt);
        v.curve.getTangentAt(p.u, tg);
        side.crossVectors(tg, up).normalize();
        const rad = v.radius * 0.55;
        pt.addScaledVector(side, p.off * rad);
        pt.y += p.off2 * rad;
        tmp.position.copy(pt);
        tmp.rotation.set(p.spin + time * 0.8 * (p.vi === 0 ? 1 : 0.4), p.spin * 0.7, 0);
        tmp.updateMatrix();
        p.im.setMatrixAt(p.i, tmp.matrix);
      }
      cells.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
      animateMarkers(markers, time);
    },
    dispose() { disposeObject(group); },
  };
}

/* =====================================================================
   REGIÃO 3 — REDE CAPILAR (unidade: "µm" ilustrativo)
   ===================================================================== */
export const CAP_SPAWN = new THREE.Vector3(0, 0, 11);
export const CAP_BOUND = 15;

export function buildCapillary(q, ctx) {
  const group = new THREE.Group();
  const rnd = rngFrom(ctx.seed + 31);
  const segs = [];
  const tubeMat = new THREE.MeshPhysicalMaterial({ color: 0xc23a2c, roughness: 0.3, transparent: true, opacity: 0.38, emissive: 0x500c08, depthWrite: false, side: THREE.DoubleSide });
  const mk = (pts, r) => {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const g = radialTube(curve, 30, q.capRadial, (u) => r * (0.85 + 0.3 * Math.sin(u * 6 + pts[0].x)));
    const mesh = new THREE.Mesh(g, tubeMat);
    group.add(mesh);
    segs.push({ curve, length: curve.getLength(), r });
    return curve;
  };
  const branch = (start, dir, depth, r) => {
    const pts = [start.clone()];
    let p = start.clone();
    const d = dir.clone();
    for (let k = 0; k < 5; k++) {
      d.x += (rnd() - 0.5) * 0.7; d.y += (rnd() - 0.5) * 0.7; d.z += (rnd() - 0.5) * 0.7; d.normalize();
      p = p.clone().addScaledVector(d, 4 + rnd() * 3);
      p.x = clamp(p.x, -CAP_BOUND, CAP_BOUND); p.y = clamp(p.y, -CAP_BOUND, CAP_BOUND); p.z = clamp(p.z, -CAP_BOUND, CAP_BOUND);
      pts.push(p);
    }
    mk(pts, r);
    if (depth > 0) {
      for (let s = 0; s < 2; s++) {
        const bp = pts[2 + s];
        const nd = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        branch(bp, nd, depth - 1, r * 0.78);
      }
    }
  };
  branch(new THREE.Vector3(-12, 0, -12), new THREE.Vector3(1, 0.1, 0.6), q.capDepth, 1.1);
  branch(new THREE.Vector3(12, -6, -12), new THREE.Vector3(-0.6, 0.3, 0.8), q.capDepth, 1.0);
  branch(new THREE.Vector3(0, 12, -12), new THREE.Vector3(0.1, -0.7, 0.8), q.capDepth, 1.0);

  // filamentos delicados
  const fpos = [];
  for (let f = 0; f < q.filaments; f++) {
    let p = new THREE.Vector3((rnd() - 0.5) * 28, (rnd() - 0.5) * 28, (rnd() - 0.5) * 28);
    for (let k = 0; k < 10; k++) {
      const n = p.clone();
      n.x += (rnd() - 0.5) * 2.2; n.y += (rnd() - 0.5) * 2.2; n.z += (rnd() - 0.5) * 2.2;
      fpos.push(p.x, p.y, p.z, n.x, n.y, n.z);
      p = n;
    }
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
  group.add(new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: 0xe6c9a0, transparent: true, opacity: 0.28 })));

  // células
  const rbc = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0.06), new THREE.Vector2(0.18, 0.1), new THREE.Vector2(0.36, 0.2), new THREE.Vector2(0.5, 0.18), new THREE.Vector2(0.54, 0), new THREE.Vector2(0.5, -0.18), new THREE.Vector2(0.36, -0.2), new THREE.Vector2(0.18, -0.1), new THREE.Vector2(0, -0.06),
  ], 14);
  const wbc = new THREE.IcosahedronGeometry(0.5, 1);
  const plt = new THREE.OctahedronGeometry(0.22, 0);
  const mkc = (geo, color, n, em) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: em }), n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const cn = [Math.round(q.capCells * 0.72), Math.round(q.capCells * 0.1), Math.round(q.capCells * 0.18)];
  const cm = [mkc(rbc, 0xc82a22, cn[0], 0x2a0504), mkc(wbc, 0xf0e0c8, cn[1], 0x241c14), mkc(plt, 0xe0a050, cn[2], 0x2a1608)];
  const parts = [];
  cm.forEach((im, vi) => { for (let i = 0; i < cn[vi]; i++) parts.push({ im, i, vi, seg: Math.floor(rnd() * segs.length), u: rnd(), off: (rnd() - 0.5) * 0.9, off2: (rnd() - 0.5) * 0.9, spin: rnd() * 6 }); });

  // partículas flutuantes (poeira de nutrientes)
  const dn = q.capDust;
  const dp = new Float32Array(dn * 3);
  for (let i = 0; i < dn; i++) { dp[i * 3] = (rnd() - 0.5) * 30; dp[i * 3 + 1] = (rnd() - 0.5) * 30; dp[i * 3 + 2] = (rnd() - 0.5) * 30; }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffd7a0, size: 0.08, transparent: true, opacity: 0.55, depthWrite: false }));
  group.add(dust);

  group.add(new THREE.HemisphereLight(0xffb59a, 0x300806, 0.9));
  const l1 = new THREE.PointLight(0xff8a6a, 220, 50, 2); l1.position.set(0, 4, 4);
  const l2 = new THREE.PointLight(0xffd0a0, 120, 40, 2); l2.position.set(-8, -6, -6);
  group.add(l1, l2);

  const pois = [
    { id: 'celula', obs: 'celula', label: 'Leucócito em passagem', x: -3, y: 1, z: 3, r: 7 },
    { id: 'filamento', obs: 'filamento', label: 'Feixe de filamentos', x: 6, y: -4, z: -2, r: 8 },
  ];
  const markers = makeMarkers(pois, group);
  const tmp = new THREE.Object3D(), pt = new THREE.Vector3(), tg = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    name: 'cap', group, pois, markers, fog: new THREE.FogExp2(0x4a110d, q.fogCap), bg: new THREE.Color(0x4a110d), near: 0.05, far: 80, exposure: 1.2,
    update(sim, dt, time) {
      const avg = (sim.flowAvg[6] + sim.flowAvg[7] + sim.flowAvg[8]) / 3;
      for (const p of parts) {
        const s = segs[p.seg];
        p.u = (((p.u + ((avg * 0.09 * (0.55 + 0.8 * sim.pulse)) / s.length) * dt * (p.vi === 2 ? 1.25 : 1)) % 1) + 1) % 1;
        s.curve.getPointAt(p.u, pt); s.curve.getTangentAt(p.u, tg);
        side.crossVectors(tg, up).normalize();
        pt.addScaledVector(side, p.off * s.r * 0.5); pt.y += p.off2 * s.r * 0.5;
        tmp.position.copy(pt);
        tmp.quaternion.setFromUnitVectors(up, tg);
        tmp.rotateY(p.spin + time * 0.5);
        tmp.updateMatrix();
        p.im.setMatrixAt(p.i, tmp.matrix);
      }
      cm.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
      dust.rotation.y = time * 0.01;
      dust.position.y = Math.sin(time * 0.2) * 0.4;
      l1.intensity = 200 + 60 * sim.pulse;
      animateMarkers(markers, time);
    },
    dispose() { disposeObject(group); },
  };
}

export const QUALITY = {
  economico: { label: 'Econômico', dpr: 0.75, terrainSeg: 72, rocks: 60, tufts: 160, lichen: 120, shadows: false, shellSeg: 36, arches: 5, tubeRadial: 6, tubeSegs: 36, memSeg: 10, particles: 160, transmission: false, capDepth: 1, capRadial: 6, filaments: 20, capCells: 140, capDust: 120, fogSurface: 0.0085, fogOrgan: 0.022, fogCap: 0.04 },
  equilibrado: { label: 'Equilibrado', dpr: 1, terrainSeg: 112, rocks: 140, tufts: 420, lichen: 260, shadows: false, shellSeg: 56, arches: 7, tubeRadial: 8, tubeSegs: 48, memSeg: 18, particles: 340, transmission: false, capDepth: 2, capRadial: 8, filaments: 45, capCells: 280, capDust: 260, fogSurface: 0.0085, fogOrgan: 0.02, fogCap: 0.036 },
  alto: { label: 'Alto', dpr: 1.5, terrainSeg: 150, rocks: 220, tufts: 700, lichen: 420, shadows: true, shellSeg: 72, arches: 9, tubeRadial: 10, tubeSegs: 64, memSeg: 24, particles: 560, transmission: false, capDepth: 2, capRadial: 10, filaments: 70, capCells: 440, capDust: 420, fogSurface: 0.0078, fogOrgan: 0.018, fogCap: 0.033 },
  cinematografico: { label: 'Cinematográfico', dpr: 2, terrainSeg: 190, rocks: 320, tufts: 1000, lichen: 600, shadows: true, shellSeg: 96, arches: 11, tubeRadial: 12, tubeSegs: 80, memSeg: 30, particles: 800, transmission: true, capDepth: 3, capRadial: 12, filaments: 110, capCells: 620, capDust: 600, fogSurface: 0.007, fogOrgan: 0.016, fogCap: 0.03 },
};
export const QUALITY_ORDER = ['economico', 'equilibrado', 'alto', 'cinematografico'];
export const REGIONS = { surface: buildSurface, organ: buildOrgan, cap: buildCapillary };

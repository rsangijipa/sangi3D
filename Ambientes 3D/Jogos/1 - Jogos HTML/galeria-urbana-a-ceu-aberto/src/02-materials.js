/* ===== MaterialLibrary: PBR procedural (cor, normal, rugosidade) com repetição em metros ===== */
function makeNoise(seed) {
  const r = mulberry(seed), N = 256, tab = new Float32Array(N * N);
  for (let i = 0; i < tab.length; i++) tab[i] = r();
  const at = (x, y, p) => tab[((((y % p) + p) % p) % N) * N + ((((x % p) + p) % p) % N)];
  const vn = (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(at(xi, yi, p), at(xi + 1, yi, p), u), lerp(at(xi, yi + 1, p), at(xi + 1, yi + 1, p), u), v); };
  // u,v em 0..1; ruído periódico para ladrilhar sem emenda
  return (u, v, freq, oct = 4) => { let s = 0, a = 0.5, f = freq, n = 0; for (let o = 0; o < oct; o++) { s += a * vn(u * f, v * f, f); n += a; a *= 0.5; f *= 2; } return s / n; };
}
const N1 = makeNoise(11), N2 = makeNoise(23), N3 = makeNoise(47);
let TEXSIZE = isTouch ? 512 : 1024;
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function tex(canvas, tile, color = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / tile[0], 1 / tile[1]);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
/* fn(u, v) -> [r,g,b,altura,rugosidade] ; v=0 é a base da textura */
function bake(fn, { size = TEXSIZE, tile = [2, 2], bump = 2.0, metal = 0, extra = {} } = {}) {
  const n = size, col = canvasOf(n, n), nor = canvasOf(n, n), rou = canvasOf(n, n);
  const cc = col.getContext('2d'), nc = nor.getContext('2d'), rc = rou.getContext('2d');
  const ci = cc.createImageData(n, n), ni = nc.createImageData(n, n), ri = rc.createImageData(n, n);
  const H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = fn(x / n, 1 - (y + 0.5) / n), i = (y * n + x) * 4;
    ci.data[i] = p[0]; ci.data[i + 1] = p[1]; ci.data[i + 2] = p[2]; ci.data[i + 3] = 255;
    H[y * n + x] = p[3];
    const g = clamp(p[4] * 255, 0, 255);
    ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = g; ri.data[i + 3] = 255;
  }
  const k = bump * n / 512;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H[y * n + (x + 1) % n] - H[y * n + (x - 1 + n) % n]) * k;
    const dy = (H[((y - 1 + n) % n) * n + x] - H[((y + 1) % n) * n + x]) * k;
    const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    ni.data[i] = (-dx / l * 0.5 + 0.5) * 255; ni.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; ni.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; ni.data[i + 3] = 255;
  }
  cc.putImageData(ci, 0, 0); nc.putImageData(ni, 0, 0); rc.putImageData(ri, 0, 0);
  const m = new THREE.MeshStandardMaterial({ map: tex(col, tile, true), normalMap: tex(nor, tile), roughnessMap: tex(rou, tile), roughness: 1, metalness: metal, ...extra });
  m.userData = { tile, colorCanvas: col };
  return m;
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function brickFn(opts = {}) {
  const cols = 10, rows = 32, tones = [[156, 74, 48], [172, 88, 55], [138, 62, 42], [184, 104, 66], [120, 58, 44]];
  const rr = mulberry(opts.seed || 5), pick = Array.from({ length: cols * rows }, () => [Math.floor(rr() * 5), rr()]);
  return (u, v) => {
    const row = Math.floor(v * rows), uu = u * cols + (row % 2) * 0.5, col = ((Math.floor(uu) % cols) + cols) % cols;
    const fx = uu - Math.floor(uu), fy = v * rows - row, wob = (N2(u, v, 64, 3) - 0.5) * 0.12;
    const m = Math.min(smooth(0.018, 0.05, Math.min(fx, 1 - fx) + wob * 0.25), smooth(0.07, 0.17, Math.min(fy, 1 - fy) + wob));
    const [ti, tv] = pick[row * cols + col], grain = N1(u, v, 128, 3), big = N3(u, v, 6, 4);
    let c = tones[ti].map((x) => x * (0.82 + grain * 0.34 + (tv - 0.5) * 0.14));
    const mortar = [168, 156, 138].map((x) => x * (0.8 + grain * 0.35));
    c = mix3(mortar, c, m);
    c = mix3(c, [205, 196, 180], smooth(0.66, 0.8, N2(u, v, 18, 5)) * 0.42); // eflorescência
    c = mix3(c, [52, 48, 40], smooth(0.58, 0.8, N3(u, v, 14, 4)) * 0.26 + (big - 0.5) * 0.04);                 // fuligem e umidade
    return [c[0], c[1], c[2], m * (0.8 + tv * 0.2) + grain * 0.35, 0.86 + grain * 0.12];
  };
}
function plasterFn(base, under, peel = 0.62) {
  const brick = brickFn({ seed: 9 });
  return (u, v) => {
    const g = N1(u, v, 160, 3), big = N3(u, v, 4, 5), mid = N2(u, v, 12, 4);
    const hole = smooth(peel, peel + 0.012, N2(u + 0.31, v + 0.17, 5, 6));
    const flake = smooth(peel - 0.07, peel - 0.058, N2(u + 0.31, v + 0.17, 5, 6));
    let c = base.map((x) => x * (0.9 + g * 0.12 + (mid - 0.5) * 0.16));
    c = mix3(c, under, flake * 0.92);
    let h = 0.9 + g * 0.18 + mid * 0.25 - flake * 0.22, rough = 0.9;
    if (hole > 0) { const b = brick(u, v); c = mix3(c, mix3([b[0], b[1], b[2]], [150, 138, 120], 0.35), hole); h -= hole * (0.9 - b[3] * 0.3); }
    c = mix3(c, [84, 80, 64], smooth(0.55, 0.8, big) * 0.35);
    const crack = 1 - smooth(0.0, 0.006, Math.abs(N3(u + 0.5, v, 7, 5) - 0.5));
    const cm = crack * smooth(0.52, 0.66, mid);
    c = mix3(c, [60, 54, 46], cm * 0.7); h -= cm * 0.5;
    return [c[0], c[1], c[2], h, rough];
  };
}
function concreteFn(base, forms = true) {
  return (u, v) => {
    const g = N1(u, v, 200, 3), big = N3(u, v, 3, 6), pit = smooth(0.72, 0.76, N2(u, v, 96, 2));
    let c = base.map((x) => x * (0.84 + g * 0.22 + (big - 0.5) * 0.35));
    let h = 0.8 + g * 0.2 - pit * 0.5;
    if (forms) {
      const line = 1 - smooth(0.0012, 0.004, Math.min(Math.abs(v * 4 - Math.round(v * 4)) / 4, Math.abs(u * 2 - Math.round(u * 2)) / 2));
      const hx = (u * 4) % 1 - 0.5, hy = (v * 4) % 1 - 0.5, tie = 1 - smooth(0.03, 0.045, Math.hypot(hx, hy));
      c = mix3(c, [70, 68, 62], Math.max(line * 0.55, tie * 0.6)); h -= line * 0.35 + tie * 0.5;
    }
    c = mix3(c, [72, 66, 52], smooth(0.54, 0.76, N2(u, v * 0.35, 8, 5)) * 0.4);
    return [c[0], c[1], c[2], h, 0.84 + g * 0.14];
  };
}
function floorFn() {
  return (u, v) => {
    const g = N1(u, v, 220, 3), big = N3(u, v, 3, 5), stone = smooth(0.68, 0.74, N2(u, v, 110, 2));
    let c = [112, 107, 98].map((x) => x * (0.78 + g * 0.3 + (big - 0.5) * 0.3));
    c = mix3(c, [158, 146, 128], stone * 0.45);
    const crack = (1 - smooth(0.0, 0.005, Math.abs(N3(u, v + 0.4, 5, 6) - 0.5))) * smooth(0.45, 0.6, N2(u, v, 4, 3));
    const jx = Math.abs(u * 2 - Math.round(u * 2)) / 2, jy = Math.abs(v * 2 - Math.round(v * 2)) / 2;
    const joint = 1 - smooth(0.0015, 0.004, Math.min(jx, jy));
    c = mix3(c, [42, 38, 30], Math.max(crack * 0.85, joint * 0.7));
    c = mix3(c, [136, 78, 48], smooth(0.58, 0.76, N2(u + 0.2, v, 6, 5)) * 0.4); // poeira de latossolo
    return [c[0], c[1], c[2], 0.8 + g * 0.2 + stone * 0.2 - crack * 0.8 - joint * 0.6, 0.9 - stone * 0.15];
  };
}
function rustFn(paint, amount = 0.5) {
  return (u, v) => {
    const g = N1(u, v, 128, 3), a = N2(u, v, 7, 6), r = smooth(amount, amount + 0.09, a);
    const rust = mix3([112, 52, 24], [176, 100, 42], N3(u, v, 24, 3)).map((x) => x * (0.7 + g * 0.5));
    const c = mix3(paint.map((x) => x * (0.9 + g * 0.18)), rust, r);
    return [c[0], c[1], c[2], 0.6 + r * g * 0.5, lerp(0.42, 0.9, r)];
  };
}
function woodFn(base) {
  return (u, v) => {
    const warp = N2(u, v, 6, 4) * 3, grain = Math.sin((u * 60 + warp * 4) * Math.PI), g = N1(u, v * 0.08, 128, 3);
    const board = 1 - smooth(0.01, 0.03, Math.abs(u * 8 - Math.round(u * 8)));
    let c = base.map((x) => x * (0.72 + g * 0.5 + grain * 0.06));
    c = mix3(c, [128, 122, 112], smooth(0.55, 0.75, N3(u, v, 5, 4)) * 0.6);
    c = mix3(c, [34, 24, 16], board * 0.8);
    return [c[0], c[1], c[2], 0.7 + g * 0.3 + grain * 0.1 - board * 0.8, 0.78];
  };
}

const M = {};
async function buildMaterials(progress) {
  const half = TEXSIZE / 2;
  const steps = [
    ['brick', () => bake(brickFn(), { tile: [2.2, 2.2], bump: 3.2 })],
    ['plasterOchre', () => bake(plasterFn([196, 148, 78], [112, 150, 142], 0.64), { tile: [3, 3], bump: 2.4 })],
    ['plasterWhite', () => bake(plasterFn([214, 207, 190], [184, 170, 140], 0.82), { tile: [3.4, 3.4], bump: 1.8 })],
    ['plasterBlue', () => bake(plasterFn([76, 124, 130], [196, 174, 128], 0.62), { tile: [3, 3], bump: 2.4 })],
    ['plasterPink', () => bake(plasterFn([166, 96, 82], [204, 190, 160], 0.65), { size: half, tile: [3, 3], bump: 2.4 })],
    ['concrete', () => bake(concreteFn([150, 146, 136]), { tile: [3, 3], bump: 2.0 })],
    ['concreteOld', () => bake(concreteFn([116, 112, 100], false), { size: half, tile: [1.6, 1.6], bump: 2.6 })],
    ['floor', () => bake(floorFn(), { tile: [3.2, 3.2], bump: 2.6 })],
    ['rust', () => bake(rustFn([70, 74, 72], 0.5), { size: half, tile: [1, 1], bump: 1.6, metal: 0.55 })],
    ['ironGreen', () => bake(rustFn([44, 88, 70], 0.58), { size: half, tile: [1.2, 1.2], bump: 1.4, metal: 0.4 })],
    ['ironRed', () => bake(rustFn([128, 42, 30], 0.57), { size: half, tile: [1, 1], bump: 1.4, metal: 0.4 })],
    ['wood', () => bake(woodFn([116, 76, 44]), { size: half, tile: [1.2, 1.2], bump: 1.8 })],
    ['woodBlue', () => bake(woodFn([48, 98, 112]), { size: half, tile: [1.2, 1.2], bump: 1.8 })],
  ];
  let i = 0;
  for (const [k, f] of steps) { M[k] = f(); progress(++i / steps.length, k); await new Promise((r) => setTimeout(r, 0)); }
  const S = (o) => new THREE.MeshStandardMaterial(o);
  Object.assign(M, {
    aluminium: S({ color: 0xaab0b2, metalness: 0.85, roughness: 0.42 }),
    steel: S({ color: 0x6d7478, metalness: 0.9, roughness: 0.34 }),
    iron: S({ color: 0x26282a, metalness: 0.6, roughness: 0.55 }),
    rubber: S({ color: 0x121212, roughness: 0.95 }),
    pvc: S({ color: 0x8f6a45, roughness: 0.6 }),
    pvcWhite: S({ color: 0xc9c6bb, roughness: 0.55 }),
    waterTank: S({ color: 0x2263a8, roughness: 0.45 }),
    acBody: S({ color: 0xc8c4b6, roughness: 0.55 }),
    tile: S({ color: 0xffffff, roughness: 0.82 }),
    tileFloor: S({ color: 0xa85a38, roughness: 0.55 }),
    stone: S({ color: 0x8d8578, roughness: 0.9 }),
    cobogo: S({ color: 0xc2b8a2, roughness: 0.9 }),
    glass: S({ color: 0x1c2b31, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.6 }),
    dark: S({ color: 0x0c0a08, roughness: 1 }),
    soil: S({ color: 0x6b3a24, roughness: 1 }),
    terracotta: S({ color: 0xa4522f, roughness: 0.9 }),
    lampGlow: S({ color: 0x2a2418, emissive: 0xffc27a, emissiveIntensity: 0.1, roughness: 0.4 }),
    windowGlow: S({ color: 0x20282a, metalness: 0.7, roughness: 0.15, emissive: 0xffb45e, emissiveIntensity: 0 }),
  });
}

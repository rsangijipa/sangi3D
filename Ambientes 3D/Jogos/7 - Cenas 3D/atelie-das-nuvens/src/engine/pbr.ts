import * as THREE from 'three';

/**
 * Periodic seamless 2D value noise for procedural PBR maps (zero tiling seams).
 */
function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function periodicNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2Periodic(ix, iy, freq, seed);
  const b = hash2Periodic(ix + 1, iy, freq, seed);
  const c = hash2Periodic(ix, iy + 1, freq, seed);
  const d = hash2Periodic(ix + 1, iy + 1, freq, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function periodicFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, freq, seed + i * 19.3) * amp;
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

export interface PBRMapSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

function buildNormalFromHeight(
  heights: Float32Array,
  size: number,
  strength: number
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  data: Uint8Array,
  size: number,
  isColor: boolean,
  anisotropy: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warm sky-birch/cedar planks with subtle knots, grain rings, and plank grooves.
 */
export function createWoodPBR(anisotropy: number, size = 256): PBRMapSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = periodicFbm(u, v, 4, 3, 1.7) * 0.14;
      const rings = Math.sin((u * 14 + warp * 8) * Math.PI * 2) * 0.5 + 0.5;
      const fine = periodicFbm(u * 1.0, v * 0.25, 8, 3, 5.2);

      // Subtle plank seam along v every 0.25
      const plankPhase = (v * 4) % 1;
      const seam = plankPhase < 0.025 || plankPhase > 0.975 ? 0.0 : 1.0;

      const grain = rings * 0.55 + fine * 0.45;
      const h = (0.35 + grain * 0.45) * (0.35 + 0.65 * seam);
      height[y * size + x] = h;

      // Warm honeyed cedar-birch palette
      const r = Math.min(255, Math.round((186 + grain * 36) * (0.62 + 0.38 * seam)));
      const g = Math.min(255, Math.round((145 + grain * 30) * (0.60 + 0.40 * seam)));
      const b = Math.min(255, Math.round((108 + grain * 22) * (0.58 + 0.42 * seam)));

      const idx = (y * size + x) * 4;
      albedo[idx] = r;
      albedo[idx + 1] = g;
      albedo[idx + 2] = b;
      albedo[idx + 3] = 255;

      const rv = Math.round((0.68 + (1 - grain) * 0.24) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  const map = finalizeDataTexture(albedo, size, true, anisotropy);
  const roughnessMap = finalizeDataTexture(rough, size, false, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 2.2);
  normalMap.anisotropy = anisotropy;

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Woven plush cushion linen/cotton fabric with gentle cross-weave and soft tufting.
 */
export function createFabricPBR(
  anisotropy: number,
  baseRGB: [number, number, number],
  size = 256
): PBRMapSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = Math.sin(u * 32 * Math.PI * 2) * 0.5 + 0.5;
      const weft = Math.sin(v * 32 * Math.PI * 2) * 0.5 + 0.5;
      const checker = ((Math.floor(u * 32) + Math.floor(v * 32)) & 1) === 0;
      const weave = checker ? warp * 0.7 + weft * 0.3 : weft * 0.7 + warp * 0.3;
      const softness = periodicFbm(u, v, 6, 3, 11.4);

      const h = weave * 0.5 + softness * 0.5;
      height[y * size + x] = h;

      const shade = 0.88 + h * 0.16;
      const idx = (y * size + x) * 4;
      albedo[idx] = Math.min(255, Math.round(baseRGB[0] * shade));
      albedo[idx + 1] = Math.min(255, Math.round(baseRGB[1] * shade));
      albedo[idx + 2] = Math.min(255, Math.round(baseRGB[2] * shade));
      albedo[idx + 3] = 255;

      const rv = Math.round((0.84 + (1 - h) * 0.14) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  const map = finalizeDataTexture(albedo, size, true, anisotropy);
  const roughnessMap = finalizeDataTexture(rough, size, false, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 1.8);
  normalMap.anisotropy = anisotropy;

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Hammered antique brass with gentle patina for sky lanterns & wind chimes.
 */
export function createBrassPBR(anisotropy: number, size = 128): PBRMapSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const dimple = periodicFbm(u, v, 8, 3, 27.1);
      const patina = periodicFbm(u, v, 4, 2, 33.9);
      height[y * size + x] = dimple;

      const idx = (y * size + x) * 4;
      const mixP = Math.max(0, (patina - 0.58) * 1.4);
      albedo[idx] = Math.round(212 * (1 - mixP) + 128 * mixP);
      albedo[idx + 1] = Math.round(176 * (1 - mixP) + 142 * mixP);
      albedo[idx + 2] = Math.round(108 * (1 - mixP) + 124 * mixP);
      albedo[idx + 3] = 255;

      const rv = Math.round((0.28 + dimple * 0.22 + mixP * 0.35) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  const map = finalizeDataTexture(albedo, size, true, anisotropy);
  const roughnessMap = finalizeDataTexture(rough, size, false, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 1.5);
  normalMap.anisotropy = anisotropy;

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Soft radial contact shadow decal texture to anchor clouds and props.
 */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(52, 74, 112, 0.42)');
  grad.addColorStop(0.45, 'rgba(66, 89, 130, 0.22)');
  grad.addColorStop(0.8, 'rgba(84, 110, 152, 0.05)');
  grad.addColorStop(1, 'rgba(84, 110, 152, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft billowy cloud puff sprite for vapor particles and cloud halos.
 */
export function createVaporSpriteTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 0.5, y: 0.5, r: 0.46, a: 0.65 },
    { x: 0.38, y: 0.46, r: 0.32, a: 0.35 },
    { x: 0.63, y: 0.53, r: 0.3, a: 0.32 },
    { x: 0.5, y: 0.38, r: 0.28, a: 0.3 },
  ];

  for (const p of puffs) {
    const cx = p.x * size;
    const cy = p.y * size;
    const rad = p.r * size;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
    g.addColorStop(0.55, `rgba(255, 255, 255, ${p.a * 0.42})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

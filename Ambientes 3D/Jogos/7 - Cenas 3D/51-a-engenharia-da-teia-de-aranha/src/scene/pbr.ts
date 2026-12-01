import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

// Fast deterministic periodic hash for tileable procedural noise
function hash2Periodic(ix: number, iy: number, px: number, py: number, seed: number): number {
  const wx = ((ix % px) + px) % px;
  const wy = ((iy % py) + py) % py;
  let n = wx * 374761393 + wy * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n >>> 0) / 4294967295;
}

function periodicValueNoise(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number
): number {
  const x = u * periodX;
  const y = v * periodY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2Periodic(ix, iy, periodX, periodY, seed);
  const n10 = hash2Periodic(ix + 1, iy, periodX, periodY, seed);
  const n01 = hash2Periodic(ix, iy + 1, periodX, periodY, seed);
  const n11 = hash2Periodic(ix + 1, iy + 1, periodX, periodY, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicValueNoise(u, v, px, py, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      // Central differences on periodic heightfield
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  return data;
}

function makeDataTexture(
  data: Uint8Array,
  size: number,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates seamless weathered shrub bark PBR maps:
 * longitudinal bark ridges, subtle lenticels, and pale sage lichen flecks.
 */
export function createBarkPBR(size: number, maxAnisotropy: number): PBRTextureSet {
  const height = new Float32Array(size * size);
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Longitudinal bark warp
      const warp = periodicFbm(u, v, 4, 2, 3, 17) * 0.08;
      const ridges = periodicFbm(u + warp, v, 14, 3, 4, 43);
      const fineGrain = periodicFbm(u, v, 32, 8, 3, 91);
      const lenticels = Math.pow(
        Math.max(0, periodicFbm(u, v, 8, 28, 2, 137) - 0.62) / 0.38,
        1.6
      );
      const lichenMask = Math.max(
        0,
        (periodicFbm(u, v, 5, 5, 4, 211) - 0.63) / 0.37
      );

      // Fissure sharpening
      const fissure = Math.pow(ridges, 1.35);
      const h = Math.min(
        1,
        Math.max(0, fissure * 0.72 + fineGrain * 0.22 + lenticels * 0.14 + lichenMask * 0.08)
      );
      height[y * size + x] = h;

      // Organic damp umber-grey shrub bark palette
      let r = 46 + h * 54 + fineGrain * 14;
      let g = 38 + h * 44 + fineGrain * 12;
      let b = 32 + h * 34 + fineGrain * 9;

      // Subtle warm amber lenticels
      r += lenticels * 26;
      g += lenticels * 18;
      b += lenticels * 10;

      // Pale botanical sage-grey lichen patches
      if (lichenMask > 0.05) {
        const l = Math.min(1, lichenMask * 1.45);
        r = r * (1 - l) + 126 * l;
        g = g * (1 - l) + 136 * l;
        b = b * (1 - l) + 114 * l;
      }

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.min(255, Math.max(0, Math.round(r)));
      colorData[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      colorData[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      colorData[idx + 3] = 255;

      // Matte natural bark with slight dew moisture variation in crevices
      const rough = Math.min(
        0.96,
        Math.max(0.68, 0.9 - (1 - fissure) * 0.16 + lichenMask * 0.08 - fineGrain * 0.05)
      );
      const rv = Math.round(rough * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 3.8);

  const map = makeDataTexture(colorData, size, true, maxAnisotropy, 1, 3);
  const normalMap = makeDataTexture(normalData, size, false, maxAnisotropy, 1, 3);
  const roughnessMap = makeDataTexture(roughData, size, false, maxAnisotropy, 1, 3);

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
 * Generates botanical leaf blade PBR maps:
 * central midrib, pinnate secondary veins, chlorophyll variation, waxy cuticle roughness.
 */
export function createLeafPBR(size: number, maxAnisotropy: number): PBRTextureSet {
  const height = new Float32Array(size * size);
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size; // 0 = base, 1 = tip
    for (let x = 0; x < size; x++) {
      const u = x / size; // 0.5 = midrib
      const distCenter = Math.abs(u - 0.5) * 2; // 0..1

      // Central midrib ridge (tapers toward tip)
      const midribWidth = 0.055 * (1 - v * 0.72) + 0.01;
      const midrib = Math.exp(-Math.pow(distCenter / midribWidth, 2));

      // Pinnate lateral veins angled upward toward leaf tip
      const veinCoord = (v - distCenter * 0.42) * 11.5;
      const veinDist = Math.abs((veinCoord - Math.floor(veinCoord)) - 0.5) * 2;
      const lateralVein =
        Math.pow(Math.max(0, 1 - veinDist * 4.2), 2) *
        (1 - distCenter * 0.5) *
        Math.sin(Math.min(1, v) * Math.PI);

      const cellNoise = periodicFbm(u, v, 10, 10, 3, 307);
      const h = Math.min(1, 0.35 + midrib * 0.48 + lateralVein * 0.24 + cellNoise * 0.12);
      height[y * size + x] = h;

      // Natural deep forest botanical green with lighter sunlit veins and warm tip blush
      const veinBlend = Math.min(1, midrib * 0.7 + lateralVein * 0.45);
      const edgeTint = Math.pow(distCenter, 2.2) * 0.25 + Math.pow(v, 2.4) * 0.18;

      const r = 48 + veinBlend * 48 + edgeTint * 26 + cellNoise * 16;
      const g = 84 + veinBlend * 52 + edgeTint * 16 + cellNoise * 22;
      const b = 42 + veinBlend * 18 + cellNoise * 10;

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.min(255, Math.round(r));
      colorData[idx + 1] = Math.min(255, Math.round(g));
      colorData[idx + 2] = Math.min(255, Math.round(b));
      colorData[idx + 3] = 255;

      // Waxy morning cuticle: smoother on lamina, slightly rougher on veins
      const rough = Math.min(0.75, Math.max(0.36, 0.44 + veinBlend * 0.16 + cellNoise * 0.1));
      const rv = Math.round(rough * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 2.4);

  const map = makeDataTexture(colorData, size, true, maxAnisotropy, 1, 1);
  const normalMap = makeDataTexture(normalData, size, false, maxAnisotropy, 1, 1);
  const roughnessMap = makeDataTexture(roughData, size, false, maxAnisotropy, 1, 1);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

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
 * Generates soft radial contact shadow decal texture for grounding branches/props.
 */
export function createContactShadowTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(6, 10, 8, 0.72)');
  grad.addColorStop(0.45, 'rgba(8, 13, 10, 0.38)');
  grad.addColorStop(0.8, 'rgba(8, 13, 10, 0.10)');
  grad.addColorStop(1, 'rgba(8, 13, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates soft circular dawn bokeh sprite for distant out-of-focus foliage depth layers.
 */
export function createBokehFoliageTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, half * 0.08, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.55, 'rgba(248, 252, 240, 0.65)');
  grad.addColorStop(0.82, 'rgba(235, 248, 226, 0.24)');
  grad.addColorStop(1.0, 'rgba(235, 248, 226, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

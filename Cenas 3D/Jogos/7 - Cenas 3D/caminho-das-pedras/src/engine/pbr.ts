import * as THREE from 'three';

/**
 * Deterministic seeded PRNG (Mulberry32)
 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Periodic 2D value noise (seamless tiling on [0, period))
 */
function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function periodicNoise2D(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const v00 = hash2(ix0, iy0, seed);
  const v10 = hash2(ix1, iy0, seed);
  const v01 = hash2(ix0, iy1, seed);
  const v11 = hash2(ix1, iy1, seed);

  const nx0 = v00 + (v10 - v00) * sx;
  const nx1 = v01 + (v11 - v01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

export function periodicFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise2D(u, v, period, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

export interface ProceduralPbrMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

/**
 * Generates seamless periodic PBR maps (albedo + central-difference normal + roughness)
 */
export function generateSurfacePbr(options: {
  size?: number;
  seed: number;
  baseHex: string;
  secondaryHex: string;
  roughnessBase: number;
  roughnessSpread: number;
  normalStrength: number;
  pattern: 'stone_strata' | 'sand' | 'wood' | 'slate' | 'moss';
  anisotropy?: number;
}): ProceduralPbrMaps {
  const size = options.size ?? 512;
  const [r1, g1, b1] = hexToRgb(options.baseHex);
  const [r2, g2, b2] = hexToRgb(options.secondaryHex);

  const heights = new Float32Array(size * size);
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      let h = 0.5;
      let mixT = 0.5;

      if (options.pattern === 'stone_strata') {
        const warp = periodicFbm(u, v, 4, 3, options.seed) * 0.14;
        const strata = Math.sin((v + warp) * Math.PI * 10) * 0.5 + 0.5;
        const grain = periodicFbm(u, v, 16, 3, options.seed + 31);
        const speckles = periodicNoise2D(u, v, 64, options.seed + 71);
        h = strata * 0.35 + grain * 0.45 + speckles * 0.2;
        mixT = strata * 0.45 + grain * 0.35 + (speckles > 0.78 ? 0.2 : 0.0);
      } else if (options.pattern === 'sand') {
        const ripples = Math.sin((u * 4 + periodicFbm(u, v, 3, 2, options.seed) * 0.55) * Math.PI * 2) * 0.5 + 0.5;
        const fineGrain = periodicNoise2D(u, v, 96, options.seed + 19);
        const micro = periodicFbm(u, v, 12, 3, options.seed + 53);
        h = ripples * 0.48 + micro * 0.28 + fineGrain * 0.24;
        mixT = ripples * 0.35 + fineGrain * 0.45 + micro * 0.2;
      } else if (options.pattern === 'wood') {
        const grainWarp = periodicFbm(u, v, 4, 3, options.seed) * 0.18;
        const rings = Math.sin((u * 14 + grainWarp * 6) * Math.PI * 2) * 0.5 + 0.5;
        const fiber = periodicNoise2D(u, v, 48, options.seed + 41);
        h = rings * 0.55 + fiber * 0.45;
        mixT = rings * 0.7 + fiber * 0.3;
      } else if (options.pattern === 'slate') {
        const broad = periodicFbm(u, v, 6, 4, options.seed);
        const crack = Math.abs(periodicFbm(u, v, 8, 3, options.seed + 101) - 0.5) * 2;
        h = broad * 0.65 + crack * 0.35;
        mixT = broad * 0.55 + (1 - crack) * 0.35;
      } else {
        // moss
        const tuft = periodicFbm(u, v, 10, 4, options.seed);
        const fine = periodicNoise2D(u, v, 48, options.seed + 29);
        h = tuft * 0.65 + fine * 0.35;
        mixT = tuft;
      }

      heights[idx] = h;
      const clampedMix = Math.max(0, Math.min(1, mixT));
      const p4 = idx * 4;
      imgData.data[p4] = Math.round(r1 + (r2 - r1) * clampedMix);
      imgData.data[p4 + 1] = Math.round(g1 + (g2 - g1) * clampedMix);
      imgData.data[p4 + 2] = Math.round(b1 + (b2 - b1) * clampedMix);
      imgData.data[p4 + 3] = 255;

      const roughVal = Math.max(
        0.08,
        Math.min(0.98, options.roughnessBase + (0.5 - h) * options.roughnessSpread),
      );
      const rByte = Math.round(roughVal * 255);
      roughData[p4] = rByte;
      roughData[p4 + 1] = rByte;
      roughData[p4 + 2] = rByte;
      roughData[p4 + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Central-difference normal map from periodic heightfield
  const normalData = new Uint8Array(size * size * 4);
  const strength = options.normalStrength;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dY = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const nx = -dX * invLen;
      const ny = -dY * invLen;
      const nz = invLen;

      const p4 = (y * size + x) * 4;
      normalData[p4] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = options.anisotropy ?? 4;
  map.needsUpdate = true;

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = options.anisotropy ?? 4;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = options.anisotropy ?? 4;
  roughnessMap.needsUpdate = true;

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
 * Generates a soft radial contact shadow decal texture for grounding objects.
 */
export function createContactShadowTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, size * 0.06, half, half, half);
  grad.addColorStop(0.0, 'rgba(14, 15, 14, 0.58)');
  grad.addColorStop(0.45, 'rgba(14, 15, 14, 0.28)');
  grad.addColorStop(0.8, 'rgba(14, 15, 14, 0.06)');
  grad.addColorStop(1.0, 'rgba(14, 15, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

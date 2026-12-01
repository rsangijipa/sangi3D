/**
 * Deterministic PRNG & Periodic Coherent Noise
 * Fixed seed guarantees reproducible geometry, variation, and PBR textures.
 */
export const SCENE_SEED = 0x5a3a9b1e;

export function createRng(seed: number = SCENE_SEED): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(ix: number, iy: number, seed: number = SCENE_SEED): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Tileable periodic 2D value noise with period (px, py)
 */
export function periodicNoise2D(
  x: number,
  y: number,
  px: number,
  py: number,
  seed: number = SCENE_SEED,
): number {
  const fx = x - Math.floor(x / px) * px;
  const fy = y - Math.floor(y / py) * py;

  const x0 = Math.floor(fx) % px;
  const y0 = Math.floor(fy) % py;
  const x1 = (x0 + 1) % px;
  const y1 = (y0 + 1) % py;

  const tx = fade(fx - Math.floor(fx));
  const ty = fade(fy - Math.floor(fy));

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);

  return lerp(lerp(n00, n10, tx), lerp(n01, n11, tx), ty);
}

export function periodicFbm2D(
  u: number,
  v: number,
  basePeriod: number,
  octaves = 4,
  seed: number = SCENE_SEED,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = basePeriod;

  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise2D(u * freq, v * freq, freq, freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * Non-periodic continuous 2D FBM for terrain & silhouette variation
 */
export function valueNoise2D(x: number, y: number, seed: number = SCENE_SEED): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const tx = fade(x - ix);
  const ty = fade(y - iy);

  const n00 = hash2D(ix, iy, seed);
  const n10 = hash2D(ix + 1, iy, seed);
  const n01 = hash2D(ix, iy + 1, seed);
  const n11 = hash2D(ix + 1, iy + 1, seed);

  return lerp(lerp(n00, n10, tx), lerp(n01, n11, tx), ty);
}

export function fbm2D(x: number, y: number, octaves = 4, seed: number = SCENE_SEED): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 131);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/**
 * Deterministic PRNG and seamless periodic 2D noise utilities
 * for procedural PBR maps, terrain relief, and wind gust waves.
 */

export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2Periodic(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const px = ((ix % periodX) + periodX) % periodX;
  const py = ((iy % periodY) + periodY) % periodY;
  let h = Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Tileable 2D value noise in [0, 1] with exact periodicity over (periodX, periodY).
 */
export function periodicNoise2D(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed = 1337
): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = fade(xf);
  const v = fade(yf);

  const a = hash2Periodic(xi, yi, periodX, periodY, seed);
  const b = hash2Periodic(xi + 1, yi, periodX, periodY, seed);
  const c = hash2Periodic(xi, yi + 1, periodX, periodY, seed);
  const d = hash2Periodic(xi + 1, yi + 1, periodX, periodY, seed);

  const x1 = a + (b - a) * u;
  const x2 = c + (d - c) * u;
  return x1 + (x2 - x1) * v;
}

/**
 * Seamless tileable FBM in [0, 1].
 */
export function periodicFbm2D(
  u: number,
  v: number,
  baseFreqX: number,
  baseFreqY: number,
  octaves = 4,
  seed = 1337
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;

  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise2D(u * fx, v * fy, fx, fy, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

/**
 * Fast smooth non-periodic 2D value noise in [-1, 1] for world-space terrain & wind.
 */
export function valueNoise2D(x: number, y: number, seed = 42): number {
  return periodicNoise2D(x, y, 2048, 2048, seed) * 2 - 1;
}

export function fbm2D(x: number, y: number, octaves = 4, seed = 42): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 131);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

/**
 * Deterministic PRNG (Mulberry32) and seamless periodic/3D FBM noise utilities
 * ensuring 100% reproducible procedural geodes per seed.
 */

export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
    if (this.state === 0) this.state = 0x6d2b79f5;
  }

  /** Returns float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Gaussian-like distribution centered at 0, approx [-1, 1] */
  signedTriangular(): number {
    return this.next() - this.next();
  }
}

function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1597334677);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth 3D value noise in [-1, 1] */
export function noise3D(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);

  return lerp(nxy0, nxy1, fz) * 2 - 1;
}

/** Multi-octave 3D FBM noise in approx [-1, 1] */
export function fbm3D(
  x: number,
  y: number,
  z: number,
  seed: number,
  octaves = 4,
  lacunarity = 2.05,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3D(x * freq, y * freq, z * freq, seed + i * 1013);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

/** Seamless tileable 2D periodic noise in [0, 1] with period P */
export function periodicNoise2D(
  u: number,
  v: number,
  period: number,
  seed: number
): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);

  const p = Math.max(1, Math.round(period));
  const x0 = ((ix % p) + p) % p;
  const y0 = ((iy % p) + p) % p;
  const x1 = (x0 + 1) % p;
  const y1 = (y0 + 1) % p;

  const n00 = hash3(x0, y0, 17, seed);
  const n10 = hash3(x1, y0, 17, seed);
  const n01 = hash3(x0, y1, 17, seed);
  const n11 = hash3(x1, y1, 17, seed);

  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fy);
}

/** Seamless tileable 2D FBM in [0, 1] */
export function periodicFbm2D(
  u: number,
  v: number,
  basePeriod: number,
  seed: number,
  octaves = 4
): number {
  let sum = 0;
  let amp = 0.5;
  let period = basePeriod;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise2D(u, v, period, seed + i * 733);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/** Seamless tileable 2D cellular / Worley distance in [0, 1] (for basalt vesicles & pores) */
export function periodicWorley2D(
  u: number,
  v: number,
  cells: number,
  seed: number
): number {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let minDist = 1.5;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ((ix + dx) % cells + cells) % cells;
      const cy = ((iy + dy) % cells + cells) % cells;
      const px = ix + dx + hash3(cx, cy, 3, seed);
      const py = iy + dy + hash3(cx, cy, 19, seed);
      const dist = Math.hypot(x - px, y - py);
      if (dist < minDist) minDist = dist;
    }
  }
  return Math.min(1, minDist);
}

/** Convert physical color temperature (Kelvin 2000..10000) to normalized linear-ish RGB [0..1] */
export function kelvinToRGB(kelvin: number): [number, number, number] {
  const temp = Math.max(1500, Math.min(12000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return [
    Math.max(0, Math.min(255, r)) / 255,
    Math.max(0, Math.min(255, g)) / 255,
    Math.max(0, Math.min(255, b)) / 255,
  ];
}

import * as THREE from 'three';

/**
 * Deterministic periodic value noise & fBm for seamless procedural PBR textures.
 * Generates height -> normal (central differences), albedo (sRGB), and roughness maps.
 */

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let n = px * 374761393 + py * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, freq, seed);
  const b = hash2D(ix + 1, iy, freq, seed);
  const c = hash2D(ix, iy + 1, freq, seed);
  const d = hash2D(ix + 1, iy + 1, freq, seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function periodicFbm(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildNormalFromHeight(
  heights: Float32Array,
  size: number,
  strength: number
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const wrap = (i: number) => (i + size) % size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heights[y * size + wrap(x - 1)];
      const hR = heights[y * size + wrap(x + 1)];
      const hD = heights[wrap(y - 1) * size + x];
      const hU = heights[wrap(y + 1) * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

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

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

function makeDataTexture(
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
 * Generates seamless warm golden beach sand PBR textures with fine quartz grains
 * and gentle wind-swept micro-ripples.
 */
export function createSandPBR(size: number, anisotropy: number): PBRTextureSet {
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ripplePhase = (v * 6.0 + periodicFbm(u, v, 4, 2, 11) * 0.55) * Math.PI * 2;
      const microRipple = Math.sin(ripplePhase) * 0.18 + 0.5;
      const grain = periodicNoise(u, v, 64, 71);
      const medium = periodicFbm(u, v, 8, 3, 29);
      const fleck = periodicNoise(u, v, 96, 137);

      const h = microRipple * 0.42 + medium * 0.34 + grain * 0.24;
      heights[y * size + x] = h;

      // Warm creamy golden sand with tiny shell & mineral grains
      let r = 232 + (medium - 0.5) * 18 + (grain - 0.5) * 14;
      let g = 212 + (medium - 0.5) * 16 + (grain - 0.5) * 12;
      let b = 175 + (medium - 0.5) * 18 + (grain - 0.5) * 14;

      if (fleck > 0.94) {
        // Tiny crushed shell pearl fleck
        r += 16;
        g += 14;
        b += 14;
      } else if (fleck < 0.04) {
        // Tiny dark mineral grain
        r -= 32;
        g -= 30;
        b -= 26;
      }

      const idx = (y * size + x) * 4;
      albedo[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      const roughVal = THREE.MathUtils.clamp(
        Math.round((0.82 + grain * 0.14 - (fleck > 0.94 ? 0.25 : 0)) * 255),
        140,
        255
      );
      rough[idx] = roughVal;
      rough[idx + 1] = roughVal;
      rough[idx + 2] = roughVal;
      rough[idx + 3] = 255;
    }
  }

  const map = makeDataTexture(albedo, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(heights, size, 2.8);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = makeDataTexture(rough, size, false, anisotropy);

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
 * Generates coastal stone / boulder PBR textures with soft mineral striations and weathered pores.
 */
export function createRockPBR(size: number, anisotropy: number): PBRTextureSet {
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = periodicFbm(u, v, 4, 4, 53);
      const vein = Math.abs(Math.sin((u * 3 + v * 2 + n1 * 1.6) * Math.PI * 2));
      const crack = Math.pow(vein, 0.35);
      const grain = periodicNoise(u, v, 48, 97);
      const lichen = periodicFbm(u, v, 6, 3, 211);

      const h = n1 * 0.55 + crack * 0.32 + grain * 0.13;
      heights[y * size + x] = h;

      // Warm coastal granite / limestone tones
      let r = 148 + (n1 - 0.5) * 42 + (grain - 0.5) * 16;
      let g = 142 + (n1 - 0.5) * 38 + (grain - 0.5) * 14;
      let b = 132 + (n1 - 0.5) * 34 + (grain - 0.5) * 14;

      if (crack < 0.35) {
        const d = (0.35 - crack) * 75;
        r -= d;
        g -= d;
        b -= d * 0.9;
      }

      // Subtle warm moss/lichen tint on higher patches
      if (lichen > 0.68) {
        const t = (lichen - 0.68) * 1.4;
        r = THREE.MathUtils.lerp(r, 128, t * 0.45);
        g = THREE.MathUtils.lerp(g, 146, t * 0.45);
        b = THREE.MathUtils.lerp(b, 108, t * 0.45);
      }

      const idx = (y * size + x) * 4;
      albedo[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      const rv = THREE.MathUtils.clamp(Math.round((0.72 + (1 - crack) * 0.22) * 255), 110, 250);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  const map = makeDataTexture(albedo, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(heights, size, 4.2);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = makeDataTexture(rough, size, false, anisotropy);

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
 * Generates seamless calcareous shell striations with radial/concentric color bands.
 */
export function createShellPBR(
  size: number,
  primaryHex: string,
  accentHex: string,
  anisotropy: number,
  seed = 19
): PBRTextureSet {
  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(accentHex);
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const growthRing = Math.sin(v * Math.PI * 22 + periodicNoise(u, v, 8, seed) * 1.4) * 0.5 + 0.5;
      const fineRidge = Math.sin(u * Math.PI * 28) * 0.5 + 0.5;
      const band = Math.sin(v * Math.PI * 6 + periodicFbm(u, v, 4, 2, seed + 7) * 0.8) * 0.5 + 0.5;
      const h = growthRing * 0.45 + fineRidge * 0.35 + band * 0.2;
      heights[y * size + x] = h;

      const mixT = THREE.MathUtils.clamp(band * 0.65 + growthRing * 0.25, 0, 1);
      const r = THREE.MathUtils.lerp(c1.r, c2.r, mixT);
      const g = THREE.MathUtils.lerp(c1.g, c2.g, mixT);
      const b = THREE.MathUtils.lerp(c1.b, c2.b, mixT);

      const idx = (y * size + x) * 4;
      albedo[idx] = Math.round(Math.pow(r, 1 / 2.2) * 255);
      albedo[idx + 1] = Math.round(Math.pow(g, 1 / 2.2) * 255);
      albedo[idx + 2] = Math.round(Math.pow(b, 1 / 2.2) * 255);
      albedo[idx + 3] = 255;

      const rv = Math.round((0.32 + growthRing * 0.26) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  const map = makeDataTexture(albedo, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(heights, size, 2.2);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = makeDataTexture(rough, size, false, anisotropy);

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
 * Organic dermal-bump texture for cozy stylized starfish.
 */
export function createStarfishPBR(
  size: number,
  primaryHex: string,
  accentHex: string,
  anisotropy: number,
  seed = 41
): PBRTextureSet {
  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(accentHex);
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Soft dermal dots / bumps
      const bumps = Math.pow(periodicNoise(u, v, 24, seed), 2.2);
      const soft = periodicFbm(u, v, 6, 3, seed + 5);
      const h = bumps * 0.65 + soft * 0.35;
      heights[y * size + x] = h;

      const mixT = THREE.MathUtils.clamp(bumps * 0.8 + (soft - 0.5) * 0.3, 0, 1);
      const r = THREE.MathUtils.lerp(c1.r, c2.r, mixT);
      const g = THREE.MathUtils.lerp(c1.g, c2.g, mixT);
      const b = THREE.MathUtils.lerp(c1.b, c2.b, mixT);

      const idx = (y * size + x) * 4;
      albedo[idx] = Math.round(Math.pow(r, 1 / 2.2) * 255);
      albedo[idx + 1] = Math.round(Math.pow(g, 1 / 2.2) * 255);
      albedo[idx + 2] = Math.round(Math.pow(b, 1 / 2.2) * 255);
      albedo[idx + 3] = 255;

      const rv = Math.round((0.68 + (1 - bumps) * 0.22) * 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  const map = makeDataTexture(albedo, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(heights, size, 3.6);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = makeDataTexture(rough, size, false, anisotropy);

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
 * Sun-bleached driftwood PBR texture with longitudinal grain fibers.
 */
export function createDriftwoodPBR(size: number, anisotropy: number): PBRTextureSet {
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = periodicFbm(u, v, 4, 2, 83) * 0.2;
      const fibers = periodicFbm(u * 1.0, (v + warp) * 0.25, 16, 3, 89);
      const fine = periodicNoise(u, v, 32, 101);
      const h = fibers * 0.72 + fine * 0.28;
      heights[y * size + x] = h;

      const r = 186 + (fibers - 0.5) * 46;
      const g = 168 + (fibers - 0.5) * 42;
      const b = 144 + (fibers - 0.5) * 36;

      const idx = (y * size + x) * 4;
      albedo[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      const rv = THREE.MathUtils.clamp(Math.round((0.84 + (1 - fibers) * 0.14) * 255), 160, 255);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
      rough[idx + 3] = 255;
    }
  }

  const map = makeDataTexture(albedo, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(heights, size, 3.0);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = makeDataTexture(rough, size, false, anisotropy);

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
 * Seamless organic lace-foam texture for crystal shoreline surf.
 */
export function createFoamNoiseTexture(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const a = periodicFbm(u, v, 6, 4, 307);
      const b = periodicFbm(u + 0.37, v + 0.19, 12, 3, 419);
      // Create bubbly lace web
      const ridge = 1.0 - Math.abs(a * 2.0 - 1.0);
      const lace = Math.pow(ridge, 2.2) * 0.72 + b * 0.35;
      const val = THREE.MathUtils.clamp(Math.round(lace * 255), 0, 255);
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = Math.round(b * 255);
      data[idx + 2] = Math.round(a * 255);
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

/**
 * Soft radial contact shadow texture for grounding shells, starfish, and stones on sand.
 */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(54, 42, 28, 0.58)');
  grad.addColorStop(0.45, 'rgba(64, 50, 34, 0.34)');
  grad.addColorStop(0.78, 'rgba(72, 56, 38, 0.09)');
  grad.addColorStop(1.0, 'rgba(72, 56, 38, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates planar world-space UVs in meters so PBR tiling has uniform density.
 */
export function applyPlaneUVMeters(geometry: THREE.BufferGeometry, metersPerTile = 2.0): void {
  const pos = geometry.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / metersPerTile;
    uv[i * 2 + 1] = pos.getZ(i) / metersPerTile;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

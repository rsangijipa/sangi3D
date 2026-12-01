import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture | THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

/** Deterministic integer hash for seamless periodic value noise */
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Smooth periodic 2D value noise in [0, 1] */
function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy, period, seed);
  const b = hash2(ix + 1, iy, period, seed);
  const c = hash2(ix, iy + 1, period, seed);
  const d = hash2(ix + 1, iy + 1, period, seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Tileable fractional Brownian motion in [0, 1] */
function periodicFbm(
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
    sum += periodicNoise(u, v, period, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/** Build a seamless normal map from a scalar height field using central differences */
function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hl = heights[y * size + xm];
      const hr = heights[y * size + xp];
      const hd = heights[ym * size + x];
      const hu = heights[yp * size + x];

      const dx = (hl - hr) * strength;
      const dy = (hd - hu) * strength;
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
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function scalarToRoughnessTexture(
  values: Float32Array,
  size: number,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function rgbaToAlbedoTexture(
  rgba: Uint8Array,
  size: number,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Handcrafted fibrous origami / linen paper texture (tinted via material.color) */
export function createCraftPaperTextures(size = 256, anisotropy = 4): PBRTextureSet {
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fiberA = periodicFbm(u * 2, v * 0.5, 8, 3, 11);
      const fiberB = periodicFbm(u * 0.5, v * 2, 8, 3, 27);
      const grain = periodicNoise(u, v, 32, 73);
      const weave = 0.5 + 0.5 * Math.sin(u * Math.PI * 32) * Math.sin(v * Math.PI * 32);

      const h = fiberA * 0.35 + fiberB * 0.35 + grain * 0.2 + weave * 0.1;
      const idx = y * size + x;
      heights[idx] = h;
      rough[idx] = 0.72 + (1 - h) * 0.2;

      // Near-white warm cream paper base so material.color multiplies cleanly
      const lum = Math.round((0.91 + h * 0.09) * 255);
      rgba[idx * 4] = Math.min(255, lum);
      rgba[idx * 4 + 1] = Math.min(255, Math.round(lum * 0.99));
      rgba[idx * 4 + 2] = Math.min(255, Math.round(lum * 0.965));
      rgba[idx * 4 + 3] = 255;
    }
  }

  const map = rgbaToAlbedoTexture(rgba, size, 1, 1, anisotropy);
  const normalMap = heightToNormalTexture(heights, size, 1.35, 1, 1, anisotropy);
  const roughnessMap = scalarToRoughnessTexture(rough, size, 1, 1, anisotropy);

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

/** Natural warm birch/cedar wood grain texture for stems, fences, and windmill spars */
export function createWoodTextures(size = 256, anisotropy = 4): PBRTextureSet {
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = periodicFbm(u, v, 4, 3, 41) * 0.25;
      const ringPhase = (u * 10 + warp * 4) * Math.PI * 2;
      const rings = 0.5 + 0.5 * Math.sin(ringPhase);
      const streak = periodicFbm(u * 4, v * 0.5, 8, 3, 59);
      const h = rings * 0.55 + streak * 0.45;

      const idx = y * size + x;
      heights[idx] = h;
      rough[idx] = 0.68 + (1 - rings) * 0.22;

      const r = Math.round((0.58 + h * 0.22) * 255);
      const g = Math.round((0.43 + h * 0.19) * 255);
      const b = Math.round((0.29 + h * 0.14) * 255);
      rgba[idx * 4] = r;
      rgba[idx * 4 + 1] = g;
      rgba[idx * 4 + 2] = b;
      rgba[idx * 4 + 3] = 255;
    }
  }

  const map = rgbaToAlbedoTexture(rgba, size, 1, 2, anisotropy);
  const normalMap = heightToNormalTexture(heights, size, 2.2, 1, 2, anisotropy);
  const roughnessMap = scalarToRoughnessTexture(rough, size, 1, 2, anisotropy);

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

/** Lush spring meadow grass & clover ground texture */
export function createMeadowGroundTextures(size = 512, anisotropy = 4): PBRTextureSet {
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = periodicFbm(u, v, 4, 4, 101);
      const clover = periodicFbm(u, v, 12, 3, 211);
      const micro = periodicNoise(u, v, 48, 307);

      const h = macro * 0.45 + clover * 0.35 + micro * 0.2;
      const idx = y * size + x;
      heights[idx] = h;
      rough[idx] = 0.82 + (1 - h) * 0.15;

      // Cozy sunlit meadow palette: rich sage, warm olive, sunlit spring green
      const warmth = macro;
      const r = Math.round((0.32 + warmth * 0.14 + clover * 0.05) * 255);
      const g = Math.round((0.49 + warmth * 0.16 + micro * 0.06) * 255);
      const b = Math.round((0.23 + clover * 0.06) * 255);

      rgba[idx * 4] = Math.min(255, r);
      rgba[idx * 4 + 1] = Math.min(255, g);
      rgba[idx * 4 + 2] = Math.min(255, b);
      rgba[idx * 4 + 3] = 255;
    }
  }

  const map = rgbaToAlbedoTexture(rgba, size, 14, 14, anisotropy);
  const normalMap = heightToNormalTexture(heights, size, 2.4, 14, 14, anisotropy);
  const roughnessMap = scalarToRoughnessTexture(rough, size, 14, 14, anisotropy);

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

/** Weathered garden stepping stone texture with subtle lichen and pores */
export function createStoneTextures(size = 256, anisotropy = 4): PBRTextureSet {
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const base = periodicFbm(u, v, 6, 4, 409);
      const speckles = periodicNoise(u, v, 32, 503);
      const lichen = Math.max(0, periodicFbm(u, v, 8, 3, 613) - 0.68) * 3.0;

      const h = base * 0.75 + speckles * 0.25;
      const idx = y * size + x;
      heights[idx] = h;
      rough[idx] = 0.76 + (1 - h) * 0.2;

      const stoneBase = 0.56 + h * 0.22;
      const r = Math.round((stoneBase * (1 - lichen * 0.35) + lichen * 0.22) * 255);
      const g = Math.round((stoneBase * 0.98 * (1 - lichen * 0.2) + lichen * 0.28) * 255);
      const b = Math.round((stoneBase * 0.92 * (1 - lichen * 0.45) + lichen * 0.14) * 255);

      rgba[idx * 4] = Math.min(255, r);
      rgba[idx * 4 + 1] = Math.min(255, g);
      rgba[idx * 4 + 2] = Math.min(255, b);
      rgba[idx * 4 + 3] = 255;
    }
  }

  const map = rgbaToAlbedoTexture(rgba, size, 1, 1, anisotropy);
  const normalMap = heightToNormalTexture(heights, size, 2.8, 1, 1, anisotropy);
  const roughnessMap = scalarToRoughnessTexture(rough, size, 1, 1, anisotropy);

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

/** Soft radial contact shadow decal texture */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(18, 28, 18, 0.55)');
  grad.addColorStop(0.42, 'rgba(18, 28, 18, 0.28)');
  grad.addColorStop(0.75, 'rgba(18, 28, 18, 0.08)');
  grad.addColorStop(1.0, 'rgba(18, 28, 18, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft glowing particle sprite (petals / pollen / fireflies) */
export function createSoftGlowTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 252, 240, 0.72)');
  grad.addColorStop(0.7, 'rgba(255, 248, 225, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 248, 225, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Ground height function shared by terrain, pinwheels, flowers, trees, and camera collision */
export function groundHeightAt(x: number, z: number): number {
  const r2 = x * x + z * z;
  const gentleRoll =
    Math.sin(x * 0.085 + 0.5) * Math.cos(z * 0.075 - 0.3) * 0.65 +
    Math.sin((x + z) * 0.045) * 0.42 +
    Math.cos((x - z) * 0.11) * 0.16;

  // Keep central meadow cozy and gently cupped, rising softly into surrounding hills
  const bowlLift = Math.max(0, Math.sqrt(r2) - 14.5) * 0.16;
  const farHills =
    Math.max(0, Math.sqrt(r2) - 22) *
    (0.18 + 0.12 * Math.sin(Math.atan2(z, x) * 5.0 + 1.1));

  return gentleRoll * Math.min(1, 0.45 + r2 * 0.004) + bowlLift + farHills;
}

/** Compute surface normal at (x, z) via finite differences */
export function groundNormalAt(x: number, z: number, target = new THREE.Vector3()): THREE.Vector3 {
  const eps = 0.25;
  const hL = groundHeightAt(x - eps, z);
  const hR = groundHeightAt(x + eps, z);
  const hD = groundHeightAt(x, z - eps);
  const hU = groundHeightAt(x, z + eps);
  return target.set(hL - hR, 2 * eps, hD - hU).normalize();
}

import * as THREE from 'three';

function hash2(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let n = px * 374761393 + py * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function periodicValueNoise(
  u: number,
  v: number,
  period: number,
  seed: number,
): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const a = hash2(ix, iy, period, seed);
  const b = hash2(ix + 1, iy, period, seed);
  const c = hash2(ix, iy + 1, period, seed);
  const d = hash2(ix + 1, iy + 1, period, seed);

  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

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
  let freq = basePeriod;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * periodicValueNoise(u, v, freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function buildPBRFromHeight(
  size: number,
  heightField: Float32Array,
  albedoFn: (u: number, v: number, h: number) => [number, number, number],
  roughnessFn: (u: number, v: number, h: number) => number,
  normalStrength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): PBRTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    const v = y / size;

    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const u = x / size;

      const idx = y * size + x;
      const h = heightField[idx];

      // Central difference normal calculation
      const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * normalStrength;
      const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * normalStrength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const [r, g, b] = albedoFn(u, v, h);
      const rough = THREE.MathUtils.clamp(roughnessFn(u, v, h), 0.04, 1.0);

      const p = idx * 4;
      colorData[p] = Math.round(THREE.MathUtils.clamp(r, 0, 255));
      colorData[p + 1] = Math.round(THREE.MathUtils.clamp(g, 0, 255));
      colorData[p + 2] = Math.round(THREE.MathUtils.clamp(b, 0, 255));
      colorData[p + 3] = 255;

      normalData[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[p + 3] = 255;

      const rByte = Math.round(rough * 255);
      roughData[p] = rByte;
      roughData[p + 1] = rByte;
      roughData[p + 2] = rByte;
      roughData[p + 3] = 255;
    }
  }

  const configure = (
    tex: THREE.DataTexture,
    isColor: boolean,
  ): THREE.DataTexture => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat), true),
    normalMap: configure(new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat), false),
    roughnessMap: configure(new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat), false),
  };
}

export function createOakWoodTextures(
  size: number,
  anisotropy: number,
  darkTone = false,
): PBRTextureSet {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const warp = periodicFbm(u, v, 4, 3, 17) * 0.16;
      const ring = Math.sin((v * 14 + warp * 8) * Math.PI * 2) * 0.5 + 0.5;
      const fine = periodicFbm(u * 4, v, 8, 3, 53);
      const pore = Math.pow(periodicValueNoise(u, v, 32, 91), 3) * 0.25;
      const seam = Math.abs(((v * 4) % 1) - 0.5) > 0.488 ? -0.35 : 0;
      height[y * size + x] = ring * 0.45 + fine * 0.35 - pore + seam;
    }
  }

  const baseR = darkTone ? 64 : 118;
  const baseG = darkTone ? 45 : 82;
  const baseB = darkTone ? 33 : 56;

  return buildPBRFromHeight(
    size,
    height,
    (_u, _v, h) => {
      const shade = 0.78 + h * 0.36;
      return [baseR * shade, baseG * shade, baseB * shade];
    },
    (_u, _v, h) => (darkTone ? 0.72 : 0.78) - h * 0.14,
    2.2,
    anisotropy,
    2,
    2,
  );
}

export function createPlasterTextures(
  size: number,
  anisotropy: number,
): PBRTextureSet {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const broad = periodicFbm(u, v, 4, 4, 101);
      const grit = periodicValueNoise(u, v, 24, 211) * 0.18;
      height[y * size + x] = broad * 0.82 + grit;
    }
  }

  return buildPBRFromHeight(
    size,
    height,
    (_u, _v, h) => {
      const tone = 0.88 + h * 0.14;
      return [174 * tone, 158 * tone, 140 * tone];
    },
    (_u, _v, h) => 0.88 + (1 - h) * 0.08,
    1.5,
    anisotropy,
    3,
    2,
  );
}

export function createHammeredCopperTextures(
  size: number,
  anisotropy: number,
): PBRTextureSet {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const dimple = periodicFbm(u, v, 8, 3, 307);
      const brush = periodicValueNoise(u, v, 32, 419) * 0.12;
      height[y * size + x] = dimple * 0.85 + brush;
    }
  }

  return buildPBRFromHeight(
    size,
    height,
    (_u, _v, h) => {
      const warm = 0.84 + h * 0.24;
      return [208 * warm, 128 * warm, 82 * warm];
    },
    (_u, _v, h) => 0.20 + (1 - h) * 0.20,
    3.1,
    anisotropy,
    2,
    2,
  );
}

export function createBeeswaxTextures(
  size: number,
  anisotropy: number,
): PBRTextureSet {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const strata = periodicFbm(u, v, 6, 4, 521);
      const pourRing = Math.sin(v * Math.PI * 12 + strata * 2.4) * 0.08;
      const micro = periodicValueNoise(u, v, 24, 613) * 0.14;
      height[y * size + x] = strata * 0.78 + pourRing + micro;
    }
  }

  return buildPBRFromHeight(
    size,
    height,
    (_u, _v, h) => {
      const lum = 232 + h * 20;
      return [lum, lum - 3, lum - 10];
    },
    (_u, _v, h) => 0.52 + (1 - h) * 0.20,
    1.45,
    anisotropy,
    2,
    2,
  );
}

export function createSiliconeMoldTextures(
  size: number,
  anisotropy: number,
): PBRTextureSet {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const micro = periodicFbm(u, v, 8, 2, 709);
      const rib = Math.sin(v * Math.PI * 16) * 0.11;
      height[y * size + x] = micro * 0.85 + rib;
    }
  }

  return buildPBRFromHeight(
    size,
    height,
    (_u, _v, h) => {
      const shade = 0.92 + h * 0.08;
      return [196 * shade, 189 * shade, 179 * shade];
    },
    () => 0.60,
    1.25,
    anisotropy,
    1,
    1,
  );
}

export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(8, 5, 3, 0.72)');
  grad.addColorStop(0.45, 'rgba(8, 5, 3, 0.38)');
  grad.addColorStop(0.8, 'rgba(8, 5, 3, 0.08)');
  grad.addColorStop(1, 'rgba(8, 5, 3, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function disposePBRSet(set: PBRTextureSet): void {
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
}

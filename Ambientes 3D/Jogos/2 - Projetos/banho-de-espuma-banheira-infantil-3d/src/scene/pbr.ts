import * as THREE from 'three';

/**
 * Procedural PBR texture suite with periodic (tileable) noise
 * and central-difference height-to-normal conversion.
 */

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

// Deterministic hash for periodic tileable value noise
function hash2(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  let n = Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function periodicNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const a = hash2(x0, y0, freq, seed);
  const b = hash2(x0 + 1, y0, freq, seed);
  const c = hash2(x0, y0 + 1, freq, seed);
  const d = hash2(x0 + 1, y0 + 1, freq, seed);

  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

function periodicFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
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

function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hD = height[ym * size + x];
      const hU = height[yp * size + x];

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
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeScalarDataTexture(
  values: Float32Array,
  size: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function finalizeColorCanvas(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Handmade Zellige-style cozy bathroom ceramic tiles (soft sage-cream glaze with warm grout).
 */
export function createCeramicTilePBR(
  anisotropy: number,
  repeatX = 4,
  repeatY = 2.5,
  size = 512,
): PBRTextureSet {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const cols = 4;
  const rows = 8;
  const groutW = 0.045;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowIdx = Math.floor(v * rows);
    const rv = (v * rows) % 1;
    const stagger = (rowIdx % 2) * 0.5;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const su = (u * cols + stagger) % cols;
      const colIdx = Math.floor(su);
      const ru = su % 1;

      const edgeX = Math.min(ru, 1 - ru);
      const edgeY = Math.min(rv, 1 - rv);
      const bevel = Math.min(1, Math.min(edgeX / (groutW * 1.4), edgeY / (groutW * 2.2)));
      const inGrout = edgeX < groutW * 0.45 || edgeY < groutW * 0.82;

      const tileSeed = hash2(colIdx, rowIdx, 16, 77);
      const wave = periodicFbm(u, v, 8, 3, 19) * 0.12;

      const idx = y * size + x;
      if (inGrout) {
        height[idx] = 0.12 + periodicNoise(u, v, 32, 91) * 0.06;
        rough[idx] = 0.9;
        img.data[idx * 4] = 216;
        img.data[idx * 4 + 1] = 211;
        img.data[idx * 4 + 2] = 200;
        img.data[idx * 4 + 3] = 255;
      } else {
        const pillow = Math.sin(Math.min(1, bevel) * Math.PI * 0.5);
        height[idx] = 0.55 + pillow * 0.32 + wave;
        rough[idx] = 0.17 + (1 - pillow) * 0.12 + tileSeed * 0.06;

        // Subtle handmade glaze variation in soft mint-cream / warm porcelain
        const tint = (tileSeed - 0.5) * 14 + wave * 28;
        img.data[idx * 4] = Math.min(255, Math.max(0, Math.round(234 + tint * 0.7)));
        img.data[idx * 4 + 1] = Math.min(255, Math.max(0, Math.round(241 + tint * 0.85)));
        img.data[idx * 4 + 2] = Math.min(255, Math.max(0, Math.round(236 + tint * 0.75)));
        img.data[idx * 4 + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = finalizeColorCanvas(canvas, anisotropy, repeatX, repeatY);
  const normalMap = heightToNormalTexture(height, size, 2.2, anisotropy, repeatX, repeatY);
  const roughnessMap = makeScalarDataTexture(rough, size, anisotropy, repeatX, repeatY);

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
 * Warm honey-oak bathroom wood planks with grain, soft knots, and seams.
 */
export function createWarmOakPBR(
  anisotropy: number,
  repeatX = 3,
  repeatY = 3,
  size = 512,
): PBRTextureSet {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const planks = 6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankF = v * planks;
    const plankIdx = Math.floor(plankF);
    const pv = plankF - plankIdx;
    const plankOffset = hash2(plankIdx, 3, 32, 41);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const edgeY = Math.min(pv, 1 - pv);
      const seam = edgeY < 0.025;

      const warp = periodicFbm(u + plankOffset, v * 0.5, 4, 3, 13) * 0.18;
      const rings = Math.sin(((v * 14 + warp * 9 + plankIdx * 1.7) * Math.PI * 2));
      const grain = rings * 0.5 + 0.5;
      const fine = periodicFbm(u, v, 16, 3, 53);

      const idx = y * size + x;
      if (seam) {
        height[idx] = 0.1;
        rough[idx] = 0.88;
        img.data[idx * 4] = 128;
        img.data[idx * 4 + 1] = 95;
        img.data[idx * 4 + 2] = 66;
        img.data[idx * 4 + 3] = 255;
      } else {
        height[idx] = 0.55 + grain * 0.18 + fine * 0.14;
        rough[idx] = 0.52 + (1 - grain) * 0.18 + fine * 0.08;
        const plankTone = (plankOffset - 0.5) * 18;
        const r = 198 + plankTone - grain * 24 + (fine - 0.5) * 14;
        const g = 158 + plankTone * 0.85 - grain * 22 + (fine - 0.5) * 12;
        const b = 114 + plankTone * 0.65 - grain * 18 + (fine - 0.5) * 10;
        img.data[idx * 4] = Math.min(255, Math.max(0, Math.round(r)));
        img.data[idx * 4 + 1] = Math.min(255, Math.max(0, Math.round(g)));
        img.data[idx * 4 + 2] = Math.min(255, Math.max(0, Math.round(b)));
        img.data[idx * 4 + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = finalizeColorCanvas(canvas, anisotropy, repeatX, repeatY);
  const normalMap = heightToNormalTexture(height, size, 1.8, anisotropy, repeatX, repeatY);
  const roughnessMap = makeScalarDataTexture(rough, size, anisotropy, repeatX, repeatY);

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
 * Woven cotton bath mat & fluffy towel fabric texture.
 */
export function createWovenFabricPBR(
  anisotropy: number,
  baseHex: string,
  repeatX = 4,
  repeatY = 4,
  size = 256,
): PBRTextureSet {
  const baseColor = new THREE.Color(baseHex);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const br = baseColor.r * 255;
  const bg = baseColor.g * 255;
  const bb = baseColor.b * 255;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wx = Math.sin(u * Math.PI * 32);
      const wy = Math.sin(v * Math.PI * 32);
      const weave = (wx * wy) * 0.5 + 0.5;
      const fuzz = periodicFbm(u, v, 16, 3, 101);
      const h = weave * 0.65 + fuzz * 0.35;

      const idx = y * size + x;
      height[idx] = h;
      rough[idx] = 0.86 + fuzz * 0.12;

      const shade = 0.88 + h * 0.2;
      img.data[idx * 4] = Math.min(255, Math.round(br * shade));
      img.data[idx * 4 + 1] = Math.min(255, Math.round(bg * shade));
      img.data[idx * 4 + 2] = Math.min(255, Math.round(bb * shade));
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = finalizeColorCanvas(canvas, anisotropy, repeatX, repeatY);
  const normalMap = heightToNormalTexture(height, size, 2.4, anisotropy, repeatX, repeatY);
  const roughnessMap = makeScalarDataTexture(rough, size, anisotropy, repeatX, repeatY);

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
 * Soft matte bathroom plaster upper wall texture.
 */
export function createPlasterWallPBR(
  anisotropy: number,
  repeatX = 3,
  repeatY = 2,
  size = 256,
): PBRTextureSet {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = periodicFbm(u, v, 8, 4, 211);
      const idx = y * size + x;
      height[idx] = n;
      rough[idx] = 0.84 + n * 0.1;

      const delta = (n - 0.5) * 14;
      img.data[idx * 4] = Math.min(255, Math.round(247 + delta));
      img.data[idx * 4 + 1] = Math.min(255, Math.round(241 + delta));
      img.data[idx * 4 + 2] = Math.min(255, Math.round(229 + delta));
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = finalizeColorCanvas(canvas, anisotropy, repeatX, repeatY);
  const normalMap = heightToNormalTexture(height, size, 0.9, anisotropy, repeatX, repeatY);
  const roughnessMap = makeScalarDataTexture(rough, size, anisotropy, repeatX, repeatY);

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
 * Soft radial contact shadow decal texture for grounding props on the floor.
 */
export function createContactShadowTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, size * 0.08, half, half, half);
  grad.addColorStop(0, 'rgba(32, 28, 22, 0.52)');
  grad.addColorStop(0.55, 'rgba(32, 28, 22, 0.24)');
  grad.addColorStop(1, 'rgba(32, 28, 22, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft circular glow sprite texture for floating dust motes / warm steam wisps.
 */
export function createSoftGlowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.38, 'rgba(255, 252, 245, 0.45)');
  grad.addColorStop(1, 'rgba(255, 252, 245, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

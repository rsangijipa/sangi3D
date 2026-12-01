import * as THREE from 'three';
import { periodicFbm2D, periodicNoise2D } from './prng';

export interface ProceduralPbrMaps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function buildNormalFromHeight(
  heights: Float32Array,
  size: number,
  strength: number
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const idx = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return wy * size + wx;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heights[idx(x - 1, y)];
      const hR = heights[idx(x + 1, y)];
      const hD = heights[idx(x, y - 1)];
      const hU = heights[idx(x, y + 1)];

      const dx = (hR - hL) * strength;
      const dy = (hU - hD) * strength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p = (y * size + x) * 4;
      data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[p + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function configureColorTexture(
  data: Uint8Array,
  size: number,
  anisotropy: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function configureLinearTexture(
  data: Uint8Array,
  size: number,
  anisotropy: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates seamless procedural PBR textures for the upper hydrophobic leaf cuticle:
 * organic olive-emerald marbling, reticulate capillary micro-veins, and epidermal pores/papillae.
 */
export function createLeafUpperPbr(
  size: number,
  seed: number,
  anisotropy: number
): ProceduralPbrMaps {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const p = i * 4;

      const macroMottle = periodicFbm2D(u, v, 4, 4, seed + 11);
      const cellBase = periodicFbm2D(u, v, 16, 3, seed + 53);
      // Ridged micro-vein network
      const veinRaw = Math.abs(periodicFbm2D(u, v, 10, 3, seed + 109) - 0.5) * 2.0;
      const veinMask = Math.pow(1.0 - Math.min(1.0, veinRaw * 2.3), 3.0);
      // Epidermal stomata / micro-papillae revealed up close in Macro
      const microPores = periodicNoise2D(u * 64, v * 64, 64, seed + 211);
      const fineGrain = periodicNoise2D(u * 128, v * 128, 128, seed + 307);

      const h =
        macroMottle * 0.25 +
        cellBase * 0.2 +
        veinMask * 0.36 +
        microPores * 0.13 +
        fineGrain * 0.06;
      heights[i] = h;

      // Olive-emerald natural tone (no painted highlights)
      const warmth = macroMottle * 0.8 + cellBase * 0.2;
      const r = 46 + warmth * 34 + veinMask * 24 + (fineGrain - 0.5) * 8;
      const g = 86 + warmth * 44 + veinMask * 26 + (microPores - 0.5) * 10;
      const b = 34 + warmth * 14 + veinMask * 8;

      albedo[p] = Math.max(0, Math.min(255, Math.round(r)));
      albedo[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albedo[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
      albedo[p + 3] = 255;

      // Waxy cuticle: moderately satin (0.34 - 0.58) with slightly glossier veins
      const roughVal = 0.48 - veinMask * 0.1 + (microPores - 0.5) * 0.14 + (1.0 - macroMottle) * 0.08;
      const rv = Math.max(0, Math.min(255, Math.round(roughVal * 255)));
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const normalMap = buildNormalFromHeight(heights, size, 2.8);
  normalMap.anisotropy = anisotropy;

  return {
    map: configureColorTexture(albedo, size, anisotropy),
    normalMap,
    roughnessMap: configureLinearTexture(rough, size, anisotropy),
  };
}

/**
 * Generates seamless procedural PBR textures for the burgundy-crimson underside lamina and ribs.
 */
export function createLeafUndersidePbr(
  size: number,
  seed: number,
  anisotropy: number,
  fibrous: boolean
): ProceduralPbrMaps {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const p = i * 4;

      const stretchU = fibrous ? u * 0.45 : u;
      const stretchV = fibrous ? v * 2.4 : v;
      const mottle = periodicFbm2D(stretchU, stretchV, 6, 4, seed + 401);
      const striation = fibrous
        ? periodicFbm2D(u * 0.5, v * 3.0, 12, 3, seed + 503)
        : periodicFbm2D(u, v, 14, 3, seed + 503);
      const spongy = periodicNoise2D(u * 48, v * 48, 48, seed + 607);

      const h = mottle * 0.35 + striation * 0.45 + spongy * 0.2;
      heights[i] = h;

      // Rich anthocyanin wine/burgundy-purple with subtle olive-bronze undertones on ribs
      const r = (fibrous ? 116 : 94) + mottle * 34 + striation * 18 + (spongy - 0.5) * 12;
      const g = (fibrous ? 48 : 30) + mottle * 24 + striation * 12;
      const b = (fibrous ? 54 : 42) + mottle * 20 + striation * 10;

      albedo[p] = Math.max(0, Math.min(255, Math.round(r)));
      albedo[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albedo[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
      albedo[p + 3] = 255;

      // Wet submerged epidermis is smoother than dry leaf
      const roughVal = (fibrous ? 0.36 : 0.42) + (spongy - 0.5) * 0.14;
      const rv = Math.max(0, Math.min(255, Math.round(roughVal * 255)));
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const normalMap = buildNormalFromHeight(heights, size, fibrous ? 3.2 : 2.6);
  normalMap.anisotropy = anisotropy;

  return {
    map: configureColorTexture(albedo, size, anisotropy),
    normalMap,
    roughnessMap: configureLinearTexture(rough, size, anisotropy),
  };
}

/**
 * Generates silky longitudinal petal striation maps (neutral white-cream base so vertex/material color shifts cleanly).
 */
export function createPetalPbr(
  size: number,
  seed: number,
  anisotropy: number
): ProceduralPbrMaps {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const p = i * 4;

      // Longitudinal venation along V
      const ribs = Math.sin(u * Math.PI * 24 + periodicFbm2D(u, v, 4, 2, seed + 701) * 2.2) * 0.5 + 0.5;
      const cell = periodicNoise2D(u * 40, v * 28, 40, seed + 733);
      const h = ribs * 0.65 + cell * 0.35;
      heights[i] = h;

      // High-key neutral albedo (tinted by material.color across white -> magenta cycle)
      const val = 230 + h * 24;
      albedo[p] = Math.min(255, Math.round(val));
      albedo[p + 1] = Math.min(255, Math.round(val * 0.99));
      albedo[p + 2] = Math.min(255, Math.round(val * 0.97));
      albedo[p + 3] = 255;

      const roughVal = 0.46 + (1 - ribs) * 0.14 + (cell - 0.5) * 0.08;
      const rv = Math.max(0, Math.min(255, Math.round(roughVal * 255)));
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const normalMap = buildNormalFromHeight(heights, size, 1.9);
  normalMap.anisotropy = anisotropy;

  return {
    map: configureColorTexture(albedo, size, anisotropy),
    normalMap,
    roughnessMap: configureLinearTexture(rough, size, anisotropy),
  };
}

/**
 * Generates dark organic várzea riverbed silt texture.
 */
export function createVarzeaSiltPbr(
  size: number,
  seed: number,
  anisotropy: number
): ProceduralPbrMaps {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const p = i * 4;

      const silt = periodicFbm2D(u, v, 6, 4, seed + 811);
      const detritus = periodicNoise2D(u * 32, v * 32, 32, seed + 887);
      const h = silt * 0.72 + detritus * 0.28;
      heights[i] = h;

      albedo[p] = Math.round(28 + h * 26);
      albedo[p + 1] = Math.round(25 + h * 22);
      albedo[p + 2] = Math.round(18 + h * 14);
      albedo[p + 3] = 255;

      const rv = Math.round((0.82 + (1 - h) * 0.14) * 255);
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const normalMap = buildNormalFromHeight(heights, size, 2.2);
  normalMap.anisotropy = anisotropy;

  return {
    map: configureColorTexture(albedo, size, anisotropy),
    normalMap,
    roughnessMap: configureLinearTexture(rough, size, anisotropy),
  };
}

/**
 * Soft radial contact-shadow decal texture (alpha gradient).
 */
export function createContactShadowTexture(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1)) * 2 - 1;
      const dy = (y / (size - 1)) * 2 - 1;
      const r = Math.hypot(dx, dy);
      const alpha = Math.max(0, 1 - r);
      const smooth = alpha * alpha * (3 - 2 * alpha);
      const p = (y * size + x) * 4;
      data[p] = 8;
      data[p + 1] = 14;
      data[p + 2] = 10;
      data[p + 3] = Math.round(smooth * 195);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function disposePbrMaps(maps: ProceduralPbrMaps): void {
  maps.map.dispose();
  maps.normalMap.dispose();
  maps.roughnessMap.dispose();
}

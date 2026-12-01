import * as THREE from 'three';
import { periodicFbm2D, SCENE_SEED } from './prng';

export interface PbrTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

export interface SceneTextureLibrary {
  rachis: PbrTextureSet;
  pinna: PbrTextureSet;
  ramenta: PbrTextureSet;
  soil: PbrTextureSet;
  moss: PbrTextureSet;
  sorus: PbrTextureSet;
  contactShadow: THREE.CanvasTexture;
  particleSoft: THREE.CanvasTexture;
  dispose: () => void;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/**
 * Generates seamless periodic albedo (sRGB), normal (linear via central differences),
 * and roughness (linear) DataTextures from height + pigment callbacks.
 */
function buildProceduralPbrSet(
  size: number,
  anisotropy: number,
  sampler: (
    u: number,
    v: number,
  ) => {
    height: number;
    r: number;
    g: number;
    b: number;
    roughness: number;
  },
  normalStrength = 2.6,
): PbrTextureSet {
  const count = size * size;
  const heights = new Float32Array(count);
  const albedoData = new Uint8Array(count * 4);
  const roughData = new Uint8Array(count * 4);
  const normalData = new Uint8Array(count * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const sample = sampler(u, v);
      heights[idx] = sample.height;

      const i4 = idx * 4;
      albedoData[i4] = clampByte(sample.r);
      albedoData[i4 + 1] = clampByte(sample.g);
      albedoData[i4 + 2] = clampByte(sample.b);
      albedoData[i4 + 3] = 255;

      const rByte = clampByte(sample.roughness);
      roughData[i4] = rByte;
      roughData[i4 + 1] = rByte;
      roughData[i4 + 2] = rByte;
      roughData[i4 + 3] = 255;
    }
  }

  // Central finite differences on periodic heightfield -> tangent-space normal map
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      const dx = (hR - hL) * normalStrength;
      const dy = (hU - hD) * normalStrength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const i4 = (y * size + x) * 4;
      normalData[i4] = clampByte(nx * 0.5 + 0.5);
      normalData[i4 + 1] = clampByte(ny * 0.5 + 0.5);
      normalData[i4 + 2] = clampByte(nz * 0.5 + 0.5);
      normalData[i4 + 3] = 255;
    }
  }

  const configureTex = (tex: THREE.DataTexture, isColor: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = anisotropy;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const map = configureTex(new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat), true);
  const normalMap = configureTex(new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat), false);
  const roughnessMap = configureTex(new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat), false);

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

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(8, 12, 7, 0.72)');
  grad.addColorStop(0.45, 'rgba(10, 14, 9, 0.42)');
  grad.addColorStop(0.78, 'rgba(12, 16, 10, 0.12)');
  grad.addColorStop(1.0, 'rgba(12, 16, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(245, 252, 240, 1.0)');
  grad.addColorStop(0.4, 'rgba(230, 245, 224, 0.45)');
  grad.addColorStop(1.0, 'rgba(220, 240, 215, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSceneTextureLibrary(
  anisotropy: number,
  textureResolution: 256 | 512 = 512,
): SceneTextureLibrary {
  const maxAniso = Math.max(1, anisotropy);

  // 1. Rachis & Stipe epidermis: longitudinal vascular ribs, cellular pores, subtle lenticel flecks
  const rachis = buildProceduralPbrSet(
    textureResolution,
    maxAniso,
    (u, v) => {
      // u = circumference, v = longitudinal along rachis
      const fiber = periodicFbm2D(u * 4, v, 8, 4, SCENE_SEED + 11);
      const fineStriation = periodicFbm2D(u * 12, v * 0.5, 16, 3, SCENE_SEED + 23);
      const cellGrain = periodicFbm2D(u * 2, v * 3, 24, 2, SCENE_SEED + 37);
      const rib = Math.sin(u * Math.PI * 2 * 14 + fiber * 1.4) * 0.5 + 0.5;
      const scar = Math.max(0, periodicFbm2D(u, v * 2, 6, 3, SCENE_SEED + 49) - 0.64) * 2.5;

      const height = fiber * 0.42 + fineStriation * 0.3 + rib * 0.16 + cellGrain * 0.12 - scar * 0.25;

      // Albedo without baked lighting: olive-emerald epidermis with darker fibrous striations
      const r = 0.25 + fiber * 0.08 - scar * 0.08 + cellGrain * 0.04;
      const g = 0.41 + fiber * 0.11 - scar * 0.12 + cellGrain * 0.05;
      const b = 0.14 + fiber * 0.04 - scar * 0.03;

      const roughness = 0.48 + fineStriation * 0.22 + scar * 0.22;
      return { height, r, g, b, roughness };
    },
    3.4,
  );

  // 2. Pinna lamina: branching venation + cellular micro-epidermis revealed in Macro
  const pinna = buildProceduralPbrSet(
    textureResolution,
    maxAniso,
    (u, v) => {
      // u = span along pinna blade, v = across pinna blade (0.5 is midrib)
      const distMidrib = Math.abs(v - 0.5) * 2;
      const midrib = Math.exp(-Math.pow(distMidrib * 7.5, 2));
      // Angled secondary veins
      const veinCoord = u * 16 - distMidrib * 5.2;
      const veinWave = Math.abs(Math.sin(veinCoord * Math.PI));
      const secondaryVein = Math.pow(1 - veinWave, 6) * (1 - distMidrib * 0.55);

      const mesophyll = periodicFbm2D(u, v, 12, 4, SCENE_SEED + 101);
      const microCells = periodicFbm2D(u, v, 36, 2, SCENE_SEED + 117);
      const height = midrib * 0.55 + secondaryVein * 0.26 + mesophyll * 0.12 + microCells * 0.07;

      const r = 0.18 + mesophyll * 0.08 + midrib * 0.09 + secondaryVein * 0.05 + microCells * 0.03;
      const g = 0.36 + mesophyll * 0.12 + midrib * 0.06 + secondaryVein * 0.07 + microCells * 0.04;
      const b = 0.11 + mesophyll * 0.04 + microCells * 0.02;

      const roughness = 0.44 + microCells * 0.18 + (1 - midrib) * 0.08;
      return { height, r, g, b, roughness };
    },
    2.8,
  );

  // 3. Ramenta scales: papery chestnut-amber cellular mesh
  const ramenta = buildProceduralPbrSet(
    256,
    maxAniso,
    (u, v) => {
      const cells = periodicFbm2D(u * 2, v * 0.5, 14, 3, SCENE_SEED + 211);
      const vein = Math.exp(-Math.pow((u - 0.5) * 4.5, 2));
      const height = vein * 0.45 + cells * 0.55;
      const r = 0.42 + cells * 0.16 - vein * 0.1;
      const g = 0.24 + cells * 0.1 - vein * 0.08;
      const b = 0.11 + cells * 0.05 - vein * 0.04;
      const roughness = 0.62 + cells * 0.22;
      return { height, r, g, b, roughness };
    },
    2.4,
  );

  // 4. Damp embankment soil (barranco): clay crumbs, humus fibers, mineral flecks
  const soil = buildProceduralPbrSet(
    textureResolution,
    maxAniso,
    (u, v) => {
      const macro = periodicFbm2D(u, v, 6, 4, SCENE_SEED + 307);
      const crumb = periodicFbm2D(u, v, 18, 3, SCENE_SEED + 319);
      const grit = periodicFbm2D(u, v, 40, 2, SCENE_SEED + 331);
      const mineralSpeck = grit > 0.76 ? 1 : 0;
      const height = macro * 0.45 + crumb * 0.38 + grit * 0.17;

      const r = 0.16 + macro * 0.11 + crumb * 0.06 + mineralSpeck * 0.08;
      const g = 0.11 + macro * 0.07 + crumb * 0.04 + mineralSpeck * 0.06;
      const b = 0.08 + macro * 0.04 + crumb * 0.02 + mineralSpeck * 0.05;

      const roughness = 0.78 + crumb * 0.16 - mineralSpeck * 0.15;
      return { height, r, g, b, roughness };
    },
    4.2,
  );

  // 5. Bryophyte moss & weathered stone patches
  const moss = buildProceduralPbrSet(
    256,
    maxAniso,
    (u, v) => {
      const tuft = periodicFbm2D(u, v, 10, 4, SCENE_SEED + 401);
      const micro = periodicFbm2D(u, v, 28, 2, SCENE_SEED + 419);
      const height = tuft * 0.62 + micro * 0.38;
      const r = 0.11 + tuft * 0.09 + micro * 0.04;
      const g = 0.24 + tuft * 0.15 + micro * 0.06;
      const b = 0.07 + tuft * 0.04;
      const roughness = 0.72 + micro * 0.2;
      return { height, r, g, b, roughness };
    },
    3.6,
  );

  // 6. Sori sporangia cluster granular surface
  const sorus = buildProceduralPbrSet(
    256,
    maxAniso,
    (u, v) => {
      const grain = periodicFbm2D(u, v, 16, 3, SCENE_SEED + 503);
      const height = grain;
      const r = 0.44 + grain * 0.18;
      const g = 0.26 + grain * 0.12;
      const b = 0.09 + grain * 0.05;
      const roughness = 0.56 + grain * 0.25;
      return { height, r, g, b, roughness };
    },
    3.8,
  );

  const contactShadow = createContactShadowTexture();
  const particleSoft = createSoftParticleTexture();

  return {
    rachis,
    pinna,
    ramenta,
    soil,
    moss,
    sorus,
    contactShadow,
    particleSoft,
    dispose: () => {
      rachis.dispose();
      pinna.dispose();
      ramenta.dispose();
      soil.dispose();
      moss.dispose();
      sorus.dispose();
      contactShadow.dispose();
      particleSoft.dispose();
    },
  };
}

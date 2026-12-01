import * as THREE from 'three';
import { periodicFbm2D, periodicNoise2D, periodicWorley2D } from './prng';

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Generates seamless periodic PBR maps (albedo, central-difference normal map, roughness map)
 * directly into DataTextures with zero external assets.
 */
function buildPBRTextures(
  size: number,
  normalStrength: number,
  maxAnisotropy: number,
  samplePixel: (
    u: number,
    v: number
  ) => { r: number; g: number; b: number; h: number; rough: number }
): PBRTextureSet {
  const count = size * size;
  const albedo = new Uint8Array(count * 4);
  const roughData = new Uint8Array(count * 4);
  const heights = new Float32Array(count);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = samplePixel(u, v);
      heights[idx] = p.h;

      const o = idx * 4;
      albedo[o] = clampByte(p.r * 255);
      albedo[o + 1] = clampByte(p.g * 255);
      albedo[o + 2] = clampByte(p.b * 255);
      albedo[o + 3] = 255;

      const rv = clampByte(p.rough * 255);
      roughData[o] = rv;
      roughData[o + 1] = rv;
      roughData[o + 2] = rv;
      roughData[o + 3] = 255;
    }
  }

  // Central-difference normal map (periodic wrap for seamless tiling)
  const normalData = new Uint8Array(count * 4);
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

      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const o = (y * size + x) * 4;
      normalData[o] = clampByte((dx * invLen * 0.5 + 0.5) * 255);
      normalData[o + 1] = clampByte((dy * invLen * 0.5 + 0.5) * 255);
      normalData[o + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      normalData[o + 3] = 255;
    }
  }

  const configure = (tex: THREE.DataTexture, isSRGB: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const map = configure(new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat), true);
  const normalMap = configure(
    new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat),
    false
  );
  const roughnessMap = configure(
    new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat),
    false
  );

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

export interface MineralTextureLibrary {
  basalt: PBRTextureSet;
  celadonite: PBRTextureSet;
  agate: PBRTextureSet;
  chalcedony: PBRTextureSet;
  milkyQuartz: PBRTextureSet;
  crystalStriations: PBRTextureSet;
  pedestalSlate: PBRTextureSet;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createMineralTextureLibrary(
  seed: number,
  maxAnisotropy: number,
  highRes: boolean
): MineralTextureLibrary {
  const baseSize = highRes ? 256 : 128;
  const heroSize = highRes ? 512 : 256;

  // 1. Volcanic Basalt with vesicles/pores and subtle mineral dust
  const basalt = buildPBRTextures(heroSize, 5.2, maxAnisotropy, (u, v) => {
    const macro = periodicFbm2D(u, v, 4, seed + 11, 4);
    const micro = periodicFbm2D(u, v, 16, seed + 23, 3);
    const wLarge = periodicWorley2D(u, v, 7, seed + 37);
    const wSmall = periodicWorley2D(u, v, 19, seed + 53);

    // Carve concave volcanic gas pores (vesicles)
    const poreLarge = wLarge < 0.24 ? Math.pow(wLarge / 0.24, 2.2) : 1.0;
    const poreSmall = wSmall < 0.28 ? Math.pow(wSmall / 0.28, 1.8) : 1.0;
    const poreMask = poreLarge * (0.45 + 0.55 * poreSmall);

    const h = (macro * 0.55 + micro * 0.45) * poreMask;
    const cavityDarken = 0.42 + 0.58 * poreMask;
    const celadoniteDust = Math.max(0, periodicNoise2D(u, v, 6, seed + 71) - 0.68) * 0.45;

    const baseVal = (0.11 + macro * 0.08 + micro * 0.04) * cavityDarken;
    return {
      r: baseVal * 0.96 + celadoniteDust * 0.09,
      g: baseVal * 0.99 + celadoniteDust * 0.17,
      b: baseVal * 1.04 + celadoniteDust * 0.13,
      h,
      rough: 0.84 + (1.0 - poreMask) * 0.14 + micro * 0.05,
    };
  });

  // 2. Celadonite earthy green mineral film
  const celadonite = buildPBRTextures(baseSize, 3.0, maxAnisotropy, (u, v) => {
    const f1 = periodicFbm2D(u, v, 6, seed + 101, 4);
    const f2 = periodicFbm2D(u, v, 20, seed + 113, 3);
    const h = f1 * 0.65 + f2 * 0.35;
    return {
      r: 0.16 + f1 * 0.13 + f2 * 0.05,
      g: 0.27 + f1 * 0.18 + f2 * 0.06,
      b: 0.22 + f1 * 0.14 + f2 * 0.05,
      h,
      rough: 0.78 + f2 * 0.16,
    };
  });

  // 3. Concentric Agate Bands (u maps across layer thickness, v wraps around rim)
  const agate = buildPBRTextures(heroSize, 1.4, maxAnisotropy, (u, v) => {
    const warp = periodicFbm2D(u, v, 4, seed + 211, 3) * 0.14;
    const fineWarp = periodicFbm2D(u, v, 12, seed + 227, 2) * 0.035;
    const bandCoord = (u + warp + fineWarp) * Math.PI * 2;

    const b1 = Math.sin(bandCoord * 6.0) * 0.5 + 0.5;
    const b2 = Math.sin(bandCoord * 15.0 + 1.2) * 0.5 + 0.5;
    const b3 = Math.sin(bandCoord * 3.0 - 0.6) * 0.5 + 0.5;
    const sharpBand = Math.pow(b2, 2.5);
    const tone = b1 * 0.5 + sharpBand * 0.28 + b3 * 0.22;

    // Subtle warm amber & slate-blue natural agate striping
    const amber = Math.pow(Math.max(0, Math.sin(bandCoord * 2.0 + 0.4)), 4.0) * 0.24;
    const r = 0.28 + tone * 0.48 + amber * 0.55;
    const g = 0.30 + tone * 0.49 + amber * 0.32;
    const b = 0.35 + tone * 0.51 - amber * 0.12;

    return {
      r,
      g,
      b,
      h: tone * 0.55 + fineWarp * 4.0,
      rough: 0.24 + (1.0 - tone) * 0.18,
    };
  });

  // 4. Translucent Botryoidal Chalcedony
  const chalcedony = buildPBRTextures(baseSize, 2.2, maxAnisotropy, (u, v) => {
    const worley = periodicWorley2D(u, v, 9, seed + 307);
    const dome = Math.sqrt(Math.max(0, 1.0 - Math.min(1, worley * 1.15) ** 2));
    const micro = periodicFbm2D(u, v, 14, seed + 319, 3);
    const h = dome * 0.78 + micro * 0.22;
    return {
      r: 0.62 + dome * 0.16 + micro * 0.06,
      g: 0.66 + dome * 0.17 + micro * 0.06,
      b: 0.74 + dome * 0.16 + micro * 0.05,
      h,
      rough: 0.22 + (1.0 - dome) * 0.16,
    };
  });

  // 5. Milky Quartz crystalline palisade base
  const milkyQuartz = buildPBRTextures(baseSize, 2.8, maxAnisotropy, (u, v) => {
    const grain = periodicWorley2D(u, v, 14, seed + 409);
    const fbm = periodicFbm2D(u, v, 10, seed + 421, 3);
    const facet = 0.5 + 0.5 * Math.cos(grain * Math.PI * 2.5);
    const h = facet * 0.6 + fbm * 0.4;
    return {
      r: 0.80 + fbm * 0.12,
      g: 0.81 + fbm * 0.12,
      b: 0.87 + fbm * 0.11,
      h,
      rough: 0.34 + (1.0 - facet) * 0.22,
    };
  });

  // 6. Amethyst crystal horizontal growth striations + micro-fractures (normal + roughness)
  const crystalStriations = buildPBRTextures(heroSize, 2.35, maxAnisotropy, (u, v) => {
    // Quartz crystals display sharp horizontal striations perpendicular to the c-axis (along v)
    const warp = periodicFbm2D(u, v, 4, seed + 503, 2) * 0.012;
    const sv = v + warp;
    const s1 = Math.sin(sv * Math.PI * 2 * 28.0);
    const s2 = Math.sin(sv * Math.PI * 2 * 64.0 + 1.3);
    const s3 = Math.sin(sv * Math.PI * 2 * 112.0 + 0.7);
    const stepWave = (s1 * 0.45 + s2 * 0.35 + s3 * 0.2) * 0.5 + 0.5;

    // Subtle oblique microfracture hairlines
    const diag = Math.abs(Math.sin((u * 3.0 + v * 5.0 + periodicFbm2D(u, v, 6, seed + 521, 2) * 0.4) * Math.PI));
    const fracture = diag < 0.05 ? (1.0 - diag / 0.05) * 0.45 : 0.0;

    // Taper striations near termination (v > 0.72 has smoother rhombohedral faces)
    const prismWeight = v < 0.72 ? 1.0 : Math.max(0.18, 1.0 - (v - 0.72) / 0.28);
    const h = stepWave * prismWeight * 0.82 - fracture * 0.4;

    return {
      r: 0.92 - fracture * 0.18,
      g: 0.90 - fracture * 0.16,
      b: 0.96 - fracture * 0.10,
      h,
      rough: 0.06 + (1.0 - prismWeight) * 0.02 + stepWave * 0.06 * prismWeight + fracture * 0.28,
    };
  });

  // 7. Honed dark slate / natural stone pedestal
  const pedestalSlate = buildPBRTextures(baseSize, 1.6, maxAnisotropy, (u, v) => {
    const strata = periodicFbm2D(u * 0.5, v * 2.0, 4, seed + 613, 4);
    const fine = periodicFbm2D(u, v, 16, seed + 631, 3);
    const vein = Math.pow(Math.max(0, 1.0 - Math.abs(periodicFbm2D(u, v, 3, seed + 647, 3) - 0.5) * 14.0), 2.0);
    const base = 0.075 + strata * 0.045 + fine * 0.02 + vein * 0.035;
    return {
      r: base * 0.98,
      g: base * 1.0,
      b: base * 1.05,
      h: strata * 0.65 + fine * 0.35 - vein * 0.25,
      rough: 0.52 + fine * 0.24 - vein * 0.1,
    };
  });

  // 8. Radial contact shadow decal texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const ctx = shadowCanvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.NoColorSpace;
  contactShadow.needsUpdate = true;

  return {
    basalt,
    celadonite,
    agate,
    chalcedony,
    milkyQuartz,
    crystalStriations,
    pedestalSlate,
    contactShadow,
    dispose: () => {
      basalt.dispose();
      celadonite.dispose();
      agate.dispose();
      chalcedony.dispose();
      milkyQuartz.dispose();
      crystalStriations.dispose();
      pedestalSlate.dispose();
      contactShadow.dispose();
    },
  };
}

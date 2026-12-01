import * as THREE from 'three';
import { SCENE_SEED } from '../types/botany';
import { clamp01, periodicFbm2D } from './prng';

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

export interface SceneTextureLibrary {
  wood: PBRTextureSet;
  soil: PBRTextureSet;
  testa: PBRTextureSet;
  leaf: PBRTextureSet;
  root: PBRTextureSet;
  brass: PBRTextureSet;
  ruler: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates an albedo + tangent-space normal (via central differences) + linear roughness map
 * from a deterministic periodic height & pigment evaluator.
 */
function buildProceduralPBR(
  size: number,
  maxAnisotropy: number,
  normalStrength: number,
  repeatX: number,
  repeatY: number,
  evaluator: (
    u: number,
    v: number,
  ) => { r: number; g: number; b: number; height: number; roughness: number },
): PBRTextureSet {
  const albedoData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const res = evaluator(u, v);

      heights[idx] = res.height;

      const p = idx * 4;
      albedoData[p] = Math.round(clamp01(res.r) * 255);
      albedoData[p + 1] = Math.round(clamp01(res.g) * 255);
      albedoData[p + 2] = Math.round(clamp01(res.b) * 255);
      albedoData[p + 3] = 255;

      const rv = Math.round(clamp01(res.roughness) * 255);
      roughData[p] = rv;
      roughData[p + 1] = rv;
      roughData[p + 2] = rv;
      roughData[p + 3] = 255;
    }
  }

  // Central-difference normal map (periodic wrap)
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
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const p = (y * size + x) * 4;
      normalData[p] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[p + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[p + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[p + 3] = 255;
    }
  }

  const configure = (tex: THREE.DataTexture, isSRGB: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const map = configure(new THREE.DataTexture(albedoData, size, size), true);
  const normalMap = configure(new THREE.DataTexture(normalData, size, size), false);
  const roughnessMap = configure(new THREE.DataTexture(roughData, size, size), false);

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

function buildRulerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle translucent engraved brass/ivory markings
  ctx.strokeStyle = 'rgba(232, 224, 202, 0.85)';
  ctx.fillStyle = 'rgba(232, 224, 202, 0.9)';
  ctx.font = '600 22px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const topPad = 60;
  const bottomPad = 60;
  const usable = canvas.height - topPad - bottomPad; // represents 12 cm (120 mm)
  const totalMm = 120;

  for (let mm = 0; mm <= totalMm; mm++) {
    const y = topPad + (mm / totalMm) * usable;
    const isCm = mm % 10 === 0;
    const isHalfCm = mm % 5 === 0 && !isCm;

    ctx.lineWidth = isCm ? 3.5 : isHalfCm ? 2.2 : 1.3;
    const len = isCm ? 56 : isHalfCm ? 38 : 22;

    ctx.beginPath();
    ctx.moveTo(canvas.width - 12, y);
    ctx.lineTo(canvas.width - 12 - len, y);
    ctx.stroke();

    if (isCm) {
      const cmLabel = `${mm / 10}`;
      ctx.fillText(cmLabel, canvas.width - 78, y);
    }
  }

  ctx.font = '600 18px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('cm (aprox.)', canvas.width * 0.45, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0.0, 'rgba(8, 7, 5, 0.72)');
  grad.addColorStop(0.45, 'rgba(10, 9, 6, 0.36)');
  grad.addColorStop(0.78, 'rgba(12, 10, 7, 0.10)');
  grad.addColorStop(1.0, 'rgba(12, 10, 7, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSceneTextures(
  size: number,
  maxAnisotropy: number,
): SceneTextureLibrary {
  const texSize = Math.max(256, Math.min(1024, size));

  // 1. Oiled Laboratory Oak Bench
  const wood = buildProceduralPBR(texSize, maxAnisotropy, 3.2, 2, 2, (u, v) => {
    const warp = periodicFbm2D(u, v, 4, 3, SCENE_SEED + 11) * 0.18;
    const grain = Math.sin((u * 14 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
    const fineFiber = periodicFbm2D(u * 4, v, 16, 3, SCENE_SEED + 29);
    const pore = periodicFbm2D(u * 2, v * 0.5, 32, 2, SCENE_SEED + 43);
    const plankSeam = Math.abs(((u * 4) % 1) - 0.5) > 0.492 ? 0.0 : 1.0;

    const tone = (0.36 + grain * 0.28 + fineFiber * 0.16) * (0.45 + 0.55 * plankSeam);
    return {
      r: tone * 0.62 + 0.08,
      g: tone * 0.41 + 0.05,
      b: tone * 0.25 + 0.03,
      height: (grain * 0.35 + fineFiber * 0.35 + pore * 0.3) * plankSeam,
      roughness: 0.54 + (1 - grain) * 0.16 + (1 - plankSeam) * 0.25,
    };
  });

  // 2. Humus & Mineral Soil Cross-Section
  const soil = buildProceduralPBR(texSize, maxAnisotropy, 5.5, 2, 2, (u, v) => {
    const macro = periodicFbm2D(u, v, 6, 4, SCENE_SEED + 101);
    const crumb = periodicFbm2D(u, v, 24, 3, SCENE_SEED + 137);
    const speck = periodicFbm2D(u, v, 48, 2, SCENE_SEED + 173);
    const quartz = speck > 0.77 ? 1 : 0;

    const base = 0.13 + macro * 0.18 + crumb * 0.12;
    return {
      r: quartz ? 0.56 : base * 1.15,
      g: quartz ? 0.51 : base * 0.83,
      b: quartz ? 0.43 : base * 0.56,
      height: macro * 0.45 + crumb * 0.4 + speck * 0.15,
      roughness: quartz ? 0.52 : 0.84 + (1 - crumb) * 0.12,
    };
  });

  // 3. Phaseolus vulgaris Testa (Mottled Carioca/Pinto-Tan Bean Coat)
  const testa = buildProceduralPBR(texSize, maxAnisotropy, 2.2, 1, 1, (u, v) => {
    const mottle = periodicFbm2D(u, v, 5, 4, SCENE_SEED + 211);
    const streak = periodicFbm2D(u * 0.6, v * 2.2, 8, 3, SCENE_SEED + 241);
    const microPore = periodicFbm2D(u, v, 36, 2, SCENE_SEED + 277);
    const stripeMask = Math.max(0, Math.min(1, (mottle * 0.6 + streak * 0.4 - 0.46) * 4.5));

    // Cream-beige background with warm chestnut-ochre streaks
    const r = 0.78 * (1 - stripeMask) + 0.42 * stripeMask - microPore * 0.05;
    const g = 0.63 * (1 - stripeMask) + 0.22 * stripeMask - microPore * 0.04;
    const b = 0.45 * (1 - stripeMask) + 0.14 * stripeMask - microPore * 0.03;

    return {
      r,
      g,
      b,
      height: 0.65 + microPore * 0.25 + streak * 0.1,
      roughness: 0.42 + microPore * 0.16,
    };
  });

  // 4. Leaf & Cotyledon Venation + Epidermal Cells
  const leaf = buildProceduralPBR(texSize, maxAnisotropy, 2.8, 1, 1, (u, v) => {
    // Midrib along u = 0.5
    const distMid = Math.abs(u - 0.5);
    const midrib = Math.exp(-distMid * 52) * (1 - v * 0.35);

    // Arcuate secondary veins branching out from center
    const veinCoord = (v * 7.5 - distMid * 4.2) * Math.PI * 2;
    const secWave = Math.pow(Math.max(0, Math.cos(veinCoord)), 14);
    const secVein = secWave * Math.exp(-distMid * 2.4) * (1 - Math.exp(-distMid * 26));

    // Micro-reticulation & epidermal cells
    const retic = periodicFbm2D(u, v, 28, 3, SCENE_SEED + 313);
    const cellBump = periodicFbm2D(u, v, 56, 2, SCENE_SEED + 349);

    const veinVal = Math.min(1, midrib + secVein * 0.72);
    const r = 0.16 + veinVal * 0.18 + retic * 0.04;
    const g = 0.39 + veinVal * 0.16 + retic * 0.07;
    const b = 0.13 + veinVal * 0.07 + retic * 0.03;

    return {
      r,
      g,
      b,
      height: 0.35 + veinVal * 0.48 + cellBump * 0.17,
      roughness: 0.48 - veinVal * 0.08 + cellBump * 0.14,
    };
  });

  // 5. Root & Hypocotyl Epidermis (longitudinal striations)
  const root = buildProceduralPBR(texSize, maxAnisotropy, 2.4, 2, 4, (u, v) => {
    const striation = periodicFbm2D(u * 3.5, v * 0.4, 16, 3, SCENE_SEED + 401);
    const microCell = periodicFbm2D(u, v, 32, 2, SCENE_SEED + 433);
    const tone = 0.76 + striation * 0.14 + microCell * 0.08;
    return {
      r: tone * 0.96,
      g: tone * 0.92,
      b: tone * 0.78,
      height: striation * 0.65 + microCell * 0.35,
      roughness: 0.36 + microCell * 0.18,
    };
  });

  // 6. Brushed Laboratory Brass
  const brass = buildProceduralPBR(256, maxAnisotropy, 1.5, 2, 2, (u, v) => {
    const brush = periodicFbm2D(u * 0.25, v * 6.0, 24, 3, SCENE_SEED + 509);
    const patina = periodicFbm2D(u, v, 6, 3, SCENE_SEED + 541);
    return {
      r: 0.74 - patina * 0.12 + brush * 0.06,
      g: 0.58 - patina * 0.11 + brush * 0.05,
      b: 0.29 - patina * 0.07 + brush * 0.03,
      height: brush * 0.7 + patina * 0.3,
      roughness: 0.24 + brush * 0.14 + patina * 0.16,
    };
  });

  const ruler = buildRulerTexture(maxAnisotropy);
  const contactShadow = buildContactShadowTexture();

  return {
    wood,
    soil,
    testa,
    leaf,
    root,
    brass,
    ruler,
    contactShadow,
    dispose: () => {
      wood.dispose();
      soil.dispose();
      testa.dispose();
      leaf.dispose();
      root.dispose();
      brass.dispose();
      ruler.dispose();
      contactShadow.dispose();
    },
  };
}

import * as THREE from 'three';
import { clamp01, fbm2Periodic, smoothstep, worley2Periodic } from './noise';

export interface PbrTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

export interface PassionFruitTextureBundle {
  exocarp: PbrTextureSet;
  mesocarp: PbrTextureSet;
  endocarp: PbrTextureSet;
  seed: PbrTextureSet;
  woodBoard: PbrTextureSet;
  benchtop: PbrTextureSet;
  scaleRulerMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;

      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hD = height[ym * size + x];
      const hU = height[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  return data;
}

function createDataTex(
  data: Uint8Array,
  size: number,
  srgb: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function generateExocarpPbr(size: number, anisotropy: number): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      // Broad ripeness color variation: golden ochre + warm sun-amber + faint green-olive undertone
      const macroMottle = fbm2Periodic(u, v, 4, 4, 4, 101);
      const blushPatch = fbm2Periodic(u + 0.31, v + 0.17, 3, 3, 3, 211);
      const wrinkle = fbm2Periodic(u, v, 8, 8, 3, 307);

      // Porous skin dimples & lenticels (fine cellular pores)
      const poresCoarse = worley2Periodic(u, v, 28, 28, 409);
      const poresFine = worley2Periodic(u, v, 72, 72, 521);
      const lenticelCell = worley2Periodic(u, v, 18, 18, 613);

      const coarsePit = smoothstep(0.0, 0.34, poresCoarse.f1);
      const finePit = smoothstep(0.0, 0.42, poresFine.f1);

      // Russet maturity specks & subtle brown blemishes (authentic Passiflora flavicarpa)
      const spotMask =
        smoothstep(0.26, 0.05, lenticelCell.f1) *
        smoothstep(0.56, 0.85, lenticelCell.cellId);
      const sunSpot = smoothstep(0.64, 0.84, blushPatch) * smoothstep(0.42, 0.72, macroMottle);
      const oliveUndertone = smoothstep(0.62, 0.86, 1.0 - macroMottle) * 0.38;

      // Base yellow passion fruit albedo (calibrated sRGB)
      let r = 224 + (macroMottle - 0.5) * 32;
      let g = 166 + (macroMottle - 0.5) * 30 - sunSpot * 24;
      let b = 26 + (macroMottle - 0.5) * 18;

      // Blend faint olive-yellow unripe shoulder tint
      r = r * (1 - oliveUndertone) + 178 * oliveUndertone;
      g = g * (1 - oliveUndertone) + 168 * oliveUndertone;
      b = b * (1 - oliveUndertone) + 48 * oliveUndertone;

      // Warm golden-amber blush
      r = r * (1 - sunSpot * 0.45) + 212 * (sunSpot * 0.45);
      g = g * (1 - sunSpot * 0.45) + 124 * (sunSpot * 0.45);
      b = b * (1 - sunSpot * 0.45) + 18 * (sunSpot * 0.45);

      // Dark russet lenticel speckles
      r = r * (1 - spotMask * 0.72) + 104 * (spotMask * 0.72);
      g = g * (1 - spotMask * 0.72) + 64 * (spotMask * 0.72);
      b = b * (1 - spotMask * 0.72) + 24 * (spotMask * 0.72);

      // Subtle micro-pore occlusion darkening
      const poreAO = 0.90 + 0.06 * coarsePit + 0.04 * finePit;
      albedo[p4] = Math.round(clamp01((r * poreAO) / 255) * 255);
      albedo[p4 + 1] = Math.round(clamp01((g * poreAO) / 255) * 255);
      albedo[p4 + 2] = Math.round(clamp01((b * poreAO) / 255) * 255);
      albedo[p4 + 3] = 255;

      // Height: gentle ripeness dimpling + micro-pores
      height[idx] =
        0.5 +
        (wrinkle - 0.5) * 0.34 -
        (1 - coarsePit) * 0.24 -
        (1 - finePit) * 0.12 -
        spotMask * 0.14;

      // Natural waxy-matte roughness (0.48–0.76), rougher inside spots/pores
      const rg = clamp01(0.50 + (1 - coarsePit) * 0.16 + spotMask * 0.22 + (wrinkle - 0.5) * 0.08);
      const rgByte = Math.round(rg * 255);
      rough[p4] = rgByte;
      rough[p4 + 1] = rgByte;
      rough[p4 + 2] = rgByte;
      rough[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 3.8);
  return {
    map: createDataTex(albedo, size, true, anisotropy),
    normalMap: createDataTex(normalData, size, false, anisotropy),
    roughnessMap: createDataTex(rough, size, false, anisotropy),
  };
}

function generateMesocarpPbr(size: number, anisotropy: number): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      // Spongy white albedo pith with cellular air pockets & radial fibrous veins
      const sponge = fbm2Periodic(u, v, 12, 12, 4, 701);
      const fibers = fbm2Periodic(u, v, 24, 6, 3, 757);
      const cell = worley2Periodic(u, v, 44, 44, 809);
      const cellCavity = smoothstep(0.08, 0.45, cell.f1);

      // Creamy warm white (never sterile #ffffff)
      const shade = 0.86 + sponge * 0.1 + cellCavity * 0.05;
      const r = clamp01((242 * shade + (fibers - 0.5) * 10) / 255);
      const g = clamp01((233 * shade + (fibers - 0.5) * 10) / 255);
      const b = clamp01((212 * shade + (fibers - 0.5) * 12) / 255);

      albedo[p4] = Math.round(r * 255);
      albedo[p4 + 1] = Math.round(g * 255);
      albedo[p4 + 2] = Math.round(b * 255);
      albedo[p4 + 3] = 255;

      height[idx] = 0.5 + (sponge - 0.5) * 0.35 + (fibers - 0.5) * 0.22 - (1 - cellCavity) * 0.25;

      // Spongy matte roughness: 0.82–0.96
      const rgByte = Math.round(clamp01(0.84 + (1 - cellCavity) * 0.1 + (sponge - 0.5) * 0.06) * 255);
      rough[p4] = rgByte;
      rough[p4 + 1] = rgByte;
      rough[p4 + 2] = rgByte;
      rough[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 4.2);
  return {
    map: createDataTex(albedo, size, true, anisotropy, 2, 2),
    normalMap: createDataTex(normalData, size, false, anisotropy, 2, 2),
    roughnessMap: createDataTex(rough, size, false, anisotropy, 2, 2),
  };
}

function generateEndocarpPbr(size: number, anisotropy: number): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      // Silky damp inner cavity membrane with subtle vascular striations and golden juice staining
      const vein = fbm2Periodic(u, v, 10, 22, 4, 907);
      const stain = fbm2Periodic(u + 0.15, v + 0.4, 5, 5, 3, 941);
      const wetness = smoothstep(0.35, 0.72, stain);

      const r = clamp01((238 - wetness * 10 + (vein - 0.5) * 14) / 255);
      const g = clamp01((218 - wetness * 32 + (vein - 0.5) * 16) / 255);
      const b = clamp01((176 - wetness * 72 + (vein - 0.5) * 16) / 255);

      albedo[p4] = Math.round(r * 255);
      albedo[p4 + 1] = Math.round(g * 255);
      albedo[p4 + 2] = Math.round(b * 255);
      albedo[p4 + 3] = 255;

      height[idx] = 0.5 + (vein - 0.5) * 0.35;

      // Damp silky sheen: 0.24 where juice-stained, 0.56 where drier
      const rgByte = Math.round(clamp01(0.56 - wetness * 0.30 + (vein - 0.5) * 0.08) * 255);
      rough[p4] = rgByte;
      rough[p4 + 1] = rgByte;
      rough[p4 + 2] = rgByte;
      rough[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 2.4);
  return {
    map: createDataTex(albedo, size, true, anisotropy),
    normalMap: createDataTex(normalData, size, false, anisotropy),
    roughnessMap: createDataTex(rough, size, false, anisotropy),
  };
}

function generateSeedPbr(size: number, anisotropy: number): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      // Authentic foveolate (pitted honeycomb-like dimples) Passiflora seed testa
      const foveola = worley2Periodic(u, v, 14, 18, 1103);
      const micro = fbm2Periodic(u, v, 24, 24, 3, 1151);

      // Sharp ridges between concave dimples
      const ridge = smoothstep(0.18, 0.52, foveola.f1);
      const pitDepth = 1.0 - ridge;

      // Deep espresso-brown / obsidian mahogany with slightly warmer brown ridges
      const r = clamp01((22 + ridge * 26 + (micro - 0.5) * 8) / 255);
      const g = clamp01((13 + ridge * 16 + (micro - 0.5) * 6) / 255);
      const b = clamp01((9 + ridge * 10 + (micro - 0.5) * 4) / 255);

      albedo[p4] = Math.round(r * 255);
      albedo[p4 + 1] = Math.round(g * 255);
      albedo[p4 + 2] = Math.round(b * 255);
      albedo[p4 + 3] = 255;

      height[idx] = 0.5 + ridge * 0.42 - pitDepth * 0.25 + (micro - 0.5) * 0.08;

      // Wet coated seed: glossy in liquid-filled dimples & wet ridges (0.14–0.32)
      const rgByte = Math.round(clamp01(0.16 + ridge * 0.12 + (micro - 0.5) * 0.05) * 255);
      rough[p4] = rgByte;
      rough[p4 + 1] = rgByte;
      rough[p4 + 2] = rgByte;
      rough[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 6.2);
  return {
    map: createDataTex(albedo, size, true, anisotropy),
    normalMap: createDataTex(normalData, size, false, anisotropy),
    roughnessMap: createDataTex(rough, size, false, anisotropy),
  };
}

function generateLightWoodBoardPbr(size: number, anisotropy: number): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      // Pale European ash / white oak longitudinal grain with gentle cathedral warping
      const warp = fbm2Periodic(u, v, 2, 4, 4, 1301) * 0.26;
      const fineWarp = fbm2Periodic(u, v, 6, 18, 3, 1361) * 0.05;
      const ringCoord = (v * 9.5 + warp * 5.2 + fineWarp * 2.0) * Math.PI * 2;
      const ringWave = 0.5 + 0.5 * Math.sin(ringCoord);
      const earlyLate = Math.pow(ringWave, 1.85);

      // Fine longitudinal wood vessels / pores
      const poreNoise = fbm2Periodic(u, v, 8, 96, 3, 1423);
      const vessels = smoothstep(0.68, 0.86, poreNoise);

      // Delicate medullary rays perpendicular to grain (hallmark of white oak)
      const rayMask = smoothstep(0.68, 0.86, fbm2Periodic(u, v, 28, 6, 2, 1487));

      // Subtle knife / laboratory wear micro-lines
      const wear = fbm2Periodic(u + 0.4, v + 0.2, 4, 4, 3, 1523);

      // Pale light wood palette (#e1d1b5 earlywood to #c2a782 latewood)
      let r = 225 - earlyLate * 28 - vessels * 26 + rayMask * 10 + (wear - 0.5) * 10;
      let g = 207 - earlyLate * 33 - vessels * 28 + rayMask * 9 + (wear - 0.5) * 9;
      let b = 176 - earlyLate * 38 - vessels * 28 + rayMask * 7 + (wear - 0.5) * 8;

      albedo[p4] = Math.round(clamp01(r / 255) * 255);
      albedo[p4 + 1] = Math.round(clamp01(g / 255) * 255);
      albedo[p4 + 2] = Math.round(clamp01(b / 255) * 255);
      albedo[p4 + 3] = 255;

      height[idx] = 0.5 + earlyLate * 0.14 - vessels * 0.34 + rayMask * 0.05;

      // Matte-satin food-safe mineral oiled wood (0.58–0.84)
      const rgByte = Math.round(
        clamp01(0.62 + earlyLate * 0.08 + vessels * 0.18 - rayMask * 0.05) * 255,
      );
      rough[p4] = rgByte;
      rough[p4 + 1] = rgByte;
      rough[p4 + 2] = rgByte;
      rough[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 2.8);
  return {
    map: createDataTex(albedo, size, true, anisotropy),
    normalMap: createDataTex(normalData, size, false, anisotropy),
    roughnessMap: createDataTex(rough, size, false, anisotropy),
  };
}

function generateBenchtopPbr(size: number, anisotropy: number): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      // Honed warm mineral / laboratory stone slab
      const cloud = fbm2Periodic(u, v, 4, 4, 4, 1607);
      const grain = fbm2Periodic(u, v, 32, 32, 3, 1663);
      const speck = worley2Periodic(u, v, 48, 48, 1721);
      const mineralFleck = smoothstep(0.24, 0.06, speck.f1) * smoothstep(0.62, 0.9, speck.cellId);

      const base = 188 + (cloud - 0.5) * 20 + (grain - 0.5) * 10 - mineralFleck * 24;
      albedo[p4] = Math.round(clamp01((base + 3) / 255) * 255);
      albedo[p4 + 1] = Math.round(clamp01((base + 1) / 255) * 255);
      albedo[p4 + 2] = Math.round(clamp01((base - 5) / 255) * 255);
      albedo[p4 + 3] = 255;

      height[idx] = 0.5 + (cloud - 0.5) * 0.16 + (grain - 0.5) * 0.14 - mineralFleck * 0.12;

      const rgByte = Math.round(clamp01(0.80 + (cloud - 0.5) * 0.08 + mineralFleck * 0.08) * 255);
      rough[p4] = rgByte;
      rough[p4 + 1] = rgByte;
      rough[p4 + 2] = rgByte;
      rough[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 1.5);
  return {
    map: createDataTex(albedo, size, true, anisotropy, 5, 5),
    normalMap: createDataTex(normalData, size, false, anisotropy, 5, 5),
    roughnessMap: createDataTex(rough, size, false, anisotropy, 5, 5),
  };
}

function createScaleRulerTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // Brushed satin stainless steel plate
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#d8d4cc');
  grad.addColorStop(0.5, '#c8c3ba');
  grad.addColorStop(1, '#b9b4aa');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal brushed streaks
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 90; i++) {
    const y = (i * 19) % canvas.height;
    ctx.fillRect(0, y, canvas.width, 1);
  }

  // Engraved laboratory millimeter graduations (0 to 15 cm)
  const padX = 52;
  const usableW = canvas.width - padX * 2;
  const totalMm = 150;
  ctx.strokeStyle = '#25211c';
  ctx.fillStyle = '#25211c';

  for (let mm = 0; mm <= totalMm; mm++) {
    const x = padX + (mm / totalMm) * usableW;
    const isCm = mm % 10 === 0;
    const isHalfCm = mm % 5 === 0 && !isCm;
    const tickH = isCm ? 46 : isHalfCm ? 32 : 20;

    ctx.lineWidth = isCm ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tickH);
    ctx.stroke();

    if (isCm) {
      ctx.font = '500 22px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(mm / 10), x, 72);
    }
  }

  ctx.font = '500 18px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3a342d';
  ctx.fillText('PASSIFLORA EDULIS  ·  ESCALA MÉTRICA (cm / mm)', padX, 148);

  ctx.font = '400 16px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('LAB. BOTÂNICO 1:1', canvas.width - padX, 148);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0, 'rgba(18, 13, 8, 0.92)');
  grad.addColorStop(0.32, 'rgba(20, 14, 9, 0.58)');
  grad.addColorStop(0.65, 'rgba(22, 16, 10, 0.18)');
  grad.addColorStop(1, 'rgba(22, 16, 10, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPassionFruitTextures(
  renderer: THREE.WebGLRenderer,
  highDetail: boolean,
): PassionFruitTextureBundle {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const heroSize = highDetail ? 512 : 256;
  const secondarySize = highDetail ? 512 : 256;

  const exocarp = generateExocarpPbr(heroSize, maxAniso);
  const mesocarp = generateMesocarpPbr(secondarySize, maxAniso);
  const endocarp = generateEndocarpPbr(secondarySize, maxAniso);
  const seed = generateSeedPbr(256, maxAniso);
  const woodBoard = generateLightWoodBoardPbr(heroSize, maxAniso);
  const benchtop = generateBenchtopPbr(256, maxAniso);
  const scaleRulerMap = createScaleRulerTexture(maxAniso);
  const contactShadowMap = createContactShadowTexture();

  const disposeSet = (set: PbrTextureSet) => {
    set.map.dispose();
    set.normalMap.dispose();
    set.roughnessMap.dispose();
  };

  return {
    exocarp,
    mesocarp,
    endocarp,
    seed,
    woodBoard,
    benchtop,
    scaleRulerMap,
    contactShadowMap,
    dispose: () => {
      disposeSet(exocarp);
      disposeSet(mesocarp);
      disposeSet(endocarp);
      disposeSet(seed);
      disposeSet(woodBoard);
      disposeSet(benchtop);
      scaleRulerMap.dispose();
      contactShadowMap.dispose();
    },
  };
}

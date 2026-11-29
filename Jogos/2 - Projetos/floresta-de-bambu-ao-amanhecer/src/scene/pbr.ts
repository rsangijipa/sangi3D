import * as THREE from 'three';
import { periodicFbm2D, periodicNoise2D } from './noise';

export interface PbrTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

export interface BambooTextureLibrary {
  culm: PbrTextureSet;
  ground: PbrTextureSet;
  stone: PbrTextureSet;
  wood: PbrTextureSet;
  twine: PbrTextureSet;
  waterNormal: THREE.DataTexture;
  leafMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  mistTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number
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
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createDataTex(
  data: Uint8Array,
  size: number,
  isSrgb: boolean,
  anisotropy: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function generateBambooCulmSet(size: number, anisotropy: number): PbrTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // 4 nodal bands per UV tile vertically
    const nodePhase = (v * 4) % 1;
    const distNode = Math.min(nodePhase, 1 - nodePhase);
    const nodeRidge = Math.exp(-Math.pow(distNode / 0.032, 2));
    const nodeLip = Math.exp(-Math.pow((distNode - 0.036) / 0.018, 2));
    const waxyCollar = Math.exp(-Math.pow((nodePhase - 0.065) / 0.045, 2));

    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Vertical fine bamboo fibers
      const fibers = periodicFbm2D(u, v, 48, 6, 3, 101);
      const fineStreak = periodicNoise2D(u * 128, v * 8, 128, 8, 202);
      const mottle = periodicFbm2D(u, v, 6, 6, 3, 303);

      const h = 0.45 + fibers * 0.16 + fineStreak * 0.08 + nodeRidge * 0.34 - nodeLip * 0.12;
      height[y * size + x] = h;

      // Natural phyllostachys bamboo jade-olive green with golden fiber warmth & pale nodal collar
      let r = 82 + mottle * 34 + fibers * 18 - nodeLip * 34;
      let g = 114 + mottle * 42 + fibers * 22 - nodeLip * 42;
      let b = 56 + mottle * 18 + fibers * 10 - nodeLip * 24;

      // Pale waxy bloom below each node
      r += waxyCollar * 46;
      g += waxyCollar * 52;
      b += waxyCollar * 38;

      // Dark brown-olive nodal crease
      if (distNode < 0.016) {
        r *= 0.62;
        g *= 0.65;
        b *= 0.58;
      }

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colorData[idx + 3] = 255;

      // Smooth waxy culm epidermis (roughness ~0.34–0.56), rougher at nodes
      const rough = Math.max(
        0.26,
        Math.min(0.88, 0.38 + (1 - fibers) * 0.14 + waxyCollar * 0.18 + nodeRidge * 0.25)
      );
      const rv = Math.round(rough * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const map = createDataTex(colorData, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 3.2);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = createDataTex(roughData, size, false, anisotropy);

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

function generateForestGroundSet(size: number, anisotropy: number): PbrTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = periodicFbm2D(u, v, 4, 4, 4, 411);
      const moss = periodicFbm2D(u, v, 8, 8, 4, 523);
      const litterA = periodicNoise2D(u * 42 + v * 14, v * 42 - u * 12, 42, 42, 617);
      const litterB = periodicNoise2D(u * 28 - v * 16, v * 28 + u * 18, 28, 28, 733);
      const grain = periodicNoise2D(u * 96, v * 96, 96, 96, 809);

      const mossMask = Math.max(0, Math.min(1, (moss - 0.44) * 3.1));
      const leafMask = Math.max(0, Math.min(1, (litterA * litterB - 0.34) * 4.5));

      // Damp forest humus base
      let r = 46 + macro * 26 + grain * 12;
      let g = 42 + macro * 24 + grain * 10;
      let b = 31 + macro * 16 + grain * 8;

      // Emerald moss velvet
      r = r * (1 - mossMask) + (44 + grain * 16) * mossMask;
      g = g * (1 - mossMask) + (78 + macro * 28 + grain * 18) * mossMask;
      b = b * (1 - mossMask) + (34 + grain * 10) * mossMask;

      // Fallen dry golden-tan bamboo leaves
      r = r * (1 - leafMask * 0.72) + (128 + grain * 24) * (leafMask * 0.72);
      g = g * (1 - leafMask * 0.72) + (108 + grain * 20) * (leafMask * 0.72);
      b = b * (1 - leafMask * 0.72) + (66 + grain * 14) * (leafMask * 0.72);

      height[y * size + x] = macro * 0.45 + mossMask * 0.25 + leafMask * 0.18 + grain * 0.12;

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colorData[idx + 3] = 255;

      const rough = Math.max(0.55, Math.min(0.96, 0.84 - leafMask * 0.15 + mossMask * 0.09));
      const rv = Math.round(rough * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const map = createDataTex(colorData, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 4.2);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = createDataTex(roughData, size, false, anisotropy);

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

function generateStoneSet(size: number, anisotropy: number): PbrTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const base = periodicFbm2D(u, v, 6, 6, 4, 911);
      const detail = periodicFbm2D(u, v, 24, 24, 3, 1013);
      const crackNoise = Math.abs(periodicFbm2D(u, v, 5, 5, 3, 1109) - 0.5);
      const crack = Math.max(0, 1 - crackNoise * 26);
      const lichen = Math.max(0, (periodicFbm2D(u, v, 9, 9, 3, 1217) - 0.62) * 3.2);

      const h = base * 0.6 + detail * 0.35 - crack * 0.4;
      height[y * size + x] = h;

      let r = 82 + base * 48 + detail * 22 - crack * 44;
      let g = 86 + base * 46 + detail * 22 - crack * 44;
      let b = 82 + base * 42 + detail * 20 - crack * 40;

      // Subtle pale sage lichen
      const lm = Math.min(0.65, lichen);
      r = r * (1 - lm) + 84 * lm;
      g = g * (1 - lm) + 108 * lm;
      b = b * (1 - lm) + 74 * lm;

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colorData[idx + 3] = 255;

      const rough = Math.max(0.45, Math.min(0.95, 0.72 + (1 - detail) * 0.18 + crack * 0.2));
      const rv = Math.round(rough * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const map = createDataTex(colorData, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 4.8);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = createDataTex(roughData, size, false, anisotropy);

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

function generateAgedBambooWoodSet(size: number, anisotropy: number): PbrTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = periodicFbm2D(u, v, 36, 4, 4, 1321);
      const ring = Math.sin((u * 14 + grain * 2.5) * Math.PI * 2) * 0.5 + 0.5;
      const wear = periodicFbm2D(u, v, 6, 6, 3, 1423);

      height[y * size + x] = grain * 0.55 + ring * 0.25 + wear * 0.2;

      // Honeyed cured bamboo timber
      const r = 138 + grain * 42 + ring * 18 - (1 - wear) * 28;
      const g = 108 + grain * 34 + ring * 14 - (1 - wear) * 24;
      const b = 64 + grain * 22 + ring * 8 - (1 - wear) * 18;

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colorData[idx + 3] = 255;

      const rough = Math.max(0.42, Math.min(0.9, 0.64 + (1 - grain) * 0.22));
      const rv = Math.round(rough * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const map = createDataTex(colorData, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 3.5);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = createDataTex(roughData, size, false, anisotropy);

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

function generateTwineSet(size: number, anisotropy: number): PbrTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strand = Math.sin((u * 12 + v * 12) * Math.PI * 2) * 0.5 + 0.5;
      const fuzz = periodicFbm2D(u, v, 32, 32, 2, 1601);
      height[y * size + x] = strand * 0.72 + fuzz * 0.28;

      const r = 64 + strand * 28 + fuzz * 14;
      const g = 54 + strand * 22 + fuzz * 12;
      const b = 38 + strand * 16 + fuzz * 10;

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round(r);
      colorData[idx + 1] = Math.round(g);
      colorData[idx + 2] = Math.round(b);
      colorData[idx + 3] = 255;

      const rv = Math.round((0.86 + (1 - strand) * 0.1) * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const map = createDataTex(colorData, size, true, anisotropy);
  const normalMap = buildNormalFromHeight(height, size, 4.5);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = createDataTex(roughData, size, false, anisotropy);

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

function generateWaterNormal(size: number, anisotropy: number): THREE.DataTexture {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = periodicFbm2D(u, v, 6, 12, 4, 1709);
      const w2 = Math.sin((v * 16 + w1 * 1.4) * Math.PI * 2) * 0.18;
      const w3 = periodicNoise2D(u * 24, v * 36, 24, 36, 1811) * 0.22;
      height[y * size + x] = w1 * 0.6 + w2 + w3;
    }
  }
  const tex = buildNormalFromHeight(height, size, 2.2);
  tex.anisotropy = anisotropy;
  return tex;
}

function generateBambooLeafTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Delicate woody twig stem
  ctx.strokeStyle = '#3f5630';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.quadraticCurveTo(size * 0.49, size * 0.58, size * 0.51, size * 0.16);
  ctx.stroke();

  // Draw tapered lanceolate bamboo leaves fanning gracefully along the twig
  const blades = [
    { x: 0.5, y: 0.84, angle: -0.95, len: 0.34, w: 0.048, tone: '#4f7a38' },
    { x: 0.5, y: 0.80, angle: 0.92, len: 0.35, w: 0.048, tone: '#58853d' },
    { x: 0.5, y: 0.68, angle: -1.12, len: 0.42, w: 0.052, tone: '#477232' },
    { x: 0.5, y: 0.64, angle: 1.08, len: 0.43, w: 0.052, tone: '#629043' },
    { x: 0.5, y: 0.52, angle: -0.78, len: 0.42, w: 0.05, tone: '#5c8c3f' },
    { x: 0.5, y: 0.48, angle: 0.74, len: 0.40, w: 0.049, tone: '#4e7d36' },
    { x: 0.5, y: 0.36, angle: -0.52, len: 0.36, w: 0.046, tone: '#6c9c4a' },
    { x: 0.5, y: 0.33, angle: 0.48, len: 0.35, w: 0.046, tone: '#5d8e40' },
    { x: 0.51, y: 0.20, angle: -0.18, len: 0.28, w: 0.042, tone: '#74a550' },
    { x: 0.51, y: 0.19, angle: 0.20, len: 0.27, w: 0.041, tone: '#669646' },
  ];

  for (const b of blades) {
    ctx.save();
    ctx.translate(b.x * size, b.y * size);
    ctx.rotate(b.angle);

    const len = b.len * size;
    const w = b.w * size;

    const grad = ctx.createLinearGradient(0, 0, 0, -len);
    grad.addColorStop(0, '#365826');
    grad.addColorStop(0.45, b.tone);
    grad.addColorStop(0.88, '#83b259');
    grad.addColorStop(1, '#9cc46a');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-w, -len * 0.22, -w * 0.75, -len * 0.68, 0, -len);
    ctx.bezierCurveTo(w * 0.75, -len * 0.68, w, -len * 0.22, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Central leaf vein
    ctx.strokeStyle = 'rgba(180, 215, 130, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -len * 0.9);
    ctx.stroke();

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function generateContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.04,
    size * 0.5,
    size * 0.5,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(6, 12, 8, 0.76)');
  grad.addColorStop(0.45, 'rgba(8, 15, 10, 0.36)');
  grad.addColorStop(0.78, 'rgba(8, 15, 10, 0.08)');
  grad.addColorStop(1, 'rgba(8, 15, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function generateSoftParticleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    0,
    size * 0.5,
    size * 0.5,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(255, 252, 238, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 245, 215, 0.65)');
  grad.addColorStop(0.7, 'rgba(230, 240, 220, 0.14)');
  grad.addColorStop(1, 'rgba(230, 240, 220, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function generateMistTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const radial = Math.max(0, 1 - dist);
      const smooth = radial * radial * (3 - 2 * radial);
      const cloud = periodicFbm2D(x / size, y / size, 4, 4, 4, 2111);
      const a = Math.max(0, Math.min(1, smooth * (0.45 + cloud * 0.85)));
      const idx = (y * size + x) * 4;
      img.data[idx] = 236;
      img.data[idx + 1] = 244;
      img.data[idx + 2] = 238;
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBambooTextureLibrary(
  anisotropy: number,
  highResHero: boolean
): BambooTextureLibrary {
  const baseSize = highResHero ? 512 : 256;
  const heroSize = highResHero ? 512 : 256;

  const culm = generateBambooCulmSet(heroSize, anisotropy);
  const ground = generateForestGroundSet(baseSize, anisotropy);
  const stone = generateStoneSet(baseSize, anisotropy);
  const wood = generateAgedBambooWoodSet(baseSize, anisotropy);
  const twine = generateTwineSet(256, anisotropy);
  const waterNormal = generateWaterNormal(256, anisotropy);
  const leafMap = generateBambooLeafTexture();
  leafMap.anisotropy = anisotropy;
  const contactShadow = generateContactShadowTexture();
  const softParticle = generateSoftParticleTexture();
  const mistTexture = generateMistTexture();

  return {
    culm,
    ground,
    stone,
    wood,
    twine,
    waterNormal,
    leafMap,
    contactShadow,
    softParticle,
    mistTexture,
    dispose: () => {
      culm.dispose();
      ground.dispose();
      stone.dispose();
      wood.dispose();
      twine.dispose();
      waterNormal.dispose();
      leafMap.dispose();
      contactShadow.dispose();
      softParticle.dispose();
      mistTexture.dispose();
    },
  };
}

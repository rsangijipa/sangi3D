import * as THREE from 'three';

function makePermutation(seed: number): Uint8Array {
  const perm = new Uint8Array(512);
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i++) base[i] = i;
  let a = seed >>> 0;
  for (let i = 255; i > 0; i--) {
    a = (a * 1664525 + 1013904223) >>> 0;
    const j = a % (i + 1);
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  return perm;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Ruído de valor com interpolação suave — base de todas as texturas de placa. */
export class ValueNoise {
  private perm: Uint8Array;

  constructor(seed: number) {
    this.perm = makePermutation(seed);
  }

  at(x: number, y: number): number {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const p = this.perm;
    const aa = p[p[xi] + yi] / 255;
    const ba = p[p[xi + 1] + yi] / 255;
    const ab = p[p[xi] + yi + 1] / 255;
    const bb = p[p[xi + 1] + yi + 1] / 255;
    return lerp(lerp(aa, ba, u), lerp(ab, bb, u), v);
  }

  fbm(x: number, y: number, octaves = 5, lacunarity = 2.03, gain = 0.5): number {
    let amp = 0.5;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.at(x * freq, y * freq);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }
}

export interface PlateTextures {
  color: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
}

/**
 * Superfície da placa: rocha escura de biotopo, com película de água irregular
 * (brilho especular alto), grão fino e manchas de biofilme.
 */
export function createPlateTextures(size = 512, seed = 7): PlateTextures {
  const noise = new ValueNoise(seed);
  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  colorCanvas.width = colorCanvas.height = size;
  roughCanvas.width = roughCanvas.height = size;
  normalCanvas.width = normalCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const nCtx = normalCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const scale = 6.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const u = (x / size) * scale;
      const v = (y / size) * scale;
      const grain = noise.fbm(u * 5.5, v * 5.5, 4);
      const blotch = noise.fbm(u * 1.15 + 11.3, v * 1.15 - 4.7, 4);
      const film = noise.fbm(u * 0.85 - 3.1, v * 0.85 + 8.4, 3);
      const biofilm = Math.max(0, blotch - 0.56) * 2.4;

      // altura para o normal map
      const h = grain * 0.55 + blotch * 0.45;
      height[y * size + x] = h;

      // cor: base grafite-esverdeada, manchas de biofilme e veios de umidade
      let r = 15 + grain * 12 + blotch * 8;
      let g = 19 + grain * 14 + blotch * 12 + biofilm * 10;
      let b = 16 + grain * 11 + blotch * 7;
      const damp = Math.max(0, 0.52 - Math.abs(film - 0.5)) * 1.6;
      r *= 1 - damp * 0.35;
      g *= 1 - damp * 0.28;
      b *= 1 - damp * 0.3;

      cImg.data[i] = Math.min(255, r);
      cImg.data[i + 1] = Math.min(255, g);
      cImg.data[i + 2] = Math.min(255, b);
      cImg.data[i + 3] = 255;

      // rugosidade: filme de água (liso) alternando com pedra seca
      const wet = Math.max(0, 0.55 - Math.abs(film - 0.5)) * 1.9;
      const rough = 0.72 - wet * 0.52 + grain * 0.1;
      const rv = Math.max(0, Math.min(255, rough * 255));
      rImg.data[i] = rv;
      rImg.data[i + 1] = rv;
      rImg.data[i + 2] = rv;
      rImg.data[i + 3] = 255;
    }
  }

  // normal map derivado da altura
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const l = height[y * size + ((x - 1 + size) % size)];
      const r = height[y * size + ((x + 1) % size)];
      const d = height[((y - 1 + size) % size) * size + x];
      const up = height[((y + 1) % size) * size + x];
      const nx = (l - r) * strength;
      const ny = (d - up) * strength;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nImg.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const color = new THREE.CanvasTexture(colorCanvas);
  const roughness = new THREE.CanvasTexture(roughCanvas);
  const normal = new THREE.CanvasTexture(normalCanvas);
  for (const tex of [color, roughness, normal]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.colorSpace = color === roughness ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  }
  color.colorSpace = THREE.SRGBColorSpace;
  normal.colorSpace = THREE.NoColorSpace;
  roughness.colorSpace = THREE.NoColorSpace;
  return { color, roughness, normal };
}

/** Textura radial suave usada nos halos de alimento e nos brilhos de contato. */
export function createRadialTexture(size = 128, inner = '#ffd88a', outer = 'rgba(255,190,90,0)'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.45, 'rgba(255,196,96,0.32)');
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Gradiente de fundo para o ambiente (tampa de estúdio escuro). */
export function createEnvironmentTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, '#20281f');
  gradient.addColorStop(0.45, '#0d120e');
  gradient.addColorStop(1, '#050706');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 128);

  // brilho suave da luminária de bancada, usado como reflexo especular
  const lamp = ctx.createRadialGradient(58, 34, 2, 58, 34, 46);
  lamp.addColorStop(0, 'rgba(255,236,196,0.95)');
  lamp.addColorStop(0.4, 'rgba(180,190,150,0.25)');
  lamp.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, 256, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

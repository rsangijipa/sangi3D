import * as THREE from 'three';
import type { GarmentPattern } from '../types';

/**
 * Periodic value noise (tileable without seams) for procedural PBR textures.
 */
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(ix, iy, period, seed);
  const n10 = hash2(ix + 1, iy, period, seed);
  const n01 = hash2(ix, iy + 1, period, seed);
  const n11 = hash2(ix + 1, iy + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, p, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
}

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

/**
 * Generates seamless Albedo + Normal (central difference from height) + Roughness maps.
 */
function buildPBRTextures(
  size: number,
  anisotropy: number,
  normalStrength: number,
  evalPixel: (
    u: number,
    v: number
  ) => { r: number; g: number; b: number; h: number; rough: number }
): PBRTextureSet {
  const count = size * size;
  const colorData = new Uint8Array(count * 4);
  const roughData = new Uint8Array(count * 4);
  const heightBuf = new Float32Array(count);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = evalPixel(u, v);
      colorData[idx * 4 + 0] = Math.round(clamp01(p.r / 255) * 255);
      colorData[idx * 4 + 1] = Math.round(clamp01(p.g / 255) * 255);
      colorData[idx * 4 + 2] = Math.round(clamp01(p.b / 255) * 255);
      colorData[idx * 4 + 3] = 255;

      const rv = Math.round(clamp01(p.rough) * 255);
      roughData[idx * 4 + 0] = rv;
      roughData[idx * 4 + 1] = rv;
      roughData[idx * 4 + 2] = rv;
      roughData[idx * 4 + 3] = 255;

      heightBuf[idx] = p.h;
    }
  }

  // Central-difference normal map with periodic wrap
  const normalData = new Uint8Array(count * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hl = heightBuf[y * size + xm];
      const hr = heightBuf[y * size + xp];
      const hd = heightBuf[ym * size + x];
      const hu = heightBuf[yp * size + x];

      const dx = (hl - hr) * normalStrength;
      const dy = (hd - hu) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      normalData[idx + 0] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const configure = (tex: THREE.DataTexture, isColor: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const map = configure(new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat), true);
  const normalMap = configure(new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat), false);
  const roughnessMap = configure(new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat), false);

  return { map, normalMap, roughnessMap };
}

export class PBRMaterialLibrary {
  private textures: THREE.Texture[] = [];
  private materials: THREE.Material[] = [];
  private anisotropy: number;
  private texSize: number;

  constructor(anisotropy: number, texSize = 256) {
    this.anisotropy = anisotropy;
    this.texSize = texSize;
  }

  private trackSet(set: PBRTextureSet): PBRTextureSet {
    this.textures.push(set.map, set.normalMap, set.roughnessMap);
    return set;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  createWoodMaterial(baseHex: string, repeatX = 1, repeatY = 1, seed = 11): THREE.MeshStandardMaterial {
    const [br, bg, bb] = hexToRgb(baseHex);
    const set = this.trackSet(
      buildPBRTextures(this.texSize, this.anisotropy, 2.6, (u, v) => {
        const warp = periodicFbm(u, v, 4, 3, seed) * 0.14;
        const ring = Math.sin((u * 14 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
        const fine = periodicFbm(u * 2, v * 0.5, 16, 2, seed + 7);
        const knotDist = Math.hypot((u - 0.35) * 3.2, (v - 0.62) * 1.4);
        const knot = Math.exp(-knotDist * knotDist * 28) * 0.38;
        const grain = ring * 0.65 + fine * 0.35 - knot;
        const shade = 0.78 + grain * 0.34;
        return {
          r: br * shade,
          g: bg * shade * 0.98,
          b: bb * shade * 0.94,
          h: grain * 0.65,
          rough: 0.76 + (1 - grain) * 0.16,
        };
      })
    );
    set.map.repeat.set(repeatX, repeatY);
    set.normalMap.repeat.set(repeatX, repeatY);
    set.roughnessMap.repeat.set(repeatX, repeatY);

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: set.roughnessMap,
        roughness: 0.85,
        metalness: 0.0,
      })
    );
  }

  createWickerMaterial(baseHex: string, seed = 42): THREE.MeshStandardMaterial {
    const [br, bg, bb] = hexToRgb(baseHex);
    const set = this.trackSet(
      buildPBRTextures(this.texSize, this.anisotropy, 4.2, (u, v) => {
        const cols = 16;
        const rows = 20;
        const cx = u * cols;
        const cy = v * rows;
        const ix = Math.floor(cx);
        const iy = Math.floor(cy);
        const fx = cx - ix;
        const fy = cy - iy;

        const parity = (ix + iy) % 2 === 0;
        const horizWeave = Math.sin(fx * Math.PI) * (1 - Math.abs(fy - 0.5) * 1.55);
        const vertWeave = Math.sin(fy * Math.PI) * (1 - Math.abs(fx - 0.5) * 1.55);
        const strand = Math.max(0, parity ? horizWeave : vertWeave);
        const under = Math.max(0, parity ? vertWeave * 0.42 : horizWeave * 0.42);
        const h = Math.max(strand, under);
        const fiberNoise = periodicNoise(u, v, 32, seed) * 0.14;
        const shade = 0.66 + h * 0.42 + fiberNoise;
        return {
          r: br * shade,
          g: bg * shade * 0.97,
          b: bb * shade * 0.91,
          h,
          rough: 0.88 - h * 0.14,
        };
      })
    );
    set.map.repeat.set(3, 2);
    set.normalMap.repeat.set(3, 2);
    set.roughnessMap.repeat.set(3, 2);

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: set.roughnessMap,
        roughness: 0.9,
        metalness: 0.0,
      })
    );
  }

  createLawnMaterial(seed = 88): THREE.MeshStandardMaterial {
    const set = this.trackSet(
      buildPBRTextures(this.texSize, this.anisotropy, 2.0, (u, v) => {
        const broad = periodicFbm(u, v, 6, 3, seed);
        const detail = periodicFbm(u, v, 24, 2, seed + 19);
        const clover = periodicNoise(u, v, 16, seed + 37);
        const lush = broad * 0.65 + detail * 0.35;
        const r = 92 + lush * 48 + (clover > 0.78 ? 16 : 0);
        const g = 132 + lush * 52 + (clover > 0.78 ? 18 : 0);
        const b = 62 + lush * 26;
        return {
          r,
          g,
          b,
          h: detail * 0.7 + broad * 0.3,
          rough: 0.92 - detail * 0.08,
        };
      })
    );
    set.map.repeat.set(16, 16);
    set.normalMap.repeat.set(16, 16);
    set.roughnessMap.repeat.set(16, 16);

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: set.roughnessMap,
        roughness: 0.94,
        metalness: 0.0,
      })
    );
  }

  createStoneMaterial(baseHex = '#cfc2ae', repeat = 2, seed = 105): THREE.MeshStandardMaterial {
    const [br, bg, bb] = hexToRgb(baseHex);
    const set = this.trackSet(
      buildPBRTextures(this.texSize, this.anisotropy, 3.0, (u, v) => {
        const n = periodicFbm(u, v, 8, 4, seed);
        const crack = Math.abs(periodicFbm(u, v, 10, 2, seed + 51) - 0.5);
        const crackMask = crack < 0.03 ? crack / 0.03 : 1.0;
        const lichen = periodicNoise(u, v, 14, seed + 77);
        const isLichen = lichen > 0.84 ? (lichen - 0.84) * 4.5 : 0;
        const shade = (0.8 + n * 0.28) * (0.65 + 0.35 * crackMask);
        return {
          r: br * shade * (1 - isLichen * 0.28) + isLichen * 85,
          g: bg * shade * (1 - isLichen * 0.1) + isLichen * 112,
          b: bb * shade * (1 - isLichen * 0.3) + isLichen * 62,
          h: n * crackMask,
          rough: 0.84 + (1 - n) * 0.14,
        };
      })
    );
    set.map.repeat.set(repeat, repeat);
    set.normalMap.repeat.set(repeat, repeat);
    set.roughnessMap.repeat.set(repeat, repeat);

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughnessMap: set.roughnessMap,
        roughness: 0.88,
        metalness: 0.0,
      })
    );
  }

  createPlasterMaterial(baseHex = '#f1e4cf', seed = 211): THREE.MeshStandardMaterial {
    const [br, bg, bb] = hexToRgb(baseHex);
    const set = this.trackSet(
      buildPBRTextures(this.texSize, this.anisotropy, 1.8, (u, v) => {
        const broad = periodicFbm(u, v, 5, 3, seed);
        const grit = periodicNoise(u, v, 32, seed + 9);
        const shade = 0.91 + broad * 0.12 + (grit - 0.5) * 0.05;
        return {
          r: br * shade,
          g: bg * shade,
          b: bb * shade * 0.99,
          h: broad * 0.6 + grit * 0.4,
          rough: 0.89 + (1 - broad) * 0.08,
        };
      })
    );
    set.map.repeat.set(3, 2);
    set.normalMap.repeat.set(3, 2);
    set.roughnessMap.repeat.set(3, 2);

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: set.roughnessMap,
        roughness: 0.91,
        metalness: 0.0,
      })
    );
  }

  createTerracottaMaterial(baseHex = '#c56b48', seed = 313): THREE.MeshStandardMaterial {
    const [br, bg, bb] = hexToRgb(baseHex);
    const set = this.trackSet(
      buildPBRTextures(this.texSize, this.anisotropy, 2.2, (u, v) => {
        const n = periodicFbm(u, v, 8, 3, seed);
        const dust = periodicNoise(u, v, 24, seed + 13);
        const shade = 0.82 + n * 0.25 + dust * 0.07;
        return {
          r: br * shade,
          g: bg * shade * 0.96,
          b: bb * shade * 0.92,
          h: n * 0.7 + dust * 0.3,
          rough: 0.8 + (1 - n) * 0.14,
        };
      })
    );
    set.map.repeat.set(2, 2);
    set.normalMap.repeat.set(2, 2);
    set.roughnessMap.repeat.set(2, 2);

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: set.roughnessMap,
        roughness: 0.84,
        metalness: 0.0,
      })
    );
  }

  createRoofTileMaterial(seed = 409): THREE.MeshStandardMaterial {
    const set = this.trackSet(
      buildPBRTextures(this.texSize, this.anisotropy, 4.5, (u, v) => {
        const cols = 10;
        const rows = 6;
        const fx = (u * cols) % 1;
        const fy = (v * rows) % 1;
        const arch = Math.sin(fx * Math.PI);
        const step = 1 - fy * 0.35;
        const n = periodicFbm(u, v, 8, 2, seed);
        const tileVar = hash2(Math.floor(u * cols), Math.floor(v * rows), 16, seed) * 0.18;
        const h = arch * 0.75 + step * 0.25;
        const shade = 0.72 + arch * 0.24 + n * 0.14 + tileVar;
        return {
          r: 184 * shade,
          g: 96 * shade,
          b: 62 * shade,
          h,
          rough: 0.82 + (1 - arch) * 0.12,
        };
      })
    );
    set.map.repeat.set(4, 2);
    set.normalMap.repeat.set(4, 2);
    set.roughnessMap.repeat.set(4, 2);

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: set.roughnessMap,
        roughness: 0.85,
        metalness: 0.0,
      })
    );
  }

  /**
   * Procedural fabric material with woven normal map, cozy patterns, soft fabric sheen,
   * and custom GLSL `onBeforeCompile` wetness state (`uWetness` 0..1) that visibly darkens
   * damp cloth, smooths micro-roughness, and creates a drying gradient from top-down.
   */
  createFabricMaterial(
    pattern: GarmentPattern,
    primaryHex: string,
    secondaryHex: string,
    seed: number
  ): { material: THREE.MeshPhysicalMaterial; wetnessUniform: { value: number } } {
    const [r1, g1, b1] = hexToRgb(primaryHex);
    const [r2, g2, b2] = hexToRgb(secondaryHex);
    const size = Math.min(this.texSize, 256);

    const set = this.trackSet(
      buildPBRTextures(size, this.anisotropy, 2.1, (u, v) => {
        const threadX = Math.sin(u * 96 * Math.PI * 2) * 0.5 + 0.5;
        const threadY = Math.sin(v * 96 * Math.PI * 2) * 0.5 + 0.5;
        const weave = (threadX + threadY) * 0.5;
        const slub = periodicFbm(u, v, 12, 2, seed) * 0.12;

        let mixFactor = 0;
        let extraHeight = 0;

        switch (pattern) {
          case 'stripes': {
            const stripe = (v * 9) % 1;
            mixFactor = stripe > 0.54 ? 1 : 0;
            break;
          }
          case 'gingham': {
            const gx = (u * 8) % 1 > 0.5 ? 1 : 0;
            const gy = (v * 8) % 1 > 0.5 ? 1 : 0;
            mixFactor = gx === gy ? (gx === 1 ? 0 : 1) : 0.48;
            break;
          }
          case 'soft_plaid': {
            const px = Math.abs(((u * 6) % 1) - 0.5) < 0.1 ? 1 : 0;
            const py = Math.abs(((v * 6) % 1) - 0.5) < 0.1 ? 1 : 0;
            mixFactor = Math.min(1, px * 0.65 + py * 0.65);
            break;
          }
          case 'polka': {
            const gx = (u * 7) % 1 - 0.5;
            const gy = (v * 7) % 1 - 0.5;
            const d = Math.hypot(gx, gy);
            mixFactor = d < 0.19 ? 1 : 0;
            break;
          }
          case 'floral': {
            const fx = (u * 5) % 1 - 0.5;
            const fy = (v * 5) % 1 - 0.5;
            const angle = Math.atan2(fy, fx);
            const r = Math.hypot(fx, fy);
            const petal = 0.16 + 0.06 * Math.cos(angle * 5);
            mixFactor = r < petal ? 0.92 : 0;
            break;
          }
          case 'terry': {
            const loop = periodicNoise(u, v, 40, seed + 5);
            extraHeight = loop * 0.6;
            mixFactor = v < 0.16 || v > 0.84 ? 0.72 : loop * 0.12;
            break;
          }
          case 'denim': {
            const twill = Math.sin((u * 48 + v * 48) * Math.PI * 2) * 0.5 + 0.5;
            mixFactor = twill * 0.32 + slub * 0.5;
            extraHeight = twill * 0.25;
            break;
          }
          case 'linen':
          default: {
            const border = v < 0.09 || v > 0.91 ? 0.45 : 0;
            mixFactor = border + slub * 0.7;
            break;
          }
        }

        const weaveShade = 0.92 + weave * 0.11 + slub * 0.2;
        const r = (r1 * (1 - mixFactor) + r2 * mixFactor) * weaveShade;
        const g = (g1 * (1 - mixFactor) + g2 * mixFactor) * weaveShade;
        const b = (b1 * (1 - mixFactor) + b2 * mixFactor) * weaveShade;
        return {
          r,
          g,
          b,
          h: weave * 0.45 + extraHeight,
          rough: pattern === 'terry' ? 0.95 : 0.88 - weave * 0.06,
        };
      })
    );

    const wetnessUniform = { value: 1.0 };

    const material = new THREE.MeshPhysicalMaterial({
      map: set.map,
      normalMap: set.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: set.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(secondaryHex).lerp(new THREE.Color('#ffffff'), 0.45),
      side: THREE.DoubleSide,
    });

    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWetness = wetnessUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec2 vClothUv;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
           vClothUv = uv;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWetness;
           varying vec2 vClothUv;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // Drying progresses slightly faster at the sunlit top hem than the lower edge
           float localWet = clamp(uWetness * 1.25 - vClothUv.y * 0.25 * (1.0 - uWetness), 0.0, 1.0);
           // Damp cloth looks deeper, richer, and slightly cooler in tone
           vec3 wetTint = mix(vec3(1.0), vec3(0.68, 0.71, 0.77), localWet);
           diffuseColor.rgb *= wetTint;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float rWet = clamp(uWetness * 1.25 - vClothUv.y * 0.25 * (1.0 - uWetness), 0.0, 1.0);
           roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.58, rWet);`
        );
    };
    material.customProgramCacheKey = () => 'cozy-wet-cloth-v1';

    this.trackMat(material);
    return { material, wetnessUniform };
  }

  /**
   * Procedural botanical leaf cluster card texture with crisp alpha cutout.
   */
  createLeafClusterTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    // Subtle twig stem
    ctx.strokeStyle = '#6c5236';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128, 240);
    ctx.quadraticCurveTo(126, 150, 130, 56);
    ctx.stroke();

    const leaves = [
      { x: 128, y: 58, rx: 28, ry: 44, rot: 0, col: '#69994e' },
      { x: 86, y: 96, rx: 26, ry: 42, rot: -0.68, col: '#5c8c44' },
      { x: 170, y: 98, rx: 26, ry: 42, rot: 0.65, col: '#74a356' },
      { x: 74, y: 152, rx: 28, ry: 44, rot: -0.92, col: '#52803c' },
      { x: 182, y: 152, rx: 28, ry: 44, rot: 0.9, col: '#649449' },
      { x: 102, y: 196, rx: 24, ry: 36, rot: -0.5, col: '#4c7737' },
      { x: 156, y: 198, rx: 24, ry: 36, rot: 0.52, col: '#5a8742' },
    ];

    for (const lf of leaves) {
      ctx.save();
      ctx.translate(lf.x, lf.y);
      ctx.rotate(lf.rot);
      const grad = ctx.createLinearGradient(0, -lf.ry, 0, lf.ry);
      grad.addColorStop(0, '#88b864');
      grad.addColorStop(0.55, lf.col);
      grad.addColorStop(1, '#416931');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(0, -lf.ry);
      ctx.bezierCurveTo(lf.rx, -lf.ry * 0.4, lf.rx * 0.9, lf.ry * 0.6, 0, lf.ry);
      ctx.bezierCurveTo(-lf.rx * 0.9, lf.ry * 0.6, -lf.rx, -lf.ry * 0.4, 0, -lf.ry);
      ctx.closePath();
      ctx.fill();

      // Center vein
      ctx.strokeStyle = 'rgba(215, 238, 175, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, lf.ry * 0.8);
      ctx.lineTo(0, -lf.ry * 0.72);
      ctx.stroke();
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.anisotropy);
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  /**
   * Soft radial contact shadow texture for grounding baskets, posts, pots, and benches.
   */
  createContactShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(24, 18, 12, 0.78)');
    grad.addColorStop(0.45, 'rgba(24, 18, 12, 0.36)');
    grad.addColorStop(0.78, 'rgba(24, 18, 12, 0.1)');
    grad.addColorStop(1, 'rgba(24, 18, 12, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  dispose() {
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.materials.length = 0;
    this.textures.length = 0;
  }
}

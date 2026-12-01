import * as THREE from 'three';
import type { MaterialId } from '../types/resonance';

export interface ProceduralPBRSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

// Fast deterministic periodic hash on a toroidal integer lattice [0..period-1]
function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let n = px * 374761393 + py * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, freq, seed);
  const b = hash2D(ix + 1, iy, freq, seed);
  const c = hash2D(ix, iy + 1, freq, seed);
  const d = hash2D(ix + 1, iy + 1, freq, seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function periodicFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise(u, v, freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildTexturesFromFields(
  size: number,
  colorData: Uint8Array,
  heightField: Float32Array,
  roughField: Float32Array,
  normalStrength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): ProceduralPBRSet {
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;

      // Central differences on periodic grid
      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];

      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const nIdx = idx * 4;
      normalData[nIdx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[nIdx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[nIdx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[nIdx + 3] = 255;

      const rVal = Math.max(0, Math.min(255, Math.round(roughField[idx] * 255)));
      roughData[nIdx] = rVal;
      roughData[nIdx + 1] = rVal;
      roughData[nIdx + 2] = rVal;
      roughData[nIdx + 3] = 255;
    }
  }

  const configureTex = (tex: THREE.DataTexture, isSRGB: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = anisotropy;
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat), true),
    normalMap: configureTex(new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat), false),
    roughnessMap: configureTex(new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat), false),
  };
}

export class PBRMaterialLibrary {
  private textures: THREE.Texture[] = [];
  private materials: THREE.Material[] = [];
  private anisotropy: number;
  private texSize: number;

  private sets = new Map<string, ProceduralPBRSet>();
  public contactShadowTex: THREE.CanvasTexture;

  constructor(maxAnisotropy: number, texSize = 256) {
    this.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    this.texSize = texSize;
    this.contactShadowTex = this.createContactShadowTexture();
    this.textures.push(this.contactShadowTex);
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
    grad.addColorStop(0.0, 'rgba(4, 5, 8, 0.72)');
    grad.addColorStop(0.45, 'rgba(4, 5, 8, 0.34)');
    grad.addColorStop(0.78, 'rgba(4, 5, 8, 0.08)');
    grad.addColorStop(1.0, 'rgba(4, 5, 8, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private getOrCreateSet(kind: string, repeatX = 1, repeatY = 1): ProceduralPBRSet {
    const key = `${kind}:${repeatX}:${repeatY}`;
    const cached = this.sets.get(key);
    if (cached) return cached;

    const size = this.texSize;
    const total = size * size;
    const colorData = new Uint8Array(total * 4);
    const heightField = new Float32Array(total);
    const roughField = new Float32Array(total);
    let normalStrength = 2.0;

    if (kind === 'walnut' || kind === 'spruce') {
      const isSpruce = kind === 'spruce';
      normalStrength = isSpruce ? 1.5 : 2.1;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const idx = y * size + x;
          const warp = periodicFbm(u, v, 4, 3, isSpruce ? 17 : 91) * 0.28;
          const ringPhase = (u * (isSpruce ? 22 : 14) + warp * 8) * Math.PI * 2;
          const grain = Math.sin(ringPhase) * 0.5 + 0.5;
          const finePore = periodicFbm(u * 1.0, v * 0.25, 16, 2, isSpruce ? 43 : 109);
          const h = grain * 0.6 + finePore * 0.4;
          heightField[idx] = h;
          roughField[idx] = (isSpruce ? 0.54 : 0.62) + (1 - grain) * 0.16 + finePore * 0.08;

          const baseR = isSpruce ? 186 : 76;
          const baseG = isSpruce ? 138 : 50;
          const baseB = isSpruce ? 86 : 34;
          const shade = 0.78 + grain * 0.26 - finePore * 0.09;
          const cIdx = idx * 4;
          colorData[cIdx] = Math.min(255, Math.round(baseR * shade));
          colorData[cIdx + 1] = Math.min(255, Math.round(baseG * shade));
          colorData[cIdx + 2] = Math.min(255, Math.round(baseB * shade));
          colorData[cIdx + 3] = 255;
        }
      }
    } else if (kind === 'brushed-brass' || kind === 'brushed-steel' || kind === 'brushed-copper') {
      normalStrength = 1.4;
      const palette =
        kind === 'brushed-brass'
          ? [208, 162, 78]
          : kind === 'brushed-steel'
          ? [176, 184, 194]
          : [192, 108, 68];
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const idx = y * size + x;
          // Anisotropic directional micro-grooves along U
          const streak = periodicNoise(u, v, 64, 7) * 0.45 + periodicNoise(u, v * 4, 16, 13) * 0.55;
          const patina = periodicFbm(u, v, 5, 3, 211);
          heightField[idx] = streak * 0.7 + patina * 0.3;
          roughField[idx] = (kind === 'brushed-steel' ? 0.22 : 0.26) + streak * 0.12 + patina * 0.12;

          const shade = 0.86 + streak * 0.14 - (patina > 0.62 ? (patina - 0.62) * 0.4 : 0);
          const cIdx = idx * 4;
          colorData[cIdx] = Math.min(255, Math.round(palette[0] * shade));
          colorData[cIdx + 1] = Math.min(255, Math.round(palette[1] * shade));
          colorData[cIdx + 2] = Math.min(255, Math.round(palette[2] * shade));
          colorData[cIdx + 3] = 255;
        }
      }
    } else if (kind === 'hammered-bronze') {
      normalStrength = 3.2;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const idx = y * size + x;
          const cell = Math.sin(u * 14 * Math.PI * 2) * Math.sin(v * 14 * Math.PI * 2);
          const organic = periodicFbm(u, v, 8, 3, 313);
          const dimple = Math.abs(cell * 0.5 + (organic - 0.5) * 0.9);
          heightField[idx] = dimple;
          roughField[idx] = 0.28 + (1 - dimple) * 0.24;

          const darkCrevice = dimple < 0.22 ? 0.62 : 1.0;
          const cIdx = idx * 4;
          colorData[cIdx] = Math.round(176 * darkCrevice * (0.88 + organic * 0.16));
          colorData[cIdx + 1] = Math.round(132 * darkCrevice * (0.88 + organic * 0.16));
          colorData[cIdx + 2] = Math.round(68 * darkCrevice * (0.88 + organic * 0.16));
          colorData[cIdx + 3] = 255;
        }
      }
    } else if (kind === 'parchment') {
      normalStrength = 1.8;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const idx = y * size + x;
          const fiber = periodicFbm(u, v, 10, 4, 419);
          const pores = periodicNoise(u, v, 32, 433);
          heightField[idx] = fiber * 0.75 + pores * 0.25;
          roughField[idx] = 0.68 + fiber * 0.18;
          const cIdx = idx * 4;
          const tone = 0.85 + fiber * 0.18 - pores * 0.06;
          colorData[cIdx] = Math.min(255, Math.round(218 * tone));
          colorData[cIdx + 1] = Math.min(255, Math.round(202 * tone));
          colorData[cIdx + 2] = Math.min(255, Math.round(174 * tone));
          colorData[cIdx + 3] = 255;
        }
      }
    } else if (kind === 'slate') {
      normalStrength = 2.4;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const idx = y * size + x;
          const strata = periodicFbm(u, v, 6, 4, 521);
          const grit = periodicNoise(u, v, 32, 541);
          heightField[idx] = strata * 0.75 + grit * 0.25;
          roughField[idx] = 0.56 + strata * 0.22;
          const shade = 0.8 + strata * 0.26;
          const cIdx = idx * 4;
          colorData[cIdx] = Math.round(32 * shade);
          colorData[cIdx + 1] = Math.round(35 * shade);
          colorData[cIdx + 2] = Math.round(41 * shade);
          colorData[cIdx + 3] = 255;
        }
      }
    } else {
      // acoustic-felt
      normalStrength = 2.8;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const idx = y * size + x;
          const weave =
            Math.sin(u * 48 * Math.PI) * 0.25 +
            Math.sin(v * 48 * Math.PI) * 0.25 +
            periodicFbm(u, v, 16, 3, 617) * 0.5;
          heightField[idx] = weave;
          roughField[idx] = 0.88 + weave * 0.1;
          const shade = 0.84 + weave * 0.18;
          const cIdx = idx * 4;
          colorData[cIdx] = Math.round(26 * shade);
          colorData[cIdx + 1] = Math.round(28 * shade);
          colorData[cIdx + 2] = Math.round(32 * shade);
          colorData[cIdx + 3] = 255;
        }
      }
    }

    const set = buildTexturesFromFields(
      size,
      colorData,
      heightField,
      roughField,
      normalStrength,
      repeatX,
      repeatY,
      this.anisotropy,
    );
    this.textures.push(set.map, set.normalMap, set.roughnessMap);
    this.sets.set(key, set);
    return set;
  }

  public createMaterial(id: MaterialId, repeatX = 1, repeatY = 1): THREE.MeshPhysicalMaterial {
    let mat: THREE.MeshPhysicalMaterial;

    switch (id) {
      case 'brass': {
        const tex = this.getOrCreateSet('brushed-brass', repeatX, repeatY);
        mat = new THREE.MeshPhysicalMaterial({
          map: tex.map,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughnessMap: tex.roughnessMap,
          metalness: 0.92,
          roughness: 0.3,
          anisotropy: 0.65,
          envMapIntensity: 1.15,
        });
        break;
      }
      case 'steel': {
        const tex = this.getOrCreateSet('brushed-steel', repeatX, repeatY);
        mat = new THREE.MeshPhysicalMaterial({
          map: tex.map,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.4, 0.4),
          roughnessMap: tex.roughnessMap,
          metalness: 0.95,
          roughness: 0.25,
          anisotropy: 0.78,
          envMapIntensity: 1.2,
        });
        break;
      }
      case 'copper': {
        const tex = this.getOrCreateSet('brushed-copper', repeatX, repeatY);
        mat = new THREE.MeshPhysicalMaterial({
          map: tex.map,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.5, 0.5),
          roughnessMap: tex.roughnessMap,
          metalness: 0.9,
          roughness: 0.32,
          anisotropy: 0.55,
          envMapIntensity: 1.15,
        });
        break;
      }
      case 'parchment': {
        const tex = this.getOrCreateSet('parchment', repeatX, repeatY);
        mat = new THREE.MeshPhysicalMaterial({
          map: tex.map,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: tex.roughnessMap,
          metalness: 0.0,
          roughness: 0.78,
          sheen: 0.45,
          sheenRoughness: 0.65,
          sheenColor: new THREE.Color(0xe6d6b8),
        });
        break;
      }
      case 'spruce': {
        const tex = this.getOrCreateSet('spruce', repeatX, repeatY);
        mat = new THREE.MeshPhysicalMaterial({
          map: tex.map,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughnessMap: tex.roughnessMap,
          metalness: 0.0,
          roughness: 0.65,
          clearcoat: 0.22,
          clearcoatRoughness: 0.38,
        });
        break;
      }
      case 'crystal': {
        mat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0xcde5f2),
          metalness: 0.05,
          roughness: 0.08,
          transparent: true,
          opacity: 0.78,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          iridescence: 0.75,
          iridescenceIOR: 1.35,
          emissive: new THREE.Color(0x1b374a),
          emissiveIntensity: 0.35,
          envMapIntensity: 1.4,
        });
        break;
      }
    }

    this.materials.push(mat);
    return mat;
  }

  public createWalnutMaterial(repeatX = 2, repeatY = 2): THREE.MeshStandardMaterial {
    const tex = this.getOrCreateSet('walnut', repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: tex.roughnessMap,
      metalness: 0.0,
      roughness: 0.74,
    });
    this.materials.push(mat);
    return mat;
  }

  public createSlateMaterial(repeatX = 3, repeatY = 2): THREE.MeshStandardMaterial {
    const tex = this.getOrCreateSet('slate', repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: tex.roughnessMap,
      metalness: 0.04,
      roughness: 0.68,
    });
    this.materials.push(mat);
    return mat;
  }

  public createFeltMaterial(repeatX = 4, repeatY = 2): THREE.MeshPhysicalMaterial {
    const tex = this.getOrCreateSet('acoustic-felt', repeatX, repeatY);
    const mat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: tex.roughnessMap,
      metalness: 0.0,
      roughness: 0.94,
      sheen: 0.6,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0x454954),
    });
    this.materials.push(mat);
    return mat;
  }

  public createHammeredBronzeMaterial(): THREE.MeshPhysicalMaterial {
    const tex = this.getOrCreateSet('hammered-bronze', 2, 2);
    const mat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.roughnessMap,
      metalness: 0.88,
      roughness: 0.36,
      envMapIntensity: 1.15,
    });
    this.materials.push(mat);
    return mat;
  }

  public createCastIronMaterial(): THREE.MeshStandardMaterial {
    const tex = this.getOrCreateSet('slate', 2, 2);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x21242a),
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: tex.roughnessMap,
      metalness: 0.55,
      roughness: 0.62,
    });
    this.materials.push(mat);
    return mat;
  }

  public createContactShadowMaterial(opacity = 0.55): THREE.MeshBasicMaterial {
    const mat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    this.materials.push(mat);
    return mat;
  }

  public dispose(): void {
    this.textures.forEach((t) => t.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures = [];
    this.materials = [];
    this.sets.clear();
  }
}

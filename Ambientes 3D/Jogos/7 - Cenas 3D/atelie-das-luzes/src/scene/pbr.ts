import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

// Periodic hash for seamless tileable procedural noise
function hash2(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(
  u: number,
  v: number,
  freqX: number,
  freqY: number,
  seed: number,
): number {
  const x = u * freqX;
  const y = v * freqY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const v00 = hash2(ix, iy, freqX, freqY, seed);
  const v10 = hash2(ix + 1, iy, freqX, freqY, seed);
  const v01 = hash2(ix, iy + 1, freqX, freqY, seed);
  const v11 = hash2(ix + 1, iy + 1, freqX, freqY, seed);

  const a = v00 + (v10 - v00) * sx;
  const b = v01 + (v11 - v01) * sx;
  return a + (b - a) * sy;
}

function fbmTileable(
  u: number,
  v: number,
  baseFreqX: number,
  baseFreqY: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;
  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, fx, fy, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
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
      const len = Math.hypot(dx, dy, dz) || 1;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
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

function buildRoughnessTexture(rough: Float32Array, size: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(rough[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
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

function finalizeAlbedo(
  canvas: HTMLCanvasElement,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function clamp255(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export class PBRMaterialLibrary {
  private textures: THREE.Texture[] = [];
  private materials: THREE.Material[] = [];
  private maxAniso: number;
  private texSize: number;

  public oakFloor!: THREE.MeshStandardMaterial;
  public warmWood!: THREE.MeshStandardMaterial;
  public darkWalnut!: THREE.MeshStandardMaterial;
  public plasterWall!: THREE.MeshStandardMaterial;
  public creamPlaster!: THREE.MeshStandardMaterial;
  public rugFabric!: THREE.MeshPhysicalMaterial;
  public upholsteryFabric!: THREE.MeshPhysicalMaterial;
  public pillowFabric!: THREE.MeshPhysicalMaterial;
  public ceramicSage!: THREE.MeshPhysicalMaterial;
  public ceramicTerracotta!: THREE.MeshPhysicalMaterial;
  public ceramicCream!: THREE.MeshPhysicalMaterial;
  public brushedBrass!: THREE.MeshPhysicalMaterial;
  public matteMetal!: THREE.MeshStandardMaterial;
  public travertine!: THREE.MeshStandardMaterial;
  public contactShadowTex!: THREE.CanvasTexture;
  public leafTex!: THREE.CanvasTexture;

  constructor(maxAnisotropy: number, highDetail: boolean) {
    this.maxAniso = Math.min(maxAnisotropy, 8);
    this.texSize = highDetail ? 512 : 256;
    this.buildAll(highDetail);
  }

  private trackSet(set: PBRTextureSet): PBRTextureSet {
    set.normalMap.anisotropy = this.maxAniso;
    set.roughnessMap.anisotropy = this.maxAniso;
    this.textures.push(set.map, set.normalMap, set.roughnessMap);
    return set;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private generateWoodPlanks(
    size: number,
    baseRGB: [number, number, number],
    grainRGB: [number, number, number],
    planks: number,
    baseRough: number,
    seed: number,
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
      const plankIdx = Math.floor(v * planks);
      const localV = (v * planks) % 1;
      const seamV = Math.min(localV, 1 - localV);
      const plankShift = hash2(plankIdx, 3, 64, 64, seed) * 0.85;
      const plankTint = 0.91 + hash2(plankIdx, 7, 64, 64, seed) * 0.18;

      for (let x = 0; x < size; x++) {
        const u = x / size;
        const shiftedU = (u + plankShift) % 1;
        const seamU = Math.min(shiftedU, 1 - shiftedU);

        // Wood grain & subtle knot rings
        const warp = fbmTileable(u, v, 4, 8, 3, seed) * 0.35;
        const rings = Math.sin((localV * 7.5 + warp * 5.2) * Math.PI * 2) * 0.5 + 0.5;
        const fineGrain = fbmTileable(u, v, 32, 6, 3, seed + 17);
        const grain = rings * 0.58 + fineGrain * 0.42;

        // Groove between planks
        const grooveH = seamV < 0.025 ? seamV / 0.025 : 1.0;
        const grooveEnd = seamU < 0.008 ? seamU / 0.008 : 1.0;
        const groove = Math.min(grooveH, grooveEnd);

        const idx = y * size + x;
        height[idx] = groove * (0.68 + grain * 0.32);
        rough[idx] = Math.min(
          0.95,
          baseRough + (1 - grain) * 0.16 + (1 - groove) * 0.35,
        );

        const shade = (0.45 + 0.55 * groove) * plankTint;
        const r = (baseRGB[0] * (1 - grain) + grainRGB[0] * grain) * shade;
        const g = (baseRGB[1] * (1 - grain) + grainRGB[1] * grain) * shade;
        const b = (baseRGB[2] * (1 - grain) + grainRGB[2] * grain) * shade;

        const p = idx * 4;
        img.data[p] = clamp255(r);
        img.data[p + 1] = clamp255(g);
        img.data[p + 2] = clamp255(b);
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    return this.trackSet({
      map: finalizeAlbedo(canvas, this.maxAniso),
      normalMap: buildNormalFromHeight(height, size, 2.2),
      roughnessMap: buildRoughnessTexture(rough, size),
    });
  }

  private generatePlaster(
    size: number,
    baseRGB: [number, number, number],
    seed: number,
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
        const broad = fbmTileable(u, v, 4, 4, 4, seed);
        const trowel = fbmTileable(u, v, 16, 16, 3, seed + 23);
        const h = broad * 0.65 + trowel * 0.35;
        const idx = y * size + x;
        height[idx] = h;
        rough[idx] = 0.8 + (1 - h) * 0.14;

        const tint = 0.92 + h * 0.14;
        const p = idx * 4;
        img.data[p] = clamp255(baseRGB[0] * tint);
        img.data[p + 1] = clamp255(baseRGB[1] * tint);
        img.data[p + 2] = clamp255(baseRGB[2] * tint);
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return this.trackSet({
      map: finalizeAlbedo(canvas, this.maxAniso),
      normalMap: buildNormalFromHeight(height, size, 1.2),
      roughnessMap: buildRoughnessTexture(rough, size),
    });
  }

  private generateWovenFabric(
    size: number,
    colorA: [number, number, number],
    colorB: [number, number, number],
    threads: number,
    seed: number,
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
        const wx = Math.sin(u * threads * Math.PI * 2);
        const wy = Math.sin(v * threads * Math.PI * 2);
        const checker = (Math.floor(u * threads) + Math.floor(v * threads)) & 1;
        const weave = checker === 0 ? wx * 0.5 + 0.5 : wy * 0.5 + 0.5;
        const fuzz = fbmTileable(u, v, 12, 12, 3, seed);

        const idx = y * size + x;
        height[idx] = weave * 0.72 + fuzz * 0.28;
        rough[idx] = 0.84 + (1 - weave) * 0.12;

        const mix = weave * 0.65 + fuzz * 0.35;
        const p = idx * 4;
        img.data[p] = clamp255(colorA[0] * (1 - mix) + colorB[0] * mix);
        img.data[p + 1] = clamp255(colorA[1] * (1 - mix) + colorB[1] * mix);
        img.data[p + 2] = clamp255(colorA[2] * (1 - mix) + colorB[2] * mix);
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return this.trackSet({
      map: finalizeAlbedo(canvas, this.maxAniso),
      normalMap: buildNormalFromHeight(height, size, 2.0),
      roughnessMap: buildRoughnessTexture(rough, size),
    });
  }

  private generateBrushedBrass(size: number, seed: number): PBRTextureSet {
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
        const brush = fbmTileable(u, v, 4, 48, 3, seed);
        const patina = fbmTileable(u, v, 6, 6, 3, seed + 41);
        const idx = y * size + x;
        height[idx] = brush * 0.55 + patina * 0.45;
        rough[idx] = 0.24 + (1 - brush) * 0.14 + patina * 0.08;

        const tint = 0.86 + brush * 0.18 - patina * 0.08;
        const p = idx * 4;
        img.data[p] = clamp255(212 * tint);
        img.data[p + 1] = clamp255(168 * tint);
        img.data[p + 2] = clamp255(96 * tint);
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return this.trackSet({
      map: finalizeAlbedo(canvas, this.maxAniso),
      normalMap: buildNormalFromHeight(height, size, 0.9),
      roughnessMap: buildRoughnessTexture(rough, size),
    });
  }

  public generateWashiPaperTexture(): THREE.CanvasTexture {
    const size = this.texSize;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#f5ead8';
    ctx.fillRect(0, 0, size, size);

    // Horizontal bamboo rib hints + organic paper fibers
    for (let i = 0; i < 16; i++) {
      const y = (i / 16) * size;
      ctx.fillStyle = 'rgba(138, 108, 76, 0.14)';
      ctx.fillRect(0, y, size, 2);
    }

    for (let i = 0; i < 240; i++) {
      const x = hash2(i, 1, 512, 512, 91) * size;
      const y = hash2(i, 2, 512, 512, 92) * size;
      const len = 12 + hash2(i, 3, 512, 512, 93) * 28;
      const ang = hash2(i, 4, 512, 512, 94) * Math.PI * 2;
      ctx.strokeStyle =
        i % 2 === 0 ? 'rgba(255, 250, 240, 0.25)' : 'rgba(176, 148, 118, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }

    const tex = finalizeAlbedo(canvas, this.maxAniso);
    this.textures.push(tex);
    return tex;
  }

  private generateContactShadowTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.05,
      size / 2,
      size / 2,
      size * 0.5,
    );
    grad.addColorStop(0, 'rgba(12, 8, 5, 0.72)');
    grad.addColorStop(0.45, 'rgba(12, 8, 5, 0.34)');
    grad.addColorStop(0.8, 'rgba(12, 8, 5, 0.08)');
    grad.addColorStop(1, 'rgba(12, 8, 5, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  private generateLeafTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size / 2, size * 0.92);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size * 0.34, -size * 0.25, -size * 0.28, -size * 0.72, 0, -size * 0.88);
    ctx.bezierCurveTo(size * 0.28, -size * 0.72, size * 0.34, -size * 0.25, 0, 0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, -size * 0.88);
    grad.addColorStop(0, '#3e6243');
    grad.addColorStop(0.6, '#568255');
    grad.addColorStop(1, '#79a46c');
    ctx.fillStyle = grad;
    ctx.fill();

    // Central vein
    ctx.strokeStyle = 'rgba(205, 228, 175, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -size * 0.78);
    ctx.stroke();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  private buildAll(highDetail: boolean): void {
    const floorWood = this.generateWoodPlanks(
      this.texSize,
      [158, 114, 76],
      [126, 86, 54],
      6,
      0.56,
      11,
    );
    floorWood.map.repeat.set(3.5, 3.5);
    floorWood.normalMap.repeat.set(3.5, 3.5);
    floorWood.roughnessMap.repeat.set(3.5, 3.5);

    this.oakFloor = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: floorWood.map,
        normalMap: floorWood.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: floorWood.roughnessMap,
        roughness: 0.74,
        metalness: 0.03,
        envMapIntensity: highDetail ? 0.85 : 0.65,
      }),
    );

    const furnitureWood = this.generateWoodPlanks(
      this.texSize,
      [176, 130, 88],
      [142, 98, 62],
      3,
      0.52,
      29,
    );
    this.warmWood = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: furnitureWood.map,
        normalMap: furnitureWood.normalMap,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughnessMap: furnitureWood.roughnessMap,
        roughness: 0.65,
        metalness: 0.02,
      }),
    );

    const walnutTex = this.generateWoodPlanks(
      this.texSize,
      [96, 66, 46],
      [68, 45, 30],
      3,
      0.55,
      47,
    );
    this.darkWalnut = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: walnutTex.map,
        normalMap: walnutTex.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: walnutTex.roughnessMap,
        roughness: 0.62,
        metalness: 0.03,
      }),
    );

    const wallPlaster = this.generatePlaster(this.texSize, [218, 206, 190], 61);
    wallPlaster.map.repeat.set(2.5, 1.5);
    wallPlaster.normalMap.repeat.set(2.5, 1.5);
    wallPlaster.roughnessMap.repeat.set(2.5, 1.5);
    this.plasterWall = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: wallPlaster.map,
        normalMap: wallPlaster.normalMap,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: wallPlaster.roughnessMap,
        roughness: 0.9,
        metalness: 0.0,
      }),
    );

    const creamPlasterTex = this.generatePlaster(this.texSize, [235, 226, 212], 73);
    this.creamPlaster = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: creamPlasterTex.map,
        normalMap: creamPlasterTex.normalMap,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughnessMap: creamPlasterTex.roughnessMap,
        roughness: 0.92,
        metalness: 0.0,
      }),
    );

    const rugTex = this.generateWovenFabric(
      this.texSize,
      [214, 198, 174],
      [182, 152, 126],
      36,
      83,
    );
    rugTex.map.repeat.set(3, 3);
    rugTex.normalMap.repeat.set(3, 3);
    rugTex.roughnessMap.repeat.set(3, 3);
    this.rugFabric = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: rugTex.map,
        normalMap: rugTex.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: rugTex.roughnessMap,
        roughness: 0.95,
        metalness: 0.0,
        sheen: 0.55,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color('#efe2cf'),
      }),
    );

    const chairTex = this.generateWovenFabric(
      this.texSize,
      [110, 128, 114],
      [88, 106, 94],
      48,
      97,
    );
    chairTex.map.repeat.set(2, 2);
    chairTex.normalMap.repeat.set(2, 2);
    chairTex.roughnessMap.repeat.set(2, 2);
    this.upholsteryFabric = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: chairTex.map,
        normalMap: chairTex.normalMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: chairTex.roughnessMap,
        roughness: 0.92,
        metalness: 0.0,
        sheen: 0.65,
        sheenRoughness: 0.78,
        sheenColor: new THREE.Color('#c8d9c9'),
      }),
    );

    const pillowTex = this.generateWovenFabric(
      this.texSize,
      [214, 154, 118],
      [188, 124, 92],
      40,
      103,
    );
    this.pillowFabric = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: pillowTex.map,
        normalMap: pillowTex.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: pillowTex.roughnessMap,
        roughness: 0.9,
        sheen: 0.6,
        sheenRoughness: 0.75,
        sheenColor: new THREE.Color('#f4c8ab'),
      }),
    );

    const ceramicBase = this.generatePlaster(256, [240, 236, 228], 111);
    this.ceramicSage = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#7f9b8c'),
        normalMap: ceramicBase.normalMap,
        normalScale: new THREE.Vector2(0.14, 0.14),
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.78,
        clearcoatRoughness: 0.16,
      }),
    );

    this.ceramicTerracotta = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#c47c5c'),
        normalMap: ceramicBase.normalMap,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughness: 0.74,
        metalness: 0.0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.55,
      }),
    );

    this.ceramicCream = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ece3d5'),
        normalMap: ceramicBase.normalMap,
        normalScale: new THREE.Vector2(0.1, 0.1),
        roughness: 0.28,
        metalness: 0.02,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      }),
    );

    const brassTex = this.generateBrushedBrass(this.texSize, 127);
    this.brushedBrass = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: brassTex.map,
        normalMap: brassTex.normalMap,
        normalScale: new THREE.Vector2(0.25, 0.25),
        roughnessMap: brassTex.roughnessMap,
        roughness: 0.32,
        metalness: 0.88,
        clearcoat: 0.18,
        clearcoatRoughness: 0.25,
      }),
    );

    this.matteMetal = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#3b3734'),
        roughness: 0.58,
        metalness: 0.72,
      }),
    );

    const travTex = this.generatePlaster(256, [215, 204, 188], 139);
    this.travertine = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: travTex.map,
        normalMap: travTex.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: travTex.roughnessMap,
        roughness: 0.78,
        metalness: 0.02,
      }),
    );

    this.contactShadowTex = this.generateContactShadowTexture();
    this.leafTex = this.generateLeafTexture();
  }

  public dispose(): void {
    for (const t of this.textures) t.dispose();
    for (const m of this.materials) m.dispose();
    this.textures = [];
    this.materials = [];
  }
}

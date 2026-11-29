import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

// Fast deterministic periodic 2D value/FBM noise (tileable without seams)
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function periodicNoise(
  u: number,
  v: number,
  freq: number,
  seed: number
): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(ix, iy, freq, seed);
  const n10 = hash2(ix + 1, iy, freq, seed);
  const n01 = hash2(ix, iy + 1, freq, seed);
  const n11 = hash2(ix + 1, iy + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildMapsFromField(
  size: number,
  heightField: Float32Array,
  albedoData: Uint8Array,
  roughData: Uint8Array,
  normalStrength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): PbrTextureSet {
  const normalData = new Uint8Array(size * size * 4);

  // Central differences on periodic domain for seamless normal map
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];

      const dx = (hR - hL) * normalStrength;
      const dy = (hU - hD) * normalStrength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const configureTex = (
    data: Uint8Array,
    isColor: boolean
  ): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = anisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(albedoData, true),
    normalMap: configureTex(normalData, false),
    roughnessMap: configureTex(roughData, false),
  };
}

export type SurfaceFamily =
  | 'madeira_nogueira'
  | 'madeira_carvalho'
  | 'metal_bronze'
  | 'pedra_basalto'
  | 'pedra_travertino'
  | 'vidro_jateado'
  | 'tecido_linho'
  | 'gesso_parede';

export function generateProceduralPBR(
  family: SurfaceFamily,
  size = 512,
  anisotropy = 4
): PbrTextureSet {
  const count = size * size;
  const heightField = new Float32Array(count);
  const albedo = new Uint8Array(count * 4);
  const rough = new Uint8Array(count * 4);

  const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      let h = 0.5;
      let r = 128;
      let g = 128;
      let b = 128;
      let rg = 128;

      if (family === 'madeira_nogueira' || family === 'madeira_carvalho') {
        const isWalnut = family === 'madeira_nogueira';
        const warp = periodicFbm(u, v, 4, 3, isWalnut ? 11 : 47) * 0.25;
        const ringCoord = (u * 8 + warp) * Math.PI * 2;
        const grain = 0.5 + 0.5 * Math.sin(ringCoord + periodicFbm(u, v, 8, 2, 21) * 2.1);
        const pores = periodicFbm(u * 2, v * 0.5, 16, 2, 77);
        const knotDist = Math.hypot(u - 0.34, (v - 0.52) * 1.8);
        const knot = Math.exp(-knotDist * knotDist * 45) * 0.4;

        h = grain * 0.6 + pores * 0.25 - knot * 0.3;
        const tone = Math.max(0, Math.min(1, grain * 0.72 + pores * 0.18 - knot * 0.35));

        if (isWalnut) {
          r = 56 + tone * 68;
          g = 34 + tone * 42;
          b = 20 + tone * 24;
          rg = 120 + (1 - tone) * 65;
        } else {
          r = 122 + tone * 58;
          g = 90 + tone * 46;
          b = 58 + tone * 30;
          rg = 148 + (1 - tone) * 55;
        }
      } else if (family === 'metal_bronze') {
        // Hammered dimples + fine radial brushed sheen
        const cellFreq = 10;
        const fx = u * cellFreq;
        const fy = v * cellFreq;
        const cx = Math.floor(fx);
        const cy = Math.floor(fy);
        let minD = 99;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const jx = hash2(cx + ox, cy + oy, cellFreq, 101) * 0.72 + 0.14;
            const jy = hash2(cx + ox, cy + oy, cellFreq, 202) * 0.72 + 0.14;
            const dx = cx + ox + jx - fx;
            const dy = cy + oy + jy - fy;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < minD) minD = d;
          }
        }
        const dimple = Math.min(1, minD * 1.45);
        const micro = periodicFbm(u, v, 16, 3, 303);
        const patina = periodicFbm(u, v, 4, 3, 404);
        h = dimple * 0.75 + micro * 0.25;

        const patinaMix = Math.max(0, (patina - 0.56) * 1.8);
        r = 186 - patinaMix * 68 + micro * 22;
        g = 136 - patinaMix * 28 + micro * 16;
        b = 78 + patinaMix * 16 + micro * 10;
        rg = 46 + (1 - dimple) * 32 + patinaMix * 85;
      } else if (family === 'pedra_basalto') {
        const base = periodicFbm(u, v, 6, 4, 505);
        const crackNoise = Math.abs(periodicFbm(u, v, 8, 3, 606) - 0.5) * 2;
        const fissure = Math.pow(Math.min(1, crackNoise * 3.2), 0.45);
        const mineral = periodicNoise(u, v, 32, 707);

        h = base * 0.65 + fissure * 0.35;
        const vTone = 46 + base * 34 + (mineral > 0.76 ? 26 : 0);
        r = vTone * (0.72 + 0.28 * fissure);
        g = (vTone + 2) * (0.72 + 0.28 * fissure);
        b = (vTone + 5) * (0.72 + 0.28 * fissure);
        rg = 182 + (1 - fissure) * 55;
      } else if (family === 'pedra_travertino') {
        const strata = periodicFbm(u * 0.5, v * 2.5, 6, 4, 808);
        const pores = periodicFbm(u, v, 16, 2, 909);
        const pit = pores < 0.24 ? 0.3 : 1.0;
        h = strata * 0.6 + pores * 0.4 * pit;
        const tone = 165 + strata * 45;
        r = tone * (0.85 + 0.15 * pit);
        g = (tone - 10) * (0.85 + 0.15 * pit);
        b = (tone - 26) * (0.85 + 0.15 * pit);
        rg = 148 + (1 - pit) * 75;
      } else if (family === 'vidro_jateado') {
        const frost = periodicFbm(u, v, 24, 3, 111);
        h = frost * 0.3;
        r = 212 + frost * 24;
        g = 228 + frost * 18;
        b = 236 + frost * 14;
        rg = 18 + frost * 34;
      } else if (family === 'tecido_linho') {
        const warpFreq = 48;
        const weftFreq = 48;
        const warpPhase = Math.sin(u * warpFreq * Math.PI * 2);
        const weftPhase = Math.sin(v * weftFreq * Math.PI * 2);
        const weaveCell =
          ((Math.floor(u * warpFreq) + Math.floor(v * weftFreq)) & 1) === 0;
        const thread = weaveCell ? warpPhase : weftPhase;
        const slub = periodicFbm(u, v, 8, 3, 1212);

        h = 0.5 + thread * 0.35 + (slub - 0.5) * 0.3;
        const linen = 178 + thread * 18 + (slub - 0.5) * 28;
        r = linen;
        g = linen - 11;
        b = linen - 24;
        rg = 218 + thread * 18;
      } else {
        // gesso_parede
        const trowel = periodicFbm(u, v, 5, 4, 1313);
        const grain = periodicNoise(u, v, 32, 1414);
        h = trowel * 0.75 + grain * 0.25;
        const tone = 46 + trowel * 16 + grain * 6;
        r = tone;
        g = tone - 3;
        b = tone - 6;
        rg = 215 + trowel * 25;
      }

      heightField[idx] = h;
      albedo[p4] = clamp255(r);
      albedo[p4 + 1] = clamp255(g);
      albedo[p4 + 2] = clamp255(b);
      albedo[p4 + 3] = 255;

      rough[p4] = clamp255(rg);
      rough[p4 + 1] = clamp255(rg);
      rough[p4 + 2] = clamp255(rg);
      rough[p4 + 3] = 255;
    }
  }

  const strengthMap: Record<SurfaceFamily, number> = {
    madeira_nogueira: 2.8,
    madeira_carvalho: 2.4,
    metal_bronze: 3.4,
    pedra_basalto: 4.2,
    pedra_travertino: 2.6,
    vidro_jateado: 0.9,
    tecido_linho: 3.6,
    gesso_parede: 1.8,
  };

  const repeatMap: Record<SurfaceFamily, [number, number]> = {
    madeira_nogueira: [1, 1],
    madeira_carvalho: [3, 3],
    metal_bronze: [1, 1],
    pedra_basalto: [1, 1],
    pedra_travertino: [2, 1],
    vidro_jateado: [1, 1],
    tecido_linho: [2, 2],
    gesso_parede: [4, 2],
  };

  const [rx, ry] = repeatMap[family];
  return buildMapsFromField(
    size,
    heightField,
    albedo,
    rough,
    strengthMap[family],
    anisotropy,
    rx,
    ry
  );
}

/**
 * Generates a soft radial contact shadow texture for grounding objects on the workbench.
 */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, size * 0.08, half, half, half);
  grad.addColorStop(0, 'rgba(8, 6, 4, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 6, 4, 0.34)');
  grad.addColorStop(1, 'rgba(8, 6, 4, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

import * as THREE from 'three';

function hash2(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function periodicNoise(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const px = u * freqX;
  const py = v * freqY;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy, freqX, freqY, seed);
  const b = hash2(ix + 1, iy, freqX, freqY, seed);
  const c = hash2(ix, iy + 1, freqX, freqY, seed);
  const d = hash2(ix + 1, iy + 1, freqX, freqY, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function periodicFbm(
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
    sum += periodicNoise(u, v, fx, fy, seed + i * 17.3) * amp;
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
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

export function createWoodPBR(size: number, maxAnisotropy: number): PBRTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  const plankCount = 5;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankPos = v * plankCount;
    const plankIdx = Math.floor(plankPos);
    const plankFrac = plankPos - plankIdx;
    const seamDist = Math.min(plankFrac, 1 - plankFrac);
    const seamMask = Math.min(1, seamDist / 0.022);

    const plankTint = ((plankIdx * 37) % 11) / 11 - 0.5;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = periodicFbm(u + plankIdx * 0.23, v, 4, 8, 3, 11) * 0.14;
      const ringVal = Math.sin((v * 26 + warp * 18 + plankIdx * 2.1) * Math.PI * 2) * 0.5 + 0.5;
      const fineGrain = periodicFbm(u, v, 8, 32, 3, 27);
      const grain = ringVal * 0.58 + fineGrain * 0.42;

      const baseR = 204 + plankTint * 14 - grain * 30;
      const baseG = 166 + plankTint * 12 - grain * 29;
      const baseB = 128 + plankTint * 10 - grain * 26;

      const seamDark = 0.62 + 0.38 * seamMask;
      const idx = (y * size + x) * 4;
      colorData[idx] = Math.max(0, Math.min(255, Math.round(baseR * seamDark)));
      colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG * seamDark)));
      colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB * seamDark)));
      colorData[idx + 3] = 255;

      const h = (grain * 0.35 + 0.65) * seamMask;
      height[y * size + x] = h;

      const rough = Math.max(120, Math.min(235, Math.round((0.58 + grain * 0.18 + (1 - seamMask) * 0.2) * 255)));
      roughData[idx] = rough;
      roughData[idx + 1] = rough;
      roughData[idx + 2] = rough;
      roughData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const normalMap = buildNormalFromHeight(height, size, 1.8);
  normalMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

export function createCeramicPBR(size: number, maxAnisotropy: number): PBRTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const glaze = periodicFbm(u, v, 6, 6, 3, 43);
      const speckleRaw = periodicNoise(u, v, 64, 64, 91);
      const speckle = speckleRaw > 0.965 ? (speckleRaw - 0.965) / 0.035 : 0;

      const r = 247 - glaze * 10 - speckle * 76;
      const g = 240 - glaze * 11 - speckle * 82;
      const b = 229 - glaze * 12 - speckle * 86;

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colorData[idx + 3] = 255;

      height[y * size + x] = glaze * 0.4 - speckle * 0.25;

      const rough = Math.round((0.24 + glaze * 0.1 + speckle * 0.28) * 255);
      roughData[idx] = rough;
      roughData[idx + 1] = rough;
      roughData[idx + 2] = rough;
      roughData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const normalMap = buildNormalFromHeight(height, size, 0.75);
  normalMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

export function createPlasterPBR(size: number, maxAnisotropy: number): PBRTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const trowel = periodicFbm(u, v, 4, 4, 4, 105);
      const grain = periodicNoise(u, v, 32, 32, 131);
      const h = trowel * 0.78 + grain * 0.22;
      height[y * size + x] = h;

      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round(244 - (1 - h) * 18);
      colorData[idx + 1] = Math.round(234 - (1 - h) * 19);
      colorData[idx + 2] = Math.round(220 - (1 - h) * 20);
      colorData[idx + 3] = 255;

      const rough = Math.round((0.84 + grain * 0.12) * 255);
      roughData[idx] = rough;
      roughData[idx + 1] = rough;
      roughData[idx + 2] = rough;
      roughData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.needsUpdate = true;

  const normalMap = buildNormalFromHeight(height, size, 1.35, 2, 2);

  return { map, normalMap, roughnessMap };
}

export function createLinenPBR(size: number, maxAnisotropy: number): PBRTextureSet {
  const colorData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const weft = Math.sin(v * 56 * Math.PI * 2) * 0.5 + 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = Math.sin(u * 56 * Math.PI * 2) * 0.5 + 0.5;
      const checker = ((Math.floor(u * 56) + Math.floor(v * 56)) & 1) === 0;
      const weave = checker ? warp * 0.7 + weft * 0.3 : weft * 0.7 + warp * 0.3;
      const slub = periodicFbm(u, v, 8, 8, 2, 77);
      const stripe = Math.abs(v - 0.16) < 0.025 || Math.abs(v - 0.22) < 0.01 ? 1 : 0;

      height[y * size + x] = weave * 0.7 + slub * 0.3;

      const idx = (y * size + x) * 4;
      const r = stripe ? 204 : 233 - (1 - weave) * 18 - slub * 10;
      const g = stripe ? 148 : 223 - (1 - weave) * 18 - slub * 10;
      const b = stripe ? 124 : 206 - (1 - weave) * 17 - slub * 10;

      colorData[idx] = Math.round(r);
      colorData[idx + 1] = Math.round(g);
      colorData[idx + 2] = Math.round(b);
      colorData[idx + 3] = 255;

      const rough = Math.round((0.86 + (1 - weave) * 0.12) * 255);
      roughData[idx] = rough;
      roughData[idx + 1] = rough;
      roughData[idx + 2] = rough;
      roughData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.needsUpdate = true;

  const normalMap = buildNormalFromHeight(height, size, 1.5);

  return { map, normalMap, roughnessMap };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(38, 22, 14, 0.42)');
  grad.addColorStop(0.55, 'rgba(38, 22, 14, 0.18)');
  grad.addColorStop(1, 'rgba(38, 22, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCausticTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 118);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.56)');
  grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle caustic focusing rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(128, 128, 66, 56, 0.25, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMintLeafTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const grad = ctx.createLinearGradient(64, 118, 64, 12);
  grad.addColorStop(0, '#467D4F');
  grad.addColorStop(0.55, '#62A368');
  grad.addColorStop(1, '#84C17E');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 116);
  ctx.bezierCurveTo(22, 92, 18, 44, 64, 10);
  ctx.bezierCurveTo(110, 44, 106, 92, 64, 116);
  ctx.closePath();
  ctx.fill();

  // Central vein & side veins
  ctx.strokeStyle = 'rgba(182, 224, 168, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(64, 112);
  ctx.lineTo(64, 20);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const y = 92 - i * 18;
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(42, y - 12);
    ctx.moveTo(64, y);
    ctx.lineTo(86, y - 12);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDustTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 252, 238, 0.95)');
  grad.addColorStop(0.4, 'rgba(255, 245, 215, 0.45)');
  grad.addColorStop(1, 'rgba(255, 245, 215, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

import * as THREE from 'three';

export interface ProceduralPBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic periodic 2D hash & value noise (seamless tiling!)
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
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

  const n00 = hash2(ix, iy, freq, seed);
  const n10 = hash2(ix + 1, iy, freq, seed);
  const n01 = hash2(ix, iy + 1, freq, seed);
  const n11 = hash2(ix + 1, iy + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmPeriodic(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * periodicNoise(u, v, freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / norm;
}

function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  anisotropy: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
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

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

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
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildPBRFromSampler(
  size: number,
  anisotropy: number,
  normalStrength: number,
  sample: (u: number, v: number) => { r: number; g: number; b: number; h: number; rough: number },
): ProceduralPBRSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const res = sample(u, v);
      const i = y * size + x;
      const idx = i * 4;
      heights[i] = res.h;

      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(res.r * 255)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(res.g * 255)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(res.b * 255)));
      cImg.data[idx + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round(res.rough * 255)));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightToNormalTexture(heights, size, normalStrength, anisotropy);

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

export function createTropicalWoodPBR(size: number, anisotropy: number): ProceduralPBRSet {
  return buildPBRFromSampler(size, anisotropy, 2.4, (u, v) => {
    const warp = fbmPeriodic(u, v, 4, 3, 17) * 0.14;
    const rings = Math.sin((v * 14 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
    const fineGrain = fbmPeriodic(u * 1, v * 4, 8, 3, 41);
    const knotDist = Math.hypot((u - 0.34) * 1.4, (v - 0.62) * 2.2);
    const knot = Math.exp(-knotDist * knotDist * 60);

    // Subtle plank seam along v = 0 / 0.5
    const seam = Math.min(
      Math.abs(((v * 2) % 1) - 0.0),
      Math.abs(((v * 2) % 1) - 1.0),
    );
    const seamFactor = seam < 0.012 ? 0.35 : 1.0;

    const tone = (0.58 * rings + 0.42 * fineGrain) * (1 - knot * 0.48) * seamFactor;
    const r = 0.24 + tone * 0.28;
    const g = 0.14 + tone * 0.17;
    const b = 0.075 + tone * 0.09;
    const h = (rings * 0.35 + fineGrain * 0.55 - knot * 0.3) * seamFactor;
    const rough = 0.66 + (1 - rings) * 0.18 + knot * 0.08;
    return { r, g, b, h, rough };
  });
}

export function createBarkPBR(size: number, anisotropy: number): ProceduralPBRSet {
  return buildPBRFromSampler(size, anisotropy, 4.2, (u, v) => {
    const ridge = fbmPeriodic(u, v, 8, 4, 93);
    const furrow = Math.sin((u * 18 + ridge * 4) * Math.PI * 2) * 0.5 + 0.5;
    const lichen = Math.max(0, fbmPeriodic(u, v, 6, 3, 121) - 0.66) * 2.4;

    let r = 0.17 + furrow * 0.16 + ridge * 0.06;
    let g = 0.13 + furrow * 0.12 + ridge * 0.05;
    let b = 0.095 + furrow * 0.08 + ridge * 0.03;

    if (lichen > 0.02) {
      const m = Math.min(0.65, lichen);
      r = r * (1 - m) + 0.33 * m;
      g = g * (1 - m) + 0.42 * m;
      b = b * (1 - m) + 0.25 * m;
    }

    return {
      r,
      g,
      b,
      h: furrow * 0.65 + ridge * 0.35,
      rough: 0.84 + (1 - furrow) * 0.12,
    };
  });
}

export function createTerracottaPBR(size: number, anisotropy: number): ProceduralPBRSet {
  return buildPBRFromSampler(size, anisotropy, 2.2, (u, v) => {
    const grain = fbmPeriodic(u, v, 10, 4, 55);
    const mineral = fbmPeriodic(u, v, 4, 2, 71);
    const patina = Math.max(0, fbmPeriodic(u, v, 4, 3, 88) - 0.62) * 1.6;
    const r = 0.46 + grain * 0.14 - patina * 0.14;
    const g = 0.24 + grain * 0.09 - patina * 0.02;
    const b = 0.16 + mineral * 0.07 + patina * 0.05;
    return {
      r,
      g,
      b,
      h: grain * 0.7 + mineral * 0.3,
      rough: 0.76 + grain * 0.16,
    };
  });
}

export function createPlasterWallPBR(size: number, anisotropy: number): ProceduralPBRSet {
  return buildPBRFromSampler(size, anisotropy, 1.5, (u, v) => {
    const trowel = fbmPeriodic(u, v, 4, 4, 203);
    const fine = fbmPeriodic(u, v, 16, 2, 211);
    const tone = 0.74 + trowel * 0.12 + fine * 0.05;
    return {
      r: tone * 0.96,
      g: tone * 0.89,
      b: tone * 0.78,
      h: trowel * 0.7 + fine * 0.3,
      rough: 0.85 + (1 - trowel) * 0.1,
    };
  });
}

export function createBambooPBR(size: number, anisotropy: number): ProceduralPBRSet {
  return buildPBRFromSampler(size, anisotropy, 1.8, (u, v) => {
    const fiber = fbmPeriodic(u, v, 16, 2, 131);
    const nodePos = Math.abs(((v * 3) % 1) - 0.5);
    const nodeRing = Math.exp(-nodePos * nodePos * 260);
    const tone = 0.56 + fiber * 0.18 - nodeRing * 0.22;
    return {
      r: tone * 0.86,
      g: tone * 0.73,
      b: tone * 0.44,
      h: fiber * 0.4 + nodeRing * 0.6,
      rough: 0.46 + nodeRing * 0.26,
    };
  });
}

export function createFeatherMicroPBR(size: number, anisotropy: number): ProceduralPBRSet {
  return buildPBRFromSampler(size, anisotropy, 3.0, (u, v) => {
    // Overlapping scalloped feather barbs + delicate rachis lines
    const rows = 14;
    const cols = 10;
    const ry = v * rows;
    const rowIdx = Math.floor(ry);
    const fx = ((u * cols + (rowIdx % 2) * 0.5) % 1) - 0.5;
    const fy = ry - rowIdx;
    const scallop = Math.sqrt(fx * fx * 3.2 + fy * fy);
    const edge = Math.max(0, 1 - Math.abs(scallop - 0.72) * 8);
    const barb = Math.sin((Math.abs(fx) * 32 - fy * 16) * Math.PI) * 0.5 + 0.5;
    const h = Math.max(0, 1 - scallop * 0.7) * 0.65 + barb * 0.35 - edge * 0.25;
    const shade = 0.76 + h * 0.24;
    return {
      r: shade,
      g: shade,
      b: shade,
      h,
      rough: 0.28 + (1 - barb) * 0.18,
    };
  });
}

/**
 * Generates a tropical leaf alpha + color + normal card texture for instanced canopy & veranda plants.
 */
export function createLeafCardTextures(size = 256, anisotropy = 4): {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  cCtx.clearRect(0, 0, size, size);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);

  const drawLeafPath = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.96);
    ctx.bezierCurveTo(size * 0.14, size * 0.72, size * 0.12, size * 0.32, size * 0.5, size * 0.05);
    ctx.bezierCurveTo(size * 0.88, size * 0.32, size * 0.86, size * 0.72, size * 0.5, size * 0.96);
    ctx.closePath();
  };

  // Alpha silhouette
  drawLeafPath(aCtx);
  aCtx.fillStyle = '#ffffff';
  aCtx.fill();

  // Rich tropical leaf gradient + veins
  drawLeafPath(cCtx);
  const grad = cCtx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, '#1e4221');
  grad.addColorStop(0.5, '#2e632b');
  grad.addColorStop(1, '#588c38');
  cCtx.fillStyle = grad;
  cCtx.fill();

  // Midrib and lateral veins
  cCtx.strokeStyle = 'rgba(176, 212, 114, 0.45)';
  cCtx.lineWidth = Math.max(1.5, size * 0.012);
  cCtx.beginPath();
  cCtx.moveTo(size * 0.5, size * 0.95);
  cCtx.lineTo(size * 0.5, size * 0.1);
  cCtx.stroke();

  cCtx.lineWidth = Math.max(1, size * 0.006);
  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const y = size * (0.88 - t * 0.7);
    const span = Math.sin(t * Math.PI) * size * 0.31;
    cCtx.beginPath();
    cCtx.moveTo(size * 0.5, y);
    cCtx.quadraticCurveTo(size * 0.5 - span * 0.5, y - size * 0.03, size * 0.5 - span, y - size * 0.09);
    cCtx.moveTo(size * 0.5, y);
    cCtx.quadraticCurveTo(size * 0.5 + span * 0.5, y - size * 0.03, size * 0.5 + span, y - size * 0.09);
    cCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const alphaMap = new THREE.CanvasTexture(aCanvas);
  alphaMap.colorSpace = THREE.NoColorSpace;
  alphaMap.anisotropy = anisotropy;

  return {
    map,
    alphaMap,
    dispose: () => {
      map.dispose();
      alphaMap.dispose();
    },
  };
}

/**
 * Generates a soft radial contact shadow texture for anchoring props to the veranda surface.
 */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(8, 10, 8, 0.65)');
  grad.addColorStop(0.5, 'rgba(8, 10, 8, 0.28)');
  grad.addColorStop(1, 'rgba(8, 10, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a radial feather motion-blur wing fan texture for the hummingbird's rapid wingbeat.
 */
export function createWingBlurTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.08;
  const cy = size * 0.5;
  const maxR = size * 0.88;

  // Soft translucent fan arcs simulating rapid figure-8 wing sweep
  for (let i = 0; i < 24; i++) {
    const a = -0.82 + (i / 23) * 1.64;
    const edgeFade = Math.cos((a / 0.85) * (Math.PI * 0.5));
    const alpha = 0.045 + Math.pow(Math.max(0, edgeFade), 1.6) * 0.14;
    const grad = ctx.createRadialGradient(cx, cy, maxR * 0.08, cx, cy, maxR);
    grad.addColorStop(0, `rgba(42, 66, 58, ${alpha * 0.9})`);
    grad.addColorStop(0.55, `rgba(68, 122, 102, ${alpha * 0.72})`);
    grad.addColorStop(0.88, `rgba(182, 212, 194, ${alpha * 0.38})`);
    grad.addColorStop(1, 'rgba(220, 238, 224, 0)');

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.ellipse(maxR * 0.5, 0, maxR * 0.5, size * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a world-scale box UV projection in meters so procedural textures keep uniform density.
 */
export function applyMetricBoxUV(geometry: THREE.BufferGeometry, metersPerRepeat = 0.4): void {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  if (!pos || !norm) return;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x / metersPerRepeat;
      uvs[i * 2 + 1] = z / metersPerRepeat;
    } else if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z / metersPerRepeat;
      uvs[i * 2 + 1] = y / metersPerRepeat;
    } else {
      uvs[i * 2] = x / metersPerRepeat;
      uvs[i * 2 + 1] = y / metersPerRepeat;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

export interface WetnessUniforms {
  uWetness: { value: number };
}

export interface WindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
}

// Fast deterministic periodic hash for seamless tileable noise
function hash2(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const fx = u * freqX;
  const fy = v * freqY;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);

  const a = hash2(ix, iy, freqX, freqY, seed);
  const b = hash2(ix + 1, iy, freqX, freqY, seed);
  const c = hash2(ix, iy + 1, freqX, freqY, seed);
  const d = hash2(ix + 1, iy + 1, freqX, freqY, seed);

  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sy;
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
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(u, v, fx, fy, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function buildPBRTextures(
  size: number,
  maxAnisotropy: number,
  normalStrength: number,
  evalPixel: (u: number, v: number) => { r: number; g: number; b: number; h: number; rough: number },
): PBRTextureSet {
  const count = size * size;
  const colorData = new Uint8Array(count * 4);
  const roughData = new Uint8Array(count * 4);
  const normalData = new Uint8Array(count * 4);
  const heights = new Float32Array(count);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const res = evalPixel(u, v);
      heights[idx] = res.h;

      const p = idx * 4;
      colorData[p] = clampByte(res.r * 255);
      colorData[p + 1] = clampByte(res.g * 255);
      colorData[p + 2] = clampByte(res.b * 255);
      colorData[p + 3] = 255;

      const rv = clampByte(res.rough * 255);
      roughData[p] = rv;
      roughData[p + 1] = rv;
      roughData[p + 2] = rv;
      roughData[p + 3] = 255;
    }
  }

  // Central-difference normal map with periodic wrap
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dx = (heights[y * size + xp] - heights[y * size + xm]) * normalStrength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * normalStrength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p = (y * size + x) * 4;
      normalData[p] = clampByte((nx * 0.5 + 0.5) * 255);
      normalData[p + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normalData[p + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      normalData[p + 3] = 255;
    }
  }

  const setup = (tex: THREE.DataTexture, isSRGB: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const map = setup(new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat), true);
  const normalMap = setup(new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat), false);
  const roughnessMap = setup(new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat), false);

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

export function createBarkPBR(size: number, anisotropy: number): PBRTextureSet {
  return buildPBRTextures(size, anisotropy, 4.2, (u, v) => {
    const furrow = periodicFbm(u, v, 14, 4, 4, 11);
    const fine = periodicFbm(u, v, 28, 12, 3, 47);
    const lichen = periodicFbm(u, v, 6, 6, 3, 93);
    const mossPatch = Math.max(0, (lichen - 0.56) * 2.4);

    const ridge = Math.pow(furrow, 1.35) * 0.72 + fine * 0.28;
    const crevice = Math.max(0, 1 - ridge * 1.45);

    // Rich tropical rainforest mahogany-grey bark + greenish-sage lichen patches
    let r = 0.22 + ridge * 0.16 - crevice * 0.09;
    let g = 0.17 + ridge * 0.13 - crevice * 0.07;
    let b = 0.13 + ridge * 0.09 - crevice * 0.05;

    // Subtle emerald moss in bark fissures
    const mossMix = Math.min(0.65, mossPatch * (0.4 + crevice * 0.8));
    r = r * (1 - mossMix) + 0.16 * mossMix;
    g = g * (1 - mossMix) + 0.30 * mossMix;
    b = b * (1 - mossMix) + 0.12 * mossMix;

    const rough = 0.82 + crevice * 0.12 - mossMix * 0.06;
    return { r, g, b, h: ridge, rough: Math.min(0.98, Math.max(0.55, rough)) };
  });
}

export function createTimberPBR(size: number, anisotropy: number): PBRTextureSet {
  return buildPBRTextures(size, anisotropy, 2.4, (u, v) => {
    const warp = periodicFbm(u, v, 4, 8, 3, 21) * 0.14;
    const rings = Math.sin((u * 18 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
    const grain = periodicFbm(u, v, 24, 6, 3, 53);
    const weather = periodicFbm(u, v, 5, 5, 3, 77);

    // Plank seam subtle groove near edges
    const seam = Math.min(u, 1 - u) < 0.025 ? 0.3 : 1.0;

    const tone = (0.55 * rings + 0.45 * grain) * seam;
    // Aged Brazilian hardwood (itaúba / cumaru) softened by forest humidity
    const r = (0.31 + tone * 0.19 - weather * 0.05) * seam;
    const g = (0.21 + tone * 0.13 - weather * 0.03) * seam;
    const b = (0.13 + tone * 0.08 - weather * 0.02) * seam;

    const rough = 0.72 + (1 - tone) * 0.18 + weather * 0.06;
    return { r, g, b, h: tone * 0.65 + grain * 0.35, rough: Math.min(0.96, rough) };
  });
}

export function createMossPBR(size: number, anisotropy: number): PBRTextureSet {
  return buildPBRTextures(size, anisotropy, 3.6, (u, v) => {
    const clumps = periodicFbm(u, v, 10, 10, 4, 105);
    const fuzz = periodicFbm(u, v, 32, 32, 3, 131);
    const h = clumps * 0.65 + fuzz * 0.35;

    // Deep velvety rainforest moss with bright sunlit spore tips
    const r = 0.10 + h * 0.16;
    const g = 0.24 + h * 0.28;
    const b = 0.07 + h * 0.08;

    return { r, g, b, h, rough: 0.88 - h * 0.1 };
  });
}

export function createBromeliadLeafPBR(size: number, anisotropy: number): PBRTextureSet {
  return buildPBRTextures(size, anisotropy, 1.9, (u, v) => {
    // Parallel longitudinal monocot veins + subtle transverse mottling (Vriesea/Neoregelia style)
    const veins = Math.sin(u * 64 * Math.PI * 2) * 0.5 + 0.5;
    const fineVein = periodicNoise(u, v, 48, 8, 211);
    const band = Math.sin(v * 14 * Math.PI * 2 + periodicFbm(u, v, 4, 4, 2, 223) * 3.0) * 0.5 + 0.5;

    const h = veins * 0.45 + fineVein * 0.35 + band * 0.2;
    // Neutral light-modulated foliage base so vertex colors paint vivid crimson/lime/emerald gradients
    const shade = 0.84 + veins * 0.1 + band * 0.08;
    const rough = 0.34 + (1 - veins) * 0.14;
    return { r: shade, g: shade, b: shade, h, rough };
  });
}

export function createBrassPBR(size: number, anisotropy: number): PBRTextureSet {
  return buildPBRTextures(size, anisotropy, 1.4, (u, v) => {
    const hammer = periodicFbm(u, v, 12, 12, 3, 301);
    const patina = Math.max(0, periodicFbm(u, v, 6, 6, 3, 317) - 0.58) * 2.2;

    // Aged tropical bronze/brass with subtle verdigris oxidation
    let r = 0.68 + hammer * 0.12;
    let g = 0.51 + hammer * 0.10;
    let b = 0.24 + hammer * 0.05;

    const pMix = Math.min(0.65, patina);
    r = r * (1 - pMix) + 0.24 * pMix;
    g = g * (1 - pMix) + 0.44 * pMix;
    b = b * (1 - pMix) + 0.36 * pMix;

    const rough = 0.28 + hammer * 0.14 + pMix * 0.45;
    return { r, g, b, h: hammer * 0.7 + patina * 0.3, rough: Math.min(0.9, rough) };
  });
}

export function createRopePBR(size: number, anisotropy: number): PBRTextureSet {
  return buildPBRTextures(size, anisotropy, 3.0, (u, v) => {
    const twist = Math.sin((u * 6 + v * 14) * Math.PI * 2) * 0.5 + 0.5;
    const fibers = periodicFbm(u, v, 24, 16, 2, 401);
    const h = twist * 0.75 + fibers * 0.25;
    const r = 0.44 + h * 0.22;
    const g = 0.35 + h * 0.18;
    const b = 0.22 + h * 0.11;
    return { r, g, b, h, rough: 0.92 - h * 0.08 };
  });
}

/**
 * Extends a PBR material via onBeforeCompile so surfaces visibly respond to rain & irrigation:
 * darkens albedo (water-saturated pores), lowers roughness (wet specular sheen), and subtly softens micro-normals.
 */
export function applyWetnessShader(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  sharedWetness: WetnessUniforms,
  wetnessStrength = 1.0,
): void {
  const prevCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uWetness = sharedWetness.uWetness;
    shader.uniforms.uWetnessStrength = { value: wetnessStrength };

    shader.fragmentShader =
      `uniform float uWetness;\nuniform float uWetnessStrength;\n` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float wetFactor = clamp(uWetness * uWetnessStrength, 0.0, 1.0);
      diffuseColor.rgb *= mix(1.0, 0.62, wetFactor);
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      float wetR = clamp(uWetness * uWetnessStrength, 0.0, 1.0);
      roughnessFactor = mix(roughnessFactor, max(0.10, roughnessFactor * 0.34), wetR);
      `,
    );
  };
  material.customProgramCacheKey = () =>
    `${material.type}_wet_${wetnessStrength.toFixed(2)}_${material.alphaTest > 0 ? 'a' : 'o'}`;
}

/**
 * Injects gentle canopy wind sway into foliage vertex shader AND returns a matching
 * MeshDepthMaterial so cast shadows move in sync with swaying fronds/leaves.
 */
export function applyWindShaderWithDepth(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  sharedWind: WindUniforms,
  swayAmp = 0.14,
  alphaMapOrMap?: THREE.Texture | null,
): THREE.MeshDepthMaterial {
  const injectVertex = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = sharedWind.uTime;
    shader.uniforms.uWindStrength = sharedWind.uWindStrength;
    shader.uniforms.uSwayAmp = { value: swayAmp };

    shader.vertexShader =
      `uniform float uTime;\nuniform float uWindStrength;\nuniform float uSwayAmp;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float leafWeight = clamp(uv.y, 0.0, 1.0);
      leafWeight = leafWeight * leafWeight;
      vec4 worldHint = modelMatrix * vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        worldHint = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      #endif
      float phase = worldHint.x * 0.55 + worldHint.z * 0.43 + worldHint.y * 0.25;
      float gust = sin(uTime * 1.45 + phase) * 0.65 + sin(uTime * 2.8 + phase * 1.9) * 0.35;
      float amp = uSwayAmp * uWindStrength * leafWeight;
      transformed.x += gust * amp;
      transformed.z += cos(uTime * 1.2 + phase * 1.3) * amp * 0.7;
      transformed.y -= abs(gust) * amp * 0.18;
      `,
    );
  };

  const prevCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    injectVertex(shader);
  };
  material.customProgramCacheKey = () =>
    `${material.type}_wind_${swayAmp.toFixed(3)}_${material.alphaTest > 0 ? 'at' : 'op'}`;

  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: alphaMapOrMap ?? undefined,
    alphaTest: material.alphaTest > 0 ? material.alphaTest : 0,
  });
  depthMat.onBeforeCompile = (shader) => {
    injectVertex(shader);
  };
  depthMat.customProgramCacheKey = () => `depth_wind_${swayAmp.toFixed(3)}_${material.alphaTest}`;
  return depthMat;
}

/**
 * Procedural alpha-tested tropical canopy foliage & fern pinnate leaf card texture (HTML5 Canvas)
 */
export function createFernFrondTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Central rachis stem
  const stemGrad = ctx.createLinearGradient(0, h, 0, 0);
  stemGrad.addColorStop(0, '#364d1d');
  stemGrad.addColorStop(0.5, '#4b7826');
  stemGrad.addColorStop(1, '#79a93d');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.98);
  ctx.quadraticCurveTo(w * 0.51, h * 0.5, w * 0.5, h * 0.05);
  ctx.stroke();

  // Paired pinnae (leaflets) tapering cleanly toward the tip
  const pairs = 20;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = h * (0.9 - t * 0.82);
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.95) * (1 - t * 0.25);
    const pinnaLen = w * 0.44 * Math.max(0.18, envelope);
    const pinnaW = 11 * (1 - t * 0.45);

    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(w * 0.5, y);
      ctx.rotate(dir * (0.28 + t * 0.34));

      const grad = ctx.createLinearGradient(0, 0, dir * pinnaLen, 0);
      grad.addColorStop(0, '#2a5a21');
      grad.addColorStop(0.55, '#45832c');
      grad.addColorStop(1, '#7ab142');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(0, -pinnaW * 0.45);
      ctx.quadraticCurveTo(dir * pinnaLen * 0.55, -pinnaW, dir * pinnaLen, 0);
      ctx.quadraticCurveTo(dir * pinnaLen * 0.5, pinnaW * 0.75, 0, pinnaW * 0.45);
      ctx.closePath();
      ctx.fill();

      // Subtle central leaflet vein
      ctx.strokeStyle = 'rgba(182, 224, 118, 0.38)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(dir * pinnaLen * 0.85, 0);
      ctx.stroke();

      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCanopyClusterTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Cluster of overlapping glossy tropical canopy leaves
  const leaves = 18;
  for (let i = 0; i < leaves; i++) {
    const ang = (i / leaves) * Math.PI * 2 + (i % 3) * 0.25;
    const dist = 24 + (i % 4) * 16;
    const cx = size * 0.5 + Math.cos(ang) * dist;
    const cy = size * 0.5 + Math.sin(ang) * dist;
    const len = 42 + (i % 3) * 14;
    const wid = 18 + (i % 2) * 7;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const shade = 0.78 + (i % 5) * 0.06;
    ctx.fillStyle = `rgb(${Math.round(38 * shade)}, ${Math.round(92 * shade)}, ${Math.round(34 * shade)})`;
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, 0);
    ctx.quadraticCurveTo(0, -wid, len * 0.6, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.45, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(130, 185, 92, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-len * 0.35, 0);
    ctx.lineTo(len * 0.48, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(5, 10, 7, 0.78)');
  grad.addColorStop(0.5, 'rgba(6, 12, 8, 0.35)');
  grad.addColorStop(1, 'rgba(6, 12, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

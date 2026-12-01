import * as THREE from 'three';
import { ResolvedQuality, SCENE_SEED } from '../data/nestData';
import { periodicFbm2, periodicNoise2 } from './seed';

export interface BacklightUniforms {
  uBackLightDir: { value: THREE.Vector3 };
  uBackLightColor: { value: THREE.Color };
  uKeyLightDir: { value: THREE.Vector3 };
  uKeyLightColor: { value: THREE.Color };
}

export interface NestMaterialLibrary {
  bark: THREE.MeshStandardMaterial;
  cutWood: THREE.MeshStandardMaterial;
  cutRings: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
  batumen: THREE.MeshPhysicalMaterial;
  involucrum: THREE.MeshPhysicalMaterial;
  entranceTube: THREE.MeshPhysicalMaterial;
  broodCapped: THREE.MeshPhysicalMaterial;
  broodOpen: THREE.MeshPhysicalMaterial;
  broodLarvalFood: THREE.MeshPhysicalMaterial;
  honeyPot: THREE.MeshPhysicalMaterial;
  pollenPot: THREE.MeshPhysicalMaterial;
  liquidHoney: THREE.MeshPhysicalMaterial;
  pollenMass: THREE.MeshStandardMaterial;
  plinth: THREE.MeshStandardMaterial;
  plinthBrass: THREE.MeshStandardMaterial;
  beeBody: THREE.MeshStandardMaterial;
  beeWing: THREE.MeshPhysicalMaterial;
  allMaterials: THREE.Material[];
  allTextures: THREE.Texture[];
  backlightUniforms: BacklightUniforms;
  dispose: () => void;
}

interface GeneratedMaps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function buildNormalAndRoughness(
  size: number,
  heightAt: (u: number, v: number) => number,
  colorAt: (u: number, v: number, h: number) => [number, number, number],
  roughnessAt: (u: number, v: number, h: number) => number,
  normalStrength: number,
  anisotropy: number,
  repeat: [number, number] = [1, 1],
): GeneratedMaps {
  const heights = new Float32Array(size * size);
  const albedoData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const h = heightAt(u, v);
      heights[idx] = h;

      const [r, g, b] = colorAt(u, v, h);
      albedoData[idx * 4] = Math.max(0, Math.min(255, Math.round(r)));
      albedoData[idx * 4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albedoData[idx * 4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
      albedoData[idx * 4 + 3] = 255;

      const rough = Math.max(0.04, Math.min(1.0, roughnessAt(u, v, h)));
      const rv = Math.round(rough * 255);
      roughData[idx * 4] = rv;
      roughData[idx * 4 + 1] = rv;
      roughData[idx * 4 + 2] = rv;
      roughData[idx * 4 + 3] = 255;
    }
  }

  // Central-difference tangent-space normal map
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dhdx = (heights[y * size + xp] - heights[y * size + xm]) * normalStrength;
      const dhdy = (heights[yp * size + x] - heights[ym * size + x]) * normalStrength;

      let nx = -dhdx;
      let ny = -dhdy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const configureTex = (
    data: Uint8Array,
    isColor: boolean,
  ): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = anisotropy;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(albedoData, true),
    normalMap: configureTex(normalData, false),
    roughnessMap: configureTex(roughData, false),
  };
}

/**
 * Injects warm subsurface/backlit translucency into MeshPhysicalMaterial without
 * triggering a full-scene transmission pass.
 */
function applyCerumenSubsurface(
  material: THREE.MeshPhysicalMaterial,
  uniforms: BacklightUniforms,
  scatterColorHex: number,
  scatterStrength: number,
  wrapAmount: number,
) {
  const scatterColor = new THREE.Color(scatterColorHex);
  material.customProgramCacheKey = () =>
    `cerumen-sss-${scatterColorHex.toString(16)}-${scatterStrength.toFixed(2)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBackLightDir = uniforms.uBackLightDir;
    shader.uniforms.uBackLightColor = uniforms.uBackLightColor;
    shader.uniforms.uKeyLightDir = uniforms.uKeyLightDir;
    shader.uniforms.uKeyLightColor = uniforms.uKeyLightColor;
    shader.uniforms.uScatterColor = { value: scatterColor };
    shader.uniforms.uScatterStrength = { value: scatterStrength };
    shader.uniforms.uWrapAmount = { value: wrapAmount };

    shader.fragmentShader =
      `
      uniform vec3 uBackLightDir;
      uniform vec3 uBackLightColor;
      uniform vec3 uKeyLightDir;
      uniform vec3 uKeyLightColor;
      uniform vec3 uScatterColor;
      uniform float uScatterStrength;
      uniform float uWrapAmount;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 viewDirW = normalize(vViewPosition);
      vec3 nW = normalize(normal);
      // Convert view-space normal approximation using viewDir/light dirs in world via dot heuristics:
      // Actually vViewPosition and normal are in view space; approximate rim + backlit using viewMatrix
      vec3 backDirV = normalize((viewMatrix * vec4(uBackLightDir, 0.0)).xyz);
      vec3 keyDirV = normalize((viewMatrix * vec4(uKeyLightDir, 0.0)).xyz);
      float backScatter = pow(clamp(dot(viewDirW, -backDirV + nW * 0.35), 0.0, 1.0), 2.2);
      float keyTrans = pow(clamp(dot(viewDirW, -keyDirV + nW * 0.4), 0.0, 1.0), 2.4);
      float rimWrap = pow(1.0 - abs(dot(nW, viewDirW)), 1.6);
      vec3 sssGlow = uScatterColor * (
        backScatter * uBackLightColor * uScatterStrength +
        keyTrans * uKeyLightColor * (uScatterStrength * 0.55) +
        rimWrap * (uKeyLightColor + uBackLightColor) * uWrapAmount
      );
      gl_FragColor.rgb += sssGlow * diffuseColor.rgb;
      #include <dithering_fragment>
      `,
    );
  };
}

export function createNestMaterialLibrary(
  quality: ResolvedQuality,
  maxAnisotropy: number,
): NestMaterialLibrary {
  const aniso = quality === 'baixa' ? 2 : Math.min(8, maxAnisotropy);
  const heroTexSize = quality === 'alta' ? 512 : 256; // Fast generation, crisp periodic detail
  const stdTexSize = quality === 'alta' ? 384 : 256;
  const allTextures: THREE.Texture[] = [];
  const allMaterials: THREE.Material[] = [];

  const backlightUniforms: BacklightUniforms = {
    uBackLightDir: { value: new THREE.Vector3(-0.5, 0.6, -0.6).normalize() },
    uBackLightColor: { value: new THREE.Color('#ffbe66') },
    uKeyLightDir: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
    uKeyLightColor: { value: new THREE.Color('#fff4df') },
  };

  // 1. Bark texture (deep vertical ridges + lichen patches + pores)
  const barkMaps = buildNormalAndRoughness(
    heroTexSize,
    (u, v) => {
      const warp = periodicFbm2(u, v, 4, 4, 3, SCENE_SEED + 1) * 0.14;
      const ridge = Math.abs(Math.sin((u * 14 + warp * 8) * Math.PI * 2));
      const furrow = Math.pow(ridge, 1.7) * 0.55;
      const fine = periodicFbm2(u, v, 16, 16, 3, SCENE_SEED + 7) * 0.35;
      const micro = periodicNoise2(u, v, 48, 48, SCENE_SEED + 13) * 0.1;
      return furrow + fine + micro;
    },
    (u, v, h) => {
      const lichen = periodicFbm2(u, v, 6, 6, 3, SCENE_SEED + 21);
      const isLichen = Math.max(0, (lichen - 0.61) * 4.2);
      const baseR = 64 + h * 46;
      const baseG = 50 + h * 36;
      const baseB = 38 + h * 26;
      return [
        baseR * (1 - isLichen * 0.4) + 114 * isLichen * 0.4,
        baseG * (1 - isLichen * 0.4) + 124 * isLichen * 0.4,
        baseB * (1 - isLichen * 0.4) + 86 * isLichen * 0.4,
      ];
    },
    (_u, _v, h) => 0.86 + (1 - h) * 0.12,
    4.6,
    aniso,
    [2, 2],
  );
  allTextures.push(barkMaps.map, barkMaps.normalMap, barkMaps.roughnessMap);

  const bark = new THREE.MeshStandardMaterial({
    map: barkMaps.map,
    normalMap: barkMaps.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: barkMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
  });

  // 2. Cut wood (longitudinal fibers, vessels, heartwood-sapwood transition)
  const woodMaps = buildNormalAndRoughness(
    heroTexSize,
    (u, v) => {
      const grain = periodicFbm2(u, v, 18, 4, 3, SCENE_SEED + 31);
      const pores = periodicNoise2(u, v, 40, 12, SCENE_SEED + 37);
      const fine = periodicNoise2(u, v, 64, 64, SCENE_SEED + 41);
      return grain * 0.6 + pores * 0.28 + fine * 0.12;
    },
    (u, _v, h) => {
      const streak = periodicFbm2(u, 0.25, 10, 2, 2, SCENE_SEED + 43);
      return [
        134 + h * 48 + streak * 18,
        96 + h * 36 + streak * 12,
        60 + h * 24 + streak * 8,
      ];
    },
    (_u, _v, h) => 0.78 + (1 - h) * 0.16,
    2.4,
    aniso,
    [2, 2],
  );
  allTextures.push(woodMaps.map, woodMaps.normalMap, woodMaps.roughnessMap);

  const cutWood = new THREE.MeshStandardMaterial({
    map: woodMaps.map,
    normalMap: woodMaps.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: woodMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
  });

  // 3. Concentric wood growth rings (top/bottom cut planes)
  const ringsMaps = buildNormalAndRoughness(
    stdTexSize,
    (u, v) => {
      const dx = u - 0.5;
      const dy = v - 0.5;
      const r = Math.hypot(dx, dy) * 18;
      const wobble = periodicFbm2(u, v, 6, 6, 3, SCENE_SEED + 51) * 1.4;
      const ring = 0.5 + 0.5 * Math.sin((r + wobble) * Math.PI * 2);
      const ray = periodicNoise2(Math.atan2(dy, dx) / (Math.PI * 2) + 0.5, r * 0.1, 32, 4, SCENE_SEED + 53);
      return ring * 0.65 + ray * 0.35;
    },
    (u, v, h) => {
      const dist = Math.hypot(u - 0.5, v - 0.5) * 2.0;
      const heart = Math.max(0, 1 - dist * 1.1);
      return [
        158 - heart * 36 + h * 32,
        118 - heart * 34 + h * 26,
        74 - heart * 26 + h * 18,
      ];
    },
    (_u, _v, h) => 0.76 + (1 - h) * 0.18,
    1.8,
    aniso,
  );
  allTextures.push(ringsMaps.map, ringsMaps.normalMap, ringsMaps.roughnessMap);

  const cutRings = new THREE.MeshStandardMaterial({
    map: ringsMaps.map,
    normalMap: ringsMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: ringsMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
  });

  // 4. Cerumen / Involucrum wax texture (crinkled organic granules & thin resin veins)
  const waxMaps = buildNormalAndRoughness(
    heroTexSize,
    (u, v) => {
      const folds = periodicFbm2(u, v, 6, 6, 4, SCENE_SEED + 61);
      const granules = periodicNoise2(u, v, 32, 32, SCENE_SEED + 67);
      const pores = periodicNoise2(u, v, 56, 56, SCENE_SEED + 71);
      return folds * 0.62 + granules * 0.25 + pores * 0.13;
    },
    (_u, _v, h) => [
      184 + h * 48,
      128 + h * 40,
      46 + h * 24,
    ],
    (_u, _v, h) => 0.44 + (1 - h) * 0.24,
    2.6,
    aniso,
    [2, 2],
  );
  allTextures.push(waxMaps.map, waxMaps.normalMap, waxMaps.roughnessMap);

  const involucrum = new THREE.MeshPhysicalMaterial({
    map: waxMaps.map,
    normalMap: waxMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: waxMaps.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    sheen: 0.45,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#f4cb77'),
    clearcoat: quality === 'baixa' ? 0.0 : 0.14,
    clearcoatRoughness: 0.48,
    side: THREE.DoubleSide,
  });
  applyCerumenSubsurface(involucrum, backlightUniforms, 0xe89c2e, 0.82, 0.18);

  // 5. Entrance tube (pale dusty ochre-brown perforated cerumen with granular micro-relief)
  const tubeMaps = buildNormalAndRoughness(
    heroTexSize,
    (u, v) => {
      const cells = periodicFbm2(u, v, 10, 10, 4, SCENE_SEED + 81);
      const granules = periodicNoise2(u, v, 44, 44, SCENE_SEED + 83);
      return cells * 0.65 + granules * 0.35;
    },
    (_u, _v, h) => [
      198 + h * 42,
      152 + h * 36,
      74 + h * 26,
    ],
    (_u, _v, h) => 0.52 + (1 - h) * 0.26,
    3.2,
    aniso,
    [2, 2],
  );
  allTextures.push(tubeMaps.map, tubeMaps.normalMap, tubeMaps.roughnessMap);

  const entranceTube = new THREE.MeshPhysicalMaterial({
    map: tubeMaps.map,
    normalMap: tubeMaps.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: tubeMaps.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#f6d799'),
    side: THREE.DoubleSide,
  });
  applyCerumenSubsurface(entranceTube, backlightUniforms, 0xf2ad42, 0.92, 0.22);

  // 6. Batumen (dark hardened propolis/resin barrier)
  const batumenMaps = buildNormalAndRoughness(
    stdTexSize,
    (u, v) => {
      const lump = periodicFbm2(u, v, 7, 7, 4, SCENE_SEED + 91);
      const micro = periodicNoise2(u, v, 36, 36, SCENE_SEED + 97);
      return lump * 0.76 + micro * 0.24;
    },
    (_u, _v, h) => [
      44 + h * 32,
      30 + h * 20,
      20 + h * 14,
    ],
    (_u, _v, h) => 0.36 + (1 - h) * 0.3,
    3.1,
    aniso,
    [2, 2],
  );
  allTextures.push(batumenMaps.map, batumenMaps.normalMap, batumenMaps.roughnessMap);

  const batumen = new THREE.MeshPhysicalMaterial({
    map: batumenMaps.map,
    normalMap: batumenMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: batumenMaps.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    clearcoat: quality === 'baixa' ? 0.0 : 0.28,
    clearcoatRoughness: 0.42,
  });

  // 7. Brood cells (mature pupal caps vs open cells vs larval food)
  const broodCapped = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d29a42'),
    normalMap: tubeMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color('#f7d89c'),
  });
  applyCerumenSubsurface(broodCapped, backlightUniforms, 0xdfa23a, 0.45, 0.12);

  const broodOpen = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#8f5c20'),
    normalMap: waxMaps.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: quality === 'baixa' ? 0.0 : 0.2,
    clearcoatRoughness: 0.35,
  });
  applyCerumenSubsurface(broodOpen, backlightUniforms, 0xc87d22, 0.45, 0.1);

  const broodLarvalFood = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8b85a'),
    roughness: 0.22,
    metalness: 0.0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });

  // 8. Honey pots & Pollen pots
  const honeyPot = new THREE.MeshPhysicalMaterial({
    map: waxMaps.map,
    normalMap: waxMaps.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: new THREE.Color('#d48e2a'),
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: quality === 'baixa' ? 0.0 : 0.35,
    clearcoatRoughness: 0.28,
  });
  applyCerumenSubsurface(honeyPot, backlightUniforms, 0xffaa2b, 0.95, 0.22);

  const pollenPot = new THREE.MeshPhysicalMaterial({
    map: tubeMaps.map,
    normalMap: tubeMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: new THREE.Color('#aa742a'),
    roughness: 0.66,
    metalness: 0.0,
    sheen: 0.2,
    sheenRoughness: 0.8,
  });
  applyCerumenSubsurface(pollenPot, backlightUniforms, 0xd48e32, 0.36, 0.1);

  const liquidHoney = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c97a12'),
    emissive: new THREE.Color('#4a2100'),
    emissiveIntensity: 0.25,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const pollenMass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dfb038'),
    normalMap: tubeMaps.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.92,
    metalness: 0.0,
  });

  // 9. Moss tufts at trunk base
  const moss = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4d6836'),
    normalMap: tubeMaps.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
    metalness: 0.0,
  });

  // 10. Museum bench plinth (dark honed slate + brass scale inlay)
  const plinthMaps = buildNormalAndRoughness(
    stdTexSize,
    (u, v) => periodicFbm2(u, v, 8, 8, 3, SCENE_SEED + 111),
    (_u, _v, h) => [34 + h * 14, 36 + h * 14, 34 + h * 13],
    (_u, _v, h) => 0.56 + (1 - h) * 0.22,
    1.1,
    aniso,
  );
  allTextures.push(plinthMaps.map, plinthMaps.normalMap, plinthMaps.roughnessMap);

  const plinth = new THREE.MeshStandardMaterial({
    map: plinthMaps.map,
    normalMap: plinthMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: plinthMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
  });

  const plinthBrass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b69254'),
    roughness: 0.34,
    metalness: 0.85,
  });

  // 11. Bees (Tetragonisca angustula) - vertex-colored body + iridescent translucent wings
  const beeBody = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.05,
  });

  const beeWing = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef4f8'),
    roughness: 0.14,
    metalness: 0.0,
    transparent: true,
    opacity: 0.42,
    iridescence: quality === 'baixa' ? 0.0 : 0.7,
    iridescenceIOR: 1.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  allMaterials.push(
    bark,
    cutWood,
    cutRings,
    moss,
    batumen,
    involucrum,
    entranceTube,
    broodCapped,
    broodOpen,
    broodLarvalFood,
    honeyPot,
    pollenPot,
    liquidHoney,
    pollenMass,
    plinth,
    plinthBrass,
    beeBody,
    beeWing,
  );

  return {
    bark,
    cutWood,
    cutRings,
    moss,
    batumen,
    involucrum,
    entranceTube,
    broodCapped,
    broodOpen,
    broodLarvalFood,
    honeyPot,
    pollenPot,
    liquidHoney,
    pollenMass,
    plinth,
    plinthBrass,
    beeBody,
    beeWing,
    allMaterials,
    allTextures,
    backlightUniforms,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      allTextures.forEach((t) => t.dispose());
    },
  };
}

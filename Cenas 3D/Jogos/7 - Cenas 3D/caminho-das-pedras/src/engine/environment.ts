import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createContactShadowTexture,
  createSeededRandom,
  generateSurfacePbr,
  type ProceduralPbrMaps,
} from './pbr.ts';
import { WORKSPACE_BOUNDS } from './config.ts';
import type { GallerySnapshot } from './types.ts';
import { buildStoneAsset } from './stoneFactory.ts';
import { STONE_ARCHETYPES } from './config.ts';

export interface EnvironmentRig {
  group: THREE.Group;
  /** Raycastable static support surfaces (plinth top, shore top, gallery tops) */
  supportMeshes: THREE.Mesh[];
  /** Individual named support descriptors */
  supportLabels: Map<THREE.Object3D, { label: string; center: THREE.Vector3; radius: number }>;
  /** Update per-frame animations (water ripples, reeds wind, motes, lantern) */
  update: (
    elapsed: number,
    options: { reducedMotion: boolean; reducedParticles: boolean; particleMultiplier: number },
  ) => void;
  /** Update lighting-driven uniforms (sky, water tint, lantern glow) */
  applyLighting: (params: {
    skyTop: THREE.Color;
    skyHorizon: THREE.Color;
    sunDir: THREE.Vector3;
    sunColor: THREE.Color;
    waterTint: THREE.Color;
    lanternEmissive: number;
  }) => void;
  /** Rebuild miniature sculptures on gallery pedestals from saved snapshots */
  syncGalleryMiniatures: (snapshots: GallerySnapshot[]) => void;
  dispose: () => void;
}

function makeContactShadowPlane(
  tex: THREE.CanvasTexture,
  width: number,
  depth: number,
  opacity = 0.48,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.noAO = true;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

export function buildSanctuaryEnvironment(anisotropy = 4): EnvironmentRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const supportMeshes: THREE.Mesh[] = [];
  const supportLabels = new Map<
    THREE.Object3D,
    { label: string; center: THREE.Vector3; radius: number }
  >();

  const contactTex = createContactShadowTexture(256);
  disposables.push(contactTex);

  // 1. Procedural PBR Surface Maps
  const sandPbr: ProceduralPbrMaps = generateSurfacePbr({
    size: 512,
    seed: 17,
    baseHex: '#cfc5b4',
    secondaryHex: '#b8ac98',
    roughnessBase: 0.9,
    roughnessSpread: 0.14,
    normalStrength: 1.8,
    pattern: 'sand',
    anisotropy,
  });
  sandPbr.map.repeat.set(10, 10);
  sandPbr.normalMap.repeat.set(10, 10);
  sandPbr.roughnessMap.repeat.set(10, 10);
  disposables.push(sandPbr);

  const slatePbr: ProceduralPbrMaps = generateSurfacePbr({
    size: 512,
    seed: 43,
    baseHex: '#4a5054',
    secondaryHex: '#33383b',
    roughnessBase: 0.62,
    roughnessSpread: 0.22,
    normalStrength: 1.7,
    pattern: 'slate',
    anisotropy,
  });
  slatePbr.map.repeat.set(2, 2);
  slatePbr.normalMap.repeat.set(2, 2);
  slatePbr.roughnessMap.repeat.set(2, 2);
  disposables.push(slatePbr);

  const woodPbr: ProceduralPbrMaps = generateSurfacePbr({
    size: 512,
    seed: 89,
    baseHex: '#735c47',
    secondaryHex: '#524030',
    roughnessBase: 0.84,
    roughnessSpread: 0.16,
    normalStrength: 1.9,
    pattern: 'wood',
    anisotropy,
  });
  woodPbr.map.repeat.set(2, 1);
  woodPbr.normalMap.repeat.set(2, 1);
  woodPbr.roughnessMap.repeat.set(2, 1);
  disposables.push(woodPbr);

  const mossPbr: ProceduralPbrMaps = generateSurfacePbr({
    size: 256,
    seed: 131,
    baseHex: '#55694e',
    secondaryHex: '#3e4f39',
    roughnessBase: 0.92,
    roughnessSpread: 0.12,
    normalStrength: 1.6,
    pattern: 'moss',
    anisotropy,
  });
  disposables.push(mossPbr);

  // Shared materials
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandPbr.map,
    normalMap: sandPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: sandPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    map: slatePbr.map,
    normalMap: slatePbr.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: slatePbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.75,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: woodPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#9c7e54',
    roughness: 0.34,
    metalness: 0.84,
    envMapIntensity: 1.0,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    map: mossPbr.map,
    normalMap: mossPbr.normalMap,
    roughnessMap: mossPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.4,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    map: slatePbr.map,
    normalMap: slatePbr.normalMap,
    color: '#a39f96',
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });
  const cordMat = new THREE.MeshStandardMaterial({
    color: '#8f7d62',
    roughness: 0.94,
    metalness: 0.0,
  });
  disposables.push(sandMat, slateMat, woodMat, bronzeMat, mossMat, graniteMat, cordMat);

  // 2. Sky Dome (Procedural Atmospheric Shader)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#8fb4c9') },
    uHorizonColor: { value: new THREE.Color('#e6dfd1') },
    uSunDir: { value: new THREE.Vector3(0.6, 0.5, 0.4).normalize() },
    uSunColor: { value: new THREE.Color('#fff0d6') },
  };
  const skyGeo = new THREE.SphereGeometry(58, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));
        float sunDot = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 28.0) * 0.25;
        col += uSunColor * pow(sunDot, 260.0) * 0.75;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.userData.noAO = true;
  group.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // 3. Sculpted Riverbank Terrain (28m x 28m)
  const terrainGeo = new THREE.PlaneGeometry(32, 32, 72, 72);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);

    // Keep central workspace flat around Y = 0
    const distFromWork = Math.max(0, Math.hypot(x * 0.68, z * 0.95) - 3.6);
    // Stream channel dips down behind z < -2.3 and front-right z > 3.2
    const streamDip =
      z < -2.0
        ? -0.45 * THREE.MathUtils.smoothstep(-z, 2.0, 4.4)
        : 0;
    // Outer natural embankment rises far away for horizon framing
    const farRise =
      distFromWork > 4.5
        ? Math.pow(distFromWork - 4.5, 1.32) * 0.11 +
          Math.sin(x * 0.45) * Math.cos(z * 0.45) * 0.25
        : 0;

    // Gentle shore contour near the water edge
    const bankSlope = z < -1.2 && z >= -2.0 ? -0.06 * THREE.MathUtils.smoothstep(-z, 1.2, 2.0) : 0;

    const y = Math.max(-0.55, streamDip + bankSlope + farRise);
    posAttr.setY(i, y);
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, sandMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo);

  // Distant mossy hills ring (horizon depth silhouettes)
  const hillGeo = new THREE.ConeGeometry(4.2, 2.4, 9);
  const hillConfigs: [number, number, number, number, number][] = [
    [-12, -0.4, -14, 1.4, 0.9],
    [-4, -0.3, -16, 1.8, 1.15],
    [6, -0.4, -15, 1.6, 1.0],
    [13, -0.3, -12, 1.3, 0.85],
    [-15, -0.2, -5, 1.2, 0.9],
    [15, -0.2, -3, 1.3, 0.95],
  ];
  for (const [hx, hy, hz, sx, sy] of hillConfigs) {
    const hill = new THREE.Mesh(hillGeo, mossMat);
    hill.position.set(hx, hy + sy * 1.1, hz);
    hill.scale.set(sx, sy, sx * 0.85);
    hill.rotation.y = hx * 0.3;
    hill.userData.noAO = true;
    group.add(hill);
  }
  disposables.push(hillGeo);

  // 4. Flowing Stream Water (onBeforeCompile ripples + Fresnel sky sheen)
  const waterUniforms = {
    uTime: { value: 0 },
    uTint: { value: new THREE.Color('#4f6d73') },
    uSkyHorizon: { value: new THREE.Color('#e6dfd1') },
  };
  const waterGeo = new THREE.PlaneGeometry(34, 16, 64, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#4f6d73',
    roughness: 0.1,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.84,
    envMapIntensity: 1.15,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uTint = waterUniforms.uTint;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        varying vec2 vWaterUv;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vWaterUv = uv;
        float wave1 = sin(transformed.x * 2.1 + uTime * 0.9) * 0.012;
        float wave2 = cos(transformed.z * 3.4 - uTime * 0.7) * 0.008;
        transformed.y += wave1 + wave2;
        `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uTint;
        uniform float uTime;
        varying vec2 vWaterUv;
        `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float shimmer = sin(vWaterUv.x * 48.0 + uTime * 1.4) * cos(vWaterUv.y * 28.0 - uTime * 1.1);
        float bands = sin(vWaterUv.y * 110.0 + sin(vWaterUv.x * 14.0 + uTime * 0.2) * 1.8 - uTime * 0.35);
        float flecks = sin(vWaterUv.x * 31.0 + vWaterUv.y * 8.0);
        float glints = pow(max(0.0, bands), 12.0) * smoothstep(0.35, 0.9, flecks * flecks);
        diffuseColor.rgb = uTint + vec3(0.03) * shimmer + vec3(0.055, 0.065, 0.060) * glints;
        `,
      );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, WORKSPACE_BOUNDS.waterLevelY, -9.8);
  waterMesh.receiveShadow = true;
  waterMesh.userData.noAO = true;
  group.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // 5. ZONA 1: Margem (Shore Supply Tray — 5-part composite group)
  const shoreGroup = new THREE.Group();
  shoreGroup.position.set(
    WORKSPACE_BOUNDS.shoreCenter[0],
    0,
    WORKSPACE_BOUNDS.shoreCenter[2],
  );

  const shoreShadow = makeContactShadowPlane(contactTex, 2.0, 2.65, 0.42);
  shoreShadow.position.y = 0.008;
  shoreGroup.add(shoreShadow);

  const skidGeo = new RoundedBoxGeometry(1.42, 0.06, 0.14, 3, 0.02);
  for (const sz of [-0.82, 0.82]) {
    const skid = new THREE.Mesh(skidGeo, woodMat);
    skid.position.set(0, 0.03, sz);
    skid.castShadow = true;
    skid.receiveShadow = true;
    shoreGroup.add(skid);
  }

  const trayFrameGeo = new RoundedBoxGeometry(1.56, 0.1, 2.28, 3, 0.025);
  const trayFrame = new THREE.Mesh(trayFrameGeo, woodMat);
  trayFrame.position.set(0, 0.09, 0);
  trayFrame.castShadow = true;
  trayFrame.receiveShadow = true;
  shoreGroup.add(trayFrame);

  // Woven cord bindings at corners
  const cordGeo = new THREE.TorusGeometry(0.055, 0.012, 8, 16);
  for (const [cx, cz] of [
    [-0.68, -0.82],
    [0.68, -0.82],
    [-0.68, 0.82],
    [0.68, 0.82],
  ]) {
    const cord = new THREE.Mesh(cordGeo, cordMat);
    cord.position.set(cx, 0.06, cz);
    cord.rotation.y = Math.PI / 2;
    shoreGroup.add(cord);
  }

  // Recessed sand bed inside tray (support surface at Y = 0.142)
  const traySandGeo = new RoundedBoxGeometry(1.4, 0.04, 2.1, 2, 0.015);
  const traySandMesh = new THREE.Mesh(traySandGeo, sandMat);
  traySandMesh.position.set(0, 0.125, 0);
  traySandMesh.receiveShadow = true;
  shoreGroup.add(traySandMesh);

  supportMeshes.push(traySandMesh);
  supportLabels.set(traySandMesh, {
    label: 'Bancada da Margem',
    center: new THREE.Vector3(WORKSPACE_BOUNDS.shoreCenter[0], 0.145, WORKSPACE_BOUNDS.shoreCenter[2]),
    radius: 0.72,
  });

  group.add(shoreGroup);
  disposables.push(skidGeo, trayFrameGeo, cordGeo, traySandGeo);

  // 6. ZONA 2: Plataforma de Equilíbrio (6-part composite central plinth)
  const plinthGroup = new THREE.Group();
  plinthGroup.position.set(0, 0, 0);

  const plinthShadow = makeContactShadowPlane(contactTex, 2.75, 2.75, 0.5);
  plinthShadow.position.y = 0.008;
  plinthGroup.add(plinthShadow);

  // Stone footing
  const footingGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.08, 36);
  const footing = new THREE.Mesh(footingGeo, graniteMat);
  footing.position.y = 0.04;
  footing.castShadow = true;
  footing.receiveShadow = true;
  plinthGroup.add(footing);

  // Weathered timber collar
  const collarGeo = new THREE.TorusGeometry(1.13, 0.042, 12, 48);
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, woodMat);
  collar.position.y = 0.095;
  collar.castShadow = true;
  collar.receiveShadow = true;
  plinthGroup.add(collar);

  // Main slate balancing slab (top Y = 0.16)
  const slabGeo = new THREE.CylinderGeometry(
    WORKSPACE_BOUNDS.plinthRadius,
    WORKSPACE_BOUNDS.plinthRadius * 1.02,
    0.09,
    48,
  );
  const slabMesh = new THREE.Mesh(slabGeo, slateMat);
  slabMesh.position.y = 0.115;
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  plinthGroup.add(slabMesh);

  // Thin recessed bronze alignment ring flush on top
  const bronzeRingGeo = new THREE.RingGeometry(0.46, 0.485, 48);
  bronzeRingGeo.rotateX(-Math.PI / 2);
  const bronzeRing = new THREE.Mesh(bronzeRingGeo, bronzeMat);
  bronzeRing.position.y = 0.161;
  bronzeRing.receiveShadow = true;
  plinthGroup.add(bronzeRing);

  // Small center origin dot inlay
  const bronzeDotGeo = new THREE.CircleGeometry(0.025, 24);
  bronzeDotGeo.rotateX(-Math.PI / 2);
  const bronzeDot = new THREE.Mesh(bronzeDotGeo, bronzeMat);
  bronzeDot.position.y = 0.161;
  plinthGroup.add(bronzeDot);

  supportMeshes.push(slabMesh);
  supportLabels.set(slabMesh, {
    label: 'Plataforma de Equilíbrio',
    center: new THREE.Vector3(0, 0.16, 0),
    radius: WORKSPACE_BOUNDS.plinthRadius * 0.94,
  });

  group.add(plinthGroup);
  disposables.push(footingGeo, collarGeo, slabGeo, bronzeRingGeo, bronzeDotGeo);

  // Stepping stones linking Margem -> Plataforma -> Galeria
  const steppingGeo = new RoundedBoxGeometry(0.56, 0.08, 0.46, 3, 0.03);
  const stepPositions: [number, number, number][] = [
    [-1.48, 0.03, 0.25],
    [1.62, 0.03, -0.22],
    [2.12, 0.03, 0.35],
  ];
  for (const [sx, sy, sz] of stepPositions) {
    const step = new THREE.Mesh(steppingGeo, graniteMat);
    step.position.set(sx, sy, sz);
    step.rotation.y = sx * 0.4;
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }
  disposables.push(steppingGeo);

  // 7. ZONA 3: Galeria (3 multi-part pedestals + Stone Lantern + Miniature Cairns)
  const galleryGroup = new THREE.Group();
  const galleryPedSpecs: { pos: [number, number, number]; height: number; name: string }[] = [
    { pos: [2.85, 0, -0.75], height: 0.24, name: 'Pedestal da Galeria I' },
    { pos: [3.55, 0, 0.05], height: 0.28, name: 'Pedestal da Galeria II' },
    { pos: [2.95, 0, 0.85], height: 0.22, name: 'Pedestal da Galeria III' },
  ];

  const pedBaseGeo = new RoundedBoxGeometry(0.76, 0.06, 0.76, 2, 0.02);
  const pedCapGeo = new RoundedBoxGeometry(0.72, 0.06, 0.72, 2, 0.02);
  const pedMossGeo = new THREE.TorusGeometry(0.36, 0.03, 8, 24);
  pedMossGeo.rotateX(Math.PI / 2);
  disposables.push(pedBaseGeo, pedCapGeo, pedMossGeo);

  const miniatureAnchors: THREE.Group[] = [];

  for (const spec of galleryPedSpecs) {
    const ped = new THREE.Group();
    ped.position.set(spec.pos[0], 0, spec.pos[2]);

    const pShadow = makeContactShadowPlane(contactTex, 1.05, 1.05, 0.44);
    pShadow.position.y = 0.008;
    ped.add(pShadow);

    const pBase = new THREE.Mesh(pedBaseGeo, graniteMat);
    pBase.position.y = 0.03;
    pBase.castShadow = true;
    pBase.receiveShadow = true;
    ped.add(pBase);

    const colGeo = new RoundedBoxGeometry(0.54, spec.height - 0.1, 0.54, 2, 0.02);
    const col = new THREE.Mesh(colGeo, graniteMat);
    col.position.y = 0.06 + (spec.height - 0.1) * 0.5;
    col.castShadow = true;
    col.receiveShadow = true;
    ped.add(col);
    disposables.push(colGeo);

    const cap = new THREE.Mesh(pedCapGeo, slateMat);
    cap.position.y = spec.height - 0.03;
    cap.castShadow = true;
    cap.receiveShadow = true;
    ped.add(cap);

    const mossCollar = new THREE.Mesh(pedMossGeo, mossMat);
    mossCollar.position.y = 0.06;
    ped.add(mossCollar);

    supportMeshes.push(cap);
    supportLabels.set(cap, {
      label: spec.name,
      center: new THREE.Vector3(spec.pos[0], spec.height, spec.pos[2]),
      radius: 0.34,
    });

    const anchor = new THREE.Group();
    anchor.position.y = spec.height;
    ped.add(anchor);
    miniatureAnchors.push(anchor);

    galleryGroup.add(ped);
  }

  // Curated static cairn example on Pedestal I (non-interactive contemplation reference)
  const sampleAnchor = miniatureAnchors[0];
  const sampleSpecs: { arch: keyof typeof STONE_ARCHETYPES; y: number; scale: number; rotY: number }[] = [
    { arch: 'base_arenito', y: 0.06, scale: 0.62, rotY: 0.2 },
    { arch: 'laje_rio', y: 0.16, scale: 0.56, rotY: 0.8 },
    { arch: 'pedra_quartzo', y: 0.24, scale: 0.52, rotY: -0.4 },
  ];
  for (let i = 0; i < sampleSpecs.length; i++) {
    const s = sampleSpecs[i];
    const asset = buildStoneAsset(STONE_ARCHETYPES[s.arch], 900 + i, anisotropy);
    const m = new THREE.Mesh(asset.geometry, asset.material);
    m.position.y = s.y;
    m.scale.setScalar(s.scale);
    m.rotation.y = s.rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    sampleAnchor.add(m);
    disposables.push(asset);
  }

  // Stone Lantern (Tōrō) — 6-part composite
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(3.5, 0, -1.25);

  const lanternShadow = makeContactShadowPlane(contactTex, 0.85, 0.85, 0.45);
  lanternShadow.position.y = 0.008;
  lanternGroup.add(lanternShadow);

  const lBaseGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.14, 6);
  const lPostGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.48, 8);
  const lPlatformGeo = new RoundedBoxGeometry(0.36, 0.08, 0.36, 2, 0.02);
  const lRoofGeo = new THREE.ConeGeometry(0.34, 0.2, 6);
  const lFinialGeo = new THREE.SphereGeometry(0.055, 12, 10);
  const lCoreGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8);
  const lCoreMat = new THREE.MeshStandardMaterial({
    color: '#ffb76b',
    emissive: new THREE.Color('#ff9d42'),
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });

  const lBase = new THREE.Mesh(lBaseGeo, graniteMat);
  lBase.position.y = 0.07;
  lBase.castShadow = true;
  lBase.receiveShadow = true;
  lanternGroup.add(lBase);

  const lPost = new THREE.Mesh(lPostGeo, graniteMat);
  lPost.position.y = 0.38;
  lPost.castShadow = true;
  lanternGroup.add(lPost);

  const lPlat = new THREE.Mesh(lPlatformGeo, graniteMat);
  lPlat.position.y = 0.64;
  lPlat.castShadow = true;
  lanternGroup.add(lPlat);

  const lCore = new THREE.Mesh(lCoreGeo, lCoreMat);
  lCore.position.y = 0.75;
  lanternGroup.add(lCore);

  const lRoof = new THREE.Mesh(lRoofGeo, slateMat);
  lRoof.position.y = 0.91;
  lRoof.castShadow = true;
  lanternGroup.add(lRoof);

  const lFinial = new THREE.Mesh(lFinialGeo, graniteMat);
  lFinial.position.y = 1.03;
  lanternGroup.add(lFinial);

  galleryGroup.add(lanternGroup);
  group.add(galleryGroup);
  disposables.push(
    lBaseGeo,
    lPostGeo,
    lPlatformGeo,
    lRoofGeo,
    lFinialGeo,
    lCoreGeo,
    lCoreMat,
  );

  // 8. Instanced Shoreline Pebbles (~120)
  const rand = createSeededRandom(4242);
  const pebbleGeo = new THREE.IcosahedronGeometry(0.08, 1);
  pebbleGeo.scale(1.15, 0.58, 0.95);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.82,
    metalness: 0.02,
  });
  const pebbleCount = 120;
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  pebbleInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const pebbleColors = [
    new THREE.Color('#6a6f73'),
    new THREE.Color('#8e8475'),
    new THREE.Color('#4a4e50'),
    new THREE.Color('#a89e8c'),
  ];
  for (let i = 0; i < pebbleCount; i++) {
    const px = -5.5 + rand() * 11.0;
    const pz = -2.35 + (rand() - 0.5) * 1.1;
    dummy.position.set(px, -0.02, pz);
    dummy.rotation.set(rand() * 0.25, rand() * Math.PI * 2, rand() * 0.25);
    const sc = 0.55 + rand() * 1.15;
    dummy.scale.set(sc, sc * (0.65 + rand() * 0.4), sc * (0.85 + rand() * 0.3));
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);
    pebbleInst.setColorAt(i, pebbleColors[i % pebbleColors.length]);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  pebbleInst.computeBoundingSphere();
  group.add(pebbleInst);
  disposables.push(pebbleGeo, pebbleMat);

  // 9. Instanced Riverside Reeds with Wind Sway + matching customDepthMaterial
  const reedUniforms = {
    uTime: { value: 0 },
    uWindAmp: { value: 1.0 },
  };
  const reedGeo = new THREE.ConeGeometry(0.018, 0.72, 4, 5);
  reedGeo.translate(0, 0.36, 0);
  const reedMat = new THREE.MeshStandardMaterial({
    color: '#6e7b57',
    roughness: 0.86,
    metalness: 0.0,
  });

  const applyReedWind = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = reedUniforms.uTime;
    shader.uniforms.uWindAmp = reedUniforms.uWindAmp;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uTime;\nuniform float uWindAmp;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float hFactor = clamp(position.y / 0.72, 0.0, 1.0);
        float sway = sin(uTime * 1.35 + instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 1.3) * 0.055;
        transformed.x += sway * hFactor * hFactor * uWindAmp;
        `,
      );
  };
  reedMat.onBeforeCompile = applyReedWind;

  const reedDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  reedDepthMat.onBeforeCompile = applyReedWind;

  const reedCount = 84;
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  reedInst.customDepthMaterial = reedDepthMat;
  reedInst.castShadow = true;

  const reedAnchors: [number, number][] = [
    [-4.3, -1.8],
    [-3.7, -2.0],
    [-1.4, -2.1],
    [1.8, -2.1],
    [4.1, -1.7],
    [4.4, 0.6],
    [-4.1, 1.7],
  ];
  for (let i = 0; i < reedCount; i++) {
    const cluster = reedAnchors[i % reedAnchors.length];
    const rx = cluster[0] + (rand() - 0.5) * 0.75;
    const rz = cluster[1] + (rand() - 0.5) * 0.65;
    dummy.position.set(rx, -0.04, rz);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    const sc = 0.7 + rand() * 0.75;
    dummy.scale.set(1, sc, 1);
    dummy.updateMatrix();
    reedInst.setMatrixAt(i, dummy.matrix);
  }
  reedInst.instanceMatrix.needsUpdate = true;
  reedInst.computeBoundingSphere();
  group.add(reedInst);
  disposables.push(reedGeo, reedMat, reedDepthMat);

  // Fine leaves around the existing riverside reed clusters. The small,
  // instanced blades stay away from the central work surfaces and add no
  // raycastable support or physics bodies.
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.018, 0, 0,  0.018, 0, 0,  0.025, 0.19, 0.055,
    -0.018, 0, 0,  0.025, 0.19, 0.055, -0.025, 0.19, 0.055,
    -0.025, 0.19, 0.055, 0.025, 0.19, 0.055, 0, 0.38, 0.16,
  ], 3));
  leafGeo.computeVertexNormals();
  const leafMat = new THREE.MeshStandardMaterial({ color: '#748559', roughness: 0.92, side: THREE.DoubleSide });
  const leafCount = 168;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  const leafColors = [new THREE.Color('#9a9e71'), new THREE.Color('#6d8059'), new THREE.Color('#81905e')];
  for (let i = 0; i < leafCount; i++) {
    const anchor = reedAnchors[i % reedAnchors.length];
    dummy.position.set(anchor[0] + (rand() - 0.5) * 0.8, -0.035, anchor[1] + (rand() - 0.5) * 0.7);
    dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
    const size = 0.65 + rand() * 0.8;
    dummy.scale.set(size, size, size);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, leafColors[i % leafColors.length]);
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  leaves.computeBoundingSphere();
  group.add(leaves);
  disposables.push(leafGeo, leafMat);

  // 10. Subtle Floating Sunlight Pollen/Dust Motes (GPU Points, userData.noAO)
  const moteCount = 90;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * 7.5;
    motePos[i * 3 + 1] = 0.25 + rand() * 2.1;
    motePos[i * 3 + 2] = (rand() - 0.5) * 4.5;
    moteSeeds[i] = rand() * 100;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));

  const moteUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.32 },
  };
  const moteMat = new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.28 + aSeed) * 0.18;
        p.y += cos(uTime * 0.22 + aSeed * 1.3) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(18.0 / -mv.z, 1.5, 4.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = smoothstep(0.5, 0.1, d) * uOpacity;
        gl_FragColor = vec4(0.98, 0.94, 0.85, alpha);
      }
    `,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.userData.noAO = true;
  motes.castShadow = false;
  group.add(motes);
  disposables.push(moteGeo, moteMat);

  // Dynamic miniature assets cache for gallery pedestals II & III
  let miniatureDisposables: { dispose: () => void }[] = [];

  const syncGalleryMiniatures = (snapshots: GallerySnapshot[]) => {
    for (const d of miniatureDisposables) d.dispose();
    miniatureDisposables = [];

    for (let slot = 1; slot < miniatureAnchors.length; slot++) {
      const anchor = miniatureAnchors[slot];
      while (anchor.children.length > 0) {
        anchor.remove(anchor.children[0]);
      }
      const snap = snapshots[slot - 1];
      if (!snap) continue;

      const scale = 0.42;
      for (const st of snap.stones) {
        if (st.zone !== 'plataforma') continue;
        const arch = STONE_ARCHETYPES[st.archetypeId] ?? STONE_ARCHETYPES.seixo_basalto;
        const asset = buildStoneAsset(arch, st.seed, anisotropy);
        const mesh = new THREE.Mesh(asset.geometry, asset.material);
        mesh.position.set(
          st.position[0] * scale,
          Math.max(0.04, (st.position[1] - 0.16) * scale),
          st.position[2] * scale,
        );
        mesh.quaternion.set(
          st.quaternion[0],
          st.quaternion[1],
          st.quaternion[2],
          st.quaternion[3],
        );
        mesh.scale.setScalar(scale);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        anchor.add(mesh);
        miniatureDisposables.push(asset);
      }
    }
  };

  let baseLanternEmissive = 0.35;

  return {
    group,
    supportMeshes,
    supportLabels,
    update: (elapsed, options) => {
      if (!options.reducedMotion) {
        waterUniforms.uTime.value = elapsed;
        reedUniforms.uTime.value = elapsed;
        reedUniforms.uWindAmp.value = 1.0;
        moteUniforms.uTime.value = elapsed;
        // Gentle organic lantern flicker
        lCoreMat.emissiveIntensity =
          baseLanternEmissive * (0.92 + Math.sin(elapsed * 3.1) * 0.05 + Math.cos(elapsed * 5.7) * 0.03);
      } else {
        reedUniforms.uWindAmp.value = 0.0;
        lCoreMat.emissiveIntensity = baseLanternEmissive;
      }

      motes.visible =
        !options.reducedMotion &&
        !options.reducedParticles &&
        options.particleMultiplier > 0.2;
      moteUniforms.uOpacity.value = 0.28 * options.particleMultiplier;
    },
    applyLighting: (params) => {
      skyUniforms.uTopColor.value.copy(params.skyTop);
      skyUniforms.uHorizonColor.value.copy(params.skyHorizon);
      skyUniforms.uSunDir.value.copy(params.sunDir);
      skyUniforms.uSunColor.value.copy(params.sunColor);
      waterUniforms.uTint.value.copy(params.waterTint);
      waterMat.color.copy(params.waterTint);
      baseLanternEmissive = params.lanternEmissive;
    },
    syncGalleryMiniatures,
    dispose: () => {
      for (const d of miniatureDisposables) d.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

import * as THREE from 'three';
import {
  PBRTextureSet,
  WetnessUniforms,
  WindUniforms,
  applyWetnessShader,
  applyWindShaderWithDepth,
  createCanopyClusterTexture,
  createFernFrondTexture,
} from './pbr';
import {
  createArchedFrondGeometry,
  createChanneledLeafGeometry,
  createContactShadow,
  createSculptedPetalGeometry,
  displaceRadial,
  mergeStatic,
  taperedTube,
} from './model';
import { SpecimenSnapshot } from '../types/garden';

export interface HeroDroplet {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  slideDir: THREE.Vector3;
  phase: number;
  slideT: number;
  sizeBase: number;
}

export interface HeroTadpole {
  group: THREE.Group;
  tail: THREE.Mesh;
  orbitRadius: number;
  orbitSpeed: number;
  orbitPhase: number;
  depthOffset: number;
}

export interface HeroFrog {
  group: THREE.Group;
  vocalSac: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
}

export interface HeroSpecimenRuntime {
  snapshot: SpecimenSnapshot;
  group: THREE.Group;
  worldPosition: THREE.Vector3;
  macroCameraOffset: THREE.Vector3;
  macroTargetOffset: THREE.Vector3;
  hitMesh: THREE.Mesh;
  waterMesh?: THREE.Mesh;
  waterMat?: THREE.ShaderMaterial;
  tankMinY: number;
  tankMaxY: number;
  droplets: HeroDroplet[];
  tadpoles: HeroTadpole[];
  frog?: HeroFrog;
  rippleTime: number;
  rippleStrength: number;
}

export interface FloraResult {
  group: THREE.Group;
  specimens: HeroSpecimenRuntime[];
  interactiveMeshes: THREE.Object3D[];
  triggerSplashOnSpecimen: (id: string, boostWater?: number) => void;
  update: (
    elapsed: number,
    dt: number,
    rainIntensity: number,
    irrigationOn: boolean,
    skyHorizonColor: THREE.Color,
    sunColor: THREE.Color,
  ) => void;
  dispose: () => void;
}

function createTankWaterShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRippleTime: { value: 10 },
      uRippleStrength: { value: 0 },
      uRainIntensity: { value: 0 },
      uSkyColor: { value: new THREE.Color('#a4d4c2') },
      uSunColor: { value: new THREE.Color('#ffe9b8') },
      uDeepColor: { value: new THREE.Color('#0c2e22') },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uRippleTime;
      uniform float uRippleStrength;
      varying vec2 vUv;
      varying float vElev;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float r = length(uv - 0.5) * 2.0;
        float gentle = sin(r * 12.0 - uTime * 2.4) * 0.0025 * (1.0 - r * 0.6);
        float pulseAge = max(0.0, uRippleTime);
        float decay = exp(-pulseAge * 2.1) * uRippleStrength;
        float ring = sin(r * 24.0 - pulseAge * 13.5) * 0.011 * decay * smoothstep(1.0, 0.05, r);
        pos.y += gentle + ring;
        vElev = gentle + ring;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uRippleTime;
      uniform float uRippleStrength;
      uniform float uRainIntensity;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      varying vec2 vUv;
      varying float vElev;
      varying vec3 vWorldPos;

      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float dist = length(centered);
        if (dist > 1.0) discard;

        // Concentric caustic shimmer + ripple highlights
        float wave = sin(dist * 22.0 - uTime * 2.6) * 0.5 + 0.5;
        float ringAge = max(0.0, uRippleTime);
        float ringWave = sin(dist * 28.0 - ringAge * 14.0) * exp(-ringAge * 1.9) * uRippleStrength;
        float rainRings = sin(dist * 34.0 - uTime * 9.5) * 0.25 * uRainIntensity;

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 normal = normalize(vec3(
          centered.x * 0.2 + (ringWave + rainRings) * centered.x * 2.5,
          1.0,
          centered.y * 0.2 + (ringWave + rainRings) * centered.y * 2.5
        ));
        float fresnel = pow(1.0 - max(0.0, dot(viewDir, normal)), 2.6);

        // Translucent deep botanical water revealing swimming tadpoles below
        vec3 baseCol = mix(uDeepColor, uSkyColor * 0.58, smoothstep(0.1, 0.95, dist) * 0.45 + fresnel * 0.72);
        float spec = pow(max(0.0, dot(reflect(-normalize(vec3(0.4, 0.85, 0.35)), normal), viewDir)), 36.0);
        float shimmer = smoothstep(0.55, 0.98, wave + ringWave * 0.8) * 0.22;

        vec3 col = baseCol + uSunColor * (spec * 1.15 + shimmer * 0.45);
        // Meniscus bright rim where water meets bromeliad leaf sheath
        float meniscus = smoothstep(0.84, 0.98, dist) * 0.32;
        col += uSkyColor * meniscus;

        float alpha = mix(0.62, 0.9, fresnel * 0.65 + dist * 0.28);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

function buildTreeFrog(
  materialsToDispose: THREE.Material[],
  geometriesToDispose: THREE.BufferGeometry[],
): HeroFrog {
  const frogGroup = new THREE.Group();
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#66b83c'),
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e89e2e'),
    roughness: 0.26,
    clearcoat: 0.8,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#161412'),
    emissive: new THREE.Color('#5a3d0c'),
    emissiveIntensity: 0.3,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  const sacMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d4dc6b'),
    roughness: 0.3,
    clearcoat: 0.6,
  });
  materialsToDispose.push(skinMat, stripeMat, eyeMat, sacMat);

  // Sculpted torso (tapered ovoid lathe)
  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.022, 0.014),
    new THREE.Vector2(0.026, 0.036),
    new THREE.Vector2(0.021, 0.056),
    new THREE.Vector2(0.014, 0.068),
    new THREE.Vector2(0.0, 0.075),
  ];
  const torsoGeom = new THREE.LatheGeometry(torsoPts, 14);
  torsoGeom.rotateX(Math.PI * 0.42);
  torsoGeom.scale(1.0, 0.78, 1.0);
  geometriesToDispose.push(torsoGeom);
  const torso = new THREE.Mesh(torsoGeom, skinMat);
  frogGroup.add(torso);

  // Dorsal golden stripe ridge
  const stripeGeom = new THREE.SphereGeometry(0.015, 10, 8);
  stripeGeom.scale(0.65, 0.45, 2.2);
  geometriesToDispose.push(stripeGeom);
  const stripe = new THREE.Mesh(stripeGeom, stripeMat);
  stripe.position.set(0, 0.017, 0.028);
  frogGroup.add(stripe);

  // Vocal sac under chin
  const sacGeom = new THREE.SphereGeometry(0.013, 10, 8);
  geometriesToDispose.push(sacGeom);
  const vocalSac = new THREE.Mesh(sacGeom, sacMat);
  vocalSac.position.set(0, 0.008, 0.058);
  frogGroup.add(vocalSac);

  // Bulging glossy eyes
  const eyeGeom = new THREE.SphereGeometry(0.0068, 10, 8);
  geometriesToDispose.push(eyeGeom);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeom, eyeMat);
    eye.position.set(s * 0.013, 0.024, 0.056);
    frogGroup.add(eye);
  }

  // Folded hind & front limbs (continuous tapered tubes)
  for (const s of [-1, 1]) {
    const hind = taperedTube(
      [
        new THREE.Vector3(s * 0.014, 0.009, 0.008),
        new THREE.Vector3(s * 0.033, 0.015, 0.024),
        new THREE.Vector3(s * 0.022, 0.003, 0.004),
        new THREE.Vector3(s * 0.036, 0.002, 0.032),
      ],
      (t) => 0.0075 * (1 - t * 0.55),
      10,
      6,
    );
    const front = taperedTube(
      [
        new THREE.Vector3(s * 0.015, 0.011, 0.044),
        new THREE.Vector3(s * 0.024, 0.006, 0.058),
        new THREE.Vector3(s * 0.021, 0.002, 0.072),
      ],
      (t) => 0.005 * (1 - t * 0.45),
      8,
      6,
    );
    geometriesToDispose.push(hind, front);
    frogGroup.add(new THREE.Mesh(hind, skinMat), new THREE.Mesh(front, stripeMat));
  }

  return {
    group: frogGroup,
    vocalSac,
    basePos: new THREE.Vector3(),
    phase: Math.random() * Math.PI * 2,
  };
}

function buildTadpole(
  mat: THREE.Material,
  geometriesToDispose: THREE.BufferGeometry[],
): { group: THREE.Group; tail: THREE.Mesh } {
  const g = new THREE.Group();
  const bodyGeom = new THREE.SphereGeometry(0.013, 10, 8);
  bodyGeom.scale(0.85, 0.7, 1.45);
  const tailGeom = new THREE.ConeGeometry(0.0055, 0.038, 6);
  tailGeom.rotateX(-Math.PI * 0.5);
  tailGeom.translate(0, 0, -0.022);
  geometriesToDispose.push(bodyGeom, tailGeom);

  const body = new THREE.Mesh(bodyGeom, mat);
  const tail = new THREE.Mesh(tailGeom, mat);
  g.add(body, tail);
  return { group: g, tail };
}

export function buildTropicalFlora(options: {
  barkPBR: PBRTextureSet;
  mossPBR: PBRTextureSet;
  leafPBR: PBRTextureSet;
  contactShadowTex: THREE.Texture;
  wetness: WetnessUniforms;
  wind: WindUniforms;
  maxAnisotropy: number;
  isCinema: boolean;
}): FloraResult {
  const { barkPBR, mossPBR, leafPBR, contactShadowTex, wetness, wind, maxAnisotropy } = options;

  const group = new THREE.Group();
  group.name = 'TropicalFlora';

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const texturesToDispose: THREE.Texture[] = [];

  // === SHARED MATERIALS ===
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkPBR.map,
    normalMap: barkPBR.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: barkPBR.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    color: new THREE.Color('#9f8973'),
  });
  applyWetnessShader(barkMat, wetness, 0.9);
  materialsToDispose.push(barkMat);

  const rootMat = new THREE.MeshStandardMaterial({
    map: barkPBR.map,
    normalMap: barkPBR.normalMap,
    roughness: 0.88,
    metalness: 0.0,
    color: new THREE.Color('#6f5b44'),
  });
  applyWetnessShader(rootMat, wetness, 0.85);
  materialsToDispose.push(rootMat);

  const mossMat = new THREE.MeshPhysicalMaterial({
    map: mossPBR.map,
    normalMap: mossPBR.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: mossPBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color('#96d66b'),
    color: new THREE.Color('#7db45c'),
  });
  applyWetnessShader(mossMat, wetness, 0.75);
  materialsToDispose.push(mossMat);

  const bromeliadLeafMat = new THREE.MeshPhysicalMaterial({
    map: leafPBR.map,
    normalMap: leafPBR.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: leafPBR.roughnessMap,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  applyWetnessShader(bromeliadLeafMat, wetness, 0.65);
  materialsToDispose.push(bromeliadLeafMat);

  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e4f9ff'),
    transparent: true,
    opacity: 0.82,
    roughness: 0.04,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.55,
    iridescenceIOR: 1.33,
    envMapIntensity: 1.5,
  });
  materialsToDispose.push(dropletMat);

  const tadpoleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#272b1e'),
    roughness: 0.32,
  });
  materialsToDispose.push(tadpoleMat);

  // === 1. FIVE COLOSSAL EMERGENT RAINFOREST TREES ===
  const trunkGeoms: THREE.BufferGeometry[] = [];
  const rootGeoms: THREE.BufferGeometry[] = [];
  const mossGeoms: THREE.BufferGeometry[] = [];

  const giantTreeConfigs = [
    // Central Mother Samaúma rising right through the 12m main deck opening
    {
      pts: [
        new THREE.Vector3(0, -14, 0),
        new THREE.Vector3(0.15, 2, -0.1),
        new THREE.Vector3(0.0, 12, 0.0),
        new THREE.Vector3(-0.35, 22, -0.4),
        new THREE.Vector3(-0.6, 33, -0.8),
      ],
      baseR: 1.85,
      topR: 0.65,
      boughs: [
        [new THREE.Vector3(0.2, 13.8, 0.2), new THREE.Vector3(3.8, 15.2, 1.2), new THREE.Vector3(8.5, 16.5, 2.2)],
        [new THREE.Vector3(-0.2, 11.2, -0.3), new THREE.Vector3(-4.2, 12.1, -2.5), new THREE.Vector3(-8.8, 13.6, -4.4)],
        [new THREE.Vector3(0.0, 17.5, -0.2), new THREE.Vector3(-1.5, 19.6, -5.2), new THREE.Vector3(-3.8, 22.8, -10.5)],
        [new THREE.Vector3(0.1, 21.0, 0.3), new THREE.Vector3(4.5, 24.5, -3.5), new THREE.Vector3(9.6, 27.2, -6.4)],
        [new THREE.Vector3(-0.1, 23.0, 0.2), new THREE.Vector3(-5.2, 26.2, 4.2), new THREE.Vector3(-10.2, 29.0, 7.2)],
        [new THREE.Vector3(0.0, 26.5, -0.3), new THREE.Vector3(2.2, 30.2, 5.4), new THREE.Vector3(4.8, 32.5, 10.2)],
      ],
    },
    // East Giant Tree supporting East Orchid Platform (13m)
    {
      pts: [
        new THREE.Vector3(10.8, -14, 2.4),
        new THREE.Vector3(10.2, 4, 2.1),
        new THREE.Vector3(9.6, 14, 1.8),
        new THREE.Vector3(9.2, 24, 1.5),
        new THREE.Vector3(9.8, 34, 2.0),
      ],
      baseR: 1.65,
      topR: 0.55,
      boughs: [
        [new THREE.Vector3(9.4, 12.8, 1.8), new THREE.Vector3(6.6, 13.6, 1.5), new THREE.Vector3(4.2, 14.4, 1.2)],
        [new THREE.Vector3(9.5, 19.5, 1.7), new THREE.Vector3(5.8, 22.4, -2.2), new THREE.Vector3(2.5, 25.4, -5.6)],
        [new THREE.Vector3(9.3, 24.2, 1.6), new THREE.Vector3(13.8, 27.5, 4.5), new THREE.Vector3(17.5, 30.0, 6.2)],
      ],
    },
    // West Giant Tree supporting Sub-bosque (6m) & West Tank Deck (11.4m)
    {
      pts: [
        new THREE.Vector3(-9.6, -14, -4.8),
        new THREE.Vector3(-9.2, 4, -4.4),
        new THREE.Vector3(-8.8, 13, -4.1),
        new THREE.Vector3(-8.4, 23, -3.7),
        new THREE.Vector3(-8.9, 33, -4.2),
      ],
      baseR: 1.7,
      topR: 0.58,
      boughs: [
        [new THREE.Vector3(-8.8, 11.2, -4.1), new THREE.Vector3(-6.2, 11.6, -3.4), new THREE.Vector3(-4.0, 12.2, -2.8)],
        [new THREE.Vector3(-8.7, 17.8, -4.0), new THREE.Vector3(-5.2, 20.5, -6.5), new THREE.Vector3(-2.1, 22.8, -8.5)],
        [new THREE.Vector3(-8.6, 23.0, -3.8), new THREE.Vector3(-12.5, 26.8, -1.2), new THREE.Vector3(-16.2, 29.2, 1.5)],
      ],
    },
    // North High-Canopy Giant behind Mirante (19m)
    {
      pts: [
        new THREE.Vector3(-2.2, -14, -12.6),
        new THREE.Vector3(-2.0, 5, -11.9),
        new THREE.Vector3(-1.8, 17, -11.2),
        new THREE.Vector3(-1.6, 26, -10.8),
        new THREE.Vector3(-1.9, 36, -11.5),
      ],
      baseR: 1.75,
      topR: 0.62,
      boughs: [
        [new THREE.Vector3(-1.8, 18.6, -11.1), new THREE.Vector3(-1.4, 19.3, -7.8), new THREE.Vector3(-0.8, 20.5, -4.5)],
        [new THREE.Vector3(-1.7, 24.5, -10.9), new THREE.Vector3(3.2, 27.6, -9.2), new THREE.Vector3(7.4, 29.8, -7.6)],
        [new THREE.Vector3(-1.7, 25.0, -10.9), new THREE.Vector3(-6.8, 28.4, -10.2), new THREE.Vector3(-11.2, 30.8, -9.2)],
      ],
    },
    // South-West Giant cradling Sub-bosque deck (6m)
    {
      pts: [
        new THREE.Vector3(-6.8, -14, 6.8),
        new THREE.Vector3(-6.5, 3, 6.4),
        new THREE.Vector3(-6.3, 12, 6.1),
        new THREE.Vector3(-6.6, 23, 6.4),
        new THREE.Vector3(-7.0, 32, 6.8),
      ],
      baseR: 1.45,
      topR: 0.48,
      boughs: [
        [new THREE.Vector3(-6.4, 5.8, 6.3), new THREE.Vector3(-4.2, 6.2, 4.4), new THREE.Vector3(-2.2, 7.0, 2.8)],
        [new THREE.Vector3(-6.4, 16.5, 6.2), new THREE.Vector3(-3.0, 19.2, 4.6), new THREE.Vector3(0.4, 21.8, 3.8)],
      ],
    },
  ];

  const canopyCrownAnchors: THREE.Vector3[] = [];
  const branchMossAnchors: Array<{ pos: THREE.Vector3; scale: THREE.Vector3; rotY: number }> = [];

  giantTreeConfigs.forEach((tc, idx) => {
    const trunk = taperedTube(
      tc.pts,
      (t) => THREE.MathUtils.lerp(tc.baseR, tc.topR, Math.pow(t, 0.72)),
      26,
      14,
      0.24,
      6,
    );
    trunkGeoms.push(trunk);

    tc.boughs.forEach((bPts, bi) => {
      const bough = taperedTube(bPts, (t) => 0.48 * (1 - t * 0.68), 16, 10, 0.08, 4);
      trunkGeoms.push(bough);

      // Anchor canopy leaf clouds along upper boughs
      const tip = bPts[bPts.length - 1];
      const mid = bPts[1];
      if (tip.y > 16) {
        canopyCrownAnchors.push(tip.clone(), mid.clone().add(new THREE.Vector3(0, 1.5, 0)));
      }
      // Moss pillows along mid-canopy horizontal boughs
      branchMossAnchors.push({
        pos: mid.clone().add(new THREE.Vector3(0, 0.25, 0)),
        scale: new THREE.Vector3(0.95, 0.28, 0.65),
        rotY: idx * 1.1 + bi * 0.8,
      });

      // Cascading aerial roots hanging from boughs!
      const rootCount = 5;
      for (let r = 0; r < rootCount; r++) {
        const frac = 0.25 + (r / rootCount) * 0.65;
        const start = mid.clone().lerp(tip, frac);
        const dropLen = 5.5 + ((idx * 7 + bi * 3 + r * 5) % 6) * 1.4;
        const swayX = Math.sin(idx * 2 + r * 1.7) * 0.45;
        const swayZ = Math.cos(bi * 2 + r * 1.3) * 0.45;
        const rPts = [
          start.clone(),
          start.clone().add(new THREE.Vector3(swayX * 0.5, -dropLen * 0.35, swayZ * 0.5)),
          start.clone().add(new THREE.Vector3(swayX, -dropLen * 0.72, -swayZ * 0.4)),
          start.clone().add(new THREE.Vector3(swayX * 0.6, -dropLen, swayZ * 0.8)),
        ];
        rootGeoms.push(taperedTube(rPts, (t) => 0.036 * (1 - t * 0.55), 14, 5));
      }
    });
  });

  // Natural outer forest perimeter (24 distant emergent rainforest trunks fading into fog — no void!)
  const distantTrunks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + (i % 3) * 0.08;
    const dist = 24 + (i % 4) * 7.5;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    const leanX = Math.sin(i * 1.9) * 1.5;
    const leanZ = Math.cos(i * 2.3) * 1.5;
    const h = 34 + (i % 5) * 4.5;
    const r0 = 1.1 + (i % 3) * 0.35;
    distantTrunks.push(
      taperedTube(
        [
          new THREE.Vector3(x, -16, z),
          new THREE.Vector3(x + leanX * 0.4, 8, z + leanZ * 0.4),
          new THREE.Vector3(x + leanX, h, z + leanZ),
        ],
        (t) => THREE.MathUtils.lerp(r0, r0 * 0.32, t),
        10,
        8,
      ),
    );
    canopyCrownAnchors.push(new THREE.Vector3(x + leanX, h - 4, z + leanZ));
  }

  // Merge all trunks & boughs into a single draw call
  const mergedTrunks = mergeStatic([...trunkGeoms, ...distantTrunks]);
  trunkGeoms.forEach((g) => g.dispose());
  distantTrunks.forEach((g) => g.dispose());
  geometriesToDispose.push(mergedTrunks);
  const trunksMesh = new THREE.Mesh(mergedTrunks, barkMat);
  trunksMesh.castShadow = true;
  trunksMesh.receiveShadow = true;
  group.add(trunksMesh);

  // Merge hanging aerial roots & lianas
  // Add extra lianas looping gracefully between trees
  const lianaCurves = [
    [new THREE.Vector3(0.4, 16.5, 0.4), new THREE.Vector3(4.5, 13.8, 3.2), new THREE.Vector3(9.4, 15.8, 1.9)],
    [new THREE.Vector3(-0.4, 14.5, -0.3), new THREE.Vector3(-4.5, 10.6, 2.2), new THREE.Vector3(-6.3, 12.8, 5.9)],
    [new THREE.Vector3(-8.5, 17.2, -4.0), new THREE.Vector3(-5.0, 14.4, -7.2), new THREE.Vector3(-1.8, 18.2, -11.0)],
    [new THREE.Vector3(-4.1, 6.2, 4.4), new THREE.Vector3(-2.5, 4.6, 1.8), new THREE.Vector3(-0.3, 8.2, 0.3)],
  ];
  lianaCurves.forEach((pts) => rootGeoms.push(taperedTube(pts, () => 0.042, 18, 6)));

  const mergedRoots = mergeStatic(rootGeoms);
  rootGeoms.forEach((g) => g.dispose());
  geometriesToDispose.push(mergedRoots);
  const rootsMesh = new THREE.Mesh(mergedRoots, rootMat);
  rootsMesh.castShadow = true;
  rootsMesh.receiveShadow = true;
  group.add(rootsMesh);

  // === 2. VELVETY MOSS CUSHIONS ===
  const deckMossAnchors: Array<{ pos: THREE.Vector3; scale: THREE.Vector3; rotY: number }> = [
    // Main deck (12m) planter edges & trunk collar
    { pos: new THREE.Vector3(1.55, 12.12, 1.95), scale: new THREE.Vector3(0.95, 0.24, 0.85), rotY: 0.4 },
    { pos: new THREE.Vector3(-1.75, 12.12, 1.85), scale: new THREE.Vector3(0.85, 0.22, 0.78), rotY: 1.2 },
    { pos: new THREE.Vector3(0.2, 12.15, 2.55), scale: new THREE.Vector3(0.92, 0.24, 0.72), rotY: 2.1 },
    { pos: new THREE.Vector3(1.42, 12.18, -1.1), scale: new THREE.Vector3(0.75, 0.25, 0.75), rotY: 0.7 },
    // East Orchid deck (13m)
    { pos: new THREE.Vector3(7.65, 13.14, 0.45), scale: new THREE.Vector3(0.88, 0.25, 0.72), rotY: 0.9 },
    { pos: new THREE.Vector3(8.4, 13.38, 1.8), scale: new THREE.Vector3(0.82, 0.32, 0.75), rotY: 2.3 },
    // West Tank deck (11.4m)
    { pos: new THREE.Vector3(-7.4, 11.54, -2.5), scale: new THREE.Vector3(0.86, 0.24, 0.78), rotY: 1.6 },
    // Sub-bosque deck (6m)
    { pos: new THREE.Vector3(-3.3, 6.14, 5.2), scale: new THREE.Vector3(0.95, 0.26, 0.85), rotY: 0.5 },
    { pos: new THREE.Vector3(-5.1, 6.14, 4.9), scale: new THREE.Vector3(0.82, 0.22, 0.76), rotY: 2.7 },
    // High Canopy Mirante (19m)
    { pos: new THREE.Vector3(-1.35, 19.14, -9.2), scale: new THREE.Vector3(0.95, 0.24, 0.78), rotY: 0.3 },
    ...branchMossAnchors,
  ];

  deckMossAnchors.forEach((m, i) => {
    const g = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
    displaceRadial(g, 0.14, 3.2, 4.1, 3.5, i * 2.1 + 0.7);
    g.scale(m.scale.x, m.scale.y, m.scale.z);
    g.rotateY(m.rotY);
    g.translate(m.pos.x, m.pos.y, m.pos.z);
    mossGeoms.push(g);
  });

  const mergedMoss = mergeStatic(mossGeoms);
  mossGeoms.forEach((g) => g.dispose());
  geometriesToDispose.push(mergedMoss);
  const mossMesh = new THREE.Mesh(mergedMoss, mossMat);
  mossMesh.receiveShadow = true;
  mossMesh.castShadow = true;
  group.add(mossMesh);

  // === 3. INSTANCED CANOPY LEAF CLOUDS (Dappled Sunlight & Depth) ===
  const canopyLeafTex = createCanopyClusterTexture(maxAnisotropy);
  texturesToDispose.push(canopyLeafTex);
  const canopyCardGeom = new THREE.PlaneGeometry(4.2, 4.2, 2, 2);
  // Subtle dome curve on leaf card
  const cPos = canopyCardGeom.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    cPos.setZ(i, -(x * x + y * y) * 0.08);
  }
  canopyCardGeom.computeVertexNormals();
  geometriesToDispose.push(canopyCardGeom);

  const canopyLeafMat = new THREE.MeshStandardMaterial({
    map: canopyLeafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.0,
  });
  const canopyDepthMat = applyWindShaderWithDepth(canopyLeafMat, wind, 0.22, canopyLeafTex);
  materialsToDispose.push(canopyLeafMat, canopyDepthMat);

  const canopyCardsPerAnchor = 6;
  const totalCanopyCards = canopyCrownAnchors.length * canopyCardsPerAnchor;
  const canopyInstanced = new THREE.InstancedMesh(canopyCardGeom, canopyLeafMat, totalCanopyCards);
  canopyInstanced.castShadow = true;
  canopyInstanced.receiveShadow = true;
  canopyInstanced.customDepthMaterial = canopyDepthMat;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  let cIdx = 0;
  canopyCrownAnchors.forEach((anchor, ai) => {
    for (let k = 0; k < canopyCardsPerAnchor; k++) {
      const a = (k / canopyCardsPerAnchor) * Math.PI * 2 + ai * 0.7;
      const rad = 1.4 + (k % 3) * 1.4;
      dummy.position.set(
        anchor.x + Math.cos(a) * rad,
        anchor.y + ((k % 3) - 1) * 1.25,
        anchor.z + Math.sin(a) * rad,
      );
      dummy.rotation.set(
        Math.PI * 0.36 + Math.sin(ai + k) * 0.35,
        a,
        Math.cos(ai * 2 + k) * 0.25,
      );
      const sc = 0.85 + ((ai + k * 3) % 5) * 0.22;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      canopyInstanced.setMatrixAt(cIdx, dummy.matrix);

      // Natural chlorophyll hue variation
      const hue = 0.27 + ((ai * 7 + k * 11) % 10) * 0.008;
      const lit = 0.32 + ((ai + k) % 4) * 0.07;
      colorTmp.setHSL(hue, 0.48, lit);
      canopyInstanced.setColorAt(cIdx, colorTmp);
      cIdx++;
    }
  });
  canopyInstanced.instanceMatrix.needsUpdate = true;
  if (canopyInstanced.instanceColor) canopyInstanced.instanceColor.needsUpdate = true;
  canopyInstanced.computeBoundingSphere();
  group.add(canopyInstanced);

  // === 4. INSTANCED ARCHED FERNS (SAMAMBAIAS) WITH WIND-SYNCED SHADOWS ===
  const fernTex = createFernFrondTexture(maxAnisotropy);
  texturesToDispose.push(fernTex);
  const fernGeom = createArchedFrondGeometry(1.18, 0.56, 0.36);
  geometriesToDispose.push(fernGeom);

  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.58,
    metalness: 0.0,
  });
  applyWetnessShader(fernMat, wetness, 0.6);
  const fernDepthMat = applyWindShaderWithDepth(fernMat, wind, 0.12, fernTex);
  materialsToDispose.push(fernMat, fernDepthMat);

  const fernClumpCenters = [
    new THREE.Vector3(-3.3, 6.26, 5.2),
    new THREE.Vector3(-5.1, 6.22, 4.9),
    new THREE.Vector3(-2.6, 6.18, 3.6),
    new THREE.Vector3(-2.1, 12.16, 1.95),
    new THREE.Vector3(2.45, 12.16, -1.65),
    new THREE.Vector3(-1.6, 12.16, -2.1),
    new THREE.Vector3(6.6, 13.15, 2.55),
    new THREE.Vector3(8.5, 13.15, 0.55),
    new THREE.Vector3(-7.7, 11.55, -2.5),
    new THREE.Vector3(-6.2, 11.55, -4.4),
    new THREE.Vector3(-2.7, 19.15, -8.8),
    new THREE.Vector3(0.4, 19.15, -8.7),
    // Epiphytic fern clumps perched directly on giant tree boughs
    new THREE.Vector3(3.8, 15.45, 1.2),
    new THREE.Vector3(-4.2, 12.38, -2.5),
    new THREE.Vector3(-1.5, 19.85, -5.2),
  ];

  const frondsPerClump = 9;
  const fernInstanced = new THREE.InstancedMesh(
    fernGeom,
    fernMat,
    fernClumpCenters.length * frondsPerClump,
  );
  fernInstanced.castShadow = true;
  fernInstanced.receiveShadow = true;
  fernInstanced.customDepthMaterial = fernDepthMat;

  let fIdx = 0;
  fernClumpCenters.forEach((fc, ci) => {
    for (let k = 0; k < frondsPerClump; k++) {
      const ang = (k / frondsPerClump) * Math.PI * 2 + ci * 0.5;
      dummy.position.set(
        fc.x + Math.cos(ang) * 0.08,
        fc.y + (k % 2) * 0.04,
        fc.z + Math.sin(ang) * 0.08,
      );
      dummy.rotation.set(-0.22 - (k % 3) * 0.14, ang, 0);
      const sc = 0.68 + ((ci * 3 + k * 5) % 5) * 0.13;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      fernInstanced.setMatrixAt(fIdx, dummy.matrix);

      colorTmp.setHSL(0.26 + (k % 3) * 0.018, 0.52, 0.42 + (k % 4) * 0.05);
      fernInstanced.setColorAt(fIdx, colorTmp);
      fIdx++;
    }
  });
  fernInstanced.instanceMatrix.needsUpdate = true;
  if (fernInstanced.instanceColor) fernInstanced.instanceColor.needsUpdate = true;
  fernInstanced.computeBoundingSphere();
  group.add(fernInstanced);

  // === 5. HERO INTERACTIVE TANK BROMELIADS (WITH RESERVOIRS, DROPLETS, TREE FROGS & TADPOLES) ===
  const specimens: HeroSpecimenRuntime[] = [];
  const interactiveMeshes: THREE.Object3D[] = [];
  const dropletGeom = new THREE.SphereGeometry(0.014, 10, 8);
  dropletGeom.scale(1.0, 0.72, 1.32); // Elongated surface-tension water teardrop
  geometriesToDispose.push(dropletGeom);

  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  materialsToDispose.push(hitMat);

  interface HeroBromeliadSpec {
    id: string;
    name: string;
    scientificName: string;
    stratum: string;
    pos: THREE.Vector3;
    scale: number;
    baseColor: string;
    midColor: string;
    tipColor: string;
    bractColor: string;
    initialWater: number;
    hasFrog: boolean;
    tadpoleCount: number;
    faunaSummary: string;
    microEcosystemNote: string;
  }

  const heroBromeliadSpecs: HeroBromeliadSpec[] = [
    {
      id: 'bromelia-imperial',
      name: 'Bromélia-Tanque Imperial',
      scientificName: 'Vriesea imperialis',
      stratum: 'Passarela · 12m',
      pos: new THREE.Vector3(1.52, 12.34, 1.98),
      scale: 1.08,
      baseColor: '#25421b',
      midColor: '#4d8c2f',
      tipColor: '#d9483b',
      bractColor: '#e8382c',
      initialWater: 68,
      hasFrog: true,
      tadpoleCount: 4,
      faunaSummary: 'Perereca-das-bromélias + 4 girinos aquáticos',
      microEcosystemNote:
        'Suas folhas em calha canalizam cada gota de orvalho para o tanque central (fitotelma), criando um micro-lago aéreo que abriga anfíbios e larvas a 12 m do solo.',
    },
    {
      id: 'bromelia-esmeralda',
      name: 'Neoregélia Carmesim',
      scientificName: 'Neoregelia concentrica',
      stratum: 'Passarela · 12m',
      pos: new THREE.Vector3(-1.72, 12.3, 1.88),
      scale: 0.92,
      baseColor: '#2b1f33',
      midColor: '#568d30',
      tipColor: '#b82557',
      bractColor: '#d6245e',
      initialWater: 58,
      hasFrog: true,
      tadpoleCount: 3,
      faunaSummary: 'Perereca jovem + 3 girinos e microcrustáceos',
      microEcosystemNote:
        'O centro avermelhado atrai polinizadores e indica a presença do reservatório rico em nutrientes trazidos por folhas caídas da copa.',
    },
    {
      id: 'bromelia-rubra',
      name: 'Guzmânia Chama-da-Copa',
      scientificName: 'Guzmania lingulata',
      stratum: 'Passarela · 12m',
      pos: new THREE.Vector3(0.22, 12.34, 2.55),
      scale: 0.86,
      baseColor: '#21411d',
      midColor: '#3f7f29',
      tipColor: '#ef6a24',
      bractColor: '#ff511a',
      initialWater: 62,
      hasFrog: false,
      tadpoleCount: 2,
      faunaSummary: '2 larvas aquáticas + visitas de libélulas',
      microEcosystemNote:
        'Brácteas alaranjadas elevam-se sobre a roseta translúcida; durante a chuva, gotas rolam em sequência rápida para o reservatório.',
    },
    {
      id: 'bromelia-sol',
      name: 'Alcantárea do Oeste',
      scientificName: 'Alcantarea odorata',
      stratum: 'Estrato Médio · 11.4m',
      pos: new THREE.Vector3(-7.35, 11.74, -2.5),
      scale: 1.0,
      baseColor: '#27452a',
      midColor: '#5c9152',
      tipColor: '#c7a436',
      bractColor: '#e6b422',
      initialWater: 52,
      hasFrog: true,
      tadpoleCount: 3,
      faunaSummary: 'Perereca dourada + 3 girinos',
      microEcosystemNote:
        'Folhagem glauca resistente ao vento lateral, armazenando até meio litro de água da chuva entre as bainhas sobrepostas.',
    },
    {
      id: 'bromelia-subbosque',
      name: 'Bromélia-Sombra do Sub-bosque',
      scientificName: 'Nidularium innocentii',
      stratum: 'Sub-bosque · 6m',
      pos: new THREE.Vector3(-3.32, 6.35, 5.22),
      scale: 0.96,
      baseColor: '#1b351e',
      midColor: '#2c6334',
      tipColor: '#a8223c',
      bractColor: '#c91f42',
      initialWater: 78,
      hasFrog: true,
      tadpoleCount: 4,
      faunaSummary: 'Perereca-esmeralda + 4 girinos',
      microEcosystemNote:
        'Adaptada à penumbra úmida do estrato inferior, mantém evaporação mínima e reservatório quase sempre pleno.',
    },
    {
      id: 'bromelia-dossel',
      name: 'Bromélia-Solar do Dossel',
      scientificName: 'Aechmea blanchetiana',
      stratum: 'Mirante · 19m',
      pos: new THREE.Vector3(-1.35, 19.35, -9.18),
      scale: 1.06,
      baseColor: '#3c5e1a',
      midColor: '#a6a828',
      tipColor: '#e85d1a',
      bractColor: '#f26a1b',
      initialWater: 46,
      hasFrog: false,
      tadpoleCount: 2,
      faunaSummary: '2 larvas + borboletas visitantes',
      microEcosystemNote:
        'Exposta ao sol pleno no alto do dossel, desenvolve pigmentos amarelo-alaranjados fotoprotetores e evapora mais rápido entre chuvas.',
    },
  ];

  heroBromeliadSpecs.forEach((spec, sIdx) => {
    const bGroup = new THREE.Group();
    bGroup.position.copy(spec.pos);
    bGroup.scale.setScalar(spec.scale);

    // Grounded contact shadow on moss cushion
    const cs = createContactShadow(contactShadowTex, 0.52, 0.5);
    cs.position.y = -0.02;
    bGroup.add(cs);

    // 3 concentric spiraling whorls of channeled strap leaves (24 total leaves, merged per bromeliad)
    const leafParts: THREE.BufferGeometry[] = [];
    const baseC = new THREE.Color(spec.baseColor);
    const midC = new THREE.Color(spec.midColor);
    const tipC = new THREE.Color(spec.tipColor);
    const bractC = new THREE.Color(spec.bractColor);

    const whorls = [
      { count: 10, len: 0.68, wid: 0.145, arch: 0.22, droop: 0.24, tiltX: -0.26, yOff: 0.0, rOff: 0.09, cTip: midC },
      { count: 8, len: 0.56, wid: 0.13, arch: 0.26, droop: 0.15, tiltX: -0.52, yOff: 0.04, rOff: 0.065, cTip: tipC },
      { count: 6, len: 0.42, wid: 0.11, arch: 0.24, droop: 0.06, tiltX: -0.82, yOff: 0.075, rOff: 0.038, cTip: bractC },
    ];

    const dropletAnchors: Array<{ pos: THREE.Vector3; dir: THREE.Vector3 }> = [];

    whorls.forEach((w, wi) => {
      const leafBaseGeom = createChanneledLeafGeometry({
        length: w.len,
        width: w.wid,
        archHeight: w.arch,
        droopTip: w.droop,
        channelDepth: 0.036,
        baseColor: baseC,
        midColor: wi === 2 ? tipC : midC,
        tipColor: w.cTip,
      });

      for (let k = 0; k < w.count; k++) {
        const yaw = (k / w.count) * Math.PI * 2 + wi * 0.42 + sIdx * 0.3;
        const g = leafBaseGeom.clone();
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(w.tiltX + ((k % 3) - 1) * 0.04, yaw, 0, 'YXZ'),
        );
        const offset = new THREE.Vector3(Math.sin(yaw) * w.rOff, w.yOff, Math.cos(yaw) * w.rOff);
        m.compose(offset, q, new THREE.Vector3(1, 1, 1));
        g.applyMatrix4(m);
        leafParts.push(g);

        // Anchor accumulated water droplets along middle/outer leaf channels & tips
        if ((wi === 0 && k % 2 === 0) || (wi === 1 && k % 2 === 1)) {
          const distAlong = w.len * (0.42 + (k % 3) * 0.16);
          const localPt = new THREE.Vector3(0, 0.015, distAlong).applyMatrix4(m);
          const inward = new THREE.Vector3(-Math.sin(yaw), -0.35, -Math.cos(yaw)).normalize();
          dropletAnchors.push({ pos: localPt, dir: inward });
        }
      }
      leafBaseGeom.dispose();
    });

    // Central inflorescence flower spike rising from center of tank
    const spikeParts: THREE.BufferGeometry[] = [];
    const spikeStem = taperedTube(
      [new THREE.Vector3(0, 0.04, 0), new THREE.Vector3(0.01, 0.24, 0.005), new THREE.Vector3(0, 0.42, 0)],
      (t) => 0.022 * (1 - t * 0.55),
      8,
      6,
    );
    // Add vertex colors to stem so it merges cleanly with leafParts
    const stemCount = spikeStem.attributes.position.count;
    const stemCols = new Float32Array(stemCount * 3);
    for (let i = 0; i < stemCount; i++) {
      stemCols[i * 3] = bractC.r;
      stemCols[i * 3 + 1] = bractC.g;
      stemCols[i * 3 + 2] = bractC.b;
    }
    spikeStem.setAttribute('color', new THREE.BufferAttribute(stemCols, 3));
    spikeParts.push(spikeStem);

    const bractGeom = createChanneledLeafGeometry({
      length: 0.15,
      width: 0.055,
      archHeight: 0.04,
      droopTip: 0.01,
      channelDepth: 0.014,
      baseColor: tipC,
      midColor: bractC,
      tipColor: new THREE.Color('#ffbe3b'),
      lengthSegs: 6,
      widthSegs: 4,
    });
    for (let b = 0; b < 8; b++) {
      const a = b * 2.39996; // Golden angle phyllotaxis!
      const h = 0.23 + b * 0.022;
      const bg = bractGeom.clone();
      const bm = new THREE.Matrix4();
      const bq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95 + b * 0.04, a, 0, 'YXZ'));
      bm.compose(new THREE.Vector3(0, h, 0), bq, new THREE.Vector3(1 - b * 0.06, 1 - b * 0.06, 1 - b * 0.06));
      bg.applyMatrix4(bm);
      spikeParts.push(bg);
    }
    bractGeom.dispose();

    const mergedRosette = mergeStatic([...leafParts, ...spikeParts]);
    leafParts.forEach((g) => g.dispose());
    spikeParts.forEach((g) => g.dispose());
    geometriesToDispose.push(mergedRosette);

    const rosetteMesh = new THREE.Mesh(mergedRosette, bromeliadLeafMat);
    rosetteMesh.castShadow = true;
    rosetteMesh.receiveShadow = true;
    bGroup.add(rosetteMesh);

    // === FUNCTIONAL PHYTOTELMA WATER TANK INSIDE ROSETTE ===
    const waterGeom = new THREE.CircleGeometry(0.185, 24);
    waterGeom.rotateX(-Math.PI * 0.5);
    geometriesToDispose.push(waterGeom);
    const waterMat = createTankWaterShaderMaterial();
    materialsToDispose.push(waterMat);
    const waterMesh = new THREE.Mesh(waterGeom, waterMat);
    waterMesh.userData.noAO = true;
    waterMesh.renderOrder = 3;
    const tankMinY = 0.11;
    const tankMaxY = 0.215;
    waterMesh.position.y = THREE.MathUtils.lerp(tankMinY, tankMaxY, spec.initialWater / 100);
    bGroup.add(waterMesh);

    // === ACCUMULATED DROPLETS ALONG LEAVES ===
    const droplets: HeroDroplet[] = [];
    dropletAnchors.forEach((da, di) => {
      const dm = new THREE.Mesh(dropletGeom, dropletMat);
      dm.position.copy(da.pos);
      dm.userData.noAO = true;
      bGroup.add(dm);
      droplets.push({
        mesh: dm,
        basePos: da.pos.clone(),
        slideDir: da.dir.clone(),
        phase: di * 1.3 + sIdx,
        slideT: (di * 0.23) % 1,
        sizeBase: 0.75 + (di % 3) * 0.25,
      });
    });

    // === SWIMMING AQUATIC LARVAE / TADPOLES INSIDE TANK ===
    const tadpoles: HeroTadpole[] = [];
    for (let ti = 0; ti < spec.tadpoleCount; ti++) {
      const tp = buildTadpole(tadpoleMat, geometriesToDispose);
      bGroup.add(tp.group);
      tadpoles.push({
        group: tp.group,
        tail: tp.tail,
        orbitRadius: 0.055 + ti * 0.022,
        orbitSpeed: (0.7 + ti * 0.24) * (ti % 2 === 0 ? 1 : -1),
        orbitPhase: ti * 1.9 + sIdx,
        depthOffset: 0.018 + (ti % 2) * 0.01,
      });
    }

    // === TREE FROG PERCHED ON DAMP LEAF LIP ===
    let frog: HeroFrog | undefined;
    if (spec.hasFrog) {
      frog = buildTreeFrog(materialsToDispose, geometriesToDispose);
      frog.basePos.set(0.155, 0.235, 0.145);
      frog.group.position.copy(frog.basePos);
      frog.group.rotation.y = -2.35; // Facing inward toward the water tank
      bGroup.add(frog.group);
    }

    // Invisible interactive collider sphere for crisp picking
    const hitGeom = new THREE.SphereGeometry(0.62, 12, 10);
    geometriesToDispose.push(hitGeom);
    const hitMesh = new THREE.Mesh(hitGeom, hitMat);
    hitMesh.position.y = 0.24;
    hitMesh.userData = {
      interactType: 'bromelia',
      specimenId: spec.id,
      label: spec.name,
    };
    bGroup.add(hitMesh);
    interactiveMeshes.push(hitMesh);

    group.add(bGroup);

    const worldPos = spec.pos.clone();
    specimens.push({
      snapshot: {
        id: spec.id,
        name: spec.name,
        scientificName: spec.scientificName,
        kind: 'bromelia',
        stratum: spec.stratum,
        altitudeMeters: Number(spec.pos.y.toFixed(1)),
        waterLevel: spec.initialWater,
        dropletCount: droplets.length,
        faunaSummary: spec.faunaSummary,
        microEcosystemNote: spec.microEcosystemNote,
        hasFrog: spec.hasFrog,
        tadpoleCount: spec.tadpoleCount,
      },
      group: bGroup,
      worldPosition: worldPos,
      macroCameraOffset: new THREE.Vector3(0.42, 0.72, 0.72).multiplyScalar(spec.scale),
      macroTargetOffset: new THREE.Vector3(0.02, 0.21, 0.02).multiplyScalar(spec.scale),
      hitMesh,
      waterMesh,
      waterMat,
      tankMinY,
      tankMaxY,
      droplets,
      tadpoles,
      frog,
      rippleTime: 10,
      rippleStrength: 0,
    });
  });

  // === 6. HERO EPIPHYTIC ORCHIDS (MULTI-PART COMPOSITE BLOSSOMS) ===
  interface OrchidSpec {
    id: string;
    name: string;
    scientificName: string;
    stratum: string;
    pos: THREE.Vector3;
    rotY: number;
    petalColor: string;
    lipColor: string;
    throatColor: string;
    note: string;
  }

  const orchidSpecs: OrchidSpec[] = [
    {
      id: 'orquidea-cattleya',
      name: 'Orquídea Cattleya-da-Mata',
      scientificName: 'Cattleya labiata',
      stratum: 'Orquidário Leste · 13m',
      pos: new THREE.Vector3(7.65, 13.32, 0.52),
      rotY: -1.1,
      petalColor: '#e99ed1',
      lipColor: '#9c1b68',
      throatColor: '#f5c23b',
      note: 'Epífita de labelo aveludado e raízes prateadas (velame) que absorvem umidade diretamente da névoa e da irrigação.',
    },
    {
      id: 'orquidea-chuva-ouro',
      name: 'Orquídea Chuva-de-Ouro',
      scientificName: 'Oncidium sphacelatum',
      stratum: 'Passarela · 12m',
      pos: new THREE.Vector3(1.42, 12.42, -1.06),
      rotY: 0.65,
      petalColor: '#f6d244',
      lipColor: '#c95c16',
      throatColor: '#ffe985',
      note: 'Haste floral arqueada repleta de flores douradas que balançam suavemente com as brisas do estrato médio.',
    },
    {
      id: 'orquidea-alba',
      name: 'Orquídea Véu-de-Neblina',
      scientificName: 'Phalaenopsis amabilis',
      stratum: 'Orquidário Leste · 13.4m',
      pos: new THREE.Vector3(8.36, 13.64, 1.82),
      rotY: -2.2,
      petalColor: '#f7f3ee',
      lipColor: '#d95f7c',
      throatColor: '#f0b829',
      note: 'Pétalas translúcidas que refletem a luz filtrada do dossel, retendo finas gotículas de condensação pela manhã.',
    },
  ];

  const sepalGeom = createSculptedPetalGeometry(0.115, 0.044, 0.012, 0.0);
  const lateralPetalGeom = createSculptedPetalGeometry(0.125, 0.072, 0.018, 0.004);
  const lipGeom = createSculptedPetalGeometry(0.115, 0.088, 0.032, 0.011);
  const orchidLeafGeom = createChanneledLeafGeometry({
    length: 0.34,
    width: 0.095,
    archHeight: 0.09,
    droopTip: 0.08,
    channelDepth: 0.014,
    baseColor: new THREE.Color('#274a22'),
    midColor: new THREE.Color('#3b6e2e'),
    tipColor: new THREE.Color('#4f8538'),
    lengthSegs: 8,
    widthSegs: 4,
  });
  geometriesToDispose.push(sepalGeom, lateralPetalGeom, lipGeom, orchidLeafGeom);

  const orchidStemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3e682a'),
    roughness: 0.62,
  });
  const velamenRootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9ea98e'),
    roughness: 0.78,
  });
  applyWetnessShader(velamenRootMat, wetness, 0.85);
  materialsToDispose.push(orchidStemMat, velamenRootMat);

  orchidSpecs.forEach((os, oi) => {
    const oGroup = new THREE.Group();
    oGroup.position.copy(os.pos);
    oGroup.rotation.y = os.rotY;

    const petalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(os.petalColor),
      roughness: 0.42,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#ffffff'),
      side: THREE.DoubleSide,
    });
    const lipMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(os.lipColor),
      roughness: 0.38,
      sheen: 0.8,
      sheenColor: new THREE.Color(os.throatColor),
      side: THREE.DoubleSide,
    });
    const throatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(os.throatColor),
      emissive: new THREE.Color(os.throatColor),
      emissiveIntensity: 0.14,
      roughness: 0.35,
    });
    materialsToDispose.push(petalMat, lipMat, throatMat);

    // Pseudobulbs + clinging silvery velamen aerial roots
    for (let pb = 0; pb < 3; pb++) {
      const bulbG = new THREE.SphereGeometry(0.048, 10, 8);
      bulbG.scale(0.8, 1.85, 0.7);
      displaceRadial(bulbG, 0.08, 6, 4, 6, pb + oi);
      geometriesToDispose.push(bulbG);
      const bulbM = new THREE.Mesh(bulbG, orchidStemMat);
      bulbM.position.set((pb - 1) * 0.075, 0.055, (pb % 2) * 0.04);
      bulbM.castShadow = true;
      oGroup.add(bulbM);
    }

    // Silvery clinging roots radiating onto moss
    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2 + oi;
      const rootG = taperedTube(
        [
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(Math.cos(ang) * 0.14, 0.01, Math.sin(ang) * 0.14),
          new THREE.Vector3(Math.cos(ang) * 0.28, -0.09, Math.sin(ang) * 0.28),
        ],
        (t) => 0.0085 * (1 - t * 0.4),
        8,
        5,
      );
      geometriesToDispose.push(rootG);
      oGroup.add(new THREE.Mesh(rootG, velamenRootMat));
    }

    // Leathery basal leaves
    for (let l = 0; l < 5; l++) {
      const lm = new THREE.Mesh(orchidLeafGeom, bromeliadLeafMat);
      lm.rotation.set(-0.35 - (l % 2) * 0.15, (l / 5) * Math.PI * 2 + 0.3, 0);
      lm.position.y = 0.06;
      lm.castShadow = true;
      oGroup.add(lm);
    }

    // 2 arching flower spikes carrying composite 6-part orchid blossoms
    const droplets: HeroDroplet[] = [];
    for (let sp = 0; sp < 2; sp++) {
      const sSign = sp === 0 ? 1 : -1;
      const spikePts = [
        new THREE.Vector3(0, 0.09, 0),
        new THREE.Vector3(sSign * 0.12, 0.38, 0.12),
        new THREE.Vector3(sSign * 0.26, 0.52, 0.28),
        new THREE.Vector3(sSign * 0.34, 0.44, 0.42),
      ];
      const stemGeom = taperedTube(spikePts, (t) => 0.009 * (1 - t * 0.45), 14, 6);
      geometriesToDispose.push(stemGeom);
      const stemMesh = new THREE.Mesh(stemGeom, orchidStemMat);
      stemMesh.castShadow = true;
      oGroup.add(stemMesh);

      const curve = new THREE.CatmullRomCurve3(spikePts);
      const blossomCount = 4;
      for (let f = 0; f < blossomCount; f++) {
        const t = 0.45 + (f / (blossomCount - 1)) * 0.52;
        const pos = curve.getPointAt(t);
        const flower = new THREE.Group();
        flower.position.copy(pos);
        flower.rotation.set(0.25, sSign * 0.4 + f * 0.35, 0);
        flower.scale.setScalar(0.82 + (1 - t) * 0.35);

        // 3 sepals (top + 2 lower-angled)
        for (const a of [0, 2.25, -2.25]) {
          const sMesh = new THREE.Mesh(sepalGeom, petalMat);
          sMesh.rotation.z = a;
          sMesh.rotation.x = -0.35;
          flower.add(sMesh);
        }
        // 2 broad lateral petals
        for (const a of [1.12, -1.12]) {
          const pMesh = new THREE.Mesh(lateralPetalGeom, petalMat);
          pMesh.rotation.z = a;
          pMesh.rotation.x = -0.25;
          flower.add(pMesh);
        }
        // Ruffled labellum (lip) + golden column
        const lipMesh = new THREE.Mesh(lipGeom, lipMat);
        lipMesh.rotation.z = Math.PI;
        lipMesh.rotation.x = 0.22;
        flower.add(lipMesh);

        const colGeom = new THREE.SphereGeometry(0.018, 8, 8);
        geometriesToDispose.push(colGeom);
        const colMesh = new THREE.Mesh(colGeom, throatMat);
        colMesh.position.set(0, 0.005, 0.025);
        flower.add(colMesh);

        // Morning dewdrop on petal edge
        const drop = new THREE.Mesh(dropletGeom, dropletMat);
        drop.position.set(0.032, -0.022, 0.075);
        drop.scale.setScalar(0.65);
        drop.userData.noAO = true;
        flower.add(drop);
        droplets.push({
          mesh: drop,
          basePos: drop.position.clone(),
          slideDir: new THREE.Vector3(0, -1, 0),
          phase: f * 1.4 + sp + oi,
          slideT: 0,
          sizeBase: 0.65,
        });

        oGroup.add(flower);
      }
    }

    const hitGeom = new THREE.SphereGeometry(0.55, 10, 10);
    geometriesToDispose.push(hitGeom);
    const hitMesh = new THREE.Mesh(hitGeom, hitMat);
    hitMesh.position.set(0, 0.34, 0.22);
    hitMesh.userData = {
      interactType: 'orquidea',
      specimenId: os.id,
      label: os.name,
    };
    oGroup.add(hitMesh);
    interactiveMeshes.push(hitMesh);

    group.add(oGroup);

    specimens.push({
      snapshot: {
        id: os.id,
        name: os.name,
        scientificName: os.scientificName,
        kind: 'orquidea',
        stratum: os.stratum,
        altitudeMeters: Number(os.pos.y.toFixed(1)),
        waterLevel: 66,
        dropletCount: droplets.length,
        faunaSummary: 'Polinizadores do dossel (borboletas e abelhas Euglossini)',
        microEcosystemNote: os.note,
        hasFrog: false,
        tadpoleCount: 0,
      },
      group: oGroup,
      worldPosition: os.pos.clone(),
      macroCameraOffset: new THREE.Vector3(-0.62, 0.56, 0.68),
      macroTargetOffset: new THREE.Vector3(0.0, 0.38, 0.18),
      hitMesh,
      tankMinY: 0,
      tankMaxY: 0,
      droplets,
      tadpoles: [],
      rippleTime: 10,
      rippleStrength: 0,
    });
  });

  // === 7. INSTANCED SECONDARY EPIPHYTIC BROMELIADS CLUSTERING ON BOUGHS & TRUNKS ===
  const miniParts: THREE.BufferGeometry[] = [];
  const miniLeaf = createChanneledLeafGeometry({
    length: 0.48,
    width: 0.11,
    archHeight: 0.18,
    droopTip: 0.14,
    channelDepth: 0.025,
    baseColor: new THREE.Color('#274a22'),
    midColor: new THREE.Color('#4c8d30'),
    tipColor: new THREE.Color('#d44d34'),
    lengthSegs: 6,
    widthSegs: 3,
  });
  for (let k = 0; k < 10; k++) {
    const yaw = (k / 10) * Math.PI * 2;
    const g = miniLeaf.clone();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(k % 2 === 0 ? -0.35 : -0.68, yaw, 0, 'YXZ'),
    );
    m.compose(new THREE.Vector3(0, (k % 2) * 0.03, 0), q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    miniParts.push(g);
  }
  miniLeaf.dispose();
  const miniBromGeom = mergeStatic(miniParts);
  miniParts.forEach((g) => g.dispose());
  geometriesToDispose.push(miniBromGeom);

  const epiphyticPositions: Array<{ pos: THREE.Vector3; rot: THREE.Euler; scale: number }> = [
    // Clinging along central trunk & major boughs
    { pos: new THREE.Vector3(1.18, 13.9, 0.42), rot: new THREE.Euler(0.2, 0.3, -0.35), scale: 0.82 },
    { pos: new THREE.Vector3(-1.15, 14.8, 0.5), rot: new THREE.Euler(0.25, 2.5, 0.25), scale: 0.78 },
    { pos: new THREE.Vector3(0.4, 16.4, -1.1), rot: new THREE.Euler(-0.3, 1.2, 0.2), scale: 0.85 },
    { pos: new THREE.Vector3(2.8, 14.95, 1.0), rot: new THREE.Euler(0.1, 0.8, 0.05), scale: 0.92 },
    { pos: new THREE.Vector3(4.6, 15.5, 1.4), rot: new THREE.Euler(0.05, 1.7, -0.1), scale: 0.88 },
    { pos: new THREE.Vector3(6.4, 15.9, 1.8), rot: new THREE.Euler(0.12, 2.2, 0.08), scale: 0.96 },
    { pos: new THREE.Vector3(-3.2, 11.9, -1.9), rot: new THREE.Euler(0.05, 0.5, 0.1), scale: 0.86 },
    { pos: new THREE.Vector3(-5.1, 12.4, -2.9), rot: new THREE.Euler(0.08, 1.9, -0.05), scale: 0.94 },
    { pos: new THREE.Vector3(-1.2, 19.65, -4.6), rot: new THREE.Euler(0.1, 0.4, 0.05), scale: 0.82 },
    { pos: new THREE.Vector3(-2.6, 20.9, -7.2), rot: new THREE.Euler(0.12, 2.4, -0.08), scale: 0.9 },
    { pos: new THREE.Vector3(-4.8, 6.38, 4.95), rot: new THREE.Euler(0.04, 1.1, 0.02), scale: 0.88 },
    { pos: new THREE.Vector3(-5.9, 7.6, 5.7), rot: new THREE.Euler(0.2, 0.6, -0.3), scale: 0.8 },
    { pos: new THREE.Vector3(8.5, 14.6, 1.5), rot: new THREE.Euler(0.15, 2.9, 0.2), scale: 0.84 },
    { pos: new THREE.Vector3(-8.2, 13.8, -3.5), rot: new THREE.Euler(0.2, 0.8, -0.22), scale: 0.9 },
    { pos: new THREE.Vector3(1.8, 12.16, -2.4), rot: new THREE.Euler(0.02, 0.4, 0.02), scale: 0.76 },
    { pos: new THREE.Vector3(-2.4, 12.16, -0.6), rot: new THREE.Euler(0.02, 2.1, 0.02), scale: 0.78 },
    { pos: new THREE.Vector3(0.1, 19.16, -9.3), rot: new THREE.Euler(0.02, 1.3, 0.02), scale: 0.82 },
    { pos: new THREE.Vector3(-2.9, 19.16, -8.5), rot: new THREE.Euler(0.02, 2.8, 0.02), scale: 0.79 },
    { pos: new THREE.Vector3(6.6, 13.16, 0.2), rot: new THREE.Euler(0.02, 0.9, 0.02), scale: 0.78 },
    { pos: new THREE.Vector3(-6.2, 11.56, -4.3), rot: new THREE.Euler(0.02, 1.7, 0.02), scale: 0.8 },
    { pos: new THREE.Vector3(-0.8, 10.6, 1.25), rot: new THREE.Euler(0.32, 3.1, 0.1), scale: 0.84 },
    { pos: new THREE.Vector3(0.95, 9.2, -0.9), rot: new THREE.Euler(-0.3, 0.7, -0.2), scale: 0.88 },
  ];

  const miniBromInstanced = new THREE.InstancedMesh(
    miniBromGeom,
    bromeliadLeafMat,
    epiphyticPositions.length,
  );
  miniBromInstanced.castShadow = true;
  miniBromInstanced.receiveShadow = true;
  epiphyticPositions.forEach((ep, i) => {
    dummy.position.copy(ep.pos);
    dummy.rotation.copy(ep.rot);
    dummy.scale.setScalar(ep.scale);
    dummy.updateMatrix();
    miniBromInstanced.setMatrixAt(i, dummy.matrix);

    const tint = 0.82 + (i % 4) * 0.08;
    colorTmp.setRGB(tint, 0.95, 0.88);
    miniBromInstanced.setColorAt(i, colorTmp);
  });
  miniBromInstanced.instanceMatrix.needsUpdate = true;
  if (miniBromInstanced.instanceColor) miniBromInstanced.instanceColor.needsUpdate = true;
  miniBromInstanced.computeBoundingSphere();
  group.add(miniBromInstanced);

  const triggerSplashOnSpecimen = (id: string, boostWater = 7) => {
    const sp = specimens.find((s) => s.snapshot.id === id);
    if (!sp) return;
    sp.rippleTime = 0;
    sp.rippleStrength = 1.0;
    sp.snapshot.waterLevel = Math.min(100, sp.snapshot.waterLevel + boostWater);
    // Start a droplet sliding down into the tank visually
    if (sp.droplets.length > 0) {
      const d = sp.droplets[Math.floor(Math.random() * sp.droplets.length)];
      d.slideT = 0.01;
    }
  };

  const update = (
    elapsed: number,
    dt: number,
    rainIntensity: number,
    irrigationOn: boolean,
    skyHorizonColor: THREE.Color,
    sunColor: THREE.Color,
  ) => {
    const hydrateRate = rainIntensity * 4.8 + (irrigationOn ? 3.2 : 0);
    const evapRate = rainIntensity < 0.05 && !irrigationOn ? 0.35 : 0;

    for (const sp of specimens) {
      // Hydrology simulation per specimen
      if (hydrateRate > 0) {
        const strFactor = sp.snapshot.kind === 'bromelia' ? 1.0 : 0.7;
        sp.snapshot.waterLevel = Math.min(100, sp.snapshot.waterLevel + hydrateRate * strFactor * dt);
      } else if (evapRate > 0) {
        const sunBonus = sp.snapshot.altitudeMeters > 16 ? 1.5 : 0.85;
        sp.snapshot.waterLevel = Math.max(22, sp.snapshot.waterLevel - evapRate * sunBonus * dt);
      }

      // Advance ripple timer
      sp.rippleTime += dt;
      if (rainIntensity > 0.25 && Math.random() < rainIntensity * dt * 2.2) {
        sp.rippleTime = 0;
        sp.rippleStrength = Math.max(sp.rippleStrength, 0.72);
      } else if (irrigationOn && Math.random() < dt * 1.4) {
        sp.rippleTime = 0;
        sp.rippleStrength = Math.max(sp.rippleStrength, 0.55);
      }

      if (sp.waterMesh && sp.waterMat) {
        const levelFrac = sp.snapshot.waterLevel / 100;
        const targetY = THREE.MathUtils.lerp(sp.tankMinY, sp.tankMaxY, levelFrac);
        sp.waterMesh.position.y = THREE.MathUtils.damp(sp.waterMesh.position.y, targetY, 2.5, dt);

        sp.waterMat.uniforms.uTime.value = elapsed;
        sp.waterMat.uniforms.uRippleTime.value = sp.rippleTime;
        sp.waterMat.uniforms.uRippleStrength.value = sp.rippleStrength;
        sp.waterMat.uniforms.uRainIntensity.value = rainIntensity;
        sp.waterMat.uniforms.uSkyColor.value.copy(skyHorizonColor);
        sp.waterMat.uniforms.uSunColor.value.copy(sunColor);

        // Animate swimming tadpoles just below the current water meniscus
        const waterY = sp.waterMesh.position.y;
        for (const tp of sp.tadpoles) {
          const ang = elapsed * tp.orbitSpeed + tp.orbitPhase;
          const rad = tp.orbitRadius * (0.85 + 0.15 * Math.sin(elapsed * 1.2 + tp.orbitPhase));
          const nx = Math.cos(ang) * rad;
          const nz = Math.sin(ang) * rad;
          tp.group.position.set(nx, waterY - tp.depthOffset, nz);
          // Point tangent to swim direction
          tp.group.rotation.y = -ang + (tp.orbitSpeed > 0 ? 0 : Math.PI);
          tp.tail.rotation.y = Math.sin(elapsed * 16 + tp.orbitPhase) * 0.42;
        }
      }

      // Animate bromeliad tree frog subtle breathing + vocal sac pulse during rain/high water
      if (sp.frog) {
        const breath = Math.sin(elapsed * 2.4 + sp.frog.phase) * 0.03;
        sp.frog.group.scale.set(1 + breath, 1 - breath * 0.5, 1 + breath);
        const singActivity = rainIntensity > 0.2 || sp.snapshot.waterLevel > 74 ? 1.0 : 0.25;
        const sacPulse = 1 + Math.max(0, Math.sin(elapsed * 4.8 + sp.frog.phase)) * 0.45 * singActivity;
        sp.frog.vocalSac.scale.setScalar(sacPulse);
        sp.frog.group.position.y =
          sp.frog.basePos.y + Math.sin(elapsed * 1.3 + sp.frog.phase) * 0.002;
      }

      // Animate accumulated water droplets swelling & rolling down leaf channels during rain/irrigation
      const wetnessBoost = Math.min(1, rainIntensity + (irrigationOn ? 0.7 : 0));
      for (const d of sp.droplets) {
        const swell = d.sizeBase * (0.72 + (sp.snapshot.waterLevel / 100) * 0.45 + wetnessBoost * 0.25);
        if (sp.snapshot.kind === 'bromelia' && (wetnessBoost > 0.15 || d.slideT > 0)) {
          d.slideT += dt * (0.14 + wetnessBoost * 0.32);
          if (d.slideT >= 1) {
            d.slideT = wetnessBoost > 0.15 ? 0.01 : 0;
            // Droplet reaches tank and triggers small ripple!
            if (sp.rippleTime > 0.45) {
              sp.rippleTime = 0;
              sp.rippleStrength = 0.48;
            }
          }
          d.mesh.position.copy(d.basePos).addScaledVector(d.slideDir, d.slideT * 0.18);
          const taper = Math.sin(d.slideT * Math.PI);
          d.mesh.scale.setScalar(swell * (0.7 + taper * 0.55));
        } else {
          d.mesh.position.copy(d.basePos);
          d.mesh.scale.setScalar(swell * (0.94 + Math.sin(elapsed * 2 + d.phase) * 0.06));
        }
      }
    }
  };

  const dispose = () => {
    geometriesToDispose.forEach((g) => g.dispose());
    materialsToDispose.forEach((m) => m.dispose());
    texturesToDispose.forEach((t) => t.dispose());
  };

  return {
    group,
    specimens,
    interactiveMeshes,
    triggerSplashOnSpecimen,
    update,
    dispose,
  };
}

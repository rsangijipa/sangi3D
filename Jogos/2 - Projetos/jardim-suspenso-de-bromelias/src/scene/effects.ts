import * as THREE from 'three';
import { IrrigationNozzle } from './architecture';

export interface SkyState {
  zenith: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  cloudDensity: number;
  starIntensity: number;
  shaftOpacity: number;
}

export interface EffectsResult {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  skyScene: THREE.Scene;
  updateSky: (state: SkyState, elapsed: number) => void;
  update: (
    elapsed: number,
    dt: number,
    camera: THREE.Camera,
    rainIntensity: number,
    irrigationOn: boolean,
    fireflyIntensity: number,
    shaftOpacity: number,
    reducedMotion: boolean,
  ) => void;
  dispose: () => void;
}

function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color('#2c6c9c') },
      uHorizon: { value: new THREE.Color('#b6d6c4') },
      uSunColor: { value: new THREE.Color('#fff2cf') },
      uSunDir: { value: new THREE.Vector3(0.5, 0.55, 0.4).normalize() },
      uTime: { value: 0 },
      uCloudDensity: { value: 0.45 },
      uStarIntensity: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uCloudDensity;
      uniform float uStarIntensity;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, -0.35, 1.0);
        float skyGrad = pow(clamp(up, 0.0, 1.0), 0.58);
        vec3 col = mix(uHorizon, uZenith, skyGrad);

        // Deep forest canopy floor shadow tone below horizon
        if (d.y < 0.0) {
          vec3 abyss = uHorizon * vec3(0.28, 0.36, 0.30);
          col = mix(uHorizon, abyss, smoothstep(0.0, -0.35, d.y));
        }

        // Solar glow & disc
        float sunDot = max(0.0, dot(d, normalize(uSunDir)));
        float halo = pow(sunDot, 7.0) * 0.42 + pow(sunDot, 48.0) * 0.75;
        float disc = smoothstep(0.9965, 0.9992, sunDot) * 2.2;
        col += uSunColor * (halo + disc);

        // Layered tropical canopy clouds overhead
        if (d.y > 0.02) {
          vec2 cloudUv = d.xz / (d.y + 0.22) * 1.45 + vec2(uTime * 0.012, uTime * 0.006);
          float c = fbm(cloudUv);
          float cloudMask = smoothstep(0.56 - uCloudDensity * 0.28, 0.84, c) * smoothstep(0.02, 0.28, d.y);
          vec3 cloudCol = mix(uHorizon * 1.08, uSunColor * 1.1, pow(sunDot, 3.0) * 0.6);
          col = mix(col, cloudCol, cloudMask * 0.55);
        }

        // Delicate stars at twilight
        if (uStarIntensity > 0.01 && d.y > 0.08) {
          vec2 st = floor(d.xz / (d.y + 0.15) * 110.0);
          float s = hash(st);
          float star = smoothstep(0.994, 0.9995, s) * uStarIntensity * smoothstep(0.08, 0.4, d.y);
          col += vec3(0.85, 0.93, 1.0) * star * 1.4;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

export function buildEnvironmentalEffects(options: {
  nozzles: IrrigationNozzle[];
  isCinema: boolean;
  isLeve: boolean;
}): EffectsResult {
  const { nozzles, isCinema, isLeve } = options;
  const group = new THREE.Group();
  group.name = 'EnvironmentalEffects';

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  // === 1. DYNAMIC SKY DOME (Also mirrored in dedicated PMREM scene) ===
  const skyGeom = new THREE.SphereGeometry(120, 32, 20);
  geometriesToDispose.push(skyGeom);
  const skyMat = createSkyMaterial();
  materialsToDispose.push(skyMat);

  const skyMesh = new THREE.Mesh(skyGeom, skyMat);
  skyMesh.userData.noAO = true;
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  // Dedicated mini sky scene for PMREM generation (reflects the actual sky gradient + sun!)
  const skyScene = new THREE.Scene();
  const pmremSkyGeom = new THREE.SphereGeometry(20, 24, 16);
  geometriesToDispose.push(pmremSkyGeom);
  const pmremSkyMesh = new THREE.Mesh(pmremSkyGeom, skyMat);
  skyScene.add(pmremSkyMesh);

  // === 2. VOLUMETRIC CANOPY SUNBEAMS (Distance & Camera-Proximity Fade!) ===
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#fff1c7') },
      uOpacity: { value: 0.16 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying float vCamDist;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vCamDist = length(mvPos.xyz);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying float vCamDist;

      void main() {
        vec3 viewDir = normalize(vViewPos);
        // Soft cylindrical edge falloff
        float edge = pow(abs(dot(vNormalView, viewDir)), 1.65);
        // Vertical fade at canopy entry & forest floor
        float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
        // Soft animated light-beam streaks filtered by overhead leaves
        float streak = 0.65 + 0.35 * sin(vUv.x * 18.0 + uTime * 0.35) * cos(vUv.y * 5.0 - uTime * 0.22);
        // CRITICAL: Fade cleanly when camera gets close so entering shaft never becomes a white veil
        float camFade = smoothstep(1.4, 5.2, vCamDist) * smoothstep(42.0, 14.0, vCamDist);

        float alpha = edge * vertical * streak * camFade * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  materialsToDispose.push(shaftMat);

  const shaftGeom = new THREE.CylinderGeometry(1.1, 3.6, 28, 16, 1, true);
  geometriesToDispose.push(shaftGeom);

  const shaftGroup = new THREE.Group();
  const shaftPlacements = [
    { pos: new THREE.Vector3(2.2, 16.5, 2.2), rot: new THREE.Euler(0.24, 0.2, 0.28) },
    { pos: new THREE.Vector3(-4.2, 14.5, -1.8), rot: new THREE.Euler(0.24, 0.2, 0.28) },
    { pos: new THREE.Vector3(6.8, 17.5, 0.5), rot: new THREE.Euler(0.24, 0.2, 0.28) },
    { pos: new THREE.Vector3(-1.4, 21.0, -7.2), rot: new THREE.Euler(0.24, 0.2, 0.28) },
  ];
  shaftPlacements.forEach((sp) => {
    const m = new THREE.Mesh(shaftGeom, shaftMat);
    m.position.copy(sp.pos);
    m.rotation.copy(sp.rot);
    m.userData.noAO = true;
    m.renderOrder = 4;
    shaftGroup.add(m);
  });
  group.add(shaftGroup);

  // === 3. GPU SUNLIT POLLEN / DUST PARTICLES (Gleam inside sunbeams) ===
  const dustCount = isCinema ? 420 : isLeve ? 160 : 280;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 24;
    dustPositions[i * 3 + 1] = 4 + Math.random() * 20;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 24;
    dustSeeds[i] = Math.random() * 6.283;
  }
  const dustGeom = new THREE.BufferGeometry();
  dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeom.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 1));
  geometriesToDispose.push(dustGeom);

  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.65 },
      uColor: { value: new THREE.Color('#fff0bf') },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.28 + aSeed) * 0.85;
        p.y += cos(uTime * 0.22 + aSeed * 1.4) * 0.55;
        p.z += sin(uTime * 0.25 + aSeed * 2.1) * 0.75;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = length(mv.xyz);
        vAlpha = smoothstep(0.9, 3.2, dist) * smoothstep(26.0, 9.0, dist) * (0.45 + 0.55 * sin(uTime * 1.6 + aSeed * 4.0));
        gl_PointSize = clamp(24.0 / max(1.0, dist), 1.5, 5.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(uColor, glow * vAlpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  materialsToDispose.push(dustMat);

  const dustPoints = new THREE.Points(dustGeom, dustMat);
  dustPoints.userData.noAO = true;
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  // === 4. GPU TROPICAL RAIN STREAKS ===
  const rainCount = isCinema ? 1100 : isLeve ? 420 : 720;
  const rainOffsets = new Float32Array(rainCount * 3);
  const rainSpeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    rainOffsets[i * 3] = (Math.random() - 0.5) * 28;
    rainOffsets[i * 3 + 1] = Math.random() * 26;
    rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 28;
    rainSpeeds[i] = 14 + Math.random() * 7;
  }

  // Thin vertical streak quad instanced purely in GPU vertex shader
  const streakBase = new THREE.PlaneGeometry(0.016, 0.52);
  const rainGeom = new THREE.InstancedBufferGeometry();
  rainGeom.index = streakBase.index;
  rainGeom.attributes.position = streakBase.attributes.position;
  rainGeom.attributes.uv = streakBase.attributes.uv;
  rainGeom.setAttribute('aOffset', new THREE.InstancedBufferAttribute(rainOffsets, 3));
  rainGeom.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(rainSpeeds, 1));
  rainGeom.instanceCount = rainCount;
  streakBase.dispose();
  geometriesToDispose.push(rainGeom);

  const rainMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: `
      attribute vec3 aOffset;
      attribute float aSpeed;
      uniform float uTime;
      uniform vec3 uCamPos;
      varying vec2 vUv;
      varying float vFade;

      void main() {
        vUv = uv;
        vec3 base = aOffset;
        base.y = mod(base.y - uTime * aSpeed, 26.0) + 1.0;
        // Center rain volume smoothly around camera XZ
        base.x = mod(base.x - uCamPos.x + 14.0, 28.0) - 14.0 + uCamPos.x;
        base.z = mod(base.z - uCamPos.z + 14.0, 28.0) - 14.0 + uCamPos.z;

        // Cylindrical billboard facing camera horizontally with slight wind slant
        vec3 toCam = normalize(vec3(uCamPos.x - base.x, 0.0, uCamPos.z - base.z));
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
        vec3 up = normalize(vec3(0.08, 1.0, 0.04));
        vec3 worldPos = base + right * position.x + up * position.y;

        float dist = length(uCamPos - base);
        vFade = smoothstep(0.6, 2.2, dist) * smoothstep(20.0, 6.0, dist);
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec2 vUv;
      varying float vFade;

      void main() {
        float alpha = sin(vUv.y * 3.14159) * (1.0 - abs(vUv.x - 0.5) * 2.0) * vFade * uIntensity * 0.45;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(0.82, 0.92, 0.96, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  materialsToDispose.push(rainMat);

  const rainMesh = new THREE.Mesh(rainGeom, rainMat);
  rainMesh.userData.noAO = true;
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  group.add(rainMesh);

  // === 5. INTERACTIVE IRRIGATION MIST & DROPLET SPRAY ===
  const particlesPerNozzle = isLeve ? 36 : 70;
  const totalMist = Math.max(1, nozzles.length * particlesPerNozzle);
  const mistOrigin = new Float32Array(totalMist * 3);
  const mistDir = new Float32Array(totalMist * 3);
  const mistPhase = new Float32Array(totalMist);

  let mIdx = 0;
  nozzles.forEach((n) => {
    for (let k = 0; k < particlesPerNozzle; k++) {
      mistOrigin[mIdx * 3] = n.position.x;
      mistOrigin[mIdx * 3 + 1] = n.position.y - 0.05;
      mistOrigin[mIdx * 3 + 2] = n.position.z;

      // Cone spray spread
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.2 + Math.random() * 0.55;
      mistDir[mIdx * 3] = n.direction.x + Math.cos(angle) * spread;
      mistDir[mIdx * 3 + 1] = n.direction.y - 0.2;
      mistDir[mIdx * 3 + 2] = n.direction.z + Math.sin(angle) * spread;
      mistPhase[mIdx] = Math.random();
      mIdx++;
    }
  });

  const mistGeom = new THREE.BufferGeometry();
  mistGeom.setAttribute('position', new THREE.BufferAttribute(mistOrigin, 3));
  mistGeom.setAttribute('aDir', new THREE.BufferAttribute(mistDir, 3));
  mistGeom.setAttribute('aPhase', new THREE.BufferAttribute(mistPhase, 1));
  geometriesToDispose.push(mistGeom);

  const mistMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aDir;
      attribute float aPhase;
      uniform float uTime;
      varying float vLife;

      void main() {
        float t = fract(uTime * 0.65 + aPhase);
        vLife = t;
        vec3 p = position + aDir * (t * 2.45) + vec3(0.0, -1.25 * t * t, 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, length(mv.xyz));
        gl_PointSize = clamp((16.0 + t * 28.0) / dist, 2.0, 26.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uStrength;
      varying float vLife;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.05, d);
        float lifeFade = smoothstep(0.0, 0.14, vLife) * smoothstep(1.0, 0.35, vLife);
        gl_FragColor = vec4(0.86, 0.96, 1.0, soft * lifeFade * uStrength * 0.42);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  materialsToDispose.push(mistMat);

  const mistPoints = new THREE.Points(mistGeom, mistMat);
  mistPoints.userData.noAO = true;
  mistPoints.frustumCulled = false;
  group.add(mistPoints);

  // === 6. TWILIGHT CANOPY FIREFLIES (VAGA-LUMES) ===
  const fireflyCount = isLeve ? 35 : 75;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffSeed = new Float32Array(fireflyCount);
  for (let i = 0; i < fireflyCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 1.5 + Math.random() * 11;
    ffPos[i * 3] = Math.cos(ang) * rad;
    ffPos[i * 3 + 1] = 6.2 + Math.random() * 14.5;
    ffPos[i * 3 + 2] = Math.sin(ang) * rad;
    ffSeed[i] = Math.random() * 10;
  }
  const ffGeom = new THREE.BufferGeometry();
  ffGeom.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeom.setAttribute('aSeed', new THREE.BufferAttribute(ffSeed, 1));
  geometriesToDispose.push(ffGeom);

  const ffMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vPulse;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.55 + aSeed) * 1.1;
        p.y += cos(uTime * 0.72 + aSeed * 1.7) * 0.65;
        p.z += cos(uTime * 0.48 + aSeed * 2.3) * 1.1;
        vPulse = pow(0.5 + 0.5 * sin(uTime * 2.4 + aSeed * 5.0), 2.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(42.0 / max(1.0, length(mv.xyz)), 3.0, 12.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying float vPulse;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.2);
        // Emissive HDR > 1.2 so fireflies softly bloom at twilight
        vec3 col = vec3(1.55, 1.35, 0.45);
        gl_FragColor = vec4(col, glow * vPulse * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  materialsToDispose.push(ffMat);

  const fireflyPoints = new THREE.Points(ffGeom, ffMat);
  fireflyPoints.userData.noAO = true;
  fireflyPoints.frustumCulled = false;
  group.add(fireflyPoints);

  // === 7. ANIMATED TROPICAL INSECTS: MORPHO BUTTERFLIES & EMERALD DRAGONFLIES ===
  interface AnimatedInsect {
    group: THREE.Group;
    leftWing: THREE.Object3D;
    rightWing: THREE.Object3D;
    center: THREE.Vector3;
    radiusX: number;
    radiusZ: number;
    bobAmp: number;
    speed: number;
    flapSpeed: number;
    phase: number;
  }

  const insects: AnimatedInsect[] = [];

  // Wing shape for butterflies
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.06, 0.08, 0.14, 0.07, 0.13, 0.01);
  wingShape.bezierCurveTo(0.11, -0.02, 0.11, -0.08, 0.05, -0.075);
  wingShape.bezierCurveTo(0.02, -0.06, 0.01, -0.02, 0, 0);
  const butterflyWingGeom = new THREE.ShapeGeometry(wingShape, 8);
  geometriesToDispose.push(butterflyWingGeom);

  const morphoMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2488e8'),
    emissive: new THREE.Color('#0c3068'),
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.35,
    iridescence: 0.85,
    side: THREE.DoubleSide,
  });
  const heliconiusMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e88924'),
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const insectBodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1f1b'),
    roughness: 0.5,
  });
  const dragonflyBodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#19b37d'),
    roughness: 0.18,
    metalness: 0.72,
    iridescence: 0.9,
  });
  const dragonflyWingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d8f5ff'),
    transparent: true,
    opacity: 0.45,
    roughness: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materialsToDispose.push(morphoMat, heliconiusMat, insectBodyMat, dragonflyBodyMat, dragonflyWingMat);

  const butterflySpecs = [
    { center: new THREE.Vector3(1.6, 13.8, 2.2), rx: 2.6, rz: 2.2, mat: morphoMat, speed: 0.42 },
    { center: new THREE.Vector3(6.8, 14.5, 1.4), rx: 2.3, rz: 2.0, mat: morphoMat, speed: 0.36 },
    { center: new THREE.Vector3(-1.4, 20.4, -7.4), rx: 2.8, rz: 2.4, mat: heliconiusMat, speed: 0.46 },
    { center: new THREE.Vector3(-4.0, 7.6, 4.4), rx: 2.1, rz: 1.9, mat: heliconiusMat, speed: 0.38 },
  ];

  const bBodyGeom = new THREE.CapsuleGeometry(0.008, 0.045, 4, 6);
  bBodyGeom.rotateX(Math.PI * 0.5);
  geometriesToDispose.push(bBodyGeom);

  butterflySpecs.forEach((bs, idx) => {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(bBodyGeom, insectBodyMat);
    bg.add(body);

    const rw = new THREE.Mesh(butterflyWingGeom, bs.mat);
    rw.rotation.x = Math.PI * 0.5;
    const lw = new THREE.Mesh(butterflyWingGeom, bs.mat);
    lw.rotation.x = Math.PI * 0.5;
    lw.scale.x = -1;
    bg.add(rw, lw);
    bg.traverse((o) => {
      o.userData.noAO = true;
    });
    group.add(bg);

    insects.push({
      group: bg,
      leftWing: lw,
      rightWing: rw,
      center: bs.center,
      radiusX: bs.rx,
      radiusZ: bs.rz,
      bobAmp: 0.48,
      speed: bs.speed,
      flapSpeed: 10.5,
      phase: idx * 1.9,
    });
  });

  // Emerald Dragonflies hovering near bromeliad water reservoirs
  const dfBodyGeom = new THREE.CylinderGeometry(0.006, 0.004, 0.14, 6);
  dfBodyGeom.rotateX(Math.PI * 0.5);
  const dfWingGeom = new THREE.PlaneGeometry(0.095, 0.022);
  dfWingGeom.translate(0.048, 0, 0);
  geometriesToDispose.push(dfBodyGeom, dfWingGeom);

  const dragonflySpecs = [
    { center: new THREE.Vector3(1.52, 13.05, 1.98), rx: 0.72, rz: 0.65 },
    { center: new THREE.Vector3(-1.72, 12.95, 1.88), rx: 0.68, rz: 0.58 },
    { center: new THREE.Vector3(-3.32, 7.02, 5.22), rx: 0.65, rz: 0.62 },
  ];

  dragonflySpecs.forEach((ds, idx) => {
    const dg = new THREE.Group();
    const body = new THREE.Mesh(dfBodyGeom, dragonflyBodyMat);
    dg.add(body);

    const rw = new THREE.Mesh(dfWingGeom, dragonflyWingMat);
    rw.rotation.x = -Math.PI * 0.5;
    const lw = new THREE.Mesh(dfWingGeom, dragonflyWingMat);
    lw.rotation.x = -Math.PI * 0.5;
    lw.scale.x = -1;
    dg.add(rw, lw);
    dg.traverse((o) => {
      o.userData.noAO = true;
    });
    group.add(dg);

    insects.push({
      group: dg,
      leftWing: lw,
      rightWing: rw,
      center: ds.center,
      radiusX: ds.rx,
      radiusZ: ds.rz,
      bobAmp: 0.16,
      speed: 0.95,
      flapSpeed: 32,
      phase: idx * 2.4 + 0.5,
    });
  });

  let mistBlend = 0;

  const updateSky = (state: SkyState, elapsed: number) => {
    skyMat.uniforms.uZenith.value.copy(state.zenith);
    skyMat.uniforms.uHorizon.value.copy(state.horizon);
    skyMat.uniforms.uSunColor.value.copy(state.sunColor);
    skyMat.uniforms.uSunDir.value.copy(state.sunDir);
    skyMat.uniforms.uCloudDensity.value = state.cloudDensity;
    skyMat.uniforms.uStarIntensity.value = state.starIntensity;
    skyMat.uniforms.uTime.value = elapsed;
    shaftMat.uniforms.uColor.value.copy(state.sunColor);
  };

  const update = (
    elapsed: number,
    dt: number,
    camera: THREE.Camera,
    rainIntensity: number,
    irrigationOn: boolean,
    fireflyIntensity: number,
    shaftOpacity: number,
    reducedMotion: boolean,
  ) => {
    const animScale = reducedMotion ? 0.18 : 1.0;
    const t = elapsed * animScale;

    // Sky dome follows camera position so horizon stays infinitely distant
    skyMesh.position.copy(camera.position);

    shaftMat.uniforms.uTime.value = t;
    shaftMat.uniforms.uOpacity.value = shaftOpacity;
    shaftGroup.visible = shaftOpacity > 0.005;

    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uOpacity.value = Math.max(0.08, shaftOpacity * 3.8);

    rainMesh.visible = rainIntensity > 0.02;
    if (rainMesh.visible) {
      rainMat.uniforms.uTime.value = t;
      rainMat.uniforms.uIntensity.value = rainIntensity;
      rainMat.uniforms.uCamPos.value.copy(camera.position);
    }

    mistBlend = THREE.MathUtils.damp(mistBlend, irrigationOn ? 1 : 0, 3.2, dt);
    mistPoints.visible = mistBlend > 0.01;
    if (mistPoints.visible) {
      mistMat.uniforms.uTime.value = t;
      mistMat.uniforms.uStrength.value = mistBlend;
    }

    fireflyPoints.visible = fireflyIntensity > 0.01;
    if (fireflyPoints.visible) {
      ffMat.uniforms.uTime.value = t;
      ffMat.uniforms.uIntensity.value = fireflyIntensity;
    }

    // Animate butterflies & dragonflies along smooth figure-8 canopy paths
    const activeWeather = rainIntensity > 0.55 ? 0.25 : 1.0;
    for (const ins of insects) {
      const a = t * ins.speed * activeWeather + ins.phase;
      const x = ins.center.x + Math.sin(a) * ins.radiusX;
      const z = ins.center.z + Math.sin(a * 2) * 0.5 * ins.radiusZ;
      const y = ins.center.y + Math.cos(a * 1.7) * ins.bobAmp;

      const dx = Math.cos(a) * ins.radiusX;
      const dz = Math.cos(a * 2) * ins.radiusZ;
      ins.group.position.set(x, y, z);
      ins.group.rotation.y = Math.atan2(dx, dz);

      const flap = Math.sin(t * ins.flapSpeed + ins.phase) * 0.85;
      ins.rightWing.rotation.z = flap;
      ins.leftWing.rotation.z = -flap;
    }
  };

  const dispose = () => {
    geometriesToDispose.forEach((g) => g.dispose());
    materialsToDispose.forEach((m) => m.dispose());
  };

  return {
    group,
    skyMesh,
    skyScene,
    updateSky,
    update,
    dispose,
  };
}

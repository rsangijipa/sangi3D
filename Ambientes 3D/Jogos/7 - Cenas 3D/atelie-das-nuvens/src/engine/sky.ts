import * as THREE from 'three';
import { WeatherPresetId } from './types';

interface AtmosphereConfig {
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  seaCloudColor: THREE.Color;
  seaCloudEmissive: THREE.Color;
  beamColor: THREE.Color;
  beamOpacity: number;
  starIntensity: number;
  lanternGlow: number;
  exposure: number;
  gradeGain: THREE.Vector3;
  gradeLift: THREE.Vector3;
  gradeSat: number;
  gradeContrast: number;
}

const PRESETS: Record<WeatherPresetId, AtmosphereConfig> = {
  manha: {
    skyTop: new THREE.Color('#5a9ee0'),
    skyMid: new THREE.Color('#97c9f2'),
    skyHorizon: new THREE.Color('#fcecd8'),
    sunColor: new THREE.Color('#fff1d6'),
    sunDir: new THREE.Vector3(0.55, 0.52, -0.65).normalize(),
    sunIntensity: 3.1,
    hemiSky: new THREE.Color('#b6ddff'),
    hemiGround: new THREE.Color('#d4c7df'),
    hemiIntensity: 0.72,
    ambientColor: new THREE.Color('#e2ecff'),
    ambientIntensity: 0.25,
    fogColor: new THREE.Color('#e6eef8'),
    fogDensity: 0.0115,
    seaCloudColor: new THREE.Color('#f7f9ff'),
    seaCloudEmissive: new THREE.Color('#dce8f8'),
    beamColor: new THREE.Color('#fff5de'),
    beamOpacity: 0.22,
    starIntensity: 0.0,
    lanternGlow: 0.22,
    exposure: 1.0,
    gradeGain: new THREE.Vector3(1.01, 1.0, 0.99),
    gradeLift: new THREE.Vector3(0.0, 0.004, 0.008),
    gradeSat: 1.05,
    gradeContrast: 1.02,
  },
  pordosol: {
    skyTop: new THREE.Color('#4a558e'),
    skyMid: new THREE.Color('#cc848a'),
    skyHorizon: new THREE.Color('#ffbe86'),
    sunColor: new THREE.Color('#ffaa66'),
    sunDir: new THREE.Vector3(-0.72, 0.24, -0.65).normalize(),
    sunIntensity: 3.6,
    hemiSky: new THREE.Color('#f2a99c'),
    hemiGround: new THREE.Color('#746594'),
    hemiIntensity: 0.62,
    ambientColor: new THREE.Color('#d29cb0'),
    ambientIntensity: 0.22,
    fogColor: new THREE.Color('#f0bfa4'),
    fogDensity: 0.013,
    seaCloudColor: new THREE.Color('#ffe4d4'),
    seaCloudEmissive: new THREE.Color('#d18f8e'),
    beamColor: new THREE.Color('#ffc98a'),
    beamOpacity: 0.3,
    starIntensity: 0.25,
    lanternGlow: 1.05,
    exposure: 1.02,
    gradeGain: new THREE.Vector3(1.04, 0.99, 0.94),
    gradeLift: new THREE.Vector3(0.01, 0.002, 0.012),
    gradeSat: 1.1,
    gradeContrast: 1.04,
  },
  noite: {
    skyTop: new THREE.Color('#131b38'),
    skyMid: new THREE.Color('#25315c'),
    skyHorizon: new THREE.Color('#4d5888'),
    sunColor: new THREE.Color('#c8d9ff'),
    sunDir: new THREE.Vector3(0.45, 0.56, -0.7).normalize(),
    sunIntensity: 1.65,
    hemiSky: new THREE.Color('#5a72b0'),
    hemiGround: new THREE.Color('#282a4a'),
    hemiIntensity: 0.52,
    ambientColor: new THREE.Color('#455586'),
    ambientIntensity: 0.24,
    fogColor: new THREE.Color('#34406b'),
    fogDensity: 0.0125,
    seaCloudColor: new THREE.Color('#9db1de'),
    seaCloudEmissive: new THREE.Color('#364473'),
    beamColor: new THREE.Color('#a8c4ff'),
    beamOpacity: 0.16,
    starIntensity: 1.0,
    lanternGlow: 1.45,
    exposure: 1.08,
    gradeGain: new THREE.Vector3(0.95, 0.98, 1.05),
    gradeLift: new THREE.Vector3(0.004, 0.006, 0.016),
    gradeSat: 1.02,
    gradeContrast: 1.05,
  },
  brisa: {
    skyTop: new THREE.Color('#86b8db'),
    skyMid: new THREE.Color('#c6dff2'),
    skyHorizon: new THREE.Color('#fae2e8'),
    sunColor: new THREE.Color('#fff5ea'),
    sunDir: new THREE.Vector3(0.28, 0.62, -0.73).normalize(),
    sunIntensity: 2.55,
    hemiSky: new THREE.Color('#d8eaff'),
    hemiGround: new THREE.Color('#e8d4e0'),
    hemiIntensity: 0.78,
    ambientColor: new THREE.Color('#eef2ff'),
    ambientIntensity: 0.3,
    fogColor: new THREE.Color('#f0e8ef'),
    fogDensity: 0.0145,
    seaCloudColor: new THREE.Color('#fdf8fc'),
    seaCloudEmissive: new THREE.Color('#e6d9eb'),
    beamColor: new THREE.Color('#fff0f5'),
    beamOpacity: 0.19,
    starIntensity: 0.0,
    lanternGlow: 0.42,
    exposure: 0.96,
    gradeGain: new THREE.Vector3(1.01, 1.0, 1.02),
    gradeLift: new THREE.Vector3(0.008, 0.006, 0.01),
    gradeSat: 0.98,
    gradeContrast: 0.99,
  },
};

export interface SkyAndAtmosphereRig {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  current: AtmosphereConfig;
  setPreset: (preset: WeatherPresetId, instant?: boolean) => void;
  update: (
    elapsed: number,
    dt: number,
    cameraPos: THREE.Vector3,
    reducedMotion: boolean,
    onShadowRefresh: () => void,
    onTransitionComplete: () => void
  ) => void;
  rebuildEnvironmentMap: (renderer: THREE.WebGLRenderer, scene: THREE.Scene) => void;
  dispose: () => void;
}

function cloneConfig(c: AtmosphereConfig): AtmosphereConfig {
  return {
    skyTop: c.skyTop.clone(),
    skyMid: c.skyMid.clone(),
    skyHorizon: c.skyHorizon.clone(),
    sunColor: c.sunColor.clone(),
    sunDir: c.sunDir.clone(),
    sunIntensity: c.sunIntensity,
    hemiSky: c.hemiSky.clone(),
    hemiGround: c.hemiGround.clone(),
    hemiIntensity: c.hemiIntensity,
    ambientColor: c.ambientColor.clone(),
    ambientIntensity: c.ambientIntensity,
    fogColor: c.fogColor.clone(),
    fogDensity: c.fogDensity,
    seaCloudColor: c.seaCloudColor.clone(),
    seaCloudEmissive: c.seaCloudEmissive.clone(),
    beamColor: c.beamColor.clone(),
    beamOpacity: c.beamOpacity,
    starIntensity: c.starIntensity,
    lanternGlow: c.lanternGlow,
    exposure: c.exposure,
    gradeGain: c.gradeGain.clone(),
    gradeLift: c.gradeLift.clone(),
    gradeSat: c.gradeSat,
    gradeContrast: c.gradeContrast,
  };
}

export function createSkyAndAtmosphere(
  scene: THREE.Scene,
  isSoftwareGl: boolean
): SkyAndAtmosphereRig {
  const disposables: { dispose: () => void }[] = [];

  const current = cloneConfig(PRESETS.manha);
  let startCfg = cloneConfig(PRESETS.manha);
  let targetCfg = PRESETS.manha;
  let transitionTime = 1;
  const transitionDuration = 3.4;
  let transitioning = false;

  // --- 1. LIGHTING RIG (Warm/Cool contrast + Tight Orthographic Shadow Frustum) ---
  const sunLight = new THREE.DirectionalLight(current.sunColor, current.sunIntensity);
  sunLight.position.copy(current.sunDir).multiplyScalar(28);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(isSoftwareGl ? 512 : 1024, isSoftwareGl ? 512 : 1024);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 56;
  sunLight.shadow.camera.left = -14;
  sunLight.shadow.camera.right = 14;
  sunLight.shadow.camera.top = 12;
  sunLight.shadow.camera.bottom = -12;
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  sunLight.shadow.radius = 3.2;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    current.hemiSky,
    current.hemiGround,
    current.hemiIntensity
  );
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(current.ambientColor, current.ambientIntensity);
  scene.add(ambientLight);

  const fog = new THREE.FogExp2(current.fogColor.getHex(), current.fogDensity);
  scene.fog = fog;

  // --- 2. PROCEDURAL DYNAMIC SKY DOME SHADER ---
  const skyGeo = new THREE.SphereGeometry(140, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: current.skyTop.clone() },
      uMidColor: { value: current.skyMid.clone() },
      uHorizonColor: { value: current.skyHorizon.clone() },
      uSunDir: { value: current.sunDir.clone() },
      uSunColor: { value: current.sunColor.clone() },
      uStarIntensity: { value: current.starIntensity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uStarIntensity;
      uniform float uTime;
      varying vec3 vWorldDir;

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
          p = p * 2.03 + vec2(7.3, 4.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.25, 1.0);

        // Smooth three-band sky gradient
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
        // Soft cloud-sea glow beneath horizon
        col = mix(col, mix(uHorizonColor, uMidColor, 0.35), smoothstep(0.0, -0.22, h));

        // Sun / Moon disc + atmospheric Mie halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 7.0) * 0.38 + pow(sunDot, 48.0) * 0.45;
        float disc = smoothstep(0.9965, 0.9988, sunDot);
        col += uSunColor * (halo + disc * 0.95);

        // Drifting high cirrus wisps above horizon
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.22) * 1.35 + vec2(uTime * 0.008, uTime * 0.003);
          float c1 = fbm(uv);
          float c2 = fbm(uv * 2.2 - vec2(uTime * 0.012, 0.0));
          float wisp = smoothstep(0.52, 0.82, c1 * 0.65 + c2 * 0.35) * smoothstep(0.03, 0.26, dir.y) * smoothstep(0.95, 0.4, dir.y);
          vec3 wispCol = mix(uHorizonColor, vec3(1.0), 0.45);
          col = mix(col, wispCol, wisp * 0.36);
        }

        // Gentle twinkling stars at twilight / night
        if (uStarIntensity > 0.01 && dir.y > 0.06) {
          vec2 starGrid = floor(dir.xz / (dir.y + 0.35) * 95.0);
          float s = hash(starGrid);
          if (s > 0.991) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + s * 620.0);
            float elev = smoothstep(0.06, 0.35, dir.y);
            col += vec3(0.95, 0.97, 1.0) * twinkle * elev * uStarIntensity * 0.9;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.userData.noAO = true;
  scene.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // --- 3. INFINITE SEA OF CLOUDS BELOW (InstancedMesh + Soft Mist Deck) ---
  const seaMat = new THREE.MeshStandardMaterial({
    color: current.seaCloudColor.clone(),
    emissive: current.seaCloudEmissive.clone(),
    emissiveIntensity: 0.32,
    roughness: 0.96,
    metalness: 0.0,
  });
  disposables.push(seaMat);

  // Sculpted organic puff unit geometry for instanced cloud sea
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const pPos = puffGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const y = pPos.getY(i);
    const z = pPos.getZ(i);
    const bump = 1 + 0.14 * Math.sin(x * 3.1 + z * 2.4) * Math.cos(y * 2.7);
    pPos.setXYZ(i, x * bump * 1.45, y * bump * 0.68, z * bump * 1.25);
  }
  puffGeo.computeVertexNormals();
  disposables.push(puffGeo);

  const seaCount = 130;
  const seaInstanced = new THREE.InstancedMesh(puffGeo, seaMat, seaCount);
  seaInstanced.frustumCulled = false;
  seaInstanced.receiveShadow = false;
  seaInstanced.castShadow = false;
  seaInstanced.userData.noAO = true;

  const seaData: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number; speed: number; phase: number }[] = [];
  const dummy = new THREE.Object3D();
  const tintCol = new THREE.Color();

  for (let i = 0; i < seaCount; i++) {
    // Ring + wide field beneath and around the sanctuary (leaving clear view around platforms)
    const isNear = i < 36;
    const angle = (i / (isNear ? 36 : seaCount - 36)) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const dist = isNear ? 12 + Math.random() * 18 : 24 + Math.random() * 68;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = isNear ? -4.2 - Math.random() * 3.2 : -6.5 + (Math.random() - 0.35) * 7.5;
    const baseS = isNear ? 3.2 + Math.random() * 3.6 : 5.5 + Math.random() * 8.5;

    const entry = {
      x,
      y,
      z,
      sx: baseS * (0.9 + Math.random() * 0.45),
      sy: baseS * (0.55 + Math.random() * 0.35),
      sz: baseS * (0.85 + Math.random() * 0.45),
      rot: Math.random() * Math.PI * 2,
      speed: 0.14 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
    };
    seaData.push(entry);

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, entry.rot, 0);
    dummy.scale.set(entry.sx, entry.sy, entry.sz);
    dummy.updateMatrix();
    seaInstanced.setMatrixAt(i, dummy.matrix);

    const shade = 0.92 + Math.random() * 0.08;
    tintCol.setRGB(shade, shade * 0.99, Math.min(1, shade * 1.02));
    seaInstanced.setColorAt(i, tintCol);
  }
  seaInstanced.instanceMatrix.needsUpdate = true;
  if (seaInstanced.instanceColor) seaInstanced.instanceColor.needsUpdate = true;
  seaInstanced.computeBoundingSphere();
  scene.add(seaInstanced);

  // Soft translucent horizon cloud deck floor far beneath
  const deckGeo = new THREE.CircleGeometry(130, 32);
  deckGeo.rotateX(-Math.PI / 2);
  const deckMat = new THREE.MeshBasicMaterial({
    color: current.fogColor.clone(),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.position.y = -9.5;
  deckMesh.userData.noAO = true;
  scene.add(deckMesh);
  disposables.push(deckGeo, deckMat);

  // --- 4. VOLUMETRIC SUNBEAMS (Distance + Camera-Proximity Fade) ---
  const beamGroup = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(1.4, 4.6, 26, 20, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: current.beamColor.clone() },
      uOpacity: { value: current.beamOpacity },
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform vec3 uCamPos;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      void main() {
        // Soft vertical fade at top and bottom of shaft
        float vertFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        // Grazing view-angle fade so cylinder edges vanish softly
        vec3 viewDir = normalize(uCamPos - vWorldPos);
        float edgeFade = pow(abs(dot(vNormalW, viewDir)), 1.65);

        // Soft animated internal light ribbons
        float streak = 0.65 + 0.35 * sin(vUv.x * 18.849 + uTime * 0.25) * cos(vUv.y * 6.0 - uTime * 0.18);

        // CRITICAL: Fade smoothly when camera approaches or enters the beam (never a white veil!)
        float camDist = length(uCamPos - vWorldPos);
        float nearFade = smoothstep(3.0, 9.5, camDist);
        float farFade = smoothstep(55.0, 18.0, camDist);

        float alpha = vertFade * edgeFade * streak * nearFade * farFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const beamSpecs = [
    { pos: new THREE.Vector3(-4.5, 9.5, -6.5), rot: new THREE.Euler(0.28, 0.1, -0.34), scale: 1.1 },
    { pos: new THREE.Vector3(2.8, 10.2, -5.2), rot: new THREE.Euler(0.24, -0.15, -0.32), scale: 1.25 },
    { pos: new THREE.Vector3(8.5, 9.0, -7.8), rot: new THREE.Euler(0.3, 0.05, -0.36), scale: 0.95 },
  ];

  beamSpecs.forEach((b) => {
    const m = new THREE.Mesh(beamGeo, beamMat);
    m.position.copy(b.pos);
    m.rotation.copy(b.rot);
    m.scale.setScalar(b.scale);
    m.userData.noAO = true;
    m.renderOrder = 3;
    beamGroup.add(m);
  });
  scene.add(beamGroup);
  disposables.push(beamGeo, beamMat);

  // --- 5. SCENE-GENERATED PMREM ENVIRONMENT MAP ---
  let currentEnvRT: THREE.WebGLRenderTarget | null = null;
  const envScene = new THREE.Scene();
  const envDomeGeo = new THREE.SphereGeometry(20, 16, 12);
  const envDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: current.skyTop.clone() },
      uHorizon: { value: current.skyHorizon.clone() },
      uGround: { value: current.hemiGround.clone() },
      uSunDir: { value: current.sunDir.clone() },
      uSunCol: { value: current.sunColor.clone() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = d.y >= 0.0
          ? mix(uHorizon, uTop, smoothstep(0.0, 0.75, d.y))
          : mix(uHorizon, uGround, smoothstep(0.0, -0.6, d.y));
        float sun = pow(max(dot(d, normalize(uSunDir)), 0.0), 18.0);
        col += uSunCol * sun * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const envDome = new THREE.Mesh(envDomeGeo, envDomeMat);
  envScene.add(envDome);
  disposables.push(envDomeGeo, envDomeMat);

  const rebuildEnvironmentMap = (renderer: THREE.WebGLRenderer, targetScene: THREE.Scene) => {
    envDomeMat.uniforms.uTop.value.copy(current.skyTop);
    envDomeMat.uniforms.uHorizon.value.copy(current.skyHorizon);
    envDomeMat.uniforms.uGround.value.copy(current.hemiGround);
    envDomeMat.uniforms.uSunDir.value.copy(current.sunDir);
    envDomeMat.uniforms.uSunCol.value.copy(current.sunColor);

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const nextRT = pmrem.fromScene(envScene, 0.04);
    if (currentEnvRT) {
      currentEnvRT.dispose();
    }
    currentEnvRT = nextRT;
    targetScene.environment = nextRT.texture;
    pmrem.dispose();
  };

  const applyConfigToScene = () => {
    skyMat.uniforms.uTopColor.value.copy(current.skyTop);
    skyMat.uniforms.uMidColor.value.copy(current.skyMid);
    skyMat.uniforms.uHorizonColor.value.copy(current.skyHorizon);
    skyMat.uniforms.uSunDir.value.copy(current.sunDir);
    skyMat.uniforms.uSunColor.value.copy(current.sunColor);
    skyMat.uniforms.uStarIntensity.value = current.starIntensity;

    sunLight.color.copy(current.sunColor);
    sunLight.intensity = current.sunIntensity;
    sunLight.position.copy(current.sunDir).multiplyScalar(28);

    hemiLight.color.copy(current.hemiSky);
    hemiLight.groundColor.copy(current.hemiGround);
    hemiLight.intensity = current.hemiIntensity;

    ambientLight.color.copy(current.ambientColor);
    ambientLight.intensity = current.ambientIntensity;

    fog.color.copy(current.fogColor);
    fog.density = current.fogDensity;

    seaMat.color.copy(current.seaCloudColor);
    seaMat.emissive.copy(current.seaCloudEmissive);
    deckMat.color.copy(current.fogColor);

    beamMat.uniforms.uColor.value.copy(current.beamColor);
    beamMat.uniforms.uOpacity.value = current.beamOpacity;
  };

  const setPreset = (preset: WeatherPresetId, instant = false) => {
    targetCfg = PRESETS[preset];
    if (instant) {
      Object.assign(current, cloneConfig(targetCfg));
      transitioning = false;
      transitionTime = 1;
      applyConfigToScene();
      return;
    }
    startCfg = cloneConfig(current);
    transitionTime = 0;
    transitioning = true;
  };

  const update = (
    elapsed: number,
    dt: number,
    cameraPos: THREE.Vector3,
    reducedMotion: boolean,
    onShadowRefresh: () => void,
    onTransitionComplete: () => void
  ) => {
    const motion = reducedMotion ? 0.1 : 1.0;
    skyMat.uniforms.uTime.value = elapsed * motion;
    beamMat.uniforms.uTime.value = elapsed * motion;
    beamMat.uniforms.uCamPos.value.copy(cameraPos);

    // Subtle drifting motion of sea of clouds below
    if (!reducedMotion) {
      for (let i = 0; i < seaCount; i++) {
        const d = seaData[i];
        const bob = Math.sin(elapsed * d.speed + d.phase) * 0.25;
        const driftX = Math.sin(elapsed * 0.04 + d.phase) * 0.8;
        dummy.position.set(d.x + driftX, d.y + bob, d.z);
        dummy.rotation.set(0, d.rot, 0);
        dummy.scale.set(d.sx, d.sy, d.sz);
        dummy.updateMatrix();
        seaInstanced.setMatrixAt(i, dummy.matrix);
      }
      seaInstanced.instanceMatrix.needsUpdate = true;
    }

    // Smooth ~3.4s atmosphere transition
    if (transitioning) {
      transitionTime = Math.min(1, transitionTime + dt / transitionDuration);
      const t = transitionTime * transitionTime * (3 - 2 * transitionTime);

      current.skyTop.copy(startCfg.skyTop).lerp(targetCfg.skyTop, t);
      current.skyMid.copy(startCfg.skyMid).lerp(targetCfg.skyMid, t);
      current.skyHorizon.copy(startCfg.skyHorizon).lerp(targetCfg.skyHorizon, t);
      current.sunColor.copy(startCfg.sunColor).lerp(targetCfg.sunColor, t);
      current.sunDir.copy(startCfg.sunDir).lerp(targetCfg.sunDir, t).normalize();
      current.sunIntensity = THREE.MathUtils.lerp(startCfg.sunIntensity, targetCfg.sunIntensity, t);

      current.hemiSky.copy(startCfg.hemiSky).lerp(targetCfg.hemiSky, t);
      current.hemiGround.copy(startCfg.hemiGround).lerp(targetCfg.hemiGround, t);
      current.hemiIntensity = THREE.MathUtils.lerp(startCfg.hemiIntensity, targetCfg.hemiIntensity, t);

      current.ambientColor.copy(startCfg.ambientColor).lerp(targetCfg.ambientColor, t);
      current.ambientIntensity = THREE.MathUtils.lerp(startCfg.ambientIntensity, targetCfg.ambientIntensity, t);

      current.fogColor.copy(startCfg.fogColor).lerp(targetCfg.fogColor, t);
      current.fogDensity = THREE.MathUtils.lerp(startCfg.fogDensity, targetCfg.fogDensity, t);

      current.seaCloudColor.copy(startCfg.seaCloudColor).lerp(targetCfg.seaCloudColor, t);
      current.seaCloudEmissive.copy(startCfg.seaCloudEmissive).lerp(targetCfg.seaCloudEmissive, t);
      current.beamColor.copy(startCfg.beamColor).lerp(targetCfg.beamColor, t);
      current.beamOpacity = THREE.MathUtils.lerp(startCfg.beamOpacity, targetCfg.beamOpacity, t);

      current.starIntensity = THREE.MathUtils.lerp(startCfg.starIntensity, targetCfg.starIntensity, t);
      current.lanternGlow = THREE.MathUtils.lerp(startCfg.lanternGlow, targetCfg.lanternGlow, t);
      current.exposure = THREE.MathUtils.lerp(startCfg.exposure, targetCfg.exposure, t);

      current.gradeGain.copy(startCfg.gradeGain).lerp(targetCfg.gradeGain, t);
      current.gradeLift.copy(startCfg.gradeLift).lerp(targetCfg.gradeLift, t);
      current.gradeSat = THREE.MathUtils.lerp(startCfg.gradeSat, targetCfg.gradeSat, t);
      current.gradeContrast = THREE.MathUtils.lerp(startCfg.gradeContrast, targetCfg.gradeContrast, t);

      applyConfigToScene();
      onShadowRefresh();

      if (transitionTime >= 1) {
        transitioning = false;
        onTransitionComplete();
      }
    }
  };

  const dispose = () => {
    if (currentEnvRT) {
      currentEnvRT.dispose();
      currentEnvRT = null;
    }
    disposables.forEach((d) => d.dispose());
  };

  return {
    sunLight,
    hemiLight,
    ambientLight,
    current,
    setPreset,
    update,
    rebuildEnvironmentMap,
    dispose,
  };
}

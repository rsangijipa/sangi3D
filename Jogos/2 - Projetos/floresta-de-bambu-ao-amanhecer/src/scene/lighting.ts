import * as THREE from 'three';
import type { ClimatePresetId, QualityLevel } from '../types';

export interface ClimateVisualTarget {
  sunColor: THREE.Color;
  sunIntensity: number;
  sunAzimuth: number;
  sunElevation: number; // degrees
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  skySunGlow: THREE.Color;
  shaftColor: THREE.Color;
  shaftOpacity: number;
  mistColor: THREE.Color;
  exposure: number;
  saturation: number;
  contrast: number;
  gradeLift: THREE.Vector3;
  gradeGain: THREE.Vector3;
  lanternBoost: number;
  wetness: number;
  rain: number;
  fireflies: number;
}

const PRESET_VISUALS: Record<ClimatePresetId, ClimateVisualTarget> = {
  amanhecer: {
    sunColor: new THREE.Color('#ffbe78'),
    sunIntensity: 6.4,
    sunAzimuth: 0.72,
    sunElevation: 16,
    hemiSky: new THREE.Color('#8eb7ba'),
    hemiGround: new THREE.Color('#273624'),
    hemiIntensity: 0.58,
    ambientColor: new THREE.Color('#5a756b'),
    ambientIntensity: 0.24,
    fogColor: new THREE.Color('#b6c8bc'),
    fogDensity: 0.022,
    skyTop: new THREE.Color('#3a6778'),
    skyHorizon: new THREE.Color('#e8c39b'),
    skySunGlow: new THREE.Color('#ffdca4'),
    shaftColor: new THREE.Color('#ffe0ab'),
    shaftOpacity: 0.22,
    mistColor: new THREE.Color('#d8e4dc'),
    exposure: 1.02,
    saturation: 1.06,
    contrast: 1.04,
    gradeLift: new THREE.Vector3(0.0, 0.004, 0.005),
    gradeGain: new THREE.Vector3(1.03, 1.01, 0.96),
    lanternBoost: 0.65,
    wetness: 0.26,
    rain: 0.0,
    fireflies: 0.15,
  },
  nevoeiro: {
    sunColor: new THREE.Color('#dce9df'),
    sunIntensity: 3.8,
    sunAzimuth: 0.85,
    sunElevation: 12,
    hemiSky: new THREE.Color('#b2cbc8'),
    hemiGround: new THREE.Color('#2a3b2e'),
    hemiIntensity: 0.74,
    ambientColor: new THREE.Color('#77948d'),
    ambientIntensity: 0.34,
    fogColor: new THREE.Color('#bccfc8'),
    fogDensity: 0.041,
    skyTop: new THREE.Color('#6a898f'),
    skyHorizon: new THREE.Color('#cfdcd7'),
    skySunGlow: new THREE.Color('#edf5ec'),
    shaftColor: new THREE.Color('#e2f0e6'),
    shaftOpacity: 0.17,
    mistColor: new THREE.Color('#dceae4'),
    exposure: 0.98,
    saturation: 0.88,
    contrast: 0.97,
    gradeLift: new THREE.Vector3(0.004, 0.01, 0.01),
    gradeGain: new THREE.Vector3(0.97, 1.01, 1.02),
    lanternBoost: 0.9,
    wetness: 0.45,
    rain: 0.0,
    fireflies: 0.08,
  },
  brisa: {
    sunColor: new THREE.Color('#ffe1ad'),
    sunIntensity: 7.4,
    sunAzimuth: 0.54,
    sunElevation: 26,
    hemiSky: new THREE.Color('#8ec3df'),
    hemiGround: new THREE.Color('#2d4124'),
    hemiIntensity: 0.64,
    ambientColor: new THREE.Color('#66826e'),
    ambientIntensity: 0.22,
    fogColor: new THREE.Color('#b7d0c4'),
    fogDensity: 0.014,
    skyTop: new THREE.Color('#2d6c96'),
    skyHorizon: new THREE.Color('#d2e4d8'),
    skySunGlow: new THREE.Color('#fff0c8'),
    shaftColor: new THREE.Color('#ffebc0'),
    shaftOpacity: 0.19,
    mistColor: new THREE.Color('#d7e6de'),
    exposure: 0.96,
    saturation: 1.12,
    contrast: 1.07,
    gradeLift: new THREE.Vector3(0.0, 0.002, 0.0),
    gradeGain: new THREE.Vector3(1.02, 1.02, 0.98),
    lanternBoost: 0.35,
    wetness: 0.12,
    rain: 0.0,
    fireflies: 0.0,
  },
  chuva: {
    sunColor: new THREE.Color('#9cb8c2'),
    sunIntensity: 2.8,
    sunAzimuth: 0.9,
    sunElevation: 20,
    hemiSky: new THREE.Color('#6f8e99'),
    hemiGround: new THREE.Color('#1d2e21'),
    hemiIntensity: 0.62,
    ambientColor: new THREE.Color('#4a6663'),
    ambientIntensity: 0.3,
    fogColor: new THREE.Color('#748d8a'),
    fogDensity: 0.032,
    skyTop: new THREE.Color('#39515a'),
    skyHorizon: new THREE.Color('#839a98'),
    skySunGlow: new THREE.Color('#b0c6c4'),
    shaftColor: new THREE.Color('#b8d1cc'),
    shaftOpacity: 0.06,
    mistColor: new THREE.Color('#9ab2ae'),
    exposure: 1.04,
    saturation: 0.94,
    contrast: 1.04,
    gradeLift: new THREE.Vector3(-0.004, 0.004, 0.008),
    gradeGain: new THREE.Vector3(0.94, 1.0, 1.03),
    lanternBoost: 1.35,
    wetness: 0.95,
    rain: 1.0,
    fireflies: 0.0,
  },
  crepusculo: {
    sunColor: new THREE.Color('#ff8e5a'),
    sunIntensity: 3.1,
    sunAzimuth: 1.18,
    sunElevation: 6,
    hemiSky: new THREE.Color('#445c82'),
    hemiGround: new THREE.Color('#14201a'),
    hemiIntensity: 0.42,
    ambientColor: new THREE.Color('#283b4a'),
    ambientIntensity: 0.22,
    fogColor: new THREE.Color('#2c3e4d'),
    fogDensity: 0.026,
    skyTop: new THREE.Color('#132238'),
    skyHorizon: new THREE.Color('#735a68'),
    skySunGlow: new THREE.Color('#ff9d6b'),
    shaftColor: new THREE.Color('#ffb078'),
    shaftOpacity: 0.14,
    mistColor: new THREE.Color('#5a7284'),
    exposure: 1.08,
    saturation: 1.08,
    contrast: 1.06,
    gradeLift: new THREE.Vector3(-0.004, 0.0, 0.012),
    gradeGain: new THREE.Vector3(1.04, 0.98, 1.06),
    lanternBoost: 2.1,
    wetness: 0.32,
    rain: 0.0,
    fireflies: 1.0,
  },
};

function cloneVisual(v: ClimateVisualTarget): ClimateVisualTarget {
  return {
    sunColor: v.sunColor.clone(),
    sunIntensity: v.sunIntensity,
    sunAzimuth: v.sunAzimuth,
    sunElevation: v.sunElevation,
    hemiSky: v.hemiSky.clone(),
    hemiGround: v.hemiGround.clone(),
    hemiIntensity: v.hemiIntensity,
    ambientColor: v.ambientColor.clone(),
    ambientIntensity: v.ambientIntensity,
    fogColor: v.fogColor.clone(),
    fogDensity: v.fogDensity,
    skyTop: v.skyTop.clone(),
    skyHorizon: v.skyHorizon.clone(),
    skySunGlow: v.skySunGlow.clone(),
    shaftColor: v.shaftColor.clone(),
    shaftOpacity: v.shaftOpacity,
    mistColor: v.mistColor.clone(),
    exposure: v.exposure,
    saturation: v.saturation,
    contrast: v.contrast,
    gradeLift: v.gradeLift.clone(),
    gradeGain: v.gradeGain.clone(),
    lanternBoost: v.lanternBoost,
    wetness: v.wetness,
    rain: v.rain,
    fireflies: v.fireflies,
  };
}

export interface LightingSystem {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  fog: THREE.FogExp2;
  skyMesh: THREE.Mesh;
  sunDirection: THREE.Vector3;
  current: ClimateVisualTarget;
  setClimate: (id: ClimatePresetId, immediate?: boolean) => void;
  setSunElevationOverride: (deg: number | null) => void;
  setMistMultiplier: (m: number) => void;
  applyQuality: (q: QualityLevel, isSoftwareGl: boolean) => void;
  regeneratePMREM: () => void;
  update: (dt: number, elapsed: number, onShadowDirty: () => void) => boolean;
  dispose: () => void;
}

export function createLightingSystem(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): LightingSystem {
  const current = cloneVisual(PRESET_VISUALS.amanhecer);
  const fromState = cloneVisual(PRESET_VISUALS.amanhecer);
  const toState = cloneVisual(PRESET_VISUALS.amanhecer);
  let transitionProgress = 1.0;
  const TRANSITION_DURATION = 3.5;
  let needsPmremRefresh = false;

  let sunElevationOverride: number | null = null;
  let mistMultiplier = 1.0;

  // 1. Key Directional Sun Light (warm dawn sun casting bamboo canopy shadows)
  const sunLight = new THREE.DirectionalLight(current.sunColor, current.sunIntensity);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 92;
  const d = 26;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  sunLight.shadow.radius = 2.6;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // 2. Cool Sky / Mossy Ground Hemisphere Fill
  const hemiLight = new THREE.HemisphereLight(
    current.hemiSky,
    current.hemiGround,
    current.hemiIntensity
  );
  scene.add(hemiLight);

  // 3. Low ambient floor fill so shadowed bamboo hollows preserve jade depth
  const ambientLight = new THREE.AmbientLight(current.ambientColor, current.ambientIntensity);
  scene.add(ambientLight);

  // 4. Horizon-matched Exponential Fog
  const fog = new THREE.FogExp2(current.fogColor.getHex(), current.fogDensity);
  scene.fog = fog;
  scene.background = current.fogColor.clone();

  // 5. Procedural Dawn Sky Dome (with drifting high clouds & sun halo)
  const sunDirection = new THREE.Vector3();
  const skyUniforms = {
    uTopColor: { value: current.skyTop.clone() },
    uHorizonColor: { value: current.skyHorizon.clone() },
    uSunGlowColor: { value: current.skySunGlow.clone() },
    uSunDir: { value: new THREE.Vector3(0.6, 0.25, -0.7).normalize() },
    uTime: { value: 0 },
  };

  const skyGeo = new THREE.SphereGeometry(92, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(elev, 0.58));

        // Soft solar halo & golden disc above horizon
        float sunDot = max(0.0, dot(d, normalize(uSunDir)));
        float halo = pow(sunDot, 7.0) * 0.52 + pow(sunDot, 48.0) * 0.72;
        float disc = smoothstep(0.9965, 0.9992, sunDot) * 1.45;
        col += uSunGlowColor * (halo + disc);

        // Drifting high morning cirrus wisps
        if (d.y > 0.02) {
          vec2 cloudUv = d.xz / (d.y + 0.25) * 1.6 + vec2(uTime * 0.012, uTime * 0.006);
          float c1 = vnoise(cloudUv * 2.2);
          float c2 = vnoise(cloudUv * 4.7 + 3.1);
          float cloud = smoothstep(0.54, 0.85, c1 * 0.65 + c2 * 0.35) * smoothstep(0.02, 0.22, d.y);
          vec3 cloudCol = mix(uHorizonColor * 1.08, uSunGlowColor * 1.15, pow(sunDot, 2.0));
          col = mix(col, cloudCol, cloud * 0.34);
        }

        // Horizon mist band blend
        float horizonBand = exp(-abs(d.y) * 9.0);
        col = mix(col, uHorizonColor, horizonBand * 0.48);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.userData.noAO = true;
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // 6. Procedural PMREM Environment built from our own sky dome (never generic!)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  let envRT: THREE.WebGLRenderTarget | null = null;

  const pmremScene = new THREE.Scene();
  const pmremSkyGeo = new THREE.SphereGeometry(20, 20, 14);
  const pmremSkyMesh = new THREE.Mesh(pmremSkyGeo, skyMat);
  pmremScene.add(pmremSkyMesh);
  // Subtle mossy forest ground bounce in PMREM hemisphere
  const pmremFloorGeo = new THREE.CircleGeometry(19, 20);
  pmremFloorGeo.rotateX(-Math.PI / 2);
  const pmremFloorMat = new THREE.MeshBasicMaterial({ color: current.hemiGround });
  const pmremFloor = new THREE.Mesh(pmremFloorGeo, pmremFloorMat);
  pmremFloor.position.y = -4;
  pmremScene.add(pmremFloor);

  function regeneratePMREM() {
    pmremFloorMat.color.copy(current.hemiGround);
    const nextRT = pmremGenerator.fromScene(pmremScene, 0.04);
    scene.environment = nextRT.texture;
    if (envRT) envRT.dispose();
    envRT = nextRT;
  }

  function applySunTransform() {
    const elevDeg = sunElevationOverride !== null ? sunElevationOverride : current.sunElevation;
    const elevRad = THREE.MathUtils.degToRad(Math.max(4, Math.min(62, elevDeg)));
    const az = current.sunAzimuth;

    sunDirection.set(
      Math.cos(elevRad) * Math.cos(az),
      Math.sin(elevRad),
      -Math.cos(elevRad) * Math.sin(az)
    ).normalize();

    sunLight.position.copy(sunDirection).multiplyScalar(42);
    sunLight.target.position.set(0, 0, 0);
    sunLight.target.updateMatrixWorld();

    // Grazing dawn sun has lower cosine incidence: compensate slightly without blowing out high noon
    const grazingBoost = 1.0 + Math.max(0, (24 - elevDeg) / 24) * 0.25;
    sunLight.intensity = current.sunIntensity * grazingBoost;
    sunLight.color.copy(current.sunColor);

    skyUniforms.uSunDir.value.copy(sunDirection);
  }

  function syncSceneLights() {
    applySunTransform();

    hemiLight.color.copy(current.hemiSky);
    hemiLight.groundColor.copy(current.hemiGround);
    hemiLight.intensity = current.hemiIntensity;

    ambientLight.color.copy(current.ambientColor);
    ambientLight.intensity = current.ambientIntensity;

    fog.color.copy(current.fogColor);
    fog.density = current.fogDensity * (0.42 + mistMultiplier * 0.78);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(current.fogColor);
    }

    skyUniforms.uTopColor.value.copy(current.skyTop);
    skyUniforms.uHorizonColor.value.copy(current.skyHorizon);
    skyUniforms.uSunGlowColor.value.copy(current.skySunGlow);
  }

  function setClimate(id: ClimatePresetId, immediate = false) {
    const target = PRESET_VISUALS[id];
    Object.assign(fromState, cloneVisual(current));
    Object.assign(toState, cloneVisual(target));
    sunElevationOverride = null;
    if (immediate) {
      Object.assign(current, cloneVisual(target));
      transitionProgress = 1.0;
      syncSceneLights();
      regeneratePMREM();
    } else {
      transitionProgress = 0.0;
      needsPmremRefresh = true;
    }
  }

  function setSunElevationOverride(deg: number | null) {
    sunElevationOverride = deg;
    applySunTransform();
  }

  function setMistMultiplier(m: number) {
    mistMultiplier = m;
    fog.density = current.fogDensity * (0.42 + mistMultiplier * 0.78);
  }

  function applyQuality(q: QualityLevel, isSoftwareGl: boolean) {
    sunLight.castShadow = !isSoftwareGl;
    if (q === 'cinema') {
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.radius = 2.8;
    } else if (q === 'equilibrada') {
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.radius = 2.2;
    } else {
      sunLight.shadow.mapSize.set(512, 512);
      sunLight.shadow.radius = 1.6;
    }
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
    sunLight.shadow.camera.updateProjectionMatrix();
  }

  function update(dt: number, elapsed: number, onShadowDirty: () => void): boolean {
    skyUniforms.uTime.value = elapsed;

    if (transitionProgress < 1.0) {
      transitionProgress = Math.min(1.0, transitionProgress + dt / TRANSITION_DURATION);
      const t = transitionProgress * transitionProgress * (3 - 2 * transitionProgress);

      current.sunColor.lerpColors(fromState.sunColor, toState.sunColor, t);
      current.sunIntensity = THREE.MathUtils.lerp(fromState.sunIntensity, toState.sunIntensity, t);
      current.sunAzimuth = THREE.MathUtils.lerp(fromState.sunAzimuth, toState.sunAzimuth, t);
      current.sunElevation = THREE.MathUtils.lerp(fromState.sunElevation, toState.sunElevation, t);
      current.hemiSky.lerpColors(fromState.hemiSky, toState.hemiSky, t);
      current.hemiGround.lerpColors(fromState.hemiGround, toState.hemiGround, t);
      current.hemiIntensity = THREE.MathUtils.lerp(fromState.hemiIntensity, toState.hemiIntensity, t);
      current.ambientColor.lerpColors(fromState.ambientColor, toState.ambientColor, t);
      current.ambientIntensity = THREE.MathUtils.lerp(fromState.ambientIntensity, toState.ambientIntensity, t);
      current.fogColor.lerpColors(fromState.fogColor, toState.fogColor, t);
      current.fogDensity = THREE.MathUtils.lerp(fromState.fogDensity, toState.fogDensity, t);
      current.skyTop.lerpColors(fromState.skyTop, toState.skyTop, t);
      current.skyHorizon.lerpColors(fromState.skyHorizon, toState.skyHorizon, t);
      current.skySunGlow.lerpColors(fromState.skySunGlow, toState.skySunGlow, t);
      current.shaftColor.lerpColors(fromState.shaftColor, toState.shaftColor, t);
      current.shaftOpacity = THREE.MathUtils.lerp(fromState.shaftOpacity, toState.shaftOpacity, t);
      current.mistColor.lerpColors(fromState.mistColor, toState.mistColor, t);
      current.exposure = THREE.MathUtils.lerp(fromState.exposure, toState.exposure, t);
      current.saturation = THREE.MathUtils.lerp(fromState.saturation, toState.saturation, t);
      current.contrast = THREE.MathUtils.lerp(fromState.contrast, toState.contrast, t);
      current.gradeLift.lerpVectors(fromState.gradeLift, toState.gradeLift, t);
      current.gradeGain.lerpVectors(fromState.gradeGain, toState.gradeGain, t);
      current.lanternBoost = THREE.MathUtils.lerp(fromState.lanternBoost, toState.lanternBoost, t);
      current.wetness = THREE.MathUtils.lerp(fromState.wetness, toState.wetness, t);
      current.rain = THREE.MathUtils.lerp(fromState.rain, toState.rain, t);
      current.fireflies = THREE.MathUtils.lerp(fromState.fireflies, toState.fireflies, t);

      syncSceneLights();
      onShadowDirty();

      if (transitionProgress >= 1.0 && needsPmremRefresh) {
        needsPmremRefresh = false;
        regeneratePMREM();
      }
      return true;
    }

    return false;
  }

  syncSceneLights();
  regeneratePMREM();

  return {
    sunLight,
    hemiLight,
    ambientLight,
    fog,
    skyMesh,
    sunDirection,
    current,
    setClimate,
    setSunElevationOverride,
    setMistMultiplier,
    applyQuality,
    regeneratePMREM,
    update,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      pmremSkyGeo.dispose();
      pmremFloorGeo.dispose();
      pmremFloorMat.dispose();
      if (envRT) envRT.dispose();
      pmremGenerator.dispose();
    },
  };
}

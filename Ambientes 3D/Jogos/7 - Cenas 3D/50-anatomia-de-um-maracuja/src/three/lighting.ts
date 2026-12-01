import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { LightingPresetId, QualityTier } from '../types/anatomy';
import { MucilageShaderUniforms } from './passionFruitModel';

export interface GradingParams {
  exposure: number;
  contrast: number;
  saturation: number;
  vignette: number;
  lift: THREE.Vector3;
  gain: THREE.Vector3;
}

interface LightingConfig {
  bgColor: THREE.Color;
  fogDensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  keyPos: THREE.Vector3;
  backColor: THREE.Color;
  backIntensity: number;
  backPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rectColor: THREE.Color;
  rectIntensity: number;
  envIntensity: number;
  translucencyBoost: number;
  subsurfaceColor: THREE.Color;
  grading: GradingParams;
}

const PRESET_CONFIGS: Record<LightingPresetId, LightingConfig> = {
  estudio: {
    bgColor: new THREE.Color('#27231e'),
    fogDensity: 0.048,
    keyColor: new THREE.Color('#fff2dd'),
    keyIntensity: 4.8,
    keyPos: new THREE.Vector3(-2.8, 3.6, 2.4),
    backColor: new THREE.Color('#ffd08a'),
    backIntensity: 1.55,
    backPos: new THREE.Vector3(1.6, 2.1, -3.0),
    hemiSky: new THREE.Color('#d2e2f2'),
    hemiGround: new THREE.Color('#6b533b'),
    hemiIntensity: 0.52,
    rectColor: new THREE.Color('#fff7eb'),
    rectIntensity: 2.2,
    envIntensity: 0.78,
    translucencyBoost: 0.85,
    subsurfaceColor: new THREE.Color('#ffad1f'),
    grading: {
      exposure: 1.06,
      contrast: 1.06,
      saturation: 1.04,
      vignette: 0.24,
      lift: new THREE.Vector3(0.004, 0.002, 0.0),
      gain: new THREE.Vector3(1.02, 1.0, 0.97),
    },
  },
  transiluminacao: {
    bgColor: new THREE.Color('#191512'),
    fogDensity: 0.062,
    keyColor: new THREE.Color('#ffe8c4'),
    keyIntensity: 1.45,
    keyPos: new THREE.Vector3(-2.4, 2.6, 2.8),
    backColor: new THREE.Color('#ffb347'),
    backIntensity: 6.4,
    backPos: new THREE.Vector3(-0.15, 1.45, -2.7),
    hemiSky: new THREE.Color('#9cb4cc'),
    hemiGround: new THREE.Color('#4a321a'),
    hemiIntensity: 0.28,
    rectColor: new THREE.Color('#ffd394'),
    rectIntensity: 1.2,
    envIntensity: 0.52,
    translucencyBoost: 2.35,
    subsurfaceColor: new THREE.Color('#ff9d0d'),
    grading: {
      exposure: 1.02,
      contrast: 1.12,
      saturation: 1.12,
      vignette: 0.34,
      lift: new THREE.Vector3(0.006, 0.002, -0.004),
      gain: new THREE.Vector3(1.04, 0.99, 0.93),
    },
  },
  rasante: {
    bgColor: new THREE.Color('#1d1a16'),
    fogDensity: 0.056,
    keyColor: new THREE.Color('#ffe4ba'),
    keyIntensity: 6.2,
    keyPos: new THREE.Vector3(-4.2, 1.15, 0.75),
    backColor: new THREE.Color('#b6cce0'),
    backIntensity: 1.25,
    backPos: new THREE.Vector3(3.1, 1.6, -2.2),
    hemiSky: new THREE.Color('#aec4da'),
    hemiGround: new THREE.Color('#4e3d2b'),
    hemiIntensity: 0.32,
    rectColor: new THREE.Color('#ffeed4'),
    rectIntensity: 1.0,
    envIntensity: 0.56,
    translucencyBoost: 1.05,
    subsurfaceColor: new THREE.Color('#ffa61c'),
    grading: {
      exposure: 1.0,
      contrast: 1.11,
      saturation: 1.03,
      vignette: 0.3,
      lift: new THREE.Vector3(0.002, 0.0, -0.002),
      gain: new THREE.Vector3(1.03, 1.0, 0.96),
    },
  },
  clinica: {
    bgColor: new THREE.Color('#2c2e30'),
    fogDensity: 0.042,
    keyColor: new THREE.Color('#f7fbff'),
    keyIntensity: 4.3,
    keyPos: new THREE.Vector3(-1.4, 4.4, 2.2),
    backColor: new THREE.Color('#e6f0ff'),
    backIntensity: 1.6,
    backPos: new THREE.Vector3(1.8, 3.0, -2.6),
    hemiSky: new THREE.Color('#eef4fa'),
    hemiGround: new THREE.Color('#807a72'),
    hemiIntensity: 0.68,
    rectColor: new THREE.Color('#ffffff'),
    rectIntensity: 2.5,
    envIntensity: 0.88,
    translucencyBoost: 0.72,
    subsurfaceColor: new THREE.Color('#ffba38'),
    grading: {
      exposure: 1.0,
      contrast: 1.03,
      saturation: 0.99,
      vignette: 0.16,
      lift: new THREE.Vector3(0.0, 0.0, 0.003),
      gain: new THREE.Vector3(0.99, 1.0, 1.02),
    },
  },
};

export interface LightingRigController {
  keyLight: THREE.DirectionalLight;
  backLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rectLight: THREE.RectAreaLight | null;
  currentGrading: GradingParams;
  setPreset: (preset: LightingPresetId, immediate?: boolean) => void;
  setQuality: (quality: QualityTier, isSoftwareGl: boolean) => void;
  update: (dt: number) => boolean; // returns true while transitioning
  regenerateEnvironment: () => void;
  dispose: () => void;
}

function buildStudioEnvironmentScene(config: LightingConfig): THREE.Scene {
  // Custom procedural laboratory studio room with window softboxes for authentic PMREM reflections
  const envScene = new THREE.Scene();
  envScene.background = config.bgColor.clone().multiplyScalar(0.8);

  const roomGeo = new THREE.BoxGeometry(14, 10, 14);
  const roomMat = new THREE.MeshBasicMaterial({
    color: config.bgColor.clone().lerp(new THREE.Color('#5a534a'), 0.25),
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Primary tall laboratory window emissive softbox aligned with key light
  const winGeo = new THREE.PlaneGeometry(4.5, 4.0);
  const winMat = new THREE.MeshBasicMaterial({
    color: config.keyColor.clone().multiplyScalar(3.2),
  });
  const winMesh = new THREE.Mesh(winGeo, winMat);
  winMesh.position.copy(config.keyPos).normalize().multiplyScalar(6.2);
  winMesh.lookAt(0, 0, 0);
  envScene.add(winMesh);

  // Backlight / transillumination strip aligned with back light
  const backGeo = new THREE.PlaneGeometry(5.0, 2.8);
  const backMat = new THREE.MeshBasicMaterial({
    color: config.backColor.clone().multiplyScalar(2.4 + config.translucencyBoost * 0.9),
  });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.copy(config.backPos).normalize().multiplyScalar(6.2);
  backMesh.lookAt(0, 0, 0);
  envScene.add(backMesh);

  // Overhead diffuse lab ceiling bounce panel
  const ceilGeo = new THREE.PlaneGeometry(6.5, 5.0);
  const ceilMat = new THREE.MeshBasicMaterial({
    color: config.hemiSky.clone().multiplyScalar(1.4),
  });
  const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
  ceilMesh.position.set(0, 4.8, 0);
  ceilMesh.rotation.x = Math.PI / 2;
  envScene.add(ceilMesh);

  // Warm wooden tabletop bounce floor
  const floorGeo = new THREE.PlaneGeometry(10, 10);
  const floorMat = new THREE.MeshBasicMaterial({
    color: config.hemiGround.clone().multiplyScalar(1.1),
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, -4.6, 0);
  floorMesh.rotation.x = -Math.PI / 2;
  envScene.add(floorMesh);

  return envScene;
}

export function createLightingRig(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  mucilageUniforms: MucilageShaderUniforms,
  initialQuality: QualityTier,
  isSoftwareGl: boolean,
  onShadowsDirty: () => void,
): LightingRigController {
  RectAreaLightUniformsLib.init();

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const bgColor = PRESET_CONFIGS.estudio.bgColor.clone();
  scene.background = bgColor;
  const fog = new THREE.FogExp2(bgColor.getHex(), PRESET_CONFIGS.estudio.fogDensity);
  scene.fog = fog;

  // 1. Key directional light (tight orthographic shadow frustum)
  const keyLight = new THREE.DirectionalLight(
    PRESET_CONFIGS.estudio.keyColor,
    PRESET_CONFIGS.estudio.keyIntensity,
  );
  keyLight.position.copy(PRESET_CONFIGS.estudio.keyPos);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 12;
  const d = 2.6;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.018;
  keyLight.shadow.radius = 2.8;
  scene.add(keyLight);

  // 2. Back/Rim/Transillumination directional light (no shadow map to stay lean)
  const backLight = new THREE.DirectionalLight(
    PRESET_CONFIGS.estudio.backColor,
    PRESET_CONFIGS.estudio.backIntensity,
  );
  backLight.position.copy(PRESET_CONFIGS.estudio.backPos);
  backLight.castShadow = false;
  scene.add(backLight);

  // 3. Cool/warm Hemisphere fill
  const hemiLight = new THREE.HemisphereLight(
    PRESET_CONFIGS.estudio.hemiSky,
    PRESET_CONFIGS.estudio.hemiGround,
    PRESET_CONFIGS.estudio.hemiIntensity,
  );
  scene.add(hemiLight);

  // 4. Single overhead studio RectAreaLight (Cinema tier only, disabled on software WebGL)
  let rectLight: THREE.RectAreaLight | null = null;
  if (!isSoftwareGl) {
    rectLight = new THREE.RectAreaLight(
      PRESET_CONFIGS.estudio.rectColor,
      PRESET_CONFIGS.estudio.rectIntensity,
      4.2,
      2.6,
    );
    rectLight.position.set(0.0, 2.9, 0.35);
    rectLight.lookAt(0, 0, 0);
    rectLight.visible = initialQuality === 'cinema';
    scene.add(rectLight);
  }

  let envRT: THREE.WebGLRenderTarget | null = null;
  let activePreset: LightingPresetId = 'estudio';
  let fromConfig = cloneConfig(PRESET_CONFIGS.estudio);
  let targetConfig = PRESET_CONFIGS.estudio;
  let transitionProgress = 1;
  const TRANSITION_DURATION = 2.8;

  const currentGrading: GradingParams = {
    exposure: targetConfig.grading.exposure,
    contrast: targetConfig.grading.contrast,
    saturation: targetConfig.grading.saturation,
    vignette: targetConfig.grading.vignette,
    lift: targetConfig.grading.lift.clone(),
    gain: targetConfig.grading.gain.clone(),
  };

  function cloneConfig(c: LightingConfig): LightingConfig {
    return {
      bgColor: c.bgColor.clone(),
      fogDensity: c.fogDensity,
      keyColor: c.keyColor.clone(),
      keyIntensity: c.keyIntensity,
      keyPos: c.keyPos.clone(),
      backColor: c.backColor.clone(),
      backIntensity: c.backIntensity,
      backPos: c.backPos.clone(),
      hemiSky: c.hemiSky.clone(),
      hemiGround: c.hemiGround.clone(),
      hemiIntensity: c.hemiIntensity,
      rectColor: c.rectColor.clone(),
      rectIntensity: c.rectIntensity,
      envIntensity: c.envIntensity,
      translucencyBoost: c.translucencyBoost,
      subsurfaceColor: c.subsurfaceColor.clone(),
      grading: {
        exposure: c.grading.exposure,
        contrast: c.grading.contrast,
        saturation: c.grading.saturation,
        vignette: c.grading.vignette,
        lift: c.grading.lift.clone(),
        gain: c.grading.gain.clone(),
      },
    };
  }

  function snapshotCurrent(): LightingConfig {
    return {
      bgColor: bgColor.clone(),
      fogDensity: fog.density,
      keyColor: keyLight.color.clone(),
      keyIntensity: keyLight.intensity,
      keyPos: keyLight.position.clone(),
      backColor: backLight.color.clone(),
      backIntensity: backLight.intensity,
      backPos: backLight.position.clone(),
      hemiSky: hemiLight.color.clone(),
      hemiGround: hemiLight.groundColor.clone(),
      hemiIntensity: hemiLight.intensity,
      rectColor: rectLight ? rectLight.color.clone() : targetConfig.rectColor.clone(),
      rectIntensity: rectLight ? rectLight.intensity : targetConfig.rectIntensity,
      envIntensity: scene.environmentIntensity,
      translucencyBoost: mucilageUniforms.uTranslucencyBoost.value,
      subsurfaceColor: mucilageUniforms.uSubsurfaceColor.value.clone(),
      grading: {
        exposure: currentGrading.exposure,
        contrast: currentGrading.contrast,
        saturation: currentGrading.saturation,
        vignette: currentGrading.vignette,
        lift: currentGrading.lift.clone(),
        gain: currentGrading.gain.clone(),
      },
    };
  }

  function applyInterpolated(a: LightingConfig, b: LightingConfig, t: number): void {
    const e = t * t * (3 - 2 * t);

    bgColor.lerpColors(a.bgColor, b.bgColor, e);
    fog.color.copy(bgColor);
    fog.density = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, e);

    keyLight.color.lerpColors(a.keyColor, b.keyColor, e);
    keyLight.intensity = THREE.MathUtils.lerp(a.keyIntensity, b.keyIntensity, e);
    keyLight.position.lerpVectors(a.keyPos, b.keyPos, e);

    backLight.color.lerpColors(a.backColor, b.backColor, e);
    backLight.intensity = THREE.MathUtils.lerp(a.backIntensity, b.backIntensity, e);
    backLight.position.lerpVectors(a.backPos, b.backPos, e);

    hemiLight.color.lerpColors(a.hemiSky, b.hemiSky, e);
    hemiLight.groundColor.lerpColors(a.hemiGround, b.hemiGround, e);
    hemiLight.intensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, e);

    if (rectLight) {
      rectLight.color.lerpColors(a.rectColor, b.rectColor, e);
      rectLight.intensity = THREE.MathUtils.lerp(a.rectIntensity, b.rectIntensity, e);
    }

    scene.environmentIntensity = THREE.MathUtils.lerp(a.envIntensity, b.envIntensity, e);

    // Sync mucilage subsurface light directions & boost
    mucilageUniforms.uKeyLightDir.value.copy(keyLight.position).normalize();
    mucilageUniforms.uBackLightDir.value.copy(backLight.position).normalize();
    mucilageUniforms.uTranslucencyBoost.value = THREE.MathUtils.lerp(
      a.translucencyBoost,
      b.translucencyBoost,
      e,
    );
    mucilageUniforms.uSubsurfaceColor.value.lerpColors(a.subsurfaceColor, b.subsurfaceColor, e);

    currentGrading.exposure = THREE.MathUtils.lerp(a.grading.exposure, b.grading.exposure, e);
    currentGrading.contrast = THREE.MathUtils.lerp(a.grading.contrast, b.grading.contrast, e);
    currentGrading.saturation = THREE.MathUtils.lerp(a.grading.saturation, b.grading.saturation, e);
    currentGrading.vignette = THREE.MathUtils.lerp(a.grading.vignette, b.grading.vignette, e);
    currentGrading.lift.lerpVectors(a.grading.lift, b.grading.lift, e);
    currentGrading.gain.lerpVectors(a.grading.gain, b.grading.gain, e);
  }

  function regenerateEnvironment(): void {
    const envScene = buildStudioEnvironmentScene(PRESET_CONFIGS[activePreset]);
    const nextRT = pmrem.fromScene(envScene, 0.04);
    if (envRT) {
      envRT.dispose();
    }
    envRT = nextRT;
    scene.environment = envRT.texture;

    envScene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
  }

  function setQuality(quality: QualityTier, softwareGl: boolean): void {
    if (rectLight) {
      rectLight.visible = !softwareGl && quality === 'cinema';
    }
    keyLight.castShadow = !softwareGl;
    const mapSize = quality === 'cinema' ? 2048 : quality === 'equilibrada' ? 1024 : 512;
    if (keyLight.shadow.mapSize.x !== mapSize) {
      keyLight.shadow.mapSize.set(mapSize, mapSize);
      if (keyLight.shadow.map) {
        keyLight.shadow.map.dispose();
        keyLight.shadow.map = null;
      }
    }
    keyLight.shadow.radius = quality === 'cinema' ? 3.0 : quality === 'equilibrada' ? 2.2 : 1.5;
    onShadowsDirty();
  }

  function setPreset(preset: LightingPresetId, immediate = false): void {
    activePreset = preset;
    fromConfig = snapshotCurrent();
    targetConfig = PRESET_CONFIGS[preset];

    if (immediate) {
      transitionProgress = 1;
      applyInterpolated(fromConfig, targetConfig, 1);
      regenerateEnvironment();
      onShadowsDirty();
    } else {
      transitionProgress = 0;
    }
  }

  function update(dt: number): boolean {
    if (transitionProgress >= 1) return false;
    transitionProgress = Math.min(1, transitionProgress + dt / TRANSITION_DURATION);
    applyInterpolated(fromConfig, targetConfig, transitionProgress);
    onShadowsDirty();
    if (transitionProgress >= 1) {
      regenerateEnvironment();
    }
    return true;
  }

  // Initial setup
  setQuality(initialQuality, isSoftwareGl);
  applyInterpolated(PRESET_CONFIGS.estudio, PRESET_CONFIGS.estudio, 1);
  regenerateEnvironment();

  return {
    keyLight,
    backLight,
    hemiLight,
    rectLight,
    currentGrading,
    setPreset,
    setQuality,
    update,
    regenerateEnvironment,
    dispose: () => {
      if (envRT) envRT.dispose();
      pmrem.dispose();
      if (keyLight.shadow.map) keyLight.shadow.map.dispose();
    },
  };
}

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { LightingPresetId } from '../persistence/storage';
import type { GradingParams } from './postprocess';
import type { QualityProfile } from './quality';

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  subtitle: string;
  sunPos: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  rimColor: number;
  rimIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  ambientColor: number;
  ambientIntensity: number;
  rectColor: number;
  rectIntensity: number;
  fogColor: number;
  fogDensity: number;
  skyTop: number;
  skyHorizon: number;
  skyGround: number;
  sunGlowColor: number;
  beamColor: number;
  beamOpacity: number;
  grading: GradingParams;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  dourado: {
    id: 'dourado',
    label: 'Dourado da Tarde',
    subtitle: 'Luz lateral baixa atravessando o pergolado',
    sunPos: [3.2, 1.85, -1.65],
    sunColor: 0xffc677,
    sunIntensity: 8.6,
    rimColor: 0xffe2a8,
    rimIntensity: 1.5,
    hemiSky: 0x89b7c8,
    hemiGround: 0x3b2c1d,
    hemiIntensity: 0.42,
    ambientColor: 0x3d4a3c,
    ambientIntensity: 0.24,
    rectColor: 0xffe4bd,
    rectIntensity: 1.8,
    fogColor: 0x454e3c,
    fogDensity: 0.085,
    skyTop: 0x2c4b59,
    skyHorizon: 0xd99653,
    skyGround: 0x1c281c,
    sunGlowColor: 0xffdca0,
    beamColor: 0xffcf82,
    beamOpacity: 0.16,
    grading: {
      exposure: 1.06,
      lift: [0.005, 0.002, -0.004],
      gain: [1.03, 1.0, 0.96],
      saturation: 1.1,
      contrast: 1.04,
      vignette: 0.34,
      grain: 0.016,
    },
  },
  manha: {
    id: 'manha',
    label: 'Manhã Bruma',
    subtitle: 'Luz fresca e úmida de varanda matinal',
    sunPos: [-2.8, 2.5, -1.9],
    sunColor: 0xfff0d4,
    sunIntensity: 6.4,
    rimColor: 0xcbe8f0,
    rimIntensity: 1.25,
    hemiSky: 0xaad4e6,
    hemiGround: 0x3a4732,
    hemiIntensity: 0.56,
    ambientColor: 0x4a5b52,
    ambientIntensity: 0.28,
    rectColor: 0xe6f4ff,
    rectIntensity: 1.4,
    fogColor: 0x627a72,
    fogDensity: 0.1,
    skyTop: 0x4b7e96,
    skyHorizon: 0xdbe6dc,
    skyGround: 0x243326,
    sunGlowColor: 0xfff6e2,
    beamColor: 0xe9f3e6,
    beamOpacity: 0.12,
    grading: {
      exposure: 0.98,
      lift: [-0.003, 0.004, 0.006],
      gain: [0.98, 1.01, 1.03],
      saturation: 1.04,
      contrast: 1.02,
      vignette: 0.28,
      grain: 0.013,
    },
  },
  crepusculo: {
    id: 'crepusculo',
    label: 'Crepúsculo Quente',
    subtitle: 'Último brilho âmbar antes da noite tropical',
    sunPos: [3.6, 0.95, -2.1],
    sunColor: 0xff8d4b,
    sunIntensity: 9.2,
    rimColor: 0xffb36c,
    rimIntensity: 1.8,
    hemiSky: 0x575b88,
    hemiGround: 0x261d19,
    hemiIntensity: 0.32,
    ambientColor: 0x2b2938,
    ambientIntensity: 0.2,
    rectColor: 0xffb884,
    rectIntensity: 1.6,
    fogColor: 0x2e2932,
    fogDensity: 0.095,
    skyTop: 0x1c203b,
    skyHorizon: 0xc4603d,
    skyGround: 0x151817,
    sunGlowColor: 0xff9f5c,
    beamColor: 0xff9654,
    beamOpacity: 0.18,
    grading: {
      exposure: 1.12,
      lift: [0.008, -0.002, 0.008],
      gain: [1.06, 0.96, 0.94],
      saturation: 1.14,
      contrast: 1.06,
      vignette: 0.42,
      grain: 0.02,
    },
  },
};

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class VerandaLightingRig {
  readonly sunLight: THREE.DirectionalLight;
  readonly rimLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly ambientLight: THREE.AmbientLight;
  readonly rectLight: THREE.RectAreaLight;
  readonly skyDome: THREE.Mesh;
  readonly fog: THREE.FogExp2;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private skyMat: THREE.ShaderMaterial;

  private fromPreset: LightingPresetConfig;
  private toPreset: LightingPresetConfig;
  private transitionT = 1.0;
  private readonly transitionDuration = 3.5;
  private pendingEnvRebuild = false;

  readonly currentGrading: GradingParams = {
    exposure: 1.06,
    lift: [0, 0, 0],
    gain: [1, 1, 1],
    saturation: 1.1,
    contrast: 1.04,
    vignette: 0.34,
    grain: 0.016,
  };
  readonly currentBeamColor = new THREE.Color(0xffcf82);
  currentBeamOpacity = 0.16;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    initialPreset: LightingPresetId,
    profile: QualityProfile,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.fromPreset = LIGHTING_PRESETS[initialPreset];
    this.toPreset = LIGHTING_PRESETS[initialPreset];

    RectAreaLightUniformsLib.init();

    // Primary golden lateral sun (high contrast vs ambient fill)
    this.sunLight = new THREE.DirectionalLight(this.toPreset.sunColor, this.toPreset.sunIntensity);
    this.sunLight.position.set(...this.toPreset.sunPos);
    this.sunLight.target.position.set(0, 0.25, 0);
    this.sunLight.castShadow = profile.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 11.0;
    this.sunLight.shadow.camera.left = -1.65;
    this.sunLight.shadow.camera.right = 1.65;
    this.sunLight.shadow.camera.top = 1.5;
    this.sunLight.shadow.camera.bottom = -1.2;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.018;
    this.sunLight.shadow.radius = 3.2;

    // Subtle warm back-rim light to pop iridescent hummingbird silhouette
    this.rimLight = new THREE.DirectionalLight(this.toPreset.rimColor, this.toPreset.rimIntensity);
    this.rimLight.position.set(-1.6, 1.35, -2.2);
    this.rimLight.castShadow = false;

    // Sky/ground hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(
      this.toPreset.hemiSky,
      this.toPreset.hemiGround,
      this.toPreset.hemiIntensity,
    );

    this.ambientLight = new THREE.AmbientLight(
      this.toPreset.ambientColor,
      this.toPreset.ambientIntensity,
    );

    // Single RectAreaLight covering the open veranda side (Cinema tier only)
    this.rectLight = new THREE.RectAreaLight(
      this.toPreset.rectColor,
      this.toPreset.rectIntensity,
      2.6,
      1.6,
    );
    this.rectLight.position.set(1.5, 0.85, 0.9);
    this.rectLight.lookAt(0, 0.22, 0);
    this.rectLight.visible = profile.useRectAreaLight;

    scene.add(
      this.sunLight,
      this.sunLight.target,
      this.rimLight,
      this.hemiLight,
      this.ambientLight,
      this.rectLight,
    );

    // Atmospheric horizon fog
    this.fog = new THREE.FogExp2(this.toPreset.fogColor, this.toPreset.fogDensity);
    scene.fog = this.fog;

    // Procedural tropical sky dome with sun glow & dappled canopy horizon
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(this.toPreset.skyTop) },
        uHorizonColor: { value: new THREE.Color(this.toPreset.skyHorizon) },
        uGroundColor: { value: new THREE.Color(this.toPreset.skyGround) },
        uSunDir: { value: new THREE.Vector3(...this.toPreset.sunPos).normalize() },
        uSunColor: { value: new THREE.Color(this.toPreset.sunGlowColor) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 sky = mix(uHorizonColor, uTopColor, smoothstep(0.0, 0.62, max(0.0, h)));
          sky = mix(uGroundColor, sky, smoothstep(-0.32, 0.04, h));

          // Golden sun halo & soft horizon scatter
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 10.0) * 0.45 + pow(sunDot, 96.0) * 1.15;
          sky += uSunColor * halo;

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    const skyGeo = new THREE.SphereGeometry(28, 32, 20);
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyDome.userData.noAO = true;
    this.skyDome.castShadow = false;
    this.skyDome.receiveShadow = false;
    scene.add(this.skyDome);

    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileCubemapShader();

    this.applyInterpolated(1.0);
    this.rebuildEnvironmentMap();
  }

  applyQualityProfile(profile: QualityProfile): void {
    this.rectLight.visible = profile.useRectAreaLight;
    this.sunLight.castShadow = profile.shadowsEnabled;
    if (this.sunLight.shadow.mapSize.x !== profile.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.refreshShadows();
  }

  setPreset(presetId: LightingPresetId, immediate = false): void {
    const target = LIGHTING_PRESETS[presetId];
    if (!target) return;
    if (immediate) {
      this.fromPreset = target;
      this.toPreset = target;
      this.transitionT = 1.0;
      this.pendingEnvRebuild = false;
      this.applyInterpolated(1.0);
      this.rebuildEnvironmentMap();
      this.refreshShadows();
      return;
    }
    if (target.id === this.toPreset.id && this.transitionT >= 1.0) return;
    // Snapshot current interpolated state as starting point
    this.fromPreset = this.captureSnapshotPreset();
    this.toPreset = target;
    this.transitionT = 0.0;
    this.pendingEnvRebuild = true;
  }

  refreshShadows(): void {
    this.renderer.shadowMap.needsUpdate = true;
  }

  update(realDt: number): boolean {
    if (this.transitionT >= 1.0) return false;
    this.transitionT = Math.min(1.0, this.transitionT + realDt / this.transitionDuration);
    const smooth = this.transitionT * this.transitionT * (3 - 2 * this.transitionT);
    this.applyInterpolated(smooth);
    this.refreshShadows();

    if (this.transitionT >= 1.0 && this.pendingEnvRebuild) {
      this.pendingEnvRebuild = false;
      this.rebuildEnvironmentMap();
    }
    return true;
  }

  private captureSnapshotPreset(): LightingPresetConfig {
    return {
      ...this.toPreset,
      sunPos: [this.sunLight.position.x, this.sunLight.position.y, this.sunLight.position.z],
      sunColor: this.sunLight.color.getHex(),
      sunIntensity: this.sunLight.intensity,
      rimColor: this.rimLight.color.getHex(),
      rimIntensity: this.rimLight.intensity,
      hemiSky: this.hemiLight.color.getHex(),
      hemiGround: this.hemiLight.groundColor.getHex(),
      hemiIntensity: this.hemiLight.intensity,
      ambientColor: this.ambientLight.color.getHex(),
      ambientIntensity: this.ambientLight.intensity,
      rectColor: this.rectLight.color.getHex(),
      rectIntensity: this.rectLight.intensity,
      fogColor: this.fog.color.getHex(),
      fogDensity: this.fog.density,
      skyTop: (this.skyMat.uniforms.uTopColor.value as THREE.Color).getHex(),
      skyHorizon: (this.skyMat.uniforms.uHorizonColor.value as THREE.Color).getHex(),
      skyGround: (this.skyMat.uniforms.uGroundColor.value as THREE.Color).getHex(),
      sunGlowColor: (this.skyMat.uniforms.uSunColor.value as THREE.Color).getHex(),
      beamColor: this.currentBeamColor.getHex(),
      beamOpacity: this.currentBeamOpacity,
      grading: {
        exposure: this.currentGrading.exposure,
        lift: [...this.currentGrading.lift] as [number, number, number],
        gain: [...this.currentGrading.gain] as [number, number, number],
        saturation: this.currentGrading.saturation,
        contrast: this.currentGrading.contrast,
        vignette: this.currentGrading.vignette,
        grain: this.currentGrading.grain,
      },
    };
  }

  private applyInterpolated(t: number): void {
    const a = this.fromPreset;
    const b = this.toPreset;

    _vA.set(...a.sunPos);
    _vB.set(...b.sunPos);
    this.sunLight.position.lerpVectors(_vA, _vB, t);

    this.sunLight.color.copy(_cA.setHex(a.sunColor)).lerp(_cB.setHex(b.sunColor), t);
    this.sunLight.intensity = lerpNum(a.sunIntensity, b.sunIntensity, t);

    this.rimLight.color.copy(_cA.setHex(a.rimColor)).lerp(_cB.setHex(b.rimColor), t);
    this.rimLight.intensity = lerpNum(a.rimIntensity, b.rimIntensity, t);

    this.hemiLight.color.copy(_cA.setHex(a.hemiSky)).lerp(_cB.setHex(b.hemiSky), t);
    this.hemiLight.groundColor.copy(_cA.setHex(a.hemiGround)).lerp(_cB.setHex(b.hemiGround), t);
    this.hemiLight.intensity = lerpNum(a.hemiIntensity, b.hemiIntensity, t);

    this.ambientLight.color.copy(_cA.setHex(a.ambientColor)).lerp(_cB.setHex(b.ambientColor), t);
    this.ambientLight.intensity = lerpNum(a.ambientIntensity, b.ambientIntensity, t);

    this.rectLight.color.copy(_cA.setHex(a.rectColor)).lerp(_cB.setHex(b.rectColor), t);
    this.rectLight.intensity = lerpNum(a.rectIntensity, b.rectIntensity, t);

    this.fog.color.copy(_cA.setHex(a.fogColor)).lerp(_cB.setHex(b.fogColor), t);
    this.fog.density = lerpNum(a.fogDensity, b.fogDensity, t);

    (this.skyMat.uniforms.uTopColor.value as THREE.Color)
      .copy(_cA.setHex(a.skyTop))
      .lerp(_cB.setHex(b.skyTop), t);
    (this.skyMat.uniforms.uHorizonColor.value as THREE.Color)
      .copy(_cA.setHex(a.skyHorizon))
      .lerp(_cB.setHex(b.skyHorizon), t);
    (this.skyMat.uniforms.uGroundColor.value as THREE.Color)
      .copy(_cA.setHex(a.skyGround))
      .lerp(_cB.setHex(b.skyGround), t);
    (this.skyMat.uniforms.uSunColor.value as THREE.Color)
      .copy(_cA.setHex(a.sunGlowColor))
      .lerp(_cB.setHex(b.sunGlowColor), t);
    (this.skyMat.uniforms.uSunDir.value as THREE.Vector3)
      .copy(this.sunLight.position)
      .normalize();

    this.currentBeamColor.copy(_cA.setHex(a.beamColor)).lerp(_cB.setHex(b.beamColor), t);
    this.currentBeamOpacity = lerpNum(a.beamOpacity, b.beamOpacity, t);

    this.currentGrading.exposure = lerpNum(a.grading.exposure, b.grading.exposure, t);
    this.currentGrading.saturation = lerpNum(a.grading.saturation, b.grading.saturation, t);
    this.currentGrading.contrast = lerpNum(a.grading.contrast, b.grading.contrast, t);
    this.currentGrading.vignette = lerpNum(a.grading.vignette, b.grading.vignette, t);
    this.currentGrading.grain = lerpNum(a.grading.grain, b.grading.grain, t);
    for (let i = 0; i < 3; i++) {
      this.currentGrading.lift[i] = lerpNum(a.grading.lift[i], b.grading.lift[i], t);
      this.currentGrading.gain[i] = lerpNum(a.grading.gain[i], b.grading.gain[i], t);
    }
  }

  /**
   * Generates a custom PMREM environment map derived from our actual tropical veranda + sky palette
   * (warm sunlit opening, emerald canopy bounce, warm timber floor, sky dome) rather than a generic studio.
   */
  rebuildEnvironmentMap(): void {
    const envScene = new THREE.Scene();
    envScene.background = (this.skyMat.uniforms.uHorizonColor.value as THREE.Color).clone();

    // Sky hemisphere in mini env scene
    const skyCloneMat = this.skyMat.clone();
    const skySphere = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), skyCloneMat);
    envScene.add(skySphere);

    // Emissive warm sun opening on the side
    const sunPanelGeo = new THREE.PlaneGeometry(5, 3.2);
    const sunPanelMat = new THREE.MeshBasicMaterial({
      color: this.sunLight.color.clone().multiplyScalar(2.4),
      side: THREE.DoubleSide,
    });
    const sunPanel = new THREE.Mesh(sunPanelGeo, sunPanelMat);
    sunPanel.position.copy(this.sunLight.position).normalize().multiplyScalar(6);
    sunPanel.lookAt(0, 0, 0);
    envScene.add(sunPanel);

    // Emerald foliage bounce card on opposite side
    const canopyGeo = new THREE.PlaneGeometry(8, 4);
    const canopyMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x2d5832),
      side: THREE.DoubleSide,
    });
    const canopyCard = new THREE.Mesh(canopyGeo, canopyMat);
    canopyCard.position.set(-5, 0.5, -3);
    canopyCard.lookAt(0, 0, 0);
    envScene.add(canopyCard);

    // Warm timber bounce floor
    const floorGeo = new THREE.PlaneGeometry(12, 12);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4a311e) });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -3;
    envScene.add(floor);

    const prevRT = this.envRenderTarget;
    this.envRenderTarget = this.pmremGenerator.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    if (prevRT) prevRT.dispose();

    // Dispose temp env scene geometry/materials
    skySphere.geometry.dispose();
    skyCloneMat.dispose();
    sunPanelGeo.dispose();
    sunPanelMat.dispose();
    canopyGeo.dispose();
    canopyMat.dispose();
    floorGeo.dispose();
    floorMat.dispose();
  }

  dispose(): void {
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.pmremGenerator.dispose();
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
    }
  }
}

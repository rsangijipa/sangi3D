import * as THREE from 'three';
import { LightPresetId } from './types';

export interface LightPresetConfig {
  id: LightPresetId;
  label: string;
  subtitle: string;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  sunGlowColor: THREE.Color;
  cloudTint: THREE.Color;
  starIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  waterShallow: THREE.Color;
  waterDeep: THREE.Color;
  waterFoam: THREE.Color;
  exposure: number;
  causticIntensity: number;
  sparkleIntensity: number;
  fireflyIntensity: number;
  // Grading
  saturation: number;
  contrast: number;
  lift: THREE.Vector3;
  gain: THREE.Vector3;
}

export const LIGHT_PRESETS: Record<LightPresetId, LightPresetConfig> = {
  manha: {
    id: 'manha',
    label: 'Manhã Cristalina',
    subtitle: 'Sol suave e água turquesa bem clara',
    sunDir: new THREE.Vector3(0.55, 0.72, 0.42).normalize(),
    sunColor: new THREE.Color('#fff5e4'),
    sunIntensity: 3.15,
    hemiSky: new THREE.Color('#b9e4f5'),
    hemiGround: new THREE.Color('#e0cfb2'),
    hemiIntensity: 0.72,
    ambientColor: new THREE.Color('#d8edf7'),
    ambientIntensity: 0.24,
    skyTop: new THREE.Color('#5ea8d6'),
    skyHorizon: new THREE.Color('#d9eff7'),
    sunGlowColor: new THREE.Color('#fff7df'),
    cloudTint: new THREE.Color('#ffffff'),
    starIntensity: 0.0,
    fogColor: new THREE.Color('#d8eef5'),
    fogDensity: 0.011,
    waterShallow: new THREE.Color('#5ad9ce'),
    waterDeep: new THREE.Color('#137a96'),
    waterFoam: new THREE.Color('#fcfbf7'),
    exposure: 0.96,
    causticIntensity: 0.48,
    sparkleIntensity: 0.3,
    fireflyIntensity: 0.0,
    saturation: 1.06,
    contrast: 1.03,
    lift: new THREE.Vector3(0.0, 0.002, 0.004),
    gain: new THREE.Vector3(1.0, 1.0, 0.99),
  },
  tarde: {
    id: 'tarde',
    label: 'Tarde Dourada',
    subtitle: 'Luz baixa e quente desenhando relevos na areia',
    sunDir: new THREE.Vector3(-0.74, 0.41, 0.53).normalize(),
    sunColor: new THREE.Color('#ffe0ad'),
    sunIntensity: 3.8,
    hemiSky: new THREE.Color('#a7d1e8'),
    hemiGround: new THREE.Color('#d4b185'),
    hemiIntensity: 0.56,
    ambientColor: new THREE.Color('#f0d8bd'),
    ambientIntensity: 0.2,
    skyTop: new THREE.Color('#5a93c4'),
    skyHorizon: new THREE.Color('#f4dfc1'),
    sunGlowColor: new THREE.Color('#ffe3a8'),
    cloudTint: new THREE.Color('#fff3df'),
    starIntensity: 0.0,
    fogColor: new THREE.Color('#ecdcc4'),
    fogDensity: 0.012,
    waterShallow: new THREE.Color('#5bc9b9'),
    waterDeep: new THREE.Color('#1a6b85'),
    waterFoam: new THREE.Color('#fff7eb'),
    exposure: 1.0,
    causticIntensity: 0.42,
    sparkleIntensity: 0.36,
    fireflyIntensity: 0.08,
    saturation: 1.08,
    contrast: 1.05,
    lift: new THREE.Vector3(0.004, 0.002, -0.002),
    gain: new THREE.Vector3(1.03, 1.0, 0.96),
  },
  'por-do-sol': {
    id: 'por-do-sol',
    label: 'Pôr do Sol',
    subtitle: 'Céu pêssego e reflexos dourados na maré',
    sunDir: new THREE.Vector3(-0.62, 0.21, -0.75).normalize(),
    sunColor: new THREE.Color('#ffaa6c'),
    sunIntensity: 4.4,
    hemiSky: new THREE.Color('#d899a4'),
    hemiGround: new THREE.Color('#9c7058'),
    hemiIntensity: 0.52,
    ambientColor: new THREE.Color('#c68c94'),
    ambientIntensity: 0.22,
    skyTop: new THREE.Color('#475c88'),
    skyHorizon: new THREE.Color('#f5b38b'),
    sunGlowColor: new THREE.Color('#ffcb8e'),
    cloudTint: new THREE.Color('#ffd0b2'),
    starIntensity: 0.16,
    fogColor: new THREE.Color('#e2b19a'),
    fogDensity: 0.0135,
    waterShallow: new THREE.Color('#5aa8a6'),
    waterDeep: new THREE.Color('#274d6e'),
    waterFoam: new THREE.Color('#ffe8d8'),
    exposure: 1.02,
    causticIntensity: 0.25,
    sparkleIntensity: 0.24,
    fireflyIntensity: 0.45,
    saturation: 1.1,
    contrast: 1.05,
    lift: new THREE.Vector3(0.008, 0.002, 0.005),
    gain: new THREE.Vector3(1.04, 0.99, 0.95),
  },
  luar: {
    id: 'luar',
    label: 'Luar Calmo',
    subtitle: 'Noite serena, brilho prateado e luz suave',
    sunDir: new THREE.Vector3(0.35, 0.52, -0.78).normalize(),
    sunColor: new THREE.Color('#b7d5ff'),
    sunIntensity: 1.75,
    hemiSky: new THREE.Color('#344e78'),
    hemiGround: new THREE.Color('#2d3746'),
    hemiIntensity: 0.52,
    ambientColor: new THREE.Color('#3a5070'),
    ambientIntensity: 0.28,
    skyTop: new THREE.Color('#0f1c33'),
    skyHorizon: new THREE.Color('#274060'),
    sunGlowColor: new THREE.Color('#d6e8ff'),
    cloudTint: new THREE.Color('#4a668a'),
    starIntensity: 1.0,
    fogColor: new THREE.Color('#243954'),
    fogDensity: 0.014,
    waterShallow: new THREE.Color('#2c7582'),
    waterDeep: new THREE.Color('#102842'),
    waterFoam: new THREE.Color('#b8d6e8'),
    exposure: 1.04,
    causticIntensity: 0.16,
    sparkleIntensity: 0.14,
    fireflyIntensity: 1.0,
    saturation: 0.96,
    contrast: 1.04,
    lift: new THREE.Vector3(0.0, 0.004, 0.012),
    gain: new THREE.Vector3(0.95, 0.98, 1.05),
  },
};

export const LIGHT_PRESET_LIST: LightPresetConfig[] = [
  LIGHT_PRESETS.manha,
  LIGHT_PRESETS.tarde,
  LIGHT_PRESETS['por-do-sol'],
  LIGHT_PRESETS.luar,
];

function clonePreset(p: LightPresetConfig): LightPresetConfig {
  return {
    ...p,
    sunDir: p.sunDir.clone(),
    sunColor: p.sunColor.clone(),
    hemiSky: p.hemiSky.clone(),
    hemiGround: p.hemiGround.clone(),
    ambientColor: p.ambientColor.clone(),
    skyTop: p.skyTop.clone(),
    skyHorizon: p.skyHorizon.clone(),
    sunGlowColor: p.sunGlowColor.clone(),
    cloudTint: p.cloudTint.clone(),
    fogColor: p.fogColor.clone(),
    waterShallow: p.waterShallow.clone(),
    waterDeep: p.waterDeep.clone(),
    waterFoam: p.waterFoam.clone(),
    lift: p.lift.clone(),
    gain: p.gain.clone(),
  };
}

/**
 * Manages the 3-point sunlit outdoor lighting rig, smooth 3.5-second lighting transitions,
 * on-demand shadow refresh, and scene-derived PMREM environment reflections.
 */
export class LightingSystem {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly ambientLight: THREE.AmbientLight;
  public readonly fog: THREE.FogExp2;

  public current: LightPresetConfig;
  private fromPreset: LightPresetConfig;
  private toPreset: LightPresetConfig;
  private transitionElapsed = 3.5;
  private readonly transitionDuration = 3.4;
  private needsEnvRefresh = false;
  private brightnessMul = 1.0;

  private pmremEnvTarget: THREE.WebGLRenderTarget | null = null;

  constructor(scene: THREE.Scene, initial: LightPresetId = 'manha') {
    this.current = clonePreset(LIGHT_PRESETS[initial]);
    this.fromPreset = clonePreset(this.current);
    this.toPreset = clonePreset(this.current);

    // Primary Sun Key Light with tight shadow bounds over the playable cove
    this.sunLight = new THREE.DirectionalLight(this.current.sunColor, this.current.sunIntensity);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 52;
    this.sunLight.shadow.camera.left = -14;
    this.sunLight.shadow.camera.right = 14;
    this.sunLight.shadow.camera.top = 13;
    this.sunLight.shadow.camera.bottom = -11;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.6;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);
    this.sunLight.target.position.set(0, 0.2, 2.0);

    // Warm/Cool Sky-Ground Hemisphere fill (never flat white!)
    this.hemiLight = new THREE.HemisphereLight(
      this.current.hemiSky,
      this.current.hemiGround,
      this.current.hemiIntensity
    );
    scene.add(this.hemiLight);

    // Subtle ambient fill
    this.ambientLight = new THREE.AmbientLight(
      this.current.ambientColor,
      this.current.ambientIntensity
    );
    scene.add(this.ambientLight);

    // Horizon-matched atmospheric fog
    this.fog = new THREE.FogExp2(this.current.fogColor.getHex(), this.current.fogDensity);
    scene.fog = this.fog;

    this.applyToLights();
  }

  public setShadowQuality(mapSize: number, enabled: boolean): void {
    this.sunLight.castShadow = enabled;
    if (this.sunLight.shadow.mapSize.x !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  public setBrightness(brightness: number): void {
    this.brightnessMul = THREE.MathUtils.clamp(brightness, 0.55, 1.3);
    this.applyToLights();
  }

  public transitionTo(presetId: LightPresetId): void {
    if (presetId === this.toPreset.id && this.transitionElapsed >= this.transitionDuration) return;
    this.fromPreset = clonePreset(this.current);
    this.toPreset = clonePreset(LIGHT_PRESETS[presetId]);
    this.transitionElapsed = 0;
    this.needsEnvRefresh = true;
  }

  public isTransitioning(): boolean {
    return this.transitionElapsed < this.transitionDuration;
  }

  /**
   * Advances smooth ~3.4s preset interpolation. Returns true when shadows should refresh,
   * and signals when PMREM environment map should be regenerated at the end of a transition.
   */
  public update(dt: number): { shadowDirty: boolean; envDirty: boolean } {
    if (this.transitionElapsed >= this.transitionDuration) {
      if (this.needsEnvRefresh) {
        this.needsEnvRefresh = false;
        return { shadowDirty: false, envDirty: true };
      }
      return { shadowDirty: false, envDirty: false };
    }

    this.transitionElapsed = Math.min(this.transitionDuration, this.transitionElapsed + dt);
    const raw = this.transitionElapsed / this.transitionDuration;
    // Smooth S-curve easing
    const t = raw * raw * (3 - 2 * raw);

    const a = this.fromPreset;
    const b = this.toPreset;
    const c = this.current;

    c.id = b.id;
    c.sunDir.lerpVectors(a.sunDir, b.sunDir, t).normalize();
    c.sunColor.lerpColors(a.sunColor, b.sunColor, t);
    c.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
    c.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t);
    c.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t);
    c.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
    c.ambientColor.lerpColors(a.ambientColor, b.ambientColor, t);
    c.ambientIntensity = THREE.MathUtils.lerp(a.ambientIntensity, b.ambientIntensity, t);
    c.skyTop.lerpColors(a.skyTop, b.skyTop, t);
    c.skyHorizon.lerpColors(a.skyHorizon, b.skyHorizon, t);
    c.sunGlowColor.lerpColors(a.sunGlowColor, b.sunGlowColor, t);
    c.cloudTint.lerpColors(a.cloudTint, b.cloudTint, t);
    c.starIntensity = THREE.MathUtils.lerp(a.starIntensity, b.starIntensity, t);
    c.fogColor.lerpColors(a.fogColor, b.fogColor, t);
    c.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);
    c.waterShallow.lerpColors(a.waterShallow, b.waterShallow, t);
    c.waterDeep.lerpColors(a.waterDeep, b.waterDeep, t);
    c.waterFoam.lerpColors(a.waterFoam, b.waterFoam, t);
    c.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);
    c.causticIntensity = THREE.MathUtils.lerp(a.causticIntensity, b.causticIntensity, t);
    c.sparkleIntensity = THREE.MathUtils.lerp(a.sparkleIntensity, b.sparkleIntensity, t);
    c.fireflyIntensity = THREE.MathUtils.lerp(a.fireflyIntensity, b.fireflyIntensity, t);
    c.saturation = THREE.MathUtils.lerp(a.saturation, b.saturation, t);
    c.contrast = THREE.MathUtils.lerp(a.contrast, b.contrast, t);
    c.lift.lerpVectors(a.lift, b.lift, t);
    c.gain.lerpVectors(a.gain, b.gain, t);

    this.applyToLights();

    const finishedNow = this.transitionElapsed >= this.transitionDuration;
    if (finishedNow && this.needsEnvRefresh) {
      this.needsEnvRefresh = false;
      return { shadowDirty: true, envDirty: true };
    }
    return { shadowDirty: true, envDirty: false };
  }

  private applyToLights(): void {
    const c = this.current;
    const b = this.brightnessMul;

    this.sunLight.position.copy(c.sunDir).multiplyScalar(22).add(this.sunLight.target.position);
    this.sunLight.color.copy(c.sunColor);
    this.sunLight.intensity = c.sunIntensity * b;

    this.hemiLight.color.copy(c.hemiSky);
    this.hemiLight.groundColor.copy(c.hemiGround);
    this.hemiLight.intensity = c.hemiIntensity * b;

    this.ambientLight.color.copy(c.ambientColor);
    this.ambientLight.intensity = c.ambientIntensity * b;

    this.fog.color.copy(c.fogColor);
    this.fog.density = c.fogDensity;
  }

  /**
   * Generates a PMREM environment map directly from a mini coastal sky dome matching
   * the current lighting preset so wet sand, shells, pearls, and sea-glass reflect the real sky.
   */
  public rebuildPMREM(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: this.current.skyTop.clone() },
        uHorizon: { value: this.current.skyHorizon.clone() },
        uGround: { value: this.current.hemiGround.clone() },
        uSunDir: { value: this.current.sunDir.clone() },
        uSunGlow: { value: this.current.sunGlowColor.clone() },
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
        uniform vec3 uSunGlow;
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 col = y >= 0.0
            ? mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.55))
            : mix(uHorizon, uGround, pow(clamp(-y, 0.0, 1.0), 0.5));
          float sunDot = max(0.0, dot(normalize(vDir), normalize(uSunDir)));
          col += uSunGlow * pow(sunDot, 24.0) * 1.3;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    const nextTarget = pmrem.fromScene(envScene, 0.04);
    if (this.pmremEnvTarget) {
      this.pmremEnvTarget.dispose();
    }
    this.pmremEnvTarget = nextTarget;
    scene.environment = nextTarget.texture;

    domeGeo.dispose();
    domeMat.dispose();
    pmrem.dispose();
  }

  public dispose(): void {
    if (this.pmremEnvTarget) {
      this.pmremEnvTarget.dispose();
      this.pmremEnvTarget = null;
    }
  }
}

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { LightingMood, QualityTier } from '../types/bath';
import type { BathroomSceneHandles } from './bathroom';
import type { WaterSimulation } from './waterSim';

interface MoodConfig {
  bg: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  windowColor: THREE.Color;
  sunbeamColor: THREE.Color;
  sunbeamOpacity: number;
  nightlightEmissive: number;
  nightlightIntensity: number;
  causticColor: string;
  causticOpacity: number;
  exposure: number;
  rectIntensity: number;
  envCeiling: THREE.Color;
  envWalls: THREE.Color;
  envFloor: THREE.Color;
}

const MOODS: Record<LightingMood, MoodConfig> = {
  manha: {
    bg: new THREE.Color('#e6f1f2'),
    fogColor: new THREE.Color('#e6f1f2'),
    sunColor: new THREE.Color('#fff5e0'),
    sunIntensity: 3.1,
    sunPos: new THREE.Vector3(1.8, 3.6, -2.1),
    hemiSky: new THREE.Color('#e3f4ff'),
    hemiGround: new THREE.Color('#c8a782'),
    hemiIntensity: 0.72,
    fillColor: new THREE.Color('#c8ebff'),
    fillIntensity: 0.55,
    windowColor: new THREE.Color('#fffdf2'),
    sunbeamColor: new THREE.Color('#fff6dc'),
    sunbeamOpacity: 0.14,
    nightlightEmissive: 0.16,
    nightlightIntensity: 0.0,
    causticColor: '#d9fbff',
    causticOpacity: 0.34,
    exposure: 1.04,
    rectIntensity: 1.65,
    envCeiling: new THREE.Color('#fffef9'),
    envWalls: new THREE.Color('#e8f1ec'),
    envFloor: new THREE.Color('#c69f72'),
  },
  tarde: {
    bg: new THREE.Color('#f4e4d4'),
    fogColor: new THREE.Color('#f4e4d4'),
    sunColor: new THREE.Color('#ffc98b'),
    sunIntensity: 3.4,
    sunPos: new THREE.Vector3(2.8, 2.5, -1.9),
    hemiSky: new THREE.Color('#ffe1c6'),
    hemiGround: new THREE.Color('#a67855'),
    hemiIntensity: 0.62,
    fillColor: new THREE.Color('#ffd3ba'),
    fillIntensity: 0.45,
    windowColor: new THREE.Color('#ffe4b8'),
    sunbeamColor: new THREE.Color('#ffd69a'),
    sunbeamOpacity: 0.18,
    nightlightEmissive: 0.45,
    nightlightIntensity: 0.35,
    causticColor: '#ffe7b8',
    causticOpacity: 0.38,
    exposure: 1.0,
    rectIntensity: 1.45,
    envCeiling: new THREE.Color('#fff3e4'),
    envWalls: new THREE.Color('#f0dfd0'),
    envFloor: new THREE.Color('#ad7e52'),
  },
  noite: {
    bg: new THREE.Color('#1d2a3a'),
    fogColor: new THREE.Color('#1d2a3a'),
    sunColor: new THREE.Color('#9ec4f5'),
    sunIntensity: 1.15,
    sunPos: new THREE.Vector3(1.2, 3.2, -2.2),
    hemiSky: new THREE.Color('#4a668a'),
    hemiGround: new THREE.Color('#3b302a'),
    hemiIntensity: 0.56,
    fillColor: new THREE.Color('#6f8eb5'),
    fillIntensity: 0.38,
    windowColor: new THREE.Color('#8bb4e8'),
    sunbeamColor: new THREE.Color('#a8cbff'),
    sunbeamOpacity: 0.08,
    nightlightEmissive: 2.15,
    nightlightIntensity: 2.3,
    causticColor: '#a6e4ff',
    causticOpacity: 0.2,
    exposure: 0.96,
    rectIntensity: 0.55,
    envCeiling: new THREE.Color('#324258'),
    envWalls: new THREE.Color('#2a3b4e'),
    envFloor: new THREE.Color('#45372b'),
  },
};

let rectLibInitialized = false;

/**
 * Manages balanced 3-point sunlit lighting, Cinema-only window RectAreaLight,
 * smooth 3.5-second mood transitions, sensory brightness scaling, and scene-matched PMREM reflections.
 */
export class BathroomLightingRig {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fillLight: THREE.DirectionalLight;
  public rectLight: THREE.RectAreaLight | null = null;

  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private fromMood: LightingMood = 'manha';
  private targetMood: LightingMood = 'manha';
  private transitionT = 1.0;
  private readonly transitionDuration = 3.2;
  private brightnessScale = 1.0;
  private activeQuality: QualityTier = 'equilibrada';
  private isSoftwareGl: boolean;
  private needsPmremRegen = false;

  private readonly _tmpColor = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    quality: QualityTier,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.activeQuality = quality;
    this.isSoftwareGl = isSoftwareGl;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    const init = MOODS.manha;
    scene.background = init.bg.clone();
    scene.fog = new THREE.FogExp2(init.fogColor.getHex(), 0.065);

    // 1. Primary Key Sun Light (motivated through the sunlit frosted window)
    this.sunLight = new THREE.DirectionalLight(init.sunColor, init.sunIntensity);
    this.sunLight.position.copy(init.sunPos);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.set(quality === 'cinema' ? 2048 : 1024, quality === 'cinema' ? 2048 : 1024);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 9.0;
    this.sunLight.shadow.camera.left = -2.3;
    this.sunLight.shadow.camera.right = 2.3;
    this.sunLight.shadow.camera.top = 2.2;
    this.sunLight.shadow.camera.bottom = -1.8;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.022;
    this.sunLight.shadow.radius = 3.2;
    scene.add(this.sunLight);

    // 2. Cool Sky / Warm Oak Ground Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight(init.hemiSky, init.hemiGround, init.hemiIntensity);
    scene.add(this.hemiLight);

    // 3. Soft Opposite Rim/Fill Directional Light (no shadow cost)
    this.fillLight = new THREE.DirectionalLight(init.fillColor, init.fillIntensity);
    this.fillLight.position.set(-2.4, 2.2, 2.6);
    scene.add(this.fillLight);

    // 4. Single Window RectAreaLight ONLY in Cinema tier on hardware GPU
    this.configureRectLight(quality);

    // Generate authentic sunlit bathroom PMREM reflection environment
    this.regenerateBathroomPMREM(init);
  }

  private configureRectLight(quality: QualityTier): void {
    const shouldHaveRect = quality === 'cinema' && !this.isSoftwareGl;
    if (shouldHaveRect && !this.rectLight) {
      if (!rectLibInitialized) {
        RectAreaLightUniformsLib.init();
        rectLibInitialized = true;
      }
      this.rectLight = new THREE.RectAreaLight(0xfff9e8, MOODS[this.targetMood].rectIntensity, 1.55, 1.12);
      this.rectLight.position.set(0.32, 2.25, -1.55);
      this.rectLight.lookAt(0, 0.55, 0.1);
      this.scene.add(this.rectLight);
    } else if (!shouldHaveRect && this.rectLight) {
      this.scene.remove(this.rectLight);
      this.rectLight.dispose();
      this.rectLight = null;
    }
  }

  /**
   * Generates a custom PMREM environment map from a miniature sunlit bathroom room
   * (with an emissive frosted window, tiled walls, warm ceiling, and oak floor)
   * so water, porcelain, bubbles, and brass reflect the actual room rather than a generic studio.
   */
  private regenerateBathroomPMREM(cfg: MoodConfig): void {
    const envScene = new THREE.Scene();
    envScene.background = cfg.envWalls.clone();

    const disposables: Array<{ dispose: () => void }> = [];
    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      color: THREE.Color,
      emissiveMul = 1.0,
    ) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const col = color.clone().multiplyScalar(emissiveMul);
      const mat = new THREE.MeshBasicMaterial({ color: col });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      envScene.add(mesh);
      disposables.push(geo, mat);
    };

    // Room shell panels
    addBox(8, 0.2, 8, 0, 3.8, 0, cfg.envCeiling, 1.15); // Ceiling
    addBox(8, 0.2, 8, 0, -0.2, 0, cfg.envFloor, 0.9); // Warm oak floor
    addBox(8, 4, 0.2, 0, 1.8, -2.5, cfg.envWalls, 1.0); // Back wall
    addBox(8, 4, 0.2, 0, 1.8, 3.2, cfg.envWalls, 0.85); // Front wall
    addBox(0.2, 4, 8, -3.2, 1.8, 0, cfg.envWalls, 0.92); // Left wall
    addBox(0.2, 4, 8, 3.2, 1.8, 0, cfg.envWalls, 0.92); // Right wall

    // Bright emissive frosted bathroom window matching the real window position!
    addBox(2.0, 1.4, 0.1, 0.4, 2.3, -2.35, cfg.windowColor, 2.6);

    // Warm overhead skylight / lamp bounce strip
    addBox(1.8, 0.08, 1.2, -0.3, 3.65, 0.2, cfg.sunColor, 1.65);

    // Nightlight warm reflection spot in bedtime mood
    if (cfg.nightlightIntensity > 0.2) {
      addBox(0.45, 0.35, 0.1, -1.2, 1.9, -2.3, new THREE.Color('#ffcf87'), 2.8);
    }

    const nextRT = this.pmrem.fromScene(envScene, 0.035);
    if (this.envRT) {
      this.envRT.dispose();
    }
    this.envRT = nextRT;
    this.scene.environment = nextRT.texture;

    for (const d of disposables) d.dispose();
  }

  public setMood(mood: LightingMood): void {
    if (mood === this.targetMood) return;
    this.fromMood = this.targetMood;
    this.targetMood = mood;
    this.transitionT = 0.0;
    this.needsPmremRegen = true;
  }

  public setBrightnessScale(scale: number): void {
    this.brightnessScale = THREE.MathUtils.clamp(scale, 0.55, 1.25);
  }

  public setQuality(quality: QualityTier): void {
    this.activeQuality = quality;
    this.configureRectLight(quality);
    if (!this.isSoftwareGl) {
      const size = quality === 'cinema' ? 2048 : quality === 'equilibrada' ? 1024 : 512;
      if (this.sunLight.shadow.mapSize.x !== size) {
        this.sunLight.shadow.mapSize.set(size, size);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.castShadow = quality !== 'leve';
    }
  }

  public getCurrentExposure(): number {
    const a = MOODS[this.fromMood];
    const b = MOODS[this.targetMood];
    const t = this.smoothstep(this.transitionT);
    return THREE.MathUtils.lerp(a.exposure, b.exposure, t) * (0.78 + this.brightnessScale * 0.22);
  }

  public isTransitioning(): boolean {
    return this.transitionT < 1.0;
  }

  private smoothstep(t: number): number {
    const c = THREE.MathUtils.clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  public update(
    dt: number,
    elapsed: number,
    bathroom: BathroomSceneHandles,
    water: WaterSimulation,
  ): boolean {
    let shadowNeedsUpdate = false;
    if (this.transitionT < 1.0) {
      this.transitionT = Math.min(1.0, this.transitionT + Math.min(dt, 0.05) / this.transitionDuration);
      shadowNeedsUpdate = true;
      if (this.transitionT >= 1.0 && this.needsPmremRegen) {
        this.needsPmremRegen = false;
        this.regenerateBathroomPMREM(MOODS[this.targetMood]);
      }
    }

    const a = MOODS[this.fromMood];
    const b = MOODS[this.targetMood];
    const t = this.smoothstep(this.transitionT);
    const bright = this.brightnessScale;

    // Background & Fog
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerpColors(a.bg, b.bg, t);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerpColors(a.fogColor, b.fogColor, t);
    }

    // Sun Key Light
    this.sunLight.color.lerpColors(a.sunColor, b.sunColor, t);
    this.sunLight.intensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t) * bright;
    this.sunLight.position.lerpVectors(a.sunPos, b.sunPos, t);

    // Hemisphere & Fill
    this.hemiLight.color.lerpColors(a.hemiSky, b.hemiSky, t);
    this.hemiLight.groundColor.lerpColors(a.hemiGround, b.hemiGround, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t) * bright;

    this.fillLight.color.lerpColors(a.fillColor, b.fillColor, t);
    this.fillLight.intensity = THREE.MathUtils.lerp(a.fillIntensity, b.fillIntensity, t) * bright;

    // Window RectAreaLight (Cinema)
    if (this.rectLight) {
      this.rectLight.color.lerpColors(a.windowColor, b.windowColor, t);
      this.rectLight.intensity = THREE.MathUtils.lerp(a.rectIntensity, b.rectIntensity, t) * bright;
    }

    // Window frosted glass & sunbeams
    bathroom.windowGlassMat.color.lerpColors(a.windowColor, b.windowColor, t);
    bathroom.sunbeamMat.uniforms.uColor.value.lerpColors(a.sunbeamColor, b.sunbeamColor, t);
    bathroom.sunbeamMat.uniforms.uOpacity.value =
      THREE.MathUtils.lerp(a.sunbeamOpacity, b.sunbeamOpacity, t) * bright;

    // Cloud Nightlight gentle warm organic glow (with subtle breath in night mode)
    const nlBase = THREE.MathUtils.lerp(a.nightlightEmissive, b.nightlightEmissive, t);
    const breath = 1 + Math.sin(elapsed * 1.4) * 0.04;
    bathroom.nightlightMat.emissiveIntensity = nlBase * breath;
    bathroom.nightlightPoint.intensity =
      THREE.MathUtils.lerp(a.nightlightIntensity, b.nightlightIntensity, t) * breath * bright;

    // Underwater caustics tint & intensity
    this._tmpColor.set(a.causticColor).lerp(new THREE.Color(b.causticColor), t);
    water.setCausticsMood(
      '#' + this._tmpColor.getHexString(),
      THREE.MathUtils.lerp(a.causticOpacity, b.causticOpacity, t) * bright,
    );

    this.renderer.toneMappingExposure = this.getCurrentExposure();
    return shadowNeedsUpdate;
  }

  public dispose(): void {
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    this.pmrem.dispose();
    if (this.rectLight) {
      this.rectLight.dispose();
      this.rectLight = null;
    }
    this.sunLight.shadow.map?.dispose();
  }
}

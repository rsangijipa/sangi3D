import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { LightPresetId, ResolvedQuality } from '../types/jelly';

export interface LightPresetState {
  sunPos: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  windowRectColor: THREE.Color;
  windowRectIntensity: number;
  lampColor: THREE.Color;
  lampIntensity: number;
  lampEmissive: number;
  bgColor: THREE.Color;
  fogColor: THREE.Color;
  windowSkyColor: THREE.Color;
  beamOpacity: number;
  dustOpacity: number;
  exposure: number;
  saturation: number;
  contrast: number;
  lift: THREE.Vector3;
  gain: THREE.Vector3;
}

const PRESETS: Record<LightPresetId, LightPresetState> = {
  morning: {
    sunPos: new THREE.Vector3(-5.8, 5.4, 2.2),
    sunColor: new THREE.Color('#FFF3DA'),
    sunIntensity: 4.1,
    hemiSky: new THREE.Color('#D5E8FF'),
    hemiGround: new THREE.Color('#C8A280'),
    hemiIntensity: 0.72,
    ambientColor: new THREE.Color('#FFF8EE'),
    ambientIntensity: 0.24,
    windowRectColor: new THREE.Color('#FFF7E8'),
    windowRectIntensity: 3.4,
    lampColor: new THREE.Color('#FFB973'),
    lampIntensity: 0.0,
    lampEmissive: 0.08,
    bgColor: new THREE.Color('#EDE4D7'),
    fogColor: new THREE.Color('#ECE2D4'),
    windowSkyColor: new THREE.Color('#FFFDF2'),
    beamOpacity: 0.11,
    dustOpacity: 0.52,
    exposure: 1.02,
    saturation: 1.07,
    contrast: 1.03,
    lift: new THREE.Vector3(0.0, 0.002, 0.004),
    gain: new THREE.Vector3(1.01, 1.0, 0.99),
  },
  golden: {
    sunPos: new THREE.Vector3(-6.4, 3.3, 1.8),
    sunColor: new THREE.Color('#FFD091'),
    sunIntensity: 5.1,
    hemiSky: new THREE.Color('#FFDBB8'),
    hemiGround: new THREE.Color('#9C7256'),
    hemiIntensity: 0.56,
    ambientColor: new THREE.Color('#FFEBD4'),
    ambientIntensity: 0.2,
    windowRectColor: new THREE.Color('#FFCE96'),
    windowRectIntensity: 4.2,
    lampColor: new THREE.Color('#FFA95A'),
    lampIntensity: 0.75,
    lampEmissive: 0.32,
    bgColor: new THREE.Color('#E6D1BC'),
    fogColor: new THREE.Color('#E3CDB8'),
    windowSkyColor: new THREE.Color('#FFE0A3'),
    beamOpacity: 0.16,
    dustOpacity: 0.68,
    exposure: 1.06,
    saturation: 1.12,
    contrast: 1.05,
    lift: new THREE.Vector3(0.008, 0.002, -0.004),
    gain: new THREE.Vector3(1.04, 1.0, 0.95),
  },
  twilight: {
    sunPos: new THREE.Vector3(-5.2, 2.8, -1.6),
    sunColor: new THREE.Color('#F5A9A0'),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color('#A2A8DC'),
    hemiGround: new THREE.Color('#735749'),
    hemiIntensity: 0.58,
    ambientColor: new THREE.Color('#D5C4E0'),
    ambientIntensity: 0.22,
    windowRectColor: new THREE.Color('#D9B4D8'),
    windowRectIntensity: 2.0,
    lampColor: new THREE.Color('#FFB666'),
    lampIntensity: 4.6,
    lampEmissive: 1.35,
    bgColor: new THREE.Color('#C8BAC6'),
    fogColor: new THREE.Color('#C6B7C4'),
    windowSkyColor: new THREE.Color('#F3B4A4'),
    beamOpacity: 0.08,
    dustOpacity: 0.35,
    exposure: 1.04,
    saturation: 1.08,
    contrast: 1.04,
    lift: new THREE.Vector3(0.005, 0.001, 0.012),
    gain: new THREE.Vector3(1.02, 0.98, 1.03),
  },
};

function clonePreset(p: LightPresetState): LightPresetState {
  return {
    sunPos: p.sunPos.clone(),
    sunColor: p.sunColor.clone(),
    sunIntensity: p.sunIntensity,
    hemiSky: p.hemiSky.clone(),
    hemiGround: p.hemiGround.clone(),
    hemiIntensity: p.hemiIntensity,
    ambientColor: p.ambientColor.clone(),
    ambientIntensity: p.ambientIntensity,
    windowRectColor: p.windowRectColor.clone(),
    windowRectIntensity: p.windowRectIntensity,
    lampColor: p.lampColor.clone(),
    lampIntensity: p.lampIntensity,
    lampEmissive: p.lampEmissive,
    bgColor: p.bgColor.clone(),
    fogColor: p.fogColor.clone(),
    windowSkyColor: p.windowSkyColor.clone(),
    beamOpacity: p.beamOpacity,
    dustOpacity: p.dustOpacity,
    exposure: p.exposure,
    saturation: p.saturation,
    contrast: p.contrast,
    lift: p.lift.clone(),
    gain: p.gain.clone(),
  };
}

export class AtelierLighting {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly ambientLight: THREE.AmbientLight;
  public readonly lampLight: THREE.PointLight;
  public readonly windowRectLight: THREE.RectAreaLight;
  public readonly current: LightPresetState;

  private fromState: LightPresetState;
  private targetState: LightPresetState;
  private transitionT = 1;
  private transitionDuration = 3.2;
  private lightIntensityScale = 1.0;
  private quality: ResolvedQuality = 'equilibrada';
  private isSoftwareGl = false;

  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private envScene: THREE.Scene;
  private envWindowMat: THREE.MeshBasicMaterial;
  private envCeilingMat: THREE.MeshBasicMaterial;
  private envFloorMat: THREE.MeshBasicMaterial;
  private envLampMat: THREE.MeshBasicMaterial;
  private needsPmremRegen = false;

  constructor(
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    initialPreset: LightPresetId,
    quality: ResolvedQuality,
    isSoftwareGl: boolean,
  ) {
    this.quality = quality;
    this.isSoftwareGl = isSoftwareGl;
    RectAreaLightUniformsLib.init();

    this.current = clonePreset(PRESETS[initialPreset]);
    this.fromState = clonePreset(PRESETS[initialPreset]);
    this.targetState = clonePreset(PRESETS[initialPreset]);

    // 1. Directional Key Sun (PCFShadowMap + shadow.radius + tight frustum)
    this.sunLight = new THREE.DirectionalLight(this.current.sunColor, this.current.sunIntensity);
    this.sunLight.position.copy(this.current.sunPos);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.set(quality === 'cinema' ? 2048 : 1024, quality === 'cinema' ? 2048 : 1024);
    this.sunLight.shadow.camera.near = 1.5;
    this.sunLight.shadow.camera.far = 18;
    const d = 4.2;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 3.5;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // 2. Cool/Warm Hemisphere fill & subtle ambient
    this.hemiLight = new THREE.HemisphereLight(
      this.current.hemiSky,
      this.current.hemiGround,
      this.current.hemiIntensity,
    );
    scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(this.current.ambientColor, this.current.ambientIntensity);
    scene.add(this.ambientLight);

    // 3. Single soft Window RectAreaLight (Cinema quality only, never on software GL)
    this.windowRectLight = new THREE.RectAreaLight(
      this.current.windowRectColor,
      this.current.windowRectIntensity,
      2.8,
      2.6,
    );
    this.windowRectLight.position.set(-4.35, 2.2, -0.2);
    this.windowRectLight.lookAt(0, 0.25, 0);
    this.windowRectLight.visible = quality === 'cinema' && !isSoftwareGl;
    scene.add(this.windowRectLight);

    // 4. Warm Table Lamp Accent Light (active softly in Golden / Twilight)
    this.lampLight = new THREE.PointLight(this.current.lampColor, this.current.lampIntensity, 8.5, 1.8);
    this.lampLight.position.set(3.25, 1.02, -2.02);
    this.lampLight.castShadow = false;
    scene.add(this.lampLight);

    // 5. Procedural Scene-Derived PMREM Environment Studio (warm room + glowing window)
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envScene.background = this.current.bgColor.clone();

    this.envWindowMat = new THREE.MeshBasicMaterial({ color: this.current.windowSkyColor.clone().multiplyScalar(2.6) });
    this.envCeilingMat = new THREE.MeshBasicMaterial({ color: this.current.hemiSky.clone().multiplyScalar(1.3) });
    this.envFloorMat = new THREE.MeshBasicMaterial({ color: '#B68A62' });
    this.envLampMat = new THREE.MeshBasicMaterial({ color: '#FFB86C' });

    const wallGeo = new THREE.PlaneGeometry(12, 12);
    const windowPanel = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.6), this.envWindowMat);
    windowPanel.position.set(-5.6, 2.2, 0.2);
    windowPanel.rotation.y = Math.PI / 2;
    this.envScene.add(windowPanel);

    const ceilPanel = new THREE.Mesh(wallGeo, this.envCeilingMat);
    ceilPanel.position.set(0, 5.5, 0);
    ceilPanel.rotation.x = Math.PI / 2;
    this.envScene.add(ceilPanel);

    const floorPanel = new THREE.Mesh(wallGeo, this.envFloorMat);
    floorPanel.position.set(0, -3.5, 0);
    floorPanel.rotation.x = -Math.PI / 2;
    this.envScene.add(floorPanel);

    // Soft bright overhead bounce strip so glossy jelly tops have crisp highlights
    const topSoftbox = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5, 3.2),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
    );
    topSoftbox.position.set(-1.2, 5.2, 1.4);
    topSoftbox.rotation.x = Math.PI / 2;
    this.envScene.add(topSoftbox);

    const lampOrb = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 12), this.envLampMat);
    lampOrb.position.set(4.5, 1.4, -2.5);
    this.envScene.add(lampOrb);

    this.scene.fog = new THREE.FogExp2(this.current.fogColor.getHex(), 0.036);
    this.scene.background = this.current.bgColor.clone();

    this.applyState();
    this.regenerateEnvironment();
  }

  public regenerateEnvironment(): void {
    this.envScene.background = this.current.bgColor;
    const scale = this.lightIntensityScale;
    this.envWindowMat.color.copy(this.current.windowSkyColor).multiplyScalar(2.4 * scale);
    this.envCeilingMat.color.copy(this.current.hemiSky).multiplyScalar(1.25 * scale);
    this.envLampMat.color.copy(this.current.lampColor).multiplyScalar((0.3 + this.current.lampEmissive * 1.4) * scale);

    const nextRT = this.pmremGenerator.fromScene(this.envScene, 0.04);
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.envRenderTarget = nextRT;
    this.scene.environment = nextRT.texture;
  }

  public setQuality(quality: ResolvedQuality): void {
    this.quality = quality;
    this.windowRectLight.visible = quality === 'cinema' && !this.isSoftwareGl;
    const mapSz = quality === 'cinema' ? 2048 : quality === 'equilibrada' ? 1024 : 512;
    if (!this.isSoftwareGl && this.sunLight.shadow.mapSize.width !== mapSz) {
      this.sunLight.shadow.mapSize.set(mapSz, mapSz);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public setPreset(presetId: LightPresetId): void {
    this.fromState = clonePreset(this.current);
    this.targetState = clonePreset(PRESETS[presetId]);
    this.transitionT = 0;
    this.needsPmremRegen = true;
  }

  public setIntensityScale(scale: number): void {
    this.lightIntensityScale = THREE.MathUtils.clamp(scale, 0.55, 1.25);
    this.applyState();
  }

  public update(dt: number, reducedMotion: boolean): boolean {
    if (this.transitionT >= 1) return false;
    const dur = reducedMotion ? 0.45 : this.transitionDuration;
    this.transitionT = Math.min(1, this.transitionT + dt / dur);
    const e = this.transitionT * this.transitionT * (3 - 2 * this.transitionT);

    const f = this.fromState;
    const t = this.targetState;
    const c = this.current;

    c.sunPos.lerpVectors(f.sunPos, t.sunPos, e);
    c.sunColor.lerpColors(f.sunColor, t.sunColor, e);
    c.sunIntensity = THREE.MathUtils.lerp(f.sunIntensity, t.sunIntensity, e);
    c.hemiSky.lerpColors(f.hemiSky, t.hemiSky, e);
    c.hemiGround.lerpColors(f.hemiGround, t.hemiGround, e);
    c.hemiIntensity = THREE.MathUtils.lerp(f.hemiIntensity, t.hemiIntensity, e);
    c.ambientColor.lerpColors(f.ambientColor, t.ambientColor, e);
    c.ambientIntensity = THREE.MathUtils.lerp(f.ambientIntensity, t.ambientIntensity, e);
    c.windowRectColor.lerpColors(f.windowRectColor, t.windowRectColor, e);
    c.windowRectIntensity = THREE.MathUtils.lerp(f.windowRectIntensity, t.windowRectIntensity, e);
    c.lampColor.lerpColors(f.lampColor, t.lampColor, e);
    c.lampIntensity = THREE.MathUtils.lerp(f.lampIntensity, t.lampIntensity, e);
    c.lampEmissive = THREE.MathUtils.lerp(f.lampEmissive, t.lampEmissive, e);
    c.bgColor.lerpColors(f.bgColor, t.bgColor, e);
    c.fogColor.lerpColors(f.fogColor, t.fogColor, e);
    c.windowSkyColor.lerpColors(f.windowSkyColor, t.windowSkyColor, e);
    c.beamOpacity = THREE.MathUtils.lerp(f.beamOpacity, t.beamOpacity, e);
    c.dustOpacity = THREE.MathUtils.lerp(f.dustOpacity, t.dustOpacity, e);
    c.exposure = THREE.MathUtils.lerp(f.exposure, t.exposure, e);
    c.saturation = THREE.MathUtils.lerp(f.saturation, t.saturation, e);
    c.contrast = THREE.MathUtils.lerp(f.contrast, t.contrast, e);
    c.lift.lerpVectors(f.lift, t.lift, e);
    c.gain.lerpVectors(f.gain, t.gain, e);

    this.applyState();

    if (this.transitionT >= 1 && this.needsPmremRegen) {
      this.needsPmremRegen = false;
      this.regenerateEnvironment();
    }
    return true;
  }

  private applyState(): void {
    const c = this.current;
    const s = this.lightIntensityScale;

    this.sunLight.position.copy(c.sunPos);
    this.sunLight.color.copy(c.sunColor);
    this.sunLight.intensity = c.sunIntensity * s;

    this.hemiLight.color.copy(c.hemiSky);
    this.hemiLight.groundColor.copy(c.hemiGround);
    this.hemiLight.intensity = c.hemiIntensity * s;

    this.ambientLight.color.copy(c.ambientColor);
    this.ambientLight.intensity = c.ambientIntensity * s;

    this.windowRectLight.color.copy(c.windowRectColor);
    this.windowRectLight.intensity = c.windowRectIntensity * s;

    this.lampLight.color.copy(c.lampColor);
    this.lampLight.intensity = c.lampIntensity * s;

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(c.bgColor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(c.fogColor);
    }

    this.renderer.toneMappingExposure = c.exposure * (0.85 + 0.15 * s);
  }

  public getNormalizedSunDir(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.current.sunPos).normalize();
  }

  public getEffectiveLightIntensity(): number {
    return this.lightIntensityScale;
  }

  public dispose(): void {
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.envWindowMat.dispose();
    this.envCeilingMat.dispose();
    this.envFloorMat.dispose();
    this.envLampMat.dispose();
  }
}

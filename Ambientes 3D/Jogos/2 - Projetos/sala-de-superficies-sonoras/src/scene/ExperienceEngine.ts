import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { SoundEngine } from '../audio/soundEngine';
import {
  CAMERA_PRESETS,
  LIGHTING_MOODS,
  MATERIAL_ORDER,
  MATERIAL_SPECS,
  STUDIO_BOUNDS,
} from '../config/materialsConfig';
import type {
  ActionState,
  AccessibilitySettings,
  CameraPresetId,
  ComparisonSlots,
  LightingMood,
  MaterialId,
  PerformanceStats,
  QualitySelection,
  SimulationParams,
  ToolId,
} from '../types/experience';
import {
  AcousticRingPool,
  createDustMotes,
  createVolumetricSunbeam,
  type DustMotesHandle,
  type VolumetricBeamHandle,
} from './effects';
import {
  buildMaterialStation,
  buildStudioRoom,
  buildToolActuator,
  buildWorkbenchAndComparisonMesa,
  type MaterialStationRig,
  type RoomAssets,
  type TextureBundle,
  type ToolActuatorRig,
  type WorkbenchAssets,
} from './model';
import { createContactShadowTexture, generateProceduralPBR } from './pbr';
import {
  AdaptiveResolutionController,
  detectQuality,
  resolveEffectiveQuality,
  type GpuDetectionResult,
  type QualityProfileSpec,
} from './quality';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _pointerNdc = new THREE.Vector2();

const FINAL_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.0 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uSaturation: { value: 1.04 },
    uContrast: { value: 1.05 },
    uVignette: { value: 0.24 },
    uGrain: { value: 0.018 },
    uChromatic: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uTime;
    varying vec2 vUv;

    vec3 acesFilmic(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
    }

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      vec3 hdr;
      if (uChromatic > 0.00001) {
        vec2 offset = dir * dist * uChromatic;
        hdr.r = texture2D(tDiffuse, vUv - offset).r;
        hdr.g = texture2D(tDiffuse, vUv).g;
        hdr.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        hdr = texture2D(tDiffuse, vUv).rgb;
      }

      vec3 col = acesFilmic(hdr * uExposure);
      col = (col + uLift) * uGain;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      col = clamp(col, 0.0, 1.0);

      col = linearToSRGB(col);

      float vig = 1.0 - dot(dir, dir) * uVignette * 1.45;
      col *= clamp(vig, 0.55, 1.0);
      float grain = (rand(vUv + fract(uTime * 0.13)) - 0.5) * uGrain;
      col = clamp(col + grain, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

class FilteredGTAOPass extends GTAOPass {
  private hiddenMeshes: THREE.Object3D[] = [];

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime?: number,
    maskActive?: boolean
  ): void {
    this.hiddenMeshes.length = 0;
    this.scene.traverse((obj) => {
      if (obj.userData?.noAO && obj.visible) {
        obj.visible = false;
        this.hiddenMeshes.push(obj);
      }
    });
    try {
      super.render(
        renderer,
        writeBuffer,
        readBuffer,
        deltaTime ?? 0,
        maskActive ?? false
      );
    } finally {
      for (let i = 0; i < this.hiddenMeshes.length; i++) {
        this.hiddenMeshes[i].visible = true;
      }
      this.hiddenMeshes.length = 0;
    }
  }
}

export interface EngineCallbacks {
  onLoadProgress: (progress: number, phrase: string) => void;
  onLoadError: (message: string) => void;
  onReady: (detected: GpuDetectionResult, profile: QualityProfileSpec) => void;
  onSelectMaterial: (id: MaterialId) => void;
  onInteractionResult: (event: {
    material: MaterialId;
    tool: ToolId;
    force: number;
    peakHz: number;
    targetLabel: string;
  }) => void;
  onFeedback: (message: string, tone: 'info' | 'warning') => void;
  onActionStateChange: (state: ActionState) => void;
  onStatsUpdate: (stats: PerformanceStats) => void;
  onContextLost: (lost: boolean) => void;
}

export class ExperienceEngine {
  private container: HTMLElement;
  private soundEngine: SoundEngine;
  private callbacks: EngineCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private raycaster = new THREE.Raycaster();

  private composer: EffectComposer | null = null;
  private gtaoPass: FilteredGTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;

  private gpuInfo: GpuDetectionResult;
  private qualitySelection: QualitySelection = 'auto';
  private activeProfile: QualityProfileSpec;
  private adaptiveRes = new AdaptiveResolutionController();

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fillLight!: THREE.DirectionalLight;
  private rectAreaLight: THREE.RectAreaLight | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private roomAssets!: RoomAssets;
  private workbenchAssets!: WorkbenchAssets;
  private textures!: TextureBundle;
  private stations = new Map<MaterialId, MaterialStationRig>();
  private slotARig: MaterialStationRig | null = null;
  private slotBRig: MaterialStationRig | null = null;
  private actuator!: ToolActuatorRig;
  private sunbeam!: VolumetricBeamHandle;
  private dustMotes!: DustMotesHandle;
  private ringPool = new AcousticRingPool(14);
  private interactiveColliders: THREE.Object3D[] = [];

  private selectedMaterial: MaterialId = 'madeira';
  private activeTool: ToolId = 'strike';
  private params: SimulationParams = {
    force: 0.72,
    tension: 1.0,
    damping: 0.45,
    roughness: 0.55,
    cooldownMs: 120,
  };
  private accessibility: AccessibilitySettings = {
    reducedMotion: false,
    reducedParticles: false,
  };
  private comparison: ComparisonSlots = { slotA: 'madeira', slotB: 'metal' };

  private currentMood: LightingMood = 'tarde';
  private targetMood: LightingMood = 'tarde';
  private moodTransitionT = 1.0;

  private camGoalPos = new THREE.Vector3();
  private camGoalTarget = new THREE.Vector3();
  private camTransitionActive = false;

  private actuatorTimer = 0;
  private actuatorDuration = 0.25;
  private actuatorTargetWorld = new THREE.Vector3();
  private actuatorMode: ToolId = 'strike';

  private lastTriggerTimes: Record<string, number> = {};
  private pointerState: {
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    scrapingTarget: {
      rig: MaterialStationRig;
      label: string;
    } | null;
    lastScrapeHitAt: number;
  } = {
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    scrapingTarget: null,
    lastScrapeHitAt: 0,
  };
  private hoveredCollider: THREE.Object3D | null = null;
  private lastHoverCheck = 0;

  private paused = false;
  private tabHidden = false;
  private initialized = false;
  private disposed = false;
  private contextLost = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private simAccumulator = 0;
  private elapsed = 0;
  private shadowNeedsUpdate = true;
  private lastStatsEmit = 0;
  private compareTimerId: number | null = null;

  constructor(
    container: HTMLElement,
    soundEngine: SoundEngine,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.soundEngine = soundEngine;
    this.callbacks = callbacks;
    this.gpuInfo = detectQuality();
    this.activeProfile = resolveEffectiveQuality(
      this.qualitySelection,
      this.gpuInfo
    );
  }

  async init(): Promise<void> {
    try {
      const yieldFrame = () =>
        new Promise<void>((resolve) => {
          if (document.hidden) {
            window.setTimeout(resolve, 16);
          } else {
            requestAnimationFrame(() => resolve());
          }
        });

      this.callbacks.onLoadProgress(12, 'Preparando a sala acústica…');
      await yieldFrame();
      if (this.disposed) return;

      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);

      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
      });
      this.renderer.setSize(width, height);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.shadowMap.enabled = !this.gpuInfo.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;

      const canvas = this.renderer.domElement;
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.touchAction = 'none';
      this.container.appendChild(canvas);

      this.scene = new THREE.Scene();
      const mood = LIGHTING_MOODS[this.currentMood];
      this.scene.background = new THREE.Color(mood.fogColor);
      this.scene.fog = new THREE.FogExp2(mood.fogColor, mood.fogDensity);

      this.camera = new THREE.PerspectiveCamera(44, width / height, 0.08, 45);
      const initialCam = CAMERA_PRESETS.geral;
      this.camera.position.set(...initialCam.position);

      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.target.set(...initialCam.target);
      this.controls.enableDamping = !this.gpuInfo.isSoftwareGl;
      this.controls.dampingFactor = 0.065;
      this.controls.minDistance = STUDIO_BOUNDS.minDistance;
      this.controls.maxDistance = STUDIO_BOUNDS.maxDistance;
      this.controls.minPolarAngle = STUDIO_BOUNDS.minPolarAngle;
      this.controls.maxPolarAngle = STUDIO_BOUNDS.maxPolarAngle;
      this.controls.minAzimuthAngle = STUDIO_BOUNDS.minAzimuthAngle;
      this.controls.maxAzimuthAngle = STUDIO_BOUNDS.maxAzimuthAngle;
      this.controls.enablePan = true;
      this.controls.panSpeed = 0.55;
      this.controls.addEventListener('start', () => {
        this.camTransitionActive = false;
      });
      this.controls.update();

      this.callbacks.onLoadProgress(
        34,
        'Esculpindo veios de madeira, bronze e basalto…'
      );
      await yieldFrame();
      if (this.disposed) return;

      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      const texSize = this.activeProfile.textureSize;
      const heroSize = this.activeProfile.heroTextureSize;

      this.textures = {
        walnut: generateProceduralPBR('madeira_nogueira', heroSize, maxAniso),
        oak: generateProceduralPBR('madeira_carvalho', texSize, maxAniso),
        bronze: generateProceduralPBR('metal_bronze', heroSize, maxAniso),
        basalt: generateProceduralPBR('pedra_basalto', heroSize, maxAniso),
        travertine: generateProceduralPBR('pedra_travertino', texSize, maxAniso),
        glass: generateProceduralPBR('vidro_jateado', texSize, maxAniso),
        linen: generateProceduralPBR('tecido_linho', heroSize, maxAniso),
        plaster: generateProceduralPBR('gesso_parede', texSize, maxAniso),
        contactShadow: createContactShadowTexture(128),
      };

      this.callbacks.onLoadProgress(
        62,
        'Montando estações e mesa de comparação…'
      );
      await yieldFrame();
      if (this.disposed) return;

      this.setupLights();

      this.roomAssets = buildStudioRoom(
        this.textures.oak,
        this.textures.plaster,
        this.textures.walnut
      );
      this.scene.add(this.roomAssets.group);

      this.workbenchAssets = buildWorkbenchAndComparisonMesa(
        this.textures.travertine,
        this.textures.oak,
        this.textures.contactShadow
      );
      this.scene.add(this.workbenchAssets.group);

      for (const id of MATERIAL_ORDER) {
        const rig = buildMaterialStation(id, this.textures, false);
        this.stations.set(id, rig);
        this.scene.add(rig.root);
      }

      this.rebuildComparisonSlots();

      this.actuator = buildToolActuator();
      this.scene.add(this.actuator.group);

      this.sunbeam = createVolumetricSunbeam();
      this.scene.add(this.sunbeam.mesh);

      this.dustMotes = createDustMotes(160);
      this.dustMotes.setDensityFactor(
        this.activeProfile.particleFactor,
        this.accessibility.reducedParticles || this.accessibility.reducedMotion
      );
      this.scene.add(this.dustMotes.points);

      this.scene.add(this.ringPool.group);

      this.rebuildColliderList();

      this.callbacks.onLoadProgress(
        84,
        'Calibrando reflexos, sombras e pós-processamento…'
      );
      await yieldFrame();
      if (this.disposed) return;

      this.rebuildEnvironmentPMREM(this.currentMood);
      this.applyMoodImmediate(this.currentMood);
      this.rebuildComposer();
      this.refreshShadows();

      if (!this.gpuInfo.isSoftwareGl) {
        try {
          await this.renderer.compileAsync(this.scene, this.camera);
        } catch {
          this.renderer.compile(this.scene, this.camera);
        }
      }

      this.bindEvents();
      this.initialized = true;
      this.callbacks.onLoadProgress(100, 'Sala pronta.');
      this.callbacks.onReady(this.gpuInfo, this.activeProfile);

      this.clock.start();
      this.scheduleNextFrame();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao inicializar WebGL neste dispositivo.';
      this.callbacks.onLoadError(msg);
    }
  }

  private setupLights(): void {
    const mood = LIGHTING_MOODS[this.currentMood];

    this.sunLight = new THREE.DirectionalLight(
      mood.sunColor,
      mood.sunIntensity
    );
    this.sunLight.position.set(...mood.sunPosition);
    this.sunLight.castShadow = !this.gpuInfo.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(
      this.activeProfile.shadowMapSize,
      this.activeProfile.shadowMapSize
    );
    this.sunLight.shadow.camera.left = -2.8;
    this.sunLight.shadow.camera.right = 2.8;
    this.sunLight.shadow.camera.top = 2.6;
    this.sunLight.shadow.camera.bottom = -2.4;
    this.sunLight.shadow.camera.near = 1.5;
    this.sunLight.shadow.camera.far = 16.0;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.radius = 2.6;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.target.position.set(0, 0.9, -0.35);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(
      mood.hemiSky,
      mood.hemiGround,
      mood.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(
      mood.fillColor,
      mood.fillIntensity
    );
    this.fillLight.position.set(3.2, 3.0, 2.8);
    this.scene.add(this.fillLight);

    this.syncRectAreaLight();
  }

  private syncRectAreaLight(): void {
    const wantRect =
      this.activeProfile.enableRectAreaLight && !this.gpuInfo.isSoftwareGl;
    if (wantRect && !this.rectAreaLight) {
      RectAreaLightUniformsLib.init();
      const rect = new THREE.RectAreaLight('#ffe6c4', 2.4, 2.2, 2.2);
      rect.position.set(-3.7, 2.42, -0.45);
      rect.lookAt(0, 0.95, -0.35);
      this.scene.add(rect);
      this.rectAreaLight = rect;
    } else if (!wantRect && this.rectAreaLight) {
      this.scene.remove(this.rectAreaLight);
      this.rectAreaLight.dispose();
      this.rectAreaLight = null;
    }
  }

  private rebuildEnvironmentPMREM(moodId: LightingMood): void {
    const mood = LIGHTING_MOODS[moodId];
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#191614');

    const winPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 4.5),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(mood.windowGlow).multiplyScalar(
          mood.windowGlowIntensity
        ),
        side: THREE.DoubleSide,
      })
    );
    winPanel.position.set(-5, 2.5, -0.5);
    winPanel.rotation.y = Math.PI / 2;
    envScene.add(winPanel);

    const bounceFill = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 5),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(mood.fillColor).multiplyScalar(0.55),
        side: THREE.DoubleSide,
      })
    );
    bounceFill.position.set(5, 2.5, 2);
    bounceFill.rotation.y = -Math.PI / 2;
    envScene.add(bounceFill);

    const ceilingBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(mood.hemiSky).multiplyScalar(0.38),
        side: THREE.DoubleSide,
      })
    );
    ceilingBounce.position.set(0, 5, 0);
    ceilingBounce.rotation.x = Math.PI / 2;
    envScene.add(ceilingBounce);

    const nextRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = nextRT.texture;
    this.envRT?.dispose();
    this.envRT = nextRT;

    envScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    pmrem.dispose();
  }

  private rebuildComposer(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.gtaoPass = null;
      this.bloomPass = null;
      this.finalPass = null;
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const dpr = this.adaptiveRes.computeTargetPixelRatio(
      width,
      height,
      this.activeProfile
    );
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);

    if (
      this.gpuInfo.isSoftwareGl ||
      this.activeProfile.tier === 'economico'
    ) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = LIGHTING_MOODS[this.targetMood].exposure;
      return;
    }

    this.renderer.toneMapping = THREE.NoToneMapping;

    const rtWidth = Math.max(1, Math.floor(width * dpr));
    const rtHeight = Math.max(1, Math.floor(height * dpr));
    const renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples: this.activeProfile.msaaSamples,
    });

    const composer = new EffectComposer(this.renderer, renderTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);

    if (this.activeProfile.enableGTAO) {
      const gtao = new FilteredGTAOPass(
        this.scene,
        this.camera,
        Math.max(1, Math.floor(width * 0.5)),
        Math.max(1, Math.floor(height * 0.5))
      );
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.updateGtaoMaterial({
        radius: 0.28,
        distanceExponent: 1.6,
        thickness: 0.9,
        scale: 1.0,
        samples: 12,
      });
      composer.addPass(gtao);
      this.gtaoPass = gtao;
    }

    if (this.activeProfile.enableBloom) {
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
        0.24,
        0.34,
        0.9
      );
      composer.addPass(bloom);
      this.bloomPass = bloom;
    }

    const finalPass = new ShaderPass(FINAL_GRADE_SHADER);
    finalPass.uniforms.uChromatic.value = this.activeProfile
      .enableChromaticAberration
      ? 0.0014
      : 0.0;
    composer.addPass(finalPass);
    this.finalPass = finalPass;

    this.composer = composer;
    this.syncFinalPassMood(LIGHTING_MOODS[this.targetMood]);
  }

  private syncFinalPassMood(spec: (typeof LIGHTING_MOODS)['tarde']): void {
    if (!this.finalPass) {
      this.renderer.toneMappingExposure = spec.exposure;
      return;
    }
    this.finalPass.uniforms.uExposure.value = spec.exposure;
    this.finalPass.uniforms.uLift.value.set(...spec.gradeLift);
    this.finalPass.uniforms.uGain.value.set(...spec.gradeGain);
    this.finalPass.uniforms.uSaturation.value = spec.gradeSaturation;
    this.finalPass.uniforms.uContrast.value = spec.gradeContrast;
  }

  private applyMoodImmediate(moodId: LightingMood): void {
    const spec = LIGHTING_MOODS[moodId];
    this.sunLight.color.set(spec.sunColor);
    this.sunLight.intensity = spec.sunIntensity;
    this.sunLight.position.set(...spec.sunPosition);
    this.hemiLight.color.set(spec.hemiSky);
    this.hemiLight.groundColor.set(spec.hemiGround);
    this.hemiLight.intensity = spec.hemiIntensity;
    this.fillLight.color.set(spec.fillColor);
    this.fillLight.intensity = spec.fillIntensity;
    (this.scene.background as THREE.Color).set(spec.fogColor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(spec.fogColor);
      this.scene.fog.density = spec.fogDensity;
    }
    this.roomAssets.windowGlowMat.color.set(spec.windowGlow);
    this.roomAssets.windowGlowMat.emissive.set(spec.windowGlow);
    this.roomAssets.windowGlowMat.emissiveIntensity = spec.windowGlowIntensity;
    this.roomAssets.lampLight.intensity = moodId === 'noite' ? 1.45 : 0.45;
    this.roomAssets.lampBulbMat.emissiveIntensity =
      moodId === 'noite' ? 2.4 : 1.3;
    if (this.rectAreaLight) {
      this.rectAreaLight.color.set(spec.windowGlow);
      this.rectAreaLight.intensity = spec.windowGlowIntensity * 1.1;
    }
    this.syncFinalPassMood(spec);
  }

  private rebuildComparisonSlots(): void {
    const disposeRig = (rig: MaterialStationRig | null) => {
      if (!rig) return;
      this.scene.remove(rig.root);
      rig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    };

    disposeRig(this.slotARig);
    disposeRig(this.slotBRig);

    this.slotARig = buildMaterialStation(
      this.comparison.slotA,
      this.textures,
      true
    );
    this.slotARig.root.position.copy(this.workbenchAssets.slotAnchorA);
    this.slotARig.collider.userData = {
      materialId: this.comparison.slotA,
      stationKind: 'slotA',
    };
    this.scene.add(this.slotARig.root);

    this.slotBRig = buildMaterialStation(
      this.comparison.slotB,
      this.textures,
      true
    );
    this.slotBRig.root.position.copy(this.workbenchAssets.slotAnchorB);
    this.slotBRig.collider.userData = {
      materialId: this.comparison.slotB,
      stationKind: 'slotB',
    };
    this.scene.add(this.slotBRig.root);

    this.rebuildColliderList();
    this.refreshShadows();
  }

  private rebuildColliderList(): void {
    this.interactiveColliders = [];
    this.stations.forEach((rig) => {
      this.interactiveColliders.push(rig.collider);
    });
    if (this.slotARig) this.interactiveColliders.push(this.slotARig.collider);
    if (this.slotBRig) this.interactiveColliders.push(this.slotBRig.collider);
  }

  refreshShadows(): void {
    this.shadowNeedsUpdate = true;
  }

  setSelectedMaterial(id: MaterialId): void {
    this.selectedMaterial = id;
  }

  setActiveTool(tool: ToolId): void {
    this.activeTool = tool;
    if (tool !== 'scrape') {
      this.soundEngine.stopScrape();
    }
  }

  setParams(params: SimulationParams): void {
    this.params = { ...params };
  }

  setAccessibility(acc: AccessibilitySettings): void {
    this.accessibility = { ...acc };
    if (!this.initialized || !this.dustMotes) return;
    this.dustMotes.setDensityFactor(
      this.activeProfile.particleFactor,
      acc.reducedParticles || acc.reducedMotion
    );
  }

  setComparisonSlots(slots: ComparisonSlots): void {
    if (
      slots.slotA === this.comparison.slotA &&
      slots.slotB === this.comparison.slotB
    ) {
      return;
    }
    this.comparison = { ...slots };
    if (!this.initialized) return;
    this.rebuildComparisonSlots();
  }

  setLightingMood(mood: LightingMood): void {
    if (!this.initialized) {
      this.currentMood = mood;
      this.targetMood = mood;
      this.moodTransitionT = 1.0;
      this.soundEngine.updateMood(mood);
      return;
    }
    if (mood === this.targetMood) return;
    this.targetMood = mood;
    this.moodTransitionT = 0.0;
    this.soundEngine.updateMood(mood);
  }

  setCameraPreset(preset: CameraPresetId): void {
    const spec = CAMERA_PRESETS[preset];
    this.camGoalPos.set(...spec.position);
    this.camGoalTarget.set(...spec.target);
    this.camTransitionActive = true;
  }

  focusOnMaterial(id: MaterialId): void {
    const spec = MATERIAL_SPECS[id];
    const [sx, sy, sz] = spec.stationPos;
    this.camGoalTarget.set(sx, sy + 0.05, sz);
    this.camGoalPos.set(sx * 0.72, sy + 0.62, sz + 0.92);
    this.camTransitionActive = true;
  }

  setQualitySelection(selection: QualitySelection): void {
    this.qualitySelection = selection;
    const next = resolveEffectiveQuality(selection, this.gpuInfo);
    const changed = next.tier !== this.activeProfile.tier;
    this.activeProfile = next;
    if (!this.initialized) return;
    if (changed) {
      this.adaptiveRes.reset();
      if (this.sunLight) {
        this.sunLight.shadow.mapSize.set(
          next.shadowMapSize,
          next.shadowMapSize
        );
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.syncRectAreaLight();
      if (this.dustMotes) {
        this.dustMotes.setDensityFactor(
          next.particleFactor,
          this.accessibility.reducedParticles || this.accessibility.reducedMotion
        );
      }
      this.rebuildComposer();
      this.refreshShadows();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.soundEngine.pause();
    } else {
      this.soundEngine.resume();
      this.clock.getDelta();
    }
  }

  triggerMaterialAction(
    materialId: MaterialId,
    tool: ToolId = this.activeTool,
    slotOverride?: 'station' | 'slotA' | 'slotB',
    worldHit?: THREE.Vector3
  ): boolean {
    if (tool === 'compare') {
      this.runCompareSequence();
      return true;
    }

    const nowMs = performance.now();
    const cooldownKey = `${materialId}:${tool}`;
    const lastMs = this.lastTriggerTimes[cooldownKey] ?? 0;
    if (nowMs - lastMs < this.params.cooldownMs) {
      this.callbacks.onFeedback(
        `Aguarde ${this.params.cooldownMs} ms entre disparos (cooldown ativo).`,
        'warning'
      );
      return false;
    }
    this.lastTriggerTimes[cooldownKey] = nowMs;

    const rig =
      slotOverride === 'slotA' && this.slotARig
        ? this.slotARig
        : slotOverride === 'slotB' && this.slotBRig
          ? this.slotBRig
          : this.stations.get(materialId);

    if (!rig) return false;

    const hitPoint = worldHit
      ? worldHit.clone()
      : rig.root.position.clone().add(_vec3A.set(0, 0.08, 0));

    this.applySurfaceStimulus(rig, hitPoint, tool, 1.0);

    const peakHz =
      tool === 'scrape'
        ? this.soundEngine.startOrUpdateScrape(
            materialId,
            0.78,
            this.params
          )
        : this.soundEngine.triggerInteraction(
            materialId,
            tool,
            this.params,
            1.0
          );

    if (tool === 'scrape') {
      window.setTimeout(() => {
        if (!this.pointerState.scrapingTarget) {
          this.soundEngine.stopScrape();
        }
      }, 260);
    }

    const targetLabel =
      slotOverride === 'slotA'
        ? 'Apoio A'
        : slotOverride === 'slotB'
          ? 'Apoio B'
          : 'Estação';

    this.callbacks.onActionStateChange('committed');
    this.callbacks.onInteractionResult({
      material: materialId,
      tool,
      force: this.params.force,
      peakHz,
      targetLabel,
    });
    return true;
  }

  runCompareSequence(): void {
    if (this.compareTimerId !== null) {
      window.clearTimeout(this.compareTimerId);
      this.compareTimerId = null;
    }
    if (!this.slotARig || !this.slotBRig) return;

    this.setCameraPreset('comparacao');
    this.triggerMaterialAction(this.comparison.slotA, 'strike', 'slotA');

    this.compareTimerId = window.setTimeout(() => {
      if (this.disposed) return;
      this.triggerMaterialAction(this.comparison.slotB, 'strike', 'slotB');
      this.compareTimerId = null;
    }, Math.max(420, this.params.cooldownMs + 280));
  }

  cancelOngoingAction(): void {
    this.pointerState.scrapingTarget = null;
    this.soundEngine.stopScrape();
    this.controls.enabled = true;
    if (this.compareTimerId !== null) {
      window.clearTimeout(this.compareTimerId);
      this.compareTimerId = null;
    }
    this.actuator.group.visible = false;
    this.callbacks.onActionStateChange('cancelled');
    this.callbacks.onFeedback('Ação atual cancelada.', 'info');
  }

  private applySurfaceStimulus(
    rig: MaterialStationRig,
    worldHit: THREE.Vector3,
    tool: ToolId,
    velocityScale: number
  ): void {
    const spec = MATERIAL_SPECS[rig.id];
    const localHit = rig.surfaceMesh.worldToLocal(worldHit.clone());
    rig.uniforms.uHitPoint.value.copy(localHit);

    const energy = Math.min(1.3, this.params.force * velocityScale);

    if (tool === 'scrape') {
      rig.scrapeHeat = Math.min(1.0, rig.scrapeHeat + 0.48 * energy);
      rig.springVel -= 0.18 * energy;
      rig.rippleAge = Math.min(rig.rippleAge, 0.12);
      rig.rippleAmp = Math.max(rig.rippleAmp, energy * 0.42);
    } else if (tool === 'touch') {
      rig.springVel -= 0.42 * energy;
      rig.rippleAge = 0.0;
      rig.rippleAmp = energy * 0.55;
      if (!this.accessibility.reducedParticles) {
        this.ringPool.spawn(
          worldHit,
          spec.accentHex,
          energy * 0.55,
          this.params.damping
        );
      }
    } else {
      rig.springVel -= 1.35 * energy;
      rig.rippleAge = 0.0;
      rig.rippleAmp = energy;
      if (!this.accessibility.reducedParticles) {
        this.ringPool.spawn(
          worldHit,
          spec.accentHex,
          energy,
          this.params.damping
        );
      }
    }

    if (!this.accessibility.reducedMotion) {
      this.actuatorMode = tool;
      this.actuatorTargetWorld.copy(worldHit);
      this.actuatorTimer = 0;
      this.actuatorDuration = tool === 'scrape' ? 0.14 : 0.28;
      this.actuator.group.visible = true;
      this.actuator.malletHead.visible = tool === 'strike' || tool === 'compare';
      this.actuator.scraperTip.visible = tool === 'scrape';
      this.actuator.probeTip.visible = tool === 'touch';
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.paused || this.contextLost) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    this.soundEngine.ensureInitialized();
    const hit = this.raycastInteractive(e.clientX, e.clientY);

    this.pointerState.active = true;
    this.pointerState.pointerId = e.pointerId;
    this.pointerState.startX = e.clientX;
    this.pointerState.startY = e.clientY;
    this.pointerState.lastX = e.clientX;
    this.pointerState.lastY = e.clientY;
    this.pointerState.moved = false;
    this.pointerState.scrapingTarget = null;

    if (hit) {
      const { materialId, stationKind } = hit.object.userData as {
        materialId: MaterialId;
        stationKind: 'station' | 'slotA' | 'slotB';
      };

      const rig =
        stationKind === 'slotA'
          ? this.slotARig
          : stationKind === 'slotB'
            ? this.slotBRig
            : this.stations.get(materialId);

      if (rig && this.activeTool === 'scrape') {
        this.controls.enabled = false;
        this.pointerState.scrapingTarget = {
          rig,
          label:
            stationKind === 'slotA'
              ? 'Apoio A'
              : stationKind === 'slotB'
                ? 'Apoio B'
                : 'Estação',
        };
        this.callbacks.onActionStateChange('manipulating');
        this.selectedMaterial = materialId;
        this.callbacks.onSelectMaterial(materialId);
        try {
          this.renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      } else if (rig) {
        this.callbacks.onActionStateChange('selected');
      }
    } else if (this.activeTool === 'scrape') {
      this.pointerState.scrapingTarget = null;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.paused || this.contextLost) return;

    if (this.pointerState.active) {
      const dx = e.clientX - this.pointerState.lastX;
      const dy = e.clientY - this.pointerState.lastY;
      const totalDist = Math.hypot(
        e.clientX - this.pointerState.startX,
        e.clientY - this.pointerState.startY
      );
      if (totalDist > 6) {
        this.pointerState.moved = true;
      }

      if (this.pointerState.scrapingTarget) {
        const hit = this.raycastInteractive(e.clientX, e.clientY);
        const speedPx = Math.hypot(dx, dy);
        const speedNorm = THREE.MathUtils.clamp(speedPx / 26, 0.12, 1.0);
        const targetRig = this.pointerState.scrapingTarget.rig;

        if (hit && hit.object === targetRig.collider) {
          this.applySurfaceStimulus(targetRig, hit.point, 'scrape', speedNorm);
          const peakHz = this.soundEngine.startOrUpdateScrape(
            targetRig.id,
            speedNorm,
            this.params
          );
          const now = performance.now();
          if (now - this.pointerState.lastScrapeHitAt > 360) {
            this.pointerState.lastScrapeHitAt = now;
            this.callbacks.onInteractionResult({
              material: targetRig.id,
              tool: 'scrape',
              force: Number((this.params.force * speedNorm).toFixed(2)),
              peakHz,
              targetLabel: this.pointerState.scrapingTarget.label,
            });
          }
        }
      }

      this.pointerState.lastX = e.clientX;
      this.pointerState.lastY = e.clientY;
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    const hit = this.raycastInteractive(e.clientX, e.clientY);
    this.hoveredCollider = hit ? hit.object : null;
    this.renderer.domElement.style.cursor = hit
      ? this.activeTool === 'scrape'
        ? 'ew-resize'
        : 'pointer'
      : 'grab';
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.pointerState.active) return;
    const wasMoved = this.pointerState.moved;
    const wasScraping = this.pointerState.scrapingTarget;

    this.pointerState.active = false;
    this.pointerState.scrapingTarget = null;
    this.controls.enabled = true;

    try {
      if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (wasScraping) {
      this.soundEngine.stopScrape();
      this.callbacks.onActionStateChange('committed');
      return;
    }

    if (!wasMoved) {
      const hit = this.raycastInteractive(e.clientX, e.clientY);
      if (hit) {
        const { materialId, stationKind } = hit.object.userData as {
          materialId: MaterialId;
          stationKind: 'station' | 'slotA' | 'slotB';
        };
        this.selectedMaterial = materialId;
        this.callbacks.onSelectMaterial(materialId);
        this.triggerMaterialAction(
          materialId,
          this.activeTool,
          stationKind,
          hit.point
        );
      } else {
        this.callbacks.onActionStateChange('idle');
      }
    }
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.pointerState.active = false;
    this.pointerState.scrapingTarget = null;
    this.soundEngine.stopScrape();
    this.controls.enabled = true;
    try {
      if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    this.callbacks.onActionStateChange('cancelled');
  };

  private raycastInteractive(
    clientX: number,
    clientY: number
  ): THREE.Intersection | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.layers.set(1);
    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.interactiveColliders,
      false
    );
    return hits.length > 0 ? hits[0] : null;
  }

  private onResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const dpr = this.adaptiveRes.computeTargetPixelRatio(
      width,
      height,
      this.activeProfile
    );
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.dustMotes.material.uniforms.uPixelRatio.value = dpr;

    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
      if (this.bloomPass) {
        this.bloomPass.resolution.set(
          Math.floor(width * 0.5),
          Math.floor(height * 0.5)
        );
      }
    }
  };

  private onVisibilityChange = () => {
    this.tabHidden = document.hidden;
    if (this.tabHidden) {
      this.soundEngine.pause();
    } else if (!this.paused) {
      this.soundEngine.resume();
      this.clock.getDelta();
      this.scheduleNextFrame();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.rebuildEnvironmentPMREM(this.targetMood);
    this.rebuildComposer();
    this.refreshShadows();
    this.callbacks.onContextLost(false);
    this.scheduleNextFrame();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.tabHidden) return;
    if (this.gpuInfo.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed || this.tabHidden) return;
        const status = sync
          ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
          : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 70);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(): void {
    if (this.disposed || this.tabHidden) return;
    if (this.contextLost) return;

    const frameStart = performance.now();
    const rawDt = Math.min(0.05, this.clock.getDelta());

    if (!this.paused) {
      this.elapsed += rawDt;

      const FIXED_DT = 1 / 120;
      this.simAccumulator = Math.min(0.08, this.simAccumulator + rawDt);
      let substeps = 0;
      while (this.simAccumulator >= FIXED_DT && substeps < 6) {
        this.stepSimulation(FIXED_DT);
        this.simAccumulator -= FIXED_DT;
        substeps++;
      }

      this.updateMoodTransition(rawDt);
      this.updateCamera(rawDt);
      this.ringPool.update(rawDt);

      const moodNow = LIGHTING_MOODS[this.targetMood];
      _colorA.set(moodNow.sunColor);
      this.sunbeam.update(
        this.elapsed,
        this.camera.position,
        moodNow.shaftOpacity *
          (this.accessibility.reducedParticles ? 0.4 : 1.0),
        _colorA
      );
      this.dustMotes.update(
        this.elapsed,
        _colorA,
        moodNow.id === 'noite' ? 0.28 : 0.5
      );
      if (this.finalPass) {
        this.finalPass.uniforms.uTime.value = this.elapsed;
      }
    }

    if (this.shadowNeedsUpdate && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowNeedsUpdate = false;
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    const frameTimeMs = performance.now() - frameStart;
    if (!this.paused && !this.gpuInfo.isSoftwareGl) {
      const scaleChanged = this.adaptiveRes.recordFrame(frameTimeMs);
      if (scaleChanged) {
        this.onResize();
      }
    }

    const nowMs = performance.now();
    if (nowMs - this.lastStatsEmit > 600) {
      this.lastStatsEmit = nowMs;
      const p95 = this.adaptiveRes.getP95FrameTime();
      this.callbacks.onStatsUpdate({
        fps: Math.round(1000 / Math.max(1, p95)),
        frameTimeMs: Number(frameTimeMs.toFixed(1)),
        p95FrameTimeMs: Number(p95.toFixed(1)),
        drawCalls: this.renderer.info.render.calls,
        resolutionScale: this.adaptiveRes.getScale(),
        effectiveTier: this.activeProfile.tier,
        isSoftwareGl: this.gpuInfo.isSoftwareGl,
      });
    }

    this.scheduleNextFrame();
  }

  private stepSimulation(dt: number): void {
    const updateRig = (rig: MaterialStationRig, isSelected: boolean) => {
      const stiffness = 240 * this.params.tension;
      const dampingCoeff = 14 + (1 - this.params.damping) * 14;
      const accel = -stiffness * rig.springPos - dampingCoeff * rig.springVel;
      rig.springVel += accel * dt;
      rig.springPos = THREE.MathUtils.clamp(
        rig.springPos + rig.springVel * dt,
        -0.028,
        0.022
      );
      rig.springGroup.position.y = this.accessibility.reducedMotion
        ? 0
        : rig.springPos;

      rig.rippleAge += dt;
      rig.rippleAmp = Math.max(0, rig.rippleAmp - dt * 0.65);
      rig.scrapeHeat = Math.max(0, rig.scrapeHeat - dt * 2.1);

      const isHovered = this.hoveredCollider === rig.collider ? 1.0 : 0.0;
      rig.hoverTarget = isHovered;
      rig.hoverVal = THREE.MathUtils.damp(rig.hoverVal, rig.hoverTarget, 12, dt);
      rig.selectedVal = THREE.MathUtils.damp(
        rig.selectedVal,
        isSelected ? 1.0 : 0.0,
        10,
        dt
      );

      rig.uniforms.uRippleAge.value = rig.rippleAge;
      rig.uniforms.uRippleAmp.value = rig.rippleAmp;
      rig.uniforms.uScrapeHeat.value = rig.scrapeHeat;
      rig.uniforms.uHover.value = rig.hoverVal;
      rig.uniforms.uSelected.value = rig.selectedVal;

      const ringMat = rig.selectionRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = Math.max(rig.selectedVal * 0.72, rig.hoverVal * 0.42);
    };

    this.stations.forEach((rig, id) => {
      updateRig(rig, id === this.selectedMaterial);
    });
    if (this.slotARig) {
      updateRig(this.slotARig, this.activeTool === 'compare');
    }
    if (this.slotBRig) {
      updateRig(this.slotBRig, this.activeTool === 'compare');
    }

    if (this.actuator.group.visible) {
      this.actuatorTimer += dt;
      const t = this.actuatorTimer / this.actuatorDuration;
      if (t >= 1) {
        this.actuator.group.visible = false;
      } else {
        const arc =
          this.actuatorMode === 'scrape'
            ? 0.014
            : Math.sin(t * Math.PI) * 0.08;
        const downOffset =
          this.actuatorMode === 'scrape'
            ? 0.015
            : (1 - Math.sin(t * Math.PI)) * 0.095;
        this.actuator.group.position.set(
          this.actuatorTargetWorld.x +
            (this.actuatorMode === 'scrape' ? Math.sin(t * Math.PI * 2) * 0.03 : 0),
          this.actuatorTargetWorld.y + downOffset,
          this.actuatorTargetWorld.z
        );
        this.actuator.group.rotation.z =
          this.actuatorMode === 'strike' ? -0.35 + arc * 2.5 : -0.18;
      }
    }
  }

  private updateMoodTransition(dt: number): void {
    if (this.moodTransitionT >= 1.0) return;

    this.moodTransitionT = Math.min(1.0, this.moodTransitionT + dt / 3.5);
    const alpha =
      this.moodTransitionT *
      this.moodTransitionT *
      (3 - 2 * this.moodTransitionT);

    const from = LIGHTING_MOODS[this.currentMood];
    const to = LIGHTING_MOODS[this.targetMood];

    _colorA.set(from.sunColor).lerp(_colorB.set(to.sunColor), alpha);
    this.sunLight.color.copy(_colorA);
    this.sunLight.intensity = THREE.MathUtils.lerp(
      from.sunIntensity,
      to.sunIntensity,
      alpha
    );
    _vec3A.set(...from.sunPosition).lerp(_vec3B.set(...to.sunPosition), alpha);
    this.sunLight.position.copy(_vec3A);

    this.hemiLight.color
      .set(from.hemiSky)
      .lerp(_colorB.set(to.hemiSky), alpha);
    this.hemiLight.groundColor
      .set(from.hemiGround)
      .lerp(_colorB.set(to.hemiGround), alpha);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      from.hemiIntensity,
      to.hemiIntensity,
      alpha
    );

    this.fillLight.color
      .set(from.fillColor)
      .lerp(_colorB.set(to.fillColor), alpha);
    this.fillLight.intensity = THREE.MathUtils.lerp(
      from.fillIntensity,
      to.fillIntensity,
      alpha
    );

    _colorA.set(from.fogColor).lerp(_colorB.set(to.fogColor), alpha);
    (this.scene.background as THREE.Color).copy(_colorA);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_colorA);
      this.scene.fog.density = THREE.MathUtils.lerp(
        from.fogDensity,
        to.fogDensity,
        alpha
      );
    }

    _colorA.set(from.windowGlow).lerp(_colorB.set(to.windowGlow), alpha);
    this.roomAssets.windowGlowMat.color.copy(_colorA);
    this.roomAssets.windowGlowMat.emissive.copy(_colorA);
    this.roomAssets.windowGlowMat.emissiveIntensity = THREE.MathUtils.lerp(
      from.windowGlowIntensity,
      to.windowGlowIntensity,
      alpha
    );

    if (this.finalPass) {
      this.finalPass.uniforms.uExposure.value = THREE.MathUtils.lerp(
        from.exposure,
        to.exposure,
        alpha
      );
      this.finalPass.uniforms.uSaturation.value = THREE.MathUtils.lerp(
        from.gradeSaturation,
        to.gradeSaturation,
        alpha
      );
      this.finalPass.uniforms.uContrast.value = THREE.MathUtils.lerp(
        from.gradeContrast,
        to.gradeContrast,
        alpha
      );
      this.finalPass.uniforms.uLift.value
        .set(...from.gradeLift)
        .lerp(_vec3B.set(...to.gradeLift), alpha);
      this.finalPass.uniforms.uGain.value
        .set(...from.gradeGain)
        .lerp(_vec3B.set(...to.gradeGain), alpha);
    } else {
      this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
        from.exposure,
        to.exposure,
        alpha
      );
    }

    if (this.moodTransitionT >= 1.0) {
      this.currentMood = this.targetMood;
      this.rebuildEnvironmentPMREM(this.currentMood);
      this.refreshShadows();
    }
  }

  private updateCamera(dt: number): void {
    if (this.camTransitionActive) {
      const lambda = this.accessibility.reducedMotion ? 24 : 7.5;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.camGoalPos.x,
        lambda,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.camGoalPos.y,
        lambda,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.camGoalPos.z,
        lambda,
        dt
      );

      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.camGoalTarget.x,
        lambda,
        dt
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.camGoalTarget.y,
        lambda,
        dt
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.camGoalTarget.z,
        lambda,
        dt
      );

      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.008 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.008
      ) {
        this.camTransitionActive = false;
      }
    }

    this.controls.update();

    this.camera.position.x = THREE.MathUtils.clamp(
      this.camera.position.x,
      -3.35,
      3.35
    );
    this.camera.position.y = THREE.MathUtils.clamp(
      this.camera.position.y,
      STUDIO_BOUNDS.minCameraY,
      STUDIO_BOUNDS.maxCameraY
    );
    this.camera.position.z = THREE.MathUtils.clamp(
      this.camera.position.z,
      -2.55,
      3.35
    );
    this.controls.target.x = THREE.MathUtils.clamp(
      this.controls.target.x,
      -1.9,
      1.9
    );
    this.controls.target.y = THREE.MathUtils.clamp(
      this.controls.target.y,
      0.85,
      1.6
    );
    this.controls.target.z = THREE.MathUtils.clamp(
      this.controls.target.z,
      -1.3,
      0.75
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.compareTimerId !== null) {
      clearTimeout(this.compareTimerId);
    }

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('webglcontextlost', this.onContextLost);
      dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.controls?.dispose();
    this.composer?.dispose();
    this.envRT?.dispose();
    this.ringPool.dispose();

    const disposeTexSet = (set: {
      map: THREE.Texture;
      normalMap: THREE.Texture;
      roughnessMap: THREE.Texture;
    }) => {
      set.map.dispose();
      set.normalMap.dispose();
      set.roughnessMap.dispose();
    };
    if (this.textures) {
      disposeTexSet(this.textures.walnut);
      disposeTexSet(this.textures.oak);
      disposeTexSet(this.textures.bronze);
      disposeTexSet(this.textures.basalt);
      disposeTexSet(this.textures.travertine);
      disposeTexSet(this.textures.glass);
      disposeTexSet(this.textures.linen);
      disposeTexSet(this.textures.plaster);
      this.textures.contactShadow.dispose();
    }

    this.scene?.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          if (!mat) return;
          if ((mat as THREE.ShaderMaterial).uniforms) {
            Object.values((mat as THREE.ShaderMaterial).uniforms).forEach(
              (u) => {
                if (u?.value && typeof (u.value as THREE.Texture).dispose === 'function') {
                  (u.value as THREE.Texture).dispose();
                }
              }
            );
          }
          mat.dispose();
        });
      }
    });

    this.rectAreaLight?.dispose();
    this.renderer?.dispose();
    if (dom && dom.parentNode) {
      dom.parentNode.removeChild(dom);
    }
  }
}

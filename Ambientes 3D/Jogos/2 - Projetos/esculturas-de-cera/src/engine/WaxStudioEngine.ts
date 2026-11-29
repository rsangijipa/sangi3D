import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  CAMERA_PRESETS,
  EXPERIENCE_ID,
  LIGHTING_PRESETS,
  MOLD_CATALOG,
  QUALITY_PROFILES,
  SCHEMA_VERSION,
  SIM_PARAMS,
} from '../config/waxConfig';
import type {
  AccessibilitySettings,
  ActionLifecycle,
  AudioSettings,
  FeedbackMessage,
  LightingPresetId,
  MoldId,
  QualitySetting,
  QualityTier,
  SculptBrushMode,
  SerializedWaxState,
  StationId,
  TelemetrySnapshot,
  ToolId,
  WaxSimulationSnapshot,
} from '../types/wax';
import { WaxAudioEngine } from './audio';
import { WorkshopEffects } from './effects';
import {
  buildSplitMoldPair,
  buildWorkshopKit,
  SculptableWaxController,
  type WorkshopSceneKit,
} from './model';
import {
  createBeeswaxTextures,
  createContactShadowTexture,
  createHammeredCopperTextures,
  createOakWoodTextures,
  createPlasterTextures,
  createSiliconeMoldTextures,
  disposePBRSet,
  type PBRTextureSet,
} from './pbr';
import {
  AdaptiveResolutionController,
  detectQuality,
  resolveQualityTier,
} from './quality';

class FilteredGTAOPass extends GTAOPass {
  _overrideVisibility(): void {
    const cache = (this as unknown as { _visibilityCache: THREE.Object3D[] })
      ._visibilityCache;
    this.scene.traverse((object: THREE.Object3D) => {
      const asAny = object as unknown as {
        isPoints?: boolean;
        isLine?: boolean;
        isLine2?: boolean;
      };
      if (
        object.visible &&
        (object.userData.noAO || asAny.isPoints || asAny.isLine || asAny.isLine2)
      ) {
        object.visible = false;
        cache.push(object);
      }
    });
  }
}

const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1.05 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGain: { value: new THREE.Vector3(1.03, 1.0, 0.96) },
    uSaturation: { value: 1.05 },
    uContrast: { value: 1.04 },
    uVignette: { value: 0.26 },
    uGrain: { value: 0.016 },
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

    vec3 ACESFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 hdr;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * uChromatic * dist;
        hdr.r = texture2D(tDiffuse, vUv - offset).r;
        hdr.g = texture2D(tDiffuse, vUv).g;
        hdr.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        hdr = texture2D(tDiffuse, vUv).rgb;
      }

      hdr *= uExposure;
      vec3 mapped = ACESFilm(hdr);

      mapped = mapped * uGain + uLift;
      mapped = clamp((mapped - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
      mapped = mix(vec3(luma), mapped, uSaturation);

      float vig = smoothstep(0.32, 0.96, dist);
      mapped *= (1.0 - vig * uVignette);
      float n = (rand(vUv * 400.0 + fract(uTime)) - 0.5) * uGrain;
      mapped = clamp(mapped + n, 0.0, 1.0);

      gl_FragColor = vec4(linearToSRGB(mapped), 1.0);
    }
  `,
};

interface UndoEntry {
  moldId: MoldId;
  moldClosed: boolean;
  moldVolumeMl: number;
  crucibleVolumeMl: number;
  sculptureTempC: number;
  displacements: Float32Array;
  vertexColors: Float32Array;
}

export interface EngineCallbacks {
  onSimUpdate: (snapshot: WaxSimulationSnapshot) => void;
  onTelemetryUpdate: (telemetry: TelemetrySnapshot) => void;
  onFeedback: (msg: FeedbackMessage) => void;
  onActionState: (state: ActionLifecycle) => void;
  onStationFocus: (station: StationId) => void;
  onPigmentPicked: (hex: string, name: string) => void;
  onContextLost: (lost: boolean) => void;
}

const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _hitLocal = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _targetColor = new THREE.Color();

export class WaxStudioEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly gpuInfo = detectQuality();
  private readonly adaptiveRes = new AdaptiveResolutionController();
  readonly audio = new WaxAudioEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;

  private composer: EffectComposer | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private gtaoPass: FilteredGTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalGradePass: ShaderPass | null = null;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private lampLight!: THREE.PointLight;
  private rectLight: THREE.RectAreaLight | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private kit!: WorkshopSceneKit;
  private waxController!: SculptableWaxController;
  private effects!: WorkshopEffects;
  private splitMold: ReturnType<typeof buildSplitMoldPair> | null = null;
  private brushCursorRing!: THREE.Mesh;

  private pbrSets: PBRTextureSet[] = [];
  private siliconePBR!: PBRTextureSet;
  private sharedBrassMat!: THREE.MeshStandardMaterial;
  private contactShadowTex!: THREE.CanvasTexture;

  private seed = 7901;
  private crucibleTempC = 26;
  private targetHeatC = 26;
  private crucibleVolumeMl: number = SIM_PARAMS.initialCrucibleVolumeMl;
  private crucibleColorHex = '#d99a3e';

  private moldId: MoldId = 'anfora';
  private moldClosed = true;
  private moldOpenProgress = 0;
  private moldVolumeMl = 0;
  private sculptureTempC = 24;
  private turntableAngleDeg = 0;
  private coolerActive = false;
  private coolerPower = 0.75;
  private isPouring = false;

  private activeTool: ToolId = 'derreter';
  private sculptBrushMode: SculptBrushMode = 'entalhar';
  private brushRadiusM = 0.032;
  private brushStrength = 0.72;
  private activeColorHex = '#d99a3e';
  private actionState: ActionLifecycle = 'idle';

  private isManipulatingStroke = false;
  private activeStrokeSnapshot: UndoEntry | null = null;
  private activePourSnapshot: UndoEntry | null = null;
  private undoStack: UndoEntry[] = [];
  private readonly maxUndo = 18;

  private currentStation: StationId = 'geral';
  private cameraTransitionActive = false;
  private titleShowcaseMode = true;
  private paused = false;
  private tabHidden = false;
  private contextLost = false;
  private disposed = false;

  private qualitySetting: QualitySetting = 'auto';
  private activeQuality: QualityTier;
  private lightingPreset: LightingPresetId = 'dourada';
  private accessibility: AccessibilitySettings = {
    reducedMotion: false,
    reducedParticles: false,
    noDragAssist: false,
  };

  private lightTransitionT = 1;
  private currentBgColor = new THREE.Color(LIGHTING_PRESETS.dourada.bgHex);
  private currentFogColor = new THREE.Color(LIGHTING_PRESETS.dourada.fogHex);
  private currentKeyColor = new THREE.Color(LIGHTING_PRESETS.dourada.keyColor);
  private currentHemiSky = new THREE.Color(LIGHTING_PRESETS.dourada.hemiSky);
  private currentHemiGround = new THREE.Color(LIGHTING_PRESETS.dourada.hemiGround);
  private currentLampColor = new THREE.Color(LIGHTING_PRESETS.dourada.lampColor);
  private currentGradeGain = new THREE.Vector3(...LIGHTING_PRESETS.dourada.gradeGain);
  private currentBeamOpacity = LIGHTING_PRESETS.dourada.beamOpacity;
  private envNeedsRegen = false;

  private rafOrTimerId = 0;
  private lastTimeMs = performance.now();
  private simAccumulator = 0;
  private elapsedSec = 0;
  private shadowDirty = true;
  private feedbackCounter = 1;
  private lastUiSyncMs = 0;
  private lastTelemetrySyncMs = 0;
  private lastHoverCheckMs = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private activePointerId: number | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.activeQuality = resolveQualityTier('auto', this.gpuInfo.detectedTier);

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.accessibility.reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
    }
  }

  async init(): Promise<void> {
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initLightCfg = LIGHTING_PRESETS[this.lightingPreset];
    this.scene.background = this.currentBgColor.clone();
    this.scene.fog = new THREE.FogExp2(
      initLightCfg.fogHex,
      initLightCfg.fogDensity,
    );

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.08, 28);
    const initialCam = CAMERA_PRESETS.geral;
    this.camera.position.set(...initialCam.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialCam.target);
    this.controls.enableDamping = !this.gpuInfo.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = initialCam.minDistance;
    this.controls.maxDistance = initialCam.maxDistance;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minAzimuthAngle = -Math.PI * 0.55;
    this.controls.maxAzimuthAngle = Math.PI * 0.55;
    this.controls.enablePan = false;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });

    this.setupLighting(initLightCfg);
    this.generateStudioEnvironment();
    this.buildSceneObjects();
    this.configureQualityPipeline(width, height);

    if (!this.gpuInfo.isSoftwareGl) {
      try {
        await this.renderer.compileAsync(this.scene, this.camera);
      } catch {
        this.renderer.compile(this.scene, this.camera);
      }
    }

    this.bindEvents();
    this.emitSimulationSnapshot(true);
    this.startLoop();
  }

  private setupLighting(cfg: typeof LIGHTING_PRESETS.dourada): void {
    this.hemiLight = new THREE.HemisphereLight(
      cfg.hemiSky,
      cfg.hemiGround,
      cfg.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(cfg.keyColor, cfg.keyIntensity);
    this.keyLight.position.set(...cfg.keyPos);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.018;
    this.keyLight.shadow.radius = 3.2;
    const d = 2.1;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 11;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.keyLight);

    this.lampLight = new THREE.PointLight(
      cfg.lampColor,
      cfg.lampIntensity,
      4.5,
      1.8,
    );
    this.lampLight.position.set(-0.55, 0.98, 0.55);
    this.lampLight.castShadow = false;
    this.scene.add(this.lampLight);

    if (!this.gpuInfo.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.rectLight = new THREE.RectAreaLight(0xffe7c7, 2.2, 1.4, 1.1);
      this.rectLight.position.set(-1.9, 1.05, -0.8);
      this.rectLight.lookAt(0, 0.2, 0.05);
      this.scene.add(this.rectLight);
    }
  }

  private generateStudioEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const prev = this.envRenderTarget;
    this.envRenderTarget = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity =
      this.lightingPreset === 'noturno' ? 0.55 : 0.85;
    room.dispose();
    pmrem.dispose();
    prev?.dispose();
  }

  private buildSceneObjects(): void {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const texSize = QUALITY_PROFILES[this.activeQuality].textureSize;

    const oak = createOakWoodTextures(texSize, maxAniso, false);
    const darkOak = createOakWoodTextures(texSize, maxAniso, true);
    const plaster = createPlasterTextures(texSize, maxAniso);
    const copper = createHammeredCopperTextures(texSize, maxAniso);
    const beeswax = createBeeswaxTextures(texSize, maxAniso);
    this.siliconePBR = createSiliconeMoldTextures(Math.min(512, texSize), maxAniso);
    this.contactShadowTex = createContactShadowTexture(128);

    this.pbrSets.push(oak, darkOak, plaster, copper, beeswax, this.siliconePBR);

    this.kit = buildWorkshopKit({
      oak,
      darkOak,
      plaster,
      copper,
      beeswax,
      contactShadow: this.contactShadowTex,
    });
    this.scene.add(this.kit.root);

    this.sharedBrassMat = new THREE.MeshStandardMaterial({
      color: 0xc9a35b,
      roughness: 0.32,
      metalness: 0.86,
    });

    this.waxController = new SculptableWaxController(beeswax);
    this.waxController.setMold(this.moldId, true);
    this.waxController.setFillFraction(0);
    this.kit.moldAnchor.add(this.waxController.mesh);

    this.rebuildSplitMold();

    this.brushCursorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffe0a8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        depthTest: false,
      }),
    );
    this.brushCursorRing.visible = false;
    this.brushCursorRing.userData.noAO = true;
    this.scene.add(this.brushCursorRing);

    this.effects = new WorkshopEffects();
    this.scene.add(this.effects.group);
  }

  private rebuildSplitMold(): void {
    if (this.splitMold) {
      this.kit.moldAnchor.remove(this.splitMold.group);
      this.splitMold.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      this.splitMold.moldMaterial.dispose();
    }
    this.splitMold = buildSplitMoldPair(
      this.moldId,
      this.siliconePBR,
      this.sharedBrassMat,
    );
    this.kit.moldAnchor.add(this.splitMold.group);
    this.updateMoldVisualSplit();
    this.refreshShadows();
  }

  private configureQualityPipeline(width: number, height: number): void {
    const profile = QUALITY_PROFILES[this.activeQuality];
    const effPr = this.adaptiveRes.computeEffectivePixelRatio(
      width,
      height,
      this.activeQuality,
      window.devicePixelRatio || 1,
    );

    this.renderer.setPixelRatio(effPr);
    this.renderer.setSize(width, height, false);

    const allowShadows = !this.gpuInfo.isSoftwareGl && profile.shadowsEnabled;
    this.renderer.shadowMap.enabled = allowShadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    if (allowShadows) {
      this.keyLight.shadow.mapSize.set(
        profile.shadowMapSize,
        profile.shadowMapSize,
      );
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.refreshShadows();
    }

    if (this.rectLight) {
      this.rectLight.visible = profile.useRectLight;
    }

    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.composer = null;
    this.composerTarget = null;
    this.gtaoPass = null;
    this.bloomPass = null;
    this.finalGradePass = null;

    if (this.gpuInfo.isSoftwareGl || !profile.useComposer) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure =
        LIGHTING_PRESETS[this.lightingPreset].exposure;
      return;
    }

    this.renderer.toneMapping = THREE.NoToneMapping;

    const rtW = Math.max(2, Math.floor(width * effPr));
    const rtH = Math.max(2, Math.floor(height * effPr));

    this.composerTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: profile.msaaSamples,
    });

    this.composer = new EffectComposer(this.renderer, this.composerTarget);
    this.composer.setPixelRatio(1);
    this.composer.setSize(rtW, rtH);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    if (profile.useAO) {
      const gtao = new FilteredGTAOPass(
        this.scene,
        this.camera,
        Math.max(2, Math.floor(width * 0.5)),
        Math.max(2, Math.floor(height * 0.5)),
      );
      gtao.blendIntensity = 0.55;
      this.composer.addPass(gtao);
      this.gtaoPass = gtao;
    }

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(rtW * 0.5), Math.floor(rtH * 0.5)),
      0.18,
      0.35,
      0.91,
    );
    this.composer.addPass(this.bloomPass);

    this.finalGradePass = new ShaderPass(FinalGradeShader);
    this.finalGradePass.uniforms.uChromatic.value =
      profile.useChromaticAberration ? 0.0012 : 0.0;
    this.finalGradePass.uniforms.uExposure.value =
      LIGHTING_PRESETS[this.lightingPreset].exposure;
    this.composer.addPass(this.finalGradePass);
  }

  refreshShadows(): void {
    this.shadowDirty = true;
  }

  getDetectedGpuInfo() {
    return this.gpuInfo;
  }

  setTitleShowcaseMode(active: boolean): void {
    this.titleShowcaseMode = active;
    if (!active) {
      this.focusStation('geral');
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.isPouring = false;
      this.cancelActiveStroke();
    }
  }

  setQualitySetting(setting: QualitySetting): void {
    this.qualitySetting = setting;
    const nextTier = resolveQualityTier(setting, this.gpuInfo.detectedTier);
    if (nextTier !== this.activeQuality) {
      this.activeQuality = nextTier;
      this.adaptiveRes.reset();
      const w = Math.max(320, this.container.clientWidth || window.innerWidth);
      const h = Math.max(240, this.container.clientHeight || window.innerHeight);
      this.configureQualityPipeline(w, h);
    }
  }

  setLightingPreset(preset: LightingPresetId): void {
    if (this.lightingPreset === preset) return;
    this.lightingPreset = preset;
    this.lightTransitionT = 0;
    this.envNeedsRegen = true;
  }

  setAudioSettings(next: AudioSettings): void {
    this.audio.applySettings(next);
  }

  setAccessibilitySettings(next: AccessibilitySettings): void {
    this.accessibility = { ...next };
  }

  setTool(tool: ToolId): void {
    this.cancelActiveStroke();
    this.activeTool = tool;
    this.brushCursorRing.visible = false;
    this.setActionState('selected');

    if (tool === 'derreter') {
      this.focusStation('bancada');
    } else if (tool === 'despejar') {
      this.focusStation('geral');
    } else if (tool === 'moldar' || tool === 'pintar') {
      this.focusStation('molde');
    }
  }

  setSculptBrush(mode: SculptBrushMode, radiusM?: number, strength?: number): void {
    this.sculptBrushMode = mode;
    if (radiusM !== undefined) this.brushRadiusM = radiusM;
    if (strength !== undefined) this.brushStrength = strength;
  }

  setActiveColor(hex: string, name?: string): void {
    this.activeColorHex = hex;
    if (this.crucibleTempC >= SIM_PARAMS.softenThresholdC) {
      this.crucibleColorHex = hex;
      this.kit.crucibleWaxMat.color.set(hex);
      this.kit.pourStreamMat.color.set(hex);
      this.emitFeedback(
        `Pigmento ${name ?? hex} misturado ao cadinho aquecido.`,
        'info',
      );
    } else {
      this.emitFeedback(
        `Cor ${name ?? hex} selecionada para pintura.`,
        'info',
      );
    }
  }

  setTargetHeat(tempC: number): void {
    this.targetHeatC = THREE.MathUtils.clamp(
      tempC,
      SIM_PARAMS.minTempC,
      SIM_PARAMS.maxTempC,
    );
    this.emitSimulationSnapshot(true);
  }

  setMoldId(id: MoldId): void {
    if (this.moldId === id) return;
    this.pushUndoSnapshot();
    this.moldId = id;
    this.moldVolumeMl = 0;
    this.moldClosed = true;
    this.waxController.setMold(id, true);
    this.waxController.setFillFraction(0);
    this.rebuildSplitMold();
    this.audio.playMoldClamp(false);
    this.emitFeedback(
      `Molde trocado para ${MOLD_CATALOG[id].name} (${MOLD_CATALOG[id].capacityMl} ml).`,
      'info',
    );
    this.emitSimulationSnapshot(true);
  }

  toggleMoldClosed(forceState?: boolean): void {
    const nextClosed = forceState !== undefined ? forceState : !this.moldClosed;
    if (nextClosed === this.moldClosed) return;

    if (
      !nextClosed &&
      this.moldVolumeMl > 2 &&
      this.sculptureTempC >= SIM_PARAMS.meltThresholdC
    ) {
      this.emitFeedback(
        'A cera ainda está líquida — resfrie abaixo de 52 °C antes de abrir o molde para preservar a forma.',
        'warning',
      );
      this.audio.playMoldBlocked();
      return;
    }

    this.moldClosed = nextClosed;
    this.audio.playMoldClamp(!nextClosed);
    this.refreshShadows();
    this.emitFeedback(
      nextClosed
        ? 'Molde fechado e travado para vazamento.'
        : 'Molde aberto — você já pode moldar e pintar a peça.',
      'success',
    );
    this.emitSimulationSnapshot(true);
  }

  setCoolerActive(active: boolean): void {
    this.coolerActive = active;
    if (active) {
      this.emitFeedback(
        'Resfriador virtual ligado — solidificando a cera.',
        'info',
      );
    }
    this.emitSimulationSnapshot(true);
  }

  setCoolerPower(power: number): void {
    this.coolerPower = THREE.MathUtils.clamp(power, 0.2, 1.0);
    this.emitSimulationSnapshot(true);
  }

  rotateTurntable(deltaDeg: number): void {
    this.turntableAngleDeg = (this.turntableAngleDeg + deltaDeg + 360) % 360;
    this.kit.turntableGroup.rotation.y = THREE.MathUtils.degToRad(
      this.turntableAngleDeg,
    );
    this.refreshShadows();
    this.emitSimulationSnapshot(true);
  }

  startPour(): boolean {
    if (this.crucibleTempC < SIM_PARAMS.meltThresholdC) {
      this.audio.playSolidTap();
      this.emitFeedback(
        `Cera sólida (${Math.round(this.crucibleTempC)} °C) não flui. Aqueça acima de ${SIM_PARAMS.meltThresholdC} °C.`,
        'warning',
      );
      return false;
    }

    const cap = MOLD_CATALOG[this.moldId].capacityMl;
    if (this.moldVolumeMl >= cap - 0.1) {
      this.audio.playMoldBlocked();
      this.emitFeedback(
        `Molde cheio (${cap} ml) — excesso bloqueado.`,
        'warning',
      );
      return false;
    }

    if (this.crucibleVolumeMl <= 0.5) {
      this.audio.playSolidTap();
      this.emitFeedback(
        'Cadinho vazio — reabasteça a cera no aquecedor.',
        'warning',
      );
      return false;
    }

    if (!this.moldClosed && this.moldVolumeMl < 2) {
      this.moldClosed = true;
      this.emitFeedback('Molde fechado automaticamente para receber a cera.', 'info');
    }

    this.activePourSnapshot = this.captureUndoEntry();
    this.isPouring = true;
    this.setActionState('manipulating');
    this.emitSimulationSnapshot(true);
    return true;
  }

  stopPour(commit = true): void {
    if (!this.isPouring) return;
    this.isPouring = false;
    if (commit && this.activePourSnapshot) {
      this.undoStack.push(this.activePourSnapshot);
      if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
      this.setActionState('committed');
    } else if (!commit && this.activePourSnapshot) {
      this.restoreUndoEntry(this.activePourSnapshot);
      this.setActionState('cancelled');
    }
    this.activePourSnapshot = null;
    this.refreshShadows();
    this.emitSimulationSnapshot(true);
  }

  pourDiscreteStep(amountMl = 25): void {
    if (!this.startPour()) return;
    const cap = MOLD_CATALOG[this.moldId].capacityMl;
    const room = Math.max(0, cap - this.moldVolumeMl);
    const actual = Math.min(amountMl, room, this.crucibleVolumeMl);

    if (actual <= 0.05) {
      this.stopPour(false);
      return;
    }

    const prevVol = this.moldVolumeMl;
    this.moldVolumeMl += actual;
    this.crucibleVolumeMl -= actual;

    const heatBlend = actual / Math.max(1, this.moldVolumeMl);
    this.sculptureTempC = THREE.MathUtils.lerp(
      prevVol > 1 ? this.sculptureTempC : this.crucibleTempC,
      this.crucibleTempC,
      heatBlend,
    );

    this.waxController.blendBaseColorOnPour(
      this.crucibleColorHex,
      prevVol < 1 ? 1.0 : heatBlend,
    );
    this.waxController.setFillFraction(this.moldVolumeMl / cap);
    this.stopPour(true);
    this.emitFeedback(
      `Despejado ${Math.round(actual)} ml (${Math.round(this.moldVolumeMl)}/${cap} ml).`,
      this.moldVolumeMl >= cap - 0.2 ? 'success' : 'info',
    );
  }

  refillCrucible(): void {
    this.crucibleVolumeMl = SIM_PARAMS.initialCrucibleVolumeMl;
    this.crucibleColorHex = this.activeColorHex;
    this.kit.crucibleWaxMat.color.set(this.crucibleColorHex);
    this.kit.pourStreamMat.color.set(this.crucibleColorHex);
    this.emitFeedback('Cadinho reabastecido com 160 ml de cera.', 'success');
    this.emitSimulationSnapshot(true);
  }

  applyAccessibleSculptStep(): void {
    if (this.moldVolumeMl < 5) {
      this.emitFeedback('Despeje cera no molde antes de moldar.', 'warning');
      return;
    }
    if (this.moldClosed) {
      this.emitFeedback('Abra o molde antes de moldar a superfície.', 'warning');
      return;
    }
    this.pushUndoSnapshot();
    const spec = MOLD_CATALOG[this.moldId];
    const angle = THREE.MathUtils.degToRad(-this.turntableAngleDeg);
    const localPoint = new THREE.Vector3(
      Math.cos(angle) * spec.baseRadiusM * 0.85,
      spec.heightM * this.waxController.getFillFraction() * 0.55,
      Math.sin(angle) * spec.baseRadiusM * 0.85,
    );
    const softness = this.computeSculptSoftness();
    this.waxController.applySculptAtWorldPoint(
      localPoint,
      this.sculptBrushMode,
      this.brushRadiusM * 1.25,
      this.brushStrength * 1.4,
      softness,
    );
    this.audio.playSculptStroke(false);
    this.refreshShadows();
    this.emitFeedback('Relevo aplicado na frente da escultura.', 'info');
    this.emitSimulationSnapshot(true);
  }

  applyAccessiblePaintStep(): void {
    if (this.moldVolumeMl < 5) {
      this.emitFeedback('Despeje cera no molde antes de pintar.', 'warning');
      return;
    }
    if (this.moldClosed) {
      this.emitFeedback('Abra o molde antes de pintar a superfície.', 'warning');
      return;
    }
    this.pushUndoSnapshot();
    const spec = MOLD_CATALOG[this.moldId];
    const angle = THREE.MathUtils.degToRad(-this.turntableAngleDeg);
    const localPoint = new THREE.Vector3(
      Math.cos(angle) * spec.baseRadiusM * 0.85,
      spec.heightM * this.waxController.getFillFraction() * 0.55,
      Math.sin(angle) * spec.baseRadiusM * 0.85,
    );
    this.waxController.applyPaintAtWorldPoint(
      localPoint,
      this.activeColorHex,
      this.brushRadiusM * 1.5,
      0.8,
    );
    this.audio.playSculptStroke(true);
    this.emitFeedback('Pigmento aplicado na face frontal.', 'info');
    this.emitSimulationSnapshot(true);
  }

  undo(): boolean {
    const entry = this.undoStack.pop();
    if (!entry) {
      this.emitFeedback('Nada para desfazer.', 'info');
      return false;
    }
    this.restoreUndoEntry(entry);
    this.audio.playMoldClamp(true);
    this.emitFeedback('Última alteração desfeita.', 'info');
    this.emitSimulationSnapshot(true);
    return true;
  }

  cancelActiveAction(): boolean {
    if (this.isPouring) {
      this.stopPour(false);
      this.emitFeedback('Vazamento cancelado — estado anterior restaurado.', 'info');
      return true;
    }
    if (this.isManipulatingStroke) {
      this.cancelActiveStroke();
      this.emitFeedback('Traço cancelado — forma preservada.', 'info');
      return true;
    }
    return false;
  }

  resetExperience(): void {
    this.cancelActiveAction();
    this.undoStack.length = 0;
    this.crucibleTempC = 26;
    this.targetHeatC = 26;
    this.crucibleVolumeMl = SIM_PARAMS.initialCrucibleVolumeMl;
    this.crucibleColorHex = '#d99a3e';
    this.activeColorHex = '#d99a3e';

    this.moldId = 'anfora';
    this.moldClosed = true;
    this.moldOpenProgress = 0;
    this.moldVolumeMl = 0;
    this.sculptureTempC = 24;
    this.turntableAngleDeg = 0;
    this.coolerActive = false;

    this.kit.turntableGroup.rotation.y = 0;
    this.kit.crucibleWaxMat.color.set('#d99a3e');
    this.kit.pourStreamMat.color.set('#d99a3e');
    this.waxController.setMold('anfora', true);
    this.waxController.setUniformColor('#d99a3e');
    this.waxController.setFillFraction(0);
    this.rebuildSplitMold();
    this.focusStation('geral');
    this.emitFeedback('Bancada restaurada para o estado inicial.', 'info');
    this.emitSimulationSnapshot(true);
  }

  focusStation(station: StationId): void {
    this.currentStation = station;
    const preset = CAMERA_PRESETS[station];
    _camGoalPos.set(...preset.position);
    _camGoalTarget.set(...preset.target);
    this.controls.minDistance = preset.minDistance;
    this.controls.maxDistance = preset.maxDistance;
    this.cameraTransitionActive = true;
    this.callbacks.onStationFocus(station);
  }

  exportSerializedState(): SerializedWaxState {
    const snap = this.waxController.captureSnapshot();
    return {
      schemaVersion: SCHEMA_VERSION,
      experienceId: EXPERIENCE_ID,
      seed: this.seed,
      savedAt: new Date().toISOString(),
      parameters: {
        moldId: this.moldId,
        moldClosed: this.moldClosed,
        targetHeatC: this.targetHeatC,
        crucibleTempC: this.crucibleTempC,
        crucibleVolumeMl: this.crucibleVolumeMl,
        crucibleColorHex: this.crucibleColorHex,
        moldVolumeMl: this.moldVolumeMl,
        sculptureTempC: this.sculptureTempC,
        turntableAngleDeg: this.turntableAngleDeg,
        coolerActive: this.coolerActive,
        coolerPower: this.coolerPower,
        lightingPreset: this.lightingPreset,
      },
      sculpture: {
        radialDisplacements: Array.from(snap.displacements, (n) =>
          Number(n.toFixed(5)),
        ),
        vertexColors: Array.from(snap.vertexColors, (n) => Number(n.toFixed(4))),
      },
      settings: {
        quality: this.qualitySetting,
        audio: {
          muted: false,
          ambienceVolume: 0.45,
          effectsVolume: 0.65,
        },
        accessibility: { ...this.accessibility },
      },
    };
  }

  importSerializedState(data: SerializedWaxState): void {
    this.cancelActiveAction();
    this.undoStack.length = 0;

    const p = data.parameters;
    this.seed = data.seed;
    this.moldId = p.moldId;
    this.moldClosed = p.moldClosed;
    this.moldOpenProgress = p.moldClosed ? 0 : 1;
    this.targetHeatC = p.targetHeatC;
    this.crucibleTempC = p.crucibleTempC;
    this.crucibleVolumeMl = p.crucibleVolumeMl;
    this.crucibleColorHex = p.crucibleColorHex;
    this.moldVolumeMl = p.moldVolumeMl;
    this.sculptureTempC = p.sculptureTempC;
    this.turntableAngleDeg = p.turntableAngleDeg;
    this.coolerActive = p.coolerActive;
    this.coolerPower = p.coolerPower;

    this.kit.turntableGroup.rotation.y = THREE.MathUtils.degToRad(
      this.turntableAngleDeg,
    );
    this.kit.crucibleWaxMat.color.set(this.crucibleColorHex);
    this.kit.pourStreamMat.color.set(this.crucibleColorHex);

    this.waxController.setMold(this.moldId, true);
    const cap = MOLD_CATALOG[this.moldId].capacityMl;
    this.waxController.setFillFraction(this.moldVolumeMl / cap);
    this.waxController.restoreSnapshot({
      displacements: data.sculpture.radialDisplacements,
      vertexColors: data.sculpture.vertexColors,
    });
    this.rebuildSplitMold();
    this.setLightingPreset(p.lightingPreset);
    this.emitFeedback('Projeto de cera carregado com sucesso.', 'success');
    this.emitSimulationSnapshot(true);
  }

  private startLoop(): void {
    this.lastTimeMs = performance.now();
    const tick = () => {
      if (this.disposed || this.tabHidden || this.contextLost) {
        return;
      }

      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (!this.paused) {
        this.simAccumulator += dt;
        let substeps = 0;
        while (
          this.simAccumulator >= SIM_PARAMS.fixedStepSec &&
          substeps < 4
        ) {
          this.stepSimulation(SIM_PARAMS.fixedStepSec);
          this.simAccumulator -= SIM_PARAMS.fixedStepSec;
          substeps += 1;
        }
        this.elapsedSec += dt;
      }

      this.updateVisualsAndCamera(dt);

      const tRenderStart = performance.now();
      if (this.shadowDirty && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowDirty = false;
      }

      if (this.composer && !this.gpuInfo.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      const renderTimeMs = performance.now() - tRenderStart;
      this.updateTelemetry(renderTimeMs, rawDt * 1000);

      if (this.gpuInfo.isSoftwareGl) {
        this.scheduleAfterDraw(tick);
      } else {
        this.rafOrTimerId = requestAnimationFrame(tick);
      }
    };

    if (this.gpuInfo.isSoftwareGl) {
      this.scheduleAfterDraw(tick);
    } else {
      this.rafOrTimerId = requestAnimationFrame(tick);
    }
  }

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed || this.tabHidden || this.contextLost) return;
      if (!sync) {
        this.rafOrTimerId = window.setTimeout(cb, 80);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.rafOrTimerId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.rafOrTimerId = window.setTimeout(cb, 80);
      }
    };
    this.rafOrTimerId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    const tempDiff = this.targetHeatC - this.crucibleTempC;
    const rate =
      tempDiff > 0 ? SIM_PARAMS.heatRateCPerSec : SIM_PARAMS.ambientCoolRateCPerSec * 1.4;
    this.crucibleTempC +=
      Math.sign(tempDiff) * Math.min(Math.abs(tempDiff), rate * dt);

    if (this.isPouring) {
      const cap = MOLD_CATALOG[this.moldId].capacityMl;
      if (this.crucibleTempC < SIM_PARAMS.meltThresholdC) {
        this.stopPour(true);
        this.audio.playSolidTap();
        this.emitFeedback('Cera esfriou abaixo de 52 °C — fluxo interrompido.', 'warning');
      } else if (this.moldVolumeMl >= cap - 0.05) {
        this.moldVolumeMl = cap;
        this.stopPour(true);
        this.audio.playMoldBlocked();
        this.emitFeedback(`Molde cheio (${cap} ml) — excesso bloqueado.`, 'success');
      } else if (this.crucibleVolumeMl <= 0.1) {
        this.crucibleVolumeMl = 0;
        this.stopPour(true);
        this.emitFeedback('Cadinho vazio.', 'warning');
      } else {
        const prevVol = this.moldVolumeMl;
        const delta = Math.min(
          SIM_PARAMS.pourRateMlPerSec * dt,
          cap - this.moldVolumeMl,
          this.crucibleVolumeMl,
        );
        this.moldVolumeMl += delta;
        this.crucibleVolumeMl -= delta;

        const blend = delta / Math.max(1, this.moldVolumeMl);
        this.sculptureTempC = THREE.MathUtils.lerp(
          prevVol < 0.5 ? this.crucibleTempC : this.sculptureTempC,
          this.crucibleTempC,
          Math.min(1, blend * 1.5),
        );
        this.waxController.blendBaseColorOnPour(
          this.crucibleColorHex,
          prevVol < 0.5 ? 1.0 : Math.min(1, blend * 1.2),
        );
        this.waxController.setFillFraction(this.moldVolumeMl / cap);
      }
    }

    if (this.moldVolumeMl > 0.5) {
      const targetSculptTemp = this.coolerActive
        ? SIM_PARAMS.coolerTargetC
        : SIM_PARAMS.ambientTempC;
      const coolSpeed = this.coolerActive
        ? SIM_PARAMS.coolRateCPerSec * this.coolerPower
        : SIM_PARAMS.ambientCoolRateCPerSec;

      if (this.sculptureTempC > targetSculptTemp) {
        this.sculptureTempC = Math.max(
          targetSculptTemp,
          this.sculptureTempC - coolSpeed * dt,
        );
      } else if (!this.coolerActive && this.sculptureTempC < targetSculptTemp) {
        this.sculptureTempC = Math.min(
          targetSculptTemp,
          this.sculptureTempC + SIM_PARAMS.ambientCoolRateCPerSec * 0.5 * dt,
        );
      }

      if (this.sculptureTempC > 58 && !this.isManipulatingStroke) {
        this.waxController.applyHotSlump(dt);
      }
    }

    this.audio.updateContinuous({
      crucibleTempC: this.crucibleTempC,
      coolerActive: this.coolerActive,
      coolerPower: this.coolerPower,
      isPouring: this.isPouring,
      paused: this.paused || this.tabHidden,
    });
  }

  private updateVisualsAndCamera(dt: number): void {
    const volFrac = THREE.MathUtils.clamp(
      this.crucibleVolumeMl / SIM_PARAMS.maxCrucibleVolumeMl,
      0,
      1,
    );
    this.kit.crucibleWaxMesh.visible = volFrac > 0.01;
    this.kit.crucibleWaxMesh.scale.y = Math.max(0.05, volFrac * 1.05);
    this.kit.crucibleWaxMesh.position.y =
      0.02 + 0.08 * this.kit.crucibleWaxMesh.scale.y;

    const meltT = THREE.MathUtils.smoothstep(this.crucibleTempC, 40, 72);
    this.kit.crucibleWaxMat.roughness = THREE.MathUtils.lerp(0.74, 0.14, meltT);
    this.kit.crucibleWaxMat.clearcoat = THREE.MathUtils.lerp(0.04, 0.85, meltT);
    this.kit.crucibleWaxMat.emissiveIntensity = THREE.MathUtils.lerp(0, 0.18, meltT);

    const heatGlow = THREE.MathUtils.clamp((this.targetHeatC - 28) / 90, 0, 1);
    this.kit.burnerGlowMat.emissiveIntensity = 0.05 + heatGlow * 2.1;

    const targetTilt = this.isPouring ? -0.34 : 0;
    this.kit.crucibleGroup.rotation.z = THREE.MathUtils.damp(
      this.kit.crucibleGroup.rotation.z,
      targetTilt,
      8,
      dt,
    );
    this.kit.pourStreamMesh.visible = this.isPouring;
    if (this.isPouring) {
      const pulse = 1 + Math.sin(this.elapsedSec * 18) * 0.08;
      this.kit.pourStreamMesh.scale.set(1, pulse, pulse);
    }

    this.kit.coolerRingMat.emissiveIntensity = this.coolerActive
      ? 0.35 + this.coolerPower * 1.4
      : 0.06;

    const targetOpen = this.moldClosed ? 0 : 1;
    if (Math.abs(this.moldOpenProgress - targetOpen) > 0.002) {
      this.moldOpenProgress = THREE.MathUtils.damp(
        this.moldOpenProgress,
        targetOpen,
        7,
        dt,
      );
      this.updateMoldVisualSplit();
    }

    this.waxController.updateThermalVisuals(this.sculptureTempC);

    const cfg = LIGHTING_PRESETS[this.lightingPreset];
    if (this.lightTransitionT < 1) {
      this.lightTransitionT = Math.min(1, this.lightTransitionT + dt / 3.5);
      const k = 1 - Math.exp(-dt * 2.2);

      _targetColor.set(cfg.bgHex);
      this.currentBgColor.lerp(_targetColor, k);
      (this.scene.background as THREE.Color).copy(this.currentBgColor);

      _targetColor.set(cfg.fogHex);
      this.currentFogColor.lerp(_targetColor, k);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.currentFogColor);
        this.scene.fog.density = THREE.MathUtils.lerp(
          this.scene.fog.density,
          cfg.fogDensity,
          k,
        );
      }

      _targetColor.set(cfg.keyColor);
      this.currentKeyColor.lerp(_targetColor, k);
      this.keyLight.color.copy(this.currentKeyColor);
      this.keyLight.intensity = THREE.MathUtils.lerp(
        this.keyLight.intensity,
        cfg.keyIntensity,
        k,
      );

      _targetColor.set(cfg.hemiSky);
      this.currentHemiSky.lerp(_targetColor, k);
      this.hemiLight.color.copy(this.currentHemiSky);

      _targetColor.set(cfg.hemiGround);
      this.currentHemiGround.lerp(_targetColor, k);
      this.hemiLight.groundColor.copy(this.currentHemiGround);
      this.hemiLight.intensity = THREE.MathUtils.lerp(
        this.hemiLight.intensity,
        cfg.hemiIntensity,
        k,
      );

      _targetColor.set(cfg.lampColor);
      this.currentLampColor.lerp(_targetColor, k);
      this.lampLight.color.copy(this.currentLampColor);
      this.lampLight.intensity = THREE.MathUtils.lerp(
        this.lampLight.intensity,
        cfg.lampIntensity,
        k,
      );

      this.currentBeamOpacity = THREE.MathUtils.lerp(
        this.currentBeamOpacity,
        cfg.beamOpacity,
        k,
      );

      this.currentGradeGain.lerp(new THREE.Vector3(...cfg.gradeGain), k);

      if (this.finalGradePass) {
        this.finalGradePass.uniforms.uExposure.value = THREE.MathUtils.lerp(
          this.finalGradePass.uniforms.uExposure.value,
          cfg.exposure,
          k,
        );
        this.finalGradePass.uniforms.uGain.value.copy(this.currentGradeGain);
        this.finalGradePass.uniforms.uSaturation.value = THREE.MathUtils.lerp(
          this.finalGradePass.uniforms.uSaturation.value,
          cfg.gradeSaturation,
          k,
        );
        this.finalGradePass.uniforms.uContrast.value = THREE.MathUtils.lerp(
          this.finalGradePass.uniforms.uContrast.value,
          cfg.gradeContrast,
          k,
        );
      } else {
        this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
          this.renderer.toneMappingExposure,
          cfg.exposure,
          k,
        );
      }

      if (this.lightTransitionT >= 1 && this.envNeedsRegen) {
        this.envNeedsRegen = false;
        this.generateStudioEnvironment();
      }
    }

    if (this.finalGradePass) {
      this.finalGradePass.uniforms.uTime.value = this.elapsedSec;
    }

    const profileMult = QUALITY_PROFILES[this.activeQuality].particleMultiplier;
    const particleScale = this.accessibility.reducedParticles
      ? 0
      : profileMult;
    _tmpColor.set(cfg.keyColor);
    this.effects.update(this.elapsedSec, dt, {
      crucibleTempC: this.crucibleTempC,
      coolerActive: this.coolerActive,
      coolerPower: this.coolerPower,
      beamOpacity: this.currentBeamOpacity,
      beamColor: _tmpColor,
      particleScale,
      reducedMotion: this.accessibility.reducedMotion,
    });

    if (this.titleShowcaseMode && !this.accessibility.reducedMotion) {
      const panAngle = Math.sin(this.elapsedSec * 0.22) * 0.34;
      const dist = 2.28;
      this.camera.position.set(
        Math.sin(panAngle) * dist,
        1.16 + Math.sin(this.elapsedSec * 0.16) * 0.08,
        Math.cos(panAngle) * dist,
      );
      this.controls.target.set(0, 0.22, 0.05);
      this.controls.update();
    } else if (this.cameraTransitionActive) {
      const k = 1 - Math.exp(-dt * 6.5);
      this.camera.position.lerp(_camGoalPos, k);
      this.controls.target.lerp(_camGoalTarget, k);
      if (
        this.camera.position.distanceTo(_camGoalPos) < 0.008 &&
        this.controls.target.distanceTo(_camGoalTarget) < 0.008
      ) {
        this.camera.position.copy(_camGoalPos);
        this.controls.target.copy(_camGoalTarget);
        this.cameraTransitionActive = false;
      }
      this.controls.update();
    } else if (!this.gpuInfo.isSoftwareGl) {
      this.controls.update();
    }

    const now = performance.now();
    if (now - this.lastUiSyncMs > 100) {
      this.lastUiSyncMs = now;
      this.emitSimulationSnapshot(false);
    }
  }

  private updateMoldVisualSplit(): void {
    if (!this.splitMold) return;
    const p = this.moldOpenProgress;
    const slideX = p * 0.24;
    const slideZ = -p * 0.08;
    const yaw = p * 0.42;
    this.splitMold.leftHalf.position.set(-slideX, 0, slideZ);
    this.splitMold.leftHalf.rotation.y = yaw;
    this.splitMold.rightHalf.position.set(slideX, 0, slideZ);
    this.splitMold.rightHalf.rotation.y = -yaw;
    this.splitMold.moldMaterial.opacity = THREE.MathUtils.lerp(0.62, 0.48, p);
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private raycastLayer1() {
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    _raycaster.layers.set(1);
    return _raycaster.intersectObjects(this.scene.children, true);
  }

  private computeSculptSoftness(): number {
    if (this.sculptureTempC < SIM_PARAMS.softenThresholdC) return 0.9;
    if (this.sculptureTempC < SIM_PARAMS.meltThresholdC) return 1.25;
    return 1.5;
  }

  private applyToolAtPointer(clientX: number, clientY: number): boolean {
    this.updatePointerNdc(clientX, clientY);
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    _raycaster.layers.set(1);

    const hits = _raycaster.intersectObject(this.waxController.mesh, false);
    if (hits.length === 0) return false;

    const hit = hits[0];
    _hitLocal.copy(hit.point);
    this.waxController.mesh.worldToLocal(_hitLocal);

    if (this.activeTool === 'moldar') {
      const changed = this.waxController.applySculptAtWorldPoint(
        _hitLocal,
        this.sculptBrushMode,
        this.brushRadiusM,
        this.brushStrength,
        this.computeSculptSoftness(),
      );
      if (changed) {
        this.audio.playSculptStroke(false);
        this.refreshShadows();
      }
      return changed;
    }

    if (this.activeTool === 'pintar') {
      const changed = this.waxController.applyPaintAtWorldPoint(
        _hitLocal,
        this.activeColorHex,
        this.brushRadiusM * 1.15,
        0.55,
      );
      if (changed) {
        this.audio.playSculptStroke(true);
      }
      return changed;
    }

    return false;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.titleShowcaseMode || this.paused) return;
    this.audio.unlock();
    this.activePointerId = e.pointerId;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    if (
      (this.activeTool === 'moldar' || this.activeTool === 'pintar') &&
      e.button === 0
    ) {
      this.updatePointerNdc(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointerNdc, this.camera);
      _raycaster.layers.set(1);
      const hits = _raycaster.intersectObject(this.waxController.mesh, false);

      if (hits.length > 0) {
        if (this.moldVolumeMl < 5) {
          this.emitFeedback('Despeje cera no molde antes de editar a peça.', 'warning');
          return;
        }
        if (this.moldClosed) {
          this.emitFeedback('Abra o molde antes de moldar ou pintar a peça.', 'warning');
          this.audio.playMoldBlocked();
          return;
        }

        this.controls.enabled = false;
        this.isManipulatingStroke = true;
        this.activeStrokeSnapshot = this.captureUndoEntry();
        this.setActionState('manipulating');
        this.renderer.domElement.setPointerCapture?.(e.pointerId);
        this.applyToolAtPointer(e.clientX, e.clientY);
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.titleShowcaseMode || this.paused) return;

    if (this.isManipulatingStroke && e.pointerId === this.activePointerId) {
      this.applyToolAtPointer(e.clientX, e.clientY);
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheckMs < 45) return;
    this.lastHoverCheckMs = now;

    this.updatePointerNdc(e.clientX, e.clientY);
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    _raycaster.layers.set(1);

    if (
      (this.activeTool === 'moldar' || this.activeTool === 'pintar') &&
      !this.moldClosed &&
      this.moldVolumeMl >= 5
    ) {
      const hits = _raycaster.intersectObject(this.waxController.mesh, false);
      const hitFace = hits[0]?.face;
      if (hits.length > 0 && hitFace) {
        const hit = hits[0];
        this.brushCursorRing.visible = true;
        this.brushCursorRing.position.copy(hit.point);
        const worldNorm = hitFace.normal
          .clone()
          .transformDirection(this.waxController.mesh.matrixWorld);
        this.brushCursorRing.position.addScaledVector(worldNorm, 0.004);
        this.brushCursorRing.lookAt(
          this.brushCursorRing.position.clone().add(worldNorm),
        );
        this.brushCursorRing.scale.setScalar(this.brushRadiusM);
        this.renderer.domElement.style.cursor = 'crosshair';
        return;
      }
    }

    this.brushCursorRing.visible = false;
    const hits = this.raycastLayer1();
    const hitInteractable = hits.some(
      (h) => h.object.userData.pigmentHex || h.object.userData.station,
    );
    this.renderer.domElement.style.cursor = hitInteractable ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.isManipulatingStroke) {
      this.isManipulatingStroke = false;
      this.controls.enabled = true;
      this.renderer.domElement.releasePointerCapture?.(e.pointerId);
      if (this.activeStrokeSnapshot) {
        this.undoStack.push(this.activeStrokeSnapshot);
        if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
        this.activeStrokeSnapshot = null;
      }
      this.setActionState('committed');
      this.emitSimulationSnapshot(true);
      return;
    }

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) < 6 && !this.titleShowcaseMode && !this.paused) {
      this.updatePointerNdc(e.clientX, e.clientY);
      const hits = this.raycastLayer1();
      if (hits.length > 0) {
        const topObj = hits[0].object;
        if (topObj.userData.pigmentHex) {
          this.setActiveColor(
            topObj.userData.pigmentHex,
            topObj.userData.pigmentName,
          );
          this.callbacks.onPigmentPicked(
            topObj.userData.pigmentHex,
            topObj.userData.pigmentName,
          );
        } else if (topObj.userData.station) {
          this.focusStation(topObj.userData.station as StationId);
        }
      }
    }
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    this.cancelActiveStroke();
    this.controls.enabled = true;
    this.renderer.domElement.releasePointerCapture?.(e.pointerId);
  };

  private cancelActiveStroke(): void {
    if (!this.isManipulatingStroke) return;
    this.isManipulatingStroke = false;
    this.controls.enabled = true;
    if (this.activeStrokeSnapshot) {
      this.restoreUndoEntry(this.activeStrokeSnapshot);
      this.activeStrokeSnapshot = null;
    }
    this.setActionState('cancelled');
  }

  private captureUndoEntry(): UndoEntry {
    const snap = this.waxController.captureSnapshot();
    return {
      moldId: this.moldId,
      moldClosed: this.moldClosed,
      moldVolumeMl: this.moldVolumeMl,
      crucibleVolumeMl: this.crucibleVolumeMl,
      sculptureTempC: this.sculptureTempC,
      displacements: snap.displacements,
      vertexColors: snap.vertexColors,
    };
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push(this.captureUndoEntry());
    if (this.undoStack.length > this.maxUndo) {
      this.undoStack.shift();
    }
  }

  private restoreUndoEntry(entry: UndoEntry): void {
    if (entry.moldId !== this.moldId) {
      this.moldId = entry.moldId;
      this.waxController.setMold(entry.moldId, true);
      this.rebuildSplitMold();
    }
    this.moldClosed = entry.moldClosed;
    this.moldOpenProgress = entry.moldClosed ? 0 : 1;
    this.moldVolumeMl = entry.moldVolumeMl;
    this.crucibleVolumeMl = entry.crucibleVolumeMl;
    this.sculptureTempC = entry.sculptureTempC;
    const cap = MOLD_CATALOG[this.moldId].capacityMl;
    this.waxController.setFillFraction(this.moldVolumeMl / cap);
    this.waxController.restoreSnapshot({
      displacements: entry.displacements,
      vertexColors: entry.vertexColors,
    });
    this.updateMoldVisualSplit();
    this.refreshShadows();
  }

  private updateTelemetry(renderTimeMs: number, frameDeltaMs: number): void {
    const { scaleChanged, scale, p95Ms } = this.adaptiveRes.recordFrame(
      renderTimeMs,
      this.activeQuality,
    );

    if (scaleChanged && !this.gpuInfo.isSoftwareGl) {
      const w = Math.max(320, this.container.clientWidth || window.innerWidth);
      const h = Math.max(240, this.container.clientHeight || window.innerHeight);
      this.configureQualityPipeline(w, h);
    } else if (scaleChanged) {
      this.renderer.setPixelRatio(Math.max(0.65, scale));
    }

    const now = performance.now();
    if (now - this.lastTelemetrySyncMs > 600) {
      this.lastTelemetrySyncMs = now;
      this.callbacks.onTelemetryUpdate({
        fps: Math.round(1000 / Math.max(8, frameDeltaMs)),
        frameTimeMs: Number(renderTimeMs.toFixed(1)),
        p95FrameTimeMs: Number(p95Ms.toFixed(1)),
        drawCalls: this.renderer.info.render.calls,
        activeQuality: this.activeQuality,
        resolutionScale: scale,
        isSoftwareGl: this.gpuInfo.isSoftwareGl,
      });
    }
  }

  private emitSimulationSnapshot(force: boolean): void {
    if (!force && this.disposed) return;
    const cap = MOLD_CATALOG[this.moldId].capacityMl;
    const crucibleState =
      this.crucibleTempC >= SIM_PARAMS.meltThresholdC
        ? 'liquida'
        : this.crucibleTempC >= SIM_PARAMS.softenThresholdC
          ? 'amolecendo'
          : 'solida';
    const sculptureState =
      this.sculptureTempC >= SIM_PARAMS.meltThresholdC
        ? 'liquida'
        : this.sculptureTempC >= SIM_PARAMS.softenThresholdC
          ? 'amolecendo'
          : 'solida';

    this.callbacks.onSimUpdate({
      crucibleTempC: this.crucibleTempC,
      targetHeatC: this.targetHeatC,
      crucibleVolumeMl: this.crucibleVolumeMl,
      crucibleColorHex: this.crucibleColorHex,
      crucibleState,
      moldId: this.moldId,
      moldClosed: this.moldClosed,
      moldVolumeMl: this.moldVolumeMl,
      moldCapacityMl: cap,
      sculptureTempC: this.sculptureTempC,
      sculptureState,
      turntableAngleDeg: this.turntableAngleDeg,
      coolerActive: this.coolerActive,
      coolerPower: this.coolerPower,
      isPouring: this.isPouring,
      canUndo: this.undoStack.length > 0,
      undoCount: this.undoStack.length,
    });
  }

  private emitFeedback(
    text: string,
    tone: FeedbackMessage['tone'] = 'info',
  ): void {
    this.feedbackCounter += 1;
    this.callbacks.onFeedback({
      id: this.feedbackCounter,
      text,
      tone,
    });
  }

  private setActionState(state: ActionLifecycle): void {
    this.actionState = state;
    this.callbacks.onActionState(this.actionState);
  }

  private handleResize = (): void => {
    if (this.disposed || this.contextLost) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.configureQualityPipeline(width, height);
  };

  private handleVisibilityChange = (): void => {
    this.tabHidden = document.hidden;
    if (this.tabHidden) {
      this.isPouring = false;
      this.cancelActiveStroke();
      cancelAnimationFrame(this.rafOrTimerId);
      clearTimeout(this.rafOrTimerId);
    } else if (!this.disposed && !this.contextLost) {
      this.lastTimeMs = performance.now();
      this.startLoop();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.rafOrTimerId);
    clearTimeout(this.rafOrTimerId);
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onContextLost(false);
    this.handleResize();
    this.startLoop();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerCancel);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafOrTimerId);
    clearTimeout(this.rafOrTimerId);

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('pointerdown', this.handlePointerDown);
      dom.removeEventListener('pointermove', this.handlePointerMove);
      dom.removeEventListener('pointerup', this.handlePointerUp);
      dom.removeEventListener('pointercancel', this.handlePointerCancel);
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
      dom.remove();
    }
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.controls?.dispose();
    this.audio.dispose();
    this.waxController?.dispose();
    this.effects?.dispose();
    this.brushCursorRing?.geometry.dispose();
    (this.brushCursorRing?.material as THREE.Material)?.dispose();

    if (this.splitMold) {
      this.splitMold.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      this.splitMold.moldMaterial.dispose();
    }

    this.kit?.disposables.forEach((d) => d.dispose());
    this.sharedBrassMat?.dispose();
    this.pbrSets.forEach(disposePBRSet);
    this.contactShadowTex?.dispose();
    this.envRenderTarget?.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.renderer?.dispose();
  }
}

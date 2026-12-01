import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  CLOTHESPIN_COLORS,
  GARMENT_BLUEPRINTS,
  type CameraPreset,
  type EngineSnapshot,
  type GarmentState,
  type LightPreset,
  type PinAttachment,
  type QualityLevel,
  type QualitySetting,
  type SensorySettings,
  type ToolMode,
  type WindLevel,
} from '../types';
import { BackyardAudio } from './audio';
import { ClothGarment } from './cloth';
import {
  BackyardAmbientParticles,
  DynamicSkyDome,
  EvaporationParticleSystem,
  SunShaftEffect,
} from './effects';
import {
  createBackyardEnvironment,
  createClotheslinePost,
  createClothespinCaddy,
  createFoldedGarmentPile,
  createTaperedTube,
  createWickerBasket,
  type BackyardEnvironmentHandles,
} from './model';
import { PBRMaterialLibrary } from './pbr';
import {
  buildSceneDerivedEnvironment,
  PostProcessPipeline,
  type GradeParams,
} from './postprocess';
import {
  detectQuality,
  DynamicResolutionController,
  QUALITY_PROFILES,
} from './quality';
import { VoiceGuide } from './voice';

interface LightPresetConfig {
  sunPos: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientIntensity: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  skyGround: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  shaftColor: THREE.Color;
  shaftIntensity: number;
  dryMultiplier: number;
  grade: GradeParams;
}

const LIGHT_PRESETS: Record<LightPreset, LightPresetConfig> = {
  manha: {
    sunPos: new THREE.Vector3(10.5, 9.2, -7.2),
    sunColor: new THREE.Color('#fff1d6'),
    sunIntensity: 3.3,
    hemiSky: new THREE.Color('#9ed0f5'),
    hemiGround: new THREE.Color('#6f8555'),
    hemiIntensity: 0.42,
    ambientIntensity: 0.22,
    skyTop: new THREE.Color('#5ca0de'),
    skyHorizon: new THREE.Color('#f0e5d2'),
    skyGround: new THREE.Color('#869d67'),
    fogColor: new THREE.Color('#ebe2cf'),
    fogDensity: 0.015,
    shaftColor: new THREE.Color('#fff0c8'),
    shaftIntensity: 0.14,
    dryMultiplier: 0.92,
    grade: {
      exposure: 1.02,
      lift: new THREE.Vector3(0.006, 0.008, 0.012),
      gain: new THREE.Vector3(1.01, 1.0, 0.98),
      saturation: 1.06,
      contrast: 1.03,
    },
  },
  sol_pleno: {
    sunPos: new THREE.Vector3(6.8, 12.8, -5.2),
    sunColor: new THREE.Color('#fff6e3'),
    sunIntensity: 3.85,
    hemiSky: new THREE.Color('#8bc5f2'),
    hemiGround: new THREE.Color('#778c52'),
    hemiIntensity: 0.45,
    ambientIntensity: 0.24,
    skyTop: new THREE.Color('#3f89d4'),
    skyHorizon: new THREE.Color('#e6dfc9'),
    skyGround: new THREE.Color('#859f5d'),
    fogColor: new THREE.Color('#e4decb'),
    fogDensity: 0.012,
    shaftColor: new THREE.Color('#ffebc2'),
    shaftIntensity: 0.11,
    dryMultiplier: 1.35,
    grade: {
      exposure: 0.98,
      lift: new THREE.Vector3(0.005, 0.005, 0.003),
      gain: new THREE.Vector3(1.02, 1.0, 0.96),
      saturation: 1.08,
      contrast: 1.04,
    },
  },
  fim_de_tarde: {
    sunPos: new THREE.Vector3(12.2, 5.1, -6.8),
    sunColor: new THREE.Color('#ffbe78'),
    sunIntensity: 4.1,
    hemiSky: new THREE.Color('#f0a87e'),
    hemiGround: new THREE.Color('#5a533d'),
    hemiIntensity: 0.36,
    ambientIntensity: 0.2,
    skyTop: new THREE.Color('#47679e'),
    skyHorizon: new THREE.Color('#f2ba88'),
    skyGround: new THREE.Color('#736a4a'),
    fogColor: new THREE.Color('#e9bc92'),
    fogDensity: 0.017,
    shaftColor: new THREE.Color('#ffcb85'),
    shaftIntensity: 0.2,
    dryMultiplier: 0.85,
    grade: {
      exposure: 1.08,
      lift: new THREE.Vector3(0.014, 0.006, 0.0),
      gain: new THREE.Vector3(1.06, 0.99, 0.92),
      saturation: 1.12,
      contrast: 1.05,
    },
  },
};

const WIND_SPEEDS: Record<WindLevel, number> = {
  brisa: 0.42,
  vento_suave: 0.95,
  rajada: 1.75,
};

const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  geral: {
    pos: new THREE.Vector3(0.45, 2.38, 6.15),
    target: new THREE.Vector3(0.0, 1.35, 0.1),
  },
  varal: {
    pos: new THREE.Vector3(-0.2, 1.92, 4.15),
    target: new THREE.Vector3(0.0, 1.72, 0.15),
  },
  cestos: {
    pos: new THREE.Vector3(0.25, 1.75, 4.25),
    target: new THREE.Vector3(0.18, 0.48, 1.62),
  },
  detalhe: {
    pos: new THREE.Vector3(-1.35, 1.85, 2.85),
    target: new THREE.Vector3(-0.85, 1.72, 0.55),
  },
};

// Two parallel clotheslines: front (z = +0.62) and back (z = -0.62), x in [-2.65, +2.65]
const LINE_Z = [0.62, -0.62];
const LINE_X_HALF = 2.65;
const LINE_ANCHOR_Y = 2.42;
const LINE_SAG = 0.22;
const SLOT_XS = [-1.85, -0.62, 0.62, 1.85];

function sampleLinePoint(lineIdx: number, x: number, target = new THREE.Vector3()): THREE.Vector3 {
  const u = x / LINE_X_HALF; // -1..1
  const sag = (1 - u * u) * LINE_SAG;
  target.set(x, LINE_ANCHOR_Y - sag, LINE_Z[lineIdx]);
  return target;
}

function sampleLineSlope(x: number): number {
  const u = x / LINE_X_HALF;
  return (2 * u * LINE_SAG) / LINE_X_HALF;
}

interface LineSlotGuide {
  lineIndex: number;
  slotIndex: number;
  mesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  worldPos: THREE.Vector3;
}

interface UndoEntry {
  garments: GarmentState[];
  selectedGarmentId: string | null;
  statusMessage: string;
}

export interface EngineCallbacks {
  onSnapshot: (snap: EngineSnapshot) => void;
  onProgress?: (progress: number, phrase: string) => void;
}

export class BackyardEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly gpuInfo = detectQuality();
  private qualitySetting: QualitySetting = 'auto';
  private activeQuality: QualityLevel;
  private readonly resController = new DynamicResolutionController();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private pipeline!: PostProcessPipeline;
  private pbr!: PBRMaterialLibrary;
  private envHandles!: BackyardEnvironmentHandles;
  private skyDome!: DynamicSkyDome;
  private sunShafts!: SunShaftEffect;
  private evaporationFx!: EvaporationParticleSystem;
  private ambientFx!: BackyardAmbientParticles;
  private envMapTex: THREE.Texture | null = null;

  // Lights
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private ambientLight!: THREE.AmbientLight;
  private rectAreaLight: THREE.RectAreaLight | null = null;

  // Smooth lighting interpolation (~3.5s)
  private lightPreset: LightPreset = 'sol_pleno';
  private curLight: LightPresetConfig;
  private lightTransitionProgress = 1.0;
  private needsEnvRebuild = false;
  private shadowsDirty = true;

  // Wind & playful gust
  private windLevel: WindLevel = 'vento_suave';
  private gustBoost = 0;

  // Interactive 3D scene elements
  private wetBasketGroup!: THREE.Group;
  private cleanBasketGroup!: THREE.Group;
  private pinCaddyGroup!: THREE.Group;
  private wetPilesGroup = new THREE.Group();
  private cleanPilesGroup = new THREE.Group();
  private hoverRing!: THREE.Mesh;

  private clothes = new Map<string, ClothGarment>();
  private garmentStates = new Map<string, GarmentState>();
  private slotGuides: LineSlotGuide[] = [];
  private interactables: THREE.Object3D[] = [];

  // Tool & selection state
  private activeTool: ToolMode = 'pendurar';
  private selectedGarmentId: string | null = null;
  private selectedPinColorId: string = CLOTHESPIN_COLORS[0].id;
  private statusMessage = 'Toque em uma roupa no cesto ou escolha um espaço no varal.';
  private undoStack: UndoEntry[] = [];

  // Camera smooth transition state
  private cameraPreset: CameraPreset = 'geral';
  private camAnimActive = false;
  private camGoalPos = new THREE.Vector3();
  private camGoalTarget = new THREE.Vector3();

  // Audio, voice & sensory settings
  private sensory: SensorySettings;
  private readonly audio: BackyardAudio;
  private readonly voice = new VoiceGuide();

  // Lifecycle & loop state
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private tabHidden = false;
  private offscreen = false;
  private manualPaused = false;
  private contextLost = false;
  private disposed = false;
  private intersectionObs: IntersectionObserver | null = null;

  // Raycasting & pointer gesture disambiguation
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private pointerMoved = false;
  private lastHoverCheck = 0;
  private hoveredObject: THREE.Object3D | null = null;

  // Scratch vectors (zero GC in loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _c1 = new THREE.Color();
  private readonly _hangingList: ClothGarment[] = [];
  private snapshotThrottleTimer = 0;

  constructor(
    container: HTMLElement,
    initialSensory: SensorySettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.sensory = { ...initialSensory };
    this.activeQuality = this.gpuInfo.detectedQuality;
    this.audio = new BackyardAudio(initialSensory);
    this.voice.setEnabled(initialSensory.voiceGuidance);

    this.curLight = this.cloneLightConfig(LIGHT_PRESETS.sol_pleno);
  }

  private cloneLightConfig(src: LightPresetConfig): LightPresetConfig {
    return {
      sunPos: src.sunPos.clone(),
      sunColor: src.sunColor.clone(),
      sunIntensity: src.sunIntensity,
      hemiSky: src.hemiSky.clone(),
      hemiGround: src.hemiGround.clone(),
      hemiIntensity: src.hemiIntensity,
      ambientIntensity: src.ambientIntensity,
      skyTop: src.skyTop.clone(),
      skyHorizon: src.skyHorizon.clone(),
      skyGround: src.skyGround.clone(),
      fogColor: src.fogColor.clone(),
      fogDensity: src.fogDensity,
      shaftColor: src.shaftColor.clone(),
      shaftIntensity: src.shaftIntensity,
      dryMultiplier: src.dryMultiplier,
      grade: {
        exposure: src.grade.exposure,
        lift: src.grade.lift.clone(),
        gain: src.grade.gain.clone(),
        saturation: src.grade.saturation,
        contrast: src.grade.contrast,
      },
    };
  }

  /** Non-blocking next-frame yield that never hangs in background tabs */
  private nextFrame(): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      requestAnimationFrame(finish);
      window.setTimeout(finish, 40);
    });
  }

  async init(): Promise<void> {
    const progress = (p: number, msg: string) => this.callbacks.onProgress?.(p, msg);
    progress(12, 'Preparando o quintal ensolarado…');
    await this.nextFrame();
    if (this.disposed) return;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    // 1. WebGLRenderer without native antialias (EffectComposer HalfFloat MSAA handles it)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.gpuInfo.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // Three r187 standard filtered shadow map
    this.renderer.shadowMap.autoUpdate = false; // On-demand shadow refresh

    const pr = this.resController.computePixelRatio(
      width,
      height,
      this.activeQuality,
      this.gpuInfo.isSoftwareGl
    );
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    // Context loss & restoration guards
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);

    // 2. Scene, camera, OrbitControls
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.curLight.fogColor.getHex(), this.curLight.fogDensity);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.15, 110);
    this.camera.position.copy(CAMERA_PRESETS.geral.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.geral.target);
    this.controls.enableDamping = !this.gpuInfo.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.6;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 10.5;
    this.controls.maxPolarAngle = Math.PI * 0.47; // Prevent clipping beneath lawn
    this.controls.minPolarAngle = 0.25;
    this.controls.addEventListener('start', () => {
      this.camAnimActive = false;
    });
    this.controls.update();

    progress(30, 'Tecendo os materiais naturais e a grama…');
    await this.nextFrame();
    if (this.disposed) return;

    const profile = QUALITY_PROFILES[this.activeQuality];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.pbr = new PBRMaterialLibrary(maxAniso, Math.min(profile.maxTextureSize, 512));
    const contactTex = this.pbr.createContactShadowTexture();

    // 3. Sky Dome & Lighting Rig (strong directional sun vs gentle fill)
    this.skyDome = new DynamicSkyDome();
    this.scene.add(this.skyDome.mesh);

    this.setupLights();
    this.rebuildEnvironmentMap();

    // 4. Backyard Environment (cottage, fence, bench, orange tree with wind-swaying shadows, lawn)
    this.envHandles = createBackyardEnvironment(this.pbr, contactTex, profile.grassCount);
    this.scene.add(this.envHandles.root);

    progress(56, 'Estendendo as cordas do varal e os cestos…');
    await this.nextFrame();
    if (this.disposed) return;

    // 5. Clothesline T-posts, catenary ropes, wicker baskets, clothespin caddy
    this.setupClotheslinesAndBaskets(contactTex);

    // 6. Garments (real Verlet flexible cloth meshes)
    progress(76, 'Dobrando as roupas fresquinhas…');
    await this.nextFrame();
    if (this.disposed) return;

    this.setupGarments();

    // 7. Atmospheric & Evaporation GPU Effects
    this.sunShafts = new SunShaftEffect();
    this.scene.add(this.sunShafts.group);

    this.evaporationFx = new EvaporationParticleSystem(profile.particleFactor);
    this.scene.add(this.evaporationFx.dropletsPoints);
    this.scene.add(this.evaporationFx.vaporPoints);

    this.ambientFx = new BackyardAmbientParticles(profile.particleFactor);
    this.scene.add(this.ambientFx.dustPoints);
    this.scene.add(this.ambientFx.petalMesh);

    // Subtle hover highlight ring (noAO)
    const ringGeo = new THREE.RingGeometry(0.16, 0.22, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfff6dc,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.hoverRing = new THREE.Mesh(ringGeo, ringMat);
    this.hoverRing.visible = false;
    this.hoverRing.userData.noAO = true;
    this.hoverRing.renderOrder = 10;
    this.scene.add(this.hoverRing);

    // 8. Post-Processing Pipeline
    this.pipeline = new PostProcessPipeline(
      this.renderer,
      this.scene,
      this.camera,
      this.activeQuality,
      this.gpuInfo.isSoftwareGl
    );

    progress(92, 'Abrindo o sol no quintal…');
    this.applyCurrentLightToScene();
    this.refreshShadows();

    // Pre-compile shaders cleanly on GPU devices
    if (!this.gpuInfo.isSoftwareGl) {
      try {
        await this.renderer.compileAsync(this.scene, this.camera);
      } catch {
        this.renderer.compile(this.scene, this.camera);
      }
    }

    // Event listeners & visibility observers
    this.bindEvents();
    this.emitSnapshot();
    progress(100, 'Pronto para explorar!');

    this.lastTime = performance.now();
    this.startLoop();
  }

  private setupLights() {
    this.sunLight = new THREE.DirectionalLight(
      this.curLight.sunColor,
      this.curLight.sunIntensity
    );
    this.sunLight.position.copy(this.curLight.sunPos);
    this.sunLight.castShadow = !this.gpuInfo.isSoftwareGl;

    const shadowSize = QUALITY_PROFILES[this.activeQuality].shadowMapSize;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.left = -8.5;
    this.sunLight.shadow.camera.right = 8.5;
    this.sunLight.shadow.camera.top = 7.5;
    this.sunLight.shadow.camera.bottom = -6.5;
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 32;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(
      this.curLight.hemiSky,
      this.curLight.hemiGround,
      this.curLight.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xfff6ea, this.curLight.ambientIntensity);
    this.scene.add(this.ambientLight);

    // Single warm bounce RectAreaLight ONLY in Cinema quality on real GPUs
    if (QUALITY_PROFILES[this.activeQuality].enableRectAreaLight && !this.gpuInfo.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.rectAreaLight = new THREE.RectAreaLight(0xffe9c7, 0.75, 5.5, 2.4);
      this.rectAreaLight.position.set(-1.5, 2.2, 4.6);
      this.rectAreaLight.lookAt(0, 1.5, 0);
      this.scene.add(this.rectAreaLight);
    }
  }

  private rebuildEnvironmentMap() {
    const newEnv = buildSceneDerivedEnvironment(
      this.renderer,
      this.curLight.skyTop,
      this.curLight.skyHorizon,
      this.curLight.skyGround,
      this.curLight.sunColor,
      this.curLight.sunPos
    );
    this.scene.environment = newEnv;
    if (this.envMapTex) this.envMapTex.dispose();
    this.envMapTex = newEnv;
  }

  private setupClotheslinesAndBaskets(contactTex: THREE.Texture) {
    const postWoodMat = this.pbr.createWoodMaterial('#9a6f47', 1, 3, 21);
    const stoneMat = this.pbr.createStoneMaterial('#c7baa6', 1, 108);
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x3b3835,
      roughness: 0.45,
      metalness: 0.78,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc9a04e,
      roughness: 0.32,
      metalness: 0.85,
    });

    // Two composite rustic clothesline T-posts
    const postL = createClotheslinePost(postWoodMat, stoneMat, ironMat, brassMat, contactTex);
    postL.position.set(-LINE_X_HALF, 0, 0);
    const postR = createClotheslinePost(postWoodMat, stoneMat, ironMat, brassMat, contactTex);
    postR.position.set(LINE_X_HALF, 0, 0);
    this.scene.add(postL, postR);

    // Two catenary braided clotheslines (taperedTube along catenary points)
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0xdccbb0,
      roughness: 0.92,
      metalness: 0.0,
    });

    const guideGeo = new THREE.RingGeometry(0.12, 0.175, 24);
    const hitGeo = new THREE.BoxGeometry(0.95, 0.95, 0.42);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (let lineIdx = 0; lineIdx < 2; lineIdx++) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const x = THREE.MathUtils.lerp(-LINE_X_HALF, LINE_X_HALF, i / 16);
        pts.push(sampleLinePoint(lineIdx, x));
      }
      const ropeGeo = createTaperedTube(pts, 0.011, 0.011, 28, 7);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      rope.castShadow = true;
      this.scene.add(rope);

      // 4 interactive hanging slots per line
      for (let slotIdx = 0; slotIdx < SLOT_XS.length; slotIdx++) {
        const sx = SLOT_XS[slotIdx];
        const wp = sampleLinePoint(lineIdx, sx);

        const guideMat = new THREE.MeshBasicMaterial({
          color: 0xfff8e6,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const guideMesh = new THREE.Mesh(guideGeo, guideMat);
        guideMesh.position.set(wp.x, wp.y - 0.14, wp.z);
        guideMesh.userData.noAO = true;
        this.scene.add(guideMesh);

        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.set(wp.x, wp.y - 0.34, wp.z);
        hitMesh.userData = {
          interactiveKind: 'line_slot',
          lineIndex: lineIdx,
          slotIndex: slotIdx,
        };
        this.scene.add(hitMesh);
        this.interactables.push(hitMesh);

        this.slotGuides.push({
          lineIndex: lineIdx,
          slotIndex: slotIdx,
          mesh: guideMesh,
          hitMesh,
          worldPos: wp,
        });
      }
    }

    // Wet Laundry Basket (front-left, warm honey wicker + sky-blue linen liner)
    this.wetBasketGroup = createWickerBasket(this.pbr, contactTex, {
      wickerHex: '#c49662',
      linerHex: '#7da8c9',
      handleHex: '#8f623d',
      kind: 'wet',
    });
    this.wetBasketGroup.position.set(-0.82, 0, 1.72);
    this.wetBasketGroup.rotation.y = 0.25;
    this.wetBasketGroup.traverse((c) => {
      c.userData.interactiveKind = 'wet_basket';
    });
    this.scene.add(this.wetBasketGroup);
    this.interactables.push(this.wetBasketGroup);

    this.wetPilesGroup.position.copy(this.wetBasketGroup.position);
    this.scene.add(this.wetPilesGroup);

    // Clean Folded Laundry Basket (front-right, light golden wicker + warm cream liner)
    this.cleanBasketGroup = createWickerBasket(this.pbr, contactTex, {
      wickerHex: '#d4ab78',
      linerHex: '#f6eedc',
      handleHex: '#9d714a',
      kind: 'clean',
    });
    this.cleanBasketGroup.position.set(1.18, 0, 1.62);
    this.cleanBasketGroup.rotation.y = -0.32;
    this.cleanBasketGroup.traverse((c) => {
      c.userData.interactiveKind = 'clean_basket';
    });
    this.scene.add(this.cleanBasketGroup);
    this.interactables.push(this.cleanBasketGroup);

    this.cleanPilesGroup.position.copy(this.cleanBasketGroup.position);
    this.scene.add(this.cleanPilesGroup);

    // Clothespin Wooden Caddy between the baskets
    this.pinCaddyGroup = createClothespinCaddy(
      postWoodMat,
      contactTex,
      CLOTHESPIN_COLORS.map((c) => c.hex)
    );
    this.pinCaddyGroup.position.set(0.18, 0, 1.98);
    this.pinCaddyGroup.traverse((c) => {
      c.userData.interactiveKind = 'pin_caddy';
    });
    this.scene.add(this.pinCaddyGroup);
    this.interactables.push(this.pinCaddyGroup);
  }

  private setupGarments() {
    GARMENT_BLUEPRINTS.forEach((bp, idx) => {
      const cloth = new ClothGarment(bp, this.pbr, 100 + idx * 37);
      cloth.mesh.userData.interactiveKind = 'garment';
      cloth.mesh.userData.garmentId = bp.id;
      this.clothes.set(bp.id, cloth);
      this.scene.add(cloth.group);
      this.interactables.push(cloth.group);
    });

    this.applyInitialLayout();
  }

  private applyInitialLayout() {
    this.garmentStates.clear();
    this.undoStack.length = 0;

    GARMENT_BLUEPRINTS.forEach((bp, idx) => {
      // Start with 2 iconic damp pieces already swaying on the front line so the scene immediately feels alive!
      if (idx === 0) {
        this.garmentStates.set(bp.id, {
          id: bp.id,
          name: bp.name,
          kind: bp.kind,
          primaryColor: bp.primaryColor,
          secondaryColor: bp.secondaryColor,
          location: 'line',
          lineIndex: 0,
          slotIndex: 0,
          wetness: 0.92,
          pins: [
            { slot: 0, colorId: 'coral' },
            { slot: 1, colorId: 'sol' },
          ],
        });
      } else if (idx === 1) {
        this.garmentStates.set(bp.id, {
          id: bp.id,
          name: bp.name,
          kind: bp.kind,
          primaryColor: bp.primaryColor,
          secondaryColor: bp.secondaryColor,
          location: 'line',
          lineIndex: 0,
          slotIndex: 2,
          wetness: 0.78,
          pins: [{ slot: 0, colorId: 'ceu' }], // One pin attached — inviting the player to clip a second clothespin!
        });
      } else {
        this.garmentStates.set(bp.id, {
          id: bp.id,
          name: bp.name,
          kind: bp.kind,
          primaryColor: bp.primaryColor,
          secondaryColor: bp.secondaryColor,
          location: 'wet_basket',
          lineIndex: null,
          slotIndex: null,
          wetness: 1.0,
          pins: [],
        });
      }
    });

    // Pre-select the first wet garment in the basket for effortless hanging
    this.selectedGarmentId = GARMENT_BLUEPRINTS[2].id;
    this.activeTool = 'pendurar';
    this.statusMessage = 'Toalha Felpuda na mão! Toque em um ponto do varal para pendurar.';
    this.syncGarmentMeshes(true);
    this.refreshShadows();
  }

  private syncGarmentMeshes(resetPose = false) {
    // Clear basket piles and rebuild cleanly
    while (this.wetPilesGroup.children.length > 0) {
      this.wetPilesGroup.remove(this.wetPilesGroup.children[0]);
    }
    while (this.cleanPilesGroup.children.length > 0) {
      this.cleanPilesGroup.remove(this.cleanPilesGroup.children[0]);
    }

    let wetIdx = 0;
    let cleanIdx = 0;

    for (const state of this.garmentStates.values()) {
      const cloth = this.clothes.get(state.id);
      if (!cloth) continue;

      if (state.location === 'line' && state.lineIndex !== null && state.slotIndex !== null) {
        cloth.group.visible = true;
        const sx = SLOT_XS[state.slotIndex];
        const anchor = sampleLinePoint(state.lineIndex, sx);
        const slope = sampleLineSlope(sx);
        cloth.setAnchor(anchor, slope);
        cloth.setPins(state.pins);
        if (resetPose) {
          cloth.resetClothPose(state.wetness);
        } else {
          cloth.wetness = state.wetness;
        }
      } else {
        cloth.group.visible = false;

        if (state.location === 'wet_basket') {
          const mound = createFoldedGarmentPile(state.primaryColor, state.secondaryColor, false);
          const angle = wetIdx * 1.35;
          const r = wetIdx === 0 ? 0.04 : 0.14;
          mound.position.set(
            Math.cos(angle) * r,
            0.22 + wetIdx * 0.068,
            Math.sin(angle) * r
          );
          mound.rotation.y = angle;
          mound.traverse((c) => {
            c.userData.interactiveKind = 'wet_basket';
            c.userData.garmentId = state.id;
          });
          this.wetPilesGroup.add(mound);
          wetIdx++;
        } else if (state.location === 'clean_basket') {
          const fold = createFoldedGarmentPile(state.primaryColor, state.secondaryColor, true);
          fold.position.set(
            ((cleanIdx % 2) - 0.5) * 0.06,
            0.16 + cleanIdx * 0.095,
            (((cleanIdx + 1) % 2) - 0.5) * 0.05
          );
          fold.rotation.y = cleanIdx * 0.24 - 0.15;
          fold.traverse((c) => {
            c.userData.interactiveKind = 'clean_basket';
            c.userData.garmentId = state.id;
          });
          this.cleanPilesGroup.add(fold);
          cleanIdx++;
        }
      }
    }

    this.updateSlotGuideVisibility();
    this.refreshShadows();
  }

  private updateSlotGuideVisibility() {
    const showGuides =
      this.activeTool === 'pendurar' &&
      !this.sensory.contemplativeMode &&
      this.selectedGarmentId !== null &&
      this.garmentStates.get(this.selectedGarmentId)?.location === 'wet_basket';

    for (const sg of this.slotGuides) {
      const occupied = this.isSlotOccupied(sg.lineIndex, sg.slotIndex);
      sg.mesh.visible = showGuides && !occupied;
      sg.hitMesh.visible = !occupied;
    }
  }

  private isSlotOccupied(lineIndex: number, slotIndex: number): boolean {
    for (const s of this.garmentStates.values()) {
      if (s.location === 'line' && s.lineIndex === lineIndex && s.slotIndex === slotIndex) {
        return true;
      }
    }
    return false;
  }

  private findFirstFreeSlot(): { lineIndex: number; slotIndex: number } | null {
    for (let l = 0; l < 2; l++) {
      for (let s = 0; s < SLOT_XS.length; s++) {
        if (!this.isSlotOccupied(l, s)) return { lineIndex: l, slotIndex: s };
      }
    }
    return null;
  }

  private pushUndo() {
    const copy: GarmentState[] = Array.from(this.garmentStates.values()).map((g) => ({
      ...g,
      pins: g.pins.map((p) => ({ ...p })),
    }));
    this.undoStack.push({
      garments: copy,
      selectedGarmentId: this.selectedGarmentId,
      statusMessage: this.statusMessage,
    });
    if (this.undoStack.length > 30) {
      this.undoStack.shift();
    }
  }

  // ==================== PUBLIC USER ACTIONS ====================

  setTool(tool: ToolMode) {
    this.audio.unlock();
    this.audio.playSoftTap();
    this.activeTool = tool;
    if (tool === 'pendurar') {
      // Auto-pick a wet garment if none selected
      const cur = this.selectedGarmentId ? this.garmentStates.get(this.selectedGarmentId) : null;
      if (!cur || cur.location !== 'wet_basket') {
        const nextWet = Array.from(this.garmentStates.values()).find(
          (g) => g.location === 'wet_basket'
        );
        this.selectedGarmentId = nextWet ? nextWet.id : null;
      }
      this.statusMessage = this.selectedGarmentId
        ? `${this.garmentStates.get(this.selectedGarmentId)?.name}: toque em um ponto do varal para pendurar.`
        : 'Todas as roupas do cesto já foram penduradas!';
    } else if (tool === 'pregador') {
      this.statusMessage = 'Toque em uma roupa no varal para prender ou trocar o pregador colorido.';
    } else if (tool === 'recolher') {
      this.statusMessage = 'Toque em uma roupa seca no varal para dobrá-la no cesto limpo.';
    } else {
      this.statusMessage = 'Modo observar: toque nas roupas para sentir a brisa ou gire o quintal.';
    }
    this.updateSlotGuideVisibility();
    this.emitSnapshot();
  }

  selectGarment(garmentId: string) {
    this.audio.unlock();
    const g = this.garmentStates.get(garmentId);
    if (!g) return;
    this.audio.playSoftTap();
    this.selectedGarmentId = garmentId;
    if (g.location === 'wet_basket') {
      this.activeTool = 'pendurar';
      this.statusMessage = `${g.name} escolhida! Toque em um espaço no varal para pendurar.`;
      this.voice.speak(`${g.name}. Toque no varal para pendurar.`);
    } else if (g.location === 'line') {
      const cloth = this.clothes.get(garmentId);
      cloth?.applyImpulse(0.4, 0.2, 2.2);
      const pct = Math.round((1 - g.wetness) * 100);
      this.statusMessage =
        pct >= 96
          ? `${g.name} está sequinha! Você pode recolher para o cesto limpo.`
          : `${g.name} no varal (${pct}% seca).`;
    }
    this.updateSlotGuideVisibility();
    this.emitSnapshot();
  }

  selectPinColor(colorId: string) {
    this.audio.unlock();
    this.audio.playSoftTap();
    this.selectedPinColorId = colorId;
    this.activeTool = 'pregador';
    const opt = CLOTHESPIN_COLORS.find((c) => c.id === colorId);
    this.statusMessage = `Pregador ${opt?.name ?? ''} pronto! Toque em uma roupa no varal.`;
    this.updateSlotGuideVisibility();
    this.emitSnapshot();
  }

  hangGarmentAtSlot(garmentId: string, lineIndex: number, slotIndex: number) {
    this.audio.unlock();
    const g = this.garmentStates.get(garmentId);
    if (!g || g.location !== 'wet_basket') return;
    if (this.isSlotOccupied(lineIndex, slotIndex)) return;

    this.pushUndo();
    g.location = 'line';
    g.lineIndex = lineIndex;
    g.slotIndex = slotIndex;
    g.wetness = 1.0;
    // Clip one pin automatically so it hangs right away, leaving the second corner fun to pin!
    const bp = GARMENT_BLUEPRINTS.find((b) => b.id === garmentId);
    g.pins = [{ slot: 0, colorId: this.selectedPinColorId }];
    if (bp && bp.defaultPins === 1) {
      g.pins = [{ slot: 0, colorId: this.selectedPinColorId }];
    }

    this.syncGarmentMeshes(false);
    const cloth = this.clothes.get(garmentId);
    if (cloth) {
      cloth.resetClothPose(1.0);
      cloth.applyImpulse(0.3, -0.4, 2.8);
    }

    this.audio.playClothRustle(1.0);
    window.setTimeout(() => this.audio.playClothespinClick(true), 120);

    // Advance selection to next waiting wet garment
    const nextWet = Array.from(this.garmentStates.values()).find(
      (item) => item.location === 'wet_basket'
    );
    this.selectedGarmentId = nextWet ? nextWet.id : null;

    this.statusMessage = nextWet
      ? `${g.name} pendurada! Coloque outro pregador ou escolha a próxima peça.`
      : `${g.name} pendurada! Todas as roupas estão tomando sol no varal.`;
    this.voice.speak(`${g.name} pendurada no varal!`);
    this.emitSnapshot();
  }

  hangSelectedInNextSlot() {
    const id =
      this.selectedGarmentId &&
      this.garmentStates.get(this.selectedGarmentId)?.location === 'wet_basket'
        ? this.selectedGarmentId
        : Array.from(this.garmentStates.values()).find((g) => g.location === 'wet_basket')?.id;

    if (!id) {
      this.statusMessage = 'Não há roupas úmidas sobrando no cesto.';
      this.emitSnapshot();
      return;
    }
    const free = this.findFirstFreeSlot();
    if (!free) {
      this.statusMessage = 'Todos os espaços do varal estão ocupados.';
      this.emitSnapshot();
      return;
    }
    this.hangGarmentAtSlot(id, free.lineIndex, free.slotIndex);
  }

  toggleOrColorPinOnGarment(garmentId: string, preferredSlot?: 0 | 1) {
    this.audio.unlock();
    const g = this.garmentStates.get(garmentId);
    if (!g || g.location !== 'line') return;

    this.pushUndo();
    const hasLeft = g.pins.find((p) => p.slot === 0);
    const hasRight = g.pins.find((p) => p.slot === 1);

    let msg = '';
    if (preferredSlot !== undefined) {
      const existing = g.pins.find((p) => p.slot === preferredSlot);
      if (existing) {
        if (existing.colorId !== this.selectedPinColorId) {
          existing.colorId = this.selectedPinColorId;
          msg = `Pregador de ${g.name} trocado para a nova cor!`;
          this.audio.playClothespinClick(true);
        } else {
          g.pins = g.pins.filter((p) => p.slot !== preferredSlot);
          msg = `Pregador solto de ${g.name}.`;
          this.audio.playClothespinClick(false);
        }
      } else {
        g.pins.push({ slot: preferredSlot, colorId: this.selectedPinColorId });
        msg = `Pregador preso em ${g.name}!`;
        this.audio.playClothespinClick(true);
      }
    } else if (!hasLeft) {
      g.pins.push({ slot: 0, colorId: this.selectedPinColorId });
      msg = `Primeiro pregador preso em ${g.name}!`;
      this.audio.playClothespinClick(true);
    } else if (!hasRight) {
      g.pins.push({ slot: 1, colorId: this.selectedPinColorId });
      msg = `${g.name} bem presa com dois pregadores!`;
      this.audio.playClothespinClick(true);
    } else {
      // Both corners pinned: update colors to selected pin color for joyful customization
      const allSame = g.pins.every((p) => p.colorId === this.selectedPinColorId);
      if (!allSame) {
        g.pins = g.pins.map((p) => ({ ...p, colorId: this.selectedPinColorId }));
        msg = `Pregadores de ${g.name} combinando na nova cor!`;
        this.audio.playClothespinClick(true);
      } else {
        // Release right pin to watch it flap freely
        g.pins = g.pins.filter((p) => p.slot !== 1);
        msg = `Um pregador solto para ${g.name} balançar mais livre.`;
        this.audio.playClothespinClick(false);
      }
    }

    const cloth = this.clothes.get(garmentId);
    if (cloth) {
      cloth.setPins(g.pins);
      cloth.applyImpulse(0.25, 0.35, 1.9);
    }
    this.statusMessage = msg;
    this.voice.speak(msg);
    this.refreshShadows();
    this.emitSnapshot();
  }

  collectGarment(garmentId: string) {
    this.audio.unlock();
    const g = this.garmentStates.get(garmentId);
    if (!g || g.location !== 'line') return;

    this.pushUndo();
    const wasDry = g.wetness <= 0.1;
    g.location = 'clean_basket';
    g.lineIndex = null;
    g.slotIndex = null;
    g.pins = [];
    g.wetness = 0;

    this.syncGarmentMeshes(false);
    this.audio.playClothRustle(0.8);
    this.audio.playWarmChime(wasDry);

    const allClean = Array.from(this.garmentStates.values()).every(
      (item) => item.location === 'clean_basket'
    );

    if (allClean) {
      this.statusMessage = 'Todas as roupas foram recolhidas e dobradas no cesto limpo!';
      this.voice.speak('Que maravilha! Todas as roupas estão dobradinhas no cesto!', true);
    } else if (wasDry) {
      this.statusMessage = `${g.name} sequinha e dobrada no cesto limpo!`;
      this.voice.speak(`${g.name} recolhida no cesto limpo!`);
    } else {
      this.statusMessage = `${g.name} recolhida no cesto. Você pode pendurar de novo quando quiser.`;
    }
    this.emitSnapshot();
  }

  triggerWindGust() {
    this.audio.unlock();
    this.gustBoost = 1.95;
    this.audio.playWindGust();
    for (const state of this.garmentStates.values()) {
      if (state.location === 'line') {
        const cloth = this.clothes.get(state.id);
        cloth?.applyImpulse(1.4, 0.35, 3.6);
      }
    }
    this.statusMessage = 'Uma brisa fresca passou fazendo as roupas dançarem!';
    this.emitSnapshot();
  }

  setLightPreset(preset: LightPreset) {
    this.audio.unlock();
    this.audio.playSoftTap();
    this.lightPreset = preset;
    this.lightTransitionProgress = 0.0;
    this.needsEnvRebuild = true;
    const labels: Record<LightPreset, string> = {
      manha: 'Luz de Manhã Fresca chegando suavemente…',
      sol_pleno: 'Sol Pleno de meio-dia para secar rapidinho!',
      fim_de_tarde: 'Fim de Tarde dourado iluminando o quintal…',
    };
    this.statusMessage = labels[preset];
    this.emitSnapshot();
  }

  setWindLevel(level: WindLevel) {
    this.audio.unlock();
    this.audio.playSoftTap();
    this.windLevel = level;
    this.audio.setWindStrength(WIND_SPEEDS[level]);
    const labels: Record<WindLevel, string> = {
      brisa: 'Brisa calma e suave no quintal.',
      vento_suave: 'Vento gostoso balançando o varal.',
      rajada: 'Rajada alegre acelerando a secagem!',
    };
    this.statusMessage = labels[level];
    this.emitSnapshot();
  }

  setCameraPreset(preset: CameraPreset) {
    this.audio.unlock();
    this.audio.playSoftTap();
    this.cameraPreset = preset;
    const cfg = CAMERA_PRESETS[preset];
    this.camGoalPos.copy(cfg.pos);
    this.camGoalTarget.copy(cfg.target);
    this.camAnimActive = true;
    this.emitSnapshot();
  }

  undo() {
    this.audio.unlock();
    const entry = this.undoStack.pop();
    if (!entry) return;
    this.audio.playSoftTap();
    this.garmentStates.clear();
    for (const g of entry.garments) {
      this.garmentStates.set(g.id, {
        ...g,
        pins: g.pins.map((p) => ({ ...p })),
      });
    }
    this.selectedGarmentId = entry.selectedGarmentId;
    this.statusMessage = 'Ação desfeita.';
    this.syncGarmentMeshes(true);
    this.emitSnapshot();
  }

  resetYard() {
    this.audio.unlock();
    this.audio.playWarmChime(false);
    this.applyInitialLayout();
    this.setCameraPreset('geral');
    this.voice.speak('Quintal organizado novamente para recomeçar!', true);
    this.emitSnapshot();
  }

  updateSensory(next: SensorySettings) {
    this.sensory = { ...next };
    this.audio.updateSettings(this.sensory);
    this.voice.setEnabled(this.sensory.voiceGuidance);
    this.applyCurrentLightToScene();
    this.updateSlotGuideVisibility();
    this.emitSnapshot();
  }

  setQualitySetting(setting: QualitySetting) {
    this.qualitySetting = setting;
    const nextLevel: QualityLevel =
      setting === 'auto' ? this.gpuInfo.detectedQuality : setting;
    if (nextLevel !== this.activeQuality) {
      this.activeQuality = nextLevel;
      this.resController.reset();
      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      const pr = this.resController.computePixelRatio(
        width,
        height,
        this.activeQuality,
        this.gpuInfo.isSoftwareGl
      );
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(width, height, false);
      this.pipeline.rebuild(this.activeQuality, width, height);

      // Update shadow map size for new tier
      const sSize = QUALITY_PROFILES[this.activeQuality].shadowMapSize;
      this.sunLight.shadow.mapSize.set(sSize, sSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.refreshShadows();
    }
    this.emitSnapshot();
  }

  setPaused(paused: boolean) {
    this.manualPaused = paused;
    this.audio.setPaused(paused || this.tabHidden || this.offscreen);
    this.emitSnapshot();
  }

  refreshShadows() {
    this.shadowsDirty = true;
  }

  // ==================== POINTER / RAYCAST INTERACTION ====================

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if ('IntersectionObserver' in window) {
      this.intersectionObs = new IntersectionObserver(
        (entries) => {
          this.offscreen = entries.length > 0 && !entries[0].isIntersecting;
          this.audio.setPaused(this.manualPaused || this.tabHidden || this.offscreen);
        },
        { threshold: 0.02 }
      );
      this.intersectionObs.observe(this.container);
    }
  }

  private setPointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickInteractive(e: PointerEvent): THREE.Intersection | null {
    this.setPointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, true);
    for (const h of hits) {
      if (!h.object.visible) continue;
      // Skip invisible parent groups
      let p: THREE.Object3D | null = h.object;
      let visible = true;
      while (p) {
        if (!p.visible) {
          visible = false;
          break;
        }
        p = p.parent;
      }
      if (!visible) continue;
      const kind = h.object.userData?.interactiveKind;
      if (!kind) continue;
      // Only allow clicking line slots when in pendurar mode with a wet garment
      if (kind === 'line_slot') {
        const hasWet =
          this.selectedGarmentId &&
          this.garmentStates.get(this.selectedGarmentId)?.location === 'wet_basket';
        if (this.activeTool !== 'pendurar' || !hasWet) continue;
      }
      return h;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.pointerMoved = false;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.buttons > 0) {
      const d = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (d > 7) this.pointerMoved = true;
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 55) return;
    this.lastHoverCheck = now;

    const hit = this.pickInteractive(e);
    if (hit) {
      this.hoveredObject = hit.object;
      this.renderer.domElement.style.cursor = 'pointer';
      this.hoverRing.visible = !this.sensory.contemplativeMode;
      this.hoverRing.position.copy(hit.point);
      this.hoverRing.lookAt(this.camera.position);
    } else {
      this.hoveredObject = null;
      this.renderer.domElement.style.cursor = 'grab';
      this.hoverRing.visible = false;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.pointerMoved) return; // Dragged to orbit camera

    const hit = this.pickInteractive(e);
    if (!hit) return;

    const data = hit.object.userData;
    const kind = data.interactiveKind;

    if (kind === 'wet_basket') {
      const wetItems = Array.from(this.garmentStates.values()).filter(
        (g) => g.location === 'wet_basket'
      );
      if (wetItems.length === 0) {
        this.statusMessage = 'O cesto de roupas úmidas está vazio!';
        this.emitSnapshot();
        return;
      }
      const clickedId = data.garmentId as string | undefined;
      const chosen =
        (clickedId && wetItems.find((w) => w.id === clickedId)) ||
        wetItems.find((w) => w.id !== this.selectedGarmentId) ||
        wetItems[0];
      this.selectGarment(chosen.id);
      return;
    }

    if (kind === 'pin_caddy') {
      // Cycle through colorful wooden clothespins joyfully
      const idx = CLOTHESPIN_COLORS.findIndex((c) => c.id === this.selectedPinColorId);
      const next = CLOTHESPIN_COLORS[(idx + 1) % CLOTHESPIN_COLORS.length];
      this.selectPinColor(next.id);
      return;
    }

    if (kind === 'clean_basket') {
      const cleanCount = Array.from(this.garmentStates.values()).filter(
        (g) => g.location === 'clean_basket'
      ).length;
      this.audio.playSoftTap();
      this.statusMessage =
        cleanCount > 0
          ? `Cesto limpo com ${cleanCount} ${cleanCount === 1 ? 'peça dobradinha' : 'peças dobradinhas'}.`
          : 'Cesto limpo esperando as roupas secarem ao sol!';
      this.emitSnapshot();
      return;
    }

    if (kind === 'line_slot') {
      const lineIdx = data.lineIndex as number;
      const slotIdx = data.slotIndex as number;
      if (this.selectedGarmentId) {
        this.hangGarmentAtSlot(this.selectedGarmentId, lineIdx, slotIdx);
      }
      return;
    }

    if (kind === 'garment') {
      const gId = data.garmentId as string;
      const g = this.garmentStates.get(gId);
      if (!g || g.location !== 'line') return;

      if (this.activeTool === 'pregador') {
        const cloth = this.clothes.get(gId);
        const preferredSlot: 0 | 1 | undefined =
          data.pinSlot !== undefined
            ? (data.pinSlot as 0 | 1)
            : cloth
              ? hit.point.x < cloth.anchorWorld.x
                ? 0
                : 1
              : undefined;
        this.toggleOrColorPinOnGarment(gId, preferredSlot);
      } else if (this.activeTool === 'recolher') {
        this.collectGarment(gId);
      } else {
        // Gentle tactile poke/ripple; if completely dry, tapping gently hints you can collect!
        const cloth = this.clothes.get(gId);
        cloth?.applyImpulse(0.5, 0.25, 2.8);
        this.audio.playClothRustle(0.65);
        const pct = Math.round((1 - g.wetness) * 100);
        this.statusMessage =
          pct >= 96
            ? `${g.name} está sequinha! Use "Recolher" para guardar no cesto limpo.`
            : `${g.name} balançando ao vento (${pct}% seca).`;
        this.emitSnapshot();
      }
    }
  };

  private onResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const pr = this.resController.computePixelRatio(
      width,
      height,
      this.activeQuality,
      this.gpuInfo.isSoftwareGl
    );
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height, false);
    this.pipeline.resize(width, height);
  };

  private onVisibilityChange = () => {
    this.tabHidden = document.hidden;
    this.audio.setPaused(this.manualPaused || this.tabHidden || this.offscreen);
    if (!this.tabHidden) {
      this.lastTime = performance.now();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.emitSnapshot();
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.rebuildEnvironmentMap();
    this.refreshShadows();
    this.emitSnapshot();
  };

  // ==================== MAIN ANIMATION LOOP ====================

  private startLoop() {
    this.tick();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(0.08, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const shouldPause = this.manualPaused || this.tabHidden || this.offscreen || this.contextLost;
    if (!shouldPause) {
      const renderStart = performance.now();
      this.stepSimulation(rawDt);
      this.pipeline.render();
      const renderMs = performance.now() - renderStart;

      // Adaptive dynamic resolution on real GPUs
      if (!this.gpuInfo.isSoftwareGl && this.resController.sample(renderMs, rawDt)) {
        this.onResize();
      }
    }

    if (this.gpuInfo.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepSimulation(dt: number) {
    this.elapsed += dt;

    // 1. Smooth 3.5-second lighting preset transition
    if (this.lightTransitionProgress < 1.0) {
      this.lightTransitionProgress = Math.min(1.0, this.lightTransitionProgress + dt / 3.5);
      const t = 1 - Math.exp(-2.8 * dt);
      const target = LIGHT_PRESETS[this.lightPreset];

      this.curLight.sunPos.lerp(target.sunPos, t);
      this.curLight.sunColor.lerp(target.sunColor, t);
      this.curLight.sunIntensity = THREE.MathUtils.lerp(this.curLight.sunIntensity, target.sunIntensity, t);
      this.curLight.hemiSky.lerp(target.hemiSky, t);
      this.curLight.hemiGround.lerp(target.hemiGround, t);
      this.curLight.hemiIntensity = THREE.MathUtils.lerp(this.curLight.hemiIntensity, target.hemiIntensity, t);
      this.curLight.ambientIntensity = THREE.MathUtils.lerp(this.curLight.ambientIntensity, target.ambientIntensity, t);
      this.curLight.skyTop.lerp(target.skyTop, t);
      this.curLight.skyHorizon.lerp(target.skyHorizon, t);
      this.curLight.skyGround.lerp(target.skyGround, t);
      this.curLight.fogColor.lerp(target.fogColor, t);
      this.curLight.fogDensity = THREE.MathUtils.lerp(this.curLight.fogDensity, target.fogDensity, t);
      this.curLight.shaftColor.lerp(target.shaftColor, t);
      this.curLight.shaftIntensity = THREE.MathUtils.lerp(this.curLight.shaftIntensity, target.shaftIntensity, t);
      this.curLight.dryMultiplier = THREE.MathUtils.lerp(this.curLight.dryMultiplier, target.dryMultiplier, t);
      this.curLight.grade.exposure = THREE.MathUtils.lerp(this.curLight.grade.exposure, target.grade.exposure, t);
      this.curLight.grade.lift.lerp(target.grade.lift, t);
      this.curLight.grade.gain.lerp(target.grade.gain, t);
      this.curLight.grade.saturation = THREE.MathUtils.lerp(this.curLight.grade.saturation, target.grade.saturation, t);
      this.curLight.grade.contrast = THREE.MathUtils.lerp(this.curLight.grade.contrast, target.grade.contrast, t);

      this.applyCurrentLightToScene();
      this.shadowsDirty = true;

      if (this.lightTransitionProgress >= 1.0 && this.needsEnvRebuild) {
        this.needsEnvRebuild = false;
        this.rebuildEnvironmentMap();
      }
    }

    // 2. Wind & gust decay
    if (this.gustBoost > 0.001) {
      this.gustBoost = Math.max(0, this.gustBoost - dt * 0.95);
    }
    const windBase = WIND_SPEEDS[this.windLevel] + this.gustBoost;
    this.envHandles.windUniforms.uTime.value = this.sensory.reducedMotion
      ? this.elapsed * 0.25
      : this.elapsed;
    this.envHandles.windUniforms.uWindStrength.value = windBase;

    // 3. Step all hanging flexible garments (Verlet cloth + progressive drying)
    this._hangingList.length = 0;
    let stateChanged = false;
    for (const state of this.garmentStates.values()) {
      if (state.location !== 'line') continue;
      const cloth = this.clothes.get(state.id);
      if (!cloth) continue;
      this._hangingList.push(cloth);

      const justDried = cloth.step(
        dt,
        this.elapsed,
        windBase,
        this.curLight.dryMultiplier,
        this.sensory.reducedMotion
      );
      state.wetness = cloth.wetness;
      if (justDried) {
        this.audio.playWarmChime(false);
        this.statusMessage = `${state.name} já secou ao sol! Pronta para recolher.`;
        this.voice.speak(`${state.name} está sequinha!`);
        stateChanged = true;
      }
    }

    // 4. Refresh shadows on demand (or gently every ~180ms while clothes billow on GPU)
    if (!this.gpuInfo.isSoftwareGl && this.shadowsDirty) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowsDirty = false;
    }

    // 5. Sky clouds, sunbeams, evaporating droplets/vapor, pollen & petals
    this.skyDome.material.uniforms.uTime.value = this.sensory.reducedMotion
      ? this.elapsed * 0.2
      : this.elapsed;
    this.sunShafts.update(
      this.elapsed,
      this.curLight.shaftColor,
      this.sensory.reducedParticles
        ? this.curLight.shaftIntensity * 0.45
        : this.curLight.shaftIntensity
    );
    this.evaporationFx.update(
      dt,
      windBase,
      this._hangingList,
      this.sensory.reducedParticles,
      this.sensory.reducedMotion
    );
    this.ambientFx.update(
      this.elapsed,
      windBase,
      this.sensory.reducedParticles,
      this.sensory.reducedMotion
    );

    // Subtle floating motion on open clothesline slot rings
    for (let i = 0; i < this.slotGuides.length; i++) {
      const sg = this.slotGuides[i];
      if (!sg.mesh.visible) continue;
      sg.mesh.lookAt(this.camera.position);
      const scale = 0.94 + Math.sin(this.elapsed * 2.4 + i) * 0.06;
      sg.mesh.scale.setScalar(this.sensory.reducedMotion ? 1.0 : scale);
    }

    // 6. Smooth damped camera preset transitions
    if (this.camAnimActive) {
      const k = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(this.camGoalPos, k);
      this.controls.target.lerp(this.camGoalTarget, k);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.025 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.025
      ) {
        this.camAnimActive = false;
      }
    }
    this.controls.update();

    // Clamp camera target inside backyard bounds so camera never leaves yard
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -4.0, 4.0);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.35, 3.0);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -3.5, 3.5);
    if (this.camera.position.y < 0.42) this.camera.position.y = 0.42;

    // 7. Final post-process grading uniforms
    this.pipeline.updateGrading(
      this.curLight.grade,
      this.sensory.lightIntensity,
      this.elapsed,
      this.sensory.reducedMotion
    );

    // Periodic lightweight UI sync for drying percentages (~2.5 Hz when clothes are drying)
    this.snapshotThrottleTimer += dt;
    if (stateChanged || (this._hangingList.length > 0 && this.snapshotThrottleTimer >= 0.45)) {
      this.snapshotThrottleTimer = 0;
      this.emitSnapshot();
    }
  }

  private applyCurrentLightToScene() {
    this.sunLight.position.copy(this.curLight.sunPos);
    this.sunLight.color.copy(this.curLight.sunColor);
    this.sunLight.intensity = this.curLight.sunIntensity * this.sensory.lightIntensity;

    this.hemiLight.color.copy(this.curLight.hemiSky);
    this.hemiLight.groundColor.copy(this.curLight.hemiGround);
    this.hemiLight.intensity = this.curLight.hemiIntensity;

    this.ambientLight.intensity = this.curLight.ambientIntensity;

    const u = this.skyDome.material.uniforms;
    u.uTopColor.value.copy(this.curLight.skyTop);
    u.uHorizonColor.value.copy(this.curLight.skyHorizon);
    u.uGroundColor.value.copy(this.curLight.skyGround);
    u.uSunColor.value.copy(this.curLight.sunColor);
    u.uSunDir.value.copy(this.curLight.sunPos).normalize();

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.curLight.fogColor);
      this.scene.fog.density = this.curLight.fogDensity;
    }
  }

  private emitSnapshot() {
    const garments = Array.from(this.garmentStates.values()).map((g) => ({
      ...g,
      pins: g.pins.map((p) => ({ ...p })),
    }));
    this.callbacks.onSnapshot({
      garments,
      selectedGarmentId: this.selectedGarmentId,
      activeTool: this.activeTool,
      selectedPinColorId: this.selectedPinColorId,
      lightPreset: this.lightPreset,
      windLevel: this.windLevel,
      cameraPreset: this.cameraPreset,
      canUndo: this.undoStack.length > 0,
      qualitySetting: this.qualitySetting,
      activeQuality: this.activeQuality,
      detectedQuality: this.gpuInfo.detectedQuality,
      statusMessage: this.statusMessage,
      isPaused: this.manualPaused,
      contextLost: this.contextLost,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    this.intersectionObs?.disconnect();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    if (this.renderer?.domElement) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('pointermove', this.onPointerMove);
      dom.removeEventListener('pointerup', this.onPointerUp);
      dom.removeEventListener('webglcontextlost', this.onContextLost);
      dom.removeEventListener('webglcontextrestored', this.onContextRestored);
      dom.remove();
    }

    this.controls?.dispose();
    for (const cloth of this.clothes.values()) cloth.dispose();
    this.clothes.clear();
    this.envHandles?.dispose();
    this.skyDome?.dispose();
    this.sunShafts?.dispose();
    this.evaporationFx?.dispose();
    this.ambientFx?.dispose();
    this.hoverRing?.geometry.dispose();
    (this.hoverRing?.material as THREE.Material | undefined)?.dispose();
    this.envMapTex?.dispose();
    this.pbr?.dispose();
    this.pipeline?.dispose();
    this.audio.dispose();
    this.voice.stop();
    this.renderer?.dispose();
  }
}

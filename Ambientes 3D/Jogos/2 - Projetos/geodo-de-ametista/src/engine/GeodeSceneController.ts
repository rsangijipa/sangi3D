import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  CAMERA_VIEWS,
  LIGHT_PRESETS,
  SPECIMEN_PRESETS,
} from '../data/minerals';
import type {
  CameraViewId,
  GeodeDimensions,
  GeodeEngineState,
  MineralLayerId,
  QualityTier,
  ScaleBarState,
  SelectedMineralDetail,
  SpecimenPreset,
} from '../types/mineralogy';
import { kelvinToRGB } from './prng';
import { createMineralTextureLibrary, type MineralTextureLibrary } from './textures';
import {
  buildGeodeProceduralData,
  type CrystalInstanceRecord,
  type GeodeProceduralData,
} from './geodeGeometry';
import {
  createMineralMaterialSuite,
  createOpticalSharedUniforms,
  type MineralMaterialSuite,
  type OpticalSharedUniforms,
} from './materials';
import {
  computeBudgetPixelRatio,
  createPostPipeline,
  detectQuality,
  type PostPipeline,
} from './postprocessing';

const ARCHETYPE_NAMES = [
  'Prisma Hexagonal Catedral (r+z equilibrado)',
  'Terminação Romboédrica Dominante (r)',
  'Cristal Alongado Biselado',
  'Drusa Compacta Piramidal',
];

// Reusable math scratch objects (zero GC allocations in animation loop)
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

interface SpecimenRig {
  root: THREE.Group;
  specimenGroup: THREE.Group;
  pedestalGroup: THREE.Group;
  shells: Record<'basalt' | 'celadonite' | 'agate' | 'chalcedony' | 'milky_quartz', THREE.Mesh>;
  amethystBatches: {
    mesh: THREE.InstancedMesh;
    records: CrystalInstanceRecord[];
    archetypeIndex: number;
  }[];
  calciteMesh: THREE.InstancedMesh | null;
  goethiteMesh: THREE.InstancedMesh | null;
  data: GeodeProceduralData;
  materials: MineralMaterialSuite;
  textures: MineralTextureLibrary;
  isHighLod: boolean;
  lastGeoTimeApplied: number;
  dispose: () => void;
}

export interface SceneCallbacks {
  onProgress: (fraction: number, phrase: string) => void;
  onReady: (info: {
    detectedQuality: QualityTier;
    activeQuality: QualityTier;
    dimensions: GeodeDimensions;
    compareDimensions: GeodeDimensions | null;
  }) => void;
  onSelectMineral: (detail: SelectedMineralDetail | null) => void;
  onHoverMineral: (layerId: MineralLayerId | null) => void;
  onScaleBarUpdate: (bar: ScaleBarState) => void;
  onGeologicTimeTick: (t: number) => void;
  onContextLost: (lost: boolean) => void;
}

function nextFrameSafe(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(finish);
    window.setTimeout(finish, 60);
  });
}

/**
 * Generates a domain-authentic mineralogical studio PMREM environment directly
 * from a dark graphite studio room with overhead softbox and subtle side bounce cards.
 */
function buildStudioEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  kelvin: number,
  uvMode: boolean
): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(uvMode ? '#05050a' : '#0b0d11');

  const [kr, kg, kb] = kelvinToRGB(kelvin);
  const softboxColor = uvMode
    ? new THREE.Color('#28165a')
    : new THREE.Color(kr, kg, kb).multiplyScalar(3.4);

  // Dark graphite studio room enclosure
  const roomGeo = new THREE.BoxGeometry(12, 8, 12);
  const roomMat = new THREE.MeshBasicMaterial({
    color: uvMode ? '#06060d' : '#111318',
    side: THREE.BackSide,
  });
  const room = new THREE.Mesh(roomGeo, roomMat);
  envScene.add(room);

  // Overhead gemological softbox panel (creates crisp elongated crystal facet highlights)
  const panelGeo = new THREE.PlaneGeometry(4.4, 2.8);
  const panelMat = new THREE.MeshBasicMaterial({ color: softboxColor, side: THREE.DoubleSide });
  const topPanel = new THREE.Mesh(panelGeo, panelMat);
  topPanel.position.set(1.2, 3.6, 1.5);
  topPanel.lookAt(0, 0, 0);
  envScene.add(topPanel);

  // Cool fill bounce card (left)
  const sideGeo = new THREE.PlaneGeometry(3.2, 4.2);
  const sideMat = new THREE.MeshBasicMaterial({
    color: uvMode ? new THREE.Color('#161036') : new THREE.Color('#5a6b88').multiplyScalar(1.35),
    side: THREE.DoubleSide,
  });
  const leftCard = new THREE.Mesh(sideGeo, sideMat);
  leftCard.position.set(-4.8, 1.2, 1.2);
  leftCard.lookAt(0, 0, 0);
  envScene.add(leftCard);

  // Crisp rim strip light (back-right) for crystal edge separation
  const rimGeo = new THREE.PlaneGeometry(1.1, 4.8);
  const rimMat = new THREE.MeshBasicMaterial({
    color: uvMode ? new THREE.Color('#3a1c80') : new THREE.Color('#e6d9ff').multiplyScalar(2.6),
    side: THREE.DoubleSide,
  });
  const rimCard = new THREE.Mesh(rimGeo, rimMat);
  rimCard.position.set(4.1, 1.8, -3.4);
  rimCard.lookAt(0, 0, 0);
  envScene.add(rimCard);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.035);

  roomGeo.dispose();
  roomMat.dispose();
  panelGeo.dispose();
  panelMat.dispose();
  sideGeo.dispose();
  sideMat.dispose();
  rimGeo.dispose();
  rimMat.dispose();
  pmrem.dispose();

  return rt.texture;
}

/**
 * Builds the 5-part museum natural stone pedestal (grounded at y = 0, specimen sits on top).
 */
function buildMuseumPedestal(
  slateMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  contactShadowTex: THREE.CanvasTexture,
  catalogCode: string
): { group: THREE.Group; topY: number; dispose: () => void } {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // 1. Lower beveled plinth
  const plinthGeo = new RoundedBoxGeometry(1.66, 0.14, 1.38, 3, 0.025);
  const plinth = new THREE.Mesh(plinthGeo, slateMat);
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);
  disposables.push(plinthGeo);

  // 2. Recessed brass trim accent fillet
  const brassGeo = new RoundedBoxGeometry(1.48, 0.024, 1.20, 2, 0.008);
  const brassRing = new THREE.Mesh(brassGeo, brassMat);
  brassRing.position.y = 0.15;
  group.add(brassRing);
  disposables.push(brassGeo);

  // 3. Upper honed stone specimen deck
  const deckGeo = new RoundedBoxGeometry(1.44, 0.12, 1.16, 3, 0.02);
  const deck = new THREE.Mesh(deckGeo, slateMat);
  deck.position.y = 0.22;
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);
  disposables.push(deckGeo);

  // 4. Museum engraved brass catalog plaque on front bevel
  const plaqueCanvas = document.createElement('canvas');
  plaqueCanvas.width = 256;
  plaqueCanvas.height = 64;
  const ctx = plaqueCanvas.getContext('2d')!;
  ctx.fillStyle = '#1b1812';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#9e824d';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#dec48c';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(catalogCode, 128, 33);

  const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    roughness: 0.35,
    metalness: 0.72,
  });
  const plaqueGeo = new THREE.BoxGeometry(0.42, 0.075, 0.014);
  const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
  plaque.position.set(0, 0.08, 0.695);
  group.add(plaque);
  disposables.push(plaqueTex, plaqueMat, plaqueGeo);

  // 5. Soft radial contact shadow decal directly beneath pedestal and specimen
  const shadowGeo = new THREE.PlaneGeometry(2.6, 2.2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const floorShadow = new THREE.Mesh(shadowGeo, shadowMat);
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = 0.004;
  floorShadow.userData.noAO = true;
  group.add(floorShadow);

  const deckShadowGeo = new THREE.PlaneGeometry(1.32, 1.08);
  const deckShadow = new THREE.Mesh(deckShadowGeo, shadowMat);
  deckShadow.rotation.x = -Math.PI / 2;
  deckShadow.position.y = 0.283;
  deckShadow.userData.noAO = true;
  group.add(deckShadow);
  disposables.push(shadowGeo, deckShadowGeo, shadowMat);

  return {
    group,
    topY: 0.28,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** Creates a crisp high-DPI floating measurement sprite for the 3D dimension ruler */
function createDimensionLabelSprite(text: string): {
  sprite: THREE.Sprite;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 72);
  ctx.fillStyle = 'rgba(13, 15, 20, 0.88)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 232, 52, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f1f0f7';
  ctx.font = '500 28px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    depthTest: false,
    transparent: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.46, 0.13, 1);
  sprite.renderOrder = 25;
  sprite.userData.noAO = true;

  return {
    sprite,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}

export class GeodeSceneController {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private pipeline!: PostPipeline;

  private isSoftwareGl = false;
  private detectedQuality: QualityTier = 'equilibrada';
  private activeQuality: QualityTier = 'equilibrada';
  private adaptiveScale = 1.0;
  private frameTimeEma = 16.0;
  private lastResAdjustTime = 0;

  // Studio lights & environment
  private envMap: THREE.Texture | null = null;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private areaLight: THREE.RectAreaLight | null = null;
  private rakingLight!: THREE.SpotLight;
  private rakingTarget = new THREE.Object3D();
  private transLight!: THREE.PointLight;
  private uvSpotLight!: THREE.SpotLight;
  private uvTarget = new THREE.Object3D();
  private studioFloor!: THREE.Mesh;

  // Clipping plane & visual guide
  private cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 2.5);
  private cutGuideGroup = new THREE.Group();
  private cutGuideMesh!: THREE.Mesh;

  // Dimension ruler 3D overlay
  private rulerGroup = new THREE.Group();
  private rulerDisposables: (() => void)[] = [];

  // Selection ring marker
  private pickMarker!: THREE.Mesh;

  // Specimens (primary + optional comparator)
  private sharedUniforms: OpticalSharedUniforms = createOpticalSharedUniforms();
  private primaryRig: SpecimenRig | null = null;
  private compareRig: SpecimenRig | null = null;

  // State & smooth damped targets
  private state: GeodeEngineState;
  private targetCamPos = new THREE.Vector3(0.32, 0.36, 3.35);
  private targetCamLook = new THREE.Vector3(0, 0.12, 0);
  private targetFov = 38;
  private cameraTransitionActive = false;

  private targetKeyIntensity = 4.2;
  private targetFillIntensity = 0.38;
  private targetRimIntensity = 1.85;
  private targetEnvIntensity = 1.15;
  private targetExposure = 1.08;
  private targetBgColor = new THREE.Color('#0e1014');
  private currentBgColor = new THREE.Color('#0e1014');
  private targetUV = 0;
  private targetTrans = 0;
  private currentExplode = 0;
  private currentCompareOffset = 0;

  // Raycasting & interaction
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(0, 0);
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycast = 0;
  private hoverPointWorld = new THREE.Vector3(0, 0.15, 0.28);

  // Lifecycle & scheduling
  private disposed = false;
  private isPaused = false;
  private isVisibleInViewport = true;
  private frameId = 0;
  private lastFrameTimestamp = 0;
  private elapsedSeconds = 0;
  private lastScaleUpdate = 0;
  private envRegenTimer: number | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private prefersReducedMotion = false;

  constructor(
    container: HTMLElement,
    initialState: GeodeEngineState,
    callbacks: SceneCallbacks
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.callbacks = callbacks;
    this.prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  async init(): Promise<void> {
    this.callbacks.onProgress(0.08, 'Resfriando a vesícula basáltica...');
    await nextFrameSafe();
    if (this.disposed) return;

    const det = detectQuality();
    this.isSoftwareGl = det.isSoftwareGl;
    this.detectedQuality = det.tier;
    this.activeQuality =
      this.state.qualitySetting === 'auto' ? det.tier : this.state.qualitySetting;

    // 1. WebGLRenderer without native antialias (MSAA handled by HalfFloat EffectComposer)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // r18x standard (PCFSoftShadowMap removed)
    this.renderer.shadowMap.autoUpdate = false;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    this.container.appendChild(canvas);

    // WebGL context loss / restoration handling
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    const presetLight = LIGHT_PRESETS[this.state.lightPreset];
    this.currentBgColor.set(presetLight.bgColor);
    this.targetBgColor.set(presetLight.bgColor);
    this.scene.background = this.currentBgColor;
    this.scene.fog = new THREE.FogExp2(presetLight.bgColor, 0.085);

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.04, 45);
    this.camera.position.copy(this.targetCamPos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(this.targetCamLook);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 0.72;
    this.controls.maxDistance = 6.2;
    this.controls.maxPolarAngle = Math.PI * 0.51; // Never clip beneath museum studio table
    this.controls.minPolarAngle = 0.14;
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });

    this.callbacks.onProgress(0.24, 'Depositando película de celadonita...');
    await nextFrameSafe();
    if (this.disposed) return;

    // 3. Studio Lighting & Custom PMREM Environment
    this.setupStudioLights();
    this.regenerateEnvironmentMap(this.state.colorTempKelvin, this.state.uvLightEnabled);

    // 4. Studio Graphite Tabletop Backdrop
    this.setupStudioBackdrop();

    // 5. Cut plane visual guide & selection ring
    this.setupInstrumentGuides();

    this.callbacks.onProgress(0.48, 'Precipitando bandas concêntricas de ágata...');
    await nextFrameSafe();
    if (this.disposed) return;

    // 6. Build Primary Procedural Geode
    const preset =
      SPECIMEN_PRESETS.find((p) => p.id === this.state.specimenPresetId) ?? SPECIMEN_PRESETS[0];
    this.primaryRig = this.createSpecimenRig(this.state.seed, preset);
    this.scene.add(this.primaryRig.root);
    this.rebuildDimensionRuler();

    this.callbacks.onProgress(0.76, 'Nucleando prismas e terminações de ametista...');
    await nextFrameSafe();
    if (this.disposed) return;

    // 7. Post-Processing Pipeline
    this.pipeline = createPostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      w,
      h,
      this.activeQuality,
      this.isSoftwareGl
    );
    this.applyResize();

    // Apply initial state (lights, cut plane, layers, time)
    this.applyState(this.state, true);
    this.refreshShadows();

    this.callbacks.onProgress(0.94, 'Calibrando óptica do gabinete mineralógico...');
    if (!this.isSoftwareGl && typeof this.renderer.compileAsync === 'function') {
      try {
        await this.renderer.compileAsync(this.scene, this.camera);
      } catch {
        // Fallback silently if compileAsync is unsupported
      }
    }
    await nextFrameSafe();
    if (this.disposed) return;

    // Event listeners
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.applyResize());
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.isVisibleInViewport = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 }
    );
    this.intersectionObserver.observe(this.container);

    this.callbacks.onProgress(1.0, 'Pronto.');
    this.callbacks.onReady({
      detectedQuality: this.detectedQuality,
      activeQuality: this.activeQuality,
      dimensions: this.getDimensions(this.primaryRig),
      compareDimensions: this.compareRig ? this.getDimensions(this.compareRig) : null,
    });

    this.lastFrameTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private setupStudioLights(): void {
    // Key light: dominant precision museum directional lamp
    this.keyLight = new THREE.DirectionalLight('#fff8ee', 4.2);
    this.keyLight.position.set(2.4, 3.2, 2.8);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes =
      this.activeQuality === 'cinema' ? 2048 : this.activeQuality === 'equilibrada' ? 1024 : 512;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 12;
    this.keyLight.shadow.camera.left = -2.4;
    this.keyLight.shadow.camera.right = 2.4;
    this.keyLight.shadow.camera.top = 2.4;
    this.keyLight.shadow.camera.bottom = -2.0;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.022;
    this.keyLight.shadow.radius = 3.5;
    this.scene.add(this.keyLight);

    // Restrained cool/charcoal hemisphere fill so key light preserves dramatic mineral contrast
    this.hemiLight = new THREE.HemisphereLight('#94accf', '#15171c', 0.36);
    this.scene.add(this.hemiLight);

    // Crisp rim light from back-left to outline rough basalt and spark crystal edges
    this.rimLight = new THREE.DirectionalLight('#d5c9ff', 1.85);
    this.rimLight.position.set(-2.8, 2.2, -2.6);
    this.scene.add(this.rimLight);

    // Single overhead RectAreaLight ONLY in Cinema tier (never on Equilibrada/Leve/SoftwareGL)
    if (this.activeQuality === 'cinema' && !this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.areaLight = new THREE.RectAreaLight('#f7f2ff', 2.2, 3.0, 1.8);
      this.areaLight.position.set(0.3, 2.9, 1.2);
      this.areaLight.lookAt(0, 0.2, 0);
      this.scene.add(this.areaLight);
    }

    // Instrument 1: Raking Light (Lanterna de Luz Rasante)
    this.rakingLight = new THREE.SpotLight('#fff0d8', 0, 7.5, Math.PI / 5.2, 0.65, 1.4);
    this.rakingLight.position.set(2.3, 0.65, 0.75);
    this.rakingTarget.position.set(0, 0.15, 0);
    this.scene.add(this.rakingLight);
    this.scene.add(this.rakingTarget);
    this.rakingLight.target = this.rakingTarget;

    // Instrument 2: Transillumination Backlight
    this.transLight = new THREE.PointLight('#c084fc', 0, 5.5, 1.5);
    this.transLight.position.set(0, 0.15, -1.25);
    this.scene.add(this.transLight);

    // Instrument 3: Virtual UV 365 nm Lamp
    this.uvSpotLight = new THREE.SpotLight('#5b21ff', 0, 7.5, Math.PI / 4.2, 0.75, 1.2);
    this.uvSpotLight.position.set(0.5, 0.9, 2.5);
    this.uvTarget.position.set(0, 0.15, 0);
    this.scene.add(this.uvSpotLight);
    this.scene.add(this.uvTarget);
    this.uvSpotLight.target = this.uvTarget;
  }

  private setupStudioBackdrop(): void {
    // Matte dark graphite museum tabletop smoothly dissolving into studio fog
    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13151a'),
      roughness: 0.86,
      metalness: 0.04,
    });
    this.studioFloor = new THREE.Mesh(floorGeo, floorMat);
    this.studioFloor.rotation.x = -Math.PI / 2;
    this.studioFloor.position.y = -0.78;
    this.studioFloor.receiveShadow = true;
    this.scene.add(this.studioFloor);
  }

  private setupInstrumentGuides(): void {
    // Cut plane translucent ring & calibrated hairline frame
    const ringGeo = new THREE.RingGeometry(1.12, 1.155, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#a78bfa',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cutGuideMesh = new THREE.Mesh(ringGeo, ringMat);
    this.cutGuideMesh.userData.noAO = true;
    this.cutGuideGroup.add(this.cutGuideMesh);

    const discGeo = new THREE.CircleGeometry(1.12, 64);
    const discMat = new THREE.MeshBasicMaterial({
      color: '#7c3aed',
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.userData.noAO = true;
    this.cutGuideGroup.add(disc);
    this.cutGuideGroup.visible = false;
    this.cutGuideGroup.userData.noAO = true;
    this.scene.add(this.cutGuideGroup);

    // Selection highlight ring for Tweezers tool
    const pickGeo = new THREE.RingGeometry(0.042, 0.056, 32);
    const pickMat = new THREE.MeshBasicMaterial({
      color: '#f5d0fe',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    this.pickMarker = new THREE.Mesh(pickGeo, pickMat);
    this.pickMarker.visible = false;
    this.pickMarker.renderOrder = 22;
    this.pickMarker.userData.noAO = true;
    this.scene.add(this.pickMarker);

    this.rulerGroup.visible = false;
    this.rulerGroup.userData.noAO = true;
    this.scene.add(this.rulerGroup);
  }

  private createSpecimenRig(seed: number, preset: SpecimenPreset): SpecimenRig {
    const highResTextures = this.activeQuality !== 'leve';
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const textures = createMineralTextureLibrary(seed, maxAniso, highResTextures);

    const crystalTarget =
      this.activeQuality === 'cinema'
        ? 740
        : this.activeQuality === 'equilibrada'
          ? 560
          : 360;

    const data = buildGeodeProceduralData(seed, preset, crystalTarget);
    const materials = createMineralMaterialSuite(
      textures,
      [this.cutPlane],
      this.sharedUniforms,
      this.activeQuality,
      preset.violetHueShift
    );
    this.sharedUniforms.uAgateContrast.value = preset.agateContrast;

    const root = new THREE.Group();
    const floorY = -0.78;
    const pedestal = buildMuseumPedestal(
      materials.pedestalSlate,
      materials.pedestalBrass,
      textures.contactShadow,
      preset.catalogCode
    );
    pedestal.group.position.y = floorY;
    root.add(pedestal.group);

    // Specimen sits flush on top of the stone pedestal deck
    const specimenGroup = new THREE.Group();
    specimenGroup.position.y = floorY + pedestal.topY - data.baseY - 0.015;
    root.add(specimenGroup);

    const makeShell = (
      id: 'basalt' | 'celadonite' | 'agate' | 'chalcedony' | 'milky_quartz',
      mat: THREE.Material
    ) => {
      const m = new THREE.Mesh(data.shellGeometries[id], mat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.layerId = id;
      specimenGroup.add(m);
      return m;
    };

    const shells = {
      basalt: makeShell('basalt', materials.basalt),
      celadonite: makeShell('celadonite', materials.celadonite),
      agate: makeShell('agate', materials.agate),
      chalcedony: makeShell('chalcedony', materials.chalcedony),
      milky_quartz: makeShell('milky_quartz', materials.milkyQuartz),
    };

    // Group crystals by the 4 distinct 3D archetypes -> 4 InstancedMesh draw calls total!
    const grouped: CrystalInstanceRecord[][] = [[], [], [], []];
    for (const c of data.crystalInstances) {
      grouped[c.archetypeIndex % 4].push(c);
    }

    const amethystBatches = grouped.map((records, archetypeIndex) => {
      const mesh = new THREE.InstancedMesh(
        data.crystalArchetypesHigh[archetypeIndex],
        materials.amethyst,
        Math.max(1, records.length)
      );
      mesh.count = records.length;
      mesh.castShadow = this.activeQuality === 'cinema';
      mesh.receiveShadow = true;
      mesh.userData.layerId = 'amethyst';
      mesh.userData.archetypeIndex = archetypeIndex;

      records.forEach((rec, idx) => {
        _mat4.compose(rec.position, rec.quaternion, rec.scale);
        mesh.setMatrixAt(idx, _mat4);
        mesh.setColorAt(idx, rec.baseColor);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      specimenGroup.add(mesh);

      return { mesh, records, archetypeIndex };
    });

    // Accessory Calcite rhombohedra & Goethite sprays
    const calciteRecs = data.accessoryInstances.filter((a) => a.kind === 'calcite');
    let calciteMesh: THREE.InstancedMesh | null = null;
    if (calciteRecs.length > 0) {
      calciteMesh = new THREE.InstancedMesh(
        data.calciteGeometry,
        materials.calcite,
        calciteRecs.length
      );
      calciteMesh.castShadow = false;
      calciteMesh.receiveShadow = true;
      calciteMesh.userData.layerId = 'accessories';
      calciteMesh.userData.isAccessoryCalcite = true;
      calciteRecs.forEach((rec, idx) => {
        _mat4.compose(rec.position, rec.quaternion, rec.scale);
        calciteMesh!.setMatrixAt(idx, _mat4);
      });
      calciteMesh.instanceMatrix.needsUpdate = true;
      calciteMesh.computeBoundingSphere();
      specimenGroup.add(calciteMesh);
    }

    const goethiteRecs = data.accessoryInstances.filter((a) => a.kind === 'goethite');
    let goethiteMesh: THREE.InstancedMesh | null = null;
    if (goethiteRecs.length > 0) {
      goethiteMesh = new THREE.InstancedMesh(
        data.goethiteGeometry,
        materials.goethite,
        goethiteRecs.length
      );
      goethiteMesh.userData.layerId = 'accessories';
      goethiteRecs.forEach((rec, idx) => {
        _mat4.compose(rec.position, rec.quaternion, rec.scale);
        goethiteMesh!.setMatrixAt(idx, _mat4);
      });
      goethiteMesh.instanceMatrix.needsUpdate = true;
      goethiteMesh.computeBoundingSphere();
      specimenGroup.add(goethiteMesh);
    }

    return {
      root,
      specimenGroup,
      pedestalGroup: pedestal.group,
      shells,
      amethystBatches,
      calciteMesh,
      goethiteMesh,
      data,
      materials,
      textures,
      isHighLod: true,
      lastGeoTimeApplied: 1.0,
      dispose: () => {
        pedestal.dispose();
        Object.values(data.shellGeometries).forEach((g) => g.dispose());
        data.crystalArchetypesHigh.forEach((g) => g.dispose());
        data.crystalArchetypesLow.forEach((g) => g.dispose());
        data.calciteGeometry.dispose();
        data.goethiteGeometry.dispose();
        materials.dispose();
        textures.dispose();
      },
    };
  }

  private rebuildDimensionRuler(): void {
    this.rulerDisposables.forEach((fn) => fn());
    this.rulerDisposables = [];
    while (this.rulerGroup.children.length > 0) {
      this.rulerGroup.remove(this.rulerGroup.children[0]);
    }
    if (!this.primaryRig) return;

    this.primaryRig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.primaryRig.shells.basalt);
    const min = box.min;
    const max = box.max;
    const dims = this.primaryRig.data.dimensionsCm;

    const lineMat = new THREE.LineBasicMaterial({
      color: '#c4b5fd',
      transparent: true,
      opacity: 0.72,
    });
    this.rulerDisposables.push(() => lineMat.dispose());

    const addAxisBracket = (
      p1: THREE.Vector3,
      p2: THREE.Vector3,
      tickDir: THREE.Vector3,
      labelText: string,
      labelOffset: THREE.Vector3
    ) => {
      const tick = tickDir.clone().multiplyScalar(0.055);
      const pts = [
        p1,
        p2,
        p1.clone().sub(tick),
        p1.clone().add(tick),
        p2.clone().sub(tick),
        p2.clone().add(tick),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const segs = new THREE.LineSegments(geo, lineMat);
      segs.userData.noAO = true;
      this.rulerGroup.add(segs);
      this.rulerDisposables.push(() => geo.dispose());

      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5).add(labelOffset);
      const lbl = createDimensionLabelSprite(labelText);
      lbl.sprite.position.copy(mid);
      this.rulerGroup.add(lbl.sprite);
      this.rulerDisposables.push(lbl.dispose);
    };

    const pad = 0.16;
    // Height bracket (right side)
    addAxisBracket(
      new THREE.Vector3(max.x + pad, min.y, 0),
      new THREE.Vector3(max.x + pad, max.y, 0),
      new THREE.Vector3(1, 0, 0),
      `H ${dims.height.toFixed(1).replace('.', ',')} cm`,
      new THREE.Vector3(0.28, 0, 0)
    );
    // Width bracket (top)
    addAxisBracket(
      new THREE.Vector3(min.x, max.y + pad, 0),
      new THREE.Vector3(max.x, max.y + pad, 0),
      new THREE.Vector3(0, 1, 0),
      `L ${dims.width.toFixed(1).replace('.', ',')} cm`,
      new THREE.Vector3(0, 0.14, 0)
    );
    // Depth bracket (left bottom)
    addAxisBracket(
      new THREE.Vector3(min.x - pad, min.y, min.z),
      new THREE.Vector3(min.x - pad, min.y, max.z),
      new THREE.Vector3(0, 1, 0),
      `P ${dims.depth.toFixed(1).replace('.', ',')} cm`,
      new THREE.Vector3(-0.28, 0.08, 0)
    );
  }

  private getDimensions(rig: SpecimenRig): GeodeDimensions {
    return {
      widthCm: rig.data.dimensionsCm.width,
      heightCm: rig.data.dimensionsCm.height,
      depthCm: rig.data.dimensionsCm.depth,
      crystalCount: rig.data.crystalInstances.length,
      accessoryCount: rig.data.accessoryInstances.length,
      massKg: rig.data.dimensionsCm.massKg,
    };
  }

  private regenerateEnvironmentMap(kelvin: number, uvMode: boolean): void {
    const nextEnv = buildStudioEnvironmentMap(this.renderer, kelvin, uvMode);
    if (this.envMap) this.envMap.dispose();
    this.envMap = nextEnv;
    this.scene.environment = nextEnv;
  }

  private scheduleEnvRegen(kelvin: number, uvMode: boolean): void {
    if (this.envRegenTimer !== null) window.clearTimeout(this.envRegenTimer);
    this.envRegenTimer = window.setTimeout(() => {
      if (!this.disposed) {
        this.regenerateEnvironmentMap(kelvin, uvMode);
      }
    }, 260);
  }

  public refreshShadows(): void {
    if (this.renderer && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public flyToView(viewId: CameraViewId): void {
    const view = CAMERA_VIEWS.find((v) => v.id === viewId);
    if (!view) return;
    this.targetCamPos.set(...view.position);
    this.targetCamLook.set(...view.target);
    this.targetFov = this.state.loupeEnabled
      ? this.computeLoupeFov(this.state.loupeZoom)
      : view.fov;
    this.cameraTransitionActive = true;
  }

  private computeLoupeFov(zoom: number): number {
    // 2x -> 24 deg, 4x -> 16 deg, 8x -> 10.5 deg, 12x -> 7.8 deg
    return THREE.MathUtils.clamp(36 / Math.pow(zoom, 0.62), 7.2, 36);
  }

  public rebuildSpecimen(seed: number, presetId: string): void {
    const preset = SPECIMEN_PRESETS.find((p) => p.id === presetId) ?? SPECIMEN_PRESETS[0];
    if (this.primaryRig) {
      this.scene.remove(this.primaryRig.root);
      this.primaryRig.dispose();
    }
    this.primaryRig = this.createSpecimenRig(seed, preset);
    this.scene.add(this.primaryRig.root);
    this.applyGeologicTimeToRig(this.primaryRig, this.state.geologicTime, true);
    this.applyLayerVisibilityToRig(this.primaryRig);
    this.rebuildDimensionRuler();
    this.pickMarker.visible = false;
    this.refreshShadows();

    this.callbacks.onReady({
      detectedQuality: this.detectedQuality,
      activeQuality: this.activeQuality,
      dimensions: this.getDimensions(this.primaryRig),
      compareDimensions: this.compareRig ? this.getDimensions(this.compareRig) : null,
    });
  }

  private ensureCompareRig(enabled: boolean, compareSeed: number): void {
    if (!enabled) {
      if (this.compareRig) {
        this.scene.remove(this.compareRig.root);
        this.compareRig.dispose();
        this.compareRig = null;
        this.refreshShadows();
      }
      return;
    }

    if (!this.compareRig || this.state.compareSeed !== compareSeed) {
      if (this.compareRig) {
        this.scene.remove(this.compareRig.root);
        this.compareRig.dispose();
      }
      const altPreset =
        SPECIMEN_PRESETS.find((p) => p.seed === compareSeed) ??
        SPECIMEN_PRESETS.find((p) => p.id !== this.state.specimenPresetId) ??
        SPECIMEN_PRESETS[1];
      this.compareRig = this.createSpecimenRig(compareSeed, altPreset);
      this.compareRig.root.position.x = 1.05;
      this.scene.add(this.compareRig.root);
      this.applyGeologicTimeToRig(this.compareRig, this.state.geologicTime, true);
      this.applyLayerVisibilityToRig(this.compareRig);
      this.refreshShadows();

      if (this.primaryRig) {
        this.callbacks.onReady({
          detectedQuality: this.detectedQuality,
          activeQuality: this.activeQuality,
          dimensions: this.getDimensions(this.primaryRig),
          compareDimensions: this.getDimensions(this.compareRig),
        });
      }
    }
  }

  public setQualityTier(setting: GeodeEngineState['qualitySetting']): void {
    const nextTier = setting === 'auto' ? this.detectedQuality : setting;
    this.state.qualitySetting = setting;
    if (nextTier === this.activeQuality) return;

    this.activeQuality = nextTier;
    this.adaptiveScale = 1.0;

    // Rebuild post-processing pipeline & RectAreaLight for the new quality tier
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.pipeline.dispose();
    this.pipeline = createPostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      w,
      h,
      this.activeQuality,
      this.isSoftwareGl
    );

    if (this.areaLight) {
      this.scene.remove(this.areaLight);
      this.areaLight.dispose();
      this.areaLight = null;
    }
    if (this.activeQuality === 'cinema' && !this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.areaLight = new THREE.RectAreaLight('#f7f2ff', 2.2, 3.0, 1.8);
      this.areaLight.position.set(0.3, 2.9, 1.2);
      this.areaLight.lookAt(0, 0.2, 0);
      this.scene.add(this.areaLight);
    }

    this.applyResize();
    this.rebuildSpecimen(this.state.seed, this.state.specimenPresetId);
    if (this.state.compareEnabled) {
      this.ensureCompareRig(false, this.state.compareSeed);
      this.ensureCompareRig(true, this.state.compareSeed);
    }
  }

  public applyState(next: GeodeEngineState, immediate = false): void {
    const prev = this.state;
    const seedChanged =
      next.seed !== prev.seed || next.specimenPresetId !== prev.specimenPresetId;
    const compareChanged =
      next.compareEnabled !== prev.compareEnabled || next.compareSeed !== prev.compareSeed;
    const envChanged =
      Math.abs(next.colorTempKelvin - prev.colorTempKelvin) > 150 ||
      next.uvLightEnabled !== prev.uvLightEnabled ||
      next.lightPreset !== prev.lightPreset;
    const qualityChanged = next.qualitySetting !== prev.qualitySetting;

    this.state = { ...next };

    if (qualityChanged) {
      this.setQualityTier(next.qualitySetting);
    } else if (seedChanged) {
      this.rebuildSpecimen(next.seed, next.specimenPresetId);
    }

    if (compareChanged) {
      this.ensureCompareRig(next.compareEnabled, next.compareSeed);
      if (next.compareEnabled) {
        this.targetCamPos.set(0, 0.42, 4.35);
        this.targetCamLook.set(0, 0.08, 0);
        this.cameraTransitionActive = true;
      } else if (!immediate) {
        this.flyToView('hero');
      }
    }

    // Lighting preset & temperature targets
    const lp = LIGHT_PRESETS[next.lightPreset];
    const uvActive = next.uvLightEnabled || lp.uvMode;
    this.targetUV = uvActive ? 1.0 : 0.0;
    this.targetTrans = next.transilluminationEnabled ? next.transilluminationStrength : 0.0;

    if (uvActive) {
      this.targetKeyIntensity = 0.26;
      this.targetFillIntensity = 0.09;
      this.targetRimIntensity = 0.45;
      this.targetEnvIntensity = 0.2;
      this.targetExposure = 1.05;
      this.targetBgColor.set('#07070c');
    } else {
      this.targetKeyIntensity = lp.keyIntensity;
      this.targetFillIntensity = lp.fillIntensity;
      this.targetRimIntensity = lp.rimIntensity;
      this.targetEnvIntensity = lp.envIntensity;
      this.targetExposure = lp.exposure;
      this.targetBgColor.set(lp.bgColor);
    }

    const [kr, kg, kb] = kelvinToRGB(next.colorTempKelvin);
    this.keyLight.color.setRGB(kr, kg, kb);

    // Key light azimuth orbit
    const az = THREE.MathUtils.degToRad(next.keyAngleDeg);
    const el = THREE.MathUtils.degToRad(lp.keyElevationDeg);
    const dist = 4.6;
    this.keyLight.position.set(
      Math.cos(el) * Math.sin(az) * dist,
      Math.sin(el) * dist + 0.5,
      Math.cos(el) * Math.cos(az) * dist
    );

    if (envChanged && !immediate) {
      this.scheduleEnvRegen(next.colorTempKelvin, uvActive);
    }

    // Cut plane (Progressive mineral section)
    this.updateCutPlane(next);

    // Dimension ruler
    this.rulerGroup.visible = next.rulerEnabled && !next.compareEnabled;

    // Loupe FOV
    if (next.loupeEnabled) {
      this.targetFov = this.computeLoupeFov(next.loupeZoom);
      if (!prev.loupeEnabled) {
        this.targetCamPos.set(0.06, 0.2, 1.85);
        this.targetCamLook.set(0.02, 0.12, -0.14);
        this.cameraTransitionActive = true;
      }
    } else {
      this.targetFov = 38;
    }

    // Mode camera suggestions when entering modes cleanly
    if (!immediate && next.mode !== prev.mode) {
      if (next.mode === 'section') {
        this.targetCamPos.set(1.55, 0.45, 2.55);
        this.targetCamLook.set(0, 0.12, 0);
        this.cameraTransitionActive = true;
      } else if (next.mode === 'loupe') {
        this.targetCamPos.set(0.08, 0.22, 1.75);
        this.targetCamLook.set(0.02, 0.12, -0.16);
        this.cameraTransitionActive = true;
      }
    }

    // Layer visibility & geological time
    if (this.primaryRig) {
      this.applyLayerVisibilityToRig(this.primaryRig);
      this.applyGeologicTimeToRig(this.primaryRig, next.geologicTime, immediate);
    }
    if (this.compareRig) {
      this.applyLayerVisibilityToRig(this.compareRig);
      this.applyGeologicTimeToRig(this.compareRig, next.geologicTime, immediate);
    }

    if (immediate) {
      this.keyLight.intensity = this.targetKeyIntensity;
      this.hemiLight.intensity = this.targetFillIntensity;
      this.rimLight.intensity = this.targetRimIntensity;
      this.sharedUniforms.uUVIntensity.value = this.targetUV;
      this.sharedUniforms.uTransStrength.value = this.targetTrans;
      this.pipeline?.setExposure(this.targetExposure);
    }

    this.refreshShadows();
  }

  private updateCutPlane(st: GeodeEngineState): void {
    if (!st.cutEnabled) {
      this.cutPlane.normal.set(0, 0, -1);
      this.cutPlane.constant = 8.0;
      this.cutGuideGroup.visible = false;
      return;
    }

    const sign = st.cutInvert ? -1 : 1;
    const n = this.cutPlane.normal;
    if (st.cutAxis === 'z') n.set(0, 0, -1 * sign);
    else if (st.cutAxis === 'x') n.set(-1 * sign, 0, 0);
    else if (st.cutAxis === 'y') n.set(0, -1 * sign, 0);
    else n.set(-0.62 * sign, -0.45 * sign, -0.64 * sign).normalize();

    // Map cutPosition (-1..1) across specimen span (-0.85..0.85)
    const offset = st.cutPosition * 0.92;
    this.cutPlane.constant = offset;

    // Align visual guide ring to the exact mathematical plane
    this.cutGuideGroup.visible = true;
    this.cutGuideGroup.position.copy(n).multiplyScalar(-offset);
    this.cutGuideGroup.position.y += 0.12;
    _quat.setFromUnitVectors(_v3a.set(0, 0, 1), n);
    this.cutGuideGroup.quaternion.copy(_quat);
  }

  private applyLayerVisibilityToRig(rig: SpecimenRig): void {
    const iso = this.state.isolatedLayer;
    const isVisible = (id: MineralLayerId) =>
      iso !== null ? iso === id : this.state.layerVisibility[id];

    rig.shells.basalt.visible = isVisible('basalt');
    rig.shells.celadonite.visible = isVisible('celadonite');
    rig.shells.agate.visible = isVisible('agate');
    rig.shells.chalcedony.visible = isVisible('chalcedony');
    rig.shells.milky_quartz.visible = isVisible('milky_quartz');

    const amethystVis = isVisible('amethyst');
    rig.amethystBatches.forEach((b) => {
      b.mesh.visible = amethystVis;
    });

    const accVis = isVisible('accessories');
    if (rig.calciteMesh) rig.calciteMesh.visible = accVis;
    if (rig.goethiteMesh) rig.goethiteMesh.visible = accVis;
  }

  /**
   * Smooth, continuous geological formation progression (0.0 -> 1.0) across all 5 stages
   * with zero abrupt popping when scrubbing forwards or backwards.
   */
  private applyGeologicTimeToRig(rig: SpecimenRig, t: number, force = false): void {
    if (!force && Math.abs(t - rig.lastGeoTimeApplied) < 0.0008) return;
    rig.lastGeoTimeApplied = t;

    const smooth = (edge0: number, edge1: number, x: number) => {
      const k = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
      return k * k * (3 - 2 * k);
    };

    const iso = this.state.isolatedLayer;
    const layerAllowed = (id: MineralLayerId) =>
      iso !== null ? iso === id : this.state.layerVisibility[id];

    // Stage 1 (0.00 - 0.20): Basalt volcanic cavity solidifies + cools
    const basaltGrowth = 0.84 + 0.16 * smooth(0.0, 0.18, t);
    rig.shells.basalt.visible = layerAllowed('basalt');
    rig.shells.basalt.scale.setScalar(basaltGrowth);
    this.sharedUniforms.uVolcanicGlow.value =
      t < 0.22 ? Math.sin(THREE.MathUtils.clamp(t / 0.22, 0, 1) * Math.PI) * 0.95 : 0.0;

    // Stage 2 (0.20 - 0.38): Celadonite green mineral lining deposits
    const celT = smooth(0.18, 0.36, t);
    rig.shells.celadonite.visible = layerAllowed('celadonite') && celT > 0.01;
    rig.shells.celadonite.scale.setScalar(0.91 + 0.09 * celT);

    // Stage 3 (0.38 - 0.60): Silica Agate bands + Botryoidal Chalcedony
    const agateT = smooth(0.35, 0.52, t);
    rig.shells.agate.visible = layerAllowed('agate') && agateT > 0.01;
    rig.shells.agate.scale.setScalar(0.92 + 0.08 * agateT);

    const chalT = smooth(0.47, 0.62, t);
    rig.shells.chalcedony.visible = layerAllowed('chalcedony') && chalT > 0.01;
    rig.shells.chalcedony.scale.setScalar(0.93 + 0.07 * chalT);

    // Stage 4 (0.60 - 0.78): Milky quartz nucleation bed + embryonic crystal nuclei
    const milkyT = smooth(0.58, 0.72, t);
    rig.shells.milky_quartz.visible = layerAllowed('milky_quartz') && milkyT > 0.01;
    rig.shells.milky_quartz.scale.setScalar(0.94 + 0.06 * milkyT);

    // Stage 4 -> 5 (0.64 - 1.00): Continuous radial crystal nucleation & amethyst tip elongation
    const crystalPhase = THREE.MathUtils.clamp((t - 0.62) / 0.38, 0, 1);
    this.sharedUniforms.uGrowthColorMix.value = smooth(0.72, 0.98, t);

    const amethystVisible = layerAllowed('amethyst') && crystalPhase > 0.005;
    for (const batch of rig.amethystBatches) {
      batch.mesh.visible = amethystVisible;
      if (!amethystVisible) continue;

      for (let i = 0; i < batch.records.length; i++) {
        const rec = batch.records[i];
        // Stagger each crystal's nucleation slightly so growth feels organic and living
        const localT = smooth(rec.nucleationDelay * 0.45, 0.65 + rec.nucleationDelay * 0.35, crystalPhase);
        const sx = rec.scale.x * (0.18 + 0.82 * Math.pow(localT, 0.7));
        const sy = rec.scale.y * localT;
        const sz = rec.scale.z * (0.18 + 0.82 * Math.pow(localT, 0.7));
        if (localT < 0.002) {
          _scale.set(0.0001, 0.0001, 0.0001);
        } else {
          _scale.set(sx, sy, sz);
        }
        _mat4.compose(rec.position, rec.quaternion, _scale);
        batch.mesh.setMatrixAt(i, _mat4);
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
    }

    // Late-stage accessory Calcite & Goethite crystallization (0.86 - 1.00)
    const accPhase = smooth(0.86, 1.0, t);
    const accAllowed = layerAllowed('accessories') && accPhase > 0.01;
    if (rig.calciteMesh) {
      rig.calciteMesh.visible = accAllowed;
      if (accAllowed) {
        const recs = rig.data.accessoryInstances.filter((a) => a.kind === 'calcite');
        recs.forEach((rec, i) => {
          _scale.copy(rec.scale).multiplyScalar(accPhase);
          _mat4.compose(rec.position, rec.quaternion, _scale);
          rig.calciteMesh!.setMatrixAt(i, _mat4);
        });
        rig.calciteMesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (rig.goethiteMesh) {
      rig.goethiteMesh.visible = accAllowed;
      if (accAllowed) {
        const recs = rig.data.accessoryInstances.filter((a) => a.kind === 'goethite');
        recs.forEach((rec, i) => {
          _scale.copy(rec.scale).multiplyScalar(accPhase);
          _mat4.compose(rec.position, rec.quaternion, _scale);
          rig.goethiteMesh!.setMatrixAt(i, _mat4);
        });
        rig.goethiteMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private updateCrystalLOD(rig: SpecimenRig): void {
    const dist = this.camera.position.distanceTo(rig.root.position);
    const wantHigh = dist < 3.65 || this.state.loupeEnabled;
    if (wantHigh === rig.isHighLod) return;

    rig.isHighLod = wantHigh;
    const sourceGeos = wantHigh ? rig.data.crystalArchetypesHigh : rig.data.crystalArchetypesLow;
    rig.amethystBatches.forEach((batch) => {
      batch.mesh.geometry = sourceGeos[batch.archetypeIndex];
    });
  }

  private updateExplodedLayers(rig: SpecimenRig, factor: number): void {
    // Smooth concentric Z-fan separation so the user can inspect each layer independently
    const offsets: Record<keyof SpecimenRig['shells'], number> = {
      basalt: -0.46,
      celadonite: -0.22,
      agate: 0.0,
      chalcedony: 0.22,
      milky_quartz: 0.42,
    };
    (Object.keys(offsets) as (keyof SpecimenRig['shells'])[]).forEach((key) => {
      rig.shells[key].position.z = offsets[key] * factor;
    });
    const crystalZ = 0.62 * factor;
    rig.amethystBatches.forEach((b) => {
      b.mesh.position.z = crystalZ;
    });
    if (rig.calciteMesh) rig.calciteMesh.position.z = crystalZ + 0.12 * factor;
    if (rig.goethiteMesh) rig.goethiteMesh.position.z = crystalZ + 0.04 * factor;
  }

  private applyResize = (): void => {
    if (this.disposed || !this.renderer || !this.camera) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const pr = computeBudgetPixelRatio(
      w,
      h,
      this.activeQuality,
      this.adaptiveScale,
      this.isSoftwareGl
    );
    if (this.pipeline) {
      this.pipeline.resize(w, h, pr);
    } else {
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
    }
  };

  private getPickableObjects(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    const addRig = (rig: SpecimenRig | null) => {
      if (!rig) return;
      Object.values(rig.shells).forEach((m) => {
        if (m.visible) list.push(m);
      });
      rig.amethystBatches.forEach((b) => {
        if (b.mesh.visible) list.push(b.mesh);
      });
      if (rig.calciteMesh?.visible) list.push(rig.calciteMesh);
      if (rig.goethiteMesh?.visible) list.push(rig.goethiteMesh);
    };
    addRig(this.primaryRig);
    if (this.state.compareEnabled) addRig(this.compareRig);
    return list;
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.updatePointerNdc(e);
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    const now = performance.now();
    // Throttle raycast to ~30Hz for smooth interactive lamps & tweezers hover
    if (now - this.lastHoverRaycast < 32) return;
    this.lastHoverRaycast = now;

    const needsRaycast =
      this.state.tweezersEnabled ||
      this.state.rakingLightEnabled ||
      this.state.uvLightEnabled;
    if (!needsRaycast) {
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.getPickableObjects(), false);
    const validHit = hits.find((hit) => {
      if (!this.state.cutEnabled) return true;
      return this.cutPlane.distanceToPoint(hit.point) >= -0.01;
    });

    if (validHit) {
      this.hoverPointWorld.copy(validHit.point);
      const layerId = validHit.object.userData?.layerId as MineralLayerId | undefined;
      if (this.state.tweezersEnabled && layerId) {
        this.renderer.domElement.style.cursor = 'pointer';
        this.callbacks.onHoverMineral(layerId);
      } else {
        this.renderer.domElement.style.cursor = 'crosshair';
        this.callbacks.onHoverMineral(null);
      }
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverMineral(null);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dragDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dragDist > 6) return; // Dragging orbits camera, not click

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.getPickableObjects(), false);
    const validHit = hits.find((hit) => {
      if (!this.state.cutEnabled) return true;
      return this.cutPlane.distanceToPoint(hit.point) >= -0.01;
    });

    if (!validHit) {
      if (this.state.tweezersEnabled) {
        this.pickMarker.visible = false;
        this.callbacks.onSelectMineral(null);
      }
      return;
    }

    const layerId = validHit.object.userData?.layerId as MineralLayerId | undefined;
    if (!layerId) return;

    // Position precision highlight ring flush at picked mineral facet
    this.pickMarker.visible = true;
    this.pickMarker.position.copy(validHit.point);
    if (validHit.face) {
      _v3a.copy(validHit.face.normal).transformDirection(validHit.object.matrixWorld).normalize();
      this.pickMarker.position.addScaledVector(_v3a, 0.012);
      this.pickMarker.lookAt(_v3b.copy(this.pickMarker.position).add(_v3a));
    }

    let crystalArchetype: string | undefined;
    let estimatedSizeMm: number | undefined;
    if (layerId === 'amethyst' && typeof validHit.instanceId === 'number' && this.primaryRig) {
      const archIdx = (validHit.object.userData.archetypeIndex as number) ?? 0;
      crystalArchetype = ARCHETYPE_NAMES[archIdx % ARCHETYPE_NAMES.length];
      const batch = this.primaryRig.amethystBatches[archIdx];
      const rec = batch?.records[validHit.instanceId];
      if (rec) estimatedSizeMm = rec.sizeMm;
    }

    const cmScale = 15.2;
    this.callbacks.onSelectMineral({
      layerId,
      instanceIndex: validHit.instanceId,
      crystalArchetype,
      estimatedSizeMm,
      isAccessoryCalcite: Boolean(validHit.object.userData.isAccessoryCalcite),
      localPointCm: {
        x: Math.round(validHit.point.x * cmScale * 10) / 10,
        y: Math.round((validHit.point.y + 0.78) * cmScale * 10) / 10,
        z: Math.round(validHit.point.z * cmScale * 10) / 10,
      },
    });
  };

  private onVisibilityChange = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused && !this.disposed) {
      this.lastFrameTimestamp = performance.now();
      this.scheduleNextFrame();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.isPaused = true;
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.isPaused = false;
    this.callbacks.onContextLost(false);
    this.refreshShadows();
    this.scheduleNextFrame();
  };

  private updateScaleBar(now: number): void {
    if (now - this.lastScaleUpdate < 120) return;
    this.lastScaleUpdate = now;

    const w = this.container.clientWidth;
    if (w < 10) return;

    // 1 local unit = 15.2 cm -> 1 cm = 1 / 15.2 units
    const unitPerCm = 1 / 15.2;
    const center = this.controls.target;
    _v3a.copy(center);
    // Compute screen-right vector at target
    _v3b.set(1, 0, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(unitPerCm);
    _v3c.copy(center).add(_v3b);

    _v3a.project(this.camera);
    _v3c.project(this.camera);
    const pxPerCm = Math.abs(_v3c.x - _v3a.x) * (w * 0.5);
    if (!Number.isFinite(pxPerCm) || pxPerCm < 0.5) return;

    const candidates = [0.2, 0.5, 1, 2, 5, 10, 20];
    let bestCm = 5;
    for (const cm of candidates) {
      const px = cm * pxPerCm;
      if (px >= 56 && px <= 160) {
        bestCm = cm;
        break;
      }
      if (px < 56) bestCm = cm;
    }

    const pixels = Math.round(THREE.MathUtils.clamp(bestCm * pxPerCm, 44, 180));
    const label = bestCm < 1 ? `${Math.round(bestCm * 10)} mm` : `${bestCm} cm`;
    this.callbacks.onScaleBarUpdate({ label, pixels, realCm: bestCm });
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.isPaused) return;
    this.frameId = requestAnimationFrame(this.tick);
  }

  /** Software-WebGL GPU fence pacing so headless/CPU WebGL never stalls the main thread */
  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed || this.isPaused) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 75);
        }
      };
      this.frameId = window.setTimeout(poll, 8);
    } else {
      this.frameId = window.setTimeout(cb, 85);
    }
  }

  private tick = (now: number): void => {
    if (this.disposed || this.isPaused) return;

    if (!this.isVisibleInViewport) {
      this.frameId = window.setTimeout(() => this.scheduleNextFrame(), 250);
      return;
    }

    const rawDt = (now - this.lastFrameTimestamp) / 1000;
    this.lastFrameTimestamp = now;
    const dt = THREE.MathUtils.clamp(rawDt, 1 / 120, 0.08);
    this.elapsedSeconds += dt;

    // 1. Geologic Time Playback
    if (this.state.geologicPlaying) {
      const speed = this.prefersReducedMotion ? 0.045 : 0.085;
      let nextT = this.state.geologicTime + dt * speed;
      if (nextT >= 1.0) {
        nextT = 1.0;
        this.state.geologicPlaying = false;
      }
      this.state.geologicTime = nextT;
      if (this.primaryRig) this.applyGeologicTimeToRig(this.primaryRig, nextT);
      if (this.compareRig) this.applyGeologicTimeToRig(this.compareRig, nextT);
      this.callbacks.onGeologicTimeTick(nextT);
    }

    // 2. Smooth Camera Transitions & Loupe FOV damping
    if (this.cameraTransitionActive) {
      const k = 5.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetCamPos.x, k, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetCamPos.y, k, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetCamPos.z, k, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.targetCamLook.x, k, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.targetCamLook.y, k, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.targetCamLook.z, k, dt);
      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.015 &&
        this.controls.target.distanceTo(this.targetCamLook) < 0.012
      ) {
        this.cameraTransitionActive = false;
      }
    }

    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.targetFov, 7.5, dt);
      this.camera.updateProjectionMatrix();
    }

    this.controls.update();

    // 3. Smooth Lighting & Atmosphere Transitions (~3.5s silky studio transitions)
    const lightLambda = 2.6;
    this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, this.targetKeyIntensity, lightLambda, dt);
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, this.targetFillIntensity, lightLambda, dt);
    this.rimLight.intensity = THREE.MathUtils.damp(this.rimLight.intensity, this.targetRimIntensity, lightLambda, dt);
    if (this.areaLight) {
      const targetArea = this.targetUV > 0.5 ? 0.12 : this.targetEnvIntensity * 2.0;
      this.areaLight.intensity = THREE.MathUtils.damp(this.areaLight.intensity, targetArea, lightLambda, dt);
    }

    this.currentBgColor.lerp(this.targetBgColor, 1 - Math.exp(-2.4 * dt));
    this.scene.background = this.currentBgColor;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.currentBgColor);
    }

    this.sharedUniforms.uUVIntensity.value = THREE.MathUtils.damp(
      this.sharedUniforms.uUVIntensity.value,
      this.targetUV,
      4.5,
      dt
    );
    this.sharedUniforms.uTransStrength.value = THREE.MathUtils.damp(
      this.sharedUniforms.uTransStrength.value,
      this.targetTrans,
      4.5,
      dt
    );
    this.sharedUniforms.uTime.value = this.elapsedSeconds;

    // 4. Interactive Optical Instruments Tracking
    // Raking light sweeps obliquely across specimen based on cursor position
    const targetRaking = this.state.rakingLightEnabled ? 11.5 : 0.0;
    this.rakingLight.intensity = THREE.MathUtils.damp(this.rakingLight.intensity, targetRaking, 7.0, dt);
    if (this.rakingLight.intensity > 0.05) {
      // Position raking lamp perpendicular to camera right vector for dramatic grazing relief
      _v3a.set(1, 0, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(2.4);
      _v3b.set(0, 1, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(0.55 + this.pointerNdc.y * 0.8);
      this.rakingLight.position.copy(this.controls.target).add(_v3a).add(_v3b);
      this.rakingTarget.position.lerp(this.hoverPointWorld, 1 - Math.exp(-10 * dt));
    }

    // Transillumination backlight positioned directly behind specimen opposite camera
    const targetTransLight = this.state.transilluminationEnabled
      ? 6.5 * this.state.transilluminationStrength
      : 0.0;
    this.transLight.intensity = THREE.MathUtils.damp(this.transLight.intensity, targetTransLight, 6.0, dt);
    this.sharedUniforms.uBacklightPos.value.copy(this.transLight.position);

    // Virtual UV 365 nm lamp cone tracks cursor over specimen
    const targetUVSpot = this.targetUV > 0.5 ? 10.5 : 0.0;
    this.uvSpotLight.intensity = THREE.MathUtils.damp(this.uvSpotLight.intensity, targetUVSpot, 7.0, dt);
    if (this.uvSpotLight.intensity > 0.05) {
      this.uvSpotLight.position.copy(this.camera.position).lerp(this.controls.target, 0.25);
      this.uvTarget.position.lerp(this.hoverPointWorld, 1 - Math.exp(-11 * dt));
      this.sharedUniforms.uUVSpotPos.value.copy(this.uvTarget.position);
      this.sharedUniforms.uUVSpotRadius.value = this.state.lightPreset === 'uv_chamber' ? 1.45 : 0.72;
    }

    // 5. Exploded layers & Compare specimen smooth positioning
    this.currentExplode = THREE.MathUtils.damp(this.currentExplode, this.state.explodeFactor, 6.0, dt);
    const targetCompareX = this.state.compareEnabled ? 0.98 : 0.0;
    this.currentCompareOffset = THREE.MathUtils.damp(this.currentCompareOffset, targetCompareX, 5.5, dt);

    if (this.primaryRig) {
      this.primaryRig.root.position.x = -this.currentCompareOffset;
      this.updateExplodedLayers(this.primaryRig, this.currentExplode);
      this.updateCrystalLOD(this.primaryRig);
    }
    if (this.compareRig) {
      this.compareRig.root.position.x = this.currentCompareOffset;
      this.updateExplodedLayers(this.compareRig, this.currentExplode);
      this.updateCrystalLOD(this.compareRig);
    }

    // 6. Render Frame & Adaptive Resolution Scaling
    const t0 = performance.now();
    this.pipeline.setExposure(this.targetExposure);
    this.pipeline.setTime(this.elapsedSeconds);
    this.pipeline.render();
    const renderMs = performance.now() - t0;

    if (!this.isSoftwareGl) {
      this.frameTimeEma = this.frameTimeEma * 0.92 + renderMs * 0.08;
      if (now - this.lastResAdjustTime > 1200) {
        if (this.frameTimeEma > 24 && this.adaptiveScale > 0.65) {
          this.adaptiveScale = Math.max(0.65, this.adaptiveScale * 0.9);
          this.lastResAdjustTime = now;
          this.applyResize();
        } else if (this.frameTimeEma < 17 && this.adaptiveScale < 1.0) {
          this.adaptiveScale = Math.min(1.0, this.adaptiveScale * 1.04);
          this.lastResAdjustTime = now;
          this.applyResize();
        }
      }
    }

    this.updateScaleBar(now);

    if (this.isSoftwareGl) {
      this.afterSoftwareDraw(() => this.scheduleNextFrame());
    } else {
      this.scheduleNextFrame();
    }
  };

  public capturePhotograph(): string | null {
    if (!this.renderer || !this.pipeline) return null;
    this.pipeline.render();
    try {
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.envRegenTimer !== null) window.clearTimeout(this.envRegenTimer);

    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();

    if (this.renderer?.domElement) {
      const c = this.renderer.domElement;
      c.removeEventListener('pointerdown', this.onPointerDown);
      c.removeEventListener('pointermove', this.onPointerMove);
      c.removeEventListener('pointerup', this.onPointerUp);
      c.removeEventListener('webglcontextlost', this.handleContextLost);
      c.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.primaryRig?.dispose();
    this.compareRig?.dispose();
    this.rulerDisposables.forEach((fn) => fn());
    this.envMap?.dispose();
    this.areaLight?.dispose();
    this.controls?.dispose();
    this.pipeline?.dispose();

    if (this.studioFloor) {
      this.studioFloor.geometry.dispose();
      (this.studioFloor.material as THREE.Material).dispose();
    }
    this.cutGuideGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    if (this.pickMarker) {
      this.pickMarker.geometry.dispose();
      (this.pickMarker.material as THREE.Material).dispose();
    }

    this.renderer?.dispose();
    if (this.renderer?.domElement && this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

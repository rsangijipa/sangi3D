import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import {
  CAMERA_STATIONS,
  LAYER_INTERACTIVE,
  LIGHTING_PRESETS,
  QUALITY_PROFILE_SPECS,
  STONE_ARCHETYPES,
  WORKSPACE_BOUNDS,
} from './config.ts';
import { buildSanctuaryEnvironment, type EnvironmentRig } from './environment.ts';
import { buildStoneAsset, type StoneAssetBundle } from './stoneFactory.ts';
import { PhysicsWorldManager } from './physics.ts';
import { ProceduralAudioEngine } from './audio.ts';
import { AdaptiveQualityController, detectHardwareGpu } from './quality.ts';
import type {
  AccessibilitySettings,
  ActionState,
  AudioSettings,
  CameraStationId,
  GallerySnapshot,
  LightingPresetId,
  PerformanceStats,
  QualityProfileId,
  QualitySetting,
  SerializedStone,
  SimulationParams,
  StabilityFeedback,
  StoneArchetypeId,
  StoneSelectionInfo,
} from './types.ts';

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _quatB = new THREE.Quaternion();
const _eulerA = new THREE.Euler();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * Single combined final post-processing shader:
 * ACES-balanced warmth/contrast grading + sRGB output + subtle vignette.
 */
const FinalGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uWarmth: { value: 0.03 },
    uContrast: { value: 1.03 },
    uVignette: { value: 0.18 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uVignette;
    varying vec2 vUv;

    vec3 linearToSrgb(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      col.r *= (1.0 + uWarmth);
      col.b *= (1.0 - uWarmth * 0.8);
      col = (col - 0.5) * uContrast + 0.5;
      col = clamp(col, 0.0, 1.0);
      float dist = length(vUv - 0.5);
      col *= (1.0 - smoothstep(0.35, 0.85, dist) * uVignette);
      gl_FragColor = vec4(linearToSrgb(col), tex.a);
    }
  `,
};

interface StoneEntity {
  id: string;
  archetypeId: StoneArchetypeId;
  seed: number;
  mesh: THREE.Mesh;
  asset: StoneAssetBundle;
  zone: 'margem' | 'plataforma' | 'galeria';
  localState: 'repouso' | 'equilibrada' | 'tombada';
}

interface UndoSnapshot {
  stones: SerializedStone[];
  description: string;
}

export interface EngineCallbacks {
  onStatusMessage: (msg: string, tone?: 'info' | 'warning') => void;
  onActionStateChange: (state: ActionState) => void;
  onSelectionChange: (info: StoneSelectionInfo | null) => void;
  onStabilityChange: (stability: StabilityFeedback) => void;
  onUndoCountChange: (count: number) => void;
  onPerfUpdate: (stats: PerformanceStats) => void;
  onContextLost: (lost: boolean) => void;
  onStonesCommitted: (stones: SerializedStone[]) => void;
}

export class ExperienceEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradingPass: ShaderPass | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private envRig!: EnvironmentRig;
  private physics!: PhysicsWorldManager;
  private audio: ProceduralAudioEngine;
  private qualityCtrl: AdaptiveQualityController;

  private stones = new Map<string, StoneEntity>();
  private stoneMeshes: THREE.Mesh[] = [];
  private undoStack: UndoSnapshot[] = [];
  private maxUndo = 20;

  // Assistente visual helpers (plumb line + support ring + selection ring)
  private selectionRing!: THREE.Mesh;
  private assistGroup!: THREE.Group;
  private plumbLine!: THREE.Line;
  private supportRing!: THREE.Mesh;
  private supportRingMat!: THREE.MeshBasicMaterial;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private actionState: ActionState = 'idle';
  private isDraggingStone = false;
  private activePointerId: number | null = null;
  private dragOffsetXZ = new THREE.Vector2();
  private heldHeightOffset = 0;
  private beforeManipSnapshot: SerializedStone[] | null = null;
  private lastHoverRaycast = 0;

  // Camera transition state
  private cameraFlyActive = false;
  private targetCamPos = new THREE.Vector3();
  private targetCamLook = new THREE.Vector3();

  // Lighting transition state
  private currentLightingId: LightingPresetId = 'manha';
  private targetLightingId: LightingPresetId = 'manha';
  private lightingBlend = 1.0;

  // Simulation & accessibility state
  private simParams: SimulationParams;
  private accSettings: AccessibilitySettings;
  private paused = false;
  private contextLost = false;
  private disposed = false;
  private shadowDirty = true;
  private lastPerfEmit = 0;
  private lastStatusCheck = 0;

  // Loop timing
  private frameId = 0;
  private isTimeoutFrame = false;
  private clock = new THREE.Clock();
  private elapsed = 0;

  // Bound event handlers for deterministic cleanup
  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onPointerCancelBound: (e: PointerEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onVisibilityChangeBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(options: {
    container: HTMLElement;
    initialStones: SerializedStone[];
    initialGallery: GallerySnapshot[];
    initialLighting: LightingPresetId;
    initialSim: SimulationParams;
    initialAudio: AudioSettings;
    initialQuality: QualitySetting;
    initialAccessibility: AccessibilitySettings;
    callbacks: EngineCallbacks;
  }) {
    this.container = options.container;
    this.callbacks = options.callbacks;
    this.simParams = { ...options.initialSim };
    this.accSettings = { ...options.initialAccessibility };
    this.currentLightingId = options.initialLighting;
    this.targetLightingId = options.initialLighting;

    const gpu = detectHardwareGpu();
    this.qualityCtrl = new AdaptiveQualityController(gpu, options.initialQuality);
    this.audio = new ProceduralAudioEngine(options.initialAudio);

    this.onResizeBound = () => this.handleResize();
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onPointerCancelBound = (e) => this.handlePointerCancel(e);
    this.onContextMenuBound = (e) => {
      if (this.isDraggingStone) {
        e.preventDefault();
        this.cancelManipulation();
      }
    };
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onVisibilityChangeBound = () => this.handleVisibilityChange();
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.callbacks.onContextLost(true);
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.callbacks.onContextLost(false);
      this.rebuildComposer();
      this.shadowDirty = true;
    };

    this.initScene(options.initialStones, options.initialGallery);
  }

  private initScene(
    initialStones: SerializedStone[],
    initialGallery: GallerySnapshot[],
  ): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const spec = QUALITY_PROFILE_SPECS[this.qualityCtrl.activeProfile];

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_PRESETS[this.currentLightingId].exposure;
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.qualityCtrl.getEffectivePixelRatio(width, height));

    this.renderer.shadowMap.enabled =
      spec.shadowsEnabled && !this.qualityCtrl.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const preset = LIGHTING_PRESETS[this.currentLightingId];
    this.scene.fog = new THREE.FogExp2(preset.fogHex, preset.fogDensity);
    this.scene.background = new THREE.Color(preset.skyHorizonHex);

    // Studio RoomEnvironment PMREM for physical reflections on bronze, wet pebbles & water
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Camera & OrbitControls
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.12, 110);
    const station = CAMERA_STATIONS.geral;
    this.camera.position.set(...station.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...station.target);
    this.controls.enableDamping = !this.qualityCtrl.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 0.95;
    this.controls.maxDistance = 8.5;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.65;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.8;
    this.controls.addEventListener('start', () => {
      // Never fight manual user camera movement
      this.cameraFlyActive = false;
    });
    this.controls.update();

    // Three-point natural lighting rig (1 shadow caster for optimal performance)
    this.hemiLight = new THREE.HemisphereLight(
      preset.hemiSkyHex,
      preset.hemiGroundHex,
      preset.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(preset.sunColorHex, preset.sunIntensity);
    this.sunLight.position.set(...preset.sunPosition);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 26;
    const d = 5.4;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(preset.rimColorHex, preset.rimIntensity);
    this.rimLight.position.set(-4.5, 4.0, -5.5);
    this.scene.add(this.rimLight);

    // Environment
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.envRig = buildSanctuaryEnvironment(anisotropy);
    this.scene.add(this.envRig.group);
    this.envRig.syncGalleryMiniatures(initialGallery);

    // Assist & Selection Visualizers (non-shadowing, noAO)
    this.buildAssistVisualizers();

    // Physics & initial stones
    this.physics = new PhysicsWorldManager(this.simParams);
    this.loadStonesFromData(initialStones);

    // Apply initial lighting to sky/water
    this.applyInterpolatedLighting(preset, preset, 1.0);

    // Build post-processing composer on GPU
    this.rebuildComposer();

    // Pre-compile shaders on real GPU
    if (!this.qualityCtrl.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResizeBound);
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerCancelBound);
    dom.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
    dom.addEventListener('webglcontextlost', this.onContextLostBound);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.emitPerfStats();
    this.clock.start();
    this.scheduleNextTick();
  }

  private buildAssistVisualizers(): void {
    const selGeo = new THREE.RingGeometry(0.16, 0.185, 36);
    selGeo.rotateX(-Math.PI / 2);
    const selMat = new THREE.MeshBasicMaterial({
      color: '#e5d4b3',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.selectionRing = new THREE.Mesh(selGeo, selMat);
    this.selectionRing.visible = false;
    this.selectionRing.userData.noAO = true;
    this.scene.add(this.selectionRing);

    this.assistGroup = new THREE.Group();
    this.assistGroup.visible = false;

    const plumbGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -1, 0),
    ]);
    const plumbMat = new THREE.LineBasicMaterial({
      color: '#e8dec9',
      transparent: true,
      opacity: 0.65,
    });
    this.plumbLine = new THREE.Line(plumbGeo, plumbMat);
    this.plumbLine.userData.noAO = true;
    this.assistGroup.add(this.plumbLine);

    const supGeo = new THREE.RingGeometry(0.055, 0.075, 32);
    supGeo.rotateX(-Math.PI / 2);
    this.supportRingMat = new THREE.MeshBasicMaterial({
      color: '#88b882',
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.supportRing = new THREE.Mesh(supGeo, this.supportRingMat);
    this.supportRing.userData.noAO = true;
    this.assistGroup.add(this.supportRing);

    this.scene.add(this.assistGroup);
  }

  private rebuildComposer(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
      this.gradingPass = null;
    }

    const spec = QUALITY_PROFILE_SPECS[this.qualityCtrl.activeProfile];
    if (this.qualityCtrl.isSoftwareGl || !spec.postProcessing) {
      return;
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pr = this.renderer.getPixelRatio();

    const rt = new THREE.WebGLRenderTarget(
      Math.floor(width * pr),
      Math.floor(height * pr),
      {
        type: THREE.HalfFloatType,
        samples: spec.msaaSamples,
      },
    );
    const composer = new EffectComposer(this.renderer, rt);
    composer.setPixelRatio(pr);
    composer.setSize(width, height);

    composer.addPass(new RenderPass(this.scene, this.camera));

    if (spec.bloomEnabled) {
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
        0.22,
        0.35,
        0.92,
      );
      composer.addPass(bloom);
      this.bloomPass = bloom;
    }

    const grading = new ShaderPass(FinalGradingShader);
    const preset = LIGHTING_PRESETS[this.targetLightingId];
    grading.uniforms.uWarmth.value = preset.gradeWarmth;
    grading.uniforms.uContrast.value = preset.gradeContrast;
    composer.addPass(grading);
    this.gradingPass = grading;

    this.composer = composer;
  }

  private loadStonesFromData(list: SerializedStone[]): void {
    this.clearAllStones();
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    for (const s of list) {
      this.createStoneEntity(s, anisotropy);
    }
    this.shadowDirty = true;
  }

  private createStoneEntity(s: SerializedStone, anisotropy = 4): StoneEntity {
    const archetype =
      STONE_ARCHETYPES[s.archetypeId] ?? STONE_ARCHETYPES.seixo_basalto;
    const asset = buildStoneAsset(archetype, s.seed, anisotropy);
    const mesh = new THREE.Mesh(asset.geometry, asset.material);
    mesh.position.set(...s.position);
    mesh.quaternion.set(...s.quaternion).normalize();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.layers.enable(LAYER_INTERACTIVE);
    mesh.userData.stoneId = s.id;

    this.scene.add(mesh);
    this.stoneMeshes.push(mesh);

    this.physics.addStone({
      id: s.id,
      hullVertices: asset.hullVertices,
      hullFaces: asset.hullFaces,
      massKg: asset.massKg,
      footprintRadius: asset.footprintRadius,
      position: mesh.position,
      quaternion: mesh.quaternion,
      onImpact: (intensity) => {
        this.audio.playStoneImpact(intensity, asset.massKg);
        this.shadowDirty = true;
      },
    });

    const entity: StoneEntity = {
      id: s.id,
      archetypeId: s.archetypeId,
      seed: s.seed,
      mesh,
      asset,
      zone: s.zone,
      localState: s.localState,
    };
    this.stones.set(s.id, entity);
    return entity;
  }

  private clearAllStones(): void {
    for (const ent of this.stones.values()) {
      this.scene.remove(ent.mesh);
      this.physics.removeStone(ent.id);
      ent.asset.dispose();
    }
    this.stones.clear();
    this.stoneMeshes = [];
    this.selectedId = null;
    this.hoveredId = null;
    this.isDraggingStone = false;
    this.selectionRing.visible = false;
    this.assistGroup.visible = false;
    this.callbacks.onSelectionChange(null);
    this.setActionState('idle');
  }

  public spawnStoneOnShore(archetypeId: StoneArchetypeId): void {
    this.audio.unlock();
    if (this.stones.size >= 16) {
      this.callbacks.onStatusMessage(
        'Limite de 16 pedras na bancada atingido. Reorganize ou reinicie.',
        'warning',
      );
      return;
    }

    this.pushUndo('Adicionar pedra na margem');
    const id = `stone-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`;
    const seed = Math.floor(Math.random() * 100000);
    const offsetZ = (Math.random() - 0.5) * 1.1;
    const offsetX = -2.55 + (Math.random() - 0.5) * 0.45;
    const serialized: SerializedStone = {
      id,
      archetypeId,
      seed,
      position: [offsetX, 0.34, 0.25 + offsetZ],
      quaternion: [0, Math.sin(Math.random() * Math.PI), 0, Math.cos(Math.random() * Math.PI)],
      zone: 'margem',
      localState: 'repouso',
    };
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const ent = this.createStoneEntity(serialized, anisotropy);
    this.selectStone(ent.id);
    this.shadowDirty = true;
    this.audio.playPickup(ent.asset.massKg);
    this.callbacks.onStatusMessage(
      `${STONE_ARCHETYPES[archetypeId].name} colocada na margem.`,
    );
    this.callbacks.onStonesCommitted(this.serializeStones());
  }

  public serializeStones(): SerializedStone[] {
    const out: SerializedStone[] = [];
    for (const ent of this.stones.values()) {
      out.push({
        id: ent.id,
        archetypeId: ent.archetypeId,
        seed: ent.seed,
        position: [
          Number(ent.mesh.position.x.toFixed(4)),
          Number(ent.mesh.position.y.toFixed(4)),
          Number(ent.mesh.position.z.toFixed(4)),
        ],
        quaternion: [
          Number(ent.mesh.quaternion.x.toFixed(4)),
          Number(ent.mesh.quaternion.y.toFixed(4)),
          Number(ent.mesh.quaternion.z.toFixed(4)),
          Number(ent.mesh.quaternion.w.toFixed(4)),
        ],
        zone: ent.zone,
        localState: ent.localState,
      });
    }
    return out;
  }

  private pushUndo(description: string): void {
    this.undoStack.push({
      stones: this.serializeStones(),
      description,
    });
    if (this.undoStack.length > this.maxUndo) {
      this.undoStack.shift();
    }
    this.callbacks.onUndoCountChange(this.undoStack.length);
  }

  public undo(): void {
    this.audio.unlock();
    if (this.isDraggingStone) {
      this.cancelManipulation();
      return;
    }
    const snap = this.undoStack.pop();
    if (!snap) {
      this.callbacks.onStatusMessage('Nenhuma ação anterior para desfazer.');
      return;
    }
    this.callbacks.onUndoCountChange(this.undoStack.length);
    this.loadStonesFromData(snap.stones);
    this.audio.playRotateTick();
    this.callbacks.onStatusMessage('Estado anterior restaurado.');
    this.callbacks.onStonesCommitted(this.serializeStones());
  }

  public resetStones(defaultStones: SerializedStone[]): void {
    this.audio.unlock();
    this.undoStack = [];
    this.callbacks.onUndoCountChange(0);
    this.loadStonesFromData(defaultStones);
    this.callbacks.onStatusMessage('Pedras devolvidas à posição inicial.');
    this.callbacks.onStonesCommitted(this.serializeStones());
  }

  public loadSavedStones(saved: SerializedStone[]): void {
    this.undoStack = [];
    this.callbacks.onUndoCountChange(0);
    this.loadStonesFromData(saved);
    this.callbacks.onStonesCommitted(this.serializeStones());
  }

  private setActionState(next: ActionState): void {
    if (this.actionState === next) return;
    this.actionState = next;
    this.callbacks.onActionStateChange(next);
  }

  private selectStone(id: string | null): void {
    this.selectedId = id;
    if (!id) {
      this.selectionRing.visible = false;
      this.assistGroup.visible = false;
      this.callbacks.onSelectionChange(null);
      this.callbacks.onStabilityChange({
        active: false,
        comOffsetMeters: 0,
        withinSupport: false,
        tiltDegrees: 0,
        massKg: 0,
        supportLabel: 'Sem seleção',
      });
      this.setActionState('idle');
      return;
    }
    const ent = this.stones.get(id);
    if (!ent) return;
    this.setActionState('selected');
    this.emitSelectionInfo(ent);
    this.updateSelectionRing(ent);
  }

  private emitSelectionInfo(ent: StoneEntity): void {
    const arch = STONE_ARCHETYPES[ent.archetypeId];
    _eulerA.setFromQuaternion(ent.mesh.quaternion, 'YXZ');
    this.callbacks.onSelectionChange({
      id: ent.id,
      name: arch.name,
      materialLabel: arch.materialLabel,
      massKg: ent.asset.massKg,
      zone: ent.zone,
      localState: ent.localState,
      rotationDeg: [
        Math.round(THREE.MathUtils.radToDeg(_eulerA.x)),
        Math.round(THREE.MathUtils.radToDeg(_eulerA.y)),
        Math.round(THREE.MathUtils.radToDeg(_eulerA.z)),
      ],
    });
  }

  private updateSelectionRing(ent: StoneEntity): void {
    this.selectionRing.visible = true;
    const minOff = this.physics.getLowestPointOffset(ent.id, ent.mesh.quaternion);
    this.selectionRing.position.set(
      ent.mesh.position.x,
      ent.mesh.position.y - minOff + 0.008,
      ent.mesh.position.z,
    );
    const scale = Math.max(0.8, ent.asset.footprintRadius * 5.2);
    this.selectionRing.scale.setScalar(scale);
  }

  /**
   * Rotates currently selected stone by small increment on X (pitch), Y (yaw), or Z (roll).
   */
  public rotateSelected(axis: 'x' | 'y' | 'z', direction: 1 | -1): void {
    this.audio.unlock();
    if (!this.selectedId) {
      this.callbacks.onStatusMessage('Selecione uma pedra primeiro para girá-la.');
      return;
    }
    const ent = this.stones.get(this.selectedId);
    if (!ent) return;

    if (!this.isDraggingStone) {
      this.pushUndo('Girar pedra');
    }

    const stepDeg = this.simParams.precision === 'fina' ? 4 : 15;
    const angleRad = THREE.MathUtils.degToRad(stepDeg * direction);

    _vec3A.set(
      axis === 'x' ? 1 : 0,
      axis === 'y' ? 1 : 0,
      axis === 'z' ? 1 : 0,
    );
    _quatA.setFromAxisAngle(_vec3A, angleRad);
    ent.mesh.quaternion.premultiply(_quatA).normalize();

    // Lift slightly if rotating in place so convex hull never clips floor
    if (!this.isDraggingStone) {
      const minOff = this.physics.getLowestPointOffset(ent.id, ent.mesh.quaternion);
      const minSupportY = ent.zone === 'margem' ? 0.145 : ent.zone === 'plataforma' ? 0.162 : 0.02;
      if (ent.mesh.position.y - minOff < minSupportY) {
        ent.mesh.position.y = minSupportY + minOff + 0.01;
      }
      this.physics.setStoneTransformDirect(ent.id, ent.mesh.position, ent.mesh.quaternion);
      this.callbacks.onStonesCommitted(this.serializeStones());
    } else {
      this.physics.setHeldTransform(ent.id, ent.mesh.position, ent.mesh.quaternion);
    }

    this.audio.playRotateTick();
    this.shadowDirty = true;
    this.emitSelectionInfo(ent);
    this.updateSelectionRing(ent);
    this.updateAssistForStone(ent);
  }

  /**
   * Moves selected stone cleanly to the center of the Balancing Plinth (keyboard/accessibility equivalent).
   */
  public moveSelectedToPlinth(): void {
    this.audio.unlock();
    if (!this.selectedId) {
      this.callbacks.onStatusMessage('Toque ou selecione uma pedra na margem primeiro.');
      return;
    }
    const ent = this.stones.get(this.selectedId);
    if (!ent) return;

    this.pushUndo('Mover pedra para a plataforma');

    // Compute highest resting stone surface near platform center
    let topY = 0.16;
    for (const other of this.stones.values()) {
      if (other.id === ent.id) continue;
      if (Math.hypot(other.mesh.position.x, other.mesh.position.z) < 0.55) {
        const box = new THREE.Box3().setFromObject(other.mesh);
        if (box.max.y > topY) topY = box.max.y;
      }
    }

    const lowest = this.physics.getLowestPointOffset(ent.id, ent.mesh.quaternion);
    ent.mesh.position.set(0, topY + lowest + 0.015, 0);
    ent.zone = 'plataforma';
    this.physics.setStoneTransformDirect(ent.id, ent.mesh.position, ent.mesh.quaternion);
    this.audio.playPickup(ent.asset.massKg);
    this.shadowDirty = true;
    this.emitSelectionInfo(ent);
    this.updateSelectionRing(ent);
    this.callbacks.onStatusMessage('Pedra posicionada sobre a plataforma.');
    this.callbacks.onStonesCommitted(this.serializeStones());
  }

  public adjustSelectedHeight(direction: 1 | -1): void {
    if (!this.selectedId) return;
    const step = this.simParams.precision === 'fina' ? 0.012 : 0.04;
    this.heldHeightOffset = THREE.MathUtils.clamp(
      this.heldHeightOffset + step * direction,
      -0.06,
      0.45,
    );
    const ent = this.stones.get(this.selectedId);
    if (ent && this.isDraggingStone) {
      this.positionHeldStoneAt(ent, ent.mesh.position.x, ent.mesh.position.z);
    }
  }

  public cancelManipulation(): void {
    if (!this.isDraggingStone || !this.selectedId) return;
    const ent = this.stones.get(this.selectedId);
    if (ent && this.beforeManipSnapshot) {
      const prev = this.beforeManipSnapshot.find((s) => s.id === ent.id);
      if (prev) {
        ent.mesh.position.set(...prev.position);
        ent.mesh.quaternion.set(...prev.quaternion);
        ent.zone = prev.zone;
        this.physics.releaseHold(ent.id);
        this.physics.setStoneTransformDirect(ent.id, ent.mesh.position, ent.mesh.quaternion);
      }
    }
    this.isDraggingStone = false;
    this.activePointerId = null;
    this.beforeManipSnapshot = null;
    this.controls.enabled = true;
    this.assistGroup.visible = false;
    this.setActionState('cancelled');
    this.callbacks.onStatusMessage('Ação cancelada — pedra restaurada.');
    if (ent) {
      this.emitSelectionInfo(ent);
      this.updateSelectionRing(ent);
    }
    this.setActionState('selected');
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.paused || this.contextLost) return;
    this.audio.unlock();

    if (e.button === 2 && this.isDraggingStone) {
      this.cancelManipulation();
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.layers.set(LAYER_INTERACTIVE);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.stoneMeshes, false);

    if (hits.length > 0) {
      const hitMesh = hits[0].object as THREE.Mesh;
      const stoneId = hitMesh.userData.stoneId as string;
      const ent = this.stones.get(stoneId);
      if (!ent) return;

      // Capture snapshot before manipulation for Cancel / Undo
      this.beforeManipSnapshot = this.serializeStones();
      this.selectStone(stoneId);
      this.isDraggingStone = true;
      this.activePointerId = e.pointerId;
      this.heldHeightOffset = 0.028;
      this.controls.enabled = false;
      this.cameraFlyActive = false;

      // Horizontal drag plane at stone's current height
      _dragPlane.set(new THREE.Vector3(0, 1, 0), -ent.mesh.position.y);
      if (this.raycaster.ray.intersectPlane(_dragPlane, _vec3A)) {
        this.dragOffsetXZ.set(
          ent.mesh.position.x - _vec3A.x,
          ent.mesh.position.z - _vec3A.z,
        );
      } else {
        this.dragOffsetXZ.set(0, 0);
      }

      this.physics.beginHold(stoneId);
      this.setActionState('manipulating');
      this.audio.playPickup(ent.asset.massKg);
      this.updateAssistForStone(ent);

      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
    } else {
      // Clicked empty environment -> deselect if any, let OrbitControls handle camera
      if (this.selectedId && !this.isDraggingStone) {
        this.selectStone(null);
      }
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.paused || this.contextLost) return;

    if (this.isDraggingStone && this.selectedId && e.pointerId === this.activePointerId) {
      const ent = this.stones.get(this.selectedId);
      if (!ent) return;

      this.updatePointerNdc(e.clientX, e.clientY);
      this.raycaster.layers.set(0);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      // Intersect drag plane at current stone height
      _dragPlane.set(new THREE.Vector3(0, 1, 0), -ent.mesh.position.y);
      if (this.raycaster.ray.intersectPlane(_dragPlane, _vec3A)) {
        const sensitivity = this.simParams.precision === 'fina' ? 0.45 : 1.0;
        const rawX = _vec3A.x + this.dragOffsetXZ.x;
        const rawZ = _vec3A.z + this.dragOffsetXZ.y;
        const nextX = THREE.MathUtils.lerp(ent.mesh.position.x, rawX, sensitivity);
        const nextZ = THREE.MathUtils.lerp(ent.mesh.position.z, rawZ, sensitivity);

        this.positionHeldStoneAt(ent, nextX, nextZ);
      }
      return;
    }

    // Hover feedback (throttled to ~20Hz)
    const now = performance.now();
    if (now - this.lastHoverRaycast < 50) return;
    this.lastHoverRaycast = now;

    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.layers.set(LAYER_INTERACTIVE);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.stoneMeshes, false);

    if (hits.length > 0) {
      const id = hits[0].object.userData.stoneId as string;
      this.hoveredId = id;
      this.renderer.domElement.style.cursor = 'grab';
    } else if (this.hoveredId) {
      this.hoveredId = null;
      this.renderer.domElement.style.cursor = 'default';
    }
  }

  private computeSupportUnder(
    ent: StoneEntity,
    x: number,
    z: number,
  ): {
    y: number;
    center: THREE.Vector3 | null;
    radius: number;
    label: string;
    valid: boolean;
  } {
    // Check if over water channel (invalid drop zone)
    if (z < -1.85 || x < WORKSPACE_BOUNDS.minX || x > WORKSPACE_BOUNDS.maxX || z > WORKSPACE_BOUNDS.maxZ) {
      return {
        y: 0.1,
        center: null,
        radius: 0,
        label: 'Fora da área de apoio',
        valid: false,
      };
    }

    // Raycast straight down from high above at (x, z) onto other stones & support surfaces
    const otherMeshes = this.stoneMeshes.filter((m) => m.userData.stoneId !== ent.id);
    const targets: THREE.Object3D[] = [...otherMeshes, ...this.envRig.supportMeshes];

    this.raycaster.layers.set(0);
    this.raycaster.set(new THREE.Vector3(x, 4.5, z), new THREE.Vector3(0, -1, 0));
    const downHits = this.raycaster.intersectObjects(targets, false);

    if (downHits.length > 0) {
      const hit = downHits[0];
      const hitStoneId = hit.object.userData.stoneId as string | undefined;
      if (hitStoneId) {
        const belowStone = this.stones.get(hitStoneId);
        if (belowStone) {
          return {
            y: hit.point.y,
            center: belowStone.mesh.position.clone(),
            radius: belowStone.asset.footprintRadius,
            label: `Sobre ${STONE_ARCHETYPES[belowStone.archetypeId].name}`,
            valid: true,
          };
        }
      }
      const surfMeta = this.envRig.supportLabels.get(hit.object);
      if (surfMeta) {
        return {
          y: hit.point.y,
          center: surfMeta.center.clone(),
          radius: surfMeta.radius,
          label: surfMeta.label,
          valid: true,
        };
      }
    }

    // Sand bank ground fallback
    return {
      y: 0.0,
      center: new THREE.Vector3(x, 0, z),
      radius: 0.5,
      label: 'Areia da margem',
      valid: true,
    };
  }

  private positionHeldStoneAt(ent: StoneEntity, targetX: number, targetZ: number): void {
    let x = THREE.MathUtils.clamp(targetX, WORKSPACE_BOUNDS.minX - 0.3, WORKSPACE_BOUNDS.maxX + 0.3);
    let z = THREE.MathUtils.clamp(targetZ, -2.2, WORKSPACE_BOUNDS.maxZ + 0.2);

    const support = this.computeSupportUnder(ent, x, z);

    // Optional Assistente de Encaixe gentle centering nudge when near a stone center
    if (this.simParams.assistEnabled && support.valid && support.center) {
      const dx = support.center.x - x;
      const dz = support.center.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.002 && dist < 0.055 && support.label.startsWith('Sobre ')) {
        x += dx * 0.28;
        z += dz * 0.28;
      }
    }

    const lowest = this.physics.getLowestPointOffset(ent.id, ent.mesh.quaternion);
    const clearance = this.simParams.precision === 'fina' ? 0.01 : this.heldHeightOffset;
    const y = THREE.MathUtils.clamp(
      support.y + lowest + clearance,
      0.08,
      WORKSPACE_BOUNDS.maxY,
    );

    ent.mesh.position.set(x, y, z);
    ent.zone = this.classifyZone(x);
    this.physics.setHeldTransform(ent.id, ent.mesh.position, ent.mesh.quaternion);
    this.updateSelectionRing(ent);
    this.updateAssistForStone(ent, support);
    this.emitSelectionInfo(ent);
    this.shadowDirty = true;
  }

  private updateAssistForStone(
    ent: StoneEntity,
    cachedSupport?: ReturnType<ExperienceEngine['computeSupportUnder']>,
  ): void {
    const support =
      cachedSupport ?? this.computeSupportUnder(ent, ent.mesh.position.x, ent.mesh.position.z);

    const stability = this.physics.evaluateStability(
      ent.id,
      ent.mesh.position,
      ent.mesh.quaternion,
      support.center,
      support.radius,
      support.label,
    );
    this.callbacks.onStabilityChange(stability);

    if (!this.simParams.assistEnabled || !this.isDraggingStone) {
      this.assistGroup.visible = false;
      return;
    }

    this.assistGroup.visible = true;
    const pos = ent.mesh.position;
    const dropY = support.y + 0.008;

    const linePos = this.plumbLine.geometry.attributes.position as THREE.BufferAttribute;
    linePos.setXYZ(0, pos.x, pos.y, pos.z);
    linePos.setXYZ(1, pos.x, dropY, pos.z);
    linePos.needsUpdate = true;

    this.supportRing.position.set(pos.x, dropY + 0.003, pos.z);
    this.supportRingMat.color.set(
      !support.valid
        ? '#d97b6c'
        : stability.withinSupport
          ? '#88b882'
          : '#e5a95c',
    );
  }

  private classifyZone(x: number): 'margem' | 'plataforma' | 'galeria' {
    if (x < -1.35) return 'margem';
    if (x > 1.85) return 'galeria';
    return 'plataforma';
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.isDraggingStone || e.pointerId !== this.activePointerId) return;
    this.finishManipulation();
  }

  private handlePointerCancel(e: PointerEvent): void {
    if (this.isDraggingStone && e.pointerId === this.activePointerId) {
      this.cancelManipulation();
    }
  }

  private finishManipulation(): void {
    const id = this.selectedId;
    if (!id) return;
    const ent = this.stones.get(id);
    if (!ent) return;

    try {
      if (this.activePointerId !== null) {
        this.renderer.domElement.releasePointerCapture(this.activePointerId);
      }
    } catch {
      // Ignore
    }

    const support = this.computeSupportUnder(ent, ent.mesh.position.x, ent.mesh.position.z);
    if (!support.valid) {
      this.cancelManipulation();
      this.callbacks.onStatusMessage(
        'Fora da área de apoio — posição restaurada.',
        'warning',
      );
      return;
    }

    // Commit snapshot to Undo stack before releasing to live rigid-body physics
    if (this.beforeManipSnapshot) {
      this.undoStack.push({
        stones: this.beforeManipSnapshot,
        description: `Mover ${STONE_ARCHETYPES[ent.archetypeId].name}`,
      });
      if (this.undoStack.length > this.maxUndo) {
        this.undoStack.shift();
      }
      this.callbacks.onUndoCountChange(this.undoStack.length);
    }

    this.beforeManipSnapshot = null;
    this.isDraggingStone = false;
    this.activePointerId = null;
    this.controls.enabled = true;
    this.assistGroup.visible = false;

    this.physics.releaseHold(ent.id);
    this.setActionState('committed');
    this.shadowDirty = true;
    this.callbacks.onStonesCommitted(this.serializeStones());
    this.setActionState('selected');
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.paused) return;
    if (
      document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement
    ) {
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.undo();
      return;
    }

    if (e.key === 'Escape' && this.isDraggingStone) {
      e.preventDefault();
      this.cancelManipulation();
      return;
    }

    if (!this.selectedId) return;

    switch (e.key.toLowerCase()) {
      case 'q':
        this.rotateSelected('y', 1);
        break;
      case 'e':
        this.rotateSelected('y', -1);
        break;
      case 'r':
        this.rotateSelected('x', 1);
        break;
      case 'f':
        this.rotateSelected('x', -1);
        break;
      case 'z':
        this.rotateSelected('z', 1);
        break;
      case 'c':
        this.rotateSelected('z', -1);
        break;
      case ' ':
        e.preventDefault();
        this.moveSelectedToPlinth();
        break;
    }
  }

  public flyToStation(stationId: CameraStationId): void {
    const st = CAMERA_STATIONS[stationId];
    this.targetCamPos.set(...st.position);
    this.targetCamLook.set(...st.target);
    if (this.accSettings.reducedMotion || this.qualityCtrl.isSoftwareGl) {
      this.camera.position.copy(this.targetCamPos);
      this.controls.target.copy(this.targetCamLook);
      this.controls.update();
      this.cameraFlyActive = false;
    } else {
      this.cameraFlyActive = true;
    }
  }

  public setLightingPreset(presetId: LightingPresetId): void {
    if (presetId === this.targetLightingId) return;
    this.currentLightingId = this.targetLightingId;
    this.targetLightingId = presetId;
    this.lightingBlend = this.accSettings.reducedMotion ? 1.0 : 0.0;
    if (this.lightingBlend >= 1.0) {
      const p = LIGHTING_PRESETS[presetId];
      this.applyInterpolatedLighting(p, p, 1.0);
    }
    this.shadowDirty = true;
  }

  private applyInterpolatedLighting(
    from: (typeof LIGHTING_PRESETS)[LightingPresetId],
    to: (typeof LIGHTING_PRESETS)[LightingPresetId],
    t: number,
  ): void {
    _colorA.set(from.skyTopHex).lerp(_colorB.set(to.skyTopHex), t);
    const skyTop = _colorA.clone();

    _colorA.set(from.skyHorizonHex).lerp(_colorB.set(to.skyHorizonHex), t);
    const skyHorizon = _colorA.clone();
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(skyHorizon);
    }

    _colorA.set(from.fogHex).lerp(_colorB.set(to.fogHex), t);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_colorA);
      this.scene.fog.density = THREE.MathUtils.lerp(from.fogDensity, to.fogDensity, t);
    }

    this.sunLight.color.set(from.sunColorHex).lerp(_colorB.set(to.sunColorHex), t);
    this.sunLight.intensity = THREE.MathUtils.lerp(from.sunIntensity, to.sunIntensity, t);
    _vec3A.set(...from.sunPosition);
    _vec3B.set(...to.sunPosition);
    this.sunLight.position.lerpVectors(_vec3A, _vec3B, t);

    this.hemiLight.color.set(from.hemiSkyHex).lerp(_colorB.set(to.hemiSkyHex), t);
    this.hemiLight.groundColor
      .set(from.hemiGroundHex)
      .lerp(_colorB.set(to.hemiGroundHex), t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(from.hemiIntensity, to.hemiIntensity, t);

    this.rimLight.color.set(from.rimColorHex).lerp(_colorB.set(to.rimColorHex), t);
    this.rimLight.intensity = THREE.MathUtils.lerp(from.rimIntensity, to.rimIntensity, t);

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      from.exposure,
      to.exposure,
      t,
    );

    _colorA.set(from.waterTintHex).lerp(_colorB.set(to.waterTintHex), t);
    const waterTint = _colorA.clone();

    _vec3C.copy(this.sunLight.position).normalize();
    this.envRig.applyLighting({
      skyTop,
      skyHorizon,
      sunDir: _vec3C,
      sunColor: this.sunLight.color,
      waterTint,
      lanternEmissive: THREE.MathUtils.lerp(from.lanternEmissive, to.lanternEmissive, t),
    });

    if (this.gradingPass) {
      this.gradingPass.uniforms.uWarmth.value = THREE.MathUtils.lerp(
        from.gradeWarmth,
        to.gradeWarmth,
        t,
      );
      this.gradingPass.uniforms.uContrast.value = THREE.MathUtils.lerp(
        from.gradeContrast,
        to.gradeContrast,
        t,
      );
    }
  }

  public updateSimulationParams(next: SimulationParams): void {
    this.simParams = { ...next };
    this.physics.updateParams(this.simParams);
    if (this.selectedId) {
      const ent = this.stones.get(this.selectedId);
      if (ent) this.updateAssistForStone(ent);
    }
  }

  public updateAudioSettings(next: AudioSettings): void {
    this.audio.updateSettings(next);
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public updateAccessibility(next: AccessibilitySettings): void {
    this.accSettings = { ...next };
  }

  public setQualitySetting(setting: QualitySetting): void {
    const changed = this.qualityCtrl.setSetting(setting);
    if (changed) {
      this.applyActiveQualityProfile();
    }
  }

  private applyActiveQualityProfile(): void {
    const spec = QUALITY_PROFILE_SPECS[this.qualityCtrl.activeProfile];
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(this.qualityCtrl.getEffectivePixelRatio(width, height));
    this.renderer.shadowMap.enabled =
      spec.shadowsEnabled && !this.qualityCtrl.isSoftwareGl;

    if (
      this.sunLight.shadow.mapSize.width !== spec.shadowMapSize &&
      this.renderer.shadowMap.enabled
    ) {
      this.sunLight.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    this.rebuildComposer();
    this.shadowDirty = true;
    this.emitPerfStats();
  }

  public syncGallery(snapshots: GallerySnapshot[]): void {
    this.envRig.syncGalleryMiniatures(snapshots);
    this.shadowDirty = true;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.audio.setPaused(paused);
    if (!paused) {
      this.clock.getDelta();
    }
  }

  private handleVisibilityChange(): void {
    if (document.hidden) {
      this.audio.setPaused(true);
    } else if (!this.paused) {
      this.audio.setPaused(false);
      this.clock.getDelta();
      this.scheduleNextTick();
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const pr = this.qualityCtrl.getEffectivePixelRatio(width, height);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height);

    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width * 0.5), Math.floor(height * 0.5));
    }
  }

  private emitPerfStats(): void {
    const metrics = this.qualityCtrl.getMetrics();
    this.callbacks.onPerfUpdate({
      fps: metrics.fps,
      p95FrameMs: metrics.p95FrameMs,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      activeProfile: this.qualityCtrl.activeProfile,
      detectedProfile: this.qualityCtrl.detectedProfile,
      isSoftwareGl: this.qualityCtrl.isSoftwareGl,
      resolutionScale: this.qualityCtrl.getResolutionScale(),
    });
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.qualityCtrl.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.isTimeoutFrame = false;
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            this.isTimeoutFrame = true;
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.isTimeoutFrame = true;
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.isTimeoutFrame = true;
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback if fenceSync unavailable
    }
    this.isTimeoutFrame = true;
    this.frameId = window.setTimeout(cb, 80);
  }

  private tick(): void {
    if (this.disposed) return;
    if (document.hidden || this.contextLost) {
      return;
    }

    const frameStart = performance.now();
    const dt = Math.min(0.05, this.clock.getDelta());

    if (!this.paused) {
      this.elapsed += dt;

      // 1. Physics fixed-timestep step
      this.physics.step(dt);

      // 2. Sync dynamic stone meshes from physics bodies
      for (const ent of this.stones.values()) {
        if (this.isDraggingStone && ent.id === this.selectedId) continue;
        this.physics.getBodyTransform(ent.id, _vec3A, _quatA);
        const moved =
          ent.mesh.position.distanceToSquared(_vec3A) > 1e-6 ||
          Math.abs(ent.mesh.quaternion.dot(_quatA)) < 0.99999;

        if (moved) {
          ent.mesh.position.copy(_vec3A);
          ent.mesh.quaternion.copy(_quatA);
          ent.zone = this.classifyZone(_vec3A.x);
          this.shadowDirty = true;
        }
      }

      // Periodically update stone local state ('equilibrada' vs 'tombada' vs 'repouso')
      if (this.elapsed - this.lastStatusCheck > 0.35) {
        this.lastStatusCheck = this.elapsed;
        for (const ent of this.stones.values()) {
          if (ent.zone === 'margem') {
            ent.localState = 'repouso';
          } else if (ent.mesh.position.y > 0.28) {
            ent.localState = 'equilibrada';
          } else {
            _vec3B.set(0, 1, 0).applyQuaternion(ent.mesh.quaternion);
            ent.localState = _vec3B.y < 0.6 ? 'tombada' : 'equilibrada';
          }
        }
        if (this.selectedId && !this.isDraggingStone) {
          const sel = this.stones.get(this.selectedId);
          if (sel) {
            this.updateSelectionRing(sel);
            this.emitSelectionInfo(sel);
          }
        }
      }

      // 3. Smooth camera station flight with exponential damping
      if (this.cameraFlyActive) {
        const dampAlpha = 1 - Math.exp(-4.5 * dt);
        this.camera.position.lerp(this.targetCamPos, dampAlpha);
        this.controls.target.lerp(this.targetCamLook, dampAlpha);
        if (
          this.camera.position.distanceToSquared(this.targetCamPos) < 0.0004 &&
          this.controls.target.distanceToSquared(this.targetCamLook) < 0.0004
        ) {
          this.camera.position.copy(this.targetCamPos);
          this.controls.target.copy(this.targetCamLook);
          this.cameraFlyActive = false;
        }
      }

      this.controls.update();

      // 4. Smooth lighting transition (~3.2s)
      if (this.lightingBlend < 1.0) {
        this.lightingBlend = Math.min(1.0, this.lightingBlend + dt / 3.2);
        const smoothT = this.lightingBlend * this.lightingBlend * (3 - 2 * this.lightingBlend);
        this.applyInterpolatedLighting(
          LIGHTING_PRESETS[this.currentLightingId],
          LIGHTING_PRESETS[this.targetLightingId],
          smoothT,
        );
        if (this.lightingBlend >= 1.0) {
          this.currentLightingId = this.targetLightingId;
        }
      }

      // 5. Environment living updates (water, reeds, motes, lantern)
      const spec = QUALITY_PROFILE_SPECS[this.qualityCtrl.activeProfile];
      this.envRig.update(this.elapsed, {
        reducedMotion: this.accSettings.reducedMotion,
        reducedParticles: this.accSettings.reducedParticles,
        particleMultiplier: spec.particleMultiplier,
      });
    }

    // 6. On-demand shadow refresh
    if (this.shadowDirty && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }

    // 7. Render frame
    if (this.composer && !this.qualityCtrl.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // 8. Adaptive quality check & telemetry
    const frameMs = performance.now() - frameStart;
    const { profileChanged, scaleChanged } = this.qualityCtrl.recordFrame(frameMs);
    if (profileChanged) {
      this.applyActiveQualityProfile();
    } else if (scaleChanged) {
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      const pr = this.qualityCtrl.getEffectivePixelRatio(w, h);
      this.renderer.setPixelRatio(pr);
      this.composer?.setPixelRatio(pr);
    }

    if (frameStart - this.lastPerfEmit > 900) {
      this.lastPerfEmit = frameStart;
      this.emitPerfStats();
    }

    this.scheduleNextTick();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutFrame) {
      clearTimeout(this.frameId);
    } else {
      cancelAnimationFrame(this.frameId);
    }

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResizeBound);
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerCancelBound);
    dom.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    dom.removeEventListener('webglcontextlost', this.onContextLostBound);
    dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.clearAllStones();
    this.physics.dispose();
    this.envRig.dispose();
    this.audio.dispose();

    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    this.plumbLine.geometry.dispose();
    (this.plumbLine.material as THREE.Material).dispose();
    this.supportRing.geometry.dispose();
    this.supportRingMat.dispose();

    this.envRenderTarget?.dispose();
    this.composer?.dispose();
    this.controls.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

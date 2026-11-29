import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CameraViewId,
  InteractionTool,
  LightingPreset,
  PaletteId,
  PINWHEEL_PALETTES,
  PINWHEEL_SIZES,
  PINWHEEL_STYLES,
  PinwheelConfig,
  PinwheelSize,
  PinwheelSnapshot,
  PinwheelStyle,
  ResolvedQuality,
  SensorySettings,
  WindState,
} from '../types/meadow';
import { MeadowAudioEngine } from './audio';
import { MeadowAtmosphereEffects } from './effects';
import { cloneLightingState, lerpLightingState, LIGHTING_CONFIGS, LightingState } from './lighting';
import {
  buildMeadowWorld,
  buildPinwheelActor,
  MeadowAssetLibrary,
  MeadowWorldHandles,
  PinwheelActor,
} from './model';
import { groundHeightAt } from './pbr';
import { detectQuality, MeadowRenderPipeline, resolveQuality } from './postprocessing';
import { MeadowVegetation } from './vegetation';
import { PinwheelPhysicsState, SampledWind, WindSimulation } from './windPhysics';

interface PinwheelEntity {
  id: string;
  config: PinwheelConfig;
  createdByUser: boolean;
  physics: PinwheelPhysicsState;
  actor: PinwheelActor;
}

type UndoEntry =
  | { type: 'add'; id: string }
  | { type: 'remove'; snapshot: StoredPinwheel }
  | { type: 'update'; id: string; prev: PinwheelConfig }
  | { type: 'reset'; snapshots: StoredPinwheel[] };

interface StoredPinwheel {
  id: string;
  x: number;
  z: number;
  config: PinwheelConfig;
  createdByUser: boolean;
}

export interface MeadowSceneCallbacks {
  onPinwheelCountChange: (count: number) => void;
  onUndoDepthChange: (depth: number) => void;
  onSelectionChange: (snapshot: PinwheelSnapshot | null) => void;
  onPovModeChange: (active: boolean) => void;
  onStatusMessage: (msg: string) => void;
  onQualityDetected: (detected: ResolvedQuality, active: ResolvedQuality) => void;
  onContextLost: (lost: boolean) => void;
}

const CAMERA_PRESETS: Record<
  CameraViewId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  geral: { pos: [9.5, 4.9, 12.8], target: [0.0, 1.15, -0.4] },
  campo: { pos: [-5.8, 1.85, 7.6], target: [1.4, 1.25, -1.6] },
  perto: { pos: [3.2, 2.05, 5.1], target: [0.4, 1.35, 1.2] },
  alto: { pos: [0.5, 13.5, 14.5], target: [0.0, 0.5, 0.0] },
};

// Reusable scratch math objects (zero GC in render loop)
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _sampledWind: SampledWind = { vx: 0, vz: 0, speed: 0, angle: 0, gustFactor: 0 };

let _nextIdCounter = 1;

export class MeadowSceneController {
  private readonly container: HTMLElement;
  private readonly callbacks: MeadowSceneCallbacks;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly pipeline: MeadowRenderPipeline;
  private readonly assets: MeadowAssetLibrary;
  private readonly world: MeadowWorldHandles;
  private readonly vegetation: MeadowVegetation;
  private readonly effects: MeadowAtmosphereEffects;
  private readonly windSim = new WindSimulation();
  public readonly audio: MeadowAudioEngine;

  // Lights
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambientLight: THREE.AmbientLight;
  private readonly fog: THREE.FogExp2;
  private currentEnvMap: THREE.Texture | null = null;

  // Lighting transition state (~3.5s)
  private lightFrom: LightingState;
  private lightTo: LightingState;
  private lightCurrent: LightingState;
  private lightTransitionT = 1.0;
  private readonly lightTransitionDuration = 3.5;

  // Entities & undo
  private readonly pinwheels = new Map<string, PinwheelEntity>();
  private readonly pickTargets: THREE.Object3D[] = [];
  private readonly undoStack: UndoEntry[] = [];
  private selectedId: string | null = null;
  private hoveredId: string | null = null;

  // Placement ghost preview ring
  private readonly plantMarker: THREE.Mesh;

  // Interactive state
  private wind: WindState = { speed: 6.2, direction: 0.42, gustiness: 0.46 };
  private tool: InteractionTool = 'explorar';
  private plantConfig: PinwheelConfig = {
    style: 'classic',
    size: 'medio',
    palette: 'primavera',
  };
  private sensory: SensorySettings;
  private readonly detectedQuality: ResolvedQuality;

  // Camera smooth flight & POV ("Ver do lugar")
  private cameraFlightActive = false;
  private cameraTargetPos = new THREE.Vector3(...CAMERA_PRESETS.geral.pos);
  private cameraTargetLook = new THREE.Vector3(...CAMERA_PRESETS.geral.target);
  private povPinwheelId: string | null = null;
  private savedBeforePov: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  // Pointer gesture tracking
  private pointerDownPos = new THREE.Vector2();
  private pointerDownTime = 0;
  private pointerActive = false;
  private lastBlowPoint = new THREE.Vector3();
  private hasLastBlowPoint = false;
  private lastHoverCheck = 0;

  // Lifecycle & pacing
  private rafId = 0;
  private cancelSoftwareWait: (() => void) | null = null;
  private disposed = false;
  private pausedByVisibility = false;
  private pausedByIntersection = false;
  private lastTickTime = performance.now();
  private elapsed = 0;
  private shadowRefreshTimer = 0;
  private selectionTelemetryTimer = 0;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;

  constructor(
    container: HTMLElement,
    initialSensory: SensorySettings,
    callbacks: MeadowSceneCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.sensory = { ...initialSensory };
    this.audio = new MeadowAudioEngine(initialSensory);

    const detection = detectQuality();
    this.detectedQuality = detection.detectedQuality;
    const activeQuality = resolveQuality(initialSensory.quality, this.detectedQuality);
    callbacks.onQualityDetected(this.detectedQuality, activeQuality);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xd9e8dc, 0.01);
    this.scene.fog = this.fog;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 220);
    this.camera.position.set(...CAMERA_PRESETS.geral.pos);

    this.pipeline = new MeadowRenderPipeline(
      container,
      this.scene,
      this.camera,
      detection,
      activeQuality,
    );

    // Controls
    this.controls = new OrbitControls(this.camera, this.pipeline.renderer.domElement);
    this.controls.enableDamping = !detection.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.target.set(...CAMERA_PRESETS.geral.target);
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 26.5;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = 0.16;
    this.controls.panSpeed = 0.7;
    this.controls.rotateSpeed = 0.72;
    this.controls.addEventListener('start', () => {
      if (!this.povPinwheelId) {
        this.cameraFlightActive = false;
      }
    });

    // Lights
    this.sunLight = new THREE.DirectionalLight(0xffe4b0, 3.55);
    this.sunLight.castShadow = !detection.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(
      activeQuality === 'cinema' ? 2048 : 1024,
      activeQuality === 'cinema' ? 2048 : 1024,
    );
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 68;
    const d = 19;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.radius = 3.2;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x8bc2eb, 0x5b6e3c, 0.65);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xf2ebdc, 0.2);
    this.scene.add(this.ambientLight);

    // Procedural Assets, Vegetation, World & Atmosphere
    const maxAniso = Math.min(8, this.pipeline.renderer.capabilities.getMaxAnisotropy());
    this.assets = new MeadowAssetLibrary(maxAniso);
    this.vegetation = new MeadowVegetation(this.scene);
    this.world = buildMeadowWorld(this.scene, this.assets, {
      uTime: this.vegetation.uniforms.uTime,
      uWindDir: this.vegetation.uniforms.uWindDir,
      uWindSpeed: this.vegetation.uniforms.uWindSpeed,
    });
    this.effects = new MeadowAtmosphereEffects(this.scene);

    // Subtle planting ring preview marker on ground
    const markerGeo = new THREE.RingGeometry(0.26, 0.36, 28);
    markerGeo.rotateX(-Math.PI / 2);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.plantMarker = new THREE.Mesh(markerGeo, markerMat);
    this.plantMarker.visible = false;
    this.plantMarker.userData.noAO = true;
    this.scene.add(this.plantMarker);

    // Initial lighting state ('tarde' cozy sunlit afternoon)
    this.lightFrom = cloneLightingState(LIGHTING_CONFIGS.tarde);
    this.lightTo = cloneLightingState(LIGHTING_CONFIGS.tarde);
    this.lightCurrent = cloneLightingState(LIGHTING_CONFIGS.tarde);
    this.applyLightingImmediate();
    this.regenerateEnvironment();

    // Populate the meadow with 36 diverse handcrafted pinwheels
    this.populateInitialMeadow();

    // Pre-warm shaders once on hardware GPUs
    if (!detection.isSoftwareGl) {
      this.pipeline.renderer.compile(this.scene, this.camera);
    }
    this.pipeline.refreshShadows();

    // Wire events
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => {
      this.pipeline.resize(this.container.clientWidth, this.container.clientHeight);
    });
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        this.pausedByIntersection = !visible;
        if (visible && !this.pausedByVisibility) {
          this.lastTickTime = performance.now();
        }
      },
      { threshold: 0.01 },
    );
    this.intersectionObserver.observe(this.container);

    this.startLoop();
  }

  /** Populate 36 pinwheels of varied shapes, sizes, and cozy palettes in natural clusters */
  private populateInitialMeadow(): void {
    const styles: PinwheelStyle[] = ['classic', 'tulip', 'sunburst', 'windmill', 'origami', 'double'];
    const palettes: PaletteId[] = [
      'primavera',
      'girassol',
      'lavanda',
      'oceano',
      'cerejeira',
      'arcoiris',
    ];
    const sizes: PinwheelSize[] = ['pequeno', 'medio', 'medio', 'grande'];

    // Deterministic seeded layout so the opening composition is breathtaking and balanced
    let s = 9187;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    // Hero foreground & midground pinwheels framing the cozy stone path & wind compass
    const curatedHero: [number, number, PinwheelStyle, PinwheelSize, PaletteId][] = [
      [-2.4, 2.8, 'classic', 'grande', 'primavera'],
      [2.6, 2.2, 'double', 'grande', 'girassol'],
      [-1.8, -2.5, 'tulip', 'medio', 'cerejeira'],
      [2.9, -2.1, 'windmill', 'grande', 'oceano'],
      [0.3, 4.1, 'sunburst', 'medio', 'arcoiris'],
      [-4.2, 0.2, 'origami', 'medio', 'lavanda'],
      [4.5, 0.5, 'classic', 'medio', 'cerejeira'],
      [-3.5, 5.2, 'tulip', 'pequeno', 'girassol'],
      [3.8, 5.0, 'origami', 'pequeno', 'oceano'],
      [-0.4, -4.4, 'double', 'grande', 'lavanda'],
    ];

    for (const [x, z, style, size, palette] of curatedHero) {
      this.spawnPinwheelInternal(x, z, { style, size, palette }, false, false);
    }

    // 26 additional organic clusters around the rolling meadow
    let added = 0;
    let tries = 0;
    while (added < 26 && tries < 400) {
      tries++;
      const angle = rand() * Math.PI * 2;
      const dist = 3.2 + Math.sqrt(rand()) * 11.4;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Avoid stone path & center plinth
      if (Math.hypot(x, z) < 1.9) continue;
      const pathX = Math.sin(z * 0.14) * 3.2;
      if (Math.abs(z) < 11.5 && Math.abs(x - pathX) < 1.25) continue;

      // Ensure pleasant spacing between pinwheels
      let tooClose = false;
      this.pinwheels.forEach((p) => {
        if (Math.hypot(p.physics.x - x, p.physics.z - z) < 1.35) {
          tooClose = true;
        }
      });
      if (tooClose) continue;

      const style = styles[(added + Math.floor(rand() * 2)) % styles.length];
      const size = sizes[Math.floor(rand() * sizes.length)];
      const palette = palettes[(Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 6) + (added % 2)) % palettes.length];
      this.spawnPinwheelInternal(x, z, { style, size, palette }, false, false);
      added++;
    }

    this.callbacks.onPinwheelCountChange(this.pinwheels.size);
  }

  private spawnPinwheelInternal(
    x: number,
    z: number,
    config: PinwheelConfig,
    createdByUser: boolean,
    withPop: boolean,
    forcedId?: string,
  ): PinwheelEntity {
    const id = forcedId ?? `pw_${_nextIdCounter++}`;
    const actor = buildPinwheelActor(id, config.style, config.size, config.palette, this.assets);
    const y = groundHeightAt(x, z);
    actor.root.position.set(x, y, z);
    if (withPop) {
      actor.root.scale.setScalar(0.08);
    }
    this.scene.add(actor.root);
    this.pickTargets.push(actor.pickTarget);

    const physics: PinwheelPhysicsState = {
      id,
      x,
      z,
      style: config.style,
      size: config.size,
      heading: this.wind.direction + (Math.random() - 0.5) * 0.4,
      yawVelocity: 0,
      angularVelocity: this.wind.speed * (0.65 + Math.random() * 0.45),
      rotorAngle: Math.random() * Math.PI * 2,
      backRotorAngle: Math.random() * Math.PI * 2,
      bendX: 0,
      bendZ: 0,
      bendVelX: 0,
      bendVelZ: 0,
      popScale: withPop ? 0.08 : 1.0,
      popVel: withPop ? 6.5 : 0,
      phase: Math.random() * Math.PI * 2,
      chimeCooldown: 2 + Math.random() * 4,
    };

    const entity: PinwheelEntity = {
      id,
      config: { ...config },
      createdByUser,
      physics,
      actor,
    };
    this.pinwheels.set(id, entity);
    return entity;
  }

  private removePinwheelInternal(id: string): StoredPinwheel | null {
    const entity = this.pinwheels.get(id);
    if (!entity) return null;

    if (this.povPinwheelId === id) {
      this.exitPovMode();
    }
    if (this.selectedId === id) {
      this.selectPinwheel(null);
    }
    if (this.hoveredId === id) {
      this.hoveredId = null;
    }

    const stored: StoredPinwheel = {
      id: entity.id,
      x: entity.physics.x,
      z: entity.physics.z,
      config: { ...entity.config },
      createdByUser: entity.createdByUser,
    };

    this.scene.remove(entity.actor.root);
    const idx = this.pickTargets.indexOf(entity.actor.pickTarget);
    if (idx >= 0) this.pickTargets.splice(idx, 1);
    entity.actor.pickTarget.geometry.dispose();
    (entity.actor.pickTarget.material as THREE.Material).dispose();

    this.pinwheels.delete(id);
    return stored;
  }

  private pushUndo(entry: UndoEntry): void {
    this.undoStack.push(entry);
    if (this.undoStack.length > 40) {
      this.undoStack.shift();
    }
    this.callbacks.onUndoDepthChange(this.undoStack.length);
  }

  // ===================== PUBLIC INTERACTIVE API =====================

  public setWind(next: Partial<WindState>): void {
    this.wind = { ...this.wind, ...next };
  }

  public setTool(tool: InteractionTool): void {
    this.tool = tool;
    this.plantMarker.visible = false;
    if (tool !== 'explorar') {
      this.selectPinwheel(null);
    }
    const hints: Record<InteractionTool, string> = {
      explorar: 'Toque em um catavento para girar mais rápido ou observar de perto',
      plantar: 'Toque no prado florido para plantar um novo catavento',
      soprar: 'Arraste sobre o campo para criar rajadas de vento',
      vento: 'Gire a bússola ou ajuste a força da brisa',
    };
    this.callbacks.onStatusMessage(hints[tool]);
    this.audio.speakHint(hints[tool]);
  }

  public setPlantConfig(config: Partial<PinwheelConfig>): void {
    this.plantConfig = { ...this.plantConfig, ...config };
  }

  public setLightingPreset(preset: LightingPreset): void {
    this.lightFrom = cloneLightingState(this.lightCurrent);
    this.lightTo = cloneLightingState(LIGHTING_CONFIGS[preset]);
    this.lightTransitionT = 0.0;
  }

  public setCameraView(view: CameraViewId): void {
    if (this.povPinwheelId) {
      this.exitPovMode(false);
    }
    const preset = CAMERA_PRESETS[view];
    this.cameraTargetPos.set(...preset.pos);
    this.cameraTargetLook.set(...preset.target);
    this.cameraFlightActive = true;
  }

  public updateSensorySettings(next: SensorySettings): void {
    const prevQuality = this.sensory.quality;
    this.sensory = { ...next };
    this.audio.applySettings(next);

    if (prevQuality !== next.quality) {
      const resolved = resolveQuality(next.quality, this.detectedQuality);
      this.pipeline.setQuality(resolved);
      this.callbacks.onQualityDetected(this.detectedQuality, resolved);
      this.pipeline.refreshShadows();
    }
  }

  public triggerGustAtCenter(): void {
    this.audio.unlock();
    const cos = Math.cos(this.wind.direction);
    const sin = Math.sin(this.wind.direction);
    this.windSim.addGust(-cos * 4.5, -sin * 4.5, cos, sin, 13.5, 8.2);
    this.audio.playGustWhoosh();
    this.callbacks.onStatusMessage('Uma rajada suave atravessa o campo!');
  }

  public selectPinwheel(id: string | null): void {
    if (this.selectedId && this.selectedId !== id) {
      const prev = this.pinwheels.get(this.selectedId);
      if (prev) prev.actor.selectionRing.visible = false;
    }
    this.selectedId = id;
    if (!id) {
      this.callbacks.onSelectionChange(null);
      return;
    }
    const entity = this.pinwheels.get(id);
    if (!entity) {
      this.selectedId = null;
      this.callbacks.onSelectionChange(null);
      return;
    }
    entity.actor.selectionRing.visible = true;
    this.emitSelectionSnapshot(entity);
  }

  public spinSelectedPinwheel(): void {
    if (!this.selectedId) return;
    const entity = this.pinwheels.get(this.selectedId);
    if (!entity) return;
    this.audio.unlock();
    this.windSim.kickPinwheel(entity.physics, this.wind.direction, 13.5);
    this.audio.playPinwheelChime(entity.config.size, entity.config.style, 0.9);
  }

  public updateSelectedPinwheel(patch: Partial<PinwheelConfig>): void {
    if (!this.selectedId) return;
    const entity = this.pinwheels.get(this.selectedId);
    if (!entity) return;

    const prevConfig = { ...entity.config };
    const nextConfig: PinwheelConfig = { ...entity.config, ...patch };
    this.pushUndo({ type: 'update', id: entity.id, prev: prevConfig });

    this.rebuildPinwheelVisual(entity, nextConfig);
    this.audio.unlock();
    this.audio.playPinwheelChime(nextConfig.size, nextConfig.style, 0.72);
    this.pipeline.refreshShadows();
    this.emitSelectionSnapshot(entity);
  }

  private rebuildPinwheelVisual(entity: PinwheelEntity, nextConfig: PinwheelConfig): void {
    const wasSelected = this.selectedId === entity.id;
    const oldRoot = entity.actor.root;
    const oldPick = entity.actor.pickTarget;

    this.scene.remove(oldRoot);
    const idx = this.pickTargets.indexOf(oldPick);
    if (idx >= 0) this.pickTargets.splice(idx, 1);
    oldPick.geometry.dispose();
    (oldPick.material as THREE.Material).dispose();

    const newActor = buildPinwheelActor(
      entity.id,
      nextConfig.style,
      nextConfig.size,
      nextConfig.palette,
      this.assets,
    );
    newActor.root.position.set(
      entity.physics.x,
      groundHeightAt(entity.physics.x, entity.physics.z),
      entity.physics.z,
    );
    newActor.selectionRing.visible = wasSelected;
    this.scene.add(newActor.root);
    this.pickTargets.push(newActor.pickTarget);

    entity.config = { ...nextConfig };
    entity.physics.style = nextConfig.style;
    entity.physics.size = nextConfig.size;
    entity.physics.popScale = 0.78;
    entity.physics.popVel = 4.2;
    entity.actor = newActor;
  }

  public removeSelectedPinwheel(): void {
    if (!this.selectedId) return;
    const removed = this.removePinwheelInternal(this.selectedId);
    if (removed) {
      this.pushUndo({ type: 'remove', snapshot: removed });
      this.audio.unlock();
      this.audio.playSoftStep(false);
      this.callbacks.onPinwheelCountChange(this.pinwheels.size);
      this.callbacks.onStatusMessage('Catavento retirado do campo');
      this.pipeline.refreshShadows();
    }
  }

  /** "Ver do lugar": place camera at the selected pinwheel's height looking downwind across the meadow */
  public enterPovForSelected(): void {
    if (!this.selectedId) return;
    const entity = this.pinwheels.get(this.selectedId);
    if (!entity) return;

    this.savedBeforePov = {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
    };
    this.povPinwheelId = entity.id;
    entity.actor.root.visible = false;
    this.camera.near = 0.06;
    this.camera.updateProjectionMatrix();

    const sizeSpec = PINWHEEL_SIZES[entity.config.size];
    const baseY = groundHeightAt(entity.physics.x, entity.physics.z);
    const eyeY = baseY + sizeSpec.stemHeight + 0.08;
    const lookDist = 6.5;
    const dirX = Math.cos(entity.physics.heading);
    const dirZ = Math.sin(entity.physics.heading);

    this.cameraTargetPos.set(entity.physics.x, eyeY, entity.physics.z);
    this.cameraTargetLook.set(
      entity.physics.x + dirX * lookDist,
      eyeY - 0.15,
      entity.physics.z + dirZ * lookDist,
    );
    this.cameraFlightActive = true;
    this.controls.enabled = false;
    this.callbacks.onPovModeChange(true);
    this.callbacks.onStatusMessage('Observando o campo do lugar deste catavento');
  }

  public exitPovMode(restoreCamera = true): void {
    if (!this.povPinwheelId) return;
    const entity = this.pinwheels.get(this.povPinwheelId);
    if (entity) entity.actor.root.visible = true;
    this.povPinwheelId = null;

    this.camera.near = 0.15;
    this.camera.updateProjectionMatrix();
    this.controls.enabled = true;

    if (restoreCamera && this.savedBeforePov) {
      this.cameraTargetPos.copy(this.savedBeforePov.pos);
      this.cameraTargetLook.copy(this.savedBeforePov.target);
      this.cameraFlightActive = true;
    }
    this.savedBeforePov = null;
    this.callbacks.onPovModeChange(false);
  }

  public undo(): void {
    const entry = this.undoStack.pop();
    if (!entry) return;
    this.audio.unlock();
    this.audio.playSoftStep(false);

    if (entry.type === 'add') {
      this.removePinwheelInternal(entry.id);
      this.callbacks.onStatusMessage('Último catavento desfeito');
    } else if (entry.type === 'remove') {
      const s = entry.snapshot;
      this.spawnPinwheelInternal(s.x, s.z, s.config, s.createdByUser, true, s.id);
      this.callbacks.onStatusMessage('Catavento restaurado');
    } else if (entry.type === 'update') {
      const ent = this.pinwheels.get(entry.id);
      if (ent) {
        this.rebuildPinwheelVisual(ent, entry.prev);
        if (this.selectedId === ent.id) this.emitSelectionSnapshot(ent);
      }
      this.callbacks.onStatusMessage('Alteração desfeita');
    } else if (entry.type === 'reset') {
      this.clearAllPinwheels();
      for (const s of entry.snapshots) {
        this.spawnPinwheelInternal(s.x, s.z, s.config, s.createdByUser, false, s.id);
      }
      this.callbacks.onStatusMessage('Campo anterior restaurado');
    }

    this.callbacks.onUndoDepthChange(this.undoStack.length);
    this.callbacks.onPinwheelCountChange(this.pinwheels.size);
    this.pipeline.refreshShadows();
  }

  public resetMeadow(): void {
    const snapshots: StoredPinwheel[] = [];
    this.pinwheels.forEach((p) => {
      snapshots.push({
        id: p.id,
        x: p.physics.x,
        z: p.physics.z,
        config: { ...p.config },
        createdByUser: p.createdByUser,
      });
    });
    this.pushUndo({ type: 'reset', snapshots });
    this.clearAllPinwheels();
    this.populateInitialMeadow();
    this.setCameraView('geral');
    this.audio.unlock();
    this.audio.playSoftStep(true);
    this.callbacks.onStatusMessage('Prado reiniciado com cataventos novos');
    this.pipeline.refreshShadows();
  }

  private clearAllPinwheels(): void {
    if (this.povPinwheelId) this.exitPovMode(false);
    this.selectPinwheel(null);
    const ids = Array.from(this.pinwheels.keys());
    for (const id of ids) {
      this.removePinwheelInternal(id);
    }
  }

  private emitSelectionSnapshot(entity: PinwheelEntity): void {
    const rpm = Math.round((Math.abs(entity.physics.angularVelocity) * 60) / (Math.PI * 2));
    this.callbacks.onSelectionChange({
      id: entity.id,
      x: entity.physics.x,
      z: entity.physics.z,
      style: entity.config.style,
      size: entity.config.size,
      palette: entity.config.palette,
      heading: entity.physics.heading,
      rpm,
      createdByUser: entity.createdByUser,
    });
  }

  // ===================== POINTER & KEYBOARD INTERACTION =====================

  private getPointerNdc(e: PointerEvent): THREE.Vector2 {
    const rect = this.pipeline.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    return _ndc;
  }

  private raycastGround(ndc: THREE.Vector2, out: THREE.Vector3): boolean {
    _raycaster.setFromCamera(ndc, this.camera);
    const hits = _raycaster.intersectObject(this.world.terrainMesh, false);
    if (hits.length > 0) {
      out.copy(hits[0].point);
      return true;
    }
    return false;
  }

  private raycastPinwheel(ndc: THREE.Vector2): string | null {
    _raycaster.setFromCamera(ndc, this.camera);
    const hits = _raycaster.intersectObjects(this.pickTargets, false);
    if (hits.length > 0) {
      return (hits[0].object.userData.pinwheelId as string) ?? null;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.audio.unlock();

    this.pointerDownPos.set(e.clientX, e.clientY);
    this.pointerDownTime = performance.now();
    this.pointerActive = true;
    this.hasLastBlowPoint = false;

    if (this.tool === 'soprar' && !this.povPinwheelId) {
      // Disable orbit while blowing wind directly over the meadow
      this.controls.enabled = false;
      const ndc = this.getPointerNdc(e);
      if (this.raycastGround(ndc, _vec3A)) {
        this.lastBlowPoint.copy(_vec3A);
        this.hasLastBlowPoint = true;
        this.windSim.addGust(
          _vec3A.x,
          _vec3A.z,
          Math.cos(this.wind.direction),
          Math.sin(this.wind.direction),
          11.0,
          5.2,
        );
        this.audio.playGustWhoosh();
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    const canvas = this.pipeline.renderer.domElement;

    if (this.pointerActive && this.tool === 'soprar' && !this.povPinwheelId) {
      const ndc = this.getPointerNdc(e);
      if (this.raycastGround(ndc, _vec3A)) {
        if (this.hasLastBlowPoint) {
          const dx = _vec3A.x - this.lastBlowPoint.x;
          const dz = _vec3A.z - this.lastBlowPoint.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.75) {
            this.windSim.addGust(_vec3A.x, _vec3A.z, dx, dz, 13.5, 5.4);
            this.lastBlowPoint.copy(_vec3A);
          }
        } else {
          this.lastBlowPoint.copy(_vec3A);
          this.hasLastBlowPoint = true;
        }
      }
      canvas.style.cursor = 'crosshair';
      return;
    }

    // Throttle hover raycasts to ~25 Hz for silky performance
    if (now - this.lastHoverCheck < 40) return;
    this.lastHoverCheck = now;

    if (this.povPinwheelId) {
      canvas.style.cursor = 'default';
      return;
    }

    const ndc = this.getPointerNdc(e);
    if (this.tool === 'plantar') {
      if (this.raycastGround(ndc, _vec3A) && Math.hypot(_vec3A.x, _vec3A.z) < 16.2) {
        this.plantMarker.position.set(_vec3A.x, _vec3A.y + 0.06, _vec3A.z);
        this.plantMarker.visible = true;
        canvas.style.cursor = 'copy';
      } else {
        this.plantMarker.visible = false;
        canvas.style.cursor = 'grab';
      }
      return;
    }

    this.plantMarker.visible = false;
    if (this.tool === 'explorar') {
      const hitId = this.raycastPinwheel(ndc);
      if (hitId !== this.hoveredId) {
        if (this.hoveredId && this.hoveredId !== this.selectedId) {
          const prev = this.pinwheels.get(this.hoveredId);
          if (prev) prev.actor.selectionRing.visible = false;
        }
        this.hoveredId = hitId;
        if (hitId) {
          const ent = this.pinwheels.get(hitId);
          if (ent) ent.actor.selectionRing.visible = true;
        }
      }
      canvas.style.cursor = hitId ? 'pointer' : 'grab';
    } else if (this.tool === 'soprar') {
      canvas.style.cursor = 'crosshair';
    } else {
      canvas.style.cursor = 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerActive) return;
    this.pointerActive = false;
    if (!this.povPinwheelId) {
      this.controls.enabled = true;
    }

    const dragDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    const elapsedTap = performance.now() - this.pointerDownTime;
    // Tap without drag = direct interaction
    if (dragDist > 12 || elapsedTap > 420) return;
    if (this.povPinwheelId) return;

    const ndc = this.getPointerNdc(e);

    if (this.tool === 'plantar') {
      if (this.raycastGround(ndc, _vec3A)) {
        const distFromCenter = Math.hypot(_vec3A.x, _vec3A.z);
        if (distFromCenter < 1.25) {
          this.callbacks.onStatusMessage('Escolha um cantinho na grama fora da bússola central');
          return;
        }
        if (distFromCenter > 16.2) {
          this.callbacks.onStatusMessage('Plante mais perto do prado florido!');
          return;
        }
        if (this.pinwheels.size >= 85) {
          this.callbacks.onStatusMessage('O prado já está cheio de cataventos! Retire algum ou reinicie.');
          return;
        }
        const ent = this.spawnPinwheelInternal(
          _vec3A.x,
          _vec3A.z,
          this.plantConfig,
          true,
          true,
        );
        this.pushUndo({ type: 'add', id: ent.id });
        this.audio.playPlantPop(this.plantConfig.size);
        this.callbacks.onPinwheelCountChange(this.pinwheels.size);
        this.callbacks.onStatusMessage('Novo catavento plantado no prado!');
        this.pipeline.refreshShadows();
      }
      return;
    }

    if (this.tool === 'explorar' || this.tool === 'vento') {
      const hitId = this.raycastPinwheel(ndc);
      if (hitId) {
        const ent = this.pinwheels.get(hitId);
        if (ent) {
          this.windSim.kickPinwheel(ent.physics, this.wind.direction, 12.0);
          this.audio.playPinwheelChime(ent.config.size, ent.config.style, 0.85);
          this.selectPinwheel(hitId);
        }
      } else {
        this.selectPinwheel(null);
      }
    }
  };

  private onVisibilityChange = (): void => {
    this.pausedByVisibility = document.hidden;
    if (!document.hidden && !this.pausedByIntersection) {
      this.lastTickTime = performance.now();
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    this.regenerateEnvironment();
    this.pipeline.refreshShadows();
  };

  private bindEvents(): void {
    const dom = this.pipeline.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    dom.addEventListener('webglcontextlost', this.onContextLost, false);
    dom.addEventListener('webglcontextrestored', this.onContextRestored, false);
  }

  // ===================== LIGHTING & ENVIRONMENT =====================

  private applyLightingImmediate(): void {
    const l = this.lightCurrent;
    this.sunLight.color.copy(l.sunColor);
    this.sunLight.intensity = l.sunIntensity;
    this.sunLight.position.copy(l.sunPosition);

    this.hemiLight.color.copy(l.hemiSky);
    this.hemiLight.groundColor.copy(l.hemiGround);
    this.hemiLight.intensity = l.hemiIntensity;

    this.ambientLight.color.copy(l.ambientColor);
    this.ambientLight.intensity = l.ambientIntensity;

    this.fog.color.copy(l.fogColor);
    this.fog.density = l.fogDensity;

    this.effects.applySky(
      l.sky,
      this.elapsed,
      !this.pipeline.isSoftwareGl && this.pipeline.quality !== 'leve',
    );
    this.pipeline.applyGrade(
      {
        ...l.grade,
        brightness: this.sensory.brightness,
      },
      this.elapsed,
    );
  }

  private regenerateEnvironment(): void {
    const nextEnv = this.effects.bakeEnvironmentMap(
      this.pipeline.renderer,
      this.lightCurrent.sky,
    );
    this.scene.environment = nextEnv;
    this.currentEnvMap?.dispose();
    this.currentEnvMap = nextEnv;
  }

  // ===================== MAIN LOOP =====================

  private startLoop(): void {
    this.lastTickTime = performance.now();
    this.tick();
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTickTime) / 1000;
    this.lastTickTime = now;

    if (this.pausedByVisibility || this.pausedByIntersection) {
      this.rafId = window.requestAnimationFrame(this.tick);
      return;
    }

    const dt = Math.min(Math.max(rawDt, 1 / 120), 0.05);
    this.elapsed += dt;

    const effectiveWind: WindState = this.sensory.contemplativeMode
      ? {
          speed: Math.min(this.wind.speed, 4.6),
          direction: this.wind.direction,
          gustiness: 0.25,
        }
      : this.wind;

    // 1. Lighting preset smooth 3.5s transition
    if (this.lightTransitionT < 1.0) {
      this.lightTransitionT = Math.min(
        1.0,
        this.lightTransitionT + dt / this.lightTransitionDuration,
      );
      lerpLightingState(this.lightFrom, this.lightTo, this.lightTransitionT, this.lightCurrent);
      this.applyLightingImmediate();
      this.pipeline.refreshShadows();
      if (this.lightTransitionT >= 1.0) {
        this.regenerateEnvironment();
      }
    } else {
      this.applyLightingImmediate();
    }

    // 2. Step aerodynamic wind gusts & every pinwheel
    this.windSim.stepGusts(dt, effectiveWind);
    this.audio.updateWind(effectiveWind.speed);

    // Smoothly align central brass wind compass arrow
    const targetCompassY = -effectiveWind.direction;
    let cDiff = targetCompassY - this.world.compassArrow.rotation.y;
    while (cDiff > Math.PI) cDiff -= Math.PI * 2;
    while (cDiff < -Math.PI) cDiff += Math.PI * 2;
    this.world.compassArrow.rotation.y += cDiff * (1 - Math.exp(-3.5 * dt));

    this.pinwheels.forEach((entity) => {
      const p = entity.physics;
      this.windSim.stepPinwheel(
        p,
        dt,
        this.elapsed,
        effectiveWind,
        this.sensory.reduceMotion,
        _sampledWind,
        (chimeP) => {
          if (!this.sensory.contemplativeMode) {
            this.audio.playPinwheelChime(chimeP.size, chimeP.style, 0.42);
          }
        },
      );

      // Apply transforms to 3D hierarchy
      entity.actor.root.scale.setScalar(p.popScale);
      entity.actor.stemPivot.rotation.z = -p.bendX;
      entity.actor.stemPivot.rotation.x = p.bendZ;

      // Orient yawGroup so the rotor faces into the wind cleanly
      // Local +Z faces heading + PI (into the oncoming breeze)
      entity.actor.yawGroup.rotation.y = Math.atan2(-Math.cos(p.heading), -Math.sin(p.heading));
      entity.actor.rotorGroup.rotation.z = p.rotorAngle;
      if (entity.actor.backRotorGroup) {
        entity.actor.backRotorGroup.rotation.z = p.backRotorAngle;
      }
    });

    // Update live RPM readout for selected pinwheel ~6 times/sec
    if (this.selectedId) {
      this.selectionTelemetryTimer += dt;
      if (this.selectionTelemetryTimer > 0.16) {
        this.selectionTelemetryTimer = 0;
        const ent = this.pinwheels.get(this.selectedId);
        if (ent) this.emitSelectionSnapshot(ent);
      }
    }

    // 3. Update GPU flexible vegetation & atmosphere effects
    this.vegetation.update(
      this.elapsed,
      effectiveWind.direction,
      effectiveWind.speed,
      effectiveWind.gustiness,
      this.sensory.reduceMotion,
      this.windSim.gusts,
    );

    this.effects.update(
      dt,
      this.elapsed,
      effectiveWind.direction,
      effectiveWind.speed,
      this.pipeline.renderer.getPixelRatio(),
      this.sensory.reduceParticles,
      this.sensory.reduceMotion,
    );

    // Subtle periodic shadow refresh while pinwheels & trees sway (every ~120ms, never every frame)
    this.shadowRefreshTimer += dt;
    if (this.shadowRefreshTimer >= 0.14) {
      this.shadowRefreshTimer = 0;
      this.pipeline.refreshShadows();
    }

    // 4. Camera flights, POV tracking, & terrain collision clamp
    if (this.povPinwheelId) {
      const ent = this.pinwheels.get(this.povPinwheelId);
      if (ent) {
        const sizeSpec = PINWHEEL_SIZES[ent.config.size];
        const eyeY = groundHeightAt(ent.physics.x, ent.physics.z) + sizeSpec.stemHeight + 0.08;
        const dirX = Math.cos(ent.physics.heading);
        const dirZ = Math.sin(ent.physics.heading);
        this.cameraTargetPos.set(ent.physics.x, eyeY, ent.physics.z);
        this.cameraTargetLook.set(
          ent.physics.x + dirX * 6.5,
          eyeY - 0.15,
          ent.physics.z + dirZ * 6.5,
        );
      }
    }

    if (this.cameraFlightActive || this.povPinwheelId) {
      const k = 4.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraTargetPos.x, k, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraTargetPos.y, k, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraTargetPos.z, k, dt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraTargetLook.x, k, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraTargetLook.y, k, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraTargetLook.z, k, dt);

      if (this.povPinwheelId) {
        this.camera.lookAt(this.controls.target);
      } else if (
        this.camera.position.distanceTo(this.cameraTargetPos) < 0.04 &&
        this.controls.target.distanceTo(this.cameraTargetLook) < 0.04
      ) {
        this.cameraFlightActive = false;
      }
    }

    if (!this.povPinwheelId) {
      this.controls.update();
      // Keep camera safely above the meadow terrain and inside the rolling valley
      const camGround = groundHeightAt(this.camera.position.x, this.camera.position.z);
      if (this.camera.position.y < camGround + 0.65) {
        this.camera.position.y = camGround + 0.65;
      }
      const horizDist = Math.hypot(this.camera.position.x, this.camera.position.z);
      if (horizDist > 29) {
        const s = 29 / horizDist;
        this.camera.position.x *= s;
        this.camera.position.z *= s;
      }
      _vec3B.copy(this.controls.target);
      const tDist = Math.hypot(_vec3B.x, _vec3B.z);
      if (tDist > 14) {
        const s = 14 / tDist;
        this.controls.target.x *= s;
        this.controls.target.z *= s;
      }
      const tGround = groundHeightAt(this.controls.target.x, this.controls.target.z);
      if (this.controls.target.y < tGround + 0.25) {
        this.controls.target.y = tGround + 0.25;
      }
    }

    // 5. Render & adaptive resolution pacing
    const t0 = performance.now();
    this.pipeline.render();
    const renderMs = performance.now() - t0;
    this.pipeline.recordFrameDuration(renderMs);

    if (this.pipeline.isSoftwareGl) {
      this.cancelSoftwareWait = this.pipeline.afterSoftwareDraw(this.tick);
    } else {
      this.rafId = window.requestAnimationFrame(this.tick);
    }
  };

  public getNextStyle(current: PinwheelStyle): PinwheelStyle {
    const idx = PINWHEEL_STYLES.findIndex((s) => s.id === current);
    return PINWHEEL_STYLES[(idx + 1) % PINWHEEL_STYLES.length].id;
  }

  public getNextPalette(current: PaletteId): PaletteId {
    const idx = PINWHEEL_PALETTES.findIndex((p) => p.id === current);
    return PINWHEEL_PALETTES[(idx + 1) % PINWHEEL_PALETTES.length].id;
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.cancelSoftwareWait?.();

    const dom = this.pipeline.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.controls.dispose();

    this.clearAllPinwheels();
    this.plantMarker.geometry.dispose();
    (this.plantMarker.material as THREE.Material).dispose();
    this.scene.remove(this.plantMarker);

    this.world.dispose();
    this.vegetation.dispose(this.scene);
    this.effects.dispose(this.scene);
    this.assets.dispose();
    this.currentEnvMap?.dispose();
    this.audio.dispose();
    this.pipeline.dispose();
  }
}

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  DynamicResolutionScaler,
  detectQuality,
  resolveQualityProfile,
  type QualityProfile,
  type QualitySetting,
} from '../engine/quality';
import { PostProcessPipeline } from '../engine/postprocess';
import { VerandaLightingRig } from '../engine/lighting';
import { PollenAndDustSystem, VolumetricLightShafts } from '../engine/effects';
import { HummingbirdRig, type BirdFocusPartId } from './hummingbird';
import { TropicalVerandaScene } from './veranda';
import {
  HummingbirdSimulation,
  PERCH_POSITION,
  type BirdTelemetry,
  type FeederNode,
  type ObstacleZone,
  type RouteMetrics,
} from '../simulation/flightSim';
import { VerandaSoundscape } from '../audio/soundscape';
import type { LightingPresetId, ScenarioId } from '../persistence/storage';

export type CameraPresetId = 'macro' | 'varanda' | 'flores' | 'poleiro';

export interface ProjectedFocusPoint {
  id: BirdFocusPartId;
  x: number; // px relative to viewport
  y: number; // px relative to viewport
  visible: boolean;
}

export interface SceneSnapshot {
  telemetry: BirdTelemetry;
  feeders: FeederNode[];
  obstacles: ObstacleZone[];
  currentRoute: RouteMetrics;
  previousRoute: RouteMetrics | null;
  selectedFeederId: 'A' | 'B' | 'C' | null;
  activeFocusPart: BirdFocusPartId | null;
  cameraPreset: CameraPresetId;
  timeScale: 1 | 0.25;
  paused: boolean;
  canUndo: boolean;
  scenario: ScenarioId;
  seed: number;
  projectedFocus: ProjectedFocusPoint[];
  statusMessage: string | null;
  contextLost: boolean;
  webglError: string | null;
  detectedQualityLabel: string;
  activeQualityLabel: string;
}

export interface SceneControllerCallbacks {
  onSnapshot: (snap: SceneSnapshot) => void;
  onLoadProgress?: (progress: number, phrase: string) => void;
  onReady?: () => void;
  onScenarioComplete?: (scenario: ScenarioId) => void;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.08);
const _hitPoint = new THREE.Vector3();
const _camTargetDesired = new THREE.Vector3();
const _camPosDesired = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _birdVec = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();

function nextFrameSafe(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(done);
    window.setTimeout(done, 48);
  });
}

export class SceneController {
  private container: HTMLElement;
  private callbacks: SceneControllerCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private postProcess!: PostProcessPipeline;
  private lighting!: VerandaLightingRig;
  private shafts!: VolumetricLightShafts;
  private pollen!: PollenAndDustSystem;
  private veranda!: TropicalVerandaScene;
  private birdRig!: HummingbirdRig;

  readonly sim: HummingbirdSimulation;
  readonly audio = new VerandaSoundscape();

  private qualitySetting: QualitySetting;
  private profile: QualityProfile;
  private isSoftwareGl: boolean;
  private detectedLabel: string;
  private resScaler = new DynamicResolutionScaler();

  private lightingPreset: LightingPresetId;
  private reducedMotion: boolean;
  private showRoute: boolean;
  private showFocusPoints: boolean;

  private selectedFeederId: 'A' | 'B' | 'C' | null = null;
  private hoveredFeederId: 'A' | 'B' | 'C' | null = null;
  private draggingFeederId: 'A' | 'B' | 'C' | null = null;
  private dragStartClient = { x: 0, y: 0 };
  private dragMoved = false;

  private cameraPreset: CameraPresetId = 'macro';
  private activeFocusPart: BirdFocusPartId | null = null;
  private cameraFlightActive = false;
  private userControllingCamera = false;

  private rafId = 0;
  private lastTimestamp = 0;
  private lastUiEmit = 0;
  private elapsedReal = 0;
  private isTabHidden = false;
  private isInViewport = true;
  private disposed = false;
  private contextLost = false;
  private webglError: string | null = null;
  private statusMessage: string | null = 'Arraste qualquer alimentador na varanda ou ative 0,25× para observar o batimento em oito.';
  private statusTimeout = 0;
  private lastHoverRaycast = 0;

  private intersectionObserver: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialOpts: {
      quality: QualitySetting;
      lighting: LightingPresetId;
      volume: number;
      muted: boolean;
      reducedMotion: boolean;
      showRoute: boolean;
      showFocusPoints: boolean;
      scenario: ScenarioId;
    },
    callbacks: SceneControllerCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.qualitySetting = initialOpts.quality;
    this.lightingPreset = initialOpts.lighting;
    this.reducedMotion = initialOpts.reducedMotion;
    this.showRoute = initialOpts.showRoute;
    this.showFocusPoints = initialOpts.showFocusPoints;

    const detected = detectQuality();
    this.isSoftwareGl = detected.isSoftwareGl;
    this.detectedLabel =
      detected.tier === 'cinema'
        ? 'Cinema'
        : detected.tier === 'equilibrada'
          ? 'Equilibrada'
          : 'Leve';
    this.profile = resolveQualityProfile(this.qualitySetting);

    this.sim = new HummingbirdSimulation(initialOpts.scenario, 4207);
    this.audio.setVolume(initialOpts.volume, initialOpts.muted);
  }

  async init(): Promise<void> {
    try {
      this.callbacks.onLoadProgress?.(12, 'Preparando a luz dourada da varanda…');
      await nextFrameSafe();
      if (this.disposed) return;

      const width = Math.max(320, this.container.clientWidth || window.innerWidth);
      const height = Math.max(240, this.container.clientHeight || window.innerHeight);

      // WebGLRenderer with antialias: false (MSAA handled inside HalfFloat EffectComposer target)
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.shadowMap.enabled = this.profile.shadowsEnabled;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;

      const initialDpr = this.resScaler.computePixelRatio(this.profile, width, height);
      this.renderer.setPixelRatio(initialDpr);
      this.renderer.setSize(width, height, false);
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.touchAction = 'none';
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();

      // Macro lens FOV (36 deg) gives natural compressed tropical macro bokeh framing
      this.camera = new THREE.PerspectiveCamera(36, width / height, 0.03, 42);
      this.camera.position.set(-0.18, 0.44, 0.88);
      this.camera.layers.enable(0);
      this.camera.layers.enable(1);

      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = !this.isSoftwareGl;
      this.controls.dampingFactor = 0.07;
      this.controls.enablePan = true;
      this.controls.minDistance = 0.24;
      this.controls.maxDistance = 2.45;
      this.controls.minPolarAngle = 0.35;
      this.controls.maxPolarAngle = Math.PI * 0.56;
      this.controls.target.set(-0.08, 0.36, 0.02);
      this.controls.addEventListener('start', this.onControlsStart);
      this.controls.addEventListener('end', this.onControlsEnd);

      this.callbacks.onLoadProgress?.(36, 'Esculpindo flores tubulares e madeira da varanda…');
      await nextFrameSafe();
      if (this.disposed) return;

      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.lighting = new VerandaLightingRig(this.renderer, this.scene, this.lightingPreset, this.profile);
      this.veranda = new TropicalVerandaScene(this.sim.feeders, this.sim.obstacles, this.profile, maxAniso);
      this.scene.add(this.veranda.root);

      this.callbacks.onLoadProgress?.(64, 'Tecendo penas iridescentes e asas articuladas…');
      await nextFrameSafe();
      if (this.disposed) return;

      this.birdRig = new HummingbirdRig(this.profile.heroTextureSize, maxAniso);
      this.scene.add(this.birdRig.root);

      this.shafts = new VolumetricLightShafts();
      this.scene.add(this.shafts.group);

      this.pollen = new PollenAndDustSystem(this.profile.pollenCount);
      this.scene.add(this.pollen.group);

      this.callbacks.onLoadProgress?.(85, 'Calibrando óptica macro e sombras suaves…');
      await nextFrameSafe();
      if (this.disposed) return;

      this.postProcess = new PostProcessPipeline(
        this.renderer,
        this.scene,
        this.camera,
        this.profile,
        this.isSoftwareGl,
      );
      this.postProcess.setSize(width, height);

      // Sync initial frame & shadow map
      const initialTel = this.sim.getTelemetry();
      this.birdRig.applyTelemetry(initialTel, this.sim.timeScale, this.reducedMotion);
      this.veranda.syncFeedersAndObstacles(
        this.sim.feeders,
        this.sim.obstacles,
        null,
        null,
        0,
        this.reducedMotion,
      );
      this.lighting.refreshShadows();

      // Warm up shaders asynchronously on hardware GPUs before first frame
      if (!this.isSoftwareGl && typeof this.renderer.compileAsync === 'function') {
        try {
          await this.renderer.compileAsync(this.scene, this.camera);
        } catch {
          this.renderer.compile(this.scene, this.camera);
        }
      }

      if (this.disposed) return;
      this.attachEvents();
      this.callbacks.onLoadProgress?.(100, 'Pronto para observar o voo.');
      this.emitSnapshot(true);
      this.callbacks.onReady?.();

      this.lastTimestamp = performance.now();
      this.scheduleNextFrame();
    } catch (err) {
      this.webglError =
        err instanceof Error
          ? err.message
          : 'Não foi possível inicializar o contexto WebGL neste dispositivo.';
      this.emitSnapshot(true);
      this.callbacks.onReady?.();
    }
  }

  private attachEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost, false);
    dom.addEventListener('webglcontextrestored', this.onContextRestored, false);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', this.handleResize);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.isInViewport = entry ? entry.isIntersecting : true;
          if (this.isInViewport && !this.isTabHidden && !this.rafId && !this.disposed) {
            this.lastTimestamp = performance.now();
            this.scheduleNextFrame();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private onControlsStart = (): void => {
    this.userControllingCamera = true;
    this.cameraFlightActive = false;
    this.audio.unlock();
  };

  private onControlsEnd = (): void => {
    this.userControllingCamera = false;
  };

  private onVisibilityChange = (): void => {
    this.isTabHidden = document.hidden;
    if (!this.isTabHidden && this.isInViewport && !this.rafId && !this.disposed) {
      this.lastTimestamp = performance.now();
      this.scheduleNextFrame();
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.cancelScheduledFrame();
    this.emitSnapshot(true);
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.handleResize();
    this.lighting.rebuildEnvironmentMap();
    this.lighting.refreshShadows();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
    this.emitSnapshot(true);
  };

  private handleResize = (): void => {
    if (this.disposed || !this.renderer || !this.camera) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const dpr = this.resScaler.computePixelRatio(this.profile, width, height);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.postProcess.setSize(width, height);
  };

  private updateNdcFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private raycastInteractive(e: PointerEvent): THREE.Intersection | null {
    this.updateNdcFromEvent(e);
    _raycaster.layers.set(1);
    _raycaster.setFromCamera(_ndc, this.camera);

    const targets: THREE.Object3D[] = [this.birdRig.hitProxy];
    this.veranda.feederVisuals.forEach((v) => targets.push(v.hitProxy));
    const hits = _raycaster.intersectObjects(targets, false);
    return hits.length > 0 ? hits[0] : null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.audio.unlock();
    this.dragStartClient = { x: e.clientX, y: e.clientY };
    this.dragMoved = false;

    const hit = this.raycastInteractive(e);
    if (!hit) {
      // Empty space -> OrbitControls handles camera orbit freely
      return;
    }

    const meta = hit.object.userData as { interactType?: string; feederId?: 'A' | 'B' | 'C' };
    if (meta.interactType === 'feeder' && meta.feederId) {
      this.draggingFeederId = meta.feederId;
      this.selectedFeederId = meta.feederId;
      this.controls.enabled = false;
      this.sim.snapshotFeedersForUndo();
      this.renderer.domElement.style.cursor = 'grabbing';
      this.audio.playFeederTap();
      this.setStatus(`Movendo alimentador ${meta.feederId} — solte para o beija-flor recalcular a rota.`);
      this.emitSnapshot(true);
    } else if (meta.interactType === 'bird') {
      // Tapping the bird engages macro focus tracking cleanly
      this.setCameraPreset('macro');
      if (!this.activeFocusPart) {
        this.activeFocusPart = 'asas';
      }
      this.setStatus('Foco macro travado sobre a ave.');
      this.emitSnapshot(true);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.draggingFeederId) {
      const distPx = Math.hypot(
        e.clientX - this.dragStartClient.x,
        e.clientY - this.dragStartClient.y,
      );
      if (distPx > 4) this.dragMoved = true;

      this.updateNdcFromEvent(e);
      _raycaster.setFromCamera(_ndc, this.camera);
      if (_raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
        const existing = this.sim.feeders.find((f) => f.id === this.draggingFeederId);
        this.sim.moveFeeder(
          this.draggingFeederId,
          { x: _hitPoint.x, y: existing ? existing.position.y : 0.08, z: _hitPoint.z },
          false,
        );
        this.lighting.refreshShadows();
      }
      return;
    }

    // Throttled hover raycast on desktop for crisp hand cursor & ring highlight
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    const hit = this.raycastInteractive(e);
    let nextHover: 'A' | 'B' | 'C' | null = null;
    if (hit) {
      const meta = hit.object.userData as { interactType?: string; feederId?: 'A' | 'B' | 'C' };
      if (meta.interactType === 'feeder' && meta.feederId) {
        nextHover = meta.feederId;
        this.renderer.domElement.style.cursor = 'grab';
      } else if (meta.interactType === 'bird') {
        this.renderer.domElement.style.cursor = 'pointer';
      }
    } else {
      this.renderer.domElement.style.cursor = 'default';
    }

    if (nextHover !== this.hoveredFeederId) {
      this.hoveredFeederId = nextHover;
    }
  };

  private onPointerUp = (): void => {
    if (this.draggingFeederId) {
      const movedId = this.draggingFeederId;
      this.draggingFeederId = null;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = 'default';
      if (this.dragMoved) {
        this.audio.playFeederTap();
        this.setStatus(`Alimentador ${movedId} reposicionado — observando adaptação da rota.`);
      } else {
        this.setStatus(`Alimentador ${movedId} selecionado. Use as setas ou arraste para mover.`);
      }
      this.lighting.refreshShadows();
      this.emitSnapshot(true);
    }
  };

  // --- PUBLIC COMMAND API (UI & KEYBOARD) ---

  setPaused(paused: boolean): void {
    this.audio.unlock();
    this.sim.paused = paused;
    this.setStatus(paused ? 'Simulação pausada.' : 'Simulação retomada.');
    this.emitSnapshot(true);
  }

  togglePaused(): void {
    this.setPaused(!this.sim.paused);
  }

  setTimeScale(scale: 1 | 0.25): void {
    this.audio.unlock();
    this.sim.timeScale = scale;
    this.setStatus(
      scale < 0.5
        ? 'Câmera lenta 0,25× ativa — observe o batimento em ∞ (energia e rota inalteradas).'
        : 'Velocidade normal 1×.',
    );
    this.emitSnapshot(true);
  }

  setShowRoute(show: boolean): void {
    this.showRoute = show;
    this.setStatus(
      show
        ? 'Visualizando trajetórias em spline (atual em verde-dourado, anterior em âmbar).'
        : 'Trajetórias ocultas.',
    );
    this.emitSnapshot(true);
  }

  setShowFocusPoints(show: boolean): void {
    this.showFocusPoints = show;
    if (!show) this.activeFocusPart = null;
    this.emitSnapshot(true);
  }

  setActiveFocusPart(part: BirdFocusPartId | null): void {
    this.audio.unlock();
    this.activeFocusPart = part;
    if (part) {
      this.cameraPreset = 'macro';
      this.cameraFlightActive = true;
    }
    this.emitSnapshot(true);
  }

  cycleFocusPart(): void {
    const order: Array<BirdFocusPartId | null> = ['asas', 'bico', 'cauda', 'postura', null];
    const idx = order.indexOf(this.activeFocusPart);
    const next = order[(idx + 1) % order.length];
    this.setActiveFocusPart(next);
  }

  setCameraPreset(preset: CameraPresetId): void {
    this.audio.unlock();
    this.cameraPreset = preset;
    if (preset !== 'macro') {
      this.activeFocusPart = null;
    }
    this.cameraFlightActive = true;
    this.emitSnapshot(true);
  }

  selectFeeder(id: 'A' | 'B' | 'C' | null): void {
    this.audio.unlock();
    this.selectedFeederId = id;
    if (id) {
      this.setStatus(`Alimentador ${id} selecionado — arraste ou use as setas do teclado.`);
    }
    this.emitSnapshot(true);
  }

  nudgeSelectedFeeder(dx: number, dz: number): void {
    const id = this.selectedFeederId ?? 'A';
    this.selectedFeederId = id;
    const feeder = this.sim.feeders.find((f) => f.id === id);
    if (!feeder) return;
    this.audio.unlock();
    this.sim.moveFeeder(
      id,
      {
        x: feeder.position.x + dx,
        y: feeder.position.y,
        z: feeder.position.z + dz,
      },
      true,
    );
    this.audio.playFeederTap();
    this.lighting.refreshShadows();
    this.setStatus(`Alimentador ${id} movido — rota atualizada.`);
    this.emitSnapshot(true);
  }

  undoFeederMove(): void {
    this.audio.unlock();
    if (this.sim.undoFeederMove()) {
      this.audio.playFeederTap();
      this.lighting.refreshShadows();
      this.setStatus('Posição anterior dos alimentadores restaurada.');
      this.emitSnapshot(true);
    }
  }

  setScenario(scenario: ScenarioId): void {
    this.audio.unlock();
    this.selectedFeederId = null;
    this.sim.reset(scenario, this.sim.seed, false);
    this.lighting.refreshShadows();
    const msg =
      scenario === 'primeira-rota'
        ? 'Cenário 1: Primeira Rota — observe a sequência simples entre os três alimentadores.'
        : scenario === 'obstaculos'
          ? 'Cenário 2: Obstáculos e Desvios — o sino de bambu e o vaso alteram a spline e o gasto energético.'
          : 'Modo Livre — reposicione alimentadores, alterne obstáculos e compare trajetórias.';
    this.setStatus(msg);
    this.emitSnapshot(true);
  }

  toggleObstacles(): void {
    this.audio.unlock();
    const currentlyActive = this.sim.obstacles.some((o) => o.active);
    this.sim.setObstaclesEnabled(!currentlyActive);
    this.lighting.refreshShadows();
    this.setStatus(
      !currentlyActive
        ? 'Obstáculos suspensos ativados na varanda.'
        : 'Obstáculos removidos — corredor livre.',
    );
    this.emitSnapshot(true);
  }

  resetSimulation(newSeed?: number): void {
    this.audio.unlock();
    const seed = newSeed ?? this.sim.seed;
    this.sim.reset(this.sim.scenario, seed, false);
    this.sim.paused = false;
    this.lighting.refreshShadows();
    this.setStatus(`Simulação reiniciada (semente #${seed}).`);
    this.emitSnapshot(true);
  }

  setLightingPreset(preset: LightingPresetId): void {
    this.lightingPreset = preset;
    this.lighting.setPreset(preset, false);
    this.emitSnapshot(true);
  }

  setQualitySetting(setting: QualitySetting): void {
    this.qualitySetting = setting;
    this.profile = resolveQualityProfile(setting);
    this.resScaler.reset();

    if (this.renderer && this.postProcess && this.lighting) {
      const width = Math.max(320, this.container.clientWidth || window.innerWidth);
      const height = Math.max(240, this.container.clientHeight || window.innerHeight);
      const dpr = this.resScaler.computePixelRatio(this.profile, width, height);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height, false);
      this.renderer.shadowMap.enabled = this.profile.shadowsEnabled;
      this.lighting.applyQualityProfile(this.profile);
      this.postProcess.rebuild(this.profile, width, height);
    }
    this.emitSnapshot(true);
  }

  setAudioSettings(volume: number, muted: boolean): void {
    this.audio.setVolume(volume, muted);
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.emitSnapshot(true);
  }

  /**
   * Captures a clean 16:9 cover PNG directly from the real WebGL scene (no HUD text).
   */
  captureCoverSnapshot(): string | null {
    if (!this.renderer || this.contextLost) return null;
    this.audio.unlock();
    this.audio.playShutterClick();
    this.postProcess.render();
    try {
      const srcCanvas = this.renderer.domElement;
      const targetW = 1280;
      const targetH = 720;
      const out = document.createElement('canvas');
      out.width = targetW;
      out.height = targetH;
      const ctx = out.getContext('2d');
      if (!ctx) return srcCanvas.toDataURL('image/png');

      // Center-crop to exact 16:9 aspect ratio
      const srcAspect = srcCanvas.width / Math.max(1, srcCanvas.height);
      const dstAspect = targetW / targetH;
      let sx = 0;
      let sy = 0;
      let sw = srcCanvas.width;
      let sh = srcCanvas.height;
      if (srcAspect > dstAspect) {
        sw = srcCanvas.height * dstAspect;
        sx = (srcCanvas.width - sw) * 0.5;
      } else {
        sh = srcCanvas.width / dstAspect;
        sy = (srcCanvas.height - sh) * 0.5;
      }
      ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);
      this.setStatus('Capa 16:9 capturada diretamente da cena 3D.');
      this.emitSnapshot(true);
      return out.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private setStatus(msg: string): void {
    this.statusMessage = msg;
    window.clearTimeout(this.statusTimeout);
    this.statusTimeout = window.setTimeout(() => {
      this.statusMessage = null;
      this.emitSnapshot(true);
    }, 4600);
  }

  // --- MAIN RENDER & SIMULATION LOOP ---

  private cancelScheduledFrame(): void {
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    this.rafId = 0;
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.isTabHidden || !this.isInViewport || this.contextLost) {
      this.rafId = 0;
      return;
    }
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.rafId = requestAnimationFrame((ts) => this.tick(ts));
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.rafId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(cb, 80);
        }
      };
      this.rafId = window.setTimeout(poll, 6);
    } else {
      this.rafId = window.setTimeout(cb, 80);
    }
  }

  private tick(now: number): void {
    if (this.disposed || this.isTabHidden || !this.isInViewport || this.contextLost) {
      this.rafId = 0;
      return;
    }

    const frameStart = performance.now();
    const realDt = Math.min(Math.max((now - this.lastTimestamp) / 1000, 0.001), 0.1);
    this.lastTimestamp = now;
    this.elapsedReal += realDt;

    // 1. Advance deterministic fixed-timestep simulation
    const events = this.sim.advanceRealTime(realDt);
    const telemetry = this.sim.getTelemetry();

    // Handle explicit simulation events
    for (const ev of events) {
      if (ev.type === 'sip' && ev.position) {
        _tmpVec.set(ev.position.x, ev.position.y, ev.position.z);
        this.pollen.emitPollenBurst(_tmpVec, 12);
        this.audio.playNectarSip();
      } else if (ev.type === 'route-complete') {
        this.callbacks.onScenarioComplete?.(this.sim.scenario);
        this.setStatus('Rota completa registrada! Ative "Observar rota" para comparar trajetórias e energia.');
      } else if (ev.type === 'route-redirected') {
        this.setStatus('O beija-flor ajustou a spline para o novo posicionamento.');
      }
    }

    // 2. Sync 3D hummingbird, veranda, lighting, volumetric shafts, pollen & routes
    this.birdRig.applyTelemetry(telemetry, this.sim.timeScale, this.reducedMotion);
    this.veranda.syncFeedersAndObstacles(
      this.sim.feeders,
      this.sim.obstacles,
      this.selectedFeederId,
      this.hoveredFeederId,
      telemetry.simTime,
      this.reducedMotion,
    );

    const routes = this.sim.getRouteComparison();
    this.veranda.syncRouteVisuals(
      this.showRoute,
      routes.current,
      routes.previous,
      telemetry.activeSpline,
    );

    this.lighting.update(realDt);
    // Refresh shadow map gently while bird moves in flight (throttled ~15 Hz to keep draw fast)
    if (this.profile.shadowsEnabled && telemetry.state !== 'repouso' && Math.floor(this.elapsedReal * 15) !== Math.floor((this.elapsedReal - realDt) * 15)) {
      this.lighting.refreshShadows();
    }

    this.shafts.update(
      this.elapsedReal,
      this.lighting.currentBeamColor,
      this.lighting.currentBeamOpacity,
      this.lighting.sunLight.position,
    );

    const simDt = this.sim.paused ? 0 : realDt * this.sim.timeScale;
    this.pollen.update(
      telemetry.simTime,
      simDt,
      this.renderer.getPixelRatio(),
      this.lighting.currentBeamColor,
      this.reducedMotion,
    );

    // 3. Smoothly damp camera tracking & macro focus points (respecting veranda bounds)
    this.updateCameraChoreography(realDt, telemetry);

    // 4. Update procedural soundscape
    _birdVec.set(telemetry.position.x, telemetry.position.y, telemetry.position.z);
    const camDistToBird = this.camera.position.distanceTo(_birdVec);
    this.audio.update(realDt, telemetry.wingFreqHz, this.sim.timeScale, this.sim.paused, camDistToBird);

    // 5. Render post-processing pipeline
    this.postProcess.applyGrading(this.lighting.currentGrading, this.elapsedReal, this.reducedMotion);
    this.postProcess.render();

    // 6. Adaptive resolution scaling with hysteresis (hardware GPUs)
    if (!this.isSoftwareGl) {
      const frameMs = performance.now() - frameStart;
      const w = Math.max(320, this.container.clientWidth || window.innerWidth);
      const h = Math.max(240, this.container.clientHeight || window.innerHeight);
      const newDpr = this.resScaler.sample(frameMs, this.profile, w, h);
      if (newDpr !== null) {
        this.renderer.setPixelRatio(newDpr);
        this.renderer.setSize(w, h, false);
        this.postProcess.setSize(w, h);
      }
    }

    // 7. Throttled UI snapshot & projected macro focus points (~24 Hz)
    if (now - this.lastUiEmit > 42 || events.length > 0) {
      this.lastUiEmit = now;
      this.emitSnapshot(false);
    }

    this.scheduleNextFrame();
  }

  private updateCameraChoreography(dt: number, telemetry: BirdTelemetry): void {
    const dampAlpha = 1 - Math.exp(-(this.reducedMotion ? 8.0 : 4.2) * dt);

    if (!this.userControllingCamera) {
      if (this.cameraPreset === 'macro') {
        // Gentle macro lens tracking centered on the hummingbird (or selected anatomical part)
        if (this.activeFocusPart) {
          this.birdRig.focusAnchors[this.activeFocusPart].getWorldPosition(_camTargetDesired);
          const offset =
            this.activeFocusPart === 'asas'
              ? _tmpVec.set(0.08, 0.08, 0.34)
              : this.activeFocusPart === 'bico'
                ? _tmpVec.set(-0.14, 0.04, 0.3)
                : this.activeFocusPart === 'cauda'
                  ? _tmpVec.set(-0.16, 0.08, -0.3)
                  : _tmpVec.set(0.18, 0.06, 0.36);
          _camPosDesired.copy(_camTargetDesired).add(offset);
          this.camera.position.lerp(_camPosDesired, dampAlpha);
          this.controls.target.lerp(_camTargetDesired, dampAlpha * 1.4);
        } else {
          // Comfortable macro framing showing bird + nearby flowers
          _camTargetDesired.set(
            telemetry.position.x * 0.55 + 0.02,
            telemetry.position.y * 0.65 + 0.14,
            telemetry.position.z * 0.45,
          );
          this.controls.target.lerp(_camTargetDesired, dampAlpha * 0.85);

          if (this.cameraFlightActive) {
            _camPosDesired.set(-0.14, 0.44, 0.86);
            this.camera.position.lerp(_camPosDesired, dampAlpha);
            if (this.camera.position.distanceTo(_camPosDesired) < 0.015) {
              this.cameraFlightActive = false;
            }
          }
        }
      } else if (this.cameraFlightActive) {
        if (this.cameraPreset === 'varanda') {
          _camPosDesired.set(0.08, 0.68, 1.42);
          _camTargetDesired.set(0.02, 0.32, 0.0);
        } else if (this.cameraPreset === 'flores') {
          _camPosDesired.set(0.18, 0.32, 0.72);
          _camTargetDesired.set(0.22, 0.34, 0.02);
        } else {
          // poleiro
          _camPosDesired.set(-0.22, 0.44, 0.48);
          _camTargetDesired.set(PERCH_POSITION.x, PERCH_POSITION.y + 0.02, PERCH_POSITION.z);
        }
        this.camera.position.lerp(_camPosDesired, dampAlpha);
        this.controls.target.lerp(_camTargetDesired, dampAlpha);
        if (
          this.camera.position.distanceTo(_camPosDesired) < 0.012 &&
          this.controls.target.distanceTo(_camTargetDesired) < 0.012
        ) {
          this.cameraFlightActive = false;
        }
      }
    }

    // Keep camera safely inside veranda observation envelope (never clips floor or pillar)
    this.camera.position.y = Math.max(0.14, Math.min(1.18, this.camera.position.y));
    this.camera.position.z = Math.max(-0.55, Math.min(2.1, this.camera.position.z));
    this.controls.update();
  }

  private computeProjectedFocusPoints(): ProjectedFocusPoint[] {
    if (!this.showFocusPoints || !this.camera || !this.birdRig) return [];
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const ids: BirdFocusPartId[] = ['asas', 'bico', 'cauda', 'postura'];

    return ids.map((id) => {
      this.birdRig.focusAnchors[id].getWorldPosition(_projVec);
      _projVec.project(this.camera);
      const visible = _projVec.z > -1 && _projVec.z < 1 && Math.abs(_projVec.x) <= 0.96 && Math.abs(_projVec.y) <= 0.92;
      return {
        id,
        x: (_projVec.x * 0.5 + 0.5) * width,
        y: (-_projVec.y * 0.5 + 0.5) * height,
        visible,
      };
    });
  }

  private emitSnapshot(force: boolean): void {
    if (this.disposed && !force) return;
    const routes = this.sim.getRouteComparison();
    this.callbacks.onSnapshot({
      telemetry: this.sim.getTelemetry(),
      feeders: this.sim.feeders.map((f) => ({
        ...f,
        position: { ...f.position },
      })),
      obstacles: this.sim.obstacles.map((o) => ({
        ...o,
        position: { ...o.position },
      })),
      currentRoute: routes.current,
      previousRoute: routes.previous,
      selectedFeederId: this.selectedFeederId,
      activeFocusPart: this.activeFocusPart,
      cameraPreset: this.cameraPreset,
      timeScale: this.sim.timeScale,
      paused: this.sim.paused,
      canUndo: this.sim.canUndoFeederMove(),
      scenario: this.sim.scenario,
      seed: this.sim.seed,
      projectedFocus: this.computeProjectedFocusPoints(),
      statusMessage: this.statusMessage,
      contextLost: this.contextLost,
      webglError: this.webglError,
      detectedQualityLabel: this.detectedLabel,
      activeQualityLabel: this.profile.label,
    });
  }

  dispose(): void {
    this.disposed = true;
    this.cancelScheduledFrame();
    window.clearTimeout(this.statusTimeout);

    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();

    if (this.controls) {
      this.controls.removeEventListener('start', this.onControlsStart);
      this.controls.removeEventListener('end', this.onControlsEnd);
      this.controls.dispose();
    }

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('pointermove', this.onPointerMove);
      dom.removeEventListener('webglcontextlost', this.onContextLost);
      dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    }

    this.postProcess?.dispose();
    this.lighting?.dispose();
    this.shafts?.dispose();
    this.pollen?.dispose();
    this.veranda?.dispose();
    this.birdRig?.dispose();
    this.audio.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentElement === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}

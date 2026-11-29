import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  BathEngineState,
  BathUndoSnapshot,
  CameraPresetId,
  InteractionTool,
  SensorySettings,
  ToyKind,
} from '../types/bath';
import { createBathroomScene, type BathroomSceneHandles } from './bathroom';
import { WaterSimulation } from './waterSim';
import { FoamAndBubblesSystem } from './foamSystem';
import { ToyPhysicsSystem, type FloatingToy } from './toys';
import { BathroomLightingRig } from './lighting';
import { BathRenderPipeline, detectQuality } from './renderPipeline';
import { BathAudioEngine } from './audio';
import { TUB_SPEC } from './model';

interface CameraPreset {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  geral: {
    pos: new THREE.Vector3(0.45, 2.05, 2.38),
    target: new THREE.Vector3(-0.04, 0.56, -0.02),
  },
  agua: {
    pos: new THREE.Vector3(0.18, 1.24, 1.52),
    target: new THREE.Vector3(-0.05, 0.58, 0.0),
  },
  patinhos: {
    pos: new THREE.Vector3(1.15, 1.22, 1.18),
    target: new THREE.Vector3(-0.18, 0.62, 0.02),
  },
  cima: {
    pos: new THREE.Vector3(0.0, 2.75, 0.72),
    target: new THREE.Vector3(0.0, 0.52, 0.0),
  },
};

export interface BathEngineCallbacks {
  onStateChange: (state: BathEngineState) => void;
  onProgress?: (progress: number, phrase: string) => void;
  onReady?: () => void;
}

const _ndc = new THREE.Vector2();
const _hitPt = new THREE.Vector3();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * Full interactive 3D Children's Bathtub engine orchestrator.
 * Owns the Three.js Scene, Camera, OrbitControls, Water Simulation, Foam & Bubbles,
 * Floating Toys, Sunlit Bathroom, Lighting Rig, Post-Processing Pipeline, and Web Audio.
 */
export class BathExperience {
  private readonly container: HTMLElement;
  private readonly callbacks: BathEngineCallbacks;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly pipeline: BathRenderPipeline;
  private readonly lighting: BathroomLightingRig;
  private readonly bathroom: BathroomSceneHandles;
  private readonly water: WaterSimulation;
  private readonly foam: FoamAndBubblesSystem;
  private readonly toys: ToyPhysicsSystem;
  private readonly audio: BathAudioEngine;

  private readonly raycaster = new THREE.Raycaster();
  private readonly gpuInfo = detectQuality();

  private settings: SensorySettings;
  private state: BathEngineState;
  private undoStack: BathUndoSnapshot[] = [];

  // Camera smooth flight
  private camFlying = false;
  private camGoalPos = CAMERA_PRESETS.geral.pos.clone();
  private camGoalTarget = CAMERA_PRESETS.geral.target.clone();

  // Pointer & touch gesture tracking
  private activePointerId: number | null = null;
  private pointerDownPos = { x: 0, y: 0 };
  private pointerMoved = false;
  private draggingToy: FloatingToy | null = null;
  private lastDragWorld = new THREE.Vector3();
  private brushingWater = false;
  private lastBrushTime = 0;
  private lastHoverRaycast = 0;
  private isDraining = false;
  private drainVisualTimer = 0;

  // Frame lifecycle & visibility pausing
  private frameId = 0;
  private disposed = false;
  private hiddenByTab = false;
  private hiddenByViewport = false;
  private manualPaused = false;
  private lastFrameMs = 0;
  private elapsed = 0;
  private shadowRefreshTimer = 0;
  private uiSyncTimer = 0;
  private faucetFoamTimer = 0;

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;

  constructor(
    container: HTMLElement,
    initialSettings: SensorySettings,
    callbacks: BathEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.settings = { ...initialSettings };

    const activeQuality =
      initialSettings.qualitySelection === 'auto'
        ? this.gpuInfo.detectedQuality
        : initialSettings.qualitySelection;

    this.state = {
      tool: 'play',
      faucetOn: false,
      waterLevel: 0.68,
      foamCount: 0,
      toyCount: 0,
      cameraPreset: 'geral',
      detectedQuality: this.gpuInfo.detectedQuality,
      activeQuality,
      canUndo: false,
      statusMessage: 'Toque na água, mova os patinhos ou ligue a torneira.',
      isPaused: false,
      contextLost: false,
    };

    // 1. Render pipeline & Camera
    this.pipeline = new BathRenderPipeline(container, activeQuality, this.gpuInfo.isSoftwareGl);
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.08, 25);
    this.camera.position.copy(CAMERA_PRESETS.geral.pos);

    // 2. Constrained OrbitControls (never clips through walls or floor)
    this.controls = new OrbitControls(this.camera, this.pipeline.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.geral.target);
    this.controls.enableDamping = !this.gpuInfo.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.25;
    this.controls.maxDistance = 3.35;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minAzimuthAngle = -Math.PI * 0.44;
    this.controls.maxAzimuthAngle = Math.PI * 0.44;
    this.controls.addEventListener('start', () => {
      this.camFlying = false;
    });
    this.controls.update();

    // 3. Build modular scene components
    const maxAniso = this.gpuInfo.isSoftwareGl
      ? 1
      : Math.min(8, this.pipeline.renderer.capabilities.getMaxAnisotropy());

    this.callbacks.onProgress?.(0.28, 'Preparando a banheira quentinha…');
    this.bathroom = createBathroomScene(maxAniso, activeQuality === 'cinema');
    this.scene.add(this.bathroom.root);

    this.callbacks.onProgress?.(0.54, 'Enchendo de água cristalina…');
    this.water = new WaterSimulation();
    this.water.setImmediateWaterLevel(this.state.waterLevel);
    this.scene.add(this.water.causticsMesh, this.water.mesh, this.water.hitPlane);

    this.callbacks.onProgress?.(0.72, 'Fazendo espuma fofinha…');
    this.foam = new FoamAndBubblesSystem();
    this.foam.seedInitialFoam(0.32, this.water.getRadii().rx, this.water.getRadii().rz);
    this.scene.add(this.foam.group);

    this.callbacks.onProgress?.(0.86, 'Chamando os patinhos de borracha…');
    this.toys = new ToyPhysicsSystem();
    this.toys.spawnInitialRoster(this.water.getWaterY());
    this.scene.add(this.toys.group);

    // 4. Lighting, PMREM & Composer
    this.lighting = new BathroomLightingRig(
      this.scene,
      this.pipeline.renderer,
      activeQuality,
      this.gpuInfo.isSoftwareGl,
    );
    this.lighting.setMood(this.settings.lightingMood);
    this.lighting.setBrightnessScale(this.settings.lightIntensity);
    this.pipeline.initComposer(this.scene, this.camera);

    // 5. Web Audio Engine
    this.audio = new BathAudioEngine(this.settings);

    // Apply initial sensory settings
    this.applySensorySettings(this.settings);
    this.pipeline.refreshShadows();

    // Pre-warm shaders on hardware GPU
    if (!this.gpuInfo.isSoftwareGl) {
      this.pipeline.renderer.compile(this.scene, this.camera);
    }

    // Bind DOM events
    this.bindEvents();

    // Observers for responsive layout & off-screen pausing
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.hiddenByViewport = !entries[0]?.isIntersecting;
        this.checkLoopPause();
      },
      { threshold: 0.05 },
    );
    this.intersectionObserver.observe(container);

    // Emit ready state and start loop
    this.syncStateToReact();
    this.callbacks.onProgress?.(1.0, 'Tudo pronto para brincar!');
    this.callbacks.onReady?.();

    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private bindEvents(): void {
    const dom = this.pipeline.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindEvents(): void {
    const dom = this.pipeline.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.state.contextLost = true;
    this.syncStateToReact();
  };

  private onContextRestored = (): void => {
    this.state.contextLost = false;
    this.pipeline.initComposer(this.scene, this.camera);
    this.pipeline.refreshShadows();
    this.syncStateToReact();
  };

  private onVisibilityChange = (): void => {
    this.hiddenByTab = document.hidden;
    this.checkLoopPause();
  };

  private checkLoopPause(): void {
    if (this.disposed) return;
    const paused = this.hiddenByTab || this.hiddenByViewport || this.manualPaused;
    if (!paused && this.frameId === 0) {
      this.lastFrameMs = performance.now();
      this.scheduleNextFrame();
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pipeline.resize(w, h);
  }

  private updateRaycasterFromEvent(e: PointerEvent): void {
    const rect = this.pipeline.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.disposed || this.state.contextLost) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    this.audio.unlock();
    this.activePointerId = e.pointerId;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.pointerMoved = false;

    this.updateRaycasterFromEvent(e);

    // 1. Pop rising iridescent soap bubbles first (delightful in any tool mode!)
    const popped = this.foam.tryPopBubbleByRay(this.raycaster.ray);
    if (popped) {
      this.audio.playBubblePop(0.5 + Math.random() * 0.4, 0.34);
      this.setStatus('Ploc! Bolinha estourada!');
      return;
    }

    // 2. Tap directly on the brass faucet -> toggle running water
    if (this.raycaster.intersectObject(this.bathroom.faucetHitMesh, false).length > 0) {
      this.toggleFaucet();
      return;
    }

    // 3. Tap directly on the soap dispenser bottle -> pump extra foam & bubbles!
    if (this.raycaster.intersectObject(this.bathroom.soapHitMesh, false).length > 0) {
      this.pumpSoapBottle();
      return;
    }

    // 4. Tool-specific water & toy interactions
    if (this.state.tool === 'play') {
      const toyHits = this.raycaster.intersectObjects(this.toys.hitMeshes, false);
      if (toyHits.length > 0) {
        const toy = toyHits[0].object.userData.toy as FloatingToy;
        this.pushUndoSnapshot();
        this.draggingToy = toy;
        toy.isDragging = true;
        this.controls.enabled = false;
        this.lastDragWorld.set(toy.x, this.water.getWaterY(), toy.z);
        this.toys.setHoveredToy(toy);
        this.audio.playToySound(toy.kind);
        this.toys.bounceToy(toy, this.water, this.foam);
        this.setStatus(`Brincando com ${toy.label}!`);
        this.audio.speakHint(toy.label);
        return;
      }
    }

    // 5. Check if touching the water surface inside the tub
    const waterHits = this.raycaster.intersectObject(this.water.hitPlane, false);
    if (waterHits.length > 0) {
      const pt = waterHits[0].point;
      this.brushingWater = true;
      this.controls.enabled = false;
      this.lastBrushTime = performance.now();

      if (this.state.tool === 'foam') {
        this.pushUndoSnapshot();
        this.foam.spawnFoamCluster(pt.x, pt.z, 9, 0.14);
        this.water.addRipple(pt.x, pt.z, -0.014, 0.12);
        this.audio.playFoamPuff();
        this.setStatus('Espuma fofinha criada!');
      } else {
        const power = this.state.tool === 'waves' ? -0.036 : -0.025;
        this.water.addRipple(pt.x, pt.z, power, 0.16);
        this.foam.pushFoam(pt.x, pt.z, 0.25, 0.65);
        this.foam.spawnSplash(pt.x, this.water.getWaterY(), pt.z, 4, 0.55);
        this.toys.nudgeFromTouch(pt.x, pt.z, this.state.tool === 'waves' ? 0.65 : 0.38);
        this.audio.playWaterSwirl(0.75);
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.disposed || this.state.contextLost) return;

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) {
      this.pointerMoved = true;
    }

    // Dragging a floating toy smoothly across the water surface
    if (this.draggingToy && e.pointerId === this.activePointerId) {
      this.updateRaycasterFromEvent(e);
      _dragPlane.constant = -this.water.getWaterY();
      if (this.raycaster.ray.intersectPlane(_dragPlane, _hitPt)) {
        const { rx, rz } = this.water.getRadii();
        const maxRx = Math.max(0.24, rx - this.draggingToy.radius * 0.98);
        const maxRz = Math.max(0.2, rz - this.draggingToy.radius * 0.98);

        let tx = _hitPt.x;
        let tz = _hitPt.z;
        const ed = Math.hypot(tx / maxRx, tz / maxRz);
        if (ed > 1.0) {
          tx /= ed;
          tz /= ed;
        }

        const vx = (tx - this.draggingToy.x) * 14;
        const vz = (tz - this.draggingToy.z) * 14;
        this.draggingToy.vx = THREE.MathUtils.clamp(vx, -2.2, 2.2);
        this.draggingToy.vz = THREE.MathUtils.clamp(vz, -2.2, 2.2);
        this.draggingToy.x = tx;
        this.draggingToy.z = tz;

        // Smoothly turn toy nose toward movement direction
        const moveDist = Math.hypot(tx - this.lastDragWorld.x, tz - this.lastDragWorld.z);
        if (moveDist > 0.025) {
          const desiredYaw = Math.atan2(tx - this.lastDragWorld.x, tz - this.lastDragWorld.z);
          let diff = desiredYaw - this.draggingToy.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.draggingToy.yaw += diff * 0.28;
          this.lastDragWorld.set(tx, this.water.getWaterY(), tz);

          this.water.addRipple(tx, tz, -0.018, this.draggingToy.radius * 1.0);
          this.foam.pushFoam(tx, tz, this.draggingToy.radius * 1.65, 0.7);
          this.audio.playWaterSwirl(0.55);
          this.pipeline.refreshShadows();
        }
      }
      return;
    }

    // Brushing waves or painting foam on the water
    if (this.brushingWater && e.pointerId === this.activePointerId) {
      const now = performance.now();
      if (now - this.lastBrushTime < 28) return;
      this.lastBrushTime = now;

      this.updateRaycasterFromEvent(e);
      const waterHits = this.raycaster.intersectObject(this.water.hitPlane, false);
      if (waterHits.length > 0) {
        const pt = waterHits[0].point;
        if (this.state.tool === 'foam') {
          this.foam.spawnFoamCluster(pt.x, pt.z, 5, 0.13);
          this.water.addRipple(pt.x, pt.z, -0.008, 0.11);
          this.audio.playFoamPuff();
        } else {
          const power = this.state.tool === 'waves' ? -0.028 : -0.018;
          this.water.addRipple(pt.x, pt.z, power, 0.14);
          this.foam.pushFoam(pt.x, pt.z, 0.22, 0.55);
          this.toys.nudgeFromTouch(pt.x, pt.z, this.state.tool === 'waves' ? 0.45 : 0.26);
          this.audio.playWaterSwirl(0.5);
        }
      }
      return;
    }

    // Hover cursor & highlight feedback (throttled to ~20Hz)
    if (e.pointerType === 'mouse' && this.activePointerId === null) {
      const now = performance.now();
      if (now - this.lastHoverRaycast < 48) return;
      this.lastHoverRaycast = now;

      this.updateRaycasterFromEvent(e);
      const canvas = this.pipeline.renderer.domElement;

      if (this.state.tool === 'play') {
        const toyHits = this.raycaster.intersectObjects(this.toys.hitMeshes, false);
        if (toyHits.length > 0) {
          this.toys.setHoveredToy(toyHits[0].object.userData.toy as FloatingToy);
          canvas.style.cursor = 'grab';
          return;
        }
      }
      this.toys.setHoveredToy(null);

      if (
        this.raycaster.intersectObject(this.bathroom.faucetHitMesh, false).length > 0 ||
        this.raycaster.intersectObject(this.bathroom.soapHitMesh, false).length > 0
      ) {
        canvas.style.cursor = 'pointer';
        return;
      }

      if (this.raycaster.intersectObject(this.water.hitPlane, false).length > 0) {
        canvas.style.cursor = this.state.tool === 'foam' ? 'crosshair' : 'pointer';
        return;
      }
      canvas.style.cursor = 'default';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    if (this.draggingToy) {
      this.draggingToy.isDragging = false;
      if (this.pointerMoved) {
        this.water.addRipple(this.draggingToy.x, this.draggingToy.z, -0.02, this.draggingToy.radius * 1.1);
      }
      this.draggingToy = null;
      this.pipeline.refreshShadows();
    }
    this.brushingWater = false;
    this.controls.enabled = true;
    this.activePointerId = null;
  };

  // =========================================================================
  // PUBLIC CONTROLS API (Called by the React UI HUD)
  // =========================================================================

  public setTool(tool: InteractionTool): void {
    this.audio.unlock();
    this.state.tool = tool;
    const labels: Record<InteractionTool, string> = {
      play: 'Modo Brincar: mova os patinhos ou toque na água.',
      waves: 'Modo Ondas: deslize o dedo na água para fazer ondas.',
      foam: 'Modo Espuma: passe o dedo na água para criar espuma fofinha.',
    };
    this.setStatus(labels[tool]);
    if (tool === 'waves') this.audio.speakHint('Fazer ondas!');
    if (tool === 'foam') this.audio.speakHint('Criar espuma!');
    if (tool === 'play') this.audio.speakHint('Brincar com os patinhos!');
  }

  public toggleFaucet(explicit?: boolean): void {
    this.audio.unlock();
    this.pushUndoSnapshot();
    const next = explicit !== undefined ? explicit : !this.state.faucetOn;
    this.state.faucetOn = next;
    this.audio.playFaucetValveClick();
    this.audio.setFaucetRunning(next, this.water.getWaterLevel());
    this.setStatus(next ? 'Torneira ligada! A água está quentinha.' : 'Torneira fechada.');
    this.audio.speakHint(next ? 'Torneira ligada!' : 'Torneira fechada!');
    this.pipeline.refreshShadows();
  }

  public setWaterLevel(level: number, recordUndo = false): void {
    this.audio.unlock();
    if (recordUndo) this.pushUndoSnapshot();
    const clamped = THREE.MathUtils.clamp(level, 0.14, 0.94);
    const lowering = clamped < this.water.getTargetWaterLevel() - 0.015;
    this.water.setTargetWaterLevel(clamped);
    this.state.waterLevel = clamped;
    if (lowering) {
      this.isDraining = true;
      this.drainVisualTimer = 0.9;
      this.audio.playDrainGurgle();
    } else {
      this.water.addRipple(0, 0, 0.012, 0.35);
      this.audio.playWaterDrop(0.55, 0.18);
    }
    this.audio.setFaucetRunning(this.state.faucetOn, clamped);
    this.syncStateToReact();
  }

  public adjustWaterLevel(delta: number): void {
    this.setWaterLevel(this.water.getTargetWaterLevel() + delta, true);
    this.setStatus(delta > 0 ? 'Mais água quentinha!' : 'Esvaziando um pouquinho a banheira.');
    this.audio.speakHint(delta > 0 ? 'Enchendo a banheira!' : 'Abaixando a água!');
  }

  public pumpSoapBottle(): void {
    this.audio.unlock();
    this.pushUndoSnapshot();
    const trigger = this.bathroom.soapHitMesh.userData.triggerPump as (() => void) | undefined;
    trigger?.();
    const { rx, rz } = this.water.getRadii();
    for (let i = 0; i < 3; i++) {
      const cx = (Math.random() - 0.35) * rx * 0.95;
      const cz = (Math.random() - 0.5) * rz * 0.95;
      this.foam.spawnFoamCluster(cx, cz, 11, 0.18);
      this.foam.spawnAirBubble(cx, this.water.getWaterY() + 0.08, cz, true);
    }
    this.water.addRipple(0.35, 0.05, -0.02, 0.18);
    this.audio.playFoamPuff();
    this.setStatus('Mais espuma fofinha e bolhas de sabão!');
    this.audio.speakHint('Mais espuma!');
  }

  public clearFoam(): void {
    this.audio.unlock();
    this.pushUndoSnapshot();
    this.foam.clearFoam();
    this.setStatus('Espuma enxaguada! A água ficou limpinha.');
    this.syncStateToReact();
  }

  public addToy(kind: ToyKind): void {
    this.audio.unlock();
    this.pushUndoSnapshot();
    const { rx, rz } = this.water.getRadii();
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.25 + Math.random() * 0.42;
    const x = Math.cos(angle) * rx * dist;
    const z = Math.sin(angle) * rz * dist;
    const toy = this.toys.spawnToy(kind, x, z, Math.random() * Math.PI * 2, this.water.getWaterY() + 0.14);
    this.toys.bounceToy(toy, this.water, this.foam);
    this.audio.playToySound(kind);
    this.pipeline.refreshShadows();
    this.setStatus(`${toy.label} entrou na banheira!`);
    this.audio.speakHint(toy.label);
  }

  public removeToy(kind: ToyKind): void {
    this.audio.unlock();
    if (this.toys.countByKind(kind) === 0) return;
    this.pushUndoSnapshot();
    this.toys.removeLastOfKind(kind);
    this.pipeline.refreshShadows();
    this.setStatus('Brinquedo guardado no cestinho.');
    this.syncStateToReact();
  }

  public getToyCounts(): Record<ToyKind, number> {
    return {
      'duck-mama': this.toys.countByKind('duck-mama'),
      'duck-baby-yellow': this.toys.countByKind('duck-baby-yellow'),
      'duck-baby-mint': this.toys.countByKind('duck-baby-mint'),
      sailboat: this.toys.countByKind('sailboat'),
      whale: this.toys.countByKind('whale'),
      starfish: this.toys.countByKind('starfish'),
      'bath-cup': this.toys.countByKind('bath-cup'),
    };
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.state.cameraPreset = preset;
    const cfg = CAMERA_PRESETS[preset];
    this.camGoalPos.copy(cfg.pos);
    this.camGoalTarget.copy(cfg.target);
    this.camFlying = true;
    this.syncStateToReact();
  }

  public cycleCameraPreset(): void {
    const order: CameraPresetId[] = ['geral', 'agua', 'patinhos', 'cima'];
    const next = order[(order.indexOf(this.state.cameraPreset) + 1) % order.length];
    this.setCameraPreset(next);
  }

  public applySensorySettings(next: SensorySettings): void {
    const prevQualitySel = this.settings.qualitySelection;
    this.settings = { ...next };

    this.audio.applySettings(next);
    this.lighting.setMood(next.lightingMood);
    this.lighting.setBrightnessScale(next.lightIntensity);

    const calm = next.reducedMotion || next.contemplativeMode;
    this.water.setWaveScale(calm ? 0.45 : 1.0);
    this.toys.setReducedMotion(calm);
    this.foam.setSensoryOptions(next.reducedParticles, calm);

    if (next.qualitySelection !== prevQualitySel) {
      const targetQ =
        next.qualitySelection === 'auto' ? this.gpuInfo.detectedQuality : next.qualitySelection;
      this.state.activeQuality = targetQ;
      this.bathroom.setQuality(targetQ === 'cinema');
      this.lighting.setQuality(targetQ);
      this.pipeline.setQuality(targetQ, this.scene, this.camera);
    }

    this.syncStateToReact();
  }

  public forceLightModeAfterContextLoss(): void {
    this.state.contextLost = false;
    this.settings.qualitySelection = 'leve';
    this.state.activeQuality = 'leve';
    this.bathroom.setQuality(false);
    this.lighting.setQuality('leve');
    this.pipeline.setQuality('leve', this.scene, this.camera);
    this.syncStateToReact();
  }

  public setPaused(paused: boolean): void {
    this.manualPaused = paused;
    this.state.isPaused = paused;
    this.syncStateToReact();
    this.checkLoopPause();
  }

  private pushUndoSnapshot(): void {
    const snap: BathUndoSnapshot = {
      waterLevel: this.water.getTargetWaterLevel(),
      faucetOn: this.state.faucetOn,
      foamDensity: this.foam.getFoamDensity(),
      toys: this.toys.getSnapshots(),
    };
    this.undoStack.push(snap);
    if (this.undoStack.length > 15) this.undoStack.shift();
    this.state.canUndo = this.undoStack.length > 0;
  }

  public undo(): void {
    this.audio.unlock();
    const snap = this.undoStack.pop();
    if (!snap) return;

    this.state.faucetOn = snap.faucetOn;
    this.audio.setFaucetRunning(snap.faucetOn, snap.waterLevel);
    this.water.setTargetWaterLevel(snap.waterLevel);
    this.state.waterLevel = snap.waterLevel;
    this.toys.restoreSnapshots(snap.toys, this.water.getWaterY());
    this.foam.seedInitialFoam(snap.foamDensity, this.water.getRadii().rx, this.water.getRadii().rz);
    this.state.canUndo = this.undoStack.length > 0;
    this.pipeline.refreshShadows();
    this.setStatus('Ação desfeita!');
  }

  public resetEnvironment(): void {
    this.audio.unlock();
    this.pushUndoSnapshot();
    this.state.faucetOn = false;
    this.audio.setFaucetRunning(false, 0.68);
    this.water.clearWaves();
    this.water.setTargetWaterLevel(0.68);
    this.state.waterLevel = 0.68;
    this.foam.seedInitialFoam(0.32, this.water.getRadii().rx, this.water.getRadii().rz);
    this.toys.spawnInitialRoster(this.water.getWaterY());
    this.setCameraPreset('geral');
    this.pipeline.refreshShadows();
    this.setStatus('Banheira novinha em folha! Vamos brincar!');
    this.audio.speakHint('Banheira prontinha de novo!');
  }

  private setStatus(msg: string): void {
    this.state.statusMessage = msg;
    this.syncStateToReact();
  }

  private syncStateToReact(): void {
    this.state.foamCount = this.foam.getActiveFoamCount();
    this.state.toyCount = this.toys.toys.length;
    this.state.canUndo = this.undoStack.length > 0;
    this.callbacks.onStateChange({ ...this.state });
  }

  // =========================================================================
  // MAIN ANIMATION LOOP (with Software-WebGL afterDraw pacing)
  // =========================================================================

  private afterDrawSoftwareGl(cb: () => void): void {
    const gl = this.pipeline.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.hiddenByTab || this.hiddenByViewport || this.manualPaused) {
      this.frameId = 0;
      return;
    }
    if (this.pipeline.isSoftwareGl) {
      this.afterDrawSoftwareGl(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    this.frameId = 0;
    if (this.disposed || this.hiddenByTab || this.hiddenByViewport || this.manualPaused) return;

    const now = performance.now();
    const rawDt = Math.max(1 / 120, Math.min(0.06, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.elapsed += rawDt;

    // 1. Smooth damped camera preset flight
    if (this.camFlying) {
      const k = 5.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, k, rawDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, k, rawDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, k, rawDt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, k, rawDt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, k, rawDt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, k, rawDt);
      if (this.camera.position.distanceToSquared(this.camGoalPos) < 0.0004) {
        this.camFlying = false;
      }
    }
    this.controls.update();

    // 2. Faucet gently fills the tub & creates bubbly foam & splash droplets where stream lands
    if (this.state.faucetOn) {
      const curTarget = this.water.getTargetWaterLevel();
      if (curTarget < 0.92) {
        const nextLevel = Math.min(0.92, curTarget + rawDt * 0.032);
        this.water.setTargetWaterLevel(nextLevel);
        this.state.waterLevel = nextLevel;
      } else {
        // Gentle automatic overflow safety so the bath never spills!
        this.state.faucetOn = false;
        this.audio.setFaucetRunning(false, 0.92);
        this.setStatus('A banheira ficou cheinha! Torneira fechada.');
        this.audio.speakHint('Banheira cheinha!');
      }

      this.faucetFoamTimer += rawDt;
      if (this.faucetFoamTimer > 0.24) {
        this.faucetFoamTimer = 0;
        this.foam.spawnSplash(TUB_SPEC.faucetDropX, this.water.getWaterY(), TUB_SPEC.faucetDropZ, 3, 0.65);
        this.foam.spawnFoamCluster(TUB_SPEC.faucetDropX + 0.04, TUB_SPEC.faucetDropZ, 2, 0.14);
      }
    }

    if (this.drainVisualTimer > 0) {
      this.drainVisualTimer -= rawDt;
      if (this.drainVisualTimer <= 0) this.isDraining = false;
    }

    // 3. Step water wave simulation, foam, toys, bathroom & lighting
    this.water.update(rawDt, this.state.faucetOn);
    this.foam.update(rawDt, this.elapsed, this.water, this.state.faucetOn);
    this.toys.update(rawDt, this.elapsed, this.water, this.foam, this.state.faucetOn);
    this.bathroom.update(
      rawDt,
      this.elapsed,
      this.state.faucetOn,
      this.water.getWaterY(),
      this.isDraining,
      this.settings.reducedMotion || this.settings.contemplativeMode,
      this.settings.reducedParticles,
    );
    const lightingMoved = this.lighting.update(rawDt, this.elapsed, this.bathroom, this.water);

    // Refresh shadows on demand (throttled when toys bob or lighting transitions)
    this.shadowRefreshTimer += rawDt;
    if (lightingMoved || this.shadowRefreshTimer >= 0.18) {
      this.shadowRefreshTimer = 0;
      this.pipeline.refreshShadows();
    }

    // Sync lightweight UI numbers (water level / foam count) at ~6Hz
    this.uiSyncTimer += rawDt;
    if (this.uiSyncTimer >= 0.18) {
      this.uiSyncTimer = 0;
      this.state.waterLevel = this.water.getWaterLevel();
      this.state.foamCount = this.foam.getActiveFoamCount();
      this.callbacks.onStateChange({ ...this.state });
    }

    // 4. Render frame & record adaptive performance duration
    const t0 = performance.now();
    this.pipeline.render(this.scene, this.camera, this.elapsed, this.lighting.getCurrentExposure());
    this.pipeline.recordFrameDuration(performance.now() - t0);

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.frameId = 0;
    this.unbindEvents();
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.controls.dispose();
    this.audio.dispose();
    this.toys.dispose();
    this.foam.dispose();
    this.water.dispose();
    this.bathroom.dispose();
    this.lighting.dispose();
    this.pipeline.dispose();
  }
}

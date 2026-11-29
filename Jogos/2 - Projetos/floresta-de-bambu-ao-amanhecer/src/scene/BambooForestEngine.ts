import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CLIMATE_PRESETS,
  type CameraMode,
  type ClimatePresetId,
  type CraftType,
  type PlacedStructureInfo,
  type QualityLevel,
  type QualitySetting,
  type SceneSnapshot,
  type ToolMode,
  type ViewpointId,
} from '../types';
import { createBambooTextureLibrary, type BambooTextureLibrary } from './pbr';
import {
  BRIDGES,
  createTerrainSystem,
  distanceToStreamEdge,
  groundHeightAt,
  isPointOnBridge,
  isWalkableAt,
  PLAYABLE_RADIUS,
  streamCenterX,
  walkableHeightAt,
  type TerrainSystem,
} from './terrain';
import { createArchedBridge, createShishiOdoshi, createStoneLantern } from './model';
import { createBambooForestSystem, type BambooForestSystem } from './bamboo';
import { createLightingSystem, type LightingSystem } from './lighting';
import { createForestEffectsSystem, type ForestEffectsSystem } from './effects';
import { createPostPipeline, type PostPipeline } from './postprocessing';
import { BambooAudioEngine } from './audio';
import { createCraftingSystem, type CraftingSystem } from './crafting';

interface CameraFlight {
  active: boolean;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  startLook: THREE.Vector3;
  targetLook: THREE.Vector3;
  progress: number;
  duration: number;
  endMode?: CameraMode;
}

const PIXEL_BUDGET: Record<QualityLevel, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

/**
 * Non-blocking frame yield that never hangs in background tabs.
 */
function nextFrame(): Promise<void> {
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

function probeGpu(): { isSoftwareGl: boolean; detected: QualityLevel } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return { isSoftwareGl: true, detected: 'leve' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(gpu)) {
      return { isSoftwareGl: true, detected: 'leve' };
    }
    const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile || /Intel|Mali|Adreno|PowerVR|Apple GPU/i.test(gpu)) {
      return { isSoftwareGl: false, detected: 'equilibrada' };
    }
    return { isSoftwareGl: false, detected: 'cinema' };
  } catch {
    return { isSoftwareGl: true, detected: 'leve' };
  }
}

export class BambooForestEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: SceneSnapshot) => void;

  private isSoftwareGl = false;
  private detectedQuality: QualityLevel = 'equilibrada';
  private qualitySetting: QualitySetting = 'auto';
  private activeQuality: QualityLevel = 'equilibrada';
  private dynamicScale = 1.0;
  private emaFrameMs = 16.0;
  private scaleCooldown = 0;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;

  private textures!: BambooTextureLibrary;
  private terrain!: TerrainSystem;
  private bamboo!: BambooForestSystem;
  private lighting!: LightingSystem;
  private effects!: ForestEffectsSystem;
  private post!: PostPipeline;
  private crafting!: CraftingSystem;
  private audio = new BambooAudioEngine();

  // Hero world props
  private heroLanterns: Array<{ flameMesh: THREE.Mesh; light: THREE.PointLight; phase: number }> = [];
  private heroShishi: {
    group: THREE.Group;
    rockerPivot: THREE.Group;
    cycle: number;
    pos: THREE.Vector3;
  } | null = null;

  // Interactive & locomotion state
  private climate: ClimatePresetId = 'amanhecer';
  private windStrength = 0.38;
  private mistDensity = 0.55;
  private sunElevation = 16;
  private toolMode: ToolMode = 'explorar';
  private cameraMode: CameraMode = 'caminhar';
  private activeCraft: CraftType = 'torii';
  private audioEnabled = true;
  private audioVolume = 0.65;
  private reducedMotion = false;
  private statusMessage = 'Caminhe pelas pedras ou atravesse a ponte sobre o córrego';
  private statusTimer = 0;

  // Player walk controller
  private playerPos = new THREE.Vector3(BRIDGES[0].centerX + 5.6, 0.2, 5.4);
  private walkYaw = -2.35; // Facing across the clearing toward the arched bridge & dawn sunbeams
  private walkPitch = 0.04;
  private walkTarget: THREE.Vector3 | null = null;
  private walkKeys = { w: false, a: false, s: false, d: false };
  private touchMove = { x: 0, y: 0 };
  private stepDistAccum = 0;
  private walkBobPhase = 0;
  private isOnBridge = false;

  // "Ver do lugar" state
  private viewingFromStructure = false;
  private hiddenViewedObject: THREE.Object3D | null = null;
  private savedBeforeView: {
    pos: THREE.Vector3;
    yaw: number;
    pitch: number;
    mode: CameraMode;
  } | null = null;

  // Camera smooth flight
  private flight: CameraFlight = {
    active: false,
    startPos: new THREE.Vector3(),
    targetPos: new THREE.Vector3(),
    startLook: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
    progress: 1,
    duration: 1.4,
  };

  // Pointer gesture tracking
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDown = false;
  private pointerMoved = false;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private lastBrushWorld = new THREE.Vector3();
  private hasBrushWorld = false;
  private lastHoverRaycast = 0;

  // Lifecycle & shadow scheduling
  private disposed = false;
  private paused = false;
  private canvasVisible = true;
  private contextLost = false;
  private frameId = 0;
  private lastFrameTs = 0;
  private elapsed = 0;
  private shadowDirty = true;
  private shadowWindTimer = 0;
  private loading = true;
  private loadingProgress = 0;
  private loadingPhrase = 'Despertando a floresta de bambus…';
  private observer: IntersectionObserver | null = null;

  // Pre-allocated scratch vectors (zero GC in loop)
  private _vForward = new THREE.Vector3();
  private _vRight = new THREE.Vector3();
  private _vMove = new THREE.Vector3();
  private _vLook = new THREE.Vector3();
  private _vHit = new THREE.Vector3();
  private _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(container: HTMLElement, onSnapshot: (snap: SceneSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const probe = probeGpu();
    this.isSoftwareGl = probe.isSoftwareGl;
    this.detectedQuality = probe.detected;
    this.activeQuality = probe.detected;

    this.emitSnapshot();
    void this.init();
  }

  private emitSnapshot(): void {
    this.onSnapshot({
      loading: this.loading,
      loadingProgress: this.loadingProgress,
      loadingPhrase: this.loadingPhrase,
      contextLost: this.contextLost,
      qualitySetting: this.qualitySetting,
      detectedQuality: this.detectedQuality,
      activeQuality: this.activeQuality,
      climate: this.climate,
      windStrength: this.windStrength,
      mistDensity: this.mistDensity,
      sunElevation: this.sunElevation,
      toolMode: this.toolMode,
      cameraMode: this.cameraMode,
      activeCraft: this.activeCraft,
      selectedStructure: this.crafting ? this.crafting.getSelectedInfo() : null,
      viewingFromStructure: this.viewingFromStructure,
      placedCount: this.crafting ? this.crafting.getPlacedList().length : 0,
      audioEnabled: this.audioEnabled,
      audioVolume: this.audioVolume,
      reducedMotion: this.reducedMotion,
      statusMessage: this.statusMessage,
      isOnBridge: this.isOnBridge,
    });
  }

  private setStatus(msg: string, duration = 4.2): void {
    this.statusMessage = msg;
    this.statusTimer = duration;
    this.emitSnapshot();
  }

  private computePixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const budget = PIXEL_BUDGET[this.activeQuality];
    const maxByBudget = Math.sqrt(budget / (w * h));
    const native = Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(0.65, Math.min(native, maxByBudget) * this.dynamicScale);
  }

  private async init(): Promise<void> {
    try {
      this.loadingProgress = 12;
      this.loadingPhrase = 'Preparando o orvalho e as fibras de bambu…';
      this.emitSnapshot();
      await nextFrame();
      if (this.disposed) return;

      // 1. Renderer (no native antialias — MSAA is handled by HalfFloat EffectComposer!)
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;

      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const pr = this.computePixelRatio();
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h);
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(56, w / h, 0.14, 150);

      // 2. Procedural PBR Textures
      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.textures = createBambooTextureLibrary(maxAniso, this.activeQuality === 'cinema');

      this.loadingProgress = 34;
      this.loadingPhrase = 'Esculpindo o córrego e o caminho de pedras…';
      this.emitSnapshot();
      await nextFrame();
      if (this.disposed) return;

      // 3. Terrain, creek & stepping stone path
      this.terrain = createTerrainSystem(this.textures);
      this.scene.add(this.terrain.group);

      // 4. Handcrafted arched bridges & hero sanctuary props
      for (const spec of BRIDGES) {
        const bridge = createArchedBridge(spec, this.textures);
        this.scene.add(bridge);
      }

      // Two serene stone lanterns near the main bridge & clearing
      const lanternSpots = [
        { x: BRIDGES[0].centerX + 3.25, z: BRIDGES[0].centerZ + 1.55, rot: -0.6 },
        { x: BRIDGES[0].centerX - 3.35, z: BRIDGES[0].centerZ - 1.45, rot: 2.4 },
      ];
      lanternSpots.forEach((spot, i) => {
        const built = createStoneLantern(this.textures);
        built.group.position.set(spot.x, groundHeightAt(spot.x, spot.z), spot.z);
        built.group.rotation.y = spot.rot;
        this.scene.add(built.group);
        this.heroLanterns.push({
          flameMesh: built.flameMesh,
          light: built.light,
          phase: i * 2.1,
        });
      });

      // Hero Shishi-Odoshi water fountain by the creek bank
      const shishiX = streamCenterX(-3.2) + 2.45;
      const shishiZ = -3.2;
      const shishiBuilt = createShishiOdoshi(this.textures);
      const shishiY = groundHeightAt(shishiX, shishiZ);
      shishiBuilt.group.position.set(shishiX, shishiY, shishiZ);
      shishiBuilt.group.rotation.y = -0.35;
      this.scene.add(shishiBuilt.group);
      this.heroShishi = {
        group: shishiBuilt.group,
        rockerPivot: shishiBuilt.rockerPivot,
        cycle: 1.5,
        pos: new THREE.Vector3(shishiX, shishiY + 0.5, shishiZ),
      };

      this.loadingProgress = 58;
      this.loadingPhrase = 'Plantando os colmos de bambu e sua copa…';
      this.emitSnapshot();
      await nextFrame();
      if (this.disposed) return;

      // 5. High-density Instanced Multi-LOD Bamboo Grove + Physics
      this.bamboo = createBambooForestSystem(this.textures);
      this.bamboo.physics.reducedMotion = this.reducedMotion;
      this.bamboo.applyQuality(this.activeQuality);
      this.scene.add(this.bamboo.group);

      // 6. Lighting, Dawn Sky & PMREM Reflections
      this.lighting = createLightingSystem(this.scene, this.renderer);
      this.lighting.applyQuality(this.activeQuality, this.isSoftwareGl);

      this.loadingProgress = 78;
      this.loadingPhrase = 'Filtrando os raios de sol pela neblina…';
      this.emitSnapshot();
      await nextFrame();
      if (this.disposed) return;

      // 7. Volumetric Sunbeams, Valley Mist, Dew Motes, Leaves, Rain & Fireflies
      this.effects = createForestEffectsSystem(this.textures);
      this.effects.applyQuality(this.activeQuality);
      this.scene.add(this.effects.group);

      // 8. Artisanal Bamboo Crafting System
      this.crafting = createCraftingSystem(this.textures);
      this.scene.add(this.crafting.group);
      this.scene.add(this.crafting.previewGroup);

      // 9. Post-processing Pipeline (HalfFloat MSAA + half-res Selective GTAO + Bloom + Unified ACES/Grade/sRGB)
      this.post = createPostPipeline(this.renderer, this.scene, this.camera, this.isSoftwareGl);
      this.post.rebuild(this.activeQuality, w, h, pr);

      // 10. OrbitControls (active when in Órbita mode)
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = !this.isSoftwareGl;
      this.controls.dampingFactor = 0.065;
      this.controls.maxPolarAngle = Math.PI * 0.485;
      this.controls.minPolarAngle = 0.16;
      this.controls.minDistance = 2.6;
      this.controls.maxDistance = 30.0;
      this.controls.enabled = false;
      this.controls.addEventListener('start', () => {
        this.flight.active = false;
      });

      // Set starting exploratory eye pose overlooking the stone path, main bridge, and dawn shafts
      this.playerPos.y = walkableHeightAt(this.playerPos.x, this.playerPos.z);
      this.syncWalkCameraImmediate();

      this.loadingProgress = 92;
      this.loadingPhrase = 'Compilando a luz da manhã…';
      this.emitSnapshot();
      await nextFrame();
      if (this.disposed) return;

      // Pre-compile shaders cleanly before first frame on GPU devices
      if (!this.isSoftwareGl && typeof this.renderer.compileAsync === 'function') {
        try {
          await this.renderer.compileAsync(this.scene, this.camera);
        } catch {
          this.renderer.compile(this.scene, this.camera);
        }
      }

      // Attach DOM, visibility, intersection, and WebGL context listeners
      this.attachEvents();
      this.refreshShadows();

      this.loadingProgress = 100;
      this.loading = false;
      this.emitSnapshot();

      // Send a gentle welcome morning breeze wave across the grove
      this.bamboo.physics.triggerGust(1.1, -24, -14);

      this.lastFrameTs = performance.now();
      this.scheduleNextFrame();
    } catch (err) {
      console.error('Erro ao inicializar Floresta de Bambu:', err);
      this.contextLost = true;
      this.loading = false;
      this.emitSnapshot();
    }
  }

  private syncWalkCameraImmediate(): void {
    const eyeY = this.playerPos.y + 1.62;
    this.camera.position.set(this.playerPos.x, eyeY, this.playerPos.z);
    const cosP = Math.cos(this.walkPitch);
    this._vLook.set(
      this.playerPos.x + Math.sin(this.walkYaw) * cosP * 8,
      eyeY + Math.sin(this.walkPitch) * 8,
      this.playerPos.z + Math.cos(this.walkYaw) * cosP * 8
    );
    this.camera.lookAt(this._vLook);
  }

  public refreshShadows(): void {
    this.shadowDirty = true;
  }

  private attachEvents(): void {
    const dom = this.renderer.domElement;

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('visibilitychange', this.handleVisibility);

    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    if ('IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(
        (entries) => {
          this.canvasVisible = entries[0]?.isIntersecting ?? true;
          this.updatePauseState();
        },
        { threshold: 0.02 }
      );
      this.observer.observe(this.container);
    }
  }

  private updatePauseState(): void {
    const shouldPause = document.hidden || !this.canvasVisible || this.contextLost;
    if (shouldPause === this.paused) return;
    this.paused = shouldPause;
    this.audio.setSuspended(shouldPause);
    if (!shouldPause && !this.disposed) {
      this.lastFrameTs = performance.now();
      this.scheduleNextFrame();
    }
  }

  private handleVisibility = (): void => {
    this.updatePauseState();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.updatePauseState();
    this.emitSnapshot();
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.setQualitySetting('leve');
    this.updatePauseState();
    this.emitSnapshot();
  };

  private handleResize = (): void => {
    if (this.disposed || !this.renderer) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const pr = this.computePixelRatio();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.post.resize(w, h, pr);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.audio.unlock();

    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') {
      this.walkKeys.w = true;
      this.walkTarget = null;
      this.cancelViewFromStructure();
    } else if (k === 's' || e.key === 'ArrowDown') {
      this.walkKeys.s = true;
      this.walkTarget = null;
      this.cancelViewFromStructure();
    } else if (k === 'a' || e.key === 'ArrowLeft') {
      this.walkKeys.a = true;
      this.walkTarget = null;
      this.cancelViewFromStructure();
    } else if (k === 'd' || e.key === 'ArrowRight') {
      this.walkKeys.d = true;
      this.walkTarget = null;
      this.cancelViewFromStructure();
    } else if (k === 'r') {
      if (this.toolMode === 'construir') {
        this.rotatePreview();
      } else if (this.crafting.getSelectedInfo()) {
        this.rotateSelectedStructure();
      }
    } else if (k === 'g') {
      this.triggerWindGust();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') this.walkKeys.w = false;
    else if (k === 's' || e.key === 'ArrowDown') this.walkKeys.s = false;
    else if (k === 'a' || e.key === 'ArrowLeft') this.walkKeys.a = false;
    else if (k === 'd' || e.key === 'ArrowRight') this.walkKeys.d = false;
  };

  private setPointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastGround(clientX: number, clientY: number, out: THREE.Vector3): boolean {
    this.setPointerNdc(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.terrain.terrainMesh, false);
    if (hits.length > 0) {
      out.copy(hits[0].point);
      return true;
    }
    // Fallback horizontal plane intersection for distant grazing angles
    return this.raycaster.ray.intersectPlane(this._plane, out) !== null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.audio.unlock();

    this.pointerDown = true;
    this.pointerMoved = false;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.hasBrushWorld = false;

    // Disable OrbitControls while directly gesturing with Brisa or Construir
    if (this.toolMode === 'brisa' || this.toolMode === 'construir') {
      this.controls.enabled = false;
      if (this.toolMode === 'brisa' && this.raycastGround(e.clientX, e.clientY, this._vHit)) {
        this.lastBrushWorld.copy(this._vHit);
        this.hasBrushWorld = true;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const now = performance.now();

    if (this.pointerDown) {
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 6) {
        this.pointerMoved = true;
      }
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (this.toolMode === 'brisa') {
        // Sweep physical wind directly through bamboo stalks & ripple creek water!
        if (this.raycastGround(e.clientX, e.clientY, this._vHit)) {
          if (this.hasBrushWorld) {
            const vx = this._vHit.x - this.lastBrushWorld.x;
            const vz = this._vHit.z - this.lastBrushWorld.z;
            const len = Math.hypot(vx, vz);
            if (len > 0.08) {
              const nx = vx / len;
              const nz = vz / len;
              this.bamboo.physics.applyBrushImpulse(
                this._vHit.x,
                this._vHit.z,
                nx,
                nz,
                4.8,
                Math.min(11, 4.0 + len * 3.8)
              );
              if (Math.random() < 0.35) {
                this.effects.spawnDetachedLeaves(this._vHit.x, 4.5 + Math.random() * 5, this._vHit.z, 2);
              }
              if (distanceToStreamEdge(this._vHit.x, this._vHit.z) < 0.8) {
                this.terrain.addWaterRipple(this._vHit.x, this._vHit.z, 0.9);
              }
              this.refreshShadows();
            }
          }
          this.lastBrushWorld.copy(this._vHit);
          this.hasBrushWorld = true;
        }
        return;
      }

      // First-person look drag in Caminhar mode
      if (this.cameraMode === 'caminhar' && this.toolMode === 'explorar' && !this.viewingFromStructure) {
        this.flight.active = false;
        this.walkYaw -= dx * 0.0046;
        this.walkPitch = Math.max(-0.62, Math.min(0.88, this.walkPitch - dy * 0.0042));
        return;
      }
    }

    // Hover feedback (throttled to ~25Hz)
    if (now - this.lastHoverRaycast > 40) {
      this.lastHoverRaycast = now;
      if (this.toolMode === 'construir') {
        if (this.raycastGround(e.clientX, e.clientY, this._vHit)) {
          this.crafting.setPreviewVisible(true);
          const valid = this.crafting.updatePreviewPosition(this._vHit);
          this.renderer.domElement.style.cursor = valid ? 'pointer' : 'not-allowed';
        }
      } else if (this.toolMode === 'brisa') {
        this.renderer.domElement.style.cursor = 'grab';
      } else {
        this.setPointerNdc(e.clientX, e.clientY);
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        const craftHits = this.raycaster.intersectObject(this.crafting.group, true);
        const shishiHits = this.heroShishi
          ? this.raycaster.intersectObject(this.heroShishi.group, true)
          : [];
        this.renderer.domElement.style.cursor =
          craftHits.length > 0 || shishiHits.length > 0 ? 'pointer' : 'default';
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    this.hasBrushWorld = false;

    // Restore OrbitControls if we are in Orbit mode
    if (this.cameraMode === 'orbita' && this.toolMode === 'explorar' && !this.viewingFromStructure) {
      this.controls.enabled = true;
    }

    // Tap without drag = click action
    if (!this.pointerMoved) {
      if (this.toolMode === 'construir') {
        if (this.raycastGround(e.clientX, e.clientY, this._vHit)) {
          this.crafting.updatePreviewPosition(this._vHit);
          const placed = this.crafting.placeAtPreview();
          if (placed) {
            this.audio.playCraftTap();
            this.refreshShadows();
            this.setStatus(`${placed.label} construído na clareira`);
          } else {
            this.setStatus('Escolha um ponto livre em solo firme para construir');
          }
        }
        return;
      }

      if (this.toolMode === 'brisa') {
        if (this.raycastGround(e.clientX, e.clientY, this._vHit)) {
          this.bamboo.physics.triggerGust(1.6, this._vHit.x - 10, this._vHit.z - 8);
          this.effects.spawnDetachedLeaves(this._vHit.x, 6.5, this._vHit.z, 7);
          if (distanceToStreamEdge(this._vHit.x, this._vHit.z) < 1.2) {
            this.terrain.addWaterRipple(this._vHit.x, this._vHit.z, 1.25);
          }
          this.audio.playBambooClack(0.5, 1.0, 4.0);
          this.setStatus('Uma brisa fresca atravessou os bambus');
        }
        return;
      }

      // Explorar click: check crafted structure selection, hero shishi-odoshi, creek ripple, or walk-to
      this.setPointerNdc(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      const selected = this.crafting.selectByRaycaster(this.raycaster);
      if (selected) {
        this.audio.playBambooClack(0.32, 1.35, 2.5);
        this.setStatus(`${selected.label} selecionado`);
        return;
      }

      if (this.heroShishi) {
        const shHits = this.raycaster.intersectObject(this.heroShishi.group, true);
        if (shHits.length > 0) {
          this.heroShishi.cycle = 5.4;
          const d = this.camera.position.distanceTo(this.heroShishi.pos);
          this.audio.playShishiKnock(d);
          this.setStatus('O shishi-odoshi inclinou e soou na pedra');
          return;
        }
      }

      // Clear selection if clicking elsewhere
      if (this.crafting.getSelectedInfo()) {
        this.crafting.clearSelection();
        this.emitSnapshot();
      }

      if (this.raycastGround(e.clientX, e.clientY, this._vHit)) {
        // Ripple creek if clicking water
        if (distanceToStreamEdge(this._vHit.x, this._vHit.z) < 0.25 && !isPointOnBridge(this._vHit.x, this._vHit.z, this.crafting.getExtraWalkways())) {
          this.terrain.addWaterRipple(this._vHit.x, this._vHit.z, 1.3);
          this.setStatus('Ondas suaves correram pelo córrego');
          return;
        }

        // Click-to-walk in Caminhar mode
        if (this.cameraMode === 'caminhar' && !this.viewingFromStructure) {
          const extras = this.crafting.getExtraWalkways();
          if (isWalkableAt(this._vHit.x, this._vHit.z, extras)) {
            this.walkTarget = this._vHit.clone();
            this.flight.active = false;
          }
        }
      }
    }
  };

  // --- Public UI API ---

  public setClimate(id: ClimatePresetId): void {
    this.climate = id;
    const meta = CLIMATE_PRESETS.find((c) => c.id === id);
    if (meta) {
      this.windStrength = meta.windBase;
      this.mistDensity = meta.mistBase;
      this.sunElevation = meta.sunElevation;
      this.bamboo.physics.windStrength = this.windStrength;
      this.lighting.setMistMultiplier(this.mistDensity / 0.55);
    }
    this.lighting.setClimate(id, false);
    this.refreshShadows();
    this.setStatus(`Clima em transição para ${meta?.label ?? id}`);
  }

  public setWindStrength(val: number): void {
    this.windStrength = Math.max(0.05, Math.min(1.0, val));
    this.bamboo.physics.windStrength = this.windStrength;
    this.emitSnapshot();
  }

  public setMistDensity(val: number): void {
    this.mistDensity = Math.max(0.0, Math.min(1.0, val));
    this.lighting.setMistMultiplier(this.mistDensity / 0.55);
    this.emitSnapshot();
  }

  public setSunElevation(deg: number): void {
    this.sunElevation = Math.max(5, Math.min(58, deg));
    this.lighting.setSunElevationOverride(this.sunElevation);
    this.refreshShadows();
    this.emitSnapshot();
  }

  public triggerWindGust(): void {
    this.audio.unlock();
    const strength = 1.35 + this.windStrength * 1.1;
    this.bamboo.physics.triggerGust(
      strength,
      this.playerPos.x - this.bamboo.physics.windDirX * 18,
      this.playerPos.z - this.bamboo.physics.windDirZ * 18
    );
    this.effects.spawnDetachedLeaves(this.camera.position.x, 7.5, this.camera.position.z, 10);
    this.audio.playBambooCreak(0.45);
    this.refreshShadows();
    this.setStatus('Rajada de vento propagando pela floresta');
  }

  public setToolMode(mode: ToolMode): void {
    this.audio.unlock();
    this.toolMode = mode;
    this.crafting.setPreviewVisible(mode === 'construir');
    if (mode !== 'explorar') {
      this.cancelViewFromStructure();
      this.controls.enabled = false;
    } else if (this.cameraMode === 'orbita') {
      this.controls.enabled = true;
    }

    if (mode === 'brisa') {
      this.setStatus('Arraste sobre os bambus para soprar vento e sacudir as folhas');
    } else if (mode === 'construir') {
      this.setStatus('Toque no solo para erguer a estrutura artesanal (R gira)');
    } else {
      this.setStatus('Explore a trilha, atravesse as pontes ou toque nos objetos');
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.audio.unlock();
    this.cancelViewFromStructure();
    this.cameraMode = mode;
    this.walkTarget = null;
    this.flight.active = false;

    if (mode === 'orbita') {
      this.controls.enabled = this.toolMode === 'explorar';
      this.controls.target.set(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z);
      const offset = new THREE.Vector3(
        -Math.sin(this.walkYaw) * 9.5,
        4.6,
        -Math.cos(this.walkYaw) * 9.5
      );
      this.flyCameraTo(
        this.playerPos.clone().add(offset),
        this.controls.target.clone(),
        1.1,
        'orbita'
      );
      this.setStatus('Modo órbita livre — arraste para contemplar a floresta');
    } else {
      this.controls.enabled = false;
      const eyeY = walkableHeightAt(this.playerPos.x, this.playerPos.z, this.crafting.getExtraWalkways()) + 1.62;
      const cosP = Math.cos(this.walkPitch);
      const look = new THREE.Vector3(
        this.playerPos.x + Math.sin(this.walkYaw) * cosP * 8,
        eyeY + Math.sin(this.walkPitch) * 8,
        this.playerPos.z + Math.cos(this.walkYaw) * cosP * 8
      );
      this.flyCameraTo(new THREE.Vector3(this.playerPos.x, eyeY, this.playerPos.z), look, 1.0, 'caminhar');
      this.setStatus('Modo caminhada — use WASD, setas ou toque no caminho');
    }
    this.emitSnapshot();
  }

  public setTouchMove(x: number, y: number): void {
    this.audio.unlock();
    this.touchMove.x = x;
    this.touchMove.y = y;
    if (Math.hypot(x, y) > 0.05) {
      this.walkTarget = null;
      this.cancelViewFromStructure();
    }
  }

  public setActiveCraft(type: CraftType): void {
    this.activeCraft = type;
    this.crafting.setPreviewType(type);
    if (this.toolMode !== 'construir') {
      this.setToolMode('construir');
    } else {
      this.emitSnapshot();
    }
  }

  public rotatePreview(): void {
    this.crafting.rotatePreview(Math.PI / 4);
    this.audio.playCraftTap();
  }

  public rotateSelectedStructure(): void {
    if (this.crafting.rotateSelected()) {
      this.audio.playCraftTap();
      this.refreshShadows();
      this.emitSnapshot();
    }
  }

  public triggerSelectedStructure(): void {
    this.audio.unlock();
    const msg = this.crafting.triggerSelected((type, pos) => {
      const dist = this.camera.position.distanceTo(pos);
      if (type === 'fonte') this.audio.playShishiKnock(dist);
      else if (type === 'sino') this.audio.playWindChime(dist);
      else this.audio.playCraftTap();
    });
    if (msg) this.setStatus(msg);
  }

  public removeSelectedStructure(): void {
    this.cancelViewFromStructure();
    if (this.crafting.removeSelected()) {
      this.audio.playBambooClack(0.35, 0.9, 2.0);
      this.refreshShadows();
      this.setStatus('Estrutura retirada e devolvida à mata');
    }
  }

  public clearAllStructures(): void {
    this.cancelViewFromStructure();
    this.crafting.clearAll();
    this.refreshShadows();
    this.setStatus('Estruturas artesanais removidas');
  }

  public viewFromSelectedStructure(): void {
    const view = this.crafting.getSelectedEyeView();
    if (!view) return;
    if (!this.viewingFromStructure) {
      this.savedBeforeView = {
        pos: this.camera.position.clone(),
        yaw: this.walkYaw,
        pitch: this.walkPitch,
        mode: this.cameraMode,
      };
    } else if (this.hiddenViewedObject) {
      this.hiddenViewedObject.visible = true;
    }

    this.viewingFromStructure = true;
    this.hiddenViewedObject = view.hideObject;
    this.hiddenViewedObject.visible = false;
    this.controls.enabled = false;
    this.camera.near = 0.06;
    this.camera.updateProjectionMatrix();
    this.flyCameraTo(view.position, view.lookAt, 1.15);
    this.setStatus('Vendo a floresta a partir da estrutura');
  }

  public cancelViewFromStructure(): void {
    if (!this.viewingFromStructure) return;
    this.viewingFromStructure = false;
    if (this.hiddenViewedObject) {
      this.hiddenViewedObject.visible = true;
      this.hiddenViewedObject = null;
    }
    this.camera.near = 0.14;
    this.camera.updateProjectionMatrix();

    if (this.savedBeforeView) {
      const saved = this.savedBeforeView;
      this.savedBeforeView = null;
      this.walkYaw = saved.yaw;
      this.walkPitch = saved.pitch;
      this.cameraMode = saved.mode;
      const cosP = Math.cos(this.walkPitch);
      const look = saved.pos.clone().add(
        new THREE.Vector3(Math.sin(this.walkYaw) * cosP * 6, Math.sin(this.walkPitch) * 6, Math.cos(this.walkYaw) * cosP * 6)
      );
      this.flyCameraTo(saved.pos, look, 0.95, saved.mode);
    }
    this.emitSnapshot();
  }

  public goToViewpoint(id: ViewpointId): void {
    this.audio.unlock();
    this.cancelViewFromStructure();
    this.walkTarget = null;

    const b0 = BRIDGES[0];
    let pos: THREE.Vector3;
    let look: THREE.Vector3;
    let mode: CameraMode = 'caminhar';

    switch (id) {
      case 'ponte':
        pos = new THREE.Vector3(b0.centerX + 3.4, walkableHeightAt(b0.centerX + 3.4, b0.centerZ + 0.4) + 1.65, b0.centerZ + 0.5);
        look = new THREE.Vector3(b0.centerX - 3.0, b0.deckBaseY + 1.3, b0.centerZ - 0.5);
        break;
      case 'trilha':
        pos = new THREE.Vector3(streamCenterX(9.5) + 5.2, walkableHeightAt(streamCenterX(9.5) + 5.2, 9.5) + 1.55, 9.5);
        look = new THREE.Vector3(b0.centerX + 1.0, 2.2, b0.centerZ);
        break;
      case 'fonte': {
        const sp = this.heroShishi ? this.heroShishi.pos : new THREE.Vector3(1.5, 0.4, -3.2);
        pos = new THREE.Vector3(sp.x + 2.6, sp.y + 1.15, sp.z + 2.4);
        look = new THREE.Vector3(sp.x, sp.y + 0.35, sp.z);
        break;
      }
      case 'copa':
        pos = new THREE.Vector3(b0.centerX + 4.4, walkableHeightAt(b0.centerX + 4.4, 2.4) + 1.3, 2.4);
        look = new THREE.Vector3(b0.centerX + 6.5, 13.5, -2.8);
        break;
      case 'geral':
      default:
        pos = new THREE.Vector3(b0.centerX + 9.2, 5.2, 9.6);
        look = new THREE.Vector3(b0.centerX, 1.6, b0.centerZ - 1.5);
        mode = 'orbita';
        break;
    }

    this.cameraMode = mode;
    if (mode === 'caminhar') {
      this.playerPos.set(pos.x, walkableHeightAt(pos.x, pos.z, this.crafting.getExtraWalkways()), pos.z);
      const dir = look.clone().sub(pos).normalize();
      this.walkYaw = Math.atan2(dir.x, dir.z);
      this.walkPitch = Math.asin(Math.max(-0.7, Math.min(0.85, dir.y)));
      this.controls.enabled = false;
    } else {
      this.controls.target.copy(look);
      this.controls.enabled = this.toolMode === 'explorar';
    }

    this.flyCameraTo(pos, look, 1.35, mode);
    this.emitSnapshot();
  }

  private flyCameraTo(
    targetPos: THREE.Vector3,
    targetLook: THREE.Vector3,
    duration = 1.25,
    endMode?: CameraMode
  ): void {
    this.flight.active = true;
    this.flight.startPos.copy(this.camera.position);
    this.flight.targetPos.copy(targetPos);

    this.camera.getWorldDirection(this._vForward);
    this.flight.startLook.copy(this.camera.position).addScaledVector(this._vForward, 8);
    this.flight.targetLook.copy(targetLook);
    this.flight.progress = 0;
    this.flight.duration = this.reducedMotion ? 0.2 : duration;
    this.flight.endMode = endMode;
  }

  public setQualitySetting(setting: QualitySetting): void {
    this.qualitySetting = setting;
    const resolved: QualityLevel = setting === 'auto' ? this.detectedQuality : setting;
    this.activeQuality = resolved;
    this.dynamicScale = 1.0;

    if (this.renderer && this.post && this.bamboo && this.lighting && this.effects) {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const pr = this.computePixelRatio();
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h);
      this.bamboo.applyQuality(resolved);
      this.lighting.applyQuality(resolved, this.isSoftwareGl);
      this.effects.applyQuality(resolved);
      this.post.rebuild(resolved, w, h, pr);
      this.refreshShadows();
    }
    this.emitSnapshot();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    this.audio.setEnabled(enabled);
    this.emitSnapshot();
  }

  public setAudioVolume(volume: number): void {
    this.audioVolume = Math.max(0, Math.min(1, volume));
    this.audio.setVolume(this.audioVolume);
    this.emitSnapshot();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (this.bamboo) this.bamboo.physics.reducedMotion = reduced;
    this.emitSnapshot();
  }

  // --- Frame loop with software-WebGL fenceSync pacing + adaptive resolution ---

  private scheduleNextFrame(): void {
    if (this.disposed || this.paused) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed && !this.paused) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.paused) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateWalkLocomotion(dt: number): number {
    if (this.cameraMode !== 'caminhar' || this.viewingFromStructure || this.flight.active) {
      return 0;
    }

    const extras = this.crafting.getExtraWalkways();
    let moveForward = (this.walkKeys.w ? 1 : 0) - (this.walkKeys.s ? 1 : 0) + this.touchMove.y;
    let moveRight = (this.walkKeys.d ? 1 : 0) - (this.walkKeys.a ? 1 : 0) + this.touchMove.x;

    let speed = 0;
    const walkSpeed = 3.65;

    if (Math.abs(moveForward) > 0.04 || Math.abs(moveRight) > 0.04) {
      const mag = Math.min(1, Math.hypot(moveForward, moveRight));
      moveForward /= Math.max(1, Math.hypot(moveForward, moveRight));
      moveRight /= Math.max(1, Math.hypot(moveForward, moveRight));

      this._vForward.set(Math.sin(this.walkYaw), 0, Math.cos(this.walkYaw));
      this._vRight.set(-Math.cos(this.walkYaw), 0, Math.sin(this.walkYaw));
      this._vMove
        .set(0, 0, 0)
        .addScaledVector(this._vForward, moveForward)
        .addScaledVector(this._vRight, moveRight)
        .multiplyScalar(walkSpeed * mag * dt);

      const nextX = this.playerPos.x + this._vMove.x;
      const nextZ = this.playerPos.z + this._vMove.z;

      if (isWalkableAt(nextX, nextZ, extras)) {
        this.playerPos.x = nextX;
        this.playerPos.z = nextZ;
        speed = walkSpeed * mag;
      } else if (isWalkableAt(nextX, this.playerPos.z, extras)) {
        this.playerPos.x = nextX;
        speed = walkSpeed * mag * 0.6;
      } else if (isWalkableAt(this.playerPos.x, nextZ, extras)) {
        this.playerPos.z = nextZ;
        speed = walkSpeed * mag * 0.6;
      }
    } else if (this.walkTarget) {
      const dx = this.walkTarget.x - this.playerPos.x;
      const dz = this.walkTarget.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) {
        this.walkTarget = null;
      } else {
        const step = Math.min(dist, walkSpeed * dt);
        const nx = this.playerPos.x + (dx / dist) * step;
        const nz = this.playerPos.z + (dz / dist) * step;
        if (isWalkableAt(nx, nz, extras)) {
          this.playerPos.x = nx;
          this.playerPos.z = nz;
          speed = step / Math.max(0.001, dt);
        } else {
          this.walkTarget = null;
        }
      }
    }

    // Clamp player within playable grove perimeter
    const r = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (r > PLAYABLE_RADIUS - 0.8) {
      const sc = (PLAYABLE_RADIUS - 0.8) / r;
      this.playerPos.x *= sc;
      this.playerPos.z *= sc;
    }

    const targetY = walkableHeightAt(this.playerPos.x, this.playerPos.z, extras);
    this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, targetY, 10, dt);

    const nowBridge = isPointOnBridge(this.playerPos.x, this.playerPos.z, extras);
    if (nowBridge !== this.isOnBridge) {
      this.isOnBridge = nowBridge;
      if (nowBridge) {
        this.setStatus('Atravessando a ponte de bambu sobre o córrego', 2.8);
      } else {
        this.emitSnapshot();
      }
    }

    // Footstep sound & gentle stride bob
    if (speed > 0.35) {
      this.stepDistAccum += speed * dt;
      this.walkBobPhase += dt * 7.8;
      if (this.stepDistAccum >= 1.12) {
        this.stepDistAccum = 0;
        this.audio.playFootstep(this.isOnBridge);
      }
    }

    const bob = !this.reducedMotion && speed > 0.35 ? Math.sin(this.walkBobPhase) * 0.032 : 0;
    const eyeY = this.playerPos.y + 1.62 + bob;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerPos.x, 12, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, eyeY, 12, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.playerPos.z, 12, dt);

    const cosP = Math.cos(this.walkPitch);
    this._vLook.set(
      this.camera.position.x + Math.sin(this.walkYaw) * cosP * 8,
      this.camera.position.y + Math.sin(this.walkPitch) * 8,
      this.camera.position.z + Math.cos(this.walkYaw) * cosP * 8
    );
    this.camera.lookAt(this._vLook);

    return speed;
  }

  private updateAdaptiveResolution(frameMs: number, dt: number): void {
    if (this.isSoftwareGl) return;
    this.emaFrameMs = this.emaFrameMs * 0.92 + Math.min(80, frameMs) * 0.08;
    this.scaleCooldown -= dt;
    if (this.scaleCooldown > 0) return;

    let changed = false;
    if (this.emaFrameMs > 24.5 && this.dynamicScale > 0.68) {
      this.dynamicScale = Math.max(0.68, this.dynamicScale * 0.9);
      changed = true;
      this.scaleCooldown = 1.6;
    } else if (this.emaFrameMs < 16.5 && this.dynamicScale < 1.0) {
      this.dynamicScale = Math.min(1.0, this.dynamicScale + 0.04);
      changed = true;
      this.scaleCooldown = 2.4;
    }

    if (changed) {
      this.handleResize();
    }
  }

  private tick(): void {
    if (this.disposed || this.paused) return;

    const now = performance.now();
    const rawMs = now - this.lastFrameTs;
    const dt = Math.min(Math.max(rawMs / 1000, 1 / 120), 0.05);
    this.lastFrameTs = now;
    this.elapsed += dt;

    // 1. Camera Flight / Locomotion / Orbit
    let playerSpeed = 0;
    if (this.flight.active) {
      this.flight.progress = Math.min(1, this.flight.progress + dt / this.flight.duration);
      const t = this.flight.progress;
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(this.flight.startPos, this.flight.targetPos, ease);
      this._vLook.lerpVectors(this.flight.startLook, this.flight.targetLook, ease);
      this.camera.lookAt(this._vLook);
      if (this.flight.progress >= 1) {
        this.flight.active = false;
        if (this.flight.endMode === 'orbita') {
          this.controls.target.copy(this.flight.targetLook);
          this.controls.enabled = this.toolMode === 'explorar';
          this.controls.update();
        }
      }
    } else if (this.cameraMode === 'caminhar') {
      playerSpeed = this.updateWalkLocomotion(dt);
    } else if (!this.viewingFromStructure) {
      this.controls.update();
      // Keep orbit camera smoothly above terrain floor
      const minY = groundHeightAt(this.camera.position.x, this.camera.position.z) + 0.65;
      if (this.camera.position.y < minY) this.camera.position.y = minY;
    }

    // 2. Climate & Lighting Interpolation
    this.lighting.update(dt, this.elapsed, () => this.refreshShadows());
    const vis = this.lighting.current;

    // 3. Bamboo Physics + Stalk Collisions + Instanced Bend Sync
    const { collisions, windEnergy } = this.bamboo.update(
      this.elapsed,
      dt,
      this.camera.position.x,
      this.camera.position.z,
      playerSpeed,
      vis.wetness,
      this.lighting.sunDirection
    );

    // Emit procedural hollow bamboo clack audio + shed leaves on real stalk collisions!
    for (let i = 0; i < collisions.length; i++) {
      const c = collisions[i];
      const dist = Math.hypot(this.camera.position.x - c.x, this.camera.position.z - c.z);
      this.audio.playBambooClack(c.intensity, c.pitchFactor, dist);
      if (c.intensity > 0.35) {
        this.effects.spawnDetachedLeaves(c.x, c.y + 2.0, c.z, 2);
      }
    }

    // Throttled shadow update when wind bends bamboo significantly
    this.shadowWindTimer += dt;
    if (!this.isSoftwareGl && this.shadowWindTimer > (this.activeQuality === 'cinema' ? 0.14 : 0.28) && windEnergy > 0.22) {
      this.shadowWindTimer = 0;
      this.shadowDirty = true;
    }

    // 4. Creek Water & Terrain Wetness
    this.terrain.update(this.elapsed, dt, vis.wetness, this.windStrength);

    // 5. Hero Stone Lanterns subtle organic candle flicker
    for (const hl of this.heroLanterns) {
      const flicker =
        0.9 + Math.sin(this.elapsed * 6.8 + hl.phase) * 0.06 + Math.cos(this.elapsed * 11.4 + hl.phase) * 0.04;
      const mat = hl.flameMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = (1.35 + vis.lanternBoost * 0.65) * flicker;
      hl.light.intensity = (1.4 + vis.lanternBoost * 1.45) * flicker;
    }

    // 6. Hero Shishi-Odoshi cyclic tipping & knock
    if (this.heroShishi) {
      const prev = this.heroShishi.cycle;
      this.heroShishi.cycle = (this.heroShishi.cycle + dt) % 6.8;
      let angle = -0.24;
      if (this.heroShishi.cycle > 5.2 && this.heroShishi.cycle < 5.95) {
        const u = (this.heroShishi.cycle - 5.2) / 0.75;
        angle = -0.24 + Math.sin(u * Math.PI * 0.5) * 0.64;
      } else if (this.heroShishi.cycle >= 5.95 && this.heroShishi.cycle < 6.32) {
        const u = (this.heroShishi.cycle - 5.95) / 0.37;
        angle = 0.4 - u * 0.64;
      }
      if (prev < 6.28 && this.heroShishi.cycle >= 6.28) {
        const d = this.camera.position.distanceTo(this.heroShishi.pos);
        this.audio.playShishiKnock(d);
        this.terrain.addWaterRipple(this.heroShishi.pos.x - 1.2, this.heroShishi.pos.z, 0.75);
      }
      this.heroShishi.rockerPivot.rotation.z = angle;
    }

    // 7. Artisanal Crafted Structures animation (wind chimes, lanterns, fountains)
    this.crafting.update(
      this.elapsed,
      dt,
      this.windStrength,
      vis.lanternBoost,
      this.camera.position,
      (dist) => this.audio.playWindChime(dist),
      (dist) => this.audio.playShishiKnock(dist)
    );

    // 8. Volumetric Sunbeams, Mist, Dew Motes, Leaves, Rain & Fireflies
    this.effects.update(
      this.elapsed,
      dt,
      this.camera.position,
      this.lighting.sunDirection,
      vis.shaftColor,
      vis.shaftOpacity,
      vis.mistColor,
      this.mistDensity,
      this.bamboo.physics.windDirX,
      this.bamboo.physics.windDirZ,
      this.windStrength,
      vis.rain,
      vis.fireflies,
      this.reducedMotion
    );

    // 9. Procedural Audio Ambience Modulation
    const distStream = Math.max(0, distanceToStreamEdge(this.camera.position.x, this.camera.position.z));
    this.audio.updateAmbience(windEnergy, distStream, vis.rain);

    // 10. Status message auto-clear
    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0 && this.statusMessage !== '') {
        this.statusMessage = '';
        this.emitSnapshot();
      }
    }

    // 11. On-demand shadow map update + Render Frame
    if (this.shadowDirty && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.post.updateGrade(vis, this.elapsed, this.activeQuality);
    this.post.render();

    // 12. Adaptive resolution scaling
    this.updateAdaptiveResolution(rawMs, dt);

    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.controls?.dispose();
    this.post?.dispose();
    this.crafting?.dispose();
    this.effects?.dispose();
    this.bamboo?.dispose();
    this.terrain?.dispose();
    this.lighting?.dispose();
    this.textures?.dispose();
    this.audio.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}

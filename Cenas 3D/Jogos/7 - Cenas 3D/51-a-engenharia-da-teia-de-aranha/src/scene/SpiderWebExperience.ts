import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CAMERA_PRESETS,
  type CameraPresetId,
  type ExperienceStateSnapshot,
  type InteractionMode,
  type LightingPresetId,
  type QualitySetting,
  type QualityTier,
} from './types';
import { createBotanicalScene, type BotanicalSceneHandle } from './botanicalScene';
import { SpiderWebPhysics } from './webPhysics';
import { SilkWebRenderer } from './silkRenderer';
import { createAtmosphereEffects, type AtmosphereEffectsHandle } from './effects';
import { detectQuality, RenderPipeline, type GradingParams } from './renderPipeline';
import { DawnAudioEngine } from './audio';

interface LightingPresetConfig {
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  skyZenith: THREE.Color;
  skyHorizon: THREE.Color;
  skyGround: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  shaftOpacity: number;
  grading: GradingParams;
}

const LIGHTING_CONFIGS: Record<LightingPresetId, LightingPresetConfig> = {
  amanhecer: {
    sunDir: new THREE.Vector3(-0.46, 0.30, -0.83).normalize(),
    sunColor: new THREE.Color('#ffd08a'),
    sunIntensity: 5.8,
    rimColor: new THREE.Color('#ffb86c'),
    rimIntensity: 1.45,
    hemiSky: new THREE.Color('#6f8fb8'),
    hemiGround: new THREE.Color('#23301f'),
    hemiIntensity: 0.42,
    skyZenith: new THREE.Color('#192c3e'),
    skyHorizon: new THREE.Color('#c88b5a'),
    skyGround: new THREE.Color('#141e16'),
    fogColor: new THREE.Color('#2d3833'),
    fogDensity: 0.088,
    shaftOpacity: 0.09,
    grading: {
      exposure: 1.06,
      lift: new THREE.Vector3(-0.006, -0.003, 0.004),
      gain: new THREE.Vector3(1.04, 1.01, 0.96),
      saturation: 1.08,
      contrast: 1.05,
    },
  },
  nevoa: {
    sunDir: new THREE.Vector3(-0.52, 0.24, -0.82).normalize(),
    sunColor: new THREE.Color('#c7dcf2'),
    sunIntensity: 4.1,
    rimColor: new THREE.Color('#9ec4ea'),
    rimIntensity: 1.15,
    hemiSky: new THREE.Color('#7fa1c8'),
    hemiGround: new THREE.Color('#1d2a24'),
    hemiIntensity: 0.56,
    skyZenith: new THREE.Color('#162638'),
    skyHorizon: new THREE.Color('#758da4'),
    skyGround: new THREE.Color('#13201c'),
    fogColor: new THREE.Color('#2f3f48'),
    fogDensity: 0.112,
    shaftOpacity: 0.06,
    grading: {
      exposure: 1.02,
      lift: new THREE.Vector3(-0.008, -0.002, 0.008),
      gain: new THREE.Vector3(0.96, 1.01, 1.06),
      saturation: 0.96,
      contrast: 1.03,
    },
  },
  manha: {
    sunDir: new THREE.Vector3(-0.34, 0.62, -0.71).normalize(),
    sunColor: new THREE.Color('#fff1d4'),
    sunIntensity: 4.6,
    rimColor: new THREE.Color('#e6f0ff'),
    rimIntensity: 0.95,
    hemiSky: new THREE.Color('#96bee6'),
    hemiGround: new THREE.Color('#304128'),
    hemiIntensity: 0.52,
    skyZenith: new THREE.Color('#29527a'),
    skyHorizon: new THREE.Color('#bcd1d9'),
    skyGround: new THREE.Color('#1f2c1c'),
    fogColor: new THREE.Color('#3b4c43'),
    fogDensity: 0.066,
    shaftOpacity: 0.055,
    grading: {
      exposure: 0.96,
      lift: new THREE.Vector3(-0.004, -0.002, 0.0),
      gain: new THREE.Vector3(1.01, 1.01, 0.99),
      saturation: 1.05,
      contrast: 1.04,
    },
  },
};

// Scratch vectors for zero-GC camera / pointer / light interpolation
const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _impulseDir = new THREE.Vector3();
const _sunPosScratch = new THREE.Vector3();
const _camForward = new THREE.Vector3();

function cloneLightingConfig(src: LightingPresetConfig): LightingPresetConfig {
  return {
    sunDir: src.sunDir.clone(),
    sunColor: src.sunColor.clone(),
    sunIntensity: src.sunIntensity,
    rimColor: src.rimColor.clone(),
    rimIntensity: src.rimIntensity,
    hemiSky: src.hemiSky.clone(),
    hemiGround: src.hemiGround.clone(),
    hemiIntensity: src.hemiIntensity,
    skyZenith: src.skyZenith.clone(),
    skyHorizon: src.skyHorizon.clone(),
    skyGround: src.skyGround.clone(),
    fogColor: src.fogColor.clone(),
    fogDensity: src.fogDensity,
    shaftOpacity: src.shaftOpacity,
    grading: {
      exposure: src.grading.exposure,
      lift: src.grading.lift.clone(),
      gain: src.grading.gain.clone(),
      saturation: src.grading.saturation,
      contrast: src.grading.contrast,
    },
  };
}

export interface ExperienceCallbacks {
  onProgress: (progress: number, phrase: string) => void;
  onReady: (snapshot: ExperienceStateSnapshot) => void;
  onError: (error: unknown) => void;
  onStateChange: (snapshot: ExperienceStateSnapshot) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

/**
 * Non-blocking nextFrame helper that never stalls when tab is hidden.
 */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(finish);
    window.setTimeout(finish, 50);
  });
}

export class SpiderWebExperience {
  private readonly container: HTMLElement;
  private readonly callbacks: ExperienceCallbacks;

  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly pipeline: RenderPipeline;
  private readonly audio = new DawnAudioEngine();

  private botanical!: BotanicalSceneHandle;
  private physics!: SpiderWebPhysics;
  private silkRenderer!: SilkWebRenderer;
  private atmosphere!: AtmosphereEffectsHandle;

  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;

  // Lighting preset transition (smooth ~3.5s)
  private lightingPreset: LightingPresetId = 'amanhecer';
  private lightCurrent = cloneLightingConfig(LIGHTING_CONFIGS.amanhecer);
  private lightFrom = cloneLightingConfig(LIGHTING_CONFIGS.amanhecer);
  private lightTarget = cloneLightingConfig(LIGHTING_CONFIGS.amanhecer);
  private lightTransitionT = 1.0;
  private readonly lightTransitionDuration = 3.5;

  // Camera flight target (exponential damping)
  private cameraPreset: CameraPresetId = 'editorial';
  private camFlying = false;
  private camTargetPos = new THREE.Vector3(0.34, 0.14, 2.75);
  private camTargetLook = new THREE.Vector3(0.02, 0.04, 0.0);
  private camTargetFov = 38;

  // Interactive & simulation state
  private windStrength = 0.24;
  private mode: InteractionMode = 'pluck';
  private showTension = false;
  private showDew = true;
  private paused = false;
  private hostPaused = false;
  private reducedMotion = false;
  private contemplative = false;

  private qualitySetting: QualitySetting = 'auto';
  private detectedQuality: QualityTier;
  private activeQuality: QualityTier;
  private isSoftwareGl: boolean;

  private statusMessage =
    'Toque ou arraste sobre um fio para observar a propagação amortecida da vibração.';

  // Pointer gesture tracking (tap vs drag vs strand pluck)
  private pointerDownPos = new THREE.Vector2();
  private pointerMoved = false;
  private activeStrandDrag = false;
  private lastDragPluckEdge = -1;
  private lastHoverRaycastTime = 0;

  // Loop & visibility lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private isTabVisible = !document.hidden;
  private isCanvasOnScreen = true;
  private lastShadowRefreshTime = 0;
  private lastUiEmitTime = 0;
  private contextLost = false;

  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(container: HTMLElement, callbacks: ExperienceCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const probe = detectQuality();
    this.detectedQuality = probe.detected;
    this.activeQuality = probe.detected;
    this.isSoftwareGl = probe.isSoftwareGl;

    // Respect OS reduced-motion preference initially
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.reducedMotion = true;
    }

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    const initialCam = CAMERA_PRESETS[0];
    this.camera = new THREE.PerspectiveCamera(initialCam.fov, w / h, 0.05, 45);
    this.camera.position.set(...initialCam.position);

    this.pipeline = new RenderPipeline(
      container,
      this.scene,
      this.camera,
      this.activeQuality,
      this.isSoftwareGl
    );

    this.controls = new OrbitControls(this.camera, this.pipeline.renderer.domElement);
    this.controls.target.set(...initialCam.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.55;
    this.controls.minDistance = 0.42;
    this.controls.maxDistance = 4.6;
    // Keep camera naturally framed above forest floor & in front of backdrop
    this.controls.minPolarAngle = Math.PI * 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.78;
    this.controls.minAzimuthAngle = -Math.PI * 0.62;
    this.controls.maxAzimuthAngle = Math.PI * 0.62;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      // Cancel any scripted camera flight immediately when user grabs orbit controls
      this.camFlying = false;
    });

    void this.initAsync().catch((error: unknown) => {
      if (this.disposed) return;
      this.dispose();
      this.callbacks.onError(error);
    });
  }

  private async initAsync(): Promise<void> {
    this.callbacks.onProgress(15, 'Preparando luz rasante do amanhecer…');
    await nextFrame();
    if (this.disposed) return;

    this.setupLighting();

    this.callbacks.onProgress(40, 'Esculpindo os ramos, casca e folhagem…');
    await nextFrame();
    if (this.disposed) return;

    const maxAniso = this.pipeline.renderer.capabilities.getMaxAnisotropy();
    const texSize = this.activeQuality === 'cinema' ? 512 : 256;
    this.botanical = createBotanicalScene(maxAniso, texSize);
    this.scene.add(this.botanical.group);

    this.callbacks.onProgress(65, 'Tecendo raios estruturais e espiral de captura…');
    await nextFrame();
    if (this.disposed) return;

    this.physics = new SpiderWebPhysics(this.botanical.anchors);
    this.silkRenderer = new SilkWebRenderer(this.physics);
    this.scene.add(this.silkRenderer.group);

    this.callbacks.onProgress(82, 'Condensando gotas de orvalho e névoa matinal…');
    await nextFrame();
    if (this.disposed) return;

    this.atmosphere = createAtmosphereEffects();
    this.atmosphere.setQuality(this.activeQuality);
    this.scene.add(this.atmosphere.group);

    this.applyLightingValues(this.lightCurrent);
    this.pipeline.regenerateDawnPMREM({
      zenith: this.lightCurrent.skyZenith,
      horizon: this.lightCurrent.skyHorizon,
      ground: this.lightCurrent.skyGround,
      sunColor: this.lightCurrent.sunColor,
      sunDir: this.lightCurrent.sunDir,
    });
    this.pipeline.refreshShadows();

    this.callbacks.onProgress(95, 'Compilando materiais e shaders…');
    await nextFrame();
    if (this.disposed) return;

    // Pre-compile shaders cleanly on GPU before first visible frame
    if (!this.isSoftwareGl && typeof this.pipeline.renderer.compileAsync === 'function') {
      try {
        await this.pipeline.renderer.compileAsync(this.scene, this.camera);
      } catch {
        // Fallback silently if compileAsync is unsupported
      }
    }
    if (this.disposed) return;

    this.bindEvents();
    this.callbacks.onProgress(100, 'Pronto.');
    this.callbacks.onReady(this.getSnapshot());

    this.lastTimestamp = performance.now();
    this.scheduleNextTick();
  }

  private setupLighting(): void {
    const cfg = this.lightCurrent;

    // Horizon-matched atmospheric dawn fog
    this.fog = new THREE.FogExp2(cfg.fogColor.getHex(), cfg.fogDensity);
    this.scene.fog = this.fog;
    this.scene.background = cfg.fogColor.clone();

    // Primary Dawn Sun (Back-side key light with tight orthographic shadow frustum)
    this.sunLight = new THREE.DirectionalLight(cfg.sunColor, cfg.sunIntensity);
    this.sunLight.position.copy(cfg.sunDir).multiplyScalar(8.5);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.activeQuality === 'cinema' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    const d = 2.6;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2.5;
    this.sunLight.shadow.camera.far = 16;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 3.5;
    this.scene.add(this.sunLight);

    // Subtle warm bounce rim fill from front-left so bark micro-relief reads clearly
    this.rimLight = new THREE.DirectionalLight(cfg.rimColor, cfg.rimIntensity);
    this.rimLight.position.set(2.4, 1.8, 3.2);
    this.scene.add(this.rimLight);

    // Cool sky / deep forest floor HemisphereLight fill
    this.hemiLight = new THREE.HemisphereLight(
      cfg.hemiSky,
      cfg.hemiGround,
      cfg.hemiIntensity
    );
    this.scene.add(this.hemiLight);
  }

  private applyLightingValues(cfg: LightingPresetConfig): void {
    this.sunLight.color.copy(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    _sunPosScratch.copy(cfg.sunDir).multiplyScalar(8.5);
    this.sunLight.position.copy(_sunPosScratch);

    this.rimLight.color.copy(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;

    this.hemiLight.color.copy(cfg.hemiSky);
    this.hemiLight.groundColor.copy(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;

    this.fog.color.copy(cfg.fogColor);
    this.fog.density = cfg.fogDensity;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(cfg.fogColor);
    }

    this.pipeline.setGrading(cfg.grading);

    if (this.atmosphere) {
      this.atmosphere.setPalette({
        zenith: cfg.skyZenith,
        horizon: cfg.skyHorizon,
        ground: cfg.skyGround,
        sunColor: cfg.sunColor,
        sunDir: cfg.sunDir,
        shaftOpacity: cfg.shaftOpacity,
      });
    }
    if (this.silkRenderer) {
      this.silkRenderer.setSunLighting(cfg.sunDir, cfg.sunColor, cfg.hemiSky);
    }
    if (this.botanical) {
      this.botanical.setFogColorTint(cfg.fogColor);
    }
  }

  private bindEvents(): void {
    const dom = this.pipeline.renderer.domElement;

    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('webglcontextlost', this.onContextLostEvent, false);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredEvent, false);

    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const wasOnScreen = this.isCanvasOnScreen;
        this.isCanvasOnScreen = Boolean(entry?.isIntersecting);
        if (!wasOnScreen && this.isCanvasOnScreen && !this.disposed) {
          this.lastTimestamp = performance.now();
          this.scheduleNextTick();
        }
      },
      { threshold: 0.02 }
    );
    this.intersectionObserver.observe(this.container);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    // Slight editorial FOV widening on narrow portrait mobile screens so both branches remain framed
    const baseFov = this.camTargetFov;
    this.camera.fov = w < h ? Math.min(54, baseFov + 11) : baseFov;
    this.camera.updateProjectionMatrix();
    this.pipeline.setSize(w, h);
  }

  private computeRayFromClient(clientX: number, clientY: number): THREE.Ray {
    const rect = this.pipeline.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    return _raycaster.ray;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.pointerMoved = false;
    this.lastDragPluckEdge = -1;

    const ray = this.computeRayFromClient(e.clientX, e.clientY);
    const pick = this.physics.pickClosestEdge(ray, e.pointerType === 'touch' ? 0.115 : 0.078);

    if (pick) {
      // Starting directly on a silk thread disables orbit so the user can tactiley pluck/strum or snap!
      this.activeStrandDrag = true;
      this.controls.enabled = false;
      this.camFlying = false;

      if (this.mode === 'rupture') {
        this.ruptureSpecificEdge(pick.edgeIndex);
      } else {
        this.pluckSpecificEdge(pick.edgeIndex, 1.35);
        this.lastDragPluckEdge = pick.edgeIndex;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) {
      this.pointerMoved = true;
    }

    const now = performance.now();
    // Strum adjacent strands while dragging across the web in pluck mode
    if (this.activeStrandDrag) {
      if (this.mode === 'pluck') {
        const ray = this.computeRayFromClient(e.clientX, e.clientY);
        const pick = this.physics.pickClosestEdge(ray, 0.085);
        if (pick && pick.edgeIndex !== this.lastDragPluckEdge) {
          this.pluckSpecificEdge(pick.edgeIndex, 0.95);
          this.lastDragPluckEdge = pick.edgeIndex;
        }
        this.silkRenderer.setHoverFeedback(
          pick ? pick.edgeIndex : -1,
          pick ? pick.point : null,
          this.camera,
          false
        );
      }
      return;
    }

    // Throttled hover picking for cursor & golden highlight ring
    if (now - this.lastHoverRaycastTime < 35) return;
    this.lastHoverRaycastTime = now;

    const ray = this.computeRayFromClient(e.clientX, e.clientY);
    const pick = this.physics.pickClosestEdge(ray, 0.072);
    const dom = this.pipeline.renderer.domElement;

    if (pick) {
      dom.style.cursor = this.mode === 'rupture' ? 'crosshair' : 'pointer';
      this.silkRenderer.setHoverFeedback(
        pick.edgeIndex,
        pick.point,
        this.camera,
        this.mode === 'rupture'
      );
    } else {
      dom.style.cursor = 'grab';
      this.silkRenderer.setHoverFeedback(-1, null, this.camera, false);
    }
  };

  private onPointerUp = (): void => {
    if (this.activeStrandDrag) {
      this.activeStrandDrag = false;
      this.controls.enabled = true;
    }
    this.lastDragPluckEdge = -1;
    this.pointerMoved = false;
  };

  private onPointerLeave = (): void => {
    this.silkRenderer.setHoverFeedback(-1, null, this.camera, false);
  };

  private onVisibilityChange = (): void => {
    this.isTabVisible = !document.hidden;
    if (this.isTabVisible && !this.disposed) {
      this.lastTimestamp = performance.now();
      this.scheduleNextTick();
    }
  };

  private onContextLostEvent = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost();
  };

  private onContextRestoredEvent = (): void => {
    this.contextLost = false;
    this.pipeline.refreshShadows();
    this.callbacks.onContextRestored();
    this.lastTimestamp = performance.now();
    this.scheduleNextTick();
  };

  private pluckSpecificEdge(edgeIndex: number, strength: number): void {
    this.camera.getWorldDirection(_camForward);
    // Push along camera view direction + slight subtle upward arc so wave propagates unmistakably
    _impulseDir.copy(_camForward).multiplyScalar(0.88);
    _impulseDir.y += 0.18;
    _impulseDir.normalize();

    const res = this.physics.pluckEdge(edgeIndex, _impulseDir, strength);
    if (res) {
      this.audio.playSilkPluck(res.tension, res.length, res.type);
      const label =
        res.type === 'radial'
          ? 'raio estrutural'
          : res.type === 'spiral'
            ? 'espiral de captura'
            : res.type === 'frame'
              ? 'fio de moldura'
              : res.type === 'anchor'
                ? 'fio de ancoragem'
                : 'núcleo da teia';
      this.setStatusMessage(
        `Vibração propagada a partir de um ${label}, amortecida pela elasticidade da seda.`
      );
    }
  }

  private ruptureSpecificEdge(edgeIndex: number): void {
    const ok = this.physics.ruptureEdge(edgeIndex);
    if (ok) {
      this.audio.playSilkSnap();
      this.setStatusMessage(
        'Fio rompido: observe o recuo elástico e a redistribuição de tensão nos raios vizinhos.'
      );
    }
  }

  private setStatusMessage(msg: string): void {
    this.statusMessage = msg;
    this.emitState();
  }

  private scheduleNextTick(): void {
    if (this.disposed || this.contextLost) return;
    if (!this.isTabVisible || !this.isCanvasOnScreen) return;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.frameId = requestAnimationFrame(this.tick);
  }

  /**
   * Software WebGL fence-sync pacing per Three.js guidelines so CPU rasterization never starves the UI.
   */
  private afterDrawSoftware(cb: () => void): void {
    const gl = this.pipeline.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = window.setTimeout(cb, 85);
    }
  }

  private tick = (): void => {
    if (this.disposed || this.contextLost) return;
    if (!this.isTabVisible || !this.isCanvasOnScreen) return;

    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    // 1. Advance lighting preset smooth transition (~3.5s)
    if (this.lightTransitionT < 1.0) {
      this.lightTransitionT = Math.min(
        1.0,
        this.lightTransitionT + rawDt / this.lightTransitionDuration
      );
      const ease =
        this.lightTransitionT *
        this.lightTransitionT *
        (3 - 2 * this.lightTransitionT);
      this.interpolateLighting(ease);
      this.applyLightingValues(this.lightCurrent);
      this.pipeline.refreshShadows();

      if (this.lightTransitionT >= 1.0) {
        // Regenerate procedural dawn PMREM reflection environment once transition settles
        this.pipeline.regenerateDawnPMREM({
          zenith: this.lightCurrent.skyZenith,
          horizon: this.lightCurrent.skyHorizon,
          ground: this.lightCurrent.skyGround,
          sunColor: this.lightCurrent.sunColor,
          sunDir: this.lightCurrent.sunDir,
        });
      }
    }

    // 2. Smooth exponential camera flight to named viewpoints
    if (this.camFlying) {
      const speed = this.reducedMotion ? 8.5 : 4.2;
      const alpha = 1 - Math.exp(-speed * rawDt);
      this.camera.position.lerp(this.camTargetPos, alpha);
      this.controls.target.lerp(this.camTargetLook, alpha);

      const isPortrait = this.container.clientWidth < this.container.clientHeight;
      const desiredFov = isPortrait ? Math.min(54, this.camTargetFov + 11) : this.camTargetFov;
      if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, alpha);
        this.camera.updateProjectionMatrix();
      }

      if (
        this.camera.position.distanceToSquared(this.camTargetPos) < 0.00015 &&
        this.controls.target.distanceToSquared(this.camTargetLook) < 0.00015
      ) {
        this.camFlying = false;
      }
    } else if (this.contemplative && !this.paused && !this.hostPaused && !this.reducedMotion) {
      // Gentle cinematic macro breathing sway in contemplative mode
      const driftX = Math.sin(this.elapsedTime * 0.22) * 0.00045;
      const driftY = Math.cos(this.elapsedTime * 0.17) * 0.00025;
      this.camera.position.x = THREE.MathUtils.clamp(
        this.camera.position.x + driftX,
        -1.9,
        1.9
      );
      this.camera.position.y = THREE.MathUtils.clamp(
        this.camera.position.y + driftY,
        -0.35,
        1.15
      );
    }

    // Clamp camera so it never clips under the mossy floor
    if (this.camera.position.y < -0.75) {
      this.camera.position.y = -0.75;
    }

    this.controls.update();

    // 3. Advance simulation when not paused
    if (!this.paused && !this.hostPaused) {
      this.elapsedTime += rawDt;
      this.botanical.update(this.elapsedTime, this.windStrength, this.reducedMotion);
      this.physics.syncAnchorsWithBranches(
        this.botanical.leftSwayOffset,
        this.botanical.rightSwayOffset
      );
      this.physics.step(rawDt, this.windStrength, this.reducedMotion);
      this.silkRenderer.updateGeometry(this.elapsedTime, rawDt);
      this.atmosphere.update(
        this.elapsedTime,
        rawDt,
        this.windStrength,
        this.reducedMotion
      );

      // Refresh shadows on demand (throttled when branches sway under wind)
      const shadowInterval = this.windStrength > 0.35 ? 180 : 520;
      if (now - this.lastShadowRefreshTime > shadowInterval) {
        this.lastShadowRefreshTime = now;
        this.pipeline.refreshShadows();
      }
    } else {
      // Still allow tension blend visual updates even while paused
      this.silkRenderer.updateGeometry(this.elapsedTime, rawDt);
    }

    // 4. Render frame and govern dynamic resolution
    const renderStart = performance.now();
    this.pipeline.render(this.elapsedTime);
    const frameCostMs = performance.now() - renderStart;
    this.pipeline.recordFrameDuration(frameCostMs, now);

    // Throttled live metrics push to React HUD (~5 Hz)
    if (now - this.lastUiEmitTime > 210) {
      this.lastUiEmitTime = now;
      this.emitState();
    }

    if (this.isSoftwareGl) {
      this.afterDrawSoftware(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private interpolateLighting(t: number): void {
    const a = this.lightFrom;
    const b = this.lightTarget;
    const c = this.lightCurrent;

    c.sunDir.lerpVectors(a.sunDir, b.sunDir, t).normalize();
    c.sunColor.lerpColors(a.sunColor, b.sunColor, t);
    c.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
    c.rimColor.lerpColors(a.rimColor, b.rimColor, t);
    c.rimIntensity = THREE.MathUtils.lerp(a.rimIntensity, b.rimIntensity, t);
    c.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t);
    c.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t);
    c.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
    c.skyZenith.lerpColors(a.skyZenith, b.skyZenith, t);
    c.skyHorizon.lerpColors(a.skyHorizon, b.skyHorizon, t);
    c.skyGround.lerpColors(a.skyGround, b.skyGround, t);
    c.fogColor.lerpColors(a.fogColor, b.fogColor, t);
    c.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);
    c.shaftOpacity = THREE.MathUtils.lerp(a.shaftOpacity, b.shaftOpacity, t);

    c.grading.exposure = THREE.MathUtils.lerp(a.grading.exposure, b.grading.exposure, t);
    c.grading.lift.lerpVectors(a.grading.lift, b.grading.lift, t);
    c.grading.gain.lerpVectors(a.grading.gain, b.grading.gain, t);
    c.grading.saturation = THREE.MathUtils.lerp(a.grading.saturation, b.grading.saturation, t);
    c.grading.contrast = THREE.MathUtils.lerp(a.grading.contrast, b.grading.contrast, t);
  }

  // =========================================================================
  // PUBLIC CONTROLS API (Wired to HUD & Keyboard Shortcuts)
  // =========================================================================

  public setWindStrength(value: number): void {
    this.windStrength = THREE.MathUtils.clamp(value, 0, 1);
    this.audio.updateWind(this.windStrength);
    this.emitState();
  }

  public setInteractionMode(mode: InteractionMode): void {
    this.mode = mode;
    this.statusMessage =
      mode === 'rupture'
        ? 'Modo ruptura ativo: toque em qualquer fio para seccioná-lo e ver a redistribuição de carga.'
        : 'Modo toque ativo: clique ou arraste sobre os fios para propagar vibrações amortecidas.';
    this.emitState();
  }

  public triggerVibrationPulse(): void {
    const res = this.physics.triggerVibrationPulse();
    if (res) {
      this.audio.playSilkPluck(res.tension, res.length, res.type);
      this.setStatusMessage(
        'Pulso mecânico aplicado: acompanhe a onda se irradiar até o núcleo e se dissipar.'
      );
    }
  }

  public triggerRepresentativeRupture(): void {
    const ok = this.physics.triggerRepresentativeRupture();
    if (ok) {
      this.audio.playSilkSnap();
      this.showTension = true;
      this.silkRenderer.setShowTension(true);
      this.setStatusMessage(
        'Ruptura simulada em raio estrutural: tensões redistribuídas aos fios adjacentes.'
      );
    }
  }

  public repairWeb(): void {
    const started = this.physics.startRepair();
    if (started) {
      this.audio.playRepairShimmer();
      this.setStatusMessage('Reconstruindo fios rompidos e reequilibrando a malha tensil…');
    } else {
      this.setStatusMessage('Todos os fios da teia já estão íntegros e tensionados.');
    }
  }

  public setShowTension(show: boolean): void {
    this.showTension = show;
    this.silkRenderer.setShowTension(show);
    this.statusMessage = show
      ? 'Mapa de tensão ativo: tons âmbar e vermelhos indicam maior carga estrutural relativa.'
      : 'Visualização natural da seda restaurada.';
    this.emitState();
  }

  public setShowDew(show: boolean): void {
    this.showDew = show;
    this.silkRenderer.setShowDew(show);
    this.emitState();
  }

  public setLightingPreset(preset: LightingPresetId): void {
    if (this.lightingPreset === preset) return;
    this.lightingPreset = preset;
    this.lightFrom = cloneLightingConfig(this.lightCurrent);
    this.lightTarget = cloneLightingConfig(LIGHTING_CONFIGS[preset]);
    this.lightTransitionT = 0.0;
    this.emitState();
  }

  public flyToCameraPreset(id: CameraPresetId): void {
    const spec = CAMERA_PRESETS.find((c) => c.id === id);
    if (!spec) return;
    this.cameraPreset = id;
    this.camTargetPos.set(...spec.position);
    this.camTargetLook.set(...spec.target);
    this.camTargetFov = spec.fov;
    this.camFlying = true;
    this.emitState();
  }

  public setPaused(paused: boolean): void {
    if (this.hostPaused) return;
    this.paused = paused;
    this.statusMessage = paused
      ? 'Simulação pausada. A câmera continua livre para inspeção.'
      : 'Simulação retomada.';
    this.emitState();
  }

  public setHostPaused(paused: boolean): void {
    if (this.hostPaused === paused) return;
    this.hostPaused = paused;
    this.statusMessage = paused
      ? 'Simulação pausada pelo aplicativo.'
      : this.paused ? 'Simulação pausada. A câmera continua livre para inspeção.' : 'Simulação retomada.';
    this.emitState();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.emitState();
  }

  public setContemplative(active: boolean): void {
    this.contemplative = active;
    if (active) {
      this.flyToCameraPreset('editorial');
    }
    this.emitState();
  }

  public setQualitySetting(setting: QualitySetting): void {
    this.qualitySetting = setting;
    const nextTier = setting === 'auto' ? this.detectedQuality : setting;
    this.activeQuality = nextTier;
    this.pipeline.setQuality(nextTier);
    this.atmosphere.setQuality(nextTier);
    this.emitState();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
    this.emitState();
  }

  public setAudioVolume(vol: number): void {
    this.audio.setVolume(vol);
    this.emitState();
  }

  public resetExperience(): void {
    this.physics.reset();
    this.windStrength = 0.24;
    this.audio.updateWind(this.windStrength);
    this.mode = 'pluck';
    this.showTension = false;
    this.silkRenderer.setShowTension(false);
    this.paused = false;
    this.contemplative = false;
    this.flyToCameraPreset('editorial');
    this.setLightingPreset('amanhecer');
    this.setStatusMessage('Cena e estrutura da teia restauradas ao amanhecer inicial.');
  }

  public getSnapshot(): ExperienceStateSnapshot {
    return {
      windStrength: this.windStrength,
      mode: this.mode,
      showTension: this.showTension,
      showDew: this.showDew,
      lightingPreset: this.lightingPreset,
      cameraPreset: this.cameraPreset,
      paused: this.paused || this.hostPaused,
      reducedMotion: this.reducedMotion,
      contemplative: this.contemplative,
      qualitySetting: this.qualitySetting,
      activeQuality: this.activeQuality,
      detectedQuality: this.detectedQuality,
      isSoftwareGl: this.isSoftwareGl,
      audioEnabled: this.audio.isEnabled(),
      audioVolume: this.audio.getVolume(),
      metrics: { ...this.physics.metrics },
      statusMessage: this.statusMessage,
    };
  }

  private emitState(): void {
    if (this.disposed) return;
    this.callbacks.onStateChange(this.getSnapshot());
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const dom = this.pipeline.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('webglcontextlost', this.onContextLostEvent);
    dom.removeEventListener('webglcontextrestored', this.onContextRestoredEvent);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.controls.dispose();
    this.botanical?.dispose();
    this.silkRenderer?.dispose();
    this.atmosphere?.dispose();
    this.audio.dispose();
    this.pipeline.dispose();
  }
}

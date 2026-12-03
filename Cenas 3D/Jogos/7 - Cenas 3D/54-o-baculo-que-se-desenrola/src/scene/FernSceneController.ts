import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraViewId,
  LightingPresetId,
  MoistureStateId,
  QualityPresetId,
  ResolvedQualityTier,
  SceneTelemetry,
  StructureId,
} from '../types/botany';
import { BotanicalAudioEngine } from './audio';
import { createEnvironment, embankmentHeightAt, type EnvironmentController } from './environment';
import { createFernHero, type FernHeroController } from './fernHero';
import { createSceneTextureLibrary, type SceneTextureLibrary } from './pbrTextures';
import { createPostPipeline, type PostPipeline, probeWebGlQuality } from './postProcessing';

interface LightPresetConfig {
  bgColor: THREE.Color;
  fogDensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  keyPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  rimPos: THREE.Vector3;
  exposure: number;
}

const LIGHT_PRESETS: Record<LightingPresetId, LightPresetConfig> = {
  manha: {
    bgColor: new THREE.Color(0x162119),
    fogDensity: 0.24,
    keyColor: new THREE.Color(0xffe9c2),
    keyIntensity: 4.4,
    keyPos: new THREE.Vector3(1.8, 2.7, 1.9),
    hemiSky: new THREE.Color(0x9ec0b4),
    hemiGround: new THREE.Color(0x28321e),
    hemiIntensity: 0.72,
    rimColor: new THREE.Color(0xd2e9b8),
    rimIntensity: 1.9,
    rimPos: new THREE.Vector3(-1.4, 1.8, -2.0),
    exposure: 1.08,
  },
  estudio: {
    bgColor: new THREE.Color(0x1b1e1c),
    fogDensity: 0.12,
    keyColor: new THREE.Color(0xfffaf2),
    keyIntensity: 3.8,
    keyPos: new THREE.Vector3(2.1, 2.5, 2.2),
    hemiSky: new THREE.Color(0xdbe3df),
    hemiGround: new THREE.Color(0x3a3b36),
    hemiIntensity: 0.92,
    rimColor: new THREE.Color(0xeef5f0),
    rimIntensity: 1.55,
    rimPos: new THREE.Vector3(-1.9, 1.9, -1.7),
    exposure: 1.04,
  },
  contraluz: {
    bgColor: new THREE.Color(0x141a12),
    fogDensity: 0.26,
    keyColor: new THREE.Color(0xffcd85),
    keyIntensity: 5.4,
    keyPos: new THREE.Vector3(-0.7, 1.5, -2.3),
    hemiSky: new THREE.Color(0x7ca18c),
    hemiGround: new THREE.Color(0x1b2416),
    hemiIntensity: 0.58,
    rimColor: new THREE.Color(0xc2d8e6),
    rimIntensity: 1.2,
    rimPos: new THREE.Vector3(1.6, 1.5, 2.0),
    exposure: 1.12,
  },
  rasante: {
    bgColor: new THREE.Color(0x131715),
    fogDensity: 0.20,
    keyColor: new THREE.Color(0xffdca8),
    keyIntensity: 4.8,
    keyPos: new THREE.Vector3(2.8, 0.78, 0.45),
    hemiSky: new THREE.Color(0x88a49c),
    hemiGround: new THREE.Color(0x21241b),
    hemiIntensity: 0.54,
    rimColor: new THREE.Color(0xaed0b8),
    rimIntensity: 1.65,
    rimPos: new THREE.Vector3(-2.1, 1.1, -0.8),
    exposure: 1.08,
  },
};

export interface ControllerCallbacks {
  onStageProgress: (stage: string, pct: number) => void;
  onReady: (telemetry: SceneTelemetry) => void;
  onDevelopmentChange: (value: number) => void;
  onStructureSelect: (id: StructureId | null) => void;
  onStructureHover: (id: StructureId | null) => void;
  onQualityResolved: (tier: ResolvedQualityTier) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
  onError: (msg: string) => void;
}

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _focusVec = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();

export class FernSceneController {
  private container: HTMLElement;
  private callbacks: ControllerCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private pmremTex: THREE.Texture | null = null;
  private textures!: SceneTextureLibrary;
  private hero!: FernHeroController;
  private env!: EnvironmentController;
  private post!: PostPipeline;
  private audio = new BotanicalAudioEngine();

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private fog!: THREE.FogExp2;

  private isSoftwareGl = false;
  private detectedTier: ResolvedQualityTier = 'media';
  private qualityPreset: QualityPresetId = 'auto';
  private resolvedTier: ResolvedQualityTier = 'media';
  private dynamicScale = 1.0;

  private development = 0.38;
  private isPlaying = false;
  private slowMotion = false;
  private reducedMotion = false;
  private playDirection = 1;

  private activeView: CameraViewId = 'barranco';
  private isTransitioningCamera = false;
  private desiredCamPos = new THREE.Vector3(0.76, 0.56, 1.32);
  private desiredTarget = new THREE.Vector3(0.0, 0.37, 0.04);

  private activeLightPreset: LightingPresetId = 'manha';
  private targetLightPreset: LightingPresetId = 'manha';
  private lightLerp = 1.0;

  private activeMoisture: MoistureStateId = 'umido';
  private wetnessCurrent = 0.52;
  private wetnessTarget = 0.52;

  private isolatedStructure: StructureId | null = null;
  private hoveredStructure: StructureId | null = null;

  private raycaster = new THREE.Raycaster();
  private lastHoverCheckMs = 0;
  private pointerDownPos = { x: 0, y: 0 };

  private frameId = 0;
  private isPausedByVisibility = false;
  private isContextLost = false;
  private disposed = false;
  private lastTickMs = performance.now();
  private elapsed = 0;
  private frameTimes: number[] = [];
  private shadowsDirty = true;
  private lastShadowRefreshMs = 0;

  // Keyboard movement flags
  private keysHeld = new Set<string>();

  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: ControllerCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.raycaster.layers.set(1);
    void this.init();
  }

  private nextYield(): Promise<void> {
    return new Promise((resolve) => {
      window.setTimeout(resolve, 16);
    });
  }

  private async init(): Promise<void> {
    try {
      this.callbacks.onStageProgress('Detectando capacidade gráfica…', 12);
      const probe = probeWebGlQuality();
      this.isSoftwareGl = probe.isSoftwareGl;
      this.detectedTier = probe.tier;
      this.resolvedTier = probe.tier;
      this.callbacks.onQualityResolved(this.resolvedTier);
      await this.nextYield();
      if (this.disposed) return;

      this.callbacks.onStageProgress('Preparando cena e ambiente luminoso…', 28);
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: this.isSoftwareGl,
      });
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;

      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.renderer.setSize(width, height, false);
      this.renderer.setPixelRatio(this.computeTargetPixelRatio());
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.touchAction = 'none';
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      const initPreset = LIGHT_PRESETS[this.activeLightPreset];
      this.scene.background = initPreset.bgColor.clone();
      this.fog = new THREE.FogExp2(initPreset.bgColor.getHex(), initPreset.fogDensity);
      this.scene.fog = this.fog;

      const aspect = width / height;
      this.camera = new THREE.PerspectiveCamera(this.computeFovForAspect(aspect), aspect, 0.025, 22);
      this.camera.position.copy(this.desiredCamPos);

      // Zero-dependency RoomEnvironment IBL
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.pmremTex = pmrem.fromScene(room, 0.04).texture;
      this.scene.environment = this.pmremTex;
      this.scene.environmentIntensity = 0.65;
      room.dispose();
      pmrem.dispose();

      // 3-point lighting rig
      this.keyLight = new THREE.DirectionalLight(initPreset.keyColor, initPreset.keyIntensity);
      this.keyLight.position.copy(initPreset.keyPos);
      this.keyLight.castShadow = !this.isSoftwareGl;
      const shadowRes = this.resolvedTier === 'alta' ? 2048 : this.resolvedTier === 'media' ? 1024 : 512;
      this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      this.keyLight.shadow.camera.near = 0.4;
      this.keyLight.shadow.camera.far = 8.0;
      const d = 1.35;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.camera.updateProjectionMatrix();
      this.keyLight.shadow.bias = -0.0004;
      this.keyLight.shadow.normalBias = 0.018;
      this.keyLight.shadow.radius = 2.5;
      this.scene.add(this.keyLight);

      this.hemiLight = new THREE.HemisphereLight(
        initPreset.hemiSky,
        initPreset.hemiGround,
        initPreset.hemiIntensity,
      );
      this.scene.add(this.hemiLight);

      this.rimLight = new THREE.DirectionalLight(initPreset.rimColor, initPreset.rimIntensity);
      this.rimLight.position.copy(initPreset.rimPos);
      this.scene.add(this.rimLight);

      await this.nextYield();
      if (this.disposed) return;

      this.callbacks.onStageProgress('Gerando texturas PBR e mapas normais…', 52);
      const texRes = this.resolvedTier === 'baixa' ? 256 : 512;
      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.textures = createSceneTextureLibrary(maxAniso, texRes);
      await this.nextYield();
      if (this.disposed) return;

      this.callbacks.onStageProgress('Modelando barranco, báculo e pinas…', 76);
      this.env = createEnvironment(this.textures, this.resolvedTier);
      this.scene.add(this.env.group);

      this.hero = createFernHero(this.textures, this.resolvedTier);
      this.scene.add(this.hero.group);
      this.hero.updateDevelopment(this.development, 0, 0, true);
      this.hero.setMoisture(this.activeMoisture, this.wetnessCurrent);
      this.env.setMoisture(this.activeMoisture, this.wetnessCurrent);

      await this.nextYield();
      if (this.disposed) return;

      this.callbacks.onStageProgress('Compilando sombreadores…', 92);
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.target.copy(this.desiredTarget);
      this.controls.enableDamping = !this.isSoftwareGl;
      this.controls.dampingFactor = 0.065;
      this.controls.minDistance = 0.20;
      this.controls.maxDistance = 3.2;
      this.controls.minPolarAngle = 0.14;
      this.controls.maxPolarAngle = Math.PI * 0.56;
      this.controls.rotateSpeed = 0.72;
      this.controls.zoomSpeed = 0.82;
      this.controls.panSpeed = 0.65;
      this.controls.update();

      this.controls.addEventListener('start', () => {
        this.isTransitioningCamera = false;
      });

      this.post = createPostPipeline(
        this.renderer,
        this.scene,
        this.camera,
        this.isSoftwareGl,
        this.resolvedTier,
      );
      this.post.setSize(width, height, this.computeTargetPixelRatio());
      this.post.setExposure(initPreset.exposure);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      this.bindEvents();
      this.refreshShadows(true);
      this.renderOnce();

      const telemetry = this.getTelemetry();
      this.exposeDiagnostics(telemetry);
      this.callbacks.onStageProgress('Pronto', 100);
      this.callbacks.onReady(telemetry);

      this.lastTickMs = performance.now();
      this.scheduleNextFrame();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao inicializar WebGL.';
      this.callbacks.onError(msg);
    }
  }

  private computeTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tierCap = this.resolvedTier === 'alta' ? 2.0 : this.resolvedTier === 'media' ? 1.5 : 1.0;
    return Math.max(0.65, Math.min(dpr, tierCap) * this.dynamicScale);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('webglcontextlost', this.onWebGlContextLost);
    dom.addEventListener('webglcontextrestored', this.onWebGlContextRestored);

    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.container);
  }

  private computeFovForAspect(aspect: number): number {
    if (aspect >= 1.0) return 38;
    return THREE.MathUtils.clamp(38 / Math.pow(Math.max(0.38, aspect), 0.44), 38, 56);
  }

  private onResize = (): void => {
    if (this.disposed || !this.renderer || !this.post) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = this.computeFovForAspect(aspect);
    this.camera.updateProjectionMatrix();
    this.post.setSize(width, height, this.computeTargetPixelRatio());
    this.renderOnce();
  };

  private onVisibilityChange = (): void => {
    this.isPausedByVisibility = document.hidden;
    if (!document.hidden && !this.disposed) {
      this.lastTickMs = performance.now();
      this.scheduleNextFrame();
    }
  };

  private onWebGlContextLost = (e: Event): void => {
    e.preventDefault();
    this.isContextLost = true;
    this.callbacks.onContextLost();
  };

  private onWebGlContextRestored = (): void => {
    this.isContextLost = false;
    this.refreshShadows(true);
    this.callbacks.onContextRestored();
    this.lastTickMs = performance.now();
    this.scheduleNextFrame();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // Dragged to orbit, not a tap/click

    this.updateRayMouse(e);
    const hit = this.pickStructure();
    if (hit) {
      this.callbacks.onStructureSelect(hit);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverCheckMs < 55) return;
    this.lastHoverCheckMs = now;

    this.updateRayMouse(e);
    const hit = this.pickStructure();
    if (hit !== this.hoveredStructure) {
      this.hoveredStructure = hit;
      this.hero.setHighlightedStructure(hit);
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      this.callbacks.onStructureHover(hit);
    }
  };

  private updateRayMouse(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _rayMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickStructure(): StructureId | null {
    this.raycaster.setFromCamera(_rayMouse, this.camera);
    const targets = [...this.hero.raycastProxies, this.env.barrancoProxy];
    const intersects = this.raycaster.intersectObjects(targets, false);
    if (intersects.length === 0) return null;
    const id = intersects[0].object.userData.structureId as StructureId | undefined;
    return id ?? null;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keysHeld.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private refreshShadows(force = false): void {
    if (this.isSoftwareGl || !this.renderer) return;
    const now = performance.now();
    if (!force && now - this.lastShadowRefreshMs < 45) {
      this.shadowsDirty = true;
      return;
    }
    this.lastShadowRefreshMs = now;
    this.shadowsDirty = false;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.isPausedByVisibility || this.isContextLost) return;
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    }
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        this.frameId = requestAnimationFrame(this.tick);
      });
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  private tick = (): void => {
    if (this.disposed || this.isPausedByVisibility || this.isContextLost) return;
    const now = performance.now();
    const frameSec = Math.max(0.001, (now - this.lastTickMs) / 1000);
    const rawDt = Math.min(0.06, frameSec);
    const camDt = this.isSoftwareGl ? Math.min(0.25, frameSec) : rawDt;
    this.lastTickMs = now;
    this.elapsed += rawDt;

    // 1. Advance continuous development playback if active
    if (this.isPlaying) {
      const speed = this.slowMotion ? 0.045 : 0.14;
      this.development += rawDt * speed * this.playDirection;
      if (this.development >= 1) {
        this.development = 1;
        this.isPlaying = false;
      } else if (this.development <= 0) {
        this.development = 0;
        this.playDirection = 1;
      }
      this.callbacks.onDevelopmentChange(this.development);
      this.shadowsDirty = true;
    }

    // 2. Subtle organic wind sway (zeroed if reducedMotion)
    const windStrength = this.reducedMotion ? 0 : 0.14;
    const windPhase = this.reducedMotion ? 0 : this.elapsed * 0.95;
    this.hero.updateDevelopment(this.development, windPhase, windStrength, false);
    this.env.updateAtmosphere(rawDt, this.elapsed, this.reducedMotion);

    // 3. Smooth moisture interpolation
    if (Math.abs(this.wetnessCurrent - this.wetnessTarget) > 0.002) {
      this.wetnessCurrent = THREE.MathUtils.damp(this.wetnessCurrent, this.wetnessTarget, 5.5, camDt);
      this.hero.setMoisture(this.activeMoisture, this.wetnessCurrent);
      this.env.setMoisture(this.activeMoisture, this.wetnessCurrent);
    }

    // 4. Smooth lighting preset transition
    if (this.lightLerp < 1.0) {
      this.lightLerp = Math.min(1.0, this.lightLerp + camDt * 1.6);
      const from = LIGHT_PRESETS[this.activeLightPreset];
      const to = LIGHT_PRESETS[this.targetLightPreset];
      const t = this.lightLerp * this.lightLerp * (3 - 2 * this.lightLerp);

      (this.scene.background as THREE.Color).copy(from.bgColor).lerp(to.bgColor, t);
      this.fog.color.copy(this.scene.background as THREE.Color);
      this.fog.density = THREE.MathUtils.lerp(from.fogDensity, to.fogDensity, t);

      this.keyLight.color.copy(from.keyColor).lerp(to.keyColor, t);
      this.keyLight.intensity = THREE.MathUtils.lerp(from.keyIntensity, to.keyIntensity, t);
      this.keyLight.position.lerpVectors(from.keyPos, to.keyPos, t);

      this.hemiLight.color.copy(from.hemiSky).lerp(to.hemiSky, t);
      this.hemiLight.groundColor.copy(from.hemiGround).lerp(to.hemiGround, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(from.hemiIntensity, to.hemiIntensity, t);

      this.rimLight.color.copy(from.rimColor).lerp(to.rimColor, t);
      this.rimLight.intensity = THREE.MathUtils.lerp(from.rimIntensity, to.rimIntensity, t);
      this.rimLight.position.lerpVectors(from.rimPos, to.rimPos, t);

      this.post.setExposure(THREE.MathUtils.lerp(from.exposure, to.exposure, t));
      this.shadowsDirty = true;

      if (this.lightLerp >= 1.0) {
        this.activeLightPreset = this.targetLightPreset;
      }
    }

    // 5. Keyboard camera orbiting/zoom
    this.handleKeyboardCamera(rawDt);

    // 6. Smooth camera view preset interpolation
    if (this.isTransitioningCamera) {
      const dampLambda = this.reducedMotion ? 28 : this.isSoftwareGl ? 11.0 : 5.6;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, dampLambda, camDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, dampLambda, camDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, dampLambda, camDt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, dampLambda, camDt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, dampLambda, camDt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, dampLambda, camDt);

      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.004 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.004
      ) {
        this.camera.position.copy(this.desiredCamPos);
        this.controls.target.copy(this.desiredTarget);
        this.isTransitioningCamera = false;
      }
    }

    this.controls.update();

    // Clamp camera height above terrain so user never clips into the embankment mesh
    const minGroundY = embankmentHeightAt(this.camera.position.x, this.camera.position.z) + 0.08;
    if (this.camera.position.y < minGroundY) {
      this.camera.position.y = minGroundY;
    }

    if (this.shadowsDirty) {
      this.refreshShadows(false);
    }

    const renderStart = performance.now();
    this.post.render(this.elapsed);
    const frameMs = performance.now() - renderStart;

    this.updateAdaptiveQuality(frameMs);
    this.scheduleNextFrame();
  };

  private handleKeyboardCamera(dt: number): void {
    if (this.keysHeld.size === 0) return;
    const offset = _camGoalPos.copy(this.camera.position).sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    let moved = false;

    if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
      sph.theta -= dt * 1.1;
      moved = true;
    }
    if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
      sph.theta += dt * 1.1;
      moved = true;
    }
    if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) {
      sph.phi = Math.max(this.controls.minPolarAngle, sph.phi - dt * 0.9);
      moved = true;
    }
    if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) {
      sph.phi = Math.min(this.controls.maxPolarAngle, sph.phi + dt * 0.9);
      moved = true;
    }
    if (this.keysHeld.has('Equal') || this.keysHeld.has('NumpadAdd')) {
      sph.radius = Math.max(this.controls.minDistance, sph.radius - dt * 0.8);
      moved = true;
    }
    if (this.keysHeld.has('Minus') || this.keysHeld.has('NumpadSubtract')) {
      sph.radius = Math.min(this.controls.maxDistance, sph.radius + dt * 0.8);
      moved = true;
    }

    if (moved) {
      this.isTransitioningCamera = false;
      offset.setFromSpherical(sph);
      this.camera.position.copy(this.controls.target).add(offset);
    }
  }

  private updateAdaptiveQuality(frameMs: number): void {
    if (this.qualityPreset !== 'auto' || this.isSoftwareGl) return;
    this.frameTimes.push(frameMs);
    if (this.frameTimes.length < 30) return;

    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;

    // Hysteresis adaptive pixel scaling & tier stepping
    if (avg > 24 && this.dynamicScale > 0.72) {
      this.dynamicScale = Math.max(0.7, this.dynamicScale * 0.9);
      this.onResize();
    } else if (avg < 15 && this.dynamicScale < 1.0) {
      this.dynamicScale = Math.min(1.0, this.dynamicScale * 1.06);
      this.onResize();
    }
  }

  private renderOnce(): void {
    this.post.render(this.elapsed);
  }

  // ---- Public API for React UI ----

  public setDevelopment(u: number): void {
    const next = THREE.MathUtils.clamp(u, 0, 1);
    const delta = Math.abs(next - this.development);
    this.development = next;
    this.shadowsDirty = true;
    if (delta > 0.004) {
      this.audio.triggerFibrousRustle(delta * 18);
    }
  }

  public setPlaying(playing: boolean): void {
    if (playing && this.development >= 0.995) {
      this.development = 0.05;
      this.callbacks.onDevelopmentChange(this.development);
    }
    this.isPlaying = playing;
    this.playDirection = 1;
  }

  public setSlowMotion(slow: boolean): void {
    this.slowMotion = slow;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setView(view: CameraViewId): void {
    this.activeView = view;
    this.hero.setMacroDetail(view === 'macro' ? 1.0 : 0.0);

    if (view === 'barranco') {
      this.desiredCamPos.set(0.76, 0.56, 1.32);
      this.desiredTarget.set(0.0, 0.37, 0.04);
    } else if (view === 'fronde') {
      this.desiredCamPos.set(1.12, 0.68, 1.82);
      this.desiredTarget.set(0.0, 0.42, 0.05);
    } else if (view === 'macro') {
      this.hero.getStructureFocusPoint('baculo', _focusVec);
      this.desiredTarget.copy(_focusVec);
      this.desiredCamPos.set(_focusVec.x + 0.25, _focusVec.y + 0.04, _focusVec.z + 0.22);
    } else if (view === 'verso') {
      this.hero.getStructureFocusPoint('soros', _focusVec);
      this.desiredTarget.copy(_focusVec);
      this.desiredCamPos.set(_focusVec.x + 0.07, Math.max(0.08, _focusVec.y - 0.16), _focusVec.z + 0.24);
    }

    this.isTransitioningCamera = true;
  }

  public focusStructure(id: StructureId): void {
    this.hero.getStructureFocusPoint(id, _focusVec);
    this.desiredTarget.copy(_focusVec);
    if (id === 'soros') {
      this.desiredCamPos.set(_focusVec.x - 0.12, Math.max(0.08, _focusVec.y - 0.20), _focusVec.z + 0.28);
      this.hero.setMacroDetail(0.8);
    } else if (id === 'baculo' || id === 'escamas' || id === 'pelos') {
      this.desiredCamPos.set(_focusVec.x + 0.16, _focusVec.y + 0.08, _focusVec.z + 0.29);
      this.hero.setMacroDetail(1.0);
    } else if (id === 'barranco') {
      this.setView('barranco');
      return;
    } else {
      this.desiredCamPos.set(_focusVec.x + 0.34, _focusVec.y + 0.18, _focusVec.z + 0.56);
      this.hero.setMacroDetail(0.4);
    }
    this.isTransitioningCamera = true;
  }

  public setIsolatedStructure(id: StructureId | null): void {
    this.isolatedStructure = id;
    this.hero.setIsolatedStructure(id);
    this.env.setDimmed(id !== null && id !== 'barranco' && id !== 'rizoma');
    this.shadowsDirty = true;
  }

  public setLightingPreset(preset: LightingPresetId): void {
    if (preset === this.targetLightPreset) return;
    this.activeLightPreset = this.targetLightPreset;
    this.targetLightPreset = preset;
    this.lightLerp = 0.0;
  }

  public setMoisture(moisture: MoistureStateId): void {
    this.activeMoisture = moisture;
    this.wetnessTarget = moisture === 'seco' ? 0.08 : moisture === 'umido' ? 0.52 : 0.96;
    this.audio.setMoisture(moisture);
  }

  public setQualityPreset(preset: QualityPresetId): void {
    this.qualityPreset = preset;
    const nextTier = preset === 'auto' ? this.detectedTier : preset;
    this.resolvedTier = nextTier;
    this.dynamicScale = 1.0;

    this.hero.setQuality(nextTier);
    this.env.setQuality(nextTier);
    this.post.setQuality(nextTier);
    this.onResize();
    this.callbacks.onQualityResolved(nextTier);
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
  }

  public setAudioVolume(vol: number): void {
    this.audio.setVolume(vol);
  }

  public resetScene(): void {
    this.isPlaying = false;
    this.slowMotion = false;
    this.development = 0.38;
    this.callbacks.onDevelopmentChange(0.38);
    this.setIsolatedStructure(null);
    this.callbacks.onStructureSelect(null);
    this.setMoisture('umido');
    this.setLightingPreset('manha');
    this.setView('barranco');
    this.hero.updateDevelopment(this.development, 0, 0, true);
    this.shadowsDirty = true;
  }

  public getTelemetry(): SceneTelemetry {
    const info = this.renderer?.info;
    return {
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      frameMs: 0,
      resolvedQuality: this.resolvedTier,
      isSoftwareGl: this.isSoftwareGl,
      threeVersion: THREE.REVISION,
    };
  }

  private exposeDiagnostics(initial: SceneTelemetry): void {
    (window as unknown as Record<string, unknown>).__FERN_DIAGNOSTICS__ = {
      getStats: () => this.getTelemetry(),
      initial,
      threeVersion: THREE.REVISION,
      reset5TimesTest: () => {
        const beforeObjects = this.scene.children.length;
        const beforeGeos = this.renderer.info.memory.geometries;
        for (let i = 0; i < 5; i++) {
          this.resetScene();
          this.hero.updateDevelopment((i % 3) * 0.4, 0, 0, true);
          this.renderOnce();
        }
        this.resetScene();
        this.renderOnce();
        return {
          beforeObjects,
          afterObjects: this.scene.children.length,
          beforeGeos,
          afterGeos: this.renderer.info.memory.geometries,
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
        };
      },
    };
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.resizeObserver?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);

    if (this.renderer?.domElement) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('pointerup', this.onPointerUp);
      dom.removeEventListener('pointermove', this.onPointerMove);
      dom.removeEventListener('webglcontextlost', this.onWebGlContextLost);
      dom.removeEventListener('webglcontextrestored', this.onWebGlContextRestored);
      dom.remove();
    }

    this.controls?.dispose();
    this.hero?.dispose();
    this.env?.dispose();
    this.textures?.dispose();
    this.pmremTex?.dispose();
    this.post?.dispose();
    this.audio.dispose();
    this.renderer?.dispose();
  }
}

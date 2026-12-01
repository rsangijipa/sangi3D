import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  LIGHT_PRESETS,
  LayerKey,
  LightPresetId,
  LightPresetSpec,
  QualityMode,
  ResolvedQuality,
  StructureId,
  STRUCTURES,
  ViewId,
  VIEWS,
} from '../data/nestData';
import { NestAudioEngine } from './audio';
import { createSceneEffects, SceneEffectsHandle } from './effects';
import { buildNestModel, NestModelHandle } from './model';
import { createNestMaterialLibrary, NestMaterialLibrary } from './pbr';
import { createPostPipeline, PostPipelineHandle } from './postprocessing';

export interface TelemetrySnapshot {
  resolvedQuality: ResolvedQuality;
  gpuName: string;
  isSoftwareGl: boolean;
  triangles: number;
  drawCalls: number;
  beeCount: number;
  pixelsPerCm: number;
  loadMs: number;
}

export interface ControllerCallbacks {
  onLoadProgress: (stage: string, pct: number) => void;
  onReady: (telemetry: TelemetrySnapshot) => void;
  onSelectStructure: (id: StructureId | null) => void;
  onTelemetry: (telemetry: TelemetrySnapshot) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
  onError: (msg: string) => void;
}

export function detectGpuInfo(): {
  gpuName: string;
  isSoftwareGl: boolean;
  autoQuality: ResolvedQuality;
} {
  let gpuName = 'WebGL2';
  let isSoftwareGl = false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { gpuName: 'Sem WebGL2', isSoftwareGl: true, autoQuality: 'baixa' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpuName = String(
      gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || 'GPU Padrão',
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
  } catch {
    isSoftwareGl = true;
  }

  const isMobile =
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
  const isIntegratedOrMobileGpu = /Intel|Mali|Adreno|PowerVR|Apple GPU/i.test(gpuName);

  let autoQuality: ResolvedQuality = 'alta';
  if (isSoftwareGl) {
    autoQuality = 'baixa';
  } else if (isMobile || isIntegratedOrMobileGpu) {
    autoQuality = 'media';
  }

  return { gpuName, isSoftwareGl, autoQuality };
}

function createSkyBackdropTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Reusable scratch math objects (zero allocations in RAF loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _wingDummy = new THREE.Object3D();
const _cA = new THREE.Color();
const _cB = new THREE.Color();

export class NestSceneController {
  private container: HTMLElement;
  private callbacks: ControllerCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private materials: NestMaterialLibrary | null = null;
  private model: NestModelHandle | null = null;
  private effects: SceneEffectsHandle | null = null;
  private post: PostPipelineHandle | null = null;
  private envTexture: THREE.Texture | null = null;
  private bgTexture: THREE.CanvasTexture | null = null;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private cavityFillLight!: THREE.PointLight;

  private audio = new NestAudioEngine();

  private gpuName = '';
  private isSoftwareGl = false;
  private autoQuality: ResolvedQuality = 'media';
  private qualityMode: QualityMode = 'auto';
  private resolvedQuality: ResolvedQuality = 'media';

  // Dynamic pixel budget
  private adaptiveScale = 1.0;
  private smoothedFrameMs = 16.0;
  private lastTelemetryTime = 0;

  // Animation & interaction state
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private paused = false;
  private timeScale = 1.0;
  private beeActivity = 0.65;
  private insectFree = false;
  private reducedMotion = false;
  private simTime = 0;
  private lastTickMs = 0;
  private shadowsDirty = true;

  // Layer visibility & selection isolation
  private layersVisible: Record<LayerKey, boolean> = {
    tronco: true,
    batume: true,
    involucro: true,
    favos: true,
    potes: true,
    tubo: true,
    abelhas: true,
  };
  private selectedStructure: StructureId | null = null;
  private isolatedStructure: StructureId | null = null;
  private hoveredStructure: StructureId | null = null;

  // Camera transition state
  private camTransition: {
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    targetFov: number;
  } = {
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
    targetFov: 38,
  };

  // Lighting preset interpolation state
  private lightState = {
    from: LIGHT_PRESETS[0],
    to: LIGHT_PRESETS[0],
    progress: 1.0,
    duration: 3.0,
    currentBgTop: new THREE.Color(LIGHT_PRESETS[0].bgTop),
    currentBgBot: new THREE.Color(LIGHT_PRESETS[0].bgBottom),
    currentBeamOpacity: 0.0,
  };

  // Raycasting & pointer drag tracking
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private lastHoverCheck = 0;
  private loadStartTime = performance.now();
  private loadDurationMs = 0;

  // Keyboard held state
  private heldKeys = new Set<string>();

  constructor(container: HTMLElement, callbacks: ControllerCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const info = detectGpuInfo();
    this.gpuName = info.gpuName;
    this.isSoftwareGl = info.isSoftwareGl;
    this.autoQuality = info.autoQuality;
    this.resolvedQuality = info.autoQuality;
  }

  public async init(): Promise<void> {
    this.loadStartTime = performance.now();
    this.callbacks.onLoadProgress('Inicializando contexto WebGL2…', 12);
    await this.yieldFrame();
    if (this.disposed) return;

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: this.isSoftwareGl ? false : false, // MSAA handled via EffectComposer HalfFloat target
        powerPreference: 'high-performance',
        stencil: false,
      });
    } catch {
      this.callbacks.onError(
        'Não foi possível iniciar o WebGL2 neste navegador. Verifique se a aceleração de hardware está ativa.',
      );
      return;
    }

    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // r18x standard (PCFSoftShadowMap removed)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.isSoftwareGl
      ? THREE.ACESFilmicToneMapping
      : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('aria-label', 'Cena 3D interativa do ninho de abelha jataí');
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    const initialPreset = LIGHT_PRESETS[0];
    this.scene.fog = new THREE.FogExp2(initialPreset.fogColor, initialPreset.fogDensity);
    this.bgTexture = createSkyBackdropTexture(initialPreset.bgTop, initialPreset.bgBottom);
    this.scene.background = this.bgTexture;

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const initialView = VIEWS[0];
    this.camera = new THREE.PerspectiveCamera(initialView.fov, w / h, 0.12, 220);
    this.camera.position.set(...initialView.position);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(...initialView.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 48.0;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.525;
    this.controls.panSpeed = 0.65;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.addEventListener('start', this.handleControlStart);

    // Three-point studio + natural lighting rig
    this.keyLight = new THREE.DirectionalLight(
      initialPreset.keyColor,
      initialPreset.keyIntensity,
    );
    this.keyLight.position.set(...initialPreset.keyPos);
    this.keyLight.target.position.set(0, 12.2, 0);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(
      this.resolvedQuality === 'alta' ? 2048 : 1024,
      this.resolvedQuality === 'alta' ? 2048 : 1024,
    );
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 65;
    const d = 17;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.028;
    this.keyLight.shadow.radius = 2.4;
    this.scene.add(this.keyLight, this.keyLight.target);

    this.hemiLight = new THREE.HemisphereLight(
      initialPreset.fillSky,
      initialPreset.fillGround,
      initialPreset.fillIntensity,
    );
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(
      initialPreset.rimColor,
      initialPreset.rimIntensity,
    );
    this.rimLight.position.set(...initialPreset.rimPos);
    this.scene.add(this.rimLight);

    // Subtle warm cavity bounce light inside the open cross-section so deep brood cells read cleanly
    this.cavityFillLight = new THREE.PointLight('#ffcf87', 1.45, 22, 1.5);
    this.cavityFillLight.position.set(4.5, 13.0, 5.2);
    this.scene.add(this.cavityFillLight);

    // PMREM studio environment generated from RoomEnvironment
    this.callbacks.onLoadProgress('Gerando mapa de reflexão e ambiente…', 32);
    await this.yieldFrame();
    if (this.disposed) return;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmrem.dispose();

    // Build PBR materials & procedural textures
    this.callbacks.onLoadProgress('Sintetizando texturas PBR de casca, cera e madeira…', 56);
    await this.yieldFrame();
    if (this.disposed) return;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.materials = createNestMaterialLibrary(this.resolvedQuality, maxAniso);

    // Build procedural 3D nest model
    this.callbacks.onLoadProgress('Esculpindo tronco em corte, favos horizontais e potes…', 78);
    await this.yieldFrame();
    if (this.disposed) return;

    this.model = buildNestModel(this.materials, this.resolvedQuality);
    this.scene.add(this.model.root);

    this.effects = createSceneEffects(this.resolvedQuality);
    this.scene.add(this.effects.group);

    this.callbacks.onLoadProgress('Compilando shaders e ajustando sombras…', 94);
    await this.yieldFrame();
    if (this.disposed) return;

    this.applyPixelBudgetAndPost();
    this.applyLightingImmediate(initialPreset);
    this.updateBees(0);
    this.refreshShadows();

    if (!this.isSoftwareGl) {
      await this.renderer.compileAsync(this.scene, this.camera);
    }
    if (this.disposed) return;

    this.bindEvents();
    this.loadDurationMs = Math.round(performance.now() - this.loadStartTime);

    const snapshot = this.buildTelemetrySnapshot();
    this.callbacks.onLoadProgress('Pronto', 100);
    this.callbacks.onReady(snapshot);

    this.lastTickMs = performance.now();
    this.startLoop();
  }

  private yieldFrame(): Promise<void> {
    // Non-stalling even in hidden tabs: race rAF with setTimeout
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      requestAnimationFrame(finish);
      window.setTimeout(finish, 32);
    });
  }

  private getEffectivePixelRatio(): number {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.isSoftwareGl) return 1.0;

    // Pixel budget per tier (~3.6 MP Alta / ~1.15 MP Média / ~0.55 MP Baixa)
    const budget =
      this.resolvedQuality === 'alta'
        ? 3_600_000
        : this.resolvedQuality === 'media'
          ? 1_150_000
          : 550_000;
    const maxScaleForBudget = Math.sqrt(budget / (w * h));
    const maxTierDpr = this.resolvedQuality === 'baixa' ? 1.0 : dpr;
    return Math.max(0.65, Math.min(maxTierDpr, maxScaleForBudget) * this.adaptiveScale);
  }

  private applyPixelBudgetAndPost() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const pr = this.getEffectivePixelRatio();

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    if (this.effects) {
      // keep dust point size consistent with pixelRatio
      this.effects.group.traverse((o) => {
        const p = o as THREE.Points;
        if (p.isPoints && p.material instanceof THREE.ShaderMaterial) {
          p.material.uniforms.uPixelRatio.value = pr;
        }
      });
    }

    if (this.isSoftwareGl) {
      if (this.post) {
        this.post.dispose();
        this.post = null;
      }
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    } else {
      this.renderer.toneMapping = THREE.NoToneMapping;
      if (this.post) {
        this.post.dispose();
      }
      this.post = createPostPipeline(
        this.renderer,
        this.scene,
        this.camera,
        w,
        h,
        pr,
        this.resolvedQuality,
      );
      this.syncPostUniforms(this.lightState.to);
    }
  }

  private handleControlStart = () => {
    this.camTransition.active = false;
  };

  private handleResize = () => {
    if (this.disposed || !this.renderer) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const pr = this.getEffectivePixelRatio();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.post?.setSize(w, h, pr);
  };

  private handleVisibilityChange = () => {
    if (!document.hidden) {
      this.lastTickMs = performance.now();
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.stopLoop();
    this.callbacks.onContextLost();
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    this.lastTickMs = performance.now();
    this.callbacks.onContextRestored();
    this.startLoop();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.disposed || !this.model) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 55) return;
    this.lastHoverCheck = now;

    const hit = this.raycastStructure(e.clientX, e.clientY);
    if (hit !== this.hoveredStructure) {
      this.hoveredStructure = hit;
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      this.applyHighlightAndIsolation();
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.disposed || !this.model) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist > 6) return; // Dragged camera, not a tap/click

    const hit = this.raycastStructure(e.clientX, e.clientY);
    this.selectStructure(hit);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }
    this.heldKeys.add(e.code);

    if (e.key === '+' || e.key === '=') {
      this.camTransition.active = false;
      this.zoomBy(0.86);
    } else if (e.key === '-' || e.key === '_') {
      this.camTransition.active = false;
      this.zoomBy(1.16);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      canvas.removeEventListener('pointerdown', this.handlePointerDown);
      canvas.removeEventListener('pointermove', this.handlePointerMove);
      canvas.removeEventListener('pointerup', this.handlePointerUp);
    }
  }

  private raycastStructure(clientX: number, clientY: number): StructureId | null {
    if (!this.model) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.model.pickables, false);
    for (const h of hits) {
      // Check ancestor visibility
      let cur: THREE.Object3D | null = h.object;
      let vis = true;
      while (cur) {
        if (!cur.visible) {
          vis = false;
          break;
        }
        cur = cur.parent;
      }
      if (!vis) continue;
      const id = h.object.userData.structureId as StructureId | undefined;
      if (id) return id;
    }
    return null;
  }

  private zoomBy(factor: number) {
    _vA.copy(this.camera.position).sub(this.controls.target);
    const dist = _vA.length();
    const nextDist = THREE.MathUtils.clamp(
      dist * factor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    _vA.setLength(nextDist);
    this.camera.position.copy(this.controls.target).add(_vA);
  }

  public setView(viewId: ViewId) {
    const spec = VIEWS.find((v) => v.id === viewId);
    if (!spec) return;
    this.camTransition.targetPos.set(...spec.position);
    this.camTransition.targetLook.set(...spec.target);
    this.camTransition.targetFov = spec.fov;
    this.camTransition.active = true;
  }

  public focusStructure(id: StructureId) {
    const spec = STRUCTURES.find((s) => s.id === id);
    if (!spec) return;
    this.camTransition.targetPos.set(...spec.focusPos);
    this.camTransition.targetLook.set(...spec.focusTarget);
    this.camTransition.targetFov = id === 'abelhas' || id === 'tubo' ? 30 : 34;
    this.camTransition.active = true;
    this.selectStructure(id);
  }

  public selectStructure(id: StructureId | null) {
    this.selectedStructure = id;
    if (id === null) {
      this.isolatedStructure = null;
    }
    this.applyHighlightAndIsolation();
    this.callbacks.onSelectStructure(id);
  }

  public setIsolated(isolated: boolean) {
    this.isolatedStructure = isolated ? this.selectedStructure : null;
    this.applyHighlightAndIsolation();
  }

  private applyHighlightAndIsolation() {
    if (!this.model) return;
    const allIds = Object.keys(this.model.structureRoots) as StructureId[];

    for (const id of allIds) {
      const roots = this.model.structureRoots[id];
      const layerOn = this.layersVisible[this.structureToLayer(id)];
      const isBees = id === 'abelhas';
      const effectiveOn = layerOn && !(isBees && this.insectFree);

      const dimmed =
        this.isolatedStructure !== null && this.isolatedStructure !== id;

      for (const rootObj of roots) {
        rootObj.visible = effectiveOn && !dimmed;
      }
    }

    // Subtle emissive hover/selection hint on materials (zero jarring flashes)
    if (this.materials) {
      const activeId = this.selectedStructure ?? this.hoveredStructure;
      const resetMat = (m: THREE.Material) => {
        if ('emissive' in m && m instanceof THREE.MeshStandardMaterial) {
          if (m === this.materials?.liquidHoney) {
            m.emissive.set('#4a2100');
            m.emissiveIntensity = 0.25;
          } else {
            m.emissive.set('#000000');
            m.emissiveIntensity = 0;
          }
        }
      };
      this.materials.allMaterials.forEach(resetMat);

      if (activeId && this.isolatedStructure === null) {
        const highlight = (m: THREE.MeshStandardMaterial) => {
          m.emissive.set('#6b4512');
          m.emissiveIntensity = this.selectedStructure === activeId ? 0.34 : 0.18;
        };
        if (activeId === 'tubo') highlight(this.materials.entranceTube);
        else if (activeId === 'favos') {
          highlight(this.materials.broodCapped);
          highlight(this.materials.broodOpen);
        } else if (activeId === 'involucro') highlight(this.materials.involucrum);
        else if (activeId === 'potes_mel') highlight(this.materials.honeyPot);
        else if (activeId === 'potes_polen') highlight(this.materials.pollenPot);
        else if (activeId === 'batume') highlight(this.materials.batumen);
        else if (activeId === 'tronco') {
          highlight(this.materials.bark);
          highlight(this.materials.cutWood);
        }
      }
    }

    this.refreshShadows();
  }

  private structureToLayer(id: StructureId): LayerKey {
    if (id === 'potes_mel' || id === 'potes_polen') return 'potes';
    return id;
  }

  public setLayerVisibility(key: LayerKey, visible: boolean) {
    this.layersVisible[key] = visible;
    this.applyHighlightAndIsolation();
  }

  public setLightPreset(presetId: LightPresetId) {
    const next = LIGHT_PRESETS.find((p) => p.id === presetId);
    if (!next) return;
    this.lightState.from = this.snapshotCurrentPreset();
    this.lightState.to = next;
    this.lightState.progress = 0.0;
  }

  private snapshotCurrentPreset(): LightPresetSpec {
    return {
      ...this.lightState.to,
      keyColor: `#${this.keyLight.color.getHexString()}`,
      keyIntensity: this.keyLight.intensity,
      keyPos: [this.keyLight.position.x, this.keyLight.position.y, this.keyLight.position.z],
      fillSky: `#${this.hemiLight.color.getHexString()}`,
      fillGround: `#${this.hemiLight.groundColor.getHexString()}`,
      fillIntensity: this.hemiLight.intensity,
      rimColor: `#${this.rimLight.color.getHexString()}`,
      rimIntensity: this.rimLight.intensity,
      rimPos: [this.rimLight.position.x, this.rimLight.position.y, this.rimLight.position.z],
      bgTop: `#${this.lightState.currentBgTop.getHexString()}`,
      bgBottom: `#${this.lightState.currentBgBot.getHexString()}`,
      beamOpacity: this.lightState.currentBeamOpacity,
    };
  }

  private applyLightingImmediate(p: LightPresetSpec) {
    this.keyLight.color.set(p.keyColor);
    this.keyLight.intensity = p.keyIntensity;
    this.keyLight.position.set(...p.keyPos);
    this.hemiLight.color.set(p.fillSky);
    this.hemiLight.groundColor.set(p.fillGround);
    this.hemiLight.intensity = p.fillIntensity;
    this.rimLight.color.set(p.rimColor);
    this.rimLight.intensity = p.rimIntensity;
    this.rimLight.position.set(...p.rimPos);
    this.lightState.currentBeamOpacity = p.beamOpacity;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(p.fogColor);
      this.scene.fog.density = p.fogDensity;
    }

    if (this.materials) {
      this.materials.backlightUniforms.uKeyLightDir.value
        .copy(this.keyLight.position)
        .normalize();
      this.materials.backlightUniforms.uKeyLightColor.value.copy(this.keyLight.color);
      this.materials.backlightUniforms.uBackLightDir.value
        .copy(this.rimLight.position)
        .normalize();
      this.materials.backlightUniforms.uBackLightColor.value.copy(this.rimLight.color);
    }

    this.syncPostUniforms(p);
  }

  private syncPostUniforms(p: LightPresetSpec) {
    if (this.isSoftwareGl) {
      this.renderer.toneMappingExposure = p.exposure;
      return;
    }
    if (!this.post) return;
    const u = this.post.finalPass.uniforms;
    u.uExposure.value = p.exposure;
    u.uLift.value.set(...p.gradeLift);
    u.uGain.value.set(...p.gradeGain);
    u.uSaturation.value = p.saturation;
    u.uContrast.value = p.contrast;
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
  }

  public setTimeScale(scale: number) {
    this.timeScale = scale;
  }

  public setBeeActivity(activity: number) {
    this.beeActivity = THREE.MathUtils.clamp(activity, 0, 1);
  }

  public setInsectFree(on: boolean) {
    this.insectFree = on;
    this.applyHighlightAndIsolation();
  }

  public setReducedMotion(on: boolean) {
    this.reducedMotion = on;
  }

  public async setAudioEnabled(on: boolean): Promise<boolean> {
    return this.audio.setEnabled(on);
  }

  public setAudioVolume(v: number) {
    this.audio.setVolume(v);
  }

  public async setQualityMode(mode: QualityMode): Promise<ResolvedQuality> {
    this.qualityMode = mode;
    const target: ResolvedQuality = mode === 'auto' ? this.autoQuality : mode;
    if (target !== this.resolvedQuality) {
      await this.rebuildForQuality(target);
    }
    return this.resolvedQuality;
  }

  private async rebuildForQuality(target: ResolvedQuality) {
    this.resolvedQuality = target;
    this.adaptiveScale = 1.0;

    // Dispose old model, materials, effects, post
    if (this.model) {
      this.scene.remove(this.model.root);
      this.model.dispose();
      this.model = null;
    }
    if (this.effects) {
      this.scene.remove(this.effects.group);
      this.effects.dispose();
      this.effects = null;
    }
    this.materials?.dispose();
    this.materials = null;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.materials = createNestMaterialLibrary(this.resolvedQuality, maxAniso);
    this.model = buildNestModel(this.materials, this.resolvedQuality);
    this.scene.add(this.model.root);

    this.effects = createSceneEffects(this.resolvedQuality);
    this.scene.add(this.effects.group);

    this.keyLight.castShadow = !this.isSoftwareGl && this.resolvedQuality !== 'baixa';
    const smSize = this.resolvedQuality === 'alta' ? 2048 : 1024;
    if (this.keyLight.shadow.mapSize.x !== smSize) {
      this.keyLight.shadow.mapSize.set(smSize, smSize);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }

    this.applyPixelBudgetAndPost();
    this.applyLightingImmediate(this.lightState.to);
    this.applyHighlightAndIsolation();
    this.updateBees(this.simTime);
    this.refreshShadows();
    this.callbacks.onTelemetry(this.buildTelemetrySnapshot());
  }

  public resetAll() {
    this.selectStructure(null);
    (Object.keys(this.layersVisible) as LayerKey[]).forEach((k) => {
      this.layersVisible[k] = true;
    });
    this.applyHighlightAndIsolation();
    this.setView('tronco');
    this.setLightPreset('estudio');
  }

  public refreshShadows() {
    this.shadowsDirty = true;
  }

  private startLoop() {
    if (this.disposed || this.contextLost) return;
    this.stopLoop();
    const tick = () => {
      if (this.disposed || this.contextLost) return;
      if (document.hidden) {
        this.frameId = window.setTimeout(tick, 250);
        return;
      }

      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;

      this.stepSimulation(rawDt, now);

      const renderStart = performance.now();
      if (this.shadowsDirty && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowsDirty = false;
      }

      if (this.post && !this.isSoftwareGl) {
        this.post.render(this.simTime, this.reducedMotion);
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      const frameMs = performance.now() - renderStart;
      this.trackAdaptiveBudget(frameMs, now);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stopLoop() {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.contextLost) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number, nowMs: number) {
    // Keyboard camera orbit
    if (this.heldKeys.size > 0) {
      const orbitSpeed = 1.45 * dt;
      _vA.copy(this.camera.position).sub(this.controls.target);
      const r = _vA.length();
      let theta = Math.atan2(_vA.x, _vA.z);
      let phi = Math.acos(THREE.MathUtils.clamp(_vA.y / Math.max(0.01, r), -1, 1));
      let moved = false;

      if (this.heldKeys.has('ArrowLeft')) {
        theta -= orbitSpeed;
        moved = true;
      }
      if (this.heldKeys.has('ArrowRight')) {
        theta += orbitSpeed;
        moved = true;
      }
      if (this.heldKeys.has('ArrowUp')) {
        phi = Math.max(this.controls.minPolarAngle, phi - orbitSpeed * 0.8);
        moved = true;
      }
      if (this.heldKeys.has('ArrowDown')) {
        phi = Math.min(this.controls.maxPolarAngle, phi + orbitSpeed * 0.8);
        moved = true;
      }

      if (moved) {
        this.camTransition.active = false;
        this.camera.position.set(
          this.controls.target.x + r * Math.sin(phi) * Math.sin(theta),
          this.controls.target.y + r * Math.cos(phi),
          this.controls.target.z + r * Math.sin(phi) * Math.cos(theta),
        );
      }
    }

    // Smooth camera preset damping
    if (this.camTransition.active) {
      const lambda = this.reducedMotion ? 30 : 5.2;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.camTransition.targetPos.x,
        lambda,
        dt,
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.camTransition.targetPos.y,
        lambda,
        dt,
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.camTransition.targetPos.z,
        lambda,
        dt,
      );
      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.camTransition.targetLook.x,
        lambda,
        dt,
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.camTransition.targetLook.y,
        lambda,
        dt,
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.camTransition.targetLook.z,
        lambda,
        dt,
      );
      this.camera.fov = THREE.MathUtils.damp(
        this.camera.fov,
        this.camTransition.targetFov,
        lambda,
        dt,
      );
      this.camera.updateProjectionMatrix();

      if (
        this.camera.position.distanceTo(this.camTransition.targetPos) < 0.04 &&
        this.controls.target.distanceTo(this.camTransition.targetLook) < 0.03
      ) {
        this.camTransition.active = false;
      }
    }

    // Clamp target & camera so user never clips into plinth or leaves scene bounds
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -12, 12);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 1.5, 22);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -12, 12);
    this.controls.update();
    if (this.camera.position.y < 1.2) this.camera.position.y = 1.2;

    // Smooth 3.0s lighting preset interpolation
    if (this.lightState.progress < 1.0) {
      const step = this.reducedMotion ? 1.0 : dt / this.lightState.duration;
      this.lightState.progress = Math.min(1.0, this.lightState.progress + step);
      const t = this.lightState.progress;
      const ease = t * t * (3 - 2 * t);
      const A = this.lightState.from;
      const B = this.lightState.to;

      this.keyLight.color.copy(_cA.set(A.keyColor)).lerp(_cB.set(B.keyColor), ease);
      this.keyLight.intensity = THREE.MathUtils.lerp(A.keyIntensity, B.keyIntensity, ease);
      this.keyLight.position.set(
        THREE.MathUtils.lerp(A.keyPos[0], B.keyPos[0], ease),
        THREE.MathUtils.lerp(A.keyPos[1], B.keyPos[1], ease),
        THREE.MathUtils.lerp(A.keyPos[2], B.keyPos[2], ease),
      );

      this.hemiLight.color.copy(_cA.set(A.fillSky)).lerp(_cB.set(B.fillSky), ease);
      this.hemiLight.groundColor
        .copy(_cA.set(A.fillGround))
        .lerp(_cB.set(B.fillGround), ease);
      this.hemiLight.intensity = THREE.MathUtils.lerp(A.fillIntensity, B.fillIntensity, ease);

      this.rimLight.color.copy(_cA.set(A.rimColor)).lerp(_cB.set(B.rimColor), ease);
      this.rimLight.intensity = THREE.MathUtils.lerp(A.rimIntensity, B.rimIntensity, ease);
      this.rimLight.position.set(
        THREE.MathUtils.lerp(A.rimPos[0], B.rimPos[0], ease),
        THREE.MathUtils.lerp(A.rimPos[1], B.rimPos[1], ease),
        THREE.MathUtils.lerp(A.rimPos[2], B.rimPos[2], ease),
      );

      this.lightState.currentBgTop.copy(_cA.set(A.bgTop)).lerp(_cB.set(B.bgTop), ease);
      this.lightState.currentBgBot.copy(_cA.set(A.bgBottom)).lerp(_cB.set(B.bgBottom), ease);
      this.lightState.currentBeamOpacity = THREE.MathUtils.lerp(
        A.beamOpacity,
        B.beamOpacity,
        ease,
      );

      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(_cA.set(A.fogColor)).lerp(_cB.set(B.fogColor), ease);
        this.scene.fog.density = THREE.MathUtils.lerp(A.fogDensity, B.fogDensity, ease);
      }

      // Refresh background gradient occasionally during transition without churn
      if (Math.floor(t * 20) !== Math.floor((t - step) * 20) || t === 1.0) {
        this.bgTexture?.dispose();
        this.bgTexture = createSkyBackdropTexture(
          `#${this.lightState.currentBgTop.getHexString()}`,
          `#${this.lightState.currentBgBot.getHexString()}`,
        );
        this.scene.background = this.bgTexture;
      }

      if (this.materials) {
        this.materials.backlightUniforms.uKeyLightDir.value
          .copy(this.keyLight.position)
          .normalize();
        this.materials.backlightUniforms.uKeyLightColor.value.copy(this.keyLight.color);
        this.materials.backlightUniforms.uBackLightDir.value
          .copy(this.rimLight.position)
          .normalize();
        this.materials.backlightUniforms.uBackLightColor.value.copy(this.rimLight.color);
      }

      if (this.post && !this.isSoftwareGl) {
        const u = this.post.finalPass.uniforms;
        u.uExposure.value = THREE.MathUtils.lerp(A.exposure, B.exposure, ease);
        u.uSaturation.value = THREE.MathUtils.lerp(A.saturation, B.saturation, ease);
        u.uContrast.value = THREE.MathUtils.lerp(A.contrast, B.contrast, ease);
        u.uLift.value.set(
          THREE.MathUtils.lerp(A.gradeLift[0], B.gradeLift[0], ease),
          THREE.MathUtils.lerp(A.gradeLift[1], B.gradeLift[1], ease),
          THREE.MathUtils.lerp(A.gradeLift[2], B.gradeLift[2], ease),
        );
        u.uGain.value.set(
          THREE.MathUtils.lerp(A.gradeGain[0], B.gradeGain[0], ease),
          THREE.MathUtils.lerp(A.gradeGain[1], B.gradeGain[1], ease),
          THREE.MathUtils.lerp(A.gradeGain[2], B.gradeGain[2], ease),
        );
      } else {
        this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
          A.exposure,
          B.exposure,
          ease,
        );
      }

      this.refreshShadows();
    }

    // Advance biological simulation time
    if (!this.paused) {
      const effectiveScale = this.reducedMotion ? 0.25 : this.timeScale;
      this.simTime += dt * effectiveScale;
    }

    this.updateBees(this.simTime);

    if (this.effects) {
      _vA.copy(this.keyLight.position).normalize();
      this.effects.update(
        this.simTime,
        this.lightState.currentBeamOpacity,
        _vA,
        this.reducedMotion,
      );
    }

    const camDist = this.camera.position.distanceTo(this.controls.target);
    this.audio.updateTelemetry(
      this.beeActivity,
      this.layersVisible.abelhas && !this.insectFree,
      camDist,
      this.lightState.currentBeamOpacity,
    );

    if (nowMs - this.lastTelemetryTime > 500) {
      this.lastTelemetryTime = nowMs;
      this.callbacks.onTelemetry(this.buildTelemetrySnapshot());
    }
  }

  private updateBees(t: number) {
    if (!this.model || !this.model.groups.abelhas.visible) return;
    const act = this.beeActivity;
    const agents = this.model.beeAgents;
    const bodyInst = this.model.beeBodyInstanced;
    const wlInst = this.model.beeWingLeftInstanced;
    const wrInst = this.model.beeWingRightInstanced;

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const mt = t * (0.12 + act * 1.35) * a.speed + a.phase;
      let wingFlap = 0;
      let pitch = 0;
      let yaw = a.baseRotY;

      if (a.role === 'hover_guard') {
        const r = a.radius * (0.2 + act * 0.8);
        _vA.set(
          a.basePos.x + Math.sin(mt * 1.4) * r,
          a.basePos.y + Math.sin(mt * 2.3) * r * 0.65,
          a.basePos.z + Math.cos(mt * 1.1) * r,
        );
        yaw = a.baseRotY + Math.sin(mt * 0.9) * 0.14;
        pitch = -0.1 + Math.sin(mt * 2.0) * 0.06;
        wingFlap = act > 0.02 ? Math.sin(t * 72 + a.phase) * 0.55 : 0.1;
      } else if (a.role === 'standing_guard') {
        _vA.copy(a.basePos);
        _vA.y += Math.sin(mt * 2.0) * 0.012 * act;
        yaw = a.baseRotY + Math.sin(mt * 1.2) * 0.25 * act;
        wingFlap = 0.08 + Math.sin(mt * 4.5) * 0.05 * act;
      } else if (a.role === 'worker_comb' || a.role === 'worker_pot') {
        const r = a.radius * (0.25 + act * 0.75);
        _vA.set(
          a.orbitCenter.x + Math.cos(mt) * r,
          a.orbitCenter.y + Math.sin(mt * 2.0) * 0.02,
          a.orbitCenter.z + Math.sin(mt) * r,
        );
        yaw = -mt + Math.PI * 0.5;
        wingFlap = 0.06 + Math.sin(mt * 3.0) * 0.04 * act;
      } else {
        // Forager flying in gentle arc near entrance
        const r = a.radius * (0.2 + act * 0.8);
        _vA.set(
          a.orbitCenter.x + Math.cos(mt * 0.9) * r,
          a.orbitCenter.y + Math.sin(mt * 1.6) * r * 0.45,
          a.orbitCenter.z + Math.sin(mt * 0.9) * r,
        );
        yaw = -mt * 0.9;
        pitch = -0.15;
        wingFlap = act > 0.02 ? Math.sin(t * 68 + a.phase) * 0.55 : 0.1;
      }

      _dummy.position.copy(_vA);
      _dummy.rotation.set(pitch, yaw, 0);
      _dummy.scale.setScalar(a.scale);
      _dummy.updateMatrix();
      bodyInst.setMatrixAt(i, _dummy.matrix);

      // Left & right wing attachment relative to bee thorax
      _vB.set(0, 0.085 * a.scale, 0.04 * a.scale).applyEuler(_dummy.rotation).add(_vA);
      _wingDummy.position.copy(_vB);
      _wingDummy.rotation.set(pitch, yaw, wingFlap);
      _wingDummy.scale.setScalar(a.scale);
      _wingDummy.updateMatrix();
      wlInst.setMatrixAt(i, _wingDummy.matrix);

      _wingDummy.rotation.set(pitch, yaw, -wingFlap);
      _wingDummy.updateMatrix();
      wrInst.setMatrixAt(i, _wingDummy.matrix);
    }

    bodyInst.instanceMatrix.needsUpdate = true;
    wlInst.instanceMatrix.needsUpdate = true;
    wrInst.instanceMatrix.needsUpdate = true;
  }

  private trackAdaptiveBudget(frameMs: number, nowMs: number) {
    if (this.isSoftwareGl || this.qualityMode !== 'auto') return;
    this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + frameMs * 0.1;
    if (nowMs - this.lastTelemetryTime < 1200) return;

    if (this.smoothedFrameMs > 24 && this.adaptiveScale > 0.72) {
      this.adaptiveScale = Math.max(0.72, this.adaptiveScale * 0.9);
      this.handleResize();
    } else if (this.smoothedFrameMs < 16 && this.adaptiveScale < 1.0) {
      this.adaptiveScale = Math.min(1.0, this.adaptiveScale * 1.05);
      this.handleResize();
    }
  }

  private computePixelsPerCm(): number {
    if (!this.camera || !this.controls) return 18;
    const dist = this.camera.position.distanceTo(this.controls.target);
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const visibleHeightCm = 2 * Math.tan(vFovRad * 0.5) * dist;
    const h = Math.max(1, this.container.clientHeight);
    return h / Math.max(0.1, visibleHeightCm);
  }

  private buildTelemetrySnapshot(): TelemetrySnapshot {
    return {
      resolvedQuality: this.resolvedQuality,
      gpuName: this.gpuName,
      isSoftwareGl: this.isSoftwareGl,
      triangles: this.model?.stats.triangles ?? 0,
      drawCalls: this.renderer?.info.render.calls ?? 0,
      beeCount: this.model?.stats.beeCount ?? 0,
      pixelsPerCm: this.computePixelsPerCm(),
      loadMs: this.loadDurationMs,
    };
  }

  public dispose() {
    this.disposed = true;
    this.stopLoop();
    this.unbindEvents();
    this.controls?.removeEventListener('start', this.handleControlStart);
    this.controls?.dispose();
    this.audio.dispose();

    this.model?.dispose();
    this.effects?.dispose();
    this.materials?.dispose();
    this.post?.dispose();
    this.envTexture?.dispose();
    this.bgTexture?.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}

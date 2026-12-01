import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  LIGHT_PRESETS,
  LightPresetId,
  QualitySetting,
  QualityTier,
  StructureId,
  VIEW_PRESETS,
  ViewId,
} from '../data/botanicalData';
import { BotanicalAudioEngine } from './audio';
import { createSharedLeafUniforms, SharedLeafUniforms } from './deformShader';
import { buildVarzeaEnvironment, EnvironmentController, getPresetColorSet } from './environment';
import { createPostPipeline, PostPipeline } from './postProcessing';
import { buildVictoriaFlower, VictoriaFlowerController } from './victoriaFlower';
import { buildVictoriaLeaf, LEAF_RADIUS, VictoriaLeafController } from './victoriaLeaf';
import { buildWaterSystem, WaterSystemController } from './waterSystem';

export interface QualityDetectionResult {
  tier: QualityTier;
  isSoftwareGl: boolean;
  gpuString: string;
}

export interface EngineTelemetry {
  drawCalls: number;
  triangles: number;
  frameMs: number;
  resolutionScale: number;
  activeTier: QualityTier;
  detectedTier: QualityTier;
  isSoftwareGl: boolean;
}

export interface EngineCallbacks {
  onLoadingProgress?: (progress: number, label: string) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onStructureSelect?: (id: StructureId | null) => void;
  onHoverStructure?: (id: StructureId | null) => void;
  onTelemetry?: (stats: EngineTelemetry) => void;
}

const PIXEL_BUDGET: Record<QualityTier, number> = {
  alta: 3_600_000,
  media: 1_150_000,
  baixa: 550_000,
};

/**
 * Detects hardware GPU tier without relying on user-agent alone.
 * Software GPU -> baixa; Intel / Mali / Adreno / mobile -> media; discrete/Apple/other -> alta.
 */
export function detectQuality(): QualityDetectionResult {
  let gpuString = 'WebGL2';
  let isSoftwareGl = false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) {
      return { tier: 'baixa', isSoftwareGl: true, gpuString: 'Sem WebGL2' };
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const param = dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpuString = String(gl.getParameter(param) || 'WebGL2');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuString)) {
      isSoftwareGl = true;
      return { tier: 'baixa', isSoftwareGl: true, gpuString };
    }
    const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile || /Intel|Mali|Adreno|PowerVR|Apple GPU/i.test(gpuString) && isMobile) {
      return { tier: 'media', isSoftwareGl: false, gpuString };
    }
    if (/Intel|Mali|Adreno/i.test(gpuString)) {
      return { tier: 'media', isSoftwareGl: false, gpuString };
    }
    return { tier: 'alta', isSoftwareGl: false, gpuString };
  } catch {
    return { tier: 'baixa', isSoftwareGl: true, gpuString: 'Fallback' };
  }
}

function nextFrameNonBlocking(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(done, 48);
    requestAnimationFrame(() => {
      window.clearTimeout(timer);
      done();
    });
  });
}

export class WaterLilyEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio: BotanicalAudioEngine;

  private detection: QualityDetectionResult;
  private qualitySetting: QualitySetting = 'auto';
  private activeTier: QualityTier;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private pipeline!: PostPipeline;

  private sharedUniforms: SharedLeafUniforms;
  private leaf!: VictoriaLeafController;
  private flower!: VictoriaFlowerController;
  private water!: WaterSystemController;
  private env!: EnvironmentController;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private envTexture: THREE.Texture | null = null;
  private selectionRing!: THREE.Mesh;

  // State & transitions
  private disposed = false;
  private paused = false;
  private hidden = false;
  private offscreen = false;
  private reducedMotion = false;
  private contextLost = false;
  private frameId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private shadowDirty = true;

  // Adaptive resolution state
  private adaptiveScale = 1.0;
  private frameAvgMs = 16.0;
  private lastAdaptCheck = 0;
  private lastTelemetryEmit = 0;
  private currentPixelW = 1280;
  private currentPixelH = 720;

  // Camera transition
  private camGoalPos = new THREE.Vector3(2.05, 1.38, 2.35);
  private camGoalTarget = new THREE.Vector3(-0.14, 0.03, 0.12);
  private camGoalFov = 38;
  private camTransitioning = false;
  private currentViewId: ViewId = 'lagoa';

  // Light preset transition
  private lightCurrentId: LightPresetId = 'estudio';
  private lightFrom = getPresetColorSet(LIGHT_PRESETS.estudio);
  private lightTo = getPresetColorSet(LIGHT_PRESETS.estudio);
  private lightFromNums = { ...LIGHT_PRESETS.estudio };
  private lightToNums = { ...LIGHT_PRESETS.estudio };
  private lightProgress = 1.0;
  private pendingPmremRefresh = false;

  // Interaction & raycasting
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private pointerNdc = new THREE.Vector2();
  private lastMoveRayTs = 0;
  private rippleCursor = 0;
  private isolatedStructure: StructureId | null = null;

  // Scratch vectors (zero GC per frame)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _c1 = new THREE.Color();
  private readonly _c2 = new THREE.Color();
  private readonly _c3 = new THREE.Color();
  private readonly _c4 = new THREE.Color();
  private readonly _c5 = new THREE.Color();

  private intersectionObserver: IntersectionObserver | null = null;

  constructor(
    container: HTMLElement,
    audio: BotanicalAudioEngine,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;
    this.detection = detectQuality();
    this.activeTier = this.detection.tier;
    this.sharedUniforms = createSharedLeafUniforms();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  public getDetectedQuality(): QualityDetectionResult {
    return this.detection;
  }

  public getActiveTier(): QualityTier {
    return this.activeTier;
  }

  public getQualitySetting(): QualitySetting {
    return this.qualitySetting;
  }

  public async init(): Promise<void> {
    try {
      this.callbacks.onLoadingProgress?.(0.12, 'Preparando espelho d’água da várzea…');
      await nextFrameNonBlocking();
      if (this.disposed) return;

      this.setupRendererAndScene();
      this.callbacks.onLoadingProgress?.(0.32, 'Semeando cutícula cerosa e texturas PBR…');
      await nextFrameNonBlocking();
      if (this.disposed) return;

      this.buildSceneObjects();
      this.callbacks.onLoadingProgress?.(0.68, 'Tecendo nervuras abaxiais e espinhos defensivos…');
      await nextFrameNonBlocking();
      if (this.disposed) return;

      this.setupLightingAndPost();
      this.callbacks.onLoadingProgress?.(0.88, 'Compilando shaders e luz natural…');
      await nextFrameNonBlocking();
      if (this.disposed) return;

      if (!this.detection.isSoftwareGl && typeof this.renderer.compileAsync === 'function') {
        await this.renderer.compileAsync(this.scene, this.camera);
      } else if (!this.detection.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
      if (this.disposed) return;

      this.bindEvents();
      this.applyView('lagoa', true);
      this.refreshShadows();
      this.callbacks.onLoadingProgress?.(1.0, 'Pronto');
      this.callbacks.onReady?.();

      this.lastTs = performance.now();
      this.scheduleNextTick();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao inicializar WebGL.';
      this.callbacks.onError?.(msg);
    }
  }

  private setupRendererAndScene(): void {
    const rect = this.container.getBoundingClientRect();
    const cssW = Math.max(320, rect.width || window.innerWidth);
    const cssH = Math.max(240, rect.height || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // MSAA handled via EffectComposer HalfFloat target
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // ACES + sRGB done in single FinalGradePass
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#24312b', 0.045);

    this.camera = new THREE.PerspectiveCamera(38, cssW / cssH, 0.04, 80);
    this.camera.position.set(2.05, 1.38, 2.35);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.detection.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.55;
    this.controls.minDistance = 0.36;
    this.controls.maxDistance = 6.2;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI - 0.14;
    this.controls.target.set(-0.14, 0.03, 0.12);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.camTransitioning = false;
    });
  }

  private buildSceneObjects(): void {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.env = buildVarzeaEnvironment(this.activeTier);
    this.scene.add(this.env.group);

    this.water = buildWaterSystem(this.activeTier, maxAniso, this.sharedUniforms);
    this.scene.add(this.water.group);

    this.leaf = buildVictoriaLeaf(this.activeTier, maxAniso, this.sharedUniforms);
    this.scene.add(this.leaf.group);

    this.flower = buildVictoriaFlower(this.activeTier, maxAniso);
    this.scene.add(this.flower.group);

    // Subtle selection highlight ring (non-pulsing, crisp botanical gold)
    const ringGeo = new THREE.RingGeometry(0.055, 0.066, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#e5bc73',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.visible = false;
    this.selectionRing.userData.noAO = true;
    this.scene.add(this.selectionRing);
  }

  private setupLightingAndPost(): void {
    const preset = LIGHT_PRESETS[this.lightCurrentId];

    // Primary directional sun light (warm, strong contrast vs ambient fill)
    this.keyLight = new THREE.DirectionalLight(preset.sunColor, preset.sunIntensity);
    this.keyLight.position.set(...preset.sunDirection);
    this.keyLight.castShadow = true;
    const shadowSize = this.activeTier === 'alta' ? 2048 : this.activeTier === 'media' ? 1024 : 512;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.camera.left = -2.2;
    this.keyLight.shadow.camera.right = 2.2;
    this.keyLight.shadow.camera.top = 2.2;
    this.keyLight.shadow.camera.bottom = -2.2;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.018;
    this.keyLight.shadow.radius = 2.5;
    this.scene.add(this.keyLight);

    // Cool/aquatic Hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(
      preset.hemiSky,
      preset.hemiGround,
      preset.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    // Rim backlight (no extra shadow map cost)
    this.rimLight = new THREE.DirectionalLight(preset.rimColor, preset.rimIntensity);
    this.rimLight.position.set(-2.8, 1.8, -3.1);
    this.scene.add(this.rimLight);

    this.applyPresetImmediately(this.lightCurrentId);
    this.regenerateEnvironmentMap();

    const { w, h } = this.computeTargetDimensions();
    this.currentPixelW = w;
    this.currentPixelH = h;
    this.pipeline = createPostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      w,
      h,
      this.activeTier
    );
    this.syncFinalPassUniforms();
  }

  private applyPresetImmediately(id: LightPresetId): void {
    const p = LIGHT_PRESETS[id];
    const colors = getPresetColorSet(p);
    this.keyLight.position.copy(colors.sunDir).multiplyScalar(6.0);
    this.keyLight.color.copy(colors.sunColor);
    this.keyLight.intensity = p.sunIntensity;
    this.hemiLight.color.copy(colors.hemiSky);
    this.hemiLight.groundColor.copy(colors.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.rimLight.color.copy(colors.rimColor);
    this.rimLight.intensity = p.rimIntensity;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(colors.fogColor);
      this.scene.fog.density = p.fogDensity;
    }

    this.env.applyLighting(colors.skyTop, colors.skyHorizon, colors.skyGlow, colors.sunDir);
    this.water.setLighting(
      colors.sunDir,
      colors.sunColor,
      colors.skyHorizon,
      colors.skyTop,
      colors.waterTint
    );
  }

  private syncFinalPassUniforms(): void {
    if (!this.pipeline) return;
    const u = this.pipeline.finalPass.uniforms;
    const a = this.lightFromNums;
    const b = this.lightToNums;
    const t = this.lightProgress;
    const s = t * t * (3 - 2 * t);

    u.uExposure.value = THREE.MathUtils.lerp(a.exposure, b.exposure, s);
    u.uContrast.value = THREE.MathUtils.lerp(a.gradeContrast, b.gradeContrast, s);
    u.uSaturation.value = THREE.MathUtils.lerp(a.gradeSaturation, b.gradeSaturation, s);
    u.uLift.value.set(
      THREE.MathUtils.lerp(a.gradeLift[0], b.gradeLift[0], s),
      THREE.MathUtils.lerp(a.gradeLift[1], b.gradeLift[1], s),
      THREE.MathUtils.lerp(a.gradeLift[2], b.gradeLift[2], s)
    );
    u.uGain.value.set(
      THREE.MathUtils.lerp(a.gradeGain[0], b.gradeGain[0], s),
      THREE.MathUtils.lerp(a.gradeGain[1], b.gradeGain[1], s),
      THREE.MathUtils.lerp(a.gradeGain[2], b.gradeGain[2], s)
    );
  }

  private regenerateEnvironmentMap(): void {
    const newEnv = this.env.generatePmrem(this.renderer);
    if (this.envTexture) {
      this.envTexture.dispose();
    }
    this.envTexture = newEnv;
    this.scene.environment = newEnv;
  }

  private computeTargetDimensions(): { cssW: number; cssH: number; w: number; h: number } {
    const rect = this.container.getBoundingClientRect();
    const cssW = Math.max(320, rect.width || window.innerWidth);
    const cssH = Math.max(240, rect.height || window.innerHeight);

    const maxDpr = this.detection.isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 2);
    const budget = PIXEL_BUDGET[this.activeTier];
    const desiredPixels = cssW * cssH * maxDpr * maxDpr * this.adaptiveScale * this.adaptiveScale;
    const ratioScale = desiredPixels > budget ? Math.sqrt(budget / (cssW * cssH)) : maxDpr * this.adaptiveScale;

    const effRatio = Math.max(0.55, Math.min(maxDpr, ratioScale));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(cssW, cssH, false);

    return {
      cssW,
      cssH,
      w: Math.max(320, Math.round(cssW * effRatio)),
      h: Math.max(240, Math.round(cssH * effRatio)),
    };
  }

  private handleResize = (): void => {
    if (this.disposed || !this.renderer || !this.pipeline) return;
    const { cssW, cssH, w, h } = this.computeTargetDimensions();
    this.camera.aspect = cssW / cssH;
    this.camera.updateProjectionMatrix();
    this.currentPixelW = w;
    this.currentPixelH = h;
    this.pipeline.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', this.onWebglContextLost);
    canvas.addEventListener('webglcontextrestored', this.onWebglContextRestored);

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          this.offscreen = entries.some((e) => !e.isIntersecting);
          if (!this.offscreen && !this.hidden && !this.disposed) {
            this.lastTs = performance.now();
          }
        },
        { threshold: 0.05 }
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private onVisibilityChange = (): void => {
    this.hidden = document.hidden;
    if (!this.hidden && !this.disposed) {
      this.lastTs = performance.now();
    }
  };

  private onWebglContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost?.();
  };

  private onWebglContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onContextRestored?.();
  };

  private updateNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getStructureFromHit(obj: THREE.Object3D | null): StructureId | null {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (curr.userData?.structureId) {
        return curr.userData.structureId as StructureId;
      }
      curr = curr.parent;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastMoveRayTs < 60) return;
    this.lastMoveRayTs = now;

    this.updateNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const targets = [
      ...this.leaf.interactables.map((i) => i.object),
      ...this.flower.interactables.map((i) => i.object),
    ];
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      const id = this.getStructureFromHit(hits[0].object);
      this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      this.callbacks.onHoverStructure?.(id);
    } else {
      const waterHits = this.raycaster.intersectObject(this.water.hitPlane, false);
      this.renderer.domElement.style.cursor = waterHits.length > 0 ? 'crosshair' : 'grab';
      this.callbacks.onHoverStructure?.(null);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // Dragged to orbit/pan, not a tap/click

    this.updateNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const targets = [
      ...this.leaf.interactables.map((i) => i.object),
      ...this.flower.interactables.map((i) => i.object),
    ];
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      const id = this.getStructureFromHit(hits[0].object);
      if (id) {
        this.audio.playBotanicalSelect();
        this.callbacks.onStructureSelect?.(id);
        return;
      }
    }

    // Otherwise check water plane click -> spawn ripple!
    const waterHits = this.raycaster.intersectObject(this.water.hitPlane, false);
    if (waterHits.length > 0) {
      const pt = waterHits[0].point;
      // Only ripple outside the dry center of the leaf
      if (Math.hypot(pt.x, pt.z) > LEAF_RADIUS * 0.94) {
        this.spawnWaterRipple(pt.x, pt.z, 1.0);
        this.audio.playWaterRipple(0.85);
      }
    }
  };

  public spawnWaterRipple(x: number, z: number, amplitude = 1.0): void {
    this.sharedUniforms.uRipples.value[this.rippleCursor].set(x, z, this.elapsed, amplitude);
    this.rippleCursor = (this.rippleCursor + 1) % 6;
  }

  public refreshShadows(): void {
    this.shadowDirty = true;
  }

  public applyView(viewId: ViewId, immediate = false): void {
    const preset = VIEW_PRESETS.find((v) => v.id === viewId) ?? VIEW_PRESETS[0];
    this.currentViewId = viewId;
    this.camGoalPos.set(...preset.position);
    this.camGoalTarget.set(...preset.target);
    this.camGoalFov = preset.fov;

    if (immediate || this.reducedMotion || this.detection.isSoftwareGl) {
      this.camera.position.copy(this.camGoalPos);
      this.controls.target.copy(this.camGoalTarget);
      this.camera.fov = this.camGoalFov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.camTransitioning = false;
    } else {
      this.camTransitioning = true;
    }

    // Reveal micro-detail in Macro view
    this.sharedUniforms.uMacroDetail.value = viewId === 'macro' ? 1.0 : 0.0;
  }

  public focusCoordinates(pos: [number, number, number], target: [number, number, number]): void {
    this.camGoalPos.set(...pos);
    this.camGoalTarget.set(...target);
    this.camGoalFov = 36;
    if (this.reducedMotion || this.detection.isSoftwareGl) {
      this.camera.position.copy(this.camGoalPos);
      this.controls.target.copy(this.camGoalTarget);
      this.camera.fov = this.camGoalFov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
    } else {
      this.camTransitioning = true;
    }
  }

  public setLightPreset(presetId: LightPresetId): void {
    if (presetId === this.lightCurrentId && this.lightProgress >= 1.0) return;
    this.lightCurrentId = presetId;

    // Capture current interpolated state as starting point
    const currColors = {
      sunDir: this.keyLight.position.clone().normalize(),
      sunColor: this.keyLight.color.clone(),
      hemiSky: this.hemiLight.color.clone(),
      hemiGround: this.hemiLight.groundColor.clone(),
      rimColor: this.rimLight.color.clone(),
      skyTop: new THREE.Color(this.lightToNums.skyTop),
      skyHorizon: new THREE.Color(this.lightToNums.skyHorizon),
      skyGlow: new THREE.Color(this.lightToNums.skyGlow),
      fogColor:
        this.scene.fog instanceof THREE.FogExp2
          ? this.scene.fog.color.clone()
          : new THREE.Color('#24312b'),
      waterTint: new THREE.Color(this.lightToNums.waterSurfaceTint),
    };
    this.lightFrom = currColors;
    this.lightFromNums = {
      ...this.lightToNums,
      sunIntensity: this.keyLight.intensity,
      hemiIntensity: this.hemiLight.intensity,
      rimIntensity: this.rimLight.intensity,
      fogDensity:
        this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog.density : 0.045,
      exposure: this.pipeline.finalPass.uniforms.uExposure.value,
      gradeContrast: this.pipeline.finalPass.uniforms.uContrast.value,
      gradeSaturation: this.pipeline.finalPass.uniforms.uSaturation.value,
    };

    const targetPreset = LIGHT_PRESETS[presetId];
    this.lightTo = getPresetColorSet(targetPreset);
    this.lightToNums = { ...targetPreset };
    this.lightProgress = this.reducedMotion ? 1.0 : 0.0;
    this.pendingPmremRefresh = true;
    this.refreshShadows();
  }

  public setFlowerCycleT(t: number): void {
    this.flower.setCycleT(t);
    this.refreshShadows();
  }

  public setLoadActive(active: boolean): void {
    this.leaf.setLoadActive(active);
    this.refreshShadows();
  }

  public setIsolatedStructure(id: StructureId | null, focusCoords?: [number, number, number]): void {
    this.isolatedStructure = id;
    this.leaf.setStructureDimming(id);
    this.flower.setStructureDimming(id);

    if (id && focusCoords) {
      this.selectionRing.position.set(focusCoords[0], focusCoords[1] + 0.008, focusCoords[2]);
      this.selectionRing.visible = true;
    } else {
      this.selectionRing.visible = false;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setQualitySetting(setting: QualitySetting): void {
    this.qualitySetting = setting;
    const nextTier = setting === 'auto' ? this.detection.tier : setting;
    if (nextTier !== this.activeTier) {
      this.rebuildForQuality(nextTier);
    }
  }

  private rebuildForQuality(tier: QualityTier): void {
    this.activeTier = tier;
    this.adaptiveScale = 1.0;

    // Dispose old scene objects & composer cleanly before rebuilding
    this.leaf.dispose();
    this.flower.dispose();
    this.water.dispose();
    this.env.dispose();
    this.pipeline.dispose();

    this.scene.remove(this.leaf.group);
    this.scene.remove(this.flower.group);
    this.scene.remove(this.water.group);
    this.scene.remove(this.env.group);

    this.buildSceneObjects();
    // Keep selection ring on top
    this.scene.remove(this.selectionRing);
    this.scene.add(this.selectionRing);

    const shadowSize = tier === 'alta' ? 2048 : tier === 'media' ? 1024 : 512;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.map?.dispose();
    this.keyLight.shadow.map = null;

    this.applyPresetImmediately(this.lightCurrentId);
    this.regenerateEnvironmentMap();

    const { w, h } = this.computeTargetDimensions();
    this.currentPixelW = w;
    this.currentPixelH = h;
    this.pipeline = createPostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      w,
      h,
      this.activeTier
    );
    this.syncFinalPassUniforms();
    this.leaf.setStructureDimming(this.isolatedStructure);
    this.flower.setStructureDimming(this.isolatedStructure);
    this.refreshShadows();
  }

  public nudgeCamera(dAzimuth: number, dPolar: number, dZoom: number): void {
    this.camTransitioning = false;
    const offset = this._v1.subVectors(this.camera.position, this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dAzimuth;
    sph.phi = THREE.MathUtils.clamp(sph.phi + dPolar, 0.1, Math.PI - 0.16);
    sph.radius = THREE.MathUtils.clamp(sph.radius * dZoom, 0.38, 5.8);
    offset.setFromSpherical(sph);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  private enforceCameraBounds(): void {
    // Keep camera above silt floor
    if (this.camera.position.y < -1.36) {
      this.camera.position.y = -1.36;
    }
    // Keep camera out of water surface exact plane glitch unless in linha_agua
    if (this.currentViewId !== 'linha_agua' && Math.abs(this.camera.position.y) < 0.025) {
      this.camera.position.y = this.camera.position.y >= 0 ? 0.025 : -0.025;
    }
    // Prevent entering the leaf interior core
    const rHoriz = Math.hypot(this.camera.position.x, this.camera.position.z);
    if (rHoriz < 0.78 && this.camera.position.y > -0.04 && this.camera.position.y < 0.14) {
      this.camera.position.y = 0.14;
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.detection.isSoftwareGl) {
      this.afterDraw(() => {
        this.frameId = requestAnimationFrame(this.tick);
      });
    } else {
      this.frameId = requestAnimationFrame(this.tick);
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
      if (this.disposed) {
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

  private tick = (now: number): void => {
    if (this.disposed) return;
    if (this.hidden || this.offscreen || this.contextLost) {
      this.lastTs = now;
      this.frameId = window.setTimeout(() => {
        if (!this.disposed) this.frameId = requestAnimationFrame(this.tick);
      }, 150);
      return;
    }

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    const animDt = this.paused ? 0 : this.reducedMotion ? rawDt * 0.2 : rawDt;
    this.elapsed += animDt;
    this.sharedUniforms.uTime.value = this.elapsed;

    // 1. Camera transition damping
    if (this.camTransitioning) {
      const k = 5.2;
      const alpha = 1 - Math.exp(-k * rawDt);
      this.camera.position.lerp(this.camGoalPos, alpha);
      this.controls.target.lerp(this.camGoalTarget, alpha);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.camGoalFov, alpha);
      this.camera.updateProjectionMatrix();

      if (
        this.camera.position.distanceToSquared(this.camGoalPos) < 0.00015 &&
        this.controls.target.distanceToSquared(this.camGoalTarget) < 0.00015
      ) {
        this.camera.position.copy(this.camGoalPos);
        this.controls.target.copy(this.camGoalTarget);
        this.camera.fov = this.camGoalFov;
        this.camera.updateProjectionMatrix();
        this.camTransitioning = false;
      }
    }

    this.controls.update();
    this.enforceCameraBounds();

    // 2. Smooth 3.5s lighting transition
    if (this.lightProgress < 1.0) {
      this.lightProgress = Math.min(1.0, this.lightProgress + rawDt / 3.5);
      const s = this.lightProgress * this.lightProgress * (3 - 2 * this.lightProgress);

      this._v1.copy(this.lightFrom.sunDir).lerp(this.lightTo.sunDir, s).normalize();
      this.keyLight.position.copy(this._v1).multiplyScalar(6.0);
      this.keyLight.color.copy(this.lightFrom.sunColor).lerp(this.lightTo.sunColor, s);
      this.keyLight.intensity = THREE.MathUtils.lerp(
        this.lightFromNums.sunIntensity,
        this.lightToNums.sunIntensity,
        s
      );

      this.hemiLight.color.copy(this.lightFrom.hemiSky).lerp(this.lightTo.hemiSky, s);
      this.hemiLight.groundColor.copy(this.lightFrom.hemiGround).lerp(this.lightTo.hemiGround, s);
      this.hemiLight.intensity = THREE.MathUtils.lerp(
        this.lightFromNums.hemiIntensity,
        this.lightToNums.hemiIntensity,
        s
      );

      this.rimLight.color.copy(this.lightFrom.rimColor).lerp(this.lightTo.rimColor, s);
      this.rimLight.intensity = THREE.MathUtils.lerp(
        this.lightFromNums.rimIntensity,
        this.lightToNums.rimIntensity,
        s
      );

      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.lightFrom.fogColor).lerp(this.lightTo.fogColor, s);
        this.scene.fog.density = THREE.MathUtils.lerp(
          this.lightFromNums.fogDensity,
          this.lightToNums.fogDensity,
          s
        );
      }

      this._c1.copy(this.lightFrom.skyTop).lerp(this.lightTo.skyTop, s);
      this._c2.copy(this.lightFrom.skyHorizon).lerp(this.lightTo.skyHorizon, s);
      this._c3.copy(this.lightFrom.skyGlow).lerp(this.lightTo.skyGlow, s);
      this._c4.copy(this.lightFrom.sunColor).lerp(this.lightTo.sunColor, s);
      this._c5.copy(this.lightFrom.waterTint).lerp(this.lightTo.waterTint, s);

      this.env.applyLighting(this._c1, this._c2, this._c3, this._v1);
      this.water.setLighting(this._v1, this._c4, this._c2, this._c1, this._c5);
      this.syncFinalPassUniforms();
      this.shadowDirty = true;

      if (this.lightProgress >= 1.0 && this.pendingPmremRefresh) {
        this.pendingPmremRefresh = false;
        this.regenerateEnvironmentMap();
      }
    }

    // 3. Update animated components
    this.leaf.update(rawDt, this.elapsed);
    this.flower.update(rawDt, this.elapsed);
    this.water.update(this.elapsed);
    this.env.update(this.elapsed, this.reducedMotion || this.paused);
    this.pipeline.finalPass.uniforms.uTime.value = this.elapsed;

    // 4. Shadows on demand
    if (this.shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }

    // 5. Planar reflection pass + EffectComposer render
    const t0 = performance.now();
    this.water.updateReflection(this.renderer, this.scene, this.camera);
    this.pipeline.composer.render();
    const dtRender = performance.now() - t0;

    // 6. Adaptive resolution hysteresis & telemetry
    this.frameAvgMs = this.frameAvgMs * 0.9 + dtRender * 0.1;
    if (
      !this.detection.isSoftwareGl &&
      this.qualitySetting === 'auto' &&
      now - this.lastAdaptCheck > 1500
    ) {
      this.lastAdaptCheck = now;
      let changed = false;
      if (this.frameAvgMs > 24 && this.adaptiveScale > 0.68) {
        this.adaptiveScale = Math.max(0.68, this.adaptiveScale * 0.9);
        changed = true;
      } else if (this.frameAvgMs < 17 && this.adaptiveScale < 1.0) {
        this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.04);
        changed = true;
      }
      if (changed) {
        const { w, h } = this.computeTargetDimensions();
        this.currentPixelW = w;
        this.currentPixelH = h;
        this.pipeline.setSize(w, h);
      }
    }

    if (now - this.lastTelemetryEmit > 500) {
      this.lastTelemetryEmit = now;
      this.callbacks.onTelemetry?.({
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        frameMs: Number(this.frameAvgMs.toFixed(1)),
        resolutionScale: Number(this.adaptiveScale.toFixed(2)),
        activeTier: this.activeTier,
        detectedTier: this.detection.tier,
        isSoftwareGl: this.detection.isSoftwareGl,
      });
    }

    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.intersectionObserver?.disconnect();

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      canvas.removeEventListener('webglcontextlost', this.onWebglContextLost);
      canvas.removeEventListener('webglcontextrestored', this.onWebglContextRestored);
      canvas.remove();
    }

    this.controls?.dispose();
    this.leaf?.dispose();
    this.flower?.dispose();
    this.water?.dispose();
    this.env?.dispose();
    this.pipeline?.dispose();
    this.selectionRing?.geometry.dispose();
    (this.selectionRing?.material as THREE.Material | undefined)?.dispose();
    this.envTexture?.dispose();
    this.renderer?.dispose();
  }
}

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CozyAudioEngine } from './audio';
import { CloudBody, CloudManager } from './clouds';
import { AtmosphericEffectsRig, createAtmosphericEffects } from './effects';
import { createSanctuaryPlatforms, SanctuaryEnvironmentRig } from './model';
import { createContactShadowTexture, createVaporSpriteTexture } from './pbr';
import { createPostPipeline, PostPipelineRig } from './postprocessing';
import { createSkyAndAtmosphere, SkyAndAtmosphereRig } from './sky';
import {
  CameraViewId,
  CloudShapeId,
  CloudTool,
  EngineCallbacks,
  QualitySetting,
  QualityTier,
  SensorySettings,
  WeatherPresetId,
} from './types';

function detectHardwareQuality(): { isSoftwareGl: boolean; tier: QualityTier } {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  if (!gl) return { isSoftwareGl: true, tier: 'leve' };

  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  if (isSoftwareGl) {
    return { isSoftwareGl: true, tier: 'leve' };
  }

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isIntegratedOrMobileGpu = /Intel|Mali|Adreno|Apple GPU|PowerVR/i.test(gpu);

  if (isMobile || isIntegratedOrMobileGpu) {
    return { isSoftwareGl: false, tier: 'equilibrada' };
  }
  return { isSoftwareGl: false, tier: 'cinema' };
}

const CAMERA_PRESET_POSES: Record<
  CameraViewId,
  { pos: THREE.Vector3; target: THREE.Vector3 }
> = {
  geral: {
    pos: new THREE.Vector3(0.4, 5.1, 12.6),
    target: new THREE.Vector3(0, 1.55, -0.3),
  },
  plataforma: {
    pos: new THREE.Vector3(-4.2, 3.2, 6.9),
    target: new THREE.Vector3(0.2, 1.5, 0.2),
  },
  rente: {
    pos: new THREE.Vector3(4.8, 2.05, 5.4),
    target: new THREE.Vector3(-0.3, 1.65, 0.1),
  },
  alto: {
    pos: new THREE.Vector3(0.0, 11.4, 8.2),
    target: new THREE.Vector3(0, 1.2, -0.5),
  },
};

const PIXEL_BUDGETS: Record<QualityTier, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

function nextFrameSafe(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(done);
    window.setTimeout(done, 80); // Never hangs in hidden tabs
  });
}

export class CloudSanctuaryApp {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly detectedTier: QualityTier;

  private activeTier: QualityTier;
  private qualitySetting: QualitySetting = 'auto';

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private post!: PostPipelineRig;
  private sky!: SkyAndAtmosphereRig;
  private sanctuary!: SanctuaryEnvironmentRig;
  private clouds!: CloudManager;
  private effects!: AtmosphericEffectsRig;
  public readonly audio = new CozyAudioEngine();

  private contactShadowTex!: THREE.CanvasTexture;
  private vaporTex!: THREE.CanvasTexture;

  private activeTool: CloudTool = 'juntar';
  private settings: SensorySettings;

  // Dynamic resolution scaler
  private adaptiveScale = 1.0;
  private avgFrameMs = 16.6;
  private lastResAdjust = 0;

  // Render loop & pause state
  private frameId = 0;
  private disposed = false;
  private isTabHidden = false;
  private isOffscreen = false;
  private contextLost = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private shadowNeedsUpdate = true;

  // Camera smooth flight & Cloud-top POV
  private camFlightPos: THREE.Vector3 | null = null;
  private camFlightTarget: THREE.Vector3 | null = null;
  private cloudPovTargetId: string | null = null;
  private savedPrePovPos = new THREE.Vector3();
  private savedPrePovTarget = new THREE.Vector3();

  // Pointer interaction state machine
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private lastHoverRaycastMs = 0;

  private pointerDown = false;
  private pointerId = -1;
  private downScreenX = 0;
  private downScreenY = 0;
  private didDrag = false;
  private gestureCloud: CloudBody | null = null;
  private gesturePlane = new THREE.Plane();
  private dragOffset = new THREE.Vector3();
  private stretchLocalAnchor = new THREE.Vector3();
  private stretchLastWorld = new THREE.Vector3();
  private sliceStartWorld: THREE.Vector3 | null = null;
  private sliceEndWorld: THREE.Vector3 | null = null;
  private gestureSnapshotTaken = false;

  // Scratch math helpers (zero per-frame GC)
  private readonly _rayHit = new THREE.Vector3();
  private readonly _camDir = new THREE.Vector3();
  private readonly _worldDelta = new THREE.Vector3();
  private readonly _localDelta = new THREE.Vector3();
  private readonly _invMat = new THREE.Matrix4();
  private readonly _shadowTint = new THREE.Color();
  private readonly _rimColor = new THREE.Color();

  private intersectionObserver: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: SensorySettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    const hw = detectHardwareQuality();
    this.isSoftwareGl = hw.isSoftwareGl;
    this.detectedTier = hw.tier;
    this.qualitySetting = initialSettings.quality;
    this.activeTier =
      initialSettings.quality === 'auto' ? this.detectedTier : initialSettings.quality;

    this.callbacks.onDetectedQuality(this.detectedTier);
    this.initAsync();
  }

  private async initAsync(): Promise<void> {
    this.callbacks.onLoadProgress(12, 'Preparando o céu acima das nuvens…');
    await nextFrameSafe();
    if (this.disposed) return;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    // WebGLRenderer without native antialias (MSAA handled by HalfFloat EffectComposer)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 220);
    this.camera.position.copy(CAMERA_PRESET_POSES.geral.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESET_POSES.geral.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 24.0;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.485; // Never clip below the cloud platforms
    this.controls.panSpeed = 0.7;
    this.controls.rotateSpeed = 0.75;
    this.controls.addEventListener('start', () => {
      // Cancel any scripted camera flight immediately when user orbits manually
      this.camFlightPos = null;
      this.camFlightTarget = null;
    });

    this.raycaster.layers.set(1);

    this.callbacks.onLoadProgress(32, 'Tecendo almofadas e lanternas do céu…');
    await nextFrameSafe();
    if (this.disposed) return;

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.contactShadowTex = createContactShadowTexture(128);
    this.vaporTex = createVaporSpriteTexture(128);

    this.sky = createSkyAndAtmosphere(this.scene, this.isSoftwareGl);
    this.sky.setPreset('manha', true);
    this.sky.rebuildEnvironmentMap(this.renderer, this.scene);

    this.sanctuary = createSanctuaryPlatforms(maxAniso, this.contactShadowTex);
    this.scene.add(this.sanctuary.root);

    this.callbacks.onLoadProgress(62, 'Reunindo nuvens macias para modelar…');
    await nextFrameSafe();
    if (this.disposed) return;

    this.effects = createAtmosphericEffects(this.scene, this.vaporTex);
    this.effects.setDensity(this.settings.particles);

    this.clouds = new CloudManager(this.scene, this.contactShadowTex, this.vaporTex);
    this.clouds.spawnInitialClouds();
    this.emitCloudCallbacks();

    this.post = createPostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      this.activeTier,
      this.isSoftwareGl
    );
    this.applyResolution();

    this.callbacks.onLoadProgress(88, 'Acendendo a luz suave da manhã…');
    await nextFrameSafe();
    if (this.disposed) return;

    // Pre-compile shaders before the first rendered frame (skip on software WebGL)
    if (!this.isSoftwareGl) {
      try {
        if (typeof this.renderer.compileAsync === 'function') {
          await this.renderer.compileAsync(this.scene, this.camera);
        } else {
          this.renderer.compile(this.scene, this.camera);
        }
      } catch {
        // Fallback silently if compileAsync unavailable
      }
    }
    if (this.disposed) return;

    this.applyAudioSettings();
    this.bindEvents();
    this.refreshShadows();

    this.callbacks.onLoadProgress(100, 'Tudo pronto para brincar nas nuvens.');
    this.callbacks.onReady();
    this.callbacks.onStatus('Toque ou arraste uma nuvem para juntar, esticar, modelar ou separar.', false);

    this.clock.start();
    this.scheduleNextFrame();
  }

  private applyResolution(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);

    const budget = PIXEL_BUDGETS[this.activeTier];
    const maxBudgetDpr = Math.sqrt(budget / Math.max(1, w * h));
    const nativeCap = this.isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 2.0);
    const dpr = Math.max(0.55, Math.min(nativeCap, maxBudgetDpr * this.adaptiveScale));

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.post.setSize(w, h, dpr);
  }

  public refreshShadows(): void {
    this.shadowNeedsUpdate = true;
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);

    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => {
      if (!this.disposed) this.applyResolution();
    });
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.isOffscreen = entries.length > 0 && !entries[0].isIntersecting;
        if (!this.isOffscreen && !this.isTabHidden && !this.disposed && !this.frameId) {
          this.clock.getDelta();
          this.scheduleNextFrame();
        }
      },
      { threshold: 0.02 }
    );
    this.intersectionObserver.observe(this.container);
  }

  private onVisibilityChange = (): void => {
    this.isTabHidden = document.hidden;
    if (!this.isTabHidden && !this.isOffscreen && !this.disposed && !this.frameId) {
      this.clock.getDelta();
      this.scheduleNextFrame();
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost();
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.sky.rebuildEnvironmentMap(this.renderer, this.scene);
    this.refreshShadows();
    if (!this.frameId && !this.disposed) {
      this.scheduleNextFrame();
    }
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastClouds(): THREE.Intersection | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.clouds.getInteractableMeshes(), false);
    return hits.length > 0 ? hits[0] : null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.audio.unlock();

    // If contemplative mode or cloud POV is active, let OrbitControls handle looking around
    if (this.settings.contemplative || this.cloudPovTargetId) return;

    this.updatePointerNdc(e);
    const hit = this.raycastClouds();

    this.pointerDown = true;
    this.pointerId = e.pointerId;
    this.downScreenX = e.clientX;
    this.downScreenY = e.clientY;
    this.didDrag = false;
    this.gestureSnapshotTaken = false;

    if (hit) {
      const cloud = this.clouds.getCloudByMesh(hit.object);
      if (cloud) {
        this.gestureCloud = cloud;
        this.clouds.selectedId = cloud.id;
        this.callbacks.onSelectionChange(this.clouds.getSelectedSummary());

        // Disable orbit while actively manipulating a cloud
        this.controls.enabled = false;
        this.renderer.domElement.setPointerCapture?.(e.pointerId);

        this.camera.getWorldDirection(this._camDir);

        if (this.activeTool === 'juntar') {
          // Camera-facing horizontal-tilted glide plane through hit point
          this.gesturePlane.setFromNormalAndCoplanarPoint(
            this._camDir.clone().negate(),
            hit.point
          );
          this.dragOffset.subVectors(cloud.targetPosition, hit.point);
        } else if (this.activeTool === 'esticar') {
          this.gesturePlane.setFromNormalAndCoplanarPoint(
            this._camDir.clone().negate(),
            hit.point
          );
          cloud.group.updateMatrixWorld(true);
          this._invMat.copy(cloud.group.matrixWorld).invert();
          this.stretchLocalAnchor.copy(hit.point).applyMatrix4(this._invMat);
          this.stretchLastWorld.copy(hit.point);
        } else if (this.activeTool === 'separar') {
          this.gesturePlane.setFromNormalAndCoplanarPoint(
            this._camDir.clone().negate(),
            hit.point
          );
          this.sliceStartWorld = hit.point.clone();
          this.sliceEndWorld = hit.point.clone();
        } else if (this.activeTool === 'modelar') {
          // Immediate puff on initial touch!
          this.clouds.pushSnapshot();
          this.gestureSnapshotTaken = true;
          this.callbacks.onUndoAvailableChange(this.clouds.canUndo());
          const worldNorm = hit.face
            ? hit.face.normal.clone().transformDirection(cloud.group.matrixWorld)
            : this._camDir.clone().negate();
          this.clouds.sculptAtWorldPoint(cloud, hit.point, worldNorm, 0.12, 0.68);
          this.effects.emitVaporBurst(hit.point, 5, cloud.tintHex, 0.55);
          this.audio.playSculptBrush();
          this.refreshShadows();
        }
      }
    } else {
      this.gestureCloud = null;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);

    if (!this.pointerDown || !this.gestureCloud) {
      // Throttled hover picking for cozy cursor & gentle cloud glow
      const now = performance.now();
      if (now - this.lastHoverRaycastMs < 48) return;
      this.lastHoverRaycastMs = now;

      if (this.settings.contemplative || this.cloudPovTargetId) {
        this.clouds.hoveredId = null;
        this.renderer.domElement.style.cursor = 'grab';
        return;
      }

      const hit = this.raycastClouds();
      if (hit) {
        const c = this.clouds.getCloudByMesh(hit.object);
        this.clouds.hoveredId = c ? c.id : null;
        this.renderer.domElement.style.cursor =
          this.activeTool === 'juntar'
            ? 'grab'
            : this.activeTool === 'separar'
              ? 'crosshair'
              : 'pointer';
      } else {
        this.clouds.hoveredId = null;
        this.renderer.domElement.style.cursor = 'default';
      }
      return;
    }

    if (e.pointerId !== this.pointerId) return;

    const moveDist = Math.hypot(e.clientX - this.downScreenX, e.clientY - this.downScreenY);
    if (moveDist > 5) this.didDrag = true;

    const cloud = this.gestureCloud;

    if (this.activeTool === 'juntar') {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.gesturePlane, this._rayHit)) {
        if (!this.gestureSnapshotTaken && this.didDrag) {
          this.clouds.pushSnapshot();
          this.gestureSnapshotTaken = true;
          this.callbacks.onUndoAvailableChange(this.clouds.canUndo());
        }
        const nextPos = this._rayHit.add(this.dragOffset);
        // Keep comfortably within the floating sky sanctuary
        nextPos.x = THREE.MathUtils.clamp(nextPos.x, -9.2, 9.2);
        nextPos.z = THREE.MathUtils.clamp(nextPos.z, -5.8, 5.8);
        const minSurfY = this.sanctuary.getSurfaceHeightAt(nextPos.x, nextPos.z) + cloud.baseScale * 0.72;
        nextPos.y = THREE.MathUtils.clamp(nextPos.y, minSurfY, 6.2);

        cloud.targetPosition.copy(nextPos);
        this.refreshShadows();

        // Check proximity for magnetic merge
        const candidate = this.clouds.findMergeCandidate(cloud);
        const prevCand = this.clouds.mergeCandidateId;
        this.clouds.mergeCandidateId = candidate ? candidate.id : null;
        if (candidate && prevCand !== candidate.id) {
          this.callbacks.onStatus('Solte agora para juntar as duas nuvens!', false);
          this.audio.playGentleTap();
        }
      }
    } else if (this.activeTool === 'esticar') {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.gesturePlane, this._rayHit)) {
        if (!this.gestureSnapshotTaken && this.didDrag) {
          this.clouds.pushSnapshot();
          this.gestureSnapshotTaken = true;
          this.callbacks.onUndoAvailableChange(this.clouds.canUndo());
        }
        this._worldDelta.subVectors(this._rayHit, this.stretchLastWorld);
        if (this._worldDelta.lengthSq() > 0.0001) {
          cloud.group.updateMatrixWorld(true);
          this._invMat.copy(cloud.group.matrixWorld).invert();
          this._localDelta.copy(this._worldDelta).transformDirection(this._invMat);
          const worldMag = this._worldDelta.length();
          this._localDelta.multiplyScalar((worldMag / Math.max(0.35, cloud.baseScale)) * 0.85);

          this.clouds.stretchFromAnchor(cloud, this.stretchLocalAnchor, this._localDelta, 1.08);
          this.stretchLocalAnchor.addScaledVector(this._localDelta, 0.55);
          this.stretchLastWorld.copy(this._rayHit);

          if (worldMag > 0.06) {
            this.effects.emitVaporBurst(this._rayHit, 2, cloud.tintHex, 0.4);
            this.audio.playStretch();
          }
          this.refreshShadows();
        }
      }
    } else if (this.activeTool === 'modelar') {
      const hit = this.raycastClouds();
      if (hit && hit.object === cloud.mesh) {
        const worldNorm = hit.face
          ? hit.face.normal.clone().transformDirection(cloud.group.matrixWorld)
          : this._camDir.clone().negate();
        this.clouds.sculptAtWorldPoint(cloud, hit.point, worldNorm, 0.075, 0.68);
        this.effects.emitVaporBurst(hit.point, 2, cloud.tintHex, 0.45);
        this.audio.playSculptBrush();
        this.refreshShadows();
      }
    } else if (this.activeTool === 'separar') {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.gesturePlane, this._rayHit)) {
        this.sliceEndWorld = this._rayHit.clone();
        this.clouds.showSlicePreview(this.sliceStartWorld, this.sliceEndWorld);
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    if (e.pointerId !== this.pointerId) return;

    this.pointerDown = false;
    this.controls.enabled = true;
    this.renderer.domElement.releasePointerCapture?.(e.pointerId);

    const cloud = this.gestureCloud;
    this.gestureCloud = null;
    this.clouds.showSlicePreview(null, null);

    if (!cloud) return;

    if (this.activeTool === 'juntar') {
      const candidate = this.clouds.getCloudById(this.clouds.mergeCandidateId);
      if (candidate && candidate.id !== cloud.id) {
        const merged = this.clouds.mergeClouds(cloud, candidate);
        this.effects.emitVaporBurst(merged.targetPosition, 24, merged.tintHex, 1.45);
        this.audio.playMerge();
        this.emitCloudCallbacks();
        this.callbacks.onStatus('As nuvens se juntaram em uma nuvem maior e fofinha!', true);
        this.refreshShadows();
      } else if (!this.didDrag) {
        this.audio.playGentleTap();
        this.effects.emitVaporBurst(cloud.group.position, 6, cloud.tintHex, 0.7);
      }
      this.clouds.mergeCandidateId = null;
    } else if (this.activeTool === 'separar') {
      // Split along perpendicular axis to drag stroke (or horizontal X if user tapped once!)
      let splitAxis = new THREE.Vector3(1, 0, 0);
      if (this.sliceStartWorld && this.sliceEndWorld) {
        const stroke = new THREE.Vector3().subVectors(this.sliceEndWorld, this.sliceStartWorld);
        if (stroke.length() > 0.28) {
          this.camera.getWorldDirection(this._camDir);
          splitAxis.crossVectors(stroke, this._camDir).normalize();
        } else {
          // Friendly one-tap split perpendicular to camera right
          this.camera.getWorldDirection(this._camDir);
          splitAxis.crossVectors(this._camDir, THREE.Object3D.DEFAULT_UP).normalize();
        }
      }
      const center = cloud.group.position.clone();
      const tint = cloud.tintHex;
      const parts = this.clouds.splitCloud(cloud, splitAxis);
      if (parts) {
        this.effects.emitVaporBurst(center, 22, tint, 1.3);
        this.audio.playSplit();
        this.emitCloudCallbacks();
        this.callbacks.onStatus('A nuvem se separou suavemente em duas.', true);
        this.refreshShadows();
      } else {
        this.callbacks.onStatus('O céu já está bem cheio de nuvens. Junte algumas para abrir espaço!', true);
      }
    } else if (this.activeTool === 'esticar' && this.didDrag) {
      this.callbacks.onStatus('Nuvem esticada! Experimente modelar ou juntar com outra.', false);
    }

    this.sliceStartWorld = null;
    this.sliceEndWorld = null;
  };

  private emitCloudCallbacks(): void {
    this.callbacks.onCloudCountChange(this.clouds.clouds.length);
    this.callbacks.onSelectionChange(this.clouds.getSelectedSummary());
    this.callbacks.onUndoAvailableChange(this.clouds.canUndo());
  }

  // --- PUBLIC API CALLED FROM REACT HUD ---

  public setTool(tool: CloudTool): void {
    this.audio.unlock();
    this.activeTool = tool;
    this.audio.playGentleTap();
    const hints: Record<CloudTool, string> = {
      juntar: 'Arraste uma nuvem até perto de outra para juntar as duas.',
      esticar: 'Segure uma ponta da nuvem e puxe devagar para esticar.',
      modelar: 'Passe o dedo ou o mouse sobre a nuvem para deixá-la mais fofa.',
      separar: 'Toque ou risque uma nuvem ao meio para separar em duas.',
    };
    this.callbacks.onStatus(hints[tool], true);
  }

  public applyShapeToSelected(shapeId: CloudShapeId): void {
    this.audio.unlock();
    let target = this.clouds.getCloudById(this.clouds.selectedId);
    if (!target) target = this.clouds.clouds[0] ?? null;
    if (!target) return;

    this.clouds.morphCloud(target, shapeId);
    this.effects.emitVaporBurst(target.group.position, 18, target.tintHex, 1.2);
    this.audio.playMorphOrSpawn();
    this.emitCloudCallbacks();
    this.refreshShadows();

    const names: Record<CloudShapeId, string> = {
      cumulus: 'nuvem fofa',
      coracao: 'coração',
      baleia: 'baleia',
      castelo: 'castelo',
      estrela: 'estrela',
      coelho: 'coelhinho',
      arco: 'arco',
    };
    this.callbacks.onStatus(`A nuvem tomou forma de ${names[shapeId]}.`, true);
  }

  public setSelectedTint(tintHex: string): void {
    this.audio.unlock();
    const target = this.clouds.getCloudById(this.clouds.selectedId);
    if (!target) return;
    this.clouds.setCloudTint(target, tintHex);
    this.effects.emitVaporBurst(target.group.position, 10, tintHex, 0.85);
    this.audio.playGentleTap();
    this.emitCloudCallbacks();
  }

  public adjustSelectedScale(factor: number): void {
    this.audio.unlock();
    const target = this.clouds.getCloudById(this.clouds.selectedId);
    if (!target) return;
    this.clouds.scaleCloud(target, factor);
    this.audio.playGentleTap();
    this.emitCloudCallbacks();
    this.refreshShadows();
  }

  public removeSelectedCloud(): void {
    this.audio.unlock();
    const target = this.clouds.getCloudById(this.clouds.selectedId);
    if (!target) return;
    if (this.clouds.clouds.length <= 1) {
      this.callbacks.onStatus('Deixe pelo menos uma nuvem no céu para continuar brincando.', true);
      return;
    }
    const pos = target.group.position.clone();
    const tint = target.tintHex;
    this.clouds.removeCloud(target);
    this.effects.emitVaporBurst(pos, 20, tint, 1.3);
    this.audio.playSplit();
    this.emitCloudCallbacks();
    this.refreshShadows();
    this.callbacks.onStatus('A nuvem se dissolveu suavemente na brisa.', false);
  }

  public spawnNewCloud(): void {
    this.audio.unlock();
    if (this.clouds.clouds.length >= 12) {
      this.callbacks.onStatus('O céu está cheio de nuvens! Junte duas nuvens para criar espaço.', true);
      return;
    }
    const ang = Math.random() * Math.PI * 2;
    const rad = 1.0 + Math.random() * 2.6;
    const pos = new THREE.Vector3(
      Math.cos(ang) * rad,
      1.75 + Math.random() * 1.4,
      Math.sin(ang) * rad
    );
    const created = this.clouds.spawnCloud(pos, 'cumulus', '#ffffff', 1.12);
    this.effects.emitVaporBurst(pos, 18, '#ffffff', 1.1);
    this.audio.playMorphOrSpawn();
    this.emitCloudCallbacks();
    this.refreshShadows();
    this.callbacks.onStatus('Uma nova nuvem macia chegou para brincar.', true);
    void created;
  }

  public undo(): void {
    this.audio.unlock();
    if (this.clouds.undo()) {
      this.audio.playGentleTap();
      this.emitCloudCallbacks();
      this.refreshShadows();
      this.callbacks.onStatus('Ação desfeita.', false);
    }
  }

  public resetEnvironment(): void {
    this.audio.unlock();
    if (this.cloudPovTargetId) {
      this.exitCloudPov();
    }
    this.clouds.spawnInitialClouds();
    this.effects.emitVaporBurst(new THREE.Vector3(0, 2.0, 0), 28, '#ffffff', 2.4);
    this.audio.playMorphOrSpawn();
    this.flyToCameraView('geral');
    this.emitCloudCallbacks();
    this.refreshShadows();
    this.callbacks.onStatus('O ateliê acima das nuvens foi reiniciado.', true);
  }

  public setWeatherPreset(preset: WeatherPresetId): void {
    this.audio.unlock();
    this.sky.setPreset(preset, false);
    this.audio.setWeather(preset);
    this.audio.playGentleTap();
    const msg: Record<WeatherPresetId, string> = {
      manha: 'Manhã clara: luz suave e céu aberto.',
      pordosol: 'Pôr do sol dourado com lanternas acesas.',
      noite: 'Noite serena com estrelas e brilhos calmos.',
      brisa: 'Brisa suave com cores pastéis.',
    };
    this.callbacks.onStatus(msg[preset], true);
  }

  public flyToCameraView(viewId: CameraViewId): void {
    this.audio.unlock();
    if (this.cloudPovTargetId) {
      this.exitCloudPov();
    }
    const pose = CAMERA_PRESET_POSES[viewId];
    this.camFlightPos = pose.pos.clone();
    this.camFlightTarget = pose.target.clone();
    this.audio.playGentleTap();
  }

  /**
   * "Ver do lugar": sits gently right on top of the selected cloud looking out across the sky sanctuary.
   */
  public enterCloudPov(): void {
    this.audio.unlock();
    const cloud = this.clouds.getCloudById(this.clouds.selectedId);
    if (!cloud) return;

    if (!this.cloudPovTargetId) {
      this.savedPrePovPos.copy(this.camera.position);
      this.savedPrePovTarget.copy(this.controls.target);
    }

    this.cloudPovTargetId = cloud.id;
    cloud.mesh.visible = false;
    cloud.haloPoints.visible = false;

    this.camera.near = 0.08;
    this.camera.updateProjectionMatrix();

    const eyePos = cloud.group.position.clone().add(new THREE.Vector3(0, 0.35, 0));
    const lookOut = eyePos.clone().add(new THREE.Vector3(0, -0.25, -4.5));
    this.camFlightPos = eyePos;
    this.camFlightTarget = lookOut;

    this.callbacks.onCloudPovChange(true);
    this.callbacks.onStatus('Você está olhando de cima da nuvem. Arraste para observar o céu.', true);
  }

  public exitCloudPov(): void {
    if (!this.cloudPovTargetId) return;
    const prevCloud = this.clouds.getCloudById(this.cloudPovTargetId);
    if (prevCloud) {
      prevCloud.mesh.visible = true;
      prevCloud.haloPoints.visible = true;
    }
    this.cloudPovTargetId = null;

    this.camera.near = 0.15;
    this.camera.updateProjectionMatrix();

    this.camFlightPos = this.savedPrePovPos.clone();
    this.camFlightTarget = this.savedPrePovTarget.clone();
    this.callbacks.onCloudPovChange(false);
    this.callbacks.onStatus('De volta à vista do ateliê.', false);
  }

  public updateSettings(next: SensorySettings): void {
    const prevQuality = this.qualitySetting;
    const prevParticles = this.settings.particles;

    this.settings = { ...next };
    this.applyAudioSettings();

    if (prevParticles !== next.particles) {
      this.effects.setDensity(next.particles);
    }

    if (prevQuality !== next.quality) {
      this.qualitySetting = next.quality;
      const resolved = next.quality === 'auto' ? this.detectedTier : next.quality;
      if (resolved !== this.activeTier) {
        this.activeTier = resolved;
        this.adaptiveScale = 1.0;
        this.post.setQuality(this.activeTier);
        this.applyResolution();
      }
    }
  }

  public forceLightQuality(): void {
    this.qualitySetting = 'leve';
    this.activeTier = 'leve';
    this.adaptiveScale = 0.85;
    this.post.setQuality('leve');
    this.applyResolution();
  }

  private applyAudioSettings(): void {
    this.audio.setAmbienceVolume(this.settings.ambienceVolume);
    this.audio.setSfxVolume(this.settings.sfxVolume);
    this.audio.setVoiceEnabled(this.settings.voiceEnabled);
  }

  // --- MAIN RENDER LOOP WITH SOFTWARE-WEBGL PACING & ADAPTIVE RESOLUTION ---

  private scheduleNextFrame(): void {
    if (this.disposed || this.isTabHidden || this.isOffscreen || this.contextLost) {
      this.frameId = 0;
      return;
    }
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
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
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed || this.isTabHidden || this.isOffscreen || this.contextLost) {
      this.frameId = 0;
      return;
    }

    const frameStart = performance.now();
    const rawDt = this.clock.getDelta();
    const dt = Math.min(Math.max(rawDt, 1 / 120), 0.06);
    this.elapsed += dt;

    // 1. Camera smooth flight or calm contemplative orbit
    if (this.camFlightPos && this.camFlightTarget) {
      const dampLambda = this.settings.reducedMotion ? 10 : 4.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camFlightPos.x, dampLambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camFlightPos.y, dampLambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camFlightPos.z, dampLambda, dt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camFlightTarget.x, dampLambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camFlightTarget.y, dampLambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camFlightTarget.z, dampLambda, dt);

      if (
        this.camera.position.distanceTo(this.camFlightPos) < 0.04 &&
        this.controls.target.distanceTo(this.camFlightTarget) < 0.04
      ) {
        this.camFlightPos = null;
        this.camFlightTarget = null;
      }
    } else if (this.settings.contemplative && !this.settings.reducedMotion) {
      this.controls.autoRotate = true;
      this.controls.autoRotateSpeed = 0.45;
    } else {
      this.controls.autoRotate = false;
    }

    this.controls.update();

    // Softly keep camera above cloud sea floor
    if (this.camera.position.y < 0.55) {
      this.camera.position.y = 0.55;
    }

    // 2. Update Sky, Lighting & PMREM on transition completion
    this.sky.update(
      this.elapsed,
      dt,
      this.camera.position,
      this.settings.reducedMotion,
      () => this.refreshShadows(),
      () => this.sky.rebuildEnvironmentMap(this.renderer, this.scene)
    );

    // 3. Update soft floating platforms, lanterns, pennants, chimes
    this.sanctuary.update(
      this.elapsed,
      dt,
      this.settings.reducedMotion,
      this.sky.current.lanternGlow
    );

    // 4. Update manipulable deformable clouds
    this._shadowTint.copy(this.sky.current.hemiGround).lerp(this.sky.current.hemiSky, 0.45);
    this._rimColor.copy(this.sky.current.sunColor).lerp(this.sky.current.skyHorizon, 0.3);
    this.clouds.update(
      this.elapsed,
      dt,
      this.settings.reducedMotion,
      this.sanctuary.getSurfaceHeightAt,
      this._shadowTint,
      this._rimColor,
      () => this.refreshShadows()
    );

    // 5. Update GPU atmospheric dust/fireflies & vapor puffs
    this.effects.update(
      this.elapsed,
      dt,
      this.settings.reducedMotion,
      this.sky.current.starIntensity
    );

    // 6. On-demand shadow map update (never wastes GPU re-rendering shadows every frame!)
    if (this.shadowNeedsUpdate && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowNeedsUpdate = false;
    }

    // 7. Sensory-safe brightness & grading update
    const finalExposure = this.sky.current.exposure * this.settings.brightness;
    this.post.updateGrade({
      exposure: finalExposure,
      lift: this.sky.current.gradeLift,
      gain: this.sky.current.gradeGain,
      saturation: this.sky.current.gradeSat,
      contrast: this.sky.current.gradeContrast,
      time: this.elapsed,
      reducedMotion: this.settings.reducedMotion,
    });

    // 8. Render frame
    this.post.render(this.scene, this.camera);

    // 9. Adaptive dynamic resolution budget (step down >24ms, step up slowly <17ms)
    if (!this.isSoftwareGl) {
      const frameMs = performance.now() - frameStart;
      this.avgFrameMs = this.avgFrameMs * 0.92 + frameMs * 0.08;
      if (this.elapsed - this.lastResAdjust > 1.8) {
        if (this.avgFrameMs > 24 && this.adaptiveScale > 0.65) {
          this.adaptiveScale = Math.max(0.65, this.adaptiveScale * 0.9);
          this.applyResolution();
          this.lastResAdjust = this.elapsed;
        } else if (this.avgFrameMs < 17 && this.adaptiveScale < 1.0) {
          this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.04);
          this.applyResolution();
          this.lastResAdjust = this.elapsed;
        }
      }
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }

    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      canvas.removeEventListener('pointercancel', this.onPointerUp);
      canvas.removeEventListener('webglcontextlost', this.onContextLost);
      canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    }

    this.controls?.dispose();
    this.clouds?.dispose();
    this.sanctuary?.dispose();
    this.sky?.dispose();
    this.effects?.dispose();
    this.post?.dispose();
    this.audio.dispose();
    this.contactShadowTex?.dispose();
    this.vaporTex?.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
  }
}

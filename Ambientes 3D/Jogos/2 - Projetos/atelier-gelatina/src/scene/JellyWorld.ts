import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CameraViewId,
  CONSISTENCY_META,
  JellyConsistency,
  JellyShape,
  JellySize,
  LightPresetId,
  QualitySetting,
  ResolvedQuality,
  SensorySettings,
  ToolMode,
} from '../types/jelly';
import {
  createCausticTexture,
  createCeramicPBR,
  createContactShadowTexture,
  createDustTexture,
  createLinenPBR,
  createMintLeafTexture,
  createPlasterPBR,
  createWoodPBR,
} from './pbr';
import { AtelierEnvironmentRefs, buildAtelierEnvironment, TRAY_HALF_D, TRAY_HALF_W, TRAY_SURFACE_Y } from './model';
import { AtelierLighting } from './lighting';
import { AtelierEffects } from './effects';
import { AtelierRenderPipeline, detectQuality, GpuDetectionResult } from './postprocessing';
import { createInitialCuratedJellies, JellyEntity, JellyManager } from './jellyPhysics';
import { AtelierAudio } from './audio';

export interface JellyWorldCallbacks {
  onLoadingProgress: (progress: number, phrase: string) => void;
  onReady: (gpuInfo: GpuDetectionResult) => void;
  onStatus: (message: string, canUndo: boolean, jellyCount: number) => void;
  onContextLost: (lost: boolean) => void;
}

const CAMERA_VIEWS: Record<CameraViewId, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  table: {
    pos: new THREE.Vector3(0.25, 3.05, 3.85),
    target: new THREE.Vector3(0, 0.32, 0.05),
  },
  closeup: {
    pos: new THREE.Vector3(0.1, 1.38, 2.05),
    target: new THREE.Vector3(0, 0.34, 0.02),
  },
  top: {
    pos: new THREE.Vector3(0.0, 4.45, 1.35),
    target: new THREE.Vector3(0, 0.12, 0.0),
  },
};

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

export class JellyWorld {
  private container: HTMLElement;
  private callbacks: JellyWorldCallbacks;
  private gpuInfo: GpuDetectionResult;
  private resolvedQuality: ResolvedQuality;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private pipeline!: AtelierRenderPipeline;
  private lighting!: AtelierLighting;
  private effects!: AtelierEffects;
  private envRefs!: AtelierEnvironmentRefs;
  private jellies!: JellyManager;
  public readonly audio = new AtelierAudio();

  private texturesToDispose: Array<{ dispose: () => void }> = [];

  private tool: ToolMode = 'squeeze';
  private settings: SensorySettings;
  private isPaused = false;
  private isTabHidden = false;
  private isDisposed = false;
  private isContextLost = false;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private shadowsDirty = true;
  private shadowCooldown = 0;

  // Camera smooth flight state
  private cameraFlight: {
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  } = {
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
  };

  // Interactive gesture state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private lastHoverCheck = 0;
  private hoveredJelly: JellyEntity | null = null;
  private activeJelly: JellyEntity | null = null;
  private mixSelectedJelly: JellyEntity | null = null;
  private mixPartnerPreview: JellyEntity | null = null;

  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
  private dragOffset = new THREE.Vector3();
  private prevDragPos = new THREE.Vector3();
  private pointerDownClient = new THREE.Vector2();
  private isDraggingGesture = false;
  private sliceStartWorld = new THREE.Vector3();
  private sliceEndWorld = new THREE.Vector3();
  private isSlicingSwipe = false;

  // Reusable math scratch (zero GC in loop)
  private _sunDir = new THREE.Vector3();
  private _hitPoint = new THREE.Vector3();
  private _planePt = new THREE.Vector3();
  private _segA = new THREE.Vector2();
  private _segB = new THREE.Vector2();
  private _pt2 = new THREE.Vector2();

  private trayShakeOffset = new THREE.Vector2();
  private trayShakeVel = new THREE.Vector2();

  constructor(container: HTMLElement, initialSettings: SensorySettings, callbacks: JellyWorldCallbacks) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.gpuInfo = detectQuality();
    this.resolvedQuality =
      initialSettings.qualitySetting === 'auto' ? this.gpuInfo.detected : initialSettings.qualitySetting;

    this.raycaster.layers.set(1);
    this.initAsync();
  }

  private async initAsync(): Promise<void> {
    try {
      this.callbacks.onLoadingProgress(12, 'Preparando a mesa do ateliê…');
      await nextFrame();
      if (this.isDisposed) return;

      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);

      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        stencil: false,
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = this.gpuInfo.isSoftwareGl ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      this.renderer.shadowMap.enabled = !this.gpuInfo.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.setSize(width, height, false);
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.touchAction = 'none';
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(40, width / height, 0.12, 42);
      this.camera.position.copy(CAMERA_VIEWS.table.pos);
      this.camera.layers.enable(1);

      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.target.copy(CAMERA_VIEWS.table.target);
      this.controls.enableDamping = !this.gpuInfo.isSoftwareGl;
      this.controls.dampingFactor = 0.065;
      this.controls.enablePan = false;
      this.controls.minDistance = 1.65;
      this.controls.maxDistance = 6.2;
      this.controls.minPolarAngle = 0.18;
      this.controls.maxPolarAngle = Math.PI * 0.455;
      this.controls.minAzimuthAngle = -Math.PI * 0.46;
      this.controls.maxAzimuthAngle = Math.PI * 0.46;
      this.controls.addEventListener('start', () => {
        this.cameraFlight.active = false;
      });
      this.controls.update();

      this.callbacks.onLoadingProgress(38, 'Misturando texturas de madeira e cerâmica…');
      await nextFrame();
      if (this.isDisposed) return;

      const texSize = this.resolvedQuality === 'cinema' ? 512 : 256;
      const maxAniso = this.gpuInfo.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      const wood = createWoodPBR(texSize, maxAniso);
      const ceramic = createCeramicPBR(texSize, maxAniso);
      const plaster = createPlasterPBR(256, maxAniso);
      const linen = createLinenPBR(256, maxAniso);
      const contactShadow = createContactShadowTexture();
      const causticTex = createCausticTexture();
      const mintLeaf = createMintLeafTexture();
      const dustTex = createDustTexture();

      this.texturesToDispose.push(
        wood.map,
        wood.normalMap,
        wood.roughnessMap,
        ceramic.map,
        ceramic.normalMap,
        ceramic.roughnessMap,
        plaster.map,
        plaster.normalMap,
        plaster.roughnessMap,
        linen.map,
        linen.normalMap,
        linen.roughnessMap,
        contactShadow,
        causticTex,
        mintLeaf,
        dustTex,
      );

      this.envRefs = buildAtelierEnvironment({
        wood,
        ceramic,
        plaster,
        linen,
        contactShadow,
        mintLeaf,
      });
      this.scene.add(this.envRefs.root);

      this.callbacks.onLoadingProgress(62, 'Aquecendo a luz da janela…');
      await nextFrame();
      if (this.isDisposed) return;

      this.lighting = new AtelierLighting(
        this.scene,
        this.renderer,
        this.settings.lightPreset,
        this.resolvedQuality,
        this.gpuInfo.isSoftwareGl,
      );
      this.lighting.setIntensityScale(this.settings.lightIntensity);

      this.effects = new AtelierEffects(dustTex);
      this.effects.setSensoryOptions(this.settings.reducedParticles, this.settings.reducedMotion);
      this.scene.add(this.effects.group);

      this.callbacks.onLoadingProgress(80, 'Desenformando as gelatinas translúcidas…');
      await nextFrame();
      if (this.isDisposed) return;

      this.jellies = new JellyManager(causticTex, dustTex);
      this.scene.add(this.jellies.group);
      this.jellies.loadSnapshot(createInitialCuratedJellies(), true);
      this.lighting.getNormalizedSunDir(this._sunDir);
      this.jellies.setLightingUniforms(
        this._sunDir,
        this.lighting.current.sunColor,
        this.lighting.getEffectiveLightIntensity(),
      );

      this.pipeline = new AtelierRenderPipeline(
        this.renderer,
        this.scene,
        this.camera,
        this.resolvedQuality,
        this.gpuInfo.isSoftwareGl,
      );
      this.pipeline.resize(width, height);

      this.audio.setVolume(this.settings.volume, this.settings.muted);
      this.audio.setVoiceHints(this.settings.voiceHints);

      this.callbacks.onLoadingProgress(94, 'Polindo o brilho translúcido…');
      if (!this.gpuInfo.isSoftwareGl && typeof this.renderer.compileAsync === 'function') {
        await this.renderer.compileAsync(this.scene, this.camera);
      } else {
        await nextFrame();
      }
      if (this.isDisposed) return;

      this.bindEvents();
      this.refreshShadows();
      this.callbacks.onLoadingProgress(100, 'Pronto para explorar!');
      this.callbacks.onReady(this.gpuInfo);
      this.emitStatus('Toque em uma gelatina para apertar e sentir o balanço.');

      this.lastTime = performance.now();
      this.tick();
    } catch (err) {
      console.error('Failed to initialize JellyWorld:', err);
      this.callbacks.onContextLost(true);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    dom.addEventListener('webglcontextlost', this.onWebGLContextLost);
    dom.addEventListener('webglcontextrestored', this.onWebGLContextRestored);
  }

  private unbindEvents(): void {
    if (this.renderer?.domElement) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('webglcontextlost', this.onWebGLContextLost);
      dom.removeEventListener('webglcontextrestored', this.onWebGLContextRestored);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onWebGLContextLost = (event: Event): void => {
    event.preventDefault();
    this.isContextLost = true;
    this.callbacks.onContextLost(true);
  };

  private onWebGLContextRestored = (): void => {
    this.isContextLost = false;
    this.callbacks.onContextLost(false);
    this.refreshShadows();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  };

  private onVisibilityChange = (): void => {
    this.isTabHidden = document.hidden;
    if (!this.isTabHidden && !this.isPaused && !this.isDisposed && !this.isContextLost) {
      this.lastTime = performance.now();
      this.scheduleNextTick();
    }
  };

  private onResize = (): void => {
    if (this.isDisposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.pipeline.resize(width, height);
  };

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private raycastJellies(): { entity: JellyEntity; point: THREE.Vector3 } | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.jellies.getPickableMeshes(), false);
    if (hits.length === 0) return null;
    const entity = this.jellies.findByMesh(hits[0].object);
    if (!entity) return null;
    return { entity, point: this._hitPoint.copy(hits[0].point) };
  }

  private raycastHorizontalPlane(y: number, out: THREE.Vector3): boolean {
    this.dragPlane.set(new THREE.Vector3(0, 1, 0), -y);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return this.raycaster.ray.intersectPlane(this.dragPlane, out) !== null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.audio.unlock();
    this.updatePointerNdc(e.clientX, e.clientY);
    this.pointerDownClient.set(e.clientX, e.clientY);
    this.isDraggingGesture = false;

    const hit = this.raycastJellies();

    if (this.tool === 'slice') {
      // Allow starting a slice either on a jelly or right across the tray
      if (this.raycastHorizontalPlane(TRAY_SURFACE_Y + 0.34, this._planePt)) {
        const insideTrayArea =
          Math.abs(this._planePt.x) < TRAY_HALF_W + 0.55 && Math.abs(this._planePt.z) < TRAY_HALF_D + 0.55;
        if (hit || insideTrayArea) {
          this.controls.enabled = false;
          this.isSlicingSwipe = true;
          this.activeJelly = hit ? hit.entity : null;
          this.sliceStartWorld.copy(this._planePt);
          this.sliceEndWorld.copy(this._planePt);
          this.effects.showSliceLine(this.sliceStartWorld, this.sliceEndWorld);
          return;
        }
      }
      return;
    }

    if (this.tool === 'shake') {
      if (hit) {
        this.controls.enabled = false;
        this.activeJelly = hit.entity;
        this.prevDragPos.copy(hit.point);
        this.jellies.applyFlickImpulse(hit.entity, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, 0.9);
        this.audio.playSquish(hit.entity.data.consistency, 0.65, hit.entity.data.width);
        return;
      }
      // Swipe on the tray itself to shake the whole platter
      if (this.raycastHorizontalPlane(TRAY_SURFACE_Y + 0.1, this._planePt)) {
        if (Math.abs(this._planePt.x) < TRAY_HALF_W + 0.15 && Math.abs(this._planePt.z) < TRAY_HALF_D + 0.15) {
          this.controls.enabled = false;
          this.prevDragPos.copy(this._planePt);
          this.activeJelly = null;
          this.isDraggingGesture = true;
          return;
        }
      }
      return;
    }

    if (!hit) {
      // Tapping empty space clears mix selection and allows free camera orbit
      if (this.mixSelectedJelly) {
        this.mixSelectedJelly.selectedTarget = 0;
        this.mixSelectedJelly = null;
      }
      return;
    }

    this.controls.enabled = false;
    const entity = hit.entity;
    this.activeJelly = entity;

    if (this.tool === 'squeeze') {
      this.jellies.applySqueeze(entity, hit.point, false);
      this.audio.playSquish(entity.data.consistency, 0.85, entity.data.width);
      this.effects.emitDroplets(hit.point, entity.data.colorA, 6, 0.9);
      this.refreshShadows();
      const label = CONSISTENCY_META[entity.data.consistency].label.toLowerCase();
      this.emitStatus(`Gelatina ${label} apertada — segure para amassar mais.`);
      return;
    }

    if (this.tool === 'stack' || this.tool === 'mix') {
      if (this.tool === 'mix' && this.mixSelectedJelly && this.mixSelectedJelly !== entity) {
        // Tap-to-mix second jelly directly!
        const res = this.jellies.mixJellies(this.mixSelectedJelly, entity);
        this.mixSelectedJelly = null;
        this.activeJelly = null;
        this.controls.enabled = true;
        this.audio.playMix();
        this.effects.emitDroplets(res.center, res.blendedHex, 16, 1.45);
        this.refreshShadows();
        this.emitStatus('Cores misturadas em uma nova gelatina marmorizada!');
        this.audio.speakHint('Que mistura linda!');
        return;
      }

      this.jellies.pushUndoSnapshot();
      entity.isGrabbed = true;
      entity.wasAirborne = true;
      entity.selectedTarget = 1;
      entity.squash = -0.15;
      entity.squashVel = -1.6;
      entity.vel.set(0, 0, 0);

      const liftY = Math.max(TRAY_SURFACE_Y + 0.62, entity.pos.y + 0.36);
      if (this.raycastHorizontalPlane(liftY, this._planePt)) {
        this.dragOffset.set(entity.pos.x - this._planePt.x, 0, entity.pos.z - this._planePt.z);
        this.prevDragPos.copy(entity.pos);
      } else {
        this.dragOffset.set(0, 0, 0);
      }
      this.audio.playSquish(entity.data.consistency, 0.45, entity.data.width);
      this.refreshShadows();
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.isDisposed || !this.renderer) return;
    this.updatePointerNdc(e.clientX, e.clientY);

    const movedPx = Math.hypot(e.clientX - this.pointerDownClient.x, e.clientY - this.pointerDownClient.y);
    if (movedPx > 7) this.isDraggingGesture = true;

    // 1. Slicing swipe preview
    if (this.isSlicingSwipe) {
      if (this.raycastHorizontalPlane(TRAY_SURFACE_Y + 0.34, this._planePt)) {
        this.sliceEndWorld.copy(this._planePt);
        this.effects.showSliceLine(this.sliceStartWorld, this.sliceEndWorld);
      }
      return;
    }

    // 2. Shake swipe
    if (this.tool === 'shake' && !this.controls.enabled) {
      if (this.raycastHorizontalPlane(TRAY_SURFACE_Y + 0.25, this._planePt)) {
        const dx = this._planePt.x - this.prevDragPos.x;
        const dz = this._planePt.z - this.prevDragPos.z;
        if (Math.hypot(dx, dz) > 0.08) {
          if (this.activeJelly) {
            this.jellies.applyFlickImpulse(this.activeJelly, dx * 6, dz * 6, 0.9);
          } else {
            this.shakeTray(dx, dz, false);
          }
          this.prevDragPos.copy(this._planePt);
        }
      }
      return;
    }

    // 3. Active squeeze hold/knead
    if (this.activeJelly && this.tool === 'squeeze') {
      const hit = this.raycastJellies();
      if (hit && hit.entity === this.activeJelly) {
        this.jellies.applySqueeze(this.activeJelly, hit.point, true);
      }
      return;
    }

    // 4. Active grab drag (Stack or Mix)
    if (this.activeJelly && this.activeJelly.isGrabbed) {
      const targetHoverY = this.computeDragHoverY(this.activeJelly);
      if (this.raycastHorizontalPlane(targetHoverY, this._planePt)) {
        const nextX = THREE.MathUtils.clamp(
          this._planePt.x + this.dragOffset.x,
          -TRAY_HALF_W + this.activeJelly.data.width * 0.48,
          TRAY_HALF_W - this.activeJelly.data.width * 0.48,
        );
        const nextZ = THREE.MathUtils.clamp(
          this._planePt.z + this.dragOffset.z,
          -TRAY_HALF_D + this.activeJelly.data.depth * 0.48,
          TRAY_HALF_D - this.activeJelly.data.depth * 0.48,
        );

        const vx = (nextX - this.activeJelly.pos.x) * 16;
        const vz = (nextZ - this.activeJelly.pos.z) * 16;
        this.activeJelly.pos.x = nextX;
        this.activeJelly.pos.z = nextZ;
        this.activeJelly.pos.y = THREE.MathUtils.lerp(this.activeJelly.pos.y, targetHoverY, 0.28);

        // Trailing inertial gelatin sway while carrying
        this.activeJelly.shearVelX -= THREE.MathUtils.clamp(vx * 0.14, -2.5, 2.5);
        this.activeJelly.shearVelZ -= THREE.MathUtils.clamp(vz * 0.14, -2.5, 2.5);

        // Preview mix target highlight in Mix mode
        if (this.tool === 'mix') {
          if (this.mixPartnerPreview) {
            this.mixPartnerPreview.selectedTarget = 0;
          }
          this.mixPartnerPreview = this.jellies.findClosestMixPartner(this.activeJelly, 0.98);
          if (this.mixPartnerPreview) {
            this.mixPartnerPreview.selectedTarget = 1;
          }
        }
        this.refreshShadows();
      }
      return;
    }

    // 5. Throttled idle hover picking (~22fps max)
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    const hit = this.raycastJellies();
    const nextHover = hit ? hit.entity : null;
    if (this.hoveredJelly !== nextHover) {
      if (this.hoveredJelly) this.hoveredJelly.hoverTarget = 0;
      this.hoveredJelly = nextHover;
      if (this.hoveredJelly) this.hoveredJelly.hoverTarget = 1;
      this.renderer.domElement.style.cursor = nextHover
        ? this.tool === 'slice'
          ? 'crosshair'
          : 'grab'
        : 'default';
    }
  };

  private computeDragHoverY(grabbed: JellyEntity): number {
    let highestUnder = TRAY_SURFACE_Y;
    for (const other of this.jellies.entities) {
      if (other === grabbed) continue;
      const dist = Math.hypot(other.pos.x - grabbed.pos.x, other.pos.z - grabbed.pos.z);
      if (dist < (other.data.width + grabbed.data.width) * 0.56) {
        highestUnder = Math.max(highestUnder, other.pos.y + other.data.height);
      }
    }
    return highestUnder + 0.34;
  }

  private onPointerUp = (): void => {
    if (this.isDisposed) return;

    // 1. Finish slicing swipe (or single-tap slice for easy touch play)
    if (this.isSlicingSwipe) {
      this.isSlicingSwipe = false;
      this.effects.hideSliceLine();
      this.controls.enabled = true;

      const swipeLen = this.sliceStartWorld.distanceTo(this.sliceEndWorld);
      let slicedAny = false;

      if (swipeLen < 0.14 && this.activeJelly) {
        // Simple tap on a jelly in Cortar mode cleanly splits it down the middle!
        const res = this.jellies.sliceJelly(
          this.activeJelly,
          this.activeJelly.pos.clone().add(new THREE.Vector3(0, 0, -0.5)),
          this.activeJelly.pos.clone().add(new THREE.Vector3(0, 0, 0.5)),
        );
        if (res) {
          slicedAny = true;
          this.audio.playSlice();
          this.effects.emitDroplets(res.center, res.color, 14, 1.3);
        } else {
          this.emitStatus('Esse pedaço já está pequenininho e fofo!');
        }
      } else if (swipeLen >= 0.14) {
        // Test every jelly against the 2D XZ swipe segment
        this._segA.set(this.sliceStartWorld.x, this.sliceStartWorld.z);
        this._segB.set(this.sliceEndWorld.x, this.sliceEndWorld.z);
        const candidates = [...this.jellies.entities].filter((ent) => {
          this._pt2.set(ent.pos.x, ent.pos.z);
          const dist = pointToSegmentDist2D(this._pt2, this._segA, this._segB);
          return dist < Math.max(ent.data.width, ent.data.depth) * 0.55;
        });

        for (const cand of candidates) {
          const res = this.jellies.sliceJelly(cand, this.sliceStartWorld, this.sliceEndWorld);
          if (res) {
            slicedAny = true;
            this.effects.emitDroplets(res.center, res.color, 12, 1.35);
          }
        }
        if (slicedAny) {
          this.audio.playSlice();
        } else if (candidates.length > 0) {
          this.emitStatus('Esses pedaços já estão no tamanho mínimo.');
        }
      }

      if (slicedAny) {
        this.refreshShadows();
        this.emitStatus('Corte macio! Dois novos blocos balançando na bandeja.');
        this.audio.speakHint('Cortado em dois pedaços!');
      }
      this.activeJelly = null;
      return;
    }

    // 2. Finish squeeze
    if (this.activeJelly && this.tool === 'squeeze') {
      this.jellies.releaseSqueeze(this.activeJelly);
      this.activeJelly = null;
      this.controls.enabled = true;
      return;
    }

    // 3. Finish stack / mix drag
    if (this.activeJelly && this.activeJelly.isGrabbed) {
      const dragged = this.activeJelly;
      dragged.isGrabbed = false;
      dragged.selectedTarget = 0;

      if (this.tool === 'mix') {
        const partner = this.mixPartnerPreview || this.jellies.findClosestMixPartner(dragged, 0.92);
        if (this.mixPartnerPreview) {
          this.mixPartnerPreview.selectedTarget = 0;
          this.mixPartnerPreview = null;
        }
        if (partner && partner !== dragged) {
          const res = this.jellies.mixJellies(dragged, partner);
          this.audio.playMix();
          this.effects.emitDroplets(res.center, res.blendedHex, 18, 1.5);
          this.emitStatus('Duas gelatinas se fundiram com cores marmorizadas!');
          this.audio.speakHint('Cores misturadas!');
        } else if (!this.isDraggingGesture) {
          // Single tap in Misturar selects it as first color so user can tap second jelly!
          if (this.mixSelectedJelly) this.mixSelectedJelly.selectedTarget = 0;
          this.mixSelectedJelly = dragged;
          dragged.selectedTarget = 1;
          this.emitStatus('Agora toque em outra gelatina para misturar as duas cores.');
        }
      } else {
        this.emitStatus('Gelatina posicionada — empilhe quantas quiser!');
      }

      this.activeJelly = null;
      this.controls.enabled = true;
      this.refreshShadows();
      return;
    }

    this.activeJelly = null;
    this.controls.enabled = true;
  };

  // --- Public API called by React HUD ---

  public setTool(tool: ToolMode): void {
    this.tool = tool;
    if (this.mixSelectedJelly) {
      this.mixSelectedJelly.selectedTarget = 0;
      this.mixSelectedJelly = null;
    }
    this.effects.hideSliceLine();

    const hints: Record<ToolMode, string> = {
      squeeze: 'Aperte e segure qualquer gelatina para sentir a elasticidade.',
      stack: 'Arraste uma gelatina para mover e empilhar sobre outra.',
      slice: 'Deslize sobre uma gelatina (ou toque nela) para cortar em dois pedaços.',
      mix: 'Arraste uma gelatina sobre outra — ou toque em duas — para misturar cores.',
      shake: 'Balançando a bandeja! Deslize pela mesa para fazer ondas.',
    };
    this.emitStatus(hints[tool]);
    this.audio.speakHint(hints[tool]);

    if (tool === 'shake') {
      this.shakeTray(1.0, 0.45, true);
    }
  }

  public shakeTray(dirX = 1, dirZ = 0.45, playSound = true): void {
    this.audio.unlock();
    this.jellies.triggerTrayShake(dirX, dirZ);
    const norm = Math.hypot(dirX, dirZ) || 1;
    this.trayShakeVel.x += (dirX / norm) * 0.52;
    this.trayShakeVel.y += (dirZ / norm) * 0.52;
    if (playSound) {
      this.audio.playWobbleWave(this.jellies.count);
    }
    this.refreshShadows();
  }

  public spawnJelly(flavorId: string, consistency: JellyConsistency, shape: JellyShape, size: JellySize): void {
    this.audio.unlock();
    const created = this.jellies.spawnNew(flavorId, consistency, shape, size);
    if (!created) {
      this.emitStatus('A bandeja está cheia! Misture duas gelatinas para abrir espaço.');
      return;
    }
    this.audio.playSpawn();
    this.effects.emitDroplets(created.pos, created.data.colorA, 10, 1.1);
    this.refreshShadows();
    this.emitStatus('Nova gelatina fresquinha adicionada na bandeja!');
    this.audio.speakHint('Nova gelatina na bandeja!');
  }

  public undo(): void {
    this.audio.unlock();
    if (this.jellies.undo()) {
      this.audio.playWobbleWave(3);
      this.refreshShadows();
      this.emitStatus('Ação anterior desfeita.');
    }
  }

  public reset(): void {
    this.audio.unlock();
    this.jellies.resetToInitial();
    this.audio.playWobbleWave(4);
    this.refreshShadows();
    this.emitStatus('Bandeja renovada com novas gelatinas translúcidas!');
    this.audio.speakHint('Bandeja renovada!');
  }

  public flyToCamera(viewId: CameraViewId): void {
    const view = CAMERA_VIEWS[viewId];
    this.cameraFlight.active = true;
    this.cameraFlight.targetPos.copy(view.pos);
    this.cameraFlight.targetLook.copy(view.target);
  }

  public updateSettings(next: SensorySettings): void {
    const prev = this.settings;
    this.settings = { ...next };

    this.audio.setVolume(next.volume, next.muted);
    this.audio.setVoiceHints(next.voiceHints);

    if (prev.lightPreset !== next.lightPreset) {
      this.lighting.setPreset(next.lightPreset);
      this.refreshShadows();
    }
    if (prev.lightIntensity !== next.lightIntensity) {
      this.lighting.setIntensityScale(next.lightIntensity);
    }
    if (prev.reducedParticles !== next.reducedParticles || prev.reducedMotion !== next.reducedMotion) {
      this.effects.setSensoryOptions(next.reducedParticles, next.reducedMotion);
      this.envRefs.mintWindUniforms.uMotionScale.value = next.reducedMotion ? 0.15 : 1.0;
    }
    if (prev.qualitySetting !== next.qualitySetting) {
      const resolved = next.qualitySetting === 'auto' ? this.gpuInfo.detected : next.qualitySetting;
      this.applyResolvedQuality(resolved);
    }
  }

  public applyResolvedQuality(quality: ResolvedQuality): void {
    this.resolvedQuality = quality;
    this.lighting.setQuality(quality);
    this.pipeline.setQuality(quality);
    this.refreshShadows();
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!paused && !this.isTabHidden && !this.isDisposed && !this.isContextLost) {
      this.lastTime = performance.now();
      this.scheduleNextTick();
    }
  }

  private refreshShadows(): void {
    this.shadowsDirty = true;
  }

  private emitStatus(message: string): void {
    this.callbacks.onStatus(message, this.jellies.canUndo, this.jellies.count);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed) return;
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
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private scheduleNextTick(): void {
    if (this.isDisposed || this.isPaused || this.isTabHidden || this.isContextLost) return;
    if (this.gpuInfo.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.isDisposed || this.isPaused || this.isTabHidden || this.isContextLost) return;

    const frameStart = performance.now();
    const dt = Math.min(0.05, Math.max(1 / 120, (frameStart - this.lastTime) / 1000));
    this.lastTime = frameStart;
    this.elapsed += dt;

    // 1. Update lighting transitions & sync window/lamp/effects
    const lightChanged = this.lighting.update(dt, this.settings.reducedMotion);
    const curLight = this.lighting.current;
    this.envRefs.windowSkyMat.color.copy(curLight.windowSkyColor);
    this.envRefs.lampShadeMat.emissiveIntensity = curLight.lampEmissive * this.settings.lightIntensity;
    this.envRefs.mintWindUniforms.uTime.value = this.elapsed;

    this.effects.setLightAppearance(
      curLight.sunColor,
      curLight.beamOpacity * this.settings.lightIntensity,
      curLight.dustOpacity,
    );
    this.effects.update(dt, this.elapsed);

    // 2. Gentle physical ceramic tray wiggle spring
    const trayAccX = -120 * this.trayShakeOffset.x - 10 * this.trayShakeVel.x;
    const trayAccZ = -120 * this.trayShakeOffset.y - 10 * this.trayShakeVel.y;
    this.trayShakeVel.x += trayAccX * dt;
    this.trayShakeVel.y += trayAccZ * dt;
    this.trayShakeOffset.x = THREE.MathUtils.clamp(this.trayShakeOffset.x + this.trayShakeVel.x * dt, -0.09, 0.09);
    this.trayShakeOffset.y = THREE.MathUtils.clamp(this.trayShakeOffset.y + this.trayShakeVel.y * dt, -0.09, 0.09);
    const trayMult = this.settings.reducedMotion ? 0.3 : 1.0;
    this.envRefs.trayGroup.position.set(
      this.trayShakeOffset.x * trayMult,
      0,
      this.trayShakeOffset.y * trayMult,
    );

    // 3. Update soft-body gelatin physics & shaders
    this.lighting.getNormalizedSunDir(this._sunDir);
    this.jellies.setLightingUniforms(this._sunDir, curLight.sunColor, this.lighting.getEffectiveLightIntensity());
    const { landed, anyActiveMotion } = this.jellies.update(dt, this.elapsed, this.settings.reducedMotion);

    for (const hit of landed) {
      this.audio.playDrop(hit.entity.data.consistency, hit.onJelly, hit.entity.data.width);
      this.effects.emitDroplets(hit.entity.pos, hit.entity.data.colorA, hit.onJelly ? 6 : 4, 0.75);
      this.shadowsDirty = true;
    }

    // 4. Smooth camera viewpoint flight or serene contemplative drift
    if (this.cameraFlight.active) {
      const k = this.settings.reducedMotion ? 16 : 6.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraFlight.targetPos.x, k, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraFlight.targetPos.y, k, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraFlight.targetPos.z, k, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraFlight.targetLook.x, k, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraFlight.targetLook.y, k, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraFlight.targetLook.z, k, dt);
      if (
        this.camera.position.distanceTo(this.cameraFlight.targetPos) < 0.015 &&
        this.controls.target.distanceTo(this.cameraFlight.targetLook) < 0.015
      ) {
        this.cameraFlight.active = false;
      }
    } else if (this.settings.contemplativeMode && !this.settings.reducedMotion && this.controls.enabled) {
      // Serene slow pendulum orbit admiring the translucent glow
      const angle = Math.sin(this.elapsed * 0.16) * 0.42;
      const radius = 3.75;
      const desiredX = Math.sin(angle) * radius;
      const desiredZ = Math.cos(angle) * radius;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 1.4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 1.4, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.75 + Math.sin(this.elapsed * 0.23) * 0.18, 1.4, dt);
    }

    this.controls.update();

    // 5. On-demand shadow map update (never recomputed when scene is still)
    this.shadowCooldown = Math.max(0, this.shadowCooldown - dt);
    if (!this.gpuInfo.isSoftwareGl && (this.shadowsDirty || lightChanged || anyActiveMotion) && this.shadowCooldown <= 0) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowsDirty = false;
      this.shadowCooldown = anyActiveMotion ? 0.045 : 0.12;
    }

    // 6. Render frame & adaptive resolution monitoring
    this.pipeline.syncGrading(curLight, this.settings.lightIntensity, this.elapsed);
    this.pipeline.render();

    const frameMs = performance.now() - frameStart;
    this.pipeline.reportFrameTime(frameMs);

    this.scheduleNextTick();
  };

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();

    this.audio.dispose();
    this.jellies?.dispose();
    this.effects?.dispose();
    this.lighting?.dispose();
    this.pipeline?.dispose();
    if (this.envRefs) {
      for (const d of this.envRefs.disposables) d.dispose();
    }
    for (const t of this.texturesToDispose) t.dispose();
    this.controls?.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}

function pointToSegmentDist2D(p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) return p.distanceTo(a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));
  const cx = a.x + t * abx;
  const cy = a.y + t * aby;
  return Math.hypot(p.x - cx, p.y - cy);
}

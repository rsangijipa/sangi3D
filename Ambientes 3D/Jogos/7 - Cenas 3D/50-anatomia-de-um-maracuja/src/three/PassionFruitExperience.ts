import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ANATOMICAL_LAYERS,
  AnatomicalLayerId,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  QualityPreference,
  QualityTier,
  SceneSnapshot,
  ToolMode,
} from '../types/anatomy';
import { LabAudioEngine } from './audio';
import { createLightingRig, LightingRigController } from './lighting';
import { createPassionFruitRig, PassionFruitRig } from './passionFruitModel';
import { createPassionFruitTextures, PassionFruitTextureBundle } from './pbr';
import { createPostPipeline, PostPipeline } from './postprocessing';

interface CameraViewTarget {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

const CAMERA_VIEWS: Record<CameraPresetId, CameraViewTarget> = {
  editorial: {
    // Magazine food-laboratory 3/4 framing: balanced fruit, pale oak board, ruler & watch glass
    position: new THREE.Vector3(0.32, 1.48, 2.38),
    target: new THREE.Vector3(0.08, 0.24, 0.08),
    fov: 34,
  },
  corte: {
    // High oblique view emphasizing cross-section pericarp layers & both cavities
    position: new THREE.Vector3(-0.18, 1.56, 1.24),
    target: new THREE.Vector3(-0.18, 0.28, -0.02),
    fov: 32,
  },
  polpa: {
    // Close macro on the translucent amber mucilage sacs & nested dark seeds
    position: new THREE.Vector3(-0.22, 0.72, 0.96),
    target: new THREE.Vector3(-0.52, 0.34, 0.06),
    fov: 28,
  },
  semente: {
    // Macro focus on the isolated dark wet foveolate seed resting over the watch glass
    position: new THREE.Vector3(1.12, 0.48, 1.12),
    target: new THREE.Vector3(1.12, 0.16, 0.48),
    fov: 26,
  },
  casca: {
    // Grazing close-up on porous yellow exocarp, lenticels & woody stem calyx
    position: new THREE.Vector3(-1.38, 0.68, 0.78),
    target: new THREE.Vector3(-0.68, 0.36, 0.04),
    fov: 28,
  },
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
    window.setTimeout(done, 48);
  });
}

function detectQualityInfo(): { tier: QualityTier; isSoftwareGl: boolean } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      return { tier: 'leve', isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(rendererStr)) {
      return { tier: 'leve', isSoftwareGl: true };
    }
    const isMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (isMobile || /Intel|Mali|Adreno|PowerVR/i.test(rendererStr)) {
      return { tier: 'equilibrada', isSoftwareGl: false };
    }
    return { tier: 'cinema', isSoftwareGl: false };
  } catch {
    return { tier: 'leve', isSoftwareGl: true };
  }
}

export class PassionFruitExperience {
  private container: HTMLElement;
  private onStateChange: (snapshot: SceneSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;

  private textures: PassionFruitTextureBundle | null = null;
  private rig: PassionFruitRig | null = null;
  private lighting: LightingRigController | null = null;
  private post: PostPipeline | null = null;
  private audio = new LabAudioEngine();

  private detectedQuality: QualityTier = 'equilibrada';
  private isSoftwareGl = false;

  // Interactive domain state
  private tool: ToolMode = 'abrir';
  private targetOpen = 0;
  private currentOpen = 0;
  private targetLeftSpin = 0;
  private currentLeftSpin = 0;
  private targetRightSpin = 0;
  private currentRightSpin = 0;
  private seedIsolated = false;
  private currentSeedIsolated = 0;
  private seedMucilageVisible = true;
  private lightingPreset: LightingPresetId = 'estudio';
  private cameraPreset: CameraPresetId = 'editorial';
  private activeLayer: AnatomicalLayerId | null = null;
  private qualityPreference: QualityPreference = 'auto';
  private effectiveQuality: QualityTier = 'equilibrada';
  private contemplativeMode = false;
  private paused = false;
  private reducedMotion = false;
  private audioEnabled = false;
  private audioVolume = 0.45;
  private statusMessage = 'Toque no fruto ou use Abrir para realizar o corte reversível.';
  private contextLost = false;
  private loadingProgress = 0;
  private loadingPhrase = 'Preparando a bancada do laboratório…';
  private ready = false;

  // Runtime loop & lifecycle
  private disposed = false;
  private tabHidden = false;
  private offscreen = false;
  private shadowsDirty = true;
  private frameId = 0;
  private lastTickTime = 0;
  private elapsedSimTime = 0;
  private intersectionObserver: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // Camera flight damping state
  private cameraFlightActive = false;
  private flightPosTarget = new THREE.Vector3();
  private flightLookTarget = new THREE.Vector3();
  private flightFovTarget = 34;

  // Pointer & raycasting
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private pointerDownPos = new THREE.Vector2();
  private pointerDraggingHalf: -1 | 1 | 0 = 0;
  private pointerLastX = 0;

  // Scratch vectors (zero GC in loop)
  private _worldHit = new THREE.Vector3();
  private _camOffset = new THREE.Vector3();
  private _spherical = new THREE.Spherical();

  constructor(container: HTMLElement, onStateChange: (snapshot: SceneSnapshot) => void) {
    this.container = container;
    this.onStateChange = onStateChange;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reducedMotion = prefersReduced;

    const detected = detectQualityInfo();
    this.detectedQuality = detected.tier;
    this.isSoftwareGl = detected.isSoftwareGl;
    this.effectiveQuality = detected.tier;

    this.emitState();
    void this.initAsync();
  }

  private emitState(): void {
    if (this.disposed) return;
    const separatedCount = this.rig
      ? this.rig.pulpClusters.filter((c) => c.separated).length
      : 0;
    const totalClusters = this.rig ? this.rig.pulpClusters.length : 6;

    this.onStateChange({
      tool: this.tool,
      openProgress: this.targetOpen,
      leftHalfSpin: this.targetLeftSpin,
      rightHalfSpin: this.targetRightSpin,
      separatedCount,
      totalClusters,
      seedIsolated: this.seedIsolated,
      seedMucilageVisible: this.seedMucilageVisible,
      lightingPreset: this.lightingPreset,
      cameraPreset: this.cameraPreset,
      activeLayer: this.activeLayer,
      qualityPreference: this.qualityPreference,
      effectiveQuality: this.effectiveQuality,
      detectedQuality: this.detectedQuality,
      isSoftwareGl: this.isSoftwareGl,
      contemplativeMode: this.contemplativeMode,
      paused: this.paused,
      reducedMotion: this.reducedMotion,
      audioEnabled: this.audioEnabled,
      audioVolume: this.audioVolume,
      statusMessage: this.statusMessage,
      contextLost: this.contextLost,
      loadingProgress: this.loadingProgress,
      loadingPhrase: this.loadingPhrase,
      ready: this.ready,
    });
  }

  private setLoading(progress: number, phrase: string): void {
    this.loadingProgress = progress;
    this.loadingPhrase = phrase;
    this.emitState();
  }

  private async initAsync(): Promise<void> {
    this.setLoading(12, 'Preparando a tábua de carvalho claro…');
    await nextFrameSafe();
    if (this.disposed) return;

    // 1. WebGLRenderer without native AA (EffectComposer HalfFloat MSAA handles AA on GPU)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-label', 'Visualização 3D interativa da anatomia de um maracujá maduro');
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(CAMERA_VIEWS.editorial.fov, width / height, 0.04, 38);
    this.camera.position.copy(CAMERA_VIEWS.editorial.position);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(CAMERA_VIEWS.editorial.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 0.48;
    this.controls.maxDistance = 5.2;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.468; // Keeps camera cleanly above cutting board & bench
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.85;
    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.update();

    this.setLoading(36, 'Sintetizando casca porosa, albedo e semente foveolada…');
    await nextFrameSafe();
    if (this.disposed) return;

    const highDetail = this.effectiveQuality !== 'leve';
    this.textures = createPassionFruitTextures(this.renderer, highDetail);

    this.setLoading(64, 'Esculpindo bolsas de mucilagem translúcida e sementes…');
    await nextFrameSafe();
    if (this.disposed) return;

    this.rig = createPassionFruitRig(this.textures, highDetail);
    this.scene.add(this.rig.root);

    this.setLoading(84, 'Calibrando iluminação naturalista e reflexos de bancada…');
    await nextFrameSafe();
    if (this.disposed) return;

    this.lighting = createLightingRig(
      this.scene,
      this.renderer,
      this.rig.mucilageUniforms,
      this.effectiveQuality,
      this.isSoftwareGl,
      () => this.refreshShadows(),
    );

    this.post = createPostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      this.effectiveQuality,
      this.isSoftwareGl,
    );
    this.post.resize(width, height);
    this.refreshShadows();

    // Pre-compile shaders on GPU before first visible frame (skip on software WebGL)
    if (!this.isSoftwareGl && typeof this.renderer.compileAsync === 'function') {
      try {
        await this.renderer.compileAsync(this.scene, this.camera);
      } catch {
        // Safe fallback if driver rejects compileAsync
      }
    }
    if (this.disposed) return;

    this.bindEvents();
    this.setLoading(100, 'Bancada pronta.');
    this.ready = true;
    this.emitState();

    this.lastTickTime = performance.now();
    this.scheduleNextFrame();
  }

  private refreshShadows(): void {
    this.shadowsDirty = true;
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    window.addEventListener('keydown', this.handleKeyDown);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.offscreen = entry ? !entry.isIntersecting : false;
        },
        { threshold: 0.02 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private handleResize(): void {
    if (this.disposed || !this.renderer || !this.camera || !this.post) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    // Slight portrait FOV lift so the full board + fruit stay nicely framed on vertical mobile screens
    const baseFov = this.cameraFlightActive
      ? this.camera.fov
      : CAMERA_VIEWS[this.cameraPreset].fov;
    const portraitBoost = width < height ? Math.min(10, (height / width - 1) * 9) : 0;
    this.camera.fov = baseFov + portraitBoost;
    this.camera.updateProjectionMatrix();
    this.post.resize(width, height);
  }

  private handleControlsStart = (): void => {
    this.cameraFlightActive = false;
  };

  private handleVisibilityChange = (): void => {
    this.tabHidden = document.hidden;
    if (!this.tabHidden) {
      this.lastTickTime = performance.now();
    }
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.statusMessage = 'O contexto gráfico foi interrompido. Tente retomar em qualidade Leve.';
    this.emitState();
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.lighting?.regenerateEnvironment();
    this.refreshShadows();
    this.statusMessage = 'Contexto gráfico restaurado.';
    this.emitState();
  };

  private updateNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private raycastPickables(): THREE.Intersection | null {
    if (!this.rig) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.rig.pickables, false);
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i].object;
      if (obj.visible) {
        return hits[i];
      }
    }
    return null;
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (!this.ready || this.contextLost) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    this.pointerDownPos.set(event.clientX, event.clientY);
    this.pointerLastX = event.clientX;
    this.pointerDraggingHalf = 0;

    // In Abrir mode when fruit is already opened, dragging directly on a half rotates that half smoothly
    if (this.tool === 'abrir' && this.targetOpen > 0.25) {
      this.updateNdc(event.clientX, event.clientY);
      const hit = this.raycastPickables();
      const side = hit?.object.userData.halfSide as -1 | 1 | undefined;
      if (side === -1 || side === 1) {
        this.pointerDraggingHalf = side;
        this.controls.enabled = false;
      }
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.ready || this.contextLost || !this.rig) return;

    // Direct half-rotation gesture
    if (this.pointerDraggingHalf !== 0) {
      const dx = event.clientX - this.pointerLastX;
      this.pointerLastX = event.clientX;
      const deltaAngle = dx * 0.014;
      if (this.pointerDraggingHalf === -1) {
        this.targetLeftSpin += deltaAngle;
      } else {
        this.targetRightSpin += deltaAngle;
      }
      this.refreshShadows();
      return;
    }

    // Throttled hover feedback
    const now = performance.now();
    if (now - this.lastHoverRaycast < 38) return;
    this.lastHoverRaycast = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      this.rig.setHoverTarget(null);
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    this.updateNdc(event.clientX, event.clientY);
    const hit = this.raycastPickables();
    if (!hit) {
      this.rig.setHoverTarget(null);
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    const clusterId = hit.object.userData.clusterId as number | undefined;
    const isHeroSeed = Boolean(hit.object.userData.isHeroSeed);

    if (this.tool === 'separar' && (clusterId !== undefined || isHeroSeed)) {
      hit.object.getWorldPosition(this._worldHit);
      this.rig.setHoverTarget(this._worldHit, isHeroSeed ? 1.15 : 0.92);
      this.rig.hoverRing.lookAt(this.camera.position);
      this.renderer.domElement.style.cursor = 'pointer';
    } else if (this.tool === 'macro') {
      this.rig.setHoverTarget(hit.point, 0.72);
      this.rig.hoverRing.lookAt(this.camera.position);
      this.renderer.domElement.style.cursor = 'pointer';
    } else if (this.tool === 'abrir') {
      this.rig.setHoverTarget(null);
      this.renderer.domElement.style.cursor = this.targetOpen > 0.25 ? 'ew-resize' : 'pointer';
    } else {
      this.rig.setHoverTarget(null);
      this.renderer.domElement.style.cursor = 'grab';
    }
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const wasDraggingHalf = this.pointerDraggingHalf !== 0;
    this.pointerDraggingHalf = 0;
    this.controls.enabled = true;

    if (!this.ready || this.contextLost || !this.rig) return;

    const dist = Math.hypot(
      event.clientX - this.pointerDownPos.x,
      event.clientY - this.pointerDownPos.y,
    );

    if (wasDraggingHalf && dist >= 6) {
      this.statusMessage = 'Metade girada — arraste no fundo para orbitar a câmera.';
      this.emitState();
      return;
    }

    // Tap / click without drag
    if (dist < 6) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      ) {
        return;
      }

      this.updateNdc(event.clientX, event.clientY);
      const hit = this.raycastPickables();
      if (!hit) return;

      const clusterId = hit.object.userData.clusterId as number | undefined;
      const isHeroSeed = Boolean(hit.object.userData.isHeroSeed);
      const layerId = hit.object.userData.layerId as AnatomicalLayerId | undefined;

      if (this.tool === 'abrir') {
        this.toggleOpen();
      } else if (this.tool === 'separar') {
        if (isHeroSeed) {
          this.toggleSeedMucilage();
        } else if (clusterId !== undefined) {
          this.toggleCluster(clusterId);
        } else if (this.targetOpen < 0.4) {
          this.setOpenProgress(0.95);
        } else {
          this.separateNextCluster();
        }
      } else if (this.tool === 'macro' && layerId) {
        this.inspectLayer(layerId);
      }
    }
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    switch (key) {
      case '1':
        this.setTool('abrir');
        break;
      case '2':
        this.setTool('separar');
        break;
      case '3':
        this.setTool('macro');
        break;
      case 'o':
      case ' ':
        event.preventDefault();
        this.toggleOpen();
        break;
      case '[':
        this.rotateHalf('left', 0.45);
        break;
      case ']':
        this.rotateHalf('right', 0.45);
        break;
      case 's':
        this.separateNextCluster();
        break;
      case 'i':
        this.toggleIsolateSeed();
        break;
      case 'l':
        this.cycleLighting();
        break;
      case 'c':
        this.setContemplativeMode(!this.contemplativeMode);
        break;
      case 'p':
        this.setPaused(!this.paused);
        break;
      case 'r':
        this.resetScene();
        break;
      case 'arrowleft':
        this.nudgeOrbit(-0.16, 0);
        break;
      case 'arrowright':
        this.nudgeOrbit(0.16, 0);
        break;
      case 'arrowup':
        this.nudgeOrbit(0, -0.1);
        break;
      case 'arrowdown':
        this.nudgeOrbit(0, 0.1);
        break;
      case '+':
      case '=':
        this.nudgeZoom(0.88);
        break;
      case '-':
      case '_':
        this.nudgeZoom(1.14);
        break;
      default:
        break;
    }
  };

  private nudgeOrbit(deltaTheta: number, deltaPhi: number): void {
    this.cameraFlightActive = false;
    this._camOffset.copy(this.camera.position).sub(this.controls.target);
    this._spherical.setFromVector3(this._camOffset);
    this._spherical.theta += deltaTheta;
    this._spherical.phi = THREE.MathUtils.clamp(
      this._spherical.phi + deltaPhi,
      this.controls.minPolarAngle,
      this.controls.maxPolarAngle,
    );
    this._camOffset.setFromSpherical(this._spherical);
    this.camera.position.copy(this.controls.target).add(this._camOffset);
    this.controls.update();
  }

  private nudgeZoom(factor: number): void {
    this.cameraFlightActive = false;
    this._camOffset.copy(this.camera.position).sub(this.controls.target);
    const len = THREE.MathUtils.clamp(
      this._camOffset.length() * factor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    this._camOffset.setLength(len);
    this.camera.position.copy(this.controls.target).add(this._camOffset);
    this.controls.update();
  }

  // === PUBLIC INTERACTIVE COMMANDS ===

  public setTool(tool: ToolMode): void {
    this.tool = tool;
    if (tool === 'separar' && this.targetOpen < 0.72) {
      this.targetOpen = 0.95;
      this.audio.playFruitSection(true);
      this.statusMessage =
        'Fruto aberto — toque nas porções de polpa para transferir à placa de vidro ou isole uma semente.';
    } else if (tool === 'separar') {
      this.statusMessage =
        'Toque em um cacho de polpa para separar na placa de vidro ou isole uma semente.';
    } else if (tool === 'macro') {
      this.statusMessage =
        'Escolha um ponto de vista macro ou toque em qualquer camada do fruto para inspecionar.';
    } else {
      this.statusMessage =
        this.targetOpen > 0.25
          ? 'Arraste sobre uma metade para girá-la, ou ajuste a abertura reversível.'
          : 'Toque no fruto ou deslize Abertura para abrir o corte reversível.';
    }
    this.refreshShadows();
    this.emitState();
  }

  public setOpenProgress(value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    const wasClosed = this.targetOpen < 0.15;
    const willBeClosed = clamped < 0.15;
    this.targetOpen = clamped;

    // When closing completely, smoothly return separated clusters & isolated seed back inside
    if (clamped < 0.15 && this.rig) {
      let returnedAny = false;
      this.rig.pulpClusters.forEach((c) => {
        if (c.separated) {
          c.separated = false;
          returnedAny = true;
        }
      });
      if (this.seedIsolated) {
        this.seedIsolated = false;
        returnedAny = true;
      }
      this.targetLeftSpin = 0;
      this.targetRightSpin = 0;
      if (returnedAny) {
        this.statusMessage = 'Porções reunidas ao fechar o corte reversível.';
      }
    }

    if (wasClosed && !willBeClosed) {
      this.audio.playFruitSection(true);
      this.statusMessage = 'Corte reversível aberto — exocarpo, mesocarpo branco e polpa expostos.';
    } else if (!wasClosed && willBeClosed) {
      this.audio.playFruitSection(false);
      this.statusMessage = 'Fruto fechado — observe a casca porosa e o pedúnculo.';
    }

    this.refreshShadows();
    this.emitState();
  }

  public toggleOpen(): void {
    if (this.targetOpen < 0.5) {
      this.setOpenProgress(1);
    } else {
      this.setOpenProgress(0);
    }
  }

  public rotateHalf(which: 'left' | 'right' | 'both', delta = Math.PI * 0.35): void {
    if (this.targetOpen < 0.35) {
      this.targetOpen = 0.95;
      this.audio.playFruitSection(true);
    }
    if (which === 'left' || which === 'both') {
      this.targetLeftSpin += delta;
    }
    if (which === 'right' || which === 'both') {
      this.targetRightSpin -= delta;
    }
    this.statusMessage = 'Metades giradas — observe a espessura do albedo e a cavidade interna.';
    this.refreshShadows();
    this.emitState();
  }

  public toggleCluster(clusterId: number): void {
    if (!this.rig) return;
    if (this.targetOpen < 0.55) {
      this.targetOpen = 0.95;
    }
    const cluster = this.rig.pulpClusters.find((c) => c.id === clusterId);
    if (!cluster) return;
    cluster.separated = !cluster.separated;
    this.audio.playPulpSeparate(cluster.separated);
    this.statusMessage = cluster.separated
      ? 'Porção de polpa transferida para a placa de vidro de relógio.'
      : 'Porção de polpa devolvida à cavidade do fruto.';
    this.refreshShadows();
    this.emitState();
  }

  public separateNextCluster(): void {
    if (!this.rig) return;
    if (this.targetOpen < 0.65) {
      this.targetOpen = 0.95;
      this.audio.playFruitSection(true);
    }
    const next = this.rig.pulpClusters.find((c) => !c.separated);
    if (next) {
      next.separated = true;
      this.audio.playPulpSeparate(true);
      const count = this.rig.pulpClusters.filter((c) => c.separated).length;
      this.statusMessage = `Porção ${count} de ${this.rig.pulpClusters.length} separada sobre o vidro de relógio.`;
    } else {
      this.statusMessage = 'Todas as porções já estão na placa de vidro. Use Reunir para devolvê-las.';
    }
    this.refreshShadows();
    this.emitState();
  }

  public gatherAllPulp(): void {
    if (!this.rig) return;
    this.rig.pulpClusters.forEach((c) => {
      c.separated = false;
    });
    this.seedIsolated = false;
    this.audio.playPulpSeparate(false);
    this.statusMessage = 'Polpa e semente devolvidas à cavidade original.';
    this.refreshShadows();
    this.emitState();
  }

  public toggleIsolateSeed(): void {
    if (!this.rig) return;
    if (!this.seedIsolated && this.targetOpen < 0.65) {
      this.targetOpen = 0.95;
    }
    this.seedIsolated = !this.seedIsolated;
    this.audio.playGlassSeedTap();

    if (this.seedIsolated) {
      this.activeLayer = 'semente';
      this.flyToPreset('semente');
      this.statusMessage =
        'Semente isolada sobre o vidro — alterne Mucilagem ou Transiluminação para inspecionar a testa úmida.';
    } else {
      this.statusMessage = 'Semente retornada ao interior da cavidade.';
    }
    this.refreshShadows();
    this.emitState();
  }

  public toggleSeedMucilage(): void {
    if (!this.rig) return;
    if (!this.seedIsolated) {
      this.toggleIsolateSeed();
      return;
    }
    this.seedMucilageVisible = !this.seedMucilageVisible;
    this.rig.heroSeedMucilage.visible = this.seedMucilageVisible;
    this.audio.playPulpSeparate(this.seedMucilageVisible);
    this.statusMessage = this.seedMucilageVisible
      ? 'Arilo mucilaginoso visível envolvendo a semente isolada.'
      : 'Mucilagem recolhida — testa escura foveolada exposta em detalhe.';
    this.emitState();
  }

  public setLightingPreset(preset: LightingPresetId): void {
    if (this.lightingPreset === preset) return;
    this.lightingPreset = preset;
    this.lighting?.setPreset(preset, this.reducedMotion);
    this.audio.playLightSwitch();
    const info = LIGHTING_PRESETS.find((p) => p.id === preset);
    if (info) {
      this.statusMessage = `Iluminação: ${info.label} — ${info.purpose}`;
    }
    this.emitState();
  }

  public cycleLighting(): void {
    const idx = LIGHTING_PRESETS.findIndex((p) => p.id === this.lightingPreset);
    const next = LIGHTING_PRESETS[(idx + 1) % LIGHTING_PRESETS.length];
    this.setLightingPreset(next.id);
  }

  public flyToPreset(preset: CameraPresetId): void {
    this.cameraPreset = preset;
    if ((preset === 'corte' || preset === 'polpa') && this.targetOpen < 0.75) {
      this.targetOpen = 0.96;
      this.audio.playFruitSection(true);
    }
    if (preset === 'semente' && !this.seedIsolated) {
      if (this.targetOpen < 0.75) this.targetOpen = 0.96;
      this.seedIsolated = true;
      this.audio.playGlassSeedTap();
    }

    const view = CAMERA_VIEWS[preset];
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const portraitBoost = width < height ? Math.min(10, (height / width - 1) * 9) : 0;

    if (this.reducedMotion) {
      this.camera.position.copy(view.position);
      this.controls.target.copy(view.target);
      this.camera.fov = view.fov + portraitBoost;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.cameraFlightActive = false;
    } else {
      this.flightPosTarget.copy(view.position);
      this.flightLookTarget.copy(view.target);
      this.flightFovTarget = view.fov + portraitBoost;
      this.cameraFlightActive = true;
    }

    this.refreshShadows();
    this.emitState();
  }

  public inspectLayer(layerId: AnatomicalLayerId): void {
    this.activeLayer = layerId;
    const info = ANATOMICAL_LAYERS.find((l) => l.id === layerId);
    if (!info) return;

    if (info.requiresOpen && this.targetOpen < 0.75) {
      this.targetOpen = 0.96;
      this.audio.playFruitSection(true);
    }
    if (layerId === 'semente' && !this.seedIsolated) {
      this.seedIsolated = true;
      this.audio.playGlassSeedTap();
    }
    this.flyToPreset(info.cameraPreset);
    this.statusMessage = `${info.name} (${info.botanicalTerm}, ${info.thicknessOrSize}).`;
    this.emitState();
  }

  public setQualityPreference(pref: QualityPreference): void {
    this.qualityPreference = pref;
    const nextEffective = pref === 'auto' ? this.detectedQuality : pref;
    this.effectiveQuality = nextEffective;
    this.lighting?.setQuality(nextEffective, this.isSoftwareGl);
    this.post?.setQuality(nextEffective);
    this.statusMessage =
      pref === 'auto'
        ? `Qualidade automática ativa (${this.detectedQuality}).`
        : `Qualidade ajustada para ${nextEffective}.`;
    this.refreshShadows();
    this.emitState();
  }

  public recoverInLightMode(): void {
    this.contextLost = false;
    this.setQualityPreference('leve');
    this.lighting?.regenerateEnvironment();
    this.refreshShadows();
    this.emitState();
  }

  public setContemplativeMode(enabled: boolean): void {
    this.contemplativeMode = enabled;
    this.statusMessage = enabled
      ? 'Modo contemplativo ativo — órbita suave para observação.'
      : 'Modo contemplativo desativado.';
    this.emitState();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.statusMessage = paused
      ? 'Renderização pausada.'
      : 'Renderização retomada.';
    if (!paused) {
      this.lastTickTime = performance.now();
    }
    this.emitState();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced && this.contemplativeMode) {
      this.contemplativeMode = false;
    }
    this.statusMessage = reduced
      ? 'Redução de movimento ativada — transições e partículas minimizadas.'
      : 'Movimento fluido restaurado.';
    this.emitState();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    this.audio.setEnabled(enabled);
    if (enabled) {
      this.audio.setVolume(this.audioVolume);
    }
    this.emitState();
  }

  public setAudioVolume(volume: number): void {
    this.audioVolume = Math.max(0, Math.min(1, volume));
    this.audio.setVolume(this.audioVolume);
    this.emitState();
  }

  public resetScene(): void {
    this.tool = 'abrir';
    this.targetOpen = 0;
    this.targetLeftSpin = 0;
    this.targetRightSpin = 0;
    this.seedIsolated = false;
    this.seedMucilageVisible = true;
    if (this.rig) {
      this.rig.heroSeedMucilage.visible = true;
      this.rig.pulpClusters.forEach((c) => {
        c.separated = false;
      });
    }
    this.activeLayer = null;
    this.contemplativeMode = false;
    this.paused = false;
    this.setLightingPreset('estudio');
    this.flyToPreset('editorial');
    this.statusMessage = 'Cena reiniciada para o enquadramento editorial inicial.';
    this.refreshShadows();
    this.emitState();
  }

  // === MAIN RENDER LOOP (SOFTWARE-WEBGL PACED & AUTO-PAUSED WHEN HIDDEN) ===

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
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
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(1 / 120, Math.min(0.08, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;

    if (this.tabHidden || this.offscreen || this.paused || this.contextLost) {
      this.frameId = window.setTimeout(() => this.tick(), 140);
      return;
    }

    const frameStart = performance.now();
    const dampLambda = this.reducedMotion ? 30 : 6.5;

    // 1. Smoothly damp specimen opening, half rotations, cluster arcs, and isolated seed
    let geometryMoved = false;
    const prevOpen = this.currentOpen;
    const prevL = this.currentLeftSpin;
    const prevR = this.currentRightSpin;
    const prevSeed = this.currentSeedIsolated;

    this.currentOpen = THREE.MathUtils.damp(this.currentOpen, this.targetOpen, dampLambda, rawDt);
    this.currentLeftSpin = THREE.MathUtils.damp(
      this.currentLeftSpin,
      this.targetLeftSpin,
      dampLambda + 1.5,
      rawDt,
    );
    this.currentRightSpin = THREE.MathUtils.damp(
      this.currentRightSpin,
      this.targetRightSpin,
      dampLambda + 1.5,
      rawDt,
    );
    this.currentSeedIsolated = THREE.MathUtils.damp(
      this.currentSeedIsolated,
      this.seedIsolated ? 1 : 0,
      dampLambda,
      rawDt,
    );

    if (
      Math.abs(this.currentOpen - prevOpen) > 0.0004 ||
      Math.abs(this.currentLeftSpin - prevL) > 0.0004 ||
      Math.abs(this.currentRightSpin - prevR) > 0.0004 ||
      Math.abs(this.currentSeedIsolated - prevSeed) > 0.0004
    ) {
      geometryMoved = true;
    }

    if (this.rig) {
      for (let i = 0; i < this.rig.pulpClusters.length; i++) {
        const c = this.rig.pulpClusters[i];
        const targetP = c.separated ? 1 : 0;
        const prevP = c.progress;
        c.progress = THREE.MathUtils.damp(c.progress, targetP, dampLambda, rawDt);
        if (Math.abs(c.progress - prevP) > 0.0004) {
          geometryMoved = true;
        }
      }

      this.elapsedSimTime += rawDt;
      this.rig.updateOpenState(
        this.currentOpen,
        this.currentLeftSpin,
        this.currentRightSpin,
        this.currentSeedIsolated,
        this.elapsedSimTime,
        this.elapsedSimTime,
        this.reducedMotion,
      );
    }

    // 2. Smooth camera flight
    if (this.cameraFlightActive) {
      const camLambda = 5.4;
      this.camera.position.lerp(this.flightPosTarget, 1 - Math.exp(-camLambda * rawDt));
      this.controls.target.lerp(this.flightLookTarget, 1 - Math.exp(-camLambda * rawDt));
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.flightFovTarget, camLambda, rawDt);
      this.camera.updateProjectionMatrix();

      if (
        this.camera.position.distanceTo(this.flightPosTarget) < 0.004 &&
        this.controls.target.distanceTo(this.flightLookTarget) < 0.004 &&
        Math.abs(this.camera.fov - this.flightFovTarget) < 0.06
      ) {
        this.camera.position.copy(this.flightPosTarget);
        this.controls.target.copy(this.flightLookTarget);
        this.camera.fov = this.flightFovTarget;
        this.camera.updateProjectionMatrix();
        this.cameraFlightActive = false;
      }
    } else if (this.contemplativeMode && !this.reducedMotion) {
      // Gentle contemplative slow orbit
      this.nudgeOrbit(rawDt * 0.14, 0);
    }

    this.controls.update();

    // 3. Smooth lighting transitions
    const lightMoving = this.lighting ? this.lighting.update(rawDt) : false;

    // 4. On-demand shadow map update
    if ((this.shadowsDirty || geometryMoved || lightMoving) && !this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowsDirty = false;
    }

    // 5. Render frame
    if (this.post && this.lighting) {
      this.post.render(this.lighting.currentGrading, this.elapsedSimTime, this.reducedMotion);
      const frameMs = performance.now() - frameStart;
      this.post.stepDynamicScale(frameMs);
    }

    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('pointerdown', this.handlePointerDown);
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.controls?.removeEventListener('start', this.handleControlsStart);
    this.controls?.dispose();
    this.intersectionObserver?.disconnect();
    this.resizeObserver?.disconnect();

    this.rig?.dispose();
    this.textures?.dispose();
    this.lighting?.dispose();
    this.post?.dispose();
    this.audio.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (canvas && canvas.parentElement === this.container) {
        this.container.removeChild(canvas);
      }
    }
  }
}

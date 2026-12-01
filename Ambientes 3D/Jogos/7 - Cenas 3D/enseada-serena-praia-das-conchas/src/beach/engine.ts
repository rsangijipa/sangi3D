import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BeachAudio } from './audio';
import { CoastalParticles, SandIndicatorRing, SkySystem } from './effects';
import { LIGHT_PRESETS, LightingSystem } from './lighting';
import { BeachModelFactory } from './model';
import { BeachComposer, detectQuality, PIXEL_BUDGET } from './postprocessing';
import { SandSnapshot, SandSystem } from './sand';
import {
  CameraPresetId,
  CollectionState,
  createInitialCollection,
  EngineStatus,
  LightPresetId,
  QualityLevel,
  QualityPreference,
  SelectedObjectInfo,
  SensorySettings,
  SPECIMEN_LIST,
  SPECIMENS,
  SpecimenTypeId,
  ToolMode,
} from './types';
import { computeSwashPhase, WaterSystem } from './water';

interface BeachItem {
  id: string;
  typeId: SpecimenTypeId;
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  drifting: boolean;
  driftVx: number;
  driftVz: number;
  popAnim: number; // 0..1 gentle spawn/place spring
  inWater: boolean;
  grounded: boolean;
}

type UndoEntry =
  | { kind: 'sand'; snapshot: SandSnapshot }
  | {
      kind: 'collect';
      itemData: {
        id: string;
        typeId: SpecimenTypeId;
        x: number;
        z: number;
        rotY: number;
        scale: number;
      };
    }
  | { kind: 'place'; itemId: string; typeId: SpecimenTypeId }
  | {
      kind: 'move';
      itemId: string;
      prevX: number;
      prevZ: number;
      prevRotY: number;
    }
  | { kind: 'batch-place'; items: Array<{ id: string; typeId: SpecimenTypeId }> };

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPose> = {
  geral: {
    pos: new THREE.Vector3(0.4, 5.2, 11.4),
    target: new THREE.Vector3(0, 0.35, 1.4),
  },
  beira: {
    pos: new THREE.Vector3(-4.6, 1.55, 3.8),
    target: new THREE.Vector3(1.2, 0.12, -0.4),
  },
  perto: {
    pos: new THREE.Vector3(1.8, 1.45, 5.8),
    target: new THREE.Vector3(0.1, 0.42, 3.3),
  },
  cima: {
    pos: new THREE.Vector3(0.0, 10.6, 5.6),
    target: new THREE.Vector3(0.0, 0.25, 2.5),
  },
};

function nextFrameNonBlocking(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(finish);
    window.setTimeout(finish, 48);
  });
}

// Reusable scratch math objects (zero per-frame GC allocation)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _rotYQuat = new THREE.Quaternion();
const _pointerNDC = new THREE.Vector2();

const STORAGE_COLLECTION_KEY = 'enseada-serena:colecao:v1';

export class BeachEngine {
  private readonly container: HTMLElement;
  private readonly onStatusChange: (status: EngineStatus) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private composer!: BeachComposer;

  private sand!: SandSystem;
  private water!: WaterSystem;
  private sky!: SkySystem;
  private lighting!: LightingSystem;
  private particles!: CoastalParticles;
  private modelFactory!: BeachModelFactory;
  private audio: BeachAudio;

  private hoverRing!: SandIndicatorRing;
  private selectRing!: SandIndicatorRing;
  private brushRing!: SandIndicatorRing;

  private readonly itemsGroup = new THREE.Group();
  private readonly items = new Map<string, BeachItem>();
  private readonly raycaster = new THREE.Raycaster();

  private readonly gpuInfo = detectQuality();
  private activeQuality: QualityLevel;
  private settings: SensorySettings;

  // Engine interactive state
  private activeTool: ToolMode = 'explore';
  private brushSize: 'small' | 'medium' | 'large' = 'medium';
  private activePlaceType: SpecimenTypeId = 'vieira-coral';
  private lightPreset: LightPresetId = 'manha';
  private cameraPreset: CameraPresetId = 'geral';
  private selectedId: string | null = null;
  private viewingFromObject = false;
  private savedCameraBeforePOV: CameraPose | null = null;
  private statusMessage = 'Toque nas conchas para recolher ou escolha uma ferramenta para brincar na areia.';
  private collection: CollectionState;
  private thumbnails: Partial<Record<SpecimenTypeId, string>> = {};
  private undoStack: UndoEntry[] = [];

  // Animation & timing
  private disposed = false;
  private initialized = false;
  private contextLost = false;
  private isTabHidden = false;
  private isOffscreen = false;
  private frameId = 0;
  private elapsedTime = 0;
  private lastTimestamp = 0;
  private swashAccum = 0;
  private tideSpawnTimer = 0;
  private shadowNeedsUpdate = true;
  private readonly windUniform = { value: 0 };

  // Dynamic resolution adaptation
  private adaptiveScale = 1.0;
  private frameTimeAvg = 16.0;
  private adaptCooldown = 0;

  // Camera transition state
  private camFlyActive = false;
  private readonly camTargetPos = new THREE.Vector3();
  private readonly camTargetLook = new THREE.Vector3();

  // Pointer & drag interaction state
  private pointerDown = false;
  private pointerMoved = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private activePointerId = -1;
  private draggingItem: BeachItem | null = null;
  private dragStartPos = { x: 0, z: 0, rotY: 0 };
  private lastBrushPos: THREE.Vector3 | null = null;
  private strokeSandSnap: SandSnapshot | null = null;
  private lastHoverCheck = 0;
  private itemCounter = 1;

  // Observers & listeners cleanup
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: SensorySettings,
    onStatusChange: (status: EngineStatus) => void
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onStatusChange = onStatusChange;
    this.activeQuality =
      initialSettings.qualityPref === 'auto'
        ? this.gpuInfo.detectedQuality
        : initialSettings.qualityPref;
    this.collection = this.loadSavedCollection();
    this.audio = new BeachAudio(this.settings);
  }

  private loadSavedCollection(): CollectionState {
    try {
      const raw = localStorage.getItem(STORAGE_COLLECTION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CollectionState;
        if (parsed && parsed.counts && parsed.discovered) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return createInitialCollection();
  }

  private saveCollection(): void {
    try {
      localStorage.setItem(STORAGE_COLLECTION_KEY, JSON.stringify(this.collection));
    } catch {
      // Ignore storage errors
    }
  }

  public async init(): Promise<void> {
    this.emitStatus(true, 10, 'Preparando a brisa da enseada…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 1. WebGLRenderer (no native antialias when EffectComposer handles MSAA)
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !this.gpuInfo.isSoftwareGl && this.activeQuality !== 'leve';
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width || window.innerWidth);
    const height = Math.max(1, rect.height || window.innerHeight);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.15, 160);
    camera.position.copy(CAMERA_PRESETS.geral.pos);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(CAMERA_PRESETS.geral.target);
    controls.enableDamping = !this.gpuInfo.isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.enablePan = true;
    controls.panSpeed = 0.65;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.8;
    controls.minDistance = 1.6;
    controls.maxDistance = 18.5;
    controls.minPolarAngle = 0.14;
    controls.maxPolarAngle = Math.PI * 0.468;
    controls.addEventListener('start', () => {
      this.camFlyActive = false;
    });
    controls.update();
    this.controls = controls;

    // Context loss handling
    renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.emitStatus(true, 28, 'Peneirando a areia dourada…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 2. Procedural Sand Terrain
    const texSize = this.activeQuality === 'cinema' ? 512 : 256;
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.sand = new SandSystem(texSize, maxAniso);
    scene.add(this.sand.group);

    this.emitStatus(true, 48, 'Acalmando as ondas cristalinas…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 3. Crystal Ocean Water & Dynamic Sky & Lighting
    this.water = new WaterSystem();
    scene.add(this.water.mesh);

    this.sky = new SkySystem();
    scene.add(this.sky.mesh);

    this.lighting = new LightingSystem(scene, this.lightPreset);
    this.lighting.setBrightness(this.settings.brightness);
    this.applyShadowTier();

    this.particles = new CoastalParticles();
    scene.add(this.particles.group);

    this.emitStatus(true, 68, 'Moldando conchas, pedras e estrelas-do-mar…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 4. Procedural 3D Models, Cove Boulders, Swaying Palms & Grass
    this.modelFactory = new BeachModelFactory(texSize, maxAniso);
    const coastalScenery = this.modelFactory.createCoastalScenery(
      (x, z) => this.sand.getHeightAt(x, z),
      this.windUniform
    );
    scene.add(coastalScenery);

    scene.add(this.itemsGroup);

    // Visual rings on the sand
    this.hoverRing = new SandIndicatorRing('#ffffff', 0.84, 1.0);
    this.selectRing = new SandIndicatorRing('#0d858e', 0.8, 1.0);
    this.brushRing = new SandIndicatorRing('#d97a4a', 0.86, 1.0);
    scene.add(this.hoverRing.mesh, this.selectRing.mesh, this.brushRing.mesh);

    // Populate initial cozy cove treasures & gentle drifting items
    this.populateInitialBeachItems();

    this.emitStatus(true, 84, 'Preparando reflexos e miniaturas da coleção…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 5. Scene-derived PMREM environment reflections & 3D rendered collection thumbnails
    this.lighting.rebuildPMREM(renderer, scene);
    this.thumbnails = this.modelFactory.renderThumbnails(renderer);

    // 6. Post-processing composer & sizing
    this.composer = new BeachComposer(
      renderer,
      scene,
      camera,
      this.activeQuality,
      this.gpuInfo.isSoftwareGl
    );
    this.applyCanvasResolution();

    // Sync initial lighting uniforms across sky, water, sand, and composer
    this.syncUniforms(0);

    // Pre-compile shaders cleanly before first visible frame (skip on software GL)
    if (!this.gpuInfo.isSoftwareGl && typeof renderer.compileAsync === 'function') {
      try {
        await renderer.compileAsync(scene, camera);
      } catch {
        renderer.compile(scene, camera);
      }
    }

    if (this.disposed) return;

    this.refreshShadows();
    this.bindEvents();
    this.initialized = true;
    this.lastTimestamp = performance.now();

    this.emitStatus(false, 100, '');
    this.scheduleNextFrame();
  }

  private populateInitialBeachItems(): void {
    // Clear existing items if resetting
    for (const item of this.items.values()) {
      this.itemsGroup.remove(item.group);
    }
    this.items.clear();
    this.selectedId = null;

    // Carefully placed cozy shoreline & dry-sand treasures (zero overlaps, harmonious layout)
    const shorePlacements: Array<[SpecimenTypeId, number, number, number, boolean]> = [
      // Dry & damp playable beach shells and starfish
      ['vieira-coral', -2.6, 3.2, 0.4, false],
      ['vieira-coral', 2.4, 2.3, -1.1, false],
      ['buzio-espiral', -0.9, 4.1, 0.8, false],
      ['buzio-espiral', 3.7, 3.9, 2.2, false],
      ['caramujo-perola', 0.9, 2.9, -0.5, false],
      ['caramujo-perola', -4.2, 3.8, 1.5, false],
      ['concha-marfim', 1.6, 4.8, 0.2, false],
      ['concha-marfim', -3.4, 2.2, 2.7, false],
      ['estrela-coral', -1.8, 2.4, 0.6, false],
      ['estrela-areia', 2.9, 3.1, 1.8, false],
      ['estrela-rosa', -0.2, 1.85, -0.4, false],
      ['seixo-rio', -4.8, 4.6, 0.3, false],
      ['seixo-rio', -4.4, 4.9, 1.4, false],
      ['seixo-rio', 4.6, 4.4, 0.9, false],
      ['seixo-rio', 5.0, 4.1, 2.1, false],
      ['madeira-deriva', -5.4, 5.4, 0.45, false],
      ['madeira-deriva', 4.8, 5.8, -0.5, false],
      ['vidro-marinho', 0.5, 2.0, 0.3, false],
      ['vidro-marinho', -2.1, 1.7, 1.9, false],
      // Gently drifting / floating treasures carried in by the turquoise waves!
      ['vieira-coral', -3.6, -1.3, 0.5, true],
      ['madeira-deriva', 1.4, -2.4, 0.2, true],
      ['estrela-coral', 3.2, -0.7, 1.2, true],
      ['buzio-espiral', -0.8, -1.8, 2.1, true],
      ['vidro-marinho', 2.1, -0.35, 0.8, true],
    ];

    for (const [typeId, x, z, rotY, drifting] of shorePlacements) {
      this.spawnItem(typeId, x, z, rotY, drifting, false);
    }
  }

  private spawnItem(
    typeId: SpecimenTypeId,
    x: number,
    z: number,
    rotY = Math.random() * Math.PI * 2,
    drifting = false,
    withPop = true,
    forcedId?: string
  ): BeachItem {
    const id = forcedId || `item-${this.itemCounter++}`;
    const scaleJitter = 0.92 + ((this.itemCounter * 37) % 17) * 0.01;
    const group = this.modelFactory.createSpecimenMesh(typeId, scaleJitter, true);
    group.userData.itemId = id;
    group.traverse((child) => {
      child.userData.itemId = id;
    });

    const groundY = this.sand.getHeightAt(x, z);
    const waveY = this.water.getWaveHeightAt(x, z, this.elapsedTime);
    const inWater = waveY > groundY + 0.02;
    const y = drifting && inWater ? waveY - 0.02 : groundY;

    group.position.set(x, y, z);
    this.orientGroupToSurface(group, x, z, rotY, drifting && inWater);

    this.itemsGroup.add(group);

    const item: BeachItem = {
      id,
      typeId,
      group,
      x,
      y,
      z,
      rotY,
      scale: scaleJitter,
      drifting,
      driftVx: (Math.random() - 0.5) * 0.14,
      driftVz: 0.06 + Math.random() * 0.08,
      popAnim: withPop ? 0.01 : 1.0,
      inWater,
      grounded: !drifting,
    };

    this.items.set(id, item);
    this.refreshShadows();
    return item;
  }

  private orientGroupToSurface(
    group: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    floating: boolean
  ): void {
    if (floating) {
      const tiltX = Math.sin(this.elapsedTime * 1.4 + x) * 0.12;
      const tiltZ = Math.cos(this.elapsedTime * 1.2 + z) * 0.12;
      group.rotation.set(tiltX, rotY, tiltZ);
    } else {
      this.sand.getNormalAt(x, z, _v1);
      _quat.setFromUnitVectors(_up, _v1);
      _rotYQuat.setFromAxisAngle(_up, rotY);
      group.quaternion.copy(_quat).multiply(_rotYQuat);
    }
  }

  // ==================== PUBLIC CONTROLS API ====================

  public setTool(tool: ToolMode): void {
    this.audio.unlock();
    this.activeTool = tool;
    this.brushRing.hide();
    if (tool !== 'explore') {
      this.selectItem(null);
    }

    const hints: Record<ToolMode, string> = {
      explore: 'Toque nas conchas para recolher ou arraste para montar sua composição.',
      draw: 'Arraste sobre a areia para desenhar sulcos e caminhos suaves.',
      sculpt: 'Arraste na areia para levantar montinhos e pequenas dunas.',
      dig: 'Arraste para cavar buraquinhos e pequenas poças na areia.',
      wet: 'Toque ou arraste para molhar a areia e criar ondinhas na água.',
      place: `Toque na areia para colocar: ${SPECIMENS[this.activePlaceType].name}.`,
    };
    this.statusMessage = hints[tool];
    this.audio.speakHint(this.statusMessage);
    this.emitCurrentStatus();
  }

  public setBrushSize(size: 'small' | 'medium' | 'large'): void {
    this.brushSize = size;
    this.emitCurrentStatus();
  }

  public startPlacingSpecimen(typeId: SpecimenTypeId): void {
    this.audio.unlock();
    this.activePlaceType = typeId;
    this.activeTool = 'place';
    this.selectItem(null);
    this.statusMessage = `Toque na areia para colocar ${SPECIMENS[typeId].name}.`;
    this.audio.speakHint(this.statusMessage);
    this.emitCurrentStatus();
  }

  public setLightPreset(presetId: LightPresetId): void {
    this.audio.unlock();
    this.lightPreset = presetId;
    this.lighting.transitionTo(presetId);
    const label = LIGHT_PRESETS[presetId].label;
    this.statusMessage = `Luz mudando suavemente para ${label}.`;
    this.audio.speakHint(this.statusMessage);
    this.emitCurrentStatus();
  }

  public flyToCameraPreset(presetId: CameraPresetId): void {
    this.audio.unlock();
    if (this.viewingFromObject) {
      this.exitViewFromObject(false);
    }
    this.cameraPreset = presetId;
    const pose = CAMERA_PRESETS[presetId];
    this.camTargetPos.copy(pose.pos);
    this.camTargetLook.copy(pose.target);
    this.camFlyActive = true;
    this.emitCurrentStatus();
  }

  public updateSettings(next: SensorySettings): void {
    const prevQualityPref = this.settings.qualityPref;
    this.settings = { ...next };

    this.audio.updateSettings(next);
    this.lighting.setBrightness(next.brightness);

    if (prevQualityPref !== next.qualityPref) {
      const targetQ: QualityLevel =
        next.qualityPref === 'auto' ? this.gpuInfo.detectedQuality : next.qualityPref;
      this.applyQualityLevel(targetQ);
    }

    this.emitCurrentStatus();
  }

  public applyQualityLevel(level: QualityLevel): void {
    this.activeQuality = level;
    this.adaptiveScale = 1.0;
    this.applyShadowTier();
    if (this.composer) {
      this.composer.rebuild(level);
      this.applyCanvasResolution();
      this.syncUniforms(this.elapsedTime);
    }
    this.refreshShadows();
    this.emitCurrentStatus();
  }

  private applyShadowTier(): void {
    const enableShadows = !this.gpuInfo.isSoftwareGl && this.activeQuality !== 'leve';
    this.renderer.shadowMap.enabled = enableShadows;
    const mapSize = this.activeQuality === 'cinema' ? 2048 : 1024;
    this.lighting.setShadowQuality(mapSize, enableShadows);
  }

  public selectItem(id: string | null): void {
    if (this.viewingFromObject && id !== this.selectedId) {
      this.exitViewFromObject(false);
    }
    this.selectedId = id;
    if (!id) {
      this.selectRing.hide();
    } else {
      const item = this.items.get(id);
      if (item) {
        this.selectRing.showAt(item.x, item.y, item.z, 0.36 * item.scale);
      }
    }
    this.emitCurrentStatus();
  }

  public rotateSelected(deltaRad = Math.PI / 4): void {
    if (!this.selectedId) return;
    const item = this.items.get(this.selectedId);
    if (!item) return;
    this.pushUndo({
      kind: 'move',
      itemId: item.id,
      prevX: item.x,
      prevZ: item.z,
      prevRotY: item.rotY,
    });
    item.rotY += deltaRad;
    this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, item.drifting && item.inWater);
    this.audio.playSpecimenSound(SPECIMENS[item.typeId].soundTimbre, false);
    this.refreshShadows();
    this.emitCurrentStatus();
  }

  public playSelectedSound(): void {
    if (!this.selectedId) return;
    const item = this.items.get(this.selectedId);
    if (!item) return;
    const def = SPECIMENS[item.typeId];
    this.audio.playSpecimenSound(def.soundTimbre, true);
    item.popAnim = 0.25;
    this.statusMessage = `${def.name}: ${def.shortDesc}`;
    this.audio.speakHint(`${def.name}. ${def.shortDesc}`);
    this.emitCurrentStatus();
  }

  public collectSelected(): void {
    if (!this.selectedId) return;
    const item = this.items.get(this.selectedId);
    if (!item) return;

    if (this.viewingFromObject) {
      this.exitViewFromObject(false);
    }

    const def = SPECIMENS[item.typeId];
    this.pushUndo({
      kind: 'collect',
      itemData: {
        id: item.id,
        typeId: item.typeId,
        x: item.x,
        z: item.z,
        rotY: item.rotY,
        scale: item.scale,
      },
    });

    this.itemsGroup.remove(item.group);
    this.items.delete(item.id);
    this.selectedId = null;
    this.selectRing.hide();

    const wasNew = !this.collection.discovered[item.typeId];
    this.collection = {
      counts: {
        ...this.collection.counts,
        [item.typeId]: (this.collection.counts[item.typeId] || 0) + 1,
      },
      discovered: {
        ...this.collection.discovered,
        [item.typeId]: true,
      },
      totalCollected: this.collection.totalCollected + 1,
    };
    this.saveCollection();

    this.audio.playSpecimenSound(def.soundTimbre, true);
    this.statusMessage = wasNew
      ? `Nova descoberta! ${def.name} guardada na coleção.`
      : `${def.name} guardada na sua coleção.`;
    this.audio.speakHint(this.statusMessage);
    this.refreshShadows();
    this.emitCurrentStatus();
  }

  public toggleViewFromSelected(): void {
    if (this.viewingFromObject) {
      this.exitViewFromObject(true);
      return;
    }
    if (!this.selectedId) return;
    const item = this.items.get(this.selectedId);
    if (!item) return;

    this.savedCameraBeforePOV = {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
    };
    this.viewingFromObject = true;

    // Hide the item itself and tighten near clipping plane so the beach feels miniature & intimate
    item.group.visible = false;
    this.selectRing.hide();
    this.camera.near = 0.04;
    this.camera.updateProjectionMatrix();

    // Eye height of the shell/starfish looking gently toward the sparkling sea
    const eyeY = item.y + 0.22;
    this.camTargetPos.set(item.x, eyeY, item.z + 0.04);
    const lookAngle = Math.sin(item.rotY) * 0.45;
    this.camTargetLook.set(item.x + lookAngle * 3.5, eyeY - 0.04, item.z - 4.2);
    this.camFlyActive = true;

    const def = SPECIMENS[item.typeId];
    this.statusMessage = `Olhando a praia do lugar de ${def.name}.`;
    this.audio.speakHint(this.statusMessage);
    this.emitCurrentStatus();
  }

  public exitViewFromObject(flyBack = true): void {
    if (!this.viewingFromObject) return;
    if (this.selectedId) {
      const item = this.items.get(this.selectedId);
      if (item) {
        item.group.visible = true;
        this.selectRing.showAt(item.x, item.y, item.z, 0.36 * item.scale);
      }
    }
    this.viewingFromObject = false;
    this.camera.near = 0.15;
    this.camera.updateProjectionMatrix();

    if (flyBack && this.savedCameraBeforePOV) {
      this.camTargetPos.copy(this.savedCameraBeforePOV.pos);
      this.camTargetLook.copy(this.savedCameraBeforePOV.target);
      this.camFlyActive = true;
    }
    this.savedCameraBeforePOV = null;
    this.statusMessage = 'De volta à vista da enseada.';
    this.emitCurrentStatus();
  }

  /**
   * Builds a gentle spiral mandala composition on dry sand using items from the user's collection.
   */
  public arrangeSpiralComposition(): void {
    this.audio.unlock();
    const available: SpecimenTypeId[] = [];
    for (const def of SPECIMEN_LIST) {
      const count = this.collection.counts[def.id] || 0;
      const take = Math.min(count, 3);
      for (let i = 0; i < take; i++) {
        available.push(def.id);
      }
      if (available.length >= 10) break;
    }

    if (available.length === 0) {
      this.statusMessage = 'Recolha algumas conchas ou pedras primeiro para montar uma composição.';
      this.audio.speakHint(this.statusMessage);
      this.emitCurrentStatus();
      return;
    }

    const centerX = 0.0;
    const centerZ = 4.6;
    const placedBatch: Array<{ id: string; typeId: SpecimenTypeId }> = [];
    const nextCounts = { ...this.collection.counts };

    available.forEach((typeId, idx) => {
      const angle = idx * 0.88;
      const radius = idx === 0 ? 0 : 0.42 + idx * 0.16;
      const x = centerX + Math.cos(angle) * radius;
      const z = centerZ + Math.sin(angle) * radius * 0.85;
      const item = this.spawnItem(typeId, x, z, angle + Math.PI * 0.5, false, true);
      this.sand.stampImprint(x, z, 0.26, 0.028);
      placedBatch.push({ id: item.id, typeId });
      nextCounts[typeId] = Math.max(0, (nextCounts[typeId] || 0) - 1);
    });

    this.collection = {
      ...this.collection,
      counts: nextCounts,
      totalCollected: Object.values(nextCounts).reduce((a, b) => a + b, 0),
    };
    this.saveCollection();
    this.pushUndo({ kind: 'batch-place', items: placedBatch });
    this.audio.playSpecimenSound('shell', true);

    // Gently frame the new sand spiral
    this.camTargetPos.set(0.2, 3.2, 8.2);
    this.camTargetLook.set(centerX, 0.5, centerZ);
    this.camFlyActive = true;
    this.statusMessage = 'Composição em espiral criada na areia! Toque nas peças para ajustar.';
    this.audio.speakHint(this.statusMessage);
    this.refreshShadows();
    this.emitCurrentStatus();
  }

  public undo(): void {
    this.audio.unlock();
    const entry = this.undoStack.pop();
    if (!entry) return;

    if (entry.kind === 'sand') {
      this.sand.restoreSnapshot(entry.snapshot);
      // Re-seat grounded objects onto restored sand surface
      for (const item of this.items.values()) {
        if (!item.drifting) {
          item.y = this.sand.getHeightAt(item.x, item.z);
          item.group.position.y = item.y;
          this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, false);
        }
      }
      this.statusMessage = 'Traço na areia desfeito.';
    } else if (entry.kind === 'collect') {
      const d = entry.itemData;
      this.spawnItem(d.typeId, d.x, d.z, d.rotY, false, true, d.id);
      const nextCount = Math.max(0, (this.collection.counts[d.typeId] || 0) - 1);
      this.collection = {
        ...this.collection,
        counts: { ...this.collection.counts, [d.typeId]: nextCount },
        totalCollected: Math.max(0, this.collection.totalCollected - 1),
      };
      this.saveCollection();
      this.statusMessage = `${SPECIMENS[d.typeId].name} voltou para a areia.`;
    } else if (entry.kind === 'place') {
      const item = this.items.get(entry.itemId);
      if (item) {
        this.itemsGroup.remove(item.group);
        this.items.delete(item.id);
        if (this.selectedId === item.id) {
          this.selectedId = null;
          this.selectRing.hide();
        }
      }
      this.collection = {
        ...this.collection,
        counts: {
          ...this.collection.counts,
          [entry.typeId]: (this.collection.counts[entry.typeId] || 0) + 1,
        },
        totalCollected: this.collection.totalCollected + 1,
      };
      this.saveCollection();
      this.statusMessage = `${SPECIMENS[entry.typeId].name} voltou para a coleção.`;
    } else if (entry.kind === 'move') {
      const item = this.items.get(entry.itemId);
      if (item) {
        item.x = entry.prevX;
        item.z = entry.prevZ;
        item.rotY = entry.prevRotY;
        item.y = this.sand.getHeightAt(item.x, item.z);
        item.group.position.set(item.x, item.y, item.z);
        this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, false);
        if (this.selectedId === item.id) {
          this.selectRing.showAt(item.x, item.y, item.z, 0.36 * item.scale);
        }
      }
      this.statusMessage = 'Movimento desfeito.';
    } else if (entry.kind === 'batch-place') {
      const nextCounts = { ...this.collection.counts };
      for (const b of entry.items) {
        const item = this.items.get(b.id);
        if (item) {
          this.itemsGroup.remove(item.group);
          this.items.delete(item.id);
        }
        nextCounts[b.typeId] = (nextCounts[b.typeId] || 0) + 1;
      }
      this.collection = {
        ...this.collection,
        counts: nextCounts,
        totalCollected: Object.values(nextCounts).reduce((a, b) => a + b, 0),
      };
      this.saveCollection();
      this.statusMessage = 'Composição em espiral desfeita.';
    }

    this.audio.playSoftSwoosh();
    this.refreshShadows();
    this.emitCurrentStatus();
  }

  public resetBeach(): void {
    this.audio.unlock();
    if (this.viewingFromObject) {
      this.exitViewFromObject(false);
    }
    this.sand.resetSand();
    this.populateInitialBeachItems();
    this.undoStack = [];
    this.selectRing.hide();
    this.hoverRing.hide();
    this.flyToCameraPreset('geral');
    this.audio.playSoftSwoosh();
    this.statusMessage = 'A praia foi renovada pelas ondas, pronta para novas criações.';
    this.audio.speakHint(this.statusMessage);
    this.refreshShadows();
    this.emitCurrentStatus();
  }

  public recoverWithLightQuality(): void {
    this.contextLost = false;
    this.settings.qualityPref = 'leve';
    this.applyQualityLevel('leve');
    this.emitCurrentStatus();
  }

  private pushUndo(entry: UndoEntry): void {
    this.undoStack.push(entry);
    if (this.undoStack.length > 22) {
      this.undoStack.shift();
    }
  }

  // ==================== POINTER & TOUCH INTERACTION ====================

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => {
      this.applyCanvasResolution();
    });
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        this.isOffscreen = entry ? !entry.isIntersecting : false;
        this.audio.setPaused(this.isTabHidden || this.isOffscreen);
        if (!this.isTabHidden && !this.isOffscreen && this.initialized && !this.disposed) {
          this.lastTimestamp = performance.now();
          this.scheduleNextFrame();
        }
      },
      { threshold: 0.05 }
    );
    this.intersectionObserver.observe(this.container);
  }

  private updatePointerNDC(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastItem(): BeachItem | null {
    this.raycaster.setFromCamera(_pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.itemsGroup.children, true);
    for (const hit of hits) {
      if (hit.object.userData?.isContactShadow) continue;
      const itemId = hit.object.userData?.itemId as string | undefined;
      if (itemId && this.items.has(itemId)) {
        return this.items.get(itemId)!;
      }
    }
    return null;
  }

  private raycastSand(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(_pointerNDC, this.camera);
    const hits = this.raycaster.intersectObject(this.sand.playMesh, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private raycastWater(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(_pointerNDC, this.camera);
    const hits = this.raycaster.intersectObject(this.water.mesh, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private getBrushRadius(): number {
    if (this.brushSize === 'small') return 0.34;
    if (this.brushSize === 'large') return 0.82;
    return 0.54;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.initialized || this.contextLost) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    this.audio.unlock();
    this.activePointerId = e.pointerId;
    this.pointerDown = true;
    this.pointerMoved = false;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.updatePointerNDC(e.clientX, e.clientY);

    // 1. Drawing / Sculpting / Digging / Wetting tools take priority on playable sand
    if (
      this.activeTool === 'draw' ||
      this.activeTool === 'sculpt' ||
      this.activeTool === 'dig' ||
      this.activeTool === 'wet'
    ) {
      const sandPt = this.raycastSand();
      if (sandPt && this.sand.isWithinPlayableSand(sandPt.x, sandPt.z)) {
        this.controls.enabled = false;
        this.strokeSandSnap = this.sand.captureSnapshot();
        this.lastBrushPos = sandPt.clone();
        this.applySandBrushAt(sandPt.x, sandPt.z, 1 / 60, 0.6);

        // If touching shallow water with wet tool, also spawn an expanding water ripple!
        if (this.activeTool === 'wet' && this.water.getDepthAt(sandPt.x, sandPt.z, this.elapsedTime) > -0.04) {
          this.water.addRipple(sandPt.x, sandPt.z, this.elapsedTime, 1.0);
          this.audio.playWaterRipple();
        }
        return;
      }

      if (this.activeTool === 'wet') {
        const waterPt = this.raycastWater();
        if (waterPt) {
          this.water.addRipple(waterPt.x, waterPt.z, this.elapsedTime, 1.15);
          this.audio.playWaterRipple();
        }
      }
      // Otherwise let OrbitControls smoothly orbit on empty sky/water
      this.controls.enabled = true;
      return;
    }

    // 2. Explore mode: check if pointer grabbed an interactive shell/starfish/pebble
    if (this.activeTool === 'explore') {
      const hitItem = this.raycastItem();
      if (hitItem) {
        this.controls.enabled = false;
        this.draggingItem = hitItem;
        this.dragStartPos = { x: hitItem.x, z: hitItem.z, rotY: hitItem.rotY };
        return;
      }
    }

    this.controls.enabled = true;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.initialized || this.contextLost) return;
    this.updatePointerNDC(e.clientX, e.clientY);

    if (this.pointerDown && e.pointerId === this.activePointerId) {
      const moveDist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      if (moveDist > 7) {
        this.pointerMoved = true;
      }

      // Active sand brush stroke with continuous sub-step interpolation
      if (this.lastBrushPos && this.strokeSandSnap) {
        const sandPt = this.raycastSand();
        if (sandPt && this.sand.isWithinPlayableSand(sandPt.x, sandPt.z)) {
          const dist = sandPt.distanceTo(this.lastBrushPos);
          const stepLen = this.getBrushRadius() * 0.28;
          const steps = Math.max(1, Math.min(12, Math.ceil(dist / stepLen)));
          for (let s = 1; s <= steps; s++) {
            const f = s / steps;
            const px = THREE.MathUtils.lerp(this.lastBrushPos.x, sandPt.x, f);
            const pz = THREE.MathUtils.lerp(this.lastBrushPos.z, sandPt.z, f);
            this.applySandBrushAt(px, pz, Math.max(1 / 120, 0.016 / steps), Math.min(1.4, dist * 2.5));
          }
          this.lastBrushPos.copy(sandPt);
          this.brushRing.showAt(sandPt.x, sandPt.y, sandPt.z, this.getBrushRadius());
        }
        return;
      }

      // Dragging an interactive shell/starfish/pebble gently over the sand
      if (this.draggingItem && this.pointerMoved) {
        const sandPt = this.raycastSand();
        if (sandPt && this.sand.isWithinPlayableSand(sandPt.x, sandPt.z)) {
          const item = this.draggingItem;
          item.drifting = false;
          item.grounded = false;
          item.x = THREE.MathUtils.clamp(sandPt.x, -9.6, 9.6);
          item.z = THREE.MathUtils.clamp(sandPt.z, -2.5, 8.6);
          item.y = this.sand.getHeightAt(item.x, item.z) + 0.16;
          item.group.position.set(item.x, item.y, item.z);
          this.selectRing.showAt(item.x, item.y - 0.14, item.z, 0.36 * item.scale);
          this.renderer.domElement.style.cursor = 'grabbing';
        }
        return;
      }
      return;
    }

    // Throttled hover feedback when not dragging (cursor + soft ring)
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    if (this.activeTool === 'explore') {
      this.brushRing.hide();
      const hitItem = this.raycastItem();
      if (hitItem && hitItem.id !== this.selectedId) {
        this.hoverRing.showAt(hitItem.x, hitItem.y, hitItem.z, 0.35 * hitItem.scale);
        this.renderer.domElement.style.cursor = 'pointer';
      } else {
        this.hoverRing.hide();
        this.renderer.domElement.style.cursor = hitItem ? 'grab' : 'default';
      }
    } else if (
      this.activeTool === 'draw' ||
      this.activeTool === 'sculpt' ||
      this.activeTool === 'dig' ||
      this.activeTool === 'wet' ||
      this.activeTool === 'place'
    ) {
      this.hoverRing.hide();
      const sandPt = this.raycastSand();
      if (sandPt && this.sand.isWithinPlayableSand(sandPt.x, sandPt.z)) {
        const radius = this.activeTool === 'place' ? 0.34 : this.getBrushRadius();
        const ringColor =
          this.activeTool === 'wet'
            ? '#2ca6b0'
            : this.activeTool === 'place'
            ? '#0d858e'
            : '#d97a4a';
        this.brushRing.showAt(sandPt.x, sandPt.y, sandPt.z, radius, ringColor);
        this.renderer.domElement.style.cursor = 'crosshair';
      } else {
        this.brushRing.hide();
        this.renderer.domElement.style.cursor = 'grab';
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerId !== this.activePointerId) return;
    this.pointerDown = false;
    this.activePointerId = -1;
    this.controls.enabled = true;
    this.renderer.domElement.style.cursor = 'default';

    // 1. Finish sand brush stroke -> push undo snapshot
    if (this.strokeSandSnap) {
      this.pushUndo({ kind: 'sand', snapshot: this.strokeSandSnap });
      this.strokeSandSnap = null;
      this.lastBrushPos = null;
      this.regroundNearbyItems();
      this.refreshShadows();
      this.emitCurrentStatus();
      return;
    }

    // 2. Finish dragging or tapping an item in Explore mode
    if (this.draggingItem) {
      const item = this.draggingItem;
      this.draggingItem = null;

      if (this.pointerMoved) {
        // Settle object gently onto sand with a soft physical imprint (or splash if in surf!)
        const groundY = this.sand.getHeightAt(item.x, item.z);
        const waveY = this.water.getWaveHeightAt(item.x, item.z, this.elapsedTime);
        item.y = groundY;
        item.group.position.set(item.x, item.y, item.z);
        this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, false);

        if (waveY > groundY + 0.04) {
          this.water.addRipple(item.x, item.z, this.elapsedTime, 0.9);
          this.audio.playWaterRipple();
          // Buoyant pieces placed right in the surf gently drift again!
          if (SPECIMENS[item.typeId].buoyancy > 0.55) {
            item.drifting = true;
          }
        } else {
          this.sand.stampImprint(item.x, item.z, 0.28 * item.scale, 0.028);
          this.audio.playSpecimenSound(SPECIMENS[item.typeId].soundTimbre, false);
        }

        this.pushUndo({
          kind: 'move',
          itemId: item.id,
          prevX: this.dragStartPos.x,
          prevZ: this.dragStartPos.z,
          prevRotY: this.dragStartPos.rotY,
        });
        this.selectItem(item.id);
        this.refreshShadows();
      } else {
        // Clean tap -> select item & play its gentle resonant voice
        this.selectItem(item.id);
        const def = SPECIMENS[item.typeId];
        this.audio.playSpecimenSound(def.soundTimbre, false);
        item.popAnim = 0.35;
        this.statusMessage = `${def.name} selecionada. Você pode recolher, girar ou ver do lugar dela.`;
        this.audio.speakHint(`${def.name}.`);
        this.emitCurrentStatus();
      }
      return;
    }

    // 3. Clean tap without drag
    if (!this.pointerMoved) {
      this.updatePointerNDC(e.clientX, e.clientY);

      if (this.activeTool === 'place') {
        const sandPt = this.raycastSand();
        if (sandPt && this.sand.isWithinPlayableSand(sandPt.x, sandPt.z)) {
          const count = this.collection.counts[this.activePlaceType] || 0;
          if (count <= 0) {
            this.statusMessage = `Recolha mais ${SPECIMENS[this.activePlaceType].name} na praia para colocar.`;
            this.audio.speakHint(this.statusMessage);
            this.emitCurrentStatus();
            return;
          }
          const item = this.spawnItem(
            this.activePlaceType,
            sandPt.x,
            sandPt.z,
            Math.random() * Math.PI * 2,
            false,
            true
          );
          this.sand.stampImprint(sandPt.x, sandPt.z, 0.28 * item.scale, 0.03);
          const def = SPECIMENS[this.activePlaceType];
          this.audio.playSpecimenSound(def.soundTimbre, false);

          this.collection = {
            ...this.collection,
            counts: {
              ...this.collection.counts,
              [this.activePlaceType]: count - 1,
            },
            totalCollected: Math.max(0, this.collection.totalCollected - 1),
          };
          this.saveCollection();
          this.pushUndo({ kind: 'place', itemId: item.id, typeId: this.activePlaceType });
          this.selectItem(item.id);

          if (this.water.getDepthAt(sandPt.x, sandPt.z, this.elapsedTime) > 0.02) {
            this.water.addRipple(sandPt.x, sandPt.z, this.elapsedTime, 0.9);
            this.audio.playWaterRipple();
          }
          this.statusMessage = `${def.name} colocada na areia.`;
          this.emitCurrentStatus();
        }
        return;
      }

      if (this.activeTool === 'explore') {
        // Tapping shallow water creates gentle expanding ripples!
        const waterPt = this.raycastWater();
        const sandPt = this.raycastSand();
        if (waterPt && (!sandPt || waterPt.y >= sandPt.y - 0.04)) {
          this.water.addRipple(waterPt.x, waterPt.z, this.elapsedTime, 1.1);
          this.audio.playWaterRipple();
        }
        if (this.selectedId) {
          this.selectItem(null);
        }
      }
    }
  };

  private applySandBrushAt(x: number, z: number, dt: number, speed: number): void {
    const r = this.getBrushRadius();
    const stepStrength = Math.max(dt, 1 / 120) * 60 * 0.42;

    if (this.activeTool === 'draw') {
      this.sand.drawGroove(x, z, r * 0.72, stepStrength);
      this.audio.pulseSandBrush(speed, false);
    } else if (this.activeTool === 'sculpt') {
      this.sand.sculptMound(x, z, r, stepStrength);
      this.audio.pulseSandBrush(speed * 0.85, false);
    } else if (this.activeTool === 'dig') {
      this.sand.digPit(x, z, r * 0.9, stepStrength);
      this.audio.pulseSandBrush(speed, false);
    } else if (this.activeTool === 'wet') {
      this.sand.wetArea(x, z, r * 1.15, stepStrength * 1.2);
      this.audio.pulseSandBrush(speed * 0.7, true);
    }
  }

  private regroundNearbyItems(): void {
    for (const item of this.items.values()) {
      if (item.drifting || item === this.draggingItem) continue;
      item.y = this.sand.getHeightAt(item.x, item.z);
      item.group.position.y = item.y;
      this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, false);
      if (item.id === this.selectedId && !this.viewingFromObject) {
        this.selectRing.showAt(item.x, item.y, item.z, 0.36 * item.scale);
      }
    }
  }

  // ==================== ANIMATION & SIMULATION LOOP ====================

  private scheduleNextFrame(): void {
    if (this.disposed || this.isTabHidden || this.isOffscreen || this.contextLost) return;

    if (this.gpuInfo.isSoftwareGl) {
      this.frameId = requestAnimationFrame(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  /** Software WebGL fence-sync pacing so headless/CPU WebGL never starves the UI thread. */
  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.isTabHidden || this.isOffscreen || this.contextLost) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 75);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private tick = (now: number): void => {
    if (this.disposed || this.isTabHidden || this.isOffscreen || this.contextLost) return;

    const frameStart = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = THREE.MathUtils.clamp(rawDt || 0.016, 0.001, 0.08);
    const motionScale = this.settings.reduceMotion ? 0.22 : 1.0;

    this.elapsedTime += dt;
    this.windUniform.value = this.elapsedTime * motionScale;

    // 1. Lighting smooth transitions + PMREM rebuild when transition settles
    const lightState = this.lighting.update(dt);
    if (lightState.shadowDirty) {
      this.refreshShadows();
    }
    if (lightState.envDirty) {
      this.lighting.rebuildPMREM(this.renderer, this.scene);
    }

    // 2. Water, Sky, Particles & Sand uniforms
    this.syncUniforms(this.elapsedTime);
    this.water.update(this.elapsedTime, motionScale);
    this.sky.syncPreset(this.lighting.current, this.elapsedTime, motionScale);
    this.particles.update(
      this.elapsedTime,
      motionScale,
      this.settings.reduceParticles,
      this.lighting.current
    );

    // 3. Synchronize ocean surf audio to live shoreline wave swash
    const swashPhase = computeSwashPhase(this.elapsedTime, motionScale);
    this.audio.update(swashPhase, dt);

    // 4. Periodically update wet shoreline sand as waves roll up & dry in the sun (~10 Hz)
    this.swashAccum += dt;
    if (this.swashAccum >= 0.1) {
      const stepDt = this.swashAccum;
      this.swashAccum = 0;
      this.sand.updateShorelineSwash(
        (x, z) => this.water.getWaveHeightAt(x, z, this.elapsedTime),
        stepDt
      );
    }

    // 5. Update drifting/floating objects carried gently by the tide & spawn-pop springs
    this.updateBeachItems(dt, motionScale);

    // 6. Smooth camera fly-to & contemplative gentle breathing drift
    if (this.camFlyActive) {
      const lambda = this.settings.reduceMotion ? 10 : 5.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTargetPos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camTargetPos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camTargetPos.z, lambda, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camTargetLook.x, lambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camTargetLook.y, lambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camTargetLook.z, lambda, dt);

      if (
        this.camera.position.distanceToSquared(this.camTargetPos) < 0.002 &&
        this.controls.target.distanceToSquared(this.camTargetLook) < 0.002
      ) {
        this.camFlyActive = false;
      }
    } else if (this.settings.contemplativeMode && !this.settings.reduceMotion && !this.viewingFromObject) {
      // Very slow soothing breathing sway in contemplative mode
      const swayAngle = Math.sin(this.elapsedTime * 0.12) * 0.0007;
      _v2.copy(this.camera.position).sub(this.controls.target);
      _v2.applyAxisAngle(_up, swayAngle);
      this.camera.position.copy(this.controls.target).add(_v2);
    }

    this.controls.update();
    this.clampCameraToCove();

    // 7. On-demand shadow map refresh (only when lights or objects actually moved)
    if (this.shadowNeedsUpdate && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowNeedsUpdate = false;
    }

    // 8. Render frame
    this.composer.render();

    // 9. Adaptive dynamic resolution check (GPU devices only)
    if (!this.gpuInfo.isSoftwareGl) {
      const frameMs = performance.now() - frameStart;
      this.frameTimeAvg = this.frameTimeAvg * 0.92 + frameMs * 0.08;
      this.adaptCooldown -= dt;
      if (this.adaptCooldown <= 0) {
        if (this.frameTimeAvg > 24 && this.adaptiveScale > 0.65) {
          this.adaptiveScale = Math.max(0.65, this.adaptiveScale * 0.9);
          this.applyCanvasResolution();
          this.adaptCooldown = 2.0;
        } else if (this.frameTimeAvg < 16.5 && this.adaptiveScale < 1.0) {
          this.adaptiveScale = Math.min(1.0, this.adaptiveScale * 1.04);
          this.applyCanvasResolution();
          this.adaptCooldown = 3.0;
        }
      }
    }

    // 10. Schedule next frame safely
    if (this.gpuInfo.isSoftwareGl) {
      this.afterSoftwareDraw(() => this.scheduleNextFrame());
    } else {
      this.scheduleNextFrame();
    }
  };

  private updateBeachItems(dt: number, motionScale: number): void {
    const swash = computeSwashPhase(this.elapsedTime, motionScale);

    // Periodically drift a fresh treasure gently in from the bay so the shore feels alive
    this.tideSpawnTimer += dt * motionScale;
    if (this.tideSpawnTimer > 16.5 && this.items.size < 34) {
      this.tideSpawnTimer = 0;
      const tideTypes: SpecimenTypeId[] = [
        'vieira-coral',
        'buzio-espiral',
        'caramujo-perola',
        'concha-marfim',
        'estrela-coral',
        'estrela-areia',
        'estrela-rosa',
        'madeira-deriva',
        'vidro-marinho',
      ];
      const pick = tideTypes[Math.floor(Math.random() * tideTypes.length)];
      const spawnX = (Math.random() - 0.5) * 11.5;
      const spawnZ = -3.4 - Math.random() * 1.2;
      this.spawnItem(pick, spawnX, spawnZ, Math.random() * Math.PI * 2, true, true);
      this.emitCurrentStatus();
    }

    let movedAny = false;

    for (const item of this.items.values()) {
      // Gentle pop-in spring scale animation
      if (item.popAnim < 1.0) {
        item.popAnim = Math.min(1.0, item.popAnim + dt * 3.8);
        const s = item.scale * (0.75 + 0.25 * Math.sin(item.popAnim * Math.PI * 0.5) + Math.sin(item.popAnim * Math.PI) * 0.12);
        const defScale = SPECIMENS[item.typeId].baseScale;
        item.group.scale.setScalar(defScale * s);
      }

      if (item === this.draggingItem) continue;

      const groundY = this.sand.getHeightAt(item.x, item.z);
      const waveY = this.water.getWaveHeightAt(item.x, item.z, this.elapsedTime);
      const depth = waveY - groundY;
      const def = SPECIMENS[item.typeId];
      item.inWater = depth > 0.025;

      // Floating / wave-carried transport physics
      if (item.drifting || (depth > 0.06 && def.buoyancy > 0.4)) {
        if (depth > 0.03) {
          // Gently ride the wave toward the shore on surges, swaying sideways along the cove
          const surgePush = (swash - 0.34) * 0.26 * def.buoyancy;
          item.z += (item.driftVz + surgePush) * dt * motionScale;
          item.x += (item.driftVx + Math.sin(this.elapsedTime * 0.4 + item.z) * 0.06) * dt * motionScale;
          item.x = THREE.MathUtils.clamp(item.x, -7.8, 7.8);
          item.rotY += 0.22 * dt * motionScale * (item.driftVx >= 0 ? 1 : -1);

          const nextGround = this.sand.getHeightAt(item.x, item.z);
          const nextWave = this.water.getWaveHeightAt(item.x, item.z, this.elapsedTime);
          item.y = Math.max(nextGround, nextWave - 0.028);
          item.group.position.set(item.x, item.y, item.z);
          this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, true);
          movedAny = true;

          // Gently deposit onto the wet beach when washed up past the shallow margin
          if (item.z > 1.35 && nextWave <= nextGround + 0.035) {
            item.drifting = false;
            item.grounded = true;
            item.y = nextGround;
            item.group.position.y = item.y;
            this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, false);
            this.sand.stampImprint(item.x, item.z, 0.24 * item.scale, 0.022);
          }
        } else if (item.drifting) {
          // Settled onto wet sand after wave receded
          item.drifting = false;
          item.grounded = true;
          item.y = groundY;
          item.group.position.set(item.x, item.y, item.z);
          this.orientGroupToSurface(item.group, item.x, item.z, item.rotY, false);
          this.sand.stampImprint(item.x, item.z, 0.24 * item.scale, 0.022);
          movedAny = true;
        }
      }

      if (item.id === this.selectedId && !this.viewingFromObject && movedAny) {
        this.selectRing.showAt(item.x, item.y, item.z, 0.36 * item.scale);
      }
    }

    if (movedAny && Math.floor(this.elapsedTime * 6) !== Math.floor((this.elapsedTime - dt) * 6)) {
      this.refreshShadows();
    }
  }

  private clampCameraToCove(): void {
    if (this.viewingFromObject) return;
    // Keep camera target inside the cozy beach cove
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -8.5, 8.5);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -4.5, 8.5);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, -0.1, 2.2);

    // Prevent camera from ever clipping below the sand or water surface
    const localGround = Math.max(0.05, this.sand.getHeightAt(this.camera.position.x, this.camera.position.z));
    if (this.camera.position.y < localGround + 0.42) {
      this.camera.position.y = localGround + 0.42;
    }
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -16.5, 16.5);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -12.0, 17.5);
  }

  private syncUniforms(time: number): void {
    const p = this.lighting.current;

    // Water shader uniforms
    const wu = this.water.material.uniforms;
    wu.uSunDir.value.copy(p.sunDir);
    wu.uSunColor.value.copy(p.sunColor);
    wu.uSkyColor.value.copy(p.skyTop);
    wu.uHorizonColor.value.copy(p.skyHorizon);
    wu.uShallowColor.value.copy(p.waterShallow);
    wu.uDeepColor.value.copy(p.waterDeep);
    wu.uFoamColor.value.copy(p.waterFoam);
    wu.uFogColor.value.copy(p.fogColor);
    wu.uFogDensity.value = p.fogDensity;

    // Sand shader uniforms
    const su = this.sand.uniforms;
    su.uTime.value = time * (this.settings.reduceMotion ? 0.25 : 1.0);
    su.uSunDir.value.copy(p.sunDir);
    su.uCausticIntensity.value = p.causticIntensity * this.settings.brightness;
    su.uSparkleIntensity.value = p.sparkleIntensity * this.settings.brightness;

    // Final composer grading uniforms
    this.composer.syncPreset(p, this.settings.brightness, time);
  }

  private refreshShadows(): void {
    this.shadowNeedsUpdate = true;
  }

  private applyCanvasResolution(): void {
    if (!this.renderer || !this.camera) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || window.innerWidth));
    const height = Math.max(1, Math.floor(rect.height || window.innerHeight));

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Respect per-tier pixel budget & dynamic adaptive scale
    const budget = PIXEL_BUDGET[this.activeQuality];
    const nativePr = this.gpuInfo.isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 2);
    const maxPrByBudget = Math.sqrt(budget / Math.max(1, width * height));
    const targetPr = THREE.MathUtils.clamp(
      Math.min(nativePr, maxPrByBudget) * this.adaptiveScale,
      0.65,
      nativePr
    );

    if (this.composer) {
      this.composer.setSize(width, height, targetPr);
    } else {
      this.renderer.setPixelRatio(targetPr);
      this.renderer.setSize(width, height, false);
    }
  }

  private onVisibilityChange = (): void => {
    this.isTabHidden = document.hidden;
    this.audio.setPaused(this.isTabHidden || this.isOffscreen);
    if (!this.isTabHidden && !this.isOffscreen && this.initialized && !this.disposed) {
      this.lastTimestamp = performance.now();
      this.scheduleNextFrame();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.emitCurrentStatus();
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.lastTimestamp = performance.now();
    this.refreshShadows();
    this.emitCurrentStatus();
    this.scheduleNextFrame();
  };

  private getSelectedInfo(): SelectedObjectInfo | null {
    if (!this.selectedId) return null;
    const item = this.items.get(this.selectedId);
    if (!item) return null;
    const def = SPECIMENS[item.typeId];
    return {
      id: item.id,
      typeId: item.typeId,
      name: def.name,
      category: def.category,
      inWater: item.inWater,
    };
  }

  private emitStatus(loading: boolean, progress: number, loadingMessage: string): void {
    this.onStatusChange({
      loading,
      progress,
      loadingMessage,
      contextLost: this.contextLost,
      detectedQuality: this.gpuInfo.detectedQuality,
      activeQuality: this.activeQuality,
      activeTool: this.activeTool,
      brushSize: this.brushSize,
      activePlaceType: this.activePlaceType,
      lightPreset: this.lightPreset,
      cameraPreset: this.cameraPreset,
      selectedObject: this.getSelectedInfo(),
      viewingFromObject: this.viewingFromObject,
      canUndo: this.undoStack.length > 0,
      statusMessage: this.statusMessage,
      collection: this.collection,
      thumbnails: this.thumbnails,
      beachObjectCount: this.items.size,
    });
  }

  private emitCurrentStatus(): void {
    this.emitStatus(false, 100, '');
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
      this.intersectionObserver = null;
    }

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('pointermove', this.onPointerMove);
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
      if (dom.parentElement === this.container) {
        this.container.removeChild(dom);
      }
    }

    this.controls?.dispose();
    this.composer?.dispose();
    this.sand?.dispose();
    this.water?.dispose();
    this.sky?.dispose();
    this.lighting?.dispose();
    this.particles?.dispose();
    this.modelFactory?.dispose();
    this.hoverRing?.dispose();
    this.selectRing?.dispose();
    this.brushRing?.dispose();
    this.audio.dispose();
    this.renderer?.dispose();
  }
}

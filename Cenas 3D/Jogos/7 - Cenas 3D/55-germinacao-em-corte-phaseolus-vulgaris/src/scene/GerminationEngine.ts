import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  CameraViewId,
  EngineDiagnostics,
  LightingPresetId,
  QualitySetting,
  ResolvedQuality,
  SimulationParams,
  StructureId,
  THREE_PINNED_VERSION,
} from '../types/botany';
import { createBeanPlant, BeanPlantRig, RAYCAST_LAYER } from './beanPlant';
import { createStudioEnvironment, StudioEnvironmentRig } from './environment';
import { createSceneTextures, SceneTextureLibrary } from './textures';
import { SEED_LOCAL_POS, TropismSolver } from './tropismSolver';
import { createVesselAndSoil, PIVOT_Y, VesselAndSoilRig } from './vesselAndSoil';

const VIEW_TARGETS: Record<
  CameraViewId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  bancada: { pos: [3.4, 13.6, 30.8], target: [0.0, 7.6, 0.2] },
  corte: { pos: [0.0, 9.4, 21.8], target: [0.0, 8.2, 1.1] },
  macro_raiz: { pos: [1.4, 8.4, 6.2], target: [-0.2, 8.0, 1.28] },
  brotacao: { pos: [-2.2, 15.6, 10.6], target: [0.0, 13.5, 1.28] },
};

interface LightPresetConfig {
  keyPos: [number, number, number];
  keyColor: number;
  keyIntensity: number;
  fillSky: number;
  fillGround: number;
  fillIntensity: number;
  rimPos: [number, number, number];
  rimColor: number;
  rimIntensity: number;
  bgColor: number;
  skyTop: number;
  skyHorizon: number;
  sunBeam: number;
  exposure: number;
}

const LIGHT_CONFIGS: Record<LightingPresetId, LightPresetConfig> = {
  estudio: {
    keyPos: [-11, 18, 15],
    keyColor: 0xfff6ea,
    keyIntensity: 3.1,
    fillSky: 0x9eb8d4,
    fillGround: 0x45392c,
    fillIntensity: 0.65,
    rimPos: [9, 15, -14],
    rimColor: 0xdbe9f8,
    rimIntensity: 1.35,
    bgColor: 0x171b17,
    skyTop: 0x3b4d5c,
    skyHorizon: 0xb7ab93,
    sunBeam: 0.35,
    exposure: 1.05,
  },
  manha: {
    keyPos: [-19, 12.5, 9],
    keyColor: 0xffd79e,
    keyIntensity: 4.1,
    fillSky: 0x8cb3db,
    fillGround: 0x3d3023,
    fillIntensity: 0.54,
    rimPos: [12, 13, -10],
    rimColor: 0xffe4be,
    rimIntensity: 1.1,
    bgColor: 0x1b1a15,
    skyTop: 0x4a6987,
    skyHorizon: 0xead0a6,
    sunBeam: 1.0,
    exposure: 1.08,
  },
  contraluz: {
    keyPos: [-9, 14, -17],
    keyColor: 0xffe8c2,
    keyIntensity: 4.7,
    fillSky: 0x7b93ad,
    fillGround: 0x2b2722,
    fillIntensity: 0.52,
    rimPos: [10, 11, 14],
    rimColor: 0xd0e2f2,
    rimIntensity: 0.85,
    bgColor: 0x121513,
    skyTop: 0x384b5d,
    skyHorizon: 0xdcc59e,
    sunBeam: 0.85,
    exposure: 1.04,
  },
  rasante: {
    keyPos: [19, 6.2, 6.5],
    keyColor: 0xffe4bc,
    keyIntensity: 3.9,
    fillSky: 0x879eb8,
    fillGround: 0x2f2720,
    fillIntensity: 0.42,
    rimPos: [-14, 14, -12],
    rimColor: 0xc2d8ee,
    rimIntensity: 1.15,
    bgColor: 0x151714,
    skyTop: 0x2c3b4a,
    skyHorizon: 0x9f927a,
    sunBeam: 0.25,
    exposure: 1.06,
  },
};

const TIERS: ResolvedQuality[] = ['baixa', 'media', 'alta', 'ultra'];
const GRAIN_COUNT: Record<ResolvedQuality, number> = { baixa: 480, media: 950, alta: 1450, ultra: 3200 };
const HAIR_COUNT: Record<ResolvedQuality, number> = { baixa: 180, media: 380, alta: 620, ultra: 1500 };

/** Nível gráfico definido por s3d-ajustes.js (leve/medio/alto/ultra). */
function tierFromLevel(): ResolvedQuality {
  const nivel = (window as unknown as { S3D?: { nivel?: string } }).S3D?.nivel || 'alto';
  return nivel === 'leve' ? 'baixa' : nivel === 'medio' ? 'media' : nivel === 'ultra' ? 'ultra' : 'alta';
}

/**
 * Single final post-processing pass: ACES Filmic tone mapping, subtle grading,
 * vignette, optional film grain, and linear-to-sRGB encoding.
 */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uVignette: { value: 0.24 },
    uGrain: { value: 0.014 },
    uTime: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    varying vec2 vUv;

    vec3 ACESFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb * uExposure;
      col = ACESFilm(col);

      // Subtle botanical contrast curve
      col = pow(col, vec3(0.985));

      // Vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignette;
      col *= clamp(vig, 0.55, 1.0);

      // Fine film grain (only active on Alta)
      if (uGrain > 0.0001) {
        float g = (rand(vUv * 400.0 + fract(uTime)) - 0.5) * uGrain;
        col += g;
      }

      // Linear -> sRGB
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export interface EngineCallbacks {
  onStageProgress: (label: string, pct: number) => void;
  onReady: () => void;
  onDayUpdate: (day: number) => void;
  onStructureSelect: (id: StructureId | null) => void;
  onStructureHover: (id: StructureId | null) => void;
  onDiagnostics: (diag: EngineDiagnostics) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

export class GerminationEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly isSoftwareGl: boolean;
  private readonly gpuRendererName: string;
  private resolvedQuality: ResolvedQuality;
  private qualitySetting: QualitySetting = 'auto';

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private pmremTex: THREE.Texture | null = null;

  private textures: SceneTextureLibrary | null = null;
  private envRig: StudioEnvironmentRig | null = null;
  private vesselRig: VesselAndSoilRig | null = null;
  private plantRig: BeanPlantRig | null = null;
  private readonly solver = new TropismSolver();

  // Lights
  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly bgColor = new THREE.Color(0x171b17);
  private readonly skyTop = new THREE.Color(0x3b4d5c);
  private readonly skyHorizon = new THREE.Color(0xb7ab93);
  private readonly targetKeyPos = new THREE.Vector3(-11, 18, 15);
  private readonly targetRimPos = new THREE.Vector3(9, 15, -14);
  private currentPreset: LightingPresetId = 'estudio';
  private targetSunBeam = 0.35;
  private currentSunBeam = 0.35;

  // Simulation state
  private params: SimulationParams;
  private currentTiltRad = 0;
  private targetTiltRad = 0;
  private hoveredStructure: StructureId | null = null;
  private shadowsDirty = true;

  // Camera flight
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;

  // Loop & performance tracking
  private frameId = 0;
  private disposed = false;
  private isPausedHidden = false;
  private clock = new THREE.Clock();
  private elapsedSec = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycastTime = 0;
  private avgFrameMs = 16.6;
  private slowFrames = 0;
  private fastFrames = 0;
  private diagTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;

  // Scratch vectors
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _c1 = new THREE.Color();

  constructor(
    container: HTMLElement,
    initialParams: SimulationParams,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.params = { ...initialParams };
    this.callbacks = callbacks;
    this.qualitySetting = initialParams.quality;

    const probe = GerminationEngine.probeWebGL();
    this.isSoftwareGl = probe.isSoftwareGl;
    this.gpuRendererName = probe.rendererName;

    this.resolvedQuality = this.pickInitialQuality(initialParams.quality);

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.resolvedQuality === 'baixa' && !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.resolvedQuality !== 'baixa';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.computePixelRatio());
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.scene.fog = new THREE.FogExp2(0x171b17, 0.011);

    this.camera = new THREE.PerspectiveCamera(37, width / height, 0.2, 120);
    const initView = VIEW_TARGETS.bancada;
    this.camera.position.set(...initView.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initView.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 36;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.enablePan = true;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
    });

    this.raycaster.layers.set(RAYCAST_LAYER);

    // Three-point lighting rig
    this.keyLight = new THREE.DirectionalLight(0xfff6ea, 3.1);
    this.keyLight.position.set(-11, 18, 15);
    this.keyLight.target.position.set(0, 7, 0);
    this.keyLight.castShadow = true;
    const shadowSize = this.shadowSizeFor(this.resolvedQuality);
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 52;
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -14;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.keyLight.shadow.radius = 2.6;
    this.scene.add(this.keyLight, this.keyLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x9eb8d4, 0x45392c, 0.65);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0xdbe9f8, 1.35);
    this.rimLight.position.set(9, 15, -14);
    this.scene.add(this.rimLight);

    this.bindEvents();
  }

  private static probeWebGL(): { isSoftwareGl: boolean; rendererName: string } {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return { isSoftwareGl: true, rendererName: 'Indisponível' };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || 'WebGL');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const isSw = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      return { isSoftwareGl: isSw, rendererName: gpu };
    } catch {
      return { isSoftwareGl: true, rendererName: 'WebGL Desconhecido' };
    }
  }

  private pickInitialQuality(setting: QualitySetting): ResolvedQuality {
    if (setting !== 'auto') return setting;
    if (this.isSoftwareGl) return 'baixa';
    return tierFromLevel();
  }

  private shadowSizeFor(tier: ResolvedQuality): number {
    const size = tier === 'ultra' ? 4096 : tier === 'alta' ? 2048 : 1024;
    return Math.min(size, this.renderer.capabilities.maxTextureSize);
  }

  /** Contagens e materiais por nível; a composição base é a mesma em todos. */
  private applyDetail(): void {
    const tier = this.resolvedQuality;
    this.vesselRig?.setDetail(GRAIN_COUNT[tier]);
    this.plantRig?.setDetail(HAIR_COUNT[tier]);
    this.envRig?.setDetail(tier);

    // Clearcoat e sheen custam caro em celular fraco
    this.scene.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material;
      if (!(mat instanceof THREE.MeshPhysicalMaterial)) return;
      mat.userData.full ??= { clearcoat: mat.clearcoat, sheen: mat.sheen };
      mat.clearcoat = tier === 'baixa' ? 0 : mat.userData.full.clearcoat;
      mat.sheen = tier === 'baixa' ? 0 : mat.userData.full.sheen;
    });
  }

  private computePixelRatio(): number {
    if (this.isSoftwareGl || this.resolvedQuality === 'baixa') return 1;
    const cap = this.resolvedQuality === 'media' ? 1.5 : 2.0;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  public async initialize(): Promise<void> {
    const nextTick = () => new Promise<void>((r) => setTimeout(r, 0));

    this.callbacks.onStageProgress('Gerando texturas PBR procedurais…', 20);
    await nextTick();
    if (this.disposed) return;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const tier = this.resolvedQuality;
    const texSize = tier === 'ultra' ? 1024 : tier === 'alta' ? 512 : 256;
    this.textures = createSceneTextures(texSize, tier === 'baixa' ? Math.min(4, maxAniso) : maxAniso);

    // PMREM RoomEnvironment for physically accurate glass & brass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.pmremTex = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.pmremTex;
    this.scene.environmentIntensity = 0.48;
    roomEnv.dispose();
    pmrem.dispose();

    this.callbacks.onStageProgress('Modelando recipiente e grãos de solo…', 48);
    await nextTick();
    if (this.disposed) return;

    this.vesselRig = createVesselAndSoil(this.textures, GRAIN_COUNT[tier]);
    this.scene.add(this.vesselRig.rootGroup);

    this.envRig = createStudioEnvironment(this.textures, !this.isSoftwareGl, tier);
    this.scene.add(this.envRig.rootGroup);

    this.callbacks.onStageProgress('Construindo embrião, radícula e pelos…', 75);
    await nextTick();
    if (this.disposed) return;

    this.plantRig = createBeanPlant(this.textures, HAIR_COUNT[tier], tier);
    this.vesselRig.rotatableGroup.add(this.plantRig.rootGroup);

    this.setupPostProcessing();
    this.applyDetail();

    this.callbacks.onStageProgress('Compilando materiais na GPU…', 92);
    await nextTick();
    if (this.disposed) return;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyImmediateState();
    this.stepSimulation(0);
    this.renderFrame();
    this.callbacks.onDiagnostics({
      threeVersion: THREE_PINNED_VERSION,
      rendererName: this.gpuRendererName,
      isSoftwareGl: this.isSoftwareGl,
      resolvedQuality: this.resolvedQuality,
      pixelRatio: this.renderer.getPixelRatio(),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      fps: 0,
      frameTimeMs: 0,
    });
    this.callbacks.onStageProgress('Pronto', 100);
    this.callbacks.onReady();
    this.startLoop();
  }

  private setupPostProcessing(): void {
    this.disposeComposer();

    // Direct rendering on Software WebGL or Baixa for clean low-latency pacing
    if (this.isSoftwareGl || this.resolvedQuality === 'baixa') {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      return;
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pr = this.computePixelRatio();

    const samples = this.resolvedQuality === 'media' ? 2 : 4;
    this.renderTarget = new THREE.WebGLRenderTarget(
      Math.floor(width * pr),
      Math.floor(height * pr),
      {
        type: THREE.HalfFloatType,
        samples,
      },
    );

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
      0.16,
      0.32,
      0.9,
    );
    this.bloomPass.enabled = this.resolvedQuality !== 'media';
    this.composer.addPass(this.bloomPass);

    this.finalPass = new ShaderPass(FinalGradeShader);
    this.finalPass.uniforms.uGrain.value = this.resolvedQuality === 'media' ? 0.0 : 0.012;
    this.composer.addPass(this.finalPass);
  }

  private disposeComposer(): void {
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass?.dispose();
    this.bloomPass = null;
    this.finalPass = null;
    this.renderTarget?.dispose();
    this.renderTarget = null;
  }

  private applyImmediateState(): void {
    const tiltRad = THREE.MathUtils.degToRad(this.params.vesselTiltDeg);
    this.currentTiltRad = tiltRad;
    this.targetTiltRad = tiltRad;
    this.solver.reset(tiltRad);
    this.vesselRig?.setTilt(tiltRad);
    this.vesselRig?.updateMoisture(this.params.moisture);

    const morph = this.solver.solve(
      this.params.day,
      tiltRad,
      this.params.moisture,
      this.params.lightIntensity,
    );
    this.plantRig?.update(morph, this.params.moisture);
    this.vesselRig?.updateSoilHeave(morph.soilHeave);
    this.applyLightingImmediate(this.params.lightingPreset);
    this.shadowsDirty = true;
  }

  private applyLightingImmediate(preset: LightingPresetId): void {
    const cfg = LIGHT_CONFIGS[preset];
    this.currentPreset = preset;
    this.keyLight.position.set(...cfg.keyPos);
    this.targetKeyPos.set(...cfg.keyPos);
    this.keyLight.color.setHex(cfg.keyColor);
    this.keyLight.intensity = cfg.keyIntensity * (0.3 + 0.85 * this.params.lightIntensity);
    this.hemiLight.color.setHex(cfg.fillSky);
    this.hemiLight.groundColor.setHex(cfg.fillGround);
    this.hemiLight.intensity = cfg.fillIntensity;
    this.rimLight.position.set(...cfg.rimPos);
    this.targetRimPos.set(...cfg.rimPos);
    this.rimLight.color.setHex(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.bgColor.setHex(cfg.bgColor);
    this.skyTop.setHex(cfg.skyTop);
    this.skyHorizon.setHex(cfg.skyHorizon);
    this.currentSunBeam = cfg.sunBeam * this.params.lightIntensity;
    this.targetSunBeam = this.currentSunBeam;
    this.renderer.toneMappingExposure = cfg.exposure;
    if (this.finalPass) this.finalPass.uniforms.uExposure.value = cfg.exposure;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.bgColor);
    }
  }

  public updateParams(next: Partial<SimulationParams>): void {
    const prevDay = this.params.day;
    const prevTilt = this.params.vesselTiltDeg;
    const prevMoisture = this.params.moisture;
    const prevPreset = this.params.lightingPreset;
    const prevQuality = this.params.quality;
    const prevSel = this.params.selectedStructure;
    const prevIso = this.params.isolateSelected;

    this.params = { ...this.params, ...next };

    if (next.vesselTiltDeg !== undefined && next.vesselTiltDeg !== prevTilt) {
      this.targetTiltRad = THREE.MathUtils.degToRad(next.vesselTiltDeg);
      this.solver.recordTilt(this.params.day, this.targetTiltRad);
      this.shadowsDirty = true;
    }

    if (next.moisture !== undefined && next.moisture !== prevMoisture) {
      this.vesselRig?.updateMoisture(this.params.moisture);
    }

    if (next.lightingPreset !== undefined && next.lightingPreset !== prevPreset) {
      this.currentPreset = next.lightingPreset;
      const cfg = LIGHT_CONFIGS[this.currentPreset];
      this.targetKeyPos.set(...cfg.keyPos);
      this.targetRimPos.set(...cfg.rimPos);
      this.shadowsDirty = true;
    }

    if (next.quality !== undefined && next.quality !== prevQuality) {
      this.qualitySetting = next.quality;
      const targetQ = this.pickInitialQuality(next.quality);
      if (targetQ !== this.resolvedQuality) {
        this.applyQualityTier(targetQ);
      }
    }

    if (
      next.selectedStructure !== prevSel ||
      next.isolateSelected !== prevIso
    ) {
      this.plantRig?.setVisualHighlight(
        this.hoveredStructure,
        this.params.selectedStructure,
        this.params.isolateSelected,
      );
      const isolateSoil =
        this.params.isolateSelected && this.params.selectedStructure !== null;
      this.vesselRig?.setStructureHighlight(isolateSoil);
    }

    if (next.day !== undefined && next.day !== prevDay) {
      this.shadowsDirty = true;
    }
  }

  private applyQualityTier(tier: ResolvedQuality): void {
    this.resolvedQuality = tier;
    this.renderer.setPixelRatio(this.computePixelRatio());
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && tier !== 'baixa';
    const shadowSize = this.shadowSizeFor(tier);
    if (this.keyLight.shadow.mapSize.x !== shadowSize) {
      this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }
    this.setupPostProcessing();
    this.applyDetail();
    this.shadowsDirty = true;
  }

  public setCameraView(viewId: CameraViewId): void {
    const view = VIEW_TARGETS[viewId];
    const targetPos = new THREE.Vector3(...view.pos);
    const targetLook = new THREE.Vector3(...view.target);

    if (viewId === 'macro_raiz') {
      const state = this.solver.state;
      const idx = Math.min(state.radiclePoints.length - 1, 20);
      const localPt = state.radiclePoints[idx] ?? SEED_LOCAL_POS;
      this._v1.copy(localPt);
      this._v1.applyAxisAngle(this._v2.set(0, 0, 1), this.currentTiltRad);
      this._v1.y += PIVOT_Y;
      targetLook.copy(this._v1);
      targetPos.set(this._v1.x + 1.1, Math.max(2.0, this._v1.y + 0.35), this._v1.z + 5.1);
    } else if (viewId === 'brotacao') {
      const state = this.solver.state;
      const anchor = state.leafGrowth > 0.25 ? state.epicotylTop : state.cotyledonPos;
      this._v1.copy(anchor);
      this._v1.applyAxisAngle(this._v2.set(0, 0, 1), this.currentTiltRad);
      this._v1.y += PIVOT_Y;
      targetLook.set(this._v1.x, Math.max(9.5, this._v1.y - 0.35), this._v1.z);
      targetPos.set(this._v1.x - 2.0, targetLook.y + 1.6, targetLook.z + 8.6);
    }

    if (this.params.reducedMotion || this.isSoftwareGl) {
      this.camera.position.copy(targetPos);
      this.controls.target.copy(targetLook);
      this.controls.update();
      this.camGoalPos = null;
      this.camGoalTarget = null;
      this.renderFrame();
    } else {
      this.camGoalPos = targetPos;
      this.camGoalTarget = targetLook;
    }
  }

  public resetSimulation(): void {
    this.params.day = 0;
    this.params.playing = false;
    this.params.vesselTiltDeg = 0;
    this.params.selectedStructure = null;
    this.params.isolateSelected = false;
    this.currentTiltRad = 0;
    this.targetTiltRad = 0;
    this.solver.reset(0);
    this.vesselRig?.setTilt(0);
    this.vesselRig?.setStructureHighlight(false);
    this.plantRig?.setVisualHighlight(null, null, false);
    this.setCameraView('bancada');
    this.shadowsDirty = true;
    this.callbacks.onDayUpdate(0);
  }

  public nudgeCamera(dx: number, dy: number): void {
    this.camGoalPos = null;
    this.camGoalTarget = null;
    const offset = this._v1.copy(this.camera.position).sub(this.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += dx * 0.08;
    spherical.phi = THREE.MathUtils.clamp(
      spherical.phi + dy * 0.06,
      this.controls.minPolarAngle,
      this.controls.maxPolarAngle,
    );
    offset.setFromSpherical(spherical);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      if (this.isPausedHidden) {
        return;
      }

      const tStart = performance.now();
      const rawDt = Math.min(0.08, this.clock.getDelta());
      this.elapsedSec += rawDt;

      this.stepSimulation(rawDt);
      this.renderFrame();

      const frameMs = performance.now() - tStart;
      this.updateDiagnostics(rawDt, frameMs);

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

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed || this.isPausedHidden) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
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

  private stepSimulation(dt: number): void {
    // 1. Advance timeline if playing
    if (this.params.playing) {
      // Base rate: 0.45 biological days per real second at 1x
      // Illustrative moisture gently affects rate during playback
      const moistureRate = 0.45 + 0.65 * this.params.moisture;
      const deltaDays = dt * 0.45 * this.params.speedMultiplier * moistureRate;
      const nextDay = Math.min(12, this.params.day + deltaDays);
      if (nextDay !== this.params.day) {
        this.params.day = nextDay;
        this.callbacks.onDayUpdate(nextDay);
        this.shadowsDirty = true;
      }
      if (nextDay >= 12) {
        this.params.playing = false;
      }
    }

    // 2. Smooth vessel tilt interpolation
    if (Math.abs(this.targetTiltRad - this.currentTiltRad) > 0.0008) {
      if (this.params.reducedMotion || this.isSoftwareGl) {
        this.currentTiltRad = this.targetTiltRad;
      } else {
        this.currentTiltRad = THREE.MathUtils.damp(
          this.currentTiltRad,
          this.targetTiltRad,
          8,
          dt,
        );
      }
      this.vesselRig?.setTilt(this.currentTiltRad);
      this.shadowsDirty = true;
    }

    // 3. Solve botanical growth & tropisms (zero GC)
    const morph = this.solver.solve(
      this.params.day,
      this.currentTiltRad,
      this.params.moisture,
      this.params.lightIntensity,
    );
    this.plantRig?.update(morph, this.params.moisture);
    this.vesselRig?.updateSoilHeave(morph.soilHeave);

    // 4. Smooth lighting preset transition
    const cfg = LIGHT_CONFIGS[this.currentPreset];
    const lightDamp = this.params.reducedMotion ? 24 : 3.2;
    const dampAlpha = 1 - Math.exp(-lightDamp * dt);

    this.keyLight.position.lerp(this.targetKeyPos, dampAlpha);
    this.rimLight.position.lerp(this.targetRimPos, dampAlpha);

    this._c1.setHex(cfg.keyColor);
    this.keyLight.color.lerp(this._c1, dampAlpha);
    const desiredKeyInt = cfg.keyIntensity * (0.28 + 0.86 * this.params.lightIntensity);
    this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, desiredKeyInt, dampAlpha);

    this._c1.setHex(cfg.fillSky);
    this.hemiLight.color.lerp(this._c1, dampAlpha);
    this._c1.setHex(cfg.fillGround);
    this.hemiLight.groundColor.lerp(this._c1, dampAlpha);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, cfg.fillIntensity, dampAlpha);

    this._c1.setHex(cfg.rimColor);
    this.rimLight.color.lerp(this._c1, dampAlpha);
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, cfg.rimIntensity, dampAlpha);

    this._c1.setHex(cfg.bgColor);
    this.bgColor.lerp(this._c1, dampAlpha);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.bgColor);
    }

    this._c1.setHex(cfg.skyTop);
    this.skyTop.lerp(this._c1, dampAlpha);
    this._c1.setHex(cfg.skyHorizon);
    this.skyHorizon.lerp(this._c1, dampAlpha);

    this.targetSunBeam = cfg.sunBeam * this.params.lightIntensity;
    this.currentSunBeam = THREE.MathUtils.lerp(this.currentSunBeam, this.targetSunBeam, dampAlpha);

    this.envRig?.updateAtmosphere(
      this.elapsedSec,
      this.currentSunBeam,
      this.keyLight.color,
      this.skyTop,
      this.skyHorizon,
      this.params.reducedMotion,
    );

    if (this.finalPass) {
      this.finalPass.uniforms.uExposure.value = THREE.MathUtils.lerp(
        this.finalPass.uniforms.uExposure.value,
        cfg.exposure,
        dampAlpha,
      );
      this.finalPass.uniforms.uTime.value = this.elapsedSec;
    } else {
      this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
        this.renderer.toneMappingExposure,
        cfg.exposure,
        dampAlpha,
      );
    }

    // 5. Smooth camera preset flight
    if (this.camGoalPos && this.camGoalTarget) {
      const k = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(this.camGoalPos, k);
      this.controls.target.lerp(this.camGoalTarget, k);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.04 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.04
      ) {
        this.camera.position.copy(this.camGoalPos);
        this.controls.target.copy(this.camGoalTarget);
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }

    // Clamp target above wooden bench & within studio
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 1.8, 18.0);
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -12, 12);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -8, 12);
    this.controls.update();
  }

  private renderFrame(): void {
    if (this.shadowsDirty && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowsDirty = false;
    }
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateDiagnostics(dt: number, frameCpuMs: number): void {
    const dtMs = dt * 1000;
    this.avgFrameMs = this.avgFrameMs * 0.9 + Math.max(frameCpuMs, dtMs * 0.4) * 0.1;
    this.fpsSamples++;
    this.fpsAccum += dt > 0 ? 1 / dt : 60;
    this.diagTimer += dt;

    // Automatic dynamic quality hysteresis (only on GPU, not software GL)
    if (this.qualitySetting === 'auto' && !this.isSoftwareGl) {
      if (dtMs > 28) {
        this.slowFrames++;
        this.fastFrames = 0;
        if (this.slowFrames > 25) {
          this.slowFrames = 0;
          const lower = TIERS[TIERS.indexOf(this.resolvedQuality) - 1];
          if (lower) this.applyQualityTier(lower);
        }
      } else if (dtMs < 15.5) {
        this.fastFrames++;
        this.slowFrames = 0;
        if (this.fastFrames > 90) {
          this.fastFrames = 0;
          // Nunca sobe acima do nível do aparelho
          const higher = TIERS[TIERS.indexOf(this.resolvedQuality) + 1];
          if (higher && TIERS.indexOf(higher) <= TIERS.indexOf(tierFromLevel())) {
            this.applyQualityTier(higher);
          }
        }
      } else if (this.resolvedQuality === 'ultra' && this.slowFrames > 0) {
        // Engasgos isolados a 60 fps não devem acumular até derrubar o ultra
        this.slowFrames -= 0.1;
      }
    }

    if (this.diagTimer >= 0.6) {
      const avgFps = this.fpsSamples > 0 ? Math.round(this.fpsAccum / this.fpsSamples) : 0;
      this.callbacks.onDiagnostics({
        threeVersion: THREE_PINNED_VERSION,
        rendererName: this.gpuRendererName,
        isSoftwareGl: this.isSoftwareGl,
        resolvedQuality: this.resolvedQuality,
        pixelRatio: this.renderer.getPixelRatio(),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        fps: avgFps,
        frameTimeMs: Number(this.avgFrameMs.toFixed(1)),
      });
      this.diagTimer = 0;
      this.fpsSamples = 0;
      this.fpsAccum = 0;
    }
  }

  private updatePointerNDC(ev: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickStructureAtPointer(ev: PointerEvent): StructureId | null {
    if (!this.plantRig) return null;
    this.updatePointerNDC(ev);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.plantRig.inspectableMeshes, false);
    for (const h of hits) {
      if (h.object.visible && h.object.userData.structureId) {
        return h.object.userData.structureId as StructureId;
      }
    }
    return null;
  }

  private readonly onPointerDown = (ev: PointerEvent) => {
    this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
  };

  private readonly onPointerUp = (ev: PointerEvent) => {
    const dx = ev.clientX - this.pointerDownPos.x;
    const dy = ev.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 25) return; // Dragged camera, not a click

    const hitId = this.pickStructureAtPointer(ev);
    this.callbacks.onStructureSelect(hitId);
  };

  private readonly onPointerMove = (ev: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverRaycastTime < 55) return;
    this.lastHoverRaycastTime = now;

    const hitId = this.pickStructureAtPointer(ev);
    if (hitId !== this.hoveredStructure) {
      this.hoveredStructure = hitId;
      this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      this.plantRig?.setVisualHighlight(
        this.hoveredStructure,
        this.params.selectedStructure,
        this.params.isolateSelected,
      );
      this.callbacks.onStructureHover(hitId);
    }
  };

  private readonly onResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pr = this.computePixelRatio();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height);

    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width / 2), Math.floor(height / 2));
    }
    this.renderFrame();
  };

  private readonly onLevelChange = () => {
    if (this.qualitySetting !== 'auto' || this.isSoftwareGl) return;
    const tier = tierFromLevel();
    if (TIERS.indexOf(tier) < TIERS.indexOf(this.resolvedQuality)) this.applyQualityTier(tier);
  };

  private readonly onVisibilityChange = () => {
    this.isPausedHidden = document.hidden;
    if (!document.hidden && !this.disposed) {
      this.clock.getDelta(); // reset delta jump
      this.startLoop();
    }
  };

  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.callbacks.onContextLost();
  };

  private readonly onContextRestored = () => {
    this.callbacks.onContextRestored();
    this.startLoop();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('s3d:nivel', this.onLevelChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('s3d:nivel', this.onLevelChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.controls.dispose();
    this.plantRig?.dispose();
    this.vesselRig?.dispose();
    this.envRig?.dispose();
    this.textures?.dispose();
    this.pmremTex?.dispose();
    this.disposeComposer();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

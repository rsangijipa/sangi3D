import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  GardenTelemetry,
  InteractionTool,
  QualityLevel,
  QualitySetting,
  ViewpointId,
  WeatherPresetId,
} from '../types/garden';
import {
  PBRTextureSet,
  WetnessUniforms,
  WindUniforms,
  createBarkPBR,
  createBrassPBR,
  createBromeliadLeafPBR,
  createContactShadowTexture,
  createMossPBR,
  createRopePBR,
  createTimberPBR,
} from './pbr';
import { buildCanopyArchitecture, ArchitectureResult } from './architecture';
import { buildTropicalFlora, FloraResult } from './flora';
import { buildEnvironmentalEffects, EffectsResult, SkyState } from './effects';
import {
  GradeParams,
  PostPipeline,
  createPostPipeline,
  detectQuality,
} from './postprocessing';
import { CanopyAudio } from './audio';

interface WeatherConfig {
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  skyZenith: THREE.Color;
  skyHorizon: THREE.Color;
  cloudDensity: number;
  starIntensity: number;
  shaftOpacity: number;
  rainIntensity: number;
  windStrength: number;
  fireflyIntensity: number;
  lanternStrength: number;
  grade: GradeParams;
}

const WEATHER_CONFIGS: Record<WeatherPresetId, WeatherConfig> = {
  manha: {
    sunColor: new THREE.Color('#fff2cf'),
    sunIntensity: 5.4,
    sunPos: new THREE.Vector3(16, 26, 12),
    hemiSky: new THREE.Color('#9cd4de'),
    hemiGround: new THREE.Color('#274024'),
    hemiIntensity: 0.42,
    ambientColor: new THREE.Color('#6a8f7c'),
    ambientIntensity: 0.24,
    fogColor: new THREE.Color('#8cb5a3'),
    fogDensity: 0.0175,
    skyZenith: new THREE.Color('#2d72a4'),
    skyHorizon: new THREE.Color('#b6d8c6'),
    cloudDensity: 0.42,
    starIntensity: 0.0,
    shaftOpacity: 0.145,
    rainIntensity: 0.0,
    windStrength: 0.85,
    fireflyIntensity: 0.0,
    lanternStrength: 0.06,
    grade: { exposure: 1.0, lift: 0.002, gain: 1.02, saturation: 1.08, contrast: 1.04, vignette: 0.24 },
  },
  chuva: {
    sunColor: new THREE.Color('#b8d0d8'),
    sunIntensity: 2.1,
    sunPos: new THREE.Vector3(10, 24, 14),
    hemiSky: new THREE.Color('#6f969c'),
    hemiGround: new THREE.Color('#1d3320'),
    hemiIntensity: 0.56,
    ambientColor: new THREE.Color('#4a6e63'),
    ambientIntensity: 0.32,
    fogColor: new THREE.Color('#5a7c73'),
    fogDensity: 0.0255,
    skyZenith: new THREE.Color('#2f4b52'),
    skyHorizon: new THREE.Color('#6e8c84'),
    cloudDensity: 0.92,
    starIntensity: 0.0,
    shaftOpacity: 0.02,
    rainIntensity: 1.0,
    windStrength: 1.55,
    fireflyIntensity: 0.08,
    lanternStrength: 0.42,
    grade: { exposure: 1.04, lift: 0.004, gain: 1.0, saturation: 1.12, contrast: 1.06, vignette: 0.34 },
  },
  entardecer: {
    sunColor: new THREE.Color('#ff9d52'),
    sunIntensity: 6.8, // Grazing sun compensated for low cosine
    sunPos: new THREE.Vector3(-22, 13, 14),
    hemiSky: new THREE.Color('#c27d63'),
    hemiGround: new THREE.Color('#2a2417'),
    hemiIntensity: 0.36,
    ambientColor: new THREE.Color('#785242'),
    ambientIntensity: 0.22,
    fogColor: new THREE.Color('#9c7056'),
    fogDensity: 0.019,
    skyZenith: new THREE.Color('#30436b'),
    skyHorizon: new THREE.Color('#e08b58'),
    cloudDensity: 0.55,
    starIntensity: 0.14,
    shaftOpacity: 0.18,
    rainIntensity: 0.0,
    windStrength: 0.72,
    fireflyIntensity: 0.42,
    lanternStrength: 0.58,
    grade: { exposure: 0.98, lift: 0.005, gain: 1.04, saturation: 1.14, contrast: 1.06, vignette: 0.3 },
  },
  crepusculo: {
    sunColor: new THREE.Color('#6b8cc7'),
    sunIntensity: 1.45,
    sunPos: new THREE.Vector3(-12, 22, -16),
    hemiSky: new THREE.Color('#2c4770'),
    hemiGround: new THREE.Color('#0c1b14'),
    hemiIntensity: 0.38,
    ambientColor: new THREE.Color('#1d3345'),
    ambientIntensity: 0.28,
    fogColor: new THREE.Color('#14242b'),
    fogDensity: 0.022,
    skyZenith: new THREE.Color('#071022'),
    skyHorizon: new THREE.Color('#1d3847'),
    cloudDensity: 0.38,
    starIntensity: 0.92,
    shaftOpacity: 0.01,
    rainIntensity: 0.0,
    windStrength: 0.55,
    fireflyIntensity: 1.0,
    lanternStrength: 1.0,
    grade: { exposure: 1.08, lift: 0.006, gain: 1.02, saturation: 1.06, contrast: 1.08, vignette: 0.38 },
  },
};

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  near: number;
}

const NAMED_POSES: Record<ViewpointId, CameraPose> = {
  subbosque: {
    pos: new THREE.Vector3(-1.2, 8.2, 8.8),
    target: new THREE.Vector3(-3.8, 6.7, 4.9),
    near: 0.12,
  },
  passarela: {
    pos: new THREE.Vector3(4.6, 14.3, 6.9),
    target: new THREE.Vector3(0.4, 12.8, 0.8),
    near: 0.12,
  },
  dossel: {
    pos: new THREE.Vector3(2.8, 21.3, -4.4),
    target: new THREE.Vector3(-1.4, 19.6, -8.5),
    near: 0.12,
  },
  'macro-bromelia': {
    pos: new THREE.Vector3(1.98, 13.06, 2.74),
    target: new THREE.Vector3(1.54, 12.56, 2.0),
    near: 0.04,
  },
  'macro-orquidea': {
    pos: new THREE.Vector3(6.98, 13.86, 1.18),
    target: new THREE.Vector3(7.65, 13.68, 0.65),
    near: 0.04,
  },
  panoramica: {
    pos: new THREE.Vector3(11.5, 17.8, 12.4),
    target: new THREE.Vector3(0.0, 13.2, -1.2),
    near: 0.18,
  },
};

export interface GardenEngineCallbacks {
  onProgress: (percent: number, message: string) => void;
  onReady: (telemetry: GardenTelemetry) => void;
  onTelemetry: (telemetry: GardenTelemetry) => void;
  onStatusMessage: (msg: string) => void;
}

function nextFrameNonBlocking(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(done);
    window.setTimeout(done, 45);
  });
}

// Reusable scratch math allocations (zero GC in render loop)
const _tmpForward = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _tmpMove = new THREE.Vector3();
const _tmpWorld = new THREE.Vector3();
const _tmpMouse = new THREE.Vector2();

export class GardenEngine {
  private container: HTMLElement;
  private callbacks: GardenEngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private pipeline!: PostPipeline;
  private pmremGenerator!: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private ambientLight!: THREE.AmbientLight;
  private skyAreaLight: THREE.RectAreaLight | null = null;
  private fog!: THREE.FogExp2;

  private architecture!: ArchitectureResult;
  private flora!: FloraResult;
  private effects!: EffectsResult;
  private pbrSets: PBRTextureSet[] = [];
  private extraTextures: THREE.Texture[] = [];

  private hoverRing!: THREE.Mesh;
  private audio = new CanopyAudio();

  private wetnessUniform: WetnessUniforms = { uWetness: { value: 0.22 } };
  private windUniform: WindUniforms = { uTime: { value: 0 }, uWindStrength: { value: 0.85 } };

  // State
  private probe = detectQuality();
  private qualitySetting: QualitySetting = 'auto';
  private activeQuality: QualityLevel;
  private activeViewpoint: ViewpointId = 'passarela';
  private currentWeather: WeatherPresetId = 'manha';
  private fromWeather: WeatherPresetId = 'manha';
  private weatherTransitionT = 1.0;
  private weatherPmremPending = false;
  private irrigationActive = false;
  private tool: InteractionTool = 'observar';
  private selectedSpecimenId: string | null = 'bromelia-imperial';
  private hoveredLabel: string | null = null;
  private reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private contextLost = false;

  // Blended live weather values
  private liveRain = 0;
  private liveFirefly = 0;
  private liveLantern = 0.06;
  private liveShaftOpacity = 0.145;
  private liveHorizon = new THREE.Color('#b6d8c6');
  private liveZenith = new THREE.Color('#2d72a4');
  private liveSunColor = new THREE.Color('#fff2cf');
  private liveSunDir = new THREE.Vector3(0.5, 0.7, 0.35).normalize();
  private liveGrade: GradeParams = { ...WEATHER_CONFIGS.manha.grade };

  // Smooth camera transition
  private flightActive = false;
  private flightTargetPos = new THREE.Vector3();
  private flightTargetLook = new THREE.Vector3();
  private flightTargetNear = 0.12;

  // Pointer & keyboard interaction
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private keysPressed = new Set<string>();

  // Loop & adaptive resolution
  private disposed = false;
  private paused = false;
  private visibleInViewport = true;
  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastTelemetryTime = 0;
  private adaptiveScale = 1.0;
  private smoothedFrameMs = 16;
  private lastAdaptiveCheck = 0;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(container: HTMLElement, callbacks: GardenEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.activeQuality = this.probe.detected;
  }

  public async init(): Promise<void> {
    this.callbacks.onProgress(8, 'Preparando o espaço no dossel tropical…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    // 1. WebGLRenderer (no native antialias — MSAA handled in HalfFloat EffectComposer)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.shadowMap.enabled = !this.probe.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const texSize = this.activeQuality === 'cinema' ? 512 : 256;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#8cb5a3', 0.0175);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.12, 180);
    this.camera.position.copy(NAMED_POSES.passarela.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(NAMED_POSES.passarela.target);
    this.controls.enableDamping = !this.probe.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 0.45;
    this.controls.maxDistance = 30;
    this.controls.maxPolarAngle = Math.PI * 0.82;
    this.controls.minPolarAngle = 0.12;
    this.controls.addEventListener('start', () => {
      this.flightActive = false;
    });

    this.callbacks.onProgress(24, 'Sintetizando cascas, musgos e madeira úmida…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 2. Procedural periodic PBR texture library
    const barkPBR = createBarkPBR(texSize, maxAniso);
    const timberPBR = createTimberPBR(texSize, maxAniso);
    const mossPBR = createMossPBR(texSize, maxAniso);
    const leafPBR = createBromeliadLeafPBR(this.activeQuality === 'cinema' ? 512 : 256, maxAniso);
    const brassPBR = createBrassPBR(256, maxAniso);
    const ropePBR = createRopePBR(256, maxAniso);
    this.pbrSets.push(barkPBR, timberPBR, mossPBR, leafPBR, brassPBR, ropePBR);

    const contactShadowTex = createContactShadowTexture();
    this.extraTextures.push(contactShadowTex);

    this.callbacks.onProgress(46, 'Erguendo passarelas suspensas e sistema de irrigação…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 3. Lighting Rig (Strong key sun × soft cool canopy fill)
    this.sunLight = new THREE.DirectionalLight('#fff2cf', 5.4);
    this.sunLight.position.set(16, 26, 12);
    this.sunLight.target.position.set(0, 12, -1);
    this.sunLight.castShadow = !this.probe.isSoftwareGl;
    const shadowSize = this.activeQuality === 'cinema' ? 2048 : this.activeQuality === 'equilibrada' ? 1024 : 512;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.radius = 3.0;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 68;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 18;
    this.sunLight.shadow.camera.bottom = -18;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.sunLight, this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight('#9cd4de', '#274024', 0.42);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight('#6a8f7c', 0.24);
    this.scene.add(this.ambientLight);

    // Single overhead RectAreaLight canopy sky fill strictly in Cinema on hardware GPU
    if (this.activeQuality === 'cinema' && !this.probe.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.skyAreaLight = new THREE.RectAreaLight('#b8e6d8', 1.4, 16, 16);
      this.skyAreaLight.position.set(0, 23, 0);
      this.skyAreaLight.lookAt(0, 12, 0);
      this.scene.add(this.skyAreaLight);
    }

    // 4. Architecture (Suspended walkways, decks, brass lanterns, irrigation nozzles & valves)
    this.architecture = buildCanopyArchitecture({
      timberPBR,
      brassPBR,
      ropePBR,
      contactShadowTex,
      wetness: this.wetnessUniform,
      isCinema: this.activeQuality === 'cinema',
    });
    this.scene.add(this.architecture.group);

    this.callbacks.onProgress(68, 'Cultivando bromélias-tanque, orquídeas e microecossistemas…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 5. Procedural Flora (Emergent trees, aerial roots, ferns, moss, hero bromeliads + frogs + tadpoles, orchids)
    this.flora = buildTropicalFlora({
      barkPBR,
      mossPBR,
      leafPBR,
      contactShadowTex,
      wetness: this.wetnessUniform,
      wind: this.windUniform,
      maxAnisotropy: maxAniso,
      isCinema: this.activeQuality === 'cinema',
    });
    this.scene.add(this.flora.group);

    this.callbacks.onProgress(84, 'Calibrando luz filtrada, fachos volumétricos e insetos…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    // 6. GPU Environmental Effects (Dynamic sky, sunbeams, dust, rain, irrigation mist, insects, fireflies)
    this.effects = buildEnvironmentalEffects({
      nozzles: this.architecture.nozzles,
      isCinema: this.activeQuality === 'cinema',
      isLeve: this.activeQuality === 'leve',
    });
    this.scene.add(this.effects.group);

    // Subtle soft selection/hover highlight ring
    const ringGeom = new THREE.RingGeometry(0.42, 0.49, 32);
    ringGeom.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#a4f0b8'),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hoverRing = new THREE.Mesh(ringGeom, ringMat);
    this.hoverRing.visible = false;
    this.hoverRing.userData.noAO = true;
    this.scene.add(this.hoverRing);

    // 7. PMREM environment generated from our own procedural tropical sky dome
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.applyWeatherImmediate('manha');
    this.regenerateEnvironmentPMREM();

    // 8. Post-processing pipeline
    this.pipeline = createPostPipeline({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      quality: this.activeQuality,
      isSoftwareGl: this.probe.isSoftwareGl,
      width,
      height,
    });

    // Initial shadow bake
    this.refreshShadows();

    this.callbacks.onProgress(95, 'Compilando shaders para abertura suave…');
    await nextFrameNonBlocking();
    if (this.disposed) return;

    if (!this.probe.isSoftwareGl && typeof this.renderer.compileAsync === 'function') {
      try {
        await this.renderer.compileAsync(this.scene, this.camera);
      } catch {
        // Ignore if driver doesn't support async compile
      }
    }

    if (this.disposed) return;

    this.bindEvents();
    this.callbacks.onProgress(100, 'Jardim suspenso pronto.');
    this.callbacks.onReady(this.getTelemetry());

    this.clock.start();
    this.scheduleNextTick();
  }

  private regenerateEnvironmentPMREM(): void {
    if (!this.pmremGenerator || this.disposed) return;
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.envRenderTarget = this.pmremGenerator.fromScene(this.effects.skyScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
  }

  public refreshShadows(): void {
    if (this.renderer && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private applyWeatherImmediate(presetId: WeatherPresetId): void {
    const cfg = WEATHER_CONFIGS[presetId];
    this.currentWeather = presetId;
    this.fromWeather = presetId;
    this.weatherTransitionT = 1.0;

    this.sunLight.color.copy(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.sunLight.position.copy(cfg.sunPos);
    this.hemiLight.color.copy(cfg.hemiSky);
    this.hemiLight.groundColor.copy(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.ambientLight.color.copy(cfg.ambientColor);
    this.ambientLight.intensity = cfg.ambientIntensity;
    this.fog.color.copy(cfg.fogColor);
    this.fog.density = cfg.fogDensity;

    this.liveZenith.copy(cfg.skyZenith);
    this.liveHorizon.copy(cfg.skyHorizon);
    this.liveSunColor.copy(cfg.sunColor);
    this.liveSunDir.copy(cfg.sunPos).normalize();
    this.liveRain = cfg.rainIntensity;
    this.liveFirefly = cfg.fireflyIntensity;
    this.liveLantern = cfg.lanternStrength;
    this.liveShaftOpacity = cfg.shaftOpacity;
    this.windUniform.uWindStrength.value = cfg.windStrength;
    this.liveGrade = { ...cfg.grade };

    const skyState: SkyState = {
      zenith: this.liveZenith,
      horizon: this.liveHorizon,
      sunColor: this.liveSunColor,
      sunDir: this.liveSunDir,
      cloudDensity: cfg.cloudDensity,
      starIntensity: cfg.starIntensity,
      shaftOpacity: cfg.shaftOpacity,
    };
    this.effects.updateSky(skyState, this.elapsed);
  }

  public setWeather(presetId: WeatherPresetId): void {
    if (presetId === this.currentWeather && this.weatherTransitionT >= 1.0) return;
    this.fromWeather = this.currentWeather;
    this.currentWeather = presetId;
    this.weatherTransitionT = 0.0;
    this.weatherPmremPending = true;
    this.audio.setState(this.currentWeather, this.irrigationActive, this.camera.position.y);

    const labels: Record<WeatherPresetId, string> = {
      manha: 'Manhã na mata: raios filtrados aquecendo o dossel',
      chuva: 'Chuva tropical: os tanques das bromélias começam a encher',
      entardecer: 'Pôr do sol dourado realçando brácteas e orquídeas',
      crepusculo: 'Crepúsculo úmido: lanternas acesas e vaga-lumes no dossel',
    };
    this.callbacks.onStatusMessage(labels[presetId]);
    this.emitTelemetryNow();
  }

  public toggleIrrigation(force?: boolean): void {
    this.irrigationActive = typeof force === 'boolean' ? force : !this.irrigationActive;
    this.audio.playValveClink(this.irrigationActive);
    this.audio.setState(this.currentWeather, this.irrigationActive, this.camera.position.y);
    this.callbacks.onStatusMessage(
      this.irrigationActive
        ? 'Irrigação ligada: nebulizadores hidratam as bromélias e orquídeas'
        : 'Irrigação fechada: gotículas escorrem lentamente para os tanques',
    );
    this.emitTelemetryNow();
  }

  public setTool(tool: InteractionTool): void {
    this.tool = tool;
    this.callbacks.onStatusMessage(
      tool === 'gotejar'
        ? 'Modo Gotejar ativo: toque em qualquer bromélia para pingar água no tanque'
        : 'Modo Observar ativo: toque em uma planta para aproximar em escala macro',
    );
  }

  public goToViewpoint(id: ViewpointId): void {
    this.activeViewpoint = id;
    const pose = NAMED_POSES[id];
    this.flightTargetPos.copy(pose.pos);
    this.flightTargetLook.copy(pose.target);
    this.flightTargetNear = pose.near;
    this.flightActive = true;

    if (id === 'macro-bromelia') {
      this.selectedSpecimenId = 'bromelia-imperial';
    } else if (id === 'macro-orquidea') {
      this.selectedSpecimenId = 'orquidea-cattleya';
    }
    this.audio.playWoodTap();
    this.emitTelemetryNow();
  }

  public focusSpecimen(specimenId: string): void {
    const sp = this.flora.specimens.find((s) => s.snapshot.id === specimenId);
    if (!sp) return;
    this.selectedSpecimenId = specimenId;
    this.activeViewpoint = sp.snapshot.kind === 'orquidea' ? 'macro-orquidea' : 'macro-bromelia';
    this.flightTargetPos.copy(sp.worldPosition).add(sp.macroCameraOffset);
    this.flightTargetLook.copy(sp.worldPosition).add(sp.macroTargetOffset);
    this.flightTargetNear = 0.04;
    this.flightActive = true;
    this.audio.playWoodTap();
    this.callbacks.onStatusMessage(`Observando em escala macro: ${sp.snapshot.name}`);
    this.emitTelemetryNow();
  }

  public mistSpecimen(specimenId: string): void {
    const sp = this.flora.specimens.find((s) => s.snapshot.id === specimenId);
    if (!sp) return;
    this.flora.triggerSplashOnSpecimen(specimenId, 9);
    this.audio.playWaterDrop(0.28, 760 + Math.random() * 260);
    this.wetnessUniform.uWetness.value = Math.min(1, this.wetnessUniform.uWetness.value + 0.08);
    this.callbacks.onStatusMessage(
      `Gotas frescas em ${sp.snapshot.name} · nível em ${Math.round(sp.snapshot.waterLevel)}%`,
    );
    this.emitTelemetryNow();
  }

  public setQualitySetting(setting: QualitySetting): void {
    this.qualitySetting = setting;
    const targetQuality: QualityLevel = setting === 'auto' ? this.probe.detected : setting;
    if (targetQuality !== this.activeQuality) {
      this.activeQuality = targetQuality;
      this.adaptiveScale = 1.0;
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.pipeline.setQuality(this.activeQuality, w, h, this.adaptiveScale);
      const shadowSize =
        this.activeQuality === 'cinema' ? 2048 : this.activeQuality === 'equilibrada' ? 1024 : 512;
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.refreshShadows();
    }
    this.emitTelemetryNow();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
  }

  public setAudioVolume(vol: number): void {
    this.audio.setVolume(vol);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public getTelemetry(): GardenTelemetry {
    const bromeliads = this.flora?.specimens.filter((s) => s.snapshot.kind === 'bromelia') ?? [];
    const avgTank =
      bromeliads.length > 0
        ? bromeliads.reduce((acc, b) => acc + b.snapshot.waterLevel, 0) / bromeliads.length
        : 60;
    const selected =
      this.flora?.specimens.find((s) => s.snapshot.id === this.selectedSpecimenId)?.snapshot ?? null;

    return {
      currentAltitudeMeters: Number(Math.max(2, this.camera?.position.y ?? 12).toFixed(1)),
      activeViewpoint: this.activeViewpoint,
      weather: this.currentWeather,
      irrigationActive: this.irrigationActive,
      wetnessPercent: Math.round(this.wetnessUniform.uWetness.value * 100),
      avgTankFillPercent: Math.round(avgTank),
      detectedQuality: this.probe.detected,
      activeQuality: this.activeQuality,
      qualitySetting: this.qualitySetting,
      selectedSpecimen: selected ? { ...selected, waterLevel: Math.round(selected.waterLevel) } : null,
      hoveredLabel: this.hoveredLabel,
      specimens: (this.flora?.specimens ?? []).map((s) => ({
        ...s.snapshot,
        waterLevel: Math.round(s.snapshot.waterLevel),
      })),
      contextLost: this.contextLost,
    };
  }

  private emitTelemetryNow(): void {
    if (this.disposed) return;
    this.callbacks.onTelemetry(this.getTelemetry());
  }

  // === INPUT & LIFECYCLE EVENTS ===
  private onResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pipeline.resize(w, h, this.adaptiveScale);
  };

  private onVisibilityChange = () => {
    this.paused = document.hidden;
    this.audio.setPaused(this.paused || !this.visibleInViewport);
    if (!this.paused && this.visibleInViewport && !this.disposed && this.frameId === 0) {
      this.clock.getDelta();
      this.scheduleNextTick();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.paused = true;
    this.emitTelemetryNow();
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.paused = false;
    this.regenerateEnvironmentPMREM();
    this.refreshShadows();
    this.emitTelemetryNow();
    if (!this.disposed && this.frameId === 0) {
      this.clock.getDelta();
      this.scheduleNextTick();
    }
  };

  private getInteractTargets(): THREE.Object3D[] {
    return [...this.flora.interactiveMeshes, ...this.architecture.interactiveMeshes];
  }

  private updateMouseCoords(ev: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _tmpMouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    _tmpMouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (ev: PointerEvent) => {
    this.pointerDownPos.set(ev.clientX, ev.clientY);
  };

  private onPointerMove = (ev: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 48) return;
    this.lastHoverRaycast = now;

    this.updateMouseCoords(ev);
    this.raycaster.setFromCamera(_tmpMouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.getInteractTargets(), false);

    if (hits.length > 0) {
      const obj = hits[0].object;
      const label = String(obj.userData.label || '');
      this.renderer.domElement.style.cursor = 'pointer';
      obj.getWorldPosition(_tmpWorld);
      this.hoverRing.position.set(_tmpWorld.x, _tmpWorld.y - 0.16, _tmpWorld.z);
      this.hoverRing.visible = true;
      if (this.hoveredLabel !== label) {
        this.hoveredLabel = label;
        this.emitTelemetryNow();
      }
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      this.hoverRing.visible = false;
      if (this.hoveredLabel !== null) {
        this.hoveredLabel = null;
        this.emitTelemetryNow();
      }
    }
  };

  private onPointerUp = (ev: PointerEvent) => {
    const dragDist = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
    if (dragDist > 7) return; // Dragged orbit, not a tap/click

    this.updateMouseCoords(ev);
    this.raycaster.setFromCamera(_tmpMouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.getInteractTargets(), false);
    if (hits.length === 0) return;

    const hitObj = hits[0].object;
    const type = hitObj.userData.interactType as string;
    const id = hitObj.userData.specimenId as string;

    if (type === 'valvula') {
      this.toggleIrrigation();
      return;
    }

    if (type === 'bromelia' || type === 'orquidea') {
      if (this.tool === 'gotejar') {
        this.selectedSpecimenId = id;
        this.mistSpecimen(id);
      } else {
        // Clicking an already-selected specimen in macro mode triggers a tactile droplet!
        const alreadyClose =
          this.selectedSpecimenId === id &&
          this.camera.position.distanceTo(hits[0].point) < 1.85;
        if (alreadyClose) {
          this.mistSpecimen(id);
        } else {
          this.focusSpecimen(id);
        }
      }
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keysPressed.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost, false);
    dom.addEventListener('webglcontextrestored', this.onContextRestored, false);

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        this.visibleInViewport = entry ? entry.isIntersecting : true;
        this.audio.setPaused(this.paused || !this.visibleInViewport);
        if (this.visibleInViewport && !this.paused && !this.disposed && this.frameId === 0) {
          this.clock.getDelta();
          this.scheduleNextTick();
        }
      });
      this.intersectionObserver.observe(this.container);
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed || this.paused || !this.visibleInViewport || this.contextLost) {
      this.frameId = 0;
      return;
    }
    if (this.probe.isSoftwareGl) {
      this.afterDraw(() => this.tick());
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
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private updateWeatherBlend(dt: number): void {
    if (this.weatherTransitionT >= 1.0) return;

    this.weatherTransitionT = Math.min(1.0, this.weatherTransitionT + dt / 3.5);
    const t = this.weatherTransitionT;
    const ease = t * t * (3 - 2 * t);

    const a = WEATHER_CONFIGS[this.fromWeather];
    const b = WEATHER_CONFIGS[this.currentWeather];

    this.sunLight.color.lerpColors(a.sunColor, b.sunColor, ease);
    this.sunLight.intensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, ease);
    this.sunLight.position.lerpVectors(a.sunPos, b.sunPos, ease);

    this.hemiLight.color.lerpColors(a.hemiSky, b.hemiSky, ease);
    this.hemiLight.groundColor.lerpColors(a.hemiGround, b.hemiGround, ease);
    this.hemiLight.intensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, ease);

    this.ambientLight.color.lerpColors(a.ambientColor, b.ambientColor, ease);
    this.ambientLight.intensity = THREE.MathUtils.lerp(a.ambientIntensity, b.ambientIntensity, ease);

    this.fog.color.lerpColors(a.fogColor, b.fogColor, ease);
    this.fog.density = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, ease);

    this.liveZenith.lerpColors(a.skyZenith, b.skyZenith, ease);
    this.liveHorizon.lerpColors(a.skyHorizon, b.skyHorizon, ease);
    this.liveSunColor.lerpColors(a.sunColor, b.sunColor, ease);
    this.liveSunDir.copy(this.sunLight.position).normalize();

    this.liveRain = THREE.MathUtils.lerp(a.rainIntensity, b.rainIntensity, ease);
    this.liveFirefly = THREE.MathUtils.lerp(a.fireflyIntensity, b.fireflyIntensity, ease);
    this.liveLantern = THREE.MathUtils.lerp(a.lanternStrength, b.lanternStrength, ease);
    this.liveShaftOpacity = THREE.MathUtils.lerp(a.shaftOpacity, b.shaftOpacity, ease);
    this.windUniform.uWindStrength.value = THREE.MathUtils.lerp(a.windStrength, b.windStrength, ease);

    this.liveGrade.exposure = THREE.MathUtils.lerp(a.grade.exposure, b.grade.exposure, ease);
    this.liveGrade.lift = THREE.MathUtils.lerp(a.grade.lift, b.grade.lift, ease);
    this.liveGrade.gain = THREE.MathUtils.lerp(a.grade.gain, b.grade.gain, ease);
    this.liveGrade.saturation = THREE.MathUtils.lerp(a.grade.saturation, b.grade.saturation, ease);
    this.liveGrade.contrast = THREE.MathUtils.lerp(a.grade.contrast, b.grade.contrast, ease);
    this.liveGrade.vignette = THREE.MathUtils.lerp(a.grade.vignette, b.grade.vignette, ease);

    this.effects.updateSky(
      {
        zenith: this.liveZenith,
        horizon: this.liveHorizon,
        sunColor: this.liveSunColor,
        sunDir: this.liveSunDir,
        cloudDensity: THREE.MathUtils.lerp(a.cloudDensity, b.cloudDensity, ease),
        starIntensity: THREE.MathUtils.lerp(a.starIntensity, b.starIntensity, ease),
        shaftOpacity: this.liveShaftOpacity,
      },
      this.elapsed,
    );

    // Update shadows on demand while sun angle is moving
    this.refreshShadows();

    // Regenerate scene-driven PMREM sky reflections once transition settles
    if (this.weatherTransitionT >= 1.0 && this.weatherPmremPending) {
      this.weatherPmremPending = false;
      this.regenerateEnvironmentPMREM();
    }
  }

  private updateCameraNavigation(dt: number): void {
    // Keyboard gentle canopy glide (WASD + Q/E elevation)
    const speed = 5.4 * dt;
    let moved = false;
    _tmpMove.set(0, 0, 0);
    this.camera.getWorldDirection(_tmpForward);
    _tmpForward.y = 0;
    if (_tmpForward.lengthSq() > 0.0001) _tmpForward.normalize();
    _tmpRight.crossVectors(_tmpForward, THREE.Object3D.DEFAULT_UP).normalize();

    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) {
      _tmpMove.addScaledVector(_tmpForward, speed);
      moved = true;
    }
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) {
      _tmpMove.addScaledVector(_tmpForward, -speed);
      moved = true;
    }
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) {
      _tmpMove.addScaledVector(_tmpRight, speed);
      moved = true;
    }
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) {
      _tmpMove.addScaledVector(_tmpRight, -speed);
      moved = true;
    }
    if (this.keysPressed.has('KeyE') || this.keysPressed.has('PageUp')) {
      _tmpMove.y += speed * 0.85;
      moved = true;
    }
    if (this.keysPressed.has('KeyQ') || this.keysPressed.has('PageDown')) {
      _tmpMove.y -= speed * 0.85;
      moved = true;
    }

    if (moved) {
      this.flightActive = false;
      this.camera.position.add(_tmpMove);
      this.controls.target.add(_tmpMove);
    }

    // Smooth exponential damped camera flight to named viewpoints or macro targets
    if (this.flightActive) {
      const lambda = this.reducedMotion ? 16 : 4.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.flightTargetPos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.flightTargetPos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.flightTargetPos.z, lambda, dt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.flightTargetLook.x, lambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.flightTargetLook.y, lambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.flightTargetLook.z, lambda, dt);

      const newNear = THREE.MathUtils.damp(this.camera.near, this.flightTargetNear, lambda, dt);
      if (Math.abs(newNear - this.camera.near) > 0.0005) {
        this.camera.near = newNear;
        this.camera.updateProjectionMatrix();
      }

      if (
        this.camera.position.distanceTo(this.flightTargetPos) < 0.025 &&
        this.controls.target.distanceTo(this.flightTargetLook) < 0.025
      ) {
        this.flightActive = false;
      }
    }

    // Keep camera inside breathable rainforest canopy boundaries (never below abyss or outside grove)
    this.camera.position.y = Math.max(4.4, Math.min(27.5, this.camera.position.y));
    this.controls.target.y = Math.max(4.5, Math.min(25.0, this.controls.target.y));
    const horizDist = Math.hypot(this.camera.position.x, this.camera.position.z);
    if (horizDist > 22) {
      const clampScale = 22 / horizDist;
      this.camera.position.x *= clampScale;
      this.camera.position.z *= clampScale;
    }

    this.controls.update();
  }

  private tick(): void {
    this.frameId = 0;
    if (this.disposed || this.paused || !this.visibleInViewport || this.contextLost) return;

    const frameStart = performance.now();
    const rawDt = this.clock.getDelta();
    const dt = Math.max(1 / 120, Math.min(0.08, rawDt));
    this.elapsed += dt;

    this.windUniform.uTime.value = this.elapsed * (this.reducedMotion ? 0.2 : 1.0);

    // 1. Update smooth weather transitions
    this.updateWeatherBlend(dt);

    // 2. Surface wetness response (rain + irrigation saturate timber, bark, moss, leaves)
    const targetWetness = Math.min(
      1.0,
      0.16 + this.liveRain * 0.84 + (this.irrigationActive ? 0.56 : 0),
    );
    this.wetnessUniform.uWetness.value = THREE.MathUtils.damp(
      this.wetnessUniform.uWetness.value,
      targetWetness,
      targetWetness > this.wetnessUniform.uWetness.value ? 0.85 : 0.25,
      dt,
    );

    // 3. Update architecture (valves + warm lanterns)
    this.architecture.update(this.elapsed, dt, this.irrigationActive, this.liveLantern);

    // 4. Update botanical tanks, droplets, tree frogs, and swimming larvae
    this.flora.update(
      this.elapsed,
      dt,
      this.liveRain,
      this.irrigationActive,
      this.liveHorizon,
      this.liveSunColor,
    );

    // 5. Update GPU effects (sky clouds, sunbeams, dust, rain, mist, fireflies, butterflies, dragonflies)
    this.effects.update(
      this.elapsed,
      dt,
      this.camera,
      this.liveRain,
      this.irrigationActive,
      this.liveFirefly,
      this.liveShaftOpacity,
      this.reducedMotion,
    );

    // Gentle breathing scale on hover indicator ring
    if (this.hoverRing.visible) {
      this.hoverRing.scale.setScalar(1 + Math.sin(this.elapsed * 3.5) * 0.04);
    }

    // 6. Camera damping & constraints
    this.updateCameraNavigation(dt);

    // 7. Render frame via post-processing pipeline
    this.pipeline.render(this.liveGrade, this.elapsed);

    // 8. Adaptive resolution scaling with hysteresis (hardware GPU only)
    const frameMs = performance.now() - frameStart;
    this.smoothedFrameMs = this.smoothedFrameMs * 0.92 + frameMs * 0.08;
    if (!this.probe.isSoftwareGl && frameStart - this.lastAdaptiveCheck > 1800) {
      this.lastAdaptiveCheck = frameStart;
      let nextScale = this.adaptiveScale;
      if (this.smoothedFrameMs > 24 && this.adaptiveScale > 0.65) {
        nextScale = Math.max(0.65, this.adaptiveScale * 0.9);
      } else if (this.smoothedFrameMs < 17 && this.adaptiveScale < 1.0) {
        nextScale = Math.min(1.0, this.adaptiveScale + 0.04);
      }
      if (Math.abs(nextScale - this.adaptiveScale) > 0.015) {
        this.adaptiveScale = nextScale;
        this.pipeline.resize(
          Math.max(1, this.container.clientWidth),
          Math.max(1, this.container.clientHeight),
          this.adaptiveScale,
        );
      }
    }

    // 9. Throttled UI telemetry sync (~3 Hz)
    if (frameStart - this.lastTelemetryTime > 320) {
      this.lastTelemetryTime = frameStart;
      this.audio.setState(this.currentWeather, this.irrigationActive, this.camera.position.y);
      this.emitTelemetryNow();
    }

    this.scheduleNextTick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.frameId = 0;

    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);

    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
      this.intersectionObserver = null;
    }

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('pointermove', this.onPointerMove);
      dom.removeEventListener('pointerup', this.onPointerUp);
      dom.removeEventListener('webglcontextlost', this.onContextLost);
      dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    }

    this.audio.dispose();
    this.controls?.dispose();
    this.architecture?.dispose();
    this.flora?.dispose();
    this.effects?.dispose();
    this.pipeline?.dispose();

    if (this.hoverRing) {
      this.hoverRing.geometry.dispose();
      (this.hoverRing.material as THREE.Material).dispose();
    }

    this.pbrSets.forEach((p) => p.dispose());
    this.extraTextures.forEach((t) => t.dispose());
    this.envRenderTarget?.dispose();
    this.pmremGenerator?.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}

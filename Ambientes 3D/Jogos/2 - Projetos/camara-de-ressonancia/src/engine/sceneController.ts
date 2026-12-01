import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type {
  AcousticReadout,
  CameraPreset,
  InstrumentMode,
  MaterialId,
  QualitySetting,
  QualityTier,
  SculptureNodeConfig,
  StudioLightingMood,
} from '../types/resonance';
import { MATERIAL_SPECS } from '../types/resonance';
import { AcousticAudioEngine } from './audio';
import { createStudioEffects, type StudioEffectsRig } from './effects';
import {
  buildStudioArchitecture,
  ChladniInstrument,
  disposeObject3D,
  MembraneInstrument,
  NaturalInstrument,
  SculptureSystem,
  StringsInstrument,
} from './model';
import { PBRMaterialLibrary } from './pbr';

const FinalStudioShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uLift: { value: new THREE.Vector3(0.01, 0.01, 0.014) },
    uGain: { value: new THREE.Vector3(1.03, 1.0, 0.96) },
    uSaturation: { value: 1.06 },
    uContrast: { value: 1.04 },
    uExposure: { value: 1.08 },
    uVignette: { value: 0.36 },
    uGrain: { value: 0.022 },
    uChromatic: { value: 0.0 },
    uDofBlur: { value: 0.0 },
    uFocusCenter: { value: new THREE.Vector2(0.5, 0.5) },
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
    uniform vec2 uResolution;
    uniform float uTime;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uExposure;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uDofBlur;
    uniform vec2 uFocusCenter;
    varying vec2 vUv;

    // ACES Filmic approximation (Stephen Hill)
    vec3 acesFilmic(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);

      // Optional controlled optical lens blur outside focus center (Cinema/Photo mode)
      vec3 col;
      float dofRadius = max(0.0, length(vUv - uFocusCenter) - 0.16) * uDofBlur;
      if (dofRadius > 0.0005) {
        vec2 px = (1.0 / uResolution) * dofRadius * 8.0;
        vec3 acc = texture2D(tDiffuse, vUv).rgb * 0.28;
        acc += texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb * 0.18;
        acc += texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb * 0.18;
        acc += texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb * 0.18;
        acc += texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb * 0.18;
        col = acc;
      } else if (uChromatic > 0.00001) {
        vec2 offset = dir * uChromatic * dist;
        col.r = texture2D(tDiffuse, vUv - offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure & ACES Filmic tone mapping
      col = acesFilmic(col * uExposure);

      // Lift / Gain / Contrast / Saturation grading
      col = col * uGain + uLift;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      col = clamp(col, 0.0, 1.0);

      // Vignette
      float vig = smoothstep(0.95, 0.28, dist * (0.85 + uVignette));
      col *= mix(1.0 - uVignette * 0.55, 1.0, vig);

      // Subtle animated film grain
      float n = (hash12(vUv * uResolution + fract(uTime * 17.3) * 100.0) - 0.5) * uGrain;
      col = clamp(col + n, 0.0, 1.0);

      // sRGB output encoding
      col = linearToSRGB(col);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface QualityDetectionResult {
  tier: QualityTier;
  isSoftwareGl: boolean;
  gpuName: string;
}

export function detectQuality(): QualityDetectionResult {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      return { tier: 'light', isSoftwareGl: true, gpuName: 'Fallback' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)) {
      return { tier: 'light', isSoftwareGl: true, gpuName: gpu };
    }
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    if (isMobile || /Intel|Mali|Adreno|Apple GPU/i.test(gpu)) {
      return { tier: 'balanced', isSoftwareGl: false, gpuName: gpu };
    }
    return { tier: 'cinema', isSoftwareGl: false, gpuName: gpu };
  } catch {
    return { tier: 'balanced', isSoftwareGl: false, gpuName: 'Unknown' };
  }
}

export interface SceneParams {
  mode: InstrumentMode;
  material: MaterialId;
  playing: boolean;
  frequency: number;
  tension: number;
  damping: number;
  amplitude: number;
  modeN: number;
  modeM: number;
  chladniShape: 'square' | 'circle';
  bridgePosition: number;
  qualitySetting: QualitySetting;
  dynamicResolution: boolean;
  reducedMotion: boolean;
  showAcousticField: boolean;
  lightingMood: StudioLightingMood;
  dofBlur: number;
  sculptureNodes: SculptureNodeConfig[];
  selectedNodeId: string | null;
}

export interface SceneCallbacks {
  onReadout: (readout: AcousticReadout) => void;
  onStatusMessage: (msg: string) => void;
  onSelectSculptureNode: (id: string | null) => void;
  onPlaceSculptureNodeAt: (x: number, z: number) => void;
  onContextLostChange: (lost: boolean) => void;
}

export class ResonanceSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private composer: EffectComposer | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;

  private pbr: PBRMaterialLibrary;
  private effects: StudioEffectsRig;
  public audio: AcousticAudioEngine;

  // Lights & environment
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private areaLight: THREE.RectAreaLight | null = null;
  private envTex: THREE.Texture | null = null;
  private windowGlowMat: THREE.MeshBasicMaterial;

  // Instruments
  private chladni: ChladniInstrument;
  private membrane: MembraneInstrument;
  private strings: StringsInstrument;
  private natural: NaturalInstrument;
  private sculpture: SculptureSystem;
  private benchHitPlane: THREE.Mesh;

  // Interaction
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private isDraggingInstrument = false;
  private lastPluckedString = -1;
  private lastPointerDownPos = { x: 0, y: 0 };
  private hoveredInteractive = false;

  // Camera smooth damping preset transition
  private camTransitioning = false;
  private camTargetPos = new THREE.Vector3(0, 0.95, 1.48);
  private camTargetLook = new THREE.Vector3(0, 0.14, 0);

  // State & Loop
  private params: SceneParams;
  private callbacks: SceneCallbacks;
  private detection: QualityDetectionResult;
  private resolvedQuality: QualityTier;
  private dynamicScale = 1.0;
  private frameId = 0;
  private disposed = false;
  private isHidden = false;
  private contextLost = false;
  private lastTime = performance.now();
  private elapsedTime = 0;
  private smoothedFrameMs = 16.6;
  private readoutAccum = 0;
  private shadowsDirty = true;

  // Lighting mood transition
  private moodBlend = 1;
  private currentKeyColor = new THREE.Color(0xffe1b8);
  private targetKeyColor = new THREE.Color(0xffe1b8);
  private currentBgColor = new THREE.Color(0x0b0c0e);
  private targetBgColor = new THREE.Color(0x0b0c0e);

  constructor(container: HTMLElement, initialParams: SceneParams, callbacks: SceneCallbacks) {
    this.container = container;
    this.params = initialParams;
    this.callbacks = callbacks;
    this.detection = detectQuality();
    this.resolvedQuality =
      initialParams.qualitySetting === 'auto' ? this.detection.tier : initialParams.qualitySetting;

    this.audio = new AcousticAudioEngine();

    // 1. WebGLRenderer without native antialias (EffectComposer provides MSAA)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.detection.isSoftwareGl ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.detection.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = this.currentBgColor.clone();
    this.scene.fog = new THREE.FogExp2(0x0b0c0e, 0.14);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 30);
    this.camera.position.copy(this.camTargetPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.detection.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.55;
    this.controls.maxDistance = 3.6;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.target.copy(this.camTargetLook);
    this.controls.addEventListener('start', () => {
      this.camTransitioning = false;
    });

    // 3. PBR Library + Studio Architecture
    const texSize = this.resolvedQuality === 'light' ? 256 : 512;
    this.pbr = new PBRMaterialLibrary(this.renderer.capabilities.getMaxAnisotropy(), texSize);

    const studio = buildStudioArchitecture(this.pbr);
    this.windowGlowMat = studio.windowGlowMat;
    this.scene.add(studio.group);

    // Invisible bench raycast target for placing sculpture nodes
    this.benchHitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.4),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.benchHitPlane.rotation.x = -Math.PI / 2;
    this.benchHitPlane.position.y = 0.002;
    this.benchHitPlane.userData.interactiveType = 'bench';
    this.scene.add(this.benchHitPlane);

    // 4. Instruments
    this.chladni = new ChladniInstrument(this.pbr, initialParams.material);
    this.chladni.setShape(initialParams.chladniShape);
    this.membrane = new MembraneInstrument(this.pbr, initialParams.material);
    this.strings = new StringsInstrument(this.pbr, initialParams.material);
    this.strings.setBridgeRatio(initialParams.bridgePosition);
    this.natural = new NaturalInstrument(this.pbr, initialParams.material);
    this.sculpture = new SculptureSystem(this.pbr);
    this.sculpture.syncNodes(initialParams.sculptureNodes, initialParams.selectedNodeId);

    this.scene.add(
      this.chladni.group,
      this.membrane.group,
      this.strings.group,
      this.natural.group,
      this.sculpture.group,
    );

    // 5. GPU Effects
    const particleBudget = this.resolvedQuality === 'cinema' ? 320 : this.resolvedQuality === 'balanced' ? 180 : 90;
    this.effects = createStudioEffects(particleBudget);
    this.scene.add(this.effects.group);

    // 6. Lighting Rig (Key > Fill so scene has crisp sculptural contrast)
    this.keyLight = new THREE.DirectionalLight(0xffe1b8, 3.6);
    this.keyLight.position.set(-2.2, 2.9, 1.45);
    this.keyLight.castShadow = !this.detection.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(
      this.resolvedQuality === 'cinema' ? 2048 : 1024,
      this.resolvedQuality === 'cinema' ? 2048 : 1024,
    );
    this.keyLight.shadow.radius = 2.8;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.018;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 9.0;
    this.keyLight.shadow.camera.left = -1.6;
    this.keyLight.shadow.camera.right = 1.6;
    this.keyLight.shadow.camera.top = 1.6;
    this.keyLight.shadow.camera.bottom = -1.6;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.keyLight);

    this.hemiLight = new THREE.HemisphereLight(0x6e85a8, 0x1b1612, 0.36);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0x9fc2ea, 0.95);
    this.rimLight.position.set(2.1, 1.8, -2.0);
    this.scene.add(this.rimLight);

    if (this.resolvedQuality === 'cinema' && !this.detection.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.areaLight = new THREE.RectAreaLight(0xffdfb3, 3.2, 1.8, 0.9);
      this.areaLight.position.set(-1.35, 1.85, 0.25);
      this.areaLight.lookAt(0, 0.15, 0);
      this.scene.add(this.areaLight);
    }

    // 7. Generate PMREM environment directly from the studio chamber itself
    this.rebuildStudioPMREM();

    // 8. EffectComposer (HalfFloat + MSAA + Bloom + Single Final ACES/Grading Pass)
    if (!this.detection.isSoftwareGl) {
      this.setupComposer(w, h);
    }

    // Apply initial mode visibility & lighting mood
    this.applyModeVisibility(initialParams.mode);
    this.applyLightingMood(initialParams.lightingMood, true);
    this.updatePixelBudget(w, h);

    // Pre-compile shaders on hardware GPUs
    if (!this.detection.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.refreshShadows();

    // Listeners
    this.bindEvents();
    this.startLoop();
  }

  private rebuildStudioPMREM(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    // Temporarily hide instruments so PMREM captures the studio walls, window softbox, and bench
    const prevVisibility = [
      this.chladni.group.visible,
      this.membrane.group.visible,
      this.strings.group.visible,
      this.natural.group.visible,
      this.sculpture.group.visible,
      this.effects.group.visible,
    ];
    this.chladni.group.visible = false;
    this.membrane.group.visible = false;
    this.strings.group.visible = false;
    this.natural.group.visible = false;
    this.sculpture.group.visible = false;
    this.effects.group.visible = false;

    const newEnv = pmrem.fromScene(this.scene, 0.035).texture;
    if (this.envTex) this.envTex.dispose();
    this.envTex = newEnv;
    this.scene.environment = newEnv;

    this.chladni.group.visible = prevVisibility[0];
    this.membrane.group.visible = prevVisibility[1];
    this.strings.group.visible = prevVisibility[2];
    this.natural.group.visible = prevVisibility[3];
    this.sculpture.group.visible = prevVisibility[4];
    this.effects.group.visible = prevVisibility[5];
    pmrem.dispose();
  }

  private setupComposer(width: number, height: number): void {
    this.disposeComposer();

    const samples = this.resolvedQuality === 'cinema' ? 4 : this.resolvedQuality === 'balanced' ? 2 : 0;
    const rt = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples,
    });
    this.renderTarget = rt;

    const composer = new EffectComposer(this.renderer, rt);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.resolvedQuality === 'light' ? 0.16 : 0.28,
      0.34,
      0.9,
    );
    this.bloomPass = bloomPass;
    composer.addPass(bloomPass);

    const finalPass = new ShaderPass(FinalStudioShader);
    finalPass.uniforms.uChromatic.value = this.resolvedQuality === 'cinema' ? 0.0018 : 0.0;
    finalPass.uniforms.uResolution.value.set(width, height);
    this.finalPass = finalPass;
    composer.addPass(finalPass);

    this.composer = composer;
  }

  private disposeComposer(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    this.bloomPass = null;
    this.finalPass = null;
  }

  private updatePixelBudget(cssWidth: number, cssHeight: number): void {
    if (this.detection.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxBudget =
      this.resolvedQuality === 'cinema'
        ? 3_600_000
        : this.resolvedQuality === 'balanced'
        ? 1_150_000
        : 550_000;
    const dprCap = Math.min(window.devicePixelRatio || 1, 2);
    const targetPixels = maxBudget * this.dynamicScale;
    const basePixels = Math.max(1, cssWidth * cssHeight);
    const ratioFromBudget = Math.sqrt(targetPixels / basePixels);
    const pr = Math.max(0.5, Math.min(dprCap, ratioFromBudget));

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(cssWidth, cssHeight, false);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(cssWidth, cssHeight);
      if (this.finalPass) {
        this.finalPass.uniforms.uResolution.value.set(cssWidth * pr, cssHeight * pr);
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(cssWidth * pr, cssHeight * pr);
      }
    }
  }

  public refreshShadows(): void {
    this.shadowsDirty = true;
  }

  private applyModeVisibility(mode: InstrumentMode): void {
    this.chladni.group.visible = mode === 'chladni';
    this.membrane.group.visible = mode === 'membrane';
    this.strings.group.visible = mode === 'strings';
    this.natural.group.visible = mode === 'natural';
    this.sculpture.group.visible = mode === 'sculpture';
    this.benchHitPlane.visible = mode === 'sculpture';
    this.refreshShadows();
  }

  private applyLightingMood(mood: StudioLightingMood, immediate = false): void {
    if (mood === 'warm-amber') {
      this.targetKeyColor.setHex(0xffe1b8);
      this.targetBgColor.setHex(0x0b0c0e);
      this.keyLight.intensity = 3.6;
      this.hemiLight.intensity = 0.36;
      this.windowGlowMat.color.setHex(0xffdeb0);
    } else if (mood === 'neutral-day') {
      this.targetKeyColor.setHex(0xeaf2fa);
      this.targetBgColor.setHex(0x101318);
      this.keyLight.intensity = 3.2;
      this.hemiLight.intensity = 0.44;
      this.windowGlowMat.color.setHex(0xdfecfa);
    } else {
      this.targetKeyColor.setHex(0x9ec0eb);
      this.targetBgColor.setHex(0x07080b);
      this.keyLight.intensity = 2.6;
      this.hemiLight.intensity = 0.24;
      this.windowGlowMat.color.setHex(0x8bb0e3);
    }
    this.effects.setMood(mood);

    if (immediate) {
      this.currentKeyColor.copy(this.targetKeyColor);
      this.currentBgColor.copy(this.targetBgColor);
      this.keyLight.color.copy(this.currentKeyColor);
      (this.scene.background as THREE.Color).copy(this.currentBgColor);
      if (this.scene.fog) this.scene.fog.color.copy(this.currentBgColor);
      this.moodBlend = 1;
    } else {
      this.moodBlend = 0;
    }
  }

  public updateParams(next: SceneParams): void {
    const prev = this.params;
    this.params = next;

    if (prev.mode !== next.mode) {
      this.applyModeVisibility(next.mode);
    }
    if (prev.material !== next.material) {
      this.chladni.setMaterial(next.material);
      this.membrane.setMaterial(next.material);
      this.strings.setMaterial(next.material);
      this.natural.setMaterial(next.material);
    }
    if (prev.chladniShape !== next.chladniShape) {
      this.chladni.setShape(next.chladniShape);
      this.refreshShadows();
    }
    if (prev.bridgePosition !== next.bridgePosition) {
      this.strings.setBridgeRatio(next.bridgePosition);
    }
    if (prev.lightingMood !== next.lightingMood) {
      this.applyLightingMood(next.lightingMood, false);
    }
    if (prev.sculptureNodes !== next.sculptureNodes || prev.selectedNodeId !== next.selectedNodeId) {
      if (prev.sculptureNodes !== next.sculptureNodes) {
        this.sculpture.syncNodes(next.sculptureNodes, next.selectedNodeId);
        this.refreshShadows();
      } else {
        this.sculpture.updateSelectionRing(next.selectedNodeId);
      }
    }
    if (prev.qualitySetting !== next.qualitySetting) {
      const targetTier = next.qualitySetting === 'auto' ? this.detection.tier : next.qualitySetting;
      if (targetTier !== this.resolvedQuality) {
        this.resolvedQuality = targetTier;
        this.dynamicScale = 1.0;
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        if (!this.detection.isSoftwareGl) {
          this.setupComposer(w, h);
        }
        this.updatePixelBudget(w, h);
        if (this.areaLight) {
          this.areaLight.visible = this.resolvedQuality === 'cinema';
        }
      }
    }
    if (this.finalPass) {
      this.finalPass.uniforms.uDofBlur.value = next.dofBlur;
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.camTransitioning = true;
    switch (preset) {
      case 'overview':
        this.camTargetPos.set(0, 0.95, 1.48);
        this.camTargetLook.set(0, 0.14, 0);
        break;
      case 'grazing':
        this.camTargetPos.set(0.95, 0.34, 0.98);
        this.camTargetLook.set(0, 0.17, 0);
        break;
      case 'zenith':
        this.camTargetPos.set(0.01, 1.55, 0.18);
        this.camTargetLook.set(0, 0.12, 0);
        break;
      case 'detail':
        this.camTargetPos.set(-0.36, 0.42, 0.62);
        this.camTargetLook.set(0, 0.18, 0);
        break;
    }
  }

  public triggerPrimaryExcitation(): void {
    this.audio.unlock();
    const m = this.params.mode;
    if (m === 'chladni') {
      this.chladni.scatterSand();
      this.callbacks.onStatusMessage('Areia espalhada — ajuste a frequência para revelar linhas nodais.');
    } else if (m === 'membrane') {
      const { radialRatio } = this.membrane.strikeAtLocalPoint(0.14, 0.08);
      const pitch = this.params.frequency * (0.75 + this.params.tension * 0.5);
      this.audio.playMembraneStrike(pitch, radialRatio, this.params.material, 0.95);
      this.callbacks.onStatusMessage('Membrana percutida — observe os anéis nodais se formarem.');
    } else if (m === 'strings') {
      this.strings.pluckAll(0.92);
      const ratios = [1.0, 1.125, 1.25, 1.333, 1.5];
      const spec = MATERIAL_SPECS[this.params.material];
      ratios.forEach((r, idx) => {
        setTimeout(() => {
          const f = (110 / this.params.bridgePosition) * (0.55 + this.params.tension * 0.9) * spec.waveSpeed * r;
          this.audio.playStringPluck(f, this.params.material, 0.72, this.params.bridgePosition);
        }, idx * 55);
      });
      this.callbacks.onStatusMessage('Arpejo harmônico acionado sobre o cavalete móvel.');
    } else if (m === 'natural') {
      this.natural.strikeAll();
      this.audio.playNaturalStrike('bowl', 216 * (0.75 + this.params.tension * 0.55), this.params.material, 0.95);
      this.callbacks.onStatusMessage('Estruturas naturais excitadas em ressonância simpática.');
    } else {
      this.sculpture.exciteAll();
      this.params.sculptureNodes.forEach((node, idx) => {
        setTimeout(() => {
          this.audio.playNaturalStrike(node.kind, node.frequency, node.material, 0.68);
        }, idx * 70);
      });
      this.callbacks.onStatusMessage('Escultura sonora ativada em cascata harmônica.');
    }
  }

  public scatterParticles(): void {
    if (this.params.mode === 'chladni') {
      this.chladni.scatterSand();
      this.callbacks.onStatusMessage('Grãos de quartzo redistribuídos sobre a placa.');
    } else if (this.params.mode === 'membrane') {
      this.membrane.scatterPowder();
      this.callbacks.onStatusMessage('Sílica redistribuída sobre a membrana.');
    }
  }

  public capturePhotoDataUrl(): string {
    // Synchronous render before reading pixels so buffer is guaranteed fresh
    if (this.composer && !this.detection.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  private updatePointerNDC(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getCurrentInteractiveTargets(): THREE.Object3D[] {
    switch (this.params.mode) {
      case 'chladni':
        return [this.chladni.hitMesh];
      case 'membrane':
        return [this.membrane.hitMesh];
      case 'strings':
        return this.strings.hitTargets;
      case 'natural':
        return this.natural.hitTargets;
      case 'sculpture':
        return [...this.sculpture.hitTargets, this.benchHitPlane];
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      this.audio.unlock();
      this.lastPointerDownPos = { x: e.clientX, y: e.clientY };
      this.updatePointerNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);

      const hits = this.raycaster.intersectObjects(this.getCurrentInteractiveTargets(), false);
      if (hits.length > 0) {
        const hit = hits[0];
        const kind = hit.object.userData.interactiveType as string | undefined;

        if (kind === 'chladni') {
          this.isDraggingInstrument = true;
          this.controls.enabled = false;
          const local = this.chladni.hitMesh.worldToLocal(hit.point.clone());
          this.chladni.stirAtLocalPoint(local.x, local.z, 1.0);
        } else if (kind === 'membrane') {
          this.controls.enabled = false;
          this.isDraggingInstrument = true;
          const local = this.membrane.hitMesh.worldToLocal(hit.point.clone());
          const { radialRatio } = this.membrane.strikeAtLocalPoint(local.x, local.z);
          const f = this.params.frequency * (0.75 + this.params.tension * 0.5);
          this.audio.playMembraneStrike(f, radialRatio, this.params.material, 0.95);
        } else if (kind === 'string') {
          this.controls.enabled = false;
          this.isDraggingInstrument = true;
          const idx = hit.object.userData.stringIndex as number;
          this.lastPluckedString = idx;
          const ratio = this.strings.pluckString(idx, hit.uv ? hit.uv.x : 0.5, 0.95);
          const spec = MATERIAL_SPECS[this.params.material];
          const f = (110 / this.params.bridgePosition) * (0.55 + this.params.tension * 0.9) * spec.waveSpeed * ratio;
          this.audio.playStringPluck(f, this.params.material, 0.92, this.params.bridgePosition);
        } else if (kind === 'natural') {
          const elIdx = hit.object.userData.elementIndex as number;
          const info = this.natural.strikeElement(elIdx, 1.0);
          if (info) {
            const pitch = info.freq * (0.75 + this.params.tension * 0.55);
            this.audio.playNaturalStrike(info.kind, pitch, this.params.material, 0.95);
          }
        } else if (kind === 'sculpture-node') {
          const nodeId = hit.object.userData.nodeId as string;
          this.callbacks.onSelectSculptureNode(nodeId);
          const cfg = this.sculpture.exciteNode(nodeId, 1.0);
          if (cfg) {
            this.audio.playNaturalStrike(cfg.kind, cfg.frequency, cfg.material, 0.9);
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      this.updatePointerNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.getCurrentInteractiveTargets(), false);

      const isOverInteractive = hits.length > 0 && hits[0].object.userData.interactiveType !== 'bench';
      if (isOverInteractive !== this.hoveredInteractive) {
        this.hoveredInteractive = isOverInteractive;
        dom.style.cursor = isOverInteractive ? 'pointer' : 'grab';
      }

      if (!this.isDraggingInstrument || hits.length === 0) return;
      const hit = hits[0];
      const kind = hit.object.userData.interactiveType as string | undefined;

      if (kind === 'chladni') {
        const local = this.chladni.hitMesh.worldToLocal(hit.point.clone());
        this.chladni.stirAtLocalPoint(local.x, local.z, 0.6);
      } else if (kind === 'string') {
        const idx = hit.object.userData.stringIndex as number;
        if (idx !== this.lastPluckedString) {
          this.lastPluckedString = idx;
          const ratio = this.strings.pluckString(idx, 0.5, 0.88);
          const spec = MATERIAL_SPECS[this.params.material];
          const f = (110 / this.params.bridgePosition) * (0.55 + this.params.tension * 0.9) * spec.waveSpeed * ratio;
          this.audio.playStringPluck(f, this.params.material, 0.85, this.params.bridgePosition);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.isDraggingInstrument = false;
      this.lastPluckedString = -1;
      this.controls.enabled = true;

      // Click without drag on bench in sculpture mode places or deselects
      const distMoved = Math.hypot(e.clientX - this.lastPointerDownPos.x, e.clientY - this.lastPointerDownPos.y);
      if (distMoved < 6 && this.params.mode === 'sculpture') {
        this.updatePointerNDC(e.clientX, e.clientY);
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hits = this.raycaster.intersectObjects(this.getCurrentInteractiveTargets(), false);
        if (hits.length > 0 && hits[0].object.userData.interactiveType === 'bench') {
          const p = hits[0].point;
          if (Math.abs(p.x) < 1.1 && Math.abs(p.z) < 0.62) {
            this.callbacks.onPlaceSculptureNodeAt(Number(p.x.toFixed(2)), Number(p.z.toFixed(2)));
          }
        }
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(320, this.container.clientWidth || window.innerWidth);
      const h = Math.max(240, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.updatePixelBudget(w, h);
    };

    const onVisibility = () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.audio.updateContinuousExciter(false, 220, 0, this.params.material, 0);
      } else {
        this.lastTime = performance.now();
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.callbacks.onContextLostChange(true);
    };

    const onContextRestored = () => {
      this.contextLost = false;
      this.callbacks.onContextLostChange(false);
      this.rebuildStudioPMREM();
      this.refreshShadows();
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    dom.addEventListener('webglcontextlost', onContextLost);
    dom.addEventListener('webglcontextrestored', onContextRestored);

    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
    };
  }

  private cleanupListeners: () => void = () => {};

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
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

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (!this.isHidden && !this.contextLost) {
        const renderStart = performance.now();
        this.stepSimulation(dt);

        if (this.shadowsDirty && this.renderer.shadowMap.enabled) {
          this.renderer.shadowMap.needsUpdate = true;
          this.shadowsDirty = false;
        }

        if (this.composer && !this.detection.isSoftwareGl) {
          this.composer.render();
        } else {
          this.renderer.render(this.scene, this.camera);
        }

        const frameCost = performance.now() - renderStart;
        this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + frameCost * 0.1;

        // Dynamic resolution budgeting on GPU
        if (this.params.dynamicResolution && !this.detection.isSoftwareGl) {
          if (this.smoothedFrameMs > 24 && this.dynamicScale > 0.55) {
            this.dynamicScale = Math.max(0.55, this.dynamicScale * 0.9);
            this.updatePixelBudget(
              this.container.clientWidth || window.innerWidth,
              this.container.clientHeight || window.innerHeight,
            );
          } else if (this.smoothedFrameMs < 17 && this.dynamicScale < 1.0) {
            this.dynamicScale = Math.min(1.0, this.dynamicScale + 0.015);
            if (Math.abs(1.0 - this.dynamicScale) < 0.02) this.dynamicScale = 1.0;
            this.updatePixelBudget(
              this.container.clientWidth || window.innerWidth,
              this.container.clientHeight || window.innerHeight,
            );
          }
        }
      }

      if (this.detection.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.detection.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsedTime += dt;
    const p = this.params;

    // Smooth lighting mood transition (~3.5s)
    if (this.moodBlend < 1) {
      this.moodBlend = Math.min(1, this.moodBlend + dt / 3.5);
      this.currentKeyColor.lerp(this.targetKeyColor, dt * 1.4);
      this.currentBgColor.lerp(this.targetBgColor, dt * 1.4);
      this.keyLight.color.copy(this.currentKeyColor);
      (this.scene.background as THREE.Color).copy(this.currentBgColor);
      if (this.scene.fog) this.scene.fog.color.copy(this.currentBgColor);
      if (this.moodBlend >= 1) {
        this.rebuildStudioPMREM();
      }
    }

    // Smooth camera preset damping
    if (this.camTransitioning) {
      const k = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(this.camTargetPos, k);
      this.controls.target.lerp(this.camTargetLook, k);
      if (
        this.camera.position.distanceTo(this.camTargetPos) < 0.008 &&
        this.controls.target.distanceTo(this.camTargetLook) < 0.008
      ) {
        this.camTransitioning = false;
      }
    }

    this.controls.update();
    // Clamp camera inside acoustic studio room bounds (never clip through bench or back wall)
    this.camera.position.y = Math.max(0.16, Math.min(2.6, this.camera.position.y));
    this.camera.position.z = Math.max(-1.6, Math.min(3.5, this.camera.position.z));
    this.camera.position.x = Math.max(-3.0, Math.min(3.0, this.camera.position.x));

    // Step active instrument physics
    let modeInfo = { resonantMatch: 0.4, nearestModeLabel: 'Modo (2, 3)' };
    let activeParticles = 0;

    if (p.mode === 'chladni') {
      modeInfo = this.chladni.update(
        dt,
        this.elapsedTime,
        p.playing,
        p.frequency,
        p.tension,
        p.damping,
        p.amplitude,
        p.modeN,
        p.modeM,
        p.material,
      );
      activeParticles = this.chladni.getSandCount();
    } else if (p.mode === 'membrane') {
      modeInfo = this.membrane.update(
        dt,
        this.elapsedTime,
        p.playing,
        p.frequency,
        p.tension,
        p.damping,
        p.amplitude,
        p.modeN,
        p.modeM,
        p.material,
      );
      activeParticles = this.membrane.getPowderCount();
    } else if (p.mode === 'strings') {
      modeInfo = this.strings.update(
        dt,
        this.elapsedTime,
        p.playing,
        p.frequency,
        p.tension,
        p.damping,
        p.amplitude,
        p.material,
      );
    } else if (p.mode === 'natural') {
      modeInfo = this.natural.update(
        dt,
        this.elapsedTime,
        p.playing,
        p.frequency,
        p.tension,
        p.damping,
        p.amplitude,
        p.material,
      );
    } else {
      modeInfo = this.sculpture.update(
        dt,
        p.playing,
        p.frequency,
        p.damping,
        p.amplitude,
      );
    }

    // Synchronized continuous Web Audio exciter (Chladni / continuous frequency sweep)
    const continuousActive = p.playing && (p.mode === 'chladni' || p.mode === 'membrane' || p.mode === 'natural');
    this.audio.updateContinuousExciter(
      continuousActive,
      p.frequency,
      modeInfo.resonantMatch,
      p.material,
      p.amplitude,
    );

    const audioRms = this.audio.sampleRmsEnergy();
    const visualEnergy = Math.max(audioRms, p.playing ? modeInfo.resonantMatch * p.amplitude * 0.75 : 0);

    this.effects.update(
      this.elapsedTime,
      visualEnergy,
      p.frequency,
      p.reducedMotion,
      p.showAcousticField,
    );

    if (this.finalPass) {
      this.finalPass.uniforms.uTime.value = p.reducedMotion ? 0 : this.elapsedTime;
    }

    // Throttle React telemetry readout updates to ~10 Hz so React UI stays ultra-light
    this.readoutAccum += dt;
    if (this.readoutAccum >= 0.1) {
      this.readoutAccum = 0;
      this.callbacks.onReadout({
        resonantMatch: modeInfo.resonantMatch,
        nearestModeLabel: modeInfo.nearestModeLabel,
        rmsEnergy: visualEnergy,
        activeParticles,
        fpsEstimate: Math.round(1000 / Math.max(1, this.smoothedFrameMs)),
        frameMs: Number(this.smoothedFrameMs.toFixed(1)),
        resolvedQuality: this.resolvedQuality,
        isSoftwareWebGL: this.detection.isSoftwareGl,
        dynamicScale: Number(this.dynamicScale.toFixed(2)),
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    this.audio.dispose();
    this.effects.dispose();
    this.disposeComposer();
    if (this.envTex) this.envTex.dispose();
    disposeObject3D(this.scene);
    this.pbr.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

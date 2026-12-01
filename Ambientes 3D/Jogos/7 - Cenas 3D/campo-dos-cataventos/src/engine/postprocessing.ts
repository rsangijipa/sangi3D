import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { QualityTier, ResolvedQuality } from '../types/meadow';

export interface GpuDetection {
  isSoftwareGl: boolean;
  rendererName: string;
  detectedQuality: ResolvedQuality;
}

/** Detect GPU tier from WebGL2 renderer string (never user agent alone) */
export function detectQuality(): GpuDetection {
  let gpu = 'Unknown GPU';
  let isSoftwareGl = false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { isSoftwareGl: true, rendererName: 'No WebGL2', detectedQuality: 'leve' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpu = String(gl.getParameter(param) ?? 'Unknown GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(gpu);
  } catch {
    isSoftwareGl = true;
  }

  if (isSoftwareGl) {
    return { isSoftwareGl: true, rendererName: gpu, detectedQuality: 'leve' };
  }

  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIntegratedOrMobileGpu = /Intel|Mali|Adreno|PowerVR|Apple GPU|UHD|Iris/i.test(gpu);

  if (isMobile || isIntegratedOrMobileGpu) {
    return { isSoftwareGl: false, rendererName: gpu, detectedQuality: 'equilibrada' };
  }

  return { isSoftwareGl: false, rendererName: gpu, detectedQuality: 'cinema' };
}

export function resolveQuality(tier: QualityTier, detected: ResolvedQuality): ResolvedQuality {
  return tier === 'auto' ? detected : tier;
}

/** Half-resolution GTAO subclass that cleanly skips objects marked userData.noAO */
class HalfResMeadowGTAOPass extends GTAOPass {
  private hiddenForAO: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) {
    super(scene, camera, Math.max(128, Math.floor(width * 0.5)), Math.max(128, Math.floor(height * 0.5)));
    this.output = GTAOPass.OUTPUT.Default;
    this.updateGtaoMaterial({
      radius: 0.42,
      distanceExponent: 1.8,
      thickness: 0.85,
      scale: 1.0,
      samples: 10,
      distanceFallOff: 1.0,
    });
  }

  override setSize(width: number, height: number): void {
    super.setSize(
      Math.max(128, Math.floor(width * 0.5)),
      Math.max(128, Math.floor(height * 0.5)),
    );
  }

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ): void {
    this.hiddenForAO.length = 0;
    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData?.noAO) {
        obj.visible = false;
        this.hiddenForAO.push(obj);
      }
    });

    try {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (let i = 0; i < this.hiddenForAO.length; i++) {
        this.hiddenForAO[i].visible = true;
      }
      this.hiddenForAO.length = 0;
    }
  }
}

/**
 * Single unified final pass:
 * ACES Filmic tone mapping + sRGB encoding + color grading (lift, gain, saturation, contrast)
 * + sensory brightness control + soft vignette + subtle film grain + Cinema-only chromatic aberration.
 */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uBrightness: { value: 1.0 },
    uSaturation: { value: 1.06 },
    uContrast: { value: 1.03 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.014 },
    uChromatic: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uBrightness;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uTime;
    varying vec2 vUv;

    // Fitted ACES Filmic curve
    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSrgb(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    float hashGrain(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      vec3 col;
      if (uChromatic > 0.00001) {
        vec2 offset = centered * uChromatic * r2;
        col.r = texture2D(tDiffuse, vUv - offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure & sensory brightness
      col *= uExposure * uBrightness;

      // Lift / Gain in linear HDR
      col = max(vec3(0.0), col * uGain + uLift);

      // ACES Filmic tone mapping
      col = acesFilmic(col);

      // Contrast & saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Soft cozy vignette
      float vig = 1.0 - smoothstep(0.24, 0.92, r2) * uVignette;
      col *= vig;

      // Linear -> sRGB
      col = linearToSrgb(col);

      // Subtle organic film grain
      if (uGrain > 0.0001) {
        float g = (hashGrain(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
        col = clamp(col + g, 0.0, 1.0);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface GradeParams {
  exposure: number;
  brightness: number;
  saturation: number;
  contrast: number;
  lift: [number, number, number];
  gain: [number, number, number];
  vignette: number;
  bloomStrength: number;
}

const PIXEL_BUDGETS: Record<ResolvedQuality, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

export class MeadowRenderPipeline {
  public readonly renderer: THREE.WebGLRenderer;
  public composer: EffectComposer | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private renderPass: RenderPass | null = null;
  private gtaoPass: HalfResMeadowGTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;

  public quality: ResolvedQuality;
  public readonly isSoftwareGl: boolean;
  private adaptiveScale = 1.0;
  private smoothFrameMs = 16.0;
  private lastCssWidth = 1;
  private lastCssHeight = 1;
  private useComposer = true;

  constructor(
    container: HTMLElement,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    detection: GpuDetection,
    initialQuality: ResolvedQuality,
  ) {
    this.isSoftwareGl = detection.isSoftwareGl;
    this.quality = initialQuality;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // Handled in unified FinalGradeShader when composer active
    this.renderer.toneMappingExposure = 1.0;

    // Three r187 uses PCFShadowMap + shadow.radius (PCFSoftShadowMap was removed)
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    this.lastCssWidth = Math.max(1, container.clientWidth);
    this.lastCssHeight = Math.max(1, container.clientHeight);

    this.rebuildPipeline();
  }

  public setQuality(quality: ResolvedQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    this.adaptiveScale = 1.0;
    this.rebuildPipeline();
  }

  private computeTargetPixelRatio(width: number, height: number): number {
    if (this.isSoftwareGl) return 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const budget = PIXEL_BUDGETS[this.quality];
    const maxRatioFromBudget = Math.sqrt(budget / Math.max(1, width * height));
    return Math.max(0.6, Math.min(dpr, maxRatioFromBudget) * this.adaptiveScale);
  }

  private rebuildPipeline(): void {
    this.disposeComposer();

    // On software WebGL, bypass multi-pass EffectComposer so software rendering stays responsive and crisp
    this.useComposer = !this.isSoftwareGl;

    if (!this.useComposer) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.shadowMap.enabled = false;
      this.resize(this.lastCssWidth, this.lastCssHeight);
      return;
    }

    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;

    const pr = this.computeTargetPixelRatio(this.lastCssWidth, this.lastCssHeight);
    const rtW = Math.max(1, Math.floor(this.lastCssWidth * pr));
    const rtH = Math.max(1, Math.floor(this.lastCssHeight * pr));
    const samples = this.quality === 'cinema' ? 4 : this.quality === 'equilibrada' ? 2 : 0;

    this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: true,
    });

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    if (this.quality === 'cinema') {
      try {
        this.gtaoPass = new HalfResMeadowGTAOPass(this.scene, this.camera, rtW, rtH);
        this.composer.addPass(this.gtaoPass);
      } catch {
        this.gtaoPass = null;
      }
    }

    // Contained bloom (threshold 0.90) — gentle sunlit glow, zero harsh flashes
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(rtW * 0.5)), Math.max(1, Math.floor(rtH * 0.5))),
      this.quality === 'leve' ? 0.14 : 0.22,
      0.48,
      0.9,
    );
    this.composer.addPass(this.bloomPass);

    this.finalPass = new ShaderPass(FinalGradeShader);
    this.finalPass.uniforms.uChromatic.value = this.quality === 'cinema' ? 0.0018 : 0.0;
    this.finalPass.uniforms.uGrain.value = this.quality === 'leve' ? 0.0 : 0.012;
    this.composer.addPass(this.finalPass);

    this.resize(this.lastCssWidth, this.lastCssHeight);
  }

  public resize(width: number, height: number): void {
    this.lastCssWidth = Math.max(1, Math.floor(width));
    this.lastCssHeight = Math.max(1, Math.floor(height));

    const pr = this.computeTargetPixelRatio(this.lastCssWidth, this.lastCssHeight);
    this.camera.aspect = this.lastCssWidth / this.lastCssHeight;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.lastCssWidth, this.lastCssHeight, false);

    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(this.lastCssWidth, this.lastCssHeight);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(this.lastCssWidth * pr * 0.5)),
        Math.max(1, Math.floor(this.lastCssHeight * pr * 0.5)),
      );
    }
  }

  public applyGrade(params: GradeParams, elapsed: number): void {
    if (this.finalPass) {
      const u = this.finalPass.uniforms;
      u.uExposure.value = params.exposure;
      u.uBrightness.value = params.brightness;
      u.uSaturation.value = params.saturation;
      u.uContrast.value = params.contrast;
      u.uLift.value.set(params.lift[0], params.lift[1], params.lift[2]);
      u.uGain.value.set(params.gain[0], params.gain[1], params.gain[2]);
      u.uVignette.value = params.vignette;
      u.uTime.value = elapsed;
    } else {
      this.renderer.toneMappingExposure = params.exposure * params.brightness;
    }

    if (this.bloomPass) {
      this.bloomPass.strength =
        this.quality === 'leve' ? params.bloomStrength * 0.65 : params.bloomStrength;
    }
  }

  /** Adaptive resolution scaling: drops 10% above 24 ms, climbs slowly below 17 ms */
  public recordFrameDuration(frameMs: number): void {
    if (this.isSoftwareGl) return;
    this.smoothFrameMs = this.smoothFrameMs * 0.92 + Math.min(80, frameMs) * 0.08;

    let changed = false;
    if (this.smoothFrameMs > 24.5 && this.adaptiveScale > 0.62) {
      this.adaptiveScale = Math.max(0.62, this.adaptiveScale * 0.9);
      this.smoothFrameMs = 19.0;
      changed = true;
    } else if (this.smoothFrameMs < 16.5 && this.adaptiveScale < 1.0) {
      this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.02);
      changed = true;
    }
    if (changed) {
      this.resize(this.lastCssWidth, this.lastCssHeight);
    }
  }

  public render(): void {
    if (this.useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public refreshShadows(): void {
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /** Wait for GPU commands to finish on software WebGL, then pause 80ms so UI stays responsive */
  public afterSoftwareDraw(cb: () => void): () => void {
    let cancelled = false;
    let timerId = 0;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();

    const poll = () => {
      if (cancelled) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timerId = window.setTimeout(() => {
          if (!cancelled) cb();
        }, 80);
      }
    };
    timerId = window.setTimeout(poll, 5);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }

  private disposeComposer(): void {
    this.gtaoPass?.dispose();
    this.bloomPass?.dispose();
    this.finalPass?.dispose();
    this.composer?.dispose();
    this.renderTarget?.dispose();
    this.gtaoPass = null;
    this.bloomPass = null;
    this.finalPass = null;
    this.composer = null;
    this.renderTarget = null;
  }

  public dispose(): void {
    this.disposeComposer();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

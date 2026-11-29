import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { ResolvedQuality } from '../types/jelly';
import { LightPresetState } from './lighting';

export interface GpuDetectionResult {
  detected: ResolvedQuality;
  isSoftwareGl: boolean;
  gpuName: string;
}

export function detectQuality(): GpuDetectionResult {
  if (typeof document === 'undefined') {
    return { detected: 'equilibrada', isSoftwareGl: false, gpuName: 'Unknown' };
  }
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) {
    return { detected: 'leve', isSoftwareGl: true, gpuName: 'Sem WebGL' };
  }
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpuName = String(gl.getParameter(param) || 'GPU');
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
  if (isSoftwareGl) {
    return { detected: 'leve', isSoftwareGl: true, gpuName };
  }
  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIntegrated = /Intel|Mali|Adreno|PowerVR|Apple GPU/i.test(gpuName);
  if (isMobile || isIntegrated) {
    return { detected: 'equilibrada', isSoftwareGl: false, gpuName };
  }
  return { detected: 'cinema', isSoftwareGl: false, gpuName };
}

const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.04 },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.04 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.014 },
    uChromatic: { value: 0.0 },
    uTime: { value: 0 },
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
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uTime;
    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGBVec(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    float hashGrain(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * dist * uChromatic;
        col.r = texture2D(tDiffuse, vUv + offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // ACES filmic tone mapping in linear space
      col *= uExposure;
      col = acesFilm(col);

      // Linear -> sRGB
      col = linearToSRGBVec(col);

      // Gentle filmic lift, gain, contrast, saturation
      col = col * uGain + uLift;
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Cozy vignette
      float vig = 1.0 - smoothstep(0.38, 0.96, dist) * uVignette;
      col *= vig;

      // Subtle organic film grain
      float g = (hashGrain(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) * uGrain;
      col += vec3(g);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

const PIXEL_BUDGETS: Record<ResolvedQuality, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

export class AtelierRenderPipeline {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;

  private quality: ResolvedQuality;
  private adaptiveScale = 1.0;
  private width = 1280;
  private height = 720;
  private emaFrameMs = 16;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    initialQuality: ResolvedQuality,
    private isSoftwareGl: boolean,
  ) {
    this.quality = initialQuality;
    this.rebuildComposer();
  }

  private getTargetDpr(): number {
    if (this.isSoftwareGl) return 1.0;
    const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
    const budget = PIXEL_BUDGETS[this.quality];
    const basePixels = Math.max(1, this.width * this.height);
    const budgetDpr = Math.sqrt(budget / basePixels);
    return Math.max(0.65, Math.min(rawDpr, budgetDpr) * this.adaptiveScale);
  }

  private rebuildComposer(): void {
    this.disposeComposer();

    // On software WebGL, skip multi-pass composer so headless / software renders remain crisp and responsive
    if (this.isSoftwareGl) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      return;
    }

    // In composer mode, finalPass performs ACES + sRGB once cleanly without OutputPass duplication
    this.renderer.toneMapping = THREE.NoToneMapping;

    const samples = this.quality === 'cinema' ? 4 : this.quality === 'equilibrada' ? 2 : 0;
    const dpr = this.getTargetDpr();
    const rtW = Math.max(1, Math.floor(this.width * dpr));
    const rtH = Math.max(1, Math.floor(this.height * dpr));

    this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples,
    });

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.width, this.height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // Contained bloom (threshold ~0.90) so specular clearcoat & twilight lamp glow gently
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(this.width * 0.5)), Math.max(1, Math.floor(this.height * 0.5))),
      this.quality === 'leve' ? 0.16 : 0.26,
      0.42,
      0.9,
    );
    this.bloomPass.enabled = this.quality !== 'leve';
    this.composer.addPass(this.bloomPass);

    // Single unified final pass: ACES + sRGB + grading + vignette + grain + Cinema-only chromatic aberration
    this.finalPass = new ShaderPass(FinalGradeShader);
    this.finalPass.uniforms.uChromatic.value = this.quality === 'cinema' ? 0.0022 : 0.0;
    this.finalPass.uniforms.uGrain.value = this.quality === 'leve' ? 0.0 : 0.012;
    this.composer.addPass(this.finalPass);
  }

  public setQuality(quality: ResolvedQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    this.adaptiveScale = 1.0;
    this.rebuildComposer();
    this.resize(this.width, this.height);
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const dpr = this.getTargetDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(this.width * 0.5)), Math.max(1, Math.floor(this.height * 0.5)));
    }
  }

  public syncGrading(preset: LightPresetState, lightIntensityScale: number, elapsed: number): void {
    const exp = preset.exposure * (0.85 + 0.15 * lightIntensityScale);
    if (this.finalPass) {
      const u = this.finalPass.uniforms;
      u.uExposure.value = exp;
      u.uSaturation.value = preset.saturation;
      u.uContrast.value = preset.contrast;
      u.uLift.value.copy(preset.lift);
      u.uGain.value.copy(preset.gain);
      u.uTime.value = elapsed;
    } else {
      this.renderer.toneMappingExposure = exp;
    }
  }

  public reportFrameTime(frameMs: number): void {
    if (this.isSoftwareGl) return;
    this.emaFrameMs = this.emaFrameMs * 0.9 + frameMs * 0.1;
    if (this.emaFrameMs > 24 && this.adaptiveScale > 0.68) {
      this.adaptiveScale = Math.max(0.68, this.adaptiveScale * 0.9);
      this.resize(this.width, this.height);
      this.emaFrameMs = 19;
    } else if (this.emaFrameMs < 16.5 && this.adaptiveScale < 1.0) {
      this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.025);
      this.resize(this.width, this.height);
    }
  }

  public render(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private disposeComposer(): void {
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.finalPass) {
      this.finalPass.dispose();
      this.finalPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
  }

  public dispose(): void {
    this.disposeComposer();
  }
}

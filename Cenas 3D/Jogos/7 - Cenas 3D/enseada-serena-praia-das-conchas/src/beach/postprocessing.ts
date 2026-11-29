import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { QualityLevel } from './types';
import { LightPresetConfig } from './lighting';

export interface GPUDetectionResult {
  isSoftwareGl: boolean;
  detectedQuality: QualityLevel;
  rendererLabel: string;
}

/**
 * Probes WebGL2 renderer string (never user-agent alone for software GL) to pick
 * Cinema / Equilibrada / Leve automatically.
 */
export function detectQuality(): GPUDetectionResult {
  let gpu = '';
  let isSoftwareGl = false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { isSoftwareGl: true, detectedQuality: 'leve', rendererLabel: 'Software' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    isSoftwareGl = true;
  }

  if (isSoftwareGl) {
    return { isSoftwareGl: true, detectedQuality: 'leve', rendererLabel: gpu || 'Software WebGL' };
  }

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isIntegrated = /Intel|Mali|Adreno|Apple GPU|PowerVR/i.test(gpu);

  if (isMobile || isIntegrated) {
    return { isSoftwareGl: false, detectedQuality: 'equilibrada', rendererLabel: gpu };
  }

  return { isSoftwareGl: false, detectedQuality: 'cinema', rendererLabel: gpu };
}

/** Pixel budget per quality tier (3.6 MP / 1.15 MP / 0.55 MP). */
export const PIXEL_BUDGET: Record<QualityLevel, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

/**
 * Single final full-screen post-processing pass combining:
 * - ACES Filmic Tone Mapping
 * - Linear -> sRGB encoding
 * - Color grading (lift, gain, saturation, contrast)
 * - Soft vignette & gentle film grain
 * - Subtle chromatic aberration (enabled in Cinema tier only)
 */
const FinalCoastGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.0 },
    uSaturation: { value: 1.05 },
    uContrast: { value: 1.03 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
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
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uTime;

    varying vec2 vUv;

    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      return mix(
        c * 12.92,
        1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
        step(vec3(0.0031308), c)
      );
    }

    float randGrain(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * uChromatic * dist;
        col.r = texture2D(tDiffuse, vUv + offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES Filmic tone mapping
      col *= uExposure;
      col = acesFilmic(col);

      // Linear -> sRGB
      col = linearToSRGB(col);

      // Gentle grading: lift, gain, saturation, contrast
      col = col * uGain + uLift;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;

      // Soft warm vignette
      float vig = smoothstep(0.95, 0.35, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Subtle organic film grain
      if (uGrain > 0.001) {
        float g = (randGrain(vUv * 512.0 + fract(uTime)) - 0.5) * uGrain;
        col += g;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class BeachComposer {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private quality: QualityLevel = 'equilibrada';
  private useComposer = true;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    quality: QualityLevel,
    isSoftwareGl: boolean
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.useComposer = !isSoftwareGl;

    if (this.useComposer) {
      this.rebuild(quality);
    } else {
      // On software WebGL, render directly with ACES Filmic to guarantee fast smooth frames
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;
    }
  }

  public rebuild(quality: QualityLevel): void {
    this.quality = quality;
    if (!this.useComposer) return;

    this.dispose();

    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(size.x * pr));
    const h = Math.max(1, Math.floor(size.y * pr));

    // HalfFloat + MSAA target: 4 Cinema, 2 Equilibrada, 0 Leve
    const samples = quality === 'cinema' ? 4 : quality === 'equilibrada' ? 2 : 0;
    this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples,
    });

    // Tone mapping happens inside our single FinalCoastGradeShader pass
    this.renderer.toneMapping = THREE.NoToneMapping;

    const composer = new EffectComposer(this.renderer, this.renderTarget);
    composer.setPixelRatio(pr);
    composer.setSize(size.x, size.y);

    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);

    // Contained soft sun/water sparkle bloom (threshold ~0.91)
    const bloomStrength = quality === 'cinema' ? 0.28 : quality === 'equilibrada' ? 0.2 : 0.12;
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(size.x / 2)), Math.max(1, Math.floor(size.y / 2))),
      bloomStrength,
      0.42,
      0.91
    );
    bloomPass.enabled = quality !== 'leve';
    composer.addPass(bloomPass);

    // Single final pass: ACES + sRGB + grading + vignette + grain + Cinema-only chromatic aberration
    const finalPass = new ShaderPass(FinalCoastGradeShader);
    finalPass.uniforms.uChromatic.value = quality === 'cinema' ? 0.0014 : 0.0;
    finalPass.uniforms.uGrain.value = quality === 'leve' ? 0.0 : 0.012;
    composer.addPass(finalPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
    this.finalPass = finalPass;
  }

  public setSize(width: number, height: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
      if (this.bloomPass) {
        this.bloomPass.resolution.set(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
      }
    }
  }

  public syncPreset(preset: LightPresetConfig, brightness: number, time: number): void {
    const exp = preset.exposure * THREE.MathUtils.clamp(brightness, 0.6, 1.25);
    if (this.finalPass) {
      const u = this.finalPass.uniforms;
      u.uExposure.value = exp;
      u.uSaturation.value = preset.saturation;
      u.uContrast.value = preset.contrast;
      u.uLift.value.copy(preset.lift);
      u.uGain.value.copy(preset.gain);
      u.uTime.value = time;
    } else {
      this.renderer.toneMappingExposure = exp;
    }
  }

  public render(): void {
    if (this.composer && this.useComposer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public getQuality(): QualityLevel {
    return this.quality;
  }

  public dispose(): void {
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
}

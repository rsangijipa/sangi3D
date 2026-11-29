import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { QualityTier } from '../types/bath';

export interface GpuDetectionResult {
  detectedQuality: QualityTier;
  isSoftwareGl: boolean;
  gpuName: string;
}

/**
 * Probes the WebGL2 renderer string (never userAgent alone) to detect software GL
 * and recommend Cinema / Equilibrada / Leve automatically.
 */
export function detectQuality(): GpuDetectionResult {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { detectedQuality: 'leve', isSoftwareGl: true, gpuName: 'Software WebGL' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) ?? 'Unknown GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
    if (isSoftwareGl) {
      return { detectedQuality: 'leve', isSoftwareGl: true, gpuName };
    }

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isIntegratedOrMobileGpu = /Intel|Mali|Adreno|PowerVR|Apple GPU|UHD|Iris/i.test(gpuName);
    if (isMobile || isIntegratedOrMobileGpu) {
      return { detectedQuality: 'equilibrada', isSoftwareGl: false, gpuName };
    }

    return { detectedQuality: 'cinema', isSoftwareGl: false, gpuName };
  } catch {
    return { detectedQuality: 'leve', isSoftwareGl: true, gpuName: 'Fallback' };
  }
}

/**
 * Single unified final grading pass:
 * ACES Filmic tone mapping + sRGB conversion + warm cozy grading (lift/gain/sat/contrast)
 * + soft vignette + ultra-fine film grain + subtle Cinema-only chromatic aberration.
 * Replaces OutputPass + separate grading passes to save 2 full-screen passes.
 */
const FinalCozyGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.0 },
    uTime: { value: 0.0 },
    uChromatic: { value: 0.0 },
    uGrain: { value: 0.012 },
    uVignette: { value: 0.2 },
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
    uniform float uTime;
    uniform float uChromatic;
    uniform float uGrain;
    uniform float uVignette;
    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSrgb(vec3 c) {
      return mix(
        c * 12.92,
        1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
        step(vec3(0.0031308), c)
      );
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 hdr;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * dist * uChromatic;
        hdr.r = texture2D(tDiffuse, vUv - offset).r;
        hdr.g = texture2D(tDiffuse, vUv).g;
        hdr.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        hdr = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure & ACES filmic tone mapping
      vec3 col = acesFilm(hdr * uExposure);

      // Gentle cozy warm grading (subtle lift, contrast, saturation)
      col = max(col + vec3(0.006, 0.004, 0.002), vec3(0.0));
      col = (col - 0.5) * 1.035 + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, 1.07);

      // Soft welcoming vignette
      float vig = 1.0 - smoothstep(0.42, 0.96, dist) * uVignette;
      col *= vig;

      // sRGB output conversion
      col = linearToSrgb(clamp(col, 0.0, 1.0));

      // Ultra-fine film grain
      if (uGrain > 0.0001) {
        float g = (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
        col = clamp(col + g, 0.0, 1.0);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const PIXEL_BUDGET: Record<QualityTier, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

/**
 * Manages the Three.js WebGLRenderer, HalfFloat MSAA EffectComposer,
 * contained UnrealBloomPass, unified final ACES/sRGB grade pass,
 * and adaptive pixel-budget resolution scaling.
 */
export class BathRenderPipeline {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;

  private quality: QualityTier;
  private width = 1280;
  private height = 720;
  private adaptiveScale = 1.0;
  private frameTimeAvg = 16.6;
  private lastResizeAt = 0;

  constructor(container: HTMLElement, quality: QualityTier, isSoftwareGl: boolean) {
    this.quality = quality;
    this.isSoftwareGl = isSoftwareGl;
    this.width = Math.max(1, container.clientWidth);
    this.height = Math.max(1, container.clientHeight);

    // No native antialias on WebGLRenderer when EffectComposer owns MSAA
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = isSoftwareGl ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = !isSoftwareGl && quality !== 'leve';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    container.appendChild(this.renderer.domElement);
  }

  public initComposer(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.disposeComposer();

    if (this.isSoftwareGl) {
      // On software WebGL, skip multi-pass EffectComposer so frames stay responsive & clean
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.applyResolution();
      return;
    }

    this.renderer.toneMapping = THREE.NoToneMapping;

    const samples = this.quality === 'cinema' ? 4 : this.quality === 'equilibrada' ? 2 : 0;
    this.renderTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.HalfFloatType,
      samples,
    });

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.addPass(new RenderPass(scene, camera));

    if (this.quality !== 'leve') {
      // Contained soft bloom (threshold 0.90) so highlights on water, brass, and nightlight shimmer warmly
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(this.width * 0.5), Math.floor(this.height * 0.5)),
        this.quality === 'cinema' ? 0.24 : 0.18,
        0.45,
        0.9,
      );
      this.composer.addPass(this.bloomPass);
    }

    // Single unified final pass (ACES + sRGB + warm cozy grade + vignette + grain + Cinema CA)
    this.gradePass = new ShaderPass(FinalCozyGradeShader);
    this.gradePass.uniforms.uChromatic.value = this.quality === 'cinema' ? 0.0014 : 0.0;
    this.gradePass.uniforms.uGrain.value = this.quality === 'leve' ? 0.0 : 0.011;
    this.composer.addPass(this.gradePass);

    this.applyResolution();
  }

  public setQuality(quality: QualityTier, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.quality = quality;
    this.adaptiveScale = 1.0;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality !== 'leve';
    this.initComposer(scene, camera);
    this.refreshShadows();
  }

  public refreshShadows(): void {
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.applyResolution();
  }

  private applyResolution(): void {
    const budget = PIXEL_BUDGET[this.quality];
    const dprCap = this.isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 2.0);
    const basePixels = this.width * this.height;
    const budgetScale = Math.sqrt(budget / Math.max(1, basePixels));
    const effectiveRatio = Math.max(0.55, Math.min(dprCap, budgetScale) * this.adaptiveScale);

    this.renderer.setPixelRatio(effectiveRatio);
    this.renderer.setSize(this.width, this.height, false);

    if (this.composer) {
      this.composer.setPixelRatio(effectiveRatio);
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(this.width * effectiveRatio * 0.5)),
        Math.max(1, Math.floor(this.height * effectiveRatio * 0.5)),
      );
    }
  }

  /**
   * Adapts pixel resolution gently when GPU frame times exceed 24ms or drop below 17ms.
   */
  public recordFrameDuration(ms: number): void {
    if (this.isSoftwareGl) return;
    this.frameTimeAvg = this.frameTimeAvg * 0.92 + ms * 0.08;
    const now = performance.now();
    if (now - this.lastResizeAt < 1200) return;

    if (this.frameTimeAvg > 24 && this.adaptiveScale > 0.65) {
      this.adaptiveScale = Math.max(0.65, this.adaptiveScale * 0.9);
      this.lastResizeAt = now;
      this.applyResolution();
    } else if (this.frameTimeAvg < 16.5 && this.adaptiveScale < 1.0) {
      this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.04);
      this.lastResizeAt = now;
      this.applyResolution();
    }
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, elapsed: number, exposure: number): void {
    if (this.isSoftwareGl || !this.composer) {
      this.renderer.toneMappingExposure = exposure;
      this.renderer.render(scene, camera);
      return;
    }

    if (this.gradePass) {
      this.gradePass.uniforms.uExposure.value = exposure;
      this.gradePass.uniforms.uTime.value = elapsed;
    }
    this.composer.render();
  }

  private disposeComposer(): void {
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.gradePass) {
      this.gradePass.material.dispose();
      this.gradePass = null;
    }
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
  }

  public dispose(): void {
    this.disposeComposer();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}

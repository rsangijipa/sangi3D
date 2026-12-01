import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import type { QualityTier } from '../types/mineralogy';

export interface QualityDetectionResult {
  tier: QualityTier;
  isSoftwareGl: boolean;
  gpuName: string;
}

/**
 * Probes WebGL2 renderer string (never userAgent alone) to detect software WebGL
 * and choose the optimal quality tier:
 * - Software GPU -> leve
 * - Intel / Mali / Adreno / Mobile -> equilibrada
 * - Dedicated GPU -> cinema
 */
export function detectQuality(): QualityDetectionResult {
  let gpuName = 'WebGL';
  let isSoftwareGl = false;

  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      return { tier: 'leve', isSoftwareGl: true, gpuName: 'No WebGL' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpuName = String(gl.getParameter(param) || 'WebGL');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
  } catch {
    isSoftwareGl = true;
  }

  if (isSoftwareGl) {
    return { tier: 'leve', isSoftwareGl: true, gpuName };
  }

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIntegrated = /Intel|Mali|Adreno|PowerVR|Apple GPU|UHD|Iris/i.test(gpuName);

  if (isMobile || isIntegrated) {
    return { tier: 'equilibrada', isSoftwareGl: false, gpuName };
  }

  return { tier: 'cinema', isSoftwareGl: false, gpuName };
}

/**
 * Half-resolution GTAO subclass that ignores scene objects flagged with userData.noAO = true
 * (e.g. cut plane guide, volumetric rays, dimension lines, contact shadow decals).
 */
class FilteredGTAOPass extends GTAOPass {
  private hiddenDuringAO: THREE.Object3D[] = [];

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime = 0,
    maskActive = false
  ): void {
    this.hiddenDuringAO.length = 0;
    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData?.noAO) {
        obj.visible = false;
        this.hiddenDuringAO.push(obj);
      }
    });

    try {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (let i = 0; i < this.hiddenDuringAO.length; i++) {
        this.hiddenDuringAO[i].visible = true;
      }
      this.hiddenDuringAO.length = 0;
    }
  }
}

/**
 * Single combined final post-processing pass:
 * ACES Filmic tone mapping + Linear->sRGB + Color grading (lift, gain, saturation, contrast)
 * + Studio vignette + Subtle film grain + Optional subtle chromatic aberration (Cinema only).
 * Eliminates a redundant OutputPass fullscreen pass.
 */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.08 },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.06 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.004) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uVignette: { value: 0.34 },
    uGrain: { value: 0.018 },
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
    uniform float uContrast;
    uniform float uSaturation;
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
      vec3 low = c * 12.92;
      vec3 high = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(low, high, step(vec3(0.0031308), c));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 col;
      if (uChromatic > 0.00001) {
        vec2 offset = centered * dist * uChromatic;
        col.r = texture2D(tDiffuse, vUv - offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure & ACES Filmic
      col *= uExposure;
      col = acesFilmic(col);

      // Grade: lift / gain / contrast / saturation in display-referred space
      col = max(vec3(0.0), col * uGain + uLift);
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Soft studio vignette
      float vig = smoothstep(0.86, 0.28, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Subtle photographic film grain
      if (uGrain > 0.0001) {
        float g = (hash12(gl_FragCoord.xy + fract(uTime * 13.7)) - 0.5) * uGrain;
        col += vec3(g);
      }

      col = linearToSRGB(clamp(col, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostPipeline {
  composer: EffectComposer | null;
  bloomPass: UnrealBloomPass | null;
  gtaoPass: FilteredGTAOPass | null;
  finalPass: ShaderPass | null;
  tier: QualityTier;
  useComposer: boolean;
  setExposure: (exposure: number) => void;
  setTime: (t: number) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  render: () => void;
  dispose: () => void;
}

/** Pixel budget per quality tier (in megapixels) */
export const PIXEL_BUDGETS: Record<QualityTier, number> = {
  cinema: 3.6e6,
  equilibrada: 1.15e6,
  leve: 0.55e6,
};

export function computeBudgetPixelRatio(
  cssWidth: number,
  cssHeight: number,
  tier: QualityTier,
  adaptiveScale: number,
  isSoftwareGl: boolean
): number {
  if (isSoftwareGl) return 1.0;
  const maxDpr = Math.min(window.devicePixelRatio || 1, tier === 'cinema' ? 2.0 : 1.5);
  const pixels = Math.max(1, cssWidth * cssHeight);
  const budgetRatio = Math.sqrt(PIXEL_BUDGETS[tier] / pixels);
  return Math.max(0.65, Math.min(maxDpr, budgetRatio) * adaptiveScale);
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  tier: QualityTier,
  isSoftwareGl: boolean
): PostPipeline {
  // On Leve or software WebGL, bypass EffectComposer and render directly with renderer ACES
  const useComposer = tier !== 'leve' && !isSoftwareGl;

  if (!useComposer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    return {
      composer: null,
      bloomPass: null,
      gtaoPass: null,
      finalPass: null,
      tier,
      useComposer: false,
      setExposure: (exp) => {
        renderer.toneMappingExposure = exp;
      },
      setTime: () => {},
      resize: (w, h, pr) => {
        renderer.setPixelRatio(pr);
        renderer.setSize(w, h, false);
      },
      render: () => {
        renderer.render(scene, camera);
      },
      dispose: () => {},
    };
  }

  // Disable renderer toneMapping because FinalGradeShader applies ACES + sRGB in a single pass
  renderer.toneMapping = THREE.NoToneMapping;

  const samples = tier === 'cinema' ? 4 : 2;
  const renderTarget = new THREE.WebGLRenderTarget(Math.max(2, width), Math.max(2, height), {
    type: THREE.HalfFloatType,
    samples,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  let gtaoPass: FilteredGTAOPass | null = null;
  if (tier === 'cinema') {
    const halfW = Math.max(2, Math.floor(width * 0.5));
    const halfH = Math.max(2, Math.floor(height * 0.5));
    gtaoPass = new FilteredGTAOPass(scene, camera, halfW, halfH);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.updateGtaoMaterial({
      radius: 0.24,
      distanceExponent: 1.5,
      thickness: 0.75,
      scale: 1.0,
      samples: 12,
      distanceFallOff: 1.0,
    });
    gtaoPass.blendIntensity = 0.65;
    composer.addPass(gtaoPass);
  }

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
    tier === 'cinema' ? 0.26 : 0.20,
    0.42,
    tier === 'cinema' ? 0.90 : 0.92
  );
  composer.addPass(bloomPass);

  const finalPass = new ShaderPass(FinalGradeShader);
  finalPass.uniforms.uChromatic.value = tier === 'cinema' ? 0.0022 : 0.0;
  finalPass.uniforms.uGrain.value = tier === 'cinema' ? 0.016 : 0.010;
  composer.addPass(finalPass);

  return {
    composer,
    bloomPass,
    gtaoPass,
    finalPass,
    tier,
    useComposer: true,
    setExposure: (exp) => {
      finalPass.uniforms.uExposure.value = exp;
    },
    setTime: (t) => {
      finalPass.uniforms.uTime.value = t;
    },
    resize: (w, h, pr) => {
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      const pw = Math.max(2, Math.floor(w * pr * 0.5));
      const ph = Math.max(2, Math.floor(h * pr * 0.5));
      bloomPass.resolution.set(pw, ph);
      if (gtaoPass) {
        gtaoPass.setSize(Math.max(2, Math.floor(w * 0.5)), Math.max(2, Math.floor(h * 0.5)));
      }
    },
    render: () => {
      composer.render();
    },
    dispose: () => {
      gtaoPass?.dispose();
      bloomPass.dispose();
      finalPass.dispose();
      renderTarget.dispose();
      composer.dispose();
    },
  };
}

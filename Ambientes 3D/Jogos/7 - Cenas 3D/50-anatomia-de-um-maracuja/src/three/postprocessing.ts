import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { QualityTier } from '../types/anatomy';
import { GradingParams } from './lighting';

// Single unified final pass: ACES Filmic + Linear->sRGB + Lift/Gain/Saturation/Contrast + Vignette + Subtle Film Grain + Cinema-only CA
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uContrast: { value: 1.05 },
    uSaturation: { value: 1.04 },
    uVignette: { value: 0.24 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uGrainAmount: { value: 0.012 },
    uChromaticAberration: { value: 0.0 },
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
    uniform float uVignette;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uGrainAmount;
    uniform float uChromaticAberration;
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

    vec3 linearToSrgb(vec3 c) {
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
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 col;
      if (uChromaticAberration > 0.00001) {
        vec2 offset = centered * dist * uChromaticAberration;
        col.r = texture2D(tDiffuse, vUv - offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES Filmic tone mapping
      col *= uExposure;
      col = acesFilm(col);

      // Color grading: lift, gain, contrast, saturation
      col = col * uGain + uLift;
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Gentle optical vignette
      float vig = smoothstep(0.95, 0.25, dist * (1.0 + uVignette * 0.65));
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Subtle organic film grain
      if (uGrainAmount > 0.0001) {
        float n = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * uGrainAmount;
        col += n;
      }

      col = linearToSrgb(clamp(col, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostPipeline {
  render: (grading: GradingParams, time: number, reducedMotion: boolean) => void;
  resize: (cssW: number, cssH: number) => void;
  setQuality: (quality: QualityTier) => void;
  stepDynamicScale: (frameMs: number) => void;
  dispose: () => void;
}

const PIXEL_BUDGETS: Record<QualityTier, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  initialQuality: QualityTier,
  isSoftwareGl: boolean,
): PostPipeline {
  let quality: QualityTier = initialQuality;
  let cssWidth = Math.max(1, window.innerWidth);
  let cssHeight = Math.max(1, window.innerHeight);
  let adaptiveScale = 1.0;

  let composer: EffectComposer | null = null;
  let renderTarget: THREE.WebGLRenderTarget | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let finalPass: ShaderPass | null = null;

  function computeEffectivePixelRatio(): number {
    if (isSoftwareGl) return 1.0;
    const dprCap = quality === 'cinema' ? 2.0 : quality === 'equilibrada' ? 1.5 : 1.0;
    const rawDpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const budget = PIXEL_BUDGETS[quality];
    const pixelsAtRaw = cssWidth * cssHeight * rawDpr * rawDpr;
    const budgetRatio = pixelsAtRaw > budget ? Math.sqrt(budget / Math.max(1, cssWidth * cssHeight)) : rawDpr;
    return Math.max(0.65, Math.min(rawDpr, budgetRatio) * adaptiveScale);
  }

  function rebuildComposer(): void {
    disposeComposer();

    const effDpr = computeEffectivePixelRatio();
    renderer.setPixelRatio(effDpr);
    renderer.setSize(cssWidth, cssHeight, false);

    // Software WebGL or Leve tier: direct renderer output with built-in ACES + sRGB (fastest)
    if (isSoftwareGl) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      return;
    }

    // HalfFloat + MSAA target (4 samples Cinema, 2 Equilibrada, 0 Leve)
    const samples = quality === 'cinema' ? 4 : quality === 'equilibrada' ? 2 : 0;
    const rtWidth = Math.max(1, Math.floor(cssWidth * effDpr));
    const rtHeight = Math.max(1, Math.floor(cssHeight * effDpr));

    // Disable renderer toneMapping because FinalGradeShader performs ACES + linearToSrgb in one pass
    renderer.toneMapping = THREE.NoToneMapping;

    renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples,
    });

    composer = new EffectComposer(renderer, renderTarget);
    composer.setPixelRatio(effDpr);
    composer.setSize(cssWidth, cssHeight);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Restrained UnrealBloomPass (threshold ~0.90) for wet mucilage glints & transillumination
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(rtWidth / 2)), Math.max(1, Math.floor(rtHeight / 2))),
      quality === 'cinema' ? 0.24 : 0.16,
      0.34,
      0.90,
    );
    bloomPass.enabled = quality !== 'leve';
    composer.addPass(bloomPass);

    finalPass = new ShaderPass(FinalGradeShader);
    finalPass.uniforms.uChromaticAberration.value = quality === 'cinema' ? 0.0014 : 0.0;
    finalPass.uniforms.uGrainAmount.value = quality === 'leve' ? 0.0 : 0.011;
    composer.addPass(finalPass);
  }

  function disposeComposer(): void {
    if (bloomPass) {
      bloomPass.dispose();
      bloomPass = null;
    }
    if (composer) {
      composer.dispose();
      composer = null;
    }
    if (renderTarget) {
      renderTarget.dispose();
      renderTarget = null;
    }
    finalPass = null;
  }

  function resize(w: number, h: number): void {
    cssWidth = Math.max(1, w);
    cssHeight = Math.max(1, h);
    const effDpr = computeEffectivePixelRatio();
    renderer.setPixelRatio(effDpr);
    renderer.setSize(cssWidth, cssHeight, false);

    if (composer) {
      composer.setPixelRatio(effDpr);
      composer.setSize(cssWidth, cssHeight);
      if (bloomPass) {
        bloomPass.resolution.set(
          Math.max(1, Math.floor((cssWidth * effDpr) / 2)),
          Math.max(1, Math.floor((cssHeight * effDpr) / 2)),
        );
      }
    }
  }

  function setQuality(next: QualityTier): void {
    if (quality === next && composer) return;
    quality = next;
    adaptiveScale = 1.0;
    rebuildComposer();
  }

  let slowFrames = 0;
  let fastFrames = 0;
  function stepDynamicScale(frameMs: number): void {
    if (isSoftwareGl) return;
    if (frameMs > 24.5) {
      slowFrames++;
      fastFrames = 0;
      if (slowFrames >= 12 && adaptiveScale > 0.72) {
        adaptiveScale = Math.max(0.72, adaptiveScale * 0.9);
        slowFrames = 0;
        resize(cssWidth, cssHeight);
      }
    } else if (frameMs < 16.5) {
      fastFrames++;
      slowFrames = 0;
      if (fastFrames >= 45 && adaptiveScale < 1.0) {
        adaptiveScale = Math.min(1.0, adaptiveScale + 0.04);
        fastFrames = 0;
        resize(cssWidth, cssHeight);
      }
    } else {
      slowFrames = 0;
      fastFrames = 0;
    }
  }

  function render(grading: GradingParams, time: number, reducedMotion: boolean): void {
    if (!composer || !finalPass || isSoftwareGl) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = grading.exposure;
      renderer.render(scene, camera);
      return;
    }

    finalPass.uniforms.uExposure.value = grading.exposure;
    finalPass.uniforms.uContrast.value = grading.contrast;
    finalPass.uniforms.uSaturation.value = grading.saturation;
    finalPass.uniforms.uVignette.value = grading.vignette;
    finalPass.uniforms.uLift.value.copy(grading.lift);
    finalPass.uniforms.uGain.value.copy(grading.gain);
    finalPass.uniforms.uTime.value = reducedMotion ? 0 : time;
    finalPass.uniforms.uGrainAmount.value = quality === 'leve' || reducedMotion ? 0.0 : 0.011;
    finalPass.uniforms.uChromaticAberration.value = quality === 'cinema' ? 0.0014 : 0.0;

    composer.render();
  }

  rebuildComposer();

  return {
    render,
    resize,
    setQuality,
    stepDynamicScale,
    dispose: disposeComposer,
  };
}

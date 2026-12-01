import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ResolvedQualityTier } from '../types/botany';

export interface QualityProbeResult {
  tier: ResolvedQualityTier;
  isSoftwareGl: boolean;
  gpuName: string;
}

export function probeWebGlQuality(): QualityProbeResult {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return { tier: 'baixa', isSoftwareGl: true, gpuName: 'Indisponível' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const gpuName = String(raw || 'WebGL');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName)) {
      return { tier: 'baixa', isSoftwareGl: true, gpuName };
    }
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    if (isMobile || /Intel|Mali|Adreno|Apple GPU/i.test(gpuName)) {
      return { tier: 'media', isSoftwareGl: false, gpuName };
    }
    return { tier: 'alta', isSoftwareGl: false, gpuName };
  } catch {
    return { tier: 'baixa', isSoftwareGl: true, gpuName: 'Software' };
  }
}

/**
 * Single final pass combining ACES Filmic tone mapping, sRGB conversion,
 * subtle botanical color grading, vignette, film grain, and cinema-only chromatic aberration.
 */
const FinalBotanicalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.06 },
    uVignette: { value: 0.24 },
    uGrain: { value: 0.016 },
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
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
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

    vec3 linearToSRGB(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);

      vec3 col;
      if (uChromatic > 0.00001) {
        vec2 off = dir * dist * uChromatic;
        col.r = texture2D(tDiffuse, vUv - off).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + off).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      col *= uExposure;
      col = ACESFilm(col);

      // Subtle botanical grading in display space
      col = linearToSRGB(col);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;

      // Soft photographic vignette
      float vig = smoothstep(0.95, 0.25, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Subtle organic film grain
      float n = hash12(gl_FragCoord.xy + fract(uTime) * 137.0) - 0.5;
      col += n * uGrain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export interface PostPipeline {
  render: (time: number) => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  setQuality: (tier: ResolvedQualityTier) => void;
  setExposure: (exposure: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  isSoftwareGl: boolean,
  initialTier: ResolvedQualityTier,
): PostPipeline {
  if (isSoftwareGl) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    return {
      render: () => {
        renderer.render(scene, camera);
      },
      setSize: (w, h, pr) => {
        renderer.setPixelRatio(pr);
        renderer.setSize(w, h, false);
      },
      setQuality: () => {},
      setExposure: (exp) => {
        renderer.toneMappingExposure = exp;
      },
      dispose: () => {},
    };
  }

  // GPU post-processing pipeline (HalfFloat + MSAA + contained Bloom + Single Final Grade)
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const width = Math.max(1, renderer.domElement.clientWidth || window.innerWidth);
  const height = Math.max(1, renderer.domElement.clientHeight || window.innerHeight);

  const getSamples = (tier: ResolvedQualityTier) => (tier === 'alta' ? 4 : tier === 'media' ? 2 : 0);

  let renderTarget = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: getSamples(initialTier),
  });
  let composer = new EffectComposer(renderer, renderTarget);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.18, 0.35, 0.90);
  bloomPass.enabled = initialTier !== 'baixa';
  composer.addPass(bloomPass);

  const finalPass = new ShaderPass(FinalBotanicalGradeShader);
  finalPass.uniforms.uChromatic.value = initialTier === 'alta' ? 0.0012 : 0.0;
  composer.addPass(finalPass);

  let currentTier = initialTier;

  function setQuality(tier: ResolvedQualityTier): void {
    if (currentTier === tier) return;
    currentTier = tier;
    bloomPass.enabled = tier !== 'baixa';
    finalPass.uniforms.uChromatic.value = tier === 'alta' ? 0.0012 : 0.0;
    finalPass.uniforms.uGrain.value = tier === 'baixa' ? 0.0 : 0.015;

    // Rebuild render target MSAA sample count safely
    const size = new THREE.Vector2();
    renderer.getSize(size);
    const pr = renderer.getPixelRatio();
    const newTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(size.x * pr)),
      Math.max(1, Math.floor(size.y * pr)),
      {
        type: THREE.HalfFloatType,
        samples: getSamples(tier),
      },
    );
    composer.dispose();
    renderTarget.dispose();
    renderTarget = newTarget;
    composer = new EffectComposer(renderer, renderTarget);
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(finalPass);
  }

  return {
    render: (time: number) => {
      finalPass.uniforms.uTime.value = time;
      composer.render();
    },
    setSize: (w: number, h: number, pr: number) => {
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, w * 0.5), Math.max(1, h * 0.5));
    },
    setQuality,
    setExposure: (exp: number) => {
      finalPass.uniforms.uExposure.value = exp;
    },
    dispose: () => {
      composer.dispose();
      renderTarget.dispose();
    },
  };
}

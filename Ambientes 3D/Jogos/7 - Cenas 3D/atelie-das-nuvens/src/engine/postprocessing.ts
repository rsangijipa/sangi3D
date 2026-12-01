import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { QualityTier } from './types';

/**
 * Single final composite shader:
 * ACES Filmic tone mapping + sRGB encoding + lift/gain/saturation/contrast + soft vignette +
 * subtle film grain + subtle Cinema-only chromatic aberration.
 * Avoids stacking a separate OutputPass + GradePass.
 */
const FinalCozyGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.0 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uSaturation: { value: 1.04 },
    uContrast: { value: 1.02 },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.015 },
    uChromatic: { value: 0.0 },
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
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;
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

    vec3 linearToSrgb(vec3 c) {
      vec3 low = c * 12.92;
      vec3 high = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(low, high, step(vec3(0.0031308), c));
    }

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);

      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 off = dir * uChromatic * dist;
        col.r = texture2D(tDiffuse, vUv - off).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + off).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES Filmic
      col *= uExposure;
      col = acesFilm(col);

      // Gentle lift / gain / contrast / saturation grading
      col = max(col * uGain + uLift, vec3(0.0));
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Soft cozy vignette
      float vig = 1.0 - smoothstep(0.45, 1.15, dist * 1.42) * uVignette;
      col *= vig;

      // Subtle film grain
      if (uGrain > 0.0005) {
        float g = (rand(vUv * 512.0 + vec2(fract(uTime) * 17.0, fract(uTime * 0.7) * 31.0)) - 0.5) * uGrain;
        col += g;
      }

      col = clamp(col, 0.0, 1.0);
      gl_FragColor = vec4(linearToSrgb(col), 1.0);
    }
  `,
};

export interface PostPipelineRig {
  render: (scene: THREE.Scene, camera: THREE.Camera) => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  setQuality: (tier: QualityTier) => void;
  updateGrade: (params: {
    exposure: number;
    lift: THREE.Vector3;
    gain: THREE.Vector3;
    saturation: number;
    contrast: number;
    time: number;
    reducedMotion: boolean;
  }) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  initialTier: QualityTier,
  isSoftwareGl: boolean
): PostPipelineRig {
  let composer: EffectComposer | null = null;
  let renderTarget: THREE.WebGLRenderTarget | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let gradePass: ShaderPass | null = null;
  let currentTier: QualityTier = initialTier;
  let currentW = window.innerWidth;
  let currentH = window.innerHeight;
  let currentDpr = 1;

  const disposeComposer = () => {
    if (composer) {
      composer.dispose();
      composer = null;
    }
    if (renderTarget) {
      renderTarget.dispose();
      renderTarget = null;
    }
    if (bloomPass) {
      bloomPass.dispose();
      bloomPass = null;
    }
    gradePass = null;
  };

  const buildComposer = (tier: QualityTier) => {
    disposeComposer();
    currentTier = tier;

    if (isSoftwareGl) {
      // Direct WebGL render on software GL (keeps identical lighting/ACES/sRGB without multi-pass stalls)
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      return;
    }

    // Composer handles ACES + sRGB in the single final grade pass
    renderer.toneMapping = THREE.NoToneMapping;

    const samples = tier === 'cinema' ? 4 : tier === 'equilibrada' ? 2 : 0;
    const rtW = Math.max(1, Math.floor(currentW * currentDpr));
    const rtH = Math.max(1, Math.floor(currentH * currentDpr));

    renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples,
    });

    composer = new EffectComposer(renderer, renderTarget);
    composer.setPixelRatio(currentDpr);
    composer.setSize(currentW, currentH);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Contained bloom (threshold ~0.90 so only sunlit rims and glowing lanterns bloom softly)
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(currentW * 0.5)), Math.max(1, Math.floor(currentH * 0.5))),
      tier === 'leve' ? 0.16 : 0.28,
      0.55,
      0.9
    );
    bloomPass.enabled = tier !== 'leve';
    composer.addPass(bloomPass);

    gradePass = new ShaderPass(FinalCozyGradeShader);
    gradePass.uniforms.uChromatic.value = tier === 'cinema' ? 0.0014 : 0.0;
    gradePass.uniforms.uGrain.value = tier === 'leve' ? 0.0 : 0.012;
    composer.addPass(gradePass);
  };

  buildComposer(initialTier);

  const setSize = (width: number, height: number, pixelRatio: number) => {
    currentW = Math.max(1, width);
    currentH = Math.max(1, height);
    currentDpr = pixelRatio;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(currentW, currentH, false);
    if (composer) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(currentW, currentH);
    }
    if (bloomPass) {
      bloomPass.resolution.set(Math.max(1, Math.floor(currentW * 0.5)), Math.max(1, Math.floor(currentH * 0.5)));
    }
  };

  const setQuality = (tier: QualityTier) => {
    if (tier !== currentTier) {
      buildComposer(tier);
    }
  };

  const updateGrade = (params: {
    exposure: number;
    lift: THREE.Vector3;
    gain: THREE.Vector3;
    saturation: number;
    contrast: number;
    time: number;
    reducedMotion: boolean;
  }) => {
    if (isSoftwareGl || !gradePass) {
      renderer.toneMappingExposure = params.exposure;
      return;
    }
    gradePass.uniforms.uExposure.value = params.exposure;
    gradePass.uniforms.uLift.value.copy(params.lift);
    gradePass.uniforms.uGain.value.copy(params.gain);
    gradePass.uniforms.uSaturation.value = params.saturation;
    gradePass.uniforms.uContrast.value = params.contrast;
    gradePass.uniforms.uTime.value = params.reducedMotion ? 0 : params.time;
    gradePass.uniforms.uGrain.value =
      params.reducedMotion || currentTier === 'leve' ? 0.0 : 0.011;
  };

  const render = (s: THREE.Scene, c: THREE.Camera) => {
    if (composer && !isSoftwareGl) {
      composer.render();
    } else {
      renderer.render(s, c);
    }
  };

  return {
    render,
    setSize,
    setQuality,
    updateGrade,
    dispose: disposeComposer,
  };
}

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ResolvedQuality } from '../data/nestData';

/**
 * Half-resolution GTAOPass subclass that excludes objects tagged with userData.noAO.
 */
export class FilteredGTAOPass extends GTAOPass {
  private hiddenNoAO: THREE.Object3D[] = [];

  _overrideVisibility(): void {
    const proto = GTAOPass.prototype as unknown as {
      _overrideVisibility?: () => void;
    };
    proto._overrideVisibility?.call(this);
    this.hiddenNoAO.length = 0;
    this.scene.traverse((obj) => {
      if (obj.userData?.noAO && obj.visible) {
        obj.visible = false;
        this.hiddenNoAO.push(obj);
      }
    });
  }

  _restoreVisibility(): void {
    const proto = GTAOPass.prototype as unknown as {
      _restoreVisibility?: () => void;
    };
    proto._restoreVisibility?.call(this);
    for (let i = 0; i < this.hiddenNoAO.length; i++) {
      this.hiddenNoAO[i].visible = true;
    }
    this.hiddenNoAO.length = 0;
  }
}

/**
 * Single final pass combining:
 * - ACES Filmic tone mapping
 * - Linear -> sRGB encoding
 * - Color grading (lift, gain, saturation, contrast)
 * - Subtle vignette
 * - Film grain
 * - Optional subtle chromatic aberration (Alta only)
 */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1.02, 1.0, 0.98) },
    uSaturation: { value: 1.04 },
    uContrast: { value: 1.05 },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.016 },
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

    vec3 ACESFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 dir = uv - 0.5;
        float dist = length(dir);
        float shift = uChromatic * dist * dist;
        col.r = texture2D(tDiffuse, uv - dir * shift).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv + dir * shift).b;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      // Exposure + ACES Filmic
      col *= uExposure;
      col = ACESFilm(col);

      // Lift / Gain
      col = max(vec3(0.0), col * uGain + uLift);

      // Saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Gentle contrast around mid-gray
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Vignette
      vec2 centered = uv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette;
      col *= clamp(vig, 0.65, 1.0);

      // Convert to sRGB
      col = linearToSRGB(col);

      // Subtle film grain
      float g = (rand(uv * 1024.0 + fract(uTime) * 17.0) - 0.5) * uGrain;
      col = clamp(col + g, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostPipelineHandle {
  composer: EffectComposer;
  gtaoPass: FilteredGTAOPass | null;
  bloomPass: UnrealBloomPass;
  finalPass: ShaderPass;
  render: (time: number, reducedMotion: boolean) => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  pixelRatio: number,
  quality: ResolvedQuality,
): PostPipelineHandle {
  const samples = quality === 'alta' ? 4 : quality === 'media' ? 2 : 0;
  const rt = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(width * pixelRatio)),
    Math.max(1, Math.floor(height * pixelRatio)),
    {
      type: THREE.HalfFloatType,
      samples,
    },
  );

  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  let gtaoPass: FilteredGTAOPass | null = null;
  if (quality === 'alta') {
    const halfW = Math.max(1, Math.floor((width * pixelRatio) * 0.5));
    const halfH = Math.max(1, Math.floor((height * pixelRatio) * 0.5));
    gtaoPass = new FilteredGTAOPass(scene, camera, halfW, halfH);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.68;
    gtaoPass.updateGtaoMaterial({
      radius: 1.4,
      distanceExponent: 1.8,
      thickness: 1.2,
      scale: 1.0,
      samples: 12,
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
    });
    composer.addPass(gtaoPass);
  }

  // Contained UnrealBloomPass (high threshold so only sunlit honey/highlights bloom softly)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    quality === 'baixa' ? 0.12 : 0.22,
    0.35,
    0.9,
  );
  composer.addPass(bloomPass);

  const finalPass = new ShaderPass(FinalGradeShader);
  finalPass.uniforms.uChromatic.value = quality === 'alta' ? 0.0022 : 0.0;
  composer.addPass(finalPass);

  return {
    composer,
    gtaoPass,
    bloomPass,
    finalPass,
    render: (time, reducedMotion) => {
      finalPass.uniforms.uTime.value = reducedMotion ? 0 : time;
      composer.render();
    },
    setSize: (w, h, pr) => {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      if (gtaoPass) {
        gtaoPass.setSize(
          Math.max(1, Math.floor(w * pr * 0.5)),
          Math.max(1, Math.floor(h * pr * 0.5)),
        );
      }
      bloomPass.resolution.set(Math.max(1, w), Math.max(1, h));
    },
    dispose: () => {
      if (gtaoPass) gtaoPass.dispose();
      bloomPass.dispose();
      finalPass.dispose();
      rt.dispose();
      composer.dispose();
    },
  };
}

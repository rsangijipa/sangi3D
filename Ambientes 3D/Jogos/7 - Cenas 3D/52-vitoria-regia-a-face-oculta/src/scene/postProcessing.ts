import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { QualityTier } from '../data/botanicalData';

/**
 * Subclass of GTAOPass that runs at half resolution and excludes objects
 * tagged with `userData.noAO = true` (water surface, particles, foliage cards, proxies).
 */
export class HalfResGTAOPass extends GTAOPass {
  override setSize(width: number, height: number): void {
    const hw = Math.max(1, Math.floor(width * 0.5));
    const hh = Math.max(1, Math.floor(height * 0.5));
    super.setSize(hw, hh);
  }

  _overrideVisibility(): void {
    const cache = (this as unknown as { _visibilityCache: THREE.Object3D[] })._visibilityCache;
    this.scene.traverse((object) => {
      if (
        ((object as THREE.Points).isPoints ||
          (object as THREE.Line).isLine ||
          (object as unknown as { isLine2?: boolean }).isLine2 ||
          object.userData?.noAO) &&
        object.visible
      ) {
        object.visible = false;
        cache.push(object);
      }
    });
  }
}

/**
 * Single final pass combining ACES Filmic tone mapping, linear->sRGB encoding,
 * color grading (lift/gain/saturation/contrast), vignette, subtle film grain,
 * and Cinema-only chromatic aberration (never stacking OutputPass + extra passes).
 */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.02 },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.02 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uVignette: { value: 0.24 },
    uGrain: { value: 0.018 },
    uChromatic: { value: 0.0012 },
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

    vec3 ACESFilmic(vec3 x) {
      x *= 0.6;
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
        vec2 offset = dir * uChromatic * dist;
        col.r = texture2D(tDiffuse, vUv - offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES + Linear->sRGB
      col *= uExposure;
      col = ACESFilmic(col);
      col = linearToSRGB(col);

      // Lift / Gain
      col = col * uGain + uLift;

      // Saturation & Contrast
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;

      // Soft vignette
      float vig = 1.0 - smoothstep(0.38, 0.88, dist) * uVignette;
      col *= vig;

      // Subtle organic film grain
      if (uGrain > 0.0001) {
        float g = (hash12(vUv * 1024.0 + fract(uTime) * 71.0) - 0.5) * uGrain;
        col += g;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export interface PostPipeline {
  composer: EffectComposer;
  gtaoPass: HalfResGTAOPass | null;
  bloomPass: UnrealBloomPass;
  finalPass: ShaderPass;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  quality: QualityTier
): PostPipeline {
  const samples = quality === 'alta' ? 4 : quality === 'media' ? 2 : 0;

  const rt = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
    type: THREE.HalfFloatType,
    samples,
  });

  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1); // We size composer explicitly in actual pixel budget
  composer.setSize(Math.max(1, width), Math.max(1, height));

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  let gtaoPass: HalfResGTAOPass | null = null;
  if (quality === 'alta') {
    gtaoPass = new HalfResGTAOPass(
      scene,
      camera,
      Math.max(1, Math.floor(width * 0.5)),
      Math.max(1, Math.floor(height * 0.5))
    );
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.78;
    gtaoPass.updateGtaoMaterial({
      radius: 0.24,
      distanceExponent: 1.5,
      thickness: 0.5,
      scale: 1.0,
      samples: 12,
    });
    composer.addPass(gtaoPass);
  }

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    quality === 'baixa' ? 0.0 : 0.24,
    0.42,
    0.90
  );
  bloomPass.enabled = quality !== 'baixa';
  composer.addPass(bloomPass);

  const finalPass = new ShaderPass(FinalGradeShader);
  finalPass.uniforms.uChromatic.value = quality === 'alta' ? 0.0012 : 0.0;
  finalPass.uniforms.uGrain.value = quality === 'baixa' ? 0.0 : 0.015;
  composer.addPass(finalPass);

  const setSize = (w: number, h: number) => {
    const sw = Math.max(1, Math.floor(w));
    const sh = Math.max(1, Math.floor(h));
    composer.setSize(sw, sh);
    if (gtaoPass) gtaoPass.setSize(sw, sh);
    bloomPass.resolution.set(sw, sh);
  };

  const dispose = () => {
    gtaoPass?.dispose();
    bloomPass.dispose();
    finalPass.dispose();
    composer.dispose();
    rt.dispose();
  };

  return {
    composer,
    gtaoPass,
    bloomPass,
    finalPass,
    setSize,
    dispose,
  };
}

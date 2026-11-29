import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { QualityLevel } from '../types';
import type { ClimateVisualTarget } from './lighting';

/**
 * GTAOPass subclass that excludes volumetric shafts, mist, water, and particles
 * marked with `userData.noAO = true` so they never create dark AO halos.
 */
class SelectiveGTAOPass extends GTAOPass {
  private hiddenObjects: THREE.Object3D[] = [];

  public override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean
  ): void {
    this.hiddenObjects.length = 0;
    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData && obj.userData.noAO) {
        obj.visible = false;
        this.hiddenObjects.push(obj);
      }
    });

    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);

    for (let i = 0; i < this.hiddenObjects.length; i++) {
      this.hiddenObjects[i].visible = true;
    }
    this.hiddenObjects.length = 0;
  }
}

/**
 * Unified single final post-processing pass:
 * ACES Filmic tone mapping + sRGB encoding + color grading (exposure, lift, gain,
 * saturation, contrast) + vignette + subtle film grain + Cinema-only chromatic aberration.
 */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uExposure: { value: 1.02 },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.06 },
    uLift: { value: new THREE.Vector3(0, 0.004, 0.005) },
    uGain: { value: new THREE.Vector3(1.03, 1.01, 0.96) },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.018 },
    uChromatic: { value: 0.0 },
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
    uniform float uTime;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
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

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * uChromatic * r2;
        float r = texture2D(tDiffuse, vUv + offset).r;
        float g = texture2D(tDiffuse, vUv).g;
        float b = texture2D(tDiffuse, vUv - offset).b;
        col = vec3(r, g, b);
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + Lift/Gain in linear space
      col = max(vec3(0.0), col * uExposure * uGain + uLift);

      // ACES Filmic tone mapping
      col = acesFilmic(col);

      // Contrast & saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Subtle organic vignette
      float vig = 1.0 - r2 * uVignette * 2.1;
      col *= clamp(vig, 0.55, 1.0);

      // Subtle film grain
      float grain = (rand(vUv * 512.0 + fract(uTime * 1.7)) - 0.5) * uGrain;
      col = clamp(col + grain, 0.0, 1.0);

      // Encode sRGB
      col = linearToSRGB(col);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostPipeline {
  rebuild: (quality: QualityLevel, width: number, height: number, pixelRatio: number) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  updateGrade: (visual: ClimateVisualTarget, elapsed: number, quality: QualityLevel) => void;
  render: () => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  isSoftwareGl: boolean
): PostPipeline {
  let composer: EffectComposer | null = null;
  let renderTarget: THREE.WebGLRenderTarget | null = null;
  let gtaoPass: SelectiveGTAOPass | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let finalPass: ShaderPass | null = null;
  let activeQuality: QualityLevel = 'equilibrada';

  function disposeCurrent() {
    if (gtaoPass) {
      gtaoPass.dispose();
      gtaoPass = null;
    }
    if (bloomPass) {
      bloomPass.dispose();
      bloomPass = null;
    }
    if (finalPass) {
      finalPass.dispose();
      finalPass = null;
    }
    if (composer) {
      composer.dispose();
      composer = null;
    }
    if (renderTarget) {
      renderTarget.dispose();
      renderTarget = null;
    }
  }

  function rebuild(quality: QualityLevel, width: number, height: number, pixelRatio: number) {
    disposeCurrent();
    activeQuality = quality;

    // On software WebGL, render directly with renderer ACES tone mapping so frames stay fast and crisp
    if (isSoftwareGl) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      return;
    }

    renderer.toneMapping = THREE.NoToneMapping;

    const rw = Math.max(1, Math.floor(width * pixelRatio));
    const rh = Math.max(1, Math.floor(height * pixelRatio));
    const samples = quality === 'cinema' ? 4 : quality === 'equilibrada' ? 2 : 0;

    renderTarget = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: true,
    });

    composer = new EffectComposer(renderer, renderTarget);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Half-resolution GTAO exclusively in Cinema tier
    if (quality === 'cinema') {
      gtaoPass = new SelectiveGTAOPass(scene, camera, Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5)));
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.updateGtaoMaterial({
        radius: 0.42,
        distanceExponent: 1.6,
        thickness: 0.9,
        scale: 1.0,
        samples: 8,
      });
      gtaoPass.blendIntensity = 0.52;
      composer.addPass(gtaoPass);
    }

    // Restrained UnrealBloomPass (threshold ~0.90)
    const bloomRes = new THREE.Vector2(
      Math.max(2, Math.floor(width * (quality === 'cinema' ? 0.5 : 0.35))),
      Math.max(2, Math.floor(height * (quality === 'cinema' ? 0.5 : 0.35)))
    );
    bloomPass = new UnrealBloomPass(
      bloomRes,
      quality === 'leve' ? 0.22 : 0.34,
      0.52,
      0.90
    );
    composer.addPass(bloomPass);

    // Unified final tone-mapping + grading + sRGB pass
    finalPass = new ShaderPass(FinalGradeShader);
    finalPass.uniforms.uChromatic.value = quality === 'cinema' ? 0.0028 : 0.0;
    composer.addPass(finalPass);
  }

  function resize(width: number, height: number, pixelRatio: number) {
    if (!composer) return;
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    if (gtaoPass) {
      gtaoPass.setSize(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5)));
    }
    if (bloomPass) {
      const scale = activeQuality === 'cinema' ? 0.5 : 0.35;
      bloomPass.resolution.set(
        Math.max(2, Math.floor(width * scale)),
        Math.max(2, Math.floor(height * scale))
      );
    }
  }

  function updateGrade(visual: ClimateVisualTarget, elapsed: number, quality: QualityLevel) {
    if (isSoftwareGl) {
      renderer.toneMappingExposure = visual.exposure;
      return;
    }
    if (!finalPass) return;
    const u = finalPass.uniforms;
    u.uTime.value = elapsed;
    u.uExposure.value = visual.exposure;
    u.uContrast.value = visual.contrast;
    u.uSaturation.value = visual.saturation;
    u.uLift.value.copy(visual.gradeLift);
    u.uGain.value.copy(visual.gradeGain);
    u.uChromatic.value = quality === 'cinema' ? 0.0026 : 0.0;
  }

  function render() {
    if (isSoftwareGl || !composer) {
      renderer.render(scene, camera);
    } else {
      composer.render();
    }
  }

  return {
    rebuild,
    resize,
    updateGrade,
    render,
    dispose: disposeCurrent,
  };
}

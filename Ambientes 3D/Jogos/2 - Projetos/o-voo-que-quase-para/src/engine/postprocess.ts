import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import type { QualityProfile } from './quality';

export interface GradingParams {
  exposure: number;
  lift: [number, number, number];
  gain: [number, number, number];
  saturation: number;
  contrast: number;
  vignette: number;
  grain: number;
}

/**
 * Custom GTAOPass subclass that temporarily hides objects marked `userData.noAO = true`
 * during the AO depth/normal pass so volumetric beams, particles, and glass don't darken the scene.
 */
class SelectiveGTAOPass extends GTAOPass {
  private hiddenForAO: THREE.Object3D[] = [];

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ): void {
    this.hiddenForAO.length = 0;
    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData && obj.userData.noAO) {
        obj.visible = false;
        this.hiddenForAO.push(obj);
      }
    });
    try {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (let i = 0; i < this.hiddenForAO.length; i++) {
        this.hiddenForAO[i].visible = true;
      }
      this.hiddenForAO.length = 0;
    }
  }
}

/**
 * Single unified final post-processing pass:
 * ACES Filmic tone mapping + sRGB encoding + Lift/Gain/Saturation/Contrast + Vignette + Film Grain
 * + Optional Chromatic Aberration (Cinema only).
 * Replaces both OutputPass and a separate grading pass in one fullscreen draw.
 */
const FinalCinemaShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1.08 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.04 },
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
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uTime;
    varying vec2 vUv;

    // Fitted ACES Filmic curve (Narkowicz / Three.js RRT+ODT approximation)
    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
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
      float dist2 = dot(centered, centered);

      vec3 col;
      if (uChromatic > 0.00001) {
        vec2 offset = centered * uChromatic * dist2 * 2.2;
        float r = texture2D(tDiffuse, vUv + offset).r;
        float g = texture2D(tDiffuse, vUv).g;
        float b = texture2D(tDiffuse, vUv - offset).b;
        col = vec3(r, g, b);
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure & ACES Filmic tone map in linear space
      col *= uExposure;
      col = acesFilmic(col);

      // sRGB conversion
      col = linearToSRGB(col);

      // Subtle color grading (lift, gain, contrast, saturation)
      col = col * uGain + uLift;
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Natural optical lens vignette
      float vig = 1.0 - smoothstep(0.18, 0.72, dist2) * uVignette;
      col *= vig;

      // Subtle photographic film grain
      if (uGrain > 0.0001) {
        float n = hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5;
        col += n * uGrain;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class PostProcessPipeline {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private renderPass: RenderPass | null = null;
  private gtaoPass: SelectiveGTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;
  private isSoftwareGl: boolean;
  private width = 1280;
  private height = 720;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    profile: QualityProfile,
    isSoftwareGl: boolean,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.isSoftwareGl = isSoftwareGl;
    this.rebuild(profile, this.width, this.height);
  }

  rebuild(profile: QualityProfile, width: number, height: number): void {
    this.dispose();
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));

    // On Software WebGL, render directly with ACES Filmic to avoid expensive multi-pass stalls
    if (this.isSoftwareGl) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.composer = null;
      return;
    }

    // Composer handles ACES + sRGB in our single unified FinalCinemaShader
    this.renderer.toneMapping = THREE.NoToneMapping;

    const pixelRatio = this.renderer.getPixelRatio();
    const rtW = Math.max(1, Math.floor(this.width * pixelRatio));
    const rtH = Math.max(1, Math.floor(this.height * pixelRatio));

    this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: profile.msaaSamples,
    });

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Half-resolution Selective GTAO in Cinema tier only
    if (profile.useGTAO) {
      const halfW = Math.max(64, Math.floor((this.width * pixelRatio) * 0.5));
      const halfH = Math.max(64, Math.floor((this.height * pixelRatio) * 0.5));
      this.gtaoPass = new SelectiveGTAOPass(this.scene, this.camera, halfW, halfH);
      this.gtaoPass.output = GTAOPass.OUTPUT.Default;
      this.gtaoPass.updateGtaoMaterial({
        radius: 0.14,
        distanceExponent: 1.5,
        thickness: 0.35,
        scale: 1.0,
        samples: 12,
        distanceFallOff: 0.85,
      });
      this.gtaoPass.updatePdMaterial({
        lumaPhi: 8,
        depthPhi: 2,
        normalPhi: 3,
        radius: 3,
        radiusExponent: 1,
        rings: 2,
        samples: 8,
      });
      this.composer.addPass(this.gtaoPass);
    }

    // Contained UnrealBloomPass (threshold ~0.90 so only nectar glints, sky sun, and highlights bloom)
    if (profile.useBloom) {
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(this.width * 0.5)), Math.max(1, Math.floor(this.height * 0.5))),
        0.32,
        0.42,
        0.9,
      );
      this.composer.addPass(this.bloomPass);
    }

    // Single final pass: ACES + sRGB + grading + vignette + grain + Cinema-only CA
    this.finalPass = new ShaderPass(FinalCinemaShader);
    this.finalPass.uniforms.uChromatic.value = profile.useChromaticAberration ? 0.0022 : 0.0;
    this.finalPass.renderToScreen = true;
    this.composer.addPass(this.finalPass);
  }

  setSize(width: number, height: number): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    const pixelRatio = this.renderer.getPixelRatio();
    if (!this.composer) return;

    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.width, this.height);

    if (this.gtaoPass) {
      const halfW = Math.max(64, Math.floor(this.width * pixelRatio * 0.5));
      const halfH = Math.max(64, Math.floor(this.height * pixelRatio * 0.5));
      this.gtaoPass.setSize(halfW, halfH);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(this.width * 0.5)),
        Math.max(1, Math.floor(this.height * 0.5)),
      );
    }
  }

  applyGrading(grading: GradingParams, elapsedTime: number, reducedMotion: boolean): void {
    if (this.finalPass) {
      const u = this.finalPass.uniforms;
      u.uExposure.value = grading.exposure;
      u.uLift.value.set(grading.lift[0], grading.lift[1], grading.lift[2]);
      u.uGain.value.set(grading.gain[0], grading.gain[1], grading.gain[2]);
      u.uSaturation.value = grading.saturation;
      u.uContrast.value = grading.contrast;
      u.uVignette.value = grading.vignette;
      u.uGrain.value = reducedMotion ? 0.0 : grading.grain;
      u.uTime.value = elapsedTime;
    } else {
      this.renderer.toneMappingExposure = grading.exposure;
    }
  }

  render(): void {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    if (this.gtaoPass) {
      this.gtaoPass.dispose();
      this.gtaoPass = null;
    }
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
    this.renderPass = null;
  }
}

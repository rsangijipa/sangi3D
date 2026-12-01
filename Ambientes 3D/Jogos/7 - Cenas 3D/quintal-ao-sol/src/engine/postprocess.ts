import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import type { QualityLevel } from '../types';
import { QUALITY_PROFILES } from './quality';

/**
 * Custom GTAOPass subclass that excludes objects tagged `userData.noAO = true`
 * (sky dome, particles, sunbeams, contact shadow decals) during AO depth/normal rendering.
 */
class SelectiveGTAOPass extends GTAOPass {
  private hiddenForAO: THREE.Object3D[] = [];

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean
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
 * Single unified final post-processing shader pass:
 * ACES Filmic tone mapping + linear-to-sRGB + cozy color grading (lift, gain, saturation, contrast,
 * sensory brightness multiplier) + soft vignette + subtle film grain + Cinema-only chromatic aberration.
 * Replaces OutputPass + separate grading pass with ONE fullscreen pass!
 */
const FinalCozyGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uBrightness: { value: 1.0 },
    uLift: { value: new THREE.Vector3(0.008, 0.005, 0.0) },
    uGain: { value: new THREE.Vector3(1.02, 1.0, 0.96) },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.03 },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.014 },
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
    uniform float uBrightness;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uTime;
    varying vec2 vUv;

    vec3 acesToneMap(vec3 x) {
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

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      vec3 col;
      if (uChromatic > 0.00001) {
        vec2 offset = centered * uChromatic * r2;
        col.r = texture2D(tDiffuse, vUv - offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES Filmic tone mapping
      col *= uExposure * uBrightness;
      col = acesToneMap(col);

      // Cozy lift / gain / contrast / saturation grading
      col = col * uGain + uLift;
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Subtle warm vignette
      float vig = 1.0 - r2 * uVignette * 1.45;
      col *= clamp(vig, 0.68, 1.0);

      // Linear -> sRGB
      col = linearToSrgb(clamp(col, 0.0, 1.0));

      // Ultra-subtle organic film grain
      if (uGrain > 0.0001) {
        float g = (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
        col += g;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export interface GradeParams {
  exposure: number;
  lift: THREE.Vector3;
  gain: THREE.Vector3;
  saturation: number;
  contrast: number;
}

export class PostProcessPipeline {
  private composer: EffectComposer | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private gtaoPass: SelectiveGTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private currentQuality: QualityLevel = 'equilibrada';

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
    this.isSoftwareGl = isSoftwareGl;
    this.rebuild(quality, window.innerWidth, window.innerHeight);
  }

  rebuild(quality: QualityLevel, width: number, height: number) {
    this.dispose();
    this.currentQuality = quality;

    // On software WebGL, bypass multi-pass EffectComposer completely and render directly
    if (this.isSoftwareGl) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      return;
    }

    // Tone mapping happens inside our single FinalCozyGradeShader pass
    this.renderer.toneMapping = THREE.NoToneMapping;

    const profile = QUALITY_PROFILES[quality];
    const pr = this.renderer.getPixelRatio();
    const rtW = Math.max(2, Math.floor(width * pr));
    const rtH = Math.max(2, Math.floor(height * pr));

    this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: profile.msaaSamples,
    });

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // Half-resolution GTAO only in Cinema quality
    if (profile.enableGTAO) {
      const halfW = Math.max(2, Math.floor(width * 0.5));
      const halfH = Math.max(2, Math.floor(height * 0.5));
      this.gtaoPass = new SelectiveGTAOPass(this.scene, this.camera, halfW, halfH);
      this.gtaoPass.output = GTAOPass.OUTPUT.Default;
      this.gtaoPass.updateGtaoMaterial({
        radius: 0.42,
        distanceExponent: 1.4,
        thickness: 0.9,
        scale: 0.85,
        samples: 12,
      });
      this.composer.addPass(this.gtaoPass);
    }

    // Restrained UnrealBloomPass (threshold ~0.90)
    if (profile.enableBloom) {
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
        0.24,
        0.55,
        0.91
      );
      this.composer.addPass(this.bloomPass);
    }

    // Unified final ACES + sRGB + grading + vignette + grain + Cinema chromatic aberration
    this.finalPass = new ShaderPass(FinalCozyGradeShader);
    this.finalPass.uniforms.uChromatic.value = profile.enableChromaticAberration ? 0.0032 : 0.0;
    this.composer.addPass(this.finalPass);
  }

  resize(width: number, height: number) {
    if (!this.composer) return;
    const pr = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);
    if (this.gtaoPass) {
      this.gtaoPass.setSize(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5)));
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(2, Math.floor(width * 0.5)),
        Math.max(2, Math.floor(height * 0.5))
      );
    }
  }

  updateGrading(params: GradeParams, brightness: number, elapsed: number, reducedMotion: boolean) {
    if (this.isSoftwareGl || !this.finalPass) {
      this.renderer.toneMappingExposure = params.exposure * brightness;
      return;
    }
    const u = this.finalPass.uniforms;
    u.uExposure.value = params.exposure;
    u.uBrightness.value = brightness;
    u.uLift.value.copy(params.lift);
    u.uGain.value.copy(params.gain);
    u.uSaturation.value = params.saturation;
    u.uContrast.value = params.contrast;
    u.uTime.value = reducedMotion ? 0 : elapsed;
    u.uGrain.value = reducedMotion ? 0.0 : 0.012;
  }

  render() {
    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  getQuality(): QualityLevel {
    return this.currentQuality;
  }

  dispose() {
    this.gtaoPass?.dispose();
    this.bloomPass?.dispose();
    this.finalPass?.dispose();
    this.renderTarget?.dispose();
    this.composer?.dispose();
    this.gtaoPass = null;
    this.bloomPass = null;
    this.finalPass = null;
    this.renderTarget = null;
    this.composer = null;
  }
}

/**
 * Generates a scene-derived PMREM environment reflection texture from the yard's actual
 * dynamic sky gradient + sunlit ground bounce + warm cottage wall bounce.
 */
export function buildSceneDerivedEnvironment(
  renderer: THREE.WebGLRenderer,
  topColor: THREE.Color,
  horizonColor: THREE.Color,
  groundColor: THREE.Color,
  sunColor: THREE.Color,
  sunDir: THREE.Vector3
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(18, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: topColor.clone() },
      uHor: { value: horizonColor.clone() },
      uGnd: { value: groundColor.clone() },
      uSunCol: { value: sunColor.clone() },
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHor;
      uniform vec3 uGnd;
      uniform vec3 uSunCol;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = d.y >= 0.0
          ? mix(uHor, uTop, pow(d.y, 0.55))
          : mix(uHor, uGnd, clamp(-d.y * 3.0, 0.0, 1.0));
        float sunAmt = pow(max(dot(d, uSunDir), 0.0), 18.0);
        c += uSunCol * sunAmt * 2.2;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  // Subtle warm cottage bounce panel on the back-left side
  const bounceGeo = new THREE.PlaneGeometry(8, 5);
  const bounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#f3e3ca').multiplyScalar(0.85),
    side: THREE.DoubleSide,
  });
  const bounce = new THREE.Mesh(bounceGeo, bounceMat);
  bounce.position.set(-7, 2.5, -7);
  bounce.lookAt(0, 1.5, 0);
  envScene.add(bounce);

  const rt = pmrem.fromScene(envScene, 0.04);
  domeGeo.dispose();
  domeMat.dispose();
  bounceGeo.dispose();
  bounceMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

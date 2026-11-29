import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { QualityLevel } from '../types/garden';

export interface QualityProbe {
  detected: QualityLevel;
  isSoftwareGl: boolean;
  gpuName: string;
}

export interface GradeParams {
  exposure: number;
  lift: number;
  gain: number;
  saturation: number;
  contrast: number;
  vignette: number;
}

export function detectQuality(): QualityProbe {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return { detected: 'leve', isSoftwareGl: true, gpuName: 'No WebGL' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(
      gpuName,
    );
    if (isSoftwareGl) {
      return { detected: 'leve', isSoftwareGl: true, gpuName };
    }

    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const isMidGpu = /Intel|Mali|Adreno|PowerVR|Apple A1[0-4]/i.test(gpuName);
    if (isMobile || isMidGpu) {
      return { detected: 'equilibrada', isSoftwareGl: false, gpuName };
    }

    return { detected: 'cinema', isSoftwareGl: false, gpuName };
  } catch {
    return { detected: 'equilibrada', isSoftwareGl: false, gpuName: 'Unknown' };
  }
}

/**
 * Half-resolution GTAO subclass that temporarily hides objects flagged `userData.noAO`
 * (volumetric shafts, droplets, water tanks, particles, glass) so they never cast dark AO halos.
 */
class FilteredGTAOPass extends GTAOPass {
  private hiddenBuffer: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) {
    super(scene, camera, Math.max(16, Math.floor(width * 0.5)), Math.max(16, Math.floor(height * 0.5)));
    this.output = GTAOPass.OUTPUT.Default;
    this.updateGtaoMaterial({
      radius: 0.42,
      distanceExponent: 1.5,
      thickness: 0.85,
      scale: 1.0,
      samples: 10,
      distanceFallOff: 0.85,
    });
    this.updatePdMaterial({
      lumaPhi: 8,
      depthPhi: 2,
      normalPhi: 3,
      radius: 3,
      rings: 2,
      samples: 8,
    });
  }

  public override setSize(width: number, height: number): void {
    super.setSize(Math.max(16, Math.floor(width * 0.5)), Math.max(16, Math.floor(height * 0.5)));
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ): void {
    this.hiddenBuffer.length = 0;
    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData?.noAO) {
        obj.visible = false;
        this.hiddenBuffer.push(obj);
      }
    });

    try {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (let i = 0; i < this.hiddenBuffer.length; i++) {
        this.hiddenBuffer[i].visible = true;
      }
      this.hiddenBuffer.length = 0;
    }
  }
}

/**
 * Unified single final post-processing pass:
 * ACES Filmic tone mapping + sRGB encoding + lift/gain/sat/contrast grading +
 * radial vignette + subtle film grain + Cinema-only gentle chromatic aberration.
 */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.08 },
    uLift: { value: 0.005 },
    uGain: { value: 1.02 },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.04 },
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
    uniform float uLift;
    uniform float uGain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uTime;
    varying vec2 vUv;

    vec3 ACESFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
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
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * dist * uChromatic;
        col.r = texture2D(tDiffuse, vUv + offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES Filmic tone mapping
      col = ACESFilmic(max(col, vec3(0.0)) * uExposure);

      // Grading: lift, gain, contrast, saturation
      col = max(vec3(0.0), (col + uLift) * uGain);
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Gentle radial vignette
      float vig = smoothstep(0.95, 0.28, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Convert to sRGB
      col = linearToSRGB(clamp(col, 0.0, 1.0));

      // Subtle organic film grain
      float n = (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
      col = clamp(col + vec3(n), 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostPipeline {
  render: (grade: GradeParams, elapsed: number) => void;
  resize: (width: number, height: number, adaptiveScale: number) => void;
  setQuality: (quality: QualityLevel, width: number, height: number, adaptiveScale: number) => void;
  dispose: () => void;
}

const PIXEL_BUDGET: Record<QualityLevel, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

export function computeEffectivePixelRatio(
  width: number,
  height: number,
  quality: QualityLevel,
  adaptiveScale: number,
  isSoftwareGl: boolean,
): number {
  if (isSoftwareGl) return 1.0;
  const maxDpr = quality === 'cinema' ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.5);
  const basePixels = Math.max(1, width * height);
  const budgetDpr = Math.sqrt(PIXEL_BUDGET[quality] / basePixels);
  const clamped = Math.min(maxDpr, Math.max(0.65, budgetDpr));
  return Math.max(0.55, Math.min(maxDpr, clamped * adaptiveScale));
}

export function createPostPipeline(options: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  quality: QualityLevel;
  isSoftwareGl: boolean;
  width: number;
  height: number;
}): PostPipeline {
  const { renderer, scene, camera, isSoftwareGl } = options;
  let currentQuality = options.quality;
  let composer: EffectComposer | null = null;
  let renderTarget: THREE.WebGLRenderTarget | null = null;
  let gtaoPass: FilteredGTAOPass | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let finalPass: ShaderPass | null = null;

  const disposeComposer = () => {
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
    if (renderTarget) {
      renderTarget.dispose();
      renderTarget = null;
    }
    if (composer) {
      composer.dispose();
      composer = null;
    }
  };

  const build = (quality: QualityLevel, width: number, height: number, adaptiveScale: number) => {
    disposeComposer();
    currentQuality = quality;

    const dpr = computeEffectivePixelRatio(width, height, quality, adaptiveScale, isSoftwareGl);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);

    // On software WebGL, skip multi-pass EffectComposer and render directly with ACES Filmic
    // so screenshots & headless verification match GPU tones without CPU stall.
    if (isSoftwareGl) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      return;
    }

    // Hardware GPU: renderer stays linear un-tonemapped; single FinalGradeShader applies ACES + sRGB
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const samples = quality === 'cinema' ? 4 : quality === 'equilibrada' ? 2 : 0;
    const rtWidth = Math.max(1, Math.floor(width * dpr));
    const rtHeight = Math.max(1, Math.floor(height * dpr));

    renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples,
    });

    composer = new EffectComposer(renderer, renderTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    if (quality === 'cinema') {
      gtaoPass = new FilteredGTAOPass(scene, camera, rtWidth, rtHeight);
      composer.addPass(gtaoPass);
    }

    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(rtWidth * 0.5)), Math.max(1, Math.floor(rtHeight * 0.5))),
      quality === 'leve' ? 0.18 : 0.3,
      0.42,
      0.91,
    );
    composer.addPass(bloomPass);

    finalPass = new ShaderPass(FinalGradeShader);
    finalPass.uniforms.uChromatic.value = quality === 'cinema' ? 0.0022 : 0.0;
    finalPass.uniforms.uGrain.value = quality === 'leve' ? 0.008 : 0.015;
    composer.addPass(finalPass);
  };

  build(options.quality, options.width, options.height, 1.0);

  return {
    render: (grade: GradeParams, elapsed: number) => {
      if (isSoftwareGl || !composer || !finalPass) {
        renderer.toneMappingExposure = grade.exposure;
        renderer.render(scene, camera);
        return;
      }
      finalPass.uniforms.uExposure.value = grade.exposure;
      finalPass.uniforms.uLift.value = grade.lift;
      finalPass.uniforms.uGain.value = grade.gain;
      finalPass.uniforms.uSaturation.value = grade.saturation;
      finalPass.uniforms.uContrast.value = grade.contrast;
      finalPass.uniforms.uVignette.value = grade.vignette;
      finalPass.uniforms.uTime.value = elapsed;
      composer.render();
    },
    resize: (width: number, height: number, adaptiveScale: number) => {
      const dpr = computeEffectivePixelRatio(width, height, currentQuality, adaptiveScale, isSoftwareGl);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      if (composer) {
        composer.setPixelRatio(dpr);
        composer.setSize(width, height);
        const rtW = Math.max(1, Math.floor(width * dpr));
        const rtH = Math.max(1, Math.floor(height * dpr));
        if (gtaoPass) gtaoPass.setSize(rtW, rtH);
        if (bloomPass) bloomPass.resolution.set(Math.floor(rtW * 0.5), Math.floor(rtH * 0.5));
      }
    },
    setQuality: (quality: QualityLevel, width: number, height: number, adaptiveScale: number) => {
      build(quality, width, height, adaptiveScale);
    },
    dispose: () => {
      disposeComposer();
    },
  };
}

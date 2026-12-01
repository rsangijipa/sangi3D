import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { QualityTier } from './types';

export interface QualityProbeResult {
  detected: QualityTier;
  isSoftwareGl: boolean;
  gpuName: string;
}

export function detectQuality(): QualityProbeResult {
  let gpuName = 'Unknown GPU';
  let isSoftwareGl = false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return { detected: 'leve', isSoftwareGl: true, gpuName: 'No WebGL' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpuName = String(gl.getParameter(param) || 'WebGL');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName)) {
      isSoftwareGl = true;
      return { detected: 'leve', isSoftwareGl: true, gpuName };
    }
  } catch {
    return { detected: 'leve', isSoftwareGl: true, gpuName: 'Probe Fallback' };
  }

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIntegratedOrMobileGpu = /Intel|Mali|Adreno|PowerVR|Apple A\d/i.test(gpuName);

  if (isMobile || isIntegratedOrMobileGpu) {
    return { detected: 'equilibrada', isSoftwareGl: false, gpuName };
  }
  return { detected: 'cinema', isSoftwareGl: false, gpuName };
}

/**
 * Half-resolution GTAO subclass that temporarily hides objects marked userData.noAO
 * (spider silk, dewdrops, volumetric dawn shafts, pollen motes) so ambient occlusion
 * only shades solid botanical geometry without creating dark halos around translucent silk.
 */
class SelectiveGTAOPass extends GTAOPass {
  private readonly hiddenBuffer: THREE.Object3D[] = [];

  public override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean
  ): void {
    this.hiddenBuffer.length = 0;
    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData?.noAO) {
        obj.visible = false;
        this.hiddenBuffer.push(obj);
      }
    });

    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);

    for (let i = 0; i < this.hiddenBuffer.length; i++) {
      this.hiddenBuffer[i].visible = true;
    }
    this.hiddenBuffer.length = 0;
  }
}

/**
 * Single unified final post-processing pass:
 * ACES Filmic tone mapping + linear->sRGB + subtle editorial dawn grading
 * (lift/gain/saturation/contrast) + vignette + subtle film grain + optional Cinema CA.
 */
const FinalGradingShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1.08 },
    uLift: { value: new THREE.Vector3(-0.008, -0.004, 0.004) },
    uGain: { value: new THREE.Vector3(1.04, 1.01, 0.96) },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.05 },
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
      float r2 = dot(centered, centered);

      vec3 hdr;
      if (uChromatic > 0.00001) {
        vec2 offset = centered * (uChromatic * (0.4 + r2 * 1.6));
        hdr.r = texture2D(tDiffuse, vUv + offset).r;
        hdr.g = texture2D(tDiffuse, vUv).g;
        hdr.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        hdr = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES Filmic tone mapping
      vec3 col = acesFilm(max(hdr, vec3(0.0)) * uExposure);

      // Linear -> sRGB
      col = linearToSrgb(col);

      // Subtle color grading: lift, gain, contrast, saturation
      col = col * uGain + uLift;
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Optical lens vignette
      float vig = 1.0 - smoothstep(0.18, 0.88, r2 * 1.45) * uVignette;
      col *= vig;

      // Ultra-fine editorial film grain
      if (uGrain > 0.001) {
        float g = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * uGrain;
        col += g;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

const PIXEL_BUDGETS: Record<QualityTier, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

export interface GradingParams {
  exposure: number;
  lift: THREE.Vector3;
  gain: THREE.Vector3;
  saturation: number;
  contrast: number;
}

export class RenderPipeline {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private renderPass: RenderPass | null = null;
  private gtaoPass: SelectiveGTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private finalPass: ShaderPass | null = null;

  private pmremGenerator: THREE.PMREMGenerator;
  private currentEnvRT: THREE.WebGLRenderTarget | null = null;

  private tier: QualityTier;
  private width = 1280;
  private height = 720;
  private adaptiveScale = 1.0;
  private smoothFrameMs = 16.6;
  private lastResizeApplyTime = 0;

  constructor(
    container: HTMLElement,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    initialTier: QualityTier,
    isSoftwareGl: boolean
  ) {
    this.scene = scene;
    this.camera = camera;
    this.tier = initialTier;
    this.isSoftwareGl = isSoftwareGl;

    // Renderer without native antialias (MSAA lives on the HalfFloat composer target on GPU)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = isSoftwareGl
      ? THREE.ACESFilmicToneMapping
      : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // PCFShadowMap with shadow.radius (Three.js r187) + on-demand shadow updates
    this.renderer.shadowMap.enabled = !isSoftwareGl && initialTier !== 'leve';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileCubemapShader();

    this.width = Math.max(1, container.clientWidth);
    this.height = Math.max(1, container.clientHeight);

    if (!isSoftwareGl) {
      this.rebuildComposer();
    }
    this.applyResolution();
  }

  /**
   * Generates a procedural PMREM environment from a bespoke dawn sky + canopy reflection mini-scene
   * (never a generic studio box), giving dewdrops and damp bark authentic dawn reflections.
   */
  public regenerateDawnPMREM(params: {
    zenith: THREE.Color;
    horizon: THREE.Color;
    ground: THREE.Color;
    sunColor: THREE.Color;
    sunDir: THREE.Vector3;
  }): void {
    const envScene = new THREE.Scene();

    // Mini dawn sky gradient dome
    const domeGeo = new THREE.SphereGeometry(12, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: params.zenith.clone() },
        uHorizon: { value: params.horizon.clone() },
        uGround: { value: params.ground.clone() },
        uSunColor: { value: params.sunColor.clone() },
        uSunDir: { value: params.sunDir.clone().normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = d.y >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(d.y, 0.0, 1.0), 0.6))
            : mix(uHorizon * 0.55, uGround, pow(clamp(-d.y, 0.0, 1.0), 0.45));
          float s = max(0.0, dot(d, uSunDir));
          c += uSunColor * (pow(s, 14.0) * 1.4 + smoothstep(0.97, 0.996, s) * 4.5);
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    // Warm sunlit foliage bounce panels on flanks for realistic organic specular reflections in dewdrops
    const bounceGeo = new THREE.PlaneGeometry(7, 5);
    const bounceMatLeft = new THREE.MeshBasicMaterial({
      color: params.ground.clone().lerp(params.horizon, 0.35),
      side: THREE.DoubleSide,
    });
    const leftPanel = new THREE.Mesh(bounceGeo, bounceMatLeft);
    leftPanel.position.set(-6, -1.5, 0);
    leftPanel.lookAt(0, 0, 0);
    envScene.add(leftPanel);

    const rightPanel = new THREE.Mesh(bounceGeo, bounceMatLeft);
    rightPanel.position.set(6, -1.0, 1);
    rightPanel.lookAt(0, 0, 0);
    envScene.add(rightPanel);

    const nextRT = this.pmremGenerator.fromScene(envScene, 0.04);
    this.scene.environment = nextRT.texture;

    if (this.currentEnvRT) {
      this.currentEnvRT.dispose();
    }
    this.currentEnvRT = nextRT;

    domeGeo.dispose();
    domeMat.dispose();
    bounceGeo.dispose();
    bounceMatLeft.dispose();
  }

  private rebuildComposer(): void {
    this.disposeComposer();

    const samples = this.tier === 'cinema' ? 4 : this.tier === 'equilibrada' ? 2 : 0;
    const rt = new THREE.WebGLRenderTarget(
      Math.max(2, this.width),
      Math.max(2, this.height),
      {
        type: THREE.HalfFloatType,
        samples,
      }
    );
    this.renderTarget = rt;

    const composer = new EffectComposer(this.renderer, rt);
    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);
    this.renderPass = renderPass;

    // Half-resolution GTAO only in Cinema mode, skipping silk & atmospheric effects
    if (this.tier === 'cinema') {
      const halfW = Math.max(2, Math.floor(this.width * 0.5));
      const halfH = Math.max(2, Math.floor(this.height * 0.5));
      const gtao = new SelectiveGTAOPass(this.scene, this.camera, halfW, halfH);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.updateGtaoMaterial({
        radius: 0.28,
        distanceExponent: 1.5,
        thickness: 0.85,
        samples: 10,
      });
      gtao.blendIntensity = 0.62;
      composer.addPass(gtao);
      this.gtaoPass = gtao;
    }

    // Restrained UnrealBloomPass (threshold ~0.90) in Cinema & Equilibrada
    if (this.tier !== 'leve') {
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(2, Math.floor(this.width * 0.5)),
          Math.max(2, Math.floor(this.height * 0.5))
        ),
        this.tier === 'cinema' ? 0.28 : 0.22,
        0.44,
        0.9
      );
      composer.addPass(bloom);
      this.bloomPass = bloom;
    }

    // Single final pass: ACES + sRGB + Grading + Vignette + Film Grain + Cinema-only CA
    const finalPass = new ShaderPass(FinalGradingShader);
    finalPass.uniforms.uChromatic.value = this.tier === 'cinema' ? 0.0014 : 0.0;
    finalPass.uniforms.uGrain.value = this.tier === 'leve' ? 0.008 : 0.016;
    composer.addPass(finalPass);
    this.finalPass = finalPass;

    this.composer = composer;
  }

  public setQuality(tier: QualityTier): void {
    if (this.tier === tier) return;
    this.tier = tier;
    this.adaptiveScale = 1.0;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && tier !== 'leve';
    if (!this.isSoftwareGl) {
      this.rebuildComposer();
    }
    this.applyResolution();
    this.refreshShadows();
  }

  public setGrading(params: GradingParams): void {
    this.renderer.toneMappingExposure = params.exposure;
    if (this.finalPass) {
      this.finalPass.uniforms.uExposure.value = params.exposure;
      this.finalPass.uniforms.uLift.value.copy(params.lift);
      this.finalPass.uniforms.uGain.value.copy(params.gain);
      this.finalPass.uniforms.uSaturation.value = params.saturation;
      this.finalPass.uniforms.uContrast.value = params.contrast;
    }
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.applyResolution();
  }

  private applyResolution(): void {
    const dprCap = this.isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 2);
    const budget = PIXEL_BUDGETS[this.tier];
    const cssPixels = Math.max(1, this.width * this.height);
    const budgetDpr = Math.sqrt(budget / cssPixels);
    const targetDpr = Math.max(0.6, Math.min(dprCap, budgetDpr)) * this.adaptiveScale;

    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(this.width, this.height, false);

    if (this.composer) {
      this.composer.setPixelRatio(targetDpr);
      this.composer.setSize(this.width, this.height);
      if (this.gtaoPass) {
        const halfW = Math.max(2, Math.floor(this.width * targetDpr * 0.5));
        const halfH = Math.max(2, Math.floor(this.height * targetDpr * 0.5));
        this.gtaoPass.setSize(halfW, halfH);
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(
          Math.max(2, Math.floor(this.width * 0.5)),
          Math.max(2, Math.floor(this.height * 0.5))
        );
      }
    }
  }

  public refreshShadows(): void {
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /**
   * Dynamic resolution governor: reduces scale by 10% when smoothed frame time > 24ms,
   * and climbs slowly back toward 1.0 when below 17ms.
   */
  public recordFrameDuration(frameMs: number, nowMs: number): void {
    if (this.isSoftwareGl) return;
    this.smoothFrameMs = this.smoothFrameMs * 0.9 + frameMs * 0.1;

    if (nowMs - this.lastResizeApplyTime < 1400) return;

    if (this.smoothFrameMs > 24.5 && this.adaptiveScale > 0.6) {
      this.adaptiveScale = Math.max(0.6, this.adaptiveScale * 0.9);
      this.lastResizeApplyTime = nowMs;
      this.applyResolution();
    } else if (this.smoothFrameMs < 17.0 && this.adaptiveScale < 0.995) {
      this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.04);
      this.lastResizeApplyTime = nowMs;
      this.applyResolution();
    }
  }

  public render(elapsedTime: number): void {
    if (this.finalPass) {
      this.finalPass.uniforms.uTime.value = elapsedTime;
    }

    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  private disposeComposer(): void {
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

  public dispose(): void {
    this.disposeComposer();
    if (this.currentEnvRT) {
      this.currentEnvRT.dispose();
      this.currentEnvRT = null;
    }
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { QualityTier } from './types';

export interface QualityProbe {
  detected: QualityTier;
  isSoftwareGl: boolean;
  gpuName: string;
}

export function detectQuality(): QualityProbe {
  let gpuName = 'Unknown GPU';
  let isSoftwareGl = false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { detected: 'leve', isSoftwareGl: true, gpuName: 'No WebGL2' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpuName = String(gl.getParameter(param) || 'WebGL2');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
  } catch {
    return { detected: 'leve', isSoftwareGl: true, gpuName: 'Fallback' };
  }

  if (isSoftwareGl) {
    return { detected: 'leve', isSoftwareGl: true, gpuName };
  }

  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIntegratedOrMobileGpu = /Intel|Mali|Adreno|Apple GPU|PowerVR/i.test(gpuName);

  if (isMobile || isIntegratedOrMobileGpu) {
    return { detected: 'equilibrada', isSoftwareGl: false, gpuName };
  }

  return { detected: 'cinema', isSoftwareGl: false, gpuName };
}

/**
 * Half-resolution GTAOPass subclass that temporarily hides objects marked
 * with `userData.noAO` (volumetric beams, dust motes, glass, contact shadows)
 * so ambient occlusion never creates artifacts around atmospheric effects.
 */
class SelectiveGTAOPass extends GTAOPass {
  private hiddenObjects: THREE.Object3D[] = [];

  public override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ): void {
    this.hiddenObjects.length = 0;
    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData?.noAO) {
        obj.visible = false;
        this.hiddenObjects.push(obj);
      }
    });

    try {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (const obj of this.hiddenObjects) {
        obj.visible = true;
      }
      this.hiddenObjects.length = 0;
    }
  }
}

/**
 * Unified Final Post-Processing Pass:
 * ACES Filmic Tone Mapping + Linear-to-sRGB + Lift/Gain/Saturation/Contrast
 * + Subtle Vignette + Subtle Film Grain + Cinema-only Chromatic Aberration.
 * Replaces OutputPass + separate grading passes with a single fullscreen pass.
 */
const FinalCozyGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.0 },
    uLift: { value: new THREE.Vector3(0.005, 0.003, 0.002) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uSaturation: { value: 1.03 },
    uContrast: { value: 1.02 },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.014 },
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

    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSrgb(vec3 c) {
      vec3 lower = c * 12.92;
      vec3 higher = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lower, higher, step(vec3(0.0031308), c));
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
      if (uChromatic > 0.0001) {
        vec2 offset = centered * uChromatic * r2;
        hdr.r = texture2D(tDiffuse, vUv - offset).r;
        hdr.g = texture2D(tDiffuse, vUv).g;
        hdr.b = texture2D(tDiffuse, vUv + offset).b;
      } else {
        hdr = texture2D(tDiffuse, vUv).rgb;
      }

      // Exposure + ACES tone map
      vec3 col = acesFilmic(hdr * uExposure);

      // Grading: lift, gain, contrast, saturation
      col = max(col * uGain + uLift, vec3(0.0));
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Gentle framing vignette
      float vig = 1.0 - r2 * uVignette * 1.8;
      col *= clamp(vig, 0.55, 1.0);

      // Linear -> sRGB
      col = linearToSrgb(clamp(col, 0.0, 1.0));

      // Subtle organic film grain
      if (uGrain > 0.0001) {
        float g = hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5;
        col = clamp(col + g * uGrain, 0.0, 1.0);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Generates a custom room-matched PMREM environment texture (cozy room enclosure
 * with emissive window + warm ceiling/lamp bounce) rather than a generic studio box.
 */
export function buildCozyRoomEnvironment(
  renderer: THREE.WebGLRenderer,
  windowHex: string,
  windowIntensity: number,
  warmInteriorHex: string,
  interiorIntensity: number,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#1d1714');

  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  // Room shell box inside environment
  const shellGeom = new THREE.BoxGeometry(6.4, 3.4, 5.6);
  const shellMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#3a3029').lerp(new THREE.Color(warmInteriorHex), 0.28),
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(shellGeom, shellMat));
  geoms.push(shellGeom);
  mats.push(shellMat);

  // Warm oak floor bounce
  const floorGeom = new THREE.PlaneGeometry(6.3, 5.5);
  floorGeom.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#4a3423'),
  });
  const floorM = new THREE.Mesh(floorGeom, floorMat);
  floorM.position.y = -1.65;
  envScene.add(floorM);
  geoms.push(floorGeom);
  mats.push(floorMat);

  // Emissive window panel on left wall (-X)
  const winGeom = new THREE.PlaneGeometry(2.5, 2.0);
  const winMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(windowHex).multiplyScalar(Math.max(0.6, windowIntensity * 1.4)),
  });
  const winM = new THREE.Mesh(winGeom, winMat);
  winM.position.set(-3.12, 0.15, -0.35);
  winM.rotation.y = Math.PI / 2;
  envScene.add(winM);
  geoms.push(winGeom);
  mats.push(winMat);

  // Warm pendant & corner lamp glow spheres for authentic metallic highlights
  const lampGeom = new THREE.SphereGeometry(0.45, 16, 12);
  const lampMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(warmInteriorHex).multiplyScalar(
      0.8 + interiorIntensity * 2.2,
    ),
  });
  const p1 = new THREE.Mesh(lampGeom, lampMat);
  p1.position.set(0, 0.9, -0.1);
  envScene.add(p1);

  const p2 = new THREE.Mesh(lampGeom, lampMat);
  p2.position.set(2.0, 0.1, -1.5);
  p2.scale.setScalar(0.75);
  envScene.add(p2);

  geoms.push(lampGeom);
  mats.push(lampMat);

  const rt = pmrem.fromScene(envScene, 0.045);

  for (const g of geoms) g.dispose();
  for (const m of mats) m.dispose();
  pmrem.dispose();

  return rt.texture;
}

const PIXEL_BUDGET: Record<QualityTier, number> = {
  cinema: 3_600_000,
  equilibrada: 1_150_000,
  leve: 550_000,
};

export class CozyRenderPipeline {
  public renderer: THREE.WebGLRenderer;
  public composer: EffectComposer | null = null;
  public finalPass: ShaderPass | null = null;
  public bloomPass: UnrealBloomPass | null = null;
  public gtaoPass: SelectiveGTAOPass | null = null;

  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private isSoftwareGl: boolean;
  private quality: QualityTier;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private width = 1280;
  private height = 720;
  private adaptiveScale = 1.0;
  private avgFrameMs = 16.0;
  private lastAdaptTime = 0;

  constructor(
    container: HTMLElement,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    quality: QualityTier,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.isSoftwareGl = isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // MSAA handled via HalfFloat EffectComposer target on GPU
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap removed in r18x
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.width = Math.max(container.clientWidth, 320);
    this.height = Math.max(container.clientHeight, 240);

    this.rebuildPipeline(quality);
  }

  public getEffectivePixelRatio(): number {
    if (this.isSoftwareGl) return 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const budget = PIXEL_BUDGET[this.quality];
    const maxDprForBudget = Math.sqrt(budget / Math.max(1, this.width * this.height));
    const capped = Math.min(dpr, maxDprForBudget);
    return Math.max(0.6, Math.min(2.0, capped * this.adaptiveScale));
  }

  public rebuildPipeline(quality: QualityTier): void {
    this.quality = quality;
    this.adaptiveScale = 1.0;

    // Dispose previous composer & target cleanly
    this.disposeComposer();

    if (this.isSoftwareGl) {
      // Direct single-pass rendering on software WebGL so headless/VDI never stalls
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.04;
      this.renderer.shadowMap.enabled = false;
      this.applyResize();
      return;
    }

    // Tone mapping happens inside our unified FinalCozyGradeShader pass
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;

    const pr = this.getEffectivePixelRatio();
    const rtW = Math.max(1, Math.floor(this.width * pr));
    const rtH = Math.max(1, Math.floor(this.height * pr));
    const msaaSamples = quality === 'cinema' ? 4 : quality === 'equilibrada' ? 2 : 0;

    this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: msaaSamples,
    });

    const composer = new EffectComposer(this.renderer, this.renderTarget);
    composer.setPixelRatio(pr);
    composer.setSize(this.width, this.height);

    // 1. Scene RenderPass
    composer.addPass(new RenderPass(this.scene, this.camera));

    // 2. Half-resolution GTAO only in Cinema, skipping userData.noAO objects
    if (quality === 'cinema') {
      const gtao = new SelectiveGTAOPass(
        this.scene,
        this.camera,
        Math.max(1, Math.floor(rtW * 0.5)),
        Math.max(1, Math.floor(rtH * 0.5)),
      );
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.updateGtaoMaterial({
        radius: 0.42,
        distanceExponent: 1.4,
        thickness: 1.0,
        scale: 1.05,
        samples: 10,
      });
      gtao.updatePdMaterial({
        lumaPhi: 8,
        depthPhi: 2,
        normalPhi: 3,
        radius: 3,
        rings: 2,
        samples: 8,
      });
      composer.addPass(gtao);
      this.gtaoPass = gtao;
    }

    // 3. Restrained UnrealBloomPass (threshold ~0.90 so only glowing bulbs/shades bloom)
    const bloomRes = new THREE.Vector2(
      Math.max(1, Math.floor(rtW * 0.5)),
      Math.max(1, Math.floor(rtH * 0.5)),
    );
    const bloom = new UnrealBloomPass(
      bloomRes,
      quality === 'leve' ? 0.24 : 0.34,
      0.52,
      0.9,
    );
    composer.addPass(bloom);
    this.bloomPass = bloom;

    // 4. Single Unified Final Pass (ACES + sRGB + Grading + Vignette + Grain + Cinema CA)
    const finalPass = new ShaderPass(FinalCozyGradeShader);
    finalPass.uniforms.uChromatic.value = quality === 'cinema' ? 0.0022 : 0.0;
    finalPass.uniforms.uGrain.value = quality === 'leve' ? 0.0 : 0.013;
    composer.addPass(finalPass);
    this.finalPass = finalPass;

    this.composer = composer;
    this.applyResize();
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(width, 200);
    this.height = Math.max(height, 200);
    this.applyResize();
  }

  private applyResize(): void {
    const pr = this.getEffectivePixelRatio();
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.width, this.height, false);

    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(this.width, this.height);
      const rtW = Math.max(1, Math.floor(this.width * pr));
      const rtH = Math.max(1, Math.floor(this.height * pr));
      if (this.gtaoPass) {
        this.gtaoPass.setSize(
          Math.max(1, Math.floor(rtW * 0.5)),
          Math.max(1, Math.floor(rtH * 0.5)),
        );
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(
          Math.max(1, Math.floor(rtW * 0.5)),
          Math.max(1, Math.floor(rtH * 0.5)),
        );
      }
    }
  }

  public updateGrading(params: {
    exposure: number;
    lift: THREE.Vector3;
    gain: THREE.Vector3;
    saturation: number;
    contrast: number;
    time: number;
    reduceMotion: boolean;
  }): void {
    if (this.isSoftwareGl) {
      this.renderer.toneMappingExposure = params.exposure;
      return;
    }
    if (!this.finalPass) return;
    const u = this.finalPass.uniforms;
    u.uExposure.value = params.exposure;
    u.uLift.value.copy(params.lift);
    u.uGain.value.copy(params.gain);
    u.uSaturation.value = params.saturation;
    u.uContrast.value = params.contrast;
    u.uTime.value = params.reduceMotion ? 0 : params.time;
  }

  public refreshShadows(): void {
    if (!this.isSoftwareGl && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public renderFrame(frameMs: number, nowMs: number): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();

      // Adaptive dynamic resolution: drop 10% above 24ms, recover slowly below 17ms
      this.avgFrameMs = this.avgFrameMs * 0.9 + Math.min(frameMs, 80) * 0.1;
      if (nowMs - this.lastAdaptTime > 1200) {
        if (this.avgFrameMs > 24 && this.adaptiveScale > 0.65) {
          this.adaptiveScale = Math.max(0.65, this.adaptiveScale * 0.9);
          this.lastAdaptTime = nowMs;
          this.applyResize();
        } else if (this.avgFrameMs < 17 && this.adaptiveScale < 1.0) {
          this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.04);
          this.lastAdaptTime = nowMs;
          this.applyResize();
        }
      }
    } else {
      this.renderer.render(this.scene, this.camera);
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
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
  }

  public dispose(): void {
    this.disposeComposer();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { QualityProfile } from './quality';
import { createEnvironmentTexture } from './textures';

interface CameraMove {
  fromPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPosition: THREE.Vector3;
  toTarget: THREE.Vector3;
  elapsed: number;
  duration: number;
}

/**
 * Palco: renderizador, iluminação de bancada, câmera orbital e (no desktop)
 * um único passo de bloom para o brilho da mucilagem.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly keyLight: THREE.DirectionalLight;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private move: CameraMove | null = null;
  private width = 1;
  private height = 1;

  constructor(private container: HTMLElement, private profile: QualityProfile) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: profile.name === 'desktop',
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: new URLSearchParams(window.location.search).has('qa'),
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, profile.dprCap));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = profile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x070908);
    this.scene.fog = new THREE.FogExp2(0x070a08, 0.42);

    const environment = createEnvironmentTexture();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(environment).texture;
    environment.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.01, 60);
    this.camera.position.set(0.08, 1.02, 1.22);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(0, 0.02, 0);
    this.controls.minDistance = 0.14;
    this.controls.maxDistance = 3.1;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minPolarAngle = 0.08;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.8;
    this.controls.enablePan = false;

    // --- iluminação de bancada ------------------------------------------
    const hemi = new THREE.HemisphereLight(0x55685a, 0x090b09, 0.5);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.keyLight.position.set(0.95, 1.55, 0.72);
    this.keyLight.castShadow = profile.shadows;
    this.keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    this.keyLight.shadow.camera.left = -1.5;
    this.keyLight.shadow.camera.right = 1.5;
    this.keyLight.shadow.camera.top = 1.15;
    this.keyLight.shadow.camera.bottom = -1.15;
    this.keyLight.shadow.camera.near = 0.4;
    this.keyLight.shadow.camera.far = 4.2;
    this.keyLight.shadow.bias = -0.0009;
    this.keyLight.shadow.normalBias = 0.008;
    this.keyLight.shadow.radius = 3;
    this.scene.add(this.keyLight);

    const rim = new THREE.DirectionalLight(0x86b0d6, 0.75);
    rim.position.set(-1.25, 0.62, -1.4);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xc9dcc6, 0.32);
    fill.position.set(-0.4, 1.1, -0.9);
    this.scene.add(fill);

    // --- pós-processamento ------------------------------------------------
    if (profile.bloom) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(container.clientWidth, container.clientHeight),
        0.46,
        0.62,
        0.68,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    this.resize();
  }

  resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.profile.dprCap));
    this.renderer.setSize(width, height, false);
    this.composer?.setSize(width, height);
    this.bloomPass?.setSize(width, height);
  }

  /** Move a câmera para um novo enquadramento (vista macro / vista de placa). */
  moveCamera(position: THREE.Vector3, target: THREE.Vector3, duration = 1.1): void {
    this.move = {
      fromPosition: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPosition: position.clone(),
      toTarget: target.clone(),
      elapsed: 0,
      duration,
    };
    this.controls.enabled = false;
  }

  update(dt: number): void {
    if (this.move) {
      this.move.elapsed += dt;
      const t = Math.min(1, this.move.elapsed / this.move.duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(this.move.fromPosition, this.move.toPosition, eased);
      this.controls.target.lerpVectors(this.move.fromTarget, this.move.toTarget, eased);
      if (t >= 1) {
        this.move = null;
        this.controls.enabled = true;
      }
    }
    this.controls.update();
  }

  render(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  get viewport(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  dispose(): void {
    this.controls.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}

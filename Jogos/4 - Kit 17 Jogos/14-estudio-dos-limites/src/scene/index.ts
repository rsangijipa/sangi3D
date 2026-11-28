import * as THREE from 'three';
import {
  createStudioRenderer,
  createWoodNodeMaterial,
  type QualityLevel,
  type StudioRendererHandle,
} from '../../../shared/webgpu-tsl';
import { addMesh, createRoundedBox, disposeObject3D } from '../../../shared/geometry';
import type { EstudioLimitesState } from '../game/state';

export class EstudioLimitesScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private chairA: THREE.Group;
  private chairB: THREE.Group;
  private leftCurtain: THREE.Mesh;
  private rightCurtain: THREE.Mesh;
  private stageLight: THREE.PointLight;
  private zoneRing: THREE.Mesh;
  private currentCurtain = 0;
  private currentDist = 3;
  private lateralFactor = 0;
  private animId = 0;
  private lastFrame = performance.now();
  private disposed = false;
  private targetState: EstudioLimitesState | null = null;
  private onResizeBound: () => void;

  private constructor(container: HTMLElement, studio: StudioRendererHandle) {
    this.container = container;
    this.studio = studio;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5a4233);
    this.camera = new THREE.PerspectiveCamera(37, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 42);

    this.scene.add(new THREE.HemisphereLight(0xfbe8cf, 0x3b2c20, 0.88));
    this.stageLight = new THREE.PointLight(0xffdfb8, 22, 16);
    this.stageLight.position.set(0, 3.8, 2.2);
    this.stageLight.castShadow = true;
    this.scene.add(this.stageLight);

    const oak = createWoodNodeMaterial(0xcf965a, 0x9c6b3b, 0.58);
    const walnut = createWoodNodeMaterial(0x7e4c30, 0x54311d, 0.68);
    const linen = new THREE.MeshPhysicalMaterial({ color: 0xfbe0ae, roughness: 0.9, sheen: 0.7 });
    const velvet = new THREE.MeshPhysicalMaterial({ color: 0x7f303a, roughness: 0.85, sheen: 0.9 });
    const wall = new THREE.MeshStandardMaterial({ color: 0xa68465, roughness: 0.92 });

    // Room & stage platform
    addMesh(this.scene, new THREE.PlaneGeometry(18, 14), oak, 0, 0, 0, false, true).rotation.x = -Math.PI / 2;
    addMesh(this.scene, new THREE.BoxGeometry(16, 6, 0.3), wall, 0, 3, -2.5, false, true);
    addMesh(this.scene, createRoundedBox(6.1, 0.3, 2.4, 0.04), oak, 0, 0.15, -0.2);
    addMesh(this.scene, createRoundedBox(6.2, 3.74, 0.18, 0.03), walnut, 0, 1.86, -1.59);

    // Spatial consent zone ring
    this.zoneRing = addMesh(
      this.scene,
      new THREE.RingGeometry(0.75, 0.82, 48),
      new THREE.MeshBasicMaterial({ color: 0xd8ae66, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
      0, 0.315, 0.36, false, false
    );
    this.zoneRing.rotation.x = -Math.PI / 2;

    // Two stage chairs
    this.chairA = this.buildChair(-0.9, oak, linen, walnut);
    this.chairB = this.buildChair(0.9, oak, linen, walnut);

    // Stage curtains
    this.leftCurtain = addMesh(this.scene, createRoundedBox(3.1, 3.4, 0.16, 0.04), velvet, -2.9, 2.0, 0.65);
    this.rightCurtain = addMesh(this.scene, createRoundedBox(3.1, 3.4, 0.16, 0.04), velvet, 2.9, 2.0, 0.65);

    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(container: HTMLElement): Promise<EstudioLimitesScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.06 });
    return new EstudioLimitesScene(container, studio);
  }

  private buildChair(x: number, oak: THREE.Material, linen: THREE.Material, walnut: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0.33, 0.36);
    this.scene.add(g);
    addMesh(g, createRoundedBox(0.76, 0.08, 0.7, 0.03), oak, 0, 0.62, 0);
    addMesh(g, createRoundedBox(0.71, 0.1, 0.64, 0.04), linen, 0, 0.69, 0.02);
    addMesh(g, createRoundedBox(0.72, 0.51, 0.1, 0.04), oak, 0, 1.13, -0.32);
    for (const sx of [-0.28, 0.28]) {
      for (const sz of [-0.26, 0.26]) {
        addMesh(g, new THREE.CylinderGeometry(0.04, 0.035, 0.62, 12), walnut, sx, 0.31, sz);
      }
    }
    return g;
  }

  public syncState(state: EstudioLimitesState): void {
    this.targetState = state;
  }

  public frameScene(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.studio.setSize(w, h);
  }

  public setQuality(q: QualityLevel): void {
    this.studio.setQuality(q);
  }

  private animate = (now = performance.now()): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
    const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;
    const s = this.targetState;
    if (s && !s.paused) {
      const targetCurtain = s.curtain ? 1 : 0;
      this.currentCurtain = THREE.MathUtils.damp(this.currentCurtain, targetCurtain, 7, dt);
      const openX = THREE.MathUtils.lerp(2.9, 1.5, this.currentCurtain);
      this.leftCurtain.position.x = -openX;
      this.rightCurtain.position.x = openX;

      const stepExtra = s.gesture === 'step' ? 0.35 : 0;
      this.currentDist = THREE.MathUtils.damp(this.currentDist, s.distance, 8, dt);
      const halfSpan = 0.52 + (this.currentDist - 1) * 0.24 + stepExtra;
      this.chairA.position.x = -halfSpan;
      this.chairB.position.x = halfSpan;
      this.zoneRing.scale.setScalar(0.65 + (this.currentDist - 1) * 0.25);

      this.lateralFactor = THREE.MathUtils.damp(this.lateralFactor, s.lateral ? 1 : 0, 6, dt);
      this.camera.position.set(
        THREE.MathUtils.lerp(0.15, 3.6, this.lateralFactor),
        THREE.MathUtils.lerp(2.25, 2.55, this.lateralFactor),
        THREE.MathUtils.lerp(6.4, 5.2, this.lateralFactor)
      );
      this.camera.lookAt(0, 1.45, 0.1);
    }
    this.studio.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.onResizeBound);
    disposeObject3D(this.scene);
    this.studio.dispose();
  }
}

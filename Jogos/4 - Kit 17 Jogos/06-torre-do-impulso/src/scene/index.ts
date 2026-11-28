import * as THREE from 'three';
import {
  createGlassNodeMaterial,
  createMetalNodeMaterial,
  createStudioRenderer,
  createWoodNodeMaterial,
  type QualityLevel,
  type StudioRendererHandle,
} from '../../../shared/webgpu-tsl';
import { addBeam, addMesh, createProfile, createRoundedBox, disposeObject3D } from '../../../shared/geometry';
import type { TowerState } from '../game/state';

export class TorreScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tower: THREE.Group;
  private gate: THREE.Group;
  private ball: THREE.Mesh;
  private blueLens: THREE.Mesh;
  private amberLens: THREE.Mesh;
  private signLight: THREE.PointLight;
  private bulbMat: THREE.MeshStandardMaterial;
  private helixCurve: THREE.CatmullRomCurve3;
  private pathLength: number;
  private animId = 0;
  private lastFrame = performance.now();
  private disposed = false;
  private onTick: (delta: number) => void;
  private onResizeBound: () => void;
  private tangentAxis = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  private constructor(
    container: HTMLElement,
    studio: StudioRendererHandle,
    onTick: (delta: number) => void
  ) {
    this.container = container;
    this.studio = studio;
    this.onTick = onTick;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b1714);
    this.scene.fog = new THREE.FogExp2(0x1b1714, 0.042);

    this.camera = new THREE.PerspectiveCamera(40, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 60);

    const hemi = new THREE.HemisphereLight(0xf6e8d5, 0x26211c, 0.72);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffdfb8, 2.2);
    dir.position.set(-4.2, 6.2, 4.8);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1536, 1536);
    dir.shadow.normalBias = 0.02;
    this.scene.add(dir);

    this.tower = new THREE.Group();
    this.scene.add(this.tower);

    const oak = createWoodNodeMaterial(0xa76c3d, 0x7e4d29, 0.62);
    const trim = createWoodNodeMaterial(0x5c3a25, 0x3f2617, 0.72);
    const brass = createMetalNodeMaterial(0xd8ae66, 0.28, 0.88);
    const steel = createMetalNodeMaterial(0x7c878e, 0.36, 0.85);
    const moss = new THREE.MeshStandardMaterial({ color: 0x3b5241, roughness: 0.94 });

    // Base & moss rug
    addMesh(this.tower, new THREE.CylinderGeometry(1.75, 1.78, 0.04, 48), moss, 0, -0.02, 0, false, true);
    addMesh(this.tower, new THREE.CylinderGeometry(1.38, 1.42, 0.14, 48), oak, 0, 0.07, 0);
    addMesh(this.tower, new THREE.CylinderGeometry(0.055, 0.065, 3.25, 24), steel, 0.04, 1.72, -0.16);
    addMesh(this.tower, createRoundedBox(0.27, 2.91, 0.38, 0.04), oak, -0.99, 1.61, -0.24);
    addMesh(this.tower, createRoundedBox(0.43, 0.12, 0.54, 0.04), trim, -0.99, 0.21, -0.24);

    for (const y of [0.3, 1.08, 1.83, 2.57, 3.12]) {
      addMesh(this.tower, new THREE.CylinderGeometry(0.078, 0.078, 0.052, 24), brass, 0.04, y, -0.16);
    }
    for (const y of [1.008, 1.751, 2.494]) {
      addBeam(this.tower, [-0.88, y, -0.24], [0.04, y, -0.16], 0.052, 0.073, steel);
    }

    // Top funnel bowl (TSL physical glass)
    const bowlMat = createGlassNodeMaterial(0xf4faff, 0.07, 1.47);
    const bowlPts: [number, number][] = [
      [0.085, 0], [0.19, 0.035], [0.28, 0.1], [0.36, 0.2], [0.398, 0.3],
      [0.405, 0.315], [0.389, 0.321], [0.375, 0.29], [0.337, 0.207], [0.255, 0.116],
      [0.177, 0.068], [0.078, 0.036],
    ];
    addMesh(this.tower, createProfile(bowlPts, 48), bowlMat, 0.65, 3.15, 0, false, false);
    addBeam(this.tower, [0.04, 3.13, -0.16], [0.65, 3.13, 0], 0.058, 0.083, steel);
    addMesh(this.tower, createRoundedBox(0.53, 0.075, 0.19, 0.025), oak, 0.46, 3.08, 0.003);

    // Gate pivot
    this.gate = new THREE.Group();
    this.gate.position.set(0.5, 3.12, 0.008);
    this.tower.add(this.gate);
    addMesh(this.gate, createRoundedBox(0.23, 0.048, 0.22, 0.018), oak, 0.105, 0, 0);
    const hinge = addMesh(this.gate, new THREE.CylinderGeometry(0.039, 0.039, 0.23, 16), brass, 0, 0, 0);
    hinge.rotation.x = Math.PI / 2;

    // Signal lamp (blue circle = wait, amber diamond = release)
    const signGroup = new THREE.Group();
    signGroup.position.set(-0.99, 2.72, -0.012);
    this.tower.add(signGroup);
    addMesh(signGroup, createRoundedBox(0.52, 0.59, 0.12, 0.04), trim, 0, 0, 0);
    this.signLight = new THREE.PointLight(0x468eb7, 0.8, 1.6);
    this.signLight.position.set(0, 0, 0.16);
    signGroup.add(this.signLight);
    this.bulbMat = new THREE.MeshStandardMaterial({ color: 0x468eb7, emissive: 0x468eb7, emissiveIntensity: 1.15, roughness: 0.34 });
    this.blueLens = addMesh(signGroup, new THREE.SphereGeometry(0.124, 24, 16), this.bulbMat, 0, 0, 0.062, false, false);
    this.blueLens.scale.z = 0.4;
    this.amberLens = addMesh(signGroup, createRoundedBox(0.188, 0.188, 0.077, 0.028), this.bulbMat, 0, 0, 0.083, false, false);
    this.amberLens.rotation.z = Math.PI / 4;
    this.amberLens.visible = false;

    // Catch tray
    const trayX = -0.52;
    const trayZ = 0.69;
    const trayPts: [number, number][] = [
      [0, 0], [0.33, 0], [0.37, 0.028], [0.378, 0.102], [0.357, 0.128],
      [0.327, 0.117], [0.28, 0.078], [0.23, 0.047], [0, 0.041],
    ];
    addMesh(this.tower, createProfile(trayPts, 48), brass, trayX, 0.17, trayZ);

    // 3.5-turn spiral helix tube
    const helixPoints: THREE.Vector3[] = [];
    const turns = 3.5;
    const height = 2.6;
    const radius = 0.65;
    const segments = 120;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * turns * Math.PI * 2;
      helixPoints.push(new THREE.Vector3(Math.cos(angle) * radius, 3.04 - t * height, Math.sin(angle) * radius));
    }
    helixPoints.push(new THREE.Vector3(-0.64, 0.375, 0.24));
    helixPoints.push(new THREE.Vector3(-0.57, 0.294, 0.47));
    helixPoints.push(new THREE.Vector3(trayX, 0.294, trayZ));

    this.helixCurve = new THREE.CatmullRomCurve3(helixPoints);
    this.helixCurve.arcLengthDivisions = 720;
    this.pathLength = this.helixCurve.getLength();
    const tubeGeo = new THREE.TubeGeometry(this.helixCurve, 260, 0.091, 12, false);
    const tubeMat = createGlassNodeMaterial(0xeaf9ff, 0.11, 1.46);
    addMesh(this.tower, tubeGeo, tubeMat, 0, 0, 0, false, false);

    for (const t of [0.012, 0.2, 0.39, 0.58, 0.77, 0.98]) {
      const pt = this.helixCurve.getPointAt(t);
      const cuff = addMesh(this.tower, new THREE.TorusGeometry(0.093, 0.009, 8, 20), brass, pt.x, pt.y, pt.z, false, false);
      cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.helixCurve.getTangentAt(t).normalize());
    }

    // Polished brass ball
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.071, 32, 24), createMetalNodeMaterial(0xd8ae66, 0.2, 0.95));
    this.ball.castShadow = true;
    this.ball.position.set(0.65, 3.153, 0);
    this.tower.add(this.ball);

    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(
    container: HTMLElement,
    onTick: (delta: number) => void
  ): Promise<TorreScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.08 });
    return new TorreScene(container, studio, onTick);
  }

  public frameScene(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    const narrow = window.matchMedia?.('(max-width: 768px) and (orientation: portrait)').matches;
    if (narrow) {
      this.camera.position.set(-0.2, 2.25, 5.4);
      this.camera.lookAt(-0.15, 1.55, 0);
    } else {
      this.camera.position.set(0.25, 2.2, 5.1);
      this.camera.lookAt(0.42, 1.6, 0);
    }
    this.camera.updateProjectionMatrix();
    this.studio.setSize(w, h);
  }

  public syncState(state: TowerState, stepTravel = 0): void {
    const ready = state.fsm === 'ready';
    this.blueLens.visible = !ready;
    this.amberLens.visible = ready;
    const tint = ready ? 0xffa420 : 0x398dbf;
    this.signLight.color.setHex(tint);
    this.bulbMat.color.setHex(tint);
    this.bulbMat.emissive.setHex(tint);

    if (state.fsm === 'awaiting' || state.fsm === 'ready') {
      this.ball.position.set(0.65, 3.153, 0);
      this.ball.rotation.set(0, 0, 0);
      this.gate.rotation.z = 0;
    } else if (state.fsm === 'releasing') {
      this.gate.rotation.z = ((1 - state.remaining / 0.27) * -Math.PI) / 3;
      this.ball.position.y = THREE.MathUtils.lerp(3.04, 3.153, state.remaining / 0.27);
    } else if (state.fsm === 'rolling') {
      const tangent = this.helixCurve.getTangentAt(state.progress);
      this.ball.position.copy(this.helixCurve.getPointAt(state.progress));
      if (stepTravel > 0) {
        this.tangentAxis.crossVectors(this.up, tangent).normalize();
        this.ball.rotateOnWorldAxis(this.tangentAxis, stepTravel / 0.071);
      }
    }
  }

  public getCurveMetrics(progress: number): { tangentY: number; pathLength: number } {
    return {
      tangentY: this.helixCurve.getTangentAt(Math.max(0, Math.min(1, progress))).y,
      pathLength: this.pathLength,
    };
  }

  public setQuality(q: QualityLevel): void {
    this.studio.setQuality(q);
  }

  private animate = (now = performance.now()): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
    const delta = Math.min((now - this.lastFrame) / 1000, 0.2);
    this.lastFrame = now;
    this.onTick(delta);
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

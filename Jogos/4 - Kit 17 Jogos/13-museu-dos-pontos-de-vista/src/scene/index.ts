import * as THREE from 'three';
import {
  createMetalNodeMaterial,
  createStudioRenderer,
  createWoodNodeMaterial,
  type QualityLevel,
  type StudioRendererHandle,
} from '../../../shared/webgpu-tsl';
import { addMesh, createProfile, createRoundedBox, disposeObject3D } from '../../../shared/geometry';
import { OBSERVER_POSITIONS, type MuseuState, type PersonId } from '../game/state';

export class MuseuScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dividerMesh: THREE.Mesh;
  private boxGroup: THREE.Group;
  private observers: THREE.Group[] = [];
  private rayLine: THREE.Line;
  private animId = 0;
  private disposed = false;
  private onResizeBound: () => void;

  private constructor(
    container: HTMLElement,
    studio: StudioRendererHandle,
    onSelectPerson: (person: PersonId) => void
  ) {
    this.container = container;
    this.studio = studio;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x152b29);
    this.camera = new THREE.PerspectiveCamera(40, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 40);

    this.scene.add(new THREE.HemisphereLight(0xe9f6e8, 0x544331, 1.35));
    const key = new THREE.DirectionalLight(0xffdfaa, 2.8);
    key.position.set(-3.2, 6, 4.7);
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.normalBias = 0.022;
    this.scene.add(key);

    const wood = createWoodNodeMaterial(0xa86c3b, 0x7c4b28, 0.54);
    const dark = createWoodNodeMaterial(0x513526, 0x382318, 0.58);
    const oak = createWoodNodeMaterial(0xc1905b, 0x9c6d3e, 0.61);
    const brass = createMetalNodeMaterial(0xce9a49, 0.34, 0.78);
    const teal = new THREE.MeshStandardMaterial({ color: 0x173a34, roughness: 0.96 });
    const lime = new THREE.MeshStandardMaterial({ color: 0xe0c5a0, roughness: 0.89 });

    // Walls & instanced floor boards
    addMesh(this.scene, new THREE.BoxGeometry(16, 8, 0.3), teal, 0, 3.7, -3.24, false, true);
    addMesh(this.scene, new THREE.BoxGeometry(0.3, 8, 11), teal, -6.1, 3.7, -0.6, false, true);
    const boards = new THREE.InstancedMesh(new THREE.BoxGeometry(2.01, 0.04, 0.297), wood, 140);
    const plank = new THREE.Object3D();
    const stain = new THREE.Color();
    for (let i = 0; i < boards.count; i++) {
      const row = Math.floor(i / 7);
      const col = i % 7;
      plank.position.set((col - 3) * 2.034 + (row % 3) * 0.47, -0.02, row * 0.308 - 3.15);
      plank.updateMatrix();
      boards.setMatrixAt(i, plank.matrix);
      boards.setColorAt(i, stain.setHSL(0.075 + 0.025 * Math.cos(i * 31), 0.26, 0.66 + 0.13 * Math.sin(i * 8.3)));
    }
    boards.receiveShadow = true;
    this.scene.add(boards);

    // Exhibit table
    addMesh(this.scene, createRoundedBox(1.62, 0.1, 1.2, 0.03), dark, 0, 1.2, 0.14);
    for (const x of [-0.68, 0.68]) {
      for (const z of [-0.36, 0.62]) {
        addMesh(this.scene, new THREE.CylinderGeometry(0.04, 0.04, 1.15, 12), dark, x, 0.57, z);
      }
    }

    // Movable divider
    this.dividerMesh = addMesh(this.scene, createRoundedBox(0.082, 0.64, 0.826, 0.02), lime, 0, 1.577, 0.055);

    // Target box
    this.boxGroup = new THREE.Group();
    this.boxGroup.position.set(0.43, 1.258, 0.29);
    this.scene.add(this.boxGroup);
    addMesh(this.boxGroup, createRoundedBox(0.36, 0.34, 0.32, 0.02), oak, 0, 0.17, 0);
    addMesh(this.boxGroup, createRoundedBox(0.38, 0.06, 0.34, 0.015), brass, 0, 0.36, 0);

    // 3 Observers
    const coats = [0xc99c38, 0xb86246, 0x3b6e52];
    OBSERVER_POSITIONS.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.lookAt(0, 0, 0.21);
      g.userData.person = idx;
      this.scene.add(g);
      const coatMat = new THREE.MeshStandardMaterial({ color: coats[idx], roughness: 0.78 });
      addMesh(g, createProfile([[0, 0], [0.22, 0], [0.19, 1.25], [0.12, 1.38], [0, 1.38]], 24), coatMat, 0, 0, 0);
      addMesh(g, new THREE.SphereGeometry(0.14, 24, 16), oak, 0, 1.54, 0);
      this.observers.push(g);
    });

    // Sightline indicator
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.rayLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf4d58d, transparent: true, opacity: 0.75 }));
    this.scene.add(this.rayLine);

    // Click observers
    const raycaster = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    this.studio.canvas.addEventListener('pointerdown', (ev) => {
      const r = this.studio.canvas.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2);
      raycaster.setFromCamera(ptr, this.camera);
      const hit = raycaster.intersectObjects(this.observers, true)[0];
      if (!hit) return;
      let obj: THREE.Object3D | null = hit.object;
      while (obj && obj.userData.person === undefined) obj = obj.parent;
      if (obj && typeof obj.userData.person === 'number') {
        onSelectPerson(obj.userData.person as PersonId);
      }
    });

    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(
    container: HTMLElement,
    onSelectPerson: (person: PersonId) => void
  ): Promise<MuseuScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.18 });
    return new MuseuScene(container, studio, onSelectPerson);
  }

  public syncState(state: MuseuState): void {
    this.dividerMesh.position.x = state.divider;
    this.boxGroup.position.x = state.boxX;
    this.observers.forEach((obs, idx) => {
      obs.visible = idx !== state.absent;
    });

    const [px, pz] = OBSERVER_POSITIONS[state.person];
    const flen = Math.hypot(-px, 0.21 - pz);
    const fx = -px / flen;
    const fz = (0.21 - pz) / flen;
    const eye = new THREE.Vector3(px + fx * 0.15, 1.561, pz + fz * 0.15);

    if (state.pov && state.person !== state.absent) {
      this.camera.position.copy(eye);
      this.camera.lookAt(state.boxX, 1.44, 0.29);
      this.rayLine.visible = false;
    } else {
      const mobile = window.matchMedia?.('(max-width: 760px) and (orientation: portrait)').matches;
      this.camera.position.set(mobile ? 0 : 0.4, mobile ? 3.2 : 2.85, mobile ? 4.8 : 4.2);
      this.camera.lookAt(0, 1.25, 0.1);
      this.rayLine.visible = state.person !== state.absent;
      const posAttr = this.rayLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, eye.x, eye.y, eye.z);
      posAttr.setXYZ(1, state.boxX, 1.44, 0.29);
      posAttr.needsUpdate = true;
    }
    this.camera.updateProjectionMatrix();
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

  private animate = (): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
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

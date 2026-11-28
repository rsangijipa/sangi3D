import * as THREE from 'three';
import {
  createStudioRenderer,
  createWoodNodeMaterial,
  type QualityLevel as QL,
  type StudioRendererHandle,
} from '../../../shared/webgpu-tsl';
import { addMesh, createRoundedBox, disposeObject3D } from '../../../shared/geometry';
import { ACTOR_IDS, CAST, type ActorId, type BackdropId, type WorldState } from '../game/state';

interface PuppetRig {
  root: THREE.Group;
  body: THREE.Mesh;
}

export class TeatroScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private stageLight: THREE.PointLight;
  private backdrops: Record<BackdropId, THREE.Group>;
  private puppets = new Map<ActorId, PuppetRig>();
  private marker: THREE.Mesh;
  private animId = 0;
  private lastFrame = performance.now();
  private disposed = false;
  private paused = false;
  private currentWorld: WorldState | null = null;
  private selectedActor: ActorId = 'fox';
  private onResizeBound: () => void;

  private constructor(container: HTMLElement, studio: StudioRendererHandle, onSelectActor: (id: ActorId) => void) {
    this.container = container;
    this.studio = studio;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5b4535);
    this.camera = new THREE.PerspectiveCamera(36, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 45);

    this.scene.add(new THREE.HemisphereLight(0xfbe8cf, 0x3b2c20, 0.85));
    this.stageLight = new THREE.PointLight(0xffbc78, 25, 18);
    this.stageLight.position.set(0, 3.6, 2.2);
    this.stageLight.castShadow = true;
    this.scene.add(this.stageLight);

    const oak = createWoodNodeMaterial(0xcf965a, 0x9c6b3b, 0.58);
    const walnut = createWoodNodeMaterial(0x7e4c30, 0x54311d, 0.68);
    const velvet = new THREE.MeshPhysicalMaterial({ color: 0x7f303a, roughness: 0.85, sheen: 0.9 });

    // Theater box & floor
    addMesh(this.scene, createRoundedBox(6.1, 0.3, 2.4, 0.04), oak, 0, 0.3, 0);
    addMesh(this.scene, createRoundedBox(6.2, 3.8, 0.16, 0.03), walnut, 0, 2.1, -1.55);
    addMesh(this.scene, createRoundedBox(1.2, 3.8, 0.18, 0.04), velvet, -2.9, 2.1, 0.6);
    addMesh(this.scene, createRoundedBox(1.2, 3.8, 0.18, 0.04), velvet, 2.9, 2.1, 0.6);

    // 3 Backdrops
    this.backdrops = {
      forest: this.buildBackdrop(0x1f3644, 0x2f543d, 0xdfe7c4),
      coast: this.buildBackdrop(0xc87d5b, 0x3b6978, 0xffe4a8),
      village: this.buildBackdrop(0x6d93ad, 0x7f8c56, 0xfff0cc),
    };

    // 5 Wooden puppets
    ACTOR_IDS.forEach((id, i) => {
      const cfg = CAST[id];
      const root = new THREE.Group();
      root.position.set(cfg.x, cfg.y, 0.24 - i * 0.09);
      root.userData.actorId = id;
      this.scene.add(root);
      const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.72 });
      const body = addMesh(root, createRoundedBox(0.32, 0.46, 0.12, 0.04), bodyMat, 0, 0.1, 0);
      addMesh(root, new THREE.SphereGeometry(0.14, 20, 14), bodyMat, 0, 0.44, 0);
      addMesh(root, new THREE.CylinderGeometry(0.014, 0.014, 0.8, 8), walnut, 0, -0.35, 0, false, false);
      this.puppets.set(id, { root, body });
    });

    this.marker = addMesh(
      this.scene,
      new THREE.RingGeometry(0.18, 0.24, 24),
      new THREE.MeshBasicMaterial({ color: 0xf4d58d, side: THREE.DoubleSide }),
      0, 0.47, 0.35, false, false
    );
    this.marker.rotation.x = -Math.PI / 2;

    const raycaster = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    this.studio.canvas.addEventListener('pointerdown', (ev) => {
      const r = this.studio.canvas.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2);
      raycaster.setFromCamera(ptr, this.camera);
      const hits = raycaster.intersectObjects(Array.from(this.puppets.values()).map((p) => p.root), true);
      if (!hits[0]) return;
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj && !obj.userData.actorId) obj = obj.parent;
      if (obj?.userData.actorId) onSelectActor(obj.userData.actorId as ActorId);
    });

    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(container: HTMLElement, onSelectActor: (id: ActorId) => void): Promise<TeatroScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.08 });
    return new TeatroScene(container, studio, onSelectActor);
  }

  private buildBackdrop(skyHex: number, hillHex: number, moonHex: number): THREE.Group {
    const g = new THREE.Group();
    this.scene.add(g);
    addMesh(g, createRoundedBox(5.4, 3.4, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: skyHex, roughness: 0.9 }), 0, 2.15, -1.4);
    addMesh(g, createRoundedBox(5.2, 1.1, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: hillHex, roughness: 0.92 }), 0, 1.0, -1.1);
    addMesh(g, new THREE.CircleGeometry(0.28, 24), new THREE.MeshBasicMaterial({ color: moonHex }), 1.0, 3.0, -1.32, false, false);
    return g;
  }

  public syncState(world: WorldState, selected: ActorId, paused: boolean): void {
    this.currentWorld = world;
    this.selectedActor = selected;
    this.paused = paused;

    (Object.keys(this.backdrops) as BackdropId[]).forEach((k) => {
      this.backdrops[k].visible = k === world.backdrop;
    });
    const glow = { amber: [0xffbc78, 25], daylight: [0xffeee0, 30], moonlight: [0x96bcff, 20] }[world.light];
    this.stageLight.color.setHex(glow[0]);
    this.stageLight.intensity = glow[1];
  }

  public frameScene(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.position.set(0.19, 2.57, Math.max(7.8, 8.25 / aspect));
    this.camera.lookAt(0, 2.06, 0);
    this.camera.updateProjectionMatrix();
    this.studio.setSize(w, h);
  }

  public setQuality(q: QL): void {
    this.studio.setQuality(q);
  }

  private animate = (now = performance.now()): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
    const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;
    if (this.paused || !this.currentWorld) return;

    for (const id of ACTOR_IDS) {
      const rig = this.puppets.get(id)!;
      const actor = this.currentWorld.actors[id];
      rig.root.visible = actor.shown;
      if (!actor.shown) continue;
      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, actor.x, 12, dt);
      rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, actor.y, 12, dt);
      rig.root.scale.x = actor.face;
    }
    const sel = this.currentWorld.actors[this.selectedActor];
    this.marker.visible = sel.shown;
    this.marker.position.x = sel.x;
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

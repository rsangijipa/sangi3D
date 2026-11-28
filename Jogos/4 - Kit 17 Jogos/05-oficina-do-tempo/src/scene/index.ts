import * as THREE from 'three';
import {
  createGlassNodeMaterial,
  createMetalNodeMaterial,
  createStudioRenderer,
  createWoodNodeMaterial,
  type QualityLevel,
  type StudioRendererHandle,
} from '../../../shared/webgpu-tsl';
import { addMesh, createProfile, createRoundedBox, disposeObject3D } from '../../../shared/geometry';
import { formatTimeMMSS, TASK_DEFINITIONS, type OficinaTempoState, type TaskId } from '../game/state';

export interface SceneItem {
  name: string;
  mesh: THREE.Mesh;
  origPos: THREE.Vector3;
  packed: boolean;
}

export class OficinaTempoScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private workshop: THREE.Group;
  private clockGroup: THREE.Group;
  private handActual: THREE.Mesh;
  private handEstimate: THREE.Mesh;
  private displayMesh: THREE.Mesh;
  private digitalCtx: CanvasRenderingContext2D;
  private digitalTexture: THREE.CanvasTexture;
  private dialCtx: CanvasRenderingContext2D;
  private dialTexture: THREE.CanvasTexture;
  private hourglassGroup: THREE.Group;
  private hourglassMesh: THREE.Mesh;
  private sandPoints: THREE.Points;
  private sandCount = 120;
  private backpackFlap: THREE.Mesh;
  private tray: THREE.Mesh;
  private items: SceneItem[] = [];
  private motions = new Map<SceneItem, { start: THREE.Vector3; end: THREE.Vector3; elapsed: number }>();
  private lastDisplay = '';
  private scaleMinutes = 0;
  private flipProgress = -1;
  private animId = 0;
  private lastFrame = performance.now();
  private disposed = false;
  private onTick: (delta: number) => void;
  private onItemClicked: (itemIndex: number) => void;
  private onHourglassClicked: () => void;
  private onItemArrived: () => void;
  private onResizeBound: () => void;

  private constructor(
    container: HTMLElement,
    studio: StudioRendererHandle,
    callbacks: {
      onTick: (delta: number) => void;
      onItemClicked: (itemIndex: number) => void;
      onHourglassClicked: () => void;
      onItemArrived: () => void;
    }
  ) {
    this.container = container;
    this.studio = studio;
    this.onTick = callbacks.onTick;
    this.onItemClicked = callbacks.onItemClicked;
    this.onHourglassClicked = callbacks.onHourglassClicked;
    this.onItemArrived = callbacks.onItemArrived;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x181412);
    this.scene.fog = new THREE.FogExp2(0x181412, 0.045);

    this.camera = new THREE.PerspectiveCamera(40, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 50);

    this.scene.add(new THREE.HemisphereLight(0xf6e8d5, 0x2a211a, 0.72));
    const dir = new THREE.DirectionalLight(0xffdfb5, 2.1);
    dir.position.set(-5.4, 5.1, 3.9);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1536, 1536);
    dir.shadow.normalBias = 0.018;
    this.scene.add(dir);

    this.workshop = new THREE.Group();
    this.scene.add(this.workshop);

    const oak = createWoodNodeMaterial(0xa76c3d, 0x7c4b28, 0.6);
    const trim = createWoodNodeMaterial(0x5a351c, 0x3f2412, 0.75);
    const brass = createMetalNodeMaterial(0xd8ae66, 0.28, 0.88);
    const steel = createMetalNodeMaterial(0x557a8a, 0.32, 0.82);
    const clay = new THREE.MeshStandardMaterial({ color: 0xb96a46, roughness: 0.9 });

    // Workbench surface & backdrop
    addMesh(this.workshop, createRoundedBox(6.4, 0.16, 3.2, 0.04), oak, 0, 0.96, 0);
    addMesh(this.workshop, createRoundedBox(6.6, 3.4, 0.14, 0.03), trim, 0, 2.6, -1.55);

    // Clock
    this.clockGroup = new THREE.Group();
    this.clockGroup.position.set(-0.3, 2.33, -0.73);
    this.workshop.add(this.clockGroup);
    addMesh(this.clockGroup, new THREE.CylinderGeometry(1.24, 1.24, 0.18, 48), oak, 0, 0, 0).rotation.x = Math.PI / 2;
    addMesh(this.clockGroup, createRoundedBox(1.57, 0.17, 0.45, 0.05), trim, 0, -1.2, -0.03);

    const dialCanvas = document.createElement('canvas');
    dialCanvas.width = 512;
    dialCanvas.height = 512;
    this.dialCtx = dialCanvas.getContext('2d')!;
    this.dialTexture = new THREE.CanvasTexture(dialCanvas);
    this.dialTexture.colorSpace = THREE.SRGBColorSpace;
    addMesh(this.clockGroup, new THREE.CircleGeometry(1.08, 48), new THREE.MeshStandardMaterial({ map: this.dialTexture, roughness: 0.65 }), 0, 0, 0.095, false, true);
    this.drawDial(12);

    const digitalCanvas = document.createElement('canvas');
    digitalCanvas.width = 512;
    digitalCanvas.height = 256;
    this.digitalCtx = digitalCanvas.getContext('2d')!;
    this.digitalTexture = new THREE.CanvasTexture(digitalCanvas);
    this.digitalTexture.colorSpace = THREE.SRGBColorSpace;
    this.displayMesh = addMesh(this.clockGroup, new THREE.PlaneGeometry(1.51, 0.71), new THREE.MeshStandardMaterial({ map: this.digitalTexture, roughness: 0.52 }), 0, 0, 0.181, false, false);
    this.displayMesh.visible = false;
    this.drawDigital('00:00');

    const handActualGeo = createRoundedBox(0.061, 0.8, 0.035, 0.014);
    handActualGeo.translate(0, 0.35, 0);
    this.handActual = new THREE.Mesh(handActualGeo, new THREE.MeshStandardMaterial({ color: 0x2e6647, roughness: 0.4 }));
    this.handActual.position.z = 0.116;
    this.clockGroup.add(this.handActual);

    const handEstGeo = new THREE.BoxGeometry(0.03, 0.65, 0.02);
    handEstGeo.translate(0, 0.3, 0);
    this.handEstimate = new THREE.Mesh(handEstGeo, new THREE.MeshStandardMaterial({ color: 0xd8ae66, roughness: 0.5 }));
    this.handEstimate.position.z = 0.103;
    this.clockGroup.add(this.handEstimate);

    const pin = addMesh(this.clockGroup, new THREE.CylinderGeometry(0.08, 0.08, 0.04, 24), brass, 0, 0, 0.143);
    pin.rotation.x = Math.PI / 2;

    // Hourglass
    this.hourglassGroup = new THREE.Group();
    this.hourglassGroup.position.set(1.44, 1.06, 0.05);
    this.workshop.add(this.hourglassGroup);
    const glassMat = createGlassNodeMaterial(0xf0fbf2, 0.12, 1.47);
    const hgPts: [number, number][] = [
      [0, 0.046], [0.13, 0.046], [0.21, 0.075], [0.215, 0.14], [0.18, 0.218], [0.092, 0.294], [0.03, 0.341],
      [0.025, 0.38], [0.048, 0.411], [0.132, 0.488], [0.199, 0.567], [0.216, 0.645], [0.171, 0.7], [0, 0.724],
    ];
    this.hourglassMesh = addMesh(this.hourglassGroup, createProfile(hgPts, 48), glassMat, 0, 0, 0, false, false);
    addMesh(this.hourglassGroup, new THREE.CylinderGeometry(0.3, 0.3, 0.04, 24), trim, 0, 0.74, 0);
    addMesh(this.hourglassGroup, new THREE.CylinderGeometry(0.3, 0.3, 0.04, 24), trim, 0, 0.02, 0);
    for (let a = 0; a < 3; a++) {
      const ang = (a / 3) * Math.PI * 2;
      addMesh(this.hourglassGroup, new THREE.CylinderGeometry(0.015, 0.015, 0.72, 12), brass, Math.cos(ang) * 0.25, 0.38, Math.sin(ang) * 0.25);
    }

    const sandPos = new Float32Array(this.sandCount * 3);
    const sandCol = new Float32Array(this.sandCount * 3);
    for (let i = 0; i < this.sandCount; i++) {
      sandPos[i * 3] = (Math.random() - 0.5) * 0.06;
      sandPos[i * 3 + 1] = 0.2 + Math.random() * 0.35;
      sandPos[i * 3 + 2] = (Math.random() - 0.5) * 0.06;
      sandCol[i * 3] = 0.85 + Math.random() * 0.15;
      sandCol[i * 3 + 1] = 0.6 + Math.random() * 0.2;
      sandCol[i * 3 + 2] = 0.25;
    }
    const sandGeo = new THREE.BufferGeometry();
    sandGeo.setAttribute('position', new THREE.BufferAttribute(sandPos, 3));
    sandGeo.setAttribute('color', new THREE.BufferAttribute(sandCol, 3));
    this.sandPoints = new THREE.Points(sandGeo, new THREE.PointsMaterial({ size: 0.025, vertexColors: true }));
    this.hourglassGroup.add(this.sandPoints);
    addMesh(this.hourglassGroup, new THREE.ConeGeometry(0.18, 0.12, 16), new THREE.MeshStandardMaterial({ color: 0xd8ae66, roughness: 0.9 }), 0, 0.08, 0);

    // Moss felt backpack & sorting tray
    const backpackGroup = new THREE.Group();
    backpackGroup.position.set(-1.97, 1.48, -0.17);
    this.workshop.add(backpackGroup);
    const felt = new THREE.MeshStandardMaterial({ color: 0x3b5944, roughness: 0.92 });
    addMesh(backpackGroup, createRoundedBox(0.84, 0.92, 0.46, 0.09), felt, 0, 0, 0);
    this.backpackFlap = addMesh(backpackGroup, createRoundedBox(0.86, 0.14, 0.48, 0.05), trim, 0, 0.46, 0.04);

    this.tray = addMesh(this.workshop, createRoundedBox(1.3, 0.056, 0.82, 0.023), clay, 1.84, 1.1, 0.19);
    this.tray.visible = false;

    // 4 interactive desk items
    const addItem = (name: string, mesh: THREE.Mesh) => {
      mesh.castShadow = true;
      this.workshop.add(mesh);
      this.items.push({ name, mesh, origPos: mesh.position.clone(), packed: false });
    };
    const book = new THREE.Mesh(createRoundedBox(0.48, 0.09, 0.61, 0.038), createWoodNodeMaterial(0x8a3822, 0x622414, 0.8));
    book.position.set(-0.4, 1.1, 0.5);
    addItem('Livro', book);

    const caseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 16), brass);
    caseMesh.rotation.z = Math.PI / 2;
    caseMesh.position.set(0.3, 1.14, 0.6);
    addItem('Estojo', caseMesh);

    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 20), steel);
    bottle.position.set(0.8, 1.31, 0.4);
    addItem('Garrafa', bottle);

    const notebook = new THREE.Mesh(createRoundedBox(0.44, 0.07, 0.56, 0.029), new THREE.MeshStandardMaterial({ color: 0x3d5a73, roughness: 0.9 }));
    notebook.position.set(0.1, 1.1, 0.1);
    addItem('Caderno', notebook);

    this.setupPicking();
    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(
    container: HTMLElement,
    callbacks: {
      onTick: (delta: number) => void;
      onItemClicked: (itemIndex: number) => void;
      onHourglassClicked: () => void;
      onItemArrived: () => void;
    }
  ): Promise<OficinaTempoScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.08 });
    return new OficinaTempoScene(container, studio, callbacks);
  }

  private drawDial(rangeMinutes: number): void {
    if (this.scaleMinutes === rangeMinutes) return;
    this.scaleMinutes = rangeMinutes;
    const ctx = this.dialCtx;
    ctx.fillStyle = '#f2e4cc';
    ctx.beginPath();
    ctx.arc(256, 256, 250, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b4d32';
    ctx.lineWidth = 8;
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 195, 256 + Math.sin(a) * 195);
      ctx.lineTo(256 + Math.cos(a) * 225, 256 + Math.sin(a) * 225);
      ctx.stroke();
    }
    this.dialTexture.needsUpdate = true;
  }

  private drawDigital(value: string): void {
    if (this.lastDisplay === value) return;
    this.lastDisplay = value;
    const ctx = this.digitalCtx;
    ctx.fillStyle = '#26362b';
    ctx.fillRect(0, 0, 512, 256);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8d8b3';
    ctx.font = 'bold 114px monospace';
    ctx.fillText(value, 256, 147);
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText('TEMPO ATIVO', 256, 203);
    this.digitalTexture.needsUpdate = true;
  }

  private setupPicking(): void {
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    this.studio.canvas.addEventListener('pointerdown', (ev) => {
      const r = this.studio.canvas.getBoundingClientRect();
      mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2);
      raycaster.setFromCamera(mouse, this.camera);
      const hit = raycaster.intersectObjects([this.hourglassMesh, ...this.items.map((i) => i.mesh)])[0];
      if (!hit) return;
      if (hit.object === this.hourglassMesh) {
        this.onHourglassClicked();
        return;
      }
      const idx = this.items.findIndex((i) => i.mesh === hit.object);
      if (idx >= 0) this.onItemClicked(idx);
    });
  }

  public frameScene(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    const mobile = window.matchMedia?.('(max-width: 768px) and (orientation: portrait)').matches;
    if (mobile) {
      this.camera.position.set(0.04, 2.9, 6.38);
      this.camera.lookAt(-0.23, 1.98, -0.25);
    } else {
      this.camera.position.set(0, 3.03, 5.85);
      this.camera.lookAt(0.9, 1.93, -0.5);
    }
    this.camera.updateProjectionMatrix();
    this.studio.setSize(w, h);
  }

  public triggerFlipHourglass(): void {
    this.flipProgress = 0;
  }

  public packItemVisual(itemIndex: number, taskId: TaskId): boolean {
    const item = this.items[itemIndex];
    const def = TASK_DEFINITIONS[taskId];
    const slot = def.items.indexOf(itemIndex);
    if (!item || item.packed || slot < 0) return false;
    item.packed = true;
    const end = new THREE.Vector3();
    switch (taskId) {
      case 1: end.set(-2.19 + slot * 0.14, 1.69, -0.03); break;
      case 2: end.set(1.46 + slot * 0.36, itemIndex === 2 ? 1.29 : 1.19, 0.19); break;
      case 3: end.set(-0.83 + slot * 0.5, itemIndex === 2 ? 1.24 : 1.13, -0.95); break;
      case 4: end.set(0.27, 1.13 + slot * 0.095, -0.72); break;
    }
    this.motions.set(item, { start: item.mesh.position.clone(), end, elapsed: 0 });
    return true;
  }

  public resetVisuals(taskId: TaskId): void {
    this.motions.clear();
    this.tray.visible = taskId === 2;
    this.backpackFlap.rotation.x = 0;
    this.items.forEach((it) => {
      it.packed = false;
      it.mesh.position.copy(it.origPos);
      it.mesh.visible = true;
    });
  }

  public syncState(state: OficinaTempoState): void {
    this.displayMesh.visible = state.showDigital;
    const range = Math.max(12, Math.ceil(Math.max(state.elapsedSec, state.estimateSec) / 720) * 12);
    this.drawDial(range);
    this.handEstimate.rotation.z = (-state.estimateSec / (range * 60)) * Math.PI * 2;
    this.handActual.rotation.z = (-state.elapsedSec / (range * 60)) * Math.PI * 2;
    this.drawDigital(formatTimeMMSS(state.elapsedSec));
  }

  public getItemName(index: number): string {
    return this.items[index]?.name ?? 'Item';
  }

  public isItemPacked(index: number): boolean {
    return Boolean(this.items[index]?.packed);
  }

  public setQuality(q: QualityLevel): void {
    this.studio.setQuality(q);
  }

  private animate = (now = performance.now()): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
    const delta = Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;

    if (this.flipProgress >= 0) {
      this.flipProgress += delta * 4.5;
      this.hourglassGroup.rotation.z = Math.min(Math.PI, this.flipProgress * Math.PI);
      if (this.flipProgress >= 1) {
        this.flipProgress = -1;
        this.hourglassGroup.rotation.z = 0;
        const pos = this.sandPoints.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < this.sandCount; i++) pos[i * 3 + 1] = 0.2 + Math.random() * 0.35;
        this.sandPoints.geometry.attributes.position.needsUpdate = true;
      }
    }

    for (const [item, motion] of this.motions) {
      motion.elapsed += delta;
      const t = Math.min(motion.elapsed / 0.25, 1);
      item.mesh.position.lerpVectors(motion.start, motion.end, t);
      item.mesh.position.y += Math.sin(Math.PI * t) * 0.24;
      if (t === 1) {
        this.motions.delete(item);
        this.onItemArrived();
      }
    }

    this.onTick(delta);
    const pos = this.sandPoints.geometry.attributes.position.array as Float32Array;
    if (this.motions.size > 0 || this.flipProgress >= 0) {
      for (let i = 0; i < this.sandCount; i++) {
        pos[i * 3 + 1] -= 0.19 * delta;
        if (pos[i * 3 + 1] < 0.05) pos[i * 3 + 1] = 0.5 + Math.random() * 0.1;
      }
      this.sandPoints.geometry.attributes.position.needsUpdate = true;
    }

    this.studio.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.onResizeBound);
    disposeObject3D(this.scene);
    this.dialTexture.dispose();
    this.digitalTexture.dispose();
    this.studio.dispose();
  }
}

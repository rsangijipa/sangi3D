import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { clamp, color, cos, float, length, mix, positionLocal, positionWorld, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import {
  createMetalNodeMaterial,
  createStudioRenderer,
  createWoodNodeMaterial,
  type QualityLevel,
  type StudioRendererHandle,
} from '../../../shared/webgpu-tsl';
import { addBeam, addMesh, createProfile, createRoundedBox, disposeObject3D } from '../../../shared/geometry';
import { getBreathPhase, type IlhaPausasState, type SpotId } from '../game/state';

const coastline = (angle: number) => 2.62 + 0.16 * Math.sin(3 * angle) + 0.1 * Math.cos(5 * angle);

interface StoneEntry {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  stackPos: THREE.Vector3;
}

export class IlhaPausasScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private islandGroup: THREE.Group;
  private beaconLight: THREE.PointLight;
  private beaconLampMat: THREE.MeshStandardMaterial;
  private hammockMesh: THREE.Mesh;
  private stones: StoneEntry[] = [];
  private timeUniform = uniform(0);
  private waveTime = 0;
  private lastFrame = performance.now();
  private animId = 0;
  private disposed = false;
  private reducedMotion = false;
  private targetCamPos = new THREE.Vector3(0.16, 3.1, 6.95);
  private targetCamLook = new THREE.Vector3(0.04, 1.37, -0.32);
  private currentLook = new THREE.Vector3(0.04, 1.37, -0.32);
  private visibleLook = new THREE.Vector3();
  private cameraTargets: Record<SpotId, { pos: THREE.Vector3; look: THREE.Vector3 }> = {
    1: { pos: new THREE.Vector3(0.16, 3.1, 6.95), look: new THREE.Vector3(0.04, 1.37, -0.32) },
    2: { pos: new THREE.Vector3(0.86, 2.48, 3.92), look: new THREE.Vector3(0.96, 1.02, 0.96) },
    3: { pos: new THREE.Vector3(-1.02, 1.92, 3.8), look: new THREE.Vector3(-0.98, 0.83, 1.21) },
    4: { pos: new THREE.Vector3(2.1, 2.34, 4.55), look: new THREE.Vector3(1.1, 1.11, -0.32) },
    5: { pos: new THREE.Vector3(0.51, 2.83, 2.42), look: new THREE.Vector3(0.79, 1.31, -1.41) },
  };
  private drawingTexture: THREE.CanvasTexture;
  private onTick: (delta: number) => void;
  private onResizeBound: () => void;

  private constructor(
    container: HTMLElement,
    studio: StudioRendererHandle,
    drawCanvas: HTMLCanvasElement,
    onTick: (delta: number) => void
  ) {
    this.container = container;
    this.studio = studio;
    this.onTick = onTick;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9f8079);
    this.scene.fog = new THREE.FogExp2(0x9f8079, 0.022);

    this.camera = new THREE.PerspectiveCamera(43, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.12, 120);
    this.camera.position.copy(this.targetCamPos);

    this.scene.add(new THREE.HemisphereLight(0xf9dfd2, 0x2c363e, 0.88));
    const sun = new THREE.DirectionalLight(0xffcb91, 2.1);
    sun.position.set(5.8, 4.35, -5.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    this.islandGroup = new THREE.Group();
    this.scene.add(this.islandGroup);

    // TSL Sky Dome (WebGPU + WebGL2 compatible)
    const skyMat = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
    const skyAlt = clamp(positionLocal.y.div(85.0), 0.0, 1.0);
    skyMat.colorNode = mix(color(0xc75e3b), color(0x304a78), smoothstep(0.0, 0.55, skyAlt));
    const dome = addMesh(this.islandGroup, new THREE.SphereGeometry(85, 24, 16), skyMat, 0, 0, 0, false, false);
    dome.frustumCulled = false;

    // TSL Ocean Water with coastal shallow gradient & animated ripples
    const waterMat = new MeshStandardNodeMaterial({ roughness: 0.18, metalness: 0.25 });
    const dist = length(positionWorld.xz);
    const wave = sin(positionWorld.x.mul(2.1).sub(this.timeUniform.mul(0.85)))
      .add(cos(positionWorld.z.mul(2.6).sub(this.timeUniform.mul(1.1))))
      .mul(0.032);
    const shallow = float(1.0).sub(smoothstep(2.4, 5.2, dist));
    const foamBand = sin(dist.mul(14.0).sub(this.timeUniform.mul(2.2))).mul(0.5).add(0.5);
    const waterBase = mix(color(0x061a29), color(0x184644), shallow);
    waterMat.colorNode = mix(waterBase, color(0x9fbdb0), foamBand.mul(shallow).mul(0.35));
    waterMat.positionNode = positionLocal.add(vec3(0.0, 0.0, wave));
    const sea = addMesh(this.islandGroup, new THREE.PlaneGeometry(178, 178, 64, 64), waterMat, 0, 0.11, -12, false, true);
    sea.rotation.x = -Math.PI / 2;

    this.buildLand();
    const lh = this.buildLighthouse();
    this.beaconLight = lh.light;
    this.beaconLampMat = lh.lamp;

    this.drawingTexture = new THREE.CanvasTexture(drawCanvas);
    this.drawingTexture.colorSpace = THREE.SRGBColorSpace;
    this.buildShelter(this.drawingTexture);
    this.buildStones();
    this.hammockMesh = this.buildHammock();

    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(
    container: HTMLElement,
    drawCanvas: HTMLCanvasElement,
    onTick: (delta: number) => void
  ): Promise<IlhaPausasScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.06 });
    return new IlhaPausasScene(container, studio, drawCanvas, onTick);
  }

  private buildLand(): void {
    const coast = new THREE.BufferGeometry();
    const parts: [number, number][] = [[0.01, 0.665], [0.53, 0.682], [0.83, 0.655], [0.94, 0.506], [1.01, 0.28], [1.12, -0.13]];
    const positions = [0, 0.66, 0];
    const colors: number[] = [];
    const ids: number[] = [];
    const c = new THREE.Color(0x687344);
    colors.push(c.r, c.g, c.b);
    const segments = 96;
    for (let ring = 0; ring < parts.length; ring++) {
      const [fraction, height] = parts[ring];
      for (let i = 0; i < segments; i++) {
        const angle = (i * Math.PI * 2) / segments;
        const r = coastline(angle) * fraction;
        const irregular = (0.017 + ring * 0.009) * Math.sin(angle * 17 + ring) + 0.022 * Math.cos(angle * 9);
        positions.push(Math.cos(angle) * r, height + irregular, Math.sin(angle) * r);
        c.setHex(ring < 3 ? 0x687746 : ring < 5 ? 0x777051 : 0x534c43);
        c.multiplyScalar(0.8 + 0.25 * Math.cos(i * 7.87 + ring) ** 2);
        colors.push(c.r, c.g, c.b);
        const next = (i + 1) % segments;
        const outer = 1 + ring * segments;
        if (ring === 0) ids.push(0, outer + next, outer + i);
        else ids.push(outer + i, outer - segments + i, outer + next, outer - segments + i, outer - segments + next, outer + next);
      }
    }
    coast.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    coast.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    coast.setIndex(ids);
    coast.computeVertexNormals();
    addMesh(this.islandGroup, coast, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 0, 0, 0, false, true);

    const rock = new THREE.IcosahedronGeometry(1, 2);
    const rp = rock.getAttribute('position');
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
      const jagged = 1 + 0.16 * Math.sin(x * 10 + z * 7) * Math.cos(y * 9 - z * 8);
      rp.setXYZ(i, x * jagged, y * jagged, z * jagged);
    }
    rock.computeVertexNormals();
    const instMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 });
    const shore = new THREE.InstancedMesh(rock, instMat, 86);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < shore.count; i++) {
      const angle = i * 2.39996;
      const r = coastline(angle) - 0.13 + 0.23 * Math.sin(i * 2.3);
      dummy.position.set(Math.cos(angle) * r, 0.22 + 0.17 * Math.sin(i * 2.97) ** 2, Math.sin(angle) * r);
      const size = 0.135 + 0.32 * Math.cos(i * 1.89) ** 4;
      dummy.scale.set(size * 1.16, size * 0.83, size);
      dummy.rotation.set(i * 0.7, i, i * 2.2);
      dummy.updateMatrix();
      shore.setMatrixAt(i, dummy.matrix);
      shore.setColorAt(i, c.setHSL(0.067 + 0.037 * Math.sin(i) ** 2, 0.1 + 0.15 * Math.cos(i) ** 2, 0.29 + 0.16 * Math.sin(i * 0.6) ** 2));
    }
    shore.castShadow = true;
    shore.receiveShadow = true;
    this.islandGroup.add(shore);

    const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.021, 0.154, 3), instMat, 600);
    for (let i = 0; i < tufts.count; i++) {
      const angle = i * 2.39996;
      const r = 1.53 + 0.78 * Math.sin(i * 7.81) ** 2;
      dummy.position.set(Math.cos(angle) * r, 0.68, Math.sin(angle) * r);
      dummy.scale.setScalar(0.35 + 0.6 * Math.sin(i * 3.71) ** 2);
      dummy.rotation.set(0.35 * Math.sin(i), i, 0.28 * Math.cos(i * 2.1));
      dummy.updateMatrix();
      tufts.setMatrixAt(i, dummy.matrix);
      tufts.setColorAt(i, c.setHSL(0.18 + 0.065 * Math.sin(i * 4) ** 2, 0.32, 0.2 + 0.14 * Math.sin(i) ** 2));
    }
    tufts.receiveShadow = true;
    this.islandGroup.add(tufts);
  }

  private buildLighthouse(): { light: THREE.PointLight; lamp: THREE.MeshStandardMaterial } {
    const tower = new THREE.Group();
    tower.position.set(-1.1, 0.66, -0.38);
    this.islandGroup.add(tower);
    const stone = new THREE.MeshStandardMaterial({ color: 0xd4c9b1, roughness: 0.9 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x8d7964, roughness: 0.85 });
    const copper = createMetalNodeMaterial(0xb95d3d, 0.48, 0.68);
    const brass = createMetalNodeMaterial(0xd8ae66, 0.35, 0.85);
    addMesh(tower, createProfile([[0, 0], [0.48, 0], [0.48, 0.16], [0.45, 0.22], [0.36, 1.65], [0.37, 1.72], [0, 1.72]], 36), stone, 0, 0, 0);
    addMesh(tower, createProfile([[0, 1.64], [0.37, 1.64], [0.49, 1.72], [0.49, 1.81], [0.46, 1.83], [0, 1.83]], 36), trim, 0, 0, 0);
    const lamp = new THREE.MeshStandardMaterial({ color: 0xffe1a1, emissive: 0xffa33c, emissiveIntensity: 1.35, roughness: 0.31 });
    addMesh(tower, new THREE.SphereGeometry(0.139, 24, 16), lamp, 0, 2.03, 0, false, false);
    addMesh(tower, createProfile([[0, 2.28], [0.36, 2.28], [0.37, 2.315], [0.3, 2.34], [0.19, 2.44], [0.062, 2.54], [0, 2.57]], 24), copper, 0, 0, 0);
    addMesh(tower, new THREE.SphereGeometry(0.047, 16, 12), brass, 0, 2.59, 0);
    const light = new THREE.PointLight(0xffb265, 2.3, 5.2);
    light.position.set(0, 2.06, 0.01);
    tower.add(light);
    return { light, lamp };
  }

  private buildShelter(drawingTexture: THREE.CanvasTexture): void {
    const oak = createWoodNodeMaterial(0xa17247, 0x7c5330, 0.72);
    const trim = createWoodNodeMaterial(0x6e4a32, 0x4f3220, 0.77);
    const tile = new THREE.MeshStandardMaterial({ color: 0xa85b43, roughness: 0.85 });
    const cabin = new THREE.Group();
    cabin.position.set(1.05, 0.66, -0.34);
    cabin.rotation.y = -0.28;
    this.islandGroup.add(cabin);
    addMesh(cabin, createRoundedBox(1.19, 0.065, 1.16, 0.025), trim, 0, 0.032, 0);
    addMesh(cabin, new THREE.BoxGeometry(0.97, 0.82, 0.84), oak, 0, 0.48, 0);
    for (const sign of [-1, 1]) {
      const roof = addMesh(cabin, createRoundedBox(0.73, 0.063, 1.16, 0.025), tile, sign * 0.292, 0.966, 0);
      roof.rotation.z = sign * -0.47;
    }
    const warmGlass = new THREE.MeshStandardMaterial({ color: 0xffd89a, emissive: 0xf0a244, emissiveIntensity: 0.96 });
    addMesh(cabin, createRoundedBox(0.222, 0.318, 0.028, 0.013), warmGlass, 0.228, 0.491, 0.464, false, false);

    // Drawing table
    addMesh(this.islandGroup, createRoundedBox(0.81, 0.077, 0.56, 0.027), oak, 0.94, 1.032, 1.11);
    const drawing = addMesh(this.islandGroup, new THREE.PlaneGeometry(0.47, 0.248), new THREE.MeshStandardMaterial({ map: drawingTexture, color: 0xfff3d6, roughness: 0.92 }), 0.97, 1.072, 1.12, false, true);
    drawing.rotation.x = -Math.PI / 2;
  }

  private buildStones(): void {
    const configs = [
      { size: [0.35, 0.14, 0.3], basePos: new THREE.Vector3(-0.91, 0.815, 1.47), stackY: 0.798 },
      { size: [0.28, 0.12, 0.25], basePos: new THREE.Vector3(-1.49, 0.785, 1.05), stackY: 1.057 },
      { size: [0.22, 0.1, 0.2], basePos: new THREE.Vector3(-1.36, 0.763, 1.65), stackY: 1.273 },
      { size: [0.15, 0.08, 0.14], basePos: new THREE.Vector3(-0.47, 0.741, 1.66), stackY: 1.454 },
    ];
    this.stones = configs.map((cfg, idx) => {
      const geo = new THREE.SphereGeometry(1, 16, 12);
      geo.scale(cfg.size[0], cfg.size[1], cfg.size[2]);
      const mat = new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x55504a : 0x6e6862, roughness: 0.85 });
      const m = addMesh(this.islandGroup, geo, mat, cfg.basePos.x, cfg.basePos.y, cfg.basePos.z);
      return { mesh: m, basePos: cfg.basePos.clone(), stackPos: new THREE.Vector3(-1.13, cfg.stackY, 1.35) };
    });
  }

  private buildHammock(): THREE.Mesh {
    const g = new THREE.Group();
    g.position.set(0.66, 0.64, -1.39);
    this.islandGroup.add(g);
    const bark = createWoodNodeMaterial(0x6c4c32, 0x4c3320, 0.85);
    for (const x of [-0.63, 0.81]) {
      addBeam(g, [x, 0, 0], [x - 0.12, 1.48, -0.06], 0.15, 0.16, bark);
    }
    const textile = new THREE.PlaneGeometry(1.41, 0.53, 24, 10);
    const tv = textile.getAttribute('position');
    for (let i = 0; i < tv.count; i++) {
      const x = tv.getX(i), across = tv.getY(i);
      const taper = Math.sin(Math.PI * (x / 1.41 + 0.5));
      tv.setXYZ(i, x, 0.83 - taper * (0.33 - 1.7 * across ** 2), across * taper);
    }
    textile.computeVertexNormals();
    const linen = new THREE.MeshPhysicalMaterial({ color: 0xd4c09a, roughness: 0.97, sheen: 0.9, side: THREE.DoubleSide });
    return addMesh(g, textile, linen, 0.09, 0, 0);
  }

  public frameScene(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.studio.setSize(w, h);
  }

  public syncState(state: IlhaPausasState): void {
    const target = this.cameraTargets[state.activeSpot];
    this.targetCamPos.copy(target.pos);
    this.targetCamLook.copy(target.look);

    this.stones.forEach((st, idx) => {
      st.mesh.position.copy(idx < state.stackedStones ? st.stackPos : st.basePos);
    });

    const { intensity } = getBreathPhase(state.breathingTime);
    const activeIntensity = state.breathing && !this.reducedMotion ? intensity : 0.38;
    this.beaconLight.intensity = 1.45 + activeIntensity * 3.15;
    this.beaconLampMat.emissiveIntensity = 0.92 + activeIntensity * 0.95;
  }

  public markDrawingDirty(): void {
    this.drawingTexture.needsUpdate = true;
  }

  public setQuality(q: QualityLevel): void {
    this.studio.setQuality(q);
  }

  private animate = (now = performance.now()): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
    const delta = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;

    if (!this.reducedMotion) {
      this.waveTime += delta * 0.85;
      this.timeUniform.value = this.waveTime;
      this.hammockMesh.rotation.z = Math.sin(this.waveTime * 0.72) * 0.027;
    }

    this.onTick(delta);
    const smoothing = this.reducedMotion ? 1 : 1 - Math.exp(-delta * 5.2);
    this.camera.position.lerp(this.targetCamPos, smoothing);
    this.currentLook.lerp(this.targetCamLook, smoothing);
    this.visibleLook.copy(this.currentLook);
    this.camera.lookAt(this.visibleLook);

    this.studio.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.onResizeBound);
    disposeObject3D(this.scene);
    this.drawingTexture.dispose();
    this.studio.dispose();
  }
}

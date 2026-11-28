import * as THREE from 'three';
import {
  createMetalNodeMaterial,
  createStudioRenderer,
  createWoodNodeMaterial,
  type QualityLevel,
  type StudioRendererHandle,
} from '../../../shared/webgpu-tsl';
import { addBeam, addMesh, createProfile, createRoundedBox, disposeObject3D } from '../../../shared/geometry';
import { ROUTES, type CarId, type EstacaoState } from '../game/state';

interface CarHandle {
  group: THREE.Group;
  door: THREE.Group;
  wheels: THREE.Mesh[];
}

interface PassengerHandle {
  figure: THREE.Group;
  legs: THREE.Group[];
}

function addSign(parent: THREE.Object3D, text: string, width: number, x: number, y: number, z: number, mat: THREE.Material): void {
  addMesh(parent, createRoundedBox(width, 0.36, 0.09, 0.03), mat, x, y, z);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 100;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e5cfaa';
  ctx.fillRect(0, 0, 512, 100);
  ctx.strokeStyle = '#675135';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 502, 90);
  ctx.font = 'bold 52px Georgia';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#30483a';
  ctx.fillText(text, 256, 52, 456);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  addMesh(parent, new THREE.PlaneGeometry(width - 0.075, 0.285), new THREE.MeshStandardMaterial({ map, roughness: 0.82 }), x, y, z + 0.048, false, true);
}

export class EstacaoScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private station: THREE.Group;
  private train: THREE.Group;
  private cars = new Map<CarId, CarHandle>();
  private passenger: PassengerHandle;
  private origin = new THREE.Vector3(0.28, 0.4, 1.38);
  private boarding: { time: number; car: CarHandle; path: THREE.CatmullRomCurve3 } | undefined;
  private mobileFocus = 0;
  private focus = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private reducedMotion = false;
  private paused = false;
  private animId = 0;
  private lastFrame = performance.now();
  private disposed = false;
  private onBoardingComplete: () => void;
  private onResizeBound: () => void;

  private constructor(container: HTMLElement, studio: StudioRendererHandle, onBoardingComplete: () => void) {
    this.container = container;
    this.studio = studio;
    this.onBoardingComplete = onBoardingComplete;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdaceb3);
    this.scene.fog = new THREE.FogExp2(0xc9b298, 0.062);
    this.camera = new THREE.PerspectiveCamera(41, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 55);

    this.scene.add(new THREE.HemisphereLight(0xf6ead6, 0x3b3228, 0.68));
    const sun = new THREE.DirectionalLight(0xffdfa8, 2.1);
    sun.position.set(-6.0, 6.7, 3.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.normalBias = 0.018;
    this.scene.add(sun);

    this.station = new THREE.Group();
    this.scene.add(this.station);

    const oak = createWoodNodeMaterial(0xa5784a, 0x7e5530, 0.58);
    const walnut = createWoodNodeMaterial(0x7e5439, 0x573724, 0.66);
    const green = createMetalNodeMaterial(0x395748, 0.48, 0.4);
    const brass = createMetalNodeMaterial(0xb28a52, 0.35, 0.84);
    const steel = createMetalNodeMaterial(0x4d493f, 0.42, 0.83);
    const rubber = new THREE.MeshStandardMaterial({ color: 0x3e3a31, roughness: 0.87 });
    const plaster = new THREE.MeshStandardMaterial({ color: 0x9e8a73, roughness: 0.91 });
    const lampGlass = new THREE.MeshStandardMaterial({ color: 0xffdeaa, emissive: 0xffb661, emissiveIntensity: 1.08, roughness: 0.4 });

    // Instanced platform pavers & sleepers
    const floor = new THREE.InstancedMesh(new THREE.BoxGeometry(0.53, 0.09, 0.409), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }), 240);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < floor.count; i++) {
      const x = i % 24;
      const z = Math.floor(i / 24);
      dummy.position.set((x - 11.5) * 0.538 + (z % 2) * 0.264, 0.355, -0.39 + z * 0.418);
      dummy.updateMatrix();
      floor.setMatrixAt(i, dummy.matrix);
      floor.setColorAt(i, tint.setHSL(0.079 + 0.027 * Math.sin(i) ** 2, 0.17, 0.53 + 0.2 * Math.sin(i * 1.74) ** 2));
    }
    floor.receiveShadow = true;
    this.station.add(floor);
    addMesh(this.station, new THREE.BoxGeometry(13, 0.34, 4.2), plaster, 0, 0.14, 1.5, false, true);
    addMesh(this.station, new THREE.BoxGeometry(23, 0.09, 9), new THREE.MeshStandardMaterial({ color: 0x5c554b, roughness: 0.95 }), 0, -0.045, -2.5, false, true);

    const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.092, 0.04, 1.21), walnut, 69);
    for (let i = 0; i < sleepers.count; i++) {
      sleepers.setMatrixAt(i, dummy.matrix.makeTranslation((i - 34) * 0.25, 0.024, -1.16));
    }
    sleepers.receiveShadow = true;
    this.station.add(sleepers);
    for (const z of [-0.813, -1.51]) {
      addMesh(this.station, new THREE.BoxGeometry(20, 0.08, 0.063), steel, 0, 0.076, z, false, true);
      addMesh(this.station, new THREE.BoxGeometry(20, 0.022, 0.083), steel, 0, 0.118, z, false, true);
    }

    // Arched canopy ribs
    const arc = (t: number): [number, number] => [-4.9 + 9.8 * t, 2.53 + 2.21 * Math.sin(Math.PI * t) ** 0.83];
    for (const z of [-3.48, -1.56, 0.38, 2.3, 4.24]) {
      const pts = Array.from({ length: 25 }, (_, i) => {
        const [x, y] = arc(i / 24);
        return new THREE.Vector3(x, y, z);
      });
      addMesh(this.station, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 42, 0.077, 10, false), green, 0, 0, 0);
      for (const x of [-4.9, 4.9]) {
        addMesh(this.station, createProfile([[0, 0.39], [0.15, 0.39], [0.15, 0.48], [0.075, 0.62], [0.075, 2.37], [0.123, 2.51], [0, 2.61]], 20), green, x, 0, z);
      }
    }
    addSign(this.station, 'Estação das Trocas', 2.98, -0.42, 3.07, -0.21, walnut);

    // Train cars
    this.train = new THREE.Group();
    this.train.position.set(0, 0.61, -1.16);
    this.station.add(this.train);
    ROUTES.forEach((r, i) => {
      this.cars.set(r.id, this.createCar((i - 1) * 1.78, r.tint, r.title, oak, walnut, steel, brass, rubber, lampGlass));
    });

    this.passenger = this.createPassenger([0x576c47, 0xa97a4c]);
    this.passenger.figure.position.copy(this.origin);

    const visitor = this.createPassenger([0xd9bd91, 0x8d493c]);
    visitor.figure.position.set(-0.77, 0.4, 2.4);
    visitor.figure.rotation.y = 0.29;

    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(container: HTMLElement, onBoardingComplete: () => void): Promise<EstacaoScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.08 });
    return new EstacaoScene(container, studio, onBoardingComplete);
  }

  private createCar(
    xPos: number,
    tint: number,
    title: string,
    oak: THREE.Material,
    walnut: THREE.Material,
    steel: THREE.Material,
    brass: THREE.Material,
    rubber: THREE.Material,
    lampGlass: THREE.Material
  ): CarHandle {
    const car = new THREE.Group();
    car.position.x = xPos;
    this.train.add(car);
    const cloth = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.91, sheen: 0.8 });
    const roof = new THREE.MeshPhysicalMaterial({ color: 0xc8b497, roughness: 0.87, sheen: 0.54 });
    addMesh(car, createRoundedBox(1.57, 0.11, 0.84, 0.036), steel, 0, -0.218, 0);
    addMesh(car, createRoundedBox(1.67, 0.21, 0.9, 0.09), roof, 0, 0.83, 0);
    for (const x of [-0.753, 0.753]) addMesh(car, createRoundedBox(0.115, 0.86, 0.82, 0.045), cloth, x, 0.323, 0);
    addMesh(car, createRoundedBox(1.55, 0.88, 0.065, 0.025), cloth, 0, 0.327, -0.385);
    addMesh(car, createRoundedBox(1.57, 0.19, 0.105, 0.035), cloth, 0, 0.653, 0.388);
    for (const x of [-0.53, 0.52]) {
      addMesh(car, createRoundedBox(0.515, 0.73, 0.076, 0.03), cloth, x, 0.235, 0.378);
      addMesh(car, createRoundedBox(0.267, 0.258, 0.031, 0.012), lampGlass, x, 0.316, 0.46, false, false);
    }
    addSign(car, title, 0.89, 0, 0.65, 0.419, walnut);

    const door = new THREE.Group();
    door.position.set(-0.256, -0.104, 0.446);
    car.add(door);
    addMesh(door, createRoundedBox(0.48, 0.662, 0.06, 0.024), oak, 0.241, 0.317, 0);
    addMesh(door, new THREE.SphereGeometry(0.028, 14, 10), brass, 0.439, 0.28, 0.057);

    const wheels: THREE.Mesh[] = [];
    for (const x of [-0.48, 0.48]) {
      for (const z of [-0.349, 0.349]) {
        const w = addMesh(car, new THREE.CylinderGeometry(0.137, 0.137, 0.1, 20), rubber, x, -0.357, z);
        w.rotation.x = Math.PI / 2;
        wheels.push(w);
      }
    }
    addBeam(car, [-0.866, -0.16, 0], [-0.7, -0.16, 0], 0.035, 0.035, steel);
    addBeam(car, [0.7, -0.16, 0], [0.866, -0.16, 0], 0.035, 0.035, steel);
    return { group: car, door, wheels };
  }

  private createPassenger(colors: [number, number]): PassengerHandle {
    const figure = new THREE.Group();
    this.station.add(figure);
    const knit = new THREE.MeshPhysicalMaterial({ color: colors[0], roughness: 0.91, sheen: 0.85 });
    const cloth = new THREE.MeshStandardMaterial({ color: colors[1], roughness: 0.88 });
    const wood = createWoodNodeMaterial(0xd6a477, 0xb88558, 0.62);
    addMesh(figure, createRoundedBox(0.235, 0.274, 0.167, 0.07), knit, 0, 0.307, 0);
    addMesh(figure, new THREE.SphereGeometry(0.122, 24, 16), wood, 0, 0.544, 0);
    const legs: THREE.Group[] = [];
    for (const x of [-0.068, 0.068]) {
      const leg = new THREE.Group();
      leg.position.set(x, 0.205, 0);
      figure.add(leg);
      addMesh(leg, createRoundedBox(0.081, 0.145, 0.078, 0.025), cloth, 0, -0.065, 0);
      legs.push(leg);
    }
    return { figure, legs };
  }

  public startBoarding(carId: CarId): void {
    const car = this.cars.get(carId);
    if (!car) return;
    const x = car.group.position.x;
    this.boarding = {
      time: 0,
      car,
      path: new THREE.CatmullRomCurve3([
        this.origin.clone(),
        new THREE.Vector3(x, 0.4, 0.53),
        new THREE.Vector3(x, 0.4, -0.48),
        new THREE.Vector3(x, 0.473, -0.66),
        new THREE.Vector3(x, 0.5, -0.92),
      ]),
    };
  }

  public syncState(state: EstacaoState): void {
    this.paused = state.paused;
    const small = window.matchMedia?.('(max-width: 768px) and (orientation: portrait)').matches;
    const desired = small && state.selectedCar ? (this.cars.get(state.selectedCar)?.group.position.x ?? 0) : 0.97;
    this.mobileFocus = desired;
  }

  public frameScene(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    const small = window.matchMedia?.('(max-width: 768px) and (orientation: portrait)').matches;
    this.camera.position.set(small ? 0.1 : -0.2, small ? 2.15 : 2.49, small ? 6.96 : 6.18);
    this.camera.updateProjectionMatrix();
    this.studio.setSize(w, h);
  }

  public setQuality(q: QualityLevel): void {
    this.studio.setQuality(q);
  }

  private animate = (now = performance.now()): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
    const delta = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;
    if (this.paused) return;

    const small = window.matchMedia?.('(max-width: 768px) and (orientation: portrait)').matches;
    this.focus.set(this.mobileFocus, small ? 1.47 : 1.65, -0.19);
    this.camera.lookAt(this.focus);

    if (this.boarding) {
      this.boarding.time += delta;
      const t = this.boarding.time;
      const u = THREE.MathUtils.clamp((t - 0.18) / 1.04, 0, 1);
      this.boarding.car.door.rotation.y = -0.5 * Math.PI * Math.min(1, t / 0.24, Math.max(0, (1.5 - t) / 0.24));
      this.passenger.figure.position.copy(this.boarding.path.getPointAt(u));
      this.boarding.path.getTangentAt(u, this.direction);
      this.passenger.figure.rotation.y = Math.atan2(-this.direction.x, -this.direction.z);
      this.passenger.legs.forEach((leg, i) => {
        leg.rotation.x = this.reducedMotion ? 0 : 0.39 * Math.sin(t * 27 + i * Math.PI);
      });
      this.passenger.figure.visible = u < 1;
      this.train.position.x = t > 1.5 ? Math.min(2.8, (t - 1.5) ** 2 * 8.0) : 0;
      for (const car of this.cars.values()) {
        for (const w of car.wheels) w.rotation.y = -this.train.position.x / 0.137;
      }
      if (t > 2.08) {
        this.train.position.x = 0;
        this.boarding.car.door.rotation.y = 0;
        for (const car of this.cars.values()) for (const w of car.wheels) w.rotation.y = 0;
        this.passenger.figure.position.copy(this.origin);
        this.passenger.figure.rotation.y = 0;
        this.passenger.legs.forEach((leg) => { leg.rotation.x = 0; });
        this.passenger.figure.visible = true;
        this.boarding = undefined;
        this.onBoardingComplete();
      }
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

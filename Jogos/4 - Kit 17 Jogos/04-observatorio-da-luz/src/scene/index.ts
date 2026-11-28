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
import { type AtmospherePreset, type ObservatorioState, type PanelSettings } from '../game/state';

interface DeskSlider {
  key: 'intensity' | 'warmth';
  min: number;
  max: number;
  track: THREE.Mesh;
  knob: THREE.Mesh;
}

interface OpticalPanelHandle {
  panel: THREE.Group;
  glass: THREE.MeshPhysicalMaterial;
  finish: THREE.MeshPhysicalMaterial;
  light: THREE.SpotLight;
}

function kelvinToColor(k: number): THREE.Color {
  const temp = k / 100;
  let r: number;
  let g: number;
  let b: number;
  if (temp <= 66) {
    r = 255;
    g = Math.min(255, Math.max(0, 99.47 * Math.log(temp) - 161.12));
    b = temp <= 19 ? 0 : Math.min(255, Math.max(0, 138.51 * Math.log(temp - 10) - 305.04));
  } else {
    r = Math.min(255, Math.max(0, 329.69 * Math.pow(temp - 60, -0.133)));
    g = Math.min(255, Math.max(0, 288.12 * Math.pow(temp - 60, -0.075)));
    b = 255;
  }
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

function createPaintedSky() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const presets: Record<AtmospherePreset, [string, string, string, string]> = {
    sunset: ['#626b8b', '#c58273', '#ffc081', '#b8977d'],
    dawn: ['#697d97', '#d5a7a1', '#ffdaaf', '#b5afa0'],
    diffuse: ['#8299a3', '#b5c4c7', '#e1dcce', '#bfc7b7'],
    night: ['#14223b', '#27374f', '#635b72', '#505367'],
  };
  const update = (preset: AtmospherePreset) => {
    const palette = presets[preset];
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    [0, 0.47, 0.62, 1].forEach((stop, i) => gradient.addColorStop(stop, palette[i]));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 256);
    if (preset !== 'diffuse') {
      const x = preset === 'dawn' ? 337 : 178;
      const y = preset === 'night' ? 107 : 153;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, 90);
      halo.addColorStop(0, preset === 'night' ? '#ede1d3aa' : '#fff1becd');
      halo.addColorStop(1, '#ffd19b00');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 512, 256);
      ctx.beginPath();
      ctx.arc(x, y, preset === 'night' ? 5 : 10, 0, 2 * Math.PI);
      ctx.fillStyle = preset === 'night' ? '#e5dcd2' : '#fff0ca';
      ctx.fill();
    }
    texture.needsUpdate = true;
  };
  update('sunset');
  return { texture, update };
}

export class ObservatorioScene {
  private container: HTMLElement;
  private studio: StudioRendererHandle;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private greenhouse: THREE.Group;
  private mainLight: THREE.DirectionalLight;
  private ambientLight: THREE.HemisphereLight;
  private lampLight: THREE.PointLight;
  private sky: ReturnType<typeof createPaintedSky>;
  private blindSlats: { A: THREE.Mesh[]; B: THREE.Mesh[] } = { A: [], B: [] };
  private panelA: OpticalPanelHandle;
  private panelB: OpticalPanelHandle;
  private prismGroup: THREE.Group;
  private prism: THREE.Mesh;
  private dispersionGroup: THREE.Group;
  private beamRays: THREE.Mesh[] = [];
  private deskSliders: DeskSlider[] = [];
  private animId = 0;
  private time = 0;
  private paused = false;
  private reducedMotion = false;
  private needsRender = true;
  private disposed = false;
  private activeSlider: DeskSlider | undefined;
  private onResizeBound: () => void;

  private constructor(
    container: HTMLElement,
    studio: StudioRendererHandle,
    onDeskSliderChange: (key: 'intensity' | 'warmth', value: number) => void
  ) {
    this.container = container;
    this.studio = studio;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2d1b18);
    this.scene.fog = new THREE.FogExp2(0x2d1b18, 0.032);

    this.camera = new THREE.PerspectiveCamera(40, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 55);
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.ambientLight = new THREE.HemisphereLight(0xf6e6d0, 0x2c241d, 0.72);
    this.scene.add(this.ambientLight);

    this.mainLight = new THREE.DirectionalLight(0xffdcb8, 2.4);
    this.mainLight.position.set(-6.8, 4.35, -1.9);
    this.mainLight.castShadow = true;
    this.mainLight.shadow.mapSize.set(1536, 1536);
    this.mainLight.shadow.normalBias = 0.021;
    this.scene.add(this.mainLight);

    this.greenhouse = new THREE.Group();
    this.scene.add(this.greenhouse);

    const oak = createWoodNodeMaterial(0x9f6843, 0x7b4c2e, 0.58);
    const walnut = createWoodNodeMaterial(0x6b422d, 0x4b2c1d, 0.70);
    const brass = createMetalNodeMaterial(0xc19b5f, 0.30, 0.88);
    const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xd1b792, roughness: 0.53, clearcoat: 0.24 });

    // Instanced oak floor
    const floor = new THREE.InstancedMesh(new THREE.BoxGeometry(9.7, 0.11, 0.232), oak, 37);
    const plank = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < floor.count; i++) {
      plank.position.set(0, -0.055, -0.96 + (i - 18) * 0.24);
      plank.updateMatrix();
      floor.setMatrixAt(i, plank.matrix);
      floor.setColorAt(i, c.setRGB(0.74 + 0.2 * Math.sin(i * 2.71) ** 2, 0.7 + 0.2 * Math.sin(i * 2.71) ** 2, 0.64 + 0.22 * Math.sin(i * 2.71) ** 2));
    }
    floor.receiveShadow = true;
    this.greenhouse.add(floor);

    this.sky = createPaintedSky();
    addMesh(this.greenhouse, new THREE.PlaneGeometry(50, 22), new THREE.MeshBasicMaterial({ map: this.sky.texture, toneMapped: false, fog: false }), 0, 5.7, -27, false, false);

    // Instanced foliage outside glazing
    const crown = new THREE.SphereGeometry(1, 12, 8);
    const foliage = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ roughness: 0.96 }), 320);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < 16; i++) {
      const x = (i - 7.5) * 1.5;
      const z = -7.0 - (i % 4) * 1.3;
      const h = 1.5 + Math.abs(Math.sin(i * 1.87)) * 4.2;
      addBeam(this.greenhouse, [x, -0.2, z], [x + 0.15, h - 0.2, z], 0.1, 0.12, walnut, false);
      for (let j = 0; j < 20 && idx < foliage.count; j++) {
        const angle = j * 2.39996 + i;
        const spread = 0.25 + Math.sin(j * 1.9) ** 2;
        dummy.position.set(x + Math.sin(angle) * spread, h + Math.sin(j * 1.9) * 0.85, z + Math.cos(angle) * spread);
        dummy.scale.set(0.42, 0.48, 0.42);
        dummy.rotation.set(j, angle, i);
        dummy.updateMatrix();
        foliage.setMatrixAt(idx, dummy.matrix);
        foliage.setColorAt(idx++, c.setHSL(0.2 + 0.08 * Math.sin(i + j) ** 2, 0.26, 0.2 + 0.12 * Math.cos(i + j) ** 2));
      }
    }
    this.greenhouse.add(foliage);

    // Greenhouse structure & glazing
    const back = -4.6;
    const eaves = 3.6;
    const ridge = 5.08;
    const side = 4.65;
    const glaze = new THREE.MeshPhysicalMaterial({ color: 0xb0c3ae, side: THREE.DoubleSide, roughness: 0.2, metalness: 0.15, transparent: true, opacity: 0.09, depthWrite: false });
    const pane = new THREE.PlaneGeometry(2.26, 3.18);
    for (let bay = 0; bay < 4; bay++) {
      const left = -side + (bay * side) / 2;
      addMesh(this.greenhouse, pane, glaze, left + side / 4, 1.83, back - 0.02, false, false);
      addBeam(this.greenhouse, [left, 0.02, back], [left, eaves, back], 0.17, 0.19, walnut);
      addBeam(this.greenhouse, [left, eaves, back], [left + side / 2, eaves, back], 0.18, 0.19, walnut);
    }
    addBeam(this.greenhouse, [side, 0.02, back], [side, eaves, back], 0.18, 0.19, walnut);
    addBeam(this.greenhouse, [0, ridge, back], [0, ridge, 2.15], 0.2, 0.2, walnut);

    // Blinds
    const slatGeo = createRoundedBox(3, 0.042, 0.17, 0.015);
    for (let i = 0; i < 15; i++) {
      const bladeA = addMesh(this.greenhouse, slatGeo, oak, -3.85, 1.1 + i * 0.157, -2.25);
      bladeA.rotation.order = 'YXZ';
      bladeA.rotation.y = Math.PI / 2;
      this.blindSlats.A.push(bladeA);
      const bladeB = addMesh(this.greenhouse, slatGeo, oak, 3.85, bladeA.position.y, -2.25);
      bladeB.rotation.order = 'YXZ';
      bladeB.rotation.y = -Math.PI / 2;
      this.blindSlats.B.push(bladeB);
    }

    // Workbench table
    const tablePts: [number, number][] = [[0, 1.1], [1.45, 1.1], [1.55, 1.07], [1.55, 0.99], [1.4, 0.96], [0, 0.96]];
    const tableGeo = createProfile(tablePts.reverse(), 64);
    addMesh(this.greenhouse, tableGeo, oak, 0, 0.04, 0);
    addMesh(this.greenhouse, new THREE.CylinderGeometry(1.33, 1.28, 0.095, 48), walnut, 0, 0.957, 0);

    // Warm desk lamp
    const lamp = new THREE.Group();
    lamp.position.set(-2.56, 1.3, -1.43);
    this.greenhouse.add(lamp);
    addMesh(lamp, createProfile([[0, 0], [0.16, 0], [0.18, 0.04], [0.1, 0.35], [0, 0.35]], 24), ceramic, 0, 0, 0);
    this.lampLight = new THREE.PointLight(0xffc487, 4.5, 4.2, 2);
    this.lampLight.position.y = 0.3;
    lamp.add(this.lampLight);

    // Optical panels A & B
    this.panelA = this.buildOpticalPanel(-0.73, 0x39817c, brass);
    this.panelB = this.buildOpticalPanel(0.73, 0xc57623, brass);

    // Central TSL glass prism + dispersion rays
    this.prismGroup = new THREE.Group();
    this.prismGroup.position.set(0, 1.14, 0.14);
    addMesh(this.prismGroup, new THREE.CylinderGeometry(0.16, 0.18, 0.04, 24), brass, 0, 0, 0);
    const prismGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.4, 3, 1);
    const prismMat = createGlassNodeMaterial(0xe8f2ed, 0.05, 1.48);
    this.prism = new THREE.Mesh(prismGeo, prismMat);
    this.prism.position.set(0, 0.225, 0);
    this.prismGroup.add(this.prism);

    this.dispersionGroup = new THREE.Group();
    this.dispersionGroup.position.set(0, 0.25, 0);
    const rainbow = [0xff0044, 0xff7700, 0xffdd00, 0x00cc44, 0x0099ff, 0x7700ee];
    rainbow.forEach((col, i) => {
      const geo = new THREE.PlaneGeometry(0.04, 1.4);
      geo.translate(0, 0.7, 0);
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const ray = new THREE.Mesh(geo, mat);
      ray.rotation.x = Math.PI / 2;
      ray.rotation.z = (i - 2.5) * 0.08 + Math.PI;
      this.dispersionGroup.add(ray);
      this.beamRays.push(ray);
    });
    this.prismGroup.add(this.dispersionGroup);
    this.greenhouse.add(this.prismGroup);

    // Physical desk sliders
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x775d40, roughness: 0.76 });
    const knobMat = new THREE.MeshStandardMaterial({ color: 0xddba81, roughness: 0.46 });
    const sliderDefs: Array<{ key: 'intensity' | 'warmth'; min: number; max: number; z: number }> = [
      { key: 'intensity', min: 0, max: 100, z: 0.78 },
      { key: 'warmth', min: 2200, max: 6500, z: 0.965 },
    ];
    this.deskSliders = sliderDefs.map(({ key, min, max, z }) => {
      const track = addMesh(this.greenhouse, createRoundedBox(0.43, 0.012, 0.04, 0.004), trackMat, 0.08, 1.184, z, false, true);
      const knob = addMesh(this.greenhouse, new THREE.CylinderGeometry(0.033, 0.035, 0.018, 24), knobMat, 0.08, 1.201, z);
      return { key, min, max, track, knob };
    });

    this.setupPointerSliders(onDeskSliderChange);
    this.onResizeBound = () => this.frameScene();
    window.addEventListener('resize', this.onResizeBound);
    this.frameScene();
    this.animate();
  }

  public static async create(
    container: HTMLElement,
    onDeskSliderChange: (key: 'intensity' | 'warmth', value: number) => void
  ): Promise<ObservatorioScene> {
    const studio = await createStudioRenderer(container, { toneMappingExposure: 1.14 });
    return new ObservatorioScene(container, studio, onDeskSliderChange);
  }

  private buildOpticalPanel(x: number, tint: number, brass: THREE.Material): OpticalPanelHandle {
    const panel = new THREE.Group();
    panel.position.set(x, 1.14, -0.1);
    this.greenhouse.add(panel);
    const glass = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.16, metalness: 0.16, clearcoat: 0.8, transparent: true, opacity: 0.72, depthWrite: false });
    const finish = new THREE.MeshPhysicalMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.32, roughness: 0.35, metalness: 0.12 });
    addMesh(panel, createRoundedBox(0.71, 1.0, 0.047, 0.018), finish, 0, 0.66, -0.041, false, true);
    addMesh(panel, createRoundedBox(0.71, 1.0, 0.026, 0.01), glass, 0, 0.66, 0.001, false, false);
    for (const sign of [-1, 1]) {
      addMesh(panel, createRoundedBox(0.05, 1.07, 0.071, 0.018), brass, sign * 0.369, 0.66, 0);
      addMesh(panel, createRoundedBox(0.735, 0.05, 0.071, 0.018), brass, 0, 0.66 + sign * 0.51, 0);
    }
    const light = new THREE.SpotLight(tint, 8, 3.8, Math.PI / 3.3, 0.72, 2);
    light.position.set(0, 0.48, 0.12);
    light.target.position.set(0, -0.17, 1.18);
    panel.add(light, light.target);
    return { panel, glass, finish, light };
  }

  private setupPointerSliders(onDeskSliderChange: (key: 'intensity' | 'warmth', value: number) => void): void {
    const canvas = this.studio.canvas;
    canvas.style.touchAction = 'none';
    const pointer = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2);
    const hitPoint = new THREE.Vector3();

    const setRay = (ev: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2);
      raycaster.setFromCamera(pointer, this.camera);
    };
    const drag = (ev: PointerEvent) => {
      if (!this.activeSlider) return;
      setRay(ev);
      if (!raycaster.ray.intersectPlane(plane, hitPoint)) return;
      const frac = THREE.MathUtils.clamp((hitPoint.x - 0.08) / 0.39 + 0.5, 0, 1);
      const val = Math.round(this.activeSlider.min + frac * (this.activeSlider.max - this.activeSlider.min));
      onDeskSliderChange(this.activeSlider.key, val);
    };
    canvas.addEventListener('pointerdown', (ev) => {
      setRay(ev);
      const hit = raycaster.intersectObjects(this.deskSliders.flatMap((s) => [s.track, s.knob]))[0];
      this.activeSlider = this.deskSliders.find((s) => s.track === hit?.object || s.knob === hit?.object);
      if (this.activeSlider) {
        canvas.setPointerCapture(ev.pointerId);
        drag(ev);
      }
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (this.activeSlider && canvas.hasPointerCapture(ev.pointerId)) drag(ev);
    });
    canvas.addEventListener('lostpointercapture', () => {
      this.activeSlider = undefined;
    });
  }

  public frameScene(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    const narrow = window.matchMedia?.('(max-width: 768px) and (orientation: portrait)').matches;
    if (narrow) {
      this.camera.position.set(0, 2.58, 4.65);
      this.camera.lookAt(0, 1.36, -0.04);
    } else {
      this.camera.position.set(0.43, 2.75, 5.15);
      this.camera.lookAt(0.98, 1.56, -0.25);
    }
    this.camera.updateProjectionMatrix();
    this.studio.setSize(w, h);
    this.needsRender = true;
  }

  public syncState(state: ObservatorioState): void {
    const applyPanel = (p: OpticalPanelHandle, s: PanelSettings, tint: number, blend: number) => {
      const strength = s.intensity / 100;
      const c = kelvinToColor(s.warmth).lerp(new THREE.Color(tint), blend);
      p.light.color.copy(c);
      p.light.intensity = strength * 4.2;
      p.glass.color.copy(c);
      p.finish.color.copy(c).multiplyScalar(0.72);
      p.finish.emissive.copy(c);
      p.finish.emissiveIntensity = strength * 0.7;
      p.panel.rotation.y = THREE.MathUtils.degToRad(s.angle);
      return strength;
    };
    const intA = applyPanel(this.panelA, state.A, 0x216d69, 0.8);
    const intB = applyPanel(this.panelB, state.B, 0xdc851a, 0.61);

    (['A', 'B'] as const).forEach((ch) => {
      const rad = THREE.MathUtils.degToRad(state[ch].blinds);
      this.blindSlats[ch].forEach((slat) => { slat.rotation.x = rad; });
    });

    const cur = state.channel === 'B' ? state.B : state.A;
    this.deskSliders.forEach((s) => {
      s.knob.position.x = 0.08 + 0.39 * ((cur[s.key] - s.min) / (s.max - s.min) - 0.5);
    });

    this.prismGroup.visible = state.prismActive;
    const total = (intA + intB) * 0.5;
    this.dispersionGroup.visible = state.prismActive && total > 0.1;
    this.beamRays.forEach((ray) => {
      (ray.material as THREE.MeshBasicMaterial).opacity = Math.min(0.65, total * 0.35);
    });

    this.sky.update(state.preset);
    const bgMap: Record<AtmospherePreset, number> = { sunset: 0x2d1b18, night: 0x0e141d, dawn: 0x302322, diffuse: 0x221f1d };
    (this.scene.background as THREE.Color).setHex(bgMap[state.preset]);
    (this.scene.fog as THREE.FogExp2).color.setHex(bgMap[state.preset]);
    this.mainLight.intensity = { sunset: 2.55, dawn: 1.85, diffuse: 1.28, night: 0.5 }[state.preset];
    this.lampLight.intensity = state.preset === 'night' ? 10 : 4.5;
    this.studio.renderer.toneMappingExposure = state.reducedBrightness ? 0.68 : 1.14;
    this.needsRender = true;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) this.needsRender = true;
  }

  public setQuality(q: QualityLevel): void {
    this.studio.setQuality(q);
    this.needsRender = true;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);
    if (this.paused || (this.reducedMotion && !this.needsRender)) return;
    this.needsRender = false;
    if (!this.reducedMotion) {
      this.time += 0.008;
      this.prism.rotation.y = -0.49 + this.time * 0.2;
      this.dispersionGroup.rotation.y = this.time * 0.2;
    }
    this.studio.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.onResizeBound);
    disposeObject3D(this.scene);
    this.sky.texture.dispose();
    this.studio.dispose();
  }
}

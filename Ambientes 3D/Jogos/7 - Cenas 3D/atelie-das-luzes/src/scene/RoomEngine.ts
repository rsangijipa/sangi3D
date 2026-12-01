import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CozyAudioEngine } from './audio';
import { SceneEffects } from './effects';
import { buildFixtures, type FixturesBundle } from './fixtures';
import { PBRMaterialLibrary } from './pbr';
import {
  buildCozyRoomEnvironment,
  CozyRenderPipeline,
  detectQuality,
} from './renderPipeline';
import { buildCozyRoom, type CozyRoomBuild } from './room';
import {
  ATMOSPHERE_PRESETS,
  CAMERA_VIEWPOINTS,
  INITIAL_LAMPS,
  LIGHT_COLORS,
  type AtmosphereId,
  type AtmospherePreset,
  type EnginePublicState,
  type LampId,
  type LampState,
  type QualityTier,
  type RoomSnapshot,
  type SensorySettings,
  type ViewpointId,
} from './types';

function nextFrameSafe(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(done);
    window.setTimeout(done, 80); // Never hangs if tab is backgrounded
  });
}

function cloneLamps(src: Record<LampId, LampState>): Record<LampId, LampState> {
  const out = {} as Record<LampId, LampState>;
  for (const id of Object.keys(src) as LampId[]) {
    out[id] = { ...src[id] };
  }
  return out;
}

export class RoomEngine {
  private container: HTMLElement;
  private onStateChange: (state: EnginePublicState) => void;
  private onProgress: (pct: number, message: string) => void;

  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private pipeline!: CozyRenderPipeline;
  private pbr!: PBRMaterialLibrary;
  private room!: CozyRoomBuild;
  private fixtures!: FixturesBundle;
  private effects!: SceneEffects;
  private audio = new CozyAudioEngine();

  // Primary lighting rig
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private ambientLight!: THREE.AmbientLight;
  private windowRectLight: THREE.RectAreaLight | null = null;
  private windowFillLight: THREE.DirectionalLight | null = null;
  private envTexture: THREE.Texture | null = null;

  // Quality & lifecycle
  private detectedQuality: QualityTier = 'equilibrada';
  private effectiveQuality: QualityTier = 'equilibrada';
  private isSoftwareGl = false;
  private disposed = false;
  private paused = false;
  private inViewport = true;
  private contextLost = false;
  private rafId = 0;
  private timerId = 0;

  // Application state
  private atmosphere: AtmosphereId = 'sunset';
  private lamps: Record<LampId, LampState> = cloneLamps(INITIAL_LAMPS);
  private selectedLampId: LampId | null = null;
  private hoveredLabel: string | null = null;
  private activeViewpoint: ViewpointId | null = 'overview';
  private history: RoomSnapshot[] = [];
  private statusMessage = 'Toque em uma luminária ou interruptor para experimentar a luz.';

  private settings: SensorySettings = {
    ambientVolume: 0.45,
    sfxVolume: 0.6,
    muted: false,
    brightnessCap: 0.92,
    reduceParticles: false,
    reduceMotion: false,
    voiceGuidance: false,
    contemplativeMode: false,
    quality: 'auto',
  };

  // Smooth atmosphere interpolation (~3.5s calm transitions)
  private atmoTransition = {
    active: false,
    elapsed: 0,
    duration: 3.4,
    from: ATMOSPHERE_PRESETS.sunset,
    to: ATMOSPHERE_PRESETS.sunset,
  };
  private curSunColor = new THREE.Color('#ffaa5e');
  private curHemiSky = new THREE.Color('#c7a4c4');
  private curHemiGround = new THREE.Color('#543b2a');
  private curAmbientColor = new THREE.Color('#7a5c54');
  private curFogColor = new THREE.Color('#3a2c2b');
  private curShaftColor = new THREE.Color('#ffc27e');
  private curSunPos = new THREE.Vector3(-9.5, 4.2, -1.8);
  private curLift = new THREE.Vector3(0.008, 0.004, 0.002);
  private curGain = new THREE.Vector3(1.03, 1.0, 0.96);
  private curShaftOpacity = 0.24;
  private curRainStrength = 0;
  private curExposure = 1.04;
  private curSaturation = 1.04;
  private curContrast = 1.03;

  // Smooth camera flight
  private cameraFlight: {
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  } = {
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
  };

  // Interaction & raycasting (pre-allocated helpers for zero GC in loop)
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private pointerDownHit: { actionType: string; targetId: string; label: string } | null = null;
  private isDraggingDimmer = false;
  private dimmerDragStartX = 0;
  private dimmerDragStartVal = 0.8;
  private lastHoverRaycast = 0;
  private clock = new THREE.Clock();
  private elapsedTime = 0;
  private lastFrameTs = performance.now();
  private shadowRefreshTimer = 0;

  // Reusable scratch math objects
  private readonly _tmpColor = new THREE.Color();
  private readonly _tmpVec = new THREE.Vector3();
  private readonly _tmpLift = new THREE.Vector3();
  private readonly _tmpGain = new THREE.Vector3();

  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: SensorySettings,
    onStateChange: (state: EnginePublicState) => void,
    onProgress: (pct: number, message: string) => void,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onStateChange = onStateChange;
    this.onProgress = onProgress;
  }

  public async init(): Promise<void> {
    this.onProgress(12, 'Preparando a madeira e o gesso do ateliê…');
    await nextFrameSafe();
    if (this.disposed) return;

    const probe = detectQuality();
    this.detectedQuality = probe.detected;
    this.isSoftwareGl = probe.isSoftwareGl;
    this.effectiveQuality =
      this.settings.quality === 'auto' ? this.detectedQuality : this.settings.quality;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#221c1a');
    this.scene.fog = new THREE.FogExp2('#3a2c2b', 0.014);

    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.12, 60);
    const ov = CAMERA_VIEWPOINTS.overview;
    this.camera.position.set(...ov.position);

    this.pipeline = new CozyRenderPipeline(
      this.container,
      this.scene,
      this.camera,
      this.effectiveQuality,
      this.isSoftwareGl,
    );

    this.onProgress(34, 'Tecendo as texturas de linho, cerâmica e latão…');
    await nextFrameSafe();
    if (this.disposed) return;

    const maxAniso = this.pipeline.renderer.capabilities.getMaxAnisotropy();
    this.pbr = new PBRMaterialLibrary(maxAniso, this.effectiveQuality === 'cinema');

    this.room = buildCozyRoom(this.pbr);
    this.scene.add(this.room.group);

    this.onProgress(58, 'Instalando luminárias, abajures e interruptores…');
    await nextFrameSafe();
    if (this.disposed) return;

    const allowSecondaryShadows =
      !this.isSoftwareGl && this.effectiveQuality !== 'leve';
    this.fixtures = buildFixtures(this.pbr, allowSecondaryShadows);
    this.scene.add(this.fixtures.group);

    this.effects = new SceneEffects(this.effectiveQuality === 'cinema');
    this.scene.add(this.effects.group);

    this.setupMainLights();
    this.applyPresetImmediate(this.atmosphere);
    this.regenerateEnvironment();
    this.syncDimmerKnobFromLamps();

    this.onProgress(82, 'Afinando as sombras macias e reflexos…');
    await nextFrameSafe();
    if (this.disposed) return;

    // Pre-compile shaders cleanly before the first frame (skip on software WebGL)
    if (!this.isSoftwareGl) {
      try {
        if (typeof this.pipeline.renderer.compileAsync === 'function') {
          await this.pipeline.renderer.compileAsync(this.scene, this.camera);
        } else {
          this.pipeline.renderer.compile(this.scene, this.camera);
        }
      } catch {
        // Fallback smoothly if compileAsync isn't supported
      }
    }

    if (this.disposed) return;

    this.setupControls();
    this.bindEvents();
    this.audio.updateVolumes(
      this.settings.ambientVolume,
      this.settings.sfxVolume,
      this.settings.muted,
    );
    this.audio.setVoiceEnabled(this.settings.voiceGuidance);

    this.pipeline.refreshShadows();
    this.emitState();
    this.onProgress(100, 'Tudo pronto para explorar.');

    this.clock.start();
    this.lastFrameTs = performance.now();
    this.scheduleNextTick();
  }

  private setupMainLights(): void {
    // Primary directional sun/moon light entering through the left mullioned window
    this.sunLight = new THREE.DirectionalLight('#ffaa5e', 4.8);
    this.sunLight.position.set(-9.5, 4.2, -1.8);
    this.sunLight.target.position.set(0.3, 0.4, 0.1);
    this.scene.add(this.sunLight.target);

    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      const mapSize = this.effectiveQuality === 'cinema' ? 2048 : 1024;
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      this.sunLight.shadow.camera.near = 2.0;
      this.sunLight.shadow.camera.far = 20.0;
      this.sunLight.shadow.camera.left = -4.2;
      this.sunLight.shadow.camera.right = 4.2;
      this.sunLight.shadow.camera.top = 3.6;
      this.sunLight.shadow.camera.bottom = -3.2;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.024;
      this.sunLight.shadow.radius = 3.6;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }
    this.scene.add(this.sunLight);

    // Warm/cool balanced hemisphere fill
    this.hemiLight = new THREE.HemisphereLight('#c7a4c4', '#543b2a', 0.34);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight('#7a5c54', 0.16);
    this.scene.add(this.ambientLight);

    // Single RectAreaLight covering the entire window opening in Cinema only;
    // cheap soft directional fill in Equilibrada / Leve.
    this.rebuildWindowFillLight();
  }

  private rebuildWindowFillLight(): void {
    if (this.windowRectLight) {
      this.scene.remove(this.windowRectLight);
      this.windowRectLight = null;
    }
    if (this.windowFillLight) {
      this.scene.remove(this.windowFillLight);
      this.windowFillLight = null;
    }

    const preset = ATMOSPHERE_PRESETS[this.atmosphere];
    if (this.effectiveQuality === 'cinema' && !this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const rect = new THREE.RectAreaLight(
        preset.windowGlowColor,
        preset.windowGlowIntensity * 1.3,
        2.3,
        1.8,
      );
      rect.position.set(-3.08, 1.72, -0.35);
      rect.lookAt(0.5, 1.2, -0.35);
      this.scene.add(rect);
      this.windowRectLight = rect;
    } else {
      const fill = new THREE.DirectionalLight(
        preset.windowGlowColor,
        preset.windowGlowIntensity * 0.32,
      );
      fill.position.set(-4.0, 1.9, -0.35);
      this.scene.add(fill);
      this.windowFillLight = fill;
    }
  }

  private regenerateEnvironment(): void {
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    const preset = ATMOSPHERE_PRESETS[this.atmosphere];
    // Compute average warm interior glow from active lamps
    let activeSum = 0;
    const warmBlend = new THREE.Color('#ffb563');
    let blended = false;
    for (const id of Object.keys(this.lamps) as LampId[]) {
      const l = this.lamps[id];
      if (l.on) {
        activeSum += l.intensity;
        if (!blended) {
          warmBlend.set(l.color);
          blended = true;
        } else {
          warmBlend.lerp(this._tmpColor.set(l.color), 0.3);
        }
      }
    }
    const interiorNorm = Math.min(1, activeSum / 4.2);

    this.envTexture = buildCozyRoomEnvironment(
      this.pipeline.renderer,
      preset.windowGlowColor,
      preset.windowGlowIntensity * this.settings.brightnessCap,
      `#${warmBlend.getHexString()}`,
      interiorNorm * this.settings.brightnessCap,
    );
    this.scene.environment = this.envTexture;
  }

  private setupControls(): void {
    this.controls = new OrbitControls(this.camera, this.pipeline.renderer.domElement);
    this.controls.target.set(...CAMERA_VIEWPOINTS.overview.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.8;
    this.controls.panSpeed = 0.55;
    this.controls.minDistance = 1.25;
    this.controls.maxDistance = 4.95;
    this.controls.minPolarAngle = 0.32;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minAzimuthAngle = -Math.PI * 0.32;
    this.controls.maxAzimuthAngle = Math.PI * 0.78;

    this.controls.addEventListener('start', () => {
      // Stop scripted flight immediately so camera never fights user gesture
      this.cameraFlight.active = false;
      this.activeViewpoint = null;
      this.audio.unlock();
    });
    this.controls.update();
  }

  private clampCameraInsideRoom(): void {
    // Keep camera comfortably inside walls, floor, and ceiling
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -2.55, 2.85);
    this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 0.55, 2.95);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -2.15, 3.65);

    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -2.6, 2.4);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.35, 2.5);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -2.65, 1.4);
  }

  private bindEvents(): void {
    const dom = this.pipeline.renderer.domElement;

    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      this.pipeline.setSize(this.container.clientWidth, this.container.clientHeight);
    });
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.inViewport = entries[0]?.isIntersecting ?? true;
        if (this.inViewport && !this.paused && !document.hidden) {
          this.clock.getDelta();
        }
      },
      { threshold: 0.05 },
    );
    this.intersectionObserver.observe(this.container);
  }

  private updateNDC(e: PointerEvent): void {
    const rect = this.pipeline.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastInteractive(): {
    actionType: string;
    targetId: string;
    label: string;
  } | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObject(this.fixtures.group, true);
    for (const hit of hits) {
      const info = hit.object.userData?.interactive as
        | { actionType: string; targetId: string; label: string }
        | undefined;
      if (info) return info;
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.updateNDC(e);
    const hit = this.raycastInteractive();
    this.pointerDownHit = hit;

    if (hit && hit.actionType === 'dimmer') {
      // Begin direct rotary dimmer drag (disable orbit while dragging dial)
      this.isDraggingDimmer = true;
      this.controls.enabled = false;
      this.dimmerDragStartX = e.clientX;
      this.dimmerDragStartVal = this.getAverageLampIntensity();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDraggingDimmer) {
      const dx = e.clientX - this.dimmerDragStartX;
      const nextVal = THREE.MathUtils.clamp(this.dimmerDragStartVal + dx / 180, 0.2, 1.0);
      this.applyMasterDimmer(nextVal, false);
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return; // Throttle hover raycast
    this.lastHoverRaycast = now;

    this.updateNDC(e);
    const hit = this.raycastInteractive();
    const dom = this.pipeline.renderer.domElement;

    if (hit) {
      dom.style.cursor = 'pointer';
      if (this.hoveredLabel !== hit.label) {
        this.hoveredLabel = hit.label;
        this.emitState();
      }
      if (hit.actionType === 'lamp') {
        const rig = this.fixtures.lamps[hit.targetId as LampId];
        if (rig) {
          this.effects.setHighlight(
            true,
            rig.highlightPos,
            rig.highlightRadius,
            this.lamps[rig.id].color,
          );
        }
      } else {
        this.updateSelectionHighlight();
      }
    } else {
      dom.style.cursor = 'grab';
      if (this.hoveredLabel !== null) {
        this.hoveredLabel = null;
        this.emitState();
      }
      this.updateSelectionHighlight();
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.isDraggingDimmer) {
      this.isDraggingDimmer = false;
      this.controls.enabled = true;
      const moved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y,
      );
      if (moved < 8) {
        // Simple tap on dimmer cycles pleasant intensity steps (35% -> 65% -> 100%)
        this.pushHistory();
        const cur = this.getAverageLampIntensity();
        const next = cur < 0.5 ? 0.68 : cur < 0.85 ? 1.0 : 0.35;
        this.applyMasterDimmer(next, true);
      } else {
        this.audio.playDimmerTick(this.getAverageLampIntensity());
        this.setStatus(
          `Dimmer ajustado para ${Math.round(this.getAverageLampIntensity() * 100)}%.`,
        );
      }
      this.pointerDownHit = null;
      return;
    }

    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moved < 9 && this.pointerDownHit) {
      const hit = this.pointerDownHit;
      if (hit.actionType === 'lamp') {
        const lampId = hit.targetId as LampId;
        this.selectAndToggleLamp(lampId);
      } else if (hit.actionType === 'switch') {
        this.triggerWallSwitch(hit.targetId as 'pendant' | 'sconce' | 'master');
      }
    }
    this.pointerDownHit = null;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.emitState();
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.pipeline.rebuildPipeline(this.effectiveQuality);
    this.regenerateEnvironment();
    this.pipeline.refreshShadows();
    this.emitState();
  };

  private handleVisibilityChange = (): void => {
    this.paused = document.hidden;
    if (!this.paused) {
      this.clock.getDelta();
      this.lastFrameTs = performance.now();
    }
  };

  // =========================================================================
  // INTERACTIVE ROOM ACTIONS
  // =========================================================================

  private pushHistory(): void {
    const snap: RoomSnapshot = {
      atmosphere: this.atmosphere,
      lamps: {} as RoomSnapshot['lamps'],
    };
    for (const id of Object.keys(this.lamps) as LampId[]) {
      snap.lamps[id] = {
        on: this.lamps[id].on,
        intensity: this.lamps[id].intensity,
        color: this.lamps[id].color,
      };
    }
    this.history.push(snap);
    if (this.history.length > 30) {
      this.history.shift();
    }
  }

  private updateSelectionHighlight(): void {
    if (this.selectedLampId) {
      const rig = this.fixtures.lamps[this.selectedLampId];
      if (rig) {
        this.effects.setHighlight(
          true,
          rig.highlightPos,
          rig.highlightRadius,
          this.lamps[this.selectedLampId].color,
        );
        return;
      }
    }
    this.effects.setHighlight(false);
  }

  private getAverageLampIntensity(): number {
    const ids = Object.keys(this.lamps) as LampId[];
    let sum = 0;
    for (const id of ids) sum += this.lamps[id].intensity;
    return sum / ids.length;
  }

  private syncDimmerKnobFromLamps(): void {
    this.fixtures.setDimmerAngle(this.getAverageLampIntensity());
  }

  private setStatus(msg: string, speakText?: string): void {
    this.statusMessage = msg;
    if (speakText) this.audio.speak(speakText);
    this.emitState();
  }

  private selectAndToggleLamp(id: LampId): void {
    this.pushHistory();
    const lamp = this.lamps[id];
    lamp.on = !lamp.on;
    this.selectedLampId = id;

    const rig = this.fixtures.lamps[id];
    rig.onTogglePulse?.();

    if (id === 'tableLamp') {
      this.audio.playPullChain(lamp.on);
    } else {
      this.audio.playSwitchClick(lamp.on);
    }

    this.updateSelectionHighlight();
    this.pipeline.refreshShadows();
    const verb = lamp.on ? 'acendeu' : 'apagou';
    this.setStatus(
      `${lamp.name} ${verb}. Ajuste a força ou escolha uma cor na barra abaixo.`,
      `${lamp.name} ${verb}.`,
    );
  }

  public selectLamp(id: LampId | null): void {
    this.audio.unlock();
    this.selectedLampId = id;
    this.updateSelectionHighlight();
    if (id) {
      const lamp = this.lamps[id];
      this.setStatus(`${lamp.name} selecionada. ${lamp.description}.`);
    } else {
      this.emitState();
    }
  }

  public toggleLamp(id: LampId): void {
    this.audio.unlock();
    this.pushHistory();
    const lamp = this.lamps[id];
    lamp.on = !lamp.on;
    this.fixtures.lamps[id].onTogglePulse?.();
    if (id === 'tableLamp') {
      this.audio.playPullChain(lamp.on);
    } else {
      this.audio.playSwitchClick(lamp.on);
    }
    this.pipeline.refreshShadows();
    const verb = lamp.on ? 'acesa' : 'apagada';
    this.setStatus(`${lamp.name} agora está ${verb}.`, `${lamp.name} ${verb}.`);
  }

  public setLampIntensity(id: LampId, intensity: number): void {
    this.audio.unlock();
    const clamped = THREE.MathUtils.clamp(intensity, 0.15, 1.0);
    const lamp = this.lamps[id];
    lamp.intensity = clamped;
    if (!lamp.on) lamp.on = true;
    this.syncDimmerKnobFromLamps();
    this.pipeline.refreshShadows();
    this.emitState();
  }

  public commitLampAdjustment(): void {
    this.audio.playDimmerTick(
      this.selectedLampId
        ? this.lamps[this.selectedLampId].intensity
        : this.getAverageLampIntensity(),
    );
  }

  public setLampColor(id: LampId, hex: string): void {
    this.audio.unlock();
    this.pushHistory();
    const lamp = this.lamps[id];
    lamp.color = hex;
    if (!lamp.on) lamp.on = true;

    const colorIdx = Math.max(
      0,
      LIGHT_COLORS.findIndex((c) => c.hex.toLowerCase() === hex.toLowerCase()),
    );
    const colorOption = LIGHT_COLORS[colorIdx];
    this.audio.playWarmChime(colorIdx);
    this.updateSelectionHighlight();
    this.regenerateEnvironment();
    this.setStatus(
      `${lamp.name} com brilho ${colorOption?.label.toLowerCase() ?? 'suave'}.`,
      `${lamp.name} cor ${colorOption?.label ?? 'nova'}.`,
    );
  }

  public triggerWallSwitch(sw: 'pendant' | 'sconce' | 'master'): void {
    this.audio.unlock();
    this.pushHistory();

    if (sw === 'pendant' || sw === 'sconce') {
      const lamp = this.lamps[sw];
      lamp.on = !lamp.on;
      this.fixtures.lamps[sw].onTogglePulse?.();
      this.audio.playSwitchClick(lamp.on);
      this.pipeline.refreshShadows();
      this.setStatus(
        `Interruptor acionado: ${lamp.name} ${lamp.on ? 'acesa' : 'apagada'}.`,
        `${lamp.name} ${lamp.on ? 'acesa' : 'apagada'}.`,
      );
      return;
    }

    // Master switch toggles all room lights together smoothly
    const ids = Object.keys(this.lamps) as LampId[];
    const anyOn = ids.some((k) => this.lamps[k].on);
    const nextState = !anyOn;
    for (const id of ids) {
      this.lamps[id].on = nextState;
    }
    this.audio.playSwitchClick(nextState);
    this.regenerateEnvironment();
    this.pipeline.refreshShadows();
    this.setStatus(
      nextState
        ? 'Todas as luzes do ateliê acenderam suavemente.'
        : 'Todas as luzes foram apagadas. Observe a luz natural da janela.',
      nextState ? 'Todas as luzes acesas.' : 'Todas as luzes apagadas.',
    );
  }

  private applyMasterDimmer(level: number, withSound: boolean): void {
    const ids = Object.keys(this.lamps) as LampId[];
    for (const id of ids) {
      this.lamps[id].intensity = level;
      if (!this.lamps[id].on) this.lamps[id].on = true;
    }
    this.fixtures.setDimmerAngle(level);
    this.pipeline.refreshShadows();
    if (withSound) {
      this.audio.playDimmerTick(level);
      this.setStatus(`Dimmer giratório: brilho em ${Math.round(level * 100)}%.`);
    } else {
      this.emitState();
    }
  }

  public setAtmosphere(id: AtmosphereId): void {
    this.audio.unlock();
    if (this.atmosphere === id && !this.atmoTransition.active) return;
    this.pushHistory();

    const currentSnapshot: AtmospherePreset = {
      ...ATMOSPHERE_PRESETS[this.atmosphere],
      sunColor: `#${this.curSunColor.getHexString()}`,
      sunIntensity: this.sunLight.intensity / Math.max(0.2, this.settings.brightnessCap),
      sunPosition: [this.curSunPos.x, this.curSunPos.y, this.curSunPos.z],
      hemiSky: `#${this.curHemiSky.getHexString()}`,
      hemiGround: `#${this.curHemiGround.getHexString()}`,
      hemiIntensity: this.hemiLight.intensity / Math.max(0.2, this.settings.brightnessCap),
      ambientColor: `#${this.curAmbientColor.getHexString()}`,
      ambientIntensity:
        this.ambientLight.intensity / Math.max(0.2, this.settings.brightnessCap),
      skyTop: `#${this.effects.skyUniforms.uTopColor.value.getHexString()}`,
      skyMid: `#${this.effects.skyUniforms.uMidColor.value.getHexString()}`,
      skyHorizon: `#${this.effects.skyUniforms.uHorizonColor.value.getHexString()}`,
      sunDiscColor: `#${this.effects.skyUniforms.uSunColor.value.getHexString()}`,
      starStrength: this.effects.skyUniforms.uStarStrength.value,
      shaftOpacity: this.curShaftOpacity,
      shaftColor: `#${this.curShaftColor.getHexString()}`,
      rainStrength: this.curRainStrength,
      exposure: this.curExposure,
      gradeLift: [this.curLift.x, this.curLift.y, this.curLift.z],
      gradeGain: [this.curGain.x, this.curGain.y, this.curGain.z],
      gradeSaturation: this.curSaturation,
      gradeContrast: this.curContrast,
      fogColor: `#${this.curFogColor.getHexString()}`,
      fogDensity: (this.scene.fog as THREE.FogExp2).density,
    };

    this.atmosphere = id;
    const nextPreset = ATMOSPHERE_PRESETS[id];
    this.atmoTransition = {
      active: true,
      elapsed: 0,
      duration: this.settings.reduceMotion ? 1.2 : 3.4,
      from: currentSnapshot,
      to: nextPreset,
    };

    this.audio.setAtmosphere(id);
    this.audio.playWarmChime(id === 'sunset' ? 1 : id === 'cozyNight' ? 0 : id === 'softMorning' ? 4 : 2);
    this.setStatus(`${nextPreset.label}: a iluminação se transforma suavemente.`, nextPreset.voiceIntro);
  }

  public focusLamp(id: LampId): void {
    const rig = this.fixtures.lamps[id];
    if (!rig) return;
    this.activeViewpoint = null;
    const focus = rig.focusPoint.clone();

    // Pick a comfortable viewing angle inside the room facing the lamp
    const dir = new THREE.Vector3(0.35, 0.28, 1.35);
    if (id === 'fairyLights') dir.set(1.65, -0.25, 0.75);
    else if (id === 'tableLamp') dir.set(-1.15, 0.25, 1.15);
    else if (id === 'floorLamp') dir.set(-1.35, 0.22, 1.45);
    else if (id === 'sconce') dir.set(0.45, -0.05, 1.55);
    else if (id === 'pendant') dir.set(1.25, -0.15, 1.85);
    else if (id === 'lantern') dir.set(0.82, 0.45, 0.92);

    this.cameraFlight.targetLook.copy(focus);
    this.cameraFlight.targetPos.copy(focus).add(dir);
    this.cameraFlight.active = true;
    this.emitState();
  }

  public goToViewpoint(id: ViewpointId): void {
    this.audio.unlock();
    const vp = CAMERA_VIEWPOINTS[id];
    this.activeViewpoint = id;
    this.cameraFlight.targetPos.set(...vp.position);
    this.cameraFlight.targetLook.set(...vp.target);
    this.cameraFlight.active = true;
    this.emitState();
  }

  public undo(): void {
    this.audio.unlock();
    const prev = this.history.pop();
    if (!prev) return;

    for (const id of Object.keys(this.lamps) as LampId[]) {
      this.lamps[id].on = prev.lamps[id].on;
      this.lamps[id].intensity = prev.lamps[id].intensity;
      this.lamps[id].color = prev.lamps[id].color;
    }
    this.syncDimmerKnobFromLamps();
    this.audio.playDimmerTick(0.5);

    if (prev.atmosphere !== this.atmosphere) {
      const targetAtmo = prev.atmosphere;
      this.atmosphere = targetAtmo;
      this.atmoTransition = {
        active: true,
        elapsed: 0,
        duration: 2.0,
        from: ATMOSPHERE_PRESETS[this.atmosphere],
        to: ATMOSPHERE_PRESETS[targetAtmo],
      };
      this.audio.setAtmosphere(targetAtmo);
    }

    this.updateSelectionHighlight();
    this.regenerateEnvironment();
    this.pipeline.refreshShadows();
    this.setStatus('Ação anterior desfeita.');
  }

  public resetRoom(): void {
    this.audio.unlock();
    this.pushHistory();
    this.lamps = cloneLamps(INITIAL_LAMPS);
    this.selectedLampId = null;
    this.syncDimmerKnobFromLamps();
    this.setAtmosphere('sunset');
    this.goToViewpoint('overview');
    this.updateSelectionHighlight();
    this.regenerateEnvironment();
    this.pipeline.refreshShadows();
    this.setStatus('Sala reiniciada para o entardecer acolhedor.', 'Sala reiniciada.');
  }

  public updateSettings(next: SensorySettings): void {
    const prevQuality = this.effectiveQuality;
    this.settings = { ...next };

    this.audio.updateVolumes(next.ambientVolume, next.sfxVolume, next.muted);
    this.audio.setVoiceEnabled(next.voiceGuidance);

    const desiredTier = next.quality === 'auto' ? this.detectedQuality : next.quality;
    if (desiredTier !== prevQuality) {
      this.effectiveQuality = desiredTier;
      this.pipeline.rebuildPipeline(desiredTier);
      this.rebuildWindowFillLight();
      this.pipeline.refreshShadows();
    }

    // Re-apply lighting brightness cap cleanly
    if (!this.atmoTransition.active) {
      this.applyPresetImmediate(this.atmosphere);
    }
    this.emitState();
  }

  public switchToLightQuality(): void {
    this.updateSettings({ ...this.settings, quality: 'leve' });
  }

  private applyPresetImmediate(id: AtmosphereId): void {
    const p = ATMOSPHERE_PRESETS[id];
    const cap = this.settings.brightnessCap;

    this.curSunColor.set(p.sunColor);
    this.curHemiSky.set(p.hemiSky);
    this.curHemiGround.set(p.hemiGround);
    this.curAmbientColor.set(p.ambientColor);
    this.curFogColor.set(p.fogColor);
    this.curShaftColor.set(p.shaftColor);
    this.curSunPos.set(...p.sunPosition);
    this.curLift.set(...p.gradeLift);
    this.curGain.set(...p.gradeGain);
    this.curShaftOpacity = p.shaftOpacity;
    this.curRainStrength = p.rainStrength;
    this.curExposure = p.exposure;
    this.curSaturation = p.gradeSaturation;
    this.curContrast = p.gradeContrast;

    this.sunLight.color.copy(this.curSunColor);
    this.sunLight.intensity = p.sunIntensity * cap;
    this.sunLight.position.copy(this.curSunPos);

    this.hemiLight.color.copy(this.curHemiSky);
    this.hemiLight.groundColor.copy(this.curHemiGround);
    this.hemiLight.intensity = p.hemiIntensity * cap;

    this.ambientLight.color.copy(this.curAmbientColor);
    this.ambientLight.intensity = p.ambientIntensity * cap;

    if (this.windowRectLight) {
      this.windowRectLight.color.set(p.windowGlowColor);
      this.windowRectLight.intensity = p.windowGlowIntensity * 1.3 * cap;
    }
    if (this.windowFillLight) {
      this.windowFillLight.color.set(p.windowGlowColor);
      this.windowFillLight.intensity = p.windowGlowIntensity * 0.32 * cap;
    }

    (this.scene.fog as THREE.FogExp2).color.copy(this.curFogColor);
    (this.scene.fog as THREE.FogExp2).density = p.fogDensity;

    const su = this.effects.skyUniforms;
    su.uTopColor.value.set(p.skyTop);
    su.uMidColor.value.set(p.skyMid);
    su.uHorizonColor.value.set(p.skyHorizon);
    su.uSunColor.value.set(p.sunDiscColor);
    su.uSunDir.value.copy(this.curSunPos).normalize();
    su.uStarStrength.value = p.starStrength;
  }

  private stepAtmosphereTransition(dt: number): void {
    if (!this.atmoTransition.active) return;

    this.atmoTransition.elapsed += dt;
    const rawT = Math.min(1, this.atmoTransition.elapsed / this.atmoTransition.duration);
    // Smooth cosine ease-in-out
    const t = 0.5 - 0.5 * Math.cos(rawT * Math.PI);
    const { from, to } = this.atmoTransition;
    const cap = this.settings.brightnessCap;

    this.curSunColor.set(from.sunColor).lerp(this._tmpColor.set(to.sunColor), t);
    this.sunLight.color.copy(this.curSunColor);
    this.sunLight.intensity =
      THREE.MathUtils.lerp(from.sunIntensity, to.sunIntensity, t) * cap;

    this.curSunPos
      .set(...from.sunPosition)
      .lerp(this._tmpVec.set(...to.sunPosition), t);
    this.sunLight.position.copy(this.curSunPos);

    this.curHemiSky.set(from.hemiSky).lerp(this._tmpColor.set(to.hemiSky), t);
    this.curHemiGround
      .set(from.hemiGround)
      .lerp(this._tmpColor.set(to.hemiGround), t);
    this.hemiLight.color.copy(this.curHemiSky);
    this.hemiLight.groundColor.copy(this.curHemiGround);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(from.hemiIntensity, to.hemiIntensity, t) * cap;

    this.curAmbientColor
      .set(from.ambientColor)
      .lerp(this._tmpColor.set(to.ambientColor), t);
    this.ambientLight.color.copy(this.curAmbientColor);
    this.ambientLight.intensity =
      THREE.MathUtils.lerp(from.ambientIntensity, to.ambientIntensity, t) * cap;

    const winCol = this._tmpColor
      .set(from.windowGlowColor)
      .lerp(new THREE.Color(to.windowGlowColor), t);
    const winInt = THREE.MathUtils.lerp(
      from.windowGlowIntensity,
      to.windowGlowIntensity,
      t,
    );
    if (this.windowRectLight) {
      this.windowRectLight.color.copy(winCol);
      this.windowRectLight.intensity = winInt * 1.3 * cap;
    }
    if (this.windowFillLight) {
      this.windowFillLight.color.copy(winCol);
      this.windowFillLight.intensity = winInt * 0.32 * cap;
    }

    this.curFogColor.set(from.fogColor).lerp(this._tmpColor.set(to.fogColor), t);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(this.curFogColor);
    fog.density = THREE.MathUtils.lerp(from.fogDensity, to.fogDensity, t);

    const su = this.effects.skyUniforms;
    su.uTopColor.value.set(from.skyTop).lerp(this._tmpColor.set(to.skyTop), t);
    su.uMidColor.value.set(from.skyMid).lerp(this._tmpColor.set(to.skyMid), t);
    su.uHorizonColor.value
      .set(from.skyHorizon)
      .lerp(this._tmpColor.set(to.skyHorizon), t);
    su.uSunColor.value
      .set(from.sunDiscColor)
      .lerp(this._tmpColor.set(to.sunDiscColor), t);
    su.uSunDir.value.copy(this.curSunPos).normalize();
    su.uStarStrength.value = THREE.MathUtils.lerp(
      from.starStrength,
      to.starStrength,
      t,
    );

    this.curShaftColor
      .set(from.shaftColor)
      .lerp(this._tmpColor.set(to.shaftColor), t);
    this.curShaftOpacity = THREE.MathUtils.lerp(
      from.shaftOpacity,
      to.shaftOpacity,
      t,
    );
    this.curRainStrength = THREE.MathUtils.lerp(
      from.rainStrength,
      to.rainStrength,
      t,
    );
    this.curExposure = THREE.MathUtils.lerp(from.exposure, to.exposure, t);
    this.curSaturation = THREE.MathUtils.lerp(
      from.gradeSaturation,
      to.gradeSaturation,
      t,
    );
    this.curContrast = THREE.MathUtils.lerp(
      from.gradeContrast,
      to.gradeContrast,
      t,
    );

    this._tmpLift.set(...to.gradeLift);
    this.curLift.set(...from.gradeLift).lerp(this._tmpLift, t);
    this._tmpGain.set(...to.gradeGain);
    this.curGain.set(...from.gradeGain).lerp(this._tmpGain, t);

    // Refresh shadows smoothly during sun motion
    this.pipeline.refreshShadows();

    if (rawT >= 1) {
      this.atmoTransition.active = false;
      this.regenerateEnvironment();
      this.pipeline.refreshShadows();
    }
  }

  // =========================================================================
  // MAIN RENDER LOOP (with Software WebGL fence-sync pacing)
  // =========================================================================

  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.pipeline.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timerId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.timerId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timerId = window.setTimeout(cb, 80);
      }
    };
    this.timerId = window.setTimeout(poll, 6);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterSoftwareDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    if (this.paused || !this.inViewport || this.contextLost) {
      this.timerId = window.setTimeout(() => this.scheduleNextTick(), 220);
      return;
    }

    const nowMs = performance.now();
    const frameMs = nowMs - this.lastFrameTs;
    this.lastFrameTs = nowMs;

    const dt = Math.min(Math.max(this.clock.getDelta(), 1 / 120), 0.1);
    this.elapsedTime += dt;

    // 1. Update smooth atmosphere transition
    this.stepAtmosphereTransition(dt);

    // 2. Update lamp fixtures, switches, pull-chain, pendulum, flame breath
    const fixtureShadowDirty = this.fixtures.update(
      dt,
      this.elapsedTime,
      this.lamps,
      this.settings.brightnessCap,
      this.settings.reduceMotion,
    );

    // 3. Exterior tree gentle wind + periodic shadow refresh when sun is strong
    this.room.treeWindUniform.value = this.settings.reduceMotion
      ? 0
      : this.elapsedTime;
    this.shadowRefreshTimer += dt;
    if (fixtureShadowDirty) {
      this.pipeline.refreshShadows();
    } else if (
      !this.settings.reduceMotion &&
      this.sunLight.intensity > 1.8 &&
      this.shadowRefreshTimer > 0.22
    ) {
      // Gentle leaf shadow shimmer at ~4.5Hz (very cheap, never per-frame)
      this.shadowRefreshTimer = 0;
      this.pipeline.refreshShadows();
    }

    // 4. Update GPU atmospheric effects
    this.effects.update(
      this.elapsedTime,
      this.curShaftOpacity * this.settings.brightnessCap,
      this.curShaftColor,
      this.curRainStrength,
      this.settings.reduceParticles,
      this.settings.reduceMotion,
      this.pipeline.getEffectivePixelRatio(),
    );

    // 5. Smooth camera viewpoint flight or calm contemplative drift
    if (this.cameraFlight.active) {
      const dampLambda = this.settings.reduceMotion ? 8.5 : 4.2;
      const a = 1 - Math.exp(-dampLambda * dt);
      this.camera.position.lerp(this.cameraFlight.targetPos, a);
      this.controls.target.lerp(this.cameraFlight.targetLook, a);
      if (
        this.camera.position.distanceTo(this.cameraFlight.targetPos) < 0.025 &&
        this.controls.target.distanceTo(this.cameraFlight.targetLook) < 0.025
      ) {
        this.cameraFlight.active = false;
      }
    } else if (this.settings.contemplativeMode && !this.settings.reduceMotion) {
      // Ultra-gentle contemplative sway around current orbit
      const swayX = Math.sin(this.elapsedTime * 0.16) * 0.0022;
      const swayY = Math.cos(this.elapsedTime * 0.11) * 0.0008;
      this.camera.position.x += swayX;
      this.camera.position.y += swayY;
    }

    this.controls.update();
    this.clampCameraInsideRoom();

    // 6. Update final grading uniforms and render
    this.pipeline.updateGrading({
      exposure: this.curExposure * (0.78 + this.settings.brightnessCap * 0.22),
      lift: this.curLift,
      gain: this.curGain,
      saturation: this.curSaturation,
      contrast: this.curContrast,
      time: this.elapsedTime,
      reduceMotion: this.settings.reduceMotion,
    });

    this.pipeline.renderFrame(frameMs, nowMs);
    this.scheduleNextTick();
  };

  private emitState(): void {
    this.onStateChange({
      atmosphere: this.atmosphere,
      lamps: cloneLamps(this.lamps),
      selectedLampId: this.selectedLampId,
      hoveredLabel: this.hoveredLabel,
      activeViewpoint: this.activeViewpoint,
      canUndo: this.history.length > 0,
      detectedQuality: this.detectedQuality,
      effectiveQuality: this.effectiveQuality,
      contextLost: this.contextLost,
      statusMessage: this.statusMessage,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timerId);

    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();

    if (this.pipeline) {
      const dom = this.pipeline.renderer.domElement;
      dom.removeEventListener('pointerdown', this.handlePointerDown);
      dom.removeEventListener('pointermove', this.handlePointerMove);
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }
    window.removeEventListener('pointerup', this.handlePointerUp);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.controls?.dispose();
    this.envTexture?.dispose();
    this.room?.dispose();
    this.fixtures?.dispose();
    this.effects?.dispose();
    this.pbr?.dispose();
    this.audio.dispose();
    this.pipeline?.dispose();
  }
}

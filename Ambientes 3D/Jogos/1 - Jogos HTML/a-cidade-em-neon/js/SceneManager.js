import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MaterialLibrary } from './MaterialLibrary.js';
import { ArchitectureLibrary } from './ArchitectureLibrary.js';
import { UrbanGenerator } from './UrbanGenerator.js';
import { LightingSystem } from './LightingSystem.js';
import { WeatherSystem } from './WeatherSystem.js';
import { PedestrianSystem } from './PedestrianSystem.js';
import { TrafficSystem } from './TrafficSystem.js';
import { AudioManager } from './AudioManager.js';
import { CameraManager } from './CameraManager.js';
import { UIManager } from './UIManager.js';

/**
 * SceneManager — Orchestrates WebGLRenderer, controlled UnrealBloomPass,
 * living urban systems, quality scaling, and Sangi3D bridge lifecycle.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.paused = Boolean(window.__SANGI_PAUSED__);
    this.disposed = false;
    this.rafId = null;
    this.lastTime = performance.now();
    this.usePost = true;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0b0f19, 0.024);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 140);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.mats = new MaterialLibrary();
    this.arch = new ArchitectureLibrary(this.mats);
    this.urban = new UrbanGenerator(this.scene, this.mats, this.arch);
    this.lighting = new LightingSystem(this.scene, this.urban);
    this.weather = new WeatherSystem(this.scene, this.urban.steamVents);
    this.pedestrians = new PedestrianSystem(this.scene);
    this.traffic = new TrafficSystem(this.scene);
    this.audio = new AudioManager();
    this.camMgr = new CameraManager(this.camera, this.canvas);

    this._initPostProcessing();
    this.ui = new UIManager(this);

    this.setQuality(window.__SANGI_QUALITY__ || 'auto');
    this._bindEvents();
    this._startLoop();
  }

  _initPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Controlled subtle bloom so architectural silhouettes remain crisp
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.26,
      0.35,
      0.82
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  setBloomStrength(val) {
    if (this.bloomPass) {
      this.bloomPass.strength = Math.max(0, Math.min(0.65, val));
    }
  }

  setQuality(level) {
    const q = level === 'auto'
      ? (window.innerWidth < 768 ? 'balanced' : 'high')
      : level;
    const dprCap = q === 'low' ? 1 : q === 'balanced' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.usePost = q !== 'low';
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  togglePause(force) {
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    this.audio.setPaused(this.paused);
    const btn = document.getElementById('btn-pause');
    if (btn) {
      btn.setAttribute('aria-pressed', String(this.paused));
      btn.textContent = this.paused ? 'Retomar' : 'Pausar';
    }
    if (!this.paused) this.lastTime = performance.now();
  }

  reset() {
    this.camMgr.cineTime = 0;
    this.camMgr.playerPos.set(-1.2, 0.16, 17);
    this.camMgr.setMode('cine');
    this.ui.syncCameraButtons('cine');
    this.lighting.setTimeOfDay('night');
    this.urban.setEstablishmentMode('all', 1.0);
  }

  capturePhoto() {
    this._renderFrame();
    try {
      const a = document.createElement('a');
      a.download = 'a-cidade-em-neon.png';
      a.href = this.canvas.toDataURL('image/png');
      a.click();
    } catch (e) {}
  }

  _renderFrame() {
    if (this.usePost && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  _bindEvents() {
    this._onResize = () => {
      if (this.disposed) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    };
    this._onVisibility = () => {
      if (document.hidden) this.togglePause(true);
      else if (!window.__SANGI_PAUSED__) this.togglePause(false);
    };
    this._onContextLost = (e) => {
      e.preventDefault();
      document.getElementById('error-overlay').hidden = false;
    };

    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibility);
    this.canvas.addEventListener('webglcontextlost', this._onContextLost);

    window.addEventListener('sangi:pause', () => this.togglePause(true));
    window.addEventListener('sangi:resume', () => this.togglePause(false));
    window.addEventListener('sangi:mute', (e) => {
      const m = e.detail && typeof e.detail.muted === 'boolean' ? e.detail.muted : !this.audio.muted;
      this.audio.setMuted(m);
    });
    window.addEventListener('sangi:reset', () => this.reset());
    window.addEventListener('sangi:quality', (e) => {
      if (e.detail?.quality) this.setQuality(e.detail.quality);
    });
    window.addEventListener('sangi:dispose', () => this.dispose());
  }

  _startLoop() {
    const tick = (now) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!this.paused) {
        this.camMgr.update(dt);
        this.weather.update(dt);
        this.pedestrians.update(dt);
        this.traffic.update(dt);
      }
      this._renderFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.camMgr.dispose();
    this.weather.dispose();
    this.mats.dispose();
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}

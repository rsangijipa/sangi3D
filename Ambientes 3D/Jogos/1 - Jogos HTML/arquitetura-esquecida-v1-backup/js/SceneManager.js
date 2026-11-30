import * as THREE from 'three';
import { MaterialLibrary } from './MaterialLibrary.js';
import { ArchitectureLibrary } from './ArchitectureLibrary.js';
import { UrbanGenerator } from './UrbanGenerator.js';
import { LightingSystem } from './LightingSystem.js';
import { VFXSystem } from './VFXSystem.js';
import { AudioManager } from './AudioManager.js';
import { CameraManager } from './CameraManager.js';
import { UIManager } from './UIManager.js';

/**
 * SceneManager — Orchestrates lifecycle, WebGLRenderer, quality scaling,
 * Sangi3D bridge events, visibility pause, and clean disposal.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.paused = Boolean(window.__SANGI_PAUSED__);
    this.disposed = false;
    this.rafId = null;
    this.lastTime = performance.now();

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xcbd9e2, 0.014);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 140);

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
    this.lighting = new LightingSystem(this.scene, this.camera);
    this.vfx = new VFXSystem(this.scene, this.urban.swayingMeshes);
    this.audio = new AudioManager();
    this.camMgr = new CameraManager(this.camera, this.canvas, this.urban, this.audio);
    this.ui = new UIManager(this);

    this.setTimeline(0);
    this.setQuality(window.__SANGI_QUALITY__ || 'auto');
    this._bindEvents();
    this._startLoop();
  }

  setTimeline(t) {
    this.mats.setTimeline(t);
    this.urban.setTimeline(t);
    this.vfx.setTimeline(t);
    this.audio.setTimeline(t);
  }

  setQuality(level) {
    const q = level === 'auto'
      ? (window.innerWidth < 768 ? 'balanced' : 'high')
      : level;
    const dprCap = q === 'low' ? 1 : q === 'balanced' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.lighting.setShadowQuality(q);
    this.vfx.setQuality(q);
  }

  togglePause(force) {
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    this.audio.setPaused(this.paused);
    const btn = document.getElementById('btn-pause');
    if (btn) {
      btn.setAttribute('aria-pressed', String(this.paused));
      btn.textContent = this.paused ? 'Retomar' : 'Pausar';
    }
    if (!this.paused) {
      this.lastTime = performance.now();
    }
  }

  reset() {
    this.camMgr.playerPos.set(0, 0, 15.5);
    this.camMgr.yaw = 0;
    this.camMgr.pitch = 0.05;
    this.camMgr.setMode('fps');
    this.ui.syncCameraButtons('fps');
    this.lighting.setFlashlight(false);
    document.getElementById('btn-flash')?.setAttribute('aria-pressed', 'false');
    const tl = document.getElementById('timeline');
    if (tl) {
      tl.value = '0';
      tl.dispatchEvent(new Event('input'));
    }
  }

  capturePhoto() {
    this.renderer.render(this.scene, this.camera);
    try {
      const url = this.canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.download = 'arquitetura-esquecida.png';
      a.href = url;
      a.click();
    } catch (e) {}
  }

  _bindEvents() {
    this._onResize = () => {
      if (this.disposed) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };
    this._onVisibility = () => {
      if (document.hidden) this.togglePause(true);
      else if (!window.__SANGI_PAUSED__) this.togglePause(false);
    };
    this._onContextLost = (e) => {
      e.preventDefault();
      const err = document.getElementById('error-overlay');
      if (err) err.hidden = false;
    };

    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibility);
    this.canvas.addEventListener('webglcontextlost', this._onContextLost);

    // Sangi3D Bridge events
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
        this.vfx.update(dt);
        this.audio.update(dt);
        this.ui.updateMapPlayer(this.camera.position);
      }
      this.renderer.render(this.scene, this.camera);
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
    this.vfx.dispose();
    this.lighting.dispose();
    this.mats.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}

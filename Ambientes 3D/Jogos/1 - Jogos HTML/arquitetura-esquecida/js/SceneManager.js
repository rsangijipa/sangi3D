import * as THREE from 'three';
import { MaterialLibrary } from './MaterialLibrary.js';
import { ArchitectureLibrary } from './ArchitectureLibrary.js';
import { UrbanGenerator } from './UrbanGenerator.js';
import { LightingSystem } from './LightingSystem.js';
import { VFXSystem } from './VFXSystem.js';
import { AudioManager } from './AudioManager.js';
import { CameraManager } from './CameraManager.js';
import { UIManager } from './UIManager.js';
import { InteractiveObjects } from './InteractiveObjects.js';
import { JournalManager } from './JournalManager.js';
import { TemporalLens } from './TemporalLens.js';

/**
 * SceneManager v2.0 — Orchestrates lifecycle, quality, Sangi3D bridge,
 * temporal lens, interactive objects, journal, and clean disposal.
 *
 * AE-01: importmap uses relative paths (handled in index.html).
 * AE-05: togglePause skips the entire update loop, not just audio.
 * AE-06: dispose() traverses scene and disposes all GPU resources.
 * AE-07: visibility change uses audio.setAutoVisibilityPause().
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.paused = Boolean(window.__SANGI_PAUSED__);
    this.disposed = false;
    this.rafId = null;
    this.lastTime = performance.now();

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xcbd9e2, 0.012);

    // Historical scene for TemporalLens (uses histGroup from urban)
    this.histScene = new THREE.Scene();
    this.histScene.background = new THREE.Color(0xf0e8d8);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 140);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // needed for photo capture + temporal lens readback
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // Core systems
    this.mats   = new MaterialLibrary();
    this.arch   = new ArchitectureLibrary(this.mats);
    this.urban  = new UrbanGenerator(this.scene, this.mats, this.arch);
    this.lighting = new LightingSystem(this.scene, this.camera);
    this.lighting.setRenderer(this.renderer);
    this.vfx    = new VFXSystem(this.scene, this.urban.swayingMeshes);
    this.audio  = new AudioManager();
    this.camMgr = new CameraManager(this.camera, this.canvas, this.urban, this.audio);
    this.interactives = new InteractiveObjects(this.scene);
    this.journal = new JournalManager();

    // Register interactable objects from urban
    this._registerInteractives();

    // Temporal lens — needs histScene populated
    this._populateHistScene();
    this.temporalLens = new TemporalLens(this.renderer, this.histScene, this.camera);
    this.temporalLens.mount(canvas.parentElement || document.body);

    // UI (last — references all above)
    this.ui = new UIManager(this);

    // Initialize state
    this._timeline = 0;
    this.setTimeline(0);
    this.setQuality(window.__SANGI_QUALITY__ || 'auto');
    this._bindEvents();
    this._startLoop();
  }

  /* ─── TIMELINE ───────────────────────────────────────────────────────────── */

  setTimeline(t) {
    this._timeline = Math.max(0, Math.min(1, t));
    this.mats.setTimeline(this._timeline);
    this.urban.setTimeline(this._timeline);
    this.vfx.setTimeline(this._timeline);
    this.audio.setTimeline(this._timeline);
  }

  get timeline() {
    return this._timeline;
  }

  /* ─── QUALITY ────────────────────────────────────────────────────────────── */

  setQuality(level) {
    const q = level === 'auto'
      ? (window.innerWidth < 768 ? 'balanced' : 'high')
      : level;
    const dprCap = q === 'low' ? 1 : q === 'balanced' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.lighting.setShadowQuality(q);
    this.vfx.setQuality(q);
  }

  /* ─── PAUSE (AE-05) ─────────────────────────────────────────────────────── */

  togglePause(force, manual = false) {
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    // AE-05: tell audio about manual vs auto pause
    this.audio.setPaused(this.paused, manual);
    const btn = document.getElementById('btn-pause');
    if (btn) {
      btn.setAttribute('aria-pressed', String(this.paused));
      btn.textContent = this.paused ? '▶ Retomar' : '⏸ Pausar';
    }
    if (!this.paused) {
      this.lastTime = performance.now();
    }
  }

  /* ─── RESET ──────────────────────────────────────────────────────────────── */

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
    this.interactives.clearHighlight();
    this.interactives.stopInspect?.(this.camMgr);
  }

  /* ─── PHOTO CAPTURE ──────────────────────────────────────────────────────── */

  capturePhoto() {
    this.renderer.render(this.scene, this.camera);
    try {
      const url = this.canvas.toDataURL('image/png');
      // Add to journal
      this.journal.addEntry({
        type: 'photo',
        zone: this.ui._currentZone ?? 'Desconhecido',
        title: `Fotografia — ${new Date().toLocaleTimeString('pt-BR')}`,
        content: 'Captura fotográfica da exploração.',
        photo: url,
      });
      this.ui.refreshJournal();
      // Also trigger download
      const a = document.createElement('a');
      a.download = `arquitetura-${Date.now()}.png`;
      a.href = url;
      a.click();
    } catch (e) {}
  }

  /* ─── STRUCTURAL DISSECTION ──────────────────────────────────────────────── */

  setStructuralLayer(layer, visible) {
    switch (layer) {
      case 'roof':   this.urban.roofGroup.visible = visible; break;
      case 'floor2': this.urban.upperFloorGroup.visible = visible; break;
      case 'walls':  this.urban.root.visible = visible; break;
    }
  }

  /* ─── INTERNALS ──────────────────────────────────────────────────────────── */

  _registerInteractives() {
    // Register the main POI meshes as interactables
    for (const poi of this.urban.pois) {
      // Create a small invisible sphere trigger at poi.pos
      const geo = new THREE.SphereGeometry(0.5, 6, 6);
      const mat = new THREE.MeshBasicMaterial({ visible: false });
      const trigger = new THREE.Mesh(geo, mat);
      trigger.position.copy(poi.pos);
      this.scene.add(trigger);
      this.interactives.addObject(trigger, {
        id: poi.id,
        name: poi.name,
        zone: poi.zone,
        material: 'Reboco, Pedra, Madeira',
        era: '1924 — 2026',
        function: poi.desc,
        condition: 'Deteriorado (2026) / Restaurado (1924)',
        historical: `Ponto de interesse histórico do Palacete dos Telégrafos.`,
      });
    }
  }

  _populateHistScene() {
    // Mirror the histGroup from urban into histScene for TemporalLens
    this.histScene.add(this.urban.histGroup.clone());
    // Add a neutral ambient light for histScene
    const histHemi = new THREE.HemisphereLight(0xf5e8d0, 0x4a3824, 1.0);
    this.histScene.add(histHemi);
    const histSun = new THREE.DirectionalLight(0xfff4d6, 1.8);
    histSun.position.set(14, 20, 12);
    this.histScene.add(histSun);
  }

  _bindEvents() {
    this._onResize = () => {
      if (this.disposed) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };

    // AE-07: use setAutoVisibilityPause instead of togglePause
    this._onVisibility = () => {
      if (document.hidden) {
        this.audio.setAutoVisibilityPause(true);
        // AE-05: also pause render if not manually paused
        if (!this.paused) this._autoVisibilityPaused = true;
      } else {
        this.audio.setAutoVisibilityPause(false);
        if (this._autoVisibilityPaused) {
          this._autoVisibilityPaused = false;
          this.lastTime = performance.now();
        }
      }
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
    window.addEventListener('sangi:pause',   () => this.togglePause(true));
    window.addEventListener('sangi:resume',  () => this.togglePause(false));
    window.addEventListener('sangi:mute',    (e) => {
      const m = e.detail && typeof e.detail.muted === 'boolean' ? e.detail.muted : !this.audio.muted;
      this.audio.setMuted(m);
    });
    window.addEventListener('sangi:reset',   () => this.reset());
    window.addEventListener('sangi:quality', (e) => {
      if (e.detail?.quality) this.setQuality(e.detail.quality);
    });
    window.addEventListener('sangi:dispose', () => this.dispose());
  }

  _startLoop() {
    const tick = (now) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      // AE-05: skip update when paused (not just audio)
      const effectivePause = this.paused || this._autoVisibilityPaused;
      const dt = effectivePause ? 0 : Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!effectivePause) {
        this.camMgr.update(dt);
        this.lighting.update(dt);
        this.vfx.update(dt);
        this.audio.update(dt);
        this.ui.updateMapPlayer(this.camera.position);

        // Interactive object highlight
        const nearest = this.interactives.findNearest(this.camera.position, 3.0);
        if (nearest) {
          this.interactives.highlight(nearest);
          this.ui.showInspectHint(nearest.info);
        } else {
          this.interactives.clearHighlight();
          this.ui.hideInspectHint();
        }
      }

      // Temporal lens render (before main)
      if (this.temporalLens.enabled) {
        this.temporalLens.renderHistorical();
      }

      this.renderer.render(this.scene, this.camera);

      // Composite temporal lens overlay (after main)
      if (this.temporalLens.enabled) {
        this.temporalLens.composite();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  /* ─── DISPOSE (AE-06) ────────────────────────────────────────────────────── */

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);

    // AE-06: traverse scene and dispose all GPU resources
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          if (m.normalMap) m.normalMap.dispose();
          if (m.roughnessMap) m.roughnessMap.dispose();
          m.dispose();
        }
      }
    });

    this.camMgr.dispose();
    this.vfx.dispose();
    this.lighting.dispose();
    this.mats.dispose();
    this.audio.dispose();
    this.interactives.dispose();
    this.temporalLens.dispose();
    this.renderer.dispose();
  }
}

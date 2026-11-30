/**
 * UIManager — Atmospheric controls, establishment lighting, photographic exposure,
 * camera mode switcher, audio mixer, mobile joystick, and keyboard shortcuts.
 */
export class UIManager {
  constructor(app) {
    this.app = app;
    this._bindControls();
    this._bindJoystick();
    this._bindKeyboard();
  }

  syncCameraButtons(mode) {
    document.querySelectorAll('[data-cam]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.cam === mode ? 'true' : 'false');
    });
    const joy = document.getElementById('joy-zone');
    if (joy) joy.hidden = mode !== 'fps' && mode !== 'free';
  }

  _bindControls() {
    // Camera modes
    document.querySelectorAll('[data-cam]').forEach((b) => {
      b.addEventListener('click', () => {
        this.app.audio.unlock();
        this.app.camMgr.setMode(b.dataset.cam);
        this.syncCameraButtons(b.dataset.cam);
      });
    });

    // Time of day
    document.getElementById('tod').addEventListener('change', (e) => {
      this.app.lighting.setTimeOfDay(e.target.value);
    });

    // Establishments lighting
    const estMode = document.getElementById('est-mode');
    const estInt = document.getElementById('est-int');
    const syncEst = () => this.app.urban.setEstablishmentMode(estMode.value, Number(estInt.value));
    estMode.addEventListener('change', syncEst);
    estInt.addEventListener('input', syncEst);

    // Rain, Wetness, Steam
    document.getElementById('rain').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.app.weather.setRain(v);
      this.app.pedestrians.setRaining(v > 0.15);
      this.app.audio.setRainIntensity(v);
    });
    document.getElementById('wetness').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.app.mats.setWetness(v);
      this.app.urban.setWetness(v);
    });
    document.getElementById('steam').addEventListener('change', (e) => {
      this.app.weather.setSteam(e.target.checked);
    });

    // Photographic exposure, FOV, Bloom
    document.getElementById('exposure').addEventListener('input', (e) => {
      this.app.renderer.toneMappingExposure = Number(e.target.value);
    });
    document.getElementById('fov').addEventListener('input', (e) => {
      this.app.camMgr.setFov(Number(e.target.value));
      document.getElementById('fov-val').textContent = `${e.target.value}°`;
    });
    document.getElementById('bloom').addEventListener('input', (e) => {
      this.app.setBloomStrength(Number(e.target.value));
    });

    // Audio mixer
    for (const cat of ['rain', 'traffic', 'murmur', 'steam']) {
      document.getElementById(`vol-${cat}`)?.addEventListener('input', (e) => {
        this.app.audio.unlock();
        this.app.audio.setCategoryVolume(cat, Number(e.target.value));
      });
    }
    const muteBtn = document.getElementById('btn-mute');
    muteBtn.addEventListener('click', () => {
      this.app.audio.unlock();
      const next = !this.app.audio.muted;
      this.app.audio.setMuted(next);
      muteBtn.setAttribute('aria-pressed', String(next));
      muteBtn.textContent = next ? 'Som: Mudo' : 'Som: Ativo';
    });

    // Quality & Reduced Motion
    document.getElementById('quality').addEventListener('change', (e) => {
      this.app.setQuality(e.target.value);
    });
    document.getElementById('reduced-motion').addEventListener('change', (e) => {
      this.app.weather.setReducedMotion(e.target.checked);
    });

    // Top bar actions
    document.getElementById('btn-pause').addEventListener('click', () => this.app.togglePause());
    document.getElementById('btn-reset').addEventListener('click', () => this.app.reset());
    document.getElementById('btn-photo').addEventListener('click', () => this.app.capturePhoto());
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    // Panel collapse (collapsed by default on mobile)
    const sidePanel = document.getElementById('side-panel');
    const togglePanel = document.getElementById('btn-panel');
    if (window.innerWidth <= 780) {
      sidePanel.classList.add('collapsed');
      togglePanel.setAttribute('aria-expanded', 'false');
    }
    togglePanel.addEventListener('click', () => {
      const collapsed = sidePanel.classList.toggle('collapsed');
      togglePanel.setAttribute('aria-expanded', String(!collapsed));
    });

    // Tabs
    document.querySelectorAll('[data-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.dataset.tab;
        document.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
        document.querySelectorAll('.tab-pane').forEach((p) => { p.hidden = p.id !== `tab-${id}`; });
      });
    });

    // Help modal
    const helpModal = document.getElementById('help-modal');
    document.getElementById('btn-help').addEventListener('click', () => { helpModal.hidden = false; });
    document.getElementById('help-close').addEventListener('click', () => { helpModal.hidden = true; });

    window.addEventListener('pointerdown', () => this.app.audio.unlock(), { once: true });
    this.syncCameraButtons(this.app.camMgr.mode);
  }

  _bindJoystick() {
    const zone = document.getElementById('joy-zone');
    const knob = document.getElementById('joy-knob');
    if (!zone || !knob) return;
    let activeId = null;
    const maxR = 34;

    const updateStick = (clientX, clientY) => {
      const r = zone.getBoundingClientRect();
      let dx = clientX - (r.left + r.width / 2);
      let dy = clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.app.camMgr.joyVec.x = dx / maxR;
      this.app.camMgr.joyVec.y = dy / maxR;
    };

    zone.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.app.audio.unlock();
      activeId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === activeId) updateStick(e.clientX, e.clientY); });
    const endStick = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(0, 0)';
      this.app.camMgr.joyVec.x = 0;
      this.app.camMgr.joyVec.y = 0;
    };
    zone.addEventListener('pointerup', endStick);
    zone.addEventListener('pointercancel', endStick);
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'p') this.app.togglePause();
      else if (k === 'r') this.app.reset();
      else if (k === 'f') this.app.capturePhoto();
      else if (k === 'h') {
        const hm = document.getElementById('help-modal');
        hm.hidden = !hm.hidden;
      } else if (k === 'escape') {
        document.getElementById('help-modal').hidden = true;
      } else if (k === '1') document.querySelector('[data-cam="cine"]')?.click();
      else if (k === '2') document.querySelector('[data-cam="fps"]')?.click();
      else if (k === '3') document.querySelector('[data-cam="free"]')?.click();
      else if (k === '4') document.querySelector('[data-cam="orbit"]')?.click();
    });
  }
}

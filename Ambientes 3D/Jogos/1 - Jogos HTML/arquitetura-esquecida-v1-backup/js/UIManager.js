/**
 * UIManager — Manages HUD, interactive architectural map, timeline slider,
 * virtual flashlight toggle, camera modes, audio mixer, mobile joystick, and modals.
 */
export class UIManager {
  constructor(app) {
    this.app = app;
    this.poiListEl = document.getElementById('poi-list');
    this.mapNodesEl = document.getElementById('map-nodes');
    this.mapPlayerEl = document.getElementById('map-player');
    this.poiCardEl = document.getElementById('poi-card');
    this.poiTitleEl = document.getElementById('poi-title');
    this.poiZoneEl = document.getElementById('poi-zone');
    this.poiDescEl = document.getElementById('poi-desc');

    this._renderPOIs();
    this._bindControls();
    this._bindJoystick();
    this._bindKeyboard();
  }

  _renderPOIs() {
    const pois = this.app.urban.pois;
    this.poiListEl.innerHTML = '';
    this.mapNodesEl.innerHTML = '';

    pois.forEach((p, idx) => {
      // List button
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'poi-btn';
      btn.innerHTML = `<span class="poi-idx">${idx + 1}</span><span><b>${p.name}</b><small>${p.zone}</small></span>`;
      btn.addEventListener('click', () => this.selectPOI(p));
      this.poiListEl.appendChild(btn);

      // Map pin
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'map-pin';
      pin.style.left = `${p.mapPos.x}%`;
      pin.style.top = `${p.mapPos.y}%`;
      pin.textContent = String(idx + 1);
      pin.title = p.name;
      pin.setAttribute('aria-label', p.name);
      pin.addEventListener('click', () => this.selectPOI(p));
      this.mapNodesEl.appendChild(pin);
    });
  }

  selectPOI(poi) {
    this.app.audio.unlock();
    this.app.camMgr.teleportTo(poi.pos, poi.lookAt);
    this.syncCameraButtons('fps');
    this.poiZoneEl.textContent = poi.zone;
    this.poiTitleEl.textContent = poi.name;
    this.poiDescEl.textContent = poi.desc;
    this.poiCardEl.hidden = false;
  }

  syncCameraButtons(mode) {
    document.querySelectorAll('[data-cam]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.cam === mode ? 'true' : 'false');
    });
    const joy = document.getElementById('joy-zone');
    if (joy) joy.hidden = mode !== 'fps' && mode !== 'free';
  }

  _bindControls() {
    // Timeline slider & presets
    const tlSlider = document.getElementById('timeline');
    const tlLabel = document.getElementById('timeline-label');
    const updateTimelineUI = (val) => {
      const k = Number(val);
      tlSlider.value = String(k);
      this.app.setTimeline(k);
      if (k < 0.25) tlLabel.textContent = 'Estado Atual (Abandono)';
      else if (k > 0.75) tlLabel.textContent = 'Reconstrução Histórica (1924)';
      else tlLabel.textContent = `Transição (${Math.round(k * 100)}%)`;
      document.getElementById('btn-atual').setAttribute('aria-pressed', k < 0.5 ? 'true' : 'false');
      document.getElementById('btn-1924').setAttribute('aria-pressed', k >= 0.5 ? 'true' : 'false');
    };
    tlSlider.addEventListener('input', (e) => updateTimelineUI(e.target.value));
    document.getElementById('btn-atual').addEventListener('click', () => updateTimelineUI(0));
    document.getElementById('btn-1924').addEventListener('click', () => updateTimelineUI(1));

    // Flashlight
    const flashBtn = document.getElementById('btn-flash');
    flashBtn.addEventListener('click', () => {
      this.app.audio.unlock();
      const next = !this.app.lighting.flashlightOn;
      this.app.lighting.setFlashlight(next);
      flashBtn.setAttribute('aria-pressed', String(next));
    });

    // Camera modes
    document.querySelectorAll('[data-cam]').forEach((b) => {
      b.addEventListener('click', () => {
        this.app.audio.unlock();
        this.app.camMgr.setMode(b.dataset.cam);
        this.syncCameraButtons(b.dataset.cam);
      });
    });

    // Solar cycle, FOV, exposure
    document.getElementById('sun-time').addEventListener('input', (e) => {
      this.app.lighting.setSunTime(Number(e.target.value));
    });
    document.getElementById('fov').addEventListener('input', (e) => {
      this.app.camMgr.setFov(Number(e.target.value));
      document.getElementById('fov-val').textContent = `${e.target.value}°`;
    });
    document.getElementById('exposure').addEventListener('input', (e) => {
      this.app.renderer.toneMappingExposure = Number(e.target.value);
    });

    // Audio categories
    for (const cat of ['wind', 'city', 'creaks', 'steps']) {
      const el = document.getElementById(`vol-${cat}`);
      if (el) {
        el.addEventListener('input', (e) => {
          this.app.audio.unlock();
          this.app.audio.setCategoryVolume(cat, Number(e.target.value));
        });
      }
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
      this.app.vfx.setReducedMotion(e.target.checked);
    });

    // Top bar actions
    document.getElementById('btn-pause').addEventListener('click', () => this.app.togglePause());
    document.getElementById('btn-reset').addEventListener('click', () => this.app.reset());
    document.getElementById('btn-photo').addEventListener('click', () => this.app.capturePhoto());
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    // Help modal
    const helpModal = document.getElementById('help-modal');
    document.getElementById('btn-help').addEventListener('click', () => { helpModal.hidden = false; });
    document.getElementById('help-close').addEventListener('click', () => { helpModal.hidden = true; });
    document.getElementById('poi-close').addEventListener('click', () => { this.poiCardEl.hidden = true; });

    // Panel / Map toggles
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

    const mapPanel = document.getElementById('map-panel');
    document.getElementById('btn-map-toggle').addEventListener('click', () => {
      mapPanel.classList.toggle('collapsed');
    });

    // Tabs in side panel
    document.querySelectorAll('[data-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.dataset.tab;
        document.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
        document.querySelectorAll('.tab-pane').forEach((p) => { p.hidden = p.id !== `tab-${id}`; });
      });
    });

    // Unlock audio on first pointer interaction
    window.addEventListener('pointerdown', () => this.app.audio.unlock(), { once: true });
  }

  _bindJoystick() {
    const zone = document.getElementById('joy-zone');
    const knob = document.getElementById('joy-knob');
    if (!zone || !knob) return;
    let activeId = null;
    const maxR = 34;

    const updateStick = (clientX, clientY) => {
      const r = zone.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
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
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      updateStick(e.clientX, e.clientY);
    });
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
      if (k === 'l') document.getElementById('btn-flash').click();
      else if (k === 'p') this.app.togglePause();
      else if (k === 'r') this.app.reset();
      else if (k === 'f') this.app.capturePhoto();
      else if (k === 'h') {
        const hm = document.getElementById('help-modal');
        hm.hidden = !hm.hidden;
      } else if (k === 'escape') {
        document.getElementById('help-modal').hidden = true;
        this.poiCardEl.hidden = true;
      } else if (k === '1') document.querySelector('[data-cam="fps"]')?.click();
      else if (k === '2') document.querySelector('[data-cam="free"]')?.click();
      else if (k === '3') document.querySelector('[data-cam="orbit"]')?.click();
      else if (k === '4') document.querySelector('[data-cam="cut"]')?.click();
    });
  }

  updateMapPlayer(pos) {
    if (!this.mapPlayerEl) return;
    // Map world x in [-12, 12] -> [12%, 88%], z in [-10, 20] -> [12%, 94%]
    const mx = Math.max(6, Math.min(94, 50 + (pos.x / 12) * 38));
    const mz = Math.max(6, Math.min(94, 48 + (pos.z / 15) * 42));
    this.mapPlayerEl.style.left = `${mx}%`;
    this.mapPlayerEl.style.top = `${mz}%`;
  }
}

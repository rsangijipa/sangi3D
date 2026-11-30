/**
 * UIManager v2.0 — HUD, timeline 6-era, journal, temporal lens toggle,
 * structural dissection, photo mode, mobile fixes.
 *
 * AE-04: joystick uses its own pointer ID (separate from look pointer in CameraManager).
 * AE-08: POI card is bottom-sheet on mobile; panels use proper z-index stacking.
 */
export class UIManager {
  constructor(app) {
    this.app = app;
    this._currentZone = '';
    this._journalOpen = false;
    this._temporalActive = false;

    this.poiListEl    = document.getElementById('poi-list');
    this.mapNodesEl   = document.getElementById('map-nodes');
    this.mapPlayerEl  = document.getElementById('map-player');
    this.poiCardEl    = document.getElementById('poi-card');
    this.poiTitleEl   = document.getElementById('poi-title');
    this.poiZoneEl    = document.getElementById('poi-zone');
    this.poiDescEl    = document.getElementById('poi-desc');
    this.inspectHintEl = document.getElementById('inspect-hint');

    this._renderPOIs();
    this._bindControls();
    this._bindJoystick();
    this._bindKeyboard();
    this._initJournalPanel();
    this._initStructuralPanel();
    this._initPhotoOverlay();
    this._initTimelineEras();
  }

  /* ─── POIS ───────────────────────────────────────────────────────────────── */

  _renderPOIs() {
    if (!this.poiListEl || !this.mapNodesEl) return;
    this.poiListEl.innerHTML = '';
    this.mapNodesEl.innerHTML = '';

    const pois = this.app.urban.pois;
    pois.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'poi-btn';
      btn.innerHTML = `<span class="poi-idx">${idx + 1}</span><span><b>${p.name}</b><small>${p.zone}</small></span>`;
      btn.addEventListener('click', () => this.selectPOI(p));
      this.poiListEl.appendChild(btn);

      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'map-pin';
      pin.style.left = `${p.mapPos.x}%`;
      pin.style.top  = `${p.mapPos.y}%`;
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
    this._currentZone = poi.zone;
    if (this.poiZoneEl)  this.poiZoneEl.textContent  = poi.zone;
    if (this.poiTitleEl) this.poiTitleEl.textContent = poi.name;
    if (this.poiDescEl)  this.poiDescEl.textContent  = poi.desc;
    if (this.poiCardEl)  this.poiCardEl.hidden = false;

    // Auto-add journal entry when visiting a POI
    this.app.journal.addEntry({
      type: 'visit',
      zone: poi.zone,
      title: poi.name,
      content: poi.desc,
    });
    this.refreshJournal();
  }

  syncCameraButtons(mode) {
    document.querySelectorAll('[data-cam]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.cam === mode ? 'true' : 'false');
    });
    const joy = document.getElementById('joy-zone');
    if (joy) joy.hidden = mode !== 'fps' && mode !== 'free' && mode !== 'photo';
  }

  /* ─── INSPECT HINT ───────────────────────────────────────────────────────── */

  showInspectHint(info) {
    if (!this.inspectHintEl || !info) return;
    this.inspectHintEl.textContent = `[E] Inspecionar: ${info.name}`;
    this.inspectHintEl.hidden = false;
  }

  hideInspectHint() {
    if (this.inspectHintEl) this.inspectHintEl.hidden = true;
  }

  /* ─── CONTROLS ───────────────────────────────────────────────────────────── */

  _bindControls() {
    // 6-era timeline slider
    const tlSlider = document.getElementById('timeline');
    const tlLabel  = document.getElementById('timeline-label');
    const eras = [
      { max: 0, label: 'Abandono (2026)' },
      { max: 0.2, label: '2000 — Declínio Final' },
      { max: 0.4, label: '1980 — Negligência' },
      { max: 0.6, label: '1960 — Desativação' },
      { max: 0.8, label: '1940 — Pós-Guerra' },
      { max: 1,   label: '1924 — Inauguração' },
    ];
    const getEraLabel = (k) => {
      for (const e of eras) if (k <= e.max) return e.label;
      return eras[eras.length - 1].label;
    };

    if (tlSlider) {
      tlSlider.min = '0'; tlSlider.max = '1'; tlSlider.step = '0.01';
      const updateTL = (val) => {
        const k = Number(val);
        tlSlider.value = String(k);
        this.app.setTimeline(k);
        if (tlLabel) tlLabel.textContent = getEraLabel(k);
        // Update era preset buttons
        document.querySelectorAll('[data-era]').forEach(b => {
          b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.era) - k) < 0.01 ? 'true' : 'false');
        });
      };
      tlSlider.addEventListener('input', e => updateTL(e.target.value));
    }

    // Era preset buttons (data-era="0" through "1")
    document.querySelectorAll('[data-era]').forEach(b => {
      b.addEventListener('click', () => {
        if (tlSlider) {
          tlSlider.value = b.dataset.era;
          tlSlider.dispatchEvent(new Event('input'));
        }
      });
    });

    // Legacy 2-button compat
    document.getElementById('btn-atual')?.addEventListener('click', () => {
      tlSlider && (tlSlider.value = '0') && tlSlider.dispatchEvent(new Event('input'));
    });
    document.getElementById('btn-1924')?.addEventListener('click', () => {
      tlSlider && (tlSlider.value = '1') && tlSlider.dispatchEvent(new Event('input'));
    });

    // Flashlight
    const flashBtn = document.getElementById('btn-flash');
    flashBtn?.addEventListener('click', () => {
      this.app.audio.unlock();
      const next = !this.app.lighting.flashlightOn;
      this.app.lighting.setFlashlight(next);
      flashBtn.setAttribute('aria-pressed', String(next));
    });

    // Camera modes
    document.querySelectorAll('[data-cam]').forEach(b => {
      b.addEventListener('click', () => {
        this.app.audio.unlock();
        this.app.camMgr.setMode(b.dataset.cam);
        this.syncCameraButtons(b.dataset.cam);
      });
    });

    // Solar cycle (profile select or time slider)
    document.getElementById('sun-time')?.addEventListener('input', e => {
      this.app.lighting.setSunTime(Number(e.target.value));
    });
    document.getElementById('sun-profile')?.addEventListener('change', e => {
      this.app.lighting.setProfile(e.target.value);
    });

    // FOV + Exposure
    document.getElementById('fov')?.addEventListener('input', e => {
      this.app.camMgr.setFov(Number(e.target.value));
      const fovVal = document.getElementById('fov-val');
      if (fovVal) fovVal.textContent = `${e.target.value}°`;
    });
    document.getElementById('exposure')?.addEventListener('input', e => {
      this.app.renderer.toneMappingExposure = Number(e.target.value);
    });

    // Walk speed + sensitivity
    document.getElementById('walk-speed')?.addEventListener('input', e => {
      this.app.camMgr.setWalkSpeed(Number(e.target.value));
    });
    document.getElementById('sensitivity')?.addEventListener('input', e => {
      this.app.camMgr.setSensitivity(Number(e.target.value));
    });

    // Audio categories
    for (const cat of ['wind', 'city', 'creaks', 'steps']) {
      document.getElementById(`vol-${cat}`)?.addEventListener('input', e => {
        this.app.audio.unlock();
        this.app.audio.setCategoryVolume(cat, Number(e.target.value));
      });
    }
    const muteBtn = document.getElementById('btn-mute');
    muteBtn?.addEventListener('click', () => {
      this.app.audio.unlock();
      const next = !this.app.audio.muted;
      this.app.audio.setMuted(next);
      muteBtn.setAttribute('aria-pressed', String(next));
      muteBtn.textContent = next ? 'Som: Mudo' : 'Som: Ativo';
    });

    // Quality & Reduced Motion
    document.getElementById('quality')?.addEventListener('change', e => {
      this.app.setQuality(e.target.value);
    });
    document.getElementById('reduced-motion')?.addEventListener('change', e => {
      this.app.vfx.setReducedMotion(e.target.checked);
    });

    // Rain toggle
    document.getElementById('btn-rain')?.addEventListener('click', e => {
      const next = !this.app.vfx.rainEnabled;
      this.app.vfx.setRain(next);
      e.currentTarget.setAttribute('aria-pressed', String(next));
    });

    // Top bar
    document.getElementById('btn-pause')?.addEventListener('click', () =>
      this.app.togglePause(undefined, true)
    );
    document.getElementById('btn-reset')?.addEventListener('click', () => this.app.reset());
    document.getElementById('btn-photo')?.addEventListener('click', () => this.app.capturePhoto());
    document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    // Temporal Lens toggle
    document.getElementById('btn-temporal')?.addEventListener('click', e => {
      this._temporalActive = !this._temporalActive;
      this.app.temporalLens.enable(this._temporalActive);
      e.currentTarget.setAttribute('aria-pressed', String(this._temporalActive));
    });

    // Structural dissection
    document.getElementById('btn-roof')?.addEventListener('click', e => {
      const btn = e.currentTarget;
      const next = btn.getAttribute('aria-pressed') !== 'true';
      this.app.setStructuralLayer('roof', !next);
      btn.setAttribute('aria-pressed', String(next));
    });
    document.getElementById('btn-floor2')?.addEventListener('click', e => {
      const btn = e.currentTarget;
      const next = btn.getAttribute('aria-pressed') !== 'true';
      this.app.setStructuralLayer('floor2', !next);
      btn.setAttribute('aria-pressed', String(next));
    });

    // Help modal
    const helpModal = document.getElementById('help-modal');
    document.getElementById('btn-help')?.addEventListener('click', () => {
      if (helpModal) helpModal.hidden = false;
    });
    document.getElementById('help-close')?.addEventListener('click', () => {
      if (helpModal) helpModal.hidden = true;
    });
    document.getElementById('poi-close')?.addEventListener('click', () => {
      if (this.poiCardEl) this.poiCardEl.hidden = true;
    });

    // Panel / Map toggles
    const sidePanel  = document.getElementById('side-panel');
    const togglePanel = document.getElementById('btn-panel');
    if (sidePanel && window.innerWidth <= 780) {
      sidePanel.classList.add('collapsed');
      togglePanel?.setAttribute('aria-expanded', 'false');
    }
    togglePanel?.addEventListener('click', () => {
      const collapsed = sidePanel.classList.toggle('collapsed');
      togglePanel.setAttribute('aria-expanded', String(!collapsed));
    });

    document.getElementById('btn-map-toggle')?.addEventListener('click', () => {
      document.getElementById('map-panel')?.classList.toggle('collapsed');
    });

    // Tabs
    document.querySelectorAll('[data-tab]').forEach(tab => {
      tab.addEventListener('click', () => {
        const id = tab.dataset.tab;
        document.querySelectorAll('[data-tab]').forEach(t =>
          t.setAttribute('aria-selected', String(t === tab))
        );
        document.querySelectorAll('.tab-pane').forEach(p => {
          p.hidden = p.id !== `tab-${id}`;
        });
      });
    });

    // Inspect button in POI card
    document.getElementById('btn-inspect')?.addEventListener('click', () => {
      const nearest = this.app.interactives.findNearest(this.app.camera.position, 6);
      if (nearest) {
        this.app.interactives.startInspect(nearest, this.app.camera, this.app.camMgr);
        this._showInspectCard(nearest.info);
      }
    });
    document.getElementById('btn-stop-inspect')?.addEventListener('click', () => {
      this.app.interactives.stopInspect(this.app.camMgr);
      document.getElementById('inspect-card')?.remove();
    });

    // Audio unlock on first pointer
    window.addEventListener('pointerdown', () => this.app.audio.unlock(), { once: true });
  }

  /* ─── TIMELINE ERAS ──────────────────────────────────────────────────────── */

  _initTimelineEras() {
    // Era preset buttons are rendered in HTML; this just ensures the slider sync
    const tlSlider = document.getElementById('timeline');
    if (tlSlider) tlSlider.value = '0';
  }

  /* ─── JOURNAL ─────────────────────────────────────────────────────────────── */

  _initJournalPanel() {
    const journalPanel = document.getElementById('journal-panel');
    const btnJournal   = document.getElementById('btn-journal');
    const btnJClose    = document.getElementById('journal-close');

    btnJournal?.addEventListener('click', () => this.toggleJournal());
    btnJClose?.addEventListener('click',  () => this.toggleJournal(false));

    document.getElementById('journal-export')?.addEventListener('click', () => {
      const json = this.app.journal.exportJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.download = `diario-arquitetura-${Date.now()}.json`;
      a.href = url;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('journal-clear')?.addEventListener('click', () => {
      if (confirm('Limpar todo o diário?')) {
        this.app.journal.clearAll();
        this.refreshJournal();
      }
    });

    this.refreshJournal();
  }

  toggleJournal(force) {
    this._journalOpen = typeof force === 'boolean' ? force : !this._journalOpen;
    const p = document.getElementById('journal-panel');
    if (p) {
      p.classList.toggle('open', this._journalOpen);
      p.hidden = !this._journalOpen;
    }
    document.getElementById('btn-journal')?.setAttribute('aria-pressed', String(this._journalOpen));
    if (this._journalOpen) this.refreshJournal();
  }

  refreshJournal() {
    const list = document.getElementById('journal-list');
    if (!list) return;
    const entries = this.app.journal.getEntries();
    if (entries.length === 0) {
      list.innerHTML = '<li class="journal-empty">O diário está vazio. Explore para registrar descobertas.</li>';
      return;
    }
    list.innerHTML = entries.map(e => `
      <li class="journal-entry" data-id="${e.id}">
        <div class="journal-entry-header">
          <span class="journal-type journal-type--${e.type}">${_typeLabel(e.type)}</span>
          <span class="journal-zone">${e.zone}</span>
          <time>${new Date(e.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>
          <button class="journal-delete" aria-label="Remover entrada" data-id="${e.id}">✕</button>
        </div>
        <strong>${e.title}</strong>
        <p>${e.content}</p>
        ${e.photo ? `<img src="${e.photo}" alt="Fotografia" class="journal-photo" />` : ''}
      </li>
    `).join('');

    // Wire delete buttons
    list.querySelectorAll('.journal-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        this.app.journal.deleteEntry(btn.dataset.id);
        this.refreshJournal();
      });
    });

    // Update count badge
    const badge = document.getElementById('journal-count');
    if (badge) badge.textContent = String(entries.length);
  }

  /* ─── STRUCTURAL DISSECTION ──────────────────────────────────────────────── */

  _initStructuralPanel() {
    // Wire dissection buttons (HTML has btn-roof, btn-floor2)
    // already bound in _bindControls; nothing extra needed here
  }

  /* ─── PHOTO OVERLAY ──────────────────────────────────────────────────────── */

  _initPhotoOverlay() {
    const overlay = document.getElementById('photo-overlay');
    const camMgr  = this.app.camMgr;

    // Connect grid canvas ref
    const gridCanvas = document.getElementById('photo-grid');
    if (camMgr && gridCanvas) {
      camMgr.photoGridEl = gridCanvas;
    }

    document.getElementById('btn-photo-mode')?.addEventListener('click', () => {
      const isPhoto = this.app.camMgr.mode === 'photo';
      if (!isPhoto) {
        this.app.camMgr.setMode('photo');
        this.syncCameraButtons('photo');
        if (overlay) overlay.hidden = false;
      } else {
        this.app.camMgr.setMode('fps');
        this.syncCameraButtons('fps');
        if (overlay) overlay.hidden = true;
      }
    });

    document.getElementById('btn-capture')?.addEventListener('click', () => {
      this.app.capturePhoto();
    });
  }

  /* ─── INSPECT CARD ───────────────────────────────────────────────────────── */

  _showInspectCard(info) {
    let card = document.getElementById('inspect-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'inspect-card';
      card.className = 'inspect-card';
      document.body.appendChild(card);
    }
    card.innerHTML = `
      <div class="inspect-card-header">
        <strong>${info.name}</strong>
        <span class="inspect-era">${info.era}</span>
        <button id="btn-stop-inspect" aria-label="Fechar inspeção">✕</button>
      </div>
      <dl>
        <dt>Zona</dt><dd>${info.zone}</dd>
        <dt>Material</dt><dd>${info.material}</dd>
        <dt>Função</dt><dd>${info.function}</dd>
        <dt>Condição</dt><dd>${info.condition}</dd>
      </dl>
      <button class="btn-add-journal" data-id="${info.id}">📒 Registrar no Diário</button>
    `;
    card.hidden = false;

    card.querySelector('#btn-stop-inspect')?.addEventListener('click', () => {
      this.app.interactives.stopInspect(this.app.camMgr);
      card.hidden = true;
    });
    card.querySelector('.btn-add-journal')?.addEventListener('click', () => {
      this.app.journal.addEntry({
        type: 'inspection',
        zone: info.zone,
        title: `Inspeção: ${info.name}`,
        content: `${info.function} — ${info.condition}`,
      });
      this.refreshJournal();
    });
  }

  /* ─── JOYSTICK (AE-04) ───────────────────────────────────────────────────── */

  _bindJoystick() {
    const zone = document.getElementById('joy-zone');
    const knob = document.getElementById('joy-knob');
    if (!zone || !knob) return;
    // AE-04: joystick uses its own activeId, never conflicts with look pointer
    let activeId = null;
    const maxR = 34;

    const updateStick = (clientX, clientY) => {
      const r = zone.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top  + r.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.app.camMgr.joyVec.x =  dx / maxR;
      this.app.camMgr.joyVec.y =  dy / maxR;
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
    zone.addEventListener('pointerup',     endStick);
    zone.addEventListener('pointercancel', endStick);
  }

  /* ─── KEYBOARD ───────────────────────────────────────────────────────────── */

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();

      if (k === 'l') document.getElementById('btn-flash')?.click();
      else if (k === 'p') this.app.togglePause(undefined, true);
      else if (k === 'r') this.app.reset();
      else if (k === 'f') this.app.capturePhoto();
      else if (k === 'j') this.toggleJournal();
      else if (k === 't') document.getElementById('btn-temporal')?.click();
      else if (k === 'x') {
        // Toggle roof dissection
        document.getElementById('btn-roof')?.click();
      }
      else if (k === 'e') {
        // Inspect nearest interactable
        const nearest = this.app.interactives.findNearest(this.app.camera.position, 3.5);
        if (nearest) {
          this.app.interactives.startInspect(nearest, this.app.camera, this.app.camMgr);
          this._showInspectCard(nearest.info);
        }
      }
      else if (k === 'h') {
        const hm = document.getElementById('help-modal');
        if (hm) hm.hidden = !hm.hidden;
      }
      else if (k === 'escape') {
        document.getElementById('help-modal') && (document.getElementById('help-modal').hidden = true);
        if (this.poiCardEl) this.poiCardEl.hidden = true;
        if (this._journalOpen) this.toggleJournal(false);
        if (this.app.interactives.inspecting) {
          this.app.interactives.stopInspect(this.app.camMgr);
          document.getElementById('inspect-card')?.remove();
        }
      }
      else if (k === '1') document.querySelector('[data-cam="fps"]')?.click();
      else if (k === '2') document.querySelector('[data-cam="free"]')?.click();
      else if (k === '3') document.querySelector('[data-cam="orbit"]')?.click();
      else if (k === '4') document.querySelector('[data-cam="cut"]')?.click();
      // Era presets 5-9: timeline quick-set
      else if (k === '5') { const tl = document.getElementById('timeline'); if (tl) { tl.value = '0';    tl.dispatchEvent(new Event('input')); }}
      else if (k === '6') { const tl = document.getElementById('timeline'); if (tl) { tl.value = '0.2';  tl.dispatchEvent(new Event('input')); }}
      else if (k === '7') { const tl = document.getElementById('timeline'); if (tl) { tl.value = '0.5';  tl.dispatchEvent(new Event('input')); }}
      else if (k === '8') { const tl = document.getElementById('timeline'); if (tl) { tl.value = '0.75'; tl.dispatchEvent(new Event('input')); }}
      else if (k === '9') { const tl = document.getElementById('timeline'); if (tl) { tl.value = '1';    tl.dispatchEvent(new Event('input')); }}
    });
  }

  /* ─── MAP PLAYER ─────────────────────────────────────────────────────────── */

  updateMapPlayer(pos) {
    if (!this.mapPlayerEl) return;
    const mx = Math.max(6, Math.min(94, 50 + (pos.x / 12) * 38));
    const mz = Math.max(6, Math.min(94, 48 + (pos.z / 15) * 42));
    this.mapPlayerEl.style.left = `${mx}%`;
    this.mapPlayerEl.style.top  = `${mz}%`;
  }
}

function _typeLabel(type) {
  const labels = { visit: '📍 Visita', inspection: '🔍 Inspeção', photo: '📷 Foto', note: '📝 Nota' };
  return labels[type] ?? '📝';
}

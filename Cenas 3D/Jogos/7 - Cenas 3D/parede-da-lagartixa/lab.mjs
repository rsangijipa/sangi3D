// lab.mjs — ciclo de vida, interface, entrada, áudio e persistência da Parede da Lagartixa.

import {
  FIXED_DT,
  MATERIALS,
  REGIONS,
  STAGES,
  STAGE_FREE,
  GeckoState,
  World,
  clamp,
} from './gecko-state.mjs';
import { WallView } from './gecko-view.mjs';

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'sangi3d.parede-da-lagartixa.v1';

const TOOL_HINTS = {
  walk: 'Clique na parede para marcar o destino; a lagartixa escolhe a rota mais aderente.',
  pad: 'Clique para criar uma plataforma virtual; arraste um apoio para reposicioná-lo.',
  zone: 'Marque uma zona inadequada; o animal desvia quando existe alternativa.',
};

const defaults = () => ({
  volume: 0.3,
  muted: true,
  reducedMotion: false,
  quality: matchMedia('(pointer: coarse)').matches ? 'medium' : 'high',
  showForces: false,
  macro: false,
  tool: 'walk',
  region: 'parede',
  material: 'plaster',
});

class WallAudio {
  constructor() {
    this.volume = 0.3;
    this.muted = true;
    this.context = null;
  }

  ensure() {
    if (this.context) return this.context;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    const context = new Audio();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < data.length; i++) {
      smooth = smooth * 0.82 + (Math.random() * 2 - 1) * 0.18;
      data[i] = smooth;
    }
    const room = context.createBufferSource();
    room.buffer = noise;
    room.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const level = context.createGain();
    level.gain.value = 0.5;
    room.connect(filter).connect(level).connect(master);
    room.start();
    this.context = context;
    this.master = master;
    this.noise = noise;
    return context;
  }

  async enable() {
    const context = this.ensure();
    if (context?.state === 'suspended') await context.resume();
  }

  sync(paused) {
    if (!this.context) return;
    const muted = this.muted || window.__SANGI_MUTED__;
    const level = muted || paused ? 0 : this.volume;
    this.master.gain.setTargetAtTime(level, this.context.currentTime, 0.05);
  }

  step(strength = 0.5) {
    const context = this.context;
    if (!context || this.muted || window.__SANGI_MUTED__) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400 + strength * 900;
    filter.Q.value = 1.4;
    const gain = context.createGain();
    const time = context.currentTime;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.02 + strength * 0.03, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(time, Math.random(), 0.1);
  }

  dispose() {
    this.context?.close().catch(() => {});
    this.context = null;
  }
}

class FallbackView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hover = null;
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = (this.canvas.clientWidth || window.innerWidth) * ratio;
    this.canvas.height = (this.canvas.clientHeight || window.innerHeight) * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  pick(ndcX, ndcY) {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    const x = (ndcX * 0.5 + 0.5) * width;
    const y = (-ndcY * 0.5 + 0.5) * height;
    const wx = -4 + (x / width) * 6.6;
    const wy = 4 - (y / height) * 4;
    return { patchId: 'parede', u: clamp(wx, 0, 6.6), v: clamp(wy, 0, 4), normal: [0, 0, 1], point: [wx, wy, 0] };
  }

  setHover(info) {
    this.hover = info;
  }

  orbitBy() {}

  zoomBy() {}

  setQuality() {}

  setForcesVisible() {}

  setMacro() {}

  syncWorld() {}

  render(gecko) {
    const ctx = this.ctx;
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#2b201a';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#cdb695';
    ctx.fillRect((0 / 6.6) * width, 0, (2.2 / 6.6) * width, (2 / 4) * height);
    ctx.strokeStyle = '#7c6a58';
    ctx.strokeRect(0, 0, width, height);
    ctx.fillStyle = '#8ef0c0';
    const gx = ((gecko.body[0] + 4) / 6.6) * width;
    const gy = height - (gecko.body[1] / 4) * height;
    ctx.beginPath();
    ctx.arc(gx, gy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f6ead8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Modo simplificado: o animal continua a decisão de rota.', 18, height - 22);
  }

  dispose() {}
}

class ParedeLab {
  constructor() {
    this.root = $('app');
    this.canvas = $('scene');
    this.events = new AbortController();
    this.preferences = defaults();
    this.paused = false;
    this.panelOpen = false;
    this.pointer = new Map();
    this.orbiting = false;
    this.draggingPad = null;
    this.accumulator = 0;
    this.previousTime = 0;
    this.frameTimes = [];
    this.fps = 0;
    this.disposed = false;
    this.audio = new WallAudio();
    this.world = new World();
    this.gecko = new GeckoState(this.world);
    this.lastStepDistance = 0;

    this.loadState();
    this.createView();
    this.bindUi();
    this.bindInput();
    this.bindLifecycle();
    this.applyPreferences();
    this.syncWorld();
    this.startStage(this.state.stage ?? STAGES[0].id);
    this.updateReadout();
    this.updateTrail();
    this.feedback('Parede pronta. Marque um destino na parede.');
    this.loop(performance.now());
    window.SangiBridge?.notifyReady?.({ title: 'A Parede da Lagartixa', appId: 'parede-da-lagartixa' });
  }

  createView() {
    try {
      this.view = new WallView(this.canvas, { quality: this.preferences.quality });
      this.fallback = null;
    } catch (error) {
      console.error(error);
      this.view = new FallbackView(this.canvas);
      this.fallback = true;
      $('failure').hidden = false;
      $('failure-detail').textContent =
        'Não foi possível iniciar o WebGL. A experiência continua em modo simplificado 2D: a decisão de rota e os estágios seguem funcionando.';
    }
    this.view.resize?.();
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      this.state = raw ? JSON.parse(raw) : {};
    } catch (error) {
      void error;
      this.state = {};
    }
    this.preferences = { ...defaults(), ...(this.state.preferences ?? {}) };
    if (this.state.preferences?.reducedMotion) this.preferences.reducedMotion = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.preferences.reducedMotion = true;
    this.world.restore(this.state.world);
  }

  saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 1,
          preferences: this.preferences,
          stage: this.gecko.stage,
          mode: this.gecko.mode,
          world: this.world.serialize(),
        })
      );
    } catch (error) {
      void error;
    }
  }

  applyPreferences() {
    $('quality').value = this.preferences.quality;
    $('volume').value = Math.round(this.preferences.volume * 100);
    $('volume-value').textContent = `${Math.round(this.preferences.volume * 100)}%`;
    $('mute').checked = this.preferences.muted;
    $('less-motion').checked = this.preferences.reducedMotion;
    $('forces').checked = this.preferences.showForces;
    this.audio.volume = this.preferences.volume;
    this.audio.muted = this.preferences.muted;
    this.view.setQuality?.(this.preferences.quality);
    this.view.setForcesVisible?.(this.preferences.showForces);
    this.view.setMacro?.(this.preferences.macro);
    $('macro').setAttribute('aria-pressed', String(this.preferences.macro));
    $('loupe-card').hidden = !this.preferences.macro;
    this.setTool(this.preferences.tool);
    this.setRegion(this.preferences.region);
    this.updateMaterialButtons(this.world.materialFor(this.preferences.region));
  }

  syncWorld() {
    this.view.syncWorld?.(this.world);
    this.saveState();
  }

  startStage(stageId) {
    const stage = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
    this.gecko.setStage(stage.id);
    this.gecko.mode = 'missao';
    this.updateStageUi();
  }

  updateStageUi() {
    const stage = STAGES.find((s) => s.id === this.gecko.stage);
    const name = this.gecko.mode === STAGE_FREE ? 'Modo livre' : stage?.name ?? 'Exploração';
    const brief = this.gecko.mode === STAGE_FREE
      ? 'Escolha qualquer ponto da parede. O animal decide o caminho.'
      : stage?.brief ?? '';
    const hint = TOOL_HINTS[this.preferences.tool] ?? TOOL_HINTS.walk;
    $('guidance').textContent = `${name} — ${brief} ${hint}`;
    $('target-note').textContent = `Aplicar em: ${REGIONS[this.preferences.region]?.name ?? ''}`;
  }

  setTool(tool) {
    this.preferences.tool = tool;
    for (const button of document.querySelectorAll('.tool')) {
      button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
    }
    this.updateStageUi();
    this.saveState();
  }

  setRegion(region) {
    if (!REGIONS[region]) return;
    this.preferences.region = region;
    for (const button of document.querySelectorAll('.chip')) {
      button.setAttribute('aria-pressed', String(button.dataset.region === region));
    }
    this.updateMaterialButtons(this.world.materialFor(region));
    $('target-note').textContent = `Aplicar em: ${REGIONS[region].name}`;
  }

  updateMaterialButtons(materialId) {
    this.preferences.material = materialId;
    for (const button of document.querySelectorAll('.material')) {
      button.setAttribute('aria-pressed', String(button.dataset.material === materialId));
    }
  }

  applyMaterial(materialId) {
    if (!MATERIALS[materialId]) return;
    const region = this.preferences.region;
    if (!this.world.setMaterial(region, materialId)) return;
    this.updateMaterialButtons(materialId);
    this.gecko.refreshAfterWorldChange();
    this.syncWorld();
    const material = MATERIALS[materialId];
    this.feedback(
      `${REGIONS[region].name}: ${material.name.toLowerCase()} (aderência ${Math.round(material.adhesion * 100)}%).`
    );
  }

  feedback(message) {
    $('live').textContent = message;
  }

  bindUi() {
    const on = (target, event, callback, options) =>
      target.addEventListener(event, callback, { ...options, signal: this.events.signal });

    for (const button of document.querySelectorAll('.material')) {
      on(button, 'click', () => this.applyMaterial(button.dataset.material));
    }
    for (const button of document.querySelectorAll('.chip')) {
      on(button, 'click', () => this.setRegion(button.dataset.region));
    }
    for (const button of document.querySelectorAll('.tool')) {
      on(button, 'click', () => this.setTool(button.dataset.tool));
    }

    on($('macro'), 'click', () => {
      this.preferences.macro = !this.preferences.macro;
      this.view.setMacro?.(this.preferences.macro);
      $('macro').setAttribute('aria-pressed', String(this.preferences.macro));
      $('loupe-card').hidden = !this.preferences.macro;
      this.saveState();
    });

    on($('forces'), 'change', (event) => {
      this.preferences.showForces = event.target.checked;
      this.view.setForcesVisible?.(this.preferences.showForces);
      this.saveState();
    });

    on($('toggle-panel'), 'click', () => {
      const panel = $('bottom-panel');
      const open = panel.hasAttribute('hidden');
      panel.toggleAttribute('hidden', !open);
      $('toggle-panel').setAttribute('aria-expanded', String(open));
    });

    on($('settings'), 'click', () => this.togglePanel());
    on($('panel-close'), 'click', () => this.togglePanel(false));
    on($('help-open'), 'click', () => $('help-dialog').showModal());
    on($('help-close'), 'click', () => $('help-dialog').close());
    on($('pause'), 'click', () => this.openPause());
    on($('resume'), 'click', () => this.setPaused(false));
    on($('restart'), 'click', () => {
      this.setPaused(false);
      this.startStage(this.gecko.stage);
      this.feedback('Cena reiniciada.');
    });

    on($('quality'), 'change', (event) => {
      this.preferences.quality = event.target.value;
      this.view.setQuality?.(this.preferences.quality);
      this.saveState();
    });
    on($('volume'), 'input', (event) => {
      this.preferences.volume = Number(event.target.value) / 100;
      this.audio.volume = this.preferences.volume;
      $('volume-value').textContent = `${event.target.value}%`;
      this.saveState();
    });
    on($('mute'), 'change', (event) => {
      this.preferences.muted = event.target.checked;
      this.audio.muted = this.preferences.muted;
      this.audio.sync(this.paused);
      this.saveState();
    });
    on($('less-motion'), 'change', (event) => {
      this.preferences.reducedMotion = event.target.checked;
      this.saveState();
    });
    on($('capture'), 'click', () => this.capture());
    on($('clear-data'), 'click', () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (error) {
        void error;
      }
      this.state = {};
      this.world = new World();
      this.gecko = new GeckoState(this.world);
      this.syncWorld();
      this.startStage(STAGES[0].id);
      this.feedback('Progresso e preferências apagados.');
    });
  }

  togglePanel(force) {
    const open = force ?? !this.panelOpen;
    this.panelOpen = open;
    $('panel').toggleAttribute('hidden', !open);
    $('settings').setAttribute('aria-expanded', String(open));
  }

  openPause() {
    this.setPaused(true);
    $('pause-dialog').showModal();
  }

  setPaused(paused) {
    this.paused = paused;
    if (!paused) $('pause-dialog')?.close();
    this.audio.sync(paused);
    if (window.SangiBridge) window.__SANGI_PAUSED__ = paused;
  }

  bindInput() {
    const on = (target, event, callback, options) =>
      target.addEventListener(event, callback, { ...options, signal: this.events.signal });

    const toNdc = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
      };
    };

    on(this.canvas, 'contextmenu', (event) => event.preventDefault());

    on(this.canvas, 'pointerdown', (event) => {
      this.canvas.focus();
      this.audio.enable();
      const ndc = toNdc(event);
      const info = this.view.pick(ndc.x, ndc.y);
      this.pointer.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, info, button: event.button, moved: false });
      if (event.button === 2 || event.pointerType === 'mouse' && event.shiftKey) {
        this.orbiting = true;
        this.canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (this.preferences.tool === 'pad' && info) {
        const pad = this.world.addPad(info.patchId, info.u, info.v);
        this.draggingPad = pad;
        this.syncWorld();
        this.feedback('Plataforma virtual posicionada. A rota foi recalculada.');
        this.canvas.setPointerCapture(event.pointerId);
      }
    });

    on(this.canvas, 'pointermove', (event) => {
      const state = this.pointer.get(event.pointerId);
      const ndc = toNdc(event);
      if (!state) {
        const info = this.view.pick(ndc.x, ndc.y);
        this.hoverInfo = info;
        this.view.setHover?.(info);
        return;
      }
      const dx = event.clientX - state.x;
      const dy = event.clientY - state.y;
      state.x = event.clientX;
      state.y = event.clientY;
      if (Math.hypot(event.clientX - state.startX, event.clientY - state.startY) > 6) state.moved = true;
      if (this.orbiting) {
        this.view.orbitBy(-dx * 0.004, dy * 0.004);
        return;
      }
      if (this.draggingPad && state.info) {
        const info = this.view.pick(ndc.x, ndc.y);
        if (info) {
          this.world.movePad(this.draggingPad.id, info.patchId, info.u, info.v);
          this.gecko.refreshAfterWorldChange();
          this.syncWorld();
        }
        return;
      }
      const info = this.view.pick(ndc.x, ndc.y);
      this.hoverInfo = info;
      this.view.setHover?.(info);
    });

    const endPointer = (event) => {
      const state = this.pointer.get(event.pointerId);
      this.pointer.delete(event.pointerId);
      if (!state) return;
      if (this.orbiting) {
        this.orbiting = false;
        return;
      }
      if (this.draggingPad) {
        this.draggingPad = null;
        return;
      }
      if (state.moved || state.button === 2) return;
      const info = state.info;
      if (!info) return;
      if (this.preferences.tool === 'walk') {
        const ok = this.gecko.setGoal(info.point);
        this.feedback(ok ? 'Destino marcado. A lagartixa procura a rota mais aderente.' : 'Sem rota aderente até esse ponto.');
        if (!ok) this.gecko.goal = null;
      } else if (this.preferences.tool === 'zone') {
        const zone = this.world.toggleZone(info.patchId, info.u, info.v);
        this.gecko.refreshAfterWorldChange();
        this.syncWorld();
        this.feedback(zone ? 'Zona marcada como inadequada.' : 'Zona liberada.');
      }
    };
    on(this.canvas, 'pointerup', endPointer);
    on(this.canvas, 'pointercancel', endPointer);

    on(this.canvas, 'wheel', (event) => {
      event.preventDefault();
      this.view.zoomBy(event.deltaY * 0.0012);
    }, { passive: false });

    on(window, 'keydown', (event) => {
      const target = event.target;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== 'Escape' && target instanceof HTMLElement &&
          (target.isContentEditable || target.closest('input, select, textarea, button, a, [contenteditable="true"]'))) return;
      const key = event.key.toLowerCase();
      if (key === 'p' || key === 'escape') {
        if (this.paused) this.setPaused(false);
        else this.openPause();
        event.preventDefault();
        return;
      }
      if (key === 'r') {
        this.startStage(this.gecko.stage);
        this.feedback('Cena reiniciada.');
        return;
      }
      if (key === 'f') {
        this.preferences.showForces = !this.preferences.showForces;
        $('forces').checked = this.preferences.showForces;
        this.view.setForcesVisible?.(this.preferences.showForces);
        this.saveState();
        return;
      }
      if (key === 'l') {
        $('macro').click();
        return;
      }
      if (key === '1' || key === '2' || key === '3') {
        const ids = ['plaster', 'smooth', 'rough'];
        this.applyMaterial(ids[Number(key) - 1]);
        return;
      }
      if (event.key === ' ') {
        const target = this.hoverInfo?.point ?? this.gecko.currentNode().p;
        this.gecko.setGoal(target);
        this.feedback('Destino confirmado.');
        event.preventDefault();
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        this.nudgeGoal(event.key);
        event.preventDefault();
      }
    });
  }

  nudgeGoal(key) {
    const node = this.gecko.currentNode();
    const camera = this.view.camera;
    if (!camera) return;
    const right = new (camera.position.constructor)(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new (camera.position.constructor)(0, 1, 0).applyQuaternion(camera.quaternion);
    const normal = new (camera.position.constructor)(node.n[0], node.n[1], node.n[2]);
    const axis = key === 'ArrowLeft' ? right : key === 'ArrowRight' ? right : up;
    const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    const projected = axis.clone().addScaledVector(normal, -axis.dot(normal));
    if (projected.lengthSq() < 1e-6) return;
    projected.normalize().multiplyScalar(sign * 0.44);
    const target = { x: node.p[0] + projected.x, y: node.p[1] + projected.y, z: node.p[2] + projected.z };
    const ok = this.gecko.setGoal([target.x, target.y, target.z]);
    this.feedback(ok ? 'Destino deslocado pela superfície.' : 'Sem rota aderente para esse ponto.');
  }

  bindLifecycle() {
    const on = (target, event, callback) =>
      target.addEventListener(event, callback, { signal: this.events.signal });

    on(window, 'resize', () => this.view.resize?.());
    on(document, 'visibilitychange', () => {
      if (document.hidden) this.setPaused(true);
    });
    on(window, 'pagehide', () => this.dispose());
    on(window, 'sangi:dispose', () => this.dispose());
    on(window, 'sangi:pause', () => this.setPaused(true));
    on(window, 'sangi:resume', () => this.setPaused(false));
    on(window, 'sangi:reset', () => this.startStage(this.gecko.stage));
    on(window, 'sangi:mute', (event) => {
      const muted = Boolean(event.detail?.muted);
      this.preferences.muted = muted;
      $('mute').checked = muted;
      this.audio.muted = muted;
    });
    on(window, 'sangi:quality', (event) => {
      const quality = event.detail?.quality;
      if (!['low', 'medium', 'high'].includes(quality)) return;
      this.preferences.quality = quality;
      $('quality').value = quality;
      this.view.setQuality?.(quality);
    });
  }

  updateReadout() {
    if (!this.preferences.macro) return;
    const foot = this.gecko.feet[0];
    const node = this.world.nodeById.get(foot.nodeId);
    const region = node ? REGIONS[node.region]?.name ?? node.region : '—';
    $('read-foot').textContent = 'Pata dianteira esquerda';
    $('read-area').textContent = `${(foot.area * 100).toFixed(0)}% da área útil`;
    $('read-adhesion').textContent = `${Math.round(foot.adhesionForce * 100)}%`;
    $('read-shear').textContent = `${Math.round(foot.shearForce * 100)}%`;
    $('read-surface').textContent = region;
  }

  updateTrail() {
    const list = $('trail');
    const points = this.gecko.trail.slice(-8);
    list.replaceChildren();
    for (const point of points) {
      const item = document.createElement('li');
      const region = REGIONS[point.region]?.name ?? point.region;
      item.textContent = `${region} · ${Math.round(point.adhesion * 100)}%`;
      const bar = document.createElement('div');
      bar.className = 'bar';
      const fill = document.createElement('i');
      const quality = clamp(point.quality);
      fill.style.width = `${Math.round(quality * 100)}%`;
      fill.style.background = quality > 0.55 ? 'var(--good)' : quality > 0.28 ? 'var(--partial)' : 'var(--poor)';
      bar.append(fill);
      item.append(bar);
      list.append(item);
    }
  }

  capture() {
    try {
      const url = this.view.capture();
      const link = document.createElement('a');
      link.href = url;
      link.download = 'parede-da-lagartixa.png';
      link.click();
      this.feedback('Captura PNG gerada a partir da cena real.');
    } catch (error) {
      void error;
      this.feedback('Não foi possível capturar a cena neste navegador.');
    }
  }

  consumeEvents() {
    for (const event of this.gecko.drainEvents()) {
      if (event.type === 'passo') {
        this.audio.step(this.gecko.feet[0].quality);
        this.feedback(event.detail);
      } else {
        this.feedback(event.detail);
      }
      if (event.type === 'estagio' || event.type === 'livre') this.updateStageUi();
    }
  }

  loop(now) {
    if (this.disposed) return;
    const delta = Math.min(0.1, (now - this.previousTime) / 1000 || 0);
    this.previousTime = now;
    if (!this.paused) {
      this.accumulator += delta;
      let guard = 0;
      while (this.accumulator >= FIXED_DT && guard < 6) {
        this.gecko.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
        guard++;
      }
      if (guard >= 6) this.accumulator = 0;
      this.consumeEvents();
    }
    const motion = this.preferences.reducedMotion ? 0.25 : 1;
    this.view.render(this.gecko, delta * motion);
    this.updateReadout();
    this.updateTrail();
    this.updateMetrics(delta);
    this.audio.sync(this.paused);
    requestAnimationFrame((time) => this.loop(time));
  }

  updateMetrics(delta) {
    this.frameTimes.push(delta);
    if (this.frameTimes.length > 40) this.frameTimes.shift();
    const average = this.frameTimes.reduce((sum, value) => sum + value, 0) / this.frameTimes.length;
    this.fps = average > 0 ? Math.round(1 / average) : 0;
    if (!this.panelOpen) return;
    const stats = this.view.stats ?? {};
    $('metrics').textContent = `${this.fps} fps · ${stats.drawCalls ?? 0} draws · ${stats.triangles ?? 0} tri · ${stats.textures ?? 0} texturas`;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.events.abort();
    this.view.dispose?.();
    this.audio.dispose();
  }
}

const app = new ParedeLab();
window.__PAREDE_LAGARTIXA__ = app;

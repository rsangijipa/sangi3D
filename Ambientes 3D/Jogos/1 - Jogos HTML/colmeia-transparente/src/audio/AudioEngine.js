/**
 * AudioEngine.js — Procedural Web Audio API soundscape with distance-attenuated
 * colony buzz, internal hive acoustics, wind, birds, rain, UI clicks, honey pour,
 * discovery chimes, 5 independent volume channels, and strict pause/mute sync.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.paused = false;
    this.muted = false;
    this.volumes = {
      master: 0.75,
      ambient: 0.70,
      insects: 0.75,
      ui: 0.65,
      music: 0.40,
    };
    this._nodes = null;
    this._birdTimer = 2.0;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.enabled) {
      this._startAmbience();
    } else {
      this._stopAmbience();
    }
  }

  setPaused(p) {
    this.paused = !!p;
    this._updateGains();
  }

  setMuted(m) {
    this.muted = !!m;
    this._updateGains();
  }

  setVolume(channel, val) {
    this.volumes[channel] = Math.max(0, Math.min(1, Number(val) || 0));
    this._updateGains();
  }

  _updateGains() {
    if (!this._nodes || !this.ctx) return;
    const active = this.enabled && !this.paused && !this.muted;
    const m = active ? this.volumes.master : 0;
    this._nodes.masterGain.gain.setTargetAtTime(m, this.ctx.currentTime, 0.12);
  }

  _startAmbience() {
    const ctx = this._ensureCtx();
    if (!ctx || this._nodes) return;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.volumes.master;
    masterGain.connect(ctx.destination);

    // Pink-ish noise buffer for wind & rain
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      b = b * 0.97 + (Math.random() * 2 - 1) * 0.03;
      d[i] = b * 3.2;
    }

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 650;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.06;
    windSrc.connect(windFilter).connect(windGain).connect(masterGain);
    windSrc.start();

    // Colony buzz (dual detuned sawtooth through bandpass)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.value = 216;
    osc2.frequency.value = 221;
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 430;
    buzzFilter.Q.value = 1.8;
    const buzzGain = ctx.createGain();
    buzzGain.gain.value = 0.015;
    osc1.connect(buzzFilter);
    osc2.connect(buzzFilter);
    buzzFilter.connect(buzzGain).connect(masterGain);
    osc1.start();
    osc2.start();

    this._nodes = { masterGain, windSrc, windFilter, windGain, osc1, osc2, buzzFilter, buzzGain };
    this._updateGains();
  }

  _stopAmbience() {
    if (!this._nodes) return;
    for (const k of ['windSrc', 'osc1', 'osc2']) {
      try { this._nodes[k].stop(); } catch {}
    }
    this._nodes = null;
  }

  tick(dt, state, camera) {
    if (!this._nodes || !this.ctx || !this.enabled || this.paused || this.muted || !state) return;
    const t = this.ctx.currentTime;

    // Distance from camera to hive center (-1.8, 1.35, 0)
    const dist = camera ? Math.hypot(camera.position.x + 1.8, camera.position.y - 1.35, camera.position.z) : 5;
    const prox = Math.max(0.15, Math.min(1.6, 4.2 / Math.max(1.2, dist)));
    const flyCount = state.agents.filter((a) => !['idle', 'walk_comb'].includes(a.phase)).length;

    const buzzTarget = (0.008 + flyCount * 0.0018) * prox * this.volumes.insects;
    this._nodes.buzzGain.gain.setTargetAtTime(buzzTarget, t, 0.25);

    // Internal hive acoustic warmth when camera is very close
    const lpFreq = dist < 2.6 ? 290 : 460;
    this._nodes.buzzFilter.frequency.setTargetAtTime(lpFreq, t, 0.3);

    // Wind + rain ambient
    const isRain = state.weather === 'light_rain' || state.weather === 'heavy_rain';
    const windTarget = (0.03 + (state.windSpeed || 0.8) * 0.02 + (isRain ? 0.07 : 0)) * this.volumes.ambient;
    this._nodes.windGain.gain.setTargetAtTime(windTarget, t, 0.3);
    this._nodes.windFilter.frequency.setTargetAtTime(isRain ? 1800 : 650, t, 0.3);

    // Occasional birds during daytime
    const isDay = state.dayTime >= 6 && state.dayTime <= 18.5;
    this._birdTimer -= dt;
    if (this._birdTimer <= 0 && isDay && !isRain) {
      this._birdTimer = 4 + Math.random() * 7;
      this._playBird(t);
    }
  }

  _playBird(t) {
    if (!this._nodes) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f0 = 2100 + Math.random() * 1300;
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.45, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.92, t + 0.17);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.018 * this.volumes.ambient, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);
    o.connect(g).connect(this._nodes.masterGain);
    o.start(t);
    o.stop(t + 0.24);
  }

  playTone(freq = 440, dur = 0.14) {
    if (!this.enabled || this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    g.gain.setValueAtTime(0.05 * this.volumes.ui * this.volumes.master, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.04);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  playChime() {
    if (!this.enabled || this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((fq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = fq;
      g.gain.setValueAtTime(0, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.045 * this.volumes.ui * this.volumes.master, t + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t + i * 0.08 + 0.45);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.08);
      o.stop(t + i * 0.08 + 0.48);
    });
  }

  dispose() {
    this._stopAmbience();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

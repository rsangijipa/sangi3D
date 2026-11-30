/**
 * AudioManager — Procedural Web Audio engine for Arquitetura Esquecida.
 * Synthesizes wind through openings, distant urban/bird ambience,
 * subtle structural creaks, and footsteps without external audio files.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.channels = {};
    this.volumes = {
      wind: 0.45,
      city: 0.35,
      creaks: 0.25,
      steps: 0.4,
    };
    this.muted = Boolean(window.__SANGI_MUTED__);
    this.paused = false;
    this.timeline = 0;
    this._creakTimer = 0;
    this._stepCooldown = 0;
    this._unlocked = false;
  }

  unlock() {
    if (this._unlocked) {
      if (this.ctx && this.ctx.state === 'suspended' && !this.muted && !this.paused) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);

      this._setupWind();
      this._setupCityAndBirds();
      this._setupCreakChannel();
      this._setupStepsChannel();
      this._unlocked = true;

      if (this.paused || this.muted) {
        this.ctx.suspend().catch(() => {});
      }
    } catch (e) {
      // Audio unavailable
    }
  }

  _createNoiseBuffer(seconds = 3) {
    const sr = this.ctx.sampleRate;
    const len = sr * seconds;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.5;
    }
    return buf;
  }

  _setupWind() {
    const gain = this.ctx.createGain();
    gain.gain.value = this.volumes.wind * 0.32;
    gain.connect(this.master);

    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(4);
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(gain);
    src.start();
    lfo.start();
    this.channels.wind = { gain, src, lfo };
  }

  _setupCityAndBirds() {
    const gain = this.ctx.createGain();
    gain.gain.value = this.volumes.city * 0.22;
    gain.connect(this.master);

    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(3);
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;

    src.connect(lp);
    lp.connect(gain);
    src.start();
    this.channels.city = { gain, src };
  }

  _setupCreakChannel() {
    const gain = this.ctx.createGain();
    gain.gain.value = this.volumes.creaks;
    gain.connect(this.master);
    this.channels.creaks = { gain };
  }

  _setupStepsChannel() {
    const gain = this.ctx.createGain();
    gain.gain.value = this.volumes.steps;
    gain.connect(this.master);
    this.channels.steps = { gain };
  }

  setCategoryVolume(cat, val) {
    this.volumes[cat] = Math.max(0, Math.min(1, val));
    if (!this.ctx || !this.channels[cat]) return;
    const scale = cat === 'wind' ? 0.32 : cat === 'city' ? 0.22 : 1;
    this.channels[cat].gain.gain.setTargetAtTime(this.volumes[cat] * scale, this.ctx.currentTime, 0.08);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.05);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.ctx) return;
    if (this.paused) this.ctx.suspend().catch(() => {});
    else if (!this.muted) this.ctx.resume().catch(() => {});
  }

  setTimeline(t) {
    this.timeline = t;
  }

  playFootstep(onWood = false) {
    if (!this._unlocked || this.muted || this.paused || !this.ctx || this._stepCooldown > 0) return;
    this._stepCooldown = 0.36;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = onWood ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(onWood ? 115 : 85, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.channels.steps.gain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  _triggerCreakOrChirp() {
    if (!this._unlocked || this.muted || this.paused || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.timeline < 0.5 && this.volumes.creaks > 0.05 && Math.random() < 0.55) {
      // Subtle wood/metal creak in deteriorated state
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const f0 = 180 + Math.random() * 140;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.linearRampToValueAtTime(f0 * 0.72, now + 0.45);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f0 * 1.4;
      bp.Q.value = 6;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.035, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.channels.creaks.gain);
      osc.start(now);
      osc.stop(now + 0.52);
    } else if (this.volumes.city > 0.05) {
      // Soft distant bird chirp
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const base = 2100 + Math.random() * 800;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.08);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.channels.city.gain);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  update(dt) {
    if (this._stepCooldown > 0) this._stepCooldown -= dt;
    this._creakTimer += dt;
    if (this._creakTimer > 4.5 + Math.random() * 3.5) {
      this._creakTimer = 0;
      this._triggerCreakOrChirp();
    }
  }

  dispose() {
    if (this.ctx) {
      try { this.ctx.close(); } catch (e) {}
      this.ctx = null;
    }
  }
}

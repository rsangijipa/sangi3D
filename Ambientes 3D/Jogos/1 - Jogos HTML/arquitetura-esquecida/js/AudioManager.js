/**
 * AudioManager v2.0 — Procedural Web Audio engine.
 * AE-07: Tracks _manualPause; visibilitychange only auto-pauses if NOT manually paused.
 * New: surface-aware footsteps, historical soundscape (telegraph, clock).
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.channels = {};
    this.volumes = { wind: 0.45, city: 0.35, creaks: 0.25, steps: 0.4 };
    this.muted = Boolean(window.__SANGI_MUTED__);
    this.paused = false;
    this._manualPause = false; // AE-07
    this.timeline = 0;
    this._creakTimer = 0;
    this._stepCooldown = 0;
    this._unlocked = false;
    this._telegraphTimer = 0;
    this._clockTimer = 0;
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
    this.channels[cat].gain.gain.setTargetAtTime(
      this.volumes[cat] * scale, this.ctx.currentTime, 0.08
    );
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.05);
  }

  /**
   * AE-07: Manual pause — sets _manualPause flag so visibilitychange
   * won't clobber a manual resume.
   */
  setPaused(paused, manual = false) {
    if (manual) this._manualPause = paused;
    this.paused = Boolean(paused);
    if (!this.ctx) return;
    if (this.paused) this.ctx.suspend().catch(() => {});
    else if (!this.muted) this.ctx.resume().catch(() => {});
  }

  /** Called by visibilitychange — only auto-pauses if not manually paused by user. */
  setAutoVisibilityPause(hidden) {
    if (hidden) {
      this.ctx?.suspend().catch(() => {});
    } else if (!this._manualPause && !this.muted) {
      this.ctx?.resume().catch(() => {});
    }
  }

  setTimeline(t) {
    this.timeline = t;
  }

  /**
   * Surface-aware footstep synthesis.
   * surface ∈ 'wood' | 'tile' | 'marble' | 'dirt' | 'rubble' | 'wet'
   */
  playFootstep(surface = 'tile') {
    if (!this._unlocked || this.muted || this.paused || !this.ctx || this._stepCooldown > 0) return;
    this._stepCooldown = 0.34;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    const params = {
      wood:   { type: 'triangle', freq: 115, freqEnd: 42, dur: 0.11, vol: 0.18 },
      tile:   { type: 'sine',     freq: 190, freqEnd: 60, dur: 0.07, vol: 0.14 },
      marble: { type: 'sine',     freq: 240, freqEnd: 80, dur: 0.06, vol: 0.12 },
      dirt:   { type: 'sawtooth', freq:  65, freqEnd: 25, dur: 0.14, vol: 0.22 },
      rubble: { type: 'square',   freq:  80, freqEnd: 30, dur: 0.16, vol: 0.20 },
      wet:    { type: 'sine',     freq: 155, freqEnd: 55, dur: 0.09, vol: 0.16 },
    };
    const p = params[surface] ?? params.tile;

    osc.type = p.type;
    osc.frequency.setValueAtTime(p.freq, now);
    osc.frequency.exponentialRampToValueAtTime(p.freqEnd, now + p.dur);
    g.gain.setValueAtTime(p.vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + p.dur + 0.01);
    osc.connect(g);
    g.connect(this.channels.steps.gain);
    osc.start(now);
    osc.stop(now + p.dur + 0.02);
  }

  /** Historical telegraph click sound */
  _playTelegraphClick() {
    if (!this._unlocked || this.muted || this.paused || !this.ctx) return;
    const now = this.ctx.currentTime;
    // A sharp metallic click via noise burst
    const bufLen = this.ctx.sampleRate * 0.04;
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.08));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hpf = this.ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.value = 0.06;
    src.connect(hpf);
    hpf.connect(g);
    g.connect(this.master);
    src.start(now);
  }

  /** Historical clock tick */
  _playClockTick() {
    if (!this._unlocked || this.muted || this.paused || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 1050;
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  _triggerCreakOrChirp() {
    if (!this._unlocked || this.muted || this.paused || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.timeline < 0.5 && this.volumes.creaks > 0.05 && Math.random() < 0.55) {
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
      osc.connect(bp); bp.connect(g); g.connect(this.channels.creaks.gain);
      osc.start(now); osc.stop(now + 0.52);
    } else if (this.volumes.city > 0.05) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const base = 2100 + Math.random() * 800;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.08);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g); g.connect(this.channels.city.gain);
      osc.start(now); osc.stop(now + 0.15);
    }
  }

  update(dt) {
    if (this._stepCooldown > 0) this._stepCooldown -= dt;

    this._creakTimer += dt;
    if (this._creakTimer > 4.5 + Math.random() * 3.5) {
      this._creakTimer = 0;
      this._triggerCreakOrChirp();
    }

    // Historical soundscape: telegraph clicks and clock ticks
    if (this.timeline > 0.45) {
      this._telegraphTimer += dt;
      if (this._telegraphTimer > 0.6 + Math.random() * 1.2) {
        this._telegraphTimer = 0;
        // Morse-like burst of 1-4 clicks
        const clicks = 1 + Math.floor(Math.random() * 4);
        for (let i = 0; i < clicks; i++) {
          setTimeout(() => this._playTelegraphClick(), i * 90);
        }
      }
      this._clockTimer += dt;
      if (this._clockTimer > 1.0) {
        this._clockTimer -= 1.0;
        this._playClockTick();
      }
    } else {
      this._telegraphTimer = 0;
      this._clockTimer = 0;
    }
  }

  dispose() {
    if (this.ctx) {
      try { this.ctx.close(); } catch (e) {}
      this.ctx = null;
    }
  }
}

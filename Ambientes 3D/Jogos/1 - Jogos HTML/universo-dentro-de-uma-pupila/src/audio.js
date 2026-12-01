// Trilha discreta: zumbido de laboratório que se transforma em atmosfera espacial. Opcional, iniciada por gesto.
export class AudioBus {
  constructor() { this.ctx = null; this.volume = 0.5; this.muted = false; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    // laboratório: zumbido grave filtrado + ruído suave
    this.hum = ctx.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 55;
    this.humF = ctx.createBiquadFilter(); this.humF.type = 'lowpass'; this.humF.frequency.value = 180;
    this.humG = ctx.createGain(); this.humG.gain.value = 0;
    this.hum.connect(this.humF); this.humF.connect(this.humG); this.humG.connect(this.master); this.hum.start();
    // espaço: três senoides em quintas com LFO lento
    this.padG = ctx.createGain(); this.padG.gain.value = 0; this.padG.connect(this.master);
    this.pad = [110, 164.8, 247.2].map((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = i * 4;
      const g = ctx.createGain(); g.gain.value = 0.33; o.connect(g); g.connect(this.padG); o.start(); return o;
    });
    this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 0.07;
    const lg = ctx.createGain(); lg.gain.value = 0.25; this.lfo.connect(lg); lg.connect(this.padG.gain); this.lfo.start();
    this._apply();
  }
  _apply() {
    if (!this.ctx) return;
    const m = this.muted || window.__SANGI_MUTED__ ? 0 : this.volume;
    this.master.gain.setTargetAtTime(m * 0.5, this.ctx.currentTime, 0.1);
  }
  setVolume(v) { this.volume = v; this._apply(); }
  setMuted(m) { this.muted = m; this._apply(); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  /** t: 0 (laboratório) → 1 (espaço); light: intensidade da luz. */
  update(t, light) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.humG.gain.setTargetAtTime(0.12 * (1 - Math.min(1, t * 1.4)) * (0.6 + 0.6 * light), now, 0.3);
    this.padG.gain.setTargetAtTime(0.16 * Math.max(0, (t - 0.45) / 0.55), now, 0.5);
  }
  dispose() { if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; } }
}

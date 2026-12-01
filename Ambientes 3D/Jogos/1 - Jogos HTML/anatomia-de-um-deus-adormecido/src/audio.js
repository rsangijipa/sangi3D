// Áudio sintetizado (Web Audio): vento, água interna e batimentos abafados. Iniciado por gesto.
export class AudioBus {
  constructor() { this.ctx = null; this.volume = 0.6; this.muted = false; this.scale = 'surface'; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    // vento
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 420; this.windF.Q.value = 0.6;
    this.windG = ctx.createGain(); this.windG.gain.value = 0;
    noise().connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master);
    // água interna
    this.waterF = ctx.createBiquadFilter(); this.waterF.type = 'lowpass'; this.waterF.frequency.value = 520;
    this.waterG = ctx.createGain(); this.waterG.gain.value = 0;
    noise().connect(this.waterF); this.waterF.connect(this.waterG); this.waterG.connect(this.master);
    // batimento
    this.heartG = ctx.createGain(); this.heartG.gain.value = 0.2;
    this.heartF = ctx.createBiquadFilter(); this.heartF.type = 'lowpass'; this.heartF.frequency.value = 150;
    this.heartG.connect(this.heartF); this.heartF.connect(this.master);
    this._apply();
  }

  _apply() {
    if (!this.ctx) return;
    const m = this.muted || window.__SANGI_MUTED__ ? 0 : this.volume;
    this.master.gain.setTargetAtTime(m * 0.8, this.ctx.currentTime, 0.1);
  }
  setVolume(v) { this.volume = v; this._apply(); }
  setMuted(m) { this.muted = m; this._apply(); }
  setScale(s) { this.scale = s; }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  /** Chamado a cada passo de simulação (30 Hz). */
  update(insp, pulse) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.scale;
    const wind = s === 'surface' ? 0.22 : 0.015;
    const water = s === 'organ' ? 0.22 : s === 'cap' ? 0.32 : 0.0;
    this.windG.gain.setTargetAtTime(wind * (0.7 + 0.5 * insp), t, 0.3);
    this.windF.frequency.setTargetAtTime(320 + 380 * insp, t, 0.3);
    this.waterG.gain.setTargetAtTime(water * (0.8 + 0.3 * pulse), t, 0.3);
    this.waterF.frequency.setTargetAtTime(380 + 340 * pulse, t, 0.2);
    this.heartG.gain.setTargetAtTime(s === 'surface' ? 0.08 : s === 'organ' ? 0.55 : 0.8, t, 0.4);
  }

  thump() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    for (const [dt, f, a] of [[0, 58, 1], [0.2, 48, 0.7]]) {
      const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.6, t + dt); o.frequency.exponentialRampToValueAtTime(f, t + dt + 0.08);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(a, t + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.22);
      o.connect(g); g.connect(this.heartG); o.start(t + dt); o.stop(t + dt + 0.3);
    }
  }

  dispose() { if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; } }
}

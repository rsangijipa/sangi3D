// Motor de áudio procedural via Web Audio API.
// Só inicializa após interação explícita do usuário (sem reprodução automática).

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.muted = false;
    this.sfxVolume = 0.5;
    this.ambientVolume = 0.25;
    this._ambientGain = null;
    this._ambientNodes = [];
    this._noiseBuffer = null;
  }

  ensureContext() {
    if (!this.enabled || this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this._buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (this.enabled && !this.muted) {
      this.ensureContext();
      this.startAmbient();
    } else {
      this.stopAmbient();
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this._ambientGain && this.ctx) {
      this._ambientGain.gain.setTargetAtTime(this.muted ? 0 : this.ambientVolume * 0.14, this.ctx.currentTime, 0.08);
    }
    if (!this.muted && this.enabled) this.startAmbient();
  }

  setVolumes({ sfx, ambient }) {
    if (typeof sfx === 'number') this.sfxVolume = Math.max(0, Math.min(1, sfx));
    if (typeof ambient === 'number') {
      this.ambientVolume = Math.max(0, Math.min(1, ambient));
      if (this._ambientGain && this.ctx && !this.muted) {
        this._ambientGain.gain.setTargetAtTime(this.ambientVolume * 0.14, this.ctx.currentTime, 0.08);
      }
    }
  }

  startAmbient() {
    const ctx = this.ensureContext();
    if (!ctx || this._ambientNodes.length) return;
    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : this.ambientVolume * 0.14;
    gain.connect(ctx.destination);
    this._ambientGain = gain;

    // Vento suave filtrado na janela
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.4;
    src.connect(filter);
    filter.connect(gain);
    src.start();
    this._ambientNodes.push(src, filter);

    // Pássaros distantes ocasionais
    this._birdTimer = setInterval(() => {
      if (!this.enabled || this.muted || document.hidden) return;
      if (Math.random() < 0.35) this._playBirdChirp();
    }, 3800);
  }

  stopAmbient() {
    clearInterval(this._birdTimer);
    for (const n of this._ambientNodes) {
      try { n.stop?.(); n.disconnect?.(); } catch {}
    }
    this._ambientNodes = [];
    this._ambientGain = null;
  }

  _playBirdChirp() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const base = 2100 + Math.random() * 900;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(this.ambientVolume * 0.04, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  play(type) {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.18;

    switch (type) {
      case 'trim':
      case 'scissors': {
        // Som metálico nítido das lâminas cortando a haste
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1650, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.065);
        g.gain.setValueAtTime(vol * 0.9, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.085);
        this._noiseBurst(0.045, 2400, vol * 0.6);
        break;
      }
      case 'leaf':
        this._noiseBurst(0.07, 1600, vol * 0.45);
        break;
      case 'paper':
      case 'wrap':
        this._noiseBurst(0.16, 1100, vol * 0.55);
        break;
      case 'cellophane':
        this._noiseBurst(0.18, 3600, vol * 0.55);
        break;
      case 'ribbon':
        this._noiseBurst(0.12, 2200, vol * 0.35);
        break;
      case 'water':
      case 'pour':
        this._noiseBurst(0.32, 750, vol * 0.45);
        break;
      case 'spray':
        this._noiseBurst(0.14, 4200, vol * 0.5);
        break;
      case 'ceramic': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.12);
        g.gain.setValueAtTime(vol * 0.55, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
      }
      case 'wood':
      case 'drawer': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
        g.gain.setValueAtTime(vol * 0.7, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      }
      case 'shutter': {
        this._noiseBurst(0.04, 2800, vol * 0.8);
        setTimeout(() => this._noiseBurst(0.035, 2200, vol * 0.5), 55);
        break;
      }
      case 'step': {
        this._noiseBurst(0.05, 320, vol * 0.35);
        break;
      }
    }
  }

  _noiseBurst(duration, freq, volume) {
    const ctx = this.ctx;
    if (!ctx || !this._noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  dispose() {
    this.stopAmbient();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

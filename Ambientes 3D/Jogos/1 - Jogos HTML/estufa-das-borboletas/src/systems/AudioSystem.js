/**
 * Paisagem sonora espacial procedural via Web Audio API.
 * Camadas independentes: vento/folhas, água corrente/fonte, chuva,
 * pássaros distantes, irrigação e efeitos táteis de interface e fotografia.
 */

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.muted = true;
    this.ambientVolume = 0.45;
    this.sfxVolume = 0.55;
    this.initialized = false;
    this.birdTimer = 0;
  }

  ensureContext() {
    if (this.muted) return false;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this.initialized) this.setupLayers();
      return true;
    } catch {
      return false;
    }
  }

  createNoiseBuffer(seconds = 3) {
    const sr = this.ctx.sampleRate;
    const len = sr * seconds;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 2.8;
    }
    return buf;
  }

  setupLayers() {
    this.initialized = true;
    const noiseBuf = this.createNoiseBuffer(3);

    this.masterAmbient = this.ctx.createGain();
    this.masterAmbient.gain.value = this.muted ? 0 : this.ambientVolume;
    this.masterAmbient.connect(this.ctx.destination);

    // 1. Vento e folhas
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 1.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.08;
    windSrc.connect(windFilter).connect(this.windGain).connect(this.masterAmbient);
    windSrc.start();

    // 2. Água corrente / fonte
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = noiseBuf;
    waterSrc.loop = true;
    const waterFilter = this.ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 1050;
    waterFilter.Q.value = 2.2;
    this.waterGain = this.ctx.createGain();
    this.waterGain.gain.value = 0.065;
    waterSrc.connect(waterFilter).connect(this.waterGain).connect(this.masterAmbient);
    waterSrc.start();

    // 3. Chuva e irrigação
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1600;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.masterAmbient);
    rainSrc.start();

    this.windFilter = windFilter;
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (!this.muted) this.ensureContext();
    if (this.masterAmbient && this.ctx) {
      this.masterAmbient.gain.setTargetAtTime(this.muted ? 0 : this.ambientVolume, this.ctx.currentTime, 0.12);
    }
  }

  setVolumes(ambient, sfx) {
    this.ambientVolume = ambient;
    this.sfxVolume = sfx;
    if (this.masterAmbient && this.ctx && !this.muted) {
      this.masterAmbient.gain.setTargetAtTime(ambient, this.ctx.currentTime, 0.1);
    }
  }

  update(dt, env) {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const windLevel = 0.04 + (env.wind || 0.2) * 0.16;
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(320 + (env.wind || 0.2) * 350, now, 0.3);

    const rainTarget =
      env.weather === 'tropical_rain'
        ? 0.22
        : env.weather === 'light_rain'
          ? 0.11
          : env.irrigationActive
            ? 0.07
            : 0;
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.3);

    // Pássaros distantes ocasionais durante o dia
    if (env.luminosity > 0.35 && env.weather !== 'tropical_rain') {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 4.5 + Math.random() * 7;
        this.playBirdChirp();
      }
    }
  }

  playBirdChirp() {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      const base = 1750 + Math.random() * 850;
      o.frequency.setValueAtTime(base, now);
      o.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.07);
      o.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.16);
      const vol = 0.022 * this.ambientVolume;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      o.connect(g).connect(this.ctx.destination);
      o.start(now);
      o.stop(now + 0.19);
    } catch {}
  }

  playTone() {
    if (this.muted || !this.ensureContext()) return;
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(590, now);
      o.frequency.exponentialRampToValueAtTime(340, now + 0.17);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.055 * this.sfxVolume, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      o.connect(g).connect(this.ctx.destination);
      o.start(now);
      o.stop(now + 0.23);
    } catch {}
  }

  playShutter() {
    if (this.muted || !this.ensureContext()) return;
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(920, now);
      o.frequency.exponentialRampToValueAtTime(180, now + 0.055);
      g.gain.setValueAtTime(0.08 * this.sfxVolume, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      o.connect(g).connect(this.ctx.destination);
      o.start(now);
      o.stop(now + 0.075);
    } catch {}
  }

  dispose() {
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {}
      this.ctx = null;
    }
  }
}

/**
 * AudioManager — Procedural Web Audio for A Cidade em Neon:
 * rain on asphalt, distant engines/tires, establishment murmur, and steam/fans.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.channels = {};
    this.volumes = { rain: 0.45, traffic: 0.35, murmur: 0.3, steam: 0.25 };
    this.muted = Boolean(window.__SANGI_MUTED__);
    this.paused = false;
    this._unlocked = false;
    this.rainIntensity = 0.45;
  }

  unlock() {
    if (this._unlocked) {
      if (this.ctx?.state === 'suspended' && !this.muted && !this.paused) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      const noiseBuf = this._makeNoise(4);
      this._addLoop('rain', noiseBuf, 'bandpass', 1800, 0.7, this.volumes.rain * 0.24 * this.rainIntensity);
      this._addLoop('traffic', noiseBuf, 'lowpass', 160, 0.8, this.volumes.traffic * 0.28);
      this._addLoop('murmur', noiseBuf, 'bandpass', 480, 1.8, this.volumes.murmur * 0.14);
      this._addLoop('steam', noiseBuf, 'highpass', 2400, 0.5, this.volumes.steam * 0.08);
      this._unlocked = true;
      if (this.paused || this.muted) this.ctx.suspend().catch(() => {});
    } catch (e) {}
  }

  _makeNoise(sec) {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * sec, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _addLoop(name, buf, filterType, freq, q, initGain) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = initGain;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    this.channels[name] = { gain, src };
  }

  setCategoryVolume(cat, val) {
    this.volumes[cat] = Math.max(0, Math.min(1, val));
    this._syncGain(cat);
  }

  setRainIntensity(val) {
    this.rainIntensity = Math.max(0, Math.min(1, val));
    this._syncGain('rain');
  }

  _syncGain(cat) {
    if (!this.ctx || !this.channels[cat]) return;
    const scales = {
      rain: 0.24 * this.rainIntensity,
      traffic: 0.28,
      murmur: 0.14,
      steam: 0.08,
    };
    this.channels[cat].gain.gain.setTargetAtTime(this.volumes[cat] * scales[cat], this.ctx.currentTime, 0.08);
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  setPaused(p) {
    this.paused = Boolean(p);
    if (!this.ctx) return;
    if (this.paused) this.ctx.suspend().catch(() => {});
    else if (!this.muted) this.ctx.resume().catch(() => {});
  }

  dispose() {
    if (this.ctx) {
      try { this.ctx.close(); } catch (e) {}
      this.ctx = null;
    }
  }
}

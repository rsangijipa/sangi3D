/**
 * Expanded Procedural Web Audio API Soundscape
 * Variations for grains (pebbles, sand, charcoal, soil, organic, moss),
 * water (spray, droplets, rain), glass, tools/wood/leaves, with category mutes.
 */
export class TerrariumAudio {
  constructor(state) {
    this.state = state;
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.rainGain = null;
    this.activeVoices = 0;
    this.maxVoices = 8;
    this.noiseBuffer = null;
  }

  unlock() {
    if (!this.state.soundEnabled || window.__SANGI_MUTED__) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -18;
        this.limiter.knee.value = 12;
        this.limiter.ratio.value = 12;

        this.master = this.ctx.createGain();
        this.master.gain.value = 0.065;
        this.master.connect(this.limiter);
        this.limiter.connect(this.ctx.destination);

        const sr = this.ctx.sampleRate;
        this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

        // Gentle rain/ambience loop (muted until rainEnabled & ambience category active)
        const rainSrc = this.ctx.createBufferSource();
        rainSrc.buffer = this.noiseBuffer;
        rainSrc.loop = true;
        const rainFilter = this.ctx.createBiquadFilter();
        rainFilter.type = 'lowpass';
        rainFilter.frequency.value = 1100;
        this.rainGain = this.ctx.createGain();
        this.rainGain.gain.value = 0.0;
        rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.master);
        rainSrc.start();
      } catch {
        this.ctx = null;
        return;
      }
    }
    try {
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      this.syncAmbience();
    } catch {}
  }

  syncAmbience() {
    if (!this.ctx || !this.rainGain) return;
    const active =
      this.state.soundEnabled &&
      !window.__SANGI_MUTED__ &&
      this.state.audioCategories.ambience &&
      this.state.rainEnabled;
    this.rainGain.gain.setTargetAtTime(active ? 0.22 : 0.0, this.ctx.currentTime, 0.15);
  }

  canPlay(category) {
    if (!this.state.soundEnabled || window.__SANGI_MUTED__) return false;
    if (category && !this.state.audioCategories[category]) return false;
    return this.ctx && this.ctx.state === 'running' && this.activeVoices < this.maxVoices;
  }

  playGrain(layerId) {
    if (!this.canPlay('grains')) return;
    const now = this.ctx.currentTime;
    this.activeVoices++;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const freqMap = {
      pedriscos: 2600,
      areia: 3200,
      carvao: 1900,
      substrato: 900,
      materia_organica: 780,
      musgo: 620
    };
    filter.frequency.value = (freqMap[layerId] || 1200) * (0.8 + Math.random() * 0.4);
    filter.Q.value = layerId === 'pedriscos' ? 4.5 : layerId === 'areia' ? 2.6 : 1.7;

    const env = this.ctx.createGain();
    const dur = layerId === 'pedriscos' ? 0.032 : 0.055;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.32 + Math.random() * 0.2, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter).connect(env).connect(this.master);
    src.start(now, Math.random() * 0.6, dur + 0.01);
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  playSpray() {
    if (!this.canPlay('water')) return;
    const now = this.ctx.currentTime;
    this.activeVoices++;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(4200, now);
    hp.frequency.exponentialRampToValueAtTime(2400, now + 0.28);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.65, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    src.connect(hp).connect(env).connect(this.master);
    src.start(now, 0, 0.32);
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  playDrop() {
    if (!this.canPlay('water')) return;
    const now = this.ctx.currentTime;
    this.activeVoices++;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 700 + Math.random() * 520;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.065);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(0.24, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(env).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  playGlass(pitch = 1.0) {
    if (!this.canPlay('glass')) return;
    const now = this.ctx.currentTime;
    this.activeVoices++;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880 * pitch, now);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(0.28, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(env).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.4);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  playTool(kind = 'wood') {
    if (!this.canPlay('tools')) return;
    const now = this.ctx.currentTime;
    this.activeVoices++;
    const osc = this.ctx.createOscillator();
    osc.type = kind === 'snip' ? 'triangle' : 'sine';
    const freq = kind === 'snip' ? 1450 : kind === 'leaf' ? 520 : 280;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.08);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(0.22, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(env).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.11);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }
}

import type { SensorySettings } from '../types';

/**
 * Procedural Web Audio synthesizer for Quintal ao Sol.
 * Unlocked on first user gesture; protected by a soft DynamicsCompressor + gain ceiling
 * so no sudden loud transients ever occur.
 */
export class BackyardAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private birdTimer: number | null = null;

  private settings: SensorySettings;
  private currentWind = 0.45;
  private unlocked = false;
  private disposed = false;

  constructor(initialSettings: SensorySettings) {
    this.settings = { ...initialSettings };
  }

  unlock() {
    if (this.disposed) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Safety compressor & ceiling to prevent any startling loudness
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;

      this.masterGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.ambienceGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      // Generate pink-ish soft noise buffer (3 seconds looping)
      const len = this.ctx.sampleRate * 3;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.95 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.015) * 0.65;
      }

      // Gentle breeze layer
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 1.4;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.08;

      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.ambienceGain);
      windSrc.start();

      this.unlocked = true;
      this.applyVolumes();
      this.scheduleSoftBird();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  updateSettings(settings: SensorySettings) {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  setWindStrength(wind: number) {
    this.currentWind = wind;
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    const freq = 260 + wind * 420;
    const gain = 0.035 + wind * 0.095;
    this.windFilter.frequency.setTargetAtTime(freq, now, 0.45);
    this.windGain.gain.setTargetAtTime(gain, now, 0.45);
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.ambienceGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume * 0.58;
    this.masterGain.gain.setTargetAtTime(master, now, 0.08);
    this.ambienceGain.gain.setTargetAtTime(this.settings.ambienceVolume * 0.75, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.85, now, 0.08);
  }

  private scheduleSoftBird() {
    if (this.disposed) return;
    const delayMs = 6500 + Math.random() * 8500;
    this.birdTimer = window.setTimeout(() => {
      if (!this.disposed && this.unlocked && this.ctx && this.ctx.state === 'running' && !this.settings.muted) {
        this.playDistantBirdChirp();
      }
      this.scheduleSoftBird();
    }, delayMs);
  }

  private playDistantBirdChirp() {
    if (!this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const baseFreq = 1950 + Math.random() * 650;
    const notes = Math.random() > 0.4 ? 2 : 3;

    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.22 + i * 0.05), t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, t + 0.11);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  /** Soft cloth snap & rustle when hanging or fluttering a garment */
  playClothRustle(strength = 1.0) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.12);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.34);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18 * strength, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now, Math.random() * 1.5, 0.38);
  }

  /** Crisp wooden spring clothespin click-clack */
  playClothespinClick(isAttach = true) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;

    // Resonant wood body tap
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const f0 = isAttach ? 720 : 540;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.45, now + 0.055);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);

    // Tiny subtle metal spring ping
    const ping = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(isAttach ? 2150 : 1780, now + 0.01);
    pg.gain.setValueAtTime(0.0001, now + 0.01);
    pg.gain.linearRampToValueAtTime(0.04, now + 0.015);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    ping.connect(pg);
    pg.connect(this.sfxGain);
    ping.start(now + 0.01);
    ping.stop(now + 0.08);
  }

  /** Warm wooden marimba / kalimba harmonic chime when a piece dries or is folded cleanly */
  playWarmChime(celebrate = false) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const notes = celebrate ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  /** Gentle breeze whoosh when user triggers a playful gust */
  playWindGust() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(680, now + 0.45);
    filter.frequency.exponentialRampToValueAtTime(240, now + 1.25);
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now, 0, 1.4);
  }

  /** Soft wooden button tap */
  playSoftTap() {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.045);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  setPaused(paused: boolean) {
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!paused && this.unlocked && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  dispose() {
    this.disposed = true;
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

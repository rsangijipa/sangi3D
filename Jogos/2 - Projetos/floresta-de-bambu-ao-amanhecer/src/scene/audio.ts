/**
 * Procedural Web Audio synthesizer for Floresta de Bambu ao Amanhecer.
 * Unlocked strictly on first user gesture, with master compressor, gain cap,
 * ambient wind/creek/rain layers, hollow bamboo clacks, creaks, chimes, and footsteps.
 */

const PENTATONIC_HZ = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export class BambooAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled = true;
  private volume = 0.65;
  private initialized = false;
  private suspended = false;
  private activeVoices = 0;
  private lastClackTime = 0;
  private lastCreakTime = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended' && this.enabled && !this.suspended) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master compressor + gain cap so sounds never clip
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.22;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? this.volume * 0.65 : 0;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      // Generate 3-second seamless pink-tinted noise buffer
      const sr = ctx.sampleRate;
      const len = sr * 3;
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.09) * 1.4));
      }
      this.noiseBuffer = buf;

      // 1. Canopy Wind Rustle layer
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 520;
      windFilter.Q.value = 1.1;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.08;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Babbling Creek Brook layer
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = buf;
      waterSrc.loop = true;

      const waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'bandpass';
      waterFilter.frequency.value = 1050;
      waterFilter.Q.value = 0.7;

      const waterShelf = ctx.createBiquadFilter();
      waterShelf.type = 'highpass';
      waterShelf.frequency.value = 320;

      const waterGain = ctx.createGain();
      waterGain.gain.value = 0.07;

      waterSrc.connect(waterShelf);
      waterShelf.connect(waterFilter);
      waterFilter.connect(waterGain);
      waterGain.connect(master);
      waterSrc.start();
      this.waterGain = waterGain;

      // 3. Soft Rain Patter layer
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 2600;
      rainFilter.Q.value = 0.65;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0;

      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainGain = rainGain;

      this.initialized = true;
    } catch {
      // AudioContext unavailable
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.unlock();
    this.updateMasterGain();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.updateMasterGain();
  }

  public setSuspended(paused: boolean): void {
    this.suspended = paused;
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!paused && this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private updateMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && !this.suspended ? this.volume * 0.65 : 0;
    this.masterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  public updateAmbience(
    windEnergy: number,
    distToStream: number,
    rainIntensity: number
  ): void {
    if (!this.initialized || !this.ctx || !this.enabled || this.suspended) return;
    const now = this.ctx.currentTime;

    // Modulate canopy rustle frequency & gain smoothly with local wind energy
    const clampedWind = Math.max(0.05, Math.min(1.6, windEnergy));
    if (this.windFilter && this.windGain) {
      this.windFilter.frequency.setTargetAtTime(340 + clampedWind * 760, now, 0.25);
      this.windGain.gain.setTargetAtTime(0.04 + clampedWind * 0.2, now, 0.22);
    }

    // Spatial creek murmur louder near banks/bridges
    if (this.waterGain) {
      const prox = 1 / (1 + Math.max(0, distToStream) * 0.14);
      this.waterGain.gain.setTargetAtTime(0.025 + prox * 0.16, now, 0.2);
    }

    // Monsoon rain intensity
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.22, now, 0.35);
    }

    // Subtle wooden creak when strong gusts flex bamboo stalks
    if (clampedWind > 0.95 && now - this.lastCreakTime > 2.4 && Math.random() < 0.03) {
      this.playBambooCreak(clampedWind * 0.35);
      this.lastCreakTime = now;
    }
  }

  /**
   * Hollow wooden bamboo stalk collision clack (inharmonic resonant tube modes).
   */
  public playBambooClack(intensity: number, pitchFactor = 1.0, distance = 5.0): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled || this.suspended) return;
    const now = this.ctx.currentTime;
    if (now - this.lastClackTime < 0.075 || this.activeVoices > 12) return;
    this.lastClackTime = now;

    const atten = 1 / (1 + distance * 0.09);
    const gainAmp = Math.min(0.45, intensity * atten * 0.42);
    if (gainAmp < 0.012) return;

    this.activeVoices++;
    const baseFreq = (280 + Math.random() * 140) * pitchFactor;

    // Two inharmonic hollow bamboo cavity modes (1.0x and 2.58x)
    const freqs = [baseFreq, baseFreq * 2.58];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * 1.04, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.09);

      const amp = idx === 0 ? gainAmp : gainAmp * 0.42;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 0.14 : 0.07));

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
      if (idx === 0) {
        osc.onended = () => {
          this.activeVoices = Math.max(0, this.activeVoices - 1);
        };
      }
    });
  }

  /**
   * Subtle flexing bamboo stalk creak under strong wind gusts.
   */
  public playBambooCreak(intensity = 0.25): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled || this.suspended) return;
    if (this.activeVoices > 10) return;
    const now = this.ctx.currentTime;
    this.activeVoices++;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const startF = 125 + Math.random() * 65;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.linearRampToValueAtTime(startF * 0.72, now + 0.42);

    filter.type = 'bandpass';
    filter.frequency.value = 480 + Math.random() * 240;
    filter.Q.value = 6.5;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.08, intensity * 0.09), now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.5);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  /**
   * Deep resonant Shishi-Odoshi hollow bamboo knock against stone.
   */
  public playShishiKnock(distance = 4.0): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled || this.suspended) return;
    const now = this.ctx.currentTime;
    const atten = 1 / (1 + distance * 0.085);
    const amp = 0.42 * atten;
    if (amp < 0.015) return;

    [195, 498, 920].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.22);

      const level = amp * (i === 0 ? 1.0 : i === 1 ? 0.55 : 0.22);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(level, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (0.28 - i * 0.07));

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  /**
   * Gentle pentatonic bamboo wind chime resonance.
   */
  public playWindChime(distance = 5.0): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled || this.suspended) return;
    const now = this.ctx.currentTime;
    const atten = 1 / (1 + distance * 0.08);
    const amp = 0.22 * atten;
    if (amp < 0.012) return;

    const note = PENTATONIC_HZ[Math.floor(Math.random() * PENTATONIC_HZ.length)];
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.15);
  }

  /**
   * Soft footsteps distinguishing stepping stone gravel vs hollow bamboo bridge planks.
   */
  public playFootstep(onBridge: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.noiseBuffer || !this.enabled || this.suspended) {
      return;
    }
    const now = this.ctx.currentTime;

    if (onBridge) {
      // Hollow wooden bamboo bridge plank step
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const f = 148 + Math.random() * 34;
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.08);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);
    } else {
      // Soft mossy stone / leaf crunch
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 820 + Math.random() * 280;
      filter.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now, Math.random() * 1.5, 0.11);
    }
  }

  /**
   * Crisp artisanal bamboo binding double-tap when placing or rotating a craft.
   */
  public playCraftTap(): void {
    this.playBambooClack(0.62, 1.25, 1.5);
    window.setTimeout(() => {
      this.playBambooClack(0.45, 1.48, 1.5);
    }, 85);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}

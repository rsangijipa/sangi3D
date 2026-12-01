import type { SilkStrandType } from './webPhysics';

/**
 * 100% procedural Web Audio soundscape for the dawn orb web experience.
 * Unlocked strictly on the first user gesture, protected by a compressor + gain ceiling.
 */
export class DawnAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;

  private enabled = false;
  private volume = 0.45;
  private currentWind = 0.25;
  private chirpTimer: number | null = null;
  private disposed = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.2;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001; // fade in softly

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Filtered pink-ish breeze noise loop
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }

    const windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.25;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.06;

    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(compressor);
    windSource.start();

    this.ctx = ctx;
    this.compressor = compressor;
    this.masterGain = masterGain;
    this.windFilter = windFilter;
    this.windGain = windGain;
    this.windSource = windSource;

    this.scheduleNextBirdChirp();
    return ctx;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(Math.min(0.65, this.volume * 0.72), now, 0.25);
      }
      this.updateWind(this.currentWind);
    } else if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.enabled && this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.min(0.65, this.volume * 0.72),
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public updateWind(windStrength: number): void {
    this.currentWind = windStrength;
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    const targetFreq = 260 + windStrength * 520;
    const targetGain = 0.045 + windStrength * 0.19;
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.25);
  }

  /**
   * Plays a delicate silken harmonic pluck pitched by strand type, length, and local tension.
   */
  public playSilkPluck(tension: number, length: number, type: SilkStrandType): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    const now = ctx.currentTime;
    // Shorter & tenser strands ring higher, like fine taut silk filaments
    const baseTypeFreq =
      type === 'anchor' || type === 'frame'
        ? 290
        : type === 'radial'
          ? 390
          : type === 'hub'
            ? 560
            : 470;

    const lengthFactor = Math.max(0.65, Math.min(1.6, 0.16 / Math.max(0.05, length)));
    const tensionFactor = 0.8 + Math.min(1.8, tension) * 0.28;
    const freq = Math.min(1450, Math.max(190, baseTypeFreq * lengthFactor * tensionFactor));

    // Fundamental + delicate non-integer harmonic overtone (organic filament timbre)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2.41, now);
    // Slight pitch relax as vibration damps
    osc1.frequency.exponentialRampToValueAtTime(freq * 0.985, now + 0.65);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4.0, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.2, now + 0.55);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    const g2 = ctx.createGain();
    g2.gain.value = 0.22;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.75);
    osc2.stop(now + 0.75);
  }

  /**
   * Plays a crisp, delicate micro-snap transient when a silk strand ruptures.
   */
  public playSilkSnap(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(185, now + 0.085);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Plays a gentle ascending crystalline shimmer as severed silk strands are re-woven.
   */
  public playRepairShimmer(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    const notes = [440, 554.37, 659.25, 880];
    const now = ctx.currentTime;

    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.045, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
  }

  private scheduleNextBirdChirp(): void {
    if (this.disposed) return;
    const delayMs = 6500 + Math.random() * 11000;
    this.chirpTimer = window.setTimeout(() => {
      if (this.enabled && this.ctx && this.ctx.state === 'running' && this.compressor) {
        this.playDistantDawnBird();
      }
      this.scheduleNextBirdChirp();
    }, delayMs);
  }

  private playDistantDawnBird(): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const base = 2100 + Math.random() * 850;
    const calls = Math.random() < 0.5 ? 2 : 3;

    for (let i = 0; i < calls; i++) {
      const t0 = now + i * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, t0 + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 0.94, t0 + 0.12);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.018, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);

      osc.connect(gain);
      gain.connect(this.compressor);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.chirpTimer !== null) {
      clearTimeout(this.chirpTimer);
      this.chirpTimer = null;
    }
    try {
      this.windSource?.stop();
    } catch {
      // ignore if already stopped
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

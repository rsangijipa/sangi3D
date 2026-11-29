import type { AtmosphereId } from './types';

/**
 * Sensory-safe procedural Web Audio synthesizer for Ateliê das Luzes.
 * Uses a compressor + strict gain ceiling so sounds are always soft, tactile,
 * and never startling. Unlocks cleanly on the first user gesture.
 */
export class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainNodeGain: GainNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private breezeNodeGain: GainNode | null = null;
  private warmPadGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlocked = false;

  private ambientVolume = 0.45;
  private sfxVolume = 0.6;
  private muted = false;
  private voiceEnabled = false;
  private currentAtmosphere: AtmosphereId = 'sunset';

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.015;
      compressor.release.value = 0.25;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.72;
      compressor.connect(master);
      master.connect(ctx.destination);
      this.masterGain = master;

      const ambient = ctx.createGain();
      ambient.gain.value = this.ambientVolume * 0.35;
      ambient.connect(compressor);
      this.ambientGain = ambient;

      const sfx = ctx.createGain();
      sfx.gain.value = this.sfxVolume * 0.5;
      sfx.connect(compressor);
      this.sfxGain = sfx;

      this.noiseBuffer = this.createPinkNoiseBuffer(ctx, 4.0);
      this.setupAmbientBeds(ctx, ambient);
      this.applyAtmosphereMix(this.currentAtmosphere, 0.8);

      this.unlocked = true;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
    } catch {
      // Audio unavailable or blocked; degrade silently
    }
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private setupAmbientBeds(ctx: AudioContext, dest: GainNode): void {
    if (!this.noiseBuffer) return;

    // Gentle window rain layer
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 950;
    rainFilter.Q.value = 0.65;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.001;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(dest);
    rainSrc.start();
    this.rainFilter = rainFilter;
    this.rainNodeGain = rainGain;

    // Calm room breeze / evening air layer
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = this.noiseBuffer;
    breezeSrc.loop = true;
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.value = 260;
    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.25;
    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(dest);
    breezeSrc.start();
    this.breezeFilter = breezeFilter;
    this.breezeNodeGain = breezeGain;

    // Subtle warm harmonic room hum (fifths, very quiet)
    const padGain = ctx.createGain();
    padGain.gain.value = 0.04;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 420;
    padGain.connect(padFilter);
    padFilter.connect(dest);

    for (const freq of [130.81, 196.0]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(padGain);
      osc.start();
    }
    this.warmPadGain = padGain;
  }

  public setAtmosphere(atmosphere: AtmosphereId): void {
    this.currentAtmosphere = atmosphere;
    this.applyAtmosphereMix(atmosphere, 2.2);
  }

  private applyAtmosphereMix(atmosphere: AtmosphereId, ramp: number): void {
    if (!this.ctx || !this.rainNodeGain || !this.breezeNodeGain || !this.warmPadGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const rainTarget = atmosphere === 'calmRain' ? 0.62 : 0.0005;
    const breezeTarget =
      atmosphere === 'softMorning' ? 0.34 : atmosphere === 'cozyNight' ? 0.2 : 0.28;
    const padTarget = atmosphere === 'cozyNight' ? 0.055 : 0.032;

    this.rainNodeGain.gain.cancelScheduledValues(now);
    this.rainNodeGain.gain.setTargetAtTime(rainTarget, now, ramp * 0.4);

    this.breezeNodeGain.gain.cancelScheduledValues(now);
    this.breezeNodeGain.gain.setTargetAtTime(breezeTarget, now, ramp * 0.4);

    if (this.breezeFilter) {
      const freq = atmosphere === 'softMorning' ? 360 : atmosphere === 'cozyNight' ? 210 : 280;
      this.breezeFilter.frequency.setTargetAtTime(freq, now, ramp * 0.4);
    }
    if (this.rainFilter) {
      this.rainFilter.frequency.setTargetAtTime(
        atmosphere === 'calmRain' ? 880 : 600,
        now,
        ramp * 0.4,
      );
    }

    this.warmPadGain.gain.cancelScheduledValues(now);
    this.warmPadGain.gain.setTargetAtTime(padTarget, now, ramp * 0.4);
  }

  public updateVolumes(ambient: number, sfx: number, muted: boolean): void {
    this.ambientVolume = ambient;
    this.sfxVolume = sfx;
    this.muted = muted;
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.08);
    this.ambientGain.gain.setTargetAtTime(ambient * 0.35, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(sfx * 0.5, now, 0.08);
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public speak(text: string): void {
    if (!this.voiceEnabled || this.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      utter.rate = 0.94;
      utter.pitch = 1.02;
      utter.volume = Math.min(0.85, this.sfxVolume + 0.15);
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis not supported in this browser
    }
  }

  /** Crisp, cozy mechanical wooden/brass toggle switch click */
  public playSwitchClick(turningOn: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Resonant wood body tap
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const startFreq = turningOn ? 320 : 240;
    const endFreq = turningOn ? 180 : 120;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.045);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);

    // Subtle brass latch snap
    if (this.noiseBuffer) {
      const snap = ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = turningOn ? 2200 : 1650;
      filter.Q.value = 3.0;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(0.28, now + 0.003);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      snap.connect(filter);
      filter.connect(sg);
      sg.connect(this.sfxGain);
      snap.start(now, Math.random() * 1.5, 0.04);
    }
  }

  /** Metallic beaded pull-chain clink for the ceramic table lamp */
  public playPullChain(turningOn: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = turningOn ? [1480, 2120] : [1320, 990];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.032;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  /** Soft wooden detent tick for rotary dimmer or intensity drag */
  public playDimmerTick(normalizedLevel: number): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const freq = 260 + normalizedLevel * 320;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Warm singing-bowl / marimba chime when choosing a lamp color or mood */
  public playWarmChime(pitchIndex = 0): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pentatonic = [329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const base = pentatonic[Math.abs(pitchIndex) % pentatonic.length];

    // Fundamental + subtle inharmonic warm overtone
    for (const [ratio, amp, decay] of [
      [1.0, 0.16, 0.72],
      [2.005, 0.05, 0.42],
    ] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratio, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, now + decay);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    }
  }

  public dispose(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

import type { SensorySettings, ToyKind } from '../types/bath';

/**
 * Gentle, sensory-safe procedural Web Audio synthesizer for the children's bathtub.
 * Zero external audio files; uses a master dynamics compressor & soft gain ceilings
 * so there are never sudden or jarring sounds.
 */
export class BathAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private toysGain: GainNode | null = null;
  private faucetGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private faucetFilter: BiquadFilterNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private isUnlocked = false;
  private faucetActive = false;
  private settings: SensorySettings;
  private lastRippleSoundAt = 0;
  private lastFoamSoundAt = 0;
  private bubbleTimer: number | null = null;

  constructor(initialSettings: SensorySettings) {
    this.settings = { ...initialSettings };
  }

  public unlock(): void {
    if (this.isUnlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();

      // Gentle DynamicsCompressor to guarantee zero harsh peaks
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.015;
      compressor.release.value = 0.2;
      compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.001;
      this.masterGain.connect(compressor);

      this.waterGain = this.ctx.createGain();
      this.waterGain.connect(this.masterGain);

      this.toysGain = this.ctx.createGain();
      this.toysGain.connect(this.masterGain);

      // Generate warm pink-ish noise buffer (3 seconds loop)
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 3;
      this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.025) * 0.45;
      }

      // 1. Subtle warm bathroom water ambience (soft lulling hush)
      const ambSrc = this.ctx.createBufferSource();
      ambSrc.buffer = this.noiseBuffer;
      ambSrc.loop = true;
      const ambFilter = this.ctx.createBiquadFilter();
      ambFilter.type = 'lowpass';
      ambFilter.frequency.value = 340;
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.055;
      ambSrc.connect(ambFilter);
      ambFilter.connect(this.ambientGain);
      this.ambientGain.connect(this.waterGain);
      ambSrc.start();

      // 2. Faucet running water stream (filtered noise with gentle bubbling modulation)
      const faucetSrc = this.ctx.createBufferSource();
      faucetSrc.buffer = this.noiseBuffer;
      faucetSrc.loop = true;

      this.faucetFilter = this.ctx.createBiquadFilter();
      this.faucetFilter.type = 'bandpass';
      this.faucetFilter.frequency.value = 820;
      this.faucetFilter.Q.value = 0.7;

      const faucetWarm = this.ctx.createBiquadFilter();
      faucetWarm.type = 'lowpass';
      faucetWarm.frequency.value = 2100;

      // Subtle LFO modulating faucet timbre so it feels organically flowing
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 1.8;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(this.faucetFilter.frequency);
      lfo.start();

      this.faucetGain = this.ctx.createGain();
      this.faucetGain.gain.value = 0.0001;

      faucetSrc.connect(this.faucetFilter);
      this.faucetFilter.connect(faucetWarm);
      faucetWarm.connect(this.faucetGain);
      this.faucetGain.connect(this.waterGain);
      faucetSrc.start();

      this.isUnlocked = true;
      this.applySettings(this.settings);
      this.setFaucetRunning(this.faucetActive);
    } catch {
      // Ignore if audio context is restricted
    }
  }

  public applySettings(next: SensorySettings): void {
    this.settings = { ...next };
    if (!this.ctx || !this.masterGain || !this.waterGain || !this.toysGain) return;
    const now = this.ctx.currentTime;
    const master = next.muted ? 0.0001 : Math.max(0.0001, next.masterVolume * 0.7);
    this.masterGain.gain.setTargetAtTime(master, now, 0.08);
    this.waterGain.gain.setTargetAtTime(Math.max(0.0001, next.waterVolume), now, 0.08);
    this.toysGain.gain.setTargetAtTime(Math.max(0.0001, next.toysVolume), now, 0.08);
  }

  public setFaucetRunning(active: boolean, waterLevel = 0.65): void {
    this.faucetActive = active;
    if (this.bubbleTimer !== null) {
      window.clearInterval(this.bubbleTimer);
      this.bubbleTimer = null;
    }
    if (!this.ctx || !this.faucetGain || !this.faucetFilter) return;

    const now = this.ctx.currentTime;
    // Higher water level produces slightly warmer, deeper splash resonance
    const baseFreq = 980 - waterLevel * 280;
    this.faucetFilter.frequency.setTargetAtTime(baseFreq, now, 0.25);
    this.faucetGain.gain.setTargetAtTime(active ? 0.28 : 0.0001, now, 0.18);

    if (active) {
      this.bubbleTimer = window.setInterval(() => {
        if (!this.faucetActive || this.settings.muted) return;
        this.playWaterDrop(0.35 + Math.random() * 0.35, 0.12);
      }, 280);
    }
  }

  public playWaterDrop(pitchNorm = 0.5, volume = 0.22): void {
    if (!this.ctx || !this.waterGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const f0 = 320 + pitchNorm * 340;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.95, now + 0.075);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume * 0.24, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.waterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playWaterSwirl(intensity = 0.6): void {
    if (!this.ctx || !this.waterGain || !this.noiseBuffer || this.settings.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastRippleSoundAt < 115) return;
    this.lastRippleSoundAt = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420 + Math.random() * 240, now);
    filter.frequency.exponentialRampToValueAtTime(860 + Math.random() * 180, now + 0.16);
    filter.Q.value = 2.4;

    const gain = this.ctx.createGain();
    const amp = Math.min(0.24, 0.08 + intensity * 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.waterGain);
    src.start(now, Math.random() * 1.5, 0.26);

    if (Math.random() < 0.6) {
      this.playWaterDrop(0.3 + Math.random() * 0.5, 0.18);
    }
  }

  public playFoamPuff(): void {
    if (!this.ctx || !this.waterGain || !this.noiseBuffer || this.settings.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastFoamSoundAt < 130) return;
    this.lastFoamSoundAt = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1400;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    src.connect(filter);
    filter.connect(lp);
    lp.connect(gain);
    gain.connect(this.waterGain);
    src.start(now, Math.random() * 1.2, 0.21);

    this.playBubblePop(0.7 + Math.random() * 0.3, 0.12);
  }

  public playBubblePop(pitchNorm = 0.6, volume = 0.22): void {
    if (!this.ctx || !this.toysGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const startF = 520 + pitchNorm * 420;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 2.15, now + 0.048);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume * 0.22, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);

    osc.connect(gain);
    gain.connect(this.toysGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playToySound(kind: ToyKind): void {
    if (!this.ctx || !this.toysGain || this.settings.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'duck-mama' || kind === 'duck-baby-yellow' || kind === 'duck-baby-mint') {
      // Cozy soft rubber ducky squeak-quack (warm triangle + bandpass formant)
      const isBaby = kind !== 'duck-mama';
      const base = isBaby ? (kind === 'duck-baby-mint' ? 680 : 610) : 420;

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base * 0.88, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.19);

      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(base * 2.1, now);
      formant.Q.value = 3.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.toysGain);
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }

    if (kind === 'sailboat') {
      // Gentle hollow wooden hull tap + soft water splash
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(285, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.09);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(gain);
      gain.connect(this.toysGain);
      osc.start(now);
      osc.stop(now + 0.14);
      this.playWaterDrop(0.35, 0.18);
      return;
    }

    if (kind === 'whale') {
      // Playful soft whale water-puff + cheerful chime
      this.playFoamPuff();
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.toysGain);
      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }

    // Starfish / bath cup: warm marimba-like soft plop
    const notes = [440, 523.25, 587.33, 659.25];
    const freq = notes[Math.floor(Math.random() * notes.length)];
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.toysGain);
    osc.start(now);
    osc.stop(now + 0.22);
    this.playWaterDrop(0.55, 0.14);
  }

  public playDrainGurgle(): void {
    if (!this.ctx || !this.waterGain || this.settings.muted) return;
    this.playWaterDrop(0.18, 0.22);
    window.setTimeout(() => this.playWaterDrop(0.28, 0.16), 95);
  }

  public playFaucetValveClick(): void {
    if (!this.ctx || !this.toysGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.toysGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Optional child-friendly Portuguese voice cues (only speaks when user enables voiceGuidance).
   */
  public speakHint(phrase: string): void {
    if (!this.settings.voiceGuidance || this.settings.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = 'pt-BR';
      utter.rate = 0.94;
      utter.pitch = 1.08;
      utter.volume = Math.min(0.85, this.settings.masterVolume);
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis optional
    }
  }

  public dispose(): void {
    if (this.bubbleTimer !== null) {
      window.clearInterval(this.bubbleTimer);
      this.bubbleTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

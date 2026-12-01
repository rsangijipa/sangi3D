import { SensorySettings, SpecimenDef } from './types';

/**
 * Procedural Web Audio engine for Enseada Serena.
 * - Initializes only after the first user gesture.
 * - Protected by a DynamicsCompressor + safe ceiling gain (zero startling spikes).
 * - Independent ambient ocean/breeze & tactile interaction channels.
 * - Optional soft pt-BR voice guide via Web Speech API.
 */
export class BeachAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private waveFilter: BiquadFilterNode | null = null;
  private waveLfoGain: GainNode | null = null;
  private sandNoiseGain: GainNode | null = null;
  private sandNoiseFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: SensorySettings;
  private isStarted = false;
  private isPaused = false;
  private sandDrawTarget = 0;
  private lastSpokenAt = 0;
  private lastSpokenText = '';

  constructor(initialSettings: SensorySettings) {
    this.settings = { ...initialSettings };
  }

  public unlock(): void {
    if (this.isStarted) {
      if (this.ctx && this.ctx.state === 'suspended' && !this.isPaused) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Safe master limiter / compressor so audio is always gentle and sensory-friendly
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.015;
      compressor.release.value = 0.25;

      const master = ctx.createGain();
      master.gain.value = this.settings.muted ? 0 : 0.72;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      const ambient = ctx.createGain();
      ambient.gain.value = this.settings.ambientVolume * 0.48;
      ambient.connect(master);
      this.ambientGain = ambient;

      const sfx = ctx.createGain();
      sfx.gain.value = this.settings.sfxVolume * 0.65;
      sfx.connect(master);
      this.sfxGain = sfx;

      // Create 4-second looping pink-ish noise buffer for waves, breeze & sand friction
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 4;
      const buffer = ctx.createBuffer(2, length, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
          b6 = white * 0.115926;
        }
      }
      this.noiseBuffer = buffer;

      // Layer 1: Ocean Surf (modulated by real wave swash phase in update())
      const surfSrc = ctx.createBufferSource();
      surfSrc.buffer = buffer;
      surfSrc.loop = true;

      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.value = 340;
      surfFilter.Q.value = 0.7;

      const surfGain = ctx.createGain();
      surfGain.gain.value = 0.45;

      surfSrc.connect(surfFilter);
      surfFilter.connect(surfGain);
      surfGain.connect(ambient);
      surfSrc.start();

      this.waveFilter = surfFilter;
      this.waveLfoGain = surfGain;

      // Layer 2: Soft coastal breeze
      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = buffer;
      breezeSrc.loop = true;
      breezeSrc.playbackRate.value = 0.85;

      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.value = 620;
      breezeFilter.Q.value = 1.6;

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.14;

      breezeSrc.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(ambient);
      breezeSrc.start();

      // Continuous sand drawing grain rustle (volume raised while dragging on sand)
      const sandSrc = ctx.createBufferSource();
      sandSrc.buffer = buffer;
      sandSrc.loop = true;
      sandSrc.playbackRate.value = 1.5;

      const sandFilter = ctx.createBiquadFilter();
      sandFilter.type = 'bandpass';
      sandFilter.frequency.value = 1850;
      sandFilter.Q.value = 1.1;

      const sandGain = ctx.createGain();
      sandGain.gain.value = 0.0;

      sandSrc.connect(sandFilter);
      sandFilter.connect(sandGain);
      sandGain.connect(sfx);
      sandSrc.start();

      this.sandNoiseFilter = sandFilter;
      this.sandNoiseGain = sandGain;

      this.isStarted = true;
    } catch {
      // Audio unavailable in headless or restricted context
    }
  }

  public updateSettings(next: SensorySettings): void {
    this.settings = { ...next };
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = next.muted || this.isPaused ? 0 : 0.72;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.08);
    this.ambientGain.gain.setTargetAtTime(next.ambientVolume * 0.48, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(next.sfxVolume * 0.65, now, 0.08);
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(paused || this.settings.muted ? 0 : 0.72, now, 0.1);
    if (paused && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!paused && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Synchronizes the ocean surf filter and swell volume with the visual wave swash.
   * swashFactor: 0 (receded) .. 1 (cresting onto shore)
   */
  public update(swashFactor: number, dt: number): void {
    if (!this.ctx || !this.waveFilter || !this.waveLfoGain || this.isPaused) return;
    const now = this.ctx.currentTime;
    const freq = 220 + swashFactor * 640;
    const vol = 0.28 + swashFactor * 0.52;
    this.waveFilter.frequency.setTargetAtTime(freq, now, 0.15);
    this.waveLfoGain.gain.setTargetAtTime(vol, now, 0.15);

    // Smoothly decay sand drawing rustle when pointer stops
    if (this.sandNoiseGain) {
      this.sandNoiseGain.gain.setTargetAtTime(this.sandDrawTarget, now, 0.05);
      this.sandDrawTarget = Math.max(0, this.sandDrawTarget - dt * 2.5);
    }
  }

  /** Trigger continuous gentle granular sand rustle during brush strokes. */
  public pulseSandBrush(speed: number, wet = false): void {
    if (!this.ctx || !this.sandNoiseFilter || this.settings.muted) return;
    const intensity = Math.min(0.32, 0.06 + speed * 0.18);
    this.sandDrawTarget = intensity;
    const targetFreq = wet ? 920 + speed * 450 : 1650 + speed * 900;
    this.sandNoiseFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.04);
  }

  /** Play material-appropriate acoustic sound for a shell, starfish, pebble, driftwood, or sea-glass. */
  public playSpecimenSound(timbre: SpecimenDef['soundTimbre'], isCollect = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (timbre === 'shell') {
      // Calcite hollow resonant chime (gentle inharmonic partials)
      const base = isCollect ? 523.25 : 440 + Math.random() * 65;
      const ratios = [1, 2.38, 3.82];
      ratios.forEach((r, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * r, now);
        osc.frequency.exponentialRampToValueAtTime(base * r * 0.992, now + 0.55);
        const amp = (isCollect ? 0.16 : 0.11) / (idx + 1);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(amp, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + (0.42 + idx * 0.12));
        osc.connect(gain);
        gain.connect(this.sfxGain!);
        osc.start(now);
        osc.stop(now + 0.72);
      });
    } else if (timbre === 'starfish') {
      // Warm soft marimba/kalimba pluck
      const notes = isCollect ? [392.0, 523.25, 659.25] : [349.23, 440.0];
      notes.forEach((freq, i) => {
        const t = now + i * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        osc.connect(gain);
        gain.connect(this.sfxGain!);
        osc.start(t);
        osc.stop(t + 0.48);
      });
    } else if (timbre === 'pebble') {
      // Smooth warm stone click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const f = 220 + Math.random() * 80;
      osc.frequency.setValueAtTime(f * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.045);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (timbre === 'wood') {
      // Warm hollow driftwood knock
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      // Frosted sea-glass crystalline bell
      const base = 784 + Math.random() * 80;
      [1, 1.5, 2.75].forEach((ratio, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * ratio, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11 / (idx + 1), now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        osc.connect(gain);
        gain.connect(this.sfxGain!);
        osc.start(now);
        osc.stop(now + 0.6);
      });
    }
  }

  /** Play gentle water drop & ripple sound when touching shallow water or splashing. */
  public playWaterRipple(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Rising pitch droplet
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startF = 380 + Math.random() * 140;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 2.1, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);

    // Subtle soft splash breath
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1100;
      filt.Q.value = 1.2;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.11, now + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      src.connect(filt);
      filt.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now, Math.random() * 2, 0.32);
    }
  }

  /** Soft gentle descending pentatonic chime for undo or UI settle. */
  public playSoftSwoosh(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** Optional warm pt-BR spoken guidance when Voice Guide is enabled. */
  public speakHint(text: string): void {
    if (!this.settings.voiceGuide || this.settings.muted || this.isPaused) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const now = performance.now();
    if (text === this.lastSpokenText && now - this.lastSpokenAt < 6000) return;
    if (now - this.lastSpokenAt < 1800) return;

    this.lastSpokenAt = now;
    this.lastSpokenText = text;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      utter.rate = 0.94;
      utter.pitch = 1.04;
      utter.volume = Math.min(0.85, Math.max(0.2, this.settings.sfxVolume));
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis not supported or blocked
    }
  }

  public dispose(): void {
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
    this.isStarted = false;
  }
}

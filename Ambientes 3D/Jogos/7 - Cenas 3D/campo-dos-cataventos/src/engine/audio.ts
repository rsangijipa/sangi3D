import { getStyleInfo, PINWHEEL_SIZES, PinwheelSize, PinwheelStyle, SensorySettings } from '../types/meadow';

// F Major pentatonic frequencies for calm, warm cozy wooden chimes (no harsh dissonances)
const PENTATONIC_HZ = [261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99];

export class MeadowAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private chimeBus: GainNode | null = null;
  private windFilterLow: BiquadFilterNode | null = null;
  private windFilterAir: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private initialized = false;
  private settings: SensorySettings;
  private lastChimeAt = 0;

  constructor(initialSettings: SensorySettings) {
    this.settings = { ...initialSettings };
  }

  /** Must be called from a user gesture to satisfy browser autoplay policies */
  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Soft dynamics compressor + strict gain ceiling for sensory safety (no sudden loud peaks)
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.015;
      compressor.release.value = 0.25;
      compressor.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(compressor);
      this.masterGain = master;

      const chimeBus = ctx.createGain();
      chimeBus.gain.value = this.settings.chimeVolume * 0.45;
      chimeBus.connect(master);
      this.chimeBus = chimeBus;

      // Generate warm pink/brown noise buffer for soft natural breeze
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 4;
      const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.018) * 1.4;
      }

      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'bandpass';
      lowFilter.frequency.value = 260;
      lowFilter.Q.value = 1.2;

      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'lowpass';
      airFilter.frequency.value = 520;
      airFilter.Q.value = 0.7;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.001;

      windSource.connect(lowFilter);
      lowFilter.connect(airFilter);
      airFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();

      this.windSource = windSource;
      this.windFilterLow = lowFilter;
      this.windFilterAir = airFilter;
      this.windGain = windGain;
      this.initialized = true;

      this.applySettings(this.settings);
    } catch {
      // Audio unavailable in headless/restricted environment
    }
  }

  public applySettings(settings: SensorySettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.chimeBus) return;
    const now = this.ctx.currentTime;
    const targetMaster = settings.muted ? 0.0001 : Math.min(0.65, settings.masterVolume * 0.62);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.12);

    this.chimeBus.gain.cancelScheduledValues(now);
    this.chimeBus.gain.setTargetAtTime(settings.chimeVolume * 0.45, now, 0.12);
  }

  /** Smoothly modulate breeze soundscape according to wind speed (0..18 m/s) */
  public updateWind(speed: number): void {
    if (!this.ctx || !this.windGain || !this.windFilterLow || !this.windFilterAir) return;
    const now = this.ctx.currentTime;
    const norm = Math.max(0, Math.min(1, speed / 16));

    const targetGain =
      this.settings.muted ? 0.0001 : (0.02 + norm * norm * 0.32) * this.settings.windVolume;
    const targetFreq = 190 + norm * 480;
    const targetAir = 380 + norm * 1050;

    this.windGain.gain.setTargetAtTime(targetGain, now, 0.25);
    this.windFilterLow.frequency.setTargetAtTime(targetFreq, now, 0.25);
    this.windFilterAir.frequency.setTargetAtTime(targetAir, now, 0.25);
  }

  /** Warm wooden marimba / wind-chime note when a pinwheel spins or is tapped */
  public playPinwheelChime(size: PinwheelSize, style: PinwheelStyle, intensity = 0.7): void {
    if (!this.ctx || !this.chimeBus || this.settings.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastChimeAt < 110) return;
    this.lastChimeAt = nowMs;

    const now = this.ctx.currentTime;
    const sizeSpec = PINWHEEL_SIZES[size];
    const styleInfo = getStyleInfo(style);
    const baseIdx = Math.max(
      0,
      Math.min(
        PENTATONIC_HZ.length - 1,
        Math.floor(4 + sizeSpec.pitchSemitones * 0.35 + styleInfo.chimePitchOffset * 0.2),
      ),
    );
    const freq = PENTATONIC_HZ[baseIdx] * (0.992 + Math.random() * 0.016);

    // Primary warm sine + subtle soft wooden overtone (2.76x inharmonic bar ratio)
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const env2 = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.756, now);

    const peak = Math.min(0.28, 0.16 * intensity);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

    env2.gain.setValueAtTime(0.0001, now);
    env2.gain.exponentialRampToValueAtTime(peak * 0.22, now + 0.008);
    env2.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc1.connect(env);
    osc2.connect(env2);
    env.connect(this.chimeBus);
    env2.connect(this.chimeBus);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.9);
    osc2.stop(now + 0.22);
  }

  /** Soft earthy pop + paper flutter when planting a new pinwheel */
  public playPlantPop(size: PinwheelSize): void {
    if (!this.ctx || !this.chimeBus || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    const startHz = size === 'pequeno' ? 240 : size === 'grande' ? 145 : 185;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(startHz * 1.9, now + 0.075);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.22, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(env);
    env.connect(this.chimeBus);
    osc.start(now);
    osc.stop(now + 0.16);

    // Follow with a gentle bright chime note
    window.setTimeout(() => {
      this.playPinwheelChime(size, 'classic', 0.55);
    }, 60);
  }

  /** Soft breathy air gust swoosh when using the Blow tool */
  public playGustWhoosh(): void {
    if (!this.ctx || !this.masterGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.65;
    const sampleCount = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      ch[i] = (Math.random() * 2 - 1) * 0.5;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(720, now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);

    const env = this.ctx.createGain();
    const vol = 0.16 * this.settings.windVolume;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vol, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Soft two-note wooden feedback for Undo / Remove */
  public playSoftStep(ascending = false): void {
    if (!this.ctx || !this.chimeBus || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const notes = ascending ? [349.23, 440.0] : [440.0, 349.23];
    notes.forEach((hz, idx) => {
      if (!this.ctx || !this.chimeBus) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.11, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(env);
      env.connect(this.chimeBus);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  /** Optional calm pt-BR voice instruction (strictly opt-in via sensory settings) */
  public speakHint(text: string): void {
    if (!this.settings.voiceHints || this.settings.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'pt-BR';
      utterance.rate = 0.94;
      utterance.pitch = 1.04;
      utterance.volume = Math.min(0.85, this.settings.masterVolume);
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on unsupported browsers
    }
  }

  public dispose(): void {
    try {
      this.windSource?.stop();
      this.windSource?.disconnect();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}

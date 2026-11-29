import type { AudioSettings } from './types.ts';

/**
 * 100% procedural Web Audio synthesizer for Caminho das pedras.
 * Activated strictly after user gesture; independent Ambiente and Efeitos channels.
 */
export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private ambientGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: AudioSettings;
  private unlocked = false;
  private lastClackAt = 0;

  constructor(initialSettings: AudioSettings) {
    this.settings = { ...initialSettings };
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.2;
      compressor.connect(ctx.destination);
      this.masterCompressor = compressor;

      this.ambientGain = ctx.createGain();
      this.ambientGain.connect(compressor);

      this.effectsGain = ctx.createGain();
      this.effectsGain.connect(compressor);

      // Generate 3-second seamless pink-tinted noise buffer
      const length = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }
      // Crossfade edges for seamless loop
      const fadeSamples = Math.floor(ctx.sampleRate * 0.1);
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        data[i] = data[i] * t + data[length - fadeSamples + i] * (1 - t);
      }
      this.noiseBuffer = buffer;

      // Ambient river stream filter + gentle LFO murmur
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.65;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      src.connect(filter);
      filter.connect(this.ambientGain);
      src.start();
      lfo.start();

      this.ambientSource = src;
      this.ambientFilter = filter;
      this.lfoOsc = lfo;
      this.unlocked = true;

      this.applyGains();
    } catch {
      // Audio unavailable in restricted context; remain silent cleanly
    }
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyGains();
  }

  public setPaused(paused: boolean): void {
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!paused && this.ctx.state === 'suspended' && this.unlocked) {
      void this.ctx.resume();
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.ambientGain || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    const ambTarget = this.settings.ambientEnabled
      ? this.settings.ambientVolume * 0.22
      : 0;
    const fxTarget = this.settings.effectsEnabled
      ? this.settings.effectsVolume * 0.5
      : 0;
    this.ambientGain.gain.setTargetAtTime(ambTarget, now, 0.08);
    this.effectsGain.gain.setTargetAtTime(fxTarget, now, 0.04);
  }

  public playPickup(massKg: number): void {
    if (!this.ctx || !this.effectsGain || !this.settings.effectsEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const baseFreq = Math.max(220, 440 - massKg * 55);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + 0.07);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playStoneImpact(intensity: number, massKg = 1.2): void {
    if (!this.ctx || !this.effectsGain || !this.settings.effectsEnabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastClackAt < 65) return;
    this.lastClackAt = nowMs;

    const now = this.ctx.currentTime;
    const amp = Math.max(0.04, Math.min(0.45, intensity * 0.4));
    const resonanceHz = Math.max(310, Math.min(1100, 920 - massKg * 170));

    // Modal stone clack (two slightly inharmonic partials)
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(resonanceHz, now);
    osc2.frequency.setValueAtTime(resonanceHz * 1.47, now);

    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.effectsGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.1);
    osc2.stop(now + 0.1);

    // Brief granular sand/stone scrape burst
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 1.2;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(amp * 0.45, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      nSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.effectsGain);
      nSrc.start(now, Math.random() * 1.5, 0.06);
    }
  }

  public playRotateTick(): void {
    if (!this.ctx || !this.effectsGain || !this.settings.effectsEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public dispose(): void {
    try {
      this.ambientSource?.stop();
      this.lfoOsc?.stop();
      this.ambientSource?.disconnect();
      this.ambientFilter?.disconnect();
      this.lfoOsc?.disconnect();
      this.ambientGain?.disconnect();
      this.effectsGain?.disconnect();
      this.masterCompressor?.disconnect();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.unlocked = false;
  }
}

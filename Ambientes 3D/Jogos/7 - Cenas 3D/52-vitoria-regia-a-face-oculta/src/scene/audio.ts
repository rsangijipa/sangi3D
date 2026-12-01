export class BotanicalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private muted = true;
  private volume = 0.35;
  private disposed = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  private ensureContext(): void {
    if (this.disposed || this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.55;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.startAmbience();
  }

  private startAmbience(): void {
    if (!this.ctx || !this.compressor || this.ambienceSource) return;

    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const channel = buffer.getChannelData(0);

    // Pinkish filtered water-lap murmur
    let b0 = 0, b1 = 0, b2 = 0;
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const white = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      b0 = 0.997 * b0 + white * 0.025;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.04;
      phase += 0.00018;
      const swell = 0.65 + 0.35 * Math.sin(phase * Math.PI * 2);
      channel[i] = (b0 + b1 + b2) * 0.25 * swell;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.7;

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.14;

    src.connect(filter);
    filter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.compressor);
    src.start();
    this.ambienceSource = src;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted) {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.volume * 0.55,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.55, this.ctx.currentTime, 0.06);
    }
  }

  /**
   * Procedural water droplet / ripple resonance on tap.
   */
  public playWaterRipple(intensity = 0.8): void {
    if (this.muted || this.disposed) return;
    this.ensureContext();
    if (!this.ctx || !this.compressor) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseFreq = 260 + intensity * 140;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 2.1, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14 * intensity, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playBotanicalSelect(): void {
    if (this.muted || this.disposed) return;
    this.ensureContext();
    if (!this.ctx || !this.compressor) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.06);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.ambienceSource?.stop();
      this.ambienceSource?.disconnect();
      this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.ambienceSource = null;
    this.ctx = null;
  }
}

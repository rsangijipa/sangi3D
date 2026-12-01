/**
 * 100% Procedural Web Audio API soundscape for O Voo que Quase Para.
 * - Initialized strictly after first user gesture
 * - Master gain ceiling + DynamicsCompressor for safe gentle playback
 * - Soft resonant hummingbird wing hum modulated by wingbeat frequency & slow-motion scale
 * - Tropical veranda ambient breeze & distant soft songbirds
 * - Tactile interaction cues (ceramic pot placement, nectar sip drop, macro shutter)
 */
export class VerandaSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private wingGain: GainNode | null = null;
  private wingOsc1: OscillatorNode | null = null;
  private wingOsc2: OscillatorNode | null = null;
  private wingFilter: BiquadFilterNode | null = null;
  private wingLfo: OscillatorNode | null = null;
  private breezeGain: GainNode | null = null;

  private volume = 0.62;
  private muted = false;
  private birdCallTimer = 3.2;
  private initialized = false;

  unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        : null;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.16;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume * 0.48;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      // 1. Soft hummingbird wing hum (warm low triangle + filtered sub-harmonic buzz)
      const wingFilter = ctx.createBiquadFilter();
      wingFilter.type = 'lowpass';
      wingFilter.frequency.value = 190;
      wingFilter.Q.value = 2.6;

      const wingGain = ctx.createGain();
      wingGain.gain.value = 0.0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.value = 60;

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 120;
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.22;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 24;
      lfo.connect(lfoGain);
      lfoGain.connect(wingFilter.frequency);

      osc1.connect(wingFilter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(wingFilter);
      wingFilter.connect(wingGain);
      wingGain.connect(master);

      osc1.start();
      osc2.start();
      lfo.start();

      this.wingOsc1 = osc1;
      this.wingOsc2 = osc2;
      this.wingFilter = wingFilter;
      this.wingGain = wingGain;
      this.wingLfo = lfo;

      // 2. Soft tropical veranda breeze (looping pink-ish filtered noise buffer)
      const bufferLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.42;
      }

      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = noiseBuf;
      breezeSrc.loop = true;

      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.value = 420;
      breezeFilter.Q.value = 0.7;

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.14;

      breezeSrc.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(master);
      breezeSrc.start();
      this.breezeGain = breezeGain;

      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume * 0.48;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  update(
    realDt: number,
    wingFreqHz: number,
    timeScale: 1 | 0.25,
    paused: boolean,
    cameraDistToBird: number,
  ): void {
    if (!this.initialized || !this.ctx || !this.wingGain || !this.wingOsc1 || !this.wingOsc2 || !this.wingFilter || !this.wingLfo) {
      return;
    }

    const now = this.ctx.currentTime;
    const isFlying = wingFreqHz > 6 && !paused;
    const proximity = Math.max(0.22, Math.min(1.0, 1.15 - cameraDistToBird * 0.35));

    // Smoothly pitch down wing hum during 0.25x slow-motion so the beat feels tactile & calm
    const speedRatio = timeScale < 0.5 ? 0.45 : 1.0;
    const targetFreq = Math.max(26, wingFreqHz * speedRatio);
    const targetGain = isFlying ? 0.19 * proximity : 0.0;

    this.wingOsc1.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.wingOsc2.frequency.setTargetAtTime(targetFreq * 2.02, now, 0.06);
    this.wingFilter.frequency.setTargetAtTime(timeScale < 0.5 ? 115 : 210, now, 0.08);
    this.wingLfo.frequency.setTargetAtTime(timeScale < 0.5 ? 6.5 : 16, now, 0.08);
    this.wingGain.gain.setTargetAtTime(targetGain, now, 0.07);

    if (this.breezeGain) {
      this.breezeGain.gain.setTargetAtTime(paused ? 0.05 : 0.14, now, 0.2);
    }

    // Occasional soft distant tropical songbird chirp in the garden background
    if (!paused && !this.muted) {
      this.birdCallTimer -= realDt;
      if (this.birdCallTimer <= 0) {
        this.birdCallTimer = 5.5 + Math.random() * 6.5;
        this.playDistantSongbird();
      }
    }
  }

  private playDistantSongbird(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [2450, 2980, 2720];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.16;
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * (idx === 1 ? 1.14 : 0.92), t0 + 0.11);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.022, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    });
  }

  playFeederTap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.075);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playNectarSip(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1080, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playShutterClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.032);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}

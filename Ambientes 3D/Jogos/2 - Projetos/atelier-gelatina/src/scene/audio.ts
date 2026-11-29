import { JellyConsistency } from '../types/jelly';

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export class AtelierAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientRunning = false;
  private volume = 0.65;
  private muted = false;
  private voiceHints = false;
  private lastVoiceAt = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.55;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.startSoftAmbience();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private startSoftAmbience(): void {
    if (!this.ctx || !this.compressor || this.ambientRunning) return;
    this.ambientRunning = true;

    // Very gentle warm sunlit room air noise (filtered pink-ish breeze)
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.16;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.7;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.06;

    noise.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.compressor);
    noise.start();
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume * 0.55;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  public setVoiceHints(enabled: boolean): void {
    this.voiceHints = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public speakHint(text: string): void {
    if (!this.voiceHints || this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    const now = performance.now();
    if (now - this.lastVoiceAt < 1800) return;
    this.lastVoiceAt = now;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      utter.rate = 0.96;
      utter.pitch = 1.05;
      utter.volume = Math.min(0.85, Math.max(0.2, this.volume));
      window.speechSynthesis.speak(utter);
    } catch {
      // Gracefully ignore speech synthesis errors on unsupported browsers
    }
  }

  private getBaseFreq(consistency: JellyConsistency, sizeFactor = 1): number {
    const base = consistency === 'soft' ? 148 : consistency === 'elastic' ? 196 : 254;
    return base / Math.max(0.65, Math.min(1.45, sizeFactor));
  }

  public playSquish(consistency: JellyConsistency, intensity = 0.7, sizeFactor = 1): void {
    if (this.muted || !this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime;
    const freq = this.getBaseFreq(consistency, sizeFactor);

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.42, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.28);

    // Classic elastic gelatin wobble FM
    lfo.frequency.setValueAtTime(consistency === 'firm' ? 14 : consistency === 'elastic' ? 10 : 7.5, now);
    lfoGain.gain.setValueAtTime(18 * intensity, now);
    lfoGain.gain.exponentialRampToValueAtTime(0.5, now + 0.34);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680 + intensity * 420, now);
    filter.Q.value = 2.4;

    const peak = Math.min(0.26, 0.12 + intensity * 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);
  }

  public playDrop(consistency: JellyConsistency, onJelly: boolean, sizeFactor = 1): void {
    if (this.muted || !this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime;
    const base = this.getBaseFreq(consistency, sizeFactor);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const startHz = onJelly ? base * 1.25 : base * 0.92;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.62, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(startHz * 1.08, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.88, now + 0.28);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = onJelly ? 820 : 540;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playSlice(): void {
    if (this.muted || !this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime;

    // Soft silky wet slice shimmer (bandpass noise sweep + gentle glass chime)
    const len = Math.floor(this.ctx.sampleRate * 0.18);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
    bp.Q.value = 3.2;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.14, now + 0.025);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.compressor);
    src.start(now);

    // Delicate separating plop
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now + 0.03);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
    og.gain.setValueAtTime(0.001, now + 0.03);
    og.gain.linearRampToValueAtTime(0.14, now + 0.055);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(og);
    og.connect(this.compressor);
    osc.start(now + 0.03);
    osc.stop(now + 0.24);
  }

  public playMix(): void {
    if (this.muted || !this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime;
    const notes = [329.63, 392.0, 523.25];
    notes.forEach((hz, idx) => {
      if (!this.ctx || !this.compressor) return;
      const t0 = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t0);
      osc.frequency.exponentialRampToValueAtTime(hz * 1.02, t0 + 0.42);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.48);
      osc.connect(gain);
      gain.connect(this.compressor);
      osc.start(t0);
      osc.stop(t0 + 0.5);
    });
  }

  public playWobbleWave(count = 4): void {
    if (this.muted || !this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime;
    const n = Math.min(5, Math.max(2, count));
    for (let i = 0; i < n; i++) {
      const t0 = now + i * 0.055;
      const hz = PENTATONIC_HZ[(i * 2) % PENTATONIC_HZ.length] * 0.75;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      const g = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t0);
      lfo.frequency.value = 9.5;
      lfoG.gain.value = 11;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.42);

      osc.connect(g);
      g.connect(this.compressor);
      osc.start(t0);
      lfo.start(t0);
      osc.stop(t0 + 0.44);
      lfo.stop(t0 + 0.44);
    }
  }

  public playSpawn(): void {
    if (this.muted || !this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public dispose(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

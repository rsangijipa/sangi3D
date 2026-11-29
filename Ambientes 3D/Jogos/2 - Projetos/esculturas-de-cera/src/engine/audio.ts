import type { AudioSettings } from '../types/wax';

export class WaxAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private ambienceSource: AudioBufferSourceNode | null = null;
  private burnerFilter: BiquadFilterNode | null = null;
  private burnerOscGain: GainNode | null = null;
  private coolerGain: GainNode | null = null;

  private pourOsc: OscillatorNode | null = null;
  private pourGain: GainNode | null = null;
  private pourFilter: BiquadFilterNode | null = null;

  private settings: AudioSettings = {
    muted: false,
    ambienceVolume: 0.45,
    effectsVolume: 0.65,
  };

  private unlocked = false;
  private lastSculptTickMs = 0;

  unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;

      this.masterGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.effectsGain = this.ctx.createGain();

      this.ambienceGain.connect(this.compressor);
      this.effectsGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.startAmbienceLoop();
      this.setupPourVoice();
      this.applySettings(this.settings);
      this.unlocked = true;
    } catch {
      this.unlocked = false;
    }
  }

  applySettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (!this.ctx || !this.masterGain || !this.ambienceGain || !this.effectsGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const masterTarget = next.muted ? 0 : 0.85;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.05);
    this.ambienceGain.gain.setTargetAtTime(next.ambienceVolume * 0.4, now, 0.06);
    this.effectsGain.gain.setTargetAtTime(next.effectsVolume * 0.7, now, 0.05);
  }

  updateContinuous(params: {
    crucibleTempC: number;
    coolerActive: boolean;
    coolerPower: number;
    isPouring: boolean;
    paused: boolean;
  }): void {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;

    if (params.paused) {
      this.burnerOscGain?.gain.setTargetAtTime(0, now, 0.08);
      this.coolerGain?.gain.setTargetAtTime(0, now, 0.08);
      this.pourGain?.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const heatFactor = Math.max(0, Math.min(1, (params.crucibleTempC - 35) / 80));
    if (this.burnerOscGain && this.burnerFilter) {
      this.burnerOscGain.gain.setTargetAtTime(heatFactor * 0.18, now, 0.12);
      this.burnerFilter.frequency.setTargetAtTime(160 + heatFactor * 260, now, 0.15);
    }

    if (this.coolerGain) {
      const coolTarget = params.coolerActive ? params.coolerPower * 0.16 : 0;
      this.coolerGain.gain.setTargetAtTime(coolTarget, now, 0.12);
    }

    if (this.pourGain && this.pourFilter && this.pourOsc) {
      const pourTarget = params.isPouring ? 0.16 : 0;
      this.pourGain.gain.setTargetAtTime(pourTarget, now, 0.05);
      const wobble = Math.sin(now * 9.5) * 45;
      this.pourFilter.frequency.setTargetAtTime(420 + wobble, now, 0.04);
      this.pourOsc.frequency.setTargetAtTime(145 + Math.sin(now * 6.2) * 14, now, 0.05);
    }
  }

  playSolidTap(): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playMoldBlocked(): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.14);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playMoldClamp(open: boolean): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(open ? 320 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 490 : 140, now + 0.12);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playSculptStroke(isPaint = false): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const perfNow = performance.now();
    if (perfNow - this.lastSculptTickMs < 65) return;
    this.lastSculptTickMs = perfNow;

    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.055);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isPaint ? 1400 : 620;
    filter.Q.value = isPaint ? 1.8 : 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isPaint ? 0.08 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.effectsGain);
    noise.start(now);
  }

  private startAmbienceLoop(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const output = noiseBuffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
    }

    const roomSource = this.ctx.createBufferSource();
    roomSource.buffer = noiseBuffer;
    roomSource.loop = true;

    const roomFilter = this.ctx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.value = 340;
    roomSource.connect(roomFilter);
    roomFilter.connect(this.ambienceGain);
    roomSource.start();
    this.ambienceSource = roomSource;

    const burnerSource = this.ctx.createBufferSource();
    burnerSource.buffer = noiseBuffer;
    burnerSource.loop = true;
    this.burnerFilter = this.ctx.createBiquadFilter();
    this.burnerFilter.type = 'bandpass';
    this.burnerFilter.frequency.value = 210;
    this.burnerFilter.Q.value = 1.4;
    this.burnerOscGain = this.ctx.createGain();
    this.burnerOscGain.gain.value = 0;
    burnerSource.connect(this.burnerFilter);
    this.burnerFilter.connect(this.burnerOscGain);
    this.burnerOscGain.connect(this.ambienceGain);
    burnerSource.start();

    const coolerSource = this.ctx.createBufferSource();
    coolerSource.buffer = noiseBuffer;
    coolerSource.loop = true;
    const coolerFilter = this.ctx.createBiquadFilter();
    coolerFilter.type = 'bandpass';
    coolerFilter.frequency.value = 780;
    coolerFilter.Q.value = 1.1;
    this.coolerGain = this.ctx.createGain();
    this.coolerGain.gain.value = 0;
    coolerSource.connect(coolerFilter);
    coolerFilter.connect(this.coolerGain);
    this.coolerGain.connect(this.ambienceGain);
    coolerSource.start();
  }

  private setupPourVoice(): void {
    if (!this.ctx || !this.effectsGain) return;
    this.pourOsc = this.ctx.createOscillator();
    this.pourOsc.type = 'triangle';
    this.pourOsc.frequency.value = 150;

    this.pourFilter = this.ctx.createBiquadFilter();
    this.pourFilter.type = 'lowpass';
    this.pourFilter.frequency.value = 420;

    this.pourGain = this.ctx.createGain();
    this.pourGain.gain.value = 0;

    this.pourOsc.connect(this.pourFilter);
    this.pourFilter.connect(this.pourGain);
    this.pourGain.connect(this.effectsGain);
    this.pourOsc.start();
  }

  dispose(): void {
    try {
      this.ambienceSource?.stop();
      this.pourOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
    this.unlocked = false;
  }
}

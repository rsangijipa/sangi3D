// Procedural Web Audio soundscape for Tetragonisca angustula nest (OFF by default)

export class NestAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buzzGain: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;

  private enabled = false;
  private volume = 0.45;
  private disposed = false;

  public async setEnabled(on: boolean): Promise<boolean> {
    if (this.disposed) return false;
    this.enabled = on;
    if (on) {
      if (!this.ctx) {
        this.initContext();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    }
    this.syncGain();
    return this.enabled;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncGain();
  }

  public updateTelemetry(
    beeActivity: number,
    beesVisible: boolean,
    cameraDistToNest: number,
    breezeLevel: number,
  ) {
    if (!this.ctx || !this.buzzGain || !this.breezeGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const proximity = Math.max(0.18, Math.min(1.0, 14 / Math.max(4, cameraDistToNest)));
    const activeFactor = beesVisible ? Math.max(0.05, beeActivity) : 0.0;
    const targetBuzz = activeFactor * proximity * 0.14;
    const targetBreeze = (0.04 + breezeLevel * 0.08) * 0.35;

    this.buzzGain.gain.setTargetAtTime(targetBuzz, now, 0.15);
    this.breezeGain.gain.setTargetAtTime(targetBreeze, now, 0.25);

    if (this.osc1 && this.osc2) {
      const baseFreq = 128 + beeActivity * 32;
      this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.2);
      this.osc2.frequency.setTargetAtTime(baseFreq * 1.49, now, 0.2);
    }
  }

  private initContext() {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Dynamics compressor to guarantee a safe ceiling
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 6;
    compressor.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(compressor);
    this.masterGain = master;

    // Soft filtered harmonic hum for small stingless bees
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 210;
    buzzFilter.Q.value = 1.6;

    const buzzGain = ctx.createGain();
    buzzGain.gain.value = 0.08;
    buzzFilter.connect(buzzGain);
    buzzGain.connect(master);
    this.buzzGain = buzzGain;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 138;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 205;

    const osc1Gain = ctx.createGain();
    osc1Gain.gain.value = 0.4;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.6;

    osc1.connect(osc1Gain);
    osc2.connect(osc2Gain);
    osc1Gain.connect(buzzFilter);
    osc2Gain.connect(buzzFilter);

    // Subtle organic LFO modulation
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 1.8;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(buzzFilter.frequency);

    osc1.start();
    osc2.start();
    lfo.start();
    this.osc1 = osc1;
    this.osc2 = osc2;
    this.lfo = lfo;

    // Gentle forest air noise buffer
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 1.8;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.value = 480;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.03;

    noise.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(master);
    noise.start();

    this.noiseSource = noise;
    this.breezeGain = breezeGain;
  }

  private syncGain() {
    if (!this.ctx || !this.masterGain) return;
    const target = this.enabled ? this.volume * 0.42 : 0.0;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  public dispose() {
    this.disposed = true;
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      this.lfo?.stop();
      this.noiseSource?.stop();
      this.ctx?.close();
    } catch {
      // Ignore already-stopped audio nodes
    }
    this.ctx = null;
  }
}
